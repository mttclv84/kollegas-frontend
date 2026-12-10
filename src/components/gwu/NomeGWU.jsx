// Nome nelle tabelle GWU: i VM hanno un asterisco accanto al nome, per riconoscerli subito.
export function NomeGWU({ r }) {
  const vm = r.ruolo_target === 'VM'
  return (
    <td className="tg-nome" title={`${r.cognome} ${r.nome}${vm ? ' — VM' : ''}`}>
      {r.cognome} {r.nome}{vm && <span style={{ color: '#B45309', fontWeight: 800, marginLeft: 2 }}>*</span>}
    </td>
  )
}

// INT/EST sempre in maiuscolo e in grassetto.
export const Provenienza = ({ v }) => <strong style={{ letterSpacing: '0.03em' }}>{String(v || '').toUpperCase()}</strong>
