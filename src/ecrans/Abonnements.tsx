import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import db, { type Recurrence } from '../db'
import Pastille from '../composants/Pastille'
import { euros, eurosSignes } from '../lib/argent'
import { cleDuJour, libelleJour } from '../lib/dates'
import { parId, toutesCategories } from '../lib/requetes'
import { prochaineEcheance } from '../lib/recurrences'

export default function Abonnements() {
  const recurrences = useLiveQuery(() => db.recurrences.toArray())
  const categories = useLiveQuery(toutesCategories)
  if (!recurrences || !categories) return <main className="vue" />

  const cats = parId(categories)
  const aujourdhui = cleDuJour()
  const termine = (r: Recurrence) => r.fin !== undefined && r.fin < aujourdhui
  const actives = recurrences.filter((r) => !termine(r)).sort((a, b) => a.jour - b.jour)
  const terminees = recurrences.filter(termine)
  const parMois = actives.reduce((s, r) => s + (r.sens === 'depense' ? r.montant : 0), 0)

  const ligne = (r: Recurrence) => {
    const c = cats.get(r.categorieId)
    const prochaine = prochaineEcheance(r)
    return (
      <Link key={r.id} to={`/abonnements/${r.id}`} className="ligne">
        <span className="ligne-nom">
          {r.libelle}
          <span className="ligne-detail">
            <Pastille teinte={c?.teinte ?? 0} />
            {c?.nom ?? 'Sans catégorie'} · le {r.jour === 1 ? '1er' : r.jour}
            {r.jour > 28 && ' (ou fin de mois)'}
            {prochaine && !termine(r) && ` · prochaine : ${libelleJour(prochaine).toLowerCase()}`}
            {r.fin && ` · jusqu’au ${new Date(r.fin + 'T12:00').toLocaleDateString('fr-FR')}`}
          </span>
        </span>
        <span className={`ligne-kcal${r.sens === 'revenu' ? ' revenu' : ''}`}>{eurosSignes(r.montant, r.sens)}</span>
      </Link>
    )
  }

  return (
    <main className="vue">
      <header className="vue-entete">
        <p className="vue-date">Chaque mois</p>
        <h1 className="vue-titre">Abonnements</h1>
      </header>

      {actives.length > 0 && (
        <section className="carte vedette" aria-label="Total mensuel">
          <span className="carte-titre">Charges fixes</span>
          <div className="vedette-ligne">
            <span className="vedette-valeur">{euros(parMois)}</span>
            <span className="vedette-unite">/ mois</span>
          </div>
          <p className="vedette-appui">Soit <b>{euros(parMois * 12)}</b> par an</p>
        </section>
      )}

      <div className="actions">
        <Link className="bouton" to="/abonnements/nouveau">+ Nouvel abonnement</Link>
      </div>

      {actives.length === 0 ? (
        <p className="repas-vide">
          Loyer, forfait, streaming, salaire… Une fois créés, ils s’ajoutent tout seuls au journal à
          chaque échéance.
        </p>
      ) : (
        <section className="carte lignes">{actives.map(ligne)}</section>
      )}

      {terminees.length > 0 && (
        <section className="repas">
          <h2 className="repas-nom">Résiliés</h2>
          <div className="carte lignes">{terminees.map(ligne)}</div>
        </section>
      )}
    </main>
  )
}
