import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import {
  RUOLI, applicaMosse, applicaRitocchi, conta, fmtData, fmtPct, fmtSegno, percentuale, perArea, somma, totaleDi,
} from '../../utils/matrix'
import { tdNum, thNum } from './GrandTotalMatrix'

// Foglio "aree" (17/12/2026, rifatto): per ogni Area, a sinistra i numeri di oggi e subito accanto
// lo spazio della simulazione. Si cambiano i numeri direttamente con − e +, oppure si trascinano
// sui negozi le persone in attesa di destinazione: vacancies e % si ricalcolano da sole.
// La simulazione non cambia nulla in Kollegas.

const NOMI = { SM: 'SM', AM: 'AM', DM: 'DM', TM: 'TeM', VM: 'VM' }
const GIALLO = '#FFFBEB'
const colore = (v) => (v < 0 ? '#B91C1C' : v > 0 ? '#1D4ED8' : '#9CA3AF')
const pctVac = (c) => percentuale(somma(c.vacOperativo), somma(c.ideale))

// Migliora se la % di vacancies si avvicina a zero (meno posti scoperti o meno persone in più).
function Effetto({ prima, dopo }) {
  if (prima === null || dopo === null) return <span style={{ color: '#D1D5DB' }}>—</span>
  const punti = Math.round(Math.abs(prima) * 100) - Math.round(Math.abs(dopo) * 100)
  if (!punti) return <span style={{ color: '#D1D5DB' }}>—</span>
  return (
    <span style={{ fontWeight: 700, color: punti > 0 ? '#15803D' : '#B91C1C' }} title={punti > 0 ? 'Migliora' : 'Peggiora'}>
      {punti > 0 ? '▲' : '▼'} {Math.abs(punti)} pt
    </span>
  )
}

function Stepper({ valore, prima, vac, onCambia }) {
  const cambiato = valore !== prima
  const btn = { border: 'none', background: 'transparent', cursor: 'pointer', padding: '0 3px', fontSize: 13, lineHeight: 1, color: '#6B7280' }
  return (
    <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{
        display: 'inline-flex', alignItems: 'center', border: `1px solid ${cambiato ? '#F59E0B' : '#E5E7EB'}`,
        borderRadius: 6, background: '#fff',
      }}>
        <button type="button" style={btn} onClick={() => onCambia(Math.max(0, valore - 1))} disabled={valore <= 0} title="Una persona in meno">−</button>
        <span style={{ minWidth: 16, textAlign: 'center', fontWeight: cambiato ? 700 : 500 }}>{valore}</span>
        <button type="button" style={btn} onClick={() => onCambia(valore + 1)} title="Una persona in più">+</button>
      </div>
      <span style={{ fontSize: 9, lineHeight: '11px', fontWeight: 700, color: colore(vac) }}>{vac === 0 ? '=' : fmtSegno(vac)}</span>
    </div>
  )
}

function Riga({ nome, sotto, prima, dopo, onRuolo, evidenzia, stile, dropProps }) {
  const vPrima = somma(prima.vacOperativo)
  const vDopo = somma(dopo.vacOperativo)
  const sim = { background: evidenzia ? '#FEF3C7' : GIALLO }
  return (
    <tr style={{ ...stile }} {...dropProps}>
      <td style={{ whiteSpace: 'nowrap', background: evidenzia ? '#FEF3C7' : stile?.background }}>
        {nome}{sotto}
      </td>
      <td style={tdNum}>{somma(prima.ideale)}</td>
      <td style={tdNum}>{somma(prima.operativo)}</td>
      <td style={{ ...tdNum, color: colore(vPrima), fontWeight: 600 }}>{fmtSegno(vPrima)}</td>
      <td style={{ ...tdNum, color: colore(vPrima), borderRight: '3px solid #F59E0B' }}>{fmtPct(pctVac(prima))}</td>
      {RUOLI.map(r => (
        <td key={r} style={{ ...tdNum, ...sim, padding: '2px 1px' }}>
          {onRuolo
            ? <Stepper valore={dopo.operativo[r]} prima={prima.operativo[r]} vac={dopo.vacOperativo[r]} onCambia={v => onRuolo(r, v)} />
            : <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center' }}>
                <span style={{ fontWeight: dopo.operativo[r] !== prima.operativo[r] ? 700 : undefined }}>{dopo.operativo[r]}</span>
                <span style={{ fontSize: 9, lineHeight: '11px', fontWeight: 700, color: colore(dopo.vacOperativo[r]) }}>
                  {dopo.vacOperativo[r] === 0 ? '=' : fmtSegno(dopo.vacOperativo[r])}
                </span>
              </div>}
        </td>
      ))}
      <td style={{ ...tdNum, ...sim, color: colore(vDopo), fontWeight: 700 }}>{fmtSegno(vDopo)}</td>
      <td style={{ ...tdNum, ...sim, color: colore(vDopo), fontWeight: 700 }}>{fmtPct(pctVac(dopo))}</td>
      <td style={{ ...tdNum, ...sim }}><Effetto prima={pctVac(prima)} dopo={pctVac(dopo)} /></td>
    </tr>
  )
}

function Intestazione({ titolo = 'Negozio' }) {
  return (
    <thead>
      <tr>
        <th rowSpan={2}>{titolo}</th>
        <th colSpan={4} style={{ ...thNum, borderRight: '3px solid #F59E0B' }}>Oggi (team operativo)</th>
        <th colSpan={8} style={{ ...thNum, background: '#FEF3C7', color: '#92400E' }}>🧪 Simulazione: usa − e + oppure trascina qui le persone</th>
      </tr>
      <tr>
        <th style={thNum}>Ideale</th><th style={thNum}>Operativo</th><th style={thNum}>Vacancies</th>
        <th style={{ ...thNum, borderRight: '3px solid #F59E0B' }}>%</th>
        {RUOLI.map(r => <th key={r} style={{ ...thNum, background: '#FEF3C7' }}>{NOMI[r]}</th>)}
        <th style={{ ...thNum, background: '#FEF3C7' }}>Vacancies</th>
        <th style={{ ...thNum, background: '#FEF3C7' }}>%</th>
        <th style={{ ...thNum, background: '#FEF3C7' }} title="Quanto si avvicina a zero la % di vacancies">Effetto</th>
      </tr>
    </thead>
  )
}

// Previsione (17/12/2026): con − e + si tolgono o si aggiungono "teste"; qui si vede cosa resta da
// rimettere da qualche parte. Per ruolo: da dove sono state tolte, dove sono state aggiunte, il saldo.
export function previsione(negozi, base, dopo) {
  const perRuolo = {}
  for (const r of RUOLI) {
    const via = [], dentro = []
    for (const n of negozi) {
      const d = (dopo[n.id]?.operativo[r] || 0) - (base[n.id]?.operativo[r] || 0)
      if (d < 0) via.push({ n, q: -d })
      if (d > 0) dentro.push({ n, q: d })
    }
    if (via.length || dentro.length) {
      perRuolo[r] = { via, dentro, saldo: dentro.reduce((t, x) => t + x.q, 0) - via.reduce((t, x) => t + x.q, 0) }
    }
  }
  const aperti = Object.values(perRuolo).reduce((t, x) => t + Math.abs(x.saldo), 0)
  return { perRuolo, aperti }
}

const sigla = (n) => n.codice || n.nome
const etich = (n) => [n.codice, n.nome.replace(/^Primark\s+/i, '').slice(0, 3)].filter(Boolean).join(' ')

function Previsione({ prev }) {
  const voci = Object.entries(prev.perRuolo)
  if (!voci.length) return <p style={{ fontSize: 12, color: '#6B7280', margin: '0 0 8px' }}>Nessun numero cambiato con − e + in questa Area.</p>
  return (
    <div style={{ background: '#F8FAFC', border: '1px solid #E5E7EB', borderRadius: 8, padding: '8px 10px', margin: '0 0 8px', display: 'grid', gap: 5, fontSize: 12.5 }}>
      {voci.map(([r, x]) => (
        <div key={r} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <b style={{ minWidth: 34 }}>{NOMI[r]}</b>
          {x.saldo < 0 && <span style={{ color: '#B91C1C', fontWeight: 700 }}>
            {-x.saldo} {NOMI[r]} da piazzare (da {x.via.map(v => sigla(v.n)).join(', ')})</span>}
          {x.saldo > 0 && <span style={{ color: '#1D4ED8', fontWeight: 700 }}>
            {x.saldo} {NOMI[r]} da trovare (per {x.dentro.map(v => sigla(v.n)).join(', ')})</span>}
          {x.saldo === 0 && <span style={{ color: '#15803D', fontWeight: 700 }}>✓ in pari</span>}
          <span style={{ color: '#6B7280', fontSize: 11.5 }}>
            {x.via.length > 0 && <>tolti: {x.via.map(v => `${etich(v.n)} −${v.q}`).join(' · ')}</>}
            {x.via.length > 0 && x.dentro.length > 0 && '  →  '}
            {x.dentro.length > 0 && <>aggiunti: {x.dentro.map(v => `${etich(v.n)} +${v.q}`).join(' · ')}</>}
          </span>
        </div>
      ))}
    </div>
  )
}

// Le persone in attesa di destinazione: si trascinano su un negozio (o si sceglie dal menu).
function InAttesa({ persone, dove, negozio, negozi, onAssegna }) {
  if (!persone.length) return <p style={{ fontSize: 12.5, color: '#6B7280', margin: 0 }}>Nessun GWU RA-TM con feedback positivo in attesa di destinazione.</p>
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {persone.map(p => {
        const a = dove[p.utente]
        return (
          <div key={p.utente} draggable onDragStart={e => { e.dataTransfer.setData('text/plain', String(p.utente)); e.dataTransfer.effectAllowed = 'move' }}
            title={`Trascinalo su un negozio${p.preferenza ? ` · preferenza: ${p.preferenza}` : ''}${p.preferenza_note ? ` (${p.preferenza_note})` : ''}`}
            style={{
              border: `1px solid ${a ? '#F59E0B' : '#CBD5E1'}`, background: a ? '#FEF3C7' : '#fff', borderRadius: 8,
              padding: '5px 8px', fontSize: 12, cursor: 'grab', minWidth: 180,
            }}>
            <div style={{ fontWeight: 700 }}>⠿ {p.cognome} {p.nome} <span style={{ fontWeight: 500, color: '#6B7280' }}>· {p.ruolo_target}</span></div>
            <div style={{ fontSize: 11, color: '#6B7280' }}>
              da {p.negozio_nome || '—'} · nomina {fmtData(p.data_nomina)}{p.preferenza && ` · ${p.preferenza}`}
            </div>
            <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginTop: 3 }}>
              <select className="form-control" style={{ fontSize: 11, padding: '1px 4px', height: 22 }} value={a || ''}
                onChange={e => onAssegna(p, e.target.value ? Number(e.target.value) : null)}>
                <option value="">— destinazione —</option>
                {negozi.map(n => <option key={n.id} value={n.id}>{n.nome}</option>)}
              </select>
              {a && <button className="btn btn-ghost btn-sm" style={{ padding: '0 4px' }} onClick={() => onAssegna(p, null)} title="Togli">✕</button>}
            </div>
            {a && <div style={{ fontSize: 11, fontWeight: 700, color: '#92400E' }}>→ {negozio[a]?.nome}
              {a === p.proposta && p.proposta_da && <span style={{ fontWeight: 400, color: '#6B7280' }}> · proposta da {p.proposta_da}</span>}</div>}
          </div>
        )
      })}
    </div>
  )
}

const MOSSA_VUOTA = { utente: '', negozio_a: '', ruolo_a: '', data_effettiva: '' }

// Lo spostamento di una persona precisa, con la data: serve all'Admin per renderlo effettivo.
function SpostaPersona({ base, negozi, negozio, onAggiungi }) {
  const [nuova, setNuova] = useState(MOSSA_VUOTA)
  const [cerca, setCerca] = useState('')
  const etichetta = (p) => `${p.cognome} ${p.nome} · ${p.ruolo === 'GWU' ? 'GWU RA-TM' : p.ruolo}${p.long_absence ? ' (LA)' : ''} · ${negozio[p.negozio]?.nome || ''}`
  const opzioni = useMemo(() => {
    const t = cerca.trim().toLowerCase()
    if (t.length < 2) return []
    return base.filter(p => `${p.cognome} ${p.nome}`.toLowerCase().includes(t)).slice(0, 12)
  }, [base, cerca])
  const aggiungi = () => {
    if (!nuova.utente || !nuova.negozio_a) { toast.error('Scegli la persona e il negozio di arrivo.'); return }
    onAggiungi({ ...nuova, negozio_a: Number(nuova.negozio_a), ruolo_a: nuova.ruolo_a || null })
    setNuova(MOSSA_VUOTA); setCerca('')
  }
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'flex-start' }}>
      <div style={{ position: 'relative' }}>
        <input className="form-control" style={{ width: 240 }} placeholder="Persona (scrivi il nome)…" value={cerca}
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
      <select className="form-control" style={{ width: 190 }} value={nuova.negozio_a} onChange={e => setNuova(n => ({ ...n, negozio_a: e.target.value }))}>
        <option value="">Negozio di arrivo…</option>
        {negozi.map(n => <option key={n.id} value={n.id}>{n.nome}</option>)}
      </select>
      <select className="form-control" style={{ width: 140 }} value={nuova.ruolo_a} onChange={e => setNuova(n => ({ ...n, ruolo_a: e.target.value }))}>
        <option value="">Stesso ruolo</option>
        {RUOLI.map(r => <option key={r} value={r}>Diventa {NOMI[r]}</option>)}
      </select>
      <input type="date" className="form-control" style={{ width: 145 }} title="Data in cui diventa effettivo" value={nuova.data_effettiva}
        onChange={e => setNuova(n => ({ ...n, data_effettiva: e.target.value }))} />
      <button className="btn btn-primary btn-sm" onClick={aggiungi}>＋ Aggiungi</button>
    </div>
  )
}

export default function AreeMatrix({ dati, admin, onCambio }) {
  const [mosse, setMosse] = useState([])
  const [ritocchi, setRitocchi] = useState({})
  const [considera, setConsidera] = useState(true)
  const [salvate, setSalvate] = useState([])
  const [corrente, setCorrente] = useState(null) // { id, nome }
  const [nomeSim, setNomeSim] = useState('')
  const [occupato, setOccupato] = useState(false)
  const [vediAttesa, setVediAttesa] = useState(false)
  const [vediSposta, setVediSposta] = useState(false)
  const [sopra, setSopra] = useState(null) // negozio su cui si sta trascinando
  const [dest, setDest] = useState({}) // destinazioni dei GWU in attesa: { utente: negozioId }
  const [vediPrev, setVediPrev] = useState({}) // Aree con la Previsione aperta

  const caricaSalvate = () => api.get('/matrix/simulazioni/').then(({ data }) => setSalvate(data)).catch(() => {})
  useEffect(() => { caricaSalvate() }, [])

  const inAttesa = useMemo(() => dati.in_attesa || [], [dati])
  const idAttesa = useMemo(() => new Set(inAttesa.map(p => p.utente)), [inAttesa])
  // Le destinazioni già proposte (da Matrix o da Destinazioni GWU) partono già piazzate.
  useEffect(() => { setDest(Object.fromEntries(inAttesa.filter(p => p.proposta).map(p => [p.utente, p.proposta]))) }, [inAttesa])
  const negozio = useMemo(() => Object.fromEntries(dati.negozi.map(n => [n.id, n])), [dati])
  const programmati = useMemo(() => dati.spostamenti.map(s => ({ utente: s.utente, negozio_a: s.negozio_a_id, ruolo_a: s.ruolo_a_chiave })), [dati])
  const base = useMemo(() => {
    const persone = considera ? applicaMosse(dati.persone, programmati) : dati.persone
    // Chi è in attesa ma non risulta tra le persone di Matrix (es. ruolo diverso) entra come GWU del suo negozio.
    const presenti = new Set(persone.map(p => p.id))
    const extra = inAttesa.filter(p => !presenti.has(p.utente)).map(p => ({
      id: p.utente, cognome: p.cognome, nome: p.nome, negozio: p.negozio, ruolo: 'GWU', long_absence: false, sesso: p.sesso,
    }))
    return extra.length ? [...persone, ...extra] : persone
  }, [dati, programmati, considera, inAttesa])
  const persona = useMemo(() => Object.fromEntries(base.map(p => [p.id, p])), [base])
  const prima = useMemo(() => conta(dati.negozi, base), [dati, base])
  const mosseGwu = useMemo(() => inAttesa.filter(p => dest[p.utente]).map(p => (
    { utente: p.utente, negozio_a: dest[p.utente], ruolo_a: p.ruolo_target === 'VM' ? 'VM' : 'TM', gwu: true })), [inAttesa, dest])
  const tutte = useMemo(() => [...mosseGwu, ...mosse], [mosseGwu, mosse])
  const conPersone = useMemo(() => (tutte.length ? conta(dati.negozi, applicaMosse(base, tutte)) : prima), [dati, base, tutte, prima])
  const dopo = useMemo(() => applicaRitocchi(conPersone, dati.negozi, ritocchi), [conPersone, dati, ritocchi])

  const cambiati = useMemo(() => {
    const s = new Set(Object.keys(ritocchi).map(Number))
    for (const m of tutte) { s.add(Number(m.negozio_a)); if (persona[m.utente]) s.add(persona[m.utente].negozio) }
    return s
  }, [ritocchi, tutte, persona])
  const arrivi = useMemo(() => {
    const per = {}
    for (const m of tutte) (per[m.negozio_a] ||= []).push(m)
    return per
  }, [tutte])

  // Il numero scritto nello schema diventa un ritocco rispetto ai conteggi con le persone spostate.
  const cambiaRuolo = (negId, ruolo, valore) => setRitocchi(rt => {
    const delta = valore - conPersone[negId].operativo[ruolo]
    const riga = { ...(rt[negId] || {}) }
    if (delta) riga[ruolo] = delta; else delete riga[ruolo]
    const out = { ...rt }
    if (Object.keys(riga).length) out[negId] = riga; else delete out[negId]
    return out
  })
  // Chi può (Admin, sezione GWU, Area Manager) propone davvero la destinazione: arriva subito in
  // Destinazioni GWU. Lì gli Area Manager fanno "Salva e blocca"; la conferma definitiva è la COMUNICAZIONE dell'Admin.
  const assegna = async (p, negId) => {
    const prima_ = dest[p.utente]
    setDest(d => { const o = { ...d }; if (negId) o[p.utente] = negId; else delete o[p.utente]; return o })
    if (!dati.puo_proporre) return
    try {
      await api.post('/matrix/destinazione/', { utente: p.utente, negozio: negId || null })
      toast.success(negId ? `${p.cognome}: proposta ${negozio[negId]?.nome} in Destinazioni GWU.` : `${p.cognome}: proposta tolta.`)
    } catch (e) {
      setDest(d => { const o = { ...d }; if (prima_) o[p.utente] = prima_; else delete o[p.utente]; return o })
      toast.error(e.response?.data?.detail || 'Proposta non salvata.')
    }
  }
  const togli = (m) => {
    if (m.gwu) { const p = inAttesa.find(x => x.utente === m.utente); if (p) assegna(p, null) } else setMosse(ms => ms.filter(x => x.utente !== m.utente))
  }
  const dropProps = (n) => ({
    onDragOver: e => { e.preventDefault(); if (sopra !== n.id) setSopra(n.id) },
    onDragLeave: () => setSopra(s => (s === n.id ? null : s)),
    onDrop: e => {
      e.preventDefault(); setSopra(null)
      const id = Number(e.dataTransfer.getData('text/plain'))
      const p = inAttesa.find(x => x.utente === id)
      if (p) assegna(p, n.id)
    },
  })
  const azzera = () => { setMosse([]); setRitocchi({}) }

  const salva = async () => {
    const nome = (nomeSim || corrente?.nome || '').trim()
    if (!nome) { toast.error('Dai un nome alla simulazione.'); return }
    try {
      const corpo = {
        nome, ritocchi,
        mosse: mosse.map(({ utente, negozio_a, ruolo_a, data_effettiva }) => ({ utente, negozio_a, ruolo_a, data_effettiva: data_effettiva || null })),
      }
      const { data } = corrente
        ? await api.put(`/matrix/simulazioni/${corrente.id}/`, corpo)
        : await api.post('/matrix/simulazioni/', corpo)
      setCorrente({ id: data.id, nome: data.nome }); setNomeSim(data.nome)
      toast.success('Simulazione salvata.'); caricaSalvate()
    } catch (e) { toast.error(e.response?.data?.detail || 'Salvataggio non riuscito.') }
  }
  const apri = (id) => {
    const s = salvate.find(x => String(x.id) === String(id))
    if (!s) { setCorrente(null); setNomeSim(''); azzera(); return }
    setCorrente({ id: s.id, nome: s.nome }); setNomeSim(s.nome)
    setMosse(s.mosse.filter(m => !idAttesa.has(m.utente)).map(m => ({ ...m, data_effettiva: m.data_effettiva || '' })))
    setRitocchi(Object.fromEntries(Object.entries(s.ritocchi || {}).map(([k, v]) => [Number(k), v])))
  }
  const elimina = async () => {
    if (!corrente || !window.confirm(`Eliminare la simulazione "${corrente.nome}"?`)) return
    await api.delete(`/matrix/simulazioni/${corrente.id}/`).catch(() => {})
    apri(null); caricaSalvate()
  }
  // Solo gli spostamenti di persone precise; le destinazioni GWU si confermano nella loro sezione.
  const effettivabili = mosse.filter(m => !idAttesa.has(m.utente))
  const rendiEffettiva = async () => {
    if (effettivabili.some(m => !m.data_effettiva)) { toast.error('Ogni spostamento ha bisogno della data in cui diventa effettivo.'); return }
    if (!window.confirm(`Rendere effettivi ${effettivabili.length} spostamenti? Ognuno cambia il mapping solo alla sua data: fino al giorno prima resta tutto com'è.`)) return
    setOccupato(true)
    try {
      const { data } = await api.post('/matrix/spostamenti/', { mosse: effettivabili, simulazione: corrente?.id })
      toast.success(`${data.creati} spostamenti programmati${data.applicati_subito ? `, ${data.applicati_subito} già applicati (data di oggi)` : ''}.`)
      setMosse(ms => ms.filter(m => idAttesa.has(m.utente))); onCambio()
    } catch (e) { toast.error(e.response?.data?.detail || 'Operazione non riuscita.') } finally { setOccupato(false) }
  }

  const aree = perArea(dati.negozi)
  const nAssegnati = mosseGwu.length
  const prevItalia = previsione(dati.negozi, conPersone, dopo)
  const qualcosa = mosse.length > 0 || Object.keys(ritocchi).length > 0
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="card"><div className="card-body" style={{ display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <b style={{ fontSize: 14 }}>🧪 Simulazione</b>
          <select className="form-control" style={{ maxWidth: 220 }} value={corrente?.id || ''} onChange={e => apri(e.target.value)}>
            <option value="">Nuova simulazione</option>
            {salvate.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
          <input className="form-control" style={{ maxWidth: 200 }} placeholder="Nome della simulazione" value={nomeSim} onChange={e => setNomeSim(e.target.value)} />
          <button className="btn btn-secondary btn-sm" onClick={salva}>💾 Salva</button>
          {corrente && <button className="btn btn-ghost btn-sm" onClick={elimina} title="Elimina la simulazione">🗑️</button>}
          {qualcosa && <button className="btn btn-ghost btn-sm" onClick={azzera}>↺ Azzera</button>}
          <button className={`btn btn-sm ${vediAttesa ? 'btn-primary' : 'btn-secondary'}`} style={{ marginLeft: 'auto' }} onClick={() => setVediAttesa(v => !v)}>
            👥 In attesa di destinazione ({inAttesa.length}){nAssegnati ? ` · ${nAssegnati} piazzati` : ''}
          </button>
        </div>
        <p style={{ fontSize: 12, color: '#6B7280', margin: 0 }}>
          Nella parte gialla di ogni Area cambia i numeri con − e +, oppure trascina sui negozi le persone in attesa:
          vacancies, % ed effetto si aggiornano subito. ▲ verde = la % migliora, ▼ rosso = peggiora. La simulazione non cambia nulla in Kollegas.
        </p>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', fontSize: 12.5 }}>
          <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <input type="checkbox" checked={considera} onChange={e => setConsidera(e.target.checked)} />
            Parti dagli spostamenti già programmati ({dati.spostamenti.length})
          </label>
          <button className="btn btn-ghost btn-sm" onClick={() => setVediSposta(v => !v)}>
            {vediSposta ? '▾' : '▸'} Sposta una persona precisa{admin ? ' (per renderlo effettivo)' : ''}
          </button>
        </div>
        {vediSposta && (
          <SpostaPersona base={base} negozi={dati.negozi} negozio={negozio}
            onAggiungi={m => setMosse(ms => [...ms.filter(x => x.utente !== m.utente), m])} />
        )}
        {effettivabili.length > 0 && (
          <div className="table-wrapper"><table>
            <thead><tr><th>Persona</th><th>Da</th><th>A</th><th>Ruolo</th><th>Dal</th><th /></tr></thead>
            <tbody>{effettivabili.map(m => {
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
        {effettivabili.length > 0 && admin && (
          <div><button className="btn btn-primary btn-sm" disabled={occupato} onClick={rendiEffettiva}>
            ✅ Rendi effettivi ({effettivabili.length}) alla loro data
          </button></div>
        )}
        {prevItalia.aperti > 0 && (
          <p style={{ fontSize: 12, margin: 0 }}>
            🧮 <b>Saldo Italia:</b>{' '}
            {Object.entries(prevItalia.perRuolo).filter(([, x]) => x.saldo).map(([r, x]) => (
              <span key={r} style={{ color: x.saldo < 0 ? '#B91C1C' : '#1D4ED8', fontWeight: 700, marginRight: 8 }}>
                {Math.abs(x.saldo)} {NOMI[r]} {x.saldo < 0 ? 'da piazzare' : 'da trovare'}
              </span>
            ))}
          </p>
        )}
        <p style={{ fontSize: 11.5, color: '#92400E', margin: 0 }}>
          {dati.puo_proporre
            ? 'I GWU RA-TM piazzati qui arrivano subito come proposta in GWU RA-TM → Destinazioni. Gli Area Manager le chiudono con "Salva e blocca", l\'Admin dà la conferma definitiva con COMUNICAZIONE.'
            : 'I GWU RA-TM piazzati qui restano una prova tua: le destinazioni vere si propongono in GWU RA-TM → Destinazioni.'}
        </p>
      </div></div>

      {/* Resta in vista scorrendo le Aree, così si trascinano i nomi sui negozi. */}
      {vediAttesa && (
        <div style={{ position: 'sticky', top: 0, zIndex: 5, background: '#F8FAFC', border: '1px dashed #94A3B8', borderRadius: 8, padding: 10, maxHeight: 230, overflowY: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,.08)' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#1F3864', marginBottom: 6 }}>
            👥 In attesa di destinazione: trascina un nome su un negozio qui sotto, o scegli dal menu
            <button className="btn btn-ghost btn-sm" style={{ float: 'right', padding: '0 6px' }} onClick={() => setVediAttesa(false)}>✕</button>
          </div>
          <InAttesa persone={inAttesa} dove={dest} negozio={negozio} negozi={dati.negozi} onAssegna={assegna} />
        </div>
      )}

      {aree.map(a => {
        const tPrima = totaleDi(a.negozi.map(n => prima[n.id]))
        const tDopo = totaleDi(a.negozi.map(n => dopo[n.id]))
        const prev = previsione(a.negozi, conPersone, dopo)
        const aperta = !!vediPrev[a.numero]
        return (
          <div key={a.numero} className="card"><div className="card-body">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '0 0 8px' }}>
              <h3 style={{ margin: 0, fontSize: 15, color: '#1F3864' }}>
                {a.numero ? `Area ${a.numero}` : 'Senza area'}{a.manager && <span style={{ fontWeight: 400, fontSize: 13 }}> · {a.manager}</span>}
              </h3>
              <button className={`btn btn-sm ${aperta ? 'btn-primary' : 'btn-secondary'}`}
                style={prev.aperti && !aperta ? { background: '#FEF3C7', borderColor: '#F59E0B', color: '#92400E' } : undefined}
                onClick={() => setVediPrev(v => ({ ...v, [a.numero]: !v[a.numero] }))}
                title="Le persone tolte o aggiunte con − e + che vanno ancora rimesse da qualche parte">
                🧮 Previsione{prev.aperti ? ` (${prev.aperti} da sistemare)` : ''}
              </button>
            </div>
            {aperta && <Previsione prev={prev} />}
            <div className="table-wrapper"><table style={{ fontSize: 12 }}>
              <Intestazione />
              <tbody>
                {a.negozi.map(n => (
                  <Riga key={n.id} nome={n.nome} prima={prima[n.id]} dopo={dopo[n.id]}
                    evidenzia={cambiati.has(n.id) || sopra === n.id}
                    stile={sopra === n.id ? { outline: '2px dashed #F59E0B' } : undefined}
                    onRuolo={(r, v) => cambiaRuolo(n.id, r, v)} dropProps={dropProps(n)}
                    sotto={arrivi[n.id]?.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginTop: 2 }}>
                        {arrivi[n.id].map(m => {
                          const p = persona[m.utente]
                          return (
                            <span key={m.utente} style={{ fontSize: 10, background: '#FDE68A', borderRadius: 4, padding: '0 4px', display: 'inline-flex', gap: 3, alignItems: 'center' }}>
                              👤 {p ? p.cognome : `#${m.utente}`}
                              <button type="button" onClick={() => togli(m)}
                                style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, fontSize: 10 }} title="Togli">✕</button>
                            </span>
                          )
                        })}
                      </div>
                    )} />
                ))}
                <Riga nome="TOTALE AREA" prima={tPrima} dopo={tDopo} stile={{ fontWeight: 700, background: '#F3F4F6' }} />
              </tbody>
            </table></div>
          </div></div>
        )
      })}
      <div className="card"><div className="card-body">
        <div className="table-wrapper"><table style={{ fontSize: 12 }}>
          <Intestazione titolo="" />
          <tbody><Riga nome="ITALIA" prima={prima.totale} dopo={dopo.totale} stile={{ fontWeight: 700 }} /></tbody>
        </table></div>
      </div></div>
    </div>
  )
}
