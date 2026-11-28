import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import db, { type Operation } from '../db'
import Pastille from '../composants/Pastille'
import { euros, lireMontant, versSaisie } from '../lib/argent'
import { bornesMois, decalerMois, joursDansMois, moisCourant, nomMois } from '../lib/dates'
import { parId, toutesCategories } from '../lib/requetes'

const valideMois = (m: string | null) => (m && /^\d{4}-\d{2}$/.test(m) ? m : null)

/** Même jour dans le mois cible, ramené au dernier jour pour un mois plus court. */
function dateDans(mois: string, date: string): string {
  const jour = Math.min(Number(date.slice(8)), joursDansMois(mois))
  return `${mois}-${String(jour).padStart(2, '0')}`
}

/**
 * Copie les opérations d'un mois dans un autre : un mois type que l'on
 * reprend, en décochant ce qui ne revient pas et en corrigeant ce qui change.
 *
 * Les opérations générées par un abonnement ne sont pas proposées : le mois
 * cible les reçoit déjà de l'abonnement, les copier les compterait deux fois.
 */
export default function Copier() {
  const [params] = useSearchParams()
  const naviguer = useNavigate()
  const vers0 = valideMois(params.get('vers')) ?? decalerMois(moisCourant(), 1)
  const [vers, setVers] = useState(vers0)
  const [depuis, setDepuis] = useState(valideMois(params.get('depuis')) ?? decalerMois(vers0, -1))

  const categories = useLiveQuery(toutesCategories)
  const source = useLiveQuery(async () => {
    const [debut, fin] = bornesMois(depuis)
    const ops = await db.operations.where('date').between(debut, fin, true, true).toArray()
    return ops.filter((o) => o.recurrenceId === undefined).sort((a, b) => a.date.localeCompare(b.date))
  }, [depuis])
  const dejaDansCible = useLiveQuery(async () => {
    const [debut, fin] = bornesMois(vers)
    return db.operations.where('date').between(debut, fin, true, true).count()
  }, [vers])

  /** Choix faits dans la liste : opérations écartées, montants corrigés. */
  const [ecartees, setEcartees] = useState<Set<number>>(new Set())
  const [montants, setMontants] = useState<Map<number, string>>(new Map())
  const [enCours, setEnCours] = useState(false)

  // Changer de mois source repart d'une liste propre.
  useEffect(() => {
    setEcartees(new Set())
    setMontants(new Map())
  }, [depuis])

  const choixMois = useMemo(
    () => Array.from({ length: 25 }, (_, i) => decalerMois(moisCourant(), i - 12)),
    [],
  )

  if (!categories || !source || dejaDansCible === undefined) return <main className="vue" />

  const cats = parId(categories)
  const lignes = source.map((o) => {
    const saisie = montants.get(o.id!) ?? versSaisie(o.montant)
    return { o, saisie, centimes: lireMontant(saisie), retenue: !ecartees.has(o.id!) }
  })
  const retenues = lignes.filter((l) => l.retenue)
  const invalides = retenues.some((l) => l.centimes === null || l.centimes <= 0)
  const solde = retenues.reduce(
    (s, l) => s + (l.centimes && l.centimes > 0 ? (l.o.sens === 'revenu' ? l.centimes : -l.centimes) : 0),
    0,
  )

  async function copier() {
    setEnCours(true)
    const maintenant = Date.now()
    const nouvelles: Operation[] = retenues.map(({ o, centimes }) => ({
      date: dateDans(vers, o.date),
      montant: centimes!,
      sens: o.sens,
      categorieId: o.categorieId,
      libelle: o.libelle,
      note: o.note,
      potId: o.potId,
      creeLe: maintenant,
      // Ni empreinte d'import ni abonnement : la copie est une saisie à part
      // entière, que l'import d'un futur relevé pourra rapprocher.
    }))
    await db.operations.bulkAdd(nouvelles)
    naviguer(vers === moisCourant() ? '/' : `/?mois=${vers}`)
  }

  const basculer = (id: number) => {
    const s = new Set(ecartees)
    if (s.has(id)) s.delete(id)
    else s.add(id)
    setEcartees(s)
  }

  return (
    <main className="vue">
      <Link className="retour" to={`/?mois=${vers}`}>‹ Journal</Link>
      <h1 className="vue-titre">Copier un mois</h1>

      <section className="carte">
        <label className="champ">
          <span className="champ-nom">Copier</span>
          <select value={depuis} onChange={(e) => setDepuis(e.target.value)}>
            {choixMois.map((m) => (
              <option key={m} value={m}>{nomMois(m)}</option>
            ))}
          </select>
        </label>
        <label className="champ">
          <span className="champ-nom">Vers</span>
          <select value={vers} onChange={(e) => setVers(e.target.value)}>
            {choixMois.map((m) => (
              <option key={m} value={m}>{nomMois(m)}</option>
            ))}
          </select>
        </label>
        {depuis === vers && <p className="note erreur">Choisis deux mois différents.</p>}
        {dejaDansCible > 0 && depuis !== vers && (
          <p className="avertissement">
            {nomMois(vers)} contient déjà {dejaDansCible} opération{dejaDansCible > 1 ? 's' : ''}. La copie
            s’ajoute sans rien remplacer : décoche ce qui ferait doublon.
          </p>
        )}
      </section>

      {source.length === 0 ? (
        <p className="vide">
          Rien à copier en {nomMois(depuis)}. Les échéances d’abonnements ne sont pas proposées : elles
          reviennent déjà toutes seules chaque mois.
        </p>
      ) : (
        <>
          <section className="carte">
            <span className="carte-titre">
              {retenues.length} opération{retenues.length > 1 ? 's' : ''} sur {source.length}
            </span>
            <p className="note">
              Décoche ce qui ne revient pas, corrige un montant s’il change. Chaque opération garde son
              jour dans le mois ; tout reste modifiable ensuite depuis le journal.
            </p>
            <div className="apercu">
              {lignes.map(({ o, saisie, centimes, retenue }) => {
                const c = cats.get(o.categorieId)
                return (
                  <div key={o.id} className={`apercu-ligne copie-ligne${retenue ? '' : ' ecartee'}`}>
                    <input
                      type="checkbox"
                      checked={retenue}
                      onChange={() => basculer(o.id!)}
                      aria-label={`Copier ${o.libelle}`}
                    />
                    <span className="apercu-texte">
                      <span className="ligne-nom">{o.libelle}</span>
                      <span className="ligne-detail">
                        <Pastille teinte={c?.teinte ?? 0} />
                        le {Number(dateDans(vers, o.date).slice(8))} · {c?.nom ?? 'Sans catégorie'}
                      </span>
                    </span>
                    <label className="copie-montant">
                      <span aria-hidden="true">{o.sens === 'revenu' ? '+' : '−'}</span>
                      <input
                        inputMode="decimal"
                        value={saisie}
                        disabled={!retenue}
                        onChange={(e) => setMontants(new Map(montants).set(o.id!, e.target.value))}
                        aria-label={`Montant de ${o.libelle}`}
                        aria-invalid={retenue && (centimes === null || centimes <= 0)}
                      />
                      <span aria-hidden="true">€</span>
                    </label>
                  </div>
                )
              })}
            </div>
          </section>

          <div className="actions actions-collees">
            <button
              className="bouton"
              disabled={retenues.length === 0 || invalides || depuis === vers || enCours}
              onClick={copier}
            >
              Copier vers {nomMois(vers)} · {solde < 0 ? '−' : '+'}
              {euros(Math.abs(solde))}
            </button>
          </div>
        </>
      )}
    </main>
  )
}
