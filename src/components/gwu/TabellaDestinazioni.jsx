import { Fragment, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { dataIt, negozioBreve, preferenzaTesto, destinazioneInGrassetto } from '../../utils/gwu'
import { origineBreve } from '../../utils/regioni'
import { NomeGWU, Provenienza, RuoloGWU, etichettaFlusso } from './NomeGWU'
import '../../pages/PercorsiGWU.css'
import SimulazioniDestinazioni from './SimulazioniDestinazioni'

const FLUSSO_LETTERA = { alto: 'A', medio: 'M', basso: 'B' }
const ESITO_CORTO = { interruzione: 'Inter perc', pdp: 'No sup pdp' }
const dataBreve = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '')
const PASTELLI = ['#FDECEC', '#FEF3E2', '#FEFBE0', '#EAF7EC', '#E6F4F6', '#E9F0FC', '#F0EBFB', '#FBEAF4']
const BORDI = ['#F5A3A3', '#F6C58A', '#E9D66B', '#8FD19E', '#7FC7D1', '#93B2EC', '#B9A3E8', '#E7A1C8']

function StatoBlocco({ g }) {
  const stile = { fontSize: 11, fontWeight: 700, borderRadius: 4, padding: '2px 7px', whiteSpace: 'nowrap' }
  if (g.stato === 'bloccato') return <span style={{ ...stile, background: '#E5E7EB', color: '#374151' }} title={`Bloccata da ${g.bloccato_da} il ${dataIt(g.bloccato_il)}`}>🔒 Salvata e bloccata</span>
  if (g.stato === 'richiesta') return <span style={{ ...stile, background: '#FEF3C7', color: '#92400E' }} title={g.motivo}>⏳ Sblocco richiesto da {g.richiesta_da}</span>
  if (!g.aperto) return <span style={{ ...stile, background: '#F3F4F6', color: '#6B7280' }}>👁 Sola lettura: si apre il {dataBreve(g.aperto_dal)}</span>
  return <span style={{ ...stile, background: '#D1FAE5', color: '#065F46' }}>✏️ Aperta{g.mancanti ? ` · mancano ${g.mancanti}` : ' · completa'}</span>
}

// Destinazioni per blocchi: stessa edizione e stessa provenienza (INT/EST), quindi stessa nomina.
// Compare 60 giorni prima della nomina (sola lettura), si compila da 40 giorni prima, poi "Salva e blocca".
// Per cambiare un blocco bloccato si chiede lo sblocco all'Admin. Sparisce alla scadenza del trasferimento.
export default function TabellaDestinazioni({ solaLettura = false, admin = false, onCambio }) {
  const [gruppi, setGruppi] = useState(null)
  const [negozi, setNegozi] = useState([])
  const [salvando, setSalvando] = useState(null)

  const carica = () => api.get('/gwu/destinazioni/').then(({ data }) => setGruppi(data)).catch(() => setGruppi([]))

  useEffect(() => {
    carica()
    api.get('/stores/').then(({ data }) => setNegozi((data.results || data).filter(s => s.is_active !== false)))
  }, [])

  const errore = (e, testo) => toast.error(e.response?.data?.detail || testo)

  const salvaPersona = async (r, dati, messaggio) => {
    setSalvando(r.id)
    try {
      await api.patch(`/gwu/destinazioni/${r.id}/`, dati)
      toast.success(messaggio)
      await carica()
    } catch (e) { errore(e, 'Salvataggio non riuscito.') } finally { setSalvando(null) }
  }

  const salvaBlocca = async (g) => {
    if (!window.confirm(`Salvare e bloccare le destinazioni dell'edizione ${g.edizione}? Poi nessuno potrà più modificarle finché l'Admin non la sblocca.`)) return
    try {
      await api.post('/gwu/destinazioni/blocca/', { chiave: g.chiave })
      toast.success(`Edizione ${g.edizione} salvata e bloccata.`)
      carica()
    } catch (e) { errore(e, 'Blocco non riuscito.') }
  }

  const chiediSblocco = async (g) => {
    const motivo = window.prompt(`Perché vuoi modificare le destinazioni dell'edizione ${g.edizione}?`)
    if (motivo === null) return
    try {
      await api.post('/gwu/destinazioni/sblocco/', { chiave: g.chiave, motivo })
      toast.success("Richiesta di sblocco inviata all'Admin.")
      carica()
    } catch (e) { errore(e, 'Richiesta non riuscita.') }
  }

  const sblocca = async (g) => {
    if (!window.confirm(`Sbloccare l'edizione ${g.edizione}? Le destinazioni tornano modificabili.`)) return
    try {
      await api.post('/gwu/destinazioni/sblocca/', { chiave: g.chiave })
      toast.success(`Edizione ${g.edizione} sbloccata.`)
      carica()
      onCambio?.()
    } catch (e) { errore(e, 'Sblocco non riuscito.') }
  }

  // Solo Admin: accende e spegne la scritta "Comunicazione inviata agli store", senza vincoli di blocco.
  const comunicazione = async (g) => {
    try {
      const { data } = await api.post('/gwu/destinazioni/comunicazione/', { chiave: g.chiave })
      toast.success(data.comunicazione ? 'Comunicazione segnata come inviata agli store.' : 'Comunicazione tolta.')
      carica()
    } catch (e) { errore(e, 'Operazione non riuscita.') }
  }

  const decidiSblocco = async (g, approva) => {
    try {
      const { data } = await api.get('/gwu/sblocchi/')
      const richiesta = data.find(x => x.chiave === g.chiave)
      if (richiesta) await api.post(`/gwu/sblocchi/${richiesta.id}/`, { approva })
      toast.success(approva ? 'Edizione sbloccata.' : 'Sblocco rifiutato: resta bloccata.')
      carica()
      onCambio?.()
    } catch (e) { errore(e, 'Operazione non riuscita.') }
  }

  if (gruppi === null) return <div className="loading-center"><div className="spinner" /></div>
  if (!gruppi.length) return <p style={{ color: '#6B7280' }}>Nessuna edizione da destinare al momento: le edizioni compaiono 60 giorni prima della nomina.</p>

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <p style={{ color: '#4B5563', fontSize: 12.5, margin: 0 }}>
        Ogni edizione compare 60 giorni prima della nomina in sola lettura e si apre 40 giorni prima: scegli il negozio di
        destinazione, poi <strong>Salva e blocca</strong>. Per modificare un'edizione bloccata chiedi lo sblocco all'Admin.
        Il trasferimento in Kollegas avviene in automatico alla scadenza.
      </p>
      {[...gruppi.filter(g => !g.comunicazione), ...gruppi.filter(g => g.comunicazione)].map((g) => { const i = gruppi.indexOf(g); return (
        <div key={g.chiave} className="card" style={{
          borderLeft: `5px solid ${g.comunicazione ? '#1E3A8A' : !g.aperto ? '#9CA3AF' : BORDI[i % BORDI.length]}`, overflow: 'hidden', position: 'relative',
          ...(g.comunicazione ? { outline: '2px solid #93C5FD', outlineOffset: -2 }
            : !g.aperto ? { outline: '2px solid #D1D5DB', outlineOffset: -2 } : {}),
        }}>
          {(g.comunicazione || (!admin && !g.aperto)) && (
            // Non blocca i clic.
            <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1,
              background: g.comunicazione ? 'rgba(37, 99, 235, 0.10)' : 'rgba(107, 114, 128, 0.14)' }} />
          )}
          {g.comunicazione && (
            <div title={g.comunicazione_il ? `Dal ${dataIt(g.comunicazione_il)}` : ''}
              style={{ background: '#1E3A8A', color: '#fff', fontSize: 11.5, fontWeight: 800, letterSpacing: 0.6, textAlign: 'center', padding: '4px 12px' }}>
              📣 COMUNICAZIONE INVIATA AGLI STORE
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '8px 12px', background: !g.aperto && !g.comunicazione ? '#F3F4F6' : PASTELLI[i % PASTELLI.length] }}>
            {/* Un gruppo = una scadenza: dentro possono esserci più edizioni (es. 10.26 INT e 7.26 EST). */}
            <strong style={{ fontSize: 14 }}>Nomina {dataBreve(g.data_nomina)}</strong>
            {(g.edizioni || []).map(e => (
              <span key={`${e.edizione}${e.provenienza}`} style={{ fontSize: 12, fontWeight: 700, background: '#fff', border: '1px solid #CBD5E1', borderRadius: 10, padding: '1px 8px' }}>
                Ed. {e.edizione} · <Provenienza v={e.provenienza} />
              </span>
            ))}
            <span style={{ fontSize: 11.5, color: '#4B5563' }}>
              destinazioni dal {dataBreve(g.aperto_dal)} · <strong style={{ color: '#111827' }}>trasferimento entro {dataBreve(g.scadenza_trasferimento)}</strong>
            </span>
            <StatoBlocco g={g} />
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
              {!solaLettura && admin && (
                <button className="btn btn-sm btn-secondary" disabled={!g.aperto} onClick={() => comunicazione(g)}
                  title={!g.aperto ? `Si apre il ${dataBreve(g.aperto_dal)}` : g.comunicazione ? 'Conferma data: le persone passano al negozio di destinazione alla scadenza del trasferimento. Clicca per togliere la conferma' : 'Conferma definitiva: mostra a tutti "Comunicazione inviata agli store" e fa partire il trasferimento alla sua scadenza'}
                  style={g.comunicazione ? { background: '#1E3A8A', color: '#fff', borderColor: '#1E3A8A' } : undefined}>
                  📣 COMUNICAZIONE
                </button>
              )}
              {/* Simulazione: solo sulle edizioni aperte (finestra di valutazione) e non bloccate. */}
              {g.aperto && g.stato === 'aperto' && (
                <SimulazioniDestinazioni g={g} solaLettura={solaLettura || !g.modificabile} onApplicata={() => { carica(); onCambio?.() }} />
              )}
              {/* Un solo tasto: Salva e blocca; da bloccata diventa grigio "Richiedi sblocco".
                  L'Admin invece sblocca subito, senza richiesta. */}
              {!solaLettura && (g.puo_bloccare || (!g.aperto && g.stato === 'aperto')) && (
                <button className="btn btn-sm btn-primary" disabled={!g.aperto} title={!g.aperto ? `Si apre il ${dataBreve(g.aperto_dal)}` : undefined} onClick={() => salvaBlocca(g)}>🔒 Salva e blocca</button>
              )}

              {!solaLettura && g.puo_sbloccare && (
                <button className="btn btn-sm btn-secondary" onClick={() => sblocca(g)}
                  title={g.stato === 'richiesta' ? `Richiesta di ${g.richiesta_da}: ${g.motivo || 'senza motivo'}` : "Sblocca subito l'edizione"}>🔓 Sblocca</button>
              )}
              {!solaLettura && admin && g.stato === 'richiesta' && (
                <button className="btn btn-sm btn-secondary" onClick={() => decidiSblocco(g, false)} title="Lascia l'edizione bloccata">✕ Rifiuta</button>
              )}
              {!solaLettura && !g.puo_sbloccare && g.stato === 'bloccato' && (
                <button className="btn btn-sm btn-secondary" onClick={() => chiediSblocco(g)} title="Richiesta di sblocco ad Admin"
                  style={{ background: '#E5E7EB', color: '#4B5563' }}>🔓 Richiedi sblocco</button>
              )}
              {g.stato === 'richiesta' && !g.puo_sbloccare && (
                <button className="btn btn-sm btn-secondary" disabled title="Richiesta di sblocco ad Admin già inviata"
                  style={{ background: '#E5E7EB', color: '#9CA3AF' }}>⏳ Sblocco richiesto</button>
              )}
            </div>
          </div>
          {g.stato !== 'aperto' && (g.bloccato_da_email || g.bloccato_da_admin) && (
            // Chi ha fatto l'ultimo "Salva e blocca".
            <div style={{ fontSize: 10.5, color: '#9CA3AF', padding: '2px 12px' }}>
              {g.bloccato_da_admin ? 'Ultimo salvataggio Admin' : `Salvato da ${g.bloccato_da_email}`} · {dataIt(g.bloccato_il)}
            </div>
          )}
          {g.stato === 'richiesta' && g.motivo && (
            <div style={{ fontSize: 11.5, color: '#92400E', padding: '4px 12px', background: '#FFFBEB' }}>Motivo: {g.motivo}</div>
          )}
          {/* Tabelle sempre estese: niente scorrimento interno (decisione del 18/12/2026). */}
          <div className="table-wrapper" style={{ maxHeight: 'none', overflow: 'visible' }}>
            <table className="tabella-gwu">
              <thead>
                <tr>
                  <th>Persona</th><th>Ruolo</th><th>Partenza</th><th>Origine</th><th>Residenza</th><th>Preferenza</th><th>Esito</th><th title="Store consigliato dal P&C BP: A alto flusso, M medio flusso, B basso flusso">FLUSSO</th>
                  <th>Store di destinazione</th><th title="Nuova apertura (New Store Opening)">NSO</th>
                </tr>
              </thead>
              <tbody>
                {g.persone.map((r, k) => {
                  // Più edizioni nello stesso gruppo: una riga di separazione all'inizio di ogni edizione.
                  const nuovaEdizione = (g.edizioni || []).length > 1 && (k === 0 || g.persone[k - 1].edizione !== r.edizione || g.persone[k - 1].provenienza !== r.provenienza)
                  const modificabile = g.modificabile && r.da_destinare && !solaLettura
                  const negativo = r.esito_finale && r.esito_finale !== 'positivo'
                  return (
                    <Fragment key={r.id}>
                    {nuovaEdizione && (
                      <tr><td colSpan={20} style={{ background: '#F3F4F6', fontSize: 11.5, fontWeight: 800, color: '#374151', padding: '3px 10px' }}>
                        Edizione {r.edizione} · <Provenienza v={r.provenienza} /> ({g.persone.filter(x => x.edizione === r.edizione && x.provenienza === r.provenienza).length})
                      </td></tr>
                    )}
                    <tr>
                      <NomeGWU r={r} />
                      <td style={{ whiteSpace: 'nowrap' }}><RuoloGWU v={r.ruolo_target} /> · <Provenienza v={r.provenienza} /> <span style={{ fontSize: 10.5, color: '#6B7280' }}>{r.edizione}</span></td>
                      <td title={r.store_partenza_nome} style={{ whiteSpace: 'nowrap' }}>{negozioBreve(r.store_partenza_nome)}</td>
                      {(() => { const o = origineBreve(r.citta_origine); return (
                        <td title={o.titolo} style={{ whiteSpace: 'nowrap' }}>{o.testo}</td>
                      ) })()}
                      <td>{r.citta_residenza}</td>
                      <td title={preferenzaTesto(r)} style={{ maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis' }}>{preferenzaTesto(r)}</td>
                      <td>{r.esito_finale === 'positivo'
                        ? <span style={{ color: '#065F46', fontWeight: 700 }}>Positivo</span>
                        : negativo ? <span title={r.esito_testo} style={{ color: '#991B1B', fontWeight: 700 }}>{ESITO_CORTO[r.esito_finale] || r.esito_testo}</span>
                          : <span style={{ color: '#9CA3AF' }}>in attesa</span>}</td>
                      <td title={etichettaFlusso(r.store_consigliato) || undefined} style={{ textAlign: 'center', fontWeight: 700 }}>
                        {/* Il flusso suggerito lo cambia solo l'Admin, sempre. */}
                        {admin && !solaLettura && !negativo && g.stato === 'aperto' ? (
                          <select className="form-control" style={{ fontSize: 11, padding: '1px 2px', height: 'auto', width: 46, fontWeight: 700 }}
                            value={r.store_consigliato || ''} disabled={salvando === r.id}
                            onChange={e => salvaPersona(r, { store_consigliato: e.target.value }, `Flusso suggerito di ${r.cognome} aggiornato.`)}>
                            <option value="">–</option>
                            {Object.entries(FLUSSO_LETTERA).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                          </select>
                        ) : (FLUSSO_LETTERA[r.store_consigliato] || '')}
                      </td>
                      <td>
                        {negativo ? (
                          <span title={`Nessuna destinazione: ${r.esito_testo}`} style={{ color: '#DC2626', fontWeight: 800, fontSize: 14 }}>✕</span>
                        ) : modificabile || (!g.aperto && r.da_destinare && !solaLettura) ? (
                          <select className="form-control" style={{ fontSize: 11, padding: '1px 4px', height: 'auto', minWidth: 160, fontWeight: r.store_destinazione && destinazioneInGrassetto(r) ? 700 : 400 }}
                            value={r.store_destinazione || ''} disabled={!modificabile || salvando === r.id}
                            title={r.destinazione_inserita_da_nome ? `Inserita da ${r.destinazione_inserita_da_nome} il ${dataIt(r.destinazione_inserita_il)}` : undefined}
                            onChange={e => salvaPersona(r, { store_destinazione: e.target.value || null },
                              e.target.value ? `Destinazione di ${r.cognome} ${r.nome} salvata.` : 'Destinazione tolta.')}>
                            <option value="">— da indicare —</option>
                            {negozi.map(s => <option key={s.id} value={s.id}>{s.codice_store ? `${s.codice_store} ` : ''}{s.nome}</option>)}
                          </select>
                        ) : (
                          <span style={{ fontWeight: destinazioneInGrassetto(r) ? 700 : 400 }}>{r.store_destinazione_nome || <span style={{ color: '#9CA3AF', fontWeight: 400 }}>—</span>}</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {!negativo && (
                          <input type="checkbox" checked={!!r.nso} disabled={!modificabile || salvando === r.id} title="Nuova apertura (NSO)"
                            onChange={e => salvaPersona(r, { nso: e.target.checked }, e.target.checked ? `${r.cognome} ${r.nome}: NSO segnato.` : 'NSO tolto.')} />
                        )}
                      </td>
                    </tr>
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) })}
    </div>
  )
}
