import { useState } from 'react'

// Dati per l'attestato EHS (17/12/2026): codice fiscale, data e luogo di nascita.
// Servono per completare l'iscrizione; li vedono solo il fornitore dell'aula, l'Admin e l'Admin EHS; vengono cancellati
// quando gli attestati sono caricati (o al massimo 45 giorni dopo la chiusura dell'aula).
export default function DatiAttestatoModal({ persona, titolo = "Dati per l'attestato", onConferma, onClose }) {
  const [dati, setDati] = useState({ codice_fiscale: '', data_nascita: '', luogo_nascita: '' })
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)
  const pronto = dati.codice_fiscale.trim().length === 16 && dati.data_nascita && dati.luogo_nascita.trim()

  const conferma = async () => {
    setInvio(true); setErrore('')
    try { await onConferma({ ...dati, codice_fiscale: dati.codice_fiscale.trim().toUpperCase() }) }
    catch (e) { setErrore(e.response?.data?.detail || 'Dati non validi.') }
    finally { setInvio(false) }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 2900, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ background: '#fff', borderRadius: 14, padding: 26, maxWidth: 460, width: '92%', boxShadow: '0 24px 80px rgba(0,0,0,0.35)' }}>
        <h2 style={{ margin: '0 0 4px', fontSize: 17 }}>🪪 {titolo}</h2>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>{persona.cognome} {persona.nome}</div>
        <p style={{ fontSize: 12.5, color: '#6B7280', margin: '0 0 14px' }}>
          Per completare l'iscrizione servono questi dati, necessari per l'attestato. Li vedono <b>solo il fornitore</b> dell'aula, l'Admin e l'Admin EHS,
          e vengono <b>cancellati</b> quando gli attestati sono caricati (al massimo 45 giorni dopo l'aula).
        </p>
        <div style={{ display: 'grid', gap: 10 }}>
          <label style={{ fontSize: 12.5, fontWeight: 600 }}>Codice fiscale
            <input className="form-control" maxLength={16} autoFocus value={dati.codice_fiscale}
              onChange={e => setDati({ ...dati, codice_fiscale: e.target.value.toUpperCase().replace(/\s/g, '') })}
              style={{ textTransform: 'uppercase', letterSpacing: '.05em' }} autoComplete="off" />
          </label>
          <label style={{ fontSize: 12.5, fontWeight: 600 }}>Data di nascita
            <input type="date" className="form-control" value={dati.data_nascita} onChange={e => setDati({ ...dati, data_nascita: e.target.value })} />
          </label>
          <label style={{ fontSize: 12.5, fontWeight: 600 }}>Luogo di nascita
            <input className="form-control" maxLength={100} placeholder="Comune (o Stato estero)" value={dati.luogo_nascita}
              onChange={e => setDati({ ...dati, luogo_nascita: e.target.value })} autoComplete="off" />
          </label>
        </div>
        {errore && <div style={{ color: '#B91C1C', fontSize: 12.5, marginTop: 10 }}>{errore}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 18 }}>
          <button className="btn btn-secondary" onClick={onClose} disabled={invio}>Annulla</button>
          <button className="btn btn-primary" onClick={conferma} disabled={!pronto || invio}>{invio ? 'Salvataggio…' : 'Conferma'}</button>
        </div>
      </div>
    </div>
  )
}
