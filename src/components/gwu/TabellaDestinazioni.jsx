import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { dataIt, preferenzaTesto } from '../../utils/gwu'

// Chi ha esito positivo e aspetta il negozio di destinazione. La usano gli Area Manager
// (pagina Destinazioni GWU) e chi ha la sezione Percorsi GWU RA-TM.
export default function TabellaDestinazioni({ solaLettura = false }) {
  const [righe, setRighe] = useState(null)
  const [negozi, setNegozi] = useState([])
  const [salvando, setSalvando] = useState(null)

  const carica = () => api.get('/gwu/destinazioni/').then(({ data }) => setRighe(data)).catch(() => setRighe([]))

  useEffect(() => {
    carica()
    api.get('/stores/').then(({ data }) => setNegozi((data.results || data).filter(s => s.is_active !== false)))
  }, [])

  const salva = async (riga, storeId) => {
    setSalvando(riga.id)
    try {
      const { data } = await api.patch(`/gwu/destinazioni/${riga.id}/`, { store_destinazione: storeId || null })
      setRighe(prev => prev.map(r => (r.id === riga.id ? data : r)))
      toast.success(storeId ? `Destinazione di ${riga.cognome} ${riga.nome} salvata.` : 'Destinazione tolta.')
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Salvataggio non riuscito.')
    } finally {
      setSalvando(null)
    }
  }

  if (righe === null) return <div className="loading-center"><div className="spinner" /></div>
  if (!righe.length) return <p style={{ color: '#6B7280' }}>Nessuna persona con esito positivo in attesa di destinazione.</p>

  const oggi = new Date().toISOString().slice(0, 10)
  const mancanti = righe.filter(r => !r.store_destinazione).length

  return (
    <div>
      <p style={{ color: '#4B5563', fontSize: 13, margin: '0 0 10px' }}>
        Persone con esito positivo: indica il negozio di destinazione. Il trasferimento in Kollegas avviene
        in automatico alla scadenza (data nomina + 1 mese + 1 giorno).
        {mancanti > 0 && <strong style={{ color: '#B45309' }}> Da indicare: {mancanti}.</strong>}
      </p>
      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Persona</th><th>Edizione</th><th>Ruolo</th><th>INT/EST</th><th>Store di partenza</th>
              <th>Residenza</th><th>Preferenza territoriale</th><th>Nomina TM di ruolo</th>
              <th>Trasferimento entro</th><th style={{ minWidth: 200 }}>Store di destinazione</th>
            </tr>
          </thead>
          <tbody>
            {righe.map(r => {
              const scaduto = !r.store_destinazione && r.scadenza_trasferimento <= oggi
              return (
                <tr key={r.id}>
                  <td style={{ fontWeight: 600 }}>{r.cognome} {r.nome}</td>
                  <td>{r.edizione}</td>
                  <td>{r.ruolo_target}</td>
                  <td>{r.provenienza}</td>
                  <td>{r.store_partenza_nome}</td>
                  <td>{r.citta_residenza}</td>
                  <td>{preferenzaTesto(r)}</td>
                  <td>{dataIt(r.data_nomina)}</td>
                  <td style={scaduto ? { color: '#B91C1C', fontWeight: 700 } : undefined}>{dataIt(r.scadenza_trasferimento)}</td>
                  <td>
                    <select className="form-control" style={{ fontSize: 12.5, padding: '4px 6px' }}
                      value={r.store_destinazione || ''} disabled={solaLettura || salvando === r.id}
                      onChange={e => salva(r, e.target.value)}>
                      <option value="">— da indicare —</option>
                      {negozi.map(s => <option key={s.id} value={s.id}>{s.codice_store ? `${s.codice_store} ` : ''}{s.nome}</option>)}
                    </select>
                    {r.destinazione_inserita_da_nome && (
                      <div style={{ fontSize: 10.5, color: '#9CA3AF', marginTop: 2 }}>
                        da {r.destinazione_inserita_da_nome} il {dataIt(r.destinazione_inserita_il)}
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
