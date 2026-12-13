import { useState } from 'react'
import toast from 'react-hot-toast'
import api from '../api/client'

// Variazioni mensili (solo Admin): a inizio mese si caricano tre Excel con Cognome, Nome, Negozio, Ruolo
// per le variazioni che i negozi non hanno inserito. Prima l'anteprima, poi si applicano le righe spuntate.
const SEZIONI = [
  { tipo: 'dimessi', titolo: 'Dimessi', icona: '🚪',
    testo: 'Il profilo viene disattivato: storico, formazioni e percorsi restano.' },
  { tipo: 'crescite', titolo: 'Crescite', icona: '📈',
    testo: 'Nuovo ruolo (e nuovo negozio, se diverso). In Development compare "Promozione" o "Cambio ruolo".' },
  { tipo: 'trasferimenti', titolo: 'Trasferimenti', icona: '🔁',
    testo: 'Nuovo negozio (e nuovo ruolo, se diverso). In Development compare "Trasferimento".' },
]

const ESITI = {
  da_applicare: { label: 'Da applicare', bg: '#DBEAFE', color: '#1E40AF' },
  ambiguo: { label: 'Omonimi', bg: '#FEF3C7', color: '#92400E' },
  gia_fatto: { label: 'Già fatto', bg: '#E5E7EB', color: '#374151' },
  non_trovato: { label: 'Non trovato', bg: '#FEE2E2', color: '#991B1B' },
  errore: { label: 'Da correggere', bg: '#FEE2E2', color: '#991B1B' },
}

function Esito({ esito }) {
  const c = ESITI[esito] || ESITI.errore
  return <span style={{ background: c.bg, color: c.color, borderRadius: 4, padding: '2px 8px', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}>{c.label}</span>
}

function Sezione({ tipo, titolo, icona, testo }) {
  const [file, setFile] = useState(null)
  const [dati, setDati] = useState(null)
  const [scelte, setScelte] = useState({})     // riga -> id persona scelta
  const [spunte, setSpunte] = useState({})     // riga -> true/false
  const [lavoro, setLavoro] = useState(false)

  const anteprima = async () => {
    if (!file) return toast.error('Scegli il file Excel.')
    setLavoro(true)
    try {
      const fd = new FormData()
      fd.append('tipo', tipo)
      fd.append('file', file)
      const { data } = await api.post('/variazioni-mensili/anteprima/', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      setDati(data)
      setScelte(Object.fromEntries(data.righe.filter(r => r.utente).map(r => [r.riga, r.utente.id])))
      setSpunte(Object.fromEntries(data.righe.map(r => [r.riga, r.esito === 'da_applicare'])))
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Errore nella lettura del file.')
    } finally {
      setLavoro(false)
    }
  }

  const daInviare = (dati?.righe || []).filter(r => spunte[r.riga] && scelte[r.riga])

  const applica = async () => {
    if (!daInviare.length) return
    if (!window.confirm(`${titolo}: applicare ${daInviare.length} variazioni?`)) return
    setLavoro(true)
    try {
      const righe = daInviare.map(r => ({ utente: scelte[r.riga], ruolo: r.ruolo_file_id, store: r.negozio_file_id }))
      const { data } = await api.post('/variazioni-mensili/applica/', { tipo, righe })
      toast.success(`${titolo}: ${data.applicate} variazioni applicate${data.saltate.length ? `, ${data.saltate.length} saltate` : ''}.`)
      setDati(null); setFile(null); setScelte({}); setSpunte({})
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Errore.')
    } finally {
      setLavoro(false)
    }
  }

  const conteggi = dati?.conteggi || {}
  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <span>{icona} {titolo}</span>
        <span style={{ fontWeight: 400, fontSize: 12.5, color: '#6B7280' }}>{testo}</span>
      </div>
      <div className="card-body" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <input type="file" accept=".xlsx" onChange={e => { setFile(e.target.files?.[0] || null); setDati(null) }} />
        <button className="btn btn-secondary" disabled={lavoro || !file} onClick={anteprima}>Anteprima</button>
        {dati && (
          <span style={{ fontSize: 12.5, color: '#6B7280' }}>
            {dati.righe.length} righe · {Object.entries(conteggi).map(([k, n]) => `${(ESITI[k] || {}).label || k}: ${n}`).join(' · ')}
          </span>
        )}
      </div>

      {dati && (
        <>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr><th style={{ width: 30 }}></th><th>Riga</th><th>Dal file</th><th>Esito</th><th>Persona in Kollegas</th><th>Cosa cambia</th></tr>
              </thead>
              <tbody>
                {dati.righe.map(r => {
                  const applicabile = r.esito === 'da_applicare' || (r.esito === 'ambiguo' && scelte[r.riga])
                  return (
                    <tr key={r.riga}>
                      <td>
                        <input type="checkbox" disabled={!applicabile} checked={!!spunte[r.riga] && applicabile}
                          onChange={e => setSpunte(s => ({ ...s, [r.riga]: e.target.checked }))} />
                      </td>
                      <td style={{ color: '#9CA3AF', fontSize: 12 }}>{r.riga}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{r.cognome} {r.nome}</div>
                        <div style={{ fontSize: 12, color: '#6B7280' }}>{[r.negozio_file, r.ruolo_file].filter(Boolean).join(' · ')}</div>
                      </td>
                      <td>
                        <Esito esito={r.esito} />
                        {r.messaggio && <div style={{ fontSize: 11.5, color: '#6B7280', marginTop: 3, maxWidth: 240 }}>{r.messaggio}</div>}
                      </td>
                      <td style={{ fontSize: 13 }}>
                        {r.esito === 'ambiguo' ? (
                          <select className="form-control" style={{ minWidth: 220 }} value={scelte[r.riga] || ''}
                            onChange={e => {
                              const id = Number(e.target.value) || null
                              setScelte(s => ({ ...s, [r.riga]: id }))
                              setSpunte(s => ({ ...s, [r.riga]: !!id }))
                            }}>
                            <option value="">Scegli la persona…</option>
                            {r.candidati.map(c => <option key={c.id} value={c.id}>{c.nome} — {c.negozio || 'senza negozio'} · {c.ruolo || 'senza ruolo'}</option>)}
                          </select>
                        ) : r.utente ? (
                          <>
                            <div style={{ fontWeight: 600 }}>{r.utente.nome}</div>
                            <div style={{ fontSize: 12, color: '#6B7280' }}>{[r.utente.negozio, r.utente.ruolo, r.utente.livello].filter(Boolean).join(' · ')}</div>
                          </>
                        ) : '—'}
                      </td>
                      <td style={{ fontSize: 13 }}>
                        {r.cambi.length ? r.cambi.map((c, i) => (
                          <div key={i}><span style={{ color: '#6B7280' }}>{c.campo}:</span> {c.prima} → <strong>{c.dopo}</strong></div>
                        )) : r.esito === 'ambiguo' && tipo === 'dimessi' ? 'Verrà disattivato' : r.esito === 'ambiguo' ? 'Ruolo e negozio dal file' : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="card-body" style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: '#6B7280' }}>{daInviare.length} righe selezionate</span>
            <button className="btn btn-primary" disabled={lavoro || !daInviare.length} onClick={applica}>Applica {titolo.toLowerCase()}</button>
          </div>
        </>
      )}
    </div>
  )
}

export default function VariazioniMensili() {
  return (
    <div>
      <h1 className="page-title">🗓️ Variazioni mensili</h1>
      <p style={{ color: '#6B7280', marginTop: -8, marginBottom: 16, fontSize: 14 }}>
        Carica un Excel per ogni tipo, con le colonne <b>Cognome</b>, <b>Nome</b>, <b>Negozio</b> e <b>Ruolo</b>.
        Il negozio può essere scritto come "Arese 270", "Arese" o "270". Con <b>Anteprima</b> non si salva nulla:
        controlli le righe, scegli la persona giusta tra gli omonimi e poi applichi. Le variazioni già fatte dai negozi vengono saltate.
        Tutto finisce nell'Audit Log.
      </p>
      {SEZIONI.map(s => <Sezione key={s.tipo} {...s} />)}
    </div>
  )
}
