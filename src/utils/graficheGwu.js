// Grafiche dei Modelli statici GWU (23/12/2026), disegnate su canvas senza librerie. Vedi components/posta/ModelliStatici.jsx.
const W = 900
const M = 44 // margine
export const BLU = '#1F3864'
const FONT = '"Segoe UI", Arial, sans-serif'
export const fmt = (iso) => (iso ? new Date(iso + 'T00:00:00').toLocaleDateString('it-IT') : '')
export const elenco = (voci) => (voci.length <= 1 ? voci.join('') : `${voci.slice(0, -1).join(', ')} e ${voci[voci.length - 1]}`)

let logo = null
export const caricaLogo = (src = '/email-logo.png') => new Promise((ok) => {
  if (logo) { ok(logo); return }
  const img = new Image()
  img.onload = () => { logo = img; ok(img) }
  img.onerror = () => ok(null)
  img.src = src
})

// --- primitive di disegno ---
function testoACapo(ctx, testo, x, y, larghezza, alt, disegna = true) {
  const parole = String(testo).split(' ')
  let riga = ''
  for (const p of parole) {
    const prova = riga ? `${riga} ${p}` : p
    if (ctx.measureText(prova).width > larghezza && riga) {
      if (disegna) ctx.fillText(riga, x, y)
      y += alt
      riga = p
    } else riga = prova
  }
  if (riga) { if (disegna) ctx.fillText(riga, x, y); y += alt }
  return y
}

function rett(ctx, x, y, w, h, r, riempi, bordo, spessore = 1) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  if (riempi) { ctx.fillStyle = riempi; ctx.fill() }
  if (bordo) { ctx.strokeStyle = bordo; ctx.lineWidth = spessore; ctx.stroke() }
}

function font(ctx, peso, dim) { ctx.font = `${peso} ${dim}px ${FONT}` }

function testata(ctx, titolo) {
  const g = ctx.createLinearGradient(0, 0, W, 0)
  g.addColorStop(0, '#38BDF8'); g.addColorStop(0.5, '#2563EB'); g.addColorStop(1, '#7C3AED')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, 100)
  rett(ctx, M, 22, 120, 56, 10, '#fff')
  if (logo) {
    const h = 40, w = Math.min(104, (logo.width / logo.height) * h)
    ctx.drawImage(logo, M + 60 - w / 2, 30, w, h)
  } else {
    font(ctx, 800, 20); ctx.fillStyle = BLU; ctx.textBaseline = 'middle'; ctx.fillText('Kollegas', M + 14, 50)
  }
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#fff'
  font(ctx, 800, 25); ctx.fillText(titolo, M + 145, 52)
  font(ctx, 400, 14); ctx.fillText('Percorsi GWU RA-TM · Area Riservata di Kollegas', M + 145, 74)
  return 140
}

function inizio(ctx, f, y, disegna) {
  ctx.fillStyle = '#111827'
  font(ctx, 700, 22); if (disegna) ctx.fillText('Ciao,', M, y); y += 34
  font(ctx, 400, 18)
  y = testoACapo(ctx, `si è aperta la fase di ${f.fase} per ${f.edizioni.length > 1 ? 'le edizioni' : "l'edizione"} ${elenco(f.edizioni)}.`, M, y, W - 2 * M, 27, disegna)
  y += 6
  if (disegna) {
    rett(ctx, M, y, W - 2 * M, 40, 8, '#FFFBEB', '#B45309', 1.5)
    const scritta = `DA VALUTARE ENTRO IL ${fmt(f.entro)}`
    font(ctx, 700, 16); ctx.fillStyle = '#B45309'
    ctx.fillText(scritta, M + 16, y + 26)
    const dopo = M + 16 + ctx.measureText(scritta).width + 10
    font(ctx, 400, 13); ctx.fillStyle = '#6B7280'
    ctx.fillText(`· ${f.persone.length} ${f.persone.length === 1 ? 'persona' : 'persone'}`, dopo, y + 26)
  }
  return y + 62
}

function piede(ctx, y, email, disegna) {
  ctx.strokeStyle = '#E5E7EB'; ctx.lineWidth = 1
  if (disegna) { ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke() }
  y += 26
  font(ctx, 400, 13); ctx.fillStyle = '#6B7280'
  y = testoACapo(ctx, `Per qualsiasi necessità scrivi a ${email} oppure accedi alla sezione Guida per un refresh dei vari passaggi.`, M, y, W - 2 * M, 19, disegna)
  return y + 18
}

// --- i quattro passaggi, ognuno con una piccola riproduzione della schermata ---
function passo(ctx, n, titolo, x, y, w, h, scena) {
  rett(ctx, x, y, w, h, 12, '#F8FAFC', '#CBD5E1')
  ctx.beginPath(); ctx.arc(x + 26, y + 28, 15, 0, Math.PI * 2); ctx.fillStyle = BLU; ctx.fill()
  font(ctx, 800, 15); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(String(n), x + 26, y + 33)
  ctx.textAlign = 'left'
  font(ctx, 700, 16); ctx.fillStyle = BLU; ctx.fillText(titolo, x + 50, y + 34)
  scena(x + 18, y + 56, w - 36, h - 72)
}

function passaggi(ctx, y, entro) {
  const gap = 16, w = (W - 2 * M - gap) / 2, h = 196
  font(ctx, 700, 17); ctx.fillStyle = '#111827'
  ctx.fillText('Accedi all\'area riservata nella sezione Full list, clicca valuta e salva.', M, y); y += 22
  font(ctx, 400, 13); ctx.fillStyle = '#6B7280'; ctx.fillText('Ecco i passaggi:', M, y); y += 16
  const menu = (x, yy, ww, voci) => {
    rett(ctx, x, yy, ww, 26 + voci.length * 28, 8, '#1E293B')
    font(ctx, 700, 11); ctx.fillStyle = '#94A3B8'; ctx.fillText('AREA RISERVATA', x + 12, yy + 18)
    voci.forEach(([t, attiva], i) => {
      const vy = yy + 26 + i * 28
      if (attiva) rett(ctx, x + 6, vy, ww - 12, 24, 6, '#2563EB')
      font(ctx, attiva ? 700 : 400, 13); ctx.fillStyle = attiva ? '#fff' : '#CBD5E1'; ctx.fillText(t, x + 14, vy + 17)
    })
  }
  passo(ctx, 1, 'Entra nell\'Area Riservata', M, y, w, h, (x, yy, ww) => {
    font(ctx, 400, 13); ctx.fillStyle = '#374151'; ctx.fillText('Accedi a Kollegas e scrivi il tuo PIN di 6 cifre:', x, yy + 6)
    for (let i = 0; i < 6; i++) {
      rett(ctx, x + i * 42, yy + 22, 34, 40, 6, '#fff', '#94A3B8')
      ctx.beginPath(); ctx.arc(x + i * 42 + 17, yy + 42, 5, 0, Math.PI * 2); ctx.fillStyle = BLU; ctx.fill()
    }
    rett(ctx, x, yy + 76, 90, 32, 6, '#2563EB')
    font(ctx, 700, 14); ctx.fillStyle = '#fff'; ctx.fillText('Entra', x + 26, yy + 97)
  })
  passo(ctx, 2, 'Apri Full list GWU', M + w + gap, y, w, h, (x, yy, ww) => {
    menu(x, yy, Math.min(230, ww), [['🗂️ Full list GWU', true], ['📊 Analytics GWU', false], ['📘 Guida', false]])
    font(ctx, 400, 12.5); ctx.fillStyle = '#374151'
    testoACapo(ctx, 'Nel menu a sinistra, gruppo Area Riservata.', x + 244, yy + 30, ww - 244, 18)
  })
  y += h + gap
  passo(ctx, 3, 'Clicca valuta accanto al nome', M, y, w, h, (x, yy, ww) => {
    rett(ctx, x, yy, ww, 104, 8, '#FFFBEB', '#B45309', 1.5)
    font(ctx, 700, 12); ctx.fillStyle = '#B45309'; ctx.fillText(`DA VALUTARE ENTRO IL ${fmt(entro)}`, x + 10, yy + 20)
    rett(ctx, x + 8, yy + 32, ww - 16, 30, 4, '#fff', '#E5E7EB')
    font(ctx, 600, 13); ctx.fillStyle = '#111827'; ctx.fillText('Rossi Mario', x + 16, yy + 52)
    font(ctx, 400, 12); ctx.fillStyle = '#6B7280'; ctx.fillText('12.26 · INT', x + 112, yy + 52)
    const bx = x + ww - 86
    rett(ctx, bx - 4, yy + 36, 70, 22, 4, '#EEF2F8', BLU, 2)
    font(ctx, 700, 11); ctx.fillStyle = BLU; ctx.fillText('VALUTA', bx + 9, yy + 51)
    rett(ctx, bx - 9, yy + 31, 80, 32, 7, null, '#DC2626', 2.5)  // il tasto da premere, cerchiato in rosso
    font(ctx, 400, 12); ctx.fillStyle = '#374151'; ctx.fillText('Le persone da valutare sono in cima alla lista.', x + 10, yy + 88)
  })
  passo(ctx, 4, 'Scegli l\'esito e salva', M + w + gap, y, w, h, (x, yy, ww) => {
    rett(ctx, x, yy, ww, 112, 8, '#fff', '#CBD5E1')
    font(ctx, 600, 11.5); ctx.fillStyle = '#374151'; ctx.fillText('Esito *', x + 12, yy + 18)
    rett(ctx, x + 12, yy + 24, ww / 2 - 20, 26, 5, '#fff', '#94A3B8')
    font(ctx, 400, 12.5); ctx.fillStyle = '#111827'; ctx.fillText('Positivo  ▾', x + 20, yy + 42)
    font(ctx, 600, 11.5); ctx.fillStyle = '#374151'; ctx.fillText('Store consigliato *', x + ww / 2, yy + 18)
    rett(ctx, x + ww / 2, yy + 24, ww / 2 - 12, 26, 5, '#fff', '#94A3B8')
    font(ctx, 400, 12.5); ctx.fillStyle = '#111827'; ctx.fillText('Alto flusso  ▾', x + ww / 2 + 8, yy + 42)
    rett(ctx, x + ww - 152, yy + 70, 140, 32, 6, '#2563EB')
    font(ctx, 700, 13); ctx.fillStyle = '#fff'; ctx.fillText('Salva valutazione', x + ww - 140, yy + 91)
    font(ctx, 400, 11.5); ctx.fillStyle = '#6B7280'; ctx.fillText('+ commenti', x + 12, yy + 91)
  })
  return y + h + 30
}

function tabellaPersone(ctx, y, persone, disegna) {
  const col = [['Persona', 200], ['Ed.', 90], ['Negozio di partenza', 170], ['Origine', 176], ['Domicilio', 176]]
  font(ctx, 700, 17); ctx.fillStyle = '#111827'
  if (disegna) ctx.fillText('Persone da valutare', M, y)
  y += 14
  const alt = 30
  if (disegna) {
    let x = M
    rett(ctx, M, y, W - 2 * M, alt, 0, BLU)
    font(ctx, 700, 13); ctx.fillStyle = '#fff'
    col.forEach(([t, w]) => { ctx.fillText(t, x + 10, y + 20); x += w })
  }
  y += alt
  persone.forEach((p, i) => {
    if (disegna) {
      ctx.fillStyle = i % 2 ? '#F8FAFC' : '#fff'; ctx.fillRect(M, y, W - 2 * M, alt)
      ctx.strokeStyle = '#E5E7EB'; ctx.lineWidth = 1; ctx.strokeRect(M, y, W - 2 * M, alt)
      const valori = [`${p.cognome} ${p.nome}`, `${p.edizione} ${p.provenienza}`.trim(),
        (p.negozio_partenza || '').replace(/^Primark\s+/i, ''), p.origine || '—', p.domicilio || '—']
      let x = M
      valori.forEach((v, j) => {
        font(ctx, j === 0 ? 600 : 400, 13); ctx.fillStyle = '#111827'
        let t = String(v)
        while (t.length > 1 && ctx.measureText(t).width > col[j][1] - 16) t = t.slice(0, -2) + '…'
        ctx.fillText(t, x + 10, y + 20)
        x += col[j][1]
      })
    }
    y += alt
  })
  return y + 30
}

// Disegna una grafica: prima misura l'altezza, poi disegna su un canvas della misura giusta (2× per la nitidezza).
export function disegnaGrafica(tipo, f, email) {
  const contenuto = (ctx, disegna) => {
    let y = disegna ? testata(ctx, tipo === 'istruzioni' ? 'Valutazione percorsi GWU' : 'Valutazione percorsi GWU · elenco') : 140
    y = inizio(ctx, f, y, disegna)
    if (tipo === 'istruzioni') y = disegna ? passaggi(ctx, y, f.entro) : y + 2 * 196 + 16 + 38 + 30
    else y = tabellaPersone(ctx, y, f.persone, disegna)
    return piede(ctx, y, email, disegna)
  }
  const prova = document.createElement('canvas').getContext('2d')
  const altezza = Math.ceil(contenuto(prova, false))
  const canvas = document.createElement('canvas')
  canvas.width = W * 2; canvas.height = altezza * 2
  const ctx = canvas.getContext('2d')
  ctx.scale(2, 2)
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, altezza)
  contenuto(ctx, true)
  return canvas
}

