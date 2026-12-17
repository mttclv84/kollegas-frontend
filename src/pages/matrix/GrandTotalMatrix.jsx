import { useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { RUOLI, fmtPct, fmtSegno, somma } from '../../utils/matrix'
import './GrandTotalMatrix.css'

// Grand Total (foglio RECAP del file Mapping Manager): ruoli in riga, negozi in colonna, totale Italia.
// La base è sempre il Team operativo; i filtri aggiungono in piccolo, nella stessa cella,
// i numeri degli altri schemi. Sotto, il Team Ideal in grigio, solo da leggere.

export const thNum = { textAlign: 'center', whiteSpace: 'nowrap' }
export const tdNum = { textAlign: 'center' }

const NOMI = { SM: 'SM', AM: 'AM', DM: 'DM', TM: 'TeM', VM: 'VM' }

const FILTRI = [
  { k: 'completo', t: 'Team al completo', sigla: 'C', colore: '#7C3AED', segno: false },
  { k: 'vacCompleto', t: 'Vacancies team al completo', sigla: 'VC', colore: '#C2410C', segno: true },
  { k: 'vacOperativo', t: 'Vacancies team operativo', sigla: 'VO', colore: '#0F766E', segno: true },
  { k: 'genere', t: 'Uomini / Donne', sigla: 'U/D', colore: '#6B7280', segno: false },
]

const coloreVal = (v) => (v < 0 ? '#B91C1C' : v > 0 ? '#1D4ED8' : '#9CA3AF')

// Il valore di uno schema per un ruolo ('RETAIL' = totale dei ruoli).
function valore(c, schema, ruolo) {
  if (schema === 'genere') {
    const g = ruolo === 'RETAIL'
      ? RUOLI.reduce((t, r) => ({ U: t.U + c.genere[r].U, D: t.D + c.genere[r].D }), { U: 0, D: 0 })
      : c.genere[ruolo]
    return `${g.U}/${g.D}`
  }
  return ruolo === 'RETAIL' ? somma(c[schema]) : c[schema][ruolo]
}

function Chip({ f, v }) {
  return (
    <span title={f.t} style={{
      display: 'inline-flex', gap: 1, alignItems: 'baseline', fontSize: 9, lineHeight: 1.2,
      border: `1px solid ${f.colore}55`, borderRadius: 3, padding: '0 2px', whiteSpace: 'nowrap', background: '#fff',
    }}>
      <span style={{ color: f.colore, fontWeight: 700 }}>{f.sigla}</span>
      <span style={{ color: f.segno ? coloreVal(v) : '#374151', fontWeight: f.segno && v ? 700 : 500 }}>
        {f.segno ? fmtSegno(v) : v}
      </span>
    </span>
  )
}

function Cella({ c, ruolo, attivi, forte }) {
  return (
    <td style={{ ...tdNum, verticalAlign: 'top', fontWeight: forte ? 700 : 400 }}>
      <div style={{ fontSize: 12 }}>{valore(c, 'operativo', ruolo)}</div>
      {attivi.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, marginTop: 1 }}>
          {attivi.map(f => <Chip key={f.k} f={f} v={valore(c, f.k, ruolo)} />)}
        </div>
      )}
    </td>
  )
}

const stickyTh = { position: 'sticky', left: 0, zIndex: 1 }

function IntestazioneNegozi({ negozi, sfondo, colore }) {
  return (
    <thead><tr>
      <th style={{ ...stickyTh, background: sfondo, color: colore }}>Ruolo</th>
      {negozi.map(n => (
        <th key={n.id} style={{ ...thNum, background: sfondo, color: colore }} title={n.nome}>
          <div>{n.codice || ''}</div>
          <div style={{ fontWeight: 400, fontSize: 8.5, maxWidth: 34, overflow: 'hidden', textOverflow: 'clip' }}>{(n.nome || '').replace(/^Primark\s+/i, '').slice(0, 6)}</div>
        </th>
      ))}
      <th style={{ ...thNum, background: sfondo, color: colore }}>TOTAL</th>
      <th style={{ ...thNum, background: sfondo, color: colore }} title="Peso di DM e TeM sul totale DM + TeM">%</th>
    </tr></thead>
  )
}

function TeamOperativo({ negozi, conteggi, attivi }) {
  const t = conteggi.totale
  const dmTm = t.operativo.DM + t.operativo.TM
  return (
    <div className="table-wrapper"><table className="gt-compatta">
      <IntestazioneNegozi negozi={negozi} sfondo="#1F3864" colore="#fff" />
      <tbody>
        {['RETAIL', ...RUOLI].map(r => {
          const retail = r === 'RETAIL'
          const bg = retail ? '#EEF2F8' : undefined
          return (
            <tr key={r} style={{ background: bg }}>
              <td style={{ ...stickyTh, background: bg || '#fff', fontWeight: 700, color: '#1F3864' }}>{retail ? 'RETAIL' : NOMI[r]}</td>
              {negozi.map(n => <Cella key={n.id} c={conteggi[n.id]} ruolo={r} attivi={attivi} forte={retail} />)}
              <Cella c={t} ruolo={r} attivi={attivi} forte />
              <td style={{ ...tdNum, color: '#6B7280', fontSize: 10 }}>
                {(r === 'DM' || r === 'TM') && dmTm ? fmtPct(t.operativo[r] / dmTm) : ''}
              </td>
            </tr>
          )
        })}
        {[['gwu', 'GWU', 'GWU RA-TM in training'], ['longAbsence', 'Long abs.', 'Long absence']].map(([k, t2, spiega]) => (
          <tr key={k} style={{ color: '#6B7280', fontSize: 10.5 }}>
            <td style={{ ...stickyTh, background: '#fff', fontStyle: 'italic', whiteSpace: 'nowrap' }} title={spiega}>{t2}</td>
            {negozi.map(n => <td key={n.id} style={tdNum}>{conteggi[n.id][k] || ''}</td>)}
            <td style={{ ...tdNum, fontWeight: 700 }}>{t[k]}</td>
            <td />
          </tr>
        ))}
      </tbody>
    </table></div>
  )
}

function CellaIdeale({ negozio, ruolo, valore: v, modifica, onSalvato }) {
  const [testo, setTesto] = useState(null)
  if (!modifica || ruolo === 'RETAIL') return <td style={{ ...tdNum, fontWeight: ruolo === 'RETAIL' ? 700 : 400 }}>{v}</td>
  if (testo === null) {
    return <td style={{ ...tdNum, cursor: 'pointer', textDecoration: 'underline dotted' }} title="Clicca per cambiare" onClick={() => setTesto(String(v))}>{v}</td>
  }
  const salva = async () => {
    const nuovo = Number(testo)
    if (testo === '' || nuovo === v) { setTesto(null); return }
    try {
      const { data } = await api.patch(`/matrix/ideale/${negozio.id}/`, { [ruolo]: nuovo })
      onSalvato(negozio.id, data); toast.success(`Team Ideal ${negozio.nome}: ${NOMI[ruolo]} ${nuovo}`)
    } catch (e) { toast.error(e.response?.data?.detail || 'Salvataggio non riuscito.') }
    setTesto(null)
  }
  return (
    <td style={tdNum}>
      <input autoFocus type="number" min="0" max="99" value={testo} onChange={e => setTesto(e.target.value)}
        onBlur={salva} onKeyDown={e => { if (e.key === 'Enter') salva(); if (e.key === 'Escape') setTesto(null) }}
        style={{ width: 30, textAlign: 'center', fontSize: 11, padding: 0 }} />
    </td>
  )
}

function TeamIdeal({ negozi, conteggi, admin, onIdeale }) {
  const [modifica, setModifica] = useState(false)
  const t = conteggi.totale.ideale
  const dmTm = t.DM + t.TM
  return (
    <div style={{ marginTop: 14, opacity: modifica ? 1 : 0.75 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
        <h3 style={{ margin: 0, fontSize: 14, color: '#6B7280' }}>Team Ideal <span style={{ fontWeight: 400, fontSize: 12 }}>· solo lettura, è il riferimento delle vacancies</span></h3>
        {admin && (
          <button className="btn btn-ghost btn-sm" style={{ fontSize: 11.5 }} onClick={() => setModifica(m => !m)}>
            {modifica ? '✓ Fine modifica' : '✏️ Modifica (Admin)'}
          </button>
        )}
      </div>
      <div className="table-wrapper"><table className="gt-compatta" style={{ color: '#9CA3AF', background: '#FAFAFA' }}>
        <IntestazioneNegozi negozi={negozi} sfondo="#E5E7EB" colore="#6B7280" />
        <tbody>
          {['RETAIL', ...RUOLI].map(r => (
            <tr key={r}>
              <td style={{ ...stickyTh, background: '#FAFAFA', fontWeight: 700 }}>{r === 'RETAIL' ? 'RETAIL' : NOMI[r]}</td>
              {negozi.map(n => (
                <CellaIdeale key={n.id} negozio={n} ruolo={r} modifica={modifica}
                  valore={r === 'RETAIL' ? somma(n.ideale) : n.ideale[r]} onSalvato={onIdeale} />
              ))}
              <td style={{ ...tdNum, fontWeight: 700 }}>{r === 'RETAIL' ? somma(t) : t[r]}</td>
              <td style={{ ...tdNum, fontSize: 10 }}>{(r === 'DM' || r === 'TM') && dmTm ? fmtPct(t[r] / dmTm) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </div>
  )
}

export default function GrandTotalMatrix({ dati, conteggi, admin, onIdeale }) {
  const [attivi, setAttivi] = useState([])
  const negozi = [...dati.negozi].sort((a, b) => String(a.codice || '').localeCompare(String(b.codice || ''), 'it', { numeric: true }))
  const scelti = FILTRI.filter(f => attivi.includes(f.k))
  const cambia = (k) => setAttivi(a => (a.includes(k) ? a.filter(x => x !== k) : [...a, k]))
  return (
    <div>
      <h3 style={{ margin: '0 0 4px', fontSize: 15, color: '#1F3864' }}>Team operativo</h3>
      <p style={{ fontSize: 12.5, color: '#6B7280', margin: '0 0 8px' }}>
        Le persone di oggi senza le lunghe assenze: è la base. Accendi uno o più confronti per vedere,
        in piccolo dentro ogni cella, i numeri degli altri schemi. Nelle vacancies il rosso è un posto scoperto, il blu una persona in più.
      </p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {FILTRI.map(f => {
          const on = attivi.includes(f.k)
          return (
            <button key={f.k} onClick={() => cambia(f.k)} className="btn btn-sm"
              style={{ border: `1px solid ${f.colore}`, background: on ? f.colore : '#fff', color: on ? '#fff' : f.colore, fontWeight: 600 }}>
              <span style={{ opacity: 0.8, marginRight: 4 }}>{f.sigla}</span>{f.t}
            </button>
          )
        })}
        {attivi.length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setAttivi([])}>Togli confronti</button>}
      </div>
      <TeamOperativo negozi={negozi} conteggi={conteggi} attivi={scelti} />
      <TeamIdeal negozi={negozi} conteggi={conteggi} admin={admin} onIdeale={onIdeale} />
    </div>
  )
}
