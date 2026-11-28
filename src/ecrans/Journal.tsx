import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import type { Operation } from '../db'
import Avatar from '../composants/Avatar'
import NavMois, { useMois } from '../composants/NavMois'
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
    <main className="vue vue-banniere">
      <section className="banniere" aria-label="Solde du mois">
        <NavMois mois={mois} />
        <p className="banniere-libelle">Solde du mois</p>
        <p className="banniere-solde">
          {solde < 0 ? '−' : solde > 0 ? '+' : ''}
          {euros(Math.abs(solde))}
        </p>
        <div className="banniere-flux">
          <span className="flux">
            <span className="flux-fleche" aria-hidden="true">↓</span>
            <span>
              <small>Revenus</small>
              {euros(revenus)}
            </span>
          </span>
          <span className="flux">
            <span className="flux-fleche" aria-hidden="true">↑</span>
            <span>
              <small>Dépenses</small>
              {euros(depenses)}
            </span>
          </span>
        </div>
      </section>

      {ops.length === 0 ? (
        <p className="vide">
          Aucune opération ce mois-ci. Touche <b>+</b> pour ajouter une dépense, importe un relevé
          depuis Réglages, ou crée un abonnement : ses échéances apparaîtront ici toutes seules.
        </p>
      ) : (
        [...parJour].map(([date, liste]) => {
          const totalJour = liste.reduce((s, o) => s + (o.sens === 'depense' ? -o.montant : o.montant), 0)
          return (
            <section key={date} className="groupe">
              <div className="groupe-tete">
                <h2 className="groupe-titre">{libelleJour(date)}</h2>
                <span className="groupe-total">
                  {totalJour < 0 ? '−' : '+'}
                  {euros(Math.abs(totalJour))}
                </span>
              </div>
              <div className="carte lignes">
                {liste.map((o) => {
                  const c = cats.get(o.categorieId)
                  return (
                    <Link key={o.id} to={`/operation/${o.id}`} className="ligne">
                      <Avatar nom={c?.nom ?? '?'} teinte={c?.teinte ?? 0} />
                      <span className="ligne-nom">
                        {o.libelle}
                        <span className="ligne-detail">
                          {c?.nom ?? 'Sans catégorie'}
                          {o.recurrenceId !== undefined && ' · abonnement'}
                          {o.note && ` · ${o.note}`}
                        </span>
                      </span>
                      <span className={`ligne-montant${o.sens === 'revenu' ? ' revenu' : ''}`}>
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

      <Link className="fab" to={`/operation/nouvelle?date=${mois}`} aria-label="Ajouter une opération">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </Link>
    </main>
  )
}
