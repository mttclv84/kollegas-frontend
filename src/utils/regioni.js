// Città di origine scritte a mano nel file ("Nola (NA)", "Monza (Lombardia)", "Aversa (Caserta)"):
// in tabella si mostra solo la città, la regione compare passando il mouse.

const REGIONI = {
  Piemonte: 'AL AT BI CN NO TO VB VC|Alessandria Asti Biella Cuneo Novara Torino Verbania Vercelli',
  "Valle d'Aosta": "AO|Aosta",
  Lombardia: 'BG BS CO CR LC LO MN MI MB PV SO VA|Bergamo Brescia Como Cremona Lecco Lodi Mantova Milano Monza Pavia Sondrio Varese',
  'Trentino-Alto Adige': 'BZ TN|Bolzano Trento',
  Veneto: 'BL PD RO TV VE VR VI|Belluno Padova Rovigo Treviso Venezia Verona Vicenza',
  'Friuli-Venezia Giulia': 'GO PN TS UD|Gorizia Pordenone Trieste Udine',
  Liguria: 'GE IM SP SV|Genova Imperia Spezia Savona',
  'Emilia-Romagna': 'BO FE FC MO PR PC RA RE RN|Bologna Ferrara Forlì Cesena Modena Parma Piacenza Ravenna Reggio Emilia Rimini',
  Toscana: 'AR FI GR LI LU MS PI PT PO SI|Arezzo Firenze Grosseto Livorno Lucca Massa Carrara Pisa Pistoia Prato Siena',
  Umbria: 'PG TR|Perugia Terni',
  Marche: 'AN AP FM MC PU|Ancona Ascoli Fermo Macerata Pesaro Urbino',
  Lazio: 'FR LT RI RM VT|Frosinone Latina Rieti Roma Viterbo',
  Abruzzo: "AQ CH PE TE|Aquila L'Aquila Chieti Pescara Teramo",
  Molise: 'CB IS|Campobasso Isernia',
  Campania: 'AV BN CE NA SA|Avellino Benevento Caserta Napoli Salerno',
  Puglia: 'BA BT BR FG LE TA|Bari Barletta Andria Trani Brindisi Foggia Lecce Taranto',
  Basilicata: 'MT PZ|Matera Potenza',
  Calabria: 'CS CZ KR RC VV|Cosenza Catanzaro Crotone Reggio Calabria Vibo Valentia',
  Sicilia: 'AG CL CT EN ME PA RG SR TP|Agrigento Caltanissetta Catania Enna Messina Palermo Ragusa Siracusa Trapani',
  Sardegna: 'CA NU OR SS SU|Cagliari Nuoro Oristano Sassari',
}

const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-']/g, ' ').replace(/\s+/g, ' ').trim()

const INDICE = {}
for (const [regione, dati] of Object.entries(REGIONI)) {
  const [sigle, nomi] = dati.split('|')
  INDICE[norm(regione)] = regione
  sigle.split(' ').forEach(s => { INDICE[`#${s}`] = regione })
  nomi.split(' ').forEach(n => { if (n.length > 2) INDICE[norm(n)] = regione })
}
// Nomi di regione scritti in modo diverso.
Object.assign(INDICE, { 'emilia romagna': 'Emilia-Romagna', 'friuli venezia giulia': 'Friuli-Venezia Giulia', 'friuli': 'Friuli-Venezia Giulia', 'trentino': 'Trentino-Alto Adige', 'valle d aosta': "Valle d'Aosta" })

function cerca(pezzo) {
  const p = String(pezzo || '').trim()
  if (!p) return ''
  if (/^[A-Za-z]{2}$/.test(p)) return INDICE[`#${p.toUpperCase()}`] || ''
  const n = norm(p)
  if (INDICE[n]) return INDICE[n]
  // "Reggio Emilia", "Ascoli Piceno", "Forlì-Cesena"…: basta una parola nota.
  for (const parola of n.split(' ')) if (parola.length > 3 && INDICE[parola]) return INDICE[parola]
  return ''
}

// { citta: 'Nola', regione: 'Campania', originale: 'Nola (NA)' }
export function origine(testo) {
  const t = String(testo || '').trim()
  const m = t.match(/^([^(]*?)\s*\(([^)]*)\)\s*(.*)$/)
  const citta = (m ? m[1] : t).trim()
  const dentro = m ? m[2].trim() : ''
  const dopo = m ? m[3].trim() : ''
  const regione = cerca(dopo) || cerca(dentro) || cerca(citta) || dentro
  return { citta: citta || t, regione, originale: t }
}

// Regione da una sigla di provincia o da un nome ("MI", "Milano", "Lombardia").
export function regioneDi(testo) {
  return cerca(testo)
}

export const REGIONI_ITALIA = Object.keys(REGIONI)

// Cella Origine compatta: massimo 5 lettere, poi i puntini; il testo intero (con la regione) passando il mouse.
export function origineBreve(testo) {
  const o = origine(testo)
  const citta = o.citta || ''
  return {
    testo: citta.length > 5 ? `${citta.slice(0, 5)}…` : citta,
    titolo: citta ? `${citta}${o.regione ? ` (${o.regione})` : ''}` : undefined,
  }
}
