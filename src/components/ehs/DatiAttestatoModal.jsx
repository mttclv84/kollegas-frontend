import { useState } from 'react'
import api from '../../api/client'

// Dati per l'iscrizione a un'aula EHS (22/12/2026), diversi per modalità:
// - E-learning: la persona riceve l'accesso via email → il negozio scrive l'email; nome, cognome e mansione
//   vengono dal profilo, codice ATECO e società sono fissi.
// - In presenza (e online): il negozio scrive il codice fiscale; sesso, data, comune e provincia di nascita
//   si ricavano dal codice fiscale (comune e provincia si possono correggere, es. nati all'estero).
// Li vedono solo il fornitore dell'aula, l'Admin e l'Admin EHS; sono salvati cifrati e cancellati quando
// gli attestati sono caricati (al massimo 45 giorni dopo la chiusura dell'aula).
const VUOTO = { codice_fiscale: '', data_nascita: '', comune_nascita: '', provincia_nascita: '', sesso: '', email: '' }
const fmt = (iso) => (iso ? new Date(iso + 'T00:00:00').toLocaleDateString('it-IT') : '')

export default function DatiAttestatoModal({ persona, tipo = 'PRESENZA', onConferma, onClose }) {
  const elearning = tipo === 'ELEARNING'
  const [dati, setDati] = useState(VUOTO)
  const [ricavati, setRicavati] = useState(null)
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)
  const nomeCompleto = `${persona.nome || ''} ${persona.cognome || ''}`.trim()

  const cambiaCf = async (valore) => {
    const cf = valore.toUpperCase().replace(/\s/g, '')
    setDati(d => ({ ...d, codice_fiscale: cf }))
    setRicavati(null); setErrore('')
    if (cf.length !== 16) return
    try {
      const { data } = await api.post('/ehs/codice-fiscale/', { codice_fiscale: cf })
      setRicavati(data)
      setDati(d => ({ ...d, data_nascita: data.data_nascita || '', comune_nascita: data.comune_nascita || '',
        provincia_nascita: data.provincia_nascita || '', sesso: data.sesso || '' }))
    } catch (e) {
      setErrore(e.response?.data?.detail || 'Codice fiscale non valido: controllalo.')
    }
  }

  const pronto = elearning
    ? /^\S+@\S+\.\S+$/.test(dati.email.trim())
    : !!ricavati && dati.comune_nascita.trim() && dati.provincia_nascita.trim().length === 2

  const conferma = async () => {
    setInvio(true); setErrore('')
    const payload = elearning
      ? { email: dati.email.trim() }
      : { codice_fiscale: dati.codice_fiscale, data_nascita: dati.data_nascita, comune_nascita: dati.comune_nascita.trim(),
          provincia_nascita: dati.provincia_nascita.trim().toUpperCase() }
    try { await onConferma(payload) }
    catch (e) { setErrore(e.response?.data?.detail || 'Dati non validi.') }
    finally { setInvio(false) }
  }

  const etichetta = { fontSize: 12.5, fontWeight: 600 }
  const fisso = { fontSize: 12.5, color: '#374151', background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: 6, padding: '6px 10px' }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 2900, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ background: '#fff', borderRadius: 14, padding: 26, maxWidth: 480, width: '92%', boxShadow: '0 24px 80px rgba(0,0,0,0.35)', maxHeight: '92vh', overflowY: 'auto' }}>
        <h2 style={{ margin: '0 0 10px', fontSize: 16, lineHeight: 1.35 }}>
          🪪 Per completare l'iscrizione di "{nomeCompleto}" è necessario inserire questi dati.
        </h2>
        <p style={{ fontSize: 12.5, color: '#6B7280', margin: '0 0 14px' }}>
          {elearning ? 'Formazione e-learning. ' : ''}I dati arrivano <b>solo al fornitore</b> dell'aula (e all'Admin EHS), non restano
          nel profilo della persona e vengono <b>cancellati</b> quando gli attestati sono caricati (al massimo 45 giorni dopo l'aula).
        </p>

        {elearning ? (
          <div style={{ display: 'grid', gap: 10 }}>
            <label style={etichetta}>Email della persona *
              <input type="email" className="form-control" autoFocus maxLength={200} value={dati.email} autoComplete="off"
                placeholder="nome@esempio.it" onChange={e => setDati({ ...dati, email: e.target.value })} />
            </label>
            <div style={fisso}>
              Dal profilo Kollegas: nome, cognome e mansione. Fissi: codice ATECO <b>47.71.10</b>, società <b>PRIMARK</b>.
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            <label style={etichetta}>Codice fiscale *
              <input className="form-control" maxLength={16} autoFocus value={dati.codice_fiscale} autoComplete="off"
                onChange={e => cambiaCf(e.target.value)} style={{ textTransform: 'uppercase', letterSpacing: '.05em' }} />
            </label>
            {ricavati && (
              <>
                <div style={fisso}>
                  Ricavati dal codice fiscale: sesso <b>{ricavati.sesso}</b>, nato/a il <b>{fmt(ricavati.data_nascita)}</b>.
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 8 }}>
                  <label style={etichetta}>Comune di nascita *
                    <input className="form-control" maxLength={100} value={dati.comune_nascita} autoComplete="off"
                      placeholder={ricavati.provincia_nascita === 'EE' ? 'Stato estero' : 'Comune'}
                      onChange={e => setDati({ ...dati, comune_nascita: e.target.value })} />
                  </label>
                  <label style={etichetta}>Provincia *
                    <input className="form-control" maxLength={2} value={dati.provincia_nascita} autoComplete="off"
                      placeholder="es. MI" style={{ textTransform: 'uppercase' }}
                      onChange={e => setDati({ ...dati, provincia_nascita: e.target.value.toUpperCase() })} />
                  </label>
                </div>
                {ricavati.provincia_nascita === 'EE' && (
                  <div style={{ fontSize: 12, color: '#6B7280' }}>Nato/a all'estero: scrivi lo Stato; la provincia resta EE.</div>
                )}
                {!ricavati.comune_nascita && ricavati.provincia_nascita !== 'EE' && (
                  <div style={{ fontSize: 12, color: '#B45309' }}>Comune non trovato (forse soppresso o fuso): scrivilo tu.</div>
                )}
              </>
            )}
            <div style={fisso}>Dal profilo Kollegas: nome, cognome e ruolo. Fissa: società <b>PRIMARK</b>.</div>
          </div>
        )}

        {errore && <div style={{ color: '#B91C1C', fontSize: 12.5, marginTop: 10 }}>{errore}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 18 }}>
          <button className="btn btn-secondary" onClick={onClose} disabled={invio}>Annulla</button>
          <button className="btn btn-primary" onClick={conferma} disabled={!pronto || invio}>{invio ? 'Salvataggio…' : 'Conferma iscrizione'}</button>
        </div>
      </div>
    </div>
  )
}
