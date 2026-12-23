import { ESITI, etichetta } from '../../utils/gwu'

// Esiti e cella VALUTA delle valutazioni GWU (P&C BP e SM), usate nella Full list (13/12/2026).
export const ESITO_BREVE = { positivo: 'Pos', negativo: 'Neg', dimesso: 'Dim', interruzione: 'Inter perc', pdp: 'No sup pdp', na: '—' }
const dataBreve = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '')

export function Esito({ valore }) {
  if (!valore) return <span style={{ color: '#9CA3AF' }}>—</span>
  const colore = valore === 'positivo' ? '#065F46' : valore === 'na' ? '#9CA3AF' : '#991B1B'
  return <span title={etichetta(ESITI, valore)} style={{ color: colore, fontWeight: 700 }}>{ESITO_BREVE[valore]}</span>
}

// Cella di una fase: VALUTA quando la finestra dei 40 giorni è aperta, altrimenti l'esito (o la data di apertura).
// Il clic su VALUTA non apre la scheda della persona (la riga della Full list è cliccabile).
export function CellaValuta({ r, fase, onValuta, onSblocco }) {
  const valore = fase === 'tm' ? r.esito_tm_training : r.esito_ra
  if (fase === 'ra' && r.provenienza === 'INT') return <td title="Gli interni non fanno la fase RA">—</td>
  // EST con fase RA non positiva: niente valutazione del TM in training.
  if (fase === 'tm' && r.provenienza === 'EST' && r.esito_ra !== 'positivo' && !r.esito_tm_training) {
    return <td title="Si valuta solo dopo una fase RA positiva" style={{ color: '#D1D5DB' }}>—</td>
  }
  const aperta = fase === 'tm' ? r.valuta_tm : r.valuta_ra
  // Valutazione già data (23/12/2026): niente più VALUTA, l'esito e una piccola ✏️ per riaprirla
  // finché l'edizione non viene bloccata dagli Area Manager.
  if (aperta && valore) {
    return (
      <td onClick={e => e.stopPropagation()} style={{ whiteSpace: 'nowrap' }} data-sl-consentito="1">
        <Esito valore={valore} />
        <button className="tasto-modifica-valutazione" onClick={() => onValuta(r, fase)}
          title="Modifica la valutazione (si può fino al blocco dell'edizione)" aria-label="Modifica la valutazione">✏️</button>
      </td>
    )
  }
  if (aperta) {
    return (
      <td onClick={e => e.stopPropagation()} data-sl-consentito="1">
        <button className="tasto-valuta" onClick={() => onValuta(r, fase)} title="Valuta la persona">valuta</button>
      </td>
    )
  }
  const dal = fase === 'tm' ? r.tm_dal : r.ra_dal
  const oggi = new Date().toISOString().slice(0, 10)
  return (
    <td title={!valore && dal > oggi ? `VALUTA si attiva il ${dataBreve(dal)}` : etichetta(ESITI, valore)}
      style={{ whiteSpace: 'nowrap' }} data-sl-consentito="1">
      {valore ? <Esito valore={valore} /> : (dal > oggi ? <span style={{ color: '#9CA3AF', fontSize: 10.5 }}>dal {dataBreve(dal)}</span> : <span style={{ color: '#9CA3AF' }}>—</span>)}
      {/* Edizione bloccata: lo sblocco si chiede cliccando il lucchetto (23/12/2026). Nel TMT il lucchetto c'è
          anche senza esito, per chiedere di valutare dopo il blocco. */}
      {r.bloccata && (valore || fase === 'tm') && (
        r.sblocco_richiesto
          ? <span title="Sblocco richiesto: in attesa dell'Admin" style={{ marginLeft: 4, fontSize: 11 }}>⏳</span>
          : onSblocco
            ? <button className="tasto-modifica-valutazione" style={{ opacity: 0.85 }} onClick={e => { e.stopPropagation(); onSblocco(r) }}
                title="Edizione bloccata dagli Area Manager: clicca il lucchetto per chiedere lo sblocco all'Admin"
                aria-label="Chiedi lo sblocco all'Admin">🔒</button>
            : <span title="Edizione salvata e bloccata dagli Area Manager" style={{ marginLeft: 4 }}>🔒</span>
      )}
    </td>
  )
}
