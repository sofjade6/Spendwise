import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import type { Categorie } from '../db'
import Pastille from '../composants/Pastille'
import { euros } from '../lib/argent'
import { toutesCategories } from '../lib/requetes'

export default function Categories() {
  const categories = useLiveQuery(toutesCategories)
  if (!categories) return <main className="vue" />

  const groupe = (titre: string, liste: Categorie[]) =>
    liste.length > 0 && (
      <section className="repas">
        <h2 className="repas-nom">{titre}</h2>
        <div className="carte lignes">
          {liste.map((c) => (
            <Link key={c.id} to={`/reglages/categories/${c.id}`} className="ligne">
              <span className="ligne-nom">
                <Pastille teinte={c.teinte} />
                {c.nom}
              </span>
              <span className="ligne-kcal">
                {c.budget !== undefined ? `${euros(c.budget)} / mois` : ''}
              </span>
            </Link>
          ))}
        </div>
      </section>
    )

  return (
    <main className="vue">
      <Link className="retour" to="/reglages">‹ Réglages</Link>
      <h1 className="vue-titre">Catégories</h1>
      <div className="actions">
        <Link className="bouton" to="/reglages/categories/nouvelle">+ Nouvelle catégorie</Link>
      </div>
      {groupe('Dépenses', categories.filter((c) => c.sens === 'depense' && !c.archivee))}
      {groupe('Revenus', categories.filter((c) => c.sens === 'revenu' && !c.archivee))}
      {groupe('Archivées', categories.filter((c) => c.archivee))}
    </main>
  )
}
