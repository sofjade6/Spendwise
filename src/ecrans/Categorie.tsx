import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import db, { type Categorie, type Groupe, type Sens } from '../db'
import { lireMontant, versSaisie } from '../lib/argent'

const TEINTES = [1, 2, 3, 4, 5, 6, 7, 8, 0]

/** Création et modification d'une catégorie, budget compris. */
export default function CategorieEcran() {
  const { id } = useParams()
  const naviguer = useNavigate()
  const existante = useLiveQuery(
    async () => (id ? ((await db.categories.get(Number(id))) ?? null) : undefined),
    [id],
  )
  const utilisations = useLiveQuery(
    async () =>
      id
        ? (await db.operations.where('categorieId').equals(Number(id)).count()) +
          (await db.recurrences.filter((r) => r.categorieId === Number(id)).count())
        : 0,
    [id],
  )

  const [nom, setNom] = useState('')
  const [sens, setSens] = useState<Sens>('depense')
  const [teinte, setTeinte] = useState(1)
  const [groupe, setGroupe] = useState<Groupe>('apart')
  const [budget, setBudget] = useState('')
  const [charge, setCharge] = useState(false)

  useEffect(() => {
    if (!existante || charge) return
    setNom(existante.nom)
    setSens(existante.sens)
    setTeinte(existante.teinte)
    setGroupe(existante.groupe ?? 'apart')
    setBudget(existante.budget !== undefined ? versSaisie(existante.budget) : '')
    setCharge(true)
  }, [existante, charge])

  if ((id && existante === undefined) || utilisations === undefined) return <main className="vue" />
  if (existante === null) return <main className="vue"><p className="note">Catégorie introuvable.</p></main>

  const centimes = budget.trim() === '' ? undefined : lireMontant(budget)
  const valide = nom.trim() !== '' && centimes !== null && (centimes === undefined || centimes > 0)

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault()
    if (!valide) return
    const donnees = {
      nom: nom.trim(),
      sens,
      teinte,
      groupe: sens === 'depense' ? groupe : undefined,
      // Un budget n'a de sens que pour une dépense.
      budget: sens === 'depense' ? (centimes ?? undefined) : undefined,
    }
    if (id) {
      await db.categories.update(Number(id), donnees)
    } else {
      const dernier = await db.categories.orderBy('ordre').last()
      await db.categories.add({ ...donnees, ordre: (dernier?.ordre ?? -1) + 1 } as Categorie)
    }
    naviguer(-1)
  }

  async function archiver(valeur: boolean) {
    await db.categories.update(Number(id), { archivee: valeur })
    naviguer('/reglages/categories')
  }

  async function supprimer() {
    if (!confirm(`Supprimer la catégorie « ${existante!.nom} » ?`)) return
    await db.categories.delete(Number(id))
    naviguer('/reglages/categories')
  }

  return (
    <main className="vue">
      <Link className="retour" to="/reglages/categories">‹ Catégories</Link>
      <h1 className="vue-titre">{id ? existante!.nom : 'Nouvelle catégorie'}</h1>

      <form className="formulaire" onSubmit={enregistrer}>
        {/* Changer le sens d'une catégorie déjà utilisée mélangerait dépenses
            et revenus dans les totaux passés. */}
        {(!id || utilisations === 0) && (
          <div className="segments" role="group" aria-label="Type">
            <button type="button" className="segment" aria-pressed={sens === 'depense'} onClick={() => setSens('depense')}>Dépense</button>
            <button type="button" className="segment" aria-pressed={sens === 'revenu'} onClick={() => setSens('revenu')}>Revenu</button>
          </div>
        )}

        <div className="carte">
          <label className="champ champ-large">
            <span className="champ-nom">Nom</span>
            <input value={nom} onChange={(e) => setNom(e.target.value)} required />
          </label>
          {sens === 'depense' && (
            <label className="champ">
              <span className="champ-nom">
                Budget mensuel
                <small>Vide : pas de plafond suivi</small>
              </span>
              <input inputMode="decimal" placeholder="—" value={budget} onChange={(e) => setBudget(e.target.value)} aria-invalid={centimes === null} />
            </label>
          )}
          {centimes === null && <p className="note erreur">Montant illisible : écris par exemple 300 ou 49,90.</p>}
        </div>

        {sens === 'depense' && (
          <div className="carte">
            <span className="carte-titre">Groupe</span>
            <div className="segments" role="radiogroup" aria-label="Groupe">
              <button type="button" role="radio" className="segment" aria-checked={groupe === 'maison'} onClick={() => setGroupe('maison')}>
                Maison
              </button>
              <button type="button" role="radio" className="segment" aria-checked={groupe === 'apart'} onClick={() => setGroupe('apart')}>
                À part
              </button>
            </div>
            <p className="note">
              <b>Maison</b> : ce qui part toujours (loyer, courses, factures). <b>À part</b> : le reste,
              achats, sorties, argent mis de côté. Le journal montre ce qui reste une fois la maison payée.
            </p>
          </div>
        )}

        {existante?.epargne && (
          <p className="note">
            Les dépenses de cette catégorie demandent un pot d’épargne et l’alimentent.
          </p>
        )}

        <div className="carte">
          <span className="carte-titre">Couleur</span>
          <div className="teintes" role="radiogroup" aria-label="Couleur">
            {TEINTES.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={teinte === t}
                aria-label={t === 0 ? 'Gris neutre' : `Teinte ${t}`}
                className="teinte"
                style={{ '--teinte': `var(--t${t})` } as React.CSSProperties}
                onClick={() => setTeinte(t)}
              />
            ))}
          </div>
        </div>

        <div className="actions">
          <button className="bouton" disabled={!valide}>{id ? 'Enregistrer' : 'Créer'}</button>
          {id && existante!.archivee && (
            <button type="button" className="bouton discret" onClick={() => archiver(false)}>Désarchiver</button>
          )}
          {id && !existante!.archivee && utilisations > 0 && (
            <button type="button" className="bouton discret" onClick={() => archiver(true)}>Archiver</button>
          )}
          {id && utilisations === 0 && (
            <button type="button" className="bouton danger" onClick={supprimer}>Supprimer</button>
          )}
        </div>
        {id && utilisations > 0 && !existante!.archivee && (
          <p className="note">
            Utilisée par {utilisations} opération{utilisations > 1 ? 's' : ''} ou abonnement
            {utilisations > 1 ? 's' : ''} : elle peut être archivée (masquée des choix) mais pas supprimée.
          </p>
        )}
      </form>
    </main>
  )
}
