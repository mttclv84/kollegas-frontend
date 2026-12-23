import RetailAssistant from './pages/RetailAssistant'
import PinGate, { IngressoPin } from './components/gwu/PinGate'
import { createBrowserRouter, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import AppLayout from './components/layout/AppLayout'
import Login from './pages/Login'
import Calendario from './pages/Calendario'
import ElencoCorsi from './pages/ElencoCorsi'
import GestionePartecipanti from './pages/GestionePartecipanti'
import GestioneAccount from './pages/GestioneAccount'
import Report from './pages/Report'
import Mapping from './pages/Mapping'
import GestioneStore from './pages/GestioneStore'
import ConfigStore from './pages/ConfigStore'
import CatalogoAttivita from './pages/CatalogoAttivita'
import GestioneHost from './pages/GestioneHost'
import GestioneRuoli from './pages/GestioneRuoli'
import Completamento from './pages/Completamento'
import Development from './pages/Development'
import AuditLog from './pages/AuditLog'
import ComunicazioniEmail from './pages/ComunicazioniEmail'
import GestioneAree from './pages/GestioneAree'
import EccezioniCalendario from './pages/EccezioniCalendario'
import Stats from './pages/Stats'
import StatsEHS from './pages/StatsEHS'
import RichiesteModifica from './pages/RichiesteModifica'
import StoricoRichiesteEHS from './pages/StoricoRichiesteEHS'
import VariazioniMensili from './pages/VariazioniMensili'
import IscrizioniStore from './pages/IscrizioniStore'
import EHS from './pages/EHS'
import GestioneFornitoriEHS from './pages/GestioneFornitoriEHS'
import GestioneCorsiEHS from './pages/GestioneCorsiEHS'
import FormazioneObbligatoriaEHS from './pages/FormazioneObbligatoriaEHS'
import CorsiDisattivati from './pages/CorsiDisattivati'
import ArchivioDocumentiEHS from './pages/ArchivioDocumentiEHS'
import CambiaPassword from './pages/CambiaPassword'
import RichiesteResetPassword from './pages/RichiesteResetPassword'
import Guida from './pages/Guida'
import Assistenza from './pages/Assistenza'
import PercorsiGWU from './pages/PercorsiGWU'
import DestinazioniGWU from './pages/DestinazioniGWU'
import AnalyticsGWU from './pages/AnalyticsGWU'
import Matrix from './pages/Matrix'

function ProtectedRoute({ children, roles, paginaCambioPassword = false }) {
  const { user, loading, can } = useAuth()
  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (!user) return <Navigate to="/login" replace />
  if (user.deve_cambiare_password && !paginaCambioPassword) return <Navigate to="/cambia-password" replace />
  if (roles && !can(roles)) return <Navigate to="/" replace />
  return children
}

// Il livello 'fornitore' ha accesso solo alla sezione EHS (più Assistenza e Guida): qualunque altra rotta
// (comprese quelle senza `roles`, quindi altrimenti aperte a tutti) lo rimanda a /ehs.
// Admin EHS (13/12/2026): solo area EHS, Guida e Assistenza; più la pagina dei partecipanti
// di un'aula (/iscrizioni), che si apre dalle aule EHS. Il resto rimanda a /ehs.
const PAGINE_ADMIN_EHS = ['/guida', '/assistenza', '/iscrizioni']
function FornitoreGuard({ children }) {
  const { user } = useAuth()
  const location = useLocation()
  const path = location.pathname
  if (user?.livello_accesso === 'fornitore' && !path.startsWith('/ehs') && path !== '/assistenza' && path !== '/guida') {
    return <Navigate to="/ehs" replace />
  }
  if (user?.livello_accesso === 'admin_ehs' && !path.startsWith('/ehs') && !PAGINE_ADMIN_EHS.includes(path)) {
    return <Navigate to="/ehs" replace />
  }
  return children
}

export const router = createBrowserRouter([
  { path: '/login', element: <Login /> },
  { path: '/cambia-password', element: <ProtectedRoute paginaCambioPassword><CambiaPassword /></ProtectedRoute> },
  {
    path: '/',
    element: <ProtectedRoute><IngressoPin><FornitoreGuard><AppLayout /></FornitoreGuard></IngressoPin></ProtectedRoute>,
    children: [
      { index: true, element: <Calendario /> },
      // Area e HO vedono il calendario EHS in sola visione.
      { path: 'ehs', element: <PinGate area="ehs"><ProtectedRoute roles={['admin','admin_ehs','ho','area','store','base','fornitore']}><EHS /></ProtectedRoute></PinGate> },
      { path: 'ehs/fornitori', element: <PinGate area="ehs"><ProtectedRoute roles={['admin','admin_ehs','ho']}><GestioneFornitoriEHS /></ProtectedRoute></PinGate> },
      { path: 'ehs/corsi', element: <PinGate area="ehs"><ProtectedRoute roles={['admin','admin_ehs']}><GestioneCorsiEHS /></ProtectedRoute></PinGate> },
      { path: 'ehs/obblighi', element: <PinGate area="ehs"><ProtectedRoute roles={['admin','admin_ehs','ho','area','store','base','fornitore']}><FormazioneObbligatoriaEHS /></ProtectedRoute></PinGate> },
      { path: 'ehs/storico-richieste', element: <PinGate area="ehs"><ProtectedRoute roles={['admin','admin_ehs']}><StoricoRichiesteEHS /></ProtectedRoute></PinGate> },
      { path: 'ehs/richieste-modifica', element: <PinGate area="ehs"><ProtectedRoute roles={['admin','admin_ehs']}><RichiesteModifica ambito="ehs" /></ProtectedRoute></PinGate> },
      { path: 'corsi', element: <ElencoCorsi /> },
      { path: 'iscrizioni', element: <GestionePartecipanti /> },
      { path: 'account', element: <ProtectedRoute roles={['admin','ho','store']}><GestioneAccount /></ProtectedRoute> },
      { path: 'report', element: <Report /> },
      { path: 'mapping', element: <Mapping /> },
      { path: 'store', element: <ProtectedRoute roles={['admin']}><GestioneStore /></ProtectedRoute> },
      { path: 'store-config', element: <ProtectedRoute roles={['admin']}><ConfigStore /></ProtectedRoute> },
      { path: 'aree', element: <ProtectedRoute roles={['admin']}><GestioneAree /></ProtectedRoute> },
      { path: 'variazioni-mensili', element: <ProtectedRoute roles={['admin']}><VariazioniMensili /></ProtectedRoute> },
      { path: 'eccezioni', element: <ProtectedRoute roles={['admin']}><EccezioniCalendario /></ProtectedRoute> },
      { path: 'attivita', element: <ProtectedRoute roles={['admin','ho']}><CatalogoAttivita /></ProtectedRoute> },
      { path: 'host', element: <ProtectedRoute roles={['admin','ho']}><GestioneHost /></ProtectedRoute> },
      { path: 'ruoli', element: <ProtectedRoute roles={['admin','ho']}><GestioneRuoli /></ProtectedRoute> },
      { path: 'disattivati', element: <ProtectedRoute roles={['admin','admin_ehs','store']}><GestioneAccount mostraDisattivati={true} /></ProtectedRoute> },
      { path: 'ra-disattivati', element: <ProtectedRoute roles={['admin','admin_ehs','store']}><RetailAssistant disattivati key="ra-disattivati" /></ProtectedRoute> },
      { path: 'dettaglio-disattivati', element: <ProtectedRoute roles={['admin','admin_ehs']}><Report disattivati /></ProtectedRoute> },
      { path: 'ehs/archivio', element: <PinGate area="ehs"><ProtectedRoute roles={['admin','admin_ehs']}><ArchivioDocumentiEHS /></ProtectedRoute></PinGate> },
      { path: 'corsi-disattivati', element: <ProtectedRoute roles={['admin']}><CorsiDisattivati /></ProtectedRoute> },
      { path: 'completamento', element: <Completamento /> },
      { path: 'development', element: <ProtectedRoute roles={['admin','admin_ehs','ho','area']}><Development /></ProtectedRoute> },
      { path: 'audit', element: <ProtectedRoute roles={['admin']}><AuditLog /></ProtectedRoute> },
      { path: 'comunicazioni', element: <ProtectedRoute roles={['admin']}><ComunicazioniEmail /></ProtectedRoute> },
      { path: 'stats', element: <ProtectedRoute roles={['admin','ho','area']}><Stats /></ProtectedRoute> },
      { path: 'ehs/stats', element: <PinGate area="ehs"><ProtectedRoute roles={['admin','admin_ehs']}><StatsEHS /></ProtectedRoute></PinGate> },
      { path: 'richieste', element: <ProtectedRoute roles={['admin','ho']}><RichiesteModifica ambito="altro" /></ProtectedRoute> },
      { path: 'richieste-password', element: <ProtectedRoute roles={['admin', 'pcbp']}><RichiesteResetPassword /></ProtectedRoute> },
      { path: 'assistenza', element: <Assistenza /> },
      { path: 'guida', element: <ProtectedRoute roles={['admin','admin_ehs','ho','area','store','fornitore']}><Guida /></ProtectedRoute> },
      // Sezione riservata: le pagine stesse controllano l'accesso (sbloccato persona per persona dall'Admin).
      { path: 'gwu', element: <PinGate><PercorsiGWU key="percorsi" /></PinGate> },
      { path: 'gwu/destinazioni', element: <PinGate><DestinazioniGWU /></PinGate> },
      { path: 'gwu/full-list', element: <PinGate><PercorsiGWU fullList key="full-list" /></PinGate> },
      { path: 'gwu/storico', element: <Navigate to="/gwu/full-list" replace /> },
      { path: 'gwu/valutazioni', element: <Navigate to="/gwu/full-list" replace /> },
      // BP e SM (13/12/2026): al posto dello Storico GWU c'è la Full list (solo le persone partite dal proprio negozio).
      { path: 'gwu/valutazioni/storico', element: <Navigate to="/gwu/full-list" replace /> },
      { path: 'retail-assistant', element: <ProtectedRoute roles={['admin','admin_ehs','store']}><RetailAssistant key="ra" /></ProtectedRoute> },
      { path: 'ehs/retail-assistant', element: <Navigate to="/retail-assistant" replace /> },
      { path: 'gwu/analytics', element: <PinGate><AnalyticsGWU /></PinGate> },
      // Matrix (17/12/2026): la pagina controlla l'accesso (Admin, Area e chi sblocca l'Admin).
      { path: 'matrix', element: <PinGate><Matrix /></PinGate> },
      { path: 'mapping-previsionale', element: <PinGate><Mapping previsionale /></PinGate> },
      { path: 'iscrizioni-store', element: <ProtectedRoute roles={['store']}><IscrizioniStore /></ProtectedRoute> },
    ],
  },
  // Indirizzo inesistente (link vecchio o digitato male): si torna alla home.
  { path: '*', element: <Navigate to="/" replace /> },
])
