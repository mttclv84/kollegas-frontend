import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'

// Retail Assistant (10/12/2026): profili "leggeri" per la bacheca EHS e le iscrizioni
// (es. assessment). Solo cognome, nome, ruolo e negozio; si creano in batteria incollando
// le righe da Excel, senza approvazione; si disattivano a mano.
// disattivati: la pagina "RA disattivati" (area Disattivati), solo consultazione e Riattiva.
export default function RetailAssistant({ disattivati = false }) {
  const { user } = useAuth()
  const isStore = ['store', 'pc', 'pcbp'].includes(user?.livello_accesso)
  const [stores, setStores] = useState([])
  const [negozio, setNegozio] = useState(isStore ? String(user.store_id || '') : '')
  const [dati, setDati] = useState(null)
  const [cerca, setCerca] = useState('')
  const [incolla, setIncolla] = useState(null) // testo incollato, null = riquadro chiuso
  const [anteprima, setAnteprima] = useState(null)
  const [invio, setInvio] = useState(false)

  useEffect(() => {
    if (isStore) return
    api.get('/stores/').then(({ data }) => {
      const list = data.results || data
      setStores(list)
      if (list.length) setNegozio(n => n || String(list[0].id))
    })
  }, [isStore])

  const carica = () => {
    if (!isStore && !negozio) return
    setDati(null)
    api.get('/retail-assistant/', { params: { ...(isStore ? {} : { negozio }), ...(disattivati ? { disattivati: 1 } : {}) } })
      .then(({ data }) => setDati(data)).catch(e => { setDati({ persone: [] }); toast.error(e.response?.data?.detail || 'Caricamento non riuscito.') })
  }
  useEffect(carica, [negozio]) // eslint-disable-line react-hooks/exhaustive-deps

  const persone = useMemo(() => {
    const t = cerca.trim().toLowerCase()
    return (dati?.persone || []).filter(p => !t || `${p.cognome} ${p.nome}`.toLowerCase().includes(t))
  }, [dati, cerca])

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
        <span style={{ fontSize: 12.5, color: '#6B7280' }}>{dati ? `${persone.length} persone` : ''}</span>
        {!disattivati && <button className="btn btn-primary btn-sm" style={{ marginLeft: 'auto' }} onClick={() => { setIncolla(''); setAnteprima(null) }}>➕ Aggiungi in batteria</button>}
      </div>

      {incolla !== null && (
        <div className="card" style={{ padding: 14, marginBottom: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Aggiungi Retail Assistant{dati?.negozio ? ` a ${dati.negozio.nome}` : ''}</div>
          <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 6 }}>
            Copia da Excel le colonne <b>Cognome</b> e <b>Nome</b> e incollale qui (una persona per riga). Prima vedi l'anteprima, poi confermi.
          </div>
          <textarea className="form-control" rows={8} value={incolla} placeholder={'Rossi\tMaria\nBianchi\tLuca'}
            onChange={e => { setIncolla(e.target.value); setAnteprima(null) }} style={{ fontFamily: 'monospace', fontSize: 12.5 }} />
          {anteprima && (
            <div style={{ marginTop: 8 }}>
              {elencoAnteprima('✅ Da creare', anteprima.da_creare, '#065F46', r => r.anche_in && <span style={{ color: '#B45309' }}> · omonimo in {r.anche_in}</span>)}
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

      {!dati ? <div className="loading-center"><div className="spinner" /></div> : (
        <div className="table-container">
          <table>
            <thead><tr><th>Cognome</th><th>Nome</th><th>Mansioni EHS</th><th style={{ width: 110 }} /></tr></thead>
            <tbody>
              {persone.length === 0 && <tr><td colSpan={4} style={{ color: '#9CA3AF' }}>Nessun Retail Assistant{disattivati ? ' disattivato' : ''}.</td></tr>}
              {persone.map(p => (
                <tr key={p.id}>
                  <td>{p.cognome}</td><td>{p.nome}</td>
                  <td style={{ fontSize: 12, color: '#6B7280' }}>{p.mansioni.join(', ') || '—'}</td>
                  <td style={{ textAlign: 'right' }}>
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
