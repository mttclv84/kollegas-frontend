import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import Modal from '../ui/Modal'
import { CONFERME_TI, CONFERME_TRASFERIMENTO, ESITI, PREFERENZE, dataIt } from '../../utils/gwu'

const VUOTO = {
  cognome: '', nome: '', sesso: '', fy: '', edizione: '', ruolo_target: 'TM', provenienza: 'EST',
  citta_origine: '', citta_residenza: '', store_partenza: '', data_start: '', esito_ra: '', esito_tm_training: '',
  preferenza_territoriale: '', preferenza_flessibile: false, preferenza_note: '', store_destinazione: '',
  nso: null, data_nomina: '', conferma_trasferimento: '', conferma_ti: '', rinuncia_ti: null,
  attivo_dopo_nomina: null, data_uscita: '', note: '', utente: null,
}

const siNo = (v) => (v === null || v === undefined ? '' : v ? 'si' : 'no')
const daSiNo = (v) => (v === '' ? null : v === 'si')

function Campo({ label, children, largo }) {
  return (
    <div className="form-group" style={{ gridColumn: largo ? '1 / -1' : undefined, marginBottom: 8 }}>
      <label className="form-label" style={{ fontSize: 12 }}>{label}</label>
      {children}
    </div>
  )
}

function Scelta({ valore, onChange, opzioni, vuoto = '—', disabled }) {
  return (
    <select className="form-control" value={valore ?? ''} onChange={e => onChange(e.target.value)} disabled={disabled}>
      <option value="">{vuoto}</option>
      {opzioni.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  )
}

// Crea o modifica un percorso. In creazione si collega un profilo Kollegas esistente
// oppure se ne crea uno nuovo (email <matricola>@kollegas.it).
export default function SchedaPercorso({ percorso, negozi, onClose, onSalvato, puoEliminare }) {
  const nuovo = !percorso
  const [f, setF] = useState(() => (percorso ? {
    ...VUOTO, ...Object.fromEntries(Object.entries(percorso).map(([k, v]) => [k, v ?? VUOTO[k] ?? ''])),
    nso: percorso.nso, rinuncia_ti: percorso.rinuncia_ti, attivo_dopo_nomina: percorso.attivo_dopo_nomina,
  } : VUOTO))
  const [profilo, setProfilo] = useState(percorso?.utente ? 'collegato' : 'nuovo')
  const [cerca, setCerca] = useState('')
  const [trovati, setTrovati] = useState([])
  const [salvando, setSalvando] = useState(false)
  const set = (k, v) => setF(prev => ({ ...prev, [k]: v }))

  useEffect(() => {
    if (!nuovo || profilo !== 'esistente' || cerca.trim().length < 2) { setTrovati([]); return }
    const t = setTimeout(() => api.get('/gwu/persone/', { params: { q: cerca } }).then(({ data }) => setTrovati(data)), 300)
    return () => clearTimeout(t)
  }, [cerca, profilo, nuovo])

  const scegliPersona = (u) => {
    setF(prev => ({ ...prev, utente: u.id, cognome: u.cognome, nome: u.nome,
      sesso: ['M', 'F'].includes(u.sesso) ? u.sesso : prev.sesso, store_partenza: u.store || prev.store_partenza }))
    setCerca(`${u.nome_completo}${u.store_nome ? ` — ${u.store_nome}` : ''}`)
    setTrovati([])
  }

  const salva = async () => {
    if (!f.cognome || !f.nome || !f.data_start || !f.provenienza) {
      toast.error('Servono cognome, nome, INT/EST e data di start.')
      return
    }
    if (nuovo && profilo === 'esistente' && !f.utente) {
      toast.error('Scegli il profilo Kollegas da collegare.')
      return
    }
    const dati = { ...f }
    ;['store_partenza', 'store_destinazione', 'data_nomina', 'data_uscita'].forEach(k => { if (dati[k] === '') dati[k] = null })
    if (nuovo) {
      delete dati.data_nomina // la calcola Kollegas dalle regole
      dati.crea_profilo = profilo === 'nuovo'
      if (profilo !== 'esistente') dati.utente = null
    }
    setSalvando(true)
    try {
      const { data } = nuovo ? await api.post('/gwu/percorsi/', dati) : await api.patch(`/gwu/percorsi/${percorso.id}/`, dati)
      toast.success('Percorso salvato.')
      onSalvato(data)
    } catch (e) {
      const d = e.response?.data
      toast.error(d?.detail || (d && Object.values(d).flat()[0]) || 'Salvataggio non riuscito.')
    } finally {
      setSalvando(false)
    }
  }

  const elimina = async () => {
    if (!window.confirm(`Eliminare il percorso di ${percorso.cognome} ${percorso.nome}? Il profilo Kollegas resta.`)) return
    try {
      await api.delete(`/gwu/percorsi/${percorso.id}/`)
      toast.success('Percorso eliminato.')
      onSalvato(null)
    } catch { toast.error('Eliminazione non riuscita.') }
  }

  const negoziOpzioni = negozi.map(s => [String(s.id), `${s.codice_store ? `${s.codice_store} ` : ''}${s.nome}`])
  const griglia = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '0 12px' }
  const titolo = (t) => <h4 style={{ margin: '12px 0 6px', fontSize: 13, color: '#1F3864', borderBottom: '1px solid #E5E7EB', paddingBottom: 4 }}>{t}</h4>

  return (
    <Modal title={nuovo ? 'Nuovo percorso GWU RA-TM' : `${percorso.cognome} ${percorso.nome}`} onClose={onClose} size="lg">
      {nuovo ? (
        <div style={{ marginBottom: 8 }}>
          <div style={{ display: 'flex', gap: 16, fontSize: 13, marginBottom: 6 }}>
            <label><input type="radio" checked={profilo === 'nuovo'} onChange={() => { setProfilo('nuovo'); set('utente', null) }} /> Crea nuovo profilo Kollegas</label>
            <label><input type="radio" checked={profilo === 'esistente'} onChange={() => setProfilo('esistente')} /> Collega un profilo esistente</label>
            <label><input type="radio" checked={profilo === 'nessuno'} onChange={() => { setProfilo('nessuno'); set('utente', null) }} /> Solo storico (senza profilo)</label>
          </div>
          {profilo === 'esistente' && (
            <div style={{ position: 'relative' }}>
              <input className="form-control" placeholder="Cerca per cognome o nome…" value={cerca}
                onChange={e => { setCerca(e.target.value); set('utente', null) }} />
              {trovati.length > 0 && (
                <div style={{ position: 'absolute', zIndex: 5, background: '#fff', border: '1px solid #E5E7EB', width: '100%', maxHeight: 220, overflow: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,.08)' }}>
                  {trovati.map(u => (
                    <div key={u.id} onClick={() => scegliPersona(u)} style={{ padding: '6px 10px', cursor: 'pointer', fontSize: 13 }}>
                      <strong>{u.nome_completo}</strong> — {u.store_nome || 'senza negozio'} · {u.ruolo_nome || 'senza ruolo'}{!u.is_active && ' · disattivato'}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {profilo === 'nuovo' && <p style={{ fontSize: 12, color: '#6B7280', margin: 0 }}>Il profilo nasce con livello Base, ruolo GWU RA-TM, nel negozio di partenza.</p>}
        </div>
      ) : (
        <p style={{ fontSize: 12, color: '#6B7280', margin: '0 0 6px' }}>
          {percorso.utente
            ? <>Profilo Kollegas: {percorso.utente_ruolo || 'senza ruolo'} · {percorso.utente_store || 'senza negozio'}{percorso.utente_attivo === false && ' · disattivato'}</>
            : 'Solo storico: nessun profilo Kollegas collegato.'}
          {' · '}Richiesta esiti dal {dataIt(percorso.data_richiesta_feedback)} · trasferimento entro {dataIt(percorso.scadenza_trasferimento)}
        </p>
      )}

      {titolo('Persona e percorso')}
      <div style={griglia}>
        <Campo label="Cognome *"><input className="form-control" value={f.cognome} onChange={e => set('cognome', e.target.value)} disabled={!nuovo && !!percorso.utente} /></Campo>
        <Campo label="Nome *"><input className="form-control" value={f.nome} onChange={e => set('nome', e.target.value)} disabled={!nuovo && !!percorso.utente} /></Campo>
        <Campo label="M/F"><Scelta valore={f.sesso} onChange={v => set('sesso', v)} opzioni={[['M', 'M'], ['F', 'F']]} /></Campo>
        <Campo label="Ruolo"><Scelta valore={f.ruolo_target} onChange={v => set('ruolo_target', v || 'TM')} opzioni={[['TM', 'TM'], ['VM', 'VM']]} vuoto="TM" /></Campo>
        <Campo label="INT/EST *"><Scelta valore={f.provenienza} onChange={v => set('provenienza', v)} opzioni={[['INT', 'INT (3 mesi)'], ['EST', 'EST (6 mesi)']]} /></Campo>
        <Campo label="FY"><input className="form-control" placeholder="26/27" value={f.fy} onChange={e => set('fy', e.target.value)} /></Campo>
        <Campo label="Edizione"><input className="form-control" placeholder="01.27" value={f.edizione} onChange={e => set('edizione', e.target.value)} /></Campo>
        <Campo label="Start *"><input type="date" className="form-control" value={f.data_start} onChange={e => set('data_start', e.target.value)} /></Campo>
        {!nuovo && <Campo label="Data nomina TM di ruolo"><input type="date" className="form-control" value={f.data_nomina} onChange={e => set('data_nomina', e.target.value)} /></Campo>}
        <Campo label="Store di partenza"><Scelta valore={f.store_partenza ? String(f.store_partenza) : ''} onChange={v => set('store_partenza', v)} opzioni={negoziOpzioni} /></Campo>
        <Campo label="Città di origine"><input className="form-control" value={f.citta_origine} onChange={e => set('citta_origine', e.target.value)} /></Campo>
        <Campo label="Città di residenza"><input className="form-control" value={f.citta_residenza} onChange={e => set('citta_residenza', e.target.value)} /></Campo>
      </div>

      {titolo('Esiti')}
      <div style={griglia}>
        <Campo label="Esito fase RA (solo EST)"><Scelta valore={f.provenienza === 'INT' ? 'na' : f.esito_ra} onChange={v => set('esito_ra', v)} opzioni={ESITI} disabled={f.provenienza === 'INT'} /></Campo>
        <Campo label="Esito TM in training"><Scelta valore={f.esito_tm_training} onChange={v => set('esito_tm_training', v)} opzioni={ESITI.filter(([v]) => v !== 'na')} /></Campo>
        <Campo label="Conferma TI (solo EST)"><Scelta valore={f.provenienza === 'INT' ? 'na' : f.conferma_ti} onChange={v => set('conferma_ti', v)} opzioni={CONFERME_TI} disabled={f.provenienza === 'INT'} /></Campo>
        <Campo label="Rinuncia conferma TI"><Scelta valore={siNo(f.rinuncia_ti)} onChange={v => set('rinuncia_ti', daSiNo(v))} opzioni={[['si', 'Sì'], ['no', 'No']]} /></Campo>
      </div>

      {titolo('Destinazione')}
      <div style={griglia}>
        <Campo label="Preferenza territoriale"><Scelta valore={f.preferenza_territoriale} onChange={v => set('preferenza_territoriale', v)} opzioni={PREFERENZE} /></Campo>
        <Campo label="Flessibile">
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, paddingTop: 6 }}>
            <input type="checkbox" checked={!!f.preferenza_flessibile} onChange={e => set('preferenza_flessibile', e.target.checked)} /> sì
          </label>
        </Campo>
        <Campo label="Nota sulla preferenza"><input className="form-control" value={f.preferenza_note} onChange={e => set('preferenza_note', e.target.value)} /></Campo>
        <Campo label="Store di destinazione"><Scelta valore={f.store_destinazione ? String(f.store_destinazione) : ''} onChange={v => set('store_destinazione', v)} opzioni={negoziOpzioni} /></Campo>
        <Campo label="NSO"><Scelta valore={siNo(f.nso)} onChange={v => set('nso', daSiNo(v))} opzioni={[['si', 'Sì'], ['no', 'No']]} /></Campo>
        <Campo label="Conferma trasferimento"><Scelta valore={f.conferma_trasferimento} onChange={v => set('conferma_trasferimento', v)} opzioni={CONFERME_TRASFERIMENTO} /></Campo>
      </div>

      {titolo('Dopo la nomina')}
      <div style={griglia}>
        <Campo label="Attivo dopo nomina"><Scelta valore={siNo(f.attivo_dopo_nomina)} onChange={v => set('attivo_dopo_nomina', daSiNo(v))} opzioni={[['si', 'Sì'], ['no', 'No']]} /></Campo>
        <Campo label="Data leavers"><input type="date" className="form-control" value={f.data_uscita || ''} onChange={e => set('data_uscita', e.target.value)} /></Campo>
        {!nuovo && <Campo label="Seniority TM di ruolo"><input className="form-control" disabled value={percorso.seniority_mesi == null ? '—' : `${percorso.seniority_mesi} mesi`} /></Campo>}
        <Campo label="Note" largo><textarea className="form-control" rows={2} value={f.note} onChange={e => set('note', e.target.value)} /></Campo>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12 }}>
        <div>{!nuovo && puoEliminare && <button className="btn btn-secondary" onClick={elimina}>Elimina percorso</button>}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary" onClick={onClose}>Annulla</button>
          <button className="btn btn-primary" onClick={salva} disabled={salvando}>{salvando ? 'Salvataggio…' : 'Salva'}</button>
        </div>
      </div>
    </Modal>
  )
}
