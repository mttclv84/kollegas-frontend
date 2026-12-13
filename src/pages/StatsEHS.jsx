import { useState, useEffect, useCallback } from 'react'
import api from '../api/client'
import './EHS.css'

// Stats EHS (Admin e Admin EHS): tutte le attività EHS, separate dalle Stats generali.

function StatCard({ label, value, sub, color }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #E5E7EB', borderRadius: 10, padding: '16px 20px', flex: '1 1 140px', minWidth: 130 }}>
      <div style={{ fontSize: 11, color: '#6B7280', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, color: color || '#111827' }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 2 }}>{sub}</div>}
    </div>
  )
}

const VISTE = [
  { chiave: 'per_corso', label: 'Per corso', colonna: 'Corso' },
  { chiave: 'per_fornitore', label: 'Per fornitore', colonna: 'Fornitore' },
  { chiave: 'per_negozio', label: 'Per negozio', colonna: 'Negozio' },
]

function TabellaAule({ righe, colonna }) {
  if (!righe.length) {
    return <div style={{ color: '#9CA3AF', textAlign: 'center', padding: 32 }}>Nessuna aula completata con i filtri selezionati.</div>
  }
  return (
    <div className="table-wrapper">
      <table className="data-table">
        <thead>
          <tr>
            <th>{colonna}</th>
            <th style={{ textAlign: 'center' }}>Aule</th>
            <th style={{ textAlign: 'center' }}>Ore erogate</th>
            <th style={{ textAlign: 'center' }}>Presenti</th>
            <th style={{ textAlign: 'center' }}>Assenti</th>
            <th style={{ textAlign: 'center' }}>Maschi</th>
            <th style={{ textAlign: 'center' }}>Femmine</th>
            <th style={{ textAlign: 'center' }}>In presenza</th>
            <th style={{ textAlign: 'center' }}>Online</th>
          </tr>
        </thead>
        <tbody>
          {righe.map(r => (
            <tr key={r.id ?? r.nome}>
              <td style={{ fontWeight: 500 }}>{r.nome}</td>
              <td style={{ textAlign: 'center' }}>{r.aule}</td>
              <td style={{ textAlign: 'center', fontWeight: 600, color: '#1D4ED8' }}>{r.ore_erogate}h</td>
              <td style={{ textAlign: 'center', fontWeight: 600, color: '#047857' }}>{r.presenti}</td>
              <td style={{ textAlign: 'center', color: r.assenti ? '#B91C1C' : '#9CA3AF' }}>{r.assenti}</td>
              <td style={{ textAlign: 'center', color: '#0369A1' }}>{r.maschi}</td>
              <td style={{ textAlign: 'center', color: '#BE185D' }}>{r.femmine}</td>
              <td style={{ textAlign: 'center' }}>{r.presenza || '—'}</td>
              <td style={{ textAlign: 'center' }}>{r.online || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function StatsEHS() {
  const [filtri, setFiltri] = useState({ corso: '', fornitore: '', negozio: '', data_da: '', data_a: '' })
  const [corsi, setCorsi] = useState([])
  const [fornitori, setFornitori] = useState([])
  const [negozi, setNegozi] = useState([])
  const [dati, setDati] = useState(null)
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [vista, setVista] = useState('per_corso')

  useEffect(() => {
    api.get('/ehs/corsi/').then(({ data }) => setCorsi(data)).catch(() => {})
    api.get('/ehs/fornitori/').then(({ data }) => setFornitori(data)).catch(() => {})
    api.get('/stores/').then(({ data }) => setNegozi(data.results || data)).catch(() => {})
  }, [])

  const params = useCallback(() => Object.fromEntries(Object.entries(filtri).filter(([, v]) => v)), [filtri])

  useEffect(() => {
    setLoading(true)
    api.get('/ehs/stats/', { params: params() })
      .then(({ data }) => setDati(data))
      .finally(() => setLoading(false))
  }, [params])

  const imposta = (k) => (e) => setFiltri(f => ({ ...f, [k]: e.target.value }))
  const filtrato = Object.values(filtri).some(Boolean)

  const esporta = async () => {
    setExporting(true)
    try {
      const resp = await api.get('/ehs/stats/export/', { params: params(), responseType: 'blob' })
      const url = URL.createObjectURL(resp.data)
      const a = document.createElement('a')
      a.href = url
      a.download = 'stats_ehs.xlsx'
      a.click()
      URL.revokeObjectURL(url)
    } finally { setExporting(false) }
  }

  const tot = dati?.totale
  const vistaAttiva = VISTE.find(v => v.chiave === vista)

  return (
    <div className="ehs-section">
      <h1 className="page-title">Stats EHS</h1>
      <p style={{ color: '#6B7280', fontSize: 13, marginTop: -8, marginBottom: 16 }}>
        Tutte le attività EHS: aule, ore e partecipanti. Sono separate dalle Stats generali e non si sommano.
      </p>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-body" style={{ display: 'flex', gap: 16, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div className="form-group" style={{ marginBottom: 0, minWidth: 200, flex: 1 }}>
            <label className="form-label">Corso</label>
            <select className="form-control" value={filtri.corso} onChange={imposta('corso')}>
              <option value="">Tutti i corsi</option>
              {corsi.map(c => <option key={c.id} value={c.id}>{c.nome}{c.attivo === false ? ' (disattivato)' : ''}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ marginBottom: 0, minWidth: 200, flex: 1 }}>
            <label className="form-label">Fornitore</label>
            <select className="form-control" value={filtri.fornitore} onChange={imposta('fornitore')}>
              <option value="">Tutti i fornitori</option>
              {fornitori.map(f => <option key={f.id} value={f.id}>{f.fornitore_ragione_sociale}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ marginBottom: 0, minWidth: 180, flex: 1 }}>
            <label className="form-label">Negozio</label>
            <select className="form-control" value={filtri.negozio} onChange={imposta('negozio')}>
              <option value="">Tutti i negozi</option>
              {negozi.map(n => <option key={n.id} value={n.id}>{n.nome}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ marginBottom: 0, minWidth: 140 }}>
            <label className="form-label">Data da</label>
            <input type="date" className="form-control" value={filtri.data_da} onChange={imposta('data_da')} />
          </div>
          <div className="form-group" style={{ marginBottom: 0, minWidth: 140 }}>
            <label className="form-label">Data a</label>
            <input type="date" className="form-control" value={filtri.data_a} onChange={imposta('data_a')} />
          </div>
          {filtrato && (
            <button className="btn btn-secondary" onClick={() => setFiltri({ corso: '', fornitore: '', negozio: '', data_da: '', data_a: '' })}>Reset</button>
          )}
          <button className="btn btn-primary" onClick={esporta} disabled={exporting || !dati}>
            {exporting ? 'Esportazione...' : '⬇ Scarica Excel'}
          </button>
        </div>
      </div>

      {loading && <div className="loading-center"><div className="spinner" /></div>}

      {!loading && tot && (
        <>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
            <StatCard label="Aule completate" value={tot.aule} sub={`su ${dati.aule_totali} aule in totale`} />
            <StatCard label="Ore erogate" value={`${tot.ore_erogate}h`} color="#1D4ED8" sub="ore aula × presenti" />
            <StatCard label="Presenti" value={tot.presenti} color="#047857" sub={`${tot.persone_formate} persone diverse`} />
            <StatCard label="Assenti" value={tot.assenti} color="#B91C1C" />
            <StatCard label="Partecipanti M" value={tot.maschi} color="#0369A1" />
            <StatCard label="Partecipanti F" value={tot.femmine} color="#BE185D" />
            <StatCard label="In presenza / Online" value={`${tot.presenza} / ${tot.online}`} sub="aule" />
          </div>

          {dati.stati.length > 0 && (
            <div className="card" style={{ marginBottom: 20 }}>
              <div className="card-header">Aule per stato</div>
              <div className="card-body" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {dati.stati.map(s => (
                  <span key={s.stato} style={{ background: '#F3F4F6', borderRadius: 6, padding: '6px 12px', fontSize: 13 }}>
                    {s.etichetta}: <strong>{s.aule}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="card" style={{ marginBottom: 20 }}>
            <div className="card-header" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <span>Aule completate</span>
              <div style={{ display: 'flex', gap: 6 }}>
                {VISTE.map(v => (
                  <button key={v.chiave} className={`btn btn-sm ${vista === v.chiave ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setVista(v.chiave)}>{v.label}</button>
                ))}
              </div>
            </div>
            <TabellaAule righe={dati[vista]} colonna={vistaAttiva.colonna} />
          </div>

          <div className="card">
            <div className="card-header">Registro formazioni EHS</div>
            <p style={{ color: '#6B7280', fontSize: 12.5, margin: '8px 16px' }}>
              Tutte le formazioni registrate, comprese quelle storiche importate dai file dei negozi.
            </p>
            {dati.registro.length === 0 ? (
              <div style={{ color: '#9CA3AF', textAlign: 'center', padding: 32 }}>Nessuna formazione registrata con i filtri selezionati.</div>
            ) : (
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Corso</th>
                      <th style={{ textAlign: 'center' }}>Totale</th>
                      <th style={{ textAlign: 'center' }}>Da aula Kollegas</th>
                      <th style={{ textAlign: 'center' }}>Da file negozi</th>
                      <th style={{ textAlign: 'center' }}>Inserite a mano</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dati.registro.map(r => (
                      <tr key={r.corso}>
                        <td style={{ fontWeight: 500 }}>{r.corso}</td>
                        <td style={{ textAlign: 'center', fontWeight: 700 }}>{r.totale}</td>
                        <td style={{ textAlign: 'center' }}>{r.aula || '—'}</td>
                        <td style={{ textAlign: 'center' }}>{r.import || '—'}</td>
                        <td style={{ textAlign: 'center' }}>{r.manuale || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
