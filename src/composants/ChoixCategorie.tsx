import type { Categorie, Sens } from '../db'
import Pastille from './Pastille'

interface Props {
  categories: Categorie[]
  sens: Sens
  valeur: number | undefined
  onChange: (id: number) => void
}

/**
 * Grille de catégories à toucher : plus rapide qu'une liste déroulante pour
 * une saisie faite debout à la caisse.
 */
export default function ChoixCategorie({ categories, sens, valeur, onChange }: Props) {
  const visibles = categories.filter((c) => c.sens === sens && (!c.archivee || c.id === valeur))
  return (
    <div className="choix-categories" role="radiogroup" aria-label="Catégorie">
      {visibles.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={c.id === valeur}
          className="choix-categorie"
          onClick={() => onChange(c.id!)}
        >
          <Pastille teinte={c.teinte} />
          {c.nom}
        </button>
      ))}
    </div>
  )
}
