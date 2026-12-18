import { useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import Modal from '../ui/Modal'

// Destinazioni GWU (18/12/2026): si apre una delle proprie simulazioni di Matrix e si vede cosa
// era stato scelto (nomi e numeri). "Applica le scelte" dà ai GWU RA-TM piazzati nella simulazione
// quel negozio come destinazione; chi non era nella simulazione resta in attesa.

const NOMI = { SM: 'SM', AM: 'AM', DM: 'DM', TM: 'TeM', VM: 'VM' }
const dataOra = (iso) => (iso ? new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const h4 = { margin: '12px 0 6px', fontSize: 13.5, color: '#1F3864' }

export default function SimulazioniDestinazioni({ g: edizione, solaLettura, onApplicata }) {
  const [aperto, setAperto] = useState(false)
  const [lista, setLista] = useState(null)
  const [scelta, setScelta] = useState('')
  const [occupato, setOccupato] = useState(false)

  const apri = async () => {
    setAperto(true); setLista(null)
    try {
      const { data } = await api.get('/gwu/destinazioni/simulazioni/', { params: { chiave: edizione?.chiave } })
      setLista(data); setScelta(data[0] ? String(data[0].id) : '')
    } catch (e) { toast.error(e.response?.data?.detail || 'Simulazioni non disponibili.'); setLista([]) }
  }
  const sim = lista?.find(s => String(s.id) === scelta)
  const applicabili = sim ? sim.gwu.filter(g => g.applicabile).length : 0

  const applica = async () => {
    if (!window.confirm(`Applicare le scelte di "${sim.nome}"? ${applicabili} GWU RA-TM riceveranno il negozio scelto nella simulazione; gli altri restano in attesa.`)) return
    setOccupato(true)
    try {
      const { data } = await api.post(`/gwu/destinazioni/simulazioni/${sim.id}/applica/`, { chiave: edizione?.chiave })
      toast.success(`${data.applicate.length} destinazioni applicate${data.saltate.length ? `, ${data.saltate.length} saltate` : ''}.`)
      setAperto(false); onApplicata?.()
    } catch (e) { toast.error(e.response?.data?.detail || 'Operazione non riuscita.') } finally { setOccupato(false) }
  }

  return (
    <>
      <button className="btn btn-secondary btn-sm" onClick={apri} title="Apri una tua simulazione salvata e applicane le scelte a questa edizione">🧪 Simulazione</button>
      {aperto && (
        <Modal title={`🧪 Simulazione · edizione ${edizione ? `${edizione.edizione} ${edizione.provenienza}` : ''}`} size="lg" onClose={() => setAperto(false)}>
          {lista === null && <div className="loading-center"><div className="spinner" /></div>}
          {lista && !lista.length && (
            <p style={{ color: '#6B7280' }}>Non hai simulazioni salvate. Si fanno in Matrix → Aree e simulazioni, con 💾 Salva.</p>
          )}
          {lista && lista.length > 0 && (
            <div style={{ fontSize: 13 }}>
              <select className="form-control" style={{ maxWidth: 360 }} value={scelta} onChange={e => setScelta(e.target.value)}>
                {lista.map(s => <option key={s.id} value={s.id}>{s.nome} · salvata il {dataOra(s.aggiornata_il)}</option>)}
              </select>

              {sim && (
                <>
                  <h4 style={h4}>👥 GWU RA-TM di questa edizione nella simulazione ({sim.gwu.length})</h4>
                  {sim.gwu.length ? (
                    <div className="table-wrapper"><table style={{ fontSize: 12.5 }}>
                      <thead><tr><th>Persona</th><th>Edizione</th><th>Da</th><th>Destinazione scelta</th><th>Destinazione di oggi</th><th /></tr></thead>
                      <tbody>{sim.gwu.map(g => (
                        <tr key={g.utente} style={{ color: g.applicabile ? undefined : '#9CA3AF' }}>
                          <td style={{ fontWeight: 600 }}>{g.cognome} {g.nome} <span style={{ fontWeight: 400, color: '#6B7280' }}>· {g.ruolo_target}</span></td>
                          <td>{g.edizione}</td>
                          <td>{g.da}</td>
                          <td style={{ fontWeight: 700, color: g.applicabile ? '#92400E' : undefined }}>→ {g.a}</td>
                          <td>{g.attuale || <span style={{ color: '#9CA3AF' }}>in attesa</span>}</td>
                          <td style={{ fontSize: 11.5 }}>{g.applicabile ? '✓' : g.motivo}</td>
                        </tr>
                      ))}</tbody>
                    </table></div>
                  ) : <p style={{ color: '#6B7280', margin: 0 }}>In questa simulazione nessuna persona di questa edizione ha una destinazione.</p>}

                  <h4 style={h4}>🔢 Numeri cambiati con − e +</h4>
                  {sim.numeri.length ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {sim.numeri.map((x, i) => (
                        <span key={i} style={{ border: '1px solid #E5E7EB', borderRadius: 6, padding: '2px 8px', fontSize: 12 }}>
                          {x.codice} {x.negozio.replace(/^Primark\s+/i, '')} · {NOMI[x.ruolo] || x.ruolo}{' '}
                          <b style={{ color: x.delta < 0 ? '#B91C1C' : '#1D4ED8' }}>{x.delta > 0 ? `+${x.delta}` : x.delta}</b>
                        </span>
                      ))}
                    </div>
                  ) : <p style={{ color: '#6B7280', margin: 0 }}>Nessun numero cambiato.</p>}

                  {sim.altre.length > 0 && (
                    <>
                      <h4 style={h4}>🔀 Altri spostamenti di persone</h4>
                      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5 }}>
                        {sim.altre.map(m => <li key={m.utente}>{m.cognome} {m.nome}: {m.da} → <b>{m.a}</b>{m.ruolo ? ` come ${NOMI[m.ruolo] || m.ruolo}` : ''}</li>)}
                      </ul>
                      <p style={{ fontSize: 11.5, color: '#6B7280', margin: '4px 0 0' }}>Solo da leggere: qui si applicano le destinazioni dei GWU RA-TM.</p>
                    </>
                  )}

                  {!solaLettura && (
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 14 }}>
                      <button className="btn btn-primary" disabled={!applicabili || occupato} onClick={applica}>✅ Applica le scelte ({applicabili})</button>
                      <span style={{ fontSize: 12, color: '#6B7280' }}>Chi non è nella simulazione resta in attesa di destinazione.</span>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </Modal>
      )}
    </>
  )
}
