// The sounds of X-01, made in the browser: two soft notes for the canonical
// spiny types, a knock for other neurons, a faint tick for other cells.
import type { Voice } from './track'

/** D1 and D2 are a fifth apart, high enough for a phone's speaker. */
export const NOTE_HZ = { d1: 330, d2: 495 } as const

export class ProbeSound {
  private ctx: AudioContext | null = null
  private out: AudioNode | null = null
  private noise: AudioBuffer | null = null

  /** True once the browser lets sound out. */
  get on(): boolean { return this.ctx?.state === 'running' }

  /**
   * Browsers start sound only from a press. On a touch screen a long hold does
   * not count, only a tap (checked in Safari on iOS 26.5), so a tap also swaps a
   * clock that never got going for a new one. False when the browser has no sound.
   */
  start(tap = false): boolean {
    try {
      if (tap && this.ctx && !this.on) this.stop()
      if (!this.ctx) {
        const ctx = new AudioContext(), limit = ctx.createDynamicsCompressor(), gain = ctx.createGain()
        gain.gain.value = 0.6
        limit.connect(gain).connect(ctx.destination)
        this.noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.05), ctx.sampleRate)
        const v = this.noise.getChannelData(0)
        for (let i = 0; i < v.length; i++) v[i] = (Math.random() * 2 - 1) * (1 - i / v.length) ** 3
        this.ctx = ctx
        this.out = limit
      }
      if (this.ctx.state !== 'running') void this.ctx.resume()
      return true
    } catch { return false }
  }

  /** Resolves once the sound runs, or right away when it cannot. */
  async ready(): Promise<void> { try { await this.ctx?.resume() } catch { /* stays silent */ } }

  /** Plays one cell, `after` seconds from now. */
  play(voice: Voice, after = 0): void {
    const { ctx, out } = this
    // A clock that is not running would save every sound up and play them all at once.
    if (!ctx || !out || ctx.state !== 'running') return
    const t = ctx.currentTime + Math.max(0, after), g = ctx.createGain()
    g.connect(out)
    if (voice === 'd1' || voice === 'd2') {
      const o = ctx.createOscillator()
      o.type = 'triangle'
      o.frequency.value = NOTE_HZ[voice]
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.22, t + 0.008)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24)
      o.connect(g)
      o.start(t)
      o.stop(t + 0.26)
    } else {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter()
      s.buffer = this.noise
      f.type = 'bandpass'
      f.frequency.value = voice === 'neuron' ? 750 : 3800
      f.Q.value = voice === 'neuron' ? 3 : 1.5
      g.gain.value = voice === 'neuron' ? 0.55 : 0.09
      s.connect(f).connect(g)
      s.start(t)
    }
  }

  stop(): void {
    void this.ctx?.close().catch(() => {})
    this.ctx = this.out = this.noise = null
  }
}
