// License badges: the license in words, with a shape that differs by kind
// (filled, a warning mark for non-commercial, dashed for not confirmed), so
// the meaning never rests on colour alone.
import { DATASETS, LICENSE_LABEL, LICENSE_NOTE, strictest, type DatasetId, type LicenseKind } from '../data/licenses'

export function LicenseBadge({ kind, onClick, tip }: { kind: LicenseKind; onClick?: () => void; tip?: string }) {
  const label = LICENSE_LABEL[kind]
  const text = tip ?? LICENSE_NOTE[kind]
  if (onClick) return <button type="button" className={`lic lic-${kind}`} data-tip={text} onClick={onClick}>{label}</button>
  return <span className={`lic lic-${kind}`} data-tip={text} tabIndex={0}>{label}</span>
}

/** The strictest license of a pane's datasets, with every dataset in its tooltip. */
export function PaneBadge({ ids, onClick }: { ids: DatasetId[]; onClick: () => void }) {
  // A drawing with no data (a textbook diagram) has no license to show.
  if (!ids.length) return null
  const tip = ids.map(id => `${DATASETS[id].licenseLabel}: ${DATASETS[id].title}`).join('. ') + '. Click for credits.'
  return <LicenseBadge kind={strictest(ids)} onClick={onClick} tip={tip} />
}
