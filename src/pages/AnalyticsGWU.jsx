import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import { negozioBreve, useAccessoGwu } from '../utils/gwu'
import { origine, paeseEstero, regioneDi } from '../utils/regioni'
import { MAPPA_W, MAPPA_H, REGIONI_SVG } from '../utils/italiaSvg'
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
const RAMPA_MAPPA = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e']
const NEGATIVI = ['negativo', 'dimesso', 'interruzione', 'pdp']
const RUOLI_TM = ['Team Manager', 'Team Visual Manager']
const RUOLI_PERCORSO = ['GWU RA-TM', 'Team Manager', 'Team Visual Manager', 'Retail Assistant', '']

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)
const dataBreve = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '')
const piuGiorni = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const piuMesi = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10) }
const mesiTra = (da, a) => { const x = new Date(da), y = new Date(a); return (y.getFullYear() - x.getFullYear()) * 12 + (y.getMonth() - x.getMonth()) }
const chiaveEsito = (r) => (r.esito_finale === 'positivo' ? 'positivo' : NEGATIVI.includes(r.esito_finale) ? r.esito_finale : 'in_corso')
const concluso = (r) => r.esito_finale === 'positivo' || NEGATIVI.includes(r.esito_finale)
const regionePartenza = (r) => regioneDi(r.provincia_partenza) || ''
// Chi è nato all'estero (paese riconosciuto nella città di origine) va nel "mondo" accanto all'Italia (13/12/2026).
const ESTERO = 'Estero'
const regioneOrigine = (r) => {
  const reg = regioneDi(origine(r.citta_origine).regione)
  if (reg) return reg
  return paeseEstero(r.citta_origine) ? ESTERO : ''
}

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
const tassoPos = (lista) => { const c = lista.filter(concluso); return pct(c.filter(r => r.esito_finale === 'positivo').length, c.length) }
function Indicatori({ righe, oggi }) {
  const inCorso = righe.filter(r => r.fase === 'ra' || r.fase === 'tm_training')
  const ra = inCorso.filter(r => r.fase === 'ra').length
  const conclusi = righe.filter(concluso)
  const positivi = conclusi.filter(r => r.esito_finale === 'positivo').length
  const int = righe.filter(r => r.provenienza === 'INT'), est = righe.filter(r => r.provenienza === 'EST')
  const tra3 = piuMesi(oggi, 3), tra30 = piuGiorni(oggi, 30)
  const listaNomine = righe.filter(r => r.data_nomina >= oggi && r.data_nomina < tra3 && !NEGATIVI.includes(r.esito_finale))
  const listaTrasf = righe.filter(r => r.store_destinazione && r.scadenza_trasferimento >= oggi && r.scadenza_trasferimento < tra30 && !NEGATIVI.includes(r.esito_finale))
  const nomine = listaNomine.length, trasferimenti = listaTrasf.length
  // split INT/EST: numero e % sul totale del riquadro
  const split = (lista) => { const n = lista.length, i = lista.filter(r => r.provenienza === 'INT').length; return <>INT <b>{i}</b> ({pct(i, n)}%) · EST <b>{n - i}</b> ({pct(n - i, n)}%)</> }
  const usciteDi = (lista) => { const c = lista.filter(concluso); const u = c.filter(r => r.esito_finale !== 'positivo').length; return [u, c.length] }
  const [ui, ci] = usciteDi(int), [ue, ce] = usciteDi(est)
  const tile = (t, v, s) => <div className="viz-tile"><div className="t">{t}</div><div className="v">{v}</div><div className="s">{s}</div></div>
  return (
    <div className="viz-kpi">
      {tile('In percorso oggi', inCorso.length, `${ra} in RA · ${inCorso.length - ra} in TMT`)}
      {tile('Tasso di successo', `${pct(positivi, conclusi.length)}%`, <>INT <b>{tassoPos(int)}%</b> · EST <b>{tassoPos(est)}%</b><br />su {conclusi.length} percorsi conclusi</>)}
      {tile('Tasso di uscita', `${pct(conclusi.length - positivi, conclusi.length)}%`, <>INT <b>{ui}</b> ({pct(ui, ci)}%) · EST <b>{ue}</b> ({pct(ue, ce)}%)<br />{conclusi.length - positivi} usciti su {conclusi.length} conclusi</>)}
      {tile('Nomine prossimi 3 mesi', nomine, <>{split(listaNomine)}<br />entro il {dataBreve(tra3)}</>)}
      {tile('Trasferimenti prossimi 30 gg', trasferimenti, <>{split(listaTrasf)}<br />con destinazione scelta</>)}
    </div>
  )
}

// ── 2. Imbuto del percorso: INT ed EST a confronto, ognuno sulla propria base ──
const PROVENIENZE = [{ k: 'INT', label: 'Interni (INT)', colore: '#257de0' }, { k: 'EST', label: 'Esterni (EST)', colore: '#f47230' }]
function Imbuto({ righe, oggi, tip }) {
  const passi = (lista) => {
    const raOk = lista.filter(r => r.provenienza === 'INT' || r.esito_ra === 'positivo')
    const tmtOk = raOk.filter(r => r.esito_finale === 'positivo')
    const nominati = tmtOk.filter(r => r.data_nomina <= oggi)
    return [raOk.length, tmtOk.length, nominati.length, nominati.filter(r => r.utente_attivo).length]
  }
  const NOMI = [
    ['Superano la fase RA', 'Fase RA positiva (solo EST: gli INT non la fanno)'],
    ['Superano il TMT', 'Esito positivo del TM in training'],
    ['Nominati TM di ruolo', 'Positivi con la data di nomina già passata'],
    ['Ancora in azienda oggi', 'Nominati con il profilo Kollegas attivo'],
  ]
  const gruppi = PROVENIENZE.map(p => { const base = righe.filter(r => r.provenienza === p.k && concluso(r)); return { ...p, base: base.length, v: passi(base) } })
  const totale = gruppi.reduce((a, g) => a + g.base, 0)
  const W = 760, barra = 17, blocco = 2 * barra + 22, x0 = 190, larg = W - x0 - 70
  return (
    <Card largo titolo="Imbuto del percorso" sotto={<>Base: <b>{totale}</b> percorsi conclusi · INT {gruppi[0].base} · EST {gruppi[1].base} · % sulla propria base</>}
      tabella={<table className="viz-tabella"><thead><tr><th>Passaggio</th>{gruppi.map(g => <th key={g.k}>{g.k} (base {g.base})</th>)}</tr></thead>
        <tbody>{NOMI.map(([n], i) => <tr key={n}><td>{n}</td>{gruppi.map(g => <td key={g.k}>{g.k === 'INT' && i === 0 ? 'non prevista' : `${g.v[i]} · ${pct(g.v[i], g.base)}%`}</td>)}</tr>)}</tbody></table>}>
      <Legenda voci={PROVENIENZE} />
      <svg viewBox={`0 0 ${W} ${NOMI.length * blocco}`} width="100%" style={{ maxWidth: W, display: 'block' }} role="img" aria-label="Imbuto del percorso INT ed EST">
        {NOMI.map(([nome, spiega], i) => {
          const y = i * blocco
          return (
            <g key={nome} className="viz-hit" tabIndex={0}
              onMouseMove={e => tip.mostra(e, <><b>{nome}</b>{gruppi.map(g => <div key={g.k}><i style={{ background: g.colore }} />{g.k}: {g.k === 'INT' && i === 0 ? 'non prevista' : <>{pct(g.v[i], g.base)}% ({g.v[i]} su {g.base}){i > 0 && !(g.k === 'INT' && i === 1) && <> · {pct(g.v[i], g.v[i - 1])}% del passaggio prima</>}</>}</div>)}<span style={{ color: '#9c9c9c' }}>{spiega}</span></>)}
              onMouseLeave={tip.nascondi}>
              <rect x={0} y={y} width={W} height={blocco} fill="transparent" />
              <text x={x0 - 10} y={y + blocco / 2 + 4} textAnchor="end" fontSize="14" fill="var(--text-primary)">{nome}</text>
              {gruppi.map((g, j) => {
                const yy = y + 8 + j * (barra + 4)
                if (g.k === 'INT' && i === 0) return <text key={g.k} x={x0} y={yy + barra - 4} fontSize="12" fill="#9c9c9c">INT: non prevista</text>
                const p = pct(g.v[i], g.base), w = Math.max((p / 100) * larg, g.v[i] ? 2 : 0)
                return <g key={g.k}>
                  <rect className="viz-mark" x={x0} y={yy} width={w} height={barra} rx={3} fill={g.colore} />
                  <text x={x0 + w + 6} y={yy + barra - 4} fontSize="13" fontWeight="700" fill="var(--text-primary)">{p}%</text>
                </g>
              })}
            </g>
          )
        })}
      </svg>
    </Card>
  )
}

// ── 3. Esiti per edizione (colonne impilate, clic = filtra l'edizione) ──
function EsitiPerEdizione({ righe: tutteRighe, tip, onEdizione, edizioneScelta }) {
  const [modo, setModo] = useState('pct')
  const [prov, setProv] = useState('')
  const righe = useMemo(() => (prov ? tutteRighe.filter(r => r.provenienza === prov) : tutteRighe), [tutteRighe, prov])
  const tassoEd = (ed, k) => { const c = tutteRighe.filter(r => r.edizione === ed && r.provenienza === k && concluso(r)); return c.length ? `${pct(c.filter(r => r.esito_finale === 'positivo').length, c.length)}% (${c.length})` : '—' }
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
  const H = 120, basso = 26, sx = 30, colW = Math.max(12, Math.min(22, 700 / Math.max(edizioni.length, 1)))
  const W = sx + edizioni.length * (colW + 4) + 10
  const maxTot = Math.max(...edizioni.map(e => e.tot), 1)
  const scala = (v, tot) => (modo === 'pct' ? (v / Math.max(tot, 1)) * H : (v / maxTot) * H)
  const tacche = modo === 'pct' ? [0, 50, 100] : [0, Math.round(maxTot / 2), maxTot]
  return (
    <Card largo titolo="Esiti per edizione" sotto={`${prov ? `Solo ${prov} · ` : ''}Clicca una colonna per filtrare l'edizione`}
      destra={<div style={{ display: 'flex', gap: 6 }}>
        <Toggle valore={prov} opzioni={[['', 'INT + EST'], ['INT', 'Solo INT'], ['EST', 'Solo EST']]} onChange={setProv} />
        <Toggle valore={modo} opzioni={[['pct', '%'], ['num', 'Numeri']]} onChange={setModo} />
      </div>}
      tabella={<table className="viz-tabella"><thead><tr><th>Edizione</th>{ESITI_GRAFICO.map(e => <th key={e.k}>{e.label}</th>)}<th>Totale</th><th>% positivi</th><th>% pos INT (conclusi)</th><th>% pos EST (conclusi)</th></tr></thead>
        <tbody>{edizioni.map(g => <tr key={g.edizione}><td>{g.edizione}</td>{ESITI_GRAFICO.map(e => <td key={e.k}>{g[e.k]}</td>)}<td>{g.tot}</td><td>{pct(g.positivo, g.tot - g.in_corso)}%</td><td>{tassoEd(g.edizione, 'INT')}</td><td>{tassoEd(g.edizione, 'EST')}</td></tr>)}</tbody></table>}>
      <Legenda voci={ESITI_GRAFICO} />
      <div style={{ overflowX: 'auto' }}>
        <svg viewBox={`0 0 ${W} ${H + basso + 8}`} width={Math.max(W, 300)} height={H + basso + 8} role="img" aria-label="Esiti per edizione">
          {tacche.map(t => {
            const y = 8 + H - (modo === 'pct' ? (t / 100) * H : (t / maxTot) * H)
            return <g key={t}><line x1={sx} x2={W} y1={y} y2={y} stroke={t ? 'var(--grid)' : 'var(--baseline)'} strokeWidth="1" />
              <text x={sx - 5} y={y + 3} textAnchor="end" fontSize="9.5" fill="var(--text-secondary)">{t}{modo === 'pct' ? '%' : ''}</text></g>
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
                <text x={x + colW / 2} y={8 + H + 12} textAnchor="middle" fontSize="8.5" fill="var(--text-secondary)" transform={colW < 18 ? `rotate(-45 ${x + colW / 2} ${8 + H + 12})` : undefined}>{g.edizione}</text>
              </g>
            )
          })}
        </svg>
      </div>
    </Card>
  )
}

// ── 4a. Negozi di partenza: tasso di successo (con INT ed EST nel dettaglio) ──
// BP e SM (13/12/2026): "confronto" sono i percorsi di tutti i negozi (senza dati personali), con il proprio evidenziato.
function Negozi({ righe, tip, onNegozio, negozioScelto, confronto, mioNegozio }) {
  const base = confronto || righe
  const negozi = useMemo(() => {
    const m = new Map()
    for (const r of base) {
      if (!r.store_partenza) continue
      if (!m.has(r.store_partenza)) m.set(r.store_partenza, { nome: r.store_partenza, tot: 0, conclusi: 0, positivi: 0, in_corso: 0, lista: [] })
      const g = m.get(r.store_partenza)
      g.tot += 1; g.lista.push(r)
      if (concluso(r)) { g.conclusi += 1; if (r.esito_finale === 'positivo') g.positivi += 1 } else g.in_corso += 1
    }
    return [...m.values()].map(g => ({ ...g, tasso: pct(g.positivi, g.conclusi) })).sort((a, b) => b.tasso - a.tasso || b.conclusi - a.conclusi)
  }, [base])
  const riga = 17, x0 = 84, W = 440, larg = W - x0 - 72
  const conta = (lista, k) => { const c = lista.filter(r => r.provenienza === k && concluso(r)); return [c.filter(r => r.esito_finale === 'positivo').length, c.length] }
  return (
    <Card titolo="Successo per negozio di partenza"
      sotto={confronto ? <>Positivi sui percorsi conclusi · tutti i negozi a confronto, <b>il tuo è evidenziato</b></> : 'Positivi sui percorsi conclusi · clicca per filtrare'}
      tabella={<table className="viz-tabella"><thead><tr><th>Negozio</th><th>Conclusi</th><th>Tasso</th><th>INT</th><th>EST</th><th>In corso</th></tr></thead>
        <tbody>{negozi.map(g => { const [pi, ci] = conta(g.lista, 'INT'), [pe, ce] = conta(g.lista, 'EST'); return <tr key={g.nome}><td>{g.nome}</td><td>{g.conclusi}</td><td>{g.tasso}%</td><td>{ci ? `${pct(pi, ci)}%` : '—'}</td><td>{ce ? `${pct(pe, ce)}%` : '—'}</td><td>{g.in_corso}</td></tr> })}</tbody></table>}>
      <div style={{ maxHeight: 330, overflowY: 'auto' }}>
        <svg viewBox={`0 0 ${W} ${Math.max(negozi.length, 1) * riga + 4}`} width="100%" style={{ maxWidth: W }} role="img" aria-label="Tasso di successo per negozio">
          {[0, 50, 100].map(t => <line key={t} x1={x0 + (t / 100) * larg} x2={x0 + (t / 100) * larg} y1={0} y2={negozi.length * riga} stroke={t ? 'var(--grid)' : 'var(--baseline)'} />)}
          {negozi.map((g, i) => {
            const y = i * riga, w = Math.max((g.tasso / 100) * larg, g.conclusi ? 2 : 0)
            const mio = confronto && g.nome === mioNegozio
            const attenuato = !confronto && negozioScelto && negozioScelto !== g.nome
            const [pi, ci] = conta(g.lista, 'INT'), [pe, ce] = conta(g.lista, 'EST')
            return (
              <g key={g.nome} className={`viz-hit${attenuato ? ' viz-attenuato' : ''}`} tabIndex={0} onClick={() => !confronto && onNegozio(g.nome)}
                onMouseMove={e => tip.mostra(e, <><b>{g.nome}</b><br />Successo: {g.tasso}% ({g.positivi} su {g.conclusi})<br /><i style={{ background: '#257de0' }} />INT: {ci ? `${pct(pi, ci)}% (${pi} su ${ci})` : '—'}<br /><i style={{ background: '#f47230' }} />EST: {ce ? `${pct(pe, ce)}% (${pe} su ${ce})` : '—'}<br />{g.in_corso} ancora in corso</>)}
                onMouseLeave={tip.nascondi}>
                <rect x={0} y={y} width={W} height={riga} fill={mio ? '#FEF3C7' : 'transparent'} rx={mio ? 3 : 0} />
                <text x={x0 - 6} y={y + riga / 2 + 3.5} textAnchor="end" fontSize="10.5" fontWeight={mio ? 800 : 400} fill="var(--text-primary)">{mio ? '★ ' : ''}{negozioBreve(g.nome)}</text>
                <rect className="viz-mark" x={x0} y={y + 4} width={w} height={riga - 8} rx={3} fill={confronto && !mio ? '#9dc8f7' : mio ? '#f47230' : '#257de0'} />
                <text x={x0 + w + 5} y={y + riga / 2 + 3.5} fontSize="10.5" fontWeight="700" fill="var(--text-primary)">{g.conclusi ? `${g.tasso}%` : '—'}</text>
                <text x={x0 + w + 36} y={y + riga / 2 + 3.5} fontSize="9.5" fill="var(--text-secondary)">n={g.conclusi}</text>
              </g>
            )
          })}
        </svg>
      </div>
    </Card>
  )
}

// ── 4b. Piantina dell'Italia con le percentuali sopra ogni regione ──
const PICCOLE = ["Valle d'Aosta", 'Liguria', 'Molise', 'Umbria', 'Friuli-Venezia Giulia', 'Basilicata']
const SPOSTA_ETICHETTA = { Liguria: [6, -6], Campania: [4, 0], Lazio: [-2, 2], Calabria: [2, 0], 'Friuli-Venezia Giulia': [2, 0] }
function Mappa({ righe, tip, onRegione, regioneScelta, modo, setModo }) {
  const [metrica, setMetrica] = useState('quota')
  const gruppi = useMemo(() => PROVENIENZE.map(p => {
    const m = {}
    let conReg = 0, tot = 0
    for (const r of righe) {
      if (r.provenienza !== p.k) continue
      tot += 1
      const reg = modo === 'origine' ? regioneOrigine(r) : regionePartenza(r)
      if (!reg) continue
      conReg += 1
      m[reg] = m[reg] || { tot: 0, conclusi: 0, positivi: 0, paesi: {} }
      m[reg].tot += 1
      if (reg === ESTERO) { const p = paeseEstero(r.citta_origine); m[reg].paesi[p] = (m[reg].paesi[p] || 0) + 1 }
      if (concluso(r)) { m[reg].conclusi += 1; if (r.esito_finale === 'positivo') m[reg].positivi += 1 }
    }
    return { ...p, dati: m, conReg, senza: tot - conReg }
  }), [righe, modo])
  const valore = (g, d) => (!d ? null : metrica === 'quota' ? pct(d.tot, g.conReg) : d.conclusi ? pct(d.positivi, d.conclusi) : null)
  // stessa scala per le due piantine, così i colori si confrontano
  const max = metrica === 'quota' ? Math.max(1, ...gruppi.flatMap(g => Object.values(g.dati).map(d => valore(g, d)).filter(v => v != null))) : 100
  const passo = (v) => (v == null ? -1 : Math.min(RAMPA_MAPPA.length - 1, Math.round((v / max) * (RAMPA_MAPPA.length - 1))))
  const regioni = [...new Set(gruppi.flatMap(g => Object.keys(g.dati)))]
  const cella = (g, reg) => { const d = g.dati[reg]; return d ? `${d.tot} · ${pct(d.tot, g.conReg)}% · ${d.conclusi ? `${pct(d.positivi, d.conclusi)}% pos` : '—'}` : '—' }
  // Il "mondo" accanto all'Italia: tutti i nati all'estero del gruppo, colorati con la stessa scala delle regioni.
  const mondo = (g) => {
    const d = g.dati[ESTERO], v = valore(g, d), s = passo(v)
    const colore = s < 0 ? '#eef0f3' : RAMPA_MAPPA[s]
    const paesi = d ? Object.entries(d.paesi).sort((a, b) => b[1] - a[1]) : []
    const attenuato = regioneScelta && regioneScelta !== ESTERO
    return (
      <div style={{ width: 92, flexShrink: 0, textAlign: 'center', alignSelf: 'center' }}>
        <svg viewBox="-2 -2 84 84" width="84" role="img" aria-label={`Nati all'estero, ${g.label}`}
          className={`viz-regione${attenuato ? ' viz-attenuato' : ''}${regioneScelta === ESTERO ? ' scelta' : ''}`}
          style={{ cursor: d ? 'pointer' : 'default', overflow: 'visible' }} tabIndex={0} onClick={() => d && onRegione(ESTERO)}
          onMouseMove={e => tip.mostra(e, <><b>Nati all'estero</b> · {g.k}<br />{d ? <>{d.tot} persone · {pct(d.tot, g.conReg)}% degli {g.k}<br />
            {d.conclusi ? `${pct(d.positivi, d.conclusi)}% positivi sui ${d.conclusi} conclusi` : 'nessun percorso concluso'}<br />
            {paesi.slice(0, 8).map(([p, n]) => <span key={p}>{p}: {n}<br /></span>)}
            {paesi.length > 8 && <span>Altri paesi ({paesi.length - 8}): {paesi.slice(8).reduce((t, [, n]) => t + n, 0)}<br /></span>}</> : 'nessuna persona'}</>)}
          onMouseLeave={tip.nascondi}>
          <g filter="url(#ombra-it)">
            <circle cx="40" cy="40" r="38" fill={colore} stroke="#fff" strokeWidth="1.5" />
          </g>
          <g fill="none" stroke={s >= 4 ? 'rgba(255,255,255,0.55)' : 'rgba(14,61,126,0.35)'} strokeWidth="1.2" pointerEvents="none">
            <ellipse cx="40" cy="40" rx="16" ry="38" /><ellipse cx="40" cy="40" rx="30" ry="38" /><line x1="40" y1="2" x2="40" y2="78" />
            <line x1="2" y1="40" x2="78" y2="40" /><path d="M8 22 Q40 30 72 22" /><path d="M8 58 Q40 50 72 58" />
          </g>
          {v != null && <text x="40" y="44" textAnchor="middle" fontSize="13" fontWeight="700" pointerEvents="none"
            fill={s >= 4 ? '#fff' : '#0e3d7e'} stroke={s >= 4 ? 'none' : 'rgba(255,255,255,0.85)'} strokeWidth="2" paintOrder="stroke">{v === 0 && metrica === 'quota' ? '<1' : v}%</text>}
        </svg>
        <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-primary)', marginTop: 2 }}>Estero</div>
        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{d ? `${d.tot} persone` : 'nessuno'}</div>
      </div>
    )
  }
  const piantina = (g) => (
    <div key={g.k} style={{ flex: '1 1 300px', maxWidth: modo === 'origine' ? 540 : 440, minWidth: 0 }}>
      <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}><i style={{ width: 11, height: 11, borderRadius: 2, background: g.colore, display: 'inline-block' }} />{g.label}</div>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
      <svg viewBox={`-4 -4 ${MAPPA_W + 8} ${MAPPA_H + 8}`} width="100%" style={{ flex: 1, minWidth: 0 }} role="img" aria-label={`Piantina dell'Italia, ${g.label}`}>
        <g filter="url(#ombra-it)">
          {REGIONI_SVG.map(reg => {
            const d = g.dati[reg.nome], v = valore(g, d), s = passo(v)
            const attenuata = regioneScelta && regioneScelta !== reg.nome
            return (
              <path key={reg.nome} d={reg.d} className={`viz-regione${attenuata ? ' viz-attenuato' : ''}${regioneScelta === reg.nome ? ' scelta' : ''}`}
                fill={s < 0 ? '#eef0f3' : RAMPA_MAPPA[s]} tabIndex={0} onClick={() => d && onRegione(reg.nome)}
                onMouseMove={e => tip.mostra(e, <><b>{reg.nome}</b> · {g.k}<br />{d ? <>{d.tot} persone · {pct(d.tot, g.conReg)}% degli {g.k}<br />{d.conclusi ? `${pct(d.positivi, d.conclusi)}% positivi sui ${d.conclusi} conclusi` : 'nessun percorso concluso'}</> : 'nessuna persona'}</>)}
                onMouseLeave={tip.nascondi} />
            )
          })}
        </g>
        {REGIONI_SVG.map(reg => {
          const v = valore(g, g.dati[reg.nome])
          if (v == null) return null
          const [dx, dy] = SPOSTA_ETICHETTA[reg.nome] || [0, 0]
          const scuro = passo(v) >= 4
          return <text key={reg.nome} x={reg.cx + dx} y={reg.cy + dy + 2.5} textAnchor="middle" fontSize={PICCOLE.includes(reg.nome) ? 6 : 7.5} fontWeight="700" pointerEvents="none"
            fill={scuro ? '#fff' : '#0e3d7e'} stroke={scuro ? 'none' : 'rgba(255,255,255,0.85)'} strokeWidth="1.6" paintOrder="stroke">{v === 0 && metrica === 'quota' ? '<1' : v}%</text>
        })}
      </svg>
      {modo === 'origine' && mondo(g)}
      </div>
      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
        {modo === 'origine' ? `${g.conReg} con origine nota` : `${g.conReg} con regione`}{g.senza > 0 && ` · ${g.senza} senza${modo === 'origine' ? ' (n.d.)' : ''}`}
      </div>
    </div>
  )
  return (
    <Card largo titolo={modo === 'origine' ? 'Da dove arrivano' : 'Dove sono i negozi di partenza'}
      sotto={metrica === 'quota' ? '% sul proprio gruppo (INT o EST) · clicca per filtrare' : '% di positivi sui percorsi conclusi · clicca per filtrare'}
      destra={<div style={{ display: 'grid', gap: 4, justifyItems: 'end' }}>
        <Toggle valore={modo} opzioni={[['origine', 'Origine'], ['partenza', 'Negozi']]} onChange={setModo} />
        <Toggle valore={metrica} opzioni={[['quota', '% persone'], ['successo', '% positivi']]} onChange={setMetrica} />
      </div>}
      tabella={<table className="viz-tabella"><thead><tr><th>Regione</th>{gruppi.map(g => <th key={g.k}>{g.k}: persone · % · positivi</th>)}</tr></thead>
        <tbody>{regioni.sort((a, b) => gruppi.reduce((x, g) => x + (g.dati[b]?.tot || 0), 0) - gruppi.reduce((x, g) => x + (g.dati[a]?.tot || 0), 0)).map(reg => <tr key={reg}><td>{reg}</td>{gruppi.map(g => <td key={g.k}>{cella(g, reg)}</td>)}</tr>)}</tbody></table>}>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs><filter id="ombra-it" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="1.5" stdDeviation="2" floodOpacity="0.18" /></filter></defs></svg>
      <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'center' }}>
        {gruppi.map(piantina)}
      </div>
      <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
        <span>0%</span><span style={{ display: 'flex', gap: 2 }}>{RAMPA_MAPPA.map(c => <span key={c} style={{ width: 13, height: 8, background: c, borderRadius: 2 }} />)}</span><span>{max}%</span>
        <span>· stessa scala per le due piantine</span>
      </div>
    </Card>
  )
}

// ── 7. Crescita dopo il percorso ──
function Crescita({ righe, oggi, tip }) {
  const [prov, setProv] = useState('')
  const tuttiNominati = righe.filter(r => r.esito_finale === 'positivo' && r.data_nomina <= oggi)
  const nominati = prov ? tuttiNominati.filter(r => r.provenienza === prov) : tuttiNominati
  const conta = (lista) => Object.fromEntries(CRESCITA.map(c => [c.k, lista.filter(r => categoriaCrescita(r) === c.k).length]))
  const totale = conta(nominati)
  const fasce = [['0–6 mesi', 0, 6], ['6–12 mesi', 6, 12], ['12–24 mesi', 12, 24], ['oltre 24', 24, 999]].map(([nome, da, a]) => {
    const lista = nominati.filter(r => { const m = mesiTra(r.data_nomina, oggi); return m >= da && m < a })
    return { nome, n: lista.length, ...conta(lista) }
  })
  const perProv = PROVENIENZE.map(p => { const l = tuttiNominati.filter(r => r.provenienza === p.k); return { ...p, n: l.length, ...conta(l) } })
  const fasceProv = PROVENIENZE.flatMap(p => [['0–6 mesi', 0, 6], ['6–12 mesi', 6, 12], ['12–24 mesi', 12, 24], ['oltre 24', 24, 999]].map(([nome, da, a]) => {
    const lista = tuttiNominati.filter(r => { const m = mesiTra(r.data_nomina, oggi); return r.provenienza === p.k && m >= da && m < a })
    return { nome: `${p.k} · ${nome}`, n: lista.length, ...conta(lista) }
  }))
  const inAzienda = nominati.length - totale.uscito
  const barra = (g, n, alto = 14) => {
    let x = 0
    return (
      <svg viewBox={`0 0 1000 ${alto}`} width="100%" height={alto} preserveAspectRatio="none" style={{ display: 'block' }}>
        {CRESCITA.map(c => {
          const w = n ? (g[c.k] / n) * 1000 : 0
          if (!w) return null
          const el = <rect key={c.k} className="viz-mark" x={x + 1} y={0} width={Math.max(w - 2, 1)} height={alto} rx={3} fill={c.colore}
            onMouseMove={e => tip.mostra(e, <><i style={{ background: c.colore }} /><b>{c.label}</b><br />{g[c.k]} persone · {pct(g[c.k], n)}%</>)}
            onMouseLeave={tip.nascondi} style={{ cursor: 'default' }} />
          x += w
          return el
        })}
      </svg>
    )
  }
  const righeBarre = (lista) => lista.map(f => (
    <div key={f.nome || f.k} style={{ display: 'contents' }}>
      <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{f.nome || f.label}</span>
      {f.n ? barra(f, f.n) : <span style={{ fontSize: 10.5, color: '#9c9c9c' }}>nessuno</span>}
      <span style={{ fontSize: 10.5, color: 'var(--text-secondary)', textAlign: 'right' }}>n={f.n}</span>
    </div>
  ))
  return (
    <Card titolo="Crescita dopo il percorso" sotto={`Le ${nominati.length} persone nominate TM di ruolo${prov ? ` (solo ${prov})` : ''}: ruolo di oggi`}
      destra={<Toggle valore={prov} opzioni={[['', 'INT + EST'], ['INT', 'Solo INT'], ['EST', 'Solo EST']]} onChange={setProv} />}
      tabella={<table className="viz-tabella"><thead><tr><th>Gruppo</th><th>Persone</th>{CRESCITA.map(c => <th key={c.k}>{c.label}</th>)}</tr></thead>
        <tbody>{[{ nome: 'Tutti', n: tuttiNominati.length, ...conta(tuttiNominati) }, ...perProv.map(p => ({ ...p, nome: p.k })), ...fasceProv].map(f => <tr key={f.nome}><td>{f.nome}</td><td>{f.n}</td>{CRESCITA.map(c => <td key={c.k}>{f[c.k]} ({pct(f[c.k], f.n)}%)</td>)}</tr>)}</tbody></table>}>
      <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', margin: '0 0 8px' }}>
        <div><div className="viz-hero">{pct(inAzienda, nominati.length)}%</div><div className="viz-hero-s">ancora in azienda ({inAzienda})</div></div>
        <div><div className="viz-hero">{pct(totale.cresciuto, nominati.length)}%</div><div className="viz-hero-s">cresciuti oltre TM ({totale.cresciuto})</div></div>
      </div>
      <Legenda voci={CRESCITA} />
      <div style={{ display: 'grid', gridTemplateColumns: '78px 1fr 40px', gap: '6px 8px', alignItems: 'center' }}>
        {righeBarre(perProv.map(p => ({ ...p, nome: p.k })))}
        <span style={{ gridColumn: '1 / -1', borderTop: '1px solid var(--grid)', margin: '2px 0' }} />
        {righeBarre(fasce)}
      </div>
      <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', marginTop: 8 }}>
        Si legge dal ruolo di oggi in Kollegas. Chi non ha un profilo (storico già uscito prima di Kollegas) è contato tra gli usciti.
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
            {dati.abilitati.length === 0 && <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Oltre a te la vedono sempre Area Manager e HO (sola consultazione).</span>}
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

  const confronto = useMemo(() => (dati?.confronto_negozi ? dati.confronto_negozi.filter(r =>
    (!filtri.fy || r.fy === filtri.fy) && (!filtri.edizione || r.edizione === filtri.edizione)
    && (!filtri.provenienza || r.provenienza === filtri.provenienza) && (!filtri.ruolo || r.ruolo_target === filtri.ruolo)
  ) : null), [dati, filtri])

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
        <Negozi righe={righe} tip={tip} negozioScelto={filtri.negozio} onNegozio={(n) => imposta('negozio', n)}
          confronto={confronto} mioNegozio={dati.mio_negozio} />
        <Crescita righe={righe} oggi={dati.oggi} tip={tip} />
      </div>
      {tip.elemento}
    </div>
  )
}
