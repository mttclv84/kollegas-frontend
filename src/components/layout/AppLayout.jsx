import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import SolaLettura from './SolaLettura'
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
      <div className="main-area">
        {user?.visualizza_come && (
          // Banner sempre visibile mentre l'Admin guarda Kollegas come un'altra persona.
          <div style={{ position: 'sticky', top: 0, zIndex: 50, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
            background: '#7C3AED', color: '#fff', padding: '7px 16px', fontSize: 13 }}>
            <span>👁 Stai vedendo Kollegas come <strong>{user.nome_completo}</strong>
              {user.ruolo_nome ? ` · ${user.ruolo_nome}` : ''}{user.store_nome ? ` · ${user.store_nome}` : ''} — sola lettura</span>
            <button onClick={tornaAdmin} style={{ marginLeft: 'auto', background: '#fff', color: '#5B21B6', border: 0, borderRadius: 6,
              padding: '4px 12px', fontWeight: 700, cursor: 'pointer' }}>↩ Torna Admin</button>
          </div>
        )}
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
