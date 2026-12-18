import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { preferenzaTesto } from '../../utils/gwu'

// Simulazione guidata (18/12/2026). In alto i GWU RA-TM dell'edizione ancora da destinare, sotto tutti
// i negozi (5 per riga) con quanti TeM chiedono nella Proposta della simulazione. "Start" distribuisce
// le persone in proporzione al bisogno di ogni negozio, rispettando:
// - la preferenza territoriale: vincolo; chi è "flessibile" (o Nazionale) può andare nell'altra area;
// - il suggerimento A/M/B: preferenza; se non c'è lo stesso flusso, il più vicino;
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
        return { id, punti: puntiArea(p, n) * 10 + puntiFlusso(p, n) * 3 - libero * 2 }
      })
      .sort((a, b) => a.punti - b.punti)[0]
    // Prima dentro la quota proporzionale; se non c'è posto compatibile, fino al bisogno del negozio.
    const s = scelta(id => q[id] || 0) || scelta(id => resto[id])
    if (s) { assegnati[p.id] = Number(s.id); messi[s.id] = (messi[s.id] || 0) + 1 }
  }
  return assegnati
}

function Persona({ p, onDrag, piccola }) {
  return (
    <div draggable onDragStart={e => { e.dataTransfer.setData('text/plain', String(p.id)); onDrag?.() }}
      title={`${p.cognome} ${p.nome} · da ${p.store_partenza_nome || '—'} · ${preferenzaTesto(p) || 'nessuna preferenza'}`}
      style={{
        border: '1px solid #CBD5E1', borderRadius: 7, background: p.ruolo_target === 'VM' ? '#F3F4F6' : '#fff', cursor: 'grab',
        padding: piccola ? '2px 6px' : '5px 8px', fontSize: piccola ? 11 : 12, minWidth: piccola ? 0 : 170,
      }}>
      <div style={{ fontWeight: 700 }}>{p.cognome} {piccola ? `${p.nome[0]}.` : p.nome}{p.ruolo_target === 'VM' && ' · VM'}</div>
      {!piccola && (
        <div style={{ fontSize: 11, color: '#6B7280' }}>
          {breve(p.store_partenza_nome) || '—'} · {preferenzaTesto(p) || 'nessuna pref.'}
          {p.store_consigliato && <b style={{ color: '#1F3864' }}> · {LETTERA[p.store_consigliato]}</b>}
        </div>
      )}
    </div>
  )
}

export default function SimGuidata({ edizione, sim, onClose, onApplicata }) {
  const [negozi, setNegozi] = useState(null)
  const [dove, setDove] = useState({}) // { percorsoId: negozioId }
  const [sopra, setSopra] = useState(null)
  const [occupato, setOccupato] = useState(false)

  const persone = useMemo(() => edizione.persone.filter(p => p.da_destinare), [edizione])
  const bisogno = useMemo(() => Object.fromEntries(sim.numeri.filter(x => x.ruolo === 'TM' && x.delta > 0).map(x => [String(x.negozio_id), x.delta])), [sim])
  const rilascia = useMemo(() => Object.fromEntries(sim.numeri.filter(x => x.ruolo === 'TM' && x.delta < 0).map(x => [String(x.negozio_id), x.delta])), [sim])

  useEffect(() => {
    api.get('/gwu/destinazioni/negozi/').then(({ data }) => setNegozi(
      [...data].sort((a, b) => String(a.codice || '').localeCompare(String(b.codice || ''), 'it', { numeric: true }))))
      .catch(() => { toast.error('Negozi non disponibili.'); setNegozi([]) })
    // Chi ha già una destinazione parte già dentro il suo negozio.
    setDove(Object.fromEntries(persone.filter(p => p.store_destinazione).map(p => [p.id, p.store_destinazione])))
  }, [persone])

  const inAlto = persone.filter(p => !dove[p.id])
  const perNegozio = useMemo(() => {
    const out = {}
    for (const p of persone) if (dove[p.id]) (out[dove[p.id]] ||= []).push(p)
    return out
  }, [persone, dove])

  const start = () => {
    const daMettere = inAlto.filter(p => p.ruolo_target !== 'VM')
    const gia = Object.fromEntries(Object.entries(perNegozio).map(([id, l]) => [id, l.length]))
    const nuovi = distribuisci(daMettere, negozi, bisogno, gia)
    setDove(d => ({ ...d, ...nuovi }))
    const fuori = daMettere.length - Object.keys(nuovi).length
    toast.success(`${Object.keys(nuovi).length} persone distribuite${fuori ? `, ${fuori} restano da piazzare` : ''}.`)
  }
  const sposta = (id, negId) => setDove(d => { const o = { ...d }; if (negId) o[id] = negId; else delete o[id]; return o })
  const drop = (negId) => ({
    onDragOver: e => { e.preventDefault(); setSopra(negId) },
    onDragLeave: () => setSopra(s => (s === negId ? null : s)),
    onDrop: e => { e.preventDefault(); setSopra(null); sposta(Number(e.dataTransfer.getData('text/plain')), negId) },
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
    <div style={{ position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(15,23,42,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: 12, width: '96vw', height: '92vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', borderBottom: '1px solid #E5E7EB', flexWrap: 'wrap' }}>
          <b style={{ fontSize: 15, color: '#1F3864' }}>🧭 Simulazione guidata · {edizione.edizione} {edizione.provenienza} · {sim.nome}</b>
          <button className="btn btn-primary btn-sm" style={{ marginLeft: 'auto' }} disabled={!negozi || !inAlto.length || !Object.keys(bisogno).length} onClick={start}>▶ Start</button>
          <button className="btn btn-secondary btn-sm" onClick={() => setDove(Object.fromEntries(persone.filter(p => p.store_destinazione).map(p => [p.id, p.store_destinazione])))}>↺ Azzera</button>
          <button className="btn btn-primary btn-sm" disabled={!cambiate.length || occupato || !edizione.modificabile} onClick={applica}
            title={!edizione.modificabile ? 'Edizione non modificabile adesso' : undefined}>✅ Applica ({cambiate.length})</button>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>✕</button>
        </div>

        <div {...drop(null)} style={{ padding: '10px 16px', background: sopra === null ? '#F8FAFC' : '#F8FAFC', borderBottom: '1px dashed #CBD5E1', minHeight: 70 }}>
          <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 6 }}>
            👥 Da destinare ({inAlto.length}) · trascina sui negozi o premi Start. Pref. = preferenza territoriale, A/M/B = flusso suggerito.
            I VM non vengono distribuiti: la Proposta riguarda solo i TeM.
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {inAlto.map(p => <Persona key={p.id} p={p} />)}
            {!inAlto.length && <span style={{ fontSize: 12, color: '#9CA3AF' }}>Tutti piazzati.</span>}
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '10px 16px' }}>
          {!negozi ? <div className="loading-center"><div className="spinner" /></div> : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8 }}>
              {negozi.map(n => {
                const chiede = bisogno[String(n.id)]
                const lascia = rilascia[String(n.id)]
                const qui = perNegozio[n.id] || []
                return (
                  <div key={n.id} {...drop(n.id)} style={{
                    border: `1px ${sopra === n.id ? 'dashed #F59E0B' : 'solid #E5E7EB'}`, borderRadius: 8, padding: 6, minHeight: 64,
                    background: chiede ? (qui.length >= chiede ? '#ECFDF5' : '#EFF6FF') : '#fff',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
                      <b>{n.codice}</b>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={n.nome}>{breve(n.nome)}</span>
                      {chiede && <span style={{ marginLeft: 'auto', fontWeight: 800, color: '#1D4ED8', whiteSpace: 'nowrap' }}>chiede +{chiede}</span>}
                      {lascia && <span style={{ marginLeft: 'auto', fontWeight: 800, color: '#B91C1C', whiteSpace: 'nowrap' }}>{lascia}</span>}
                    </div>
                    <div style={{ fontSize: 10, color: '#9CA3AF', marginBottom: 3 }}>
                      {AREA[n.area_territoriale] || 'area ?'} · {n.flusso ? `flusso ${LETTERA[n.flusso]}` : 'flusso ?'}
                      {chiede ? ` · ${qui.length}/${chiede}` : ''}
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
      </div>
    </div>,
    document.body,
  )
}
