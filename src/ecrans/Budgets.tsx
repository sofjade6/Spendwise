import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import JaugeBudget, { etatBudget } from '../composants/JaugeBudget'
import NavMois, { useMois } from '../composants/NavMois'
import Avatar from '../composants/Avatar'
import { euros } from '../lib/argent'
import { cleDuJour, joursDansMois, moisCourant } from '../lib/dates'
import { operationsDuMois, parId, toutesCategories, totaliser } from '../lib/requetes'
import type { Categorie } from '../db'

export default function Budgets() {
  const mois = useMois()
  const ops = useLiveQuery(() => operationsDuMois(mois), [mois])
  const categories = useLiveQuery(toutesCategories)

  if (!ops || !categories) return <main className="vue" />

  const { parCategorie } = totaliser(ops, parId(categories))
  const depenses = categories.filter((c) => c.sens === 'depense')
  const suivies = depenses.filter((c) => c.budget !== undefined && !c.archivee)
  const libres = depenses.filter(
    (c) => c.budget === undefined && (!c.archivee || parCategorie.has(c.id!)),
  )

  // Rythme : pour le mois en cours, la part du mois écoulée. Une dépense
  // à 60 % du budget le 10 du mois n'a pas le même sens que le 28.
  const rythme =
    mois === moisCourant() ? Number(cleDuJour().slice(8)) / joursDansMois(mois) : mois < moisCourant() ? 1 : 0

  const totalBudget = suivies.reduce((s, c) => s + c.budget!, 0)
  const totalSuivi = suivies.reduce((s, c) => s + (parCategorie.get(c.id!) ?? 0), 0)
  const depasses = suivies.filter((c) => etatBudget(parCategorie.get(c.id!) ?? 0, c.budget!) === 'depasse')

  return (
    <main className="vue">
      <header className="vue-entete">
        <h1 className="vue-titre">Budgets</h1>
        <NavMois mois={mois} />
      </header>

      {suivies.length === 0 ? (
        <p className="vide">
          Aucun budget défini. Choisis un plafond mensuel pour les catégories que tu veux surveiller,
          dans <Link to="/reglages/categories">Réglages › Catégories</Link>.
        </p>
      ) : (
        <>
          <section className="carte chiffre" aria-label="Total des budgets">
            <span className="carte-titre">Reste à dépenser</span>
            <div className="chiffre-ligne">
              <span className={`chiffre-valeur${totalSuivi > totalBudget ? ' negatif' : ''}`}>
                {totalSuivi > totalBudget ? '−' : ''}
                {euros(Math.abs(totalBudget - totalSuivi))}
              </span>
            </div>
            <p className="chiffre-appui">
              {euros(totalSuivi)} dépensés sur <b>{euros(totalBudget)}</b> budgétés
              {depasses.length > 0 && (
                <>
                  {' · '}
                  <span className="erreur">
                    {depasses.length} budget{depasses.length > 1 ? 's' : ''} dépassé{depasses.length > 1 ? 's' : ''}
                  </span>
                </>
              )}
            </p>
          </section>

          {(['maison', 'apart'] as const).map((groupe) => {
            const liste = suivies.filter((c: Categorie) => (c.groupe ?? 'apart') === groupe)
            if (liste.length === 0) return null
            return (
              <section key={groupe} className="carte jauges">
                <span className="carte-titre">{groupe === 'maison' ? 'Maison' : 'À part'}</span>
                {liste.map((c) => (
                  <Link key={c.id} to={`/reglages/categories/${c.id}`} className="lien-neutre">
                    <JaugeBudget
                      nom={c.nom}
                      teinte={c.teinte}
                      depense={parCategorie.get(c.id!) ?? 0}
                      budget={c.budget!}
                      rythme={rythme}
                    />
                  </Link>
                ))}
              </section>
            )
          })}
          {rythme > 0 && rythme < 1 && (
            <p className="note">Le trait vertical marque la part du mois déjà écoulée.</p>
          )}
        </>
      )}

      {libres.length > 0 && (
        <section className="carte">
          <span className="carte-titre">Sans budget</span>
          <div className="lignes">
            {libres.map((c) => (
              <Link key={c.id} to={`/reglages/categories/${c.id}`} className="ligne">
                <Avatar nom={c.nom} teinte={c.teinte} />
                <span className="ligne-nom">{c.nom}</span>
                <span className="ligne-montant">{euros(parCategorie.get(c.id!) ?? 0)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  )
}
