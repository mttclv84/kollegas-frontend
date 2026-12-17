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
      <span style={{ cursor: modificabile ? 'pointer' : 'default', color: persona.compleanno ? '#374151' : '#9CA3AF', fontSize: piccolo ? 10.5 : 12.5 }}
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

// Elenchi per ruolo (17/12/2026, sotto Analytics Aree): una tendina per ruolo; aperta mostra un
// quadratino per persona (foto, nome, cognome, negozio), in ordine di negozio. Si filtra per negozio.
const tre = (nome) => (nome || '').replace(/^Primark\s+/i, '').slice(0, 3)

function Scheda({ p, n, s, onCompleanno, sola }) {
  return (
    <div title={`${p.cognome} ${p.nome} · ${p.ruolo_nome} · ${n?.nome || ''}${s ? ` · → ${s.negozio_a} dal ${fmtData(s.data_effettiva)}` : ''}`}
      style={{ width: 104, border: '1px solid #E5E7EB', borderRadius: 8, padding: '6px 4px', textAlign: 'center', background: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
      {p.foto
        ? <FotoZoom src={urlMedia(p.foto)} nome={`${p.cognome} ${p.nome}`} style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover' }} />
        : <span style={{ display: 'inline-flex', width: 52, height: 52, borderRadius: '50%', background: '#E5E7EB', alignItems: 'center', justifyContent: 'center', fontSize: 16, color: '#6B7280' }}>{p.nome[0]}{p.cognome[0]}</span>}
      <div style={{ fontSize: 12, lineHeight: 1.2, marginTop: 3, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.nome}</div>
      <div style={{ fontSize: 12, lineHeight: 1.2, fontWeight: 700, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.cognome}</div>
      <div style={{ fontSize: 11.5, fontWeight: 700, color: '#1F3864' }}>{n?.codice} <span style={{ fontWeight: 400, color: '#6B7280' }}>{tre(n?.nome)}</span></div>
      <div style={{ display: 'flex', gap: 4, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', fontSize: 10 }}>
        <Compleanno persona={p} onSalvato={onCompleanno} modificabile={!sola} piccolo />
        {p.long_absence && <span style={{ background: '#FEF3C7', color: '#92400E', borderRadius: 3, padding: '0 3px', fontWeight: 700 }}>LA</span>}
        {s && <span style={{ color: '#1D4ED8', fontWeight: 700 }}>→ {tre(s.negozio_a)}</span>}
      </div>
    </div>
  )
}

export default function ManagerMatrix({ dati, onCompleanno, sola }) {
  const [aperti, setAperti] = useState({})
  const [filtro, setFiltro] = useState('')
  const negozi = useMemo(() => [...dati.negozi].sort((a, b) => String(a.codice || '').localeCompare(String(b.codice || ''), 'it', { numeric: true })), [dati])
  const negozio = useMemo(() => Object.fromEntries(dati.negozi.map(n => [n.id, n])), [dati])
  const programmato = useMemo(() => Object.fromEntries(dati.spostamenti.map(s => [s.utente, s])), [dati])
  const ordine = useMemo(() => Object.fromEntries(negozi.map((n, i) => [n.id, i])), [negozi])
  const perRuolo = useMemo(() => {
    const out = {}
    for (const p of dati.persone) {
      if (filtro && String(p.negozio) !== filtro) continue
      ;(out[p.ruolo] ||= []).push(p)
    }
    for (const l of Object.values(out)) l.sort((a, b) => (ordine[a.negozio] ?? 999) - (ordine[b.negozio] ?? 999) || a.cognome.localeCompare(b.cognome))
    return out
  }, [dati, filtro, ordine])

  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 14 }}>👔 Manager per negozio</b>
        <select className="form-control" style={{ maxWidth: 240 }} value={filtro} onChange={e => setFiltro(e.target.value)}>
          <option value="">Tutti i negozi</option>
          {negozi.map(n => <option key={n.id} value={String(n.id)}>{n.codice} · {n.nome}</option>)}
        </select>
      </div>
      {[...RUOLI, 'GWU'].map(r => {
        const persone = perRuolo[r] || []
        const aperto = !!aperti[r]
        return (
          <div key={r} style={{ border: '1px solid #E5E7EB', borderRadius: 8 }}>
            <button type="button" onClick={() => setAperti(a => ({ ...a, [r]: !a[r] }))}
              style={{ width: '100%', textAlign: 'left', border: 'none', background: aperto ? '#EEF2FF' : '#F9FAFB', padding: '7px 10px', borderRadius: 8, cursor: 'pointer', fontSize: 13.5, fontWeight: 600, color: '#1F3864' }}>
              {aperto ? '▾' : '▸'} {NOMI_RUOLI[r]} <span style={{ fontWeight: 400, color: '#6B7280' }}>({persone.length})</span>
            </button>
            {aperto && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: 8 }}>
                {persone.map(p => <Scheda key={p.id} p={p} n={negozio[p.negozio]} s={programmato[p.id]} onCompleanno={onCompleanno} sola={sola} />)}
                {!persone.length && <span style={{ color: '#9CA3AF', fontSize: 12.5 }}>Nessuno{filtro ? ' in questo negozio' : ''}.</span>}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
