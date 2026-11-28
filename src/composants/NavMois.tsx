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

export default function NavMois({ mois, titre }: { mois: string; titre: string }) {
  const courant = moisCourant()
  const lien = (m: string) => (m === courant ? '?' : `?mois=${m}`)
  const futur = mois >= courant

  return (
    <header className="vue-entete">
      <div className="jour-nav">
        <Link className="jour-fleche" to={lien(decalerMois(mois, -1))} aria-label="Mois précédent">
          ‹
        </Link>
        <p className="vue-date">
          {nomMois(mois)}
          {mois !== courant && (
            <Link className="jour-retour" to="?">
              Revenir à ce mois-ci
            </Link>
          )}
        </p>
        <Link
          className="jour-fleche"
          to={lien(decalerMois(mois, 1))}
          aria-label="Mois suivant"
          aria-disabled={futur}
          tabIndex={futur ? -1 : undefined}
        >
          ›
        </Link>
      </div>
      <h1 className="vue-titre">{titre}</h1>
    </header>
  )
}
