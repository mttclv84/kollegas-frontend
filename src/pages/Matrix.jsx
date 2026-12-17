import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import { conta, fmtData } from '../utils/matrix'
import AreeMatrix from './matrix/AreeMatrix'
import ManagerMatrix from './matrix/ManagerMatrix'
import GrandTotalMatrix from './matrix/GrandTotalMatrix'
import AnalyticsAree from './matrix/AnalyticsAree'

// Matrix (Area Riservata, 17/12/2026): riproduce i fogli RECAP e "aree" del file Mapping Manager.
// Team Ideal = il cluster di ogni negozio; team al completo / operativo = le persone di oggi.
// Gli spostamenti decisi qui cambiano il mapping solo alla loro data.

const stileTab = (attiva) => ({
  padding: '7px 14px', borderRadius: 8, border: '1px solid', fontSize: 13, fontWeight: 600, cursor: 'pointer',
  borderColor: attiva ? '#1F3864' : '#E5E7EB', background: attiva ? '#1F3864' : '#fff', color: attiva ? '#fff' : '#374151',
})

function Spostamenti({ dati, admin, onCambio }) {
  const annulla = async (s) => {
    if (!window.confirm(`Annullare lo spostamento di ${s.nome} verso ${s.negozio_a}?`)) return
    try { await api.delete(`/matrix/spostamenti/${s.id}/`); toast.success('Spostamento annullato.'); onCambio() }
    catch (e) { toast.error(e.response?.data?.detail || 'Operazione non riuscita.') }
  }
  if (!dati.spostamenti.length) return <p style={{ color: '#6B7280' }}>Nessuno spostamento programmato.</p>
  return (
    <div>
      <p style={{ fontSize: 12.5, color: '#6B7280', marginTop: 0 }}>
        Ogni spostamento cambia negozio (e ruolo) nel mapping il giorno indicato. Fino al giorno prima la persona resta dov'è.
      </p>
      <div className="table-wrapper"><table>
        <thead><tr><th>Dal</th><th>Persona</th><th>Da</th><th>A</th><th>Ruolo</th><th>Deciso da</th>{admin && <th />}</tr></thead>
        <tbody>{dati.spostamenti.map(s => (
          <tr key={s.id}>
            <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{fmtData(s.data_effettiva)}</td>
            <td>{s.nome}</td>
            <td>{s.negozio_da || '—'}</td>
            <td style={{ fontWeight: 600 }}>{s.negozio_a}</td>
            <td style={{ fontSize: 12.5 }}>{s.ruolo_a && s.ruolo_a !== s.ruolo_da ? `${s.ruolo_da} → ${s.ruolo_a}` : s.ruolo_da}</td>
            <td style={{ fontSize: 11.5, color: '#9CA3AF' }}>{s.creato_da}</td>
            {admin && <td><button className="btn btn-ghost btn-sm" onClick={() => annulla(s)}>Annulla</button></td>}
          </tr>
        ))}</tbody>
      </table></div>
    </div>
  )
}

function Accessi() {
  const [cerca, setCerca] = useState('')
  const [righe, setRighe] = useState([])
  const carica = useCallback(() => {
    api.get('/matrix/accessi/', { params: cerca.trim().length >= 2 ? { q: cerca.trim() } : {} })
      .then(({ data }) => setRighe(data)).catch(() => setRighe([]))
  }, [cerca])
  useEffect(() => { const t = setTimeout(carica, 250); return () => clearTimeout(t) }, [carica])
  const cambia = async (r) => {
    try { await api.post('/matrix/accessi/', { utente: r.id, accesso: !r.accesso }); carica() }
    catch { toast.error('Operazione non riuscita.') }
  }
  return (
    <div>
      <p style={{ fontSize: 12.5, color: '#6B7280', marginTop: 0 }}>
        Admin e Area Manager vedono sempre Matrix. Qui sblocchi altre persone (es. HO). Cerca il nome per aggiungerle.
      </p>
      <input className="form-control" style={{ maxWidth: 280, marginBottom: 10 }} placeholder="🔍 Cerca una persona…" value={cerca} onChange={e => setCerca(e.target.value)} />
      <div className="table-wrapper"><table>
        <thead><tr><th>Persona</th><th>Email</th><th>Livello</th><th>Matrix</th></tr></thead>
        <tbody>{righe.map(r => (
          <tr key={r.id}><td>{r.nome}</td><td style={{ fontSize: 12.5 }}>{r.email}</td><td>{r.livello}</td>
            <td><button className={`btn btn-sm ${r.accesso ? 'btn-primary' : 'btn-secondary'}`} onClick={() => cambia(r)}>{r.accesso ? '🔓 Sbloccata' : '🔒 Bloccata'}</button></td></tr>
        ))}</tbody>
      </table></div>
      {!righe.length && <p style={{ color: '#6B7280' }}>{cerca ? 'Nessuno trovato.' : 'Nessun accesso aggiuntivo.'}</p>}
    </div>
  )
}

export default function Matrix() {
  const { user } = useAuth()
  const [dati, setDati] = useState(null)
  const [errore, setErrore] = useState(null)
  const [tab, setTab] = useState('recap')
  const carica = useCallback(() => {
    api.get('/matrix/dati/').then(({ data }) => setDati(data))
      .catch(e => setErrore(e.response?.data?.detail || 'Matrix non disponibile.'))
  }, [])
  useEffect(() => { carica() }, [carica])
  const conteggi = useMemo(() => (dati ? conta(dati.negozi, dati.persone) : null), [dati])

  if (errore) return <div><h1 className="page-title">🧩 Matrix</h1><p style={{ color: '#B91C1C' }}>{errore}</p></div>
  if (!dati) return <div className="loading-center"><div className="spinner" /></div>

  const admin = dati.admin
  const sola = !!user?.sola_lettura || !!user?.visualizzato_da
  const onIdeale = (id, ideale) => setDati(d => ({ ...d, negozi: d.negozi.map(n => (n.id === id ? { ...n, ideale } : n)) }))
  const onCompleanno = (id, compleanno) => setDati(d => ({ ...d, persone: d.persone.map(p => (p.id === id ? { ...p, compleanno } : p)) }))
  const schede = [['recap', '📋 Grand Total'], ['analytics', '📊 Analytics Aree'], ['aree', '🗺️ Aree e simulazioni'], ['manager', '👔 Manager'],
    ['spostamenti', `📅 Spostamenti programmati (${dati.spostamenti.length})`], ...(admin ? [['accessi', '🔐 Accessi']] : [])]

  return (
    <div>
      <h1 className="page-title">🧩 Matrix</h1>
      <p style={{ fontSize: 12.5, color: '#6B7280', margin: '-4px 0 12px' }}>
        Team Ideal, team attuali e vacancies dei negozi, aggiornati a oggi ({fmtData(dati.oggi)}).
        Gli spostamenti diventano effettivi sul mapping solo alla loro data.
      </p>
      <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
        {schede.map(([k, t]) => <button key={k} style={stileTab(tab === k)} onClick={() => setTab(k)}>{t}</button>)}
      </div>
      {tab === 'recap' && <GrandTotalMatrix dati={dati} conteggi={conteggi} admin={admin && !sola} onIdeale={onIdeale} />}
      {tab === 'analytics' && <AnalyticsAree dati={dati} conteggi={conteggi} />}
      {tab === 'aree' && <AreeMatrix dati={dati} admin={admin && !sola} onCambio={carica} />}
      {tab === 'manager' && <ManagerMatrix dati={dati} onCompleanno={onCompleanno} sola={sola} />}
      {tab === 'spostamenti' && <Spostamenti dati={dati} admin={admin && !sola} onCambio={carica} />}
      {tab === 'accessi' && admin && <Accessi />}
    </div>
  )
}
