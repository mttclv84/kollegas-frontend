import { useState, useEffect } from 'react'
import BadgeTMT from '../components/ui/BadgeTMT'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import './Completamento.css'
import BadgeLA from '../components/ui/BadgeLA'

// Programmi con una pagina di completamento. Per quelli su più aule c'è anche la card
// "Percorso completo": conta chi ha svolto tutte le aule, come se fossero un unico corso.
const PROGRAMMI = [
  { chiave: 'gwu-ratm', titolo: 'GWU RA-TM' },
  { chiave: 'gwu-tm-dm', titolo: 'GWU TM-DM' },
]
const ETICHETTE_RUOLO = { 'Team Manager': 'TM', 'Department Manager': 'DM' }
const elencoRuoli = (ruoli = []) => ruoli.map((r, i) => (
  <span key={r}>{i > 0 && (i === ruoli.length - 1 ? ' e ' : ', ')}<strong>{r}</strong></span>
))

const C = 213.63 // circumference of r=34 circle

function makeDashedArcArray(arcLen, d = 5, g = 4) {
  if (arcLen <= 0) return `0 ${C}`
  const unit = d + g
  const n = Math.floor(arcLen / unit)
  const rem = arcLen - n * unit
  const parts = []
  for (let i = 0; i < n; i++) { parts.push(d, g) }
  if (rem > 0) {
    parts.push(rem <= d ? rem : d)
    if (rem > d) parts.push(rem - d)
  }
  const consumed = parts.reduce((a, b) => a + b, 0)
  if (parts.length % 2 === 1) parts.push(C - consumed)
  else parts[parts.length - 1] += (C - consumed)
  return parts.join(' ')
}

const percentuale = (c, t) => (t > 0 ? Math.round(100 * c / t) : 0)

// Bordo e intestazione evidenziati per la card del percorso completo.
const stilePercorso = (corso) => (corso.percorso ? { borderColor: '#A78BFA', boxShadow: '0 0 0 1px #A78BFA' } : undefined)

function PercBar({ value, max, inProcinto = 0 }) {
  const pct = max > 0 ? (value / max) * 100 : 0
  const pctIp = max > 0 ? (inProcinto / max) * 100 : 0
  return (
    <div className="perc-bar-wrap">
      <div className="perc-bar-track">
        <div className="perc-bar-fill" style={{ width: `${pct}%` }} />
        {inProcinto > 0 && (
          <div
            className="perc-bar-dashed"
            style={{ left: `${pct}%`, width: `${pctIp}%` }}
          />
        )}
      </div>
      <span className="perc-bar-label">
        {value}/{max}
        {inProcinto > 0 && <span className="perc-bar-ip"> +{inProcinto}</span>}
      </span>
    </div>
  )
}

function CorsoCard({ corso }) {
  const pct = corso.percentuale
  const color = pct >= 80 ? '#10B981' : pct >= 50 ? '#F59E0B' : '#EF4444'

  const partLen = (pct / 100) * C
  const iscrittiLen = corso.totale > 0 ? (corso.in_procinto / corso.totale) * C : 0
  const dashedDasharray = makeDashedArcArray(iscrittiLen)
  const dashedDashoffset = C - partLen

  return (
    <div className="completamento-card card" style={stilePercorso(corso)}>
      <div className="completamento-card-header">
        {corso.nome_breve}
        {corso.percorso && <div style={{ fontSize: 11, fontWeight: 500, color: '#6B7280' }}>tutte le aule svolte</div>}
      </div>
      <div className="completamento-card-body">
        <div className="completamento-pct-ring">
          <svg viewBox="0 0 80 80" className="ring-svg">
            <circle cx="40" cy="40" r="34" className="ring-bg" />
            <circle
              cx="40" cy="40" r="34"
              className="ring-fill"
              style={{ stroke: color, strokeDashoffset: C * (1 - pct / 100) }}
            />
            {corso.in_procinto > 0 && (
              <circle
                cx="40" cy="40" r="34"
                fill="none"
                stroke={color}
                strokeWidth="8"
                strokeLinecap="butt"
                strokeOpacity="0.38"
                strokeDasharray={dashedDasharray}
                strokeDashoffset={dashedDashoffset}
              />
            )}
          </svg>
          <div className="ring-text">
            <span className="ring-pct">{pct}%</span>
            <span className="ring-sub">{corso.completato}/{corso.totale}</span>
            {corso.in_procinto > 0 && (
              <span className="ring-ip">+{corso.in_procinto} iscr.</span>
            )}
          </div>
        </div>
        {corso.parziali > 0 && (
          <div title="Presenti solo ad alcune giornate: non contano come completato"
            style={{ fontSize: 12, color: '#92400E', background: '#FEF3C7', borderRadius: 4, padding: '2px 8px', marginTop: -12 }}>
            {corso.parziali} parzial{corso.parziali === 1 ? 'e' : 'i'}
          </div>
        )}

        <div className="completamento-split">
          {corso.ruoli.map(r => (
            <div key={r.nome} className="split-row">
              <span className="split-label">{r.nome}</span>
              <PercBar value={r.completato} max={r.totale} inProcinto={r.in_procinto} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

const C_IT = 263.89 // 2π × r=42

function ItaliaCorsoRing({ corso }) {
  const pct = percentuale(corso.completato, corso.totale)
  const color = pct >= 80 ? '#10B981' : pct >= 50 ? '#F59E0B' : '#EF4444'

  return (
    // Interno azzurro chiaro per distinguere i totali Italia dalle card delle aree.
    <div className="completamento-card card" style={{ background: '#F5F9FF', borderColor: '#BFDBFE', ...stilePercorso(corso) }}>
      <div className="completamento-card-header" style={{ borderBottomColor: '#DBEAFE' }}>{corso.nome_breve}</div>
      <div className="completamento-card-body">
        {/* Ring più piccolo e con stile distinto: r=42, stroke 5, linecap butt */}
        <div style={{ position: 'relative', width: 100, height: 100 }}>
          <svg viewBox="0 0 100 100" style={{ width: 100, height: 100, transform: 'rotate(-90deg)' }}>
            <circle cx="50" cy="50" r="42" fill="none" stroke="#E5E7EB" strokeWidth="5" />
            <circle
              cx="50" cy="50" r="42"
              fill="none"
              stroke={color}
              strokeWidth="5"
              strokeLinecap="butt"
              strokeDasharray={C_IT}
              strokeDashoffset={C_IT * (1 - pct / 100)}
              style={{ transition: 'stroke-dashoffset .6s ease' }}
            />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: 20, fontWeight: 800, color, lineHeight: 1 }}>{pct}%</span>
            <span style={{ fontSize: 10, color: '#9CA3AF', marginTop: 3 }}>{corso.completato}/{corso.totale}</span>
          </div>
        </div>
        <div className="completamento-split">
          {corso.ruoli.map(r => (
            <div key={r.nome} className="split-row">
              <span className="split-label">{r.nome}</span>
              <MiniBar percentuale={percentuale(r.completato, r.totale)} completato={r.completato} totale={r.totale} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function MiniBar({ percentuale, completato, totale, piccolo = false }) {
  const pct = percentuale || 0
  // Nessuna persona nel target (0/0): la percentuale non è significativa → "n.s." in grigio.
  const ns = !totale
  const color = ns ? '#9CA3AF' : pct >= 80 ? '#10B981' : pct >= 50 ? '#F59E0B' : '#EF4444'
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: piccolo ? 4 : 8 }}>
      <div style={{ flex: 1, height: piccolo ? 5 : 6, background: '#E5E7EB', borderRadius: 3, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 3, transition: 'width .4s' }} />
      </div>
      <span style={{ fontSize: piccolo ? 9.5 : 11, fontWeight: 700, color, minWidth: piccolo ? 26 : 32, textAlign: 'right' }}
        title={ns ? 'Non significativo: nessuna persona nel ruolo' : undefined}>{ns ? 'n.s.' : `${pct}%`}</span>
      <span style={{ fontSize: piccolo ? 9 : 10, color: '#9CA3AF', minWidth: piccolo ? 28 : 36 }}>{completato}/{totale}</span>
    </div>
  )
}

// Righe "ruolo → barra" usate nelle card delle aree e nel dettaglio negozi.
function RigheRuoli({ corso, piccolo = false }) {
  return corso.ruoli.map((r, i) => (
    <div key={r.nome} style={{ display: 'grid', gridTemplateColumns: piccolo ? '74px 1fr' : '120px 1fr', alignItems: 'center',
      gap: piccolo ? 4 : 8, marginBottom: i < corso.ruoli.length - 1 ? (piccolo ? 1 : 3) : 0 }}>
      <span title={r.nome} style={{ fontSize: piccolo ? 9 : 10, color: '#9CA3AF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.nome}</span>
      <MiniBar percentuale={percentuale(r.completato, r.totale)} completato={r.completato} totale={r.totale} piccolo={piccolo} />
    </div>
  ))
}

// Vista compatta per l'utente Area: un negozio per riga, per ogni corso la % di ciascun
// ruolo in una cella colorata (verde ≥80, arancio ≥50, rosso sotto), 0/0 = n.s.
function PercCella({ completato, totale }) {
  if (!totale) {
    return <td title="Non significativo: nessuna persona nel ruolo"
      style={{ padding: '3px 2px', textAlign: 'center', fontSize: 10, color: '#9CA3AF', background: '#F9FAFB' }}>n.s.</td>
  }
  const pct = Math.round(100 * completato / totale)
  const [bg, fg] = pct >= 80 ? ['#D1FAE5', '#065F46'] : pct >= 50 ? ['#FEF3C7', '#92400E'] : ['#FEE2E2', '#991B1B']
  return (
    <td title={`${completato}/${totale}`}
      style={{ padding: '3px 2px', textAlign: 'center', fontSize: 11, fontWeight: 700, color: fg, background: bg }}>
      {pct}%
    </td>
  )
}

function AreaTabella({ stores }) {
  const corsi = stores[0]?.corsi || []
  const ruoli = corsi[0]?.ruoli || []
  const bordo = '2px solid #fff'
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
        <colgroup>
          <col style={{ width: 150 }} />
          {corsi.flatMap(c => ruoli.map(r => <col key={`${c.nome_breve}-${r.nome}`} />))}
        </colgroup>
        <thead>
          <tr>
            <th />
            {corsi.map(c => (
              <th key={c.nome_breve} colSpan={ruoli.length} title={c.nome_breve} style={{ padding: '3px 2px', fontSize: 10.5, fontWeight: 700, color: '#374151', textAlign: 'center', borderLeft: bordo, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.nome_breve}</th>
            ))}
          </tr>
          <tr style={{ borderBottom: '1px solid #E5E7EB' }}>
            <th style={{ textAlign: 'left', padding: '3px 6px', fontSize: 10, color: '#6B7280', fontWeight: 600 }}>Negozio</th>
            {corsi.flatMap(c => ruoli.map((r, i) => (
              <th key={`${c.nome_breve}-${r.nome}`} title={r.nome} style={{ padding: '3px 1px', fontSize: 9, color: '#6B7280', fontWeight: 600, borderLeft: i === 0 ? bordo : undefined, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.etichetta}</th>
            )))}
          </tr>
        </thead>
        <tbody>
          {stores.map(s => (
            <tr key={s.id} style={{ borderBottom: bordo }}>
              <td style={{ padding: '3px 6px', fontSize: 11, fontWeight: 600, color: '#1F2937', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                title={s.alert ? 'Negozio con maggior numero di persone ancora da formare' : undefined}>
                {s.alert && <span style={{ color: '#DC2626', marginRight: 4 }}>●</span>}
                {s.codice_store ? `${s.codice_store} — ` : ''}{s.nome}
              </td>
              {s.corsi.flatMap(c => c.ruoli.map(r => <PercCella key={`${c.nome_breve}-${r.nome}`} {...r} />))}
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 11, color: '#6B7280', marginTop: 12 }}>
        <span><span style={{ color: '#065F46', fontWeight: 700 }}>■</span> ≥ 80%</span>
        <span><span style={{ color: '#D97706', fontWeight: 700 }}>■</span> 50–79%</span>
        <span><span style={{ color: '#DC2626', fontWeight: 700 }}>■</span> &lt; 50%</span>
        <span>n.s. = nessuna persona nel ruolo</span>
        <span><span style={{ color: '#DC2626' }}>●</span> priorità formazione</span>
      </div>
    </div>
  )
}

const PER_PAGINA = 10

// Righe della pagina corrente (al massimo PER_PAGINA).
const paginaDi = (righe, pagina) => righe.slice((pagina - 1) * PER_PAGINA, pagina * PER_PAGINA)

function Paginazione({ pagina, totale, onPagina }) {
  const pagine = Math.max(1, Math.ceil(totale / PER_PAGINA))
  if (pagine <= 1) return null
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: 12, fontSize: 13 }}>
      <button type="button" className="btn btn-secondary btn-sm" disabled={pagina <= 1}
        onClick={() => onPagina(pagina - 1)} aria-label="Pagina precedente">‹</button>
      <span>Pagina {pagina} di {pagine}</span>
      <button type="button" className="btn btn-secondary btn-sm" disabled={pagina >= pagine}
        onClick={() => onPagina(pagina + 1)} aria-label="Pagina successiva">›</button>
    </div>
  )
}

function FiltroNegozio({ negozi, valore, onChange }) {
  return (
    <select className="form-control" style={{ maxWidth: 240 }} aria-label="Filtra per negozio"
      value={valore} onChange={e => onChange(e.target.value)}>
      <option value="">Tutti i negozi</option>
      {negozi.map(n => <option key={n.id} value={n.nome}>{n.codice_store ? `${n.codice_store} — ` : ''}{n.nome}</option>)}
    </select>
  )
}

// Elenco nominativo degli aventi diritto dell'area: ✓ fatta, – non fatta. Solo visualizzazione.
function PersoneArea({ area, programma, negozio }) {
  const [dati, setDati] = useState(null)
  const [cerca, setCerca] = useState('')
  const [soloDaFare, setSoloDaFare] = useState(false)
  const [pagina, setPagina] = useState(1)
  useEffect(() => setPagina(1), [cerca, soloDaFare, negozio, programma])

  useEffect(() => {
    setDati(null)
    api.get(`/completamento/area/${area.numero}/persone/`, { params: { programma } })
      .then(({ data }) => setDati(data)).catch(() => setDati({ corsi: [], persone: [] }))
  }, [area.numero, programma])

  if (!dati) return <div className="loading-center"><div className="spinner" /></div>
  if (dati.persone.length === 0) return <p style={{ color: '#9CA3AF', fontStyle: 'italic' }}>Nessun avente diritto in questa area.</p>

  const testo = cerca.trim().toLowerCase()
  const persone = dati.persone.filter(p =>
    (!negozio || p.negozio === negozio)
    && (!testo || `${p.cognome} ${p.nome} ${p.negozio} ${p.codice_negozio}`.toLowerCase().includes(testo))
    && (!soloDaFare || dati.corsi.some(c => !p.fatti.includes(c.id))))
  const cella = { padding: '6px 10px', borderBottom: '1px solid #F3F4F6', fontSize: 13 }

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
        <input className="form-control" style={{ maxWidth: 260 }} placeholder="Cerca nome o negozio..."
          aria-label="Cerca nome o negozio" value={cerca} onChange={e => setCerca(e.target.value)} />
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
          <input type="checkbox" checked={soloDaFare} onChange={e => setSoloDaFare(e.target.checked)} />
          Solo chi deve ancora fare qualcosa
        </label>
        <span style={{ fontSize: 12, color: '#6B7280' }}>{persone.length} su {dati.persone.length}</span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#F9FAFB' }}>
              <th style={{ ...cella, textAlign: 'left' }}>Collaboratore</th>
              <th style={{ ...cella, textAlign: 'left' }}>Negozio</th>
              <th style={{ ...cella, textAlign: 'left' }}>Ruolo</th>
              {dati.corsi.map(c => (
                <th key={c.id} style={{ ...cella, textAlign: 'center', color: c.percorso ? '#6D28D9' : undefined }}>{c.nome_breve}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paginaDi(persone, pagina).map(p => (
              <tr key={p.id}>
                <td style={{ ...cella, fontWeight: 600, color: '#1F2937' }}>{p.cognome} {p.nome}<BadgeLA attivo={p.long_absence} /><BadgeTMT userId={p.id} /></td>
                <td style={{ ...cella, color: '#374151' }}>{p.codice_negozio ? `${p.codice_negozio} — ` : ''}{p.negozio}</td>
                <td style={{ ...cella, color: '#6B7280' }}>{p.ruolo}</td>
                {dati.corsi.map(c => (
                  <td key={c.id} style={{ ...cella, textAlign: 'center' }}>
                    {p.fatti.includes(c.id)
                      ? <span title="Fatta" aria-label="Fatta" style={{ color: c.percorso ? '#6D28D9' : '#16A34A', fontSize: 17, fontWeight: 700 }}>✓</span>
                      : <span title="Non fatta" aria-label="Non fatta" style={{ color: '#9CA3AF', fontSize: 17, fontWeight: 700 }}>–</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Paginazione pagina={pagina} totale={persone.length} onPagina={setPagina} />
    </div>
  )
}

function AreaDetailModal({ area, programma, onClose, compatta = false }) {
  const { can } = useAuth()
  const vedePersone = can(['admin', 'ho', 'area'])
  const [vista, setVista] = useState('negozi')
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  // Filtro negozio comune alle due viste; la vista Negozi mostra 10 negozi per pagina.
  const [negozio, setNegozio] = useState('')
  const [pagina, setPagina] = useState(1)
  useEffect(() => setPagina(1), [negozio, programma])
  const negoziFiltrati = (detail?.stores || []).filter(s => !negozio || s.nome === negozio)
  const negoziPagina = paginaDi(negoziFiltrati, pagina)

  useEffect(() => {
    api.get(`/completamento/area/${area.numero}/`, { params: { programma } })
      .then(({ data }) => setDetail(data))
      .finally(() => setLoading(false))
  }, [area.numero, programma])

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.45)' }} onClick={onClose} />
      <div style={{ position: 'relative', background: '#fff', borderRadius: 12, width: '94vw', maxWidth: 1180, maxHeight: '88vh', overflowY: 'auto', padding: 20, zIndex: 1 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Area {area.numero} — dettaglio negozi</h3>
            {(area.area_manager_retail || area.area_bp) && (
              <div style={{ fontSize: 12, color: '#6B7280', marginTop: 2 }}>
                {area.area_manager_retail && <span>AM Retail: <strong>{area.area_manager_retail}</strong></span>}
                {area.area_manager_retail && area.area_bp && <span style={{ margin: '0 8px' }}>·</span>}
                {area.area_bp && <span>Area BP: <strong>{area.area_bp}</strong></span>}
              </div>
            )}
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: '#6B7280', lineHeight: 1 }}>✕</button>
        </div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
          {vedePersone && (
            <div role="tablist" aria-label="Vista" style={{ display: 'flex', gap: 8 }}>
              {[['negozi', 'Negozi'], ['persone', 'Persone']].map(([chiave, etichetta]) => (
                <button key={chiave} type="button" role="tab" aria-selected={vista === chiave}
                  className={`btn btn-sm ${vista === chiave ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setVista(chiave)}>
                  {etichetta}
                </button>
              ))}
            </div>
          )}
          {detail?.stores?.length > 1 && <FiltroNegozio negozi={detail.stores} valore={negozio} onChange={setNegozio} />}
        </div>

        {vista === 'persone' && <PersoneArea area={area} programma={programma} negozio={negozio} />}

        {vista === 'negozi' && loading && <div className="loading-center"><div className="spinner" /></div>}

        {vista === 'negozi' && detail && !loading && compatta && negoziFiltrati.length > 0 && (
          <>
            <AreaTabella stores={negoziPagina} />
            <Paginazione pagina={pagina} totale={negoziFiltrati.length} onPagina={setPagina} />
          </>
        )}

        {vista === 'negozi' && detail && !loading && !compatta && (
          <>
            {detail.stores.length === 0 && (
              <p style={{ color: '#9CA3AF', fontStyle: 'italic' }}>Nessun negozio configurato per questa area.</p>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {negoziPagina.map(store => (
                <div key={store.id} style={{ border: `2px solid ${store.alert ? '#FCA5A5' : '#E5E7EB'}`, borderRadius: 8, padding: '6px 10px', background: store.alert ? '#FFF5F5' : '#fff' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    {store.alert && <span title="Negozio con maggior numero di persone ancora da formare" style={{ fontSize: 16 }}>⚠️</span>}
                    <span style={{ fontWeight: 700, fontSize: 12, color: '#1F2937' }}>
                      {store.codice_store ? `${store.codice_store} — ` : ''}{store.nome}
                    </span>
                    {store.alert && (
                      <span style={{ fontSize: 10, color: '#DC2626', background: '#FEE2E2', borderRadius: 4, padding: '1px 6px', fontWeight: 600 }}>
                        priorità formazione
                      </span>
                    )}
                  </div>
                  {/* Corsi affiancati: un negozio sta in una o due righe, senza scorrere troppo. */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '4px 14px' }}>
                    {store.corsi.map(c => (
                      <div key={c.nome_breve} style={{ minWidth: 0 }}>
                        <div title={c.nome_breve} style={{ fontSize: 9.5, color: c.percorso ? '#6D28D9' : '#374151', fontWeight: 700, marginBottom: 1,
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.nome_breve}</div>
                        <RigheRuoli corso={c} piccolo />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <Paginazione pagina={pagina} totale={negoziFiltrati.length} onPagina={setPagina} />
          </>
        )}
      </div>
    </div>
  )
}

// ZOOM (store): chi ha fatto cosa tra le aule del programma, persona per persona.
function ZoomModal({ storeId, programma, onClose }) {
  const [zoom, setZoom] = useState(null)

  useEffect(() => {
    api.get(`/stores/${storeId}/completamento/zoom/`, { params: { programma } })
      .then(({ data }) => setZoom(data)).catch(() => setZoom({ utenti: [], corsi: [] }))
  }, [storeId, programma])

  const cella = { padding: '8px 10px', borderBottom: '1px solid #F3F4F6', fontSize: 13 }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.45)' }} onClick={onClose} />
      <div style={{ position: 'relative', background: '#fff', borderRadius: 12, width: '92vw', maxWidth: 980, maxHeight: '85vh', overflowY: 'auto', padding: 24, zIndex: 1 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>ZOOM — chi ha fatto cosa</h3>
            <div style={{ fontSize: 12, color: '#6B7280', marginTop: 2 }}>
              {zoom?.programma ? <>{zoom.programma.titolo} · {elencoRuoli(zoom.programma.ruoli)} del negozio</> : ' '}
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: '#6B7280', lineHeight: 1 }}>✕</button>
        </div>

        {!zoom && <div className="loading-center"><div className="spinner" /></div>}

        {zoom && zoom.utenti.length === 0 && (
          <p style={{ color: '#9CA3AF', fontStyle: 'italic' }}>Nessuna persona del target in questo negozio.</p>
        )}

        {zoom && zoom.utenti.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#F9FAFB' }}>
                  <th style={{ ...cella, textAlign: 'left' }}>Collaboratore</th>
                  <th style={{ ...cella, textAlign: 'left' }}>Ruolo</th>
                  {zoom.corsi.map(c => (
                    <th key={c.id} style={{ ...cella, textAlign: 'center', color: c.percorso ? '#6D28D9' : undefined }}>{c.nome_breve}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {zoom.utenti.map(u => (
                  <tr key={u.id}>
                    <td style={{ ...cella, fontWeight: 600, color: '#1F2937' }}>{u.cognome} {u.nome}<BadgeLA attivo={u.long_absence} /><BadgeTMT userId={u.id} /></td>
                    <td style={{ ...cella, color: '#6B7280' }}>{ETICHETTE_RUOLO[u.ruolo] || u.ruolo}</td>
                    {zoom.corsi.map(c => (
                      <td key={c.id} style={{ ...cella, textAlign: 'center' }}>
                        {u.fatti.includes(c.id)
                          ? <span title="Fatto" style={{ color: c.percorso ? '#6D28D9' : '#16A34A', fontSize: 18, fontWeight: 700 }}>✓</span>
                          : u.parziali?.includes(c.id)
                          ? (
                            <span title="Presente solo ad alcune giornate: non conta come fatto"
                              style={{ fontSize: 11, fontWeight: 700, color: '#92400E', background: '#FEF3C7', borderRadius: 4, padding: '2px 7px' }}>
                              Parziale
                            </span>
                          )
                          : u.iscritti?.[c.id]
                          ? (
                            <span title="Iscritto a un'aula non ancora svolta"
                              style={{ fontSize: 11, fontWeight: 700, color: '#1E40AF', background: '#DBEAFE', borderRadius: 4, padding: '2px 7px', whiteSpace: 'nowrap' }}>
                              Iscritto · {u.iscritti[c.id].slice(8, 10)}/{u.iscritti[c.id].slice(5, 7)}
                            </span>
                          )
                          : <span title="Da fare" style={{ display: 'inline-block', width: 16, height: 3, borderRadius: 2, background: '#D1D5DB', verticalAlign: 'middle' }} />}
                      </td>
                    ))}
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

export default function Completamento() {
  const { user, can } = useAuth()
  const isStore = ['store', 'pc', 'pcbp', 'storemgr'].includes(user?.livello_accesso)
  // Il riquadro del singolo negozio lo vedono solo admin (tutti i negozi) e store (il proprio):
  // area, HO e admin EHS vedono solo il completamento Italia/aree.
  const soloItalia = !isStore && user?.livello_accesso !== 'admin'
  const [programma, setProgramma] = useState(PROGRAMMI[0].chiave)
  const [stores, setStores] = useState([])
  const [storeId, setStoreId] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [italiaData, setItaliaData] = useState(null)
  const [italiaLoading, setItaliaLoading] = useState(false)
  const [areaModal, setAreaModal] = useState(null) // area object
  const [showZoom, setShowZoom] = useState(false)
  const titolo = PROGRAMMI.find(p => p.chiave === programma)?.titolo

  useEffect(() => {
    if (soloItalia) return
    if (isStore) {
      setStoreId(String(user.store_id))
    } else {
      api.get('/stores/').then(({ data }) => {
        const list = data.results || data
        setStores(list)
        if (list.length > 0) setStoreId(String(list[0].id))
      })
    }
  }, [isStore, soloItalia, user])

  useEffect(() => {
    if (!storeId) return
    setLoading(true)
    setData(null)
    api.get(`/stores/${storeId}/completamento/`, { params: { programma } })
      .then(({ data }) => setData(data))
      .finally(() => setLoading(false))
  }, [storeId, programma])

  useEffect(() => {
    setItaliaLoading(true)
    setItaliaData(null)
    api.get('/completamento/italia/', { params: { programma } })
      .then(({ data }) => setItaliaData(data))
      .finally(() => setItaliaLoading(false))
  }, [programma])

  return (
    <div>
      {/* Selettore programma: due schede grandi, quella attiva piena e in evidenza. */}
      <div role="tablist" aria-label="Programma"
        style={{ display: 'grid', gridTemplateColumns: `repeat(${PROGRAMMI.length}, minmax(0, 1fr))`, gap: 16, marginBottom: 24, maxWidth: 720 }}>
        {PROGRAMMI.map(p => {
          const attivo = programma === p.chiave
          return (
            <button key={p.chiave} type="button" role="tab" aria-selected={attivo} onClick={() => setProgramma(p.chiave)}
              style={{
                minHeight: 72, padding: '14px 20px', borderRadius: 12, cursor: 'pointer',
                fontSize: 20, fontWeight: 800, letterSpacing: '0.02em',
                border: `2px solid ${attivo ? 'var(--color-primary)' : '#D1D5DB'}`,
                background: attivo ? 'var(--color-primary)' : '#fff',
                color: attivo ? '#fff' : '#374151',
                boxShadow: attivo ? '0 6px 18px rgba(0, 181, 216, 0.35)' : '0 1px 3px rgba(0, 0, 0, 0.08)',
                transition: 'all .15s',
              }}>
              {p.titolo}
            </button>
          )
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 24, flexWrap: 'wrap' }}>
        <h1 className="page-title" style={{ marginBottom: 0 }}>Completamento {titolo}</h1>
        {!isStore && !soloItalia && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <label className="form-label" style={{ marginBottom: 0 }}>Store:</label>
            <select
              className="form-control"
              style={{ minWidth: 220 }}
              value={storeId}
              onChange={e => setStoreId(e.target.value)}
            >
              {stores.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </select>
          </div>
        )}
        {isStore && storeId && (
          <button className="btn btn-primary btn-sm" onClick={() => setShowZoom(true)}>🔍 ZOOM</button>
        )}
      </div>

      {showZoom && <ZoomModal storeId={storeId} programma={programma} onClose={() => setShowZoom(false)} />}

      {loading && <div className="loading-center"><div className="spinner" /></div>}

      {data && !loading && (
        <>
          <p className="completamento-subtitle">
            {titolo} — target: {elencoRuoli(data.programma?.ruoli)} dello store
            &nbsp;·&nbsp;
            <span className="legend-item">
              <span className="legend-solid" /> partecipato
            </span>
            <span className="legend-item">
              <span className="legend-dashed" /> iscritto
            </span>
          </p>
          <div className="completamento-grid">
            {data.corsi.map(corso => (
              <CorsoCard key={corso.nome} corso={corso} />
            ))}
          </div>
          {data.corsi.length === 0 && (
            <div className="card"><div className="card-body" style={{ color: '#9CA3AF', textAlign: 'center' }}>
              Nessuna attività del programma trovata nel catalogo.
            </div></div>
          )}
        </>
      )}

      {/* Sezione Italia — admin/ho: totali + aree; store: solo totali */}
      <div style={{ marginTop: soloItalia ? 0 : 36 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, color: '#374151', marginBottom: 16, paddingBottom: 8, borderBottom: '2px solid #E5E7EB' }}>
          🇮🇹 Completamento Italia — tutti i negozi
        </h2>

        {italiaLoading && <div className="loading-center"><div className="spinner" /></div>}

        {italiaData && !italiaLoading && (
          <>
            {/* Fascia azzurra leggera dietro i totali Italia */}
            <div style={{ background: '#EFF6FF', border: '1px solid #DBEAFE', borderRadius: 12, padding: 16, marginBottom: 20 }}>
              <div className="completamento-grid" style={{ marginBottom: 0 }}>
                {italiaData.italia.map(c => (
                  <ItaliaCorsoRing key={c.nome_breve} corso={c} />
                ))}
              </div>
            </div>

            {/* Per area — admin/ho/area */}
            {can(['admin', 'admin_ehs', 'ho', 'area']) && (
              <>
              {/* Divider tra i totali Italia e le aree */}
              <div style={{ height: 6, background: '#E5E7EB', borderRadius: 3, margin: '28px 0' }} />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
                {italiaData.aree.filter(a => a.corsi.some(c => c.totale > 0)).map(area => (
                  <div key={area.numero} className="card">
                    <div className="card-body" style={{ padding: '10px 14px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <div style={{ fontWeight: 700, fontSize: 13, color: '#1F2937' }}>Area {area.numero}</div>
                        <button
                          onClick={() => setAreaModal(area)}
                          title="Dettaglio negozi"
                          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, padding: '0 2px', color: '#6B7280', lineHeight: 1 }}
                        >🔍</button>
                      </div>
                      {area.area_manager_retail && (
                        <div style={{ fontSize: 11, color: '#6B7280', marginBottom: 2 }}>
                          <strong>AM Retail:</strong> {area.area_manager_retail}
                        </div>
                      )}
                      {area.area_bp && (
                        <div style={{ fontSize: 11, color: '#6B7280', marginBottom: 8 }}>
                          <strong>Area BP:</strong> {area.area_bp}
                        </div>
                      )}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {area.corsi.map(c => (
                          <div key={c.nome_breve}>
                            <div style={{ fontSize: 10.5, color: c.percorso ? '#6D28D9' : '#374151', fontWeight: 600, marginBottom: 4 }}>{c.nome_breve}</div>
                            <RigheRuoli corso={c} />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              </>
            )}
          </>
        )}
      </div>

      {areaModal && (
        <AreaDetailModal area={areaModal} programma={programma} onClose={() => setAreaModal(null)}
          compatta={user?.livello_accesso === 'area'} />
      )}
    </div>
  )
}
