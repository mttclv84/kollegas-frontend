import FotoZoom from '../../components/ui/FotoZoom'
import { urlMedia } from '../../utils/media'
import { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { MESI, NOMI_RUOLI, RUOLI, fmtCompleanno, fmtData } from '../../utils/matrix'

// Tutti i manager per ruolo: chi sono e in che negozio. Compleanno solo giorno e mese.

function Compleanno({ persona, onSalvato, modificabile }) {
  const [aperto, setAperto] = useState(false)
  const [g, setG] = useState(persona.compleanno?.giorno || '')
  const [m, setM] = useState(persona.compleanno?.mese || '')
  const oggi = new Date()
  const eOggi = persona.compleanno && persona.compleanno.giorno === oggi.getDate() && persona.compleanno.mese === oggi.getMonth() + 1
  if (!aperto) {
    return (
      <span style={{ cursor: modificabile ? 'pointer' : 'default', color: persona.compleanno ? '#374151' : '#9CA3AF', fontSize: 12.5 }}
        title={modificabile ? 'Clicca per inserire giorno e mese' : undefined} onClick={() => modificabile && setAperto(true)}>
        {eOggi && '🎂 '}{fmtCompleanno(persona.compleanno) || (modificabile ? '＋' : '')}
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
    <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
      <input type="number" min="1" max="31" value={g} onChange={e => setG(e.target.value)} style={{ width: 46 }} placeholder="gg" />
      <select value={m} onChange={e => setM(e.target.value)}>
        <option value="">mese</option>
        {MESI.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}
      </select>
      <button className="btn btn-primary btn-sm" onClick={salva}>OK</button>
      <button className="btn btn-ghost btn-sm" onClick={() => setAperto(false)}>✕</button>
    </span>
  )
}

export default function ManagerMatrix({ dati, onCompleanno, sola }) {
  const [ruolo, setRuolo] = useState('SM')
  const [cerca, setCerca] = useState('')
  const negozio = useMemo(() => Object.fromEntries(dati.negozi.map(n => [n.id, n])), [dati])
  const programmato = useMemo(() => Object.fromEntries(dati.spostamenti.map(s => [s.utente, s])), [dati])
  const conteggio = (r) => dati.persone.filter(p => p.ruolo === r).length
  const righe = dati.persone
    .filter(p => p.ruolo === ruolo)
    .filter(p => !cerca.trim() || `${p.cognome} ${p.nome} ${negozio[p.negozio]?.nome}`.toLowerCase().includes(cerca.trim().toLowerCase()))
    .sort((a, b) => (negozio[a.negozio]?.codice || '').localeCompare(negozio[b.negozio]?.codice || '') || a.cognome.localeCompare(b.cognome))

  return (
    <div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10, alignItems: 'center' }}>
        {[...RUOLI, 'GWU'].map(r => (
          <button key={r} className={`btn btn-sm ${ruolo === r ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setRuolo(r)}>
            {NOMI_RUOLI[r]} ({conteggio(r)})
          </button>
        ))}
        <input className="form-control" style={{ maxWidth: 220, marginLeft: 'auto' }} placeholder="🔍 Cerca nome o negozio…" value={cerca} onChange={e => setCerca(e.target.value)} />
      </div>
      <div className="table-wrapper"><table>
        <thead><tr><th style={{ width: 44 }} /><th>Persona</th><th>Ruolo</th><th>Negozio</th><th>Area</th><th>Compleanno</th><th>Note</th></tr></thead>
        <tbody>{righe.map(p => {
          const s = programmato[p.id]
          const n = negozio[p.negozio]
          return (
            <tr key={p.id}>
              <td>{p.foto
                ? <FotoZoom src={urlMedia(p.foto)} nome={`${p.cognome} ${p.nome}`} style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover' }} />
                : <span style={{ display: 'inline-flex', width: 34, height: 34, borderRadius: '50%', background: '#E5E7EB', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#6B7280' }}>{p.nome[0]}{p.cognome[0]}</span>}
              </td>
              <td style={{ fontWeight: 600 }}>{p.cognome} {p.nome}</td>
              <td style={{ fontSize: 12.5 }}>{p.ruolo_nome}</td>
              <td>{n?.nome}</td>
              <td style={{ fontSize: 12.5 }}>{n?.area ? `Area ${n.area.numero}` : '—'}</td>
              <td><Compleanno persona={p} onSalvato={onCompleanno} modificabile={!sola} /></td>
              <td style={{ fontSize: 12 }}>
                {p.long_absence && <span className="badge badge-warning" style={{ marginRight: 4 }}>Long Absence</span>}
                {s && <span style={{ color: '#1D4ED8' }}>→ {s.negozio_a}{s.ruolo_a && s.ruolo_a !== s.ruolo_da ? ` come ${s.ruolo_a}` : ''} dal {fmtData(s.data_effettiva)}</span>}
              </td>
            </tr>
          )
        })}</tbody>
      </table></div>
      {!righe.length && <p style={{ color: '#6B7280' }}>Nessuno.</p>}
    </div>
  )
}
