import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { arrotondaMezzora } from '../../utils/ehsTime'
import EHSDataOraPicker from './EHSDataOraPicker'
import EHSDocumentiSezioni from './EHSDocumentiSezioni'
import DatiAttestatoFornitore from './DatiAttestatoFornitore'
import '../calendario/EventoModal.css'
import { ETICHETTA_MODALITA, MODALITA_EHS, giorniChiusura, senzaMinimo } from '../../utils/modalitaEhs'
import BadgeLA from '../ui/BadgeLA'

const STATO_LABELS = {
  IN_APPROVAZIONE: 'In validazione EHS Admin',
  RICHIESTA_INVIATA: 'Richiesta inviata',
  NON_DISPONIBILE: 'Fornitore non disponibile',
  DATA_PROPOSTA: 'Data proposta',
  DATA_CONTROPROPOSTA: 'Contro-proposta dallo store',
  CONFERMATA: 'Confermata',
  COMPLETATA: 'Completata',
  ANNULLATA: 'Annullata',
  RIFIUTATA: 'Richiesta eccezionale rifiutata',
}

// Allineato a ehs.services.GIORNI_LIMITE_CANCELLAZIONE (backend): giorni lavorativi.
const GIORNI_LIMITE_CANCELLAZIONE = 5
const PARTECIPANTI_MINIMI = 3

const partecipanteLabel = (p) => `${p.utente_nome}${p.utente_store_nome ? ` (${p.utente_store_nome})` : ''}`
const fornitoreLabel = (f) => `${f.fornitore_ragione_sociale}${f.nome_completo ? ` — ${f.nome_completo}` : ''}`

const boxInfo = (bg, color) => ({ fontSize: 13, color, background: bg, padding: '8px 12px', borderRadius: 6, marginTop: 12 })

export default function EHSSessioneModal({ sessioneId, onClose, onChanged }) {
  const { user, can } = useAuth()
  const navigate = useNavigate()
  const [sessione, setSessione] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const [nuovaData, setNuovaData] = useState('')
  const [docenteNome, setDocenteNome] = useState('')
  const [docenteTelefono, setDocenteTelefono] = useState('')
  const [linkOnline, setLinkOnline] = useState('')
  const [partMin, setPartMin] = useState(String(PARTECIPANTI_MINIMI))
  const [partMax, setPartMax] = useState('')
  const [modalitaScelta, setModalitaScelta] = useState('PRESENZA')
  const [modificaLink, setModificaLink] = useState(false)

  // Riassegnazione / richiesta eccezionale (store), non disponibilità (fornitore),
  // decisione sull'eccezione (EHS Admin)
  const [fornitori, setFornitori] = useState(null)
  const [fornitoreScelto, setFornitoreScelto] = useState('')
  const [modoEccezione, setModoEccezione] = useState(false)
  const [motivazione, setMotivazione] = useState('')
  const [mostraNonDisponibile, setMostraNonDisponibile] = useState(false)
  const [motivoNonDisponibile, setMotivoNonDisponibile] = useState('')
  const [notaDecisione, setNotaDecisione] = useState('')

  // "Aula completata": 0 = non avviato, 1 = marcatura presenti/assenti. I documenti
  // (Presenze e Attestati) si caricano dopo, dalla scheda Aule.
  const [wizardStep, setWizardStep] = useState(0)
  const [presenze, setPresenze] = useState({})
  const [motivi, setMotivi] = useState({})
  const [chiudendo, setChiudendo] = useState(false)
  // true = correzione presenze di un'aula già completata (Admin / Admin EHS)
  const [modificaPresenze, setModificaPresenze] = useState(false)

  const isFornitore = can(['fornitore'])
  // HO è escluso: nella sezione EHS vede tutto ma non ha azioni.
  const isFornitoreLato = can(['fornitore', 'admin', 'admin_ehs'])
  const isAdmin = can(['admin', 'admin_ehs'])
  const isApprovatore = can(['admin', 'admin_ehs'])
  // Admin e Admin EHS intervengono sull'aula senza limiti di data: chiusura in
  // qualunque giorno, presenze modificabili e partecipanti aggiunti anche dopo.
  const senzaLimiti = can(['admin', 'admin_ehs'])

  const fetchSessione = useCallback(() => {
    setLoading(true)
    return api.get(`/ehs/sessioni/${sessioneId}/`)
      .then(({ data }) => setSessione(data))
      .finally(() => setLoading(false))
  }, [sessioneId])

  useEffect(() => { fetchSessione() }, [fetchSessione])

  const notify = () => { fetchSessione(); onChanged?.() }

  const isStoreProprietario = can(['store']) && sessione?.negozio === user.store_id
  const isStoreLato = isStoreProprietario || isAdmin
  const isMioFornitore = isFornitore && sessione?.fornitore === user.id
  const cancellazioneOk = sessione?.cancellazione_consentita !== false
  // Annullare l'aula e togliere un iscritto: 5 giorni lavorativi di preavviso (17/12/2026).
  const annullamentoOk = sessione?.annullamento_consentito !== false
  const annullabileFino = sessione?.annullabile_fino ? new Date(sessione.annullabile_fino + 'T00:00:00').toLocaleDateString('it-IT') : null
  const puoAnnullare = sessione && !['COMPLETATA', 'ANNULLATA', 'RIFIUTATA'].includes(sessione.stato) && (
    isStoreProprietario || isAdmin || isMioFornitore
  )
  const puoRimuoverePartecipanti = sessione?.stato === 'CONFERMATA' && (isStoreProprietario || isAdmin)

  const senzaFornitore = sessione && (
    sessione.stato === 'NON_DISPONIBILE' || (sessione.stato === 'RICHIESTA_INVIATA' && !sessione.fornitore)
  )
  const isOnline = sessione?.modalita === 'ONLINE'

  const annullaLabel = ['RICHIESTA_INVIATA', 'IN_APPROVAZIONE', 'NON_DISPONIBILE'].includes(sessione?.stato) ? 'Annulla richiesta'
    : ['DATA_PROPOSTA', 'DATA_CONTROPROPOSTA'].includes(sessione?.stato) ? 'Annulla proposta'
    : 'Annulla sessione'

  const statusMessage = sessione?.stato === 'DATA_PROPOSTA' && isFornitore && !isStoreLato
    ? 'Proposta inviata, in attesa di conferma'
    : sessione?.stato === 'DATA_CONTROPROPOSTA' && can(['store'])
    ? 'Contro-proposta inviata, in attesa di risposta del fornitore'
    : sessione?.stato === 'IN_APPROVAZIONE' && can(['store'])
    ? 'In attesa di approvazione EHS Admin'
    : null

  const statoLabel = sessione
    ? (isFornitore && sessione.stato === 'RICHIESTA_INVIATA' ? 'Richiesta Ricevuta' : (STATO_LABELS[sessione.stato] || sessione.stato))
    : ''

  // Modulo del fornitore precompilato: data e ora chieste dallo store (contro-proposta o
  // data suggerita nella richiesta), docente, modalità e partecipanti già indicati.
  const dataStore = sessione?.stato === 'DATA_CONTROPROPOSTA' ? sessione.data_proposta
    : sessione?.stato === 'RICHIESTA_INVIATA' ? sessione.data_suggerita_store : null
  useEffect(() => {
    if (!sessione || !['RICHIESTA_INVIATA', 'DATA_CONTROPROPOSTA'].includes(sessione.stato)) return
    setNuovaData(dataStore ? format(new Date(dataStore), "yyyy-MM-dd'T'HH:mm") : '')
    setDocenteNome(sessione.docente_nome || '')
    setDocenteTelefono(sessione.docente_telefono || '')
    setModalitaScelta(sessione.modalita || 'PRESENZA')
    if (sessione.partecipanti_min) setPartMin(String(sessione.partecipanti_min))
    if (sessione.partecipanti_max) setPartMax(String(sessione.partecipanti_max))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessione?.id, sessione?.stato])
  const confermaDataStore = !!dataStore && !!nuovaData
    && arrotondaMezzora(nuovaData).getTime() === new Date(dataStore).getTime()

  useEffect(() => {
    if (senzaFornitore && isStoreLato && fornitori === null) {
      api.get(`/ehs/corsi/${sessione.corso}/fornitori/`, { params: { negozio: sessione.negozio } })
        .then(({ data }) => setFornitori(data))
        .catch(() => setFornitori({ idonei: [], eccezionali: [] }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessione?.id, sessione?.stato, sessione?.fornitore])

  const run = async (action) => {
    setBusy(true)
    try {
      await action()
      notify()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Errore durante l\'operazione.')
    } finally {
      setBusy(false)
    }
  }

  const handleAssegnaFornitore = () => {
    if (!fornitoreScelto) { toast.error('Seleziona un fornitore.'); return }
    run(async () => {
      await api.patch(`/ehs/sessioni/${sessioneId}/assegna-fornitore/`, { fornitore: fornitoreScelto })
      toast.success('Fornitore assegnato.')
      setFornitoreScelto(''); setFornitori(null)
    })
  }

  const handleRichiestaEccezionale = () => {
    if (!fornitoreScelto) { toast.error('Seleziona un fornitore.'); return }
    if (!motivazione.trim()) { toast.error('Indica la motivazione.'); return }
    run(async () => {
      await api.patch(`/ehs/sessioni/${sessioneId}/richiesta-eccezionale/`, {
        fornitore: fornitoreScelto, motivazione: motivazione.trim(),
      })
      toast.success('Richiesta eccezionale inviata all\'EHS Admin.')
      setFornitoreScelto(''); setMotivazione(''); setModoEccezione(false); setFornitori(null)
    })
  }

  const handleDecidiEccezione = (approva) => {
    if (!approva && !notaDecisione.trim()) { toast.error('Indica il motivo del rifiuto.'); return }
    run(async () => {
      await api.patch(`/ehs/sessioni/${sessioneId}/decidi-eccezione/`, { approva, nota: notaDecisione.trim() })
      toast.success(approva ? 'Richiesta approvata e inviata al fornitore.' : 'Richiesta rifiutata.')
      setNotaDecisione('')
    })
  }

  const handleNonDisponibile = () => {
    run(async () => {
      await api.patch(`/ehs/sessioni/${sessioneId}/non-disponibile/`, { motivo: motivoNonDisponibile.trim() })
      toast.success('Non disponibilità comunicata allo store.')
      setMostraNonDisponibile(false); setMotivoNonDisponibile('')
    })
  }

  const handleProponiData = () => {
    if (!nuovaData) { toast.error('Seleziona data e ora.'); return }
    if (!docenteNome.trim() || !docenteTelefono.trim()) { toast.error('Nome del docente e telefono (docente o ente) sono obbligatori.'); return }
    const online = senzaMinimo(modalitaScelta)
    const link = linkOnline.trim() || sessione.link_online
    if (modalitaScelta === 'ONLINE' && !link) { toast.error('Inserisci il link alla call.'); return }
    const minimo = Number(partMin), massimo = Number(partMax)
    // Online nessun minimo: la formazione si svolge a prescindere, serve solo il massimo.
    if (online) {
      if (!partMax || massimo < 1) { toast.error('Indica il numero massimo di partecipanti.'); return }
    } else {
      if (!partMin || !partMax) { toast.error('Indica il numero minimo e massimo di partecipanti.'); return }
      if (minimo < PARTECIPANTI_MINIMI) { toast.error(`Il minimo non può essere inferiore a ${PARTECIPANTI_MINIMI}.`); return }
      if (massimo < minimo) { toast.error('Il massimo non può essere inferiore al minimo.'); return }
    }
    const conferma = confermaDataStore
    run(async () => {
      await api.patch(`/ehs/sessioni/${sessioneId}/proponi-data/`, {
        data_proposta: arrotondaMezzora(nuovaData).toISOString(),
        docente_nome: docenteNome.trim(),
        docente_telefono: docenteTelefono.trim(),
        partecipanti_min: minimo,
        partecipanti_max: massimo,
        modalita: modalitaScelta,
        ...(online ? { link_online: link } : {}),
      })
      toast.success(conferma ? 'Formazione confermata: ora è sul calendario EHS.' : 'Proposta inviata allo store.')
      setLinkOnline('')
    })
  }

  const handleSalvaLink = () => {
    if (!linkOnline.trim()) { toast.error('Inserisci il link alla call.'); return }
    run(async () => {
      await api.patch(`/ehs/sessioni/${sessioneId}/link-online/`, { link_online: linkOnline.trim() })
      toast.success(sessione.stato === 'CONFERMATA' ? 'Link aggiornato e inviato allo store.' : 'Link salvato.')
      setLinkOnline(''); setModificaLink(false)
    })
  }

  const handleAccetta = () => {
    run(async () => {
      await api.patch(`/ehs/sessioni/${sessioneId}/rispondi-data/`, { accetta: true })
      toast.success('Sessione confermata! Ora appare sul calendario EHS.')
    })
  }

  const handleContropropone = () => {
    if (!nuovaData) { toast.error('Seleziona la nuova data.'); return }
    run(async () => {
      await api.patch(`/ehs/sessioni/${sessioneId}/rispondi-data/`, {
        accetta: false,
        nuova_data: arrotondaMezzora(nuovaData).toISOString(),
      })
      toast.success('Contro-proposta inviata.')
      setNuovaData('')
    })
  }

  const handleAnnulla = () => {
    if (!window.confirm(`${annullaLabel}? ${sessione.stato === 'CONFERMATA' ? 'Tutti gli iscritti verranno rimossi automaticamente.' : ''}`)) return
    run(async () => {
      await api.patch(`/ehs/sessioni/${sessioneId}/annulla/`)
      toast.success(`${annullaLabel === 'Annulla sessione' ? 'Sessione' : annullaLabel === 'Annulla proposta' ? 'Proposta' : 'Richiesta'} annullata.`)
    })
  }

  const handleRimuoviPartecipante = (p) => {
    if (!window.confirm(`Cancellare l'iscrizione di ${p.utente_nome}?`)) return
    run(async () => {
      await api.delete(`/ehs/sessioni/${sessioneId}/partecipanti/${p.id}/`)
      toast.success('Iscrizione cancellata.')
    })
  }

  const avviaWizard = () => {
    setPresenze({})
    setMotivi({})
    setModificaPresenze(false)
    setWizardStep(1)
  }

  const avviaModificaPresenze = () => {
    const p = {}
    const m = {}
    ;(sessione.partecipanti || []).forEach(x => {
      p[x.id] = !!x.presente
      if (x.assente_motivo) m[x.id] = x.assente_motivo
    })
    setPresenze(p)
    setMotivi(m)
    setModificaPresenze(true)
    setWizardStep(1)
  }

  // Il fornitore chiude l'aula il giorno della formazione o il giorno dopo; Admin e
  // Admin EHS sempre (regola calcolata dal backend per l'utente corrente).
  const chiusuraConsentita = !!sessione?.chiusura_consentita
  const giornoAula = sessione?.data_confermata ? new Date(sessione.data_confermata) : null
  const aulaFutura = !!giornoAula && new Date().setHours(0, 0, 0, 0) < new Date(giornoAula).setHours(0, 0, 0, 0)
  const giornoDopo = giornoAula
    ? new Date(giornoAula.getFullYear(), giornoAula.getMonth(), giornoAula.getDate() + giorniChiusura(sessione?.modalita))
    : null

  const handleChiudiAula = () => {
    const partecipanti = sessione.partecipanti || []
    const nonIndicati = partecipanti.filter(p => presenze[p.id] === undefined)
    if (nonIndicati.length > 0) { toast.error('Indica presente o assente per ogni partecipante.'); return }
    const presenti = partecipanti.filter(p => presenze[p.id]).length
    const domanda = modificaPresenze
      ? `Salvare le presenze: ${presenti} presenti su ${partecipanti.length}?`
      : `Chiudere l'aula con ${presenti} presenti su ${partecipanti.length}?`
        + (senzaLimiti ? '' : ' Le presenze non saranno più modificabili.')
    if (!window.confirm(domanda)) return
    const fd = new FormData()
    partecipanti.forEach(p => {
      fd.append(`presente_${p.id}`, presenze[p.id] ? 'true' : 'false')
      if (!presenze[p.id] && motivi[p.id]) fd.append(`motivo_${p.id}`, motivi[p.id])
    })
    setChiudendo(true)
    const endpoint = modificaPresenze ? 'modifica-presenze' : 'chiudi-aula'
    api.post(`/ehs/sessioni/${sessioneId}/${endpoint}/`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then(() => {
        toast.success(modificaPresenze ? 'Presenze aggiornate.'
          : 'Aula completata. Carica Presenze e Attestati dalla scheda Aule entro 45 giorni.')
        setWizardStep(0); setModificaPresenze(false); notify()
      })
      .catch(err => toast.error(err.response?.data?.detail || 'Errore durante il salvataggio.'))
      .finally(() => setChiudendo(false))
  }

  const avvisoLimite = sessione?.stato === 'CONFERMATA' && (!cancellazioneOk || !annullamentoOk) && (
    <div style={boxInfo('#FEF3C7', '#92400E')}>
      Iscrizioni e aula si potevano cancellare fino al {annullabileFino} ({GIORNI_LIMITE_CANCELLAZIONE} giorni lavorativi prima).
      {' '}Per necessità contatta l'EHS Admin.
    </div>
  )

  const campoLinkOnline = (
    <input className="form-control" placeholder="Link alla call (Teams, Zoom...) *" value={linkOnline}
      onChange={e => setLinkOnline(e.target.value)} style={{ marginBottom: 8 }} />
  )
  const campiPartecipanti = (
    <div style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center', fontSize: 13 }}>
      <span>Partecipanti</span>
      {!senzaMinimo(modalitaScelta) && (
        <input type="number" className="form-control" style={{ maxWidth: 110 }} min={PARTECIPANTI_MINIMI}
          placeholder="Minimo *" title={`Minimo (almeno ${PARTECIPANTI_MINIMI})`} value={partMin}
          onChange={e => setPartMin(e.target.value)} />
      )}
      <input type="number" className="form-control" style={{ maxWidth: 110 }} min={senzaMinimo(modalitaScelta) ? 1 : (partMin || PARTECIPANTI_MINIMI)}
        placeholder="Massimo *" title="Massimo" value={partMax} onChange={e => setPartMax(e.target.value)} />
      {senzaMinimo(modalitaScelta) && (
        <span style={{ fontSize: 12, color: '#6B7280' }}>{modalitaScelta === 'ELEARNING' ? 'E-learning' : 'Online'}: nessun minimo</span>
      )}
    </div>
  )

  // Marcatura presenti/assenti: chiusura dell'aula oppure correzione (Admin / Admin EHS).
  const wizardPresenze = wizardStep === 1 && sessione && (
    <div style={{ marginTop: 16 }}>
      <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 10 }}>
        {modificaPresenze ? 'Modifica presenze' : 'Marca le presenze'}
      </div>
      {(!sessione.partecipanti || sessione.partecipanti.length === 0) ? (
        <div style={{ fontSize: 13, color: '#9CA3AF', fontStyle: 'italic' }}>Nessun iscritto a questa sessione.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {sessione.partecipanti.map(p => (
            <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, border: '1px solid #E5E7EB', borderRadius: 8, padding: 10 }}>
              <span style={{ flex: 1, fontSize: 13 }}>{partecipanteLabel(p)}<BadgeLA attivo={p.utente_long_absence} /></span>
              <button type="button"
                className="btn btn-sm"
                style={{ background: presenze[p.id] ? '#10B981' : '#F3F4F6', color: presenze[p.id] ? '#fff' : '#374151' }}
                onClick={() => setPresenze(prev => ({ ...prev, [p.id]: true }))}
              >✓</button>
              <button type="button"
                className="btn btn-sm"
                style={{ background: presenze[p.id] === false ? '#EF4444' : '#F3F4F6', color: presenze[p.id] === false ? '#fff' : '#374151' }}
                onClick={() => setPresenze(prev => ({ ...prev, [p.id]: false }))}
              >✕</button>
              {presenze[p.id] === false && !isFornitore && (
                <input className="form-control" placeholder="Motivo (opz.)" style={{ maxWidth: 160 }}
                  value={motivi[p.id] || ''}
                  onChange={e => setMotivi(prev => ({ ...prev, [p.id]: e.target.value }))} />
              )}
            </div>
          ))}
        </div>
      )}
      <div className="modal-actions">
        <button className="btn btn-secondary btn-sm" onClick={() => { setWizardStep(0); setModificaPresenze(false) }}>Indietro</button>
        <button className="btn btn-primary btn-sm" disabled={chiudendo} onClick={handleChiudiAula}>
          {chiudendo ? 'Salvataggio...' : modificaPresenze ? 'Salva presenze' : 'Chiudi aula'}
        </button>
      </div>
    </div>
  )

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">
            {sessione ? `${sessione.corso_nome} — ${sessione.negozio_nome}` : 'Sessione EHS'}
          </h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        {loading ? (
          <div className="loading-center"><div className="spinner" /></div>
        ) : !sessione ? (
          <div style={{ padding: 24, color: '#9CA3AF' }}>Sessione non trovata.</div>
        ) : (
          <div className="evento-detail">
            <div className="detail-grid">
              <div className="detail-row"><span>Stato</span><strong>{statoLabel}</strong></div>
              <div className="detail-row"><span>Modalità</span><strong>{
                ['IN_APPROVAZIONE', 'RICHIESTA_INVIATA', 'NON_DISPONIBILE'].includes(sessione.stato)
                  ? 'Da indicare dal fornitore' : ETICHETTA_MODALITA[sessione.modalita] || '🏬 In presenza'}</strong></div>
              {isOnline && sessione.link_online && (
                <div className="detail-row">
                  <span>Link call</span>
                  <strong><a href={sessione.link_online} target="_blank" rel="noopener noreferrer">Partecipa alla call ↗</a></strong>
                </div>
              )}
              <div className="detail-row"><span>Fornitore</span><strong>{sessione.fornitore_nome || '—'}</strong></div>
              {sessione.fornitore_secondario && (
                <div className="detail-row">
                  <span>Fornitore secondario</span>
                  <strong>{sessione.fornitore_richiesto_nome || '—'} — da validare dall'EHS Admin</strong>
                </div>
              )}
              {sessione.eccezionale && (
                <div className="detail-row">
                  <span>Richiesta eccezionale</span>
                  <strong>{sessione.fornitore_richiesto_nome || '—'}{sessione.motivazione_eccezione ? ` — ${sessione.motivazione_eccezione}` : ''}</strong>
                </div>
              )}
              {sessione.partecipanti_previsti != null && (
                <div className="detail-row"><span>Partecipanti previsti</span><strong>{sessione.partecipanti_previsti}</strong></div>
              )}
              {sessione.data_suggerita_store && ['RICHIESTA_INVIATA', 'IN_APPROVAZIONE', 'NON_DISPONIBILE'].includes(sessione.stato) && (
                <div className="detail-row"><span>Data suggerita dallo store</span><strong>{new Date(sessione.data_suggerita_store).toLocaleString('it-IT')}</strong></div>
              )}
              <div className="detail-row"><span>Data proposta</span><strong>{sessione.data_proposta ? new Date(sessione.data_proposta).toLocaleString('it-IT') : '—'}</strong></div>
              <div className="detail-row"><span>Data confermata</span><strong>{sessione.data_confermata ? new Date(sessione.data_confermata).toLocaleString('it-IT') : '—'}</strong></div>
              <div className="detail-row"><span>Docente</span><strong>{sessione.docente_nome || '—'} {sessione.docente_telefono ? `— ${sessione.docente_telefono}` : ''}</strong></div>
              <div className="detail-row"><span>Contatto negozio</span><strong>{sessione.contatto_negozio_nome || '—'}{sessione.contatto_negozio_telefono ? ` — ${sessione.contatto_negozio_telefono}` : ''}</strong></div>
              {sessione.creata_dal_fornitore && (
                <div className="detail-row"><span>Origine</span><strong>Aula creata dal fornitore</strong></div>
              )}
              {sessione.creata_da_profilo && (
                <div className="detail-row"><span>Richiesta da</span><strong style={{ color: '#047857' }}>{sessione.creata_da_profilo}: {sessione.creata_da_nome}</strong></div>
              )}
              <div className="detail-row">
                <span>Partecipanti iscritti</span>
                <strong style={{ color: sessione.sotto_minimo ? '#DC2626' : undefined }}>
                  {sessione.partecipanti_count}
                  <span style={{ fontWeight: 400, color: '#6B7280' }}>
                    {' '}({sessione.minimo_effettivo > 0 ? `min ${sessione.minimo_effettivo}` : 'nessun minimo'}{sessione.partecipanti_max ? ` · max ${sessione.partecipanti_max}` : ''})
                  </span>
                </strong>
              </div>
              {(isMioFornitore || can(['admin', 'admin_ehs'])) && ['CONFERMATA', 'COMPLETATA'].includes(sessione.stato) && sessione.partecipanti_count > 0 && (
                <div className="detail-row"><span>Attestati</span><DatiAttestatoFornitore sessioneId={sessione.id} /></div>
              )}
            </div>

            {sessione.sotto_minimo && (
              <div style={boxInfo('#FEE2E2', '#991B1B')}>
                ⚠️ Iscritti sotto il minimo di {sessione.minimo_effettivo}: 4 giorni prima della formazione parte l'avviso
                e, se il minimo non viene raggiunto entro 24 ore, la formazione viene cancellata automaticamente.
              </div>
            )}

            {/* --- Richiesta eccezionale: decisione EHS Admin --- */}
            {sessione.stato === 'IN_APPROVAZIONE' && isApprovatore && (
              <div className="form-group" style={{ marginTop: 12 }}>
                <label className="form-label">
                  {sessione.fornitore_secondario ? 'Valida il fornitore secondario' : 'Approva la richiesta eccezionale'}
                </label>
                <textarea className="form-control" rows="2" placeholder="Nota (obbligatoria in caso di rifiuto)"
                  value={notaDecisione} onChange={e => setNotaDecisione(e.target.value)} style={{ marginBottom: 8 }} />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-success btn-sm" disabled={busy} onClick={() => handleDecidiEccezione(true)}>✓ Approva</button>
                  <button className="btn btn-danger btn-sm" disabled={busy} onClick={() => handleDecidiEccezione(false)}>✕ Rifiuta</button>
                </div>
              </div>
            )}

            {sessione.stato === 'RIFIUTATA' && (
              <div style={boxInfo('#FEE2E2', '#991B1B')}>
                {sessione.log?.find(l => l.stato_nuovo === 'RIFIUTATA')?.nota || 'Richiesta eccezionale rifiutata.'}
              </div>
            )}

            {sessione.stato === 'NON_DISPONIBILE' && (
              <div style={boxInfo('#FEE2E2', '#991B1B')}>
                {sessione.log?.find(l => l.stato_nuovo === 'NON_DISPONIBILE')?.nota || 'Il fornitore non è disponibile.'}
              </div>
            )}

            {/* --- Store: assegna altro fornitore o richiesta eccezionale --- */}
            {senzaFornitore && isStoreLato && fornitori && (
              <div className="form-group" style={{ marginTop: 12 }}>
                {!modoEccezione ? (
                  <>
                    <label className="form-label">Assegna a un altro fornitore della rete</label>
                    {fornitori.idonei.filter(f => f.id !== sessione.fornitore).length === 0 ? (
                      <div style={{ fontSize: 13, color: '#6B7280', marginBottom: 8 }}>Nessun altro fornitore della rete eroga questo corso.</div>
                    ) : (
                      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                        <select className="form-control" value={fornitoreScelto} onChange={e => setFornitoreScelto(e.target.value)}>
                          <option value="">Seleziona fornitore...</option>
                          {fornitori.idonei.filter(f => f.id !== sessione.fornitore).map(f => (
                            <option key={f.id} value={f.id}>
                              {fornitoreLabel(f)}{f.secondario ? ' (secondario — da validare EHS Admin)' : ''}
                            </option>
                          ))}
                        </select>
                        <button className="btn btn-primary btn-sm" disabled={busy} onClick={handleAssegnaFornitore}>Assegna</button>
                      </div>
                    )}
                    {fornitori.eccezionali.length > 0 && (
                      <button className="btn btn-secondary btn-sm" onClick={() => { setModoEccezione(true); setFornitoreScelto('') }}>
                        Richiesta eccezionale a fornitore esterno →
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <label className="form-label">Richiesta eccezionale (da approvare EHS Admin)</label>
                    <select className="form-control" value={fornitoreScelto} onChange={e => setFornitoreScelto(e.target.value)} style={{ marginBottom: 8 }}>
                      <option value="">Seleziona fornitore...</option>
                      {fornitori.eccezionali.map(f => <option key={f.id} value={f.id}>{fornitoreLabel(f)}</option>)}
                    </select>
                    <textarea className="form-control" rows="2" placeholder="Motivazione *" value={motivazione}
                      onChange={e => setMotivazione(e.target.value)} style={{ marginBottom: 8 }} />
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => setModoEccezione(false)}>Indietro</button>
                      <button className="btn btn-primary btn-sm" disabled={busy} onClick={handleRichiestaEccezionale}>Invia richiesta eccezionale</button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* --- Azioni per stato/ruolo --- */}
            {/* --- Fornitore: conferma la data chiesta dallo store o ne propone un'altra --- */}
            {((sessione.stato === 'RICHIESTA_INVIATA' && sessione.fornitore) || sessione.stato === 'DATA_CONTROPROPOSTA')
              && isFornitoreLato && (
              <div className="form-group">
                <label className="form-label">
                  {dataStore ? 'Conferma la data chiesta dallo store o proponine un\'altra' : 'Proponi data, ora e docente'}
                </label>
                {dataStore && (
                  <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 6 }}>
                    Lo store ha chiesto il {new Date(dataStore).toLocaleString('it-IT')}: se la lasci invariata la
                    formazione è confermata subito, se la cambi diventa una proposta da accettare dallo store.
                  </div>
                )}
                <div style={{ marginBottom: 8 }}>
                  <EHSDataOraPicker value={nuovaData} onChange={setNuovaData} />
                </div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <input className="form-control" placeholder="Nome docente *" value={docenteNome}
                    onChange={e => setDocenteNome(e.target.value)} />
                  <input className="form-control" placeholder="Telefono docente o ente *" value={docenteTelefono}
                    onChange={e => setDocenteTelefono(e.target.value)} />
                </div>
                {campiPartecipanti}
                <div style={{ display: 'flex', gap: 16, marginBottom: 8, fontSize: 13, alignItems: 'center' }}>
                  <span>Modalità *</span>
                  {MODALITA_EHS.map(([val, label]) => (
                    <label key={val} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input type="radio" name="modalita" checked={modalitaScelta === val} onChange={() => setModalitaScelta(val)} />
                      {label}
                    </label>
                  ))}
                </div>
                {modalitaScelta === 'ONLINE' && campoLinkOnline}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-success btn-sm" disabled={busy} onClick={handleProponiData}
                    style={confermaDataStore ? undefined : { background: '#FACC15', borderColor: '#EAB308', color: '#422006' }}>
                    {confermaDataStore ? '✓ Conferma data' : 'Invia proposta'}
                  </button>
                  <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setMostraNonDisponibile(v => !v)}>Non disponibile</button>
                </div>
              </div>
            )}

            {sessione.stato === 'DATA_PROPOSTA' && isStoreLato && (
              <div className="form-group">
                <label className="form-label">Rispondi alla data proposta</label>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <button className="btn btn-success btn-sm" disabled={busy} onClick={handleAccetta}>✓ Accetta</button>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  <EHSDataOraPicker value={nuovaData} onChange={setNuovaData} />
                  <button className="btn btn-secondary btn-sm" disabled={busy} onClick={handleContropropone}>Contro-proponi</button>
                </div>
              </div>
            )}

            {mostraNonDisponibile && ['RICHIESTA_INVIATA', 'DATA_CONTROPROPOSTA'].includes(sessione.stato) && isFornitoreLato && (
              <div className="form-group">
                <label className="form-label">Segnala non disponibilità allo store</label>
                <textarea className="form-control" rows="2" placeholder="Motivo (opz.)" value={motivoNonDisponibile}
                  onChange={e => setMotivoNonDisponibile(e.target.value)} style={{ marginBottom: 8 }} />
                <button className="btn btn-danger btn-sm" disabled={busy} onClick={handleNonDisponibile}>Conferma non disponibilità</button>
              </div>
            )}

            {/* --- Link call per sessioni online ancora da svolgere --- */}
            {isOnline && isFornitoreLato && ['DATA_PROPOSTA', 'CONFERMATA'].includes(sessione.stato) && (
              modificaLink || !sessione.link_online ? (
                <div className="form-group">
                  <label className="form-label">Link alla call</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input className="form-control" placeholder="https://..." value={linkOnline}
                      onChange={e => setLinkOnline(e.target.value)} />
                    <button className="btn btn-primary btn-sm" disabled={busy} onClick={handleSalvaLink}>Salva</button>
                  </div>
                </div>
              ) : (
                <div style={{ marginTop: 8 }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => { setLinkOnline(sessione.link_online); setModificaLink(true) }}>
                    ✏️ Modifica link call
                  </button>
                </div>
              )
            )}

            {wizardStep === 0 && sessione.calendario_evento && (
              (sessione.stato === 'CONFERMATA' && !can(['fornitore'])) || (sessione.stato === 'COMPLETATA' && senzaLimiti)
            ) && (
              <div className="modal-actions" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => navigate(`/iscrizioni?evento=${sessione.calendario_evento}`)}
                >
                  {can(['ho', 'area']) ? 'Visualizza partecipanti →'
                    : sessione.stato === 'COMPLETATA' ? 'Aggiungi / togli partecipanti →' : 'Gestione Partecipanti →'}
                </button>
              </div>
            )}

            {sessione.stato === 'CONFERMATA' && (
              <>

                {sessione.partecipanti?.length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>
                      Partecipanti ({sessione.partecipanti.length})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      {sessione.partecipanti.map(p => (
                        <div key={p.id} style={{ fontSize: 13, color: '#374151', display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span>• {partecipanteLabel(p)}<BadgeLA attivo={p.utente_long_absence} /></span>
                          {puoRimuoverePartecipanti && cancellazioneOk && wizardStep === 0 && (
                            <button className="btn btn-ghost btn-sm btn-icon" title="Cancella iscrizione" disabled={busy}
                              onClick={() => handleRimuoviPartecipante(p)} style={{ color: '#EF4444' }}>✕</button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {avvisoLimite}

                {isFornitoreLato && wizardStep === 0 && (
                  <div style={{ marginTop: 16 }}>
                    <button className="btn btn-primary btn-sm" disabled={!chiusuraConsentita} onClick={avviaWizard}
                      title={!chiusuraConsentita ? (sessione.modalita === 'ELEARNING' ? 'Disponibile dal giorno della sessione per 60 giorni' : 'Disponibile il giorno della sessione e il giorno successivo') : undefined}>
                      Aula Completata
                    </button>
                    {!chiusuraConsentita && giornoAula && (
                      <div style={{ fontSize: 12, color: aulaFutura ? '#9CA3AF' : '#B45309', marginTop: 6 }}>
                        {aulaFutura
                          ? `Disponibile ${sessione.modalita === 'ELEARNING' ? 'dal' : 'il'} ${giornoAula.toLocaleDateString('it-IT')} ${sessione.modalita === 'ELEARNING' ? 'al' : 'e il'} ${giornoDopo.toLocaleDateString('it-IT')}`
                          : "Termine per comunicare presenti e assenti scaduto: contatta l'EHS Admin."}
                      </div>
                    )}
                    {chiusuraConsentita && !senzaLimiti && giornoDopo && (
                      <div style={{ fontSize: 12, color: '#6B7280', marginTop: 6 }}>
                        Presenti e assenti si possono comunicare fino al {giornoDopo.toLocaleDateString('it-IT')}.
                      </div>
                    )}
                  </div>
                )}

                {isFornitoreLato && wizardPresenze}
              </>
            )}

            {sessione.stato === 'COMPLETATA' && senzaLimiti && wizardPresenze}

            {sessione.stato === 'COMPLETATA' && wizardStep === 0 && sessione.partecipanti?.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 10 }}>
                  Esito ({sessione.partecipanti.length})
                  {senzaLimiti && (
                    <button className="btn btn-ghost btn-sm" onClick={avviaModificaPresenze}>✏️ Modifica presenze</button>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {sessione.partecipanti.map(p => (
                    <div key={p.id} style={{ fontSize: 13, color: '#374151', display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span style={{
                        fontSize: 11, fontWeight: 700, padding: '1px 7px', borderRadius: 4,
                        background: p.presente ? '#D1FAE5' : '#FEE2E2', color: p.presente ? '#065F46' : '#991B1B',
                      }}>
                        {p.presente ? 'PRESENTE' : 'ASSENTE'}
                      </span>
                      {partecipanteLabel(p)}<BadgeLA attivo={p.utente_long_absence} />
                      {p.scadenza_formazione && (
                        <span style={{ color: '#9CA3AF', fontSize: 12 }}>— scade il {new Date(p.scadenza_formazione).toLocaleDateString('it-IT')}</span>
                      )}
                      {!p.presente && p.assente_motivo && (
                        <span style={{ color: '#9CA3AF', fontSize: 12 }}>— {p.assente_motivo}</span>
                      )}
                      {senzaLimiti && (
                        <button className="btn btn-ghost btn-sm btn-icon" title="Togli dall'aula (anche dal registro formazioni)"
                          disabled={busy} onClick={() => handleRimuoviPartecipante(p)} style={{ color: '#EF4444' }}>✕</button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* --- Documenti post-chiusura: Presenze e Attestati, entro 45 giorni --- */}
            {sessione.stato === 'COMPLETATA' && (
              <div style={{ marginTop: 16, borderTop: '1px solid #E5E7EB', paddingTop: 12 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Documenti</div>
                <EHSDocumentiSezioni sessione={sessione} onChanged={notify} />
              </div>
            )}

            {puoAnnullare && wizardStep === 0 && (
              <div className="modal-actions" style={{ justifyContent: statusMessage ? 'space-between' : 'flex-end', alignItems: 'center' }}>
                {statusMessage && (
                  <span style={{ fontSize: 13, color: '#92400E', background: '#FEF3C7', padding: '6px 12px', borderRadius: 6 }}>
                    {statusMessage}
                  </span>
                )}
                <button className="btn btn-danger btn-sm" disabled={busy || !annullamentoOk} onClick={handleAnnulla}
                  title={!annullamentoOk ? `Annullabile solo fino a 5 giorni lavorativi prima (${annullabileFino})`
                    : annullabileFino ? `Annullabile fino al ${annullabileFino}` : undefined}>
                  {annullaLabel}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
