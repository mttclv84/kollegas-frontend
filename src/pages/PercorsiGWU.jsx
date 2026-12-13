import { useEffect, useMemo, useState } from 'react'
import './PercorsiGWU.css'
import { Navigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import api from '../api/client'
import { NomeGWU, Provenienza, RuoloGWU } from '../components/gwu/NomeGWU'
import { useAuth } from '../context/AuthContext'
import SchedaPercorso from '../components/gwu/SchedaPercorso'
import CrescitaProfilo from '../components/gwu/CrescitaProfilo'
import TabellaDestinazioni from '../components/gwu/TabellaDestinazioni'
import FullListGWU from '../components/gwu/FullListGWU'
import { origineBreve } from '../utils/regioni'
import { ESITI, FASI, dataIt, etichetta, negozioBreve, preferenzaTesto, scaricaExcel, svuotaCacheGwu, useAccessoGwu, destinazioneInGrassetto } from '../utils/gwu'

const stileTab = (attiva) => ({
  padding: '7px 14px', borderRadius: 8, border: '1px solid', fontSize: 13, fontWeight: 600, cursor: 'pointer',
  borderColor: attiva ? '#1F3864' : '#E5E7EB', background: attiva ? '#1F3864' : '#fff', color: attiva ? '#fff' : '#374151',
})

// Versione corta per la tabella compatta (tutto su una riga); il testo intero è nel tooltip.
const FASI_BREVI = { futuro: 'Futuro', ra: 'RA', tm_training: 'TMT', da_decidere: 'Esito?', nominato: 'TM ruolo', uscito: 'Uscito' }
// Freccia per l'Admin: edizione nella fase di valutazione e inserimento dei negozi
// (da 40 giorni prima della nomina fino alla scadenza del trasferimento).
const oggiLocale = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const inValutazione = (r) => {
  const oggi = oggiLocale()
  return !!r.data_richiesta_feedback && !!r.scadenza_trasferimento && r.data_richiesta_feedback <= oggi && oggi < r.scadenza_trasferimento
}
const ESITO_BREVE = { positivo: 'Pos', negativo: 'Neg', dimesso: 'Dim', interruzione: 'Inter perc', pdp: 'No sup pdp', na: '—' }
const PREF_BREVE = { nord: 'Nord', centro_sud: 'CentroSud', nazionale: 'Nazionale' }
// Storico: ha un ruolo diverso da quelli del percorso (cresciuto dopo, da Gestione Account).
const RUOLI_DEL_PERCORSO = ['GWU RA-TM', 'Team Manager', 'Team Visual Manager', 'Retail Assistant', '']
const cresciuto = (r) => r.esito_finale === 'positivo' && !RUOLI_DEL_PERCORSO.includes(r.utente_ruolo || '')
const dataBreve = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '')
const preferenzaBreve = (p) => {
  const t = (PREF_BREVE[p.preferenza_territoriale] || (p.preferenza_note ? 'Altro' : '')) + (p.preferenza_flessibile ? ' (fl)' : '')
  return t.trim()
}

// Un colore pastello per edizione (in ordine di data, così edizioni vicine hanno colori diversi).
const PASTELLI = ['#FDECEC', '#FEF3E2', '#FEFBE0', '#EAF7EC', '#E6F4F6', '#E9F0FC', '#F0EBFB', '#FBEAF4', '#F1F5E8', '#EDEFF2']
const chiaveEdizione = (e) => { const [m, a] = String(e || '').split('.'); return `${a || ''}${(m || '').padStart(2, '0')}` }
function coloriEdizioni(righe) {
  const edizioni = [...new Set(righe.map(r => r.edizione).filter(Boolean))].sort((a, b) => chiaveEdizione(a).localeCompare(chiaveEdizione(b)))
  return Object.fromEntries(edizioni.map((e, i) => [e, PASTELLI[i % PASTELLI.length]]))
}

// Esito scelto direttamente dalla cella (senza aprire la scheda). Un esito negativo riporta
// subito la persona a Retail Assistant: si chiede conferma.
const ESITI_NEGATIVI = ['negativo', 'dimesso', 'interruzione', 'pdp']
function CellaEsito({ r, campo, onAggiornato }) {
  const [salvando, setSalvando] = useState(false)
  if (campo === 'esito_ra' && r.provenienza === 'INT') return <td title="Gli interni non fanno la fase RA">—</td>
  // EST: il TM in training si valuta solo dopo una fase RA positiva.
  if (campo === 'esito_tm_training' && r.provenienza === 'EST' && r.esito_ra !== 'positivo' && !r.esito_tm_training) {
    return <td title="Si valuta solo dopo una fase RA positiva" style={{ color: '#D1D5DB' }}>—</td>
  }
  const cambia = async (valore) => {
    if (ESITI_NEGATIVI.includes(valore) && r.utente &&
        !window.confirm(`${r.cognome} ${r.nome}: con l'esito "${etichetta(ESITI, valore)}" tornerà Retail Assistant dal 1° del mese successivo (downgrade automatico). Confermi?`)) return
    setSalvando(true)
    try {
      const { data } = await api.patch(`/gwu/percorsi/${r.id}/`, { [campo]: valore })
      onAggiornato(data)
      svuotaCacheGwu()
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Esito non salvato.')
    } finally { setSalvando(false) }
  }
  return (
    <td onClick={e => e.stopPropagation()} title={etichetta(ESITI, r[campo]) || "Scegli l'esito"}>
      <select className={`cella-esito esito-${r[campo] || 'vuoto'}`} value={r[campo] || ''} disabled={salvando}
        onChange={e => cambia(e.target.value)}>
        <option value="">—</option>
        {ESITI.filter(([v]) => v !== 'na').map(([v]) => <option key={v} value={v}>{ESITO_BREVE[v]}</option>)}
      </select>
    </td>
  )
}

function Fase({ p, breve }) {
  const [testo, classe] = FASI[p.fase] || ['', 'badge-neutral']
  // Mese dentro la fase: RA 1-3, TMT 1-3.
  const mese = p.mese_percorso ? ` ${p.mese_percorso}` : ''
  return (
    <span className={`badge ${classe}`} title={`${testo}${p.mese_percorso ? ` · ${p.mese_percorso}° mese della fase` : ''}`}
      style={{ whiteSpace: 'nowrap', ...(breve ? { fontSize: 10, padding: '1px 5px' } : {}) }}>
      {breve ? FASI_BREVI[p.fase] : testo}{mese}
    </span>
  )
}

// Elenco: chi ha iniziato da meno di 12 mesi. Storico: dal 13° mese dall'inizio, qualunque sia l'esito.
function Elenco({ negozi, puoEliminare, storico = false }) {
  const [righe, setRighe] = useState(null)
  const [q, setQ] = useState('')
  const [fase, setFase] = useState('')
  const [nomina, setNomina] = useState('')     // mese della nomina, "AAAA-MM"
  const [edizione, setEdizione] = useState('')
  const [negozio, setNegozio] = useState('')   // negozio di partenza
  const [scheda, setScheda] = useState(undefined) // undefined: chiusa, null: nuovo
  const [crescita, setCrescita] = useState(null)  // Storico: popup in sola lettura

  const carica = () => api.get('/gwu/percorsi/').then(({ data }) => setRighe(data)).catch(() => setRighe([]))
  useEffect(() => { carica() }, [])

  const colori = useMemo(() => coloriEdizioni(righe || []), [righe])
  // Valori dei filtri: solo quelli presenti nell'elenco.
  const mesiNomina = useMemo(() => [...new Set((righe || []).map(r => (r.data_nomina || '').slice(0, 7)).filter(Boolean))].sort().reverse(), [righe])
  const edizioni = useMemo(() => [...new Set((righe || []).map(r => r.edizione).filter(e => e && e !== '-'))]
    .sort((a, b) => chiaveEdizione(b).localeCompare(chiaveEdizione(a))), [righe])
  const negoziPartenza = useMemo(() => {
    const visti = new Map()
    ;(righe || []).forEach(r => { if (r.store_partenza) visti.set(r.store_partenza, [r.store_partenza_codice, r.store_partenza_nome]) })
    return [...visti.entries()].sort((a, b) => String(a[1][0]).localeCompare(String(b[1][0])))
  }, [righe])
  const filtrate = useMemo(() => (righe || []).filter(r => {
    if (nomina && (r.data_nomina || '').slice(0, 7) !== nomina) return false
    if (edizione && r.edizione !== edizione) return false
    if (negozio && String(r.store_partenza) !== negozio) return false
    if (!!r.in_storico !== storico) return false
    if (fase && r.fase !== fase) return false
    const testo = q.trim().toLowerCase()
    return !testo || `${r.cognome} ${r.nome} ${r.edizione} ${r.store_partenza_nome}`.toLowerCase().includes(testo)
  }), [righe, q, fase, nomina, edizione, negozio])

  const salvato = () => { setScheda(undefined); svuotaCacheGwu(); carica() }
  const aggiorna = (riga) => setRighe(prev => prev.map(x => (x.id === riga.id ? riga : x)))

  if (righe === null) return <div className="loading-center"><div className="spinner" /></div>

  return (
    <div>
      <div className="filtri-gwu">
        <input style={{ width: 200 }} placeholder="Cerca nome, edizione, negozio…" value={q} onChange={e => setQ(e.target.value)} />
        <select value={edizione} onChange={e => setEdizione(e.target.value)}>
          <option value="">Tutte le edizioni</option>
          {edizioni.map(e => <option key={e} value={e}>Ed. {e}</option>)}
        </select>
        <select value={negozio} onChange={e => setNegozio(e.target.value)}>
          <option value="">Tutti i negozi</option>
          {negoziPartenza.map(([id, [, nome]]) => <option key={id} value={String(id)}>{nome}</option>)}
        </select>
        <select value={nomina} onChange={e => setNomina(e.target.value)}>
          <option value="">Tutte le nomine</option>
          {mesiNomina.map(m => <option key={m} value={m}>Nomina {m.slice(5, 7)}/{m.slice(0, 4)}</option>)}
        </select>
        <select value={fase} onChange={e => setFase(e.target.value)}>
          <option value="">Tutte le fasi</option>
          {Object.entries(FASI).filter(([k]) => !storico || ['nominato', 'uscito', 'da_decidere'].includes(k))
            .map(([k, [t]]) => <option key={k} value={k}>{t}</option>)}
        </select>
        <span style={{ fontSize: 11.5, color: '#6B7280' }}>{filtrate.length} persone</span>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary" onClick={() => scaricaExcel('/gwu/percorsi/excel/', 'Percorsi_GWU_RA-TM.xlsx').catch(() => toast.error('Export non riuscito.'))}>⬇ Excel completo</button>
          {!storico && <button className="btn btn-primary" onClick={() => setScheda(null)}>+ Nuovo percorso</button>}
        </div>
      </div>
      <div className="table-wrapper">
        <table className="tabella-gwu">
          <thead>
            <tr>
              <th>Persona</th><th>FY</th><th>Ed.</th><th title="Ruolo · INT/EST">Ruolo</th><th>Partenza</th>{!storico && <th>Origine</th>}<th>Start</th>
              <th>Fase</th><th title="Esito fase RA (solo EST)">RA</th><th title="Esito TM in training">TMT</th><th>Nomina</th>
              <th>Preferenza</th><th>Destin.</th><th title="Profilo Kollegas">Prof.</th>
              {storico && <><th title="Ruolo di oggi del profilo Kollegas">Ruolo oggi</th><th title="Negozio di oggi">Negozio oggi</th></>}
            </tr>
          </thead>
          <tbody>
            {filtrate.map(r => (
              <tr key={r.id} onClick={() => (storico ? setCrescita(r) : setScheda(r))}
                style={{ cursor: 'pointer', background: colori[r.edizione] || '#fff' }}>
                <NomeGWU r={r} avvisoDisattivato={storico} />
                <td>{r.fy}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {!storico && inValutazione(r) && (
                    <span title={`Edizione in valutazione e inserimento negozi: dal ${dataBreve(r.data_richiesta_feedback)} al ${dataBreve(r.scadenza_trasferimento)}`}
                      style={{ color: '#DC2626', fontWeight: 900, marginRight: 3 }}>➤</span>
                  )}
                  {r.edizione}
                </td>
                <td><RuoloGWU v={r.ruolo_target} /> · <Provenienza v={r.provenienza} /></td>
                <td title={r.store_partenza_nome}>{negozioBreve(r.store_partenza_nome)}</td>
                {!storico && (() => { const o = origineBreve(r.citta_origine); return <td title={o.titolo}>{o.testo}</td> })()}
                <td>{dataBreve(r.data_start)}</td>
                <td><Fase p={r} breve /></td>
                {storico ? (
                  // Storico: sola consultazione, gli esiti si leggono e basta (il clic apre la crescita del profilo).
                  <>
                    <td title={etichetta(ESITI, r.esito_ra)}>{r.provenienza === 'INT' ? '—' : ESITO_BREVE[r.esito_ra] || ''}</td>
                    <td title={etichetta(ESITI, r.esito_tm_training)}>{ESITO_BREVE[r.esito_tm_training] || ''}</td>
                  </>
                ) : (
                  <>
                    <CellaEsito r={r} campo="esito_ra" onAggiornato={aggiorna} />
                    <CellaEsito r={r} campo="esito_tm_training" onAggiornato={aggiorna} />
                  </>
                )}
                <td>{dataBreve(r.data_nomina)}</td>
                <td title={preferenzaTesto(r)}>{preferenzaBreve(r)}</td>
                <td title={r.store_destinazione_nome} style={{ fontWeight: destinazioneInGrassetto(r) ? 700 : 400 }}>{negozioBreve(r.store_destinazione_nome)}</td>
                <td title={r.utente ? (r.utente_attivo ? 'Profilo attivo' : 'Profilo disattivato') : 'Solo storico, senza profilo'}
                  style={{ textAlign: 'center', color: r.utente ? (r.utente_attivo ? '#059669' : '#9CA3AF') : '#D1D5DB' }}>
                  {r.utente ? (r.utente_attivo ? '●' : '○') : '–'}
                </td>
                {storico && (
                  <>
                    <td title={r.utente_ruolo}>
                      {r.utente_ruolo}{cresciuto(r) && <span title="Cresciuto dopo il percorso" style={{ color: '#059669', fontWeight: 800, marginLeft: 3 }}>↑</span>}
                    </td>
                    <td title={r.utente_store}>{negozioBreve(r.utente_store)}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {scheda !== undefined && (
        <SchedaPercorso percorso={scheda} negozi={negozi} puoEliminare={puoEliminare}
          onClose={() => setScheda(undefined)} onSalvato={salvato} />
      )}
      {crescita && <CrescitaProfilo percorso={crescita} onClose={() => setCrescita(null)} />}
    </div>
  )
}

function RichiestaEsiti({ negozi }) {
  const [righe, setRighe] = useState(null)
  const [scheda, setScheda] = useState(undefined)
  const carica = () => api.get('/gwu/feedback/').then(({ data }) => setRighe(data)).catch(() => setRighe([]))
  useEffect(() => { carica() }, [])

  const scarica = async () => {
    try {
      await scaricaExcel('/gwu/feedback/excel/', `Richiesta_esiti_GWU_${new Date().toISOString().slice(0, 10)}.xlsx`)
      carica()
    } catch { toast.error('Export non riuscito.') }
  }

  if (righe === null) return <div className="loading-center"><div className="spinner" /></div>
  return (
    <div>
      <p style={{ color: '#4B5563', fontSize: 13, margin: '0 0 10px' }}>
        Persone a 40 giorni (o meno) dalla nomina a TM di ruolo, senza esito. Scarica l'Excel da girare ai negozi;
        quando arrivano le risposte apri la persona e inserisci l'esito. I positivi passano nelle Destinazioni.
      </p>
      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <button className="btn btn-primary" onClick={scarica} disabled={!righe.length}>⬇ Excel per i negozi ({righe.length})</button>
        <span style={{ fontSize: 12, color: '#6B7280', alignSelf: 'center' }}>
          I P&C BP valutano le persone dei loro negozi da Area Riservata → Valutazioni GWU (pulsante VALUTA, dai 40 giorni).
        </span>
      </div>
      {!righe.length ? <p style={{ color: '#6B7280' }}>Nessuna persona da chiedere al momento.</p> : (
        <div className="table-wrapper">
          <table className="tabella-gwu">
            <thead><tr><th>Persona</th><th>Store</th><th>INT/EST</th><th>Edizione</th><th>Fase</th><th>Nomina</th><th>Richiesta inviata</th></tr></thead>
            <tbody>
              {righe.map(r => (
                <tr key={r.id} onClick={() => setScheda(r)} style={{ cursor: 'pointer' }}>
                  <NomeGWU r={r} />
                  <td title={r.store_partenza_nome}>{negozioBreve(r.store_partenza_nome)}</td>
                  <td><Provenienza v={r.provenienza} /></td>
                  <td>{r.edizione}</td>
                  <td><Fase p={r} breve /></td>
                  <td>{dataBreve(r.data_nomina)}</td>
                  <td>{r.feedback_richiesto_il ? dataBreve(r.feedback_richiesto_il) : <span style={{ color: '#B45309' }}>non ancora</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {scheda !== undefined && (
        <SchedaPercorso percorso={scheda} negozi={negozi} onClose={() => setScheda(undefined)}
          onSalvato={() => { setScheda(undefined); svuotaCacheGwu(); carica() }} />
      )}
    </div>
  )
}

// Richieste degli Area Manager di sbloccare un'edizione già salvata e bloccata: le decide l'Admin.
function Sblocchi({ admin, onCambio }) {
  const [righe, setRighe] = useState(null)
  const carica = () => api.get('/gwu/sblocchi/').then(({ data }) => setRighe(data)).catch(() => setRighe([]))
  useEffect(() => { carica() }, [])
  const decidi = async (r, approva) => {
    try {
      await api.post(`/gwu/sblocchi/${r.id}/`, { approva })
      toast.success(approva ? `Edizione ${r.edizione} ${r.provenienza} sbloccata.` : 'Sblocco rifiutato: resta bloccata.')
      carica()
      onCambio()
    } catch (e) { toast.error(e.response?.data?.detail || 'Operazione non riuscita.') }
  }
  if (righe === null) return <div className="loading-center"><div className="spinner" /></div>
  if (!righe.length) return <p style={{ color: '#6B7280' }}>Nessuna richiesta di sblocco in attesa.</p>
  return (
    <div className="table-wrapper">
      <table className="tabella-gwu">
        <thead><tr><th>Edizione</th><th>Nomina</th><th>Bloccata da</th><th>Richiesta da</th><th>Il</th><th>Motivo</th><th></th></tr></thead>
        <tbody>
          {righe.map(r => (
            <tr key={r.id}>
              <td style={{ fontWeight: 700 }}>{r.edizione} · <Provenienza v={r.provenienza} /></td>
              <td>{dataBreve(r.data_nomina)}</td>
              <td>{r.bloccato_da}</td>
              <td>{r.richiesta_da}</td>
              <td>{dataBreve(r.richiesta_il)}</td>
              <td style={{ whiteSpace: 'normal', minWidth: 200 }}>{r.motivo || '—'}</td>
              <td>{admin ? (
                <span style={{ display: 'flex', gap: 6 }}>
                  <button className="btn btn-sm btn-primary" onClick={() => decidi(r, true)}>✓ Autorizza</button>
                  <button className="btn btn-sm btn-secondary" onClick={() => decidi(r, false)}>✕ Rifiuta</button>
                </span>
              ) : <span style={{ color: '#9CA3AF' }}>la decide l'Admin</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Richieste di reset del PIN dell'Area Riservata (solo Admin)
function RichiesteResetPin() {
  const [righe, setRighe] = useState([])
  const carica = () => api.get('/gwu/pin/richieste/').then(({ data }) => setRighe(data)).catch(() => {})
  useEffect(() => { carica() }, [])
  const gestisci = async (r, azione) => {
    if (azione === 'azzera' && !window.confirm(`Azzerare il PIN di ${r.nome}? Al prossimo ingresso nell'Area Riservata ne creerà uno nuovo.`)) return
    try { const { data } = await api.post(`/gwu/pin/richieste/${r.id}/`, { azione }); toast.success(data.detail); carica() }
    catch (e) { toast.error(e.response?.data?.detail || 'Operazione non riuscita.') }
  }
  return (
    <div className="card" style={{ padding: 14, marginBottom: 14 }}>
      <h3 style={{ margin: '0 0 4px', fontSize: 14 }}>🔢 Richieste di reset PIN</h3>
      <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 8 }}>Chi ha dimenticato il PIN dell'Area Riservata. Puoi azzerare il PIN di chiunque anche da Gestione Account (🔢).</div>
      {righe.length === 0 ? <div style={{ fontSize: 12.5, color: '#9CA3AF' }}>Nessuna richiesta in attesa.</div> : (
        <table style={{ fontSize: 12.5 }}><tbody>{righe.map(r => (
          <tr key={r.id}>
            <td><b>{r.nome}</b> <span style={{ color: '#6B7280' }}>· {r.livello} · {r.email}</span></td>
            <td style={{ color: '#6B7280' }}>{new Date(r.creata_il).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}</td>
            <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
              <button className="btn btn-primary btn-sm" onClick={() => gestisci(r, 'azzera')}>Azzera PIN</button>{' '}
              <button className="btn btn-ghost btn-sm" onClick={() => gestisci(r, 'rifiuta')}>✕ Rifiuta</button>
            </td>
          </tr>))}</tbody></table>
      )}
    </div>
  )
}

function Accessi() {
  const [dati, setDati] = useState({ abilitati: [], risultati: [] })
  const [q, setQ] = useState('')
  const [link, setLink] = useState('')

  const carica = (testo = q) => api.get('/gwu/accessi/', { params: { q: testo } }).then(({ data }) => setDati(data))
  useEffect(() => {
    carica('')
    api.get('/gwu/configurazione/').then(({ data }) => setLink(data.link_sharepoint || ''))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const t = setTimeout(() => carica(q), 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const cambia = async (u, attivo) => {
    try {
      await api.post(`/gwu/accessi/${u.id}/`, { attivo })
      toast.success(attivo ? `Sezione sbloccata per ${u.nome_completo}.` : `Sezione bloccata per ${u.nome_completo}.`)
      carica()
    } catch (e) { toast.error(e.response?.data?.detail || 'Operazione non riuscita.') }
  }

  const salvaLink = async () => {
    try {
      await api.patch('/gwu/configurazione/', { link_sharepoint: link })
      svuotaCacheGwu()
      toast.success('Link SharePoint salvato.')
    } catch (e) { toast.error(e.response?.data?.detail || 'Link non valido.') }
  }

  const riga = (u, azione) => (
    <tr key={u.id}>
      <td className="tg-nome">{u.nome_completo}</td><td>{u.email}</td><td>{u.livello_accesso}</td><td>{u.store_nome}</td>
      <td>{azione}</td>
    </tr>
  )

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="card"><div className="card-body">
        <h3 style={{ margin: '0 0 6px', fontSize: 15 }}>Chi vede la sezione</h3>
        <p style={{ fontSize: 12.5, color: '#6B7280', margin: '0 0 8px' }}>L'Admin la vede sempre. Le persone abilitate vedono tutto e possono modificare. Gli Area Manager vedono solo la pagina Destinazioni GWU.</p>
        {!dati.abilitati.length ? <p style={{ color: '#6B7280', fontSize: 13 }}>Nessuno abilitato oltre all'Admin.</p> : (
          <div className="table-wrapper"><table className="tabella-gwu">
            <thead><tr><th>Persona</th><th>Email</th><th>Livello</th><th>Negozio</th><th></th></tr></thead>
            <tbody>{dati.abilitati.map(u => riga(u, <button className="btn btn-sm btn-secondary" onClick={() => cambia(u, false)}>🔒 Blocca</button>))}</tbody>
          </table></div>
        )}
        <div style={{ marginTop: 12 }}>
          <input className="form-control" style={{ maxWidth: 320 }} placeholder="Cerca un profilo da abilitare…" value={q} onChange={e => setQ(e.target.value)} />
          {dati.risultati.length > 0 && (
            <div className="table-wrapper" style={{ marginTop: 8 }}><table className="tabella-gwu">
              <tbody>{dati.risultati.map(u => riga(u, <button className="btn btn-sm btn-primary" onClick={() => cambia(u, true)}>🔓 Sblocca</button>))}</tbody>
            </table></div>
          )}
        </div>
      </div></div>
      <div className="card"><div className="card-body">
        <h3 style={{ margin: '0 0 6px', fontSize: 15 }}>Cartella SharePoint (motivi di uscita)</h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="form-control" placeholder="https://…sharepoint.com/…" value={link} onChange={e => setLink(e.target.value)} />
          <button className="btn btn-primary" onClick={salvaLink}>Salva</button>
        </div>
      </div></div>
    </div>
  )
}

export default function PercorsiGWU({ fullList = false }) {
  const [aggiorna, setAggiorna] = useState(0)
  const accesso = useAccessoGwu(aggiorna)
  const { user } = useAuth()
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get('tab') || 'elenco')
  const [negozi, setNegozi] = useState([])

  useEffect(() => {
    if (accesso?.sezione) api.get('/stores/').then(({ data }) => setNegozi(data.results || data))
  }, [accesso?.sezione])

  if (accesso === null) return <div className="loading-center"><div className="spinner" /></div>
  // Full list: anche Area Manager e HO, in sola consultazione.
  if (fullList ? !accesso.full_list : !accesso.sezione) return <Navigate to={accesso.destinazioni ? '/gwu/destinazioni' : '/'} replace />

  const admin = user?.livello_accesso === 'admin'
  const inAttesa = accesso.sblocchi_in_attesa || 0
  const schede = [['elenco', '👥 Elenco'], ['esiti', '📨 Richiesta esiti'], ['destinazioni', '📍 Destinazioni'],
    ['sblocchi', `🔓 Sblocchi${inAttesa ? ` (${inAttesa})` : ''}`], ...(admin ? [['accessi', '🔐 Accessi']] : [])]
  const aggiornaContatori = () => { svuotaCacheGwu(); setAggiorna(n => n + 1) }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <h1 className="page-title" style={{ margin: 0 }}>{fullList ? 'Full list GWU RA-TM' : 'Percorsi GWU RA-TM'}</h1>
        {!fullList && accesso.link_sharepoint && (
          <a className="btn btn-secondary" href={accesso.link_sharepoint} target="_blank" rel="noopener noreferrer">📁 Motivi di uscita (SharePoint)</a>
        )}
      </div>
      {!fullList && <p style={{ fontSize: 12.5, color: '#6B7280', margin: '4px 0 12px' }}>
        INT: 3 mesi di TM in training. EST: 6 mesi (1°–3° fase RA, 4°–6° TM in training). Il mese di start conta per intero;
        nomina il 1° del mese dopo la fine, trasferimento entro il 1° del mese dopo la nomina. <strong style={{ color: '#6B7280' }}>*</strong> = VM. <strong style={{ color: '#DC2626' }}>➤</strong> = edizione in valutazione e inserimento negozi.
      </p>}
      {fullList ? (
        <>
          {/* Legenda dei simboli della Full list. */}
          <p style={{ fontSize: 12.5, color: '#6B7280', margin: '4px 0 12px', display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <span><strong style={{ color: '#6B7280' }}>*</strong> VM</span>
            <span><strong style={{ color: '#059669' }}>↑</strong> cresciuta dopo il percorso</span>
            <span><strong style={{ color: '#fff', background: '#DC2626', padding: '0 4px', borderRadius: 4, fontSize: 10 }}>DIS</strong> profilo disattivato</span>
          </p>
          <FullListGWU excel={!!accesso.excel_full_list} />
        </>
      ) : (
        <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
          {schede.map(([k, t]) => <button key={k} style={stileTab(tab === k)} onClick={() => setTab(k)}>{t}</button>)}
        </div>
      )}
      {!fullList && tab === 'elenco' && <Elenco negozi={negozi} puoEliminare={admin} />}
      {!fullList && tab === 'esiti' && <RichiestaEsiti negozi={negozi} />}
      {!fullList && tab === 'destinazioni' && <TabellaDestinazioni admin={admin} onCambio={aggiornaContatori} />}
      {!fullList && tab === 'sblocchi' && <Sblocchi admin={admin} onCambio={aggiornaContatori} />}
      {!fullList && tab === 'accessi' && admin && <><RichiesteResetPin /><Accessi /></>}
    </div>
  )
}
