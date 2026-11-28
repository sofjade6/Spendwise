import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import db from '../db'
import HistoMois, { type PointMois } from '../composants/HistoMois'
import Pastille from '../composants/Pastille'
import { euros } from '../lib/argent'
import { bornesMois, decalerMois, moisCourant, moisDe, nomMois } from '../lib/dates'
import { parId, toutesCategories } from '../lib/requetes'

const NB_MOIS = 12

export default function Stats() {
  const fin = moisCourant()
  const debut = decalerMois(fin, -(NB_MOIS - 1))
  const [choisi, setChoisi] = useState(fin)

  const ops = useLiveQuery(
    () => db.operations.where('date').between(bornesMois(debut)[0], bornesMois(fin)[1], true, true).toArray(),
    [debut, fin],
  )
  const categories = useLiveQuery(toutesCategories)
  if (!ops || !categories) return <main className="vue" />

  const points: PointMois[] = Array.from({ length: NB_MOIS }, (_, i) => ({
    mois: decalerMois(debut, i),
    depenses: 0,
    revenus: 0,
  }))
  const index = new Map(points.map((p) => [p.mois, p]))
  const parCategorie = new Map<number, number>()
  for (const o of ops) {
    const p = index.get(moisDe(o.date))!
    if (o.sens === 'depense') {
      p.depenses += o.montant
      if (p.mois === choisi) parCategorie.set(o.categorieId, (parCategorie.get(o.categorieId) ?? 0) + o.montant)
    } else {
      p.revenus += o.montant
    }
  }

  const actif = index.get(choisi)!
  const cats = parId(categories)
  const repartition = [...parCategorie]
    .map(([id, montant]) => ({ categorie: cats.get(id), montant }))
    .sort((a, b) => b.montant - a.montant)
  const plusGrosse = repartition[0]?.montant ?? 0

  // La moyenne ignore les mois sans aucune opération : avant la première
  // utilisation de l'app, ils tireraient la moyenne vers zéro.
  const actifs = points.filter((p) => p.depenses || p.revenus)
  const moyenne = actifs.length ? actifs.reduce((s, p) => s + p.depenses, 0) / actifs.length : 0
  const solde = actif.revenus - actif.depenses

  return (
    <main className="vue">
      <header className="vue-entete">
        <p className="vue-surtitre">12 derniers mois</p>
        <h1 className="vue-titre">Stats</h1>
      </header>

      <section className="carte">
        <div className="lecture" aria-live="polite">
          <span className="carte-titre">{nomMois(choisi)}</span>
          <dl className="lecture-valeurs">
            <div><dt>Dépenses</dt><dd>{euros(actif.depenses)}</dd></div>
            <div><dt>Revenus</dt><dd>{euros(actif.revenus)}</dd></div>
            <div><dt>Solde</dt><dd className={solde < 0 ? 'negatif' : ''}>{solde < 0 ? '−' : '+'}{euros(Math.abs(solde))}</dd></div>
          </dl>
        </div>
        <HistoMois points={points} choisi={choisi} onChoisir={setChoisi} />
        <p className="note">
          Touche un mois pour voir sa répartition. Dépense moyenne : <b>{euros(Math.round(moyenne))}</b> par mois
          {actifs.length > 0 && actifs.length < NB_MOIS && ` (sur ${actifs.length} mois avec des opérations)`}.
        </p>
        <details className="tableau-details">
          <summary>Voir en tableau</summary>
          <table className="tableau">
            <thead>
              <tr><th>Mois</th><th>Dépenses</th><th>Revenus</th></tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.mois}>
                  <td>{nomMois(p.mois)}</td>
                  <td>{euros(p.depenses)}</td>
                  <td>{euros(p.revenus)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      <section className="carte">
        <span className="carte-titre">Dépenses par catégorie · {nomMois(choisi)}</span>
        {repartition.length === 0 ? (
          <p className="note">Aucune dépense ce mois-là.</p>
        ) : (
          <div className="barres">
            {repartition.map(({ categorie, montant }) => (
              <div key={categorie?.id ?? 'x'} className="barre">
                <div className="jauge-tete">
                  <span className="jauge-nom">
                    <Pastille teinte={categorie?.teinte ?? 0} />
                    {categorie?.nom ?? 'Sans catégorie'}
                  </span>
                  <span className="jauge-valeur">
                    <b>{euros(montant)}</b> · {Math.round((montant / actif.depenses) * 100)} %
                  </span>
                </div>
                <div className="barre-piste">
                  <div
                    className="barre-remplissage"
                    style={{
                      width: `${(montant / plusGrosse) * 100}%`,
                      '--teinte': `var(--t${categorie?.teinte ?? 0})`,
                    } as React.CSSProperties}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
