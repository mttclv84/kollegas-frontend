import { useState, useEffect } from 'react'
import BadgeTMT from '../components/ui/BadgeTMT'
import { useSearchParams, useNavigate } from 'react-router-dom'
import api from '../api/client'
import { oltrePreavvisoEhs } from '../utils/preavvisoEhs'
import { useAuth } from '../context/AuthContext'
import toast from 'react-hot-toast'
import RichiestaModal from '../components/ui/RichiestaModal'
import { isAulaChiusa } from '../utils/aule'
import BadgeLA from '../components/ui/BadgeLA'
import DatiAttestatoModal from '../components/ehs/DatiAttestatoModal'

const STATO_LABELS = { iscritto: 'Iscritto', partecipato: 'Partecipato', assente: 'Assente' }
const STATO_BADGE = { iscritto: 'primary', partecipato: 'success', assente: 'danger' }

function downloadPdf(evento, iscritti) {
  const rows = iscritti.map((i, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td>${i.store_nome || '—'}</td>
      <td><strong>${i.user_cognome}</strong></td>
      <td>${i.user_nome}</td>
      <td>${i.ruolo_nome || '—'}</td>
      <td>${STATO_LABELS[i.stato] || i.stato}</td>
    </tr>`).join('')

  const html = `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="UTF-8">
  <title>Lista Iscritti</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 24px; color: #111; }
    h1 { font-size: 16px; margin: 0 0 2px; }
    .meta { font-size: 11px; color: #666; margin-bottom: 18px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { background: #f3f4f6; padding: 6px 8px; text-align: left; border: 1px solid #d1d5db; }
    td { padding: 5px 8px; border: 1px solid #e5e7eb; }
    tr:nth-child(even) td { background: #f9fafb; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  <h1>${evento.attivita_nome}</h1>
  <div class="meta">
    Data: ${evento.data} &nbsp;|&nbsp;
    Orario: ${evento.ora_inizio}–${evento.ora_fine} &nbsp;|&nbsp;
    Sede: ${evento.location_display || '—'} &nbsp;|&nbsp;
    Totale iscritti: <strong>${iscritti.length}</strong>
  </div>
  <table>
    <thead>
      <tr><th>#</th><th>Store</th><th>Cognome</th><th>Nome</th><th>Ruolo</th><th>Stato</th></tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
</body>
</html>`

  const w = window.open('', '_blank')
  if (!w) { alert('Abilita i popup per scaricare il PDF.'); return }
  w.document.write(html)
  w.document.close()
  w.focus()
  setTimeout(() => w.print(), 400)
}

// Pulsante presenza (V verde / X rossa): pieno quando selezionato, a contorno altrimenti.
function PresenzaButton({ simbolo, colore, titolo, attivo, onClick }) {
  return (
    <button type="button" title={titolo} onClick={onClick} style={{
      width: 30, height: 30, borderRadius: 6, cursor: 'pointer', fontSize: 15, fontWeight: 800, lineHeight: 1,
      border: `2px solid ${colore}`, background: attivo ? colore : '#fff', color: attivo ? '#fff' : colore,
    }}>{simbolo}</button>
  )
}

function CestinoButton({ onClick }) {
  return (
    <button type="button" title="Elimina iscritto" onClick={onClick} style={{
      width: 30, height: 30, borderRadius: 6, cursor: 'pointer', border: '1px solid #FCA5A5',
      background: '#FEF2F2', color: '#DC2626', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6" /><path d="M14 11v6" />
      </svg>
    </button>
  )
}

export default function GestionePartecipanti() {
  const { user, can } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const eventoId = searchParams.get('evento')

  const [evento, setEvento] = useState(null)
  const [iscritti, setIscritti] = useState([])
  const [disponibili, setDisponibili] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filtroNegozio, setFiltroNegozio] = useState('')
  const [richiestaModal, setRichiestaModal] = useState(null)
  const [confermaAssegna, setConfermaAssegna] = useState(null)
  // Aule EHS (17/12/2026): i dati per l'attestato si chiedono all'iscrizione; `conDati` = chi li ha già.
  const [datiPer, setDatiPer] = useState(null) // { persona, modo: 'iscrivi' | 'completa' }
  const [conDati, setConDati] = useState(new Set())
  // Dati richiesti per modalità (22/12/2026): 'ELEARNING' (email) o 'PRESENZA' (codice fiscale e nascita).
  const [tipoDati, setTipoDati] = useState('PRESENZA')

  const fetchData = async () => {
    if (!eventoId) return
    setLoading(true)
    try {
      const [evRes, iscRes, usersRes] = await Promise.all([
        api.get(`/eventi/${eventoId}/`),
        api.get('/iscrizioni/', { params: { evento: eventoId } }),
        // L'Area Manager vede solo gli iscritti: l'elenco delle persone da assegnare non gli serve.
        can(['area']) ? Promise.resolve({ data: [] }) : api.get('/users/', { params: { ra: 1 } }),
      ])
      setEvento(evRes.data)
      if (evRes.data.is_ehs) {
        api.get('/ehs/dati-attestato/', { params: { evento: eventoId } })
          .then(({ data }) => { setConDati(new Set(data.con_dati)); setTipoDati(data.tipo || 'PRESENZA') })
          .catch(() => setConDati(new Set()))
      }
      const iscrittiData = iscRes.data.results || iscRes.data
      setIscritti(iscrittiData)
      const iscrittiIds = new Set(iscrittiData.map(i => i.user))
      const allUsers = usersRes.data.results || usersRes.data
      // L'account del negozio (e quello dei fornitori) non è una persona da iscrivere.
      setDisponibili(allUsers.filter(u => !iscrittiIds.has(u.id) && !['store', 'fornitore', 'pc'].includes(u.livello_accesso)))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchData() }, [eventoId])

  const daysUntilEvent = evento
    ? Math.ceil((new Date(evento.data) - new Date().setHours(0, 0, 0, 0)) / 86400000)
    : 99
  const isPastEvent = daysUntilEvent < 0
  // Lo store cancella direttamente un iscritto fino a 5 giorni lavorativi prima (EHS) o 12 giorni
  // prima (altre formazioni); dopo serve una richiesta di cancellazione.
  const isWithin20Days = daysUntilEvent >= 0 && (evento?.is_ehs ? oltrePreavvisoEhs(evento.data) : daysUntilEvent < 12)
  // Da una formazione EHS si torna al calendario EHS, dagli altri eventi al calendario principale.
  const paginaRitorno = evento?.is_ehs ? '/ehs' : '/'
  // Iscrizioni aperte a tutti gli store fino a esaurimento posti (0 = senza limite).
  const postiPieni = evento?.max_partecipanti > 0 && iscritti.length >= evento.max_partecipanti
  // Aula chiusa (oltre 7 giorni dalla data): tranne l'Admin (e l'Admin EHS sulle aule EHS),
  // i partecipanti sono solo consultabili.
  const isAdmin = can(['admin'])
  const senzaLimiti = isAdmin || (!!evento?.is_ehs && can(['admin_ehs']))
  const aulaChiusa = !senzaLimiti && isAulaChiusa(evento?.data)
  // Admin e Admin EHS aggiungono partecipanti alle aule EHS anche oltre il massimo.
  const postiEsauriti = postiPieni && !(evento?.is_ehs && senzaLimiti)
  // HO sulle formazioni EHS: elenco visibile, nessuna modifica.
  const soloVisioneEHS = !!evento?.is_ehs && can(['ho'])
  // Area Manager: vede gli iscritti di tutte le aule, senza nessuna azione.
  const soloVisioneArea = can(['area'])
  const soloVisione = soloVisioneEHS || soloVisioneArea
  const nascondiDaAssegnare = (can(['store']) && isPastEvent) || aulaChiusa || soloVisione

  const handleAssegna = async (userId, datiAttestato) => {
    try {
      await api.post('/iscrizioni/', { evento: eventoId, user: userId, stato: 'iscritto',
        ...(datiAttestato ? { dati_attestato: datiAttestato } : {}) })
      toast.success('Partecipante aggiunto.')
      fetchData()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Errore.')
      if (datiAttestato) throw err
    }
  }
  // Aule EHS: prima dell'iscrizione si chiedono i dati per l'attestato.
  const procedi = (u) => (evento?.is_ehs ? setDatiPer({ persona: u, modo: 'iscrivi' }) : handleAssegna(u.id))
  const salvaDati = async (dati) => {
    const { persona, modo } = datiPer
    if (modo === 'iscrivi') await handleAssegna(persona.id, dati)
    else {
      await api.put('/ehs/dati-attestato/', { evento: eventoId, utente: persona.id, dati_attestato: dati })
      toast.success('Dati salvati: iscrizione completa.')
      setConDati(prev => new Set([...prev, persona.id]))
    }
    setDatiPer(null)
  }

  const avviaAssegna = async (u) => {
    if (evento?.is_ehs && evento.ehs_corso_id) {
      try {
        const { data } = await api.get('/ehs/verifica-partecipante/', {
          params: { utente: u.id, corso: evento.ehs_corso_id, evento: eventoId },
        })
        if (data.bloccato) {
          // Corso ancora valido: si rinnova solo negli ultimi 120 giorni prima della scadenza.
          toast.error(`${u.cognome} ${u.nome}: corso valido fino al ${new Date(data.scadenza_formazione).toLocaleDateString('it-IT')}. `
            + `Si può rinnovare con un'aula dal ${new Date(data.rinnovabile_dal).toLocaleDateString('it-IT')}.`, { duration: 6000 })
          return
        }
        if (data.valido) {
          setConfermaAssegna({ userId: u.id, persona: u, corsoNome: data.corso_nome, scadenza: data.scadenza_formazione })
          return
        }
      } catch {}
    }
    procedi(u)
  }

  const confermaEAssegna = () => {
    const persona = confermaAssegna?.persona
    setConfermaAssegna(null)
    if (persona) procedi(persona)
  }

  // Presenze: Admin e HO segnano V (partecipato) o X (assente); le scelte restano in
  // sospeso finché non si preme Salva, che le registra e aggiorna il report.
  const canMarcarePresenze = can(['admin', 'ho'])
  const [presenze, setPresenze] = useState({}) // { iscrizioneId: stato }
  const [salvataggio, setSalvataggio] = useState(false)
  const statoDi = (i) => presenze[i.id] ?? i.stato

  const segnaPresenza = (i, stato) => {
    // Un secondo clic sullo stesso simbolo lo annulla (torna "iscritto").
    const nuovo = statoDi(i) === stato ? 'iscritto' : stato
    setPresenze(prev => {
      const next = { ...prev }
      if (nuovo === i.stato) delete next[i.id]
      else next[i.id] = nuovo
      return next
    })
  }

  const handleSalva = async () => {
    const modifiche = Object.entries(presenze)
    setSalvataggio(true)
    try {
      await Promise.all(modifiche.map(([id, stato]) => api.patch(`/iscrizioni/${id}/`, { stato })))
      toast.success(modifiche.length ? 'Presenze salvate.' : 'Modifiche salvate.')
      navigate(paginaRitorno)
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Errore nel salvataggio delle presenze.')
      setPresenze({})
      fetchData()
    } finally {
      setSalvataggio(false)
    }
  }

  const handleEsci = () => {
    if (Object.keys(presenze).length && !window.confirm('Ci sono presenze non salvate. Uscire senza salvare?')) return
    navigate(paginaRitorno)
  }

  const handleElimina = async (iscrizioneId) => {
    if (!window.confirm('Rimuovere questo iscritto?')) return
    try {
      await api.delete(`/iscrizioni/${iscrizioneId}/`)
      toast.success('Rimosso.')
      fetchData()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Errore.')
    }
  }

  const canModify = (iscrizione) => {
    if (aulaChiusa || soloVisione) return false
    if (can(['admin', 'admin_ehs', 'ho', 'area'])) return true
    if (can(['store']) && iscrizione.store_id === user.store_id) return true
    return false
  }

  // Filtro per negozio sui collaboratori da assegnare (solo Admin).
  const negoziDisponibili = [...new Set(disponibili.map(u => u.store_nome).filter(Boolean))].sort()
  const filteredDisponibili = disponibili.filter(u =>
    (!filtroNegozio || u.store_nome === filtroNegozio) &&
    (search === '' || `${u.cognome} ${u.nome}`.toLowerCase().includes(search.toLowerCase()))
  )

  if (!eventoId) {
    return (
      <div>
        <h1 className="page-title">Gestione Partecipanti</h1>
        <div className="card"><div className="card-body" style={{ color: '#9CA3AF' }}>
          Seleziona un evento dall'Elenco Attività o dal Calendario.
        </div></div>
      </div>
    )
  }

  return (
    <div>
      {richiestaModal && (
        <RichiestaModal
          iscrizione={richiestaModal}
          onClose={() => setRichiestaModal(null)}
          onSuccess={() => { setRichiestaModal(null); fetchData() }}
        />
      )}

      {datiPer && (
        <DatiAttestatoModal persona={datiPer.persona} tipo={tipoDati} onConferma={salvaDati} onClose={() => setDatiPer(null)} />
      )}

      {confermaAssegna && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)',
          zIndex: 2800, display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{
            background: '#fff', borderRadius: 14, padding: 32, maxWidth: 440, width: '92%',
            boxShadow: '0 24px 80px rgba(0,0,0,0.4)', textAlign: 'center',
          }}>
            <div style={{ fontSize: 32, marginBottom: 10 }}>⚠️</div>
            <h2 style={{ margin: '0 0 16px', fontSize: 17, color: '#92400E' }}>
              Corso già effettuato e non ancora scaduto
            </h2>
            <p style={{ margin: '0 0 24px', fontSize: 14, color: '#374151' }}>
              Procedere alla nuova iscrizione?
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button className="btn" style={{ background: '#EF4444', color: '#fff', minWidth: 100 }}
                onClick={() => setConfermaAssegna(null)}>
                NO
              </button>
              <button className="btn" style={{ background: '#10B981', color: '#fff', minWidth: 140 }}
                onClick={confermaEAssegna}>
                SI, procedo
              </button>
            </div>
          </div>
        </div>
      )}

      <h1 className="page-title">
        Gestione Partecipanti
        {evento && (
          <span style={{ color: '#6B7280', fontWeight: 400, fontSize: '1rem', marginLeft: 12 }}>
            {evento.attivita_nome} — {evento.data}
          </span>
        )}
      </h1>

      {aulaChiusa && (
        <div style={{
          background: '#F3F4F6', border: '1px solid #D1D5DB', borderRadius: 8,
          padding: '10px 16px', marginBottom: 16, fontSize: 13, color: '#374151',
        }}>
          🔒 Aula chiusa: sono passati più di 7 giorni, i partecipanti sono solo consultabili.
        </div>
      )}

      {evento?.giornate?.length > 1 && (
        <div style={{
          background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 8,
          padding: '10px 16px', marginBottom: 16, fontSize: 13, color: '#1E3A8A',
        }}>
          <div style={{ marginBottom: 6 }}>
            Formazione su {evento.giornate.length} giornate: l'iscrizione vale per tutte. Le presenze si segnano giornata
            per giornata; chi non è presente a tutte risulta <strong>Parziale</strong> e non conta come partecipato.
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {evento.giornate.map((g, i) => (
              <button key={g.id} type="button" disabled={String(g.id) === String(eventoId)}
                className={`btn btn-sm ${String(g.id) === String(eventoId) ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => navigate(`/iscrizioni?evento=${g.id}`)}>
                Giornata {i + 1} · {new Date(`${g.data}T12:00:00`).toLocaleDateString('it-IT')}
              </button>
            ))}
          </div>
        </div>
      )}

      {soloVisioneArea && (
        <div style={{
          background: '#F3F4F6', border: '1px solid #D1D5DB', borderRadius: 8,
          padding: '10px 16px', marginBottom: 16, fontSize: 13, color: '#374151',
        }}>
          👁 Il tuo profilo può solo visualizzare i partecipanti.
        </div>
      )}

      {soloVisioneEHS && !aulaChiusa && (
        <div style={{
          background: '#F3F4F6', border: '1px solid #D1D5DB', borderRadius: 8,
          padding: '10px 16px', marginBottom: 16, fontSize: 13, color: '#374151',
        }}>
          👁 Formazione EHS: il tuo profilo può solo visualizzare i partecipanti.
        </div>
      )}

      {can(['store']) && isWithin20Days && !isPastEvent && (
        <div style={{
          background: '#FEF3C7', border: '1px solid #F59E0B', borderRadius: 8,
          padding: '10px 16px', marginBottom: 16, fontSize: 13, color: '#92400E',
          display: 'flex', alignItems: 'center', gap: 8,
        }}>
          <span style={{ fontSize: 16 }}>⚠</span>
          <span>
            Mancano <strong>{daysUntilEvent} giorni</strong> all'evento.
            Le cancellazioni richiedono approvazione da Admin/HO.
          </span>
        </div>
      )}

      {loading ? (
        <div className="loading-center"><div className="spinner" /></div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: nascondiDaAssegnare ? '1fr' : '1fr 1fr', gap: 20 }}>
          {/* Iscritti */}
          <div className="card">
            <div className="card-header" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              Iscritti
              <span className="badge badge-neutral">{iscritti.length}</span>
              {evento?.is_ehs && (() => {
                // Minimo effettivo dal backend: 0 = formazione online, si svolge a prescindere.
                const minimo = evento.ehs_partecipanti_min ?? 3
                const sotto = minimo > 0 && iscritti.length < minimo
                return (
                  <span title={minimo > 0 ? 'Sotto il minimo la formazione viene cancellata in automatico' : 'Formazione online: nessun minimo'}
                    style={{ fontSize: 12, fontWeight: 600, color: sotto ? '#DC2626' : '#065F46' }}>
                    {minimo > 0 ? `min ${minimo}` : 'nessun minimo (online)'}
                    {evento.max_partecipanti > 0 ? ` · max ${evento.max_partecipanti}` : ''}
                    {sotto && ' ⚠️ sotto il minimo'}
                  </span>
                )
              })()}
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                {evento && iscritti.length > 0 && (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      downloadPdf(evento, iscritti)
                      // Resta traccia nell'Audit Log (il PDF si genera nel browser).
                      api.post('/users/audit/download/', {
                        tipo: 'pdf_iscritti', oggetto_id: evento.id,
                        oggetto: `${evento.attivita_nome || 'Formazione'} — ${evento.data || ''} (${iscritti.length} iscritti)`,
                      }).catch(() => {})
                    }}
                    title="Scarica lista iscritti in PDF"
                  >
                    ⬇ PDF
                  </button>
                )}
                {!aulaChiusa && !soloVisione && (
                  <button className="btn btn-primary btn-sm" disabled={salvataggio} onClick={handleSalva}>
                    {salvataggio ? 'Salvataggio...' : 'Salva'}
                  </button>
                )}
                <button
                  className="btn btn-sm"
                  style={{ background: '#EF4444', color: '#fff', border: 'none' }}
                  onClick={handleEsci}
                >
                  Esci
                </button>
              </div>
            </div>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr><th>Store</th><th>Nome</th><th>Stato</th><th></th></tr>
                </thead>
                <tbody>
                  {iscritti.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', color: '#9CA3AF', padding: 24 }}>
                        Nessun iscritto
                      </td>
                    </tr>
                  ) : iscritti.map(i => {
                    const editable = canModify(i)
                    return (
                      <tr key={i.id} style={!editable ? { opacity: 0.7 } : {}}>
                        <td>
                          <span className="badge badge-neutral">{i.store_nome || '—'}</span>
                        </td>
                        <td>
                          {i.user_cognome} {i.user_nome}<BadgeLA attivo={i.user_long_absence} /><BadgeTMT userId={i.user} />
                          {evento?.is_ehs && !conDati.has(i.user) && i.stato === 'iscritto' && (
                            <span title={tipoDati === 'ELEARNING' ? "Manca l'email per l'e-learning" : "Manca il codice fiscale per l'attestato"}
                              style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, color: '#B91C1C', background: '#FEF2F2',
                                border: '1px solid #FCA5A5', borderRadius: 4, padding: '1px 6px' }}>
                              Dati iscrizione mancanti
                              {editable && !soloVisione && (
                                <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: 4, padding: '0 4px', fontSize: 10 }}
                                  onClick={() => setDatiPer({ persona: { id: i.user, cognome: i.user_cognome, nome: i.user_nome }, modo: 'completa' })}>
                                  Completa
                                </button>
                              )}
                            </span>
                          )}
                          {i.esito_edizione === 'parziale' && (
                            <span title="Non presente a tutte le giornate: non conta come partecipato"
                              style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, color: '#92400E', background: '#FEF3C7',
                                border: '1px solid #F59E0B', borderRadius: 4, padding: '1px 6px' }}>Parziale</span>
                          )}
                        </td>
                        <td>
                          {editable && canMarcarePresenze ? (
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                              <PresenzaButton simbolo="✓" colore="#10B981" titolo="Partecipato"
                                attivo={statoDi(i) === 'partecipato'} onClick={() => segnaPresenza(i, 'partecipato')} />
                              <PresenzaButton simbolo="✕" colore="#EF4444" titolo="Non presente"
                                attivo={statoDi(i) === 'assente'} onClick={() => segnaPresenza(i, 'assente')} />
                              {presenze[i.id] && (
                                <span title="Da salvare" style={{ fontSize: 10, color: '#D97706', fontWeight: 700 }}>●</span>
                              )}
                            </div>
                          ) : (
                            <span className={`badge badge-${STATO_BADGE[i.stato]}`}>
                              {STATO_LABELS[i.stato]}
                            </span>
                          )}
                        </td>
                        <td>
                          {editable && (() => {
                            // Eliminare un iscritto: solo Admin (gli altri ruoli di sede segnano solo le presenze).
                            if (senzaLimiti) return <CestinoButton onClick={() => handleElimina(i.id)} />
                            if (can(['admin_ehs', 'ho', 'area'])) return null
                            if (i.richiesta_pendente_id) {
                              return (
                                <span style={{
                                  fontSize: 11, fontWeight: 700, padding: '2px 8px',
                                  borderRadius: 4, background: '#FEF3C7', color: '#92400E',
                                  border: '1px solid #F59E0B',
                                }}>⏳ In attesa di cancellazione da admin</span>
                              )
                            }
                            if (isPastEvent) {
                              return (
                                <span style={{ fontSize: 11, color: '#9CA3AF', fontStyle: 'italic' }}>
                                  Evento concluso
                                </span>
                              )
                            }
                            if (isWithin20Days) {
                              return (
                                <button
                                  className="btn btn-sm"
                                  style={{ background: '#FEF3C7', color: '#92400E', border: '1px solid #F59E0B', whiteSpace: 'nowrap' }}
                                  onClick={() => setRichiestaModal(i)}
                                >⚠ Richiedi cancellazione</button>
                              )
                            }
                            // Prima della soglia (12 giorni, 3 per l'EHS) lo store toglie l'iscritto direttamente.
                            return <CestinoButton onClick={() => handleElimina(i.id)} />
                          })()}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Da assegnare */}
          <div className="card" style={nascondiDaAssegnare ? { display: 'none' } : {}}>
            <div className="card-header">
              Da assegnare
              {isAdmin && (
                <select
                  className="form-control"
                  style={{ maxWidth: 200, fontWeight: 400, fontSize: '13px' }}
                  value={filtroNegozio}
                  onChange={e => setFiltroNegozio(e.target.value)}
                >
                  <option value="">Tutti i negozi</option>
                  {negoziDisponibili.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              )}
              <input
                className="form-control"
                style={{ maxWidth: 200, fontWeight: 400, fontSize: '13px' }}
                placeholder="Cerca..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            {postiEsauriti && (
              <div style={{ fontSize: 13, color: '#991B1B', background: '#FEE2E2', padding: '8px 16px' }}>
                Posti esauriti: tutti i {evento.max_partecipanti} posti sono occupati.
              </div>
            )}
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr><th>Store</th><th>Nome</th><th></th></tr>
                </thead>
                <tbody>
                  {filteredDisponibili.length === 0 ? (
                    <tr>
                      <td colSpan={3} style={{ textAlign: 'center', color: '#9CA3AF', padding: 24 }}>
                        Nessun collaboratore disponibile
                      </td>
                    </tr>
                  ) : filteredDisponibili.map(u => (
                    <tr key={u.id}>
                      <td><span className="badge badge-neutral">{u.store_nome || '—'}</span></td>
                      <td>{u.cognome} {u.nome}<BadgeLA attivo={u.long_absence} /><BadgeTMT userId={u.id} /></td>
                      <td>
                        <button className="btn btn-primary btn-sm" disabled={postiEsauriti} onClick={() => avviaAssegna(u)}>
                          + Assegna
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
