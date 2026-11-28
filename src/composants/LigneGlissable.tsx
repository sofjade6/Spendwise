import { useRef, useState, type ReactNode } from 'react'

/** Largeur du bouton révélé par un glissement court. */
const ACTION = 92
/** Au-delà de cette part de la largeur, relâcher supprime directement. */
const SEUIL_SUPPRESSION = 0.5
/** Déplacement minimal avant de décider si le geste est horizontal. */
const SEUIL_GESTE = 8

interface Props {
  children: ReactNode
  onSupprimer: () => void
  /** Pour une ligne qui ne se supprime pas (échéance seulement prévue). */
  desactive?: boolean
  libelle: string
}

/**
 * Ligne qu'un glissement vers la gauche supprime, comme dans Mail.
 *
 * Glissement court : le bouton « Supprimer » reste découvert. Glissement long
 * (plus de la moitié de la ligne) : la ligne part et la suppression a lieu.
 * Le défilement vertical reste au navigateur (touch-action: pan-y) : le geste
 * n'est pris en charge qu'une fois reconnu comme horizontal.
 */
export default function LigneGlissable({ children, onSupprimer, desactive, libelle }: Props) {
  const [decalage, setDecalageEtat] = useState(0)
  /**
   * Position courante, lue en fin de geste. L'état React seul ne suffit pas :
   * quand le doigt va vite, le relâchement arrive avant le rendu du dernier
   * déplacement, et l'on jugerait le geste sur une position périmée.
   */
  const position = useRef(0)
  const setDecalage = (v: number) => {
    position.current = v
    setDecalageEtat(v)
  }
  const [anime, setAnime] = useState(true)
  const [ouvert, setOuvert] = useState(false)
  const geste = useRef<{ x: number; y: number; depart: number; horizontal: boolean | null } | null>(null)
  /** Un glissement vient d'avoir lieu : le clic qui suit ne doit pas ouvrir la ligne. */
  const aGlisse = useRef(false)
  const cadre = useRef<HTMLDivElement>(null)

  function fermer() {
    setAnime(true)
    setDecalage(0)
    setOuvert(false)
  }

  function supprimer() {
    const largeur = cadre.current?.offsetWidth ?? 400
    setAnime(true)
    setDecalage(-largeur)
    // On laisse la ligne finir de sortir avant qu'elle disparaisse de la liste.
    setTimeout(onSupprimer, 180)
  }

  function debut(e: React.PointerEvent) {
    if (desactive || (e.pointerType === 'mouse' && e.button !== 0)) return
    geste.current = { x: e.clientX, y: e.clientY, depart: position.current, horizontal: null }
  }

  function deplacement(e: React.PointerEvent<HTMLDivElement>) {
    const g = geste.current
    if (!g) return
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (g.horizontal === null) {
      if (Math.abs(dx) < SEUIL_GESTE && Math.abs(dy) < SEUIL_GESTE) return
      g.horizontal = Math.abs(dx) > Math.abs(dy)
      if (!g.horizontal) {
        geste.current = null
        return
      }
      e.currentTarget.setPointerCapture(e.pointerId)
      setAnime(false)
    }
    aGlisse.current = true
    // Vers la droite, la ligne ne dépasse pas sa place.
    setDecalage(Math.min(0, g.depart + dx))
  }

  function fin() {
    const g = geste.current
    geste.current = null
    if (!g?.horizontal) return
    const largeur = cadre.current?.offsetWidth ?? 400
    if (-position.current > largeur * SEUIL_SUPPRESSION) return supprimer()
    setAnime(true)
    if (-position.current > ACTION / 2) {
      setDecalage(-ACTION)
      setOuvert(true)
    } else {
      fermer()
    }
  }

  return (
    <div ref={cadre} className={`glissable${decalage < 0 ? ' en-cours' : ''}`}>
      <button
        type="button"
        className="glissable-action"
        tabIndex={ouvert ? 0 : -1}
        aria-hidden={!ouvert}
        aria-label={`Supprimer ${libelle}`}
        onClick={supprimer}
      >
        Supprimer
      </button>
      <div
        className="glissable-contenu"
        style={{ transform: `translateX(${decalage}px)`, transition: anime ? 'transform 180ms ease-out' : 'none' }}
        onPointerDown={debut}
        onPointerMove={deplacement}
        onPointerUp={fin}
        onPointerCancel={() => {
          geste.current = null
          if (!ouvert) fermer()
        }}
        onClickCapture={(e) => {
          // Après un glissement, ou ligne ouverte : le toucher referme au lieu d'ouvrir.
          if (aGlisse.current || ouvert) {
            e.preventDefault()
            e.stopPropagation()
            aGlisse.current = false
            if (ouvert) fermer()
          }
        }}
      >
        {children}
      </div>
    </div>
  )
}
