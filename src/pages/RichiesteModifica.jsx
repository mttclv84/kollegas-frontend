import { useState, useEffect } from 'react'
import api, { EVENTO_AGGIORNA_PALLINI } from '../api/client'
import { useAuth } from '../context/AuthContext'
import toast from 'react-hot-toast'
import EHSSessioneModal from '../components/ehs/EHSSessioneModal'
import { Link } from 'react-router-dom'
import { usePromemoriaAdmin } from '../utils/promemoria'
import './EHS.css'

const STATO_CFG = {
  pending:   { label: 'In attesa',  bg: '#DBEAFE', color: '#1E40AF' },
  approvata: { label: 'Approvata',  bg: '#D1FAE5', color: '#065F46' },
  rifiutata: { label: 'Rifiutata',  bg: '#FEE2E2', color: '#991B1B' },
}

function StatoBadge({ stato }) {
  const cfg = STATO_CFG[stato] || STATO_CFG.pending
  return (
    <span style={{
      background: cfg.bg, color: cfg.color,
      borderRadius: 4, padding: '2px 8px', fontSize: 11, fontWeight: 700,
    }}>{cfg.label}</span>
  )
}

// Fornitori secondari ed eccezionali in attesa di validazione: si decidono dal dettaglio della richiesta.
function FornitoriDaValidare() {
  const [sessioni, setSessioni] = useState([])
  const [aperta, setAperta] = useState(null)
  const carica = () => {
    api.get('/ehs/sessioni/', { params: { stato: 'IN_APPROVAZIONE' } }).then(({ data }) => setSessioni(data)).catch(() => {})
  }
  useEffect(carica, [])

  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="card-header">
        Fornitori da validare <span className="badge badge-neutral">{sessioni.length}</span>
      </div>
      {sessioni.length === 0 ? (
        <div className="card-body" style={{ color: '#9CA3AF' }}>Nessun fornitore da validare.</div>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr><th>Negozio</th><th>Corso</th><th>Fornitore richiesto</th><th>Tipo</th><th>Data richiesta</th><th></th></tr>
            </thead>
            <tbody>
              {sessioni.map(s => (
                <tr key={s.id}>
                  <td><span className="badge badge-neutral">{s.negozio_nome}</span></td>
                  <td style={{ fontWeight: 600 }}>{s.corso_nome}</td>
                  <td>{s.fornitore_richiesto_nome}</td>
                  <td>{s.fornitore_secondario ? 'Fornitore secondario' : 'Fuori perimetro'}</td>
                  <td style={{ whiteSpace: 'nowrap', color: '#6B7280', fontSize: 12 }}>
                    {new Date(s.creata_il).toLocaleDateString('it-IT')}
                  </td>
                  <td><button className="btn btn-primary btn-sm" onClick={() => setAperta(s.id)}>Valuta</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {aperta && (
        <EHSSessioneModal sessioneId={aperta} onClose={() => setAperta(null)} onChanged={carica} />
      )}
    </div>
  )
}

// Formazioni EHS svolte ma non registrate, segnalate dagli store dal Panel:
// approvate, entrano nel registro.
function InserimentiDaApprovare() {
  const [richieste, setRichieste] = useState([])
  const [busy, setBusy] = useState(null)
  const carica = () => {
    api.get('/ehs/richieste-inserimento/', { params: { stato: 'pending' } }).then(({ data }) => setRichieste(data)).catch(() => {})
  }
  useEffect(carica, [])

  const decidi = async (r, azione) => {
    const cosa = `${r.corso_nome} del ${new Date(r.data).toLocaleDateString('it-IT')} per ${r.utente_nome}`
    if (!window.confirm(azione === 'approva' ? `Registrare ${cosa}?` : `Rifiutare l'inserimento di ${cosa}?`)) return
    setBusy(r.id)
    try {
      await api.post(`/ehs/richieste-inserimento/${r.id}/`, { azione })
      toast.success(azione === 'approva' ? 'Formazione registrata.' : 'Richiesta rifiutata.')
      carica()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Errore.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="card-header">
        Inserimenti manuali di formazione da approvare <span className="badge badge-neutral">{richieste.length}</span>
      </div>
      {richieste.length === 0 ? (
        <div className="card-body" style={{ color: '#9CA3AF' }}>Nessun inserimento da approvare.</div>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr><th>Negozio</th><th>Persona</th><th>Formazione</th><th>Data svolta</th><th>Motivazione</th><th>Richiesta il</th><th>Azioni</th></tr>
            </thead>
            <tbody>
              {richieste.map(r => (
                <tr key={r.id}>
                  <td>
                    <span className="badge badge-neutral">{r.negozio_nome || '—'}</span>
                    {r.richiedente_profilo && (
                      <div style={{ fontSize: 11, color: '#047857', marginTop: 3 }}>
                        {r.richiedente_profilo}: {r.richiedente_nome}
                      </div>
                    )}
                  </td>
                  <td style={{ fontWeight: 600 }}>
                    {r.utente_nome}
                    {r.utente_ruolo && <div style={{ fontWeight: 400, fontSize: 12, color: '#6B7280' }}>{r.utente_ruolo}</div>}
                  </td>
                  <td>{r.corso_nome}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{new Date(r.data).toLocaleDateString('it-IT')}</td>
                  <td style={{ maxWidth: 260, fontSize: 13, color: '#374151' }}>{r.motivazione}</td>
                  <td style={{ whiteSpace: 'nowrap', color: '#6B7280', fontSize: 12 }}>
                    {new Date(r.created_at).toLocaleDateString('it-IT')}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'nowrap' }}>
                      <button className="btn btn-sm" disabled={busy === r.id} onClick={() => decidi(r, 'approva')}
                        style={{ background: '#D1FAE5', color: '#065F46', border: '1px solid #6EE7B7', whiteSpace: 'nowrap' }}>
                        ✓ Approva
                      </button>
                      <button className="btn btn-sm" disabled={busy === r.id} onClick={() => decidi(r, 'rifiuta')}
                        style={{ background: '#FEE2E2', color: '#991B1B', border: '1px solid #FCA5A5', whiteSpace: 'nowrap' }}>
                        ✕ Rifiuta
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// Disattivazioni di attività del catalogo chieste dagli HO: le approva o rifiuta l'Admin.
function DisattivazioniDaApprovare() {
  const [richieste, setRichieste] = useState([])
  const [busy, setBusy] = useState(null)
  const carica = () => {
    api.get('/richieste-disattivazione-attivita/').then(({ data }) => setRichieste(data)).catch(() => {})
  }
  useEffect(carica, [])

  const decidi = async (r, azione) => {
    const domanda = azione === 'approva'
      ? `Disattivare "${r.attivita_nome}"? Non sarà più selezionabile per nuovi eventi e passerà in Disattivati > Corsi disattivati. Eventi, iscrizioni e statistiche restano.`
      : `Rifiutare la richiesta di disattivare "${r.attivita_nome}"? L'attività resta attiva.`
    if (!window.confirm(domanda)) return
    setBusy(r.id)
    try {
      await api.post(`/richieste-disattivazione-attivita/${r.id}/`, { azione })
      toast.success(azione === 'approva' ? 'Attività disattivata.' : 'Richiesta rifiutata.')
      carica()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Errore.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="card-header">
        Disattivazioni attività da approvare <span className="badge badge-neutral">{richieste.length}</span>
      </div>
      {richieste.length === 0 ? (
        <div className="card-body" style={{ color: '#9CA3AF' }}>Nessuna disattivazione da approvare.</div>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr><th>Attività</th><th>Richiesta da</th><th>Data richiesta</th><th>Azioni</th></tr>
            </thead>
            <tbody>
              {richieste.map(r => (
                <tr key={r.id}>
                  <td style={{ fontWeight: 600 }}>{r.attivita_nome}</td>
                  <td>{r.richiedente_nome || '—'}</td>
                  <td style={{ whiteSpace: 'nowrap', color: '#6B7280', fontSize: 12 }}>
                    {new Date(r.created_at).toLocaleDateString('it-IT')}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'nowrap' }}>
                      <button className="btn btn-sm" disabled={busy === r.id} onClick={() => decidi(r, 'approva')}
                        style={{ background: '#D1FAE5', color: '#065F46', border: '1px solid #6EE7B7', whiteSpace: 'nowrap' }}>
                        ✓ Approva disattivazione
                      </button>
                      <button className="btn btn-sm" disabled={busy === r.id} onClick={() => decidi(r, 'rifiuta')}
                        style={{ background: '#FEE2E2', color: '#991B1B', border: '1px solid #FCA5A5', whiteSpace: 'nowrap' }}>
                        ✕ Rifiuta
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// Documenti caricati da più di 24 ore: il negozio chiede all'Admin di eliminarli (17/12/2026).
function EliminazioniDocumenti() {
  const [richieste, setRichieste] = useState([])
  const [busy, setBusy] = useState(null)
  const carica = () => { api.get('/richieste-eliminazione-documenti/').then(({ data }) => setRichieste(data)).catch(() => {}) }
  useEffect(carica, [])
  const decidi = async (r, azione) => {
    const domanda = azione === 'approva'
      ? `Eliminare definitivamente "${r.documento}" di ${r.persona}? Non si potrà recuperare.`
      : `Rifiutare la richiesta? Il documento "${r.documento}" resta.`
    if (!window.confirm(domanda)) return
    setBusy(r.id)
    try {
      await api.post(`/richieste-eliminazione-documenti/${r.id}/`, { azione })
      toast.success(azione === 'approva' ? 'Documento eliminato.' : 'Richiesta rifiutata.')
      carica()
    } catch (err) { toast.error(err.response?.data?.detail || 'Errore.') } finally { setBusy(null) }
  }
  if (!richieste.length) return null
  return (
    <div className="card" style={{ marginBottom: 20, border: '1px solid #F59E0B' }}>
      <div className="card-header">
        Eliminazione documenti da approvare <span className="badge badge-neutral">{richieste.length}</span>
      </div>
      <div className="table-wrapper"><table>
        <thead><tr><th>Documento</th><th>Persona</th><th>Motivo</th><th>Richiesta da</th><th>Data</th><th>Azioni</th></tr></thead>
        <tbody>{richieste.map(r => (
          <tr key={r.id}>
            <td style={{ fontWeight: 600 }}>📄 {r.documento}</td>
            <td>{r.persona}</td>
            <td style={{ fontSize: 12.5 }}>{r.motivo}</td>
            <td style={{ fontSize: 12 }}>{r.richiedente}</td>
            <td style={{ whiteSpace: 'nowrap', color: '#6B7280', fontSize: 12 }}>{new Date(r.created_at).toLocaleDateString('it-IT')}</td>
            <td><div style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-sm" disabled={busy === r.id} onClick={() => decidi(r, 'approva')}
                style={{ background: '#D1FAE5', color: '#065F46', border: '1px solid #6EE7B7', whiteSpace: 'nowrap' }}>✓ Elimina</button>
              <button className="btn btn-sm" disabled={busy === r.id} onClick={() => decidi(r, 'rifiuta')}
                style={{ background: '#FEE2E2', color: '#991B1B', border: '1px solid #FCA5A5', whiteSpace: 'nowrap' }}>✕ Rifiuta</button>
            </div></td>
          </tr>
        ))}</tbody>
      </table></div>
    </div>
  )
}

// Richieste sulle mie formazioni gestite da un'altra persona del gruppo (o dall'Admin): restano qui
// con chi le ha gestite e i dettagli, finché l'autore non clicca "Visto".
function GestiteDaAltri() {
  const [righe, setRighe] = useState([])
  const carica = () => {
    api.get('/richieste-cancellazione/', { params: { da_vedere: 1 } }).then(({ data }) => setRighe(data)).catch(() => {})
  }
  useEffect(carica, [])
  if (!righe.length) return null

  const visto = async (r) => {
    try {
      await api.post(`/richieste-cancellazione/${r.id}/visto/`)
      setRighe(rs => rs.filter(x => x.id !== r.id))
      window.dispatchEvent(new Event(EVENTO_AGGIORNA_PALLINI))
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Errore.')
    }
  }

  return (
    <div className="card" style={{ marginBottom: 20, borderLeft: '4px solid #2563EB' }}>
      <div className="card-header">
        Richieste sulle tue attività gestite da altri <span className="badge badge-neutral">{righe.length}</span>
      </div>
      <div className="table-wrapper">
        <table>
          <thead>
            <tr><th>Gestita da</th><th>Esito</th><th>Partecipante</th><th>Attività</th><th>Data evento</th><th>Richiesta da</th><th>Motivazione</th><th></th></tr>
          </thead>
          <tbody>
            {righe.map(r => (
              <tr key={r.id}>
                <td style={{ fontWeight: 600 }}>
                  {r.processed_by_nome || '—'}
                  <div style={{ fontWeight: 400, fontSize: 11, color: '#6B7280' }}>
                    {r.processed_at ? new Date(r.processed_at).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                  </div>
                </td>
                <td><StatoBadge stato={r.stato} /></td>
                <td style={{ fontWeight: 600 }}>{r.partecipante_nome || '—'}</td>
                <td>{r.attivita_nome || '—'}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{r.evento_data || '—'}</td>
                <td style={{ fontSize: 12 }}>
                  <span className="badge badge-neutral">{r.richiedente_store || '—'}</span>
                  {r.richiedente_nome && <div style={{ color: '#6B7280', marginTop: 3 }}>{r.richiedente_profilo ? `${r.richiedente_profilo}: ` : ''}{r.richiedente_nome}</div>}
                </td>
                <td style={{ maxWidth: 240, fontSize: 13, color: '#374151' }}>{r.motivazione}</td>
                <td><button className="btn btn-sm btn-secondary" onClick={() => visto(r)}>✓ Visto</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// Promemoria per l'Admin: le richieste in attesa nelle altre sezioni, con il link per andarci.
function PromemoriaAltreSezioni() {
  const voci = usePromemoriaAdmin(true)
  if (!voci.length) return null
  return (
    <div className="card" style={{ marginBottom: 16, borderLeft: '4px solid #DC2626' }}>
      <div className="card-header" style={{ fontSize: 13 }}>📌 Promemoria: richieste in attesa nelle altre sezioni</div>
      <div style={{ padding: '6px 14px 10px', display: 'grid', gap: 6 }}>
        {voci.map(v => (
          <div key={v.chiave} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
            <span style={{ background: '#DC2626', color: '#fff', borderRadius: 10, minWidth: 22, textAlign: 'center', fontWeight: 700, fontSize: 11.5, padding: '1px 6px' }}>{v.n}</span>
            <span style={{ flex: 1 }}>{v.label}</span>
            <Link to={v.to} className="btn btn-sm btn-secondary">Vai →</Link>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function RichiesteModifica({ ambito = 'altro' }) {
  const { can } = useAuth()
  const isEHS = ambito === 'ehs'
  // Le richieste EHS le valida l'EHS Admin, le altre Admin/HO; l'Admin vede e decide entrambe.
  const isAdminHO = can(isEHS ? ['admin', 'admin_ehs'] : ['admin', 'ho'])

  const [richieste, setRichieste] = useState([])
  const [loading, setLoading] = useState(true)
  const [filtroStato, setFiltroStato] = useState(isAdminHO ? 'pending' : '')
  const [processing, setProcessing] = useState(null)

  const fetchRichieste = async () => {
    setLoading(true)
    try {
      const params = { ambito }
      if (filtroStato) params.stato = filtroStato
      const { data } = await api.get('/richieste-cancellazione/', { params })
      setRichieste(data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchRichieste() }, [filtroStato, ambito])

  const handleProcess = async (id, stato) => {
    if (!window.confirm(`Vuoi ${stato === 'approvata' ? 'approvare' : 'rifiutare'} questa richiesta?`)) return
    setProcessing(id)
    try {
      await api.patch(`/richieste-cancellazione/${id}/`, { stato })
      toast.success(stato === 'approvata' ? 'Richiesta approvata. Iscritto rimosso.' : 'Richiesta rifiutata.')
      fetchRichieste()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Errore.')
    } finally {
      setProcessing(null)
    }
  }

  return (
    <div className={isEHS ? 'ehs-section' : undefined}>
      <h1 className="page-title">🔔 Richieste di Modifica{isEHS ? ' EHS' : ''}</h1>

      {!isEHS && can(['admin']) && <PromemoriaAltreSezioni />}
      {!isEHS && <GestiteDaAltri />}

      {isEHS && <FornitoriDaValidare />}
      {isEHS && <InserimentiDaApprovare />}
      {!isEHS && can(['admin']) && <EliminazioniDocumenti />}
      {!isEHS && can(['admin']) && <DisattivazioniDaApprovare />}
      {!isEHS && can(['admin']) && <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>Cancellazioni di iscritti</h3>}
      {isEHS && <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>Cancellazioni di iscritti a formazioni EHS</h3>}

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-body">
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <label className="form-label" style={{ marginBottom: 0, whiteSpace: 'nowrap' }}>Filtra per stato:</label>
            <select
              className="form-control"
              style={{ maxWidth: 180 }}
              value={filtroStato}
              onChange={e => setFiltroStato(e.target.value)}
            >
              {isAdminHO && <option value="pending">In attesa</option>}
              <option value="">Tutte</option>
              <option value="approvata">Approvate</option>
              <option value="rifiutata">Rifiutate</option>
            </select>
          </div>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <div className="loading-center"><div className="spinner" /></div>
        ) : richieste.length === 0 ? (
          <div className="card-body" style={{ color: '#9CA3AF', textAlign: 'center', padding: 40 }}>
            {filtroStato === 'pending' ? 'Nessuna richiesta in attesa.' : 'Nessuna richiesta trovata.'}
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  {isAdminHO && <th>Store</th>}
                  <th>Partecipante</th>
                  <th>Attività</th>
                  <th>Data evento</th>
                  <th>Motivazione</th>
                  <th>Stato</th>
                  <th>Data richiesta</th>
                  {isAdminHO && <th>Azioni</th>}
                </tr>
              </thead>
              <tbody>
                {richieste.map(r => (
                  <tr key={r.id}>
                    <td style={{ color: '#9CA3AF', fontSize: 12 }}>#{r.id}</td>
                    {isAdminHO && (
                      <td>
                        <span className="badge badge-neutral">{r.richiedente_store || '—'}</span>
                        {r.richiedente_profilo && (
                          <div style={{ fontSize: 11, color: '#047857', marginTop: 3 }}>
                            {r.richiedente_profilo}: {r.richiedente_nome}
                          </div>
                        )}
                      </td>
                    )}
                    <td style={{ fontWeight: 600 }}>{r.partecipante_nome || '—'}</td>
                    <td>{r.attivita_nome || '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{r.evento_data || '—'}</td>
                    <td style={{ maxWidth: 260, fontSize: 13, color: '#374151' }}>
                      {r.motivazione}
                    </td>
                    <td>
                      <StatoBadge stato={r.stato} />
                      {r.processed_by_nome && (
                        <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 2 }}>
                          da {r.processed_by_nome}
                        </div>
                      )}
                    </td>
                    <td style={{ whiteSpace: 'nowrap', color: '#6B7280', fontSize: 12 }}>
                      {r.created_at ? new Date(r.created_at).toLocaleDateString('it-IT') : '—'}
                    </td>
                    {isAdminHO && (
                      <td>
                        {r.stato === 'pending' && (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'nowrap' }}>
                            <button
                              className="btn btn-sm"
                              style={{ background: '#D1FAE5', color: '#065F46', border: '1px solid #6EE7B7', whiteSpace: 'nowrap' }}
                              disabled={processing === r.id}
                              onClick={() => handleProcess(r.id, 'approvata')}
                            >✓ Approva cancellazione</button>
                            <button
                              className="btn btn-sm"
                              style={{ background: '#FEE2E2', color: '#991B1B', border: '1px solid #FCA5A5', whiteSpace: 'nowrap' }}
                              disabled={processing === r.id}
                              onClick={() => handleProcess(r.id, 'rifiutata')}
                            >✕ Rifiuta cancellazione</button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
