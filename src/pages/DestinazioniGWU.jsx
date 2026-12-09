import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import TabellaDestinazioni from '../components/gwu/TabellaDestinazioni'
import { useAccessoGwu } from '../utils/gwu'

// Pagina degli Area Manager: solo le persone con esito positivo, per indicare il negozio di destinazione.
export default function DestinazioniGWU() {
  const accesso = useAccessoGwu()
  const { user } = useAuth()
  if (accesso === null) return <div className="loading-center"><div className="spinner" /></div>
  if (!accesso.destinazioni) return <Navigate to="/" replace />
  return (
    <div>
      <h1 className="page-title">Destinazioni GWU RA-TM</h1>
      <TabellaDestinazioni solaLettura={!!user?.sola_lettura} />
    </div>
  )
}
