import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import type { Categorie } from '../db'
import Avatar from '../composants/Avatar'
import { euros } from '../lib/argent'
import { toutesCategories } from '../lib/requetes'

export default function Categories() {
  const categories = useLiveQuery(toutesCategories)
  if (!categories) return <main className="vue" />

  const groupe = (titre: string, liste: Categorie[]) =>
    liste.length > 0 && (
      <section className="groupe">
        <h2 className="groupe-titre">{titre}</h2>
        <div className="carte lignes">
          {liste.map((c) => (
            <Link key={c.id} to={`/reglages/categories/${c.id}`} className="ligne">
              <Avatar nom={c.nom} teinte={c.teinte} />
              <span className="ligne-nom">{c.nom}</span>
              <span className="ligne-montant">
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
      {groupe('Maison', categories.filter((c) => c.sens === 'depense' && c.groupe === 'maison' && !c.archivee))}
      {groupe('À part', categories.filter((c) => c.sens === 'depense' && c.groupe !== 'maison' && !c.archivee))}
      {groupe('Revenus', categories.filter((c) => c.sens === 'revenu' && !c.archivee))}
      {groupe('Archivées', categories.filter((c) => c.archivee))}
    </main>
  )
}
