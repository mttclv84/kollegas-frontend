import { useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'

// Dati per gli attestati dell'aula (17/12/2026): li vedono solo il fornitore, l'Admin e l'Admin EHS; ogni apertura
// resta nell'Audit Log. Si cancellano quando completa la sezione Attestati (o dopo 45 giorni).
const fmt = (iso) => (iso ? new Date(iso + 'T00:00:00').toLocaleDateString('it-IT') : '')

export default function DatiAttestatoFornitore({ sessioneId }) {
  const [dati, setDati] = useState(null)
  const apri = () => api.get(`/ehs/sessioni/${sessioneId}/dati-attestato/`).then(({ data }) => setDati(data))
    .catch(e => toast.error(e.response?.data?.detail || 'Dati non disponibili.'))
  const copia = () => {
    const righe = dati.partecipanti.filter(p => p.dati)
      .map(p => [p.cognome, p.nome, p.dati.codice_fiscale, fmt(p.dati.data_nascita), p.dati.luogo_nascita].join('\t'))
    navigator.clipboard.writeText(['Cognome\tNome\tCodice fiscale\tData di nascita\tLuogo di nascita', ...righe].join('\n'))
      .then(() => toast.success('Copiati: incollali in Excel.')).catch(() => toast.error('Copia non riuscita.'))
  }
  return (
    <>
      <button type="button" className="btn btn-secondary btn-sm" onClick={apri}>🪪 Dati per gli attestati</button>
      {dati && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={() => setDati(null)}>
          <div style={{ background: '#fff', borderRadius: 12, padding: 22, width: 'min(760px, 94vw)', maxHeight: '85vh', overflowY: 'auto' }}
            onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <h2 style={{ margin: 0, fontSize: 17 }}>🪪 Dati per gli attestati</h2>
              <button className="btn btn-secondary btn-sm" style={{ marginLeft: 'auto' }} onClick={copia}>📋 Copia per Excel</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setDati(null)}>✕</button>
            </div>
            <p style={{ fontSize: 12.5, color: '#6B7280', margin: '0 0 10px' }}>
              Li vedono solo il fornitore dell'aula, l'Admin e l'Admin EHS. Vengono cancellati quando gli Attestati sono segnati
              come caricati ("Ho caricato tutto"), o comunque 45 giorni dopo la chiusura; quelli degli assenti alla chiusura dell'aula.
            </p>
            <div className="table-wrapper"><table>
              <thead><tr><th>Persona</th><th>Codice fiscale</th><th>Data di nascita</th><th>Luogo di nascita</th></tr></thead>
              <tbody>{dati.partecipanti.map(p => (
                <tr key={p.partecipante} style={dati.stato === 'COMPLETATA' && !p.presente ? { opacity: .5 } : undefined}>
                  <td>{p.cognome} {p.nome}{dati.stato === 'COMPLETATA' && !p.presente && <span style={{ fontSize: 11, color: '#9CA3AF' }}> (assente)</span>}</td>
                  {p.dati
                    ? <><td style={{ fontFamily: 'monospace' }}>{p.dati.codice_fiscale}</td><td>{fmt(p.dati.data_nascita)}</td><td>{p.dati.luogo_nascita}</td></>
                    : <td colSpan={3} style={{ color: '#B91C1C', fontSize: 12.5 }}>
                        {dati.stato === 'COMPLETATA' && !p.presente ? 'Cancellati (assente)' : dati.cancellati ? 'Cancellati (attestati caricati)' : 'Non ancora inseriti dal negozio'}
                      </td>}
                </tr>
              ))}</tbody>
            </table></div>
          </div>
        </div>
      )}
    </>
  )
}
