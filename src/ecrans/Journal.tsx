import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import type { Operation } from '../db'
import NavMois, { useMois } from '../composants/NavMois'
import Pastille from '../composants/Pastille'
import { euros, eurosSignes } from '../lib/argent'
import { libelleJour } from '../lib/dates'
import { operationsDuMois, parId, toutesCategories, totaliser } from '../lib/requetes'

export default function Journal() {
  const mois = useMois()
  const ops = useLiveQuery(() => operationsDuMois(mois), [mois])
  const categories = useLiveQuery(toutesCategories)

  if (!ops || !categories) return <main className="vue" />

  const cats = parId(categories)
  const { depenses, revenus } = totaliser(ops)
  const solde = revenus - depenses

  const parJour = new Map<string, Operation[]>()
  for (const o of ops) parJour.set(o.date, [...(parJour.get(o.date) ?? []), o])

  return (
    <main className="vue">
      <NavMois mois={mois} titre="Journal" />

      <section className="carte vedette" aria-label="Solde du mois">
        <span className="carte-titre">Solde du mois</span>
        <div className="vedette-ligne">
          <span className={`vedette-valeur${solde < 0 ? ' negatif' : ''}`}>
            {solde < 0 ? '−' : ''}
            {euros(Math.abs(solde))}
          </span>
        </div>
        <p className="vedette-appui">
          Dépenses <b>{euros(depenses)}</b> · Revenus <b>{euros(revenus)}</b>
        </p>
      </section>

      <div className="actions">
        <Link className="bouton" to={`/operation/nouvelle?date=${mois}`}>
          + Ajouter une opération
        </Link>
      </div>

      {ops.length === 0 ? (
        <p className="repas-vide">
          Aucune opération ce mois-ci. Ajoute une dépense, importe un relevé depuis Réglages,
          ou crée un abonnement : ses échéances apparaîtront ici toutes seules.
        </p>
      ) : (
        [...parJour].map(([date, liste]) => {
          const totalJour = liste.reduce((s, o) => s + (o.sens === 'depense' ? -o.montant : o.montant), 0)
          return (
            <section key={date} className="repas">
              <div className="repas-tete">
                <h2 className="repas-nom">{libelleJour(date)}</h2>
                <span className="repas-kcal">
                  {totalJour < 0 ? '−' : '+'}
                  {euros(Math.abs(totalJour))}
                </span>
              </div>
              <div className="carte lignes">
                {liste.map((o) => {
                  const c = cats.get(o.categorieId)
                  return (
                    <Link key={o.id} to={`/operation/${o.id}`} className="ligne">
                      <span className="ligne-nom">
                        {o.libelle}
                        <span className="ligne-detail">
                          <Pastille teinte={c?.teinte ?? 0} />
                          {c?.nom ?? 'Sans catégorie'}
                          {o.recurrenceId !== undefined && ' · abonnement'}
                          {o.note && ` · ${o.note}`}
                        </span>
                      </span>
                      <span className={`ligne-kcal${o.sens === 'revenu' ? ' revenu' : ''}`}>
                        {eurosSignes(o.montant, o.sens)}
                      </span>
                    </Link>
                  )
                })}
              </div>
            </section>
          )
        })
      )}
    </main>
  )
}
