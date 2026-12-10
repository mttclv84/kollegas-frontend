import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import Modal from '../ui/Modal'
import { PREFERENZE, dataIt, opzioniEdizione, opzioniFy } from '../../utils/gwu'

// Solo i dati di partenza. Gli esiti si scelgono dalla tabella; store di destinazione e NSO
// li gestiscono gli Area Manager (Destinazioni GWU).
const CAMPI = ['cognome', 'nome', 'sesso', 'fy', 'edizione', 'ruolo_target', 'provenienza', 'citta_origine',
  'citta_residenza', 'store_partenza', 'data_start', 'data_nomina', 'preferenza_territoriale',
  'preferenza_flessibile', 'preferenza_note']

function Campo({ label, children, largo }) {
  return (
    <div className="form-group" style={{ gridColumn: largo ? '1 / -1' : undefined, marginBottom: 8 }}>
      <label className="form-label" style={{ fontSize: 12 }}>{label}</label>
      {children}
    </div>
  )
}

function Scelta({ valore, onChange, opzioni, vuoto = '—' }) {
  return (
    <select className="form-control" value={valore ?? ''} onChange={e => onChange(e.target.value)}>
      {vuoto !== null && <option value="">{vuoto}</option>}
      {opzioni.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  )
}

const iniziale = (percorso) => {
  const vuoto = {
    cognome: '', nome: '', sesso: '', fy: opzioniFy()[0], edizione: opzioniEdizione()[0], ruolo_target: 'TM',
    provenienza: 'EST', citta_origine: '', citta_residenza: '', store_partenza: '', data_start: '', data_nomina: '',
    preferenza_territoriale: '', preferenza_flessibile: false, preferenza_note: '', utente: null,
  }
  if (!percorso) return vuoto
  return { ...vuoto, ...Object.fromEntries(CAMPI.map(k => [k, percorso[k] ?? vuoto[k]])), utente: percorso.utente }
}

// Crea o modifica un percorso. In creazione si collega un profilo Kollegas esistente
// oppure se ne crea uno nuovo (email <matricola>@kollegas.it).
export default function SchedaPercorso({ percorso, negozi, onClose, onSalvato, puoEliminare }) {
  const nuovo = !percorso
  const [f, setF] = useState(() => iniziale(percorso))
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
    const dati = Object.fromEntries(CAMPI.map(k => [k, f[k]]))
    if (dati.store_partenza === '') dati.store_partenza = null
    // La data di nomina la calcola Kollegas dalle regole; si manda solo se cambiata a mano.
    if (nuovo || !dati.data_nomina || dati.data_nomina === percorso.data_nomina) delete dati.data_nomina
    if (nuovo) {
      dati.crea_profilo = profilo === 'nuovo'
      dati.utente = profilo === 'esistente' ? f.utente : null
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

  // Un percorso già salvato può avere FY o edizione vecchi: restano tra le scelte.
  const conValore = (opzioni, valore) => (valore && !opzioni.includes(valore) ? [valore, ...opzioni] : opzioni)
  const fy = conValore(opzioniFy(), f.fy).map(v => [v, `FY ${v}`])
  const edizioni = conValore(opzioniEdizione(), f.edizione).map(v => [v, v])
  const negoziOpzioni = negozi.map(s => [String(s.id), `${s.codice_store ? `${s.codice_store} ` : ''}${s.nome}`])
  const griglia = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '0 12px' }
  const titolo = (t) => <h4 style={{ margin: '12px 0 6px', fontSize: 13, color: '#1F3864', borderBottom: '1px solid #E5E7EB', paddingBottom: 4 }}>{t}</h4>

  return (
    <Modal title={nuovo ? 'Nuovo percorso GWU RA-TM' : `${percorso.cognome} ${percorso.nome}`} onClose={onClose} size="lg">
      {nuovo ? (
        <div style={{ marginBottom: 8 }}>
          <div style={{ display: 'flex', gap: 16, fontSize: 13, marginBottom: 6, flexWrap: 'wrap' }}>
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
        <Campo label="INT/EST *"><Scelta valore={f.provenienza} onChange={v => set('provenienza', v)} opzioni={[['INT', 'INT (3 mesi)'], ['EST', 'EST (6 mesi)']]} vuoto={null} /></Campo>
        <Campo label="FY"><Scelta valore={f.fy} onChange={v => set('fy', v)} opzioni={fy} vuoto={null} /></Campo>
        <Campo label="Edizione"><Scelta valore={f.edizione} onChange={v => set('edizione', v)} opzioni={edizioni} vuoto={null} /></Campo>
        <Campo label="Start *"><input type="date" className="form-control" value={f.data_start} onChange={e => set('data_start', e.target.value)} /></Campo>
        {!nuovo && <Campo label="Data nomina TM di ruolo"><input type="date" className="form-control" value={f.data_nomina} onChange={e => set('data_nomina', e.target.value)} /></Campo>}
        <Campo label="Store di partenza"><Scelta valore={f.store_partenza ? String(f.store_partenza) : ''} onChange={v => set('store_partenza', v)} opzioni={negoziOpzioni} /></Campo>
        <Campo label="Città di origine"><input className="form-control" value={f.citta_origine} onChange={e => set('citta_origine', e.target.value)} /></Campo>
        <Campo label="Città di residenza"><input className="form-control" value={f.citta_residenza} onChange={e => set('citta_residenza', e.target.value)} /></Campo>
        <Campo label="Visual">
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, paddingTop: 6 }} title="Se non è spuntato, alla nomina diventa Team Manager di ruolo">
            <input type="checkbox" checked={f.ruolo_target === 'VM'} onChange={e => set('ruolo_target', e.target.checked ? 'VM' : 'TM')} /> VM
          </label>
        </Campo>
      </div>

      {titolo('Preferenza territoriale')}
      <div style={griglia}>
        <Campo label="Preferenza territoriale"><Scelta valore={f.preferenza_territoriale} onChange={v => set('preferenza_territoriale', v)} opzioni={PREFERENZE} /></Campo>
        <Campo label="Flessibile">
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, paddingTop: 6 }}>
            <input type="checkbox" checked={!!f.preferenza_flessibile} onChange={e => set('preferenza_flessibile', e.target.checked)} /> sì
          </label>
        </Campo>
        <Campo label="Nota sulla preferenza"><input className="form-control" value={f.preferenza_note} onChange={e => set('preferenza_note', e.target.value)} /></Campo>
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
