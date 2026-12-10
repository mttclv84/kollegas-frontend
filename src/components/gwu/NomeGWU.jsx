const FLUSSO = { alto: 'Alto flusso', medio: 'Medio flusso', basso: 'Basso flusso' }
const dataIt = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')

// Testo dei commenti delle valutazioni (P&C BP), letto passando il mouse sull'icona 💬.
export function testoCommenti(r) {
  const righe = []
  if (r.commento_ra) righe.push(`Fase RA${r.valutazione_ra_da_nome ? ` (${r.valutazione_ra_da_nome})` : ''}: ${r.commento_ra}`)
  if (r.commento_tm) righe.push(`TM in training${r.valutazione_tm_da_nome ? ` (${r.valutazione_tm_da_nome})` : ''}: ${r.commento_tm}`)
  if (r.store_consigliato) righe.push(`Store consigliato: ${FLUSSO[r.store_consigliato]}`)
  return righe.join('\n')
}

// Esito negativo non ancora applicato: il ritorno a Retail Assistant scatta dal 1° del mese successivo.
export function avvisoDowngrade(r) {
  return r.downgrade_dal && !r.esito_applicato ? `Profilo negativo: downgrade automatico a RA dal ${dataIt(r.downgrade_dal)}` : ''
}

export const etichettaFlusso = (v) => FLUSSO[v] || ''

// Nome nelle tabelle GWU: i VM hanno un asterisco accanto al nome, per riconoscerli subito.
// 💬 se ci sono commenti delle valutazioni; ⚠ se è in arrivo il downgrade a RA.
// Nello Storico, se l'account Kollegas è stato disattivato, accanto al nome compare DISATTIVATO.
export function NomeGWU({ r, avvisoDisattivato = false }) {
  const vm = r.ruolo_target === 'VM'
  const disattivato = avvisoDisattivato && r.utente && r.utente_attivo === false
  const commenti = testoCommenti(r)
  const downgrade = avvisoDowngrade(r)
  const pillola = { marginLeft: 6, fontSize: 9, fontWeight: 800, letterSpacing: '0.04em', borderRadius: 3, padding: '1px 4px', verticalAlign: 'middle' }
  return (
    <td className="tg-nome" title={`${r.cognome} ${r.nome}${vm ? ' — VM' : ''}${disattivato ? ' — account disattivato' : ''}`}
      style={disattivato || downgrade ? { maxWidth: 'none' } : undefined}>
      {r.cognome} {r.nome}{vm && <span style={{ color: '#6B7280', fontWeight: 800, marginLeft: 2 }}>*</span>}
      {commenti && <span title={commenti} style={{ marginLeft: 5, cursor: 'help' }}>💬</span>}
      {downgrade && <span title={downgrade} style={{ ...pillola, color: '#92400E', background: '#FEF3C7', border: '1px solid #F59E0B', cursor: 'help' }}>⚠ RA dal {dataIt(r.downgrade_dal).slice(0, 5)}</span>}
      {disattivato && <span style={{ ...pillola, color: '#fff', background: '#DC2626' }} title="Profilo Kollegas disattivato">DIS</span>}
    </td>
  )
}

// EST (esterni) in maiuscolo e grassetto, per notarli subito; gli interni restano "Int", in tono normale.
export const Provenienza = ({ v }) => (String(v).toUpperCase() === 'EST'
  ? <strong style={{ letterSpacing: '0.03em' }}>EST</strong>
  : <span>{v ? v.charAt(0).toUpperCase() + v.slice(1).toLowerCase() : ''}</span>)

// Ruolo di destinazione: VM in grassetto grigio, TM normale.
export function RuoloGWU({ v }) {
  return v === 'VM' ? <strong style={{ color: '#6B7280' }}>VM</strong> : <>{v}</>
}
