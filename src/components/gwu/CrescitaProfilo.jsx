import { useEffect, useState } from 'react'
import api from '../../api/client'
import Modal from '../ui/Modal'
import { dataIt } from '../../utils/gwu'

// Storico GWU, sola lettura: come è proseguito il profilo Kollegas dopo il percorso.
// I cambi di ruolo e negozio li registrano Gestione Account e il percorso stesso.
export default function CrescitaProfilo({ percorso, onClose }) {
  const [dati, setDati] = useState(null)
  useEffect(() => {
    api.get(`/gwu/percorsi/${percorso.id}/crescita/`).then(({ data }) => setDati(data)).catch(() => setDati({ profilo: null, eventi: [] }))
  }, [percorso.id])

  return (
    <Modal title={`${percorso.cognome} ${percorso.nome} — dopo il percorso`} onClose={onClose}>
      <p style={{ fontSize: 12, color: '#6B7280', margin: '0 0 10px' }}>
        Sola consultazione. Percorso {percorso.edizione} ({percorso.provenienza}), start {dataIt(percorso.data_start)},
        nomina {dataIt(percorso.data_nomina)}. Ruolo e negozio si cambiano da Gestione Account.
      </p>
      {dati === null ? <div className="loading-center"><div className="spinner" /></div> : !dati.profilo ? (
        <p style={{ color: '#6B7280' }}>Nessun profilo Kollegas collegato: solo storico del percorso.</p>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 13, marginBottom: 12, padding: '8px 10px', background: '#F8FAFC', borderRadius: 8 }}>
            <span>Oggi: <strong>{dati.profilo.ruolo || 'senza ruolo'}</strong></span>
            <span>Negozio: <strong>{dati.profilo.negozio || '—'}</strong></span>
            <span>Account: {dati.profilo.attivo
              ? <strong style={{ color: '#059669' }}>attivo</strong>
              : <strong style={{ color: '#DC2626' }}>DISATTIVATO</strong>}</span>
          </div>
          {!dati.eventi.length ? <p style={{ color: '#6B7280', fontSize: 13 }}>Nessun cambio registrato.</p> : (
            <div className="table-wrapper">
              <table className="tabella-gwu">
                <thead><tr><th>Data</th><th>Evento</th><th>Ruolo</th><th>Negozio</th><th>Dettaglio</th></tr></thead>
                <tbody>
                  {dati.eventi.map((e, i) => (
                    <tr key={i}>
                      <td>{dataIt(e.data)}</td><td>{e.tipo}</td><td>{e.ruolo}</td><td>{e.negozio}</td>
                      <td style={{ whiteSpace: 'normal' }}>{e.descrizione}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Modal>
  )
}
