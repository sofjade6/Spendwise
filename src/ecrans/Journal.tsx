import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import Avatar from '../composants/Avatar'
import NavMois, { useMois } from '../composants/NavMois'
import { euros, eurosSignes } from '../lib/argent'
import { cleDuJour, decalerMois, libelleJour, moisCourant } from '../lib/dates'
import { estPrevue, operationsDuMois, parId, toutesCategories, totaliser, type Ligne } from '../lib/requetes'
import db from '../db'

const signe = (v: number) => (v < 0 ? '−' : v > 0 ? '+' : '')

export default function Journal() {
  const mois = useMois()
  const ops = useLiveQuery(() => operationsDuMois(mois), [mois])
  const categories = useLiveQuery(toutesCategories)
  const pots = useLiveQuery(() => db.pots.toArray())

  if (!ops || !categories || !pots) return <main className="vue" />

  const cats = parId(categories)
  const nomsPots = new Map(pots.map((p) => [p.id!, p.nom]))
  const t = totaliser(ops, cats)
  const solde = t.revenus - t.depenses
  const reste = t.revenus - t.maison
  const aujourdhui = cleDuJour()
  const futur = mois > moisCourant()

  const parJour = new Map<string, Ligne[]>()
  for (const o of ops) parJour.set(o.date, [...(parJour.get(o.date) ?? []), o])

  return (
    <main className="vue vue-banniere">
      <section className="banniere" aria-label="Solde du mois">
        <NavMois mois={mois} />
        <p className="banniere-libelle">{futur ? 'Solde prévu' : 'Il reste ce mois-ci'}</p>
        <p className="banniere-solde">
          {signe(solde)}
          {euros(Math.abs(solde))}
        </p>
        {t.prevu !== 0 && !futur && (
          <p className="banniere-prevu">
            dont {signe(t.prevu)}
            {euros(Math.abs(t.prevu))} encore à venir
          </p>
        )}
        {/* L'argent mis de côté est sorti des dépenses : affiché à part, il
            n'est pas compté deux fois. Le solde, lui, ne change pas. */}
        <div className="banniere-flux">
          <span className="flux">
            <small><span className="flux-fleche" aria-hidden="true">↓</span>Revenus</small>
            {euros(t.revenus)}
          </span>
          <span className="flux">
            <small><span className="flux-fleche" aria-hidden="true">↑</span>Dépenses</small>
            {euros(t.depenses - t.misDeCote)}
          </span>
          <Link className="flux flux-epargne" to="/epargne">
            <small><span className="flux-fleche" aria-hidden="true">→</span>Épargne</small>
            {euros(t.misDeCote)}
          </Link>
        </div>
      </section>

      {(t.revenus > 0 || t.depenses > 0) && (
        <section className="carte cascade" aria-label="Où va l’argent">
          <span className="carte-titre">Où va l’argent</span>
          <dl>
            <div><dt>Revenus</dt><dd>{euros(t.revenus)}</dd></div>
            <div className="moins"><dt>Maison</dt><dd>−{euros(t.maison)}</dd></div>
            <div className="sous-total">
              <dt>Reste</dt>
              <dd>{signe(reste)}{euros(Math.abs(reste))}</dd>
            </div>
            <div className="moins">
              <dt>
                À part
                {t.misDeCote > 0 && <small>dont {euros(t.misDeCote)} mis de côté</small>}
              </dt>
              <dd>−{euros(t.apart)}</dd>
            </div>
            <div className="total">
              <dt>Il reste</dt>
              <dd className={solde < 0 ? 'negatif' : ''}>{signe(solde)}{euros(Math.abs(solde))}</dd>
            </div>
          </dl>
        </section>
      )}

      {/* Un mois futur a presque toujours des échéances d'abonnements prévues :
          c'est l'absence de saisie propre qui le rend « à préparer ». */}
      {futur && !ops.some((o) => !o.virtuelle) && (
        <Link className="bouton discret" to={`/copier?vers=${mois}`}>
          Copier un mois type ici
        </Link>
      )}

      {ops.length === 0 ? (
        <p className="vide">
          {futur
            ? 'Rien de prévu pour ce mois-là. Touche + pour ajouter une dépense ou une rentrée à venir : elle comptera dans le solde prévu.'
            : 'Aucune opération ce mois-ci. Touche + pour ajouter une dépense, importe un relevé depuis Réglages, ou crée un abonnement : ses échéances apparaîtront ici toutes seules.'}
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
                  const prevue = estPrevue(o, aujourdhui)
                  const lien = o.virtuelle ? `/abonnements/${o.recurrenceId}` : `/operation/${o.id}`
                  return (
                    <Link
                      key={o.virtuelle ? `r${o.recurrenceId}-${o.date}` : o.id}
                      to={lien}
                      className={`ligne${prevue ? ' prevue' : ''}`}
                    >
                      <Avatar nom={c?.nom ?? '?'} teinte={c?.teinte ?? 0} />
                      <span className="ligne-nom">
                        {o.libelle}
                        <span className="ligne-detail">
                          {prevue && <span className="badge">prévu</span>}
                          {c?.nom ?? 'Sans catégorie'}
                          {o.potId !== undefined && nomsPots.has(o.potId) && ` → ${nomsPots.get(o.potId)}`}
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

      {ops.some((o) => !o.virtuelle) && (
        <Link className="lien-copier" to={`/copier?depuis=${mois}&vers=${decalerMois(mois, 1)}`}>
          Copier ce mois vers un autre
        </Link>
      )}

      <Link className="fab" to={`/operation/nouvelle?date=${mois}`} aria-label="Ajouter une opération">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </Link>
    </main>
  )
}
