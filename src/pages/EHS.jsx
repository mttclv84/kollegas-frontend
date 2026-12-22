import { useState, useEffect, useCallback, useRef } from 'react'
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, addMonths, subMonths } from 'date-fns'
import { it } from 'date-fns/locale'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import EventoBadge from '../components/calendario/EventoBadge'
import EHSSessioneModal from '../components/ehs/EHSSessioneModal'
import EHSRichiesteList from '../components/ehs/EHSRichiesteList'
import EHSRichiestaFormModal from '../components/ehs/EHSRichiestaFormModal'
import EHSCercaFormazioni from '../components/ehs/EHSCercaFormazioni'
import EHSAulaInfoModal from '../components/ehs/EHSAulaInfoModal'
import EHSFormazioniPianificateModal from '../components/ehs/EHSFormazioniPianificateModal'
import EHSAulaFornitoreModal from '../components/ehs/EHSAulaFornitoreModal'
import EventoModal from '../components/calendario/EventoModal'
import './Calendario.css'
import './EHS.css'

export default function EHS() {
  const { user, can } = useAuth()
  const [tab, setTab] = useState('calendario')
  const [aulaInfo, setAulaInfo] = useState(null)
  const [eventoDettaglio, setEventoDettaglio] = useState(null)
  const [currentDate, setCurrentDate] = useState(new Date())
  const [eventi, setEventi] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedSessioneId, setSelectedSessioneId] = useState(null)
  const [showRichiestaForm, setShowRichiestaForm] = useState(false)
  const [showPianificate, setShowPianificate] = useState(false)
  // Aula creata in autonomia dal fornitore: null = chiuso, '' = senza data, 'yyyy-MM-dd' = giorno cliccato
  const [creaAulaData, setCreaAulaData] = useState(null)
  const richiesteListRef = useRef(null)

  const anno = currentDate.getFullYear()
  const mese = currentDate.getMonth() + 1

  const fetchEventi = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/ehs/calendario/', { params: { anno, mese } })
      setEventi(data)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [anno, mese])

  useEffect(() => {
    fetchEventi()
    // Aggiornamento automatico ogni 60 minuti: un refresh manuale della pagina
    // resta sempre disponibile per dati immediatamente aggiornati.
    const timer = setInterval(fetchEventi, 3600000)
    return () => clearInterval(timer)
  }, [fetchEventi])

  const [notificheRichieste, setNotificheRichieste] = useState([])
  const isFornitore = can(['fornitore'])

  useEffect(() => {
    if (!isFornitore) return
    const fetchNotifiche = () => {
      api.get('/ehs/notifiche-richiesta/').then(({ data }) => setNotificheRichieste(data)).catch(() => {})
    }
    fetchNotifiche()
    const timer = setInterval(fetchNotifiche, 3600000)
    return () => clearInterval(timer)
  }, [isFornitore])

  // Richieste eccezionali in attesa di approvazione: pallino sulla tab per l'EHS Admin.
  const isApprovatore = can(['admin', 'admin_ehs'])
  const [eccezioniInAttesa, setEccezioniInAttesa] = useState(0)
  const fetchEccezioni = useCallback(() => {
    if (!isApprovatore) return
    api.get('/ehs/sessioni/', { params: { stato: 'IN_APPROVAZIONE' } })
      .then(({ data }) => setEccezioniInAttesa(data.length)).catch(() => {})
  }, [isApprovatore])
  useEffect(() => { fetchEccezioni() }, [fetchEccezioni])

  const handleTabClick = (nuovaTab) => {
    setTab(nuovaTab)
    if (nuovaTab === 'richieste' && notificheRichieste.length > 0) {
      Promise.all(notificheRichieste.map(n => api.patch(`/ehs/notifiche-richiesta/${n.id}/`).catch(() => {})))
        .then(() => setNotificheRichieste([]))
    }
  }

  const giorni = eachDayOfInterval({
    start: startOfMonth(currentDate),
    end: endOfMonth(currentDate),
  })

  const eventsByDay = {}
  eventi.forEach(ev => {
    const k = ev.data
    if (!eventsByDay[k]) eventsByDay[k] = []
    eventsByDay[k].push(ev)
  })

  const metà = Math.ceil(giorni.length / 2)
  const colonnaA = giorni.slice(0, metà)
  const colonnaB = giorni.slice(metà)

  const isSunday = (d) => getDay(d) === 0

  // Regole di click sul calendario EHS:
  // - Admin / Admin EHS: tutto cliccabile (sessione EHS completa o dettaglio evento);
  // - Store: la sessione del proprio negozio si apre completa, le aule degli altri
  //   negozi in sola lettura con l'iscrizione delle persone;
  // - HO e Area: vedono ogni sessione EHS, senza poter modificare nulla;
  // - Fornitore: solo le proprie sessioni (le altre arrivano già come "Occupato").
  const isAdmin = can(['admin', 'admin_ehs'])
  const isEventoCliccabile = (ev) => !ev.occupato && (isAdmin || (ev.is_ehs && !!ev.ehs_sessione_id))

  const handleEventoClick = async (e, ev) => {
    e.stopPropagation()
    if (!isEventoCliccabile(ev)) return
    if (!ev.is_ehs) {
      try {
        const { data } = await api.get(`/eventi/${ev.id}/`)
        setEventoDettaglio(data)
      } catch {}
      return
    }
    // HO apre la scheda completa, ma in sola visione (nessuna azione disponibile).
    const sessioneMia = isAdmin || isFornitore || can(['ho', 'area']) || (can(['store']) && ev.ehs_negozio_id === user?.store_id)
    if (sessioneMia) setSelectedSessioneId(ev.ehs_sessione_id)
    else setAulaInfo(ev)
  }

  const renderGiorno = (giorno) => {
    const key = format(giorno, 'yyyy-MM-dd')
    const eventiGiorno = eventsByDay[key] || []
    const isToday = key === format(new Date(), 'yyyy-MM-dd')
    const isSun = isSunday(giorno)
    const isWeekend = isSun || getDay(giorno) === 6
    // Il fornitore clicca un giorno futuro del calendario per creare un'aula in quella data.
    const creabile = isFornitore && key > format(new Date(), 'yyyy-MM-dd')

    return (
      <div key={key} className={`cal-day ${isSun ? 'festivo' : ''} ${isWeekend ? 'weekend' : ''} ${isToday ? 'oggi' : ''}`}
        onClick={creabile ? () => setCreaAulaData(key) : undefined}
        title={creabile ? "Clicca per creare un'aula in questo giorno" : undefined}
        style={creabile ? { cursor: 'pointer' } : undefined}>
        <div className="cal-day-header">
          <span className="cal-day-num">{format(giorno, 'd')}</span>
          <span className="cal-day-name">{format(giorno, 'EEE', { locale: it })}</span>
        </div>
        <div className="cal-day-events">
          {eventiGiorno.map(ev => (
            <EventoBadge
              key={ev.id}
              evento={ev}
              clickable={isEventoCliccabile(ev)}
              onClick={isEventoCliccabile(ev) ? (e) => handleEventoClick(e, ev) : undefined}
              dimmed={!ev.is_ehs}
            />
          ))}
        </div>
      </div>
    )
  }

  const canCreaRichiesta = can(['store', 'admin', 'admin_ehs'])

  return (
    <div className="ehs-section">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
        <div className="ehs-tabs">
          <button
            className={`ehs-tab ${tab === 'calendario' ? 'active' : ''}`}
            onClick={() => handleTabClick('calendario')}
          >
            📅 Calendario
          </button>
          <button
            className={`ehs-tab ${tab === 'richieste' ? 'active' : ''}`}
            onClick={() => handleTabClick('richieste')}
            style={{ position: 'relative' }}
          >
            {/* Per l'Area Manager, che consulta soltanto, la scheda si chiama Aule. */}
            📋 Aule
            {(notificheRichieste.length > 0 || eccezioniInAttesa > 0) && (
              <span style={{
                position: 'absolute', top: -4, right: -4, width: 10, height: 10,
                borderRadius: '50%', background: '#EF4444', border: '2px solid #fff',
              }} />
            )}
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {isAdmin && (
            <button className="btn btn-secondary btn-sm" onClick={() => setShowPianificate(true)}>
              🗂 Formazioni pianificate
            </button>
          )}
          {canCreaRichiesta && (
            <button className="btn btn-primary btn-sm" onClick={() => setShowRichiestaForm(true)}>
              + Nuova richiesta
            </button>
          )}
          {/* Admin e Admin EHS creano aule per conto di un fornitore (22/12/2026). */}
          {(isFornitore || isAdmin) && (
            <button className="btn btn-primary btn-sm" onClick={() => setCreaAulaData('')}>
              + Crea aula
            </button>
          )}
        </div>
      </div>

      {tab === 'calendario' ? (
        <div className="calendario-page">
          <div className="cal-main">
            <h2 className="ehs-cal-title">CALENDARIO EHS</h2>
            <EHSCercaFormazioni onApri={setSelectedSessioneId} />
            <div className="cal-header">
              <button className="btn btn-ghost btn-sm" onClick={() => setCurrentDate(d => subMonths(d, 1))}>
                ← Precedente
              </button>
              <h1 className="cal-month-title">
                {format(currentDate, 'MMMM yyyy', { locale: it }).replace(/^\w/, c => c.toUpperCase())}
              </h1>
              <button className="btn btn-ghost btn-sm" onClick={() => setCurrentDate(d => addMonths(d, 1))}>
                Successivo →
              </button>
            </div>

            {loading ? (
              <div className="loading-center"><div className="spinner" /></div>
            ) : (
              <div className="cal-grid">
                <div className="cal-column">
                  {colonnaA.map(renderGiorno)}
                </div>
                <div className="cal-divider" />
                <div className="cal-column">
                  {colonnaB.map(renderGiorno)}
                </div>
              </div>
            )}
          </div>

          <aside className="cal-sidebar">
            <div className="cal-legenda card">
              <div className="card-body">
                <h4 className="legenda-title">Legenda</h4>
                <div className="legenda-item">
                  <span className="legenda-dot" style={{ background: '#10B981' }} /> {isFornitore ? 'Tue sessioni EHS (cliccabili)' : can(['ho', 'area']) ? 'Aula EHS (cliccabile per i dettagli)' : 'Aula EHS (cliccabile per iscrivere)'}
                </div>
                <div className="legenda-item">
                  <span className="legenda-dot" style={{ background: '#9CA3AF' }} /> {isFornitore ? 'Store occupato da altre attività' : isAdmin ? 'Altre attività' : 'Altre attività (sola vista)'}
                </div>
                {isFornitore && (
                  <div style={{ fontSize: 12, color: '#6B7280', marginTop: 8 }}>
                    Clicca un giorno futuro (o "+ Crea aula") per programmare un'aula: è confermata subito.
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      ) : (
        <EHSRichiesteList ref={richiesteListRef} onSelect={setSelectedSessioneId} />
      )}

      {selectedSessioneId && (
        <EHSSessioneModal
          sessioneId={selectedSessioneId}
          onClose={() => setSelectedSessioneId(null)}
          onChanged={() => { fetchEventi(); fetchEccezioni(); richiesteListRef.current?.refresh() }}
        />
      )}

      {showPianificate && (
        <EHSFormazioniPianificateModal
          onClose={() => setShowPianificate(false)}
          onChanged={() => { fetchEventi(); richiesteListRef.current?.refresh() }}
        />
      )}

      {creaAulaData !== null && (
        <EHSAulaFornitoreModal
          dataIniziale={creaAulaData}
          perConto={!isFornitore}
          onClose={() => setCreaAulaData(null)}
          onCreated={(sessione) => {
            setCreaAulaData(null)
            fetchEventi()
            richiesteListRef.current?.refresh()
            setSelectedSessioneId(sessione.id)
          }}
        />
      )}

      {aulaInfo && <EHSAulaInfoModal evento={aulaInfo} onClose={() => setAulaInfo(null)} />}

      {eventoDettaglio && (
        <EventoModal
          mode="detail"
          evento={eventoDettaglio}
          canEdit={isAdmin}
          onClose={() => setEventoDettaglio(null)}
          onSaved={() => { setEventoDettaglio(null); fetchEventi() }}
        />
      )}

      {showRichiestaForm && (
        <EHSRichiestaFormModal
          onClose={() => setShowRichiestaForm(false)}
          onCreated={() => {
            setShowRichiestaForm(false)
            setTab('richieste')
            richiesteListRef.current?.refresh()
          }}
        />
      )}
    </div>
  )
}
