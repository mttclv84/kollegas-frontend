import { useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import Modal from '../ui/Modal'

// Con la sigla breve usata nelle tabelle, così si riconosce subito.
const ESITI = [['positivo', 'Pos — Positivo'], ['negativo', 'Neg — Negativo'], ['dimesso', 'Dim — Dimesso'],
  ['interruzione', 'Inter perc — Interruzione percorso'], ['pdp', 'No sup pdp — Mancato superamento pdp']]
const FLUSSI = [['alto', 'A — Alto flusso'], ['medio', 'M — Medio flusso'], ['basso', 'B — Basso flusso']]

// Overlay VALUTA del P&C BP. Fase RA: esito + commento. TM in training: anche lo store consigliato.
export default function ValutaModal({ r, fase, onClose, onSalvato }) {
  const tm = fase === 'tm'
  const [esito, setEsito] = useState((tm ? r.esito_tm_training : r.esito_ra) || '')
  const [flusso, setFlusso] = useState(r.store_consigliato || '')
  const [commento, setCommento] = useState((tm ? r.commento_tm : r.commento_ra) || '')
  const [salvando, setSalvando] = useState(false)

  const salva = async () => {
    if (!esito) return toast.error("Scegli l'esito.")
    if (tm && esito === 'positivo' && !flusso) return toast.error('Scegli lo store consigliato.')
    if (esito !== 'positivo' && !window.confirm(
      `${r.cognome} ${r.nome}: con l'esito "${ESITI.find(e => e[0] === esito)[1].split(' — ')[1]}" il profilo tornerà Retail Assistant dal 1° del mese successivo (downgrade automatico). Confermi?`)) return
    setSalvando(true)
    try {
      const { data } = await api.post(`/gwu/valutazioni/${r.id}/valuta/`, { fase, esito, commento, store_consigliato: tm ? flusso : '' })
      toast.success('Valutazione salvata.')
      onSalvato(data)
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Valutazione non salvata.')
    } finally { setSalvando(false) }
  }

  return (
    <Modal title={`VALUTA — ${r.cognome} ${r.nome}`} onClose={onClose}>
      <div data-sl-consentito="1">
      <p style={{ fontSize: 12.5, color: '#6B7280', margin: '0 0 10px' }}>
        {tm ? 'Fine del TM in training (nomina a TM di ruolo)' : 'Fine della fase RA (3° mese)'} · edizione {r.edizione} · {r.store_partenza_nome}
      </p>
      <div className="form-group">
        <label className="form-label">Esito *</label>
        <select className="form-control" value={esito} onChange={e => setEsito(e.target.value)}>
          <option value="">— scegli —</option>
          {ESITI.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      </div>
      {tm && esito === 'positivo' && (
        <div className="form-group">
          <label className="form-label">FLUSSO · Store consigliato *</label>
          <select className="form-control" value={flusso} onChange={e => setFlusso(e.target.value)}>
            <option value="">— scegli —</option>
            {FLUSSI.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </div>
      )}
      {esito && esito !== 'positivo' && (
        <p style={{ fontSize: 12, color: '#92400E', background: '#FEF3C7', borderRadius: 6, padding: '6px 10px' }}>
          ⚠ Profilo negativo: downgrade automatico a Retail Assistant dal 1° del mese successivo.
        </p>
      )}
      <div className="form-group">
        <label className="form-label">Commenti</label>
        <textarea className="form-control" rows={3} value={commento} onChange={e => setCommento(e.target.value)}
          placeholder="Eventuali note sulla persona…" />
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button className="btn btn-secondary" onClick={onClose}>Annulla</button>
        <button className="btn btn-primary" onClick={salva} disabled={salvando}>{salvando ? 'Salvataggio…' : 'Salva valutazione'}</button>
      </div>
      </div>
    </Modal>
  )
}
