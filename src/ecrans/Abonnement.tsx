import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import db, { type Recurrence, type Sens } from '../db'
import ChoixCategorie from '../composants/ChoixCategorie'
import Pastille from '../composants/Pastille'
import { lireMontant, versSaisie } from '../lib/argent'
import { cleDuJour, moisDe } from '../lib/dates'
import { toutesCategories } from '../lib/requetes'
import { echeancesAnterieures, genererDates, rattraperEcheances } from '../lib/recurrences'

/** Création et modification d'un abonnement. */
export default function Abonnement() {
  const { id } = useParams()
  const naviguer = useNavigate()
  const categories = useLiveQuery(toutesCategories)
  const pots = useLiveQuery(() => db.pots.orderBy('ordre').toArray())
  const existant = useLiveQuery(
    async () => (id ? ((await db.recurrences.get(Number(id))) ?? null) : undefined),
    [id],
  )

  const [sens, setSens] = useState<Sens>('depense')
  const [montant, setMontant] = useState('')
  const [libelle, setLibelle] = useState('')
  const [categorieId, setCategorieId] = useState<number>()
  const [jour, setJour] = useState(String(new Date().getDate()))
  const [debut, setDebut] = useState(cleDuJour())
  const [fin, setFin] = useState('')
  const [potId, setPotId] = useState<number>()
  const [charge, setCharge] = useState(false)

  useEffect(() => {
    if (!existant || charge) return
    setSens(existant.sens)
    setMontant(versSaisie(existant.montant))
    setLibelle(existant.libelle)
    setCategorieId(existant.categorieId)
    setJour(String(existant.jour))
    setDebut(existant.debut)
    setFin(existant.fin ?? '')
    setPotId(existant.potId)
    setCharge(true)
  }, [existant, charge])

  if (!categories || !pots || (id && existant === undefined)) return <main className="vue" />
  if (existant === null) return <main className="vue"><p className="note">Abonnement introuvable.</p></main>

  const centimes = lireMontant(montant)
  const j = Number(jour)
  const epargne = !!categories.find((c) => c.id === categorieId)?.epargne
  const valide =
    centimes !== null && centimes > 0 &&
    libelle.trim() !== '' &&
    categories.some((c) => c.id === categorieId && c.sens === sens) &&
    Number.isInteger(j) && j >= 1 && j <= 31 &&
    /^\d{4}-\d{2}-\d{2}$/.test(debut) &&
    (fin === '' || fin >= debut)

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault()
    if (!valide) return
    const donnees: Omit<Recurrence, 'id'> = {
      sens,
      montant: centimes!,
      libelle: libelle.trim(),
      categorieId: categorieId!,
      jour: j,
      debut,
      fin: fin || undefined,
      potId: epargne ? potId : undefined,
      genereJusqua: existant?.genereJusqua,
    }
    if (id) {
      const r = { ...donnees, id: Number(id) }
      await db.recurrences.put(r)
      // Un début avancé ouvre des mois antérieurs que le curseur, déjà plus
      // loin, ne rattraperait jamais : on les génère ici. Un autre jour
      // d'échéance, lui, ne touche pas aux mois déjà passés en opérations.
      if (existant!.genereJusqua && debut < existant!.debut) {
        await genererDates(r, echeancesAnterieures(r, moisDe(existant!.debut)))
      }
    } else {
      await db.recurrences.add(donnees)
    }
    await rattraperEcheances()
    naviguer('/abonnements')
  }

  async function resilier() {
    await db.recurrences.update(Number(id), { fin: cleDuJour() })
    naviguer('/abonnements')
  }

  async function supprimer() {
    if (!confirm('Supprimer cet abonnement ? Les opérations déjà passées restent dans le journal.')) return
    await db.recurrences.delete(Number(id))
    naviguer('/abonnements')
  }

  return (
    <main className="vue">
      <Link className="retour" to="/abonnements">‹ Abonnements</Link>
      <h1 className="vue-titre">{id ? existant!.libelle : 'Nouvel abonnement'}</h1>

      <form className="formulaire" onSubmit={enregistrer}>
        <div className="segments" role="group" aria-label="Type">
          <button type="button" className="segment" aria-pressed={sens === 'depense'} onClick={() => { setSens('depense'); setCategorieId(undefined) }}>
            Dépense
          </button>
          <button type="button" className="segment" aria-pressed={sens === 'revenu'} onClick={() => { setSens('revenu'); setCategorieId(undefined) }}>
            Revenu
          </button>
        </div>

        <label className="montant-saisie">
          <span className="visuellement-cache">Montant mensuel en euros</span>
          <input inputMode="decimal" placeholder="0,00" value={montant} onChange={(e) => setMontant(e.target.value)} />
          <span aria-hidden="true">€</span>
        </label>

        <div className="carte">
          <label className="champ champ-large">
            <span className="champ-nom">Libellé</span>
            <input value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Loyer, Netflix, Salaire, virement Livret A…" required />
          </label>
          <label className="champ">
            <span className="champ-nom">
              Jour du mois
              <small>Le 29, 30 ou 31 tombe en fin de mois les mois courts</small>
            </span>
            <input inputMode="numeric" value={jour} onChange={(e) => setJour(e.target.value)} />
          </label>
          <label className="champ">
            <span className="champ-nom">
              À partir du
              <small>Les échéances passées depuis cette date sont ajoutées</small>
            </span>
            <input type="date" value={debut} onChange={(e) => setDebut(e.target.value)} required />
          </label>
          <label className="champ">
            <span className="champ-nom">
              Jusqu’au
              <small>Facultatif</small>
            </span>
            <input type="date" value={fin} min={debut} onChange={(e) => setFin(e.target.value)} />
          </label>
        </div>

        <div className="carte">
          <span className="carte-titre">Catégorie</span>
          <ChoixCategorie categories={categories} sens={sens} valeur={categorieId} onChange={setCategorieId} />
        </div>

        {epargne && (
          <div className="carte">
            <span className="carte-titre">Dans quel pot ? <small className="facultatif">facultatif</small></span>
            {pots.length === 0 ? (
              <p className="note">
                Cette somme comptera chaque mois dans ton épargne. Pour la ranger quelque part,{' '}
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

        <div className="actions">
          <button className="bouton" disabled={!valide}>{id ? 'Enregistrer' : 'Créer'}</button>
          {id && !existant!.fin && (
            <button type="button" className="bouton discret" onClick={resilier}>Résilier aujourd’hui</button>
          )}
          {id && (
            <button type="button" className="bouton danger" onClick={supprimer}>Supprimer</button>
          )}
        </div>
      </form>
    </main>
  )
}
