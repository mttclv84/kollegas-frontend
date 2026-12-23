import './EventoBadge.css'

export const TIPOLOGIA_COLORS = {
  ld:         '#00B5D8',
  recruiting: '#9B2FA6',
  ehs:        '#10B981',
  payroll:    '#F59E0B',
  altro:      '#6B7280',
}

export function getEventColor(evento) {
  if (evento.attivita_nome?.toLowerCase().includes('gwu ra-tm')) return '#F97316'
  return TIPOLOGIA_COLORS[evento.attivita_tipologia] || '#6B7280'
}

// Rosso fuoco del profilo delle formazioni EHS mostrate sul calendario principale.
export const ROSSO_FUOCO_EHS = '#E8170B'

// `ehsRidotto`: formazione EHS vista dal calendario principale — casella grigia larga
// la metà e senza numero di iscritti (si gestisce nell'area EHS).
// Calendario generale (22/12/2026, rivisto lo stesso giorno): il nome dell'attività per intero (va a capo
// se serve), uno spazio e la prima parola della location in grassetto, oltre al numero di partecipanti.
const primaParola = (testo) => (testo || '').trim().replace(/^Primark\s+/i, '').split(/\s+/)[0] || ''

export default function EventoBadge({ evento, onClick, dimmed = false, clickable = true, ehsRidotto = false, conLocation = false }) {
  const color = dimmed || ehsRidotto ? '#9CA3AF' : getEventColor(evento)

  const hasLimit = evento.max_partecipanti > 0
  const countsText = hasLimit
    ? `${evento.iscritti_count}/${evento.max_partecipanti} iscritti • ${evento.posti_disponibili ?? 0} liberi`
    : `${evento.iscritti_count} iscritti`

  // Sul calendario principale gli eventi EHS mostrano corso (prime due parole) e
  // numero store, invece del titolo generico fisso "EHS".
  // Calendario EHS del fornitore: le attività altrui arrivano già anonimizzate
  // dal backend (solo store + "Occupato"), senza conteggi iscritti.
  const occupato = !!evento.occupato || ehsRidotto
  const labelTesto = ehsRidotto
    ? `EHS · Store ${evento.ehs_negozio_codice || ''}`
    : occupato
    ? [evento.location_display, 'Occupato'].filter(Boolean).join(' · ')
    : evento.is_ehs && evento.ehs_corso_nome
    ? `${evento.ehs_corso_nome.split(' ').slice(0, 2).join(' ')} · Store ${evento.ehs_negozio_codice || ''}`
    : evento.giornate_totali > 1
    ? `${evento.attivita_nome} · g${evento.giornata}/${evento.giornate_totali}`
    : evento.attivita_nome

  const tooltip = [
    labelTesto,
    occupato ? null : evento.location_display,
    `${evento.ora_inizio?.slice(0,5)} - ${evento.ora_fine?.slice(0,5)}`,
    occupato ? null : countsText,
    !occupato && evento.presenze_complete ? 'Presenze complete' : null,
  ].filter(Boolean).join(' • ')

  const content = (
    <>
      {/* Presenze complete (tutti presenti o assenti): rettangolino nero al posto del pallino. */}
      <span className={`badge-dot${evento.presenze_complete ? ' badge-dot-completo' : ''}`} />
      {conLocation && !occupato ? (
        <span className="badge-text" style={{ whiteSpace: 'normal', overflowWrap: 'anywhere', lineHeight: 1.25 }}>
          {(evento.attivita_nome || '').trim()}
          {primaParola(evento.location_breve) && <> <b>{primaParola(evento.location_breve)}</b></>}
          {evento.giornate_totali > 1 && <span style={{ opacity: .7 }}> g{evento.giornata}/{evento.giornate_totali}</span>}
        </span>
      ) : (
        <span className="badge-text">{labelTesto}</span>
      )}
      {!occupato && (
        <span className="badge-count">
          {evento.iscritti_count}
          {hasLimit && (
            <> / <span className="badge-liberi">{evento.posti_disponibili ?? 0}</span></>
          )}
        </span>
      )}
    </>
  )

  const stileRidotto = ehsRidotto
    ? { width: '50%', background: '#F3F4F6', color: '#6B7280' }
    : {}

  return (
    <div className="tooltip-wrap">
      {clickable ? (
        <button
          className="evento-badge"
          style={{ '--badge-color': color, opacity: dimmed ? 0.65 : 1, ...stileRidotto }}
          onClick={onClick}
          title={tooltip}
        >
          {content}
        </button>
      ) : (
        <div
          className="evento-badge evento-badge-readonly"
          style={{ '--badge-color': color, opacity: dimmed ? 0.65 : 1, ...stileRidotto }}
          title={tooltip}
          onClick={e => e.stopPropagation()}
        >
          {content}
        </div>
      )}
      <div className="tooltip-content">{tooltip}</div>
    </div>
  )
}
