import { useFasiGwu } from '../../utils/gwu'

// Segnale accanto al nome di chi è TM in training nel percorso GWU RA-TM (lo vedono tutti).
export default function BadgeTMT({ userId }) {
  const fasi = useFasiGwu()
  if (!userId || fasi[String(userId)] !== 'tm_training') return null
  return (
    <span title="GWU RA-TM: TM in training" aria-label="TM in training"
      style={{
        display: 'inline-flex', alignItems: 'center', marginLeft: 6, verticalAlign: 'middle',
        fontSize: 9.5, fontWeight: 800, lineHeight: 1, letterSpacing: '0.03em', whiteSpace: 'nowrap',
        color: '#5B21B6', background: '#EDE9FE', border: '1px solid #8B5CF6', borderRadius: 4, padding: '2px 4px',
      }}>
      TM in T
    </span>
  )
}
