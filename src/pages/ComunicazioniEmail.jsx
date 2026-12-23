import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../api/client'
import ModelliStatici from '../components/posta/ModelliStatici'

// Comunicazioni email (solo Admin): si scrive, si scelgono i destinatari, si prova su sé stessi
// e si invia a mano. Nessuna automazione. Ogni persona riceve la sua email (nessuno vede gli altri).

const stileTab = (attiva) => ({
  padding: '7px 14px', borderRadius: 8, border: '1px solid', fontSize: 13, fontWeight: 600, cursor: 'pointer',
  borderColor: attiva ? '#1F3864' : '#E5E7EB', background: attiva ? '#1F3864' : '#fff', color: attiva ? '#fff' : '#374151',
})
const chip = { display: 'inline-flex', alignItems: 'center', gap: 4, background: '#EEF2F8', color: '#1F3864', borderRadius: 12, padding: '2px 9px', fontSize: 12, fontWeight: 600 }
const etichettaCampo = { fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }
const FILTRI_VUOTI = { livelli: [], negozi: [], aree: [], ruoli: [], utenti: [] }
const STATI = { in_corso: ['In corso…', '#B45309'], completato: ['Inviata', '#059669'], errori: ['Con errori', '#DC2626'], interrotto: ['Interrotta', '#DC2626'] }
const dataOra = (iso) => new Date(iso).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })

// Più valori dallo stesso elenco: menu "aggiungi" + etichette con la ✕.
function SceltaMultipla({ titolo, voci, scelti, onChange, tutti = 'Aggiungi…' }) {
  const nomi = Object.fromEntries(voci.map(v => [String(v.id), v.nome]))
  return (
    <div>
      <span style={etichettaCampo}>{titolo}</span>
      <select className="form-control" value="" style={{ fontSize: 12.5 }}
        onChange={e => e.target.value && onChange([...scelti, e.target.value])}>
        <option value="">{tutti}</option>
        {voci.filter(v => !scelti.includes(String(v.id))).map(v => <option key={v.id} value={String(v.id)}>{v.nome}</option>)}
      </select>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5 }}>
        {scelti.map(id => (
          <span key={id} style={chip}>{nomi[id] || id}
            <button type="button" onClick={() => onChange(scelti.filter(x => x !== id))}
              style={{ border: 0, background: 'none', cursor: 'pointer', color: '#6B7280', padding: 0 }}>✕</button>
          </span>
        ))}
      </div>
    </div>
  )
}

function Scrivi({ opzioni, bozza, setBozza, onInviata, ricaricaOpzioni }) {
  const { oggetto, corpo, filtri } = bozza
  const imposta = (campo, valore) => setBozza(b => ({ ...b, [campo]: valore }))
  const impostaFiltro = (k, v) => setBozza(b => ({ ...b, filtri: { ...b.filtri, [k]: v } }))
  const [anteprima, setAnteprima] = useState('')
  const [dest, setDest] = useState(null)
  const [mostraElenco, setMostraElenco] = useState(false)
  const [cerca, setCerca] = useState('')
  const [trovati, setTrovati] = useState([])
  const [persone, setPersone] = useState({}) // id -> nome, per le etichette delle persone singole
  const [occupato, setOccupato] = useState(false)
  const testo = useRef(null)

  // Anteprima: si aggiorna mentre scrivi.
  useEffect(() => {
    const t = setTimeout(() => {
      api.post('/posta/anteprima/', { oggetto, corpo }).then(({ data }) => setAnteprima(data.html)).catch(() => {})
    }, 400)
    return () => clearTimeout(t)
  }, [oggetto, corpo])

  // Destinatari: si ricalcolano a ogni cambio dei filtri.
  useEffect(() => {
    const t = setTimeout(() => {
      api.post('/posta/destinatari/', { filtri }).then(({ data }) => setDest(data)).catch(() => setDest(null))
    }, 250)
    return () => clearTimeout(t)
  }, [filtri])

  useEffect(() => {
    if (cerca.trim().length < 2) { setTrovati([]); return undefined }
    const t = setTimeout(() => api.get('/posta/persone/', { params: { q: cerca } }).then(({ data }) => setTrovati(data)), 300)
    return () => clearTimeout(t)
  }, [cerca])

  // Barra: inserisce la sintassi attorno al testo selezionato.
  const inserisci = (prima, dopo = '', segnaposto = '') => {
    const el = testo.current
    const [a, b] = [el?.selectionStart ?? corpo.length, el?.selectionEnd ?? corpo.length]
    const scelto = corpo.slice(a, b) || segnaposto
    imposta('corpo', corpo.slice(0, a) + prima + scelto + dopo + corpo.slice(b))
    setTimeout(() => { el?.focus(); el?.setSelectionRange(a + prima.length, a + prima.length + scelto.length) }, 0)
  }
  const link = () => {
    const url = window.prompt('Indirizzo del link (https://…)', 'https://')
    if (url && /^https?:\/\/\S+$/.test(url)) inserisci('[', `](${url})`, 'testo del link')
  }
  const elenco = () => {
    const el = testo.current
    const a = el?.selectionStart ?? corpo.length
    const inizio = corpo.lastIndexOf('\n', a - 1) + 1
    imposta('corpo', `${corpo.slice(0, inizio)}- ${corpo.slice(inizio)}`)
  }

  const prova = async () => {
    setOccupato(true)
    try { const { data } = await api.post('/posta/test/', { oggetto, corpo }); toast.success(data.detail) }
    catch (e) { toast.error(e.response?.data?.detail || 'Prova non inviata.') }
    finally { setOccupato(false) }
  }
  const salvaModello = async () => {
    const nome = window.prompt('Nome del modello', bozza.nomeModello || oggetto)
    if (!nome) return
    try {
      if (bozza.modello) await api.put(`/posta/modelli/${bozza.modello}/`, { nome, oggetto, corpo })
      else { const { data } = await api.post('/posta/modelli/', { nome, oggetto, corpo }); imposta('modello', data.id) }
      imposta('nomeModello', nome)
      toast.success('Modello salvato.')
    } catch (e) { toast.error(e.response?.data?.detail || 'Modello non salvato.') }
  }
  const invia = async () => {
    const n = dest?.totale || 0
    if (!window.confirm(`Inviare "${oggetto}" a ${n} ${n === 1 ? 'persona' : 'persone'}?\n\nL'invio non si può annullare.`)) return
    setOccupato(true)
    try {
      await api.post('/posta/invia/', { oggetto, corpo, filtri, conferma: n })
      toast.success(`Invio partito: ${n} email.`)
      ricaricaOpzioni()
      onInviata()
    } catch (e) { toast.error(e.response?.data?.detail || 'Invio non partito.') }
    finally { setOccupato(false) }
  }

  const pronto = oggetto.trim() && corpo.trim()
  const restano = opzioni.limite_giornaliero - opzioni.inviati_oggi
  const oltreLimite = dest && dest.totale > restano

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 1fr) minmax(320px, 1fr)', gap: 16 }}>
        <div className="card"><div className="card-body" style={{ display: 'grid', gap: 10 }}>
          <div>
            <span style={etichettaCampo}>Oggetto</span>
            <input className="form-control" maxLength={200} value={oggetto} onChange={e => imposta('oggetto', e.target.value)} placeholder="Oggetto dell'email" />
          </div>
          <div>
            <span style={etichettaCampo}>Testo</span>
            <div style={{ display: 'flex', gap: 4, marginBottom: 4, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm btn-secondary" title="Grassetto" onClick={() => inserisci('**', '**', 'testo')}><b>B</b></button>
              <button type="button" className="btn btn-sm btn-secondary" title="Elenco puntato" onClick={elenco}>• Elenco</button>
              <button type="button" className="btn btn-sm btn-secondary" title="Link" onClick={link}>🔗 Link</button>
              <button type="button" className="btn btn-sm btn-secondary" title="Nome del destinatario" onClick={() => inserisci('{nome}')}>{'{nome}'}</button>
              <button type="button" className="btn btn-sm btn-secondary" title="Cognome del destinatario" onClick={() => inserisci('{cognome}')}>{'{cognome}'}</button>
            </div>
            <textarea ref={testo} className="form-control" rows={14} value={corpo} onChange={e => imposta('corpo', e.target.value)}
              placeholder={'Ciao {nome},\n\nscrivi qui il messaggio…'} style={{ fontFamily: 'inherit', fontSize: 13.5, resize: 'vertical' }} />
            <div style={{ fontSize: 11.5, color: '#6B7280', marginTop: 4 }}>
              Riga vuota = nuovo paragrafo. <code>{'{nome}'}</code> e <code>{'{cognome}'}</code> diventano quelli di chi riceve.
              In fondo all'email c'è sempre il pulsante "Apri Kollegas".
            </div>
          </div>
        </div></div>
        <div className="card"><div className="card-body">
          <span style={etichettaCampo}>Anteprima (con il tuo nome)</span>
          <iframe title="Anteprima email" srcDoc={anteprima} sandbox=""
            style={{ width: '100%', height: 470, border: '1px solid #E5E7EB', borderRadius: 8, background: '#F3F4F6' }} />
        </div></div>
      </div>

      <div className="card"><div className="card-body" style={{ display: 'grid', gap: 12 }}>
        <h3 style={{ margin: 0, fontSize: 15 }}>Destinatari</h3>
        <div style={{ fontSize: 12, color: '#6B7280' }}>
          Solo profili attivi. Tra filtri diversi valgono tutti insieme (es. livello Store <b>e</b> Area 3); le persone aggiunte una per una ricevono sempre.
          Gli indirizzi finti (@kollegas.it) e i Retail Assistant sono esclusi.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          <SceltaMultipla titolo="Livello" voci={opzioni.livelli} scelti={filtri.livelli} onChange={v => impostaFiltro('livelli', v)} tutti="Tutti i livelli" />
          <SceltaMultipla titolo="Area" voci={opzioni.aree} scelti={filtri.aree.map(String)} onChange={v => impostaFiltro('aree', v)} tutti="Tutte le aree" />
          <SceltaMultipla titolo="Negozio" voci={opzioni.negozi} scelti={filtri.negozi.map(String)} onChange={v => impostaFiltro('negozi', v)} tutti="Tutti i negozi" />
          <SceltaMultipla titolo="Ruolo" voci={opzioni.ruoli} scelti={filtri.ruoli.map(String)} onChange={v => impostaFiltro('ruoli', v)} tutti="Tutti i ruoli" />
          <div>
            <span style={etichettaCampo}>Persone singole</span>
            <input className="form-control" style={{ fontSize: 12.5 }} placeholder="Cerca cognome o email…" value={cerca} onChange={e => setCerca(e.target.value)} />
            {trovati.length > 0 && (
              <div style={{ border: '1px solid #E5E7EB', borderRadius: 6, marginTop: 3, maxHeight: 160, overflowY: 'auto', background: '#fff' }}>
                {trovati.filter(p => !filtri.utenti.includes(String(p.id))).map(p => (
                  <div key={p.id} style={{ padding: '4px 8px', fontSize: 12, cursor: 'pointer' }}
                    onClick={() => { setPersone(x => ({ ...x, [p.id]: p.nome })); impostaFiltro('utenti', [...filtri.utenti, String(p.id)]); setCerca('') }}>
                    <b>{p.nome}</b> <span style={{ color: '#6B7280' }}>· {p.livello}{p.negozio ? ` · ${p.negozio}` : ''}</span>
                  </div>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5 }}>
              {filtri.utenti.map(id => (
                <span key={id} style={chip}>{persone[id] || `#${id}`}
                  <button type="button" onClick={() => impostaFiltro('utenti', filtri.utenti.filter(x => x !== id))}
                    style={{ border: 0, background: 'none', cursor: 'pointer', color: '#6B7280', padding: 0 }}>✕</button>
                </span>
              ))}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 13 }}>
          <span><b style={{ fontSize: 16 }}>{dest ? dest.totale : '…'}</b> destinatari</span>
          {dest?.esclusi > 0 && <span style={{ color: '#6B7280' }}>· {dest.esclusi} esclusi perché senza email vera</span>}
          {dest?.totale > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMostraElenco(m => !m)}>{mostraElenco ? 'Nascondi elenco' : 'Vedi elenco'}</button>}
          {JSON.stringify(filtri) !== JSON.stringify(FILTRI_VUOTI) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => imposta('filtri', FILTRI_VUOTI)}>✕ Azzera destinatari</button>}
        </div>
        {mostraElenco && dest?.elenco?.length > 0 && (
          <div className="table-wrapper" style={{ maxHeight: 260, overflowY: 'auto' }}>
            <table><thead><tr><th>Persona</th><th>Email</th><th>Livello</th><th>Negozio</th></tr></thead>
              <tbody>{dest.elenco.map(p => <tr key={p.id}><td>{p.nome}</td><td>{p.email}</td><td>{p.livello}</td><td>{p.negozio}</td></tr>)}</tbody>
            </table>
          </div>
        )}
        <div style={{ fontSize: 12, color: oltreLimite ? '#B91C1C' : '#6B7280' }}>
          Oggi inviate {opzioni.inviati_oggi} email su {opzioni.limite_giornaliero} del piano gratuito.
          {oltreLimite && ' Questo invio supera il limite di oggi: le email in eccesso potrebbero non partire. Dividi l\'invio o rimanda a domani.'}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" disabled={!pronto || occupato} onClick={prova} title={`La prova arriva solo a ${opzioni.tua_email}`}>✉ Invia prova a me</button>
          <button className="btn btn-secondary" disabled={!pronto || occupato} onClick={salvaModello}>💾 {bozza.modello ? 'Aggiorna modello' : 'Salva come modello'}</button>
          <button className="btn btn-primary" disabled={!pronto || occupato || !dest?.totale} onClick={invia} style={{ marginLeft: 'auto' }}>
            📨 Invia a {dest?.totale || 0} {dest?.totale === 1 ? 'persona' : 'persone'}
          </button>
        </div>
      </div></div>
    </div>
  )
}

function Modelli({ onUsa }) {
  const [righe, setRighe] = useState(null)
  const carica = () => api.get('/posta/modelli/').then(({ data }) => setRighe(data)).catch(() => setRighe([]))
  useEffect(() => { carica() }, [])
  const elimina = async (m) => {
    if (!window.confirm(`Eliminare il modello "${m.nome}"?`)) return
    try { await api.delete(`/posta/modelli/${m.id}/`); carica() } catch { toast.error('Modello non eliminato.') }
  }
  if (righe === null) return <div className="loading-center"><div className="spinner" /></div>
  if (!righe.length) return <p style={{ color: '#6B7280' }}>Nessun modello salvato. Scrivi un'email e usa "Salva come modello".</p>
  return (
    <div className="table-wrapper"><table>
      <thead><tr><th>Nome</th><th>Oggetto</th><th>Aggiornato</th><th></th></tr></thead>
      <tbody>{righe.map(m => (
        <tr key={m.id}>
          <td style={{ fontWeight: 600 }}>{m.nome}</td><td>{m.oggetto}</td><td>{dataOra(m.aggiornato_il)}</td>
          <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
            <button className="btn btn-sm btn-primary" onClick={() => onUsa(m)}>Usa</button>{' '}
            <button className="btn btn-sm btn-ghost" onClick={() => elimina(m)}>✕</button>
          </td>
        </tr>
      ))}</tbody>
    </table></div>
  )
}

// Occhiolino: passando sopra col mouse mostra destinatari e messaggio dell'invio (dettaglio caricato al primo passaggio).
function Occhiolino({ id, cache, setCache }) {
  const [sopra, setSopra] = useState(null)
  const d = cache[id]
  const entra = (e) => {
    // Posizione fissa sullo schermo: la tabella scorre e taglierebbe un riquadro "absolute".
    const r = e.currentTarget.getBoundingClientRect()
    const sotto = window.innerHeight - r.bottom > 380
    setSopra({ left: Math.max(8, Math.min(r.right - 380, window.innerWidth - 390)), ...(sotto ? { top: r.bottom + 4 } : { bottom: window.innerHeight - r.top + 4 }) })
    if (!d) api.get(`/posta/invii/${id}/`).then(({ data }) => setCache(c => ({ ...c, [id]: data }))).catch(() => {})
  }
  return (
    <span style={{ position: 'relative', display: 'inline-block' }} onMouseEnter={entra} onMouseLeave={() => setSopra(null)}
      onClick={e => e.stopPropagation()}>
      <span style={{ cursor: 'help', fontSize: 16 }} aria-label="Destinatari e messaggio">👁</span>
      {sopra && (
        <div style={{ position: 'fixed', ...sopra, zIndex: 1000, width: 380, maxHeight: 360, overflowY: 'auto',
          background: '#fff', border: '1px solid #E5E7EB', borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,.15)',
          padding: 12, textAlign: 'left', fontWeight: 400, color: '#374151', fontSize: 12.5, whiteSpace: 'normal' }}>
          {!d ? <span style={{ color: '#6B7280' }}>Caricamento…</span> : (<>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Destinatari ({d.destinatari.length})</div>
            <div style={{ marginBottom: 10 }}>{d.destinatari.map(x => x.nome || x.email).join(', ') || '—'}</div>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Messaggio</div>
            <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', margin: 0, background: '#F9FAFB', padding: 8, borderRadius: 6 }}>{d.corpo}</pre>
          </>)}
        </div>
      )}
    </span>
  )
}

function Inviate() {
  const [righe, setRighe] = useState(null)
  const [aperto, setAperto] = useState(null)
  const [cache, setCache] = useState({})
  const carica = () => api.get('/posta/invii/').then(({ data }) => setRighe(data)).catch(() => setRighe([]))
  useEffect(() => { carica() }, [])
  // Mentre un invio è in corso la pagina si aggiorna da sola.
  useEffect(() => {
    if (!righe?.some(r => r.stato === 'in_corso')) return undefined
    const t = setTimeout(carica, 3000)
    return () => clearTimeout(t)
  }, [righe])
  const apri = (r) => (aperto?.id === r.id ? setAperto(null) : api.get(`/posta/invii/${r.id}/`).then(({ data }) => setAperto(data)))

  if (righe === null) return <div className="loading-center"><div className="spinner" /></div>
  if (!righe.length) return <p style={{ color: '#6B7280' }}>Nessuna email inviata finora.</p>
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="table-wrapper"><table>
        <thead><tr><th>Data</th><th>Oggetto</th><th>Da</th><th>Destinatari</th><th>Stato</th><th /></tr></thead>
        <tbody>{righe.map(r => {
          const [testo, colore] = STATI[r.stato] || [r.stato, '#374151']
          return (
            <tr key={r.id} onClick={() => apri(r)} style={{ cursor: 'pointer', background: aperto?.id === r.id ? '#EEF2F8' : undefined }}>
              <td>{dataOra(r.inviato_il)}</td>
              <td style={{ fontWeight: 600 }}>{r.oggetto}{r.test && <span style={{ ...chip, marginLeft: 6, fontSize: 10 }}>PROVA</span>}</td>
              <td>{r.inviato_da}</td>
              <td>{r.stato === 'in_corso' ? `${r.fatti}/${r.totale}` : r.totale}</td>
              <td style={{ color: colore, fontWeight: 700 }}>{testo}{r.falliti > 0 && ` (${r.falliti} non inviate)`}</td>
              <td style={{ width: 32, textAlign: 'center' }}><Occhiolino id={r.id} cache={cache} setCache={setCache} /></td>
            </tr>
          )
        })}</tbody>
      </table></div>
      {aperto && (
        <div className="card"><div className="card-body" style={{ display: 'grid', gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>{aperto.oggetto}</h3>
          <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13, margin: 0, background: '#F9FAFB', padding: 10, borderRadius: 6 }}>{aperto.corpo}</pre>
          <div className="table-wrapper" style={{ maxHeight: 300, overflowY: 'auto' }}><table>
            <thead><tr><th>Persona</th><th>Email</th><th>Esito</th></tr></thead>
            <tbody>{aperto.destinatari.map((d, i) => (
              <tr key={i}><td>{d.nome}</td><td>{d.email}</td>
                <td style={{ color: d.esito === 'inviato' ? '#059669' : d.esito === 'errore' ? '#DC2626' : '#B45309' }} title={d.errore}>
                  {d.esito === 'inviato' ? 'Inviata' : d.esito === 'errore' ? `Errore: ${d.errore}` : 'In attesa'}
                </td></tr>
            ))}</tbody>
          </table></div>
        </div></div>
      )}
    </div>
  )
}

export default function ComunicazioniEmail() {
  // ?scheda=modelli-statici: dall'avviso in campanella all'apertura di una valutazione GWU.
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get('scheda') || 'scrivi')
  const [opzioni, setOpzioni] = useState(null)
  const [bozza, setBozza] = useState({ oggetto: '', corpo: '', filtri: FILTRI_VUOTI, modello: null, nomeModello: '' })
  const caricaOpzioni = () => api.get('/posta/opzioni/').then(({ data }) => setOpzioni(data)).catch(() => toast.error('Pannello non disponibile.'))
  useEffect(() => { caricaOpzioni() }, [])

  if (!opzioni) return <div className="loading-center"><div className="spinner" /></div>
  const usaModello = (m) => {
    setBozza(b => ({ ...b, oggetto: m.oggetto, corpo: m.corpo, modello: m.id, nomeModello: m.nome }))
    setTab('scrivi')
  }
  const nuova = () => setBozza({ oggetto: '', corpo: '', filtri: FILTRI_VUOTI, modello: null, nomeModello: '' })

  return (
    <div>
      <h1 className="page-title">✉️ Comunicazioni email</h1>
      <p style={{ fontSize: 12.5, color: '#6B7280', margin: '-4px 0 12px' }}>
        Scrivi un'email, scegli i destinatari, prova a mandarla a te e poi inviala. Parte solo quando premi "Invia" e confermi:
        non ci sono invii automatici. Mittente: Kollegas &lt;noreply@kollegas.it&gt;, che non riceve risposte.
      </p>
      <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        {[['scrivi', '✍️ Scrivi'], ['modelli', '🗂️ Modelli'], ['modelli-statici', '🖼️ Modelli statici'], ['inviate', '📜 Inviate']].map(([k, t]) => (
          <button key={k} style={stileTab(tab === k)} onClick={() => setTab(k)}>{t}</button>
        ))}
        {tab === 'scrivi' && (bozza.oggetto || bozza.corpo) && (
          <button className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={nuova}>＋ Nuova email</button>
        )}
      </div>
      {tab === 'scrivi' && bozza.modello && <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 8 }}>Dal modello: <b>{bozza.nomeModello}</b></div>}
      {tab === 'scrivi' && <Scrivi opzioni={opzioni} bozza={bozza} setBozza={setBozza} onInviata={() => setTab('inviate')} ricaricaOpzioni={caricaOpzioni} />}
      {tab === 'modelli' && <Modelli onUsa={usaModello} />}
      {tab === 'modelli-statici' && <ModelliStatici />}
      {tab === 'inviate' && <Inviate />}
    </div>
  )
}
