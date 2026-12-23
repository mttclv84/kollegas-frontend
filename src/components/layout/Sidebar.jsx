import { useState, useEffect } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth, ETICHETTA_LIVELLO } from '../../context/AuthContext'
import api, { EVENTO_AGGIORNA_PALLINI } from '../../api/client'
import kollegalogo from '../../assets/kollegas-logo.jpeg'
import EhsIcon from './EhsIcon'
import { svuotaCacheGwu, useAccessoGwu } from '../../utils/gwu'
import { usePromemoriaAdmin } from '../../utils/promemoria'
import './Sidebar.css'

const NAV_ITEMS = [
  {
    group: 'EHS',
    adminEhs: true,
    icon: <EhsIcon nome="casco" />,
    roles: ['admin', 'admin_ehs', 'ho', 'area', 'store', 'base', 'fornitore'],
    className: 'nav-item-ehs',
    children: [
      // lockedRoles: la voce resta visibile ma con lucchetto e non cliccabile.
      // evidenza: rosso scuro pieno, per far risaltare le due voci principali dell'area EHS.
      { to: '/ehs', label: 'EHS Calendar & Aule', icon: <EhsIcon nome="calendario" />, evidenza: true, roles: ['admin', 'admin_ehs', 'ho', 'area', 'store', 'base', 'fornitore'] },
      { to: '/ehs/fornitori', label: 'Fornitori EHS', icon: <EhsIcon nome="fornitori" />, roles: ['admin', 'admin_ehs', 'ho'] },
      { to: '/ehs/corsi', label: 'Tabella Corsi EHS', icon: <EhsIcon nome="corsi" />, roles: ['admin', 'admin_ehs'] },
      { to: '/ehs/obblighi', label: 'Panel Formazione EHS', icon: <EhsIcon nome="obblighi" />, evidenza: true, roles: ['admin', 'admin_ehs', 'ho', 'area', 'store', 'base', 'fornitore'] },
      { to: '/ehs/stats', label: 'Stats EHS', icon: <EhsIcon nome="stats" />, roles: ['admin', 'admin_ehs'] },
      { to: '/ehs/archivio', label: 'Archivio documenti EHS', icon: <EhsIcon nome="archivio" />, roles: ['admin', 'admin_ehs'], archivioBadge: true },
      { to: '/ehs/richieste-modifica', label: 'Richieste di modifica EHS', icon: <EhsIcon nome="richieste" />, roles: ['admin', 'admin_ehs'], inserimentiBadge: true },
      // Le richieste già decise: l'Admin vede quelle di Admin e EHS Admin, l'EHS Admin solo le sue.
      { to: '/ehs/storico-richieste', label: 'Storico richieste EHS', icon: <EhsIcon nome="storico" />, roles: ['admin', 'admin_ehs'] },
    ],
  },
  { divider: true },
  { to: '/', label: 'Calendario', icon: '📅', roles: ['admin', 'admin_ehs', 'ho', 'area', 'store', 'base'] },
  { to: '/corsi', label: 'Elenco Attività', icon: '📝', roles: ['admin', 'admin_ehs', 'ho', 'store'] },
  {
    group: 'Report',
    icon: '📊',
    roles: ['admin', 'admin_ehs', 'ho', 'area', 'store'],
    children: [
      { to: '/completamento', label: '% Completamento', icon: '📈', roles: ['admin', 'admin_ehs', 'ho', 'area', 'store'] },
      { to: '/iscrizioni-store', label: 'Iscrizioni',   icon: '📋', roles: ['store'] },
      { to: '/report',       label: 'Dettaglio',        icon: '🔍', roles: ['admin', 'admin_ehs', 'ho', 'area', 'store'] },
      { to: '/mapping',       label: 'Mapping',          icon: '🗂️', roles: ['admin', 'admin_ehs', 'ho', 'area', 'store'] },
    ],
  },
  { to: '/development',   label: 'Development',      icon: '🚀', roles: ['admin', 'admin_ehs', 'ho', 'area'] },
  // Area Riservata: sezioni sbloccate dall'Admin persona per persona.
  // Percorsi GWU: chi ha l'accesso (gwu); gli Area Manager vedono solo le Destinazioni.
  {
    group: 'Area Riservata',
    icon: '🔐',
    children: [
      { to: '/gwu',              label: 'Percorsi GWU RA-TM', icon: '🌱', gwu: 'sezione', gwuBadge: true },
      { to: '/gwu/full-list',    label: 'Full list GWU',      icon: '🗂️', gwu: 'full_list', valutaBadge: true },
      { to: '/gwu/destinazioni', label: 'Destinazioni GWU',   icon: '📍', gwu: 'solo_destinazioni' },
      // P&C BP e SM (13/12/2026): le valutazioni sono dentro la Full list (solo il negozio scelto); niente voce a parte.
      // Analytics: Admin, Area Manager, HO e le persone che l'Admin aggiunge (sola consultazione).
      { to: '/gwu/analytics', label: 'Analytics GWU', icon: '📊', gwu: 'analytics' },
      // Matrix (17/12/2026): Team Ideal, team attuali, vacancies, simulazioni. Admin, Area e chi sblocca l'Admin.
      { to: '/matrix', label: 'Matrix', icon: '🧩', gwu: 'matrix' },
      // Mapping previsionale (18/12/2026): il Mapping a una data futura. Admin e chi sblocca l'Admin.
      { to: '/mapping-previsionale', label: 'Mapping previsionale', icon: '🔮', gwu: 'mapping_prev' },
    ],
  },
  { divider: true },
  {
    group: 'Gestione',
    icon: '⚙️',
    roles: ['admin', 'admin_ehs', 'ho', 'store'],
    children: [
      { to: '/account',      label: 'Gestione Account',   icon: '👤', roles: ['admin', 'ho', 'store'], accountBadge: true },
      { to: '/retail-assistant', label: 'Retail Assistant', icon: '👥', roles: ['admin', 'admin_ehs', 'store'] },
      { to: '/attivita',     label: 'Catalogo Attività',  icon: '🎓', roles: ['admin', 'ho'] },
      { to: '/store',        label: 'Gestione Store',     icon: '🏪', roles: ['admin'] },
      { to: '/store-config', label: 'Gestione Cluster', icon: '⚙️', roles: ['admin'] },
      { to: '/aree',         label: 'Gestione Aree',     icon: '🗺️', roles: ['admin'] },
      { to: '/host',         label: 'Gestione Host',      icon: '🎤', roles: ['admin', 'ho'] },
      { to: '/ruoli',        label: 'Gestione Ruoli',     icon: '🏷️', roles: ['admin'] },
      // Dimessi, crescite e trasferimenti di inizio mese, da Excel (13/12/2026).
      { to: '/variazioni-mensili', label: 'Variazioni mensili', icon: '🗓️', roles: ['admin'] },
    ],
  },
  { divider: true },
  { to: '/eccezioni',        label: 'Eccezioni Calendario',  icon: '📌', roles: ['admin'] },
  { to: '/richieste',        label: 'Richieste di Modifica', icon: '🔔', roles: ['admin', 'ho'], alertBadge: true },
  { to: '/richieste-password', label: 'Richieste reset password', icon: '🔑', roles: ['admin', 'pcbp'], resetBadge: true },
  { to: '/audit',            label: 'Audit Log',              icon: '📋', roles: ['admin'] },
  { to: '/comunicazioni',    label: 'Comunicazioni email',    icon: '✉️', roles: ['admin'] },
  { to: '/guida',            label: 'Guida',                  icon: '📘', adminEhs: true, roles: ['admin', 'admin_ehs', 'ho', 'area', 'store', 'fornitore'] },
  { to: '/assistenza',       label: 'Assistenza',             icon: '🛟', adminEhs: true, roles: ['admin', 'admin_ehs', 'ho', 'area', 'store', 'fornitore'], assistenzaBadge: true },
  // Admin EHS ha solo le Stats EHS (gruppo EHS), che non si sommano a queste.
  { to: '/stats',            label: 'Stats',                  icon: '📊', roles: ['admin', 'ho', 'area'] },
  {
    group: 'Disattivati',
    icon: '🚫',
    roles: ['admin', 'admin_ehs', 'store'],
    children: [
      { to: '/disattivati',       label: 'Account disattivati', icon: <span className="icona-barrata">👤</span>, roles: ['admin', 'admin_ehs', 'store'] },
      { to: '/ra-disattivati',    label: 'RA disattivati',      icon: <span className="icona-barrata">👥</span>, roles: ['admin', 'admin_ehs', 'store'] },
      { to: '/dettaglio-disattivati', label: 'Dettaglio disattivati', icon: <span className="icona-barrata">🔍</span>, roles: ['admin', 'admin_ehs'] },
      // Corsi EHS e attività del catalogo disattivati: solo Admin generale.
      { to: '/corsi-disattivati', label: 'Corsi disattivati',   icon: <span className="icona-barrata">🎓</span>, roles: ['admin'] },
    ],
  },
]

export default function Sidebar({ collapsed, onToggle, mobileOpen }) {
  const { user, logout, can: puo } = useAuth()
  // `giro` cambia dopo ogni modifica riuscita: tutti i pallini rossi si ricontrollano subito
  // (es. dopo "Visto" o dopo aver deciso una richiesta il pallino sparisce senza ricaricare).
  const [giro, setGiro] = useState(0)
  useEffect(() => {
    const aggiorna = () => { svuotaCacheGwu(); setGiro(n => n + 1) }
    window.addEventListener(EVENTO_AGGIORNA_PALLINI, aggiorna)
    return () => window.removeEventListener(EVENTO_AGGIORNA_PALLINI, aggiorna)
  }, [])
  const accessoGwu = useAccessoGwu(giro)
  // P&C BP: persone con VALUTA aperto nel negozio scelto → pallino sulla Full list GWU.
  const [daValutare, setDaValutare] = useState(0)
  useEffect(() => {
    if (!accessoGwu?.valutazioni || !['pcbp', 'storemgr'].includes(user?.livello_accesso)) { setDaValutare(0); return }
    api.get('/gwu/valutazioni/').then(({ data }) => setDaValutare(data.filter(r => r.valuta_ra || r.valuta_tm).length))
      .catch(() => setDaValutare(0))
  }, [accessoGwu?.valutazioni, user?.livello_accesso, giro])
  // Le voci GWU dipendono dall'accesso concesso dall'Admin, non dal livello.
  const can = (roles, voce) => {
    if (voce?.gwu === 'sezione') return !!accessoGwu?.sezione
    if (voce?.gwu === 'full_list') return !!accessoGwu?.full_list
    if (voce?.gwu === 'solo_destinazioni') return !!accessoGwu?.destinazioni && !accessoGwu?.sezione
    if (voce?.gwu === 'bp') return !!accessoGwu?.valutazioni
    if (voce?.gwu === 'analytics') return !!accessoGwu?.analytics
    if (voce?.gwu === 'matrix') return !!accessoGwu?.matrix
    if (voce?.gwu === 'mapping_prev') return !!accessoGwu?.mapping_previsionale
    return puo(roles)
  }
  const location = useLocation()
  // Gruppi del menu: aperto solo quello della pagina in cui sei. Quando esci da un gruppo
  // (vai in una pagina che non ne fa parte) si richiude da solo; all'accesso partono tutti chiusi.
  const gruppoDellaPagina = (path) => (NAV_ITEMS.find(item => item.group &&
    item.children.some(c => path === c.to || (c.to !== '/' && path.startsWith(c.to + '/'))))?.group)
  const [openGroups, setOpenGroups] = useState(() => {
    const g = gruppoDellaPagina(location.pathname)
    return g ? { [g]: true } : {}
  })
  useEffect(() => {
    const g = gruppoDellaPagina(location.pathname)
    setOpenGroups(g ? { [g]: true } : {})
  }, [location.pathname])
  const [pendingCount, setPendingCount] = useState(0)
  const [accountBadge, setAccountBadge] = useState(0)
  // Promemoria archivio mensile: documenti EHS dei mesi precedenti ancora in Kollegas.
  const [archivioBadge, setArchivioBadge] = useState(0)
  const [resetBadge, setResetBadge] = useState(0)
  // Inserimenti manuali di formazione EHS chiesti dagli store, da approvare.
  const [inserimentiBadge, setInserimentiBadge] = useState(0)

  // Disattivazioni di attività chieste dagli HO, da approvare: pallino su Richieste di Modifica.
  const [disattivazioniBadge, setDisattivazioniBadge] = useState(0)
  // Assistenza: richieste nuove per l'Admin, risposte non lette per gli altri.
  const [assistenzaBadge, setAssistenzaBadge] = useState(0)
  // Admin: richieste in attesa in qualunque sezione → pallino anche su Richieste di Modifica.
  const promemoria = usePromemoriaAdmin(!!user && !user.sola_lettura && can(['admin']), `${location.pathname}|${giro}`)

  useEffect(() => {
    if (!user || user.sola_lettura) return
    api.get('/assistenza/contatori/').then(({ data }) => setAssistenzaBadge(data.da_vedere || 0)).catch(() => {})
  }, [user, location.pathname, giro])

  useEffect(() => {
    // Il P&C BP vede le richieste di reset dei suoi negozi (23/12/2026).
    if (user?.livello_accesso === 'pcbp') {
      api.get('/richieste-reset-password/').then(({ data }) => setResetBadge(data.length)).catch(() => {})
      return
    }
    if (!user || !can(['admin'])) return
    api.get('/richieste-reset-password/').then(({ data }) => setResetBadge(data.length)).catch(() => {})
    // Disattivazioni di attività + eliminazioni di documenti chieste dai negozi (17/12/2026).
    Promise.all([
      api.get('/richieste-disattivazione-attivita/').then(({ data }) => data.length).catch(() => 0),
      api.get('/richieste-eliminazione-documenti/').then(({ data }) => data.length).catch(() => 0),
    ]).then(([a, b]) => setDisattivazioniBadge(a + b))
  }, [user, location.pathname, giro])

  useEffect(() => {
    if (!user || !can(['admin', 'admin_ehs'])) return
    api.get('/ehs/archivio-documenti/')
      .then(({ data }) => setArchivioBadge(data.esportazione_aperta ? 0 : (data.mesi_precedenti || 0)))
      .catch(() => {})
  }, [user, location.pathname === '/ehs/archivio', giro])

  useEffect(() => {
    if (!user || !can(['admin', 'admin_ehs'])) return
    api.get('/ehs/richieste-inserimento/', { params: { stato: 'pending' } })
      .then(({ data }) => setInserimentiBadge(data.length)).catch(() => {})
  }, [user, location.pathname, giro])

  useEffect(() => {
    if (!user || !can(['admin', 'ho'])) return
    // Pallino: richieste in attesa + richieste sulle proprie formazioni gestite da altri, non ancora viste.
    const fetch = () => {
      Promise.all([
        api.get('/richieste-cancellazione/', { params: { stato: 'pending' } }).then(({ data }) => data.length).catch(() => 0),
        api.get('/richieste-cancellazione/', { params: { da_vedere: 1 } }).then(({ data }) => data.length).catch(() => 0),
      ]).then(([attesa, daVedere]) => setPendingCount(attesa + daVedere))
    }
    fetch()
    const timer = setInterval(fetch, 3600000)
    return () => clearInterval(timer)
  }, [user, location.pathname, giro])

  useEffect(() => {
    if (!user || !can(['admin', 'ho'])) return
    const fetch = () => {
      api.get('/account-badge/')
        .then(({ data }) => setAccountBadge(data.count || 0))
        .catch(() => {})
    }
    fetch()
    const timer = setInterval(fetch, 3600000)
    return () => clearInterval(timer)
  }, [user, location.pathname, giro])

  const toggleGroup = (name) =>
    setOpenGroups(prev => ({ ...prev, [name]: !prev[name] }))

  const isGroupActive = (children) =>
    children.some(c => location.pathname === c.to || location.pathname.startsWith(c.to + '/'))

  // Admin EHS (13/12/2026): solo il gruppo EHS (sempre aperto), Guida e Assistenza.
  const soloEhs = user?.livello_accesso === 'admin_ehs'
  // Rimuove i divider "orfani" (senza contenuto visibile prima/dopo per il ruolo corrente)
  const visibleNavItems = NAV_ITEMS
    .filter(item => item.divider || !soloEhs || item.adminEhs)
    .filter(item => item.divider || (item.group ? item.children.some(c => can(c.roles, c)) : can(item.roles, item)))
    .filter((item, i, arr) => !item.divider || (i > 0 && i < arr.length - 1 && !arr[i - 1].divider))

  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
      <div className="sidebar-logo">
        {collapsed
          ? <img src={kollegalogo} alt="Kollegas" style={{ width: 36, height: 36, objectFit: 'contain', borderRadius: 6 }} />
          : <img src={kollegalogo} alt="Kollegas" style={{ width: 130, objectFit: 'contain' }} />
        }
      </div>

      <nav className="sidebar-nav">
        {visibleNavItems.map((item, idx) => {

          // ── Divider ──
          if (item.divider) {
            return <div key={`divider-${idx}`} className="nav-divider" />
          }

          // ── Group ──
          if (item.group) {
            const visibleChildren = item.children.filter(c => can(c.roles, c))
            if (visibleChildren.length === 0) return null
            const active = isGroupActive(visibleChildren)
            // Per l'Admin EHS il gruppo EHS resta sempre aperto, senza + / −.
            const sempreAperto = soloEhs && item.group === 'EHS'
            const open = sempreAperto || !!openGroups[item.group]

            return (
              <div key={item.group} className="nav-group" data-group={item.group}>
                <button
                  className={`nav-group-header ${active ? 'active' : ''} ${item.className || ''}`.trim()}
                  onClick={() => !collapsed && !sempreAperto && toggleGroup(item.group)}
                  title={collapsed ? item.group : undefined}
                >
                  <span className="nav-icon">{item.icon}</span>
                  {!collapsed && (
                    <>
                      <span className="nav-label">{item.group}</span>
                      {visibleChildren.every(c => c.lockedRoles && can(c.lockedRoles)) && <span className="nav-lock">🔒</span>}
                      {/* + apre il gruppo, − lo chiude */}
                      {!sempreAperto && (
                        <span className="nav-group-chevron" aria-label={open ? 'Chiudi' : 'Apri'}>
                          <span className="nav-chevron-icon">{open ? '−' : '+'}</span>
                        </span>
                      )}
                    </>
                  )}
                </button>

                {(open || collapsed) && (
                  <div className={`nav-group-children ${collapsed ? 'collapsed-children' : ''}`}>
                    {visibleChildren.map(child => {
                      const hasAccBadge = (child.accountBadge && accountBadge > 0 && can(['admin', 'ho']))
                        || (child.archivioBadge && archivioBadge > 0)
                        || (child.inserimentiBadge && inserimentiBadge > 0)
                        || (child.gwuBadge && (accessoGwu?.sblocchi_in_attesa || 0) > 0)
                        || (child.valutaBadge && daValutare > 0)
                      if (child.lockedRoles && can(child.lockedRoles)) {
                        return (
                          <span
                            key={child.to}
                            className="nav-item nav-child nav-locked"
                            title="Sezione non ancora disponibile per il tuo ruolo"
                            aria-disabled="true"
                          >
                            <span className="nav-icon">{child.icon}</span>
                            {!collapsed && <span className="nav-label">{child.label}</span>}
                            <span className="nav-lock">🔒</span>
                          </span>
                        )
                      }
                      return (
                        <NavLink
                          key={child.to}
                          to={child.to}
                          end={['/', '/gwu', '/gwu/valutazioni'].includes(child.to)}
                          className={({ isActive }) =>
                            `nav-item nav-child ${isActive ? 'active' : ''} ${child.evidenza ? 'nav-ehs-evidenza' : ''}`.trim()
                          }
                          title={collapsed ? child.label : undefined}
                          style={{ position: 'relative' }}
                        >
                          <span className="nav-icon">{child.icon}</span>
                          {!collapsed && (
                            <span className="nav-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              {child.label}
                              {hasAccBadge && (
                                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#EF4444', flexShrink: 0, display: 'inline-block' }} />
                              )}
                            </span>
                          )}
                          {collapsed && hasAccBadge && (
                            <span style={{ position: 'absolute', top: 6, right: 6, width: 8, height: 8, borderRadius: '50%', background: '#EF4444' }} />
                          )}
                        </NavLink>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          }

          // ── Flat item ──
          if (!can(item.roles, item)) return null
          const hasBadge = (item.alertBadge && (pendingCount > 0 || disattivazioniBadge > 0 || promemoria.length > 0)) || (item.resetBadge && resetBadge > 0)
            || (item.assistenzaBadge && assistenzaBadge > 0 && location.pathname !== '/assistenza')
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''} ${item.className || ''}`.trim()}
              title={collapsed ? item.label : undefined}
              style={{ position: 'relative' }}
            >
              <span className="nav-icon">{item.icon}</span>
              {!collapsed && (
                <span className="nav-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {item.label}
                  {hasBadge && (
                    <span style={{
                      width: 8, height: 8, borderRadius: '50%',
                      background: '#EF4444', flexShrink: 0, display: 'inline-block',
                    }} />
                  )}
                </span>
              )}
              {collapsed && hasBadge && (
                <span style={{
                  position: 'absolute', top: 6, right: 6,
                  width: 8, height: 8, borderRadius: '50%', background: '#EF4444',
                }} />
              )}
            </NavLink>
          )
        })}
      </nav>

      <div className="sidebar-footer">
        {!collapsed && user && (
          <div className="user-info">
            <div className="user-avatar">{user.nome_completo?.[0] || '?'}</div>
            <div className="user-details">
              <span className="user-name">{user.nome_completo}</span>
              <span className="user-role">{user.sola_lettura ? 'GUEST' : ETICHETTA_LIVELLO[user.livello_accesso] || user.livello_accesso.toUpperCase()}</span>
            </div>
          </div>
        )}
        {!user?.sola_lettura && (
          <NavLink to="/cambia-password" className="logout-btn" title="Cambia password" style={{ textDecoration: 'none' }}>🔑</NavLink>
        )}
        <button
          className="logout-btn"
          onClick={() => window.confirm('Vuoi effettuare il logout?') && logout()}
          title="Logout"
        >🚪</button>
      </div>

      <button className="sidebar-toggle" onClick={onToggle}>
        {collapsed ? '→' : '←'}
      </button>
    </aside>
  )
}
