import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import { negozioBreve, useAccessoGwu } from '../utils/gwu'
import { origine, regioneDi } from '../utils/regioni'
import './AnalyticsGWU.css'

// ── Colori (palette di riferimento validata: ordine dei categoriali scelto col validatore) ──
const ESITI_GRAFICO = [
  { k: 'positivo', label: 'Positivo', colore: '#008a17' },
  { k: 'in_corso', label: 'In corso', colore: '#257de0' },
  { k: 'dimesso', label: 'Dimesso', colore: '#f47230' },
  { k: 'pdp', label: 'No sup pdp', colore: '#6a4ce2' },
  { k: 'negativo', label: 'Negativo', colore: '#ec4647' },
  { k: 'interruzione', label: 'Inter perc', colore: '#f2a600' },
]
const CRESCITA = [
  { k: 'cresciuto', label: 'Cresciuti oltre TM', colore: '#008a17' },
  { k: 'tm', label: 'Ancora TM / TVM', colore: '#257de0' },
  { k: 'altro', label: 'Altro ruolo', colore: '#f47230' },
  { k: 'uscito', label: 'Usciti (profilo disattivato o assente)', colore: '#6a4ce2' },
]
const RAMPA_IMBUTO = ['#84b9f3', '#519ced', '#2370cd', '#1757ac', '#0e3d7e']
const RAMPA_MAPPA = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e']
const NEGATIVI = ['negativo', 'dimesso', 'interruzione', 'pdp']
const RUOLI_TM = ['Team Manager', 'Team Visual Manager']
const RUOLI_PERCORSO = ['GWU RA-TM', 'Team Manager', 'Team Visual Manager', 'Retail Assistant', '']

// Piantina schematica dell'Italia: una casella per regione, disposte come sulla carta.
const TESSERE = [
  ["Valle d'Aosta", 'VdA', 0, 0], ['Lombardia', 'Lom', 1, 0], ['Trentino-Alto Adige', 'TAA', 2, 0], ['Friuli-Venezia Giulia', 'FVG', 3, 0],
  ['Piemonte', 'Pie', 0, 1], ['Emilia-Romagna', 'E-R', 1, 1], ['Veneto', 'Ven', 2, 1],
  ['Liguria', 'Lig', 0, 2], ['Toscana', 'Tos', 1, 2], ['Umbria', 'Umb', 2, 2], ['Marche', 'Mar', 3, 2],
  ['Lazio', 'Laz', 2, 3], ['Abruzzo', 'Abr', 3, 3],
  ['Sardegna', 'Sar', 0, 4], ['Campania', 'Cam', 3, 4], ['Molise', 'Mol', 4, 4],
  ['Basilicata', 'Bas', 4, 5], ['Puglia', 'Pug', 5, 5],
  ['Calabria', 'Cal', 4, 6],
  ['Sicilia', 'Sic', 3, 7],
]

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)
const dataBreve = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '')
const piuGiorni = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const piuMesi = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10) }
const mesiTra = (da, a) => { const x = new Date(da), y = new Date(a); return (y.getFullYear() - x.getFullYear()) * 12 + (y.getMonth() - x.getMonth()) }
const chiaveEsito = (r) => (r.esito_finale === 'positivo' ? 'positivo' : NEGATIVI.includes(r.esito_finale) ? r.esito_finale : 'in_corso')
const concluso = (r) => r.esito_finale === 'positivo' || NEGATIVI.includes(r.esito_finale)
const regionePartenza = (r) => regioneDi(r.provincia_partenza) || ''
const regioneOrigine = (r) => { const o = origine(r.citta_origine); return regioneDi(o.regione) || '' }

function categoriaCrescita(r) {
  if (!r.ha_profilo || !r.utente_attivo) return 'uscito'
  if (!RUOLI_PERCORSO.includes(r.utente_ruolo || '')) return 'cresciuto'
  return RUOLI_TM.includes(r.utente_ruolo) ? 'tm' : 'altro'
}

// ── Tooltip condiviso: segue il mouse, un solo elemento per tutta la pagina ──
function useTooltip() {
  const [tip, setTip] = useState(null)
  const mostra = (e, contenuto) => setTip({ x: e.clientX, y: e.clientY, contenuto })
  const nascondi = () => setTip(null)
  const elemento = tip && (
    <div className="viz-tooltip" style={{ left: Math.min(tip.x + 14, window.innerWidth - 270), top: tip.y + 14 }}>{tip.contenuto}</div>
  )
  return { mostra, nascondi, elemento }
}

function Toggle({ valore, opzioni, onChange }) {
  return (
    <div className="viz-toggle" role="group">
      {opzioni.map(([v, t]) => <button key={v} className={valore === v ? 'on' : ''} onClick={() => onChange(v)}>{t}</button>)}
    </div>
  )
}

function Legenda({ voci }) {
  return <div className="viz-legenda">{voci.map(v => <span key={v.k}><i style={{ background: v.colore }} />{v.label}</span>)}</div>
}

function Card({ titolo, sotto, destra, largo, children, tabella }) {
  const [vediTabella, setVediTabella] = useState(false)
  return (
    <div className={`viz-card${largo ? ' largo' : ''}`}>
      <div className="viz-testata">
        <div><h3>{titolo}</h3>{sotto && <div className="sotto">{sotto}</div>}</div>
        {destra}
      </div>
      {children}
      {tabella && <button className="viz-link" onClick={() => setVediTabella(v => !v)}>{vediTabella ? 'Nascondi tabella' : 'Mostra tabella'}</button>}
      {tabella && vediTabella && tabella}
    </div>
  )
}

// ── 1. Indicatori ──
function Indicatori({ righe, oggi }) {
  const inCorso = righe.filter(r => r.fase === 'ra' || r.fase === 'tm_training')
  const ra = inCorso.filter(r => r.fase === 'ra').length
  const conclusi = righe.filter(concluso)
  const positivi = conclusi.filter(r => r.esito_finale === 'positivo').length
  const tra3 = piuMesi(oggi, 3), tra30 = piuGiorni(oggi, 30)
  const nomine = righe.filter(r => r.data_nomina >= oggi && r.data_nomina < tra3 && !NEGATIVI.includes(r.esito_finale)).length
  const trasferimenti = righe.filter(r => r.store_destinazione && r.scadenza_trasferimento >= oggi && r.scadenza_trasferimento < tra30 && !NEGATIVI.includes(r.esito_finale)).length
  const tile = (t, v, s) => <div className="viz-tile"><div className="t">{t}</div><div className="v">{v}</div><div className="s">{s}</div></div>
  return (
    <div className="viz-kpi">
      {tile('In percorso oggi', inCorso.length, `${ra} in fase RA · ${inCorso.length - ra} in TMT`)}
      {tile('Tasso di successo', `${pct(positivi, conclusi.length)}%`, `${positivi} positivi su ${conclusi.length} percorsi conclusi`)}
      {tile('Tasso di uscita', `${pct(conclusi.length - positivi, conclusi.length)}%`, 'negativi, dimessi, inter perc, no sup pdp')}
      {tile('Nomine nei prossimi 3 mesi', nomine, `entro il ${dataBreve(tra3)}`)}
      {tile('Trasferimenti nei prossimi 30 giorni', trasferimenti, 'con destinazione già scelta')}
    </div>
  )
}

// ── 2. Imbuto del percorso (sui percorsi conclusi) ──
function Imbuto({ righe, oggi, tip }) {
  const base = righe.filter(concluso)
  const raOk = base.filter(r => r.provenienza === 'INT' || r.esito_ra === 'positivo')
  const tmtOk = raOk.filter(r => r.esito_finale === 'positivo')
  const nominati = tmtOk.filter(r => r.data_nomina <= oggi)
  const attivi = nominati.filter(r => r.utente_attivo)
  const fasi = [
    ['Percorsi conclusi', base.length, 'Tutti i percorsi con un esito finale'],
    ['Superano la fase RA', raOk.length, 'EST con fase RA positiva, più gli INT (che non fanno la fase RA)'],
    ['Superano il TMT', tmtOk.length, 'Esito positivo del TM in training'],
    ['Nominati TM di ruolo', nominati.length, 'Positivi con la data di nomina già passata'],
    ['Ancora in azienda oggi', attivi.length, 'Nominati con il profilo Kollegas attivo'],
  ]
  const W = 560, riga = 44, x0 = 170, larg = W - x0 - 70
  const max = Math.max(base.length, 1)
  return (
    <Card titolo="Imbuto del percorso" sotto={`Dove si perdono le persone, sui ${base.length} percorsi conclusi (gli ${righe.length - base.length} ancora in corso non sono contati)`}
      tabella={<table className="viz-tabella"><thead><tr><th>Passaggio</th><th>Persone</th><th>% sul totale</th><th>% sul passaggio prima</th></tr></thead>
        <tbody>{fasi.map(([n, v], i) => <tr key={n}><td>{n}</td><td>{v}</td><td>{pct(v, base.length)}%</td><td>{i ? `${pct(v, fasi[i - 1][1])}%` : '—'}</td></tr>)}</tbody></table>}>
      <svg viewBox={`0 0 ${W} ${fasi.length * riga}`} width="100%" role="img" aria-label="Imbuto del percorso">
        {fasi.map(([nome, v, spiega], i) => {
          const w = Math.max((v / max) * larg, 2)
          const y = i * riga
          const passo = i ? pct(v, fasi[i - 1][1]) : 100
          return (
            <g key={nome} className="viz-hit" tabIndex={0}
              onMouseMove={e => tip.mostra(e, <><b>{nome}</b><br />{v} persone · {pct(v, base.length)}% del totale{i > 0 && <><br />{passo}% di chi era al passaggio prima</>}<br /><span style={{ color: '#9c9c9c' }}>{spiega}</span></>)}
              onMouseLeave={tip.nascondi}>
              <rect x={0} y={y} width={W} height={riga} fill="transparent" />
              <text x={x0 - 10} y={y + riga / 2 + 4} textAnchor="end" fontSize="12.5" fill="var(--text-primary)">{nome}</text>
              <rect className="viz-mark" x={x0} y={y + 8} width={w} height={riga - 16} rx={4} fill={RAMPA_IMBUTO[i]} />
              <text x={x0 + w + 8} y={y + riga / 2 + 4} fontSize="12.5" fontWeight="700" fill="var(--text-primary)">{pct(v, base.length)}%</text>
              <text x={x0 + w + 46} y={y + riga / 2 + 4} fontSize="11.5" fill="var(--text-secondary)">{v}</text>
            </g>
          )
        })}
      </svg>
    </Card>
  )
}

// ── 3. Esiti per edizione (colonne impilate, clic = filtra l'edizione) ──
function EsitiPerEdizione({ righe, tip, onEdizione, edizioneScelta }) {
  const [modo, setModo] = useState('pct')
  const edizioni = useMemo(() => {
    const m = new Map()
    for (const r of righe) {
      if (!m.has(r.edizione)) m.set(r.edizione, { edizione: r.edizione, start: r.data_start, tot: 0, ...Object.fromEntries(ESITI_GRAFICO.map(e => [e.k, 0])) })
      const g = m.get(r.edizione)
      g.tot += 1; g[chiaveEsito(r)] += 1
      if (r.data_start < g.start) g.start = r.data_start
    }
    return [...m.values()].sort((a, b) => a.start.localeCompare(b.start))
  }, [righe])
  const H = 220, basso = 34, sx = 34, colW = Math.max(14, Math.min(34, 900 / Math.max(edizioni.length, 1)))
  const W = sx + edizioni.length * (colW + 4) + 10
  const maxTot = Math.max(...edizioni.map(e => e.tot), 1)
  const scala = (v, tot) => (modo === 'pct' ? (v / Math.max(tot, 1)) * H : (v / maxTot) * H)
  const tacche = modo === 'pct' ? [0, 25, 50, 75, 100] : [0, Math.round(maxTot / 2), maxTot]
  return (
    <Card largo titolo="Esiti per edizione" sotto="Clicca una colonna per filtrare l'edizione in tutta la pagina"
      destra={<Toggle valore={modo} opzioni={[['pct', '%'], ['num', 'Numeri']]} onChange={setModo} />}
      tabella={<table className="viz-tabella"><thead><tr><th>Edizione</th>{ESITI_GRAFICO.map(e => <th key={e.k}>{e.label}</th>)}<th>Totale</th><th>% positivi</th></tr></thead>
        <tbody>{edizioni.map(g => <tr key={g.edizione}><td>{g.edizione}</td>{ESITI_GRAFICO.map(e => <td key={e.k}>{g[e.k]}</td>)}<td>{g.tot}</td><td>{pct(g.positivo, g.tot - g.in_corso)}%</td></tr>)}</tbody></table>}>
      <Legenda voci={ESITI_GRAFICO} />
      <div style={{ overflowX: 'auto' }}>
        <svg viewBox={`0 0 ${W} ${H + basso + 8}`} width={Math.max(W, 300)} height={H + basso + 8} role="img" aria-label="Esiti per edizione">
          {tacche.map(t => {
            const y = 8 + H - (modo === 'pct' ? (t / 100) * H : (t / maxTot) * H)
            return <g key={t}><line x1={sx} x2={W} y1={y} y2={y} stroke={t ? 'var(--grid)' : 'var(--baseline)'} strokeWidth="1" />
              <text x={sx - 6} y={y + 4} textAnchor="end" fontSize="10.5" fill="var(--text-secondary)">{t}{modo === 'pct' ? '%' : ''}</text></g>
          })}
          {edizioni.map((g, i) => {
            const x = sx + 4 + i * (colW + 4)
            let y = 8 + H
            const attenuata = edizioneScelta && edizioneScelta !== g.edizione
            return (
              <g key={g.edizione} className={`viz-hit${attenuata ? ' viz-attenuato' : ''}`} tabIndex={0}
                onClick={() => onEdizione(g.edizione)}
                onMouseMove={e => tip.mostra(e, <><b>Edizione {g.edizione}</b> · {g.tot} persone<br />{ESITI_GRAFICO.filter(s => g[s.k]).map(s => <div key={s.k}><i style={{ background: s.colore }} />{s.label}: {g[s.k]} ({pct(g[s.k], g.tot)}%)</div>)}</>)}
                onMouseLeave={tip.nascondi}>
                <rect x={x - 2} y={8} width={colW + 4} height={H} fill="transparent" />
                {ESITI_GRAFICO.map(s => {
                  const h = scala(g[s.k], g.tot)
                  if (h <= 0) return null
                  y -= h
                  return <rect key={s.k} className="viz-mark" x={x} y={y + 1} width={colW} height={Math.max(h - 2, 1)} rx={2} fill={s.colore} />
                })}
                <text x={x + colW / 2} y={8 + H + 14} textAnchor="middle" fontSize="10" fill="var(--text-secondary)">{g.edizione}</text>
              </g>
            )
          })}
        </svg>
      </div>
    </Card>
  )
}

// ── 4a. Negozi di partenza: tasso di successo ──
function Negozi({ righe, tip, onNegozio, negozioScelto }) {
  const negozi = useMemo(() => {
    const m = new Map()
    for (const r of righe) {
      if (!r.store_partenza) continue
      if (!m.has(r.store_partenza)) m.set(r.store_partenza, { nome: r.store_partenza, tot: 0, conclusi: 0, positivi: 0, in_corso: 0 })
      const g = m.get(r.store_partenza)
      g.tot += 1
      if (concluso(r)) { g.conclusi += 1; if (r.esito_finale === 'positivo') g.positivi += 1 } else g.in_corso += 1
    }
    return [...m.values()].map(g => ({ ...g, tasso: pct(g.positivi, g.conclusi) })).sort((a, b) => b.tasso - a.tasso || b.conclusi - a.conclusi)
  }, [righe])
  const riga = 24, x0 = 110, W = 900, larg = W - x0 - 90
  return (
    <Card largo titolo="Tasso di successo per negozio di partenza" sotto="Positivi sui percorsi conclusi · clicca un negozio per filtrarlo"
      tabella={<table className="viz-tabella"><thead><tr><th>Negozio</th><th>Persone</th><th>Conclusi</th><th>Positivi</th><th>Tasso</th><th>In corso</th></tr></thead>
        <tbody>{negozi.map(g => <tr key={g.nome}><td>{g.nome}</td><td>{g.tot}</td><td>{g.conclusi}</td><td>{g.positivi}</td><td>{g.tasso}%</td><td>{g.in_corso}</td></tr>)}</tbody></table>}>
      <svg viewBox={`0 0 ${W} ${Math.max(negozi.length, 1) * riga + 4}`} width="100%" role="img" aria-label="Tasso di successo per negozio">
        {[0, 50, 100].map(t => <line key={t} x1={x0 + (t / 100) * larg} x2={x0 + (t / 100) * larg} y1={0} y2={negozi.length * riga} stroke={t ? 'var(--grid)' : 'var(--baseline)'} />)}
        {negozi.map((g, i) => {
          const y = i * riga, w = Math.max((g.tasso / 100) * larg, g.conclusi ? 2 : 0)
          const attenuato = negozioScelto && negozioScelto !== g.nome
          return (
            <g key={g.nome} className={`viz-hit${attenuato ? ' viz-attenuato' : ''}`} tabIndex={0} onClick={() => onNegozio(g.nome)}
              onMouseMove={e => tip.mostra(e, <><b>{g.nome}</b><br />Tasso di successo: {g.tasso}%<br />{g.positivi} positivi su {g.conclusi} conclusi<br />{g.in_corso} ancora in corso · {g.tot} in totale</>)}
              onMouseLeave={tip.nascondi}>
              <rect x={0} y={y} width={W} height={riga} fill="transparent" />
              <text x={x0 - 8} y={y + riga / 2 + 4} textAnchor="end" fontSize="12" fill="var(--text-primary)">{negozioBreve(g.nome)}</text>
              <rect className="viz-mark" x={x0} y={y + 5} width={w} height={riga - 10} rx={4} fill="#257de0" />
              <text x={x0 + w + 6} y={y + riga / 2 + 4} fontSize="12" fontWeight="700" fill="var(--text-primary)">{g.conclusi ? `${g.tasso}%` : '—'}</text>
              <text x={x0 + w + 42} y={y + riga / 2 + 4} fontSize="11" fill="var(--text-secondary)">n={g.conclusi}</text>
            </g>
          )
        })}
      </svg>
    </Card>
  )
}

// ── 4b. Piantina dell'Italia (origine delle persone o negozi di partenza) ──
function Mappa({ righe, tip, onRegione, regioneScelta, modo, setModo }) {
  const dati = useMemo(() => {
    const m = {}
    for (const r of righe) {
      const reg = modo === 'origine' ? regioneOrigine(r) : regionePartenza(r)
      if (!reg) continue
      m[reg] = m[reg] || { tot: 0, conclusi: 0, positivi: 0 }
      m[reg].tot += 1
      if (concluso(r)) { m[reg].conclusi += 1; if (r.esito_finale === 'positivo') m[reg].positivi += 1 }
    }
    return m
  }, [righe, modo])
  const senzaRegione = righe.length - Object.values(dati).reduce((a, d) => a + d.tot, 0)
  const max = Math.max(...Object.values(dati).map(d => d.tot), 1)
  const passo = (v) => (v ? Math.min(RAMPA_MAPPA.length - 1, Math.floor((v / max) * (RAMPA_MAPPA.length - 1) + 0.5)) : -1)
  const T = 58, G = 5
  return (
    <Card titolo="Da dove arrivano" sotto={modo === 'origine' ? 'Regione di origine delle persone · clicca una regione per filtrarla' : 'Regione del negozio di partenza · clicca una regione per filtrarla'}
      destra={<Toggle valore={modo} opzioni={[['origine', 'Origine'], ['partenza', 'Negozi']]} onChange={setModo} />}
      tabella={<table className="viz-tabella"><thead><tr><th>Regione</th><th>Persone</th><th>Conclusi</th><th>% positivi</th></tr></thead>
        <tbody>{Object.entries(dati).sort((a, b) => b[1].tot - a[1].tot).map(([reg, d]) => <tr key={reg}><td>{reg}</td><td>{d.tot}</td><td>{d.conclusi}</td><td>{pct(d.positivi, d.conclusi)}%</td></tr>)}</tbody></table>}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <svg viewBox={`0 0 ${6 * (T + G)} ${8 * (T + G)}`} width="100%" style={{ maxWidth: 380 }} role="img" aria-label="Piantina dell'Italia">
          {TESSERE.map(([reg, sigla, cx, cy]) => {
            const d = dati[reg], s = passo(d?.tot || 0)
            const fill = s < 0 ? '#f0f0f0' : RAMPA_MAPPA[s]
            const scuro = s >= 3
            const attenuata = regioneScelta && regioneScelta !== reg
            return (
              <g key={reg} className={`viz-hit${attenuata ? ' viz-attenuato' : ''}`} tabIndex={0} onClick={() => d && onRegione(reg)}
                onMouseMove={e => tip.mostra(e, <><b>{reg}</b><br />{d ? <>{d.tot} persone<br />{d.conclusi ? `${pct(d.positivi, d.conclusi)}% positivi sui ${d.conclusi} conclusi` : 'nessun percorso concluso'}</> : 'nessuna persona'}</>)}
                onMouseLeave={tip.nascondi}>
                <rect className="viz-mark" x={cx * (T + G)} y={cy * (T + G)} width={T} height={T} rx={8} fill={fill}
                  stroke={regioneScelta === reg ? '#191919' : 'none'} strokeWidth="2" />
                <text x={cx * (T + G) + T / 2} y={cy * (T + G) + 24} textAnchor="middle" fontSize="12" fontWeight="600" fill={scuro ? '#fff' : '#191919'}>{sigla}</text>
                <text x={cx * (T + G) + T / 2} y={cy * (T + G) + 42} textAnchor="middle" fontSize="13" fontWeight="700" fill={scuro ? '#fff' : '#191919'}>{d?.tot || ''}</text>
              </g>
            )
          })}
        </svg>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', minWidth: 120 }}>
          <div style={{ marginBottom: 6 }}>Persone</div>
          <div style={{ display: 'flex', gap: 2 }}>{RAMPA_MAPPA.map(c => <span key={c} style={{ width: 16, height: 10, background: c, borderRadius: 2 }} />)}</div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>1</span><span>{max}</span></div>
          {senzaRegione > 0 && <div style={{ marginTop: 10 }}>{senzaRegione} senza regione italiana{modo === 'origine' ? ' (estero o non indicata)' : ''}</div>}
        </div>
      </div>
    </Card>
  )
}

// ── 7. Crescita dopo il percorso ──
function Crescita({ righe, oggi, tip }) {
  const nominati = righe.filter(r => r.esito_finale === 'positivo' && r.data_nomina <= oggi)
  const conta = (lista) => Object.fromEntries(CRESCITA.map(c => [c.k, lista.filter(r => categoriaCrescita(r) === c.k).length]))
  const totale = conta(nominati)
  const fasce = [['0–6 mesi', 0, 6], ['6–12 mesi', 6, 12], ['12–24 mesi', 12, 24], ['oltre 24 mesi', 24, 999]].map(([nome, da, a]) => {
    const lista = nominati.filter(r => { const m = mesiTra(r.data_nomina, oggi); return m >= da && m < a })
    return { nome, n: lista.length, ...conta(lista) }
  })
  const inAzienda = nominati.length - totale.uscito
  const barra = (g, n, alto = 30) => {
    let x = 0
    return (
      <svg viewBox={`0 0 1000 ${alto}`} width="100%" height={alto} preserveAspectRatio="none" style={{ display: 'block' }}>
        {CRESCITA.map(c => {
          const w = n ? (g[c.k] / n) * 1000 : 0
          if (!w) return null
          const el = <rect key={c.k} className="viz-mark" x={x + 1} y={0} width={Math.max(w - 2, 1)} height={alto} rx={4} fill={c.colore}
            onMouseMove={e => tip.mostra(e, <><i style={{ background: c.colore }} /><b>{c.label}</b><br />{g[c.k]} persone · {pct(g[c.k], n)}%</>)}
            onMouseLeave={tip.nascondi} style={{ cursor: 'default' }} />
          x += w
          return el
        })}
      </svg>
    )
  }
  return (
    <Card largo titolo="Crescita dopo il percorso" sotto={`Le ${nominati.length} persone nominate TM di ruolo: che ruolo hanno oggi in Kollegas`}
      tabella={<table className="viz-tabella"><thead><tr><th>Da quanto sono nominati</th><th>Persone</th>{CRESCITA.map(c => <th key={c.k}>{c.label}</th>)}</tr></thead>
        <tbody>{[{ nome: 'Tutti', n: nominati.length, ...totale }, ...fasce].map(f => <tr key={f.nome}><td>{f.nome}</td><td>{f.n}</td>{CRESCITA.map(c => <td key={c.k}>{f[c.k]} ({pct(f[c.k], f.n)}%)</td>)}</tr>)}</tbody></table>}>
      <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap', margin: '4px 0 12px' }}>
        <div><div style={{ fontSize: 34, fontWeight: 700 }}>{pct(inAzienda, nominati.length)}%</div><div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>ancora in azienda ({inAzienda})</div></div>
        <div><div style={{ fontSize: 34, fontWeight: 700 }}>{pct(totale.cresciuto, nominati.length)}%</div><div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>cresciuti oltre TM ({totale.cresciuto})</div></div>
      </div>
      <Legenda voci={CRESCITA} />
      {barra(totale, nominati.length, 34)}
      <div style={{ display: 'grid', gridTemplateColumns: '110px 1fr 50px', gap: '8px 10px', alignItems: 'center', marginTop: 16 }}>
        {fasce.map(f => (
          <div key={f.nome} style={{ display: 'contents' }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{f.nome}</span>
            {f.n ? barra(f, f.n, 18) : <span style={{ fontSize: 11.5, color: '#9c9c9c' }}>nessuno</span>}
            <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', textAlign: 'right' }}>n={f.n}</span>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 10 }}>
        La crescita si legge dal ruolo di oggi del profilo Kollegas. Chi non ha un profilo (storico importato dal file, già uscito prima di Kollegas) è contato tra gli usciti.
      </div>
    </Card>
  )
}

// ── Chi vede l'Analytics (solo Admin) ──
function ChiVede() {
  const [aperto, setAperto] = useState(false)
  const [dati, setDati] = useState({ abilitati: [], risultati: [] })
  const [q, setQ] = useState('')
  const carica = (testo = q) => api.get('/gwu/analytics/accessi/', { params: testo.trim() ? { q: testo } : {} }).then(({ data }) => setDati(data)).catch(() => {})
  useEffect(() => { if (aperto) carica() }, [aperto]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!aperto) return; const t = setTimeout(() => carica(q), 250); return () => clearTimeout(t) }, [q]) // eslint-disable-line react-hooks/exhaustive-deps
  const cambia = async (u, attivo) => {
    try {
      await api.post('/gwu/analytics/accessi/', { utente: u.id, attivo })
      toast.success(attivo ? `${u.nome_completo} ora vede l'Analytics.` : `${u.nome_completo} non vede più l'Analytics.`)
      carica()
    } catch (e) { toast.error(e.response?.data?.detail || 'Operazione non riuscita.') }
  }
  return (
    <div className="viz-card" style={{ marginBottom: 16 }}>
      <div className="viz-testata" style={{ alignItems: 'center' }}>
        <div><h3>👥 Chi vede l'Analytics</h3><div className="sotto" style={{ marginBottom: 0 }}>Solo le persone che aggiungi tu. Puoi toglierle quando vuoi.</div></div>
        <button className="btn btn-sm btn-secondary" onClick={() => setAperto(a => !a)}>{aperto ? 'Chiudi' : 'Gestisci'}</button>
      </div>
      {aperto && (
        <div style={{ marginTop: 12, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {dati.abilitati.length === 0 && <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Per ora la vedi solo tu.</span>}
            {dati.abilitati.map(u => (
              <button key={u.id} className="viz-chip" title={`${u.email} · togli l'accesso`} onClick={() => cambia(u, false)}>{u.nome_completo} ✕</button>
            ))}
          </div>
          <input className="form-control" style={{ maxWidth: 320, fontSize: 12.5 }} placeholder="Cerca una persona da aggiungere…" value={q} onChange={e => setQ(e.target.value)} />
          {dati.risultati.length > 0 && (
            <div style={{ display: 'grid', gap: 4, maxWidth: 520 }}>
              {dati.risultati.map(u => (
                <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                  <span style={{ flex: 1 }}>{u.nome_completo} <span style={{ color: 'var(--text-secondary)' }}>· {u.store_nome || u.livello_accesso}</span></span>
                  <button className="btn btn-sm btn-primary" onClick={() => cambia(u, true)}>+ Aggiungi</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function AnalyticsGWU() {
  const { user } = useAuth()
  const accesso = useAccessoGwu()
  const [dati, setDati] = useState(null)
  const [filtri, setFiltri] = useState({ fy: '', edizione: '', provenienza: '', ruolo: '', negozio: '', regione: '' })
  const [modoMappa, setModoMappa] = useState('origine')
  const tip = useTooltip()

  useEffect(() => {
    if (accesso?.analytics) api.get('/gwu/analytics/').then(({ data }) => setDati(data)).catch(() => setDati({ righe: [], oggi: '' }))
  }, [accesso?.analytics])

  const tutte = useMemo(() => dati?.righe || [], [dati])
  const opzioni = useMemo(() => ({
    fy: [...new Set(tutte.map(r => r.fy).filter(Boolean))].sort().reverse(),
    edizione: [...new Map(tutte.map(r => [r.edizione, r.data_start])).entries()].sort((a, b) => b[1].localeCompare(a[1])).map(([e]) => e),
    negozio: [...new Set(tutte.map(r => r.store_partenza).filter(Boolean))].sort(),
  }), [tutte])

  const righe = useMemo(() => tutte.filter(r =>
    (!filtri.fy || r.fy === filtri.fy) && (!filtri.edizione || r.edizione === filtri.edizione)
    && (!filtri.provenienza || r.provenienza === filtri.provenienza) && (!filtri.ruolo || r.ruolo_target === filtri.ruolo)
    && (!filtri.negozio || r.store_partenza === filtri.negozio)
    && (!filtri.regione || (modoMappa === 'origine' ? regioneOrigine(r) : regionePartenza(r)) === filtri.regione)
  ), [tutte, filtri, modoMappa])

  if (accesso && !accesso.analytics) return <Navigate to="/" replace />
  if (!dati) return <div className="loading-center"><div className="spinner" /></div>

  const imposta = (k, v) => setFiltri(f => ({ ...f, [k]: f[k] === v ? '' : v }))
  const attivi = Object.entries(filtri).filter(([, v]) => v)
  const ETICHETTE = { fy: 'FY', edizione: 'Edizione', provenienza: 'INT/EST', ruolo: 'Ruolo', negozio: 'Negozio', regione: 'Regione' }

  return (
    <div className="viz-root" style={{ paddingBottom: 30 }}>
      <h1 className="page-title">📊 Analytics GWU RA-TM</h1>
      {user?.livello_accesso === 'admin' && <ChiVede />}

      <div className="viz-filtri">
        <select value={filtri.fy} onChange={e => setFiltri(f => ({ ...f, fy: e.target.value }))}><option value="">Tutti gli FY</option>{opzioni.fy.map(v => <option key={v} value={v}>FY {v}</option>)}</select>
        <select value={filtri.edizione} onChange={e => setFiltri(f => ({ ...f, edizione: e.target.value }))}><option value="">Tutte le edizioni</option>{opzioni.edizione.map(v => <option key={v} value={v}>{v}</option>)}</select>
        <select value={filtri.provenienza} onChange={e => setFiltri(f => ({ ...f, provenienza: e.target.value }))}><option value="">INT ed EST</option><option value="INT">Solo INT</option><option value="EST">Solo EST</option></select>
        <select value={filtri.ruolo} onChange={e => setFiltri(f => ({ ...f, ruolo: e.target.value }))}><option value="">TM e VM</option><option value="TM">Solo TM</option><option value="VM">Solo VM</option></select>
        <select value={filtri.negozio} onChange={e => setFiltri(f => ({ ...f, negozio: e.target.value }))}><option value="">Tutti i negozi di partenza</option>{opzioni.negozio.map(v => <option key={v} value={v}>{v}</option>)}</select>
        {attivi.map(([k, v]) => <button key={k} className="viz-chip" onClick={() => setFiltri(f => ({ ...f, [k]: '' }))} title="Togli il filtro">{ETICHETTE[k]}: {k === 'provenienza' || k === 'ruolo' ? v : v} ✕</button>)}
        {attivi.length > 1 && <button className="viz-link" style={{ marginTop: 0 }} onClick={() => setFiltri({ fy: '', edizione: '', provenienza: '', ruolo: '', negozio: '', regione: '' })}>Togli tutti</button>}
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-secondary)' }}>{righe.length} percorsi</span>
      </div>

      <Indicatori righe={righe} oggi={dati.oggi} />
      <div className="viz-griglia">
        <Imbuto righe={righe} oggi={dati.oggi} tip={tip} />
        <Mappa righe={righe} tip={tip} modo={modoMappa} setModo={(m) => { setModoMappa(m); setFiltri(f => ({ ...f, regione: '' })) }}
          regioneScelta={filtri.regione} onRegione={(reg) => imposta('regione', reg)} />
        <EsitiPerEdizione righe={righe} tip={tip} edizioneScelta={filtri.edizione} onEdizione={(e) => imposta('edizione', e)} />
        <Negozi righe={righe} tip={tip} negozioScelto={filtri.negozio} onNegozio={(n) => imposta('negozio', n)} />
        <Crescita righe={righe} oggi={dati.oggi} tip={tip} />
      </div>
      {tip.elemento}
    </div>
  )
}
