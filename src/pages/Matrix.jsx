import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import { conta, fmtData } from '../utils/matrix'
import AreeMatrix from './matrix/AreeMatrix'
import GrandTotalMatrix from './matrix/GrandTotalMatrix'
import RecapMatrix from './matrix/RecapMatrix'
import TabellaDestinazioni from '../components/gwu/TabellaDestinazioni'
import AnalyticsAree from './matrix/AnalyticsAree'

// Matrix (Area Riservata, 17/12/2026): riproduce i fogli RECAP e "aree" del file Mapping Manager.
// Team Ideal = il cluster di ogni negozio; team al completo / operativo = le persone di oggi.
// Gli spostamenti decisi qui cambiano il mapping solo alla loro data.

const stileTab = (attiva) => ({
  padding: '7px 14px', borderRadius: 8, border: '1px solid', fontSize: 13, fontWeight: 600, cursor: 'pointer',
  borderColor: attiva ? '#1F3864' : '#E5E7EB', background: attiva ? '#1F3864' : '#fff', color: attiva ? '#fff' : '#374151',
})

// Spostamenti programmati (solo Admin, 18/12/2026): qui arrivano le proposte inviate dalle simulazioni
// e le edizioni GWU. La COMUNICAZIONE dell'Admin "attiva" lo spostamento, che avviene da solo alla sua
// data; fino al giorno prima non cambia nulla. Le comunicate scendono in fondo.
function Spostamenti({ dati, onCambio }) {
  const [occupato, setOccupato] = useState(null)
  const righe = [...dati.proposte, ...dati.spostamenti]
  const azione = async (s, fn, ok) => {
    setOccupato(s.id)
    try { await fn(); if (ok) toast.success(ok); onCambio() }
    catch (e) { toast.error(e.response?.data?.detail || 'Operazione non riuscita.') } finally { setOccupato(null) }
  }
  const comunica = (s) => {
    const accesa = s.stato === 'programmato'
    if (!accesa && !s.data_effettiva) { toast.error('Metti prima la data dello spostamento.'); return }
    if (!window.confirm(accesa
      ? `Togliere la COMUNICAZIONE a ${s.nome}? Lo spostamento torna una proposta e non avviene.`
      : `COMUNICAZIONE per ${s.nome}: si sposta a ${s.negozio_a} il ${fmtData(s.data_effettiva)}. Fino al giorno prima resta dov'è. Confermi?`)) return
    azione(s, () => api.post(`/matrix/spostamenti/${s.id}/comunicazione/`), accesa ? 'Comunicazione tolta.' : 'Comunicazione inviata: lo spostamento avverrà alla sua data.')
  }
  const data = (s, v) => azione(s, () => api.patch(`/matrix/spostamenti/${s.id}/`, { data_effettiva: v }))
  const togli = (s) => {
    if (!window.confirm(s.stato === 'proposto' ? `Rifiutare la proposta per ${s.nome}?` : `Annullare lo spostamento di ${s.nome} verso ${s.negozio_a}?`)) return
    azione(s, () => api.delete(`/matrix/spostamenti/${s.id}/`), s.stato === 'proposto' ? 'Proposta rifiutata.' : 'Spostamento annullato.')
  }
  const ordinate = [...righe.filter(s => s.stato === 'proposto'), ...righe.filter(s => s.stato === 'programmato')]
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="card"><div className="card-body">
        <h3 style={{ margin: '0 0 6px', fontSize: 15, color: '#1F3864' }}>🔀 Persone singole</h3>
        <p style={{ fontSize: 12.5, color: '#6B7280', margin: '0 0 8px' }}>
          Proposte inviate dalle simulazioni. Con 📣 COMUNICAZIONE lo spostamento si attiva e avviene da solo alla data indicata.
        </p>
        {!ordinate.length ? <p style={{ color: '#6B7280', margin: 0 }}>Nessuno spostamento proposto.</p> : (
          <div className="table-wrapper"><table>
            <thead><tr><th>Persona</th><th>Da</th><th>A</th><th>Ruolo</th><th>Data</th><th>Proposto da</th><th /></tr></thead>
            <tbody>{ordinate.map(s => {
              const accesa = s.stato === 'programmato'
              return (
                <tr key={s.id} style={accesa ? { background: '#EFF6FF' } : undefined}>
                  <td style={{ fontWeight: 600 }}>{s.nome}</td>
                  <td>{s.negozio_da || '—'}</td>
                  <td style={{ fontWeight: 600 }}>{s.negozio_a}</td>
                  <td style={{ fontSize: 12.5 }}>{s.ruolo_a && s.ruolo_a !== s.ruolo_da ? `${s.ruolo_da} → ${s.ruolo_a}` : s.ruolo_da}</td>
                  <td>
                    <input type="date" className="form-control" style={{ width: 140, padding: '2px 6px' }} value={s.data_effettiva || ''}
                      disabled={occupato === s.id} onChange={e => e.target.value && data(s, e.target.value)} />
                  </td>
                  <td style={{ fontSize: 11.5, color: '#6B7280' }}>{s.creato_da}{s.simulazione && <div>🧪 {s.simulazione}</div>}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn btn-sm btn-secondary" disabled={occupato === s.id} onClick={() => comunica(s)}
                      style={accesa ? { background: '#1E3A8A', color: '#fff', borderColor: '#1E3A8A' } : undefined}
                      title={accesa ? 'Comunicata: avviene alla data. Clicca per toglierla' : 'Attiva lo spostamento alla sua data'}>📣 COMUNICAZIONE</button>
                    <button className="btn btn-ghost btn-sm" disabled={occupato === s.id} onClick={() => togli(s)}>{accesa ? 'Annulla' : 'Rifiuta'}</button>
                  </td>
                </tr>
              )
            })}</tbody>
          </table></div>
        )}
      </div></div>
      <div className="card"><div className="card-body">
        <h3 style={{ margin: '0 0 8px', fontSize: 15, color: '#1F3864' }}>🎓 Edizioni GWU RA-TM</h3>
        <TabellaDestinazioni admin onCambio={onCambio} />
      </div></div>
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
  const schede = [['recap', '📋 Grand Total'], ['recap-vacancies', '📑 RECAP'], ['analytics', '📊 Analytics Aree'], ['aree', '🗺️ Simulazioni'],
    ...(admin ? [['spostamenti', `📅 Spostamenti programmati${dati.proposte.length ? ` (${dati.proposte.length} da vedere)` : ''}`], ['accessi', '🔐 Accessi']] : [])]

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
      {tab === 'recap-vacancies' && <RecapMatrix dati={dati} conteggi={conteggi} />}
      {tab === 'analytics' && <AnalyticsAree dati={dati} conteggi={conteggi} onCompleanno={onCompleanno} sola={sola} />}
      {tab === 'aree' && <AreeMatrix dati={dati} admin={admin && !sola} onCambio={carica} />}
      {tab === 'spostamenti' && admin && <Spostamenti dati={dati} onCambio={carica} />}
      {tab === 'accessi' && admin && <Accessi />}
    </div>
  )
}
