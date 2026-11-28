import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import db from '../db'
import { lireMontant, versSaisie } from '../lib/argent'
import { cleDuJour } from '../lib/dates'

const TEINTES = [1, 2, 3, 4, 5, 6, 7, 8, 0]

/** Création et modification d'un pot d'épargne. */
export default function PotForm() {
  const { id } = useParams()
  const naviguer = useNavigate()
  const existant = useLiveQuery(
    async () => (id ? ((await db.pots.get(Number(id))) ?? null) : undefined),
    [id],
  )

  const [nom, setNom] = useState('')
  const [teinte, setTeinte] = useState(6)
  const [objectif, setObjectif] = useState('')
  const [depart, setDepart] = useState('')
  const [charge, setCharge] = useState(false)

  useEffect(() => {
    if (!existant || charge) return
    setNom(existant.nom)
    setTeinte(existant.teinte)
    setObjectif(existant.objectif !== undefined ? versSaisie(existant.objectif) : '')
    setCharge(true)
  }, [existant, charge])

  if (id && existant === undefined) return <main className="vue" />
  if (existant === null) return <main className="vue"><p className="note">Pot introuvable.</p></main>

  const centimesObjectif = objectif.trim() === '' ? undefined : lireMontant(objectif)
  const centimesDepart = depart.trim() === '' ? 0 : lireMontant(depart)
  const valide =
    nom.trim() !== '' &&
    centimesObjectif !== null && (centimesObjectif === undefined || centimesObjectif > 0) &&
    centimesDepart !== null

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault()
    if (!valide) return
    const donnees = { nom: nom.trim(), teinte, objectif: centimesObjectif ?? undefined }
    if (id) {
      await db.pots.update(Number(id), donnees)
      naviguer(`/epargne/${id}`)
      return
    }
    // Le montant de départ devient un premier mouvement : le solde d'un pot
    // n'est jamais stocké, il se recalcule toujours depuis son historique.
    const nouveau = await db.transaction('rw', db.pots, db.mouvements, async () => {
      const dernier = await db.pots.orderBy('ordre').last()
      const potId = (await db.pots.add({ ...donnees, ordre: (dernier?.ordre ?? -1) + 1 })) as number
      if (centimesDepart) {
        await db.mouvements.add({ potId, date: cleDuJour(), montant: centimesDepart, note: 'Solde de départ', creeLe: Date.now() })
      }
      return potId
    })
    naviguer(`/epargne/${nouveau}`, { replace: true })
  }

  return (
    <main className="vue">
      <Link className="retour" to={id ? `/epargne/${id}` : '/epargne'}>‹ {id ? existant!.nom : 'Épargne'}</Link>
      <h1 className="vue-titre">{id ? 'Modifier le pot' : 'Nouveau pot'}</h1>

      <form className="formulaire" onSubmit={enregistrer}>
        <div className="carte">
          <label className="champ champ-large">
            <span className="champ-nom">Nom</span>
            <input value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Livret A, Vacances, Urgence…" required />
          </label>
          {!id && (
            <label className="champ">
              <span className="champ-nom">
                Déjà de côté
                <small>Ce que le pot contient aujourd’hui</small>
              </span>
              <input inputMode="decimal" placeholder="0,00" value={depart} onChange={(e) => setDepart(e.target.value)} aria-invalid={centimesDepart === null} />
            </label>
          )}
          <label className="champ">
            <span className="champ-nom">
              Objectif
              <small>Facultatif</small>
            </span>
            <input inputMode="decimal" placeholder="—" value={objectif} onChange={(e) => setObjectif(e.target.value)} aria-invalid={centimesObjectif === null} />
          </label>
        </div>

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
          <button className="bouton" disabled={!valide}>{id ? 'Enregistrer' : 'Créer le pot'}</button>
        </div>
      </form>
    </main>
  )
}
