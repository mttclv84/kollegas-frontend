import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

/** Foto cliccabile: al clic si apre ingrandita al centro dello schermo. Si chiude con clic o Esc. */
export default function FotoZoom({ src, nome = '', className, style, alt = '' }) {
  const [aperta, setAperta] = useState(false)

  useEffect(() => {
    if (!aperta) return
    const esc = e => { if (e.key === 'Escape') setAperta(false) }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [aperta])

  return (
    <>
      <img
        src={src} alt={alt || nome} className={className}
        style={{ ...style, cursor: 'zoom-in' }}
        title="Clicca per ingrandire"
        onClick={e => { e.stopPropagation(); setAperta(true) }}
      />
      {aperta && createPortal(
        <div
          onClick={() => setAperta(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(17,24,39,.72)',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            gap: 12, cursor: 'zoom-out',
          }}
        >
          <img
            src={src} alt={nome}
            style={{
              width: 'min(360px, 80vw)', height: 'min(360px, 80vw)', objectFit: 'cover',
              borderRadius: 16, boxShadow: '0 12px 40px rgba(0,0,0,.45)', background: '#fff',
            }}
          />
          {nome && <div style={{ color: '#fff', fontWeight: 600, fontSize: 16 }}>{nome}</div>}
        </div>,
        document.body,
      )}
    </>
  )
}
