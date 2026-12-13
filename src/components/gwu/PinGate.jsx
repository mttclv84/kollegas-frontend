import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import api, { CHIAVE_PIN, EVENTO_PIN_RICHIESTO } from '../../api/client'
import { useAuth } from '../../context/AuthContext'

// Protezione dell'Area Riservata e dell'area EHS: prima di mostrare la pagina chiede il PIN personale.
// È lo stesso PIN per le due aree: una verifica vale 8 ore su questo browser per entrambe
// e scade dopo 30 minuti senza usarle. Nell'area EHS i fornitori non hanno il PIN.
// Admin e Admin EHS lo inseriscono già all'ingresso, subito dopo la password (area="ingresso").
function CampoPin({ valore, onChange, autoFocus, onInvio }) {
  return (
    <input className="form-control" type="password" inputMode="numeric" autoComplete="off" maxLength={6}
      autoFocus={autoFocus} value={valore} placeholder="••••••"
      onChange={e => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      onKeyDown={e => { if (e.key === 'Enter') onInvio?.() }}
      style={{ fontSize: 22, letterSpacing: 10, textAlign: 'center', maxWidth: 220, margin: '0 auto' }} />
  )
}

// Admin e Admin EHS: il PIN serve per entrare in tutta Kollegas. Gli altri profili passano subito.
const LIVELLI_PIN_ALL_INGRESSO = ['admin', 'admin_ehs']
export function IngressoPin({ children }) {
  const { user } = useAuth()
  if (!user || user.visualizza_come || !LIVELLI_PIN_ALL_INGRESSO.includes(user.livello_accesso)) return children
  return <PinGate area="ingresso">{children}</PinGate>
}

export default function PinGate({ children, area = 'riservata' }) {
  const ehs = area === 'ehs'
  const ingresso = area === 'ingresso'
  const nomeArea = ingresso ? 'Kollegas' : ehs ? 'area EHS' : 'Area Riservata'
  const { logout } = useAuth()
  const [stato, setStato] = useState(null)
  const [pin, setPin] = useState('')
  const [conferma, setConferma] = useState('')
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)
  const montato = useRef(true)

  const carica = useCallback(() => {
    api.get('/gwu/pin/').then(({ data }) => { if (montato.current) setStato(data) })
      .catch(() => { if (montato.current) setStato({ attivo: false, verificato: true }) })
  }, [])

  useEffect(() => {
    montato.current = true
    carica()
    // Verifica scaduta mentre si lavora: il server risponde "PIN richiesto" e si torna qui.
    const scaduta = () => { setStato(s => (s ? { ...s, verificato: false } : s)); setPin(''); carica() }
    window.addEventListener(EVENTO_PIN_RICHIESTO, scaduta)
    return () => { montato.current = false; window.removeEventListener(EVENTO_PIN_RICHIESTO, scaduta) }
  }, [carica])

  if (!stato) return <div className="loading-center"><div className="spinner" /></div>
  if (!stato.attivo || stato.verificato || (ehs && !stato.serve_in_ehs) || (ingresso && !stato.serve_all_ingresso)) return children

  const entra = (chiave) => {
    localStorage.setItem(CHIAVE_PIN, chiave)
    setPin(''); setConferma(''); setErrore('')
    setStato(s => ({ ...s, ha_pin: true, verificato: true, bloccato_fino: null }))
  }
  const errDi = (e) => e.response?.data?.detail || 'Operazione non riuscita.'

  const crea = async () => {
    if (pin.length !== 6) return setErrore('Il PIN deve essere di 6 cifre.')
    if (pin !== conferma) return setErrore('I due PIN non coincidono.')
    setInvio(true)
    try { const { data } = await api.post('/gwu/pin/crea/', { pin, conferma }); toast.success('PIN creato.'); entra(data.chiave) }
    catch (e) { setErrore(errDi(e)) } finally { setInvio(false) }
  }
  const verifica = async () => {
    if (pin.length !== 6) return setErrore('Inserisci le 6 cifre del PIN.')
    setInvio(true)
    try { const { data } = await api.post('/gwu/pin/verifica/', { pin }); entra(data.chiave) }
    catch (e) {
      setPin(''); setErrore(errDi(e))
      if (e.response?.data?.bloccato_fino) setStato(s => ({ ...s, bloccato_fino: e.response.data.bloccato_fino }))
    } finally { setInvio(false) }
  }
  const dimenticato = async () => {
    setInvio(true)
    try {
      const { data } = await api.post('/gwu/pin/dimenticato/', {})
      toast.success(data.detail)
      setErrore('')
      carica()
    } catch (e) { setErrore(errDi(e)) } finally { setInvio(false) }
  }

  const bloccato = stato.bloccato_fino && new Date(stato.bloccato_fino) > new Date()
  const ora = (iso) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })

  return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 60, ...(ingresso ? { minHeight: '100vh', background: '#F6F4FC' } : {}) }}>
      <div className="card" style={{ width: 380, padding: '28px 26px', textAlign: 'center', display: 'grid', gap: 14 }}>
        <div style={{ fontSize: 34 }}>🔐</div>
        <h2 style={{ margin: 0, fontSize: 18 }}>{ingresso ? 'Codice personale' : ehs ? 'Area EHS' : 'Area Riservata'}</h2>
        {ingresso && <div style={{ fontSize: 13, color: '#6B7280', marginTop: -6 }}>Per i profili Admin, dopo la password serve anche il PIN.</div>}

        {!stato.ha_pin ? (
          <>
            <div style={{ fontSize: 13, color: '#6B7280' }}>
              {stato.reset_in_attesa ? 'Il tuo PIN è stato azzerato? ' : ''}Crea il tuo PIN personale di <b>6 cifre</b>.
              {' '}{ingresso ? 'Ti verrà chiesto a ogni accesso a Kollegas.' : "Ti verrà chiesto entrando nell'Area Riservata e nell'area EHS."} Evita cifre tutte uguali o in sequenza.
            </div>
            <CampoPin valore={pin} onChange={setPin} autoFocus />
            <div style={{ fontSize: 12, color: '#6B7280' }}>Ripeti il PIN</div>
            <CampoPin valore={conferma} onChange={setConferma} onInvio={crea} />
            <button className="btn btn-primary" style={{ justifyContent: 'center' }} disabled={invio} onClick={crea}>Crea PIN ed entra</button>
          </>
        ) : bloccato ? (
          <div style={{ fontSize: 13, color: '#B91C1C' }}>Troppi PIN sbagliati: {nomeArea} bloccata fino alle <b>{ora(stato.bloccato_fino)}</b>.</div>
        ) : (
          <>
            <div style={{ fontSize: 13, color: '#6B7280' }}>Inserisci il tuo PIN di 6 cifre{ehs || ingresso ? " (lo stesso dell'Area Riservata)" : ''}.</div>
            <CampoPin valore={pin} onChange={setPin} autoFocus onInvio={verifica} />
            <button className="btn btn-primary" style={{ justifyContent: 'center' }} disabled={invio} onClick={verifica}>Entra</button>
          </>
        )}

        {errore && <div style={{ fontSize: 12.5, color: '#B91C1C' }}>{errore}</div>}

        {stato.ha_pin && (
          stato.reset_in_attesa
            ? <div style={{ fontSize: 12, color: '#92400E', background: '#FEF3C7', borderRadius: 6, padding: '6px 8px' }}>
                Richiesta di reset inviata {stato.serve_all_ingresso ? 'a un Admin' : "all'Admin"}: quando azzera il PIN potrai crearne uno nuovo.
              </div>
            : <button className="btn btn-ghost btn-sm" disabled={invio} style={{ fontSize: 12, justifyContent: 'center' }}
                onClick={dimenticato}>Ho dimenticato il PIN</button>
        )}
        <div style={{ fontSize: 11, color: '#9CA3AF' }}>
          {ingresso
            ? 'La verifica vale 8 ore su questo browser; dopo 30 minuti senza usare Kollegas il PIN viene richiesto di nuovo.'
            : "La verifica vale 8 ore su questo browser, per l'Area Riservata e per l'area EHS; dopo 30 minuti senza usarle il PIN viene richiesto di nuovo."}
        </div>
        {ingresso && <button className="btn btn-ghost btn-sm" style={{ justifyContent: 'center' }} onClick={logout}>Esci</button>}
      </div>
    </div>
  )
}
