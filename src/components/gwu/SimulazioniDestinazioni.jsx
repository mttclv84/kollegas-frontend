import { useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import Modal from '../ui/Modal'
import SimGuidata from './SimGuidata'

// Destinazioni GWU (18/12/2026): si apre una delle proprie simulazioni di Matrix e si vede cosa
// era stato scelto (nomi e numeri). "Applica", persona per persona, dà al GWU RA-TM della simulazione
// quel negozio come destinazione; chi non era nella simulazione resta in attesa.

const dataOra = (iso) => (iso ? new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const ATTUALI = 'attuali'
const scade = (iso) => new Date(new Date(iso).getTime() + 30 * 864e5).toLocaleDateString('it-IT')
const h4 = { margin: '12px 0 6px', fontSize: 13.5, color: '#1F3864' }

export default function SimulazioniDestinazioni({ g: edizione, solaLettura, onApplicata }) {
  const [aperto, setAperto] = useState(false)
  const [lista, setLista] = useState(null)
  const [scelta, setScelta] = useState('')
  const [occupato, setOccupato] = useState(null)
  const [guidata, setGuidata] = useState(false)

  const apri = async () => {
    setAperto(true); setLista(null)
    try {
      const { data } = await api.get('/gwu/destinazioni/simulazioni/', { params: { chiave: edizione?.chiave } })
      setLista(data); setScelta(ATTUALI) // la prima scelta è sempre la Sim.guidata sui numeri attuali
    } catch (e) { toast.error(e.response?.data?.detail || 'Simulazioni non disponibili.'); setLista([]) }
  }
  const sim = lista?.find(s => String(s.id) === scelta)
  const elimina = async () => {
    if (!window.confirm(`Eliminare la simulazione "${sim.nome}"? Non si può recuperare.`)) return
    try {
      await api.delete(`/matrix/simulazioni/${sim.id}/`)
      setLista(l => l.filter(x => x.id !== sim.id)); setScelta(ATTUALI)
      toast.success('Simulazione eliminata.')
    } catch (e) { toast.error(e.response?.data?.detail || 'Eliminazione non riuscita.') }
  }
  const [attuali, setAttuali] = useState(null) // simulazione guidata sui numeri di oggi

  // Senza una simulazione salvata la Sim.guidata lavora sui numeri attuali: la necessità di ogni
  // negozio è il numero di TeM che manca rispetto al Team Ideal.
  const apriAttuali = async () => {
    try {
      const { data } = await api.get('/gwu/destinazioni/negozi/')
      const numeri = data.map(n => ({ negozio_id: n.id, negozio: n.nome, codice: n.codice, ruolo: 'TM', delta: (n.ideale_tm || 0) - (n.tm || 0) }))
        .filter(x => x.delta)
      setAttuali({ id: ATTUALI, nome: 'Numeri attuali', numeri })
    } catch (e) { toast.error(e.response?.data?.detail || 'Numeri non disponibili.') }
  }

  // "Applica" su una persona: riceve il negozio scelto nella simulazione; gli altri restano in attesa.
  const applica = async (g) => {
    setOccupato(g.utente)
    try {
      const { data } = await api.post(`/gwu/destinazioni/simulazioni/${sim.id}/applica/`, { chiave: edizione?.chiave, utente: g.utente })
      if (!data.applicate.length) { toast.error(data.saltate[0] || 'Non applicata.'); return }
      toast.success(`${g.cognome}: destinazione ${g.a} applicata.`)
      setLista(l => l.map(x => (x.id !== sim.id ? x : { ...x, gwu: x.gwu.map(y => (y.utente === g.utente ? { ...y, attuale: g.a } : y)) })))
      onApplicata?.()
    } catch (e) { toast.error(e.response?.data?.detail || 'Operazione non riuscita.') } finally { setOccupato(null) }
  }


  return (
    <>
      <button className="btn btn-secondary btn-sm" onClick={apri} title="Apri una tua simulazione salvata e applicane le scelte a questa edizione">🧪 Simulazione</button>
      {aperto && (
        <Modal title={`🧪 Simulazione · edizione ${edizione ? `${edizione.edizione} ${edizione.provenienza}` : ''}`} size="lg" onClose={() => setAperto(false)}>
          {lista === null && <div className="loading-center"><div className="spinner" /></div>}
          {lista && (
            <div style={{ fontSize: 13 }}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <select className="form-control" style={{ maxWidth: 420 }} value={scelta} onChange={e => setScelta(e.target.value)}>
                <option value={ATTUALI}>🎲 Sim.guidata sui numeri attuali</option>
                {lista.map(s => <option key={s.id} value={s.id}>{s.nome} · di {s.autore} · salvata il {dataOra(s.aggiornata_il)}</option>)}
              </select>
              {sim && <button className="btn btn-ghost btn-sm" title="Elimina questa simulazione" onClick={elimina}>🗑️</button>}
              </div>
              {sim && <p style={{ fontSize: 11.5, color: '#9CA3AF', margin: '4px 0 0' }}>Si cancella da sola il {scade(sim.aggiornata_il)} (30 giorni dall'ultimo salvataggio).</p>}
              {!lista.length && <p style={{ color: '#6B7280', fontSize: 12, margin: '6px 0 0' }}>Non hai simulazioni salvate (si fanno in Matrix → Simulazioni, con 💾 Salva).</p>}

              {scelta === ATTUALI && (
                <div style={{ marginTop: 12 }}>
                  <p style={{ margin: '0 0 10px', color: '#4B5563' }}>
                    Nessuna simulazione: la Sim.guidata usa i numeri di oggi. La necessità di ogni negozio è quanti TeM mancano rispetto al Team Ideal.
                  </p>
                  {!solaLettura && <button className="btn btn-primary btn-sm" onClick={apriAttuali}>🧭 Sim.guidata</button>}
                </div>
              )}

              {sim && (
                <>
                  <h4 style={h4}>👥 GWU RA-TM di questa edizione nella simulazione ({sim.gwu.length})</h4>
                  {sim.gwu.length ? (
                    <div className="table-wrapper"><table style={{ fontSize: 12.5 }}>
                      <thead><tr><th>Persona</th><th>Edizione</th><th>Da</th><th>Destinazione scelta</th></tr></thead>
                      <tbody>{sim.gwu.map(g => (
                        <tr key={g.utente} style={{ color: g.applicabile ? undefined : '#9CA3AF' }}>
                          <td style={{ fontWeight: 600 }}>{g.cognome} {g.nome} <span style={{ fontWeight: 400, color: '#6B7280' }}>· {g.ruolo_target}</span></td>
                          <td>{g.edizione}</td>
                          <td>{g.da}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <b style={{ color: g.applicabile ? '#92400E' : undefined }}>→ {g.a}</b>{' '}
                            {g.attuale === g.a
                              ? <span style={{ color: '#15803D', fontWeight: 700, fontSize: 12 }}>✓ applicata</span>
                              : g.applicabile && !solaLettura
                                ? <button className="btn btn-primary btn-sm" style={{ marginLeft: 6, padding: '1px 8px' }} disabled={occupato === g.utente}
                                    title={g.attuale ? `Oggi: ${g.attuale}` : 'Oggi in attesa di destinazione'} onClick={() => applica(g)}>Applica</button>
                                : <span style={{ fontSize: 11.5 }}>{g.motivo}</span>}
                          </td>
                        </tr>
                      ))}</tbody>
                    </table></div>
                  ) : <p style={{ color: '#6B7280', margin: 0 }}>In questa simulazione nessuna persona di questa edizione ha una destinazione.</p>}

                  <h4 style={{ ...h4, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span>📋 Proposta <span style={{ fontWeight: 400, fontSize: 12, color: '#6B7280' }}>· negozi che nella simulazione hanno bisogno di TeM</span></span>
                    {!solaLettura && (
                      <button className="btn btn-secondary btn-sm" style={{ marginLeft: 'auto' }}
                        disabled={!sim.numeri.some(x => x.ruolo === 'TM' && x.delta > 0)}
                        title="Distribuisce le persone di questa edizione sui negozi che chiedono TeM" onClick={() => setGuidata(true)}>🧭 Sim.guidata</button>
                    )}
                  </h4>
                  {(() => {
                    // Solo TeM: un GWU RA-TM copre solo il ruolo di Team Manager. Dal più alto al più basso, senza zeri.
                    const richiesta = sim.numeri.filter(x => x.ruolo === 'TM' && x.delta > 0).sort((a, b) => b.delta - a.delta)
                    if (!richiesta.length) return <p style={{ color: '#6B7280', margin: 0 }}>Nessuna proposta di TeM in questa simulazione.</p>
                    return (
                      <table style={{ fontSize: 12.5, width: 'auto' }}>
                        <tbody>{richiesta.map((x, i) => (
                          <tr key={i}>
                            <td style={{ padding: '2px 10px 2px 0', color: '#9CA3AF', textAlign: 'right' }}>{i + 1}.</td>
                            <td style={{ padding: '2px 12px 2px 0' }}><b>{x.codice}</b> {x.negozio.replace(/^Primark\s+/i, '')}</td>
                            <td style={{ padding: '2px 8px 2px 0', fontWeight: 800, textAlign: 'right', color: x.delta > 0 ? '#1D4ED8' : '#B91C1C' }}>
                              {x.delta > 0 ? `+${x.delta}` : x.delta} TeM
                            </td>
                            <td style={{ padding: '2px 0', fontSize: 11.5, color: '#6B7280' }}>necessità</td>
                          </tr>
                        ))}</tbody>
                      </table>
                    )
                  })()}

                </>
              )}
            </div>
          )}
        </Modal>
      )}
      {guidata && sim && edizione && (
        <SimGuidata edizione={edizione} sim={sim} onClose={() => setGuidata(false)}
          onApplicata={() => { setAperto(false); onApplicata?.() }} />
      )}
      {attuali && edizione && (
        <SimGuidata edizione={edizione} sim={attuali} onClose={() => setAttuali(null)}
          onApplicata={() => { setAperto(false); onApplicata?.() }} />
      )}
    </>
  )
}
