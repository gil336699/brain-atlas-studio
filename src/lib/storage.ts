// localStorage that never throws. With site data blocked (or in a sandboxed
// frame) reading it throws, and a throw during the first render blanks the
// page; here it just reads as empty and writes are skipped.
export const storage = {
  get(key: string): string | null {
    try { return localStorage.getItem(key) } catch { return null }
  },
  set(key: string, value: string): void {
    try { localStorage.setItem(key, value) } catch { /* blocked: nothing is remembered */ }
  },
}
