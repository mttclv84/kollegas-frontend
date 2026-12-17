import { useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { RUOLI, fmtPct, fmtSegno, percentuale, perArea, somma } from '../../utils/matrix'

// Foglio RECAP: Team Ideal, Team al completo, Team operativo e le due Vacancies, più uomini/donne.
const VISTE = [
  ['ideale', 'Team Ideal'],
  ['completo', 'Team al completo'],
  ['operativo', 'Team operativo'],
  ['vacCompleto', 'Vacancies team completo'],
  ['vacOperativo', 'Vacancies team operativo'],
  ['genere', 'Uomini / Donne'],
]
const SPIEGA = {
  ideale: 'Quante persone per ruolo dovrebbe avere ogni negozio: è la base di tutti i calcoli.',
  completo: 'Le persone di oggi, comprese le lunghe assenze.',
  operativo: 'Le persone di oggi senza le lunghe assenze.',
  vacCompleto: 'Team al completo meno Team Ideal: in rosso i posti scoperti, in blu le persone in più.',
  vacOperativo: 'Team operativo meno Team Ideal. A destra i GWU RA-TM in training e le lunghe assenze.',
  genere: 'Uomini (U) e donne (D) per ruolo, sul team al completo.',
}

const stileVac = (v) => ({
  fontWeight: v ? 700 : 400,
  color: v < 0 ? '#B91C1C' : v > 0 ? '#1D4ED8' : '#9CA3AF',
  background: v < 0 ? '#FEF2F2' : v > 0 ? '#EFF6FF' : undefined,
})

export const thNum = { textAlign: 'center', whiteSpace: 'nowrap' }
export const tdNum = { textAlign: 'center' }

function CellaIdeale({ negozio, ruolo, valore, admin, onSalvato }) {
  const [modifica, setModifica] = useState(null)
  if (!admin) return <td style={tdNum}>{valore}</td>
  if (modifica === null) {
    return <td style={{ ...tdNum, cursor: 'pointer' }} title="Clicca per cambiare" onClick={() => setModifica(String(valore))}>{valore}</td>
  }
  const salva = async () => {
    const v = Number(modifica)
    if (v === valore || modifica === '') { setModifica(null); return }
    try {
      const { data } = await api.patch(`/matrix/ideale/${negozio.id}/`, { [ruolo]: v })
      onSalvato(negozio.id, data); toast.success(`Team Ideal ${negozio.nome}: ${ruolo} ${v}`)
    } catch (e) { toast.error(e.response?.data?.detail || 'Salvataggio non riuscito.') }
    setModifica(null)
  }
  return (
    <td style={tdNum}>
      <input autoFocus type="number" min="0" max="99" value={modifica} onChange={e => setModifica(e.target.value)}
        onBlur={salva} onKeyDown={e => { if (e.key === 'Enter') salva(); if (e.key === 'Escape') setModifica(null) }}
        style={{ width: 44, textAlign: 'center', fontSize: 12.5 }} />
    </td>
  )
}

function RigaNegozio({ n, c, vista, admin, onIdeale }) {
  if (vista === 'genere') {
    const totU = RUOLI.reduce((t, r) => t + c.genere[r].U, 0)
    const totD = RUOLI.reduce((t, r) => t + c.genere[r].D, 0)
    return (
      <>
        {RUOLI.map(r => <td key={r} style={tdNum}>{c.genere[r].U} / {c.genere[r].D}</td>)}
        <td style={{ ...tdNum, fontWeight: 700 }}>{totU} / {totD}</td>
        <td style={tdNum}>{fmtPct(totU + totD ? totD / (totU + totD) : null)}</td>
      </>
    )
  }
  const valori = c[vista]
  const vac = vista.startsWith('vac')
  const tot = somma(valori)
  return (
    <>
      {RUOLI.map(r => vista === 'ideale' && n
        ? <CellaIdeale key={r} negozio={n} ruolo={r} valore={valori[r]} admin={admin} onSalvato={onIdeale} />
        : <td key={r} style={vac ? { ...tdNum, ...stileVac(valori[r]) } : tdNum}>{vac ? fmtSegno(valori[r]) : valori[r]}</td>)}
      <td style={vac ? { ...tdNum, ...stileVac(tot) } : { ...tdNum, fontWeight: 700 }}>{vac ? fmtSegno(tot) : tot}</td>
      {vac && <td style={{ ...tdNum, color: tot < 0 ? '#B91C1C' : '#374151' }}>{fmtPct(percentuale(tot, somma(c.ideale)))}</td>}
      {vista === 'vacOperativo' && <><td style={tdNum}>{c.gwu || ''}</td><td style={tdNum}>{c.longAbsence || ''}</td></>}
    </>
  )
}

export default function RecapMatrix({ dati, conteggi, admin, onIdeale }) {
  const [vista, setVista] = useState('ideale')
  const aree = perArea(dati.negozi)
  const vac = vista.startsWith('vac')
  return (
    <div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
        {VISTE.map(([k, t]) => (
          <button key={k} className={`btn btn-sm ${vista === k ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setVista(k)}>{t}</button>
        ))}
      </div>
      <p style={{ fontSize: 12.5, color: '#6B7280', margin: '0 0 10px' }}>
        {SPIEGA[vista]}{vista === 'ideale' && admin && ' Clicca un numero per cambiarlo.'}
      </p>
      <div className="table-wrapper"><table>
        <thead><tr>
          <th>Negozio</th>
          {RUOLI.map(r => <th key={r} style={thNum}>{r}{vista === 'genere' && <div style={{ fontWeight: 400, fontSize: 10.5 }}>U / D</div>}</th>)}
          <th style={thNum}>Totale</th>
          {vac && <th style={thNum} title="Vacancies sul Team Ideal">% vacancies</th>}
          {vista === 'vacOperativo' && <><th style={thNum} title="GWU RA-TM in training">GWU RA-TM</th><th style={thNum}>Long absence</th></>}
          {vista === 'genere' && <th style={thNum}>% donne</th>}
        </tr></thead>
        <tbody>
          {aree.map(a => (
            <FragmentArea key={a.numero} area={a} conteggi={conteggi} vista={vista} admin={admin} onIdeale={onIdeale} />
          ))}
          <tr style={{ background: '#1F3864', color: '#fff', fontWeight: 700 }}>
            <td>ITALIA</td>
            <RigaNegozio c={conteggi.totale} vista={vista} />
          </tr>
        </tbody>
      </table></div>
    </div>
  )
}

function FragmentArea({ area, conteggi, vista, admin, onIdeale }) {
  return (
    <>
      <tr><td colSpan={10} style={{ background: '#EEF2F8', fontWeight: 700, color: '#1F3864', fontSize: 12 }}>
        {area.numero ? `Area ${area.numero}` : 'Senza area'}{area.manager && <span style={{ fontWeight: 400 }}> · {area.manager}</span>}
      </td></tr>
      {area.negozi.map(n => (
        <tr key={n.id}>
          <td style={{ whiteSpace: 'nowrap' }}>{n.nome}</td>
          <RigaNegozio n={n} c={conteggi[n.id]} vista={vista} admin={admin} onIdeale={onIdeale} />
        </tr>
      ))}
    </>
  )
}
