import { useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { scaricaExcel } from '../../utils/gwu'

// Dati degli iscritti per il fornitore (22/12/2026): colonne nell'ordine richiesto per la modalità
// (e-learning o in presenza), scaricabili in CSV o Excel. Li vedono solo il fornitore, l'Admin e l'Admin EHS;
// ogni apertura e ogni download resta nell'Audit Log. Si cancellano quando completa la sezione Attestati.
export default function DatiAttestatoFornitore({ sessioneId }) {
  const [dati, setDati] = useState(null)
  const url = `/ehs/sessioni/${sessioneId}/dati-attestato/`
  const apri = () => api.get(url).then(({ data }) => setDati(data))
    .catch(e => toast.error(e.response?.data?.detail || 'Dati non disponibili.'))
  const assente = (p) => dati.stato === 'COMPLETATA' && !p.presente
  const righe = () => dati.partecipanti.filter(p => p.valori && !assente(p))
  const copia = () => {
    const testo = [dati.colonne, ...righe().map(p => p.valori)].map(r => r.join('\t')).join('\n')
    navigator.clipboard.writeText(testo)
      .then(() => toast.success('Copiati: incollali in Excel.')).catch(() => toast.error('Copia non riuscita.'))
  }
  const scarica = (formato) => scaricaExcel(`${url}?formato=${formato}`, `dati_iscritti_aula_${sessioneId}.${formato}`)
    .catch(() => toast.error('Download non riuscito.'))

  return (
    <>
      <button type="button" className="btn btn-secondary btn-sm" onClick={apri}>🪪 Dati degli iscritti</button>
      {dati && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={() => setDati(null)}>
          <div style={{ background: '#fff', borderRadius: 12, padding: 22, width: 'min(1000px, 96vw)', maxHeight: '85vh', overflowY: 'auto' }}
            onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: 17 }}>🪪 Dati degli iscritti{dati.tipo === 'ELEARNING' ? ' (e-learning)' : ''}</h2>
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                <button className="btn btn-secondary btn-sm" onClick={() => scarica('xlsx')} disabled={!righe().length}>⬇ Excel</button>
                <button className="btn btn-secondary btn-sm" onClick={() => scarica('csv')} disabled={!righe().length}>⬇ CSV</button>
                <button className="btn btn-secondary btn-sm" onClick={copia} disabled={!righe().length}>📋 Copia</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setDati(null)}>✕</button>
              </span>
            </div>
            <p style={{ fontSize: 12.5, color: '#6B7280', margin: '0 0 10px' }}>
              Li vedono solo il fornitore dell'aula, l'Admin e l'Admin EHS. Vengono cancellati quando gli Attestati sono segnati
              come caricati ("Ho caricato tutto"), o comunque 45 giorni dopo la chiusura; quelli degli assenti alla chiusura dell'aula.
            </p>
            <div className="table-wrapper"><table>
              <thead><tr>{dati.colonne.map(c => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{dati.partecipanti.map(p => (
                <tr key={p.partecipante} style={assente(p) ? { opacity: .5 } : undefined}>
                  {p.valori
                    ? p.valori.map((v, i) => <td key={i} style={dati.colonne[i] === 'Codice fiscale' ? { fontFamily: 'monospace' } : undefined}>{v}</td>)
                    : <td colSpan={dati.colonne.length} style={{ color: '#B91C1C', fontSize: 12.5 }}>
                        {p.cognome} {p.nome}: {assente(p) ? 'cancellati (assente)' : dati.cancellati ? 'cancellati (attestati caricati)' : 'non ancora inseriti dal negozio'}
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
