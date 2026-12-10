import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { NomeGWU, Provenienza } from './NomeGWU'
import { dataIt, preferenzaTesto } from '../../utils/gwu'
import '../../pages/PercorsiGWU.css'

const dataBreve = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '')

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

  const salva = async (riga, dati, messaggio) => {
    setSalvando(riga.id)
    try {
      const { data } = await api.patch(`/gwu/destinazioni/${riga.id}/`, dati)
      setRighe(prev => prev.map(r => (r.id === riga.id ? data : r)))
      toast.success(messaggio)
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
        <table className="tabella-gwu">
          <thead>
            <tr>
              <th>Persona</th><th>Ed.</th><th>Ruolo</th><th>Partenza</th><th>Residenza</th><th>Preferenza</th>
              <th>Nomina</th><th title="Trasferimento entro">Trasf. entro</th><th>Store di destinazione</th><th title="Nuova apertura (New Store Opening)">NSO</th>
            </tr>
          </thead>
          <tbody>
            {righe.map(r => {
              const scaduto = !r.store_destinazione && r.scadenza_trasferimento <= oggi
              return (
                <tr key={r.id}>
                  <NomeGWU r={r} />
                  <td>{r.edizione}</td>
                  <td>{r.ruolo_target} · <Provenienza v={r.provenienza} /></td>
                  <td>{r.store_partenza_nome}</td>
                  <td>{r.citta_residenza}</td>
                  <td title={preferenzaTesto(r)} style={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis' }}>{preferenzaTesto(r)}</td>
                  <td>{dataBreve(r.data_nomina)}</td>
                  <td style={scaduto ? { color: '#B91C1C', fontWeight: 700 } : undefined}>{dataBreve(r.scadenza_trasferimento)}</td>
                  <td>
                    <select className="form-control" style={{ fontSize: 11, padding: '1px 4px', height: 'auto', minWidth: 160 }}
                      title={r.destinazione_inserita_da_nome ? `Inserita da ${r.destinazione_inserita_da_nome} il ${dataIt(r.destinazione_inserita_il)}` : undefined}
                      value={r.store_destinazione || ''} disabled={solaLettura || salvando === r.id}
                      onChange={e => salva(r, { store_destinazione: e.target.value || null },
                        e.target.value ? `Destinazione di ${r.cognome} ${r.nome} salvata.` : 'Destinazione tolta.')}>
                      <option value="">— da indicare —</option>
                      {negozi.map(s => <option key={s.id} value={s.id}>{s.codice_store ? `${s.codice_store} ` : ''}{s.nome}</option>)}
                    </select>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <input type="checkbox" checked={!!r.nso} disabled={solaLettura || salvando === r.id}
                      title="Nuova apertura (NSO)"
                      onChange={e => salva(r, { nso: e.target.checked }, e.target.checked ? `${r.cognome} ${r.nome}: NSO segnato.` : 'NSO tolto.')} />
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
