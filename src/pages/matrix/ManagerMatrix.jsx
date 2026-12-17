import FotoZoom from '../../components/ui/FotoZoom'
import { urlMedia } from '../../utils/media'
import { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { MESI, NOMI_RUOLI, RUOLI, fmtCompleanno, fmtData } from '../../utils/matrix'

// Tutti i manager per ruolo: chi sono e in che negozio. Compleanno solo giorno e mese.

function Compleanno({ persona, onSalvato, modificabile, piccolo }) {
  const [aperto, setAperto] = useState(false)
  const [g, setG] = useState(persona.compleanno?.giorno || '')
  const [m, setM] = useState(persona.compleanno?.mese || '')
  const oggi = new Date()
  const eOggi = persona.compleanno && persona.compleanno.giorno === oggi.getDate() && persona.compleanno.mese === oggi.getMonth() + 1
  if (!aperto) {
    return (
      <span style={{ cursor: modificabile ? 'pointer' : 'default', color: persona.compleanno ? '#374151' : '#9CA3AF', fontSize: piccolo ? 9 : 12.5 }}
        title={modificabile ? 'Clicca per inserire giorno e mese' : undefined} onClick={() => modificabile && setAperto(true)}>
        {eOggi ? '🎂 ' : piccolo && persona.compleanno ? '🎈' : ''}{fmtCompleanno(persona.compleanno) || (modificabile ? (piccolo ? '＋🎂' : '＋') : '')}
      </span>
    )
  }
  const salva = async () => {
    try {
      const { data } = await api.patch(`/matrix/compleanno/${persona.id}/`, { giorno: g, mese: m })
      onSalvato(persona.id, data.giorno ? data : null); setAperto(false)
    } catch (e) { toast.error(e.response?.data?.detail || 'Data non valida.') }
  }
  return (
    <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center', flexWrap: 'wrap', fontSize: 11 }}>
      <input type="number" min="1" max="31" value={g} onChange={e => setG(e.target.value)} style={{ width: 40 }} placeholder="gg" />
      <select value={m} onChange={e => setM(e.target.value)}>
        <option value="">mese</option>
        {MESI.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}
      </select>
      <button className="btn btn-primary btn-sm" onClick={salva}>OK</button>
      <button className="btn btn-ghost btn-sm" onClick={() => setAperto(false)}>✕</button>
    </span>
  )
}

// Elenchi per ruolo (17/12/2026, sotto Analytics Aree): una tendina per ruolo; aperta mostra una
// colonna per negozio (codice e prime 3 lettere, come in Grand Total) con i nomi uno sotto l'altro.
// Tutto piccolo per non scorrere: compleanno, Long Absence e spostamenti programmati restano visibili.
function Persona({ p, s, onCompleanno, sola }) {
  return (
    <div style={{ padding: '2px 0', borderBottom: '1px dotted #E5E7EB' }}
      title={`${p.cognome} ${p.nome} · ${p.ruolo_nome}${s ? ` · → ${s.negozio_a} dal ${fmtData(s.data_effettiva)}` : ''}`}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
        {p.foto
          ? <FotoZoom src={urlMedia(p.foto)} nome={`${p.cognome} ${p.nome}`} style={{ width: 16, height: 16, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
          : <span style={{ display: 'inline-flex', width: 16, height: 16, borderRadius: '50%', background: '#E5E7EB', alignItems: 'center', justifyContent: 'center', fontSize: 7, color: '#6B7280', flexShrink: 0 }}>{p.nome[0]}{p.cognome[0]}</span>}
        <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.cognome} {p.nome[0]}.</span>
      </div>
      <div style={{ display: 'flex', gap: 3, alignItems: 'center', flexWrap: 'wrap', fontSize: 9, color: '#6B7280', paddingLeft: 19 }}>
        <span style={{ fontSize: 9 }}><Compleanno persona={p} onSalvato={onCompleanno} modificabile={!sola} piccolo /></span>
        {p.long_absence && <span style={{ background: '#FEF3C7', color: '#92400E', borderRadius: 3, padding: '0 2px', fontWeight: 700 }}>LA</span>}
        {s && <span style={{ color: '#1D4ED8', fontWeight: 700 }}>→ {s.negozio_a.replace(/^Primark\s+/i, '').slice(0, 3)}</span>}
      </div>
    </div>
  )
}

export default function ManagerMatrix({ dati, onCompleanno, sola }) {
  const [aperti, setAperti] = useState({})
  const negozi = useMemo(() => [...dati.negozi].sort((a, b) => String(a.codice || '').localeCompare(String(b.codice || ''), 'it', { numeric: true })), [dati])
  const programmato = useMemo(() => Object.fromEntries(dati.spostamenti.map(s => [s.utente, s])), [dati])
  const perRuolo = useMemo(() => {
    const out = {}
    for (const p of dati.persone) ((out[p.ruolo] ||= {})[p.negozio] ||= []).push(p)
    for (const r of Object.values(out)) for (const l of Object.values(r)) l.sort((a, b) => a.cognome.localeCompare(b.cognome))
    return out
  }, [dati])

  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <b style={{ fontSize: 14 }}>👔 Manager per negozio</b>
      {[...RUOLI, 'GWU'].map(r => {
        const gruppi = perRuolo[r] || {}
        const totale = Object.values(gruppi).reduce((t, l) => t + l.length, 0)
        const aperto = !!aperti[r]
        return (
          <div key={r} style={{ border: '1px solid #E5E7EB', borderRadius: 8 }}>
            <button type="button" onClick={() => setAperti(a => ({ ...a, [r]: !a[r] }))}
              style={{ width: '100%', textAlign: 'left', border: 'none', background: aperto ? '#EEF2FF' : '#F9FAFB', padding: '6px 10px', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#1F3864' }}>
              {aperto ? '▾' : '▸'} {NOMI_RUOLI[r]} <span style={{ fontWeight: 400, color: '#6B7280' }}>({totale})</span>
            </button>
            {aperto && (
              <div className="table-wrapper" style={{ margin: 0 }}>
                <table style={{ fontSize: 10, width: '100%', tableLayout: 'fixed' }}>
                  <thead><tr>{negozi.map(n => (
                    <th key={n.id} title={n.nome} style={{ textAlign: 'center', verticalAlign: 'middle', padding: '3px 1px', fontSize: 10 }}>
                      <div>{n.codice}</div>
                      <div style={{ fontWeight: 400, fontSize: 9.5, lineHeight: 1.15 }}>{(n.nome || '').replace(/^Primark\s+/i, '').slice(0, 3)}</div>
                    </th>
                  ))}</tr></thead>
                  <tbody><tr>{negozi.map(n => (
                    <td key={n.id} style={{ verticalAlign: 'top', padding: '2px 2px', overflow: 'hidden' }}>
                      {(gruppi[n.id] || []).map(p => <Persona key={p.id} p={p} s={programmato[p.id]} onCompleanno={onCompleanno} sola={sola} />)}
                      {!(gruppi[n.id] || []).length && <span style={{ color: '#D1D5DB' }}>—</span>}
                    </td>
                  ))}</tr></tbody>
                </table>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
