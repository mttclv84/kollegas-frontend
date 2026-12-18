import { useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { RUOLI, fmtSegno, somma } from '../../utils/matrix'
import './GrandTotalMatrix.css'

// Grand Total (foglio RECAP del file Mapping Manager): ruoli in riga, negozi in colonna, totale Italia.
// Tre schemi uno sotto l'altro, con le stesse colonne: Team operativo e Team al completo
// (ognuno con il suo tasto Vacancies) e il Team Ideal in grigio, solo da leggere.

export const thNum = { textAlign: 'center', whiteSpace: 'nowrap' }
export const tdNum = { textAlign: 'center' }

const NOMI = { SM: 'SM', AM: 'AM', DM: 'DM', TM: 'TeM', VM: 'VM' }

const coloreVal = (v) => (v < 0 ? '#B91C1C' : v > 0 ? '#1D4ED8' : '#9CA3AF')
const vac = (v) => ({ testo: v === 0 ? '=' : fmtSegno(v), colore: coloreVal(v) })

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

// Altezza fissa: il numero sta sempre al centro e la riga sotto è già riservata,
// così accendere o spegnere le vacancies non sposta niente.
// Con le vacancies accese: più il numero è lontano da zero, più la cella si tinge (rosso se mancano
// persone, blu se ce ne sono in più). Sempre leggero; il totale Italia resta con la tinta del tasto.
function tinta(v, colore, totale) {
  if (totale || !v) return `${colore}14`
  const alfa = Math.abs(v) >= 3 ? '4D' : Math.abs(v) === 2 ? '33' : '1A'
  return `${v < 0 ? '#DC2626' : '#2563EB'}${alfa}`
}

function Cella({ c, ruolo, schema, conVac, colore, forte, totale }) {
  const v = conVac ? valore(c, schema === 'operativo' ? 'vacOperativo' : 'vacCompleto', ruolo) : null
  const sotto = conVac ? vac(v) : null
  return (
    <td style={{ ...tdNum, fontWeight: forte ? 700 : 400, background: conVac ? tinta(v, colore, totale) : undefined }}>
      <div className="gt-num">{valore(c, schema, ruolo)}</div>
      <div className="gt-sotto" style={{ color: sotto?.colore }}>{sotto?.testo ?? ''}</div>
    </td>
  )
}

const stickyTh = { position: 'sticky', left: 0, zIndex: 1 }

function IntestazioneNegozi({ negozi, sfondo, colore }) {
  return (
    <>
    <colgroup>
      <col style={{ width: 78 }} />
      {negozi.map(n => <col key={n.id} />)}
      <col style={{ width: 46 }} />
      <col style={{ width: 34 }} />
    </colgroup>
    <thead><tr>
      <th style={{ ...stickyTh, background: sfondo, color: colore }}>Ruolo</th>
      {negozi.map(n => (
        <th key={n.id} style={{ ...thNum, background: sfondo, color: colore, textAlign: 'center', verticalAlign: 'middle' }} title={n.nome}>
          <div style={{ textAlign: 'center', lineHeight: 1.15 }}>{n.codice || ''}</div>
          <div style={{ textAlign: 'center', lineHeight: 1.15, fontWeight: 400, fontSize: 9.5 }}>{(n.nome || '').replace(/^Primark\s+/i, '').slice(0, 3)}</div>
        </th>
      ))}
      <th style={{ ...thNum, background: sfondo, color: colore }}>TOTAL</th>
      <th style={{ ...thNum, background: sfondo, color: colore }} title="Copertura del Team Ideal in tutta Italia: persone ÷ Team Ideal (100% = al completo)">%</th>
    </tr></thead>
    </>
  )
}

// Uno schema (team operativo o team al completo) con il suo tasto Vacancies:
// acceso, ogni cella si colora appena e sotto il numero compare la differenza con il Team Ideal.
function TeamSchema({ titolo, spiega, schema, colore, negozi, conteggi, righeInfo }) {
  const [conVac, setConVac] = useState(false)
  const t = conteggi.totale
  // Copertura del Team Ideal sul totale Italia: persone ÷ ideale.
  const copertura = (r) => {
    const persone = r === 'RETAIL' ? somma(t[schema]) : t[schema][r]
    const ideale = r === 'RETAIL' ? somma(t.ideale) : t.ideale[r]
    return ideale ? Math.round((persone / ideale) * 100) : null
  }
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, fontSize: 14.5, color: '#1F3864' }}>{titolo}</h3>
        <span style={{ fontSize: 12, color: '#6B7280' }}>{spiega}</span>
        <button className="btn btn-sm" onClick={() => setConVac(v => !v)} style={{
          marginLeft: 'auto', border: `1px solid ${colore}`, fontWeight: 600,
          background: conVac ? colore : '#fff', color: conVac ? '#fff' : colore,
        }}>{conVac ? '✓ Vacancies' : 'Vedi vacancies'}</button>
      </div>
      <div className="table-wrapper"><table className="gt-compatta">
        <IntestazioneNegozi negozi={negozi} sfondo="#1F3864" colore="#fff" />
        <tbody>
          {['RETAIL', ...RUOLI].map(r => {
            const retail = r === 'RETAIL'
            const bg = retail ? '#EEF2F8' : undefined
            return (
              <tr key={r} style={{ background: bg }}>
                <td style={{ ...stickyTh, background: bg || '#fff', fontWeight: 700, color: '#1F3864' }}>{retail ? 'RETAIL' : NOMI[r]}</td>
                {negozi.map(n => <Cella key={n.id} c={conteggi[n.id]} ruolo={r} schema={schema} conVac={conVac} colore={colore} forte={retail} />)}
                <Cella c={t} ruolo={r} schema={schema} conVac={conVac} colore={colore} forte totale />
                <td style={{ ...tdNum, fontSize: 10.5, fontWeight: 700, color: (c => (c === null ? '#9CA3AF' : c < 100 ? '#B91C1C' : c > 100 ? '#1D4ED8' : '#15803D'))(copertura(r)) }}>
                  {copertura(r) === null ? '' : `${copertura(r)}%`}
                </td>
              </tr>
            )
          })}
          {righeInfo.map(([k, t2, spiegaRiga]) => (
            <tr key={k} className="gt-info" style={{ color: '#6B7280', fontSize: 10.5 }}>
              <td style={{ ...stickyTh, background: '#fff', fontStyle: 'italic', whiteSpace: 'nowrap' }} title={spiegaRiga}>{t2}</td>
              {negozi.map(n => <td key={n.id} style={tdNum}>{conteggi[n.id][k] || ''}</td>)}
              <td style={{ ...tdNum, fontWeight: 700 }}>{t[k]}</td>
              <td />
            </tr>
          ))}
        </tbody>
      </table></div>
      <div style={{ fontSize: 11, color: conVac ? colore : 'transparent', marginTop: 2, minHeight: 14 }}>
        Sotto i numeri: {schema === 'operativo' ? 'team operativo' : 'team al completo'} meno Team Ideal. Rosso = posto scoperto, blu = persona in più.
      </div>
    </div>
  )
}

function CellaIdeale({ negozio, ruolo, valore: v, modifica, onSalvato }) {
  const [testo, setTesto] = useState(null)
  if (!modifica || ruolo === 'RETAIL') return <td style={{ ...tdNum, fontWeight: ruolo === 'RETAIL' ? 700 : 400 }}><div className="gt-num">{v}</div><div className="gt-sotto" /></td>
  if (testo === null) {
    return <td style={{ ...tdNum, cursor: 'pointer', textDecoration: 'underline dotted' }} title="Clicca per cambiare" onClick={() => setTesto(String(v))}><div className="gt-num">{v}</div><div className="gt-sotto" /></td>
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
              <td style={{ ...tdNum, fontSize: 10 }}>100%</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </div>
  )
}

export default function GrandTotalMatrix({ dati, conteggi, admin, onIdeale }) {
  const negozi = [...dati.negozi].sort((a, b) => String(a.codice || '').localeCompare(String(b.codice || ''), 'it', { numeric: true }))
  return (
    <div>
      <TeamSchema titolo="Team operativo" spiega="le persone di oggi senza le lunghe assenze" schema="operativo" colore="#0F766E"
        negozi={negozi} conteggi={conteggi} righeInfo={[['gwu', 'GWU', 'GWU RA-TM in training']]} />
      <TeamSchema titolo="Team al completo" spiega="le persone di oggi, comprese le lunghe assenze" schema="completo" colore="#EA580C"
        negozi={negozi} conteggi={conteggi} righeInfo={[['longAbsence', 'Long abs.', 'Long absence (incluse in questo schema)']]} />
      <TeamIdeal negozi={negozi} conteggi={conteggi} admin={admin} onIdeale={onIdeale} />
    </div>
  )
}
