// Nome nelle tabelle GWU: i VM hanno un asterisco accanto al nome, per riconoscerli subito.
export function NomeGWU({ r }) {
  const vm = r.ruolo_target === 'VM'
  return (
    <td className="tg-nome" title={`${r.cognome} ${r.nome}${vm ? ' — VM' : ''}`}>
      {r.cognome} {r.nome}{vm && <span style={{ color: '#B45309', fontWeight: 800, marginLeft: 2 }}>*</span>}
    </td>
  )
}

// EST (esterni) in maiuscolo e grassetto, per notarli subito; gli interni restano "Int", in tono normale.
export const Provenienza = ({ v }) => (String(v).toUpperCase() === 'EST'
  ? <strong style={{ letterSpacing: '0.03em' }}>EST</strong>
  : <span>{v ? v.charAt(0).toUpperCase() + v.slice(1).toLowerCase() : ''}</span>)
