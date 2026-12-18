import FotoZoom from '../components/ui/FotoZoom'
import { urlMedia } from '../utils/media'
import { useState, useEffect, useCallback } from 'react'
import BadgeTMT from '../components/ui/BadgeTMT'
import api from '../api/client'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'
import './Mapping.css'

const RUOLO_CONFIG = {
  'Store Manager':              { header: '#F59E0B', badge: '#92400E', order: 1 },
  'Assistant Manager':          { header: '#E91E8C', badge: '#9D174D', order: 2 },
  'Department Manager':         { header: '#6B7280', badge: '#374151', order: 3 },
  'Visual Manager':             { header: '#10B981', badge: '#065F46', order: 4 },
  'Team Manager':               { header: '#7C4DFF', badge: '#5B21B6', order: 5 },
  'GWU RA-TM':                  { header: '#F97316', badge: '#9A3412', order: 6 },
  'P&C Store Business Partner': { header: '#E91E8C', badge: '#9D174D', order: 7 },
  'P&C Admin':                  { header: '#3F51B5', badge: '#1E40AF', order: 8 },
  'Stage P&C':                  { header: '#3F51B5', badge: '#1E40AF', order: 9 },
  'P&C Coordinator':            { header: '#3F51B5', badge: '#1E40AF', order: 10 },
}

// Il commento lo modificano Admin, HO e Store (del proprio negozio); gli altri profili lo leggono.
const PUO_MODIFICARE_COMMENTO = ['admin', 'ho', 'store']

function CommentoEditPopup({ data, onChange, onSave, onDelete, onClose }) {
  const { can } = useAuth()
  if (!data) return null
  const solaLettura = !can(PUO_MODIFICARE_COMMENTO)
  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
      zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center',
    }} onClick={onClose}>
      <div style={{
        background: '#fff', borderRadius: 12, padding: 28, maxWidth: 420, width: '92%',
        boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
      }} onClick={e => e.stopPropagation()}>
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 14, color: '#111827' }}>
          Commento — {data.user.cognome} {data.user.nome}
        </div>
        {solaLettura ? (
          <div style={{ marginBottom: 16, fontSize: 14, color: data.text ? '#374151' : '#9CA3AF', whiteSpace: 'pre-wrap',
            background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: 8, padding: '10px 12px', minHeight: 60 }}>
            {data.text || 'Nessun commento.'}
          </div>
        ) : (
          <textarea
            className="form-control"
            rows={4}
            value={data.text}
            onChange={e => onChange(e.target.value)}
            placeholder="Scrivi un commento..."
            autoFocus
            style={{ marginBottom: 16, resize: 'vertical' }}
          />
        )}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {solaLettura ? (
            <button className="btn btn-secondary btn-sm" onClick={onClose} autoFocus>Chiudi</button>
          ) : (
            <>
              {data.user.commento_mapping && (
                <button className="btn btn-danger btn-sm" onClick={onDelete}>Elimina commento</button>
              )}
              <button className="btn btn-secondary btn-sm" onClick={onClose}>Annulla</button>
              <button className="btn btn-primary btn-sm" onClick={onSave}>Salva</button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// "+" sulla foto (17/12/2026): Admin, HO e Store (del proprio negozio) cambiano la foto al volo.
function CambiaFoto({ user, onFoto }) {
  const [invio, setInvio] = useState(false)
  const scegli = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) { toast.error('Scegli una foto (JPG o PNG).'); return }
    setInvio(true)
    const fd = new FormData()
    fd.append('foto', file)
    try {
      const { data } = await api.post(`/users/${user.id}/foto/`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      onFoto(user.id, data.foto); toast.success('Foto aggiornata.')
    } catch (err) { toast.error(err.response?.data?.detail || 'Foto non caricata.') } finally { setInvio(false) }
  }
  return (
    <label className="mapping-foto-piu" title={user.foto ? 'Cambia foto' : 'Aggiungi foto'}>
      {invio ? '…' : '+'}
      <input type="file" accept="image/*" onChange={scegli} disabled={invio} style={{ display: 'none' }} />
    </label>
  )
}

const dataBreve = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '')

function Avatar({ user, onEditComment, onFoto, previsto }) {
  const { can, user: io } = useAuth()
  const modifica = can(PUO_MODIFICARE_COMMENTO) && !previsto
  const cambiaFoto = modifica && !io?.sola_lettura
  const cambi = user.cambi_previsti || []
  return (
    <div className={`mapping-card ${user.long_absence ? 'long-absence' : ''}`}>
      <div className="mapping-avatar">
        {user.foto
          ? <FotoZoom src={urlMedia(user.foto)} nome={`${user.cognome} ${user.nome}`} />
          : <div className="avatar-initials">{(user.cognome?.[0] || '') + (user.nome?.[0] || '')}</div>
        }
        {user.long_absence && <span className="absence-badge" title="Long Absence">!</span>}
        {cambiaFoto && <CambiaFoto user={user} onFoto={onFoto} />}
      </div>
      <div className="mapping-name">{user.cognome} {user.nome}<BadgeTMT userId={user.id} /></div>
      {cambi.length > 0 && (
        <div title={cambi.map(c => `${dataBreve(c.data)}: ${c.testo}`).join('\n')}
          style={{ fontSize: 10.5, fontWeight: 700, color: '#9A3412', background: '#FFEDD5', borderRadius: 6, padding: '1px 6px', marginTop: 2 }}>
          {user.arriva ? '➜ arriva' : '🔄 cambia'} dal {dataBreve(cambi[cambi.length - 1].data)}
        </div>
      )}
      {!previsto && <button
        className="comment-bubble-btn"
        onClick={() => onEditComment(user)}
        title={modifica ? (user.commento_mapping ? 'Modifica commento' : 'Aggiungi commento') : (user.commento_mapping ? 'Leggi commento' : 'Nessun commento')}
        style={{
          opacity: user.commento_mapping ? 1 : 0.35,
          background: user.commento_mapping ? '#DBEAFE' : 'transparent',
          borderRadius: 6,
        }}
      >
        💬
      </button>}
    </div>
  )
}

function VacancyCard() {
  return (
    <div className="mapping-card vacancy">
      <div className="mapping-avatar">
        <div className="avatar-vacancy">?</div>
      </div>
      <div className="mapping-name" style={{ color: '#9CA3AF' }}>Vacancy</div>
    </div>
  )
}

function RuoloGruppo({ ruolo, utenti, cluster, onEditComment, onFoto, previsto }) {
  const cfg = RUOLO_CONFIG[ruolo] || { header: '#6B7280', badge: '#374151', order: 99 }
  const target = cluster?.[ruolo] ?? 0
  const attivi = utenti.filter(u => !u.long_absence).length
  const vacancies = Math.max(0, target - attivi)

  return (
    <div className="mapping-group">
      <div className="mapping-group-header" style={{ background: cfg.header }}>
        <span>{ruolo}</span>
        <span className="group-count">{utenti.length}{target > 0 ? `/${target}` : ''}</span>
      </div>
      <div className="mapping-cards-row">
        {utenti.map(u => <Avatar key={u.id} user={u} onEditComment={onEditComment} onFoto={onFoto} previsto={previsto} />)}
        {Array.from({ length: vacancies }).map((_, i) => <VacancyCard key={`vac-${i}`} />)}
        {utenti.length === 0 && vacancies === 0 && (
          <div className="mapping-empty">Nessun collaboratore</div>
        )}
      </div>
    </div>
  )
}

const CLUSTER_KEYS = {
  'Store Manager': 'store_managers',
  'Assistant Manager': 'assistant_managers',
  'Department Manager': 'department_managers',
  'Team Manager': 'team_managers',
  'Visual Manager': 'visual_managers',
}

// Mapping previsionale (18/12/2026): come sarà il Mapping a una data, con i cambi già decisi
// (spostamenti comunicati, nomine e trasferimenti GWU). Solo Admin e chi ha l'accesso; sola lettura.
function AccessiPrevisionale() {
  const [cerca, setCerca] = useState('')
  const [righe, setRighe] = useState([])
  const carica = useCallback(() => {
    api.get('/matrix/accessi-previsionale/', { params: cerca.trim().length >= 2 ? { q: cerca.trim() } : {} })
      .then(({ data }) => setRighe(data)).catch(() => setRighe([]))
  }, [cerca])
  useEffect(() => { const t = setTimeout(carica, 250); return () => clearTimeout(t) }, [carica])
  const cambia = async (r) => {
    try { await api.post('/matrix/accessi-previsionale/', { utente: r.id, accesso: !r.accesso }); carica() }
    catch { toast.error('Operazione non riuscita.') }
  }
  return (
    <div className="card" style={{ marginTop: 20 }}><div className="card-body">
      <h3 style={{ margin: '0 0 6px', fontSize: 15 }}>🔐 Chi vede il Mapping previsionale</h3>
      <p style={{ fontSize: 12.5, color: '#6B7280', marginTop: 0 }}>L'Admin lo vede sempre. Cerca il nome per sbloccarlo ad altre persone.</p>
      <input className="form-control" style={{ maxWidth: 280, marginBottom: 10 }} placeholder="🔍 Cerca una persona…" value={cerca} onChange={e => setCerca(e.target.value)} />
      <div className="table-wrapper"><table>
        <thead><tr><th>Persona</th><th>Email</th><th>Livello</th><th>Accesso</th></tr></thead>
        <tbody>{righe.map(r => (
          <tr key={r.id}><td>{r.nome}</td><td style={{ fontSize: 12.5 }}>{r.email}</td><td>{r.livello}</td>
            <td><button className={`btn btn-sm ${r.accesso ? 'btn-primary' : 'btn-secondary'}`} onClick={() => cambia(r)}>{r.accesso ? '🔓 Sbloccato' : '🔒 Bloccato'}</button></td></tr>
        ))}</tbody>
      </table></div>
      {!righe.length && <p style={{ color: '#6B7280' }}>{cerca ? 'Nessuno trovato.' : 'Nessun accesso aggiuntivo.'}</p>}
    </div></div>
  )
}

const oggiIso = () => new Date().toLocaleDateString('sv-SE')

export default function Mapping({ previsionale = false }) {
  const { user, can } = useAuth()
  const [data, setData] = useState(oggiIso())
  const [stores, setStores] = useState([])
  const [storeId, setStoreId] = useState('')
  const [mapping, setMapping] = useState(null)
  const [loading, setLoading] = useState(false)
  const [commentEdit, setCommentEdit] = useState(null) // { user, text }
  const ospite = !!user?.sola_lettura

  // Profilo in sola lettura: negozio fisso e pagina non scorrevole.
  useEffect(() => {
    if (!ospite) return
    const blocca = (e) => e.preventDefault()
    const tasti = (e) => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) e.preventDefault() }
    const html = document.documentElement
    const prima = [html.style.overflow, document.body.style.overflow]
    html.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'
    window.scrollTo(0, 0)
    window.addEventListener('wheel', blocca, { passive: false })
    window.addEventListener('touchmove', blocca, { passive: false })
    window.addEventListener('keydown', tasti)
    return () => {
      ;[html.style.overflow, document.body.style.overflow] = prima
      window.removeEventListener('wheel', blocca)
      window.removeEventListener('touchmove', blocca)
      window.removeEventListener('keydown', tasti)
    }
  }, [ospite])

  const openCommentEdit = useCallback((user) => {
    setCommentEdit({ user, text: user.commento_mapping || '' })
  }, [])

  const saveComment = async () => {
    try {
      await api.patch(`/users/${commentEdit.user.id}/`, { commento_mapping: commentEdit.text })
      setMapping(prev => ({
        ...prev,
        collaboratori: prev.collaboratori.map(u =>
          u.id === commentEdit.user.id ? { ...u, commento_mapping: commentEdit.text } : u
        ),
      }))
      setCommentEdit(null)
    } catch {}
  }

  const deleteComment = async () => {
    try {
      await api.patch(`/users/${commentEdit.user.id}/`, { commento_mapping: '' })
      setMapping(prev => ({
        ...prev,
        collaboratori: prev.collaboratori.map(u =>
          u.id === commentEdit.user.id ? { ...u, commento_mapping: '' } : u
        ),
      }))
      setCommentEdit(null)
    } catch {}
  }

  useEffect(() => {
    api.get('/stores/').then(({ data }) => {
      const list = (data.results || data).filter(s => s.codice_store !== 'HO' && s.codice_store !== '979')
      setStores(list)
      if (!storeId && list.length > 0) {
        const arese = list.find(s => s.codice_store === '270')
        setStoreId(String((arese || list[0]).id))
      }
    })
  }, [])

  useEffect(() => {
    if (!storeId) return
    setLoading(true)
    const richiesta = previsionale
      ? api.get(`/matrix/mapping-previsionale/${storeId}/`, { params: { data } })
      : api.get(`/stores/${storeId}/mapping/`)
    richiesta.then(({ data: d }) => setMapping(d))
      .catch(e => toast.error(e.response?.data?.detail || 'Mapping non disponibile.'))
      .finally(() => setLoading(false))
  }, [storeId, previsionale, data])

  const byRuolo = {}
  if (mapping?.collaboratori) {
    mapping.collaboratori.forEach(u => {
      const r = u.ruolo_nome || 'Altro'
      if (!byRuolo[r]) byRuolo[r] = []
      byRuolo[r].push(u)
    })
  }

  const ruoliOrdinati = Object.keys(byRuolo).sort((a, b) => {
    const oa = RUOLO_CONFIG[a]?.order ?? 99
    const ob = RUOLO_CONFIG[b]?.order ?? 99
    return oa - ob
  })

  const clusterByRuolo = {}
  if (mapping?.cluster) {
    Object.entries(CLUSTER_KEYS).forEach(([ruolo, key]) => {
      clusterByRuolo[ruolo] = mapping.cluster[key]
    })
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 20, flexWrap: 'wrap' }}>
        <h1 className="page-title" style={{ marginBottom: 0 }}>{previsionale ? '🔮 Mapping previsionale' : 'Mapping'}</h1>
        {previsionale && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label className="form-label" style={{ marginBottom: 0 }}>Al giorno:</label>
            <input type="date" className="form-control" style={{ width: 160 }} min={oggiIso()} value={data}
              onChange={e => e.target.value && setData(e.target.value)} />
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <label className="form-label" style={{ marginBottom: 0 }}>Store:</label>
          <select className="form-control" style={{ minWidth: 200 }} value={storeId} disabled={ospite}
            onChange={e => setStoreId(e.target.value)}>
            {stores.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
        </div>
      </div>

      {loading && <div className="loading-center"><div className="spinner" /></div>}

      {mapping && !loading && (
        <div className="mapping-container">
          <div className="mapping-store-header">
            <h2>{mapping.store.nome}</h2>
            <div className="mapping-legenda">
              <span className="legenda-pill absence">Long Absence</span>
              <span className="legenda-pill vacancy">Vacancy</span>
            </div>
          </div>

          {mapping.area && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: '#6B7280', fontWeight: 600 }}>Area {mapping.area.numero}</span>
              {mapping.area.area_manager_retail && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#F3F4F6', borderRadius: 8, padding: '6px 12px' }}>
                  <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#F59E0B', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#fff', flexShrink: 0 }}>
                    {mapping.area.area_manager_retail.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: '#9CA3AF' }}>AM Retail</div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#1F2937' }}>{mapping.area.area_manager_retail}</div>
                  </div>
                </div>
              )}
              {mapping.area.area_bp && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#F3F4F6', borderRadius: 8, padding: '6px 12px' }}>
                  <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#E91E8C', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#fff', flexShrink: 0 }}>
                    {mapping.area.area_bp.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: '#9CA3AF' }}>Area BP</div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#1F2937' }}>{mapping.area.area_bp}</div>
                  </div>
                </div>
              )}
            </div>
          )}

          {ruoliOrdinati.map(ruolo => (
            <RuoloGruppo
              key={ruolo}
              ruolo={ruolo}
              utenti={byRuolo[ruolo]}
              cluster={clusterByRuolo}
              previsto={previsionale}
              onEditComment={openCommentEdit}
              onFoto={(id, foto) => setMapping(prev => ({ ...prev, collaboratori: prev.collaboratori.map(c => (c.id === id ? { ...c, foto } : c)) }))}
            />
          ))}

          {Object.keys(byRuolo).length === 0 && (
            <div className="card"><div className="card-body" style={{ color: '#9CA3AF', textAlign: 'center' }}>
              Nessun collaboratore nello store. Vai in Gestione Account per aggiungerne.
            </div></div>
          )}
        </div>
      )}

      {previsionale && mapping?.usciti?.length > 0 && !loading && (
        <div className="card" style={{ marginTop: 16 }}><div className="card-body">
          <h3 style={{ margin: '0 0 8px', fontSize: 14.5 }}>⬅️ Escono dal negozio entro questa data ({mapping.usciti.length})</h3>
          {mapping.usciti.map(u => (
            <div key={u.id} style={{ fontSize: 13, padding: '2px 0' }}>
              <b>{u.nome}</b> <span style={{ color: '#6B7280' }}>· {u.cambi.map(c => `${dataBreve(c.data)} ${c.testo}`).join(' · ')}</span>
            </div>
          ))}
        </div></div>
      )}
      {previsionale && user?.livello_accesso === 'admin' && !user?.visualizzato_da && <AccessiPrevisionale />}

      <CommentoEditPopup
        data={commentEdit}
        onChange={text => setCommentEdit(prev => ({ ...prev, text }))}
        onSave={saveComment}
        onDelete={deleteComment}
        onClose={() => setCommentEdit(null)}
      />
    </div>
  )
}
