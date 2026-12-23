import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { NomeGWU, Provenienza, RuoloGWU } from './NomeGWU'
import CrescitaProfilo from './CrescitaProfilo'
import ValutaModal from './ValutaModal'
import { CellaValuta } from './Valutazione'
import { ESITI, FASI, IN_DEFINIZIONE, destinazioneInDefinizione, etichetta, inValutazione, negozioBreve, preferenzaTesto, scaricaExcel } from '../../utils/gwu'

// Full list GWU: tutte le edizioni, anche quelle in corso. Sola consultazione per Admin, sezione,
// Area Manager e HO. P&C BP e SM (13/12/2026) vedono solo le persone partite dal negozio scelto e,
// dentro la stessa tabella, le valutazioni: il BP valuta (VALUTA) e chiede gli sblocchi, l'SM solo legge.
// I filtri li applica il server, così l'Excel (solo Admin) contiene esattamente quello che si vede.
const FASE_BREVE = { futuro: 'Futuro', ra: 'RA', tm_training: 'TMT', da_decidere: 'Esito?', nominato: 'TM ruolo', uscito: 'Uscito' }
const ESITO_BREVE = { positivo: 'Pos', negativo: 'Neg', dimesso: 'Dim', interruzione: 'Inter perc', pdp: 'No sup pdp', na: '—' }
const RUOLI_DEL_PERCORSO = ['GWU RA-TM', 'Team Manager', 'Team Visual Manager', 'Retail Assistant', '']
const cresciuto = (r) => r.esito_finale === 'positivo' && !RUOLI_DEL_PERCORSO.includes(r.utente_ruolo || '')
const dataBreve = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '')
const chiaveEdizione = (e) => { const [m, a] = String(e || '').split('.'); return `${a || ''}${(m || '').padStart(2, '0')}` }
// Finestre di valutazione aperte (23/12/2026): chi è da valutare sale in alto, in una cornice
// "DA VALUTARE ENTRO" con la scadenza a 14 giorni dall'apertura. È solo un'indicazione: dopo non si blocca nulla.
export const GIORNI_SCADENZA_VALUTAZIONE = 14
const piuGiorni = (iso, giorni) => {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + giorni)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const dataLunga = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('it-IT')
// Quanto resta evidenziata una cornice (23/12/2026): la fase RA 20 giorni dall'apertura; il passaggio a TM di
// ruolo fino alla data di nomina. Poi le persone restano solo nella lista, con la freccetta dell'edizione.
export const GIORNI_CORNICE_RA = 20
// La cornice di una persona, decisa dalle date (non dal tasto VALUTA, che sparisce al blocco dell'edizione):
// { fase, chiave, dal, entro, nomina, valutata }. Il passaggio a TM ha la precedenza. I disattivati non ci entrano.
function cornicePer(v, oggi) {
  if (!v || v.in_storico || !v.utente || v.utente_attivo === false) return null
  const tm = v.provenienza === 'INT' || v.esito_ra === 'positivo'
  if (tm && v.tm_dal && v.tm_dal <= oggi && oggi < v.data_nomina) {
    return { fase: 'tm', chiave: `tm-${v.data_nomina}`, dal: v.tm_dal, nomina: v.data_nomina,
      entro: piuGiorni(v.tm_dal, GIORNI_SCADENZA_VALUTAZIONE), valutata: !!v.esito_tm_training }
  }
  if (v.provenienza === 'EST' && v.ra_dal && v.ra_dal <= oggi && oggi < piuGiorni(v.ra_dal, GIORNI_CORNICE_RA)) {
    return { fase: 'ra', chiave: `ra-${v.ra_dal}`, dal: v.ra_dal,
      entro: piuGiorni(v.ra_dal, GIORNI_SCADENZA_VALUTAZIONE), valutata: !!v.esito_ra }
  }
  return null
}

const PASTELLI = ['#FDECEC', '#FEF3E2', '#FEFBE0', '#EAF7EC', '#E6F4F6', '#E9F0FC', '#F0EBFB', '#FBEAF4', '#F1F5E8', '#EDEFF2']

const VUOTI = {
  stato: '', q: '', fy: '', edizione: '', provenienza: '', ruolo: '', partenza: '', destinazione: '',
  anno_start: '', nomina: '', esito: '', fase: '', profilo: '', cresciuto: '',
}

const parametri = (f) => Object.fromEntries(Object.entries(f).filter(([, v]) => v))

export default function FullListGWU({ excel = false, valutazioni = false }) {
  const [tutti, setTutti] = useState(null)   // tutta la lista: serve per le voci dei filtri
  const [righe, setRighe] = useState(null)
  const [filtri, setFiltri] = useState(VUOTI)
  const [crescita, setCrescita] = useState(null)
  const [stati, setStati] = useState({})     // id percorso -> stato della valutazione (BP e SM)
  const [soloDaValutare, setSoloDaValutare] = useState(false)
  const [valuta, setValuta] = useState(null) // { r, fase }
  const imposta = (k) => (e) => setFiltri(f => ({ ...f, [k]: e.target.value }))

  const caricaValutazioni = () => api.get('/gwu/valutazioni/', { params: { tutte: 1 } })
    .then(({ data }) => setStati(Object.fromEntries(data.map(v => [v.id, v])))).catch(() => setStati({}))
  useEffect(() => { if (valutazioni) caricaValutazioni() }, [valutazioni]) // eslint-disable-line react-hooks/exhaustive-deps

  const chiediSblocco = async (r) => {
    const motivo = window.prompt(`Perché vuoi modificare la valutazione di ${r.cognome} ${r.nome}?`)
    if (motivo === null) return
    try {
      await api.post(`/gwu/valutazioni/${r.id}/sblocco/`, { motivo })
      toast.success("Richiesta di sblocco inviata all'Admin.")
      caricaValutazioni()
    } catch (e) { toast.error(e.response?.data?.detail || 'Richiesta non riuscita.') }
  }

  useEffect(() => { api.get('/gwu/full-list/').then(({ data }) => setTutti(data)).catch(() => setTutti([])) }, [])
  useEffect(() => {
    const t = setTimeout(() => {
      api.get('/gwu/full-list/', { params: parametri(filtri) }).then(({ data }) => setRighe(data)).catch(() => setRighe([]))
    }, filtri.q ? 300 : 0)
    return () => clearTimeout(t)
  }, [filtri])

  const opzioni = useMemo(() => {
    const r = tutti || []
    const unici = (fn) => [...new Set(r.map(fn).filter(Boolean))]
    const negozi = (id, nome) => {
      const m = new Map()
      r.forEach(x => { if (x[id]) m.set(String(x[id]), x[nome]) })
      return [...m.entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1])))
    }
    return {
      fy: unici(x => x.fy).sort().reverse(),
      edizione: unici(x => (x.edizione && x.edizione !== '-' ? x.edizione : '')).sort((a, b) => chiaveEdizione(b).localeCompare(chiaveEdizione(a))),
      anno: unici(x => (x.data_start || '').slice(0, 4)).sort().reverse(),
      nomina: unici(x => (x.data_nomina || '').slice(0, 4)).sort().reverse(),
      partenza: negozi('store_partenza', 'store_partenza_nome'),
      destinazione: negozi('store_destinazione', 'store_destinazione_nome'),
    }
  }, [tutti])

  const daValutare = (r) => !!(stati[r.id] && (stati[r.id].valuta_ra || stati[r.id].valuta_tm))
  const filtrate = (righe || []).filter(r => !soloDaValutare || daValutare(r))
  const oggiIso = new Date().toISOString().slice(0, 10)
  // Cornici delle valutazioni: prima i passaggi a TM di ruolo, poi le fasi RA; chi ci entra esce dalla lista sotto.
  const cornici = useMemo(() => {
    if (!valutazioni) return []
    const gruppi = new Map()
    for (const r of filtrate) {
      const f = cornicePer(stati[r.id] && { ...r, ...stati[r.id] }, oggiIso)
      if (!f) continue
      if (!gruppi.has(f.chiave)) gruppi.set(f.chiave, { ...f, righe: [], valutate: 0, positivi: 0, conDestinazione: 0 })
      const g = gruppi.get(f.chiave)
      g.righe.push(r)
      if (f.valutata) g.valutate += 1
      const v = { ...r, ...stati[r.id] }
      if (f.fase === 'tm' && v.esito_tm_training === 'positivo') {
        g.positivi += 1
        if (v.store_destinazione_nome) g.conDestinazione += 1
      }
    }
    // Ordine (23/12/2026): prima i passaggi a TM ancora da valutare, poi quelli in attesa delle destinazioni,
    // poi quelli con le destinazioni arrivate; in fondo le fasi RA. A parità, per data di apertura.
    const stato = (g) => {
      if (g.fase !== 'tm') return 3
      if (g.valutate < g.righe.length) return 0
      return g.conDestinazione < g.positivi ? 1 : 2
    }
    return [...gruppi.values()].sort((a, b) => stato(a) - stato(b) || a.dal.localeCompare(b.dal))
  }, [valutazioni, filtrate, stati, oggiIso])
  const inCornice = new Set(cornici.flatMap(c => c.righe.map(r => r.id)))
  const visibili = filtrate.filter(r => !inCornice.has(r.id))
  const colori = useMemo(() => Object.fromEntries(opzioni.edizione.slice().reverse().map((e, i) => [e, PASTELLI[i % PASTELLI.length]])), [opzioni])
  const attivi = Object.values(filtri).filter(Boolean).length

  const scarica = () => {
    const qs = new URLSearchParams(parametri(filtri)).toString()
    scaricaExcel(`/gwu/full-list/excel/${qs ? `?${qs}` : ''}`, `Full_list_GWU_RA-TM_${new Date().toISOString().slice(0, 10)}.xlsx`)
      .catch(() => toast.error('Export non riuscito.'))
  }

  // La tabella delle persone: la usano le cornici "DA VALUTARE ENTRO" e la lista completa.
  const tabella = (lista) => (
        <div className="table-wrapper">
          <table className="tabella-gwu">
            <thead>
              <tr>
                <th>Persona</th><th>FY</th><th>Ed.</th><th title="Ruolo · INT/EST">Ruolo</th><th>Partenza</th><th>Start</th>
                <th>Fase</th><th title="Esito fase RA (solo EST)">RA</th><th title="Esito TM in training">TMT</th><th>Nomina</th>
                <th>Destin.</th><th title="Profilo Kollegas">Prof.</th>
                <th title="Ruolo di oggi del profilo Kollegas">Ruolo oggi</th><th title="Negozio di oggi">Negozio oggi</th>
                {valutazioni && <th></th>}
              </tr>
            </thead>
            <tbody>
              {lista.map(riga => {
                const v = stati[riga.id]
                const r = v ? { ...riga, ...v } : riga   // con le valutazioni: commenti, VALUTA, blocchi
                const inCorso = v && !v.in_storico
                return (
                <tr key={r.id} onClick={() => setCrescita(riga)} style={{ cursor: 'pointer', background: colori[r.edizione] || '#fff' }}
                  title={preferenzaTesto(r) ? `Preferenza: ${preferenzaTesto(r)}` : undefined}>
                  <NomeGWU r={r} avvisoDisattivato />
                  <td>{r.fy}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {inValutazione(r) && (
                      <span title={`Edizione in valutazione e inserimento negozi: dal ${dataBreve(r.data_richiesta_feedback)} al ${dataBreve(r.scadenza_trasferimento)}`}
                        style={{ color: '#DC2626', fontWeight: 900, marginRight: 3 }}>➤</span>
                    )}
                    {r.edizione}
                  </td>
                  <td><RuoloGWU v={r.ruolo_target} /> · <Provenienza v={r.provenienza} /></td>
                  <td title={r.store_partenza_nome}>{negozioBreve(r.store_partenza_nome)}</td>
                  <td>{dataBreve(r.data_start)}</td>
                  <td><span className={`badge ${(FASI[r.fase] || [])[1] || 'badge-neutral'}`} style={{ fontSize: 10, padding: '1px 5px', whiteSpace: 'nowrap' }}
                    title={(FASI[r.fase] || [''])[0]}>{FASE_BREVE[r.fase] || ''}{r.mese_percorso ? ` ${r.mese_percorso}` : ''}</span></td>
                  {inCorso ? (
                    <>
                      <CellaValuta r={r} fase="ra" onValuta={(x, f) => setValuta({ r: x, fase: f })} />
                      <CellaValuta r={r} fase="tm" onValuta={(x, f) => setValuta({ r: x, fase: f })} />
                    </>
                  ) : (
                    <>
                      <td title={etichetta(ESITI, r.esito_ra)}>{r.provenienza === 'INT' ? '—' : ESITO_BREVE[r.esito_ra] || ''}</td>
                      <td title={etichetta(ESITI, r.esito_tm_training)}>{ESITO_BREVE[r.esito_tm_training] || ''}</td>
                    </>
                  )}
                  <td>{dataBreve(r.data_nomina)}</td>
                  {destinazioneInDefinizione(r)
                    ? <td style={{ color: '#9CA3AF', fontStyle: 'italic', fontWeight: 400 }}>{IN_DEFINIZIONE}</td>
                    : <td title={r.store_destinazione_nome}>
                        {/* Destinazione nuova (23/12/2026): in grassetto ed evidenziata fino alla data del trasferimento. */}
                        {r.store_destinazione_nome && r.scadenza_trasferimento && oggiIso < r.scadenza_trasferimento
                          ? <span title={`Nuova destinazione: trasferimento il ${dataBreve(r.scadenza_trasferimento)}`}
                              style={{ fontWeight: 800, color: '#14532D', background: '#BBF7D0', borderRadius: 4, padding: '1px 5px' }}>
                              {negozioBreve(r.store_destinazione_nome)}
                            </span>
                          : negozioBreve(r.store_destinazione_nome)}
                      </td>}
                  <td title={r.utente ? (r.utente_attivo ? 'Profilo attivo' : 'Profilo disattivato') : 'Solo storico, senza profilo'}
                    style={{ textAlign: 'center', color: r.utente ? (r.utente_attivo ? '#059669' : '#9CA3AF') : '#D1D5DB' }}>
                    {r.utente ? (r.utente_attivo ? '●' : '○') : '–'}
                  </td>
                  <td title={r.utente_ruolo}>
                    {r.utente_ruolo}{cresciuto(r) && <span title="Cresciuto dopo il percorso" style={{ color: '#059669', fontWeight: 800, marginLeft: 3 }}>↑</span>}
                  </td>
                  <td title={r.utente_store}>{negozioBreve(r.utente_store)}</td>
                  {valutazioni && (
                    <td onClick={e => e.stopPropagation()} style={{ whiteSpace: 'nowrap' }} data-sl-consentito="1">
                      {inCorso && r.bloccata && !r.sblocco_richiesto && (
                        <button className="btn btn-sm btn-secondary" style={{ fontSize: 10.5, padding: '1px 8px' }}
                          title="Cliccando richiedi lo sblocco ad Admin" onClick={() => chiediSblocco(r)}>🔓 Richiedi sblocco</button>
                      )}
                      {inCorso && r.sblocco_richiesto && <span style={{ fontSize: 10.5, color: '#92400E' }}>⏳ sblocco richiesto</span>}
                    </td>
                  )}
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
  )

  if (tutti === null) return <div className="loading-center"><div className="spinner" /></div>

  return (
    <div>
      <div className="filtri-gwu">
        <input style={{ width: 210 }} placeholder="Cerca nome, edizione, negozio…" value={filtri.q} onChange={imposta('q')} />
        <select value={filtri.stato} onChange={imposta('stato')}>
          <option value="">In corso e storico</option><option value="in_corso">Solo in corso (primi 12 mesi)</option>
          <option value="storico">Solo storico (dal 13° mese)</option>
        </select>
        <select value={filtri.fy} onChange={imposta('fy')}>
          <option value="">Tutti gli FY</option>{opzioni.fy.map(v => <option key={v} value={v}>FY {v}</option>)}
        </select>
        <select value={filtri.edizione} onChange={imposta('edizione')}>
          <option value="">Tutte le edizioni</option>{opzioni.edizione.map(v => <option key={v} value={v}>Ed. {v}</option>)}
        </select>
        <select value={filtri.anno_start} onChange={imposta('anno_start')}>
          <option value="">Start: tutti gli anni</option>{opzioni.anno.map(v => <option key={v} value={v}>Start {v}</option>)}
        </select>
        <select value={filtri.nomina} onChange={imposta('nomina')}>
          <option value="">Nomina: tutti gli anni</option>{opzioni.nomina.map(v => <option key={v} value={v}>Nomina {v}</option>)}
        </select>
        <select value={filtri.provenienza} onChange={imposta('provenienza')}>
          <option value="">INT ed EST</option><option value="INT">Solo INT</option><option value="EST">Solo EST</option>
        </select>
        <select value={filtri.ruolo} onChange={imposta('ruolo')}>
          <option value="">TM e VM</option><option value="TM">Solo TM</option><option value="VM">Solo VM</option>
        </select>
        <select value={filtri.partenza} onChange={imposta('partenza')}>
          <option value="">Tutti i negozi di partenza</option>{opzioni.partenza.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
        </select>
        <select value={filtri.destinazione} onChange={imposta('destinazione')}>
          <option value="">Tutte le destinazioni</option>{opzioni.destinazione.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
        </select>
        <select value={filtri.esito} onChange={imposta('esito')}>
          <option value="">Tutti gli esiti</option>
          {ESITI.filter(([v]) => v !== 'na').map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          <option value="in_attesa">Senza esito</option>
        </select>
        <select value={filtri.fase} onChange={imposta('fase')}>
          <option value="">Tutte le fasi</option>
          {Object.entries(FASI).map(([k, [t]]) => <option key={k} value={k}>{t}</option>)}
        </select>
        <select value={filtri.profilo} onChange={imposta('profilo')}>
          <option value="">Tutti i profili</option><option value="attivo">Profilo attivo</option>
          <option value="disattivato">Profilo disattivato</option><option value="senza">Senza profilo</option>
        </select>
        <label style={{ fontSize: 11.5, color: '#374151', display: 'flex', alignItems: 'center', gap: 4 }}>
          <input type="checkbox" style={{ height: 'auto' }} checked={!!filtri.cresciuto}
            onChange={e => setFiltri(f => ({ ...f, cresciuto: e.target.checked ? '1' : '' }))} />
          Solo cresciuti <span style={{ color: '#059669', fontWeight: 800 }}>↑</span>
        </label>
        {valutazioni && (
          <label style={{ fontSize: 11.5, color: '#374151', display: 'flex', alignItems: 'center', gap: 4 }}>
            <input type="checkbox" style={{ height: 'auto' }} checked={soloDaValutare} onChange={e => setSoloDaValutare(e.target.checked)} />
            Solo da valutare
          </label>
        )}
        {attivi > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setFiltri(VUOTI)}>✕ Azzera filtri</button>}
        <span style={{ fontSize: 11.5, color: '#6B7280' }}>{righe === null ? '…' : `${filtrate.length} persone`}</span>
        {excel && (
          <div style={{ marginLeft: 'auto' }}>
            <button className="btn btn-secondary" onClick={scarica} disabled={!righe?.length}
              title="Scarica in Excel le persone filtrate">⬇ Excel{attivi ? ' (filtrato)' : ''}</button>
          </div>
        )}
      </div>
      {valutazioni && (
        <p style={{ fontSize: 12, color: '#6B7280', margin: '0 0 8px' }}>
          Le persone partite dal negozio scelto in alto. <strong>valuta</strong> si attiva 40 giorni prima della fine della fase RA
          (solo EST) e del TM in training; si può cambiare finché gli Area Manager non bloccano l'edizione (🔒). 💬 = commenti (passa il mouse).
        </p>
      )}
      {righe !== null && cornici.map(c => {
        const completata = c.valutate === c.righe.length
        // Destinazioni arrivate: ogni positivo ha il suo store di destinazione.
        const destinazioniArrivate = c.fase === 'tm' && completata && c.conDestinazione === c.positivi
        const scaduta = !completata && oggiIso > c.entro
        const colore = completata ? '#15803D' : scaduta ? '#B91C1C' : '#B45309'
        const sfondo = completata ? '#F0FDF4' : scaduta ? '#FEF2F2' : '#FFFBEB'
        return (
          <div key={c.chiave} style={{ border: `2px solid ${colore}`, borderRadius: 10, padding: '8px 10px 4px', margin: '4px 0 18px', background: sfondo }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
              <strong style={{ color: colore, fontSize: 15, letterSpacing: '.03em' }}>
                {c.fase === 'tm' ? 'PASSAGGIO A TM DI RUOLO' : 'VALUTAZIONE FASE RA'}
              </strong>
              {c.fase === 'tm' && <span style={{ fontSize: 12, color: '#374151' }}>nomina il {dataLunga(c.nomina)}</span>}
              {completata ? (
                <>
                  <span style={{ fontSize: 12, fontWeight: 800, color: '#15803D' }}>✓ VALUTAZIONE COMPLETATA</span>
                  {c.fase === 'tm' && !destinazioniArrivate && <span style={{ fontSize: 12, fontWeight: 700, color: '#1F3864' }}>IN ATTESA DELLE DESTINAZIONI</span>}
                </>
              ) : (
                <span style={{ fontSize: 11.5, fontWeight: 700, color: colore }}>Da valutare entro il {dataLunga(c.entro)}</span>
              )}
              <span style={{ fontSize: 11.5, color: '#6B7280' }}>
                aperta dal {dataLunga(c.dal)} · {c.valutate} di {c.righe.length} valutat{c.righe.length === 1 ? 'a' : 'e'}
                {scaduta && ' · termine indicativo superato: si può ancora valutare'}
              </span>
            </div>
            {tabella(c.righe)}
          </div>
        )
      })}
      {righe === null ? <div className="loading-center"><div className="spinner" /></div> : (
        <>
        {cornici.length > 0 && <div style={{ fontSize: 12.5, fontWeight: 700, color: '#374151', margin: '0 0 6px' }}>Tutte le altre persone</div>}
        {tabella(visibili)}
        </>
      )}
      {crescita && <CrescitaProfilo percorso={crescita} onClose={() => setCrescita(null)} />}
      {valuta && (
        <ValutaModal r={valuta.r} fase={valuta.fase} onClose={() => setValuta(null)}
          onSalvato={(riga) => { setValuta(null); setStati(prev => ({ ...prev, [riga.id]: { ...prev[riga.id], ...riga } })); caricaValutazioni() }} />
      )}
    </div>
  )
}
