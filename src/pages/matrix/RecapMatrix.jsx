import toast from 'react-hot-toast'
import { somma } from '../../utils/matrix'
import { scaricaExcel } from '../../utils/gwu'

// RECAP (22/12/2026): la tabella "Vacancies" del file Mapping Manager, negozio per negozio.
// Stessi conteggi del Grand Total: Team Ideal, team operativo (senza lunghe assenze), GWU RA-TM in training.
// Si scarica come immagine (disegnata qui, PNG) o in Excel (/matrix/recap/excel/, stessi calcoli lato server).

const SOGLIA = -15 // da -15% in giù la % si evidenzia in giallo, come nel file
const COLONNE = [
  { titolo: ['STORES'], larghezza: 200, allinea: 'left' },
  { titolo: ['Team ideale', '(no Plume)'], larghezza: 95 },
  { titolo: ['Actual', 'OPERATIVO', 'TM-VM-DM-AM-SM', '(no long abs)'], larghezza: 130, piccole: [2] },
  { titolo: ['Vacancies'], larghezza: 95 },
  { titolo: ['%', 'vacancies'], larghezza: 95 },
  { titolo: ['TM', 'in', 'Training'], larghezza: 80 },
]
const AZZURRO = '#BFE3EE'

export function nomeNegozio(n) {
  let nome = (n.nome || '').replace(/^Primark\s+/i, '').trim()
  if (n.codice && nome.endsWith(` ${n.codice}`)) nome = nome.slice(0, -(String(n.codice).length + 1))
  return n.codice ? `${n.codice} ${nome}` : nome
}

export function righeRecap(negozi, conteggi) {
  const righe = negozi.map(n => {
    const c = conteggi[n.id]
    const ideale = somma(n.ideale)
    const operativo = somma(c.operativo)
    return { id: n.id, negozio: nomeNegozio(n), ideale, operativo, vac: operativo - ideale, tm: c.gwu,
      pct: ideale ? Math.round(((operativo - ideale) / ideale) * 100) : null }
  })
  const ideale = righe.reduce((t, r) => t + r.ideale, 0)
  const operativo = righe.reduce((t, r) => t + r.operativo, 0)
  const totale = { negozio: 'TOTALE', ideale, operativo, vac: operativo - ideale, tm: righe.reduce((t, r) => t + r.tm, 0),
    pct: ideale ? Math.round(((operativo - ideale) / ideale) * 100) : null }
  return { righe, totale }
}

const valori = (r) => [r.negozio, r.ideale, r.operativo, r.vac, r.pct === null ? '' : `${r.pct}%`, r.tm]
const evidenzia = (r) => r.pct !== null && r.pct <= SOGLIA

// Disegna la tabella su un canvas (2× per la nitidezza) e la scarica in PNG.
function scaricaImmagine(righe, totale, oggi) {
  const scala = 2
  const altTestata = 70, alt = 24, larghezza = COLONNE.reduce((t, c) => t + c.larghezza, 0)
  const altezza = altTestata + alt * (righe.length + 1) + 26
  const canvas = document.createElement('canvas')
  canvas.width = larghezza * scala
  canvas.height = altezza * scala
  const ctx = canvas.getContext('2d')
  ctx.scale(scala, scala)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, larghezza, altezza)
  ctx.strokeStyle = '#7F7F7F'
  ctx.lineWidth = 0.7
  ctx.textBaseline = 'middle'

  let x = 0
  for (const col of COLONNE) {
    ctx.fillStyle = AZZURRO
    ctx.fillRect(x, 0, col.larghezza, altTestata)
    ctx.strokeRect(x, 0, col.larghezza, altTestata)
    const n = col.titolo.length
    col.titolo.forEach((t, i) => {
      const piccola = col.piccole?.includes(i)
      ctx.font = `${piccola ? 600 : 700} ${piccola ? 8.5 : 11.5}px Arial`
      ctx.fillStyle = '#111'
      ctx.textAlign = 'center'
      ctx.fillText(t, x + col.larghezza / 2, altTestata / 2 + (i - (n - 1) / 2) * 13)
    })
    x += col.larghezza
  }

  const riga = (r, y, finale) => {
    let cx = 0
    valori(r).forEach((v, i) => {
      const col = COLONNE[i]
      ctx.fillStyle = finale ? '#D9D9D9' : (i === 4 && evidenzia(r)) ? '#FCE9A6' : '#fff'
      ctx.fillRect(cx, y, col.larghezza, alt)
      ctx.strokeRect(cx, y, col.larghezza, alt)
      ctx.font = `${finale ? 700 : 400} 12px Arial`
      ctx.fillStyle = (!finale && i === 4 && evidenzia(r)) ? '#B45309' : '#111'
      ctx.textAlign = col.allinea === 'left' ? 'left' : 'center'
      ctx.fillText(String(v), col.allinea === 'left' ? cx + 6 : cx + col.larghezza / 2, y + alt / 2)
      cx += col.larghezza
    })
  }
  righe.forEach((r, i) => riga(r, altTestata + i * alt, false))
  riga(totale, altTestata + righe.length * alt, true)
  ctx.font = 'italic 10px Arial'
  ctx.fillStyle = '#7F7F7F'
  ctx.textAlign = 'left'
  ctx.fillText(`Kollegas · Matrix · dati al ${oggi}`, 4, altezza - 12)

  canvas.toBlob((blob) => {
    if (!blob) { toast.error('Immagine non riuscita.'); return }
    const link = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = link
    a.download = `RECAP_vacancies_${oggi.split('/').reverse().join('')}.png`
    a.click()
    URL.revokeObjectURL(link)
  }, 'image/png')
}

export default function RecapMatrix({ dati, conteggi }) {
  const negozi = [...dati.negozi].sort((a, b) => String(a.codice || '').localeCompare(String(b.codice || ''), 'it', { numeric: true }))
  const { righe, totale } = righeRecap(negozi, conteggi)
  const oggi = new Date(dati.oggi + 'T00:00:00').toLocaleDateString('it-IT')
  const bordo = '1px solid #7F7F7F'
  const th = { background: AZZURRO, color: '#111', border: bordo, textAlign: 'center', verticalAlign: 'middle', fontSize: 12, lineHeight: 1.2, padding: '6px 8px', position: 'static' }
  const td = { border: bordo, textAlign: 'center', padding: '3px 8px', fontSize: 12.5 }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12.5, color: '#6B7280' }}>
          Vacancies del team operativo sul Team Ideal, dati al {oggi}. In giallo i negozi da −15% in giù.
        </span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          <button className="btn btn-secondary btn-sm" onClick={() => scaricaImmagine(righe, totale, oggi)}>🖼️ Scarica immagine</button>
          <button className="btn btn-secondary btn-sm"
            onClick={() => scaricaExcel('/matrix/recap/excel/', `RECAP_vacancies_${dati.oggi.replaceAll('-', '')}.xlsx`)
              .catch(() => toast.error('Download non riuscito.'))}>⬇ Excel</button>
        </span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: 'auto', background: '#fff' }}>
          <thead><tr>
            {COLONNE.map((c, i) => (
              <th key={i} style={{ ...th, width: c.larghezza, textAlign: 'center' }}>
                {c.titolo.map((t, j) => (
                  <div key={j} style={{ fontSize: c.piccole?.includes(j) ? 9.5 : 12, fontWeight: c.piccole?.includes(j) ? 600 : 700, textAlign: 'center' }}>{t}</div>
                ))}
              </th>
            ))}
          </tr></thead>
          <tbody>
            {righe.map(r => (
              <tr key={r.id}>
                <td style={{ ...td, textAlign: 'left' }}>{r.negozio}</td>
                <td style={td}>{r.ideale}</td>
                <td style={td}>{r.operativo}</td>
                <td style={td}>{r.vac}</td>
                <td style={{ ...td, ...(evidenzia(r) ? { background: '#FCE9A6', color: '#B45309' } : {}) }}>{r.pct === null ? '' : `${r.pct}%`}</td>
                <td style={td}>{r.tm}</td>
              </tr>
            ))}
            <tr style={{ background: '#D9D9D9', fontWeight: 700 }}>
              {valori(totale).map((v, i) => <td key={i} style={{ ...td, textAlign: i === 0 ? 'left' : 'center' }}>{v}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}
