import { useMemo, useState } from 'react'
import { RUOLI, cognomiArea, perArea, totaleDi } from '../../utils/matrix'
import { tdNum, thNum } from './GrandTotalMatrix'
import ManagerMatrix from './ManagerMatrix'

// Analytics Aree (17/12/2026): le Aree a confronto. Per ogni ruolo e per tutti i ruoli insieme,
// quanto è coperto il Team Ideal (persone / ideale) e lo scarto dal 100%; in fondo l'Italia.

const NOMI = { SM: 'SM', AM: 'AM', DM: 'DM', TM: 'TeM', VM: 'VM' }
const colore = (d) => (d === null ? '#9CA3AF' : d < 0 ? '#B91C1C' : d > 0 ? '#1D4ED8' : '#15803D')
const punti = (x) => Math.round(x * 100)
const fmtScarto = (p) => (p === null ? '—' : p === 0 ? '=' : `${p > 0 ? '+' : ''}${p}%`)

function copertura(t, schema, ruoli) {
  const ideale = ruoli.reduce((s, r) => s + (t.ideale[r] || 0), 0)
  const persone = ruoli.reduce((s, r) => s + (t[schema][r] || 0), 0)
  return ideale ? persone / ideale : null
}

// Sfondo leggero: più è lontano dal 100%, più si colora.
function sfondo(scarto) {
  if (scarto === null || scarto === 0) return undefined
  const forza = Math.min(Math.abs(scarto), 30) / 30
  const alfa = Math.round(8 + forza * 30).toString(16).padStart(2, '0')
  return `${scarto < 0 ? '#DC2626' : '#2563EB'}${alfa}`
}

function Cella({ cop, forte }) {
  const scarto = cop === null ? null : punti(cop) - 100
  return (
    <td style={{ ...tdNum, background: sfondo(scarto), padding: '4px 4px' }}>
      <div style={{ fontSize: forte ? 13.5 : 12.5, fontWeight: forte ? 800 : 600 }}>{cop === null ? '—' : `${punti(cop)}%`}</div>
      <div style={{ fontSize: 10, fontWeight: 700, color: colore(scarto) }}>{fmtScarto(scarto)}</div>
    </td>
  )
}

export default function AnalyticsAree({ dati, conteggi, onCompleanno, sola }) {
  const [schema, setSchema] = useState('operativo')
  const righe = useMemo(() => perArea(dati.negozi).map(a => ({
    ...a, t: totaleDi(a.negozi.map(n => conteggi[n.id])),
  })), [dati, conteggi])
  const italia = conteggi.totale
  const copItalia = Object.fromEntries([...RUOLI.map(r => [r, copertura(italia, schema, [r])]), ['tutti', copertura(italia, schema, RUOLI)]])

  const bottone = (k, t) => (
    <button key={k} className={`btn btn-sm ${schema === k ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setSchema(k)}>{t}</button>
  )
  return (
    <div className="card"><div className="card-body" style={{ display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 14 }}>📊 Analytics Aree</b>
        {bottone('operativo', 'Team operativo')}
        {bottone('completo', 'Team al completo')}
      </div>
      <p style={{ fontSize: 12, color: '#6B7280', margin: 0 }}>
        Ogni cella: quanto è coperto il Team Ideal (100% = al completo) e, sotto, lo scarto dal 100%:
        <span style={{ color: '#B91C1C', fontWeight: 700 }}> rosso</span> = mancano persone,
        <span style={{ color: '#1D4ED8', fontWeight: 700 }}> blu</span> = persone in più.
      </p>
      <div className="table-wrapper"><table style={{ fontSize: 12 }}>
        <thead><tr>
          <th>Area</th>
          {RUOLI.map(r => <th key={r} style={thNum}>{NOMI[r]}</th>)}
          <th style={{ ...thNum, borderLeft: '2px solid #CBD5E1' }}>Tutti i ruoli</th>
          <th style={thNum}>Persone / Ideale</th>
        </tr></thead>
        <tbody>
          {righe.map(a => {
            const tutti = copertura(a.t, schema, RUOLI)
            return (
              <tr key={a.numero}>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <b>{a.numero ? `Area ${a.numero}` : 'Senza area'}</b>
                  {cognomiArea(a) && <div style={{ fontSize: 11, color: '#6B7280' }}>{cognomiArea(a)}</div>}
                </td>
                {RUOLI.map(r => <Cella key={r} cop={copertura(a.t, schema, [r])} />)}
                <Cella cop={tutti} forte />
                <td style={{ ...tdNum, color: '#6B7280' }}>
                  {RUOLI.reduce((s, r) => s + a.t[schema][r], 0)} / {RUOLI.reduce((s, r) => s + a.t.ideale[r], 0)}
                </td>
              </tr>
            )
          })}
          <tr style={{ background: '#F3F4F6', fontWeight: 700 }}>
            <td>ITALIA</td>
            {RUOLI.map(r => <Cella key={r} cop={copItalia[r]} forte />)}
            <Cella cop={copItalia.tutti} forte />
            <td style={{ ...tdNum, color: '#6B7280' }}>
              {RUOLI.reduce((s, r) => s + italia[schema][r], 0)} / {RUOLI.reduce((s, r) => s + italia.ideale[r], 0)}
            </td>
          </tr>
        </tbody>
      </table></div>
      <ManagerMatrix dati={dati} onCompleanno={onCompleanno} sola={sola} />
    </div></div>
  )
}
