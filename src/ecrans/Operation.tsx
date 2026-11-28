import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import db, { type Sens } from '../db'
import ChoixCategorie from '../composants/ChoixCategorie'
import Pastille from '../composants/Pastille'
import { lireMontant, versSaisie } from '../lib/argent'
import { cleDuJour, moisCourant, moisDe } from '../lib/dates'
import { toutesCategories } from '../lib/requetes'

/** Ajout et correction d'une opération. */
export default function Operation() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const naviguer = useNavigate()
  const categories = useLiveQuery(toutesCategories)
  const pots = useLiveQuery(() => db.pots.orderBy('ordre').toArray())
  // `null` distingue une opération introuvable d'une requête encore en cours.
  const existante = useLiveQuery(
    async () => (id ? ((await db.operations.get(Number(id))) ?? null) : undefined),
    [id],
  )
  const abonnement = useLiveQuery(
    () => (existante?.recurrenceId ? db.recurrences.get(existante.recurrenceId) : undefined),
    [existante?.recurrenceId],
  )

  // Depuis un mois passé, la date proposée est le 1er de ce mois plutôt
  // qu'aujourd'hui : on complète alors généralement un mois déjà écoulé.
  const moisDemande = params.get('date')
  const dateParDefaut =
    moisDemande && moisDemande !== moisCourant() ? `${moisDemande}-01` : cleDuJour()

  const [sens, setSens] = useState<Sens>('depense')
  const [montant, setMontant] = useState('')
  const [libelle, setLibelle] = useState('')
  const [categorieId, setCategorieId] = useState<number>()
  const [date, setDate] = useState(dateParDefaut)
  const [note, setNote] = useState('')
  const [potId, setPotId] = useState<number>()
  const [charge, setCharge] = useState(false)

  useEffect(() => {
    if (!existante || charge) return
    setSens(existante.sens)
    setMontant(versSaisie(existante.montant))
    setLibelle(existante.libelle)
    setCategorieId(existante.categorieId)
    setDate(existante.date)
    setNote(existante.note ?? '')
    setPotId(existante.potId)
    setCharge(true)
  }, [existante, charge])

  if (!categories || !pots || (id && existante === undefined && !charge)) return <main className="vue" />
  if (id && existante === null) return <main className="vue"><p className="note">Opération introuvable.</p></main>

  const centimes = lireMontant(montant)
  const categorieValide = categories.some((c) => c.id === categorieId && c.sens === sens)
  const categorie = categories.find((c) => c.id === categorieId)
  const epargne = !!categorie?.epargne
  const valide =
    centimes !== null && centimes > 0 && categorieValide && /^\d{4}-\d{2}-\d{2}$/.test(date)

  function changerSens(s: Sens) {
    setSens(s)
    setCategorieId(undefined)
  }

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault()
    if (!valide) return
    const donnees = {
      sens,
      montant: centimes!,
      libelle: libelle.trim() || categories!.find((c) => c.id === categorieId)!.nom,
      categorieId: categorieId!,
      date,
      note: note.trim() || undefined,
      // Un pot n'a de sens que pour une mise de côté : changer de catégorie
      // détache l'opération de son pot.
      potId: epargne ? potId : undefined,
    }
    if (id) await db.operations.update(Number(id), donnees)
    else await db.operations.add({ ...donnees, creeLe: Date.now() })
    retour()
  }

  async function supprimer() {
    if (!confirm('Supprimer cette opération ?')) return
    await db.operations.delete(Number(id))
    retour()
  }

  function retour() {
    const m = moisDe(date)
    naviguer(m === moisCourant() ? '/' : `/?mois=${m}`)
  }

  return (
    <main className="vue">
      <Link className="retour" to="/">‹ Journal</Link>
      <h1 className="vue-titre">{id ? 'Modifier' : 'Nouvelle opération'}</h1>

      <form className="formulaire" onSubmit={enregistrer}>
        <div className="segments" role="group" aria-label="Type d'opération">
          <button type="button" className="segment" aria-pressed={sens === 'depense'} onClick={() => changerSens('depense')}>
            Dépense
          </button>
          <button type="button" className="segment" aria-pressed={sens === 'revenu'} onClick={() => changerSens('revenu')}>
            Revenu
          </button>
        </div>

        <label className="montant-saisie">
          <span className="visuellement-cache">Montant en euros</span>
          <input
            inputMode="decimal"
            placeholder="0,00"
            value={montant}
            onChange={(e) => setMontant(e.target.value)}
            autoFocus={!id}
            aria-invalid={montant !== '' && centimes === null}
          />
          <span aria-hidden="true">€</span>
        </label>
        {montant !== '' && (centimes === null || centimes <= 0) && (
          <p className="note erreur">Montant illisible : écris par exemple 12,50.</p>
        )}

        <div className="carte">
          <span className="carte-titre">Catégorie</span>
          <ChoixCategorie categories={categories} sens={sens} valeur={categorieId} onChange={setCategorieId} />
        </div>

        {epargne && (
          <div className="carte">
            <span className="carte-titre">Dans quel pot ? <small className="facultatif">facultatif</small></span>
            {pots.length === 0 ? (
              <p className="note">
                Cette somme compte dans ton épargne. Pour la ranger quelque part (Livret A, Vacances…),{' '}
                <Link to="/epargne/nouveau">crée un pot</Link>.
              </p>
            ) : (
              <div className="choix-categories" role="radiogroup" aria-label="Pot d’épargne">
                {pots.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={p.id === potId}
                    className="choix-categorie"
                    // Toucher le pot choisi le désélectionne : l'épargne
                    // compte alors sans être rangée dans un pot.
                    onClick={() => setPotId(potId === p.id ? undefined : p.id)}
                  >
                    <Pastille teinte={p.teinte} />
                    {p.nom}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="carte">
          <label className="champ champ-large">
            <span className="champ-nom">Libellé</span>
            <input value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Facultatif : le nom de la catégorie sinon" />
          </label>
          <label className="champ">
            <span className="champ-nom">Date</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label className="champ champ-large">
            <span className="champ-nom">Note</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Facultatif" />
          </label>
        </div>

        {abonnement && (
          <p className="note">
            Générée par l’abonnement <Link to={`/abonnements/${abonnement.id}`}>{abonnement.libelle}</Link>. La
            modifier ici ne change pas les échéances suivantes.
          </p>
        )}

        <div className="actions">
          <button className="bouton" disabled={!valide}>
            {id ? 'Enregistrer' : 'Ajouter'}
          </button>
          {id && (
            <button type="button" className="bouton danger" onClick={supprimer}>
              Supprimer
            </button>
          )}
        </div>
      </form>
    </main>
  )
}
