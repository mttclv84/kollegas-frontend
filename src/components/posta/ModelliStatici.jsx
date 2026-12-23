import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { BLU, caricaLogo, disegnaGrafica, elenco, fmt } from '../../utils/graficheGwu'

// Modelli statici (23/12/2026): per ogni finestra di valutazione GWU aperta Kollegas prepara due grafiche
// da incollare in un'email (o scaricare in PNG):
//  1. "Come valutare": il messaggio, i passaggi disegnati (Area Riservata → Full list → valuta → salva) e i contatti;
//  2. "Elenco persone": lo stesso inizio e le persone da valutare con origine e domicilio, per chi non usa la piattaforma.
// Le grafiche si disegnano qui su un canvas: nessun dato esce da Kollegas finché non le copi tu.

const nomeFile = (tipo, f) => `GWU_${tipo === 'istruzioni' ? 'come_valutare' : 'elenco_persone'}_${f.apertura}.png`

function Grafica({ tipo, finestra, email }) {
  const box = useRef(null)
  const [canvas, setCanvas] = useState(null)
  useEffect(() => {
    let vivo = true
    caricaLogo().then(() => { if (vivo) setCanvas(disegnaGrafica(tipo, finestra, email)) })
    return () => { vivo = false }
  }, [tipo, finestra, email])
  useEffect(() => {
    if (!canvas || !box.current) return
    canvas.style.width = '100%'; canvas.style.height = 'auto'; canvas.style.display = 'block'
    box.current.replaceChildren(canvas)
  }, [canvas])

  const blob = () => new Promise((ok) => canvas.toBlob(ok, 'image/png'))
  const copia = async () => {
    try {
      // Safari vuole la Promise dentro ClipboardItem; gli altri accettano anche il Blob.
      await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob() })])
      toast.success("Grafica copiata: incollala nel testo dell'email (Ctrl+V).")
    } catch { toast.error('Copia non riuscita: usa "Scarica PNG".') }
  }
  const scarica = async () => {
    const b = await blob()
    const link = URL.createObjectURL(b)
    const a = document.createElement('a')
    a.href = link; a.download = nomeFile(tipo, finestra); a.click()
    URL.revokeObjectURL(link)
  }
  return (
    <div style={{ flex: '1 1 420px', minWidth: 320 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
        <strong style={{ fontSize: 13.5 }}>{tipo === 'istruzioni' ? '1 · Come valutare (con i passaggi)' : '2 · Elenco persone (origine e domicilio)'}</strong>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          <button className="btn btn-primary btn-sm" onClick={copia} disabled={!canvas}>📋 Copia</button>
          <button className="btn btn-secondary btn-sm" onClick={scarica} disabled={!canvas}>⬇ PNG</button>
        </span>
      </div>
      <div ref={box} style={{ border: '1px solid #E5E7EB', borderRadius: 8, overflow: 'hidden', background: '#fff', minHeight: 200 }} />
    </div>
  )
}

export default function ModelliStatici() {
  const { user } = useAuth()
  const [dati, setDati] = useState(null)
  const [email, setEmail] = useState(() => localStorage.getItem('modelli_statici_email') || user?.email || '')
  const [emailBozza, setEmailBozza] = useState(email)
  useEffect(() => {
    api.get('/posta/modelli-statici/gwu/').then(({ data }) => setDati(data)).catch(() => toast.error('Modelli non disponibili.'))
  }, [])
  const salvaEmail = () => {
    const v = emailBozza.trim()
    setEmail(v); localStorage.setItem('modelli_statici_email', v)
  }

  if (!dati) return <div className="loading-center"><div className="spinner" /></div>
  return (
    <div>
      <p style={{ fontSize: 12.5, color: '#6B7280', margin: '0 0 10px' }}>
        Ogni volta che si apre una finestra di valutazione GWU, qui trovi due grafiche pronte: <b>📋 Copia</b> e incollala nel
        testo dell'email, oppure <b>⬇ PNG</b> per scaricarla. La seconda contiene nomi, origine e domicilio: mandala solo a chi deve valutare.
        Il termine "entro" è indicativo (14 giorni dall'apertura), come nella Full list.
      </p>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', fontSize: 13 }}>
        <span>Email di contatto in fondo alle grafiche:</span>
        <input className="form-control" style={{ maxWidth: 280 }} value={emailBozza} onChange={e => setEmailBozza(e.target.value)}
          onBlur={salvaEmail} onKeyDown={e => { if (e.key === 'Enter') salvaEmail() }} />
      </div>
      {!dati.finestre.length && (
        <div style={{ padding: 18, background: '#F9FAFB', borderRadius: 8, color: '#6B7280', fontSize: 13.5 }}>
          Nessuna finestra di valutazione aperta in questo momento. Le grafiche compaiono qui da sole quando se ne apre una
          (e qualche giorno prima, per prepararle); ti arriva anche un avviso nella campanella.
        </div>
      )}
      {dati.finestre.map(f => (
        <div key={f.chiave} style={{ border: '1px solid #E5E7EB', borderRadius: 10, padding: 14, marginBottom: 18 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap', marginBottom: 10 }}>
            <strong style={{ fontSize: 15, color: BLU }}>
              {f.tipo === 'finale' ? 'Valutazione finale' : 'Valutazione fase RA'} · {elenco(f.edizioni)}
            </strong>
            <span style={{ fontSize: 12.5, color: f.aperta ? '#065F46' : '#92400E' }}>
              {f.aperta ? `aperta dal ${fmt(f.apertura)}` : `si apre il ${fmt(f.apertura)}`} · da valutare entro il {fmt(f.entro)} · {f.persone.length} persone
            </span>
          </div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <Grafica tipo="istruzioni" finestra={f} email={email} />
            <Grafica tipo="elenco" finestra={f} email={email} />
          </div>
        </div>
      ))}
    </div>
  )
}
