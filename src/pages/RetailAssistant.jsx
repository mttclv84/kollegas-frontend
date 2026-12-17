import { useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import Modal from '../components/ui/Modal'
import DisattivatiTrovati from '../components/ui/DisattivatiTrovati'

// Retail Assistant (10/12/2026): profili "leggeri" per la bacheca EHS e le iscrizioni
// (es. assessment). Solo cognome, nome, ruolo e negozio; si creano in batteria incollando
// le righe da Excel, senza approvazione; si disattivano a mano.
// Mansioni di un RA: menu a tendina con le caselle; le modifiche si salvano con "Salva".
function CellaMansioni({ persona, mansioni, modificabile, onSalvato }) {
  const [aperto, setAperto] = useState(null) // posizione del menu sullo schermo, null = chiuso
  const bottone = useRef(null)
  const [scelte, setScelte] = useState(persona.mansioni_ids)
  const [invio, setInvio] = useState(false)
  const modificato = [...scelte].sort().join() !== [...persona.mansioni_ids].sort().join()
  const nomi = mansioni.filter(m => scelte.includes(m.id)).map(m => m.nome)
  if (!modificabile) return <span style={{ fontSize: 12, color: '#6B7280' }}>{persona.mansioni.join(', ') || '—'}</span>
  const salva = async () => {
    setInvio(true)
    try {
      await api.put(`/ehs/persone/${persona.id}/mansioni/`, { mansioni: scelte })
      toast.success(`Mansioni di ${persona.cognome} ${persona.nome} salvate.`)
      setAperto(null); onSalvato(persona.id, scelte, nomi)
    } catch (e) { toast.error(e.response?.data?.detail || 'Salvataggio non riuscito.') } finally { setInvio(false) }
  }
  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 6 }}>
      <button type="button" ref={bottone} className="form-control" onClick={() => {
        if (aperto) return setAperto(null)
        const r = bottone.current.getBoundingClientRect()
        setAperto({ top: Math.min(r.bottom + 2, window.innerHeight - 260), left: r.left })
      }}
        style={{ fontSize: 12, padding: '3px 8px', textAlign: 'left', minWidth: 190, maxWidth: 280, cursor: 'pointer',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: nomi.length ? '#111827' : '#9CA3AF' }}>
        {nomi.join(', ') || 'Nessuna mansione'} <span style={{ float: 'right', color: '#6B7280' }}>▾</span>
      </button>
      {modificato && <button className="btn btn-primary btn-sm" disabled={invio} onClick={salva}>💾 Salva</button>}
      {modificato && <button className="btn btn-ghost btn-sm" disabled={invio} onClick={() => { setScelte(persona.mansioni_ids); setAperto(null) }} title="Annulla le modifiche">✕</button>}
      {aperto && (
        // fisso sullo schermo: il riquadro della tabella scorre e lo taglierebbe
        <div style={{ position: 'fixed', top: aperto.top, left: aperto.left, zIndex: 1000, background: '#fff', border: '1px solid #D1D5DB',
          borderRadius: 8, boxShadow: '0 8px 20px rgba(0,0,0,0.12)', padding: '6px 10px', minWidth: 220 }}>
          {mansioni.map(m => (
            <label key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, padding: '3px 0', cursor: 'pointer' }}>
              <input type="checkbox" checked={scelte.includes(m.id)}
                onChange={e => setScelte(s => (e.target.checked ? [...s, m.id] : s.filter(x => x !== m.id)))} />
              {m.nome}
            </label>
          ))}
          <div style={{ textAlign: 'right', marginTop: 4 }}><button className="btn btn-ghost btn-sm" onClick={() => setAperto(null)}>Chiudi</button></div>
        </div>
      )}
    </div>
  )
}

// disattivati: la pagina "RA disattivati" (area Disattivati), solo consultazione e Riattiva.
export default function RetailAssistant({ disattivati = false }) {
  const { user } = useAuth()
  const isStore = ['store', 'pc', 'pcbp', 'storemgr'].includes(user?.livello_accesso)
  const [stores, setStores] = useState([])
  const [negozio, setNegozio] = useState(isStore ? String(user.store_id || '') : '')
  const [dati, setDati] = useState(null)
  const [cerca, setCerca] = useState('')
  const [filtroMansione, setFiltroMansione] = useState('') // '' tutte, 'nessuna', oppure l'id
  const [incolla, setIncolla] = useState(null) // testo incollato, null = riquadro chiuso
  const [anteprima, setAnteprima] = useState(null)
  const [invio, setInvio] = useState(false)
  const [mansioni, setMansioni] = useState([])
  const [modifica, setModifica] = useState(null)       // { persona, cognome, nome }
  const [trasferisci, setTrasferisci] = useState(null) // { persona, negozio }

  useEffect(() => {
    api.get('/ehs/mansioni/').then(({ data }) => setMansioni((data.results || data).filter(m => m.attivo))).catch(() => {})
  }, [])

  useEffect(() => {
    api.get('/stores/').then(({ data }) => {
      const list = data.results || data
      setStores(list)
      if (!isStore && list.length) setNegozio(n => n || String(list[0].id))
    })
  }, [isStore])

  const carica = () => {
    if (!isStore && !negozio) return
    setDati(null)
    api.get('/retail-assistant/', { params: { ...(isStore ? {} : { negozio }), ...(disattivati ? { disattivati: 1 } : {}) } })
      .then(({ data }) => setDati(data)).catch(e => { setDati({ persone: [] }); toast.error(e.response?.data?.detail || 'Caricamento non riuscito.') })
  }
  useEffect(carica, [negozio]) // eslint-disable-line react-hooks/exhaustive-deps

  // Ricerca (17/12/2026): i RA disattivati del negozio compaiono sotto, segnalati come tali.
  const [raDisattivati, setRaDisattivati] = useState(null)
  useEffect(() => { setRaDisattivati(null) }, [negozio])
  useEffect(() => {
    if (disattivati || raDisattivati || cerca.trim().length < 2 || (!isStore && !negozio)) return
    api.get('/retail-assistant/', { params: { ...(isStore ? {} : { negozio }), disattivati: 1 } })
      .then(({ data }) => setRaDisattivati(data.persone || [])).catch(() => setRaDisattivati([]))
  }, [cerca, negozio, disattivati, raDisattivati, isStore])

  const persone = useMemo(() => {
    const t = cerca.trim().toLowerCase()
    return (dati?.persone || []).filter(p => (!t || `${p.cognome} ${p.nome}`.toLowerCase().includes(t))
      && (!filtroMansione || (filtroMansione === 'nessuna' ? p.mansioni_ids.length === 0 : p.mansioni_ids.includes(Number(filtroMansione)))))
  }, [dati, cerca, filtroMansione])

  const invia = async (conferma) => {
    setInvio(true)
    try {
      const { data } = await api.post('/retail-assistant/importa/', { righe: incolla, conferma, ...(isStore ? {} : { negozio }) })
      if (conferma) {
        toast.success(`${data.creati} Retail Assistant creati.`)
        setIncolla(null); setAnteprima(null); carica()
      } else setAnteprima(data)
    } catch (e) { toast.error(e.response?.data?.detail || 'Operazione non riuscita.') } finally { setInvio(false) }
  }

  const cambiaStato = async (p, attivo) => {
    if (!attivo && !window.confirm(`Disattivare ${p.cognome} ${p.nome}? Resterà nello storico EHS e potrai riattivarlo.`)) return
    try { await api.post(`/retail-assistant/${p.id}/stato/`, { attivo }); toast.success(attivo ? 'Riattivato.' : 'Disattivato.'); carica() }
    catch (e) { toast.error(e.response?.data?.detail || 'Operazione non riuscita.') }
  }

  const salvaModifica = async () => {
    try {
      await api.patch(`/retail-assistant/${modifica.persona.id}/`, { cognome: modifica.cognome, nome: modifica.nome })
      toast.success('Nome corretto.'); setModifica(null); carica()
    } catch (e) { toast.error(e.response?.data?.detail || 'Salvataggio non riuscito.') }
  }
  const confermaTrasferimento = async () => {
    try {
      const { data } = await api.post(`/retail-assistant/${trasferisci.persona.id}/trasferisci/`, { negozio: trasferisci.negozio })
      toast.success(data.detail); setTrasferisci(null); carica()
    } catch (e) { toast.error(e.response?.data?.detail || 'Trasferimento non riuscito.') }
  }

  const elencoAnteprima = (titolo, righe, colore, extra) => righe.length > 0 && (
    <div style={{ marginTop: 8 }}>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: colore }}>{titolo} ({righe.length})</div>
      <div style={{ fontSize: 12, color: '#374151', maxHeight: 140, overflowY: 'auto', columns: 3 }}>
        {righe.map((r, i) => <div key={i}>{r.cognome} {r.nome}{extra?.(r)}</div>)}
      </div>
    </div>
  )

  return (
    <div>
      <h1 className="page-title">👥 {disattivati ? 'RA disattivati' : 'Retail Assistant'}</h1>
      {disattivati ? (
        <p style={{ fontSize: 12.5, color: '#6B7280', marginTop: -6 }}>
          I Retail Assistant disattivati del negozio: restano nello storico EHS e si possono riattivare con un clic, senza approvazione.
        </p>
      ) : (<>
      <p style={{ fontSize: 12.5, color: '#6B7280', marginTop: -6 }}>
        Profili per la formazione EHS e le iscrizioni (es. assessment): niente accesso al portale e niente approvazioni.
        Se una persona cambia ruolo diventa un profilo normale e porta con sé la sua formazione.
      </p>
      <div style={{ fontSize: 12.5, color: '#065F46', background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 8, padding: '8px 12px', marginBottom: 12 }}>
        ✅ La <b>creazione</b> e la <b>disattivazione</b> dei Retail Assistant <b>non richiedono l'approvazione dell'Admin</b>: hanno effetto subito.
      </div>
      </>)}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
        {!isStore && (
          <select className="form-control" style={{ maxWidth: 240 }} value={negozio} onChange={e => setNegozio(e.target.value)}>
            {stores.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
        )}
        <input className="form-control" style={{ maxWidth: 240 }} placeholder="🔍 Cerca per nome…" value={cerca} onChange={e => setCerca(e.target.value)} />
        <select className="form-control" style={{ maxWidth: 220 }} value={filtroMansione} onChange={e => setFiltroMansione(e.target.value)}>
          <option value="">Tutte le mansioni</option>
          <option value="nessuna">Nessuna mansione</option>
          {mansioni.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </select>
        <span style={{ fontSize: 12.5, color: '#6B7280' }}>{dati ? `${persone.length} persone` : ''}</span>
        {!disattivati && <button className="btn btn-primary btn-sm" style={{ marginLeft: 'auto' }} onClick={() => { setIncolla(''); setAnteprima(null) }}>➕ Aggiungi in batteria</button>}
      </div>
      {!disattivati && raDisattivati && <DisattivatiTrovati testo={cerca} elenco={raDisattivati} />}

      {incolla !== null && (
        <div className="card" style={{ padding: 14, marginBottom: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Aggiungi Retail Assistant{dati?.negozio ? ` a ${dati.negozio.nome}` : ''}</div>
          <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 6 }}>
            Copia da Excel le colonne <b>Cognome</b> e <b>Nome</b> e incollale qui (una persona per riga). Se vuoi, aggiungi una terza
            colonna <b>Mansione</b> (es. Stockroom, Cashoffice, Visual, Tills, D11, oppure il job title RA_STOCK, RA_CASH…).
            Prima vedi l'anteprima, poi confermi.
          </div>
          <textarea className="form-control" rows={8} value={incolla} placeholder={'Rossi\tMaria\tRA_STOCK\nBianchi\tLuca'}
            onChange={e => { setIncolla(e.target.value); setAnteprima(null) }} style={{ fontFamily: 'monospace', fontSize: 12.5 }} />
          {anteprima && (
            <div style={{ marginTop: 8 }}>
              {elencoAnteprima('✅ Da creare', anteprima.da_creare, '#065F46', r => <>
                {r.mansione && <span style={{ color: '#2563EB' }}> · {r.mansione}</span>}
                {r.mansione_sconosciuta && <span style={{ color: '#B91C1C' }}> · mansione «{r.mansione_sconosciuta}» non riconosciuta (creato senza)</span>}
                {r.anche_in && <span style={{ color: '#B45309' }}> · omonimo in {r.anche_in}</span>}
              </>)}
              {elencoAnteprima('⚠️ Già presenti nel negozio (saltati)', anteprima.gia_presenti, '#B45309', r => r.ruolo && <span style={{ color: '#6B7280' }}> · {r.ruolo}</span>)}
              {elencoAnteprima('❌ Righe non valide (saltate)', anteprima.non_valide, '#B91C1C', r => <span style={{ color: '#6B7280' }}> · {r.motivo}</span>)}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            {!anteprima
              ? <button className="btn btn-primary btn-sm" disabled={invio || !incolla.trim()} onClick={() => invia(false)}>Anteprima</button>
              : <button className="btn btn-primary btn-sm" disabled={invio || !anteprima.da_creare.length} onClick={() => invia(true)}>Crea {anteprima.da_creare.length} Retail Assistant</button>}
            <button className="btn btn-ghost btn-sm" onClick={() => { setIncolla(null); setAnteprima(null) }}>Annulla</button>
          </div>
        </div>
      )}

      {modifica && (
        <Modal title="Correggi il nome" onClose={() => setModifica(null)}>
          <div style={{ display: 'grid', gap: 10 }}>
            <label className="form-label">Cognome<input className="form-control" value={modifica.cognome} onChange={e => setModifica(m => ({ ...m, cognome: e.target.value }))} /></label>
            <label className="form-label">Nome<input className="form-control" value={modifica.nome} onChange={e => setModifica(m => ({ ...m, nome: e.target.value }))} /></label>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setModifica(null)}>Annulla</button>
              <button className="btn btn-primary" disabled={!modifica.cognome.trim() || !modifica.nome.trim()} onClick={salvaModifica}>Salva</button>
            </div>
          </div>
        </Modal>
      )}
      {trasferisci && (
        <Modal title={`Trasferisci ${trasferisci.persona.cognome} ${trasferisci.persona.nome}`} onClose={() => setTrasferisci(null)}>
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ fontSize: 13, color: '#6B7280' }}>La persona passa al nuovo negozio con tutta la sua formazione EHS e le mansioni. Non serve l'approvazione dell'Admin.</div>
            <select className="form-control" value={trasferisci.negozio} onChange={e => setTrasferisci(t => ({ ...t, negozio: e.target.value }))}>
              <option value="">— Scegli il negozio di destinazione —</option>
              {stores.filter(st => st.id !== trasferisci.persona.store).map(st => <option key={st.id} value={st.id}>{st.nome}</option>)}
            </select>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setTrasferisci(null)}>Annulla</button>
              <button className="btn btn-primary" disabled={!trasferisci.negozio} onClick={confermaTrasferimento}>Trasferisci</button>
            </div>
          </div>
        </Modal>
      )}

      {!dati ? <div className="loading-center"><div className="spinner" /></div> : (
        <div className="table-container">
          <table>
            <thead><tr><th>Cognome</th><th>Nome</th><th>Mansioni</th><th style={{ width: 260 }} /></tr></thead>
            <tbody>
              {persone.length === 0 && <tr><td colSpan={4} style={{ color: '#9CA3AF' }}>Nessun Retail Assistant{disattivati ? ' disattivato' : ''}.</td></tr>}
              {persone.map(p => (
                <tr key={p.id}>
                  <td>{p.cognome}</td><td>{p.nome}</td>
                  <td><CellaMansioni key={p.mansioni_ids.join()} persona={p} mansioni={mansioni} modificabile={!disattivati && p.attivo}
                    onSalvato={(id, ids, nomi) => setDati(d => ({ ...d, persone: d.persone.map(x => (x.id === id ? { ...x, mansioni_ids: ids, mansioni: nomi } : x)) }))} /></td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {p.attivo && <>
                      <button className="btn btn-ghost btn-sm" title="Correggi cognome e nome" onClick={() => setModifica({ persona: p, cognome: p.cognome, nome: p.nome })}>✏️</button>{' '}
                      <button className="btn btn-ghost btn-sm" title="Trasferisci in un altro negozio" onClick={() => setTrasferisci({ persona: p, negozio: '' })}>⇄ Trasferisci</button>{' '}
                    </>}
                    {p.attivo
                      ? <button className="btn btn-ghost btn-sm" onClick={() => cambiaStato(p, false)} title="Disattiva">🗑️ Disattiva</button>
                      : <button className="btn btn-ghost btn-sm" onClick={() => cambiaStato(p, true)}>↩ Riattiva</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
