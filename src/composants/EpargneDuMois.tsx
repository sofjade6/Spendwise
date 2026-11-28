import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import db from '../db'
import { euros } from '../lib/argent'
import { bornesMois, cleDuJour, nomMois, versDate } from '../lib/dates'
import { operationsDuMois, parId, toutesCategories } from '../lib/requetes'
import { useSuppression } from './Annulation'
import LigneOperation from './LigneOperation'
import NavMois from './NavMois'

const jourCourt = (date: string) =>
  versDate(date).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })

/**
 * Détail de l'épargne d'un mois : les dépenses Épargne du journal (prévues
 * comprises) et les ajouts ou retraits faits directement sur les pots.
 */
export default function EpargneDuMois({ mois }: { mois: string }) {
  const { supprimer, bandeau } = useSuppression()
  const donnees = useLiveQuery(async () => {
    const [debut, fin] = bornesMois(mois)
    const [ops, categories, pots, mouvements] = await Promise.all([
      operationsDuMois(mois),
      toutesCategories(),
      db.pots.toArray(),
      db.mouvements.where('date').between(debut, fin, true, true).toArray(),
    ])
    const cats = parId(categories)
    return {
      cats,
      pots: new Map(pots.map((p) => [p.id!, p.nom])),
      ops: ops.filter((o) => cats.get(o.categorieId)?.epargne),
      mouvements: mouvements.sort((a, b) => b.date.localeCompare(a.date)),
    }
  }, [mois])

  if (!donnees) return null
  const { cats, pots, ops, mouvements } = donnees
  const aujourdhui = cleDuJour()
  const depuisJournal = ops.reduce((s, o) => s + (o.sens === 'depense' ? o.montant : -o.montant), 0)
  const surLesPots = mouvements.reduce((s, m) => s + m.montant, 0)
  const total = depuisJournal + surLesPots

  return (
    <section className="groupe epargne-mois">
      <div className="epargne-mois-tete">
        <h2 className="carte-titre">Épargne du mois</h2>
        <NavMois mois={mois} />
      </div>

      <div className="carte">
        <dl className="lecture-valeurs">
          <div>
            <dt>Depuis le journal</dt>
            <dd>{euros(depuisJournal)}</dd>
          </div>
          <div>
            <dt>Sur les pots</dt>
            <dd>{surLesPots < 0 ? '−' : surLesPots > 0 ? '+' : ''}{euros(Math.abs(surLesPots))}</dd>
          </div>
          <div>
            <dt>Total {nomMois(mois)}</dt>
            <dd className={total < 0 ? 'negatif' : ''}>{total < 0 ? '−' : total > 0 ? '+' : ''}{euros(Math.abs(total))}</dd>
          </div>
        </dl>
      </div>

      {ops.length === 0 && mouvements.length === 0 ? (
        <p className="vide">
          Rien de mis de côté en {nomMois(mois)}. Ajoute une dépense de la catégorie <b>Épargne</b> dans le
          journal : elle apparaîtra ici.
        </p>
      ) : (
        <div className="carte lignes">
          {ops.map((o) => (
            <LigneOperation
              key={o.virtuelle ? `r${o.recurrenceId}-${o.date}` : o.id}
              o={o}
              categorie={cats.get(o.categorieId)}
              nomPot={o.potId !== undefined ? (pots.get(o.potId) ?? undefined) : 'sans pot'}
              detail={jourCourt(o.date)}
              versEpargne
              aujourdhui={aujourdhui}
              onSupprimer={supprimer}
            />
          ))}
          {mouvements.map((m) => (
            <Link key={`m${m.id}`} to={`/epargne/${m.potId}`} className="ligne">
              <span className="ligne-nom">
                {m.note || (m.montant >= 0 ? 'Ajout' : 'Retrait')}
                <span className="ligne-detail">
                  {jourCourt(m.date)} → {pots.get(m.potId) ?? 'pot supprimé'} · sur le pot
                </span>
              </span>
              <span className={`ligne-montant${m.montant > 0 ? ' revenu' : ''}`}>
                {m.montant >= 0 ? '+' : '−'}
                {euros(Math.abs(m.montant))}
              </span>
            </Link>
          ))}
        </div>
      )}
      {bandeau}
    </section>
  )
}
