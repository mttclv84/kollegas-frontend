import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import api from '../api/client'
import { NomeGWU, Provenienza, RuoloGWU } from '../components/gwu/NomeGWU'
import ValutaModal from '../components/gwu/ValutaModal'
import { ESITI, FASI, etichetta, useAccessoGwu, negozioBreve, destinazioneInGrassetto } from '../utils/gwu'
import './PercorsiGWU.css'

const dataBreve = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '')
// Freccia: edizione in valutazione e inserimento negozi (da 40 giorni prima della nomina al trasferimento).
const oggiLocale = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const inValutazione = (r) => !!r.tm_dal && !!r.scadenza_trasferimento && r.tm_dal <= oggiLocale() && oggiLocale() < r.scadenza_trasferimento
const ESITO_BREVE = { positivo: 'Pos', negativo: 'Neg', dimesso: 'Dim', interruzione: 'Inter perc', pdp: 'No sup pdp', na: '—' }
const PASTELLI = ['#FDECEC', '#FEF3E2', '#FEFBE0', '#EAF7EC', '#E6F4F6', '#E9F0FC', '#F0EBFB', '#FBEAF4', '#F1F5E8', '#EDEFF2']
const chiaveEdizione = (e) => { const [m, a] = String(e || '').split('.'); return `${a || ''}${(m || '').padStart(2, '0')}` }

function Esito({ valore }) {
  if (!valore) return <span style={{ color: '#9CA3AF' }}>—</span>
  const colore = valore === 'positivo' ? '#065F46' : valore === 'na' ? '#9CA3AF' : '#991B1B'
  return <span title={etichetta(ESITI, valore)} style={{ color: colore, fontWeight: 700 }}>{ESITO_BREVE[valore]}</span>
}

// Cella di una fase: VALUTA quando la finestra dei 40 giorni è aperta, altrimenti l'esito (o la data di apertura).
function CellaValuta({ r, fase, onValuta }) {
  const valore = fase === 'tm' ? r.esito_tm_training : r.esito_ra
  if (fase === 'ra' && r.provenienza === 'INT') return <td title="Gli interni non fanno la fase RA">—</td>
  // EST con fase RA non positiva: niente valutazione del TM in training.
  if (fase === 'tm' && r.provenienza === 'EST' && r.esito_ra !== 'positivo' && !r.esito_tm_training) {
    return <td title="Si valuta solo dopo una fase RA positiva" style={{ color: '#D1D5DB' }}>—</td>
  }
  const aperta = fase === 'tm' ? r.valuta_tm : r.valuta_ra
  if (aperta) {
    return (
      <td>
        {valore && <><Esito valore={valore} />{' '}</>}
        <button className="tasto-valuta" onClick={() => onValuta(r, fase)}
          title={valore ? 'Modifica la valutazione' : 'Valuta la persona'}>valuta</button>
      </td>
    )
  }
  const dal = fase === 'tm' ? r.tm_dal : r.ra_dal
  const oggi = new Date().toISOString().slice(0, 10)
  return (
    <td title={!valore && dal > oggi ? `VALUTA si attiva il ${dataBreve(dal)}` : undefined}>
      {valore ? <Esito valore={valore} /> : (dal > oggi ? <span style={{ color: '#9CA3AF', fontSize: 10.5 }}>dal {dataBreve(dal)}</span> : <span style={{ color: '#9CA3AF' }}>—</span>)}
      {r.bloccata && valore && <span title="Edizione salvata e bloccata dagli Area Manager" style={{ marginLeft: 4 }}>🔒</span>}
    </td>
  )
}

// Area Riservata dei P&C BP: le persone con negozio di partenza tra i propri negozi.
// Nei 12 mesi le valutano (VALUTA); poi le ritrovano nello Storico, anche se si sono spostate.
export default function ValutazioniGWU({ storico = false }) {
  const accesso = useAccessoGwu()
  const [righe, setRighe] = useState(null)
  const [q, setQ] = useState('')
  const [valuta, setValuta] = useState(null) // { r, fase }

  const carica = () => api.get('/gwu/valutazioni/', { params: storico ? { storico: 1 } : {} })
    .then(({ data }) => setRighe(data)).catch(() => setRighe([]))
  useEffect(() => { if (accesso?.valutazioni) carica() }, [accesso?.valutazioni, storico]) // eslint-disable-line react-hooks/exhaustive-deps

  const colori = useMemo(() => {
    const ed = [...new Set((righe || []).map(r => r.edizione).filter(Boolean))].sort((a, b) => chiaveEdizione(a).localeCompare(chiaveEdizione(b)))
    return Object.fromEntries(ed.map((e, i) => [e, PASTELLI[i % PASTELLI.length]]))
  }, [righe])
  const filtrate = (righe || []).filter(r => !q.trim() || `${r.cognome} ${r.nome} ${r.edizione} ${r.store_partenza_nome}`.toLowerCase().includes(q.trim().toLowerCase()))

  const chiediSblocco = async (r) => {
    const motivo = window.prompt(`Perché vuoi modificare la valutazione di ${r.cognome} ${r.nome}?`)
    if (motivo === null) return
    try {
      await api.post(`/gwu/valutazioni/${r.id}/sblocco/`, { motivo })
      toast.success("Richiesta di sblocco inviata all'Admin.")
      carica()
    } catch (e) { toast.error(e.response?.data?.detail || 'Richiesta non riuscita.') }
  }

  if (accesso === null) return <div className="loading-center"><div className="spinner" /></div>
  if (!accesso.valutazioni) return <Navigate to="/" replace />

  return (
    <div>
      <h1 className="page-title">{storico ? 'Storico GWU RA-TM' : 'Valutazioni GWU RA-TM'}</h1>
      <p style={{ fontSize: 12.5, color: '#6B7280', margin: '0 0 10px' }}>
        {storico
          ? 'Sola consultazione: le persone partite dai tuoi negozi, dopo 12 mesi dall\'inizio del percorso, anche se oggi lavorano altrove.'
          : <>Le persone partite dai tuoi negozi. <strong>VALUTA</strong> si attiva 40 giorni prima della fine della fase RA (solo EST, 3° mese) e
            del TM in training (nomina). Puoi cambiare la valutazione finché gli Area Manager non salvano e bloccano l'edizione.
            Con un esito negativo il profilo torna Retail Assistant dal 1° del mese successivo. 💬 = commenti (passa il mouse). <strong style={{ color: '#6B7280' }}>*</strong> = VM. <strong style={{ color: '#DC2626' }}>➤</strong> = edizione in valutazione e inserimento negozi.</>}
      </p>
      <div className="filtri-gwu">
        <input style={{ width: 220 }} placeholder="Cerca nome, edizione, negozio…" value={q} onChange={e => setQ(e.target.value)} />
        <span style={{ fontSize: 11.5, color: '#6B7280' }}>{filtrate.length} persone</span>
      </div>
      {righe === null ? <div className="loading-center"><div className="spinner" /></div> : !filtrate.length
        ? <p style={{ color: '#6B7280' }}>{storico ? 'Nessuna persona nello storico.' : 'Nessuna persona in percorso nei tuoi negozi.'}</p> : (
          <div className="table-wrapper">
            <table className="tabella-gwu">
              <thead>
                <tr>
                  <th>Persona</th><th>Ed.</th><th>Ruolo</th><th>Partenza</th><th>Start</th>
                  {!storico && <th>Fase</th>}
                  <th title="Valutazione fine fase RA (solo EST)">RA</th><th title="Valutazione fine TM in training">TMT</th>
                  <th>DESTINAZIONE</th><th>Nomina</th>
                  {storico ? <><th>Ruolo oggi</th><th>Negozio oggi</th></> : <th></th>}
                </tr>
              </thead>
              <tbody>
                {filtrate.map(r => {
                  const [testoFase, classe] = FASI[r.fase] || ['', 'badge-neutral']
                  const fase = { ra: 'RA', tm_training: 'TMT' }[r.fase] || testoFase
                  return (
                    <tr key={r.id} style={{ background: colori[r.edizione] || '#fff' }}>
                      <NomeGWU r={r} avvisoDisattivato={storico} />
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {!storico && inValutazione(r) && (
                          <span title={`Edizione in valutazione e inserimento negozi: dal ${dataBreve(r.tm_dal)} al ${dataBreve(r.scadenza_trasferimento)}`}
                            style={{ color: '#DC2626', fontWeight: 900, marginRight: 3 }}>➤</span>
                        )}
                        {r.edizione}
                      </td>
                      <td><RuoloGWU v={r.ruolo_target} /> · <Provenienza v={r.provenienza} /></td>
                      <td title={r.store_partenza_nome}>{negozioBreve(r.store_partenza_nome)}</td>
                      <td>{dataBreve(r.data_start)}</td>
                      {!storico && <td><span className={`badge ${classe}`} style={{ fontSize: 10, padding: '1px 5px' }}>{fase}{r.mese_percorso ? ` ${r.mese_percorso}` : ''}</span></td>}
                      {storico ? (
                        <>
                          <td>{r.provenienza === 'INT' ? '—' : <Esito valore={r.esito_ra} />}</td>
                          <td><Esito valore={r.esito_tm_training} /></td>
                        </>
                      ) : (
                        <>
                          <CellaValuta r={r} fase="ra" onValuta={(x, f) => setValuta({ r: x, fase: f })} />
                          <CellaValuta r={r} fase="tm" onValuta={(x, f) => setValuta({ r: x, fase: f })} />
                        </>
                      )}
                      <td title={r.store_destinazione_nome && r.scadenza_trasferimento ? `Trasferimento il ${dataBreve(r.scadenza_trasferimento)}` : undefined}
                        style={{ whiteSpace: 'nowrap' }}>{r.store_destinazione_nome ? <span style={{ fontWeight: destinazioneInGrassetto(r) ? 700 : 400 }}>{negozioBreve(r.store_destinazione_nome)}</span> : <span style={{ color: '#9CA3AF' }}>—</span>}</td>
                      <td>{dataBreve(r.data_nomina)}</td>
                      {storico ? (
                        <>
                          <td title={r.utente_ruolo}>{r.utente_ruolo}</td>
                          <td title={r.utente_store}>{r.utente_store}</td>
                        </>
                      ) : (
                        <td>
                          {r.bloccata && !r.sblocco_richiesto && (
                            <button className="btn btn-sm btn-secondary" style={{ fontSize: 10.5, padding: '1px 8px' }}
                              title="Cliccando richiedi lo sblocco ad Admin" onClick={() => chiediSblocco(r)}>🔓 Richiedi sblocco</button>
                          )}
                          {r.sblocco_richiesto && <span style={{ fontSize: 10.5, color: '#92400E' }}>⏳ sblocco richiesto</span>}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      {valuta && (
        <ValutaModal r={valuta.r} fase={valuta.fase} onClose={() => setValuta(null)}
          onSalvato={(riga) => { setValuta(null); setRighe(prev => prev.map(x => (x.id === riga.id ? { ...x, ...riga } : x))) }} />
      )}
    </div>
  )
}
