// Modalità delle aule EHS (22/12/2026: aggiunto l'E-learning).
export const MODALITA_EHS = [['PRESENZA', 'In presenza'], ['ONLINE', 'Online'], ['ELEARNING', 'E-learning']]

export const ETICHETTA_MODALITA = { PRESENZA: '🏬 In presenza', ONLINE: '💻 Online', ELEARNING: '🎓 E-learning' }

// Online ed e-learning: nessun minimo di partecipanti, l'aula si svolge a prescindere.
export const senzaMinimo = (modalita) => modalita === 'ONLINE' || modalita === 'ELEARNING'

// Il fornitore chiude l'aula il giorno stesso o il giorno dopo; l'e-learning entro 60 giorni.
export const giorniChiusura = (modalita) => (modalita === 'ELEARNING' ? 60 : 1)
