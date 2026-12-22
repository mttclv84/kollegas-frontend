import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { arrotondaMezzora } from '../../utils/ehsTime'
import EHSDataOraPicker from './EHSDataOraPicker'
import { MODALITA_EHS, senzaMinimo } from '../../utils/modalitaEhs'
import '../calendario/EventoModal.css'

const PARTECIPANTI_MINIMI = 3

/** Il fornitore crea in autonomia un'aula sul calendario EHS: è confermata subito,
 *  senza attendere la conferma del negozio. Poi si gestisce come ogni altra aula.
 *  `perConto` (22/12/2026): Admin e Admin EHS la creano scegliendo prima il fornitore. */
export default function EHSAulaFornitoreModal({ dataIniziale, onClose, onCreated, perConto = false }) {
  const [fornitori, setFornitori] = useState(null)
  const [fornitore, setFornitore] = useState('')
  const [opzioni, setOpzioni] = useState(null)
  const [corso, setCorso] = useState('')
  const [negozio, setNegozio] = useState('')
  const [data, setData] = useState(dataIniziale ? `${dataIniziale}T09:00` : '')
  const [docenteNome, setDocenteNome] = useState('')
  const [docenteTelefono, setDocenteTelefono] = useState('')
  const [partMin, setPartMin] = useState(String(PARTECIPANTI_MINIMI))
  const [partMax, setPartMax] = useState('')
  const [modalita, setModalita] = useState('PRESENZA')
  const [link, setLink] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!perConto) return
    api.get('/ehs/fornitori/')
      .then(({ data: d }) => setFornitori((d.results || d).filter(f => f.is_active !== false)))
      .catch(() => setFornitori([]))
  }, [perConto])

  useEffect(() => {
    if (perConto && !fornitore) { setOpzioni(null); setCorso(''); return }
    api.get('/ehs/aula-fornitore/', { params: perConto ? { fornitore } : {} })
      .then(({ data: d }) => {
        setOpzioni(d)
        setCorso(d.length === 1 ? String(d[0].corso_id) : '')
      })
      .catch(() => setOpzioni([]))
  }, [perConto, fornitore])

  const corsoScelto = opzioni?.find(o => String(o.corso_id) === corso)
  const negozi = corsoScelto?.negozi || []

  useEffect(() => {
    if (negozi.length === 1) setNegozio(String(negozi[0].id))
    else if (!negozi.some(n => String(n.id) === negozio)) setNegozio('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [corso])

  const handleCrea = async () => {
    if (!corso || !negozio) { toast.error('Seleziona corso e negozio.'); return }
    if (!data || !data.includes('T') || data.endsWith('T')) { toast.error('Seleziona data e ora.'); return }
    if (!docenteNome.trim() || !docenteTelefono.trim()) { toast.error('Nome del docente e telefono (docente o ente) sono obbligatori.'); return }
    const online = senzaMinimo(modalita)
    const minimo = Number(partMin), massimo = Number(partMax)
    // Online ed e-learning nessun minimo: la formazione si svolge a prescindere, serve solo il massimo.
    if (online) {
      if (!partMax || massimo < 1) { toast.error('Indica il numero massimo di partecipanti.'); return }
    } else {
      if (!partMin || !partMax) { toast.error('Indica il numero minimo e massimo di partecipanti.'); return }
      if (minimo < PARTECIPANTI_MINIMI) { toast.error(`Il minimo non può essere inferiore a ${PARTECIPANTI_MINIMI}.`); return }
      if (massimo < minimo) { toast.error('Il massimo non può essere inferiore al minimo.'); return }
    }
    if (modalita === 'ONLINE' && !link.trim()) { toast.error('Inserisci il link alla call.'); return }
    setBusy(true)
    try {
      const { data: sessione } = await api.post('/ehs/aula-fornitore/', {
        ...(perConto ? { fornitore: Number(fornitore) } : {}),
        corso: Number(corso),
        negozio: Number(negozio),
        data: arrotondaMezzora(data).toISOString(),
        docente_nome: docenteNome.trim(),
        docente_telefono: docenteTelefono.trim(),
        partecipanti_min: minimo,
        partecipanti_max: massimo,
        modalita,
        link_online: modalita === 'ONLINE' ? link.trim() : '',
        note: note.trim(),
      })
      toast.success('Aula creata e confermata sul calendario EHS.')
      onCreated?.(sessione)
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Errore durante la creazione dell\'aula.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 560 }}>
        <div className="modal-header">
          <h2 className="modal-title">Crea aula</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        {perConto && (
          <div className="form-group" style={{ padding: '0 0 4px' }}>
            <label className="form-label">Fornitore che terrà l'aula *</label>
            <select className="form-control" value={fornitore} onChange={e => setFornitore(e.target.value)} disabled={!fornitori}>
              <option value="">{fornitori ? 'Seleziona fornitore...' : 'Caricamento...'}</option>
              {(fornitori || []).map(f => (
                <option key={f.id} value={f.id}>{f.fornitore_ragione_sociale || `${f.cognome} ${f.nome}`}</option>
              ))}
            </select>
          </div>
        )}
        {perConto && !fornitore ? null : opzioni === null ? (
          <div className="loading-center"><div className="spinner" /></div>
        ) : opzioni.length === 0 ? (
          <div style={{ padding: 24, color: '#6B7280', fontSize: 14 }}>
            {perConto
              ? 'Questo fornitore non è abbinato a nessun corso attivo: abilitalo in Tabella Corsi EHS.'
              : "Non risulti abbinato a nessun corso attivo: chiedi all'EHS Admin di abilitarti sui corsi che eroghi."}
          </div>
        ) : (
          <div className="evento-detail">
            <div style={{ fontSize: 13, color: '#065F46', background: '#D1FAE5', padding: '8px 12px', borderRadius: 6, marginBottom: 12 }}>
              L'aula viene confermata subito sul calendario EHS, senza attendere la conferma del negozio.
            </div>

            <div className="form-group">
              <label className="form-label">Corso *</label>
              <select className="form-control" value={corso} onChange={e => setCorso(e.target.value)}>
                <option value="">Seleziona corso...</option>
                {opzioni.map(o => <option key={o.corso_id} value={o.corso_id}>{o.corso_nome} ({Number(o.durata_ore)} h)</option>)}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Negozio *</label>
              <select className="form-control" value={negozio} onChange={e => setNegozio(e.target.value)} disabled={!corso}>
                <option value="">{corso ? 'Seleziona negozio...' : 'Scegli prima il corso'}</option>
                {negozi.map(n => <option key={n.id} value={n.id}>{n.codice ? `${n.codice} — ` : ''}{n.nome}</option>)}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Data e ora di inizio *</label>
              <EHSDataOraPicker value={data} onChange={setData} />
            </div>

            <div className="form-group">
              <label className="form-label">Docente *</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="form-control" placeholder="Nome docente *" value={docenteNome}
                  onChange={e => setDocenteNome(e.target.value)} />
                <input className="form-control" placeholder="Telefono docente o ente *" value={docenteTelefono}
                  onChange={e => setDocenteTelefono(e.target.value)} />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Partecipanti *</label>
              <div style={{ display: 'flex', gap: 8 }}>
                {!senzaMinimo(modalita) && (
                  <input type="number" className="form-control" style={{ maxWidth: 130 }} min={PARTECIPANTI_MINIMI}
                    placeholder="Minimo *" title={`Minimo (almeno ${PARTECIPANTI_MINIMI})`} value={partMin}
                    onChange={e => setPartMin(e.target.value)} />
                )}
                <input type="number" className="form-control" style={{ maxWidth: 130 }} min={partMin || PARTECIPANTI_MINIMI}
                  placeholder="Massimo *" value={partMax} onChange={e => setPartMax(e.target.value)} />
                {senzaMinimo(modalita) && (
                  <span style={{ fontSize: 12, color: '#6B7280', alignSelf: 'center' }}>
                    {modalita === 'ELEARNING' ? 'E-learning' : 'Online'}: nessun minimo, si svolge a prescindere
                  </span>
                )}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Modalità *</label>
              <div style={{ display: 'flex', gap: 16, fontSize: 13 }}>
                {MODALITA_EHS.map(([val, label]) => (
                  <label key={val} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input type="radio" name="modalita-aula" checked={modalita === val} onChange={() => setModalita(val)} />
                    {label}
                  </label>
                ))}
              </div>
              {modalita === 'ONLINE' && (
                <input className="form-control" placeholder="Link alla call (Teams, Zoom...) *" value={link}
                  onChange={e => setLink(e.target.value)} style={{ marginTop: 8 }} />
              )}
              {modalita === 'ELEARNING' && (
                <div style={{ fontSize: 12, color: '#6B7280', marginTop: 6 }}>
                  E-learning: l'aula si chiude entro 60 giorni dalla data; all'iscrizione il negozio indica l'email della persona.
                </div>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">Note</label>
              <textarea className="form-control" rows="2" value={note} onChange={e => setNote(e.target.value)} />
            </div>

            <div className="modal-actions">
              <button className="btn btn-secondary btn-sm" onClick={onClose}>Annulla</button>
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={handleCrea}>
                {busy ? 'Creazione...' : 'Crea aula'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
