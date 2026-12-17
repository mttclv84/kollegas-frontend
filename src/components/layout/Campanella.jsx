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

export default function Campanella() {
  const [dati, setDati] = useState({ da_vedere: 0, avvisi: [], puo_creare: false })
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
      await api.post('/avvisi/', nuovo)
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
          {n ? `${n} novità da vedere` : 'Nessuna novità'}
        </span>
      </button>
      {aperta && (
        <div className="campanella-pannello">
          <div className="campanella-testata">
            <b>Avvisi</b>
            {dati.puo_creare && !nuovo && (
              <button className="btn btn-ghost btn-sm" onClick={() => setNuovo({ titolo: '', testo: '', link: '', livelli: [], importante: false })}>＋ Nuovo</button>
            )}
          </div>
          {nuovo && (
            <div className="campanella-nuovo">
              <input className="form-control" placeholder="Titolo *" value={nuovo.titolo} onChange={e => setNuovo({ ...nuovo, titolo: e.target.value })} />
              <textarea className="form-control" rows={3} placeholder="Testo (facoltativo)" value={nuovo.testo} onChange={e => setNuovo({ ...nuovo, testo: e.target.value })} />
              <input className="form-control" placeholder="Pagina da aprire, es. /matrix (facoltativo)" value={nuovo.link} onChange={e => setNuovo({ ...nuovo, link: e.target.value })} />
              <div style={{ fontSize: 11.5, color: '#6B7280' }}>A chi (nessuno scelto = tutti):</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {LIVELLI.map(([k, t]) => (
                  <label key={k} style={{ fontSize: 12, display: 'flex', gap: 3, alignItems: 'center' }}>
                    <input type="checkbox" checked={nuovo.livelli.includes(k)}
                      onChange={e => setNuovo({ ...nuovo, livelli: e.target.checked ? [...nuovo.livelli, k] : nuovo.livelli.filter(x => x !== k) })} />{t}
                  </label>
                ))}
              </div>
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
        </div>
      )}
    </div>
  )
}
