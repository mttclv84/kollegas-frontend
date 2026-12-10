// Nome nelle tabelle GWU: i VM hanno un asterisco accanto al nome, per riconoscerli subito.
// Nello Storico, se l'account Kollegas è stato disattivato, accanto al nome compare DISATTIVATO.
export function NomeGWU({ r, avvisoDisattivato = false }) {
  const vm = r.ruolo_target === 'VM'
  const disattivato = avvisoDisattivato && r.utente && r.utente_attivo === false
  return (
    <td className="tg-nome" title={`${r.cognome} ${r.nome}${vm ? ' — VM' : ''}${disattivato ? ' — account disattivato' : ''}`}
      style={disattivato ? { maxWidth: 'none' } : undefined}>
      {r.cognome} {r.nome}{vm && <span style={{ color: '#B45309', fontWeight: 800, marginLeft: 2 }}>*</span>}
      {disattivato && (
        <span style={{ marginLeft: 6, fontSize: 9, fontWeight: 800, letterSpacing: '0.04em', color: '#fff',
          background: '#DC2626', borderRadius: 3, padding: '1px 4px', verticalAlign: 'middle' }}>DISATTIVATO</span>
      )}
    </td>
  )
}

// EST (esterni) in maiuscolo e grassetto, per notarli subito; gli interni restano "Int", in tono normale.
export const Provenienza = ({ v }) => (String(v).toUpperCase() === 'EST'
  ? <strong style={{ letterSpacing: '0.03em' }}>EST</strong>
  : <span>{v ? v.charAt(0).toUpperCase() + v.slice(1).toLowerCase() : ''}</span>)
