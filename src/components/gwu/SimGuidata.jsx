import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { preferenzaTesto } from '../../utils/gwu'

// Simulazione guidata (18/12/2026). In alto i GWU RA-TM dell'edizione ancora da destinare, sotto tutti
// i negozi (5 per riga) con quanti TeM chiedono nella Proposta della simulazione. "Start" distribuisce
// le persone in proporzione al bisogno di ogni negozio, rispettando:
// - la preferenza territoriale: vincolo; chi è "flessibile" (o Nazionale) può andare nell'altra area;
// - il suggerimento A/M/B: preferenza; se non c'è lo stesso flusso, il più vicino;
// - la città: meglio evitare la stessa città di origine, domicilio o negozio di partenza;
// - chi è in più rispetto ai posti chiesti resta in alto, da piazzare a mano.
// Niente è salvato finché non si preme "Applica".

const FLUSSI = ['alto', 'medio', 'basso']
const LETTERA = { alto: 'A', medio: 'M', basso: 'B' }
const AREA = { nord: 'Nord', centro: 'Centro', sud: 'Sud' }
// Le persone scelgono Nord o Centro-Sud; i negozi sono Nord, Centro o Sud.
const ZONE = { nord: ['nord'], centro_sud: ['centro', 'sud'], centro: ['centro'], sud: ['sud'] }
const breve = (nome) => (nome || '').replace(/^Primark\s+/i, '')

// Quote per negozio con il metodo dei resti più alti: k posti divisi in proporzione al bisogno.
function quote(bisogno, k) {
  const tot = Object.values(bisogno).reduce((t, v) => t + v, 0)
  if (!tot || !k) return {}
  const base = Object.entries(bisogno).map(([id, v]) => ({ id, esatto: (k * v) / tot }))
  const q = Object.fromEntries(base.map(x => [x.id, Math.floor(x.esatto)]))
  let resto = k - Object.values(q).reduce((t, v) => t + v, 0)
  for (const x of [...base].sort((a, b) => (b.esatto % 1) - (a.esatto % 1))) {
    if (resto <= 0) break
    q[x.id] += 1; resto -= 1
  }
  return q
}

// Punteggio area: 0 stessa area o nessun vincolo, 1 area del negozio non indicata, 3 altra area (solo flessibili).
function puntiArea(p, n) {
  const pref = p.preferenza_territoriale
  if (!pref || pref === 'nazionale') return 0
  if (!n.area_territoriale) return 1
  if ((ZONE[pref] || [pref]).includes(n.area_territoriale)) return 0
  return p.preferenza_flessibile ? 3 : null // null = non compatibile
}
// Città (decisione del 18/12/2026): meglio evitare un negozio nella stessa città di origine,
// di domicilio o del negozio di partenza della persona.
const citta = (x) => (x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[(,/]| - /)[0].trim()
function stessaCitta(p, n) {
  const c = citta(n.comune)
  return !!c && [p.citta_origine, p.citta_residenza, p.store_partenza_comune].some(x => citta(x) === c)
}
function puntiFlusso(p, n) {
  if (!p.store_consigliato || !n.flusso) return 0.5
  return Math.abs(FLUSSI.indexOf(p.store_consigliato) - FLUSSI.indexOf(n.flusso))
}

export function distribuisci(persone, negozi, bisogno, giaPosti) {
  const resto = {}
  for (const [id, v] of Object.entries(bisogno)) resto[id] = Math.max(0, v - (giaPosti[id] || 0))
  for (const id of Object.keys(resto)) if (!resto[id]) delete resto[id]
  const posti = Object.values(resto).reduce((t, v) => t + v, 0)
  const q = quote(resto, Math.min(persone.length, posti))
  const negozio = Object.fromEntries(negozi.map(n => [String(n.id), n]))
  const compatibili = (p) => Object.keys(resto).filter(id => negozio[id] && puntiArea(p, negozio[id]) !== null)
  const messi = {}
  const assegnati = {}
  // Prima chi ha meno negozi possibili.
  const ordine = [...persone].sort((a, b) => compatibili(a).length - compatibili(b).length)
  for (const p of ordine) {
    const scelta = (limite) => compatibili(p)
      .filter(id => (messi[id] || 0) < limite(id))
      .map(id => {
        const n = negozio[id]
        const libero = (limite(id) - (messi[id] || 0)) / limite(id)
        return { id, punti: puntiArea(p, n) * 10 + (stessaCitta(p, n) ? 8 : 0) + puntiFlusso(p, n) * 3 - libero * 2 }
      })
      .sort((a, b) => a.punti - b.punti)[0]
    // Prima dentro la quota proporzionale; se non c'è posto compatibile, fino al bisogno del negozio.
    let s = scelta(id => q[id] || 0) || scelta(id => resto[id])
    // Se l'unico posto nella quota è nella sua stessa città, meglio un altro negozio che ha ancora bisogno.
    if (s && stessaCitta(p, negozio[s.id])) {
      const altro = scelta(id => (stessaCitta(p, negozio[id]) ? 0 : resto[id]))
      if (altro) s = altro
    }
    if (s) { assegnati[p.id] = Number(s.id); messi[s.id] = (messi[s.id] || 0) + 1 }
  }
  return assegnati
}

function Persona({ p, piccola }) {
  return (
    <div draggable data-persona={p.id} onDragStart={e => e.dataTransfer.setData('text/plain', String(p.id))}
      title={`${p.cognome} ${p.nome} · da ${p.store_partenza_nome || '—'} · ${preferenzaTesto(p) || 'nessuna preferenza'}`}
      style={{
        border: '1px solid #CBD5E1', borderRadius: 7, background: p.ruolo_target === 'VM' ? '#F3F4F6' : '#fff', cursor: 'grab',
        padding: piccola ? '2px 6px' : '5px 8px', fontSize: piccola ? 11 : 12, minWidth: piccola ? 0 : 170,
      }}>
      <div style={{ fontWeight: 700 }}>{p.cognome} {piccola ? `${p.nome[0]}.` : p.nome}{p.ruolo_target === 'VM' && ' · VM'}</div>
      {!piccola && (
        <div style={{ fontSize: 11, color: '#6B7280' }}>
          {breve(p.store_partenza_nome) || '—'}{p.citta_residenza && ` · dom. ${p.citta_residenza}`}{p.citta_origine && ` · orig. ${p.citta_origine}`} · {preferenzaTesto(p) || 'nessuna pref.'}
          {p.store_consigliato && <b style={{ color: '#1F3864' }}> · {LETTERA[p.store_consigliato]}</b>}
        </div>
      )}
    </div>
  )
}

const pct = (x) => (x === null ? '—' : `${Math.round(x * 100)}%`)
const coloreCop = (x) => (x === null ? '#9CA3AF' : x < 0.95 ? '#B91C1C' : x > 1.05 ? '#1D4ED8' : '#15803D')
const attesa = (ms) => new Promise(r => setTimeout(r, ms))

// Per 2 secondi, quando la copertura del negozio cambia, mostra di quanti punti è migliorata.
function Lampo({ valore }) {
  const prima = useRef(valore)
  const [testo, setTesto] = useState(null)
  useEffect(() => {
    const diff = valore - prima.current
    prima.current = valore
    if (!diff) return undefined
    setTesto(`${diff > 0 ? '+' : ''}${diff} pt`)
    const t = setTimeout(() => setTesto(null), 2000)
    return () => clearTimeout(t)
  }, [valore])
  if (!testo) return null
  return (
    <span style={{
      position: 'absolute', top: -10, right: 6, background: testo.startsWith('+') ? '#16A34A' : '#DC2626', color: '#fff',
      fontSize: 12, fontWeight: 800, borderRadius: 10, padding: '1px 8px', boxShadow: '0 4px 10px rgba(0,0,0,.2)',
      animation: 'simg-lampo 2s ease forwards', pointerEvents: 'none',
    }}>{testo}</span>
  )
}

// Copertura TeM di un gruppo di negozi: TeM operativi (+ GWU in arrivo) / TeM ideali.
function copertura(negozi, arrivi) {
  const ideale = negozi.reduce((t, n) => t + (n.ideale_tm || 0), 0)
  const tm = negozi.reduce((t, n) => t + (n.tm || 0) + (arrivi?.[n.id] || 0), 0)
  return ideale ? tm / ideale : null
}

function Variazione({ titolo, prima, dopo, forte }) {
  const pt = prima === null || dopo === null ? 0 : Math.round(dopo * 100) - Math.round(prima * 100)
  return (
    <div style={{ border: '1px solid #E5E7EB', borderRadius: 8, padding: '6px 10px', minWidth: 150, background: pt ? '#F0FDF4' : '#fff', transition: 'background .4s' }}>
      <div style={{ fontSize: 11.5, fontWeight: forte ? 800 : 700, color: '#1F3864' }}>{titolo}</div>
      <div style={{ fontSize: 13 }}>
        <span style={{ color: coloreCop(prima) }}>{pct(prima)}</span>
        <span style={{ color: '#9CA3AF' }}> → </span>
        <b style={{ color: coloreCop(dopo), transition: 'color .4s' }}>{pct(dopo)}</b>
        {pt !== 0 && <b style={{ marginLeft: 6, fontSize: 11.5, color: pt > 0 ? '#15803D' : '#B91C1C' }}>{pt > 0 ? '+' : ''}{pt} pt</b>}
      </div>
      <div style={{ height: 4, background: '#E5E7EB', borderRadius: 2, marginTop: 4, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${Math.min(100, Math.round((dopo || 0) * 100))}%`, background: coloreCop(dopo), transition: 'width .6s ease' }} />
      </div>
    </div>
  )
}

export default function SimGuidata({ edizione, sim, onClose, onApplicata }) {
  const [tutti, setTutti] = useState(null)
  const [dove, setDove] = useState({}) // { percorsoId: negozioId }
  const [sopra, setSopra] = useState(null)
  const [occupato, setOccupato] = useState(false)
  const [volo, setVolo] = useState(null) // la persona che sta "volando" verso il negozio
  const [animando, setAnimando] = useState(false)

  const persone = useMemo(() => edizione.persone.filter(p => p.da_destinare), [edizione])
  const bisogno = useMemo(() => Object.fromEntries(sim.numeri.filter(x => x.ruolo === 'TM' && x.delta > 0).map(x => [String(x.negozio_id), x.delta])), [sim])
  const rilascia = useMemo(() => new Set(sim.numeri.filter(x => x.ruolo === 'TM' && x.delta < 0).map(x => String(x.negozio_id))), [sim])
  const iniziali = useMemo(() => Object.fromEntries(persone.filter(p => p.store_destinazione).map(p => [p.id, p.store_destinazione])), [persone])

  useEffect(() => {
    api.get('/gwu/destinazioni/negozi/').then(({ data }) => setTutti(
      [...data].sort((a, b) => String(a.codice || '').localeCompare(String(b.codice || ''), 'it', { numeric: true }))))
      .catch(() => { toast.error('Negozi non disponibili.'); setTutti([]) })
    setDove(iniziali) // chi ha già una destinazione parte già dentro il suo negozio
  }, [iniziali])

  // I negozi che nella Proposta possono lasciare persone (−) non compaiono.
  const negozi = useMemo(() => (tutti || []).filter(n => !rilascia.has(String(n.id))), [tutti, rilascia])
  const inAlto = persone.filter(p => !dove[p.id])
  const perNegozio = useMemo(() => {
    const out = {}
    for (const p of persone) if (dove[p.id]) (out[dove[p.id]] ||= []).push(p)
    return out
  }, [persone, dove])
  // GWU TeM in arrivo per negozio (i VM non coprono TeM).
  const arrivi = useMemo(() => {
    const out = {}
    for (const p of persone) if (dove[p.id] && p.ruolo_target !== 'VM') out[dove[p.id]] = (out[dove[p.id]] || 0) + 1
    return out
  }, [persone, dove])
  const aree = useMemo(() => {
    const g = new Map()
    for (const n of tutti || []) { const k = n.area || 0; if (!g.has(k)) g.set(k, []); g.get(k).push(n) }
    return [...g.entries()].sort((a, b) => (a[0] || 99) - (b[0] || 99))
  }, [tutti])

  // Start: calcola la distribuzione, poi fa "volare" i nomi uno alla volta dentro i negozi.
  const start = async () => {
    const daMettere = inAlto.filter(p => p.ruolo_target !== 'VM')
    const gia = Object.fromEntries(Object.entries(perNegozio).map(([id, l]) => [id, l.length]))
    const nuovi = distribuisci(daMettere, negozi, bisogno, gia)
    const coda = Object.entries(nuovi)
    if (!coda.length) { toast.error('Nessun negozio compatibile con chi è da destinare.'); return }
    setAnimando(true)
    for (const [pid, negId] of coda) {
      const da = document.querySelector(`[data-pool] [data-persona="${pid}"]`)
      const a = document.querySelector(`[data-negozio="${negId}"]`)
      a?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      await attesa(250)
      if (da && a) {
        const r0 = da.getBoundingClientRect(), r1 = a.getBoundingClientRect()
        const p = persone.find(x => String(x.id) === String(pid))
        setVolo({ p, x: r0.left, y: r0.top, x1: r1.left + 8, y1: r1.top + 30, partito: false })
        await attesa(30)
        setVolo(v => v && { ...v, partito: true })
        await attesa(650)
      }
      setVolo(null)
      setDove(d => ({ ...d, [pid]: negId }))
      await attesa(200)
    }
    setAnimando(false)
    const fuori = daMettere.length - coda.length
    toast.success(`${coda.length} persone distribuite${fuori ? `, ${fuori} restano da piazzare` : ''}.`)
  }
  const sposta = (id, negId) => setDove(d => { const o = { ...d }; if (negId) o[id] = negId; else delete o[id]; return o })
  const drop = (negId) => ({
    onDragOver: e => { e.preventDefault(); setSopra(negId) },
    onDragLeave: () => setSopra(s => (s === negId ? null : s)),
    onDrop: e => { e.preventDefault(); setSopra(null); if (!animando) sposta(Number(e.dataTransfer.getData('text/plain')), negId) },
  })

  const cambiate = persone.filter(p => (dove[p.id] || null) !== (p.store_destinazione || null))
  const applica = async () => {
    if (!window.confirm(`Applicare ${cambiate.length} destinazioni a questa edizione?`)) return
    setOccupato(true)
    let fatte = 0
    try {
      for (const p of cambiate) {
        await api.patch(`/gwu/destinazioni/${p.id}/`, { store_destinazione: dove[p.id] || null })
        fatte += 1
      }
      toast.success(`${fatte} destinazioni applicate.`)
      onApplicata?.(); onClose()
    } catch (e) {
      toast.error(`${fatte} applicate, poi errore: ${e.response?.data?.detail || 'operazione non riuscita'}`)
      onApplicata?.()
    } finally { setOccupato(false) }
  }

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(15,23,42,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => !animando && onClose()}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: 12, width: '96vw', height: '94vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', borderBottom: '1px solid #E5E7EB', flexWrap: 'wrap' }}>
          <b style={{ fontSize: 15, color: '#1F3864' }}>🧭 Simulazione guidata · {edizione.edizione} {edizione.provenienza} · {sim.nome}</b>
          <button className="btn btn-primary btn-sm" style={{ marginLeft: 'auto' }} disabled={animando || !tutti || !inAlto.length || !Object.keys(bisogno).length} onClick={start}>▶ Start</button>
          <button className="btn btn-secondary btn-sm" disabled={animando} onClick={() => setDove(iniziali)}>↺ Azzera</button>
          <button className="btn btn-primary btn-sm" disabled={animando || !cambiate.length || occupato || !edizione.modificabile} onClick={applica}
            title={!edizione.modificabile ? 'Edizione non modificabile adesso' : undefined}>✅ Applica ({cambiate.length})</button>
          <button className="btn btn-ghost btn-sm" disabled={animando} onClick={onClose}>✕</button>
        </div>

        <div data-pool {...drop(null)} style={{ padding: '10px 16px', background: '#F8FAFC', borderBottom: '1px dashed #CBD5E1', minHeight: 70 }}>
          <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 6 }}>
            👥 Da destinare ({inAlto.length}) · trascina sui negozi o premi Start. A/M/B = flusso suggerito. I VM non vengono distribuiti.
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {inAlto.map(p => <div key={p.id} style={{ opacity: volo && String(volo.p.id) === String(p.id) ? 0.25 : 1 }}><Persona p={p} /></div>)}
            {!inAlto.length && <span style={{ fontSize: 12, color: '#9CA3AF' }}>Tutti piazzati.</span>}
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '10px 16px' }}>
          {!tutti ? <div className="loading-center"><div className="spinner" /></div> : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8 }}>
              {negozi.map(n => {
                const chiede = bisogno[String(n.id)]
                const qui = perNegozio[n.id] || []
                const resta = chiede ? Math.max(0, chiede - (arrivi[n.id] || 0)) : 0
                const prima = copertura([n]), dopo = copertura([n], arrivi)
                return (
                  <div key={n.id} data-negozio={n.id} {...drop(n.id)} style={{
                    position: 'relative', border: `1px ${sopra === n.id ? 'dashed #F59E0B' : 'solid #E5E7EB'}`, borderRadius: 8, padding: 6, minHeight: 64,
                    background: chiede ? (resta ? '#EFF6FF' : '#ECFDF5') : '#fff', transition: 'background .4s',
                  }}>
                    <Lampo valore={dopo === null ? 0 : Math.round(dopo * 100)} />
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
                      <b>{n.codice}</b>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={n.nome}>{breve(n.nome)}</span>
                      {chiede && (resta
                        ? <span style={{ marginLeft: 'auto', fontWeight: 800, color: '#1D4ED8', whiteSpace: 'nowrap' }}>necessità +{resta}</span>
                        : <span style={{ marginLeft: 'auto', fontWeight: 800, color: '#15803D', whiteSpace: 'nowrap' }}>✓ coperto</span>)}
                    </div>
                    <div style={{ fontSize: 10, color: '#6B7280', marginBottom: 3 }}>
                      {AREA[n.area_territoriale] || 'area ?'} · {n.flusso ? `flusso ${LETTERA[n.flusso]}` : 'flusso ?'} ·{' '}
                      TeM {(n.tm || 0) + (arrivi[n.id] || 0)}/{n.ideale_tm}{' '}
                      <b style={{ color: coloreCop(dopo), transition: 'color .4s' }}>{pct(dopo)}</b>
                      {dopo !== prima && <span style={{ color: '#9CA3AF' }}> (era {pct(prima)})</span>}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                      {qui.map(p => <Persona key={p.id} p={p} piccola />)}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Pannello: come cambia la copertura dei TeM per Area e in Italia. */}
        {tutti && (
          <div style={{ borderTop: '1px solid #E5E7EB', padding: '8px 16px', background: '#FAFAFA' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#1F3864', marginBottom: 6 }}>📊 Copertura TeM (operativi + GWU in arrivo / Team Ideal)</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {aree.map(([k, lista]) => (
                <Variazione key={k} titolo={k ? `Area ${k}` : 'Senza area'} prima={copertura(lista)} dopo={copertura(lista, arrivi)} />
              ))}
            </div>
          </div>
        )}

        <style>{`@keyframes simg-lampo { 0% { opacity: 0; transform: translateY(6px) scale(.8) } 15% { opacity: 1; transform: translateY(0) scale(1.1) } 25% { transform: scale(1) } 80% { opacity: 1 } 100% { opacity: 0; transform: translateY(-6px) } }`}</style>
        {volo && (
          <div style={{
            position: 'fixed', left: 0, top: 0, zIndex: 3100, pointerEvents: 'none',
            transform: `translate(${volo.partito ? volo.x1 : volo.x}px, ${volo.partito ? volo.y1 : volo.y}px) scale(${volo.partito ? 0.8 : 1})`,
            transition: 'transform .6s cubic-bezier(.4,.1,.2,1)', boxShadow: '0 8px 20px rgba(0,0,0,.25)', borderRadius: 7,
          }}>
            <div style={{ border: '2px solid #F59E0B', borderRadius: 7, background: '#FFFBEB', padding: '4px 8px', fontSize: 12, fontWeight: 700 }}>
              {volo.p.cognome} {volo.p.nome}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
