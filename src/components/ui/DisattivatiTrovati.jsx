import { useEffect, useState } from 'react'
import api from '../../api/client'

// Ricerca (17/12/2026): chi cerca un nome vede anche le persone disattivate che corrispondono,
// con la scritta "presente nella lista disattivati". L'elenco principale resta solo con gli attivi.
// Con `elenco` filtra una lista già caricata (es. RA disattivati del negozio), altrimenti chiede al server.
export default function DisattivatiTrovati({ testo, elenco }) {
  const [trovati, setTrovati] = useState([])
  useEffect(() => {
    const t = (testo || '').trim().toLowerCase()
    if (t.length < 2) { setTrovati([]); return undefined }
    if (elenco) {
      const parole = t.split(/\s+/)
      setTrovati(elenco.filter(p => parole.every(w => `${p.cognome} ${p.nome}`.toLowerCase().includes(w))).slice(0, 10))
      return undefined
    }
    const timer = setTimeout(() => {
      api.get('/users/cerca-disattivati/', { params: { q: t } }).then(({ data }) => setTrovati(data)).catch(() => setTrovati([]))
    }, 300)
    return () => clearTimeout(timer)
  }, [testo, elenco])

  if (!trovati.length) return null
  return (
    <div style={{ margin: '6px 0 10px', padding: '8px 12px', background: '#F9FAFB', border: '1px dashed #D1D5DB', borderRadius: 8, fontSize: 12.5 }}>
      {trovati.map(p => (
        <div key={p.id} style={{ color: '#6B7280', padding: '2px 0' }}>
          <b style={{ color: '#374151' }}>{p.cognome} {p.nome}</b>
          {(p.store_nome || p.ruolo_nome) && <span> · {[p.ruolo_nome, p.store_nome].filter(Boolean).join(' · ')}</span>}
          <span style={{ marginLeft: 8, color: '#B45309', fontStyle: 'italic' }}>presente nella lista disattivati</span>
        </div>
      ))}
    </div>
  )
}
