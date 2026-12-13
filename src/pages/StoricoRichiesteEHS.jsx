import { useState, useEffect, useMemo } from 'react'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import './EHS.css'

// Le richieste di modifica EHS già decise: fornitori da validare, inserimenti manuali di
// formazione, cancellazioni di iscritti. L'Admin vede le decisioni di Admin e EHS Admin,
// l'EHS Admin solo le sue (il filtro lo applica il server).

const ESITO_CFG = {
  approvata: { label: 'Approvata', bg: '#D1FAE5', color: '#065F46' },
  rifiutata: { label: 'Rifiutata', bg: '#FEE2E2', color: '#991B1B' },
}
const LIVELLO = { admin: 'Admin', admin_ehs: 'Admin EHS' }
const PER_PAGINA = 30

const data = (d) => d ? new Date(d).toLocaleDateString('it-IT') : '—'
const dataOra = (d) => d
  ? new Date(d).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—'

function Esito({ esito }) {
  const cfg = ESITO_CFG[esito] || { label: esito, bg: '#F3F4F6', color: '#374151' }
  return <span style={{ background: cfg.bg, color: cfg.color, borderRadius: 4, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>{cfg.label}</span>
}

export default function StoricoRichiesteEHS() {
  const { can } = useAuth()
  const isAdmin = can(['admin'])
  const [righe, setRighe] = useState([])
  const [loading, setLoading] = useState(true)
  const [filtri, setFiltri] = useState({ tipo: '', esito: '', decisore: '', cerca: '' })
  const [pagina, setPagina] = useState(1)

  useEffect(() => {
    api.get('/ehs/storico-richieste/').then(({ data }) => setRighe(data)).catch(() => setRighe([])).finally(() => setLoading(false))
  }, [])

  const tipi = useMemo(() => [...new Map(righe.map(r => [r.tipo, r.tipo_label])).entries()], [righe])
  const decisori = useMemo(() => [...new Set(righe.map(r => r.deciso_da).filter(Boolean))].sort(), [righe])

  const filtrate = useMemo(() => {
    const q = filtri.cerca.trim().toLowerCase()
    return righe.filter(r =>
      (!filtri.tipo || r.tipo === filtri.tipo)
      && (!filtri.esito || r.esito === filtri.esito)
      && (!filtri.decisore || r.deciso_da === filtri.decisore)
      && (!q || [r.negozio, r.corso, r.persona, r.oggetto, r.richiesta_da, r.nota].some(v => (v || '').toLowerCase().includes(q))))
  }, [righe, filtri])

  useEffect(() => setPagina(1), [filtri])
  const pagine = Math.max(1, Math.ceil(filtrate.length / PER_PAGINA))
  const visibili = filtrate.slice((pagina - 1) * PER_PAGINA, pagina * PER_PAGINA)
  const setF = (k, v) => setFiltri(f => ({ ...f, [k]: v }))

  return (
    <div className="ehs-section">
      <h1 className="page-title">Storico richieste EHS</h1>
      <p style={{ color: '#6B7280', marginTop: -8, marginBottom: 16, fontSize: 14 }}>
        {isAdmin
          ? 'Le richieste di modifica EHS già decise da Admin e Admin EHS.'
          : 'Le richieste di modifica EHS che hai deciso tu.'}
      </p>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-body">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, alignItems: 'flex-end' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Cerca</label>
              <input className="form-control" placeholder="Negozio, persona, corso, nota..." value={filtri.cerca}
                onChange={e => setF('cerca', e.target.value)} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Tipo</label>
              <select className="form-control" value={filtri.tipo} onChange={e => setF('tipo', e.target.value)}>
                <option value="">Tutti</option>
                {tipi.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Esito</label>
              <select className="form-control" value={filtri.esito} onChange={e => setF('esito', e.target.value)}>
                <option value="">Tutti</option>
                <option value="approvata">Approvate</option>
                <option value="rifiutata">Rifiutate</option>
              </select>
            </div>
            {isAdmin && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Deciso da</label>
                <select className="form-control" value={filtri.decisore} onChange={e => setF('decisore', e.target.value)}>
                  <option value="">Tutti</option>
                  {decisori.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <div className="loading-center"><div className="spinner" /></div>
        ) : filtrate.length === 0 ? (
          <div className="card-body" style={{ color: '#9CA3AF', textAlign: 'center', padding: 40 }}>Nessuna richiesta decisa.</div>
        ) : (
          <>
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Richieste decise</span>
              <span style={{ fontWeight: 400, fontSize: 13, color: '#6B7280' }}>
                {filtrate.length} risultati{pagine > 1 && ` · pagina ${pagina} di ${pagine}`}
              </span>
            </div>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Deciso il</th><th>Tipo</th><th>Negozio</th><th>Persona / corso</th>
                    <th>Richiesta</th><th>Esito</th><th>Nota o motivazione</th>
                  </tr>
                </thead>
                <tbody>
                  {visibili.map(r => (
                    <tr key={r.chiave}>
                      <td style={{ whiteSpace: 'nowrap', fontSize: 12, color: '#374151' }}>{dataOra(r.deciso_il)}</td>
                      <td style={{ fontSize: 13 }}>{r.tipo_label}</td>
                      <td><span className="badge badge-neutral">{r.negozio || '—'}</span></td>
                      <td>
                        {r.persona && <div style={{ fontWeight: 600 }}>{r.persona}</div>}
                        <div style={{ fontSize: 13 }}>{r.corso || '—'}</div>
                        {r.oggetto && <div style={{ fontSize: 12, color: '#6B7280' }}>{r.oggetto}</div>}
                      </td>
                      <td style={{ fontSize: 12, color: '#6B7280' }}>
                        {r.richiesta_da || '—'}
                        <div>il {data(r.richiesta_il)}</div>
                      </td>
                      <td>
                        <Esito esito={r.esito} />
                        <div style={{ fontSize: 11, color: '#6B7280', marginTop: 3 }}>
                          da {r.deciso_da || '—'}{isAdmin && r.deciso_da_livello ? ` (${LIVELLO[r.deciso_da_livello] || r.deciso_da_livello})` : ''}
                        </div>
                      </td>
                      <td style={{ maxWidth: 280, fontSize: 13, color: '#374151' }}>{r.nota || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pagine > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, padding: 12 }}>
                <button className="btn btn-secondary btn-sm" disabled={pagina === 1} onClick={() => setPagina(n => n - 1)}>‹ Precedente</button>
                <span style={{ fontSize: 13 }}>Pagina {pagina} di {pagine}</span>
                <button className="btn btn-secondary btn-sm" disabled={pagina === pagine} onClick={() => setPagina(n => n + 1)}>Successiva ›</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
