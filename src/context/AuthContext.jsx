import { createContext, useContext, useState, useEffect, useRef, useMemo } from 'react'
import api, { CHIAVE_PIN } from '../api/client'
import { svuotaCacheGwu } from '../utils/gwu'

const AuthContext = createContext(null)

// Logout automatico dopo 60 minuti senza uso (mouse, tastiera, tocco, scroll).
// L'ultima attività è salvata in localStorage, così vale per tutte le schede aperte
// e anche alla riapertura del browser.
const INATTIVITA_MS = 60 * 60 * 1000
const CHIAVE_ATTIVITA = 'ultima_attivita'
const EVENTI_ATTIVITA = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'wheel']

// People&Culture e P&C BP: lavorano come lo Store sul negozio scelto tra quelli assegnati.
const CHIAVE_NEGOZIO = 'negozio_attivo'
const CHIAVE_SESSIONE_ADMIN = 'sessione_admin'
export const PROFILI_MULTI_NEGOZIO = ['pc', 'pcbp', 'storemgr']
export const ETICHETTA_LIVELLO = { pc: 'PEOPLE&CULTURE', pcbp: 'P&C BP', storemgr: 'SM' }
const multiNegozio = (u) => PROFILI_MULTI_NEGOZIO.includes(u?.livello_accesso)

function leggiUltimaAttivita() {
  try { return Number(localStorage.getItem(CHIAVE_ATTIVITA)) || 0 } catch { return 0 }
}
function segnaAttivita() {
  try { localStorage.setItem(CHIAVE_ATTIVITA, String(Date.now())) } catch {}
}
function sessioneScaduta() {
  const ultima = leggiUltimaAttivita()
  return ultima > 0 && Date.now() - ultima > INATTIVITA_MS
}
function leggiNegozio() {
  try { return Number(localStorage.getItem(CHIAVE_NEGOZIO)) || null } catch { return null }
}
// Tiene valido il negozio scelto: se non è più tra quelli assegnati vale il primo.
function allineaNegozio(utente) {
  if (!multiNegozio(utente)) return
  const elenco = utente.negozi_gestiti || []
  const scelto = leggiNegozio()
  if (!elenco.some(n => n.id === scelto)) {
    try {
      if (elenco.length) localStorage.setItem(CHIAVE_NEGOZIO, String(elenco[0].id))
      else localStorage.removeItem(CHIAVE_NEGOZIO)
    } catch {}
  }
}

export function AuthProvider({ children }) {
  const [utenteReale, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [negozioId, setNegozioId] = useState(leggiNegozio)
  const ultimaScrittura = useRef(0)

  useEffect(() => {
    const stored = localStorage.getItem('user')
    if (stored) {
      if (sessioneScaduta()) {
        localStorage.clear()
        try { sessionStorage.setItem('logout_inattivita', '1') } catch {}
      } else {
        segnaAttivita()
        const utente = JSON.parse(stored)
        allineaNegozio(utente)
        setNegozioId(leggiNegozio())
        setUser(utente)
      }
    }
    setLoading(false)
  }, [])

  // People&Culture: l'elenco dei negozi può cambiare (lo assegna l'Admin): lo si rilegge.
  useEffect(() => {
    if (!multiNegozio(utenteReale)) return
    api.get('/me/').then(({ data }) => {
      const aggiornato = { ...utenteReale, negozi_gestiti: data.negozi_elenco || [] }
      if (JSON.stringify(aggiornato.negozi_gestiti) === JSON.stringify(utenteReale.negozi_gestiti)) return
      localStorage.setItem('user', JSON.stringify(aggiornato))
      const prima = leggiNegozio()
      allineaNegozio(aggiornato)
      setUser(aggiornato)
      if (leggiNegozio() !== prima) window.location.reload()
    }).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [utenteReale?.id, utenteReale?.livello_accesso])

  const salvaSessione = (data) => {
    svuotaCacheGwu()
    localStorage.setItem('access_token', data.access)
    localStorage.setItem('refresh_token', data.refresh)
    localStorage.setItem('user', JSON.stringify(data.user))
    allineaNegozio(data.user)
    setNegozioId(leggiNegozio())
    segnaAttivita()
    setUser(data.user)
  }

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login/', { email, password })
    try { localStorage.removeItem(CHIAVE_PIN) } catch { /* niente */ }
    salvaSessione(data)
    return data.user
  }

  // Dopo il cambio password il backend chiude le vecchie sessioni e ne apre una nuova.
  const aggiornaSessione = (data) => salvaSessione(data)

  const logout = async () => {
    try {
      const refresh = localStorage.getItem('refresh_token')
      if (localStorage.getItem(CHIAVE_PIN)) await api.post('/gwu/pin/esci/').catch(() => {})
      if (refresh) await api.post('/auth/logout/', { refresh })
    } catch {}
    localStorage.clear()
    svuotaCacheGwu()
    setUser(null)
  }

  // "Visualizza come" (solo Admin): si mette da parte la sessione Admin e si apre quella in sola
  // lettura della persona scelta; "Torna Admin" la chiude e ripristina la sessione Admin.
  const visualizzaCome = async (id) => {
    const { data } = await api.post(`/users/${id}/visualizza-come/`)
    localStorage.setItem(CHIAVE_SESSIONE_ADMIN, JSON.stringify({
      access: localStorage.getItem('access_token'), refresh: localStorage.getItem('refresh_token'),
      user: localStorage.getItem('user'), negozio: localStorage.getItem(CHIAVE_NEGOZIO),
    }))
    try { localStorage.removeItem(CHIAVE_NEGOZIO) } catch {}
    salvaSessione(data)
    window.location.assign('/')
  }

  const tornaAdmin = async () => {
    let salvata = null
    try { salvata = JSON.parse(localStorage.getItem(CHIAVE_SESSIONE_ADMIN) || 'null') } catch {}
    // Chiude la sessione della visualizzazione, senza far aspettare il ritorno (massimo 1,5 s).
    const refreshVisualizzazione = localStorage.getItem('refresh_token')
    if (refreshVisualizzazione) {
      await Promise.race([
        api.post('/auth/logout/', { refresh: refreshVisualizzazione }).catch(() => {}),
        new Promise(r => setTimeout(r, 1500)),
      ])
    }
    if (!salvata?.access) { localStorage.clear(); window.location.assign('/login'); return }
    localStorage.setItem('access_token', salvata.access)
    localStorage.setItem('refresh_token', salvata.refresh)
    localStorage.setItem('user', salvata.user)
    if (salvata.negozio) localStorage.setItem(CHIAVE_NEGOZIO, salvata.negozio)
    else localStorage.removeItem(CHIAVE_NEGOZIO)
    localStorage.removeItem(CHIAVE_SESSIONE_ADMIN)
    svuotaCacheGwu()
    window.location.assign('/account')
  }

  // Cambio negozio del People&Culture: si ricarica la pagina, così tutti i dati
  // (iscrizioni, richieste, Panel EHS...) arrivano già del nuovo negozio.
  const cambiaNegozio = (id) => {
    try { localStorage.setItem(CHIAVE_NEGOZIO, String(id)) } catch {}
    window.location.reload()
  }

  // Controllo inattività: registra l'attività (al massimo una scrittura ogni 30 s)
  // e ogni 30 s verifica se sono passati 60 minuti dall'ultima, in qualunque scheda.
  useEffect(() => {
    if (!utenteReale) return
    const suAttivita = () => {
      const ora = Date.now()
      if (ora - ultimaScrittura.current > 30000) {
        ultimaScrittura.current = ora
        segnaAttivita()
      }
    }
    const controlla = () => {
      if (sessioneScaduta()) {
        try { sessionStorage.setItem('logout_inattivita', '1') } catch {}
        logout()
      }
    }
    // Un'altra scheda ha fatto logout: esce anche questa.
    const suStorage = (e) => {
      if (e.key === null || (e.key === 'user' && !e.newValue)) setUser(null)
    }
    EVENTI_ATTIVITA.forEach(ev => window.addEventListener(ev, suAttivita, { passive: true }))
    window.addEventListener('storage', suStorage)
    document.addEventListener('visibilitychange', controlla)
    const timer = setInterval(controlla, 30000)
    return () => {
      EVENTI_ATTIVITA.forEach(ev => window.removeEventListener(ev, suAttivita))
      window.removeEventListener('storage', suStorage)
      document.removeEventListener('visibilitychange', controlla)
      clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [utenteReale])

  // Per le pagine il P&C è lo Store del negozio scelto: store_id e store_nome sono
  // quelli del negozio attivo (il livello resta 'pc' per etichette e Gestione Account).
  const user = useMemo(() => {
    if (!multiNegozio(utenteReale)) return utenteReale
    const negozio = (utenteReale.negozi_gestiti || []).find(n => n.id === negozioId) || null
    return { ...utenteReale, store_id: negozio?.id ?? null, store_nome: negozio?.nome ?? null }
  }, [utenteReale, negozioId])

  const can = (livelli) => !!user && (livelli.includes(user.livello_accesso)
    || (multiNegozio(user) && livelli.includes('store')))

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, can, aggiornaSessione, cambiaNegozio, visualizzaCome, tornaAdmin }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
