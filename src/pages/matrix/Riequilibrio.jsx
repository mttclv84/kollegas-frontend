import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import toast from 'react-hot-toast'
import { cognomiArea, perArea } from '../../utils/matrix'

// Riequilibrio guidato (18/12/2026): solo numeri, tra i TeM (o i DM) già di ruolo (niente GWU).
// I negozi con TeM in più rispetto al Team Ideal "donano", quelli con TeM in meno "ricevono".
// Start propone gli spostamenti uno alla volta (prima chi è più scoperto: criterio misto tra % e posti
// mancanti), prima dentro la stessa Area, poi nella stessa zona
// (Nord / Centro / Sud, da Gestione cluster); mai tra zone diverse. Il totale dei TeM non cambia:
// migliora la distribuzione. "Metti nella simulazione" li trasforma in −1 / +1 sui negozi.

const attesa = (ms) => new Promise(r => setTimeout(r, ms))
const breve = (nome) => (nome || '').replace(/^Primark\s+/i, '')
const pct = (x) => (x === null ? '—' : `${Math.round(x * 100)}%`)
const coloreCop = (x) => (x === null ? '#9CA3AF' : x < 0.95 ? '#B91C1C' : x > 1.05 ? '#1D4ED8' : '#15803D')
const ZONA = { nord: 'Nord', centro: 'Centro', sud: 'Sud' }

// Vicinanza tra donatore e ricevente: 0 stessa Area, 1 stessa zona, 2 zona non indicata; null = no.
function vicinanza(a, b) {
  if (a.area && b.area && a.area.numero === b.area.numero) return 0
  if (a.zona && b.zona) return a.zona === b.zona ? 1 : null
  return 2
}

export function proponiSpostamenti(negozi, tm, ruolo = 'TM') {
  const diff = Object.fromEntries(negozi.map(n => [n.id, (tm[n.id] || 0) - (n.ideale[ruolo] || 0)]))
  const mosse = []
  // Criterio misto: metà peso alla % scoperta, metà ai posti mancanti (rispetto al negozio che ne ha di più).
  const maxMancanti = Math.max(1, ...negozi.map(n => -diff[n.id]))
  const priorita = (n) => 0.5 * (-diff[n.id] / (n.ideale[ruolo] || 1)) + 0.5 * (-diff[n.id] / maxMancanti)
  for (let giro = 0; giro < 500; giro++) {
    // Il ricevente con priorità più alta, poi il donatore più vicino e più carico.
    const riceventi = negozi.filter(n => diff[n.id] < 0).sort((a, b) => priorita(b) - priorita(a))
    let fatto = false
    for (const r of riceventi) {
      const d = negozi.filter(n => diff[n.id] > 0 && vicinanza(n, r) !== null)
        .sort((a, b) => vicinanza(a, r) - vicinanza(b, r) || diff[b.id] - diff[a.id])[0]
      if (!d) continue
      mosse.push({ da: d.id, a: r.id })
      diff[d.id] -= 1; diff[r.id] += 1
      fatto = true
      break
    }
    if (!fatto) break
  }
  return mosse
}

// Forzatura (18/12/2026): continua finché la copertura % è la più uniforme possibile tra tutti i
// negozi, anche togliendo a chi non ha persone in più. A ogni passo sposta 1 persona dove riduce di più
// lo scarto dalla copertura media; a parità preferisce la stessa Area, poi la stessa zona, poi una
// zona confinante. Mai tra Nord e Sud; chi cede non scende mai sotto il 75% di copertura.
// Forzatura: si può passare tra zone confinanti (Nord↔Centro, Centro↔Sud), mai tra Nord e Sud.
const ORDINE_ZONE = { nord: 0, centro: 1, sud: 2 }
const SOGLIA_FORZATURA = 0.75
function vicinanzaForzata(a, b) {
  if (a.area && b.area && a.area.numero === b.area.numero) return 0
  if (a.zona && b.zona) {
    const salto = Math.abs(ORDINE_ZONE[a.zona] - ORDINE_ZONE[b.zona])
    return salto === 0 ? 1 : salto === 1 ? 2 : null
  }
  return 3 // zona non indicata: possibile, ma per ultima
}

export function forzaEquilibrio(negozi, valori, ruolo = 'TM') {
  const lista = negozi.filter(n => (n.ideale[ruolo] || 0) > 0)
  const t = Object.fromEntries(lista.map(n => [n.id, valori[n.id] || 0]))
  const totT = lista.reduce((x, n) => x + t[n.id], 0)
  const totI = lista.reduce((x, n) => x + n.ideale[ruolo], 0)
  if (!totI) return []
  const media = totT / totI
  const mosse = []
  for (let giro = 0; giro < 1000; giro++) {
    let migliore = null
    for (const d of lista) {
      // Regola: un negozio non cede persone se così scende sotto il 75% di copertura.
      if (t[d.id] <= 0 || (t[d.id] - 1) / d.ideale[ruolo] < SOGLIA_FORZATURA) continue
      const ed = t[d.id] - media * d.ideale[ruolo]
      for (const rc of lista) {
        if (rc.id === d.id) continue
        const er = t[rc.id] - media * rc.ideale[ruolo]
        // Variazione dello scarto quadratico (pesato sul Team Ideal) spostando 1 persona da d a rc.
        const delta = (1 - 2 * ed) / d.ideale[ruolo] + (1 + 2 * er) / rc.ideale[ruolo]
        const v = vicinanzaForzata(d, rc)
        if (v === null) continue
        const punti = delta + v * 0.001
        if (delta < -1e-9 && (!migliore || punti < migliore.punti)) migliore = { da: d.id, a: rc.id, punti }
      }
    }
    if (!migliore) break
    mosse.push({ da: migliore.da, a: migliore.a, forzata: true })
    t[migliore.da] -= 1; t[migliore.a] += 1
  }
  return mosse
}

// Per 2 secondi: di quanti punti è cambiata la copertura; verde se si è avvicinata al 100%.
function Lampo({ cop }) {
  const prima = useRef(cop)
  const [testo, setTesto] = useState(null)
  useEffect(() => {
    const p0 = prima.current
    prima.current = cop
    if (p0 === null || cop === null || Math.round(p0 * 100) === Math.round(cop * 100)) return undefined
    const pt = Math.round(cop * 100) - Math.round(p0 * 100)
    const meglio = Math.abs(cop - 1) < Math.abs(p0 - 1)
    setTesto({ t: `${pt > 0 ? '+' : ''}${pt} pt`, meglio })
    const t = setTimeout(() => setTesto(null), 2000)
    return () => clearTimeout(t)
  }, [cop])
  if (!testo) return null
  return (
    <span style={{
      position: 'absolute', top: -10, right: 6, background: testo.meglio ? '#16A34A' : '#DC2626', color: '#fff',
      fontSize: 12, fontWeight: 800, borderRadius: 10, padding: '1px 8px', boxShadow: '0 4px 10px rgba(0,0,0,.2)',
      animation: 'riq-lampo 2s ease forwards', pointerEvents: 'none',
    }}>{testo.t}</span>
  )
}

function stato(negozi, tm, ruolo) {
  let sotto = 0, aPosto = 0, sopra = 0, scoperti = 0
  for (const n of negozi) {
    const d = (tm[n.id] || 0) - (n.ideale[ruolo] || 0)
    if (d < 0) { sotto += 1; scoperti -= d } else if (d > 0) sopra += 1; else aPosto += 1
  }
  return { sotto, aPosto, sopra, scoperti }
}

export default function Riequilibrio({ dati, base, ruolo = 'TM', onClose, onMetti }) {
  const sigla = ruolo === 'TM' ? 'TeM' : ruolo
  const negozi = dati.negozi
  const iniziali = useMemo(() => Object.fromEntries(negozi.map(n => [n.id, base[n.id]?.operativo[ruolo] || 0])), [negozi, base])
  const [tm, setTm] = useState(iniziali)
  const [mosse, setMosse] = useState([])
  const [volo, setVolo] = useState(null)
  const [animando, setAnimando] = useState(false)
  const aree = useMemo(() => perArea(negozi), [negozi])

  const cop = (lista, valori) => {
    const ideale = lista.reduce((t, n) => t + (n.ideale[ruolo] || 0), 0)
    return ideale ? lista.reduce((t, n) => t + (valori[n.id] || 0), 0) / ideale : null
  }

  const start = async () => {
    const proposte = proponiSpostamenti(negozi, tm, ruolo)
    if (!proposte.length) { toast(`Nessuno spostamento utile: i ${sigla} in più non sono vicini a chi ne ha bisogno.`); return }
    await anima(proposte)
    toast.success(`${proposte.length} spostamenti di ${sigla} proposti.`)
  }
  const forza = async () => {
    const proposte = forzaEquilibrio(negozi, tm, ruolo)
    if (!proposte.length) { toast('La copertura è già la più equilibrata possibile.'); return }
    await anima(proposte)
    toast.success(`⚡ Forzatura: altri ${proposte.length} spostamenti di ${sigla}.`)
  }
  const anima = async (proposte) => {
    setAnimando(true)
    for (const m of proposte) {
      const da = document.querySelector(`[data-riq="${m.da}"]`), a = document.querySelector(`[data-riq="${m.a}"]`)
      a?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      await attesa(200)
      if (da && a) {
        const r0 = da.getBoundingClientRect(), r1 = a.getBoundingClientRect()
        setTm(t => ({ ...t, [m.da]: t[m.da] - 1 }))
        setVolo({ x: r0.left + 10, y: r0.top + 20, x1: r1.left + 10, y1: r1.top + 20, partito: false })
        await attesa(30)
        setVolo(v => v && { ...v, partito: true })
        await attesa(600)
        setVolo(null)
        setTm(t => ({ ...t, [m.a]: t[m.a] + 1 }))
      } else {
        setTm(t => ({ ...t, [m.da]: t[m.da] - 1, [m.a]: t[m.a] + 1 }))
      }
      setMosse(ms => [...ms, m])
      await attesa(proposte.length > 25 ? 60 : 250)
    }
    setAnimando(false)
  }

  const metti = () => {
    const ritocchi = {}
    for (const m of mosse) {
      ritocchi[m.da] = (ritocchi[m.da] || 0) - 1
      ritocchi[m.a] = (ritocchi[m.a] || 0) + 1
    }
    onMetti(ritocchi)
    toast.success('Spostamenti messi nella simulazione: puoi salvarla o inviarla.')
    onClose()
  }

  const nome = Object.fromEntries(negozi.map(n => [n.id, n]))
  const s0 = stato(negozi, iniziali, ruolo), s1 = stato(negozi, tm, ruolo)
  const Numero = ({ t, a, b, buono }) => (
    <div style={{ border: '1px solid #E5E7EB', borderRadius: 8, padding: '6px 10px', background: '#fff' }}>
      <div style={{ fontSize: 11, color: '#6B7280' }}>{t}</div>
      <div style={{ fontSize: 14 }}>{a} → <b style={{ color: b === a ? '#374151' : buono(b, a) ? '#15803D' : '#B91C1C' }}>{b}</b></div>
    </div>
  )

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(15,23,42,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => !animando && onClose()}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: 12, width: '96vw', height: '94vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', borderBottom: '1px solid #E5E7EB', flexWrap: 'wrap' }}>
          <b style={{ fontSize: 15, color: '#1F3864' }}>🧭 Riequilibrio guidato dei {sigla}</b>
          <span style={{ fontSize: 12, color: '#6B7280' }}>solo numeri, {sigla} già di ruolo · prima nella stessa Area, poi nella stessa zona</span>
          <button className="btn btn-primary btn-sm" style={{ marginLeft: 'auto' }} disabled={animando || mosse.length > 0} onClick={start}>▶ Start</button>
          <button className="btn btn-sm" style={{ background: '#7C2D12', color: '#fff', borderColor: '#7C2D12' }} disabled={animando} onClick={forza}
            title="Continua fino al miglior equilibrio percentuale tra tutti i negozi, anche togliendo persone a chi non ne ha in più (mai tra Nord e Sud, nessun negozio sotto il 75%)">⚡ Forzatura</button>
          <button className="btn btn-secondary btn-sm" disabled={animando || !mosse.length} onClick={() => { setTm(iniziali); setMosse([]) }}>↺ Azzera</button>
          <button className="btn btn-primary btn-sm" disabled={animando || !mosse.length} onClick={metti}>➕ Metti nella simulazione ({mosse.length})</button>
          <button className="btn btn-ghost btn-sm" disabled={animando} onClick={onClose}>✕</button>
        </div>

        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          <div style={{ flex: 1, overflowY: 'auto', padding: '10px 16px' }}>
            {aree.map(a => (
              <div key={a.numero} style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#1F3864', marginBottom: 4 }}>
                  {a.numero ? `Area ${a.numero}` : 'Senza area'}{cognomiArea(a) && <span style={{ fontWeight: 400 }}> · {cognomiArea(a)}</span>}
                  <span style={{ fontWeight: 400, marginLeft: 8, color: coloreCop(cop(a.negozi, tm)) }}>{pct(cop(a.negozi, iniziali))} → <b>{pct(cop(a.negozi, tm))}</b></span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
                  {a.negozi.map(n => {
                    const d = (tm[n.id] || 0) - (n.ideale[ruolo] || 0)
                    const c = n.ideale[ruolo] ? (tm[n.id] || 0) / n.ideale[ruolo] : null
                    return (
                      <div key={n.id} data-riq={n.id} style={{
                        position: 'relative', border: '1px solid #E5E7EB', borderRadius: 8, padding: '5px 7px', fontSize: 12,
                        background: d < 0 ? '#FEF2F2' : d > 0 ? '#EFF6FF' : '#F0FDF4', transition: 'background .4s',
                      }}>
                        <Lampo cop={c} />
                        <div style={{ display: 'flex', gap: 4 }}>
                          <b>{n.codice}</b><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={n.nome}>{breve(n.nome)}</span>
                          <span style={{ marginLeft: 'auto', fontWeight: 800, color: d < 0 ? '#B91C1C' : d > 0 ? '#1D4ED8' : '#15803D', whiteSpace: 'nowrap' }}>
                            {d < 0 ? `mancano ${-d}` : d > 0 ? `+${d} in più` : '✓'}
                          </span>
                        </div>
                        <div style={{ fontSize: 10.5, color: '#6B7280' }}>
                          {sigla} {tm[n.id] || 0}/{n.ideale[ruolo] || 0} · <b style={{ color: coloreCop(c) }}>{pct(c)}</b>{n.zona ? ` · ${ZONA[n.zona]}` : ' · zona ?'}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
          <div style={{ width: 280, borderLeft: '1px solid #E5E7EB', overflowY: 'auto', padding: '10px 12px', background: '#FAFAFA' }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#1F3864', marginBottom: 6 }}>🔀 Spostamenti proposti ({mosse.length})</div>
            {!mosse.length && <p style={{ fontSize: 12, color: '#9CA3AF', margin: 0 }}>Premi Start.</p>}
            {mosse.map((m, i) => (
              <div key={i} style={{ fontSize: 10.5, padding: '2px 0', borderBottom: '1px dotted #E5E7EB', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                title={`1 ${sigla}: ${nome[m.da]?.nome} → ${nome[m.a]?.nome}${m.forzata ? ' (Forzatura)' : ''}`}>
                <span style={{ color: '#9CA3AF' }}>{i + 1}.</span> {m.forzata && <span title="Da Forzatura">⚡</span>}1 {sigla} <b>{nome[m.da]?.codice}</b> {breve(nome[m.da]?.nome).slice(0, 10)} → <b>{nome[m.a]?.codice}</b> {breve(nome[m.a]?.nome).slice(0, 10)}
              </div>
            ))}
          </div>
        </div>

        {/* Stato dell'arte: la distribuzione prima e dopo (il totale dei TeM non cambia). */}
        <div style={{ borderTop: '1px solid #E5E7EB', padding: '8px 16px', background: '#FAFAFA', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <b style={{ fontSize: 12, color: '#1F3864', marginRight: 4 }}>📊 Stato dell'arte</b>
          <Numero t={`Negozi con ${sigla} mancanti`} a={s0.sotto} b={s1.sotto} buono={(b, a) => b < a} />
          <Numero t="Negozi a posto" a={s0.aPosto} b={s1.aPosto} buono={(b, a) => b > a} />
          <Numero t={`Negozi con ${sigla} in più`} a={s0.sopra} b={s1.sopra} buono={(b, a) => b < a} />
          <Numero t={`Posti ${sigla} scoperti`} a={s0.scoperti} b={s1.scoperti} buono={(b, a) => b < a} />
        </div>

        <style>{'@keyframes riq-lampo { 0% { opacity: 0; transform: translateY(6px) scale(.8) } 15% { opacity: 1; transform: translateY(0) scale(1.1) } 25% { transform: scale(1) } 80% { opacity: 1 } 100% { opacity: 0; transform: translateY(-6px) } }'}</style>
        {volo && (
          <div style={{
            position: 'fixed', left: 0, top: 0, zIndex: 3100, pointerEvents: 'none',
            transform: `translate(${volo.partito ? volo.x1 : volo.x}px, ${volo.partito ? volo.y1 : volo.y}px)`,
            transition: 'transform .55s cubic-bezier(.4,.1,.2,1)',
          }}>
            <div style={{ border: '2px solid #F59E0B', borderRadius: 7, background: '#FFFBEB', padding: '3px 8px', fontSize: 12, fontWeight: 800, boxShadow: '0 8px 20px rgba(0,0,0,.25)' }}>1 {sigla}</div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
