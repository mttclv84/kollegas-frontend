import { useState, useEffect, useCallback } from 'react'
import BadgeTMT from '../components/ui/BadgeTMT'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import DataTable from '../components/ui/DataTable'
import toast from 'react-hot-toast'
import BadgeLA from '../components/ui/BadgeLA'

const STATO_BADGE = { iscritto: 'primary', partecipato: 'success', assente: 'danger' }
const STATO_LABEL = { iscritto: 'Iscritto', partecipato: 'Partecipato', assente: 'Assente' }
// Stessi colori dei badge anche nel menù dello stato dell'Admin: [sfondo, testo, bordo].
const STATO_COLORI = { partecipato: ['#D1FAE5', '#065F46', '#6EE7B7'], iscritto: ['#DBEAFE', '#1E40AF', '#93C5FD'], assente: ['#FEE2E2', '#991B1B', '#FCA5A5'] }
const TIPOLOGIA_LABEL = { ld: 'L&D', recruiting: 'RECRUITING', ehs: 'EHS', payroll: 'PAYROLL', altro: 'ALTRO' }

// Con `disattivati` mostra solo i profili disattivati (sezione Disattivati > Dettaglio disattivati).
export default function Report({ disattivati = false }) {
  const { user, can } = useAuth()
  const [dati, setDati] = useState([])
  const [loading, setLoading] = useState(true)
  const [ruoli, setRuoli] = useState([])
  const [stores, setStores] = useState([])
  const FILTRI_VUOTI = { data_da: '', data_a: '', ruolo: '', tipologia: '', store: '' }
  const [filters, setFilters] = useState(FILTRI_VUOTI)

  useEffect(() => {
    Promise.all([api.get('/ruoli/'), api.get('/stores/')]).then(([rRes, sRes]) => {
      setRuoli(rRes.data.results || rRes.data)
      setStores(sRes.data.results || sRes.data)
    })
  }, [])

  // Stessi filtri per la tabella, l'export Excel e l'eliminazione degli assenti.
  const parametri = () => {
    const params = {}
    for (const k of ['data_da', 'data_a', 'ruolo', 'tipologia']) if (filters[k]) params[k] = filters[k]
    if (filters.store && can(['admin', 'admin_ehs', 'ho', 'area'])) params.store = filters.store
    if (disattivati) params.disattivati = 1
    return params
  }

  const fetchReport = useCallback(async () => {
    setLoading(true)
    const params = parametri()
    try {
      const { data } = await api.get('/report/', { params })
      setDati(data.results || data)
    } finally { setLoading(false) }
  }, [filters, disattivati])

  useEffect(() => { fetchReport() }, [fetchReport])

  const setF = (k, v) => setFilters(f => ({ ...f, [k]: v }))

  const assentiCount = dati.filter(d => d.stato === 'assente').length

  const isAdmin = can(['admin']) && !user?.sola_lettura
  const cambiaStato = async (riga, stato) => {
    if (stato === riga.stato) return
    const dettaglio = `${riga.user_cognome} ${riga.user_nome} — ${riga.attivita_nome} del ${riga.evento_data}: `
      + `da "${STATO_LABEL[riga.stato] || riga.stato}" a "${STATO_LABEL[stato]}".`
    if (!window.confirm(`Sei sicuro di voler modificare lo stato?

${dettaglio}`)) return
    try {
      await api.patch(`/iscrizioni/${riga.id}/`, { stato })
      setDati(righe => righe.map(r => (r.id === riga.id ? { ...r, stato } : r)))
      toast.success('Stato aggiornato.')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Errore durante la modifica.')
    }
  }

  const handleDeleteAssenti = async () => {
    if (!window.confirm(
      `Eliminare ${assentiCount} record con stato "assente"${Object.values(filters).some(Boolean) ? ' (filtri attivi)' : ''}?\n\nL'operazione è irreversibile.`
    )) return
    try {
      const { data } = await api.delete('/iscrizioni/assenti/', { params: parametri() })
      toast.success(`${data.eliminati} record eliminati.`)
      fetchReport()
    } catch { toast.error('Errore durante l\'eliminazione.') }
  }

  // Il file Excel lo genera il server con gli stessi filtri della pagina.
  const [esportando, setEsportando] = useState(false)
  const exportExcel = async () => {
    setEsportando(true)
    try {
      const { data } = await api.get('/report/excel/', { params: parametri(), responseType: 'blob' })
      const url = URL.createObjectURL(data)
      const a = document.createElement('a')
      a.href = url
      a.download = `dettaglio${disattivati ? '_disattivati' : ''}_${new Date().toISOString().slice(0, 10)}.xlsx`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error("Errore durante l'esportazione.")
    } finally {
      setEsportando(false)
    }
  }

  const columns = [
    { key: 'evento_data', label: 'Data', sortable: true },
    { key: 'attivita_nome', label: 'Attività', sortable: true },
    { key: 'evento_ore', label: 'Ore', accessor: d => d.evento_ore ? `${d.evento_ore}h` : '—' },
    {
      key: 'attivita_tipologia', label: 'Tipo',
      render: d => <span className="badge badge-primary">{TIPOLOGIA_LABEL[d.attivita_tipologia] || d.attivita_tipologia}</span>
    },
    { key: 'store_nome', label: 'Store', accessor: d => d.store_nome || '—' },
    {
      key: 'collaboratore', label: 'Collaboratore', accessor: d => `${d.user_cognome} ${d.user_nome}`,
      render: d => <>{d.user_cognome} {d.user_nome}<BadgeLA attivo={d.user_long_absence} /><BadgeTMT userId={d.user} /></>,
    },
    { key: 'user_sesso', label: 'Sesso' },
    { key: 'location_display', label: 'Location', accessor: d => d.location_display || '—' },
    {
      key: 'stato', label: 'Stato',
      // L'Admin corregge lo stato da qui, senza cercare la formazione nei calendari.
      render: d => isAdmin ? (
        <select className="form-control" aria-label={`Stato di ${d.user_cognome} ${d.user_nome}`}
          value={d.stato} onChange={e => cambiaStato(d, e.target.value)}
          style={{ padding: '2px 6px', fontSize: 12, fontWeight: 600, minWidth: 110, height: 'auto',
            background: STATO_COLORI[d.stato]?.[0], color: STATO_COLORI[d.stato]?.[1], borderColor: STATO_COLORI[d.stato]?.[2] }}>
          {Object.entries(STATO_LABEL).map(([valore, etichetta]) => <option key={valore} value={valore}>{etichetta}</option>)}
        </select>
      ) : <span className={`badge badge-${STATO_BADGE[d.stato] || 'neutral'}`}>{d.stato}</span>
    },
  ]

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <h1 className="page-title" style={{ marginBottom: 0 }}>{disattivati ? 'Dettaglio disattivati' : 'Dettaglio'}</h1>
        <div style={{ display: 'flex', gap: 8 }}>
          {assentiCount > 0 && can(['admin', 'admin_ehs', 'ho']) && (
            <button className="btn btn-danger" onClick={handleDeleteAssenti}>
              🗑 Elimina assenti ({assentiCount})
            </button>
          )}
          <button className="btn btn-secondary" onClick={exportExcel} disabled={dati.length === 0 || esportando}>
            {esportando ? 'Esportazione…' : '⬇ Export Excel'}
          </button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-body" style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end', padding: '12px 16px' }}>
          <div className="form-group" style={{ marginBottom: 0, minWidth: 140 }}>
            <label className="form-label">Dal</label>
            <input type="date" className="form-control" value={filters.data_da} onChange={e => setF('data_da', e.target.value)} />
          </div>
          <div className="form-group" style={{ marginBottom: 0, minWidth: 140 }}>
            <label className="form-label">Al</label>
            <input type="date" className="form-control" value={filters.data_a} onChange={e => setF('data_a', e.target.value)} />
          </div>
          <div className="form-group" style={{ marginBottom: 0, minWidth: 180 }}>
            <label className="form-label">Ruolo</label>
            <select className="form-control" value={filters.ruolo} onChange={e => setF('ruolo', e.target.value)}>
              <option value="">Tutti i ruoli</option>
              {ruoli.map(r => <option key={r.id} value={r.id}>{r.nome}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ marginBottom: 0, minWidth: 160 }}>
            <label className="form-label">Tipo attività</label>
            <select className="form-control" value={filters.tipologia} onChange={e => setF('tipologia', e.target.value)}>
              <option value="">Tutti i tipi</option>
              {Object.entries(TIPOLOGIA_LABEL).map(([valore, etichetta]) => <option key={valore} value={valore}>{etichetta}</option>)}
            </select>
          </div>
          {can(['admin', 'admin_ehs', 'ho', 'area']) && (
            <div className="form-group" style={{ marginBottom: 0, minWidth: 180 }}>
              <label className="form-label">Store</label>
              <select className="form-control" value={filters.store} onChange={e => setF('store', e.target.value)}>
                <option value="">Tutti gli store</option>
                {stores.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
            </div>
          )}
          <button className="btn btn-secondary" onClick={() => setFilters(FILTRI_VUOTI)}>Reset</button>
        </div>
      </div>

      <div className="card">
        {loading ? <div className="loading-center"><div className="spinner" /></div> : (
          <DataTable columns={columns} data={dati} searchable={true} pageSize={10} />
        )}
      </div>
    </div>
  )
}
