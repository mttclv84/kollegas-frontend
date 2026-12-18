// Matrix (17/12/2026): i calcoli del foglio RECAP e del foglio "aree" del file Mapping Manager.
// Tutto parte da /matrix/dati/: negozi (con Team Ideal e area) e persone (manager + GWU RA-TM).
// Le simulazioni usano le stesse funzioni con le persone "spostate" in memoria.

export const RUOLI = ['SM', 'AM', 'DM', 'TM', 'VM']
export const NOMI_RUOLI = {
  SM: 'Store Manager', AM: 'Assistant Manager', DM: 'Department Manager', TM: 'Team Manager',
  VM: 'Visual Manager (+ Team Visual)', GWU: 'GWU RA-TM',
}

const zero = () => Object.fromEntries(RUOLI.map(r => [r, 0]))
export const somma = (o) => RUOLI.reduce((t, r) => t + (o?.[r] || 0), 0)

// Persone dopo gli spostamenti (programmati o simulati): stessa forma, negozio/ruolo cambiati.
// `mosse`: [{ utente, negozio_a, ruolo_a? }]; l'ultima mossa di una persona vince.
export function applicaMosse(persone, mosse) {
  if (!mosse?.length) return persone
  const perUtente = new Map(mosse.map(m => [m.utente, m]))
  return persone.map(p => {
    const m = perUtente.get(p.id)
    return m ? { ...p, negozio: Number(m.negozio_a), ruolo: m.ruolo_a || p.ruolo, spostato: true } : p
  })
}

// Per negozio: completo (con le lunghe assenze), operativo (senza), lunghe assenze, GWU in training,
// uomini/donne per ruolo. Restituisce { [negozioId]: {...} } più la chiave 'totale'.
export function conta(negozi, persone) {
  const vuoto = () => ({
    completo: zero(), operativo: zero(), longAbsence: 0, gwu: 0,
    genere: Object.fromEntries(RUOLI.map(r => [r, { U: 0, D: 0 }])),
  })
  const per = Object.fromEntries(negozi.map(n => [n.id, vuoto()]))
  for (const p of persone) {
    const c = per[p.negozio]
    if (!c) continue
    if (p.ruolo === 'GWU') { c.gwu += 1; continue }
    if (!RUOLI.includes(p.ruolo)) continue
    c.completo[p.ruolo] += 1
    if (p.long_absence) c.longAbsence += 1
    else c.operativo[p.ruolo] += 1
    if (p.sesso === 'M') c.genere[p.ruolo].U += 1
    else if (p.sesso === 'F') c.genere[p.ruolo].D += 1
  }
  for (const n of negozi) {
    const c = per[n.id]
    c.ideale = n.ideale
    c.vacCompleto = Object.fromEntries(RUOLI.map(r => [r, c.completo[r] - (n.ideale[r] || 0)]))
    c.vacOperativo = Object.fromEntries(RUOLI.map(r => [r, c.operativo[r] - (n.ideale[r] || 0)]))
  }
  per.totale = totaleDi(negozi.map(n => per[n.id]))
  return per
}

export function totaleDi(righe) {
  const t = {
    ideale: zero(), completo: zero(), operativo: zero(), vacCompleto: zero(), vacOperativo: zero(),
    longAbsence: 0, gwu: 0, genere: Object.fromEntries(RUOLI.map(r => [r, { U: 0, D: 0 }])),
  }
  for (const c of righe) {
    for (const k of ['ideale', 'completo', 'operativo', 'vacCompleto', 'vacOperativo']) {
      for (const r of RUOLI) t[k][r] += c[k]?.[r] || 0
    }
    t.longAbsence += c.longAbsence; t.gwu += c.gwu
    for (const r of RUOLI) { t.genere[r].U += c.genere[r].U; t.genere[r].D += c.genere[r].D }
  }
  return t
}

// Foglio "aree": vacancies del team operativo sul Team Ideal; la % è vacancies / ideale.
export function percentuale(vacancies, ideale) {
  return ideale ? vacancies / ideale : null
}

export const fmtPct = (x) => (x === null || x === undefined ? '—' : `${Math.round(x * 100)}%`)
export const fmtSegno = (x) => (x > 0 ? `+${x}` : String(x))

// Aree di Kollegas (Area 1, 2, ...): negozi raggruppati, in ordine; quelli senza area alla fine.
export function perArea(negozi) {
  const gruppi = new Map()
  for (const n of negozi) {
    const k = n.area ? n.area.numero : 0
    if (!gruppi.has(k)) gruppi.set(k, { numero: k, manager: n.area?.manager || '', bp: n.area?.bp || '', negozi: [] })
    gruppi.get(k).negozi.push(n)
  }
  return [...gruppi.values()].sort((a, b) => (a.numero || 99) - (b.numero || 99))
}

export const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic']
export const fmtCompleanno = (c) => (c ? `${c.giorno} ${MESI[c.mese - 1]}` : '')
export const fmtData = (iso) => (iso ? new Date(iso + 'T00:00:00').toLocaleDateString('it-IT') : '')

// Simulazione sui numeri: ritocchi { [negozioId]: { TM: +1, ... } } sommati al team operativo
// (mai sotto zero). Ricalcola vacancies e totale Italia; i conteggi di partenza non cambiano.
export function applicaRitocchi(conteggi, negozi, ritocchi) {
  if (!ritocchi || !Object.keys(ritocchi).length) return conteggi
  const out = { ...conteggi }
  for (const n of negozi) {
    const r = ritocchi[n.id]
    if (!r) continue
    const c = conteggi[n.id]
    const operativo = Object.fromEntries(RUOLI.map(k => [k, Math.max(0, c.operativo[k] + (r[k] || 0))]))
    out[n.id] = {
      ...c, operativo,
      vacOperativo: Object.fromEntries(RUOLI.map(k => [k, operativo[k] - (n.ideale[k] || 0)])),
    }
  }
  out.totale = totaleDi(negozi.map(n => out[n.id]))
  return out
}

// "Simone Nucifero" + "Mario Costa" → "Nucifero/Costa" (cognomi di Area Manager e Area BP).
export const cognomiArea = (a) => [a.manager, a.bp].map(x => (x || '').trim().split(/\s+/).slice(1).join(' ') || (x || '').trim()).filter(Boolean).join('/')
