import { useEffect, useState } from 'react'
import api from '../api/client'

// Percorsi GWU RA-TM: cosa può vedere chi è collegato e chi oggi è in percorso.
// Le risposte si tengono in memoria per qualche minuto, così menu, pagine e segnali
// accanto ai nomi non rifanno la stessa richiesta.
const DURATA_MS = 5 * 60 * 1000
const cache = {}

function leggi(url) {
  const voce = cache[url]
  if (voce && Date.now() - voce.quando < DURATA_MS) return voce.promessa
  const promessa = api.get(url).then(r => r.data).catch(() => null)
  cache[url] = { promessa, quando: Date.now() }
  return promessa
}

export function svuotaCacheGwu() {
  Object.keys(cache).forEach(k => delete cache[k])
}

// `versione`: cambiandola si rilegge (dopo aver svuotato la cache), es. dopo uno sblocco.
export function useAccessoGwu(versione = 0) {
  const [accesso, setAccesso] = useState(null)
  useEffect(() => {
    let vivo = true
    leggi('/gwu/accesso/').then(d => vivo && setAccesso(d || { sezione: false, destinazioni: false }))
    return () => { vivo = false }
  }, [versione])
  return accesso
}

export function useFasiGwu() {
  const [fasi, setFasi] = useState({})
  useEffect(() => {
    let vivo = true
    leggi('/gwu/fasi/').then(d => vivo && setFasi(d || {}))
    return () => { vivo = false }
  }, [])
  return fasi
}

export const ESITI = [
  ['positivo', 'Positivo'], ['negativo', 'Negativo'], ['dimesso', 'Dimesso'],
  ['interruzione', 'Interruzione percorso'], ['pdp', 'Mancato superamento pdp'], ['na', 'Non applicabile'],
]
export const PREFERENZE = [['nord', 'Nord'], ['centro_sud', 'CentroSud'], ['nazionale', 'Nazionale']]
export const CONFERME_TI = [['da_confermare', 'Da confermare'], ['si', 'Sì'], ['no', 'No'], ['na', 'Non applicabile']]
export const CONFERME_TRASFERIMENTO = [['si', 'Sì'], ['no', 'No'], ['alto', 'Alto'], ['medio', 'Medio'], ['basso', 'Basso']]
export const FASI = {
  futuro: ['Non iniziato', 'badge-neutral'],
  ra: ['Fase RA', 'badge-blue'],
  tm_training: ['TM in training', 'badge-violet'],
  da_decidere: ['Esito da inserire', 'badge-warning'],
  nominato: ['TM di ruolo', 'badge-success'],
  uscito: ['Uscito', 'badge-danger'],
}

// Edizione nella fase di valutazione e inserimento dei negozi (da 40 giorni prima della nomina
// fino alla scadenza del trasferimento): freccia ➤ rossa accanto all'edizione.
const oggiLocale = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const inValutazione = (r) => {
  const oggi = oggiLocale()
  return !!r.data_richiesta_feedback && !!r.scadenza_trasferimento && r.data_richiesta_feedback <= oggi && oggi < r.scadenza_trasferimento
}

// Colonna Destinazione: nelle edizioni in valutazione, finché il negozio non è scelto, "In definizione".
export const IN_DEFINIZIONE = 'In definizione'
export const destinazioneInDefinizione = (r) => inValutazione(r) && !r.store_destinazione_nome

export const etichetta = (elenco, valore) => (elenco.find(([v]) => v === valore) || [null, ''])[1]

export function dataIt(iso) {
  if (!iso) return ''
  const [a, m, g] = iso.slice(0, 10).split('-')
  return `${g}/${m}/${a}`
}

export function preferenzaTesto(p) {
  let t = etichetta(PREFERENZE, p.preferenza_territoriale)
  if (p.preferenza_flessibile) t = `${t} (flessibile)`.trim()
  if (p.preferenza_note) t = t ? `${t} – ${p.preferenza_note}` : p.preferenza_note
  return t
}

export async function scaricaExcel(url, nome) {
  const { data } = await api.get(url, { responseType: 'blob' })
  const link = URL.createObjectURL(data)
  const a = document.createElement('a')
  a.href = link
  a.download = nome
  a.click()
  URL.revokeObjectURL(link)
}

// FY Primark: da ottobre a settembre (ottobre 2026 apre il FY 26/27). Si sceglie tra quello in corso e il successivo.
export function opzioniFy(oggi = new Date()) {
  const inizio = oggi.getMonth() >= 9 ? oggi.getFullYear() : oggi.getFullYear() - 1
  const fy = (a) => `${String(a).slice(2)}/${String(a + 1).slice(2)}`
  return [fy(inizio), fy(inizio + 1)]
}

// Edizione "MM.AA": quella del mese in corso e quella del mese successivo.
export function opzioniEdizione(oggi = new Date()) {
  const ed = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getFullYear()).slice(2)}`
  return [ed(oggi), ed(new Date(oggi.getFullYear(), oggi.getMonth() + 1, 1))]
}

// "Torino ToDream 287" → "Torino 287": prima parola e numero del negozio.
export function negozioBreve(nome) {
  const parole = String(nome || '').trim().split(/\s+/).filter(Boolean)
  if (parole.length <= 2) return parole.join(' ')
  const numero = parole[parole.length - 1]
  return /^\d+$/.test(numero) ? `${parole[0]} ${numero}` : parole.join(' ')
}

// Data di oggi (locale) come 'AAAA-MM-GG'.
export function oggiIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Il negozio di destinazione resta in grassetto fino alla data del trasferimento, poi torna normale.
export const destinazioneInGrassetto = (r) => !r.scadenza_trasferimento || oggiIso() < r.scadenza_trasferimento
