import { useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { RUOLI, fmtPct, fmtSegno, somma } from '../../utils/matrix'
import './GrandTotalMatrix.css'

// Grand Total (foglio RECAP del file Mapping Manager): ruoli in riga, negozi in colonna, totale Italia.
// La base è sempre il Team operativo; un filtro alla volta copre le celle con un velo colorato
// con il numero dello schema scelto e la differenza in piccolo. Sotto, il Team Ideal in grigio, solo da leggere.

export const thNum = { textAlign: 'center', whiteSpace: 'nowrap' }
export const tdNum = { textAlign: 'center' }

const NOMI = { SM: 'SM', AM: 'AM', DM: 'DM', TM: 'TeM', VM: 'VM' }

// Ogni filtro copre le celle del team operativo con un velo colorato: sopra il numero
// dello schema scelto, sotto in piccolo la differenza (nota spiega rispetto a cosa).
const FILTRI = [
  { k: 'completo', t: 'Team al completo', colore: '#7C3AED',
    nota: 'numero del team al completo; sotto, la differenza con il team operativo (le lunghe assenze)',
    velo: (c, r) => ({ num: valore(c, 'completo', r), diff: valore(c, 'completo', r) - valore(c, 'operativo', r) }) },
  { k: 'vacCompleto', t: 'Vacancies team al completo', colore: '#EA580C',
    nota: 'numero del team al completo; sotto, la differenza con il Team Ideal',
    velo: (c, r) => ({ num: valore(c, 'completo', r), diff: valore(c, 'vacCompleto', r) }) },
  { k: 'vacOperativo', t: 'Vacancies team operativo', colore: '#0F766E',
    nota: 'numero del team operativo; sotto, la differenza con il Team Ideal',
    velo: (c, r) => ({ num: valore(c, 'operativo', r), diff: valore(c, 'vacOperativo', r) }) },
  { k: 'genere', t: 'Uomini / Donne', colore: '#4B5563',
    nota: 'uomini / donne nel team al completo; sotto, la percentuale di donne',
    velo: (c, r) => {
      const [u, d] = valore(c, 'genere', r).split('/').map(Number)
      return { num: `${u}/${d}`, testo: u + d ? `${Math.round((d / (u + d)) * 100)}% D` : '' }
    } },
]

const coloreVal = (v) => (v < 0 ? '#B91C1C' : v > 0 ? '#1D4ED8' : '#6B7280')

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

function Cella({ c, ruolo, filtro, forte }) {
  const v = filtro?.velo(c, ruolo)
  return (
    <td style={{ ...tdNum, fontWeight: forte ? 700 : 400, position: 'relative', height: filtro ? 34 : undefined }}>
      <div style={{ fontSize: 12 }}>{valore(c, 'operativo', ruolo)}</div>
      {v && (
        <div title={filtro.t} style={{
          position: 'absolute', inset: 1, borderRadius: 4, background: `${filtro.colore}E0`, color: '#fff',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: 1.05,
        }}>
          <span style={{ fontSize: 12, fontWeight: 700 }}>{v.num}</span>
          {v.testo !== undefined
            ? <span style={{ fontSize: 8.5, fontWeight: 500 }}>{v.testo}</span>
            : <span style={{
                fontSize: 8.5, fontWeight: 700, background: '#fff', borderRadius: 3, padding: '0 2px', marginTop: 1,
                color: coloreVal(v.diff),
              }}>{v.diff === 0 ? '=' : fmtSegno(v.diff)}</span>}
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

function TeamOperativo({ negozi, conteggi, filtro }) {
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
              {negozi.map(n => <Cella key={n.id} c={conteggi[n.id]} ruolo={r} filtro={filtro} forte={retail} />)}
              <Cella c={t} ruolo={r} filtro={filtro} forte />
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
  const [attivo, setAttivo] = useState(null)
  const negozi = [...dati.negozi].sort((a, b) => String(a.codice || '').localeCompare(String(b.codice || ''), 'it', { numeric: true }))
  const filtro = FILTRI.find(f => f.k === attivo) || null
  return (
    <div>
      <h3 style={{ margin: '0 0 4px', fontSize: 15, color: '#1F3864' }}>Team operativo</h3>
      <p style={{ fontSize: 12.5, color: '#6B7280', margin: '0 0 8px' }}>
        Le persone di oggi senza le lunghe assenze: è la base. Clicca un filtro per coprire le celle con il suo velo;
        riclicca per toglierlo. Nella differenza il rosso è un posto scoperto, il blu una persona in più.
      </p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
        {FILTRI.map(f => {
          const on = attivo === f.k
          return (
            <button key={f.k} onClick={() => setAttivo(a => (a === f.k ? null : f.k))} className="btn btn-sm"
              style={{ border: `1px solid ${f.colore}`, background: on ? f.colore : '#fff', color: on ? '#fff' : f.colore, fontWeight: 600 }}>
              {f.t}
            </button>
          )
        })}
      </div>
      <p style={{ fontSize: 11.5, margin: '0 0 8px', minHeight: 16, color: filtro?.colore || '#9CA3AF' }}>
        {filtro ? `Nel velo: ${filtro.nota}.` : 'Nessun filtro acceso.'}
      </p>
      <TeamOperativo negozi={negozi} conteggi={conteggi} filtro={filtro} />
      <TeamIdeal negozi={negozi} conteggi={conteggi} admin={admin} onIdeale={onIdeale} />
    </div>
  )
}
