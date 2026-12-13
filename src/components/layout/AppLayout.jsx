import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import SolaLettura, { SolaLetturaStoreManager } from './SolaLettura'
import { useAuth } from '../../context/AuthContext'
import './AppLayout.css'

// I popup automatici (notifiche EHS, scadenze, avvisi, trasferimenti, cancellazioni,
// eventi) sono disattivati per tutti: anche quelli già generati non vengono più mostrati.
export default function AppLayout() {
  const { user, tornaAdmin } = useAuth()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <div className={`app-layout ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <div
        className={`mobile-overlay ${mobileOpen ? 'visible' : ''}`}
        onClick={() => setMobileOpen(false)}
      />
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed(c => !c)}
        mobileOpen={mobileOpen}
      />
      {user?.sola_lettura && <SolaLettura user={user} />}
      {user?.livello_accesso === 'storemgr' && !user?.visualizza_come && <SolaLetturaStoreManager />}
      {user?.visualizza_come && (
        <>
          {/* Velo viola su tutta la pagina: si vede subito che è un'altra visualizzazione (sola lettura).
              Non blocca i clic, così si può navigare come la persona. */}
          <div aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 250, pointerEvents: 'none',
            background: 'rgba(139, 92, 246, 0.07)', boxShadow: 'inset 0 0 0 4px #7C3AED' }} />
          {/* Barra sempre in primo piano, in basso al centro, con il ritorno al profilo Admin. */}
          <div style={{ position: 'fixed', bottom: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 300,
            display: 'flex', alignItems: 'center', gap: 12, background: '#7C3AED', color: '#fff', padding: '8px 10px 8px 16px',
            borderRadius: 999, boxShadow: '0 6px 20px rgba(91, 33, 182, 0.35)', fontSize: 13, maxWidth: 'calc(100vw - 32px)' }}>
            <span>👁 Stai vedendo Kollegas come <strong>{user.nome_completo}</strong>
              {user.ruolo_nome ? ` · ${user.ruolo_nome}` : ''} — sola lettura, nessuna modifica</span>
            <button onClick={tornaAdmin} style={{ background: '#fff', color: '#5B21B6', border: 0, borderRadius: 999,
              padding: '5px 14px', fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' }}>↩ Torna Admin</button>
          </div>
        </>
      )}
      <div className="main-area">
        <Topbar onMenuToggle={() => setMobileOpen(o => !o)} />
        <main className="page-wrapper">
          <div className="page-content">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
