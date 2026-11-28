import { Link, useSearchParams } from 'react-router-dom'
import { decalerMois, moisCourant, nomMois } from '../lib/dates'

/**
 * Mois affiché, lu dans l'adresse (?mois=AAAA-MM).
 *
 * Le garder dans l'URL plutôt que dans l'état du composant fait que revenir
 * d'une fiche d'opération ramène au mois que l'on consultait.
 */
export function useMois(): string {
  const [params] = useSearchParams()
  const mois = params.get('mois')
  return mois && /^\d{4}-\d{2}$/.test(mois) ? mois : moisCourant()
}

/** Pilule « ‹ novembre › » pour passer d'un mois à l'autre. */
export default function NavMois({ mois }: { mois: string }) {
  const courant = moisCourant()
  const lien = (m: string) => (m === courant ? '?' : `?mois=${m}`)
  const futur = mois >= courant

  return (
    <nav className="mois-nav" aria-label="Mois affiché">
      <Link className="mois-fleche" to={lien(decalerMois(mois, -1))} aria-label="Mois précédent">
        ‹
      </Link>
      <span className="mois-nom">{nomMois(mois)}</span>
      <Link
        className="mois-fleche"
        to={lien(decalerMois(mois, 1))}
        aria-label="Mois suivant"
        aria-disabled={futur}
        tabIndex={futur ? -1 : undefined}
      >
        ›
      </Link>
      {mois !== courant && (
        <Link className="mois-retour" to="?">
          Aujourd’hui
        </Link>
      )}
    </nav>
  )
}
