import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import api from '../../api/client'

// Campanella in alto (17/12/2026). Il bannerino accanto lampeggia finché ci sono avvisi non visti:
// si spegne quando la persona apre la campanella e li vede. Gli avvisi arriveranno dagli automatismi;
// per ora l'Admin può crearne uno a mano dal pannello.
const OGNI_MS = 5 * 60 * 1000
const LIVELLI = [['admin', 'Admin'], ['admin_ehs', 'Admin EHS'], ['ho', 'HO'], ['area', 'Area'], ['store', 'Store'],
  ['pc', 'P&C'], ['pcbp', 'P&C BP'], ['storemgr', 'SM'], ['base', 'Base'], ['fornitore', 'Fornitori']]

// L'Admin cerca una persona a cui mandare l'avviso (solo lei lo vedrà).
function ScegliPersona({ scelta, onScegli }) {
  const [q, setQ] = useState('')
  const [righe, setRighe] = useState([])
  const [errore, setErrore] = useState('')
  useEffect(() => {
    if (q.trim().length < 2) { setRighe([]); setErrore(''); return undefined }
    const t = setTimeout(() => api.get('/avvisi/persone/', { params: { q: q.trim() } })
      .then(({ data }) => { setRighe(data); setErrore('') })
      .catch(e => { setRighe([]); setErrore(e.response?.data?.detail || `Ricerca non disponibile (${e.response?.status || 'rete'}): riprova tra poco.`) }), 250)
    return () => clearTimeout(t)
  }, [q])
  if (scelta) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, background: '#EEF2F8', borderRadius: 6, padding: '4px 8px' }}>
        👤 <b>{scelta.nome}</b>{scelta.negozio && <span style={{ color: '#6B7280' }}>· {scelta.negozio}</span>}
        <button className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto', padding: '0 4px' }} onClick={() => onScegli(null)} title="Cambia persona">✕</button>
      </div>
    )
  }
  return (
    <div>
      <input className="form-control" autoFocus placeholder="🔍 Cerca nome, cognome o email…" value={q} onChange={e => setQ(e.target.value)} />
      {righe.length > 0 && (
        <div style={{ border: '1px solid #E5E7EB', borderRadius: 6, marginTop: 4, maxHeight: 180, overflowY: 'auto' }}>
          {righe.map(r => (
            <div key={r.id} onClick={() => onScegli(r)} style={{ padding: '5px 8px', fontSize: 12.5, cursor: 'pointer', borderBottom: '1px solid #F3F4F6' }}
              onMouseEnter={e => { e.currentTarget.style.background = '#F1F5F9' }} onMouseLeave={e => { e.currentTarget.style.background = '' }}>
              <b>{r.nome}</b> <span style={{ color: '#6B7280', fontSize: 11.5 }}>{r.negozio || r.email}</span>
            </div>
          ))}
        </div>
      )}
      {errore && <div style={{ fontSize: 11.5, color: '#B91C1C', marginTop: 3 }}>{errore}</div>}
      {q.trim().length >= 2 && !righe.length && !errore && <div style={{ fontSize: 11.5, color: '#9CA3AF', marginTop: 3 }}>Nessuno trovato.</div>}
    </div>
  )
}

export default function Campanella() {
  const [dati, setDati] = useState({ da_vedere: 0, avvisi: [], puo_creare: false, inviati: [] })
  const [aperta, setAperta] = useState(false)
  const [nuovo, setNuovo] = useState(null)
  const box = useRef(null)
  const vai = useNavigate()

  const carica = useCallback(() => api.get('/avvisi/').then(({ data }) => setDati(data)).catch(() => {}), [])
  useEffect(() => {
    carica()
    const t = setInterval(carica, OGNI_MS)
    return () => clearInterval(t)
  }, [carica])
  useEffect(() => {
    if (!aperta) return undefined
    const fuori = (e) => { if (box.current && !box.current.contains(e.target)) setAperta(false) }
    document.addEventListener('mousedown', fuori)
    return () => document.removeEventListener('mousedown', fuori)
  }, [aperta])

  const apri = () => {
    const ora = !aperta
    setAperta(ora)
    if (ora && dati.da_vedere > 0) {
      // Visti: il bannerino smette di lampeggiare; nel pannello restano evidenziati i nuovi finché è aperto.
      api.post('/avvisi/visti/').then(() => setDati(d => ({ ...d, da_vedere: 0 }))).catch(() => {})
    }
    if (!ora) carica()
  }
  const crea = async () => {
    try {
      if (nuovo.modo === 'persona' && !nuovo.persona) { toast.error('Scegli la persona.'); return }
      const { persona, modo, ...resto } = nuovo
      await api.post('/avvisi/', modo === 'persona' ? { ...resto, livelli: [], utente: persona.id } : resto)
      toast.success('Avviso pubblicato.'); setNuovo(null); carica()
    } catch (e) { toast.error(e.response?.data?.detail || 'Non riuscito.') }
  }
  const togli = async (a) => {
    if (!window.confirm(`Togliere l'avviso "${a.titolo}"?`)) return
    await api.delete(`/avvisi/${a.id}/`).catch(() => {}); carica()
  }

  const n = dati.da_vedere
  return (
    <div className="campanella" ref={box}>
      <button type="button" className={`campanella-btn${n ? ' attiva' : ''}`} onClick={apri}
        title={n ? `${n} ${n === 1 ? 'avviso nuovo' : 'avvisi nuovi'}` : 'Avvisi'} aria-label="Avvisi">
        <span className="campanella-icona">🔔</span>
        <span className={`campanella-banner${n ? ' lampeggia' : ''}`}>
          {n ? `${n} ${n === 1 ? 'notifica' : 'notifiche'} da vedere` : 'Nessuna notifica'}
        </span>
      </button>
      {aperta && (
        <div className="campanella-pannello">
          <div className="campanella-testata">
            <b>Avvisi</b>
            {dati.puo_creare && !nuovo && (
              <button className="btn btn-ghost btn-sm" onClick={() => setNuovo({ titolo: '', testo: '', link: '', livelli: [], importante: false, modo: 'livelli', persona: null })}>＋ Nuovo</button>
            )}
          </div>
          {nuovo && (
            <div className="campanella-nuovo">
              <input className="form-control" placeholder="Titolo *" value={nuovo.titolo} onChange={e => setNuovo({ ...nuovo, titolo: e.target.value })} />
              <textarea className="form-control" rows={3} placeholder="Testo (facoltativo)" value={nuovo.testo} onChange={e => setNuovo({ ...nuovo, testo: e.target.value })} />
              <input className="form-control" placeholder="Pagina da aprire, es. /matrix (facoltativo)" value={nuovo.link} onChange={e => setNuovo({ ...nuovo, link: e.target.value })} />
              <div style={{ display: 'flex', gap: 4 }}>
                {[['livelli', '👥 Per livelli'], ['persona', '👤 Una persona']].map(([k, t]) => (
                  <button key={k} type="button" className={`btn btn-sm ${nuovo.modo === k ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setNuovo({ ...nuovo, modo: k })}>{t}</button>
                ))}
              </div>
              {nuovo.modo === 'persona'
                ? <ScegliPersona scelta={nuovo.persona} onScegli={p => setNuovo({ ...nuovo, persona: p })} />
                : <>
              <div style={{ fontSize: 11.5, color: '#6B7280' }}>A chi (nessuno scelto = tutti):</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {LIVELLI.map(([k, t]) => (
                  <label key={k} style={{ fontSize: 12, display: 'flex', gap: 3, alignItems: 'center' }}>
                    <input type="checkbox" checked={nuovo.livelli.includes(k)}
                      onChange={e => setNuovo({ ...nuovo, livelli: e.target.checked ? [...nuovo.livelli, k] : nuovo.livelli.filter(x => x !== k) })} />{t}
                  </label>
                ))}
              </div>
                </>}
              <label style={{ fontSize: 12, display: 'flex', gap: 4, alignItems: 'center' }}>
                <input type="checkbox" checked={nuovo.importante} onChange={e => setNuovo({ ...nuovo, importante: e.target.checked })} /> Importante
              </label>
              <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                <button className="btn btn-ghost btn-sm" onClick={() => setNuovo(null)}>Annulla</button>
                <button className="btn btn-primary btn-sm" disabled={!nuovo.titolo.trim()} onClick={crea}>Pubblica</button>
              </div>
            </div>
          )}
          {!dati.avvisi.length && !nuovo && <div className="campanella-vuoto">Niente da vedere per ora.</div>}
          {dati.avvisi.map(a => (
            <div key={a.id} className={`campanella-avviso${a.visto ? '' : ' nuovo'}${a.importante ? ' importante' : ''}`}
              onClick={() => { if (a.link) { setAperta(false); vai(a.link) } }} style={{ cursor: a.link ? 'pointer' : 'default' }}>
              <div className="campanella-avviso-titolo">
                {a.importante && '⚠️ '}{a.titolo}
                {dati.puo_creare && <button className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto', padding: '0 4px' }}
                  onClick={e => { e.stopPropagation(); togli(a) }} title="Togli l'avviso">✕</button>}
              </div>
              {a.testo && <div className="campanella-avviso-testo">{a.testo}</div>}
              <div className="campanella-avviso-data">{new Date(a.creato_il).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}{a.link && ' · apri →'}</div>
            </div>
          ))}
          {dati.puo_creare && dati.inviati?.length > 0 && !nuovo && (
            <>
              <div style={{ padding: '8px 12px 4px', fontSize: 11.5, fontWeight: 700, color: '#6B7280', borderTop: '1px solid #E5E7EB' }}>
                Inviati a una persona
              </div>
              {dati.inviati.map(a => (
                <div key={a.id} className="campanella-avviso" style={{ opacity: 0.85 }}>
                  <div className="campanella-avviso-titolo">
                    {a.importante && '⚠️ '}{a.titolo}
                    <button className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto', padding: '0 4px' }}
                      onClick={e => { e.stopPropagation(); togli(a) }} title="Togli l'avviso">✕</button>
                  </div>
                  <div className="campanella-avviso-data">
                    👤 {a.destinatario} · {a.letto ? '✓ visto' : 'non ancora visto'} · {new Date(a.creato_il).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  )
}
