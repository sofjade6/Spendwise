import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import CaseLibre from '../composants/CaseLibre'
import LigneOperation from '../composants/LigneOperation'
import { useSuppression } from '../composants/Annulation'
import NavMois, { useMois } from '../composants/NavMois'
import { euros } from '../lib/argent'
import { cleDuJour, decalerMois, libelleJour, moisCourant, nomMois } from '../lib/dates'
import { operationsDuMois, parId, toutesCategories, totaliser, type Ligne } from '../lib/requetes'
import db from '../db'

const signe = (v: number) => (v < 0 ? '−' : v > 0 ? '+' : '')

export default function Journal() {
  const mois = useMois()
  const ops = useLiveQuery(() => operationsDuMois(mois), [mois])
  const categories = useLiveQuery(toutesCategories)
  const pots = useLiveQuery(() => db.pots.toArray())
  const { supprimer, supprimerLot, bandeau } = useSuppression()

  if (!ops || !categories || !pots) return <main className="vue" />

  const cats = parId(categories)
  const nomsPots = new Map(pots.map((p) => [p.id!, p.nom]))
  const t = totaliser(ops, cats)
  const solde = t.revenus - t.depenses
  const reste = t.revenus - t.maison
  const aujourdhui = cleDuJour()
  const futur = mois > moisCourant()
  const texteSolde = signe(solde) + euros(Math.abs(solde))

  /**
   * Supprime d'un coup toutes les opérations enregistrées du mois. Les
   * échéances seulement prévues ne sont pas concernées : elles reviennent de
   * leur abonnement. Les ajouts faits directement sur les pots non plus : ils
   * ne figurent pas dans le journal.
   */
  async function vider() {
    const ids = ops!.filter((o) => !o.virtuelle).map((o) => o.id!)
    const n = ids.length
    if (!confirm(`Supprimer les ${n} opération${n > 1 ? 's' : ''} de ${nomMois(mois)} ? Tu pourras annuler pendant quelques secondes.`)) return
    await supprimerLot(ids)
  }

  const parJour = new Map<string, Ligne[]>()
  for (const o of ops) parJour.set(o.date, [...(parJour.get(o.date) ?? []), o])

  return (
    <main className="vue vue-banniere">
      <section className="banniere" aria-label="Solde du mois">
        <NavMois mois={mois} />
        <div className="banniere-haut">
          <div className="banniere-total">
            <p className="banniere-libelle">{futur ? 'Solde prévu' : 'Il reste ce mois-ci'}</p>
            {/* La taille suit la longueur du montant : un gros solde rétrécit
                pour tenir à côté de la case libre au lieu de passer dessous. */}
            <p className="banniere-solde" style={{ '--n': texteSolde.length } as React.CSSProperties}>
              {texteSolde}
            </p>
            {t.prevu !== 0 && !futur && (
              <p className="banniere-prevu">
                dont {signe(t.prevu)}
                {euros(Math.abs(t.prevu))} encore à venir
              </p>
            )}
          </div>
          <CaseLibre mois={mois} />
        </div>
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
            <div className="moins"><dt>Maison</dt><dd>{t.maison ? '−' : ''}{euros(t.maison)}</dd></div>
            <div className="sous-total">
              <dt>Reste</dt>
              <dd>{signe(reste)}{euros(Math.abs(reste))}</dd>
            </div>
            <div className="moins">
              <dt>
                À part
                {t.misDeCote > 0 && <small>dont {euros(t.misDeCote)} mis de côté</small>}
              </dt>
              <dd>{t.apart ? '−' : ''}{euros(t.apart)}</dd>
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
                {liste.map((o) => (
                  <LigneOperation
                    key={o.virtuelle ? `r${o.recurrenceId}-${o.date}` : o.id}
                    o={o}
                    categorie={cats.get(o.categorieId)}
                    nomPot={o.potId !== undefined ? nomsPots.get(o.potId) : undefined}
                    aujourdhui={aujourdhui}
                    onSupprimer={supprimer}
                  />
                ))}
              </div>
            </section>
          )
        })
      )}

      {ops.some((o) => !o.virtuelle) && (
        <div className="actions-mois">
          <Link className="lien-copier" to={`/copier?depuis=${mois}&vers=${decalerMois(mois, 1)}`}>
            Copier ce mois vers un autre
          </Link>
          <button type="button" className="lien-copier lien-danger" onClick={vider}>
            Vider ce mois
          </button>
        </div>
      )}

      {bandeau}

      <Link className="fab" to={`/operation/nouvelle?date=${mois}`} aria-label="Ajouter une opération">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </Link>
    </main>
  )
}
