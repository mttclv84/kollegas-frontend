import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import {
  RUOLI, applicaMosse, conta, fmtPct, fmtSegno, percentuale, perArea, somma, totaleDi,
} from '../../utils/matrix'
import { tdNum, thNum } from './GrandTotalMatrix'

// Foglio "aree": per ogni Area di Kollegas il Team Ideal, il team operativo e le vacancies.
// Qui si simulano gli spostamenti: la tabella mostra subito "prima → dopo". La simulazione non
// cambia nulla in Kollegas; solo l'Admin la rende effettiva, e ogni spostamento scatta alla sua data.

const colore = (v) => (v < 0 ? '#B91C1C' : v > 0 ? '#1D4ED8' : '#9CA3AF')

function Valore({ prima, dopo, segno = true, pct = false }) {
  const fmt = (x) => (pct ? fmtPct(x) : segno ? fmtSegno(x) : String(x))
  const cambiato = dopo !== undefined && fmt(prima) !== fmt(dopo)
  const v = cambiato ? dopo : prima
  return (
    <span style={{ color: segno || pct ? colore(pct ? (v ?? 0) : v) : undefined, fontWeight: cambiato ? 700 : undefined }}>
      {cambiato && <span style={{ color: '#9CA3AF', fontWeight: 400, textDecoration: 'line-through', marginRight: 4 }}>{fmt(prima)}</span>}
      {fmt(v)}
    </span>
  )
}

function Riga({ nome, prima, dopo, evidenzia, stile }) {
  const ideale = somma(prima.ideale)
  const vac = (c) => somma(c.vacOperativo)
  return (
    <tr style={{ ...stile, background: evidenzia ? '#FFFBEB' : stile?.background }}>
      <td style={{ whiteSpace: 'nowrap' }}>{nome}</td>
      <td style={tdNum}>{ideale}</td>
      <td style={tdNum}><Valore prima={somma(prima.operativo)} dopo={dopo && somma(dopo.operativo)} segno={false} /></td>
      <td style={tdNum}><Valore prima={vac(prima)} dopo={dopo && vac(dopo)} /></td>
      <td style={tdNum}><Valore prima={percentuale(vac(prima), ideale)} dopo={dopo && percentuale(vac(dopo), ideale)} pct /></td>
      {RUOLI.map(r => <td key={r} style={tdNum}><Valore prima={prima.vacOperativo[r]} dopo={dopo?.vacOperativo[r]} /></td>)}
    </tr>
  )
}

const MOSSA_VUOTA = { utente: '', negozio_a: '', ruolo_a: '', data_effettiva: '' }

export default function AreeMatrix({ dati, admin, onCambio }) {
  const [mosse, setMosse] = useState([])
  const [nuova, setNuova] = useState(MOSSA_VUOTA)
  const [cerca, setCerca] = useState('')
  const [considera, setConsidera] = useState(true)
  const [salvate, setSalvate] = useState([])
  const [corrente, setCorrente] = useState(null) // { id, nome }
  const [nomeSim, setNomeSim] = useState('')
  const [occupato, setOccupato] = useState(false)

  const caricaSalvate = () => api.get('/matrix/simulazioni/').then(({ data }) => setSalvate(data)).catch(() => {})
  useEffect(() => { caricaSalvate() }, [])

  const negozio = useMemo(() => Object.fromEntries(dati.negozi.map(n => [n.id, n])), [dati])
  const programmati = useMemo(() => dati.spostamenti.map(s => ({ utente: s.utente, negozio_a: s.negozio_a_id, ruolo_a: s.ruolo_a_chiave })), [dati])
  const base = useMemo(() => (considera ? applicaMosse(dati.persone, programmati) : dati.persone), [dati, programmati, considera])
  const persona = useMemo(() => Object.fromEntries(base.map(p => [p.id, p])), [base])
  const prima = useMemo(() => conta(dati.negozi, base), [dati, base])
  const dopo = useMemo(() => (mosse.length ? conta(dati.negozi, applicaMosse(base, mosse)) : null), [dati, base, mosse])
  const toccati = new Set(mosse.flatMap(m => [Number(m.negozio_a), persona[m.utente]?.negozio]))

  const etichetta = (p) => `${p.cognome} ${p.nome} · ${p.ruolo === 'GWU' ? 'GWU RA-TM' : p.ruolo}${p.long_absence ? ' (LA)' : ''} · ${negozio[p.negozio]?.nome || ''}`
  const opzioni = useMemo(() => {
    const t = cerca.trim().toLowerCase()
    if (t.length < 2) return []
    return base.filter(p => `${p.cognome} ${p.nome}`.toLowerCase().includes(t)).slice(0, 12)
  }, [base, cerca])

  const aggiungi = () => {
    if (!nuova.utente || !nuova.negozio_a) { toast.error('Scegli la persona e il negozio di arrivo.'); return }
    setMosse(m => [...m.filter(x => x.utente !== nuova.utente), { ...nuova, negozio_a: Number(nuova.negozio_a), ruolo_a: nuova.ruolo_a || null }])
    setNuova(MOSSA_VUOTA); setCerca('')
  }

  const salva = async () => {
    const nome = (nomeSim || corrente?.nome || '').trim()
    if (!nome) { toast.error('Dai un nome alla simulazione.'); return }
    try {
      const corpo = { nome, mosse }
      const { data } = corrente
        ? await api.put(`/matrix/simulazioni/${corrente.id}/`, corpo)
        : await api.post('/matrix/simulazioni/', corpo)
      setCorrente({ id: data.id, nome: data.nome }); setNomeSim(data.nome)
      toast.success('Simulazione salvata.'); caricaSalvate()
    } catch (e) { toast.error(e.response?.data?.detail || 'Salvataggio non riuscito.') }
  }
  const apri = (id) => {
    const s = salvate.find(x => String(x.id) === String(id))
    if (!s) { setCorrente(null); setNomeSim(''); setMosse([]); return }
    setCorrente({ id: s.id, nome: s.nome }); setNomeSim(s.nome)
    setMosse(s.mosse.map(m => ({ ...m, data_effettiva: m.data_effettiva || '' })))
  }
  const elimina = async () => {
    if (!corrente || !window.confirm(`Eliminare la simulazione "${corrente.nome}"?`)) return
    await api.delete(`/matrix/simulazioni/${corrente.id}/`).catch(() => {})
    apri(null); caricaSalvate()
  }
  const rendiEffettiva = async () => {
    if (mosse.some(m => !m.data_effettiva)) { toast.error('Ogni spostamento ha bisogno della data in cui diventa effettivo.'); return }
    if (!window.confirm(`Rendere effettivi ${mosse.length} spostamenti? Ognuno cambia il mapping solo alla sua data: fino al giorno prima resta tutto com'è.`)) return
    setOccupato(true)
    try {
      const { data } = await api.post('/matrix/spostamenti/', { mosse, simulazione: corrente?.id })
      toast.success(`${data.creati} spostamenti programmati${data.applicati_subito ? `, ${data.applicati_subito} già applicati (data di oggi)` : ''}.`)
      setMosse([]); onCambio()
    } catch (e) { toast.error(e.response?.data?.detail || 'Operazione non riuscita.') } finally { setOccupato(false) }
  }

  const aree = perArea(dati.negozi)
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="card"><div className="card-body" style={{ display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <b style={{ fontSize: 14 }}>🧪 Simulazione</b>
          <select className="form-control" style={{ maxWidth: 240 }} value={corrente?.id || ''} onChange={e => apri(e.target.value)}>
            <option value="">Nuova simulazione</option>
            {salvate.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
          <input className="form-control" style={{ maxWidth: 220 }} placeholder="Nome della simulazione" value={nomeSim} onChange={e => setNomeSim(e.target.value)} />
          <button className="btn btn-secondary btn-sm" onClick={salva}>💾 Salva</button>
          {corrente && <button className="btn btn-ghost btn-sm" onClick={elimina}>🗑️</button>}
          <label style={{ fontSize: 12.5, display: 'flex', gap: 4, alignItems: 'center', marginLeft: 'auto' }}>
            <input type="checkbox" checked={considera} onChange={e => setConsidera(e.target.checked)} />
            Parti dagli spostamenti già programmati ({dati.spostamenti.length})
          </label>
        </div>
        <p style={{ fontSize: 12, color: '#6B7280', margin: 0 }}>
          Sposta le persone e guarda come cambiano vacancies e percentuali. La simulazione non cambia nulla in Kollegas.
        </p>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ position: 'relative' }}>
            <input className="form-control" style={{ width: 260 }} placeholder="Persona (scrivi il nome)…" value={cerca}
              onChange={e => { setCerca(e.target.value); setNuova(n => ({ ...n, utente: '' })) }} />
            {opzioni.length > 0 && !nuova.utente && (
              <div style={{ position: 'absolute', zIndex: 20, top: '100%', left: 0, width: 360, background: '#fff', border: '1px solid #E5E7EB', borderRadius: 6, boxShadow: '0 6px 18px rgba(0,0,0,.12)' }}>
                {opzioni.map(p => (
                  <div key={p.id} style={{ padding: '6px 10px', fontSize: 12.5, cursor: 'pointer' }}
                    onMouseDown={() => { setNuova(n => ({ ...n, utente: p.id })); setCerca(etichetta(p)) }}>{etichetta(p)}</div>
                ))}
              </div>
            )}
          </div>
          <select className="form-control" style={{ width: 200 }} value={nuova.negozio_a} onChange={e => setNuova(n => ({ ...n, negozio_a: e.target.value }))}>
            <option value="">Negozio di arrivo…</option>
            {dati.negozi.map(n => <option key={n.id} value={n.id}>{n.nome}</option>)}
          </select>
          <select className="form-control" style={{ width: 150 }} value={nuova.ruolo_a} onChange={e => setNuova(n => ({ ...n, ruolo_a: e.target.value }))}>
            <option value="">Stesso ruolo</option>
            {RUOLI.map(r => <option key={r} value={r}>Diventa {r}</option>)}
          </select>
          <input type="date" className="form-control" style={{ width: 150 }} title="Data in cui diventa effettivo" value={nuova.data_effettiva}
            onChange={e => setNuova(n => ({ ...n, data_effettiva: e.target.value }))} />
          <button className="btn btn-primary btn-sm" onClick={aggiungi}>＋ Aggiungi</button>
        </div>
        {mosse.length > 0 && (
          <div className="table-wrapper"><table>
            <thead><tr><th>Persona</th><th>Da</th><th>A</th><th>Ruolo</th><th>Dal</th><th /></tr></thead>
            <tbody>{mosse.map(m => {
              const p = persona[m.utente]
              return (
                <tr key={m.utente}>
                  <td>{p ? `${p.cognome} ${p.nome}` : `#${m.utente}`}</td>
                  <td>{negozio[p?.negozio]?.nome || '—'}</td>
                  <td style={{ fontWeight: 600 }}>{negozio[m.negozio_a]?.nome}</td>
                  <td>{m.ruolo_a ? `${p?.ruolo} → ${m.ruolo_a}` : p?.ruolo}</td>
                  <td><input type="date" className="form-control" style={{ width: 140, padding: '2px 6px' }} value={m.data_effettiva || ''}
                    onChange={e => setMosse(ms => ms.map(x => (x.utente === m.utente ? { ...x, data_effettiva: e.target.value } : x)))} /></td>
                  <td><button className="btn btn-ghost btn-sm" onClick={() => setMosse(ms => ms.filter(x => x.utente !== m.utente))}>✕</button></td>
                </tr>
              )
            })}</tbody>
          </table></div>
        )}
        {mosse.length > 0 && admin && (
          <div><button className="btn btn-primary btn-sm" disabled={occupato} onClick={rendiEffettiva}>
            ✅ Rendi effettivi ({mosse.length}) alla loro data
          </button></div>
        )}
      </div></div>

      {aree.map(a => {
        const tPrima = totaleDi(a.negozi.map(n => prima[n.id]))
        const tDopo = dopo && totaleDi(a.negozi.map(n => dopo[n.id]))
        return (
          <div key={a.numero} className="card"><div className="card-body">
            <h3 style={{ margin: '0 0 8px', fontSize: 15, color: '#1F3864' }}>
              {a.numero ? `Area ${a.numero}` : 'Senza area'}{a.manager && <span style={{ fontWeight: 400, fontSize: 13 }}> · {a.manager}</span>}
            </h3>
            <div className="table-wrapper"><table>
              <thead><tr>
                <th>Negozio</th><th style={thNum}>Team ideale</th><th style={thNum}>Operativo</th>
                <th style={thNum}>Vacancies</th><th style={thNum}>% vacancies</th>
                {RUOLI.map(r => <th key={r} style={thNum}>{r}</th>)}
              </tr></thead>
              <tbody>
                {a.negozi.map(n => (
                  <Riga key={n.id} nome={n.nome} prima={prima[n.id]} dopo={dopo?.[n.id]} evidenzia={toccati.has(n.id)} />
                ))}
                <Riga nome="TOTALE AREA" prima={tPrima} dopo={tDopo} stile={{ fontWeight: 700, background: '#F3F4F6' }} />
              </tbody>
            </table></div>
          </div></div>
        )
      })}
      <div className="card"><div className="card-body">
        <div className="table-wrapper"><table>
          <thead><tr>
            <th /><th style={thNum}>Team ideale</th><th style={thNum}>Operativo</th><th style={thNum}>Vacancies</th><th style={thNum}>% vacancies</th>
            {RUOLI.map(r => <th key={r} style={thNum}>{r}</th>)}
          </tr></thead>
          <tbody><Riga nome="ITALIA" prima={prima.totale} dopo={dopo?.totale} stile={{ fontWeight: 700 }} /></tbody>
        </table></div>
      </div></div>
    </div>
  )
}
