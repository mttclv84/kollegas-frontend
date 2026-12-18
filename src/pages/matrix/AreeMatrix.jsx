import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import {
  RUOLI, applicaMosse, applicaRitocchi, cognomiArea, conta, fmtData, fmtPct, fmtSegno, percentuale, perArea, somma, totaleDi,
} from '../../utils/matrix'
import { tdNum, thNum } from './GrandTotalMatrix'
import Riequilibrio from './Riequilibrio'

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

const etich = (n) => [n.codice, n.nome.replace(/^Primark\s+/i, '').slice(0, 3)].filter(Boolean).join(' ')

// Bilancio per ruolo (18/12/2026): righe fisse SM…VM, il ruolo al centro, a sinistra le persone
// da coprire (aggiunte con + e non ancora trovate), a destra quelle disponibili (tolte con − e da piazzare).
function Bilancio({ titolo, prev }) {
  const cella = (q, colore) => (
    <span style={{ minWidth: 22, textAlign: 'center', fontWeight: q ? 800 : 400, color: q ? colore : '#D1D5DB' }}>{q || '·'}</span>
  )
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'auto auto auto', columnGap: 8, rowGap: 1, alignItems: 'center', justifyItems: 'center' }}>
      <span style={{ gridColumn: '1 / 4', fontWeight: 700, color: '#1F3864', fontSize: 11.5 }}>{titolo}</span>
      <span style={{ fontSize: 9.5, color: '#B91C1C' }}>need</span>
      <span />
      <span style={{ fontSize: 9.5, color: '#1D4ED8' }}>disponibili</span>
      {RUOLI.map(r => {
        const x = prev.perRuolo[r]
        const coprire = x ? x.dentro.reduce((t, v) => t + v.q, 0) : 0
        const disp = x ? x.via.reduce((t, v) => t + v.q, 0) : 0
        const info = x ? [x.dentro.length && `need: ${x.dentro.map(v => `${etich(v.n)} +${v.q}`).join(', ')}`,
          x.via.length && `disponibili: ${x.via.map(v => `${etich(v.n)} −${v.q}`).join(', ')}`].filter(Boolean).join(' · ') : ''
        return (
          <div key={r} title={info || undefined} style={{ display: 'contents' }}>
            {cella(coprire, '#B91C1C')}
            <span style={{ fontWeight: 700, fontSize: 11, color: x && coprire === disp ? '#15803D' : '#374151' }}>{NOMI[r]}{x && coprire === disp ? ' ✓' : ''}</span>
            {cella(disp, '#1D4ED8')}
          </div>
        )
      })}
    </div>
  )
}

// Riquadro accanto al nome dell'Area: il bilancio dell'Area e quello di tutta Italia.
function RiquadroPrevisione({ prevArea, prevItalia }) {
  return (
    <div style={{ marginLeft: 'auto', border: '1px dashed #CBD5E1', borderRadius: 8, padding: '4px 12px', background: '#F8FAFC', fontSize: 12, display: 'flex', gap: 18 }}>
      <Bilancio titolo="🧮 Area" prev={prevArea} />
      <div style={{ borderLeft: '1px solid #E5E7EB' }} />
      <Bilancio titolo="Italia" prev={prevItalia} />
    </div>
  )
}

// Le persone in attesa di destinazione: si trascinano su un negozio (o si sceglie dal menu).
function InAttesa({ persone, mosse, negozio, negozi, onAssegna }) {
  const dove = Object.fromEntries(mosse.map(m => [m.utente, m.negozio_a]))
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
            {a && <div style={{ fontSize: 11, fontWeight: 700, color: '#92400E' }}>→ {negozio[a]?.nome}</div>}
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
    if (!nuova.utente || !nuova.negozio_a) { toast.error('Scegli la persona e la destinazione.'); return }
    // Un GWU RA-TM con "Stesso ruolo" arriva come TeM (come alla nomina).
    const gwu = base.find(p => p.id === nuova.utente)?.ruolo === 'GWU'
    onAggiungi({ ...nuova, negozio_a: Number(nuova.negozio_a), ruolo_a: nuova.ruolo_a || (gwu ? 'TM' : null) })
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
        <option value="">Destinazione…</option>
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
  const considera = true // si parte sempre dagli spostamenti già programmati
  const [salvate, setSalvate] = useState([])
  const [corrente, setCorrente] = useState(null) // { id, nome }
  const [nomeSim, setNomeSim] = useState('')
  const [occupato, setOccupato] = useState(false)
  const [vediRiq, setVediRiq] = useState(null) // 'TM' o 'DM'
  const [vediAttesa, setVediAttesa] = useState(false)
  const [sopra, setSopra] = useState(null) // negozio su cui si sta trascinando

  const caricaSalvate = () => api.get('/matrix/simulazioni/').then(({ data }) => setSalvate(data)).catch(() => {})
  useEffect(() => { caricaSalvate() }, [])

  const inAttesa = useMemo(() => dati.in_attesa || [], [dati])
  const idAttesa = useMemo(() => new Set(inAttesa.map(p => p.utente)), [inAttesa])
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
  const tutte = mosse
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
  // La simulazione non cambia nulla: i GWU piazzati restano qui e si salvano con la simulazione.
  // In Destinazioni GWU si può poi aprire la simulazione e applicarne le scelte.
  const assegna = (p, negId) => setMosse(ms => {
    const altre = ms.filter(m => m.utente !== p.utente)
    if (!negId) return altre
    return [...altre, { utente: p.utente, negozio_a: negId, ruolo_a: p.ruolo_target === 'VM' ? 'VM' : 'TM', data_effettiva: '' }]
  })
  const togli = (m) => setMosse(ms => ms.filter(x => x.utente !== m.utente))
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
    setMosse(s.mosse.map(m => ({ ...m, data_effettiva: m.data_effettiva || '' })))
    setRitocchi(Object.fromEntries(Object.entries(s.ritocchi || {}).map(([k, v]) => [Number(k), v])))
  }
  const elimina = async () => {
    if (!corrente || !window.confirm(`Eliminare la simulazione "${corrente.nome}"? Non si può recuperare.`)) return
    await api.delete(`/matrix/simulazioni/${corrente.id}/`).catch(() => {})
    apri(null); caricaSalvate()
  }
  // Gli spostamenti di persone precise si inviano all'Admin come proposta (Spostamenti programmati):
  // diventano veri solo con la sua COMUNICAZIONE. I GWU in attesa passano da Destinazioni GWU.
  const effettivabili = mosse.filter(m => !idAttesa.has(m.utente))
  const invia = async () => {
    if (!window.confirm(`Inviare all'Admin ${effettivabili.length} spostamenti? Non cambia nulla finché l'Admin non li conferma con COMUNICAZIONE.`)) return
    setOccupato(true)
    try {
      const { data } = await api.post('/matrix/proposte/', { mosse: effettivabili, simulazione: corrente?.id })
      toast.success(`${data.inviati} spostamenti inviati all'Admin.`)
      onCambio()
    } catch (e) { toast.error(e.response?.data?.detail || 'Invio non riuscito.') } finally { setOccupato(false) }
  }

  const aree = perArea(dati.negozi)
  const nAssegnati = mosse.filter(m => idAttesa.has(m.utente)).length
  const prevItalia = previsione(dati.negozi, conPersone, dopo)
  const qualcosa = mosse.length > 0 || Object.keys(ritocchi).length > 0
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {/* Metà sinistra: la simulazione e i riequilibri; metà destra: Sposta una persona precisa (18/12/2026). */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 12, alignItems: 'start' }}>
        <div className="card" style={{ margin: 0 }}><div className="card-body" style={{ display: 'grid', gap: 10 }}>
          <b style={{ fontSize: 14 }}>🧪 Simulazione</b>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <select className="form-control" style={{ flex: '1 1 220px' }} value={corrente?.id || ''} onChange={e => apri(e.target.value)}>
              <option value="">Nuova simulazione</option>
              {salvate.map(s => <option key={s.id} value={s.id}>{s.nome} · di {s.autore} · si cancella il {new Date(new Date(s.aggiornata_il).getTime() + 30 * 864e5).toLocaleDateString('it-IT')}</option>)}
            </select>
            <input className="form-control" style={{ flex: '1 1 180px' }} placeholder="Nome della simulazione" value={nomeSim} onChange={e => setNomeSim(e.target.value)} />
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn-secondary btn-sm" onClick={salva}>💾 Salva</button>
            {corrente && <button className="btn btn-ghost btn-sm" onClick={elimina} title="Elimina la simulazione">🗑️</button>}
            {qualcosa && <button className="btn btn-ghost btn-sm" onClick={azzera}>↺ Azzera</button>}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', borderTop: '1px solid #E5E7EB', paddingTop: 10 }}>
            <button className="btn btn-secondary btn-sm" onClick={() => setVediRiq('TM')}
              title="Suggerisce spostamenti di TeM già di ruolo tra negozi per equilibrare la copertura (solo numeri)">🧭 Riequilibrio guidato TM</button>
            <button className="btn btn-secondary btn-sm" onClick={() => setVediRiq('DM')}
              title="Suggerisce spostamenti di DM già di ruolo tra negozi per equilibrare la copertura (solo numeri)">🧭 Riequilibrio guidato DM</button>
          </div>
        </div></div>

        <div className="card" style={{ margin: 0 }}><div className="card-body" style={{ display: 'grid', gap: 10 }}>
          <b style={{ fontSize: 14 }}>🔀 Sposta una persona precisa</b>
          <SpostaPersona base={base} negozi={dati.negozi} negozio={negozio}
            onAggiungi={m => setMosse(ms => [...ms.filter(x => x.utente !== m.utente), m])} />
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
          {effettivabili.length > 0 && (
            <div><button className="btn btn-primary btn-sm" disabled={occupato} onClick={invia}
              title="Gli spostamenti arrivano all'Admin in Spostamenti programmati: diventano veri solo con la sua COMUNICAZIONE">
              📤 Invia all'Admin ({effettivabili.length})
            </button></div>
          )}
        </div></div>
      </div>

      {/* Resta in vista scorrendo le Aree, così si trascinano i nomi sui negozi. */}
      {vediAttesa && (
        <div style={{ position: 'sticky', top: 0, zIndex: 5, background: '#F8FAFC', border: '1px dashed #94A3B8', borderRadius: 8, padding: 10, maxHeight: 230, overflowY: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,.08)' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#1F3864', marginBottom: 6 }}>
            👥 In attesa di destinazione: trascina un nome su un negozio qui sotto, o scegli dal menu
            <button className="btn btn-ghost btn-sm" style={{ float: 'right', padding: '0 6px' }} onClick={() => setVediAttesa(false)}>✕</button>
          </div>
          <InAttesa persone={inAttesa} mosse={mosse} negozio={negozio} negozi={dati.negozi} onAssegna={assegna} />
        </div>
      )}

      {vediRiq && (
        <Riequilibrio dati={dati} base={dopo} ruolo={vediRiq} onClose={() => setVediRiq(null)}
          onMetti={(delta) => setRitocchi(rt => {
            // Gli spostamenti proposti diventano −1 / +1 sul ruolo dei negozi, sopra a quello che c'è già.
            const out = { ...rt }
            for (const [id, d] of Object.entries(delta)) {
              const riga = { ...(out[id] || {}) }
              const v = (riga[vediRiq] || 0) + d
              if (v) riga[vediRiq] = v; else delete riga[vediRiq]
              if (Object.keys(riga).length) out[id] = riga; else delete out[id]
            }
            return out
          })} />
      )}
      {aree.map(a => {
        const tPrima = totaleDi(a.negozi.map(n => prima[n.id]))
        const tDopo = totaleDi(a.negozi.map(n => dopo[n.id]))
        const prev = previsione(a.negozi, conPersone, dopo)
        return (
          <div key={a.numero} className="card"><div className="card-body">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '0 0 8px' }}>
              <h3 style={{ margin: 0, fontSize: 15, color: '#1F3864' }}>
                {a.numero ? `Area ${a.numero}` : 'Senza area'}{cognomiArea(a) && <span style={{ fontWeight: 400, fontSize: 13 }}> · {cognomiArea(a)}</span>}
              </h3>
              <RiquadroPrevisione prevArea={prev} prevItalia={prevItalia} />
            </div>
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
