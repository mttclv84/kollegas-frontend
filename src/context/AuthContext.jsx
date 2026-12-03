import { createContext, useContext, useState, useEffect, useRef } from 'react'
import api from '../api/client'

const AuthContext = createContext(null)

// Logout automatico dopo 60 minuti senza uso (mouse, tastiera, tocco, scroll).
// L'ultima attività è salvata in localStorage, così vale per tutte le schede aperte
// e anche alla riapertura del browser.
const INATTIVITA_MS = 60 * 60 * 1000
const CHIAVE_ATTIVITA = 'ultima_attivita'
const EVENTI_ATTIVITA = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'wheel']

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

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const ultimaScrittura = useRef(0)

  useEffect(() => {
    const stored = localStorage.getItem('user')
    if (stored) {
      if (sessioneScaduta()) {
        localStorage.clear()
        try { sessionStorage.setItem('logout_inattivita', '1') } catch {}
      } else {
        segnaAttivita()
        setUser(JSON.parse(stored))
      }
    }
    setLoading(false)
  }, [])

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login/', { email, password })
    localStorage.setItem('access_token', data.access)
    localStorage.setItem('refresh_token', data.refresh)
    localStorage.setItem('user', JSON.stringify(data.user))
    segnaAttivita()
    setUser(data.user)
    return data.user
  }

  // Dopo il cambio password il backend chiude le vecchie sessioni e ne apre una nuova.
  const aggiornaSessione = (data) => {
    localStorage.setItem('access_token', data.access)
    localStorage.setItem('refresh_token', data.refresh)
    localStorage.setItem('user', JSON.stringify(data.user))
    segnaAttivita()
    setUser(data.user)
  }

  const logout = async () => {
    try {
      const refresh = localStorage.getItem('refresh_token')
      if (refresh) await api.post('/auth/logout/', { refresh })
    } catch {}
    localStorage.clear()
    setUser(null)
  }

  // Controllo inattività: registra l'attività (al massimo una scrittura ogni 30 s)
  // e ogni 30 s verifica se sono passati 60 minuti dall'ultima, in qualunque scheda.
  useEffect(() => {
    if (!user) return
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
  }, [user])

  const can = (livelli) => user && livelli.includes(user.livello_accesso)

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, can, aggiornaSessione }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
