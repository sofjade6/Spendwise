import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import db, { type Categorie, type Operation, type Sens } from '../db'
import { eurosSignes } from '../lib/argent'
import {
  decoder,
  devinerColonnes,
  extraireTableau,
  lire,
  normaliser,
  type Correspondance,
  type Tableau,
} from '../lib/csv'
import { decalerJour, versDate } from '../lib/dates'
import { toutesCategories } from '../lib/requetes'

/** Écart toléré entre la date saisie et la date de passage en banque. */
const TOLERANCE_JOURS = 3

/**
 * Clé de rapprochement d'un libellé de relevé : sans chiffres, pour que
 * « CB CARREFOUR 12/11 » et « CB CARREFOUR 03/12 » tombent sur la même.
 */
const cleLibelle = (l: string) => normaliser(l).replace(/[\d/.,:*-]+/g, ' ').replace(/\s+/g, ' ').trim()

/** Catégorie par défaut d'un sens : « Divers » ou « Autres revenus » si elles existent. */
function categorieParDefaut(cats: Categorie[], sens: Sens): number | undefined {
  const actives = cats.filter((c) => c.sens === sens && !c.archivee)
  const nom = sens === 'depense' ? 'divers' : 'autres revenus'
  return (actives.find((c) => normaliser(c.nom) === nom) ?? actives[actives.length - 1])?.id
}

export default function Import() {
  const naviguer = useNavigate()
  const categories = useLiveQuery(toutesCategories)
  const [nomFichier, setNomFichier] = useState('')
  const [tableau, setTableau] = useState<Tableau | null>(null)
  const [corresp, setCorresp] = useState<Correspondance | null>(null)
  const [inverser, setInverser] = useState(false)
  const [erreur, setErreur] = useState('')
  /** Choix faits à la main dans l'aperçu, par empreinte de ligne. */
  const [exclues, setExclues] = useState<Set<string>>(new Set())
  /** Lignes rapprochées d'une opération existante, que l'on importe quand même. */
  const [forcees, setForcees] = useState<Set<string>>(new Set())
  const [choixCategorie, setChoixCategorie] = useState<Map<string, number>>(new Map())
  const [enCours, setEnCours] = useState(false)

  const lecture = useMemo(() => {
    if (!tableau || !corresp) return null
    const l = lire(tableau, corresp)
    if (inverser) {
      for (const v of l.valides) v.sens = v.sens === 'depense' ? 'revenu' : 'depense'
    }
    return l
  }, [tableau, corresp, inverser])

  // Ce qui est déjà en base : empreintes importées, et la dernière catégorie
  // donnée à chaque libellé, pour proposer la même cette fois-ci.
  const connu = useLiveQuery(async () => {
    if (!lecture) return null
    const empreintes = lecture.valides.map((v) => v.empreinte)
    const deja = await db.operations.where('empreinte').anyOf(empreintes).toArray()
    // Une mise de côté apprise garde aussi son pot : sans lui, la ligne
    // importée sortirait du compte sans arriver nulle part.
    const appris = new Map<string, { categorieId: number; potId?: number }>()
    const ops = await db.operations.orderBy('date').toArray()
    const epargne = new Set(categories?.filter((c) => c.epargne).map((c) => c.id))
    for (const o of ops) {
      if (epargne.has(o.categorieId) && o.potId === undefined) continue
      appris.set(`${o.sens}|${cleLibelle(o.libelle)}`, { categorieId: o.categorieId, potId: o.potId })
    }

    // Opérations saisies à la main ou générées par un abonnement : elles n'ont
    // pas d'empreinte, mais la ligne du relevé peut être la même dépense — le
    // prélèvement du loyer, le virement du salaire. On rapproche chaque ligne
    // d'au plus une opération de même sens et même montant, à quelques jours
    // près, sans jamais réutiliser une opération déjà rapprochée.
    const dates = lecture.valides.map((v) => v.date).sort()
    const candidates = dates.length
      ? (
          await db.operations
            .where('date')
            .between(decalerJour(dates[0], -TOLERANCE_JOURS), decalerJour(dates[dates.length - 1], TOLERANCE_JOURS), true, true)
            .toArray()
        ).filter((o) => !o.empreinte)
      : []
    const prises = new Set<number>()
    const rapprochees = new Map<string, Operation>()
    const dejaVues = new Set(deja.map((o) => o.empreinte!))
    for (const v of lecture.valides) {
      if (dejaVues.has(v.empreinte)) continue
      const ecart = (o: Operation) => Math.abs(versDate(o.date).getTime() - versDate(v.date).getTime()) / 86_400_000
      const trouvee = candidates
        .filter((o) => !prises.has(o.id!) && o.sens === v.sens && o.montant === v.montant && ecart(o) <= TOLERANCE_JOURS)
        .sort((a, b) => ecart(a) - ecart(b))[0]
      if (trouvee) {
        prises.add(trouvee.id!)
        rapprochees.set(v.empreinte, trouvee)
      }
    }
    return { deja: dejaVues, appris, rapprochees }
  }, [lecture, categories])

  // Un nouveau fichier ou une autre correspondance repart de zéro.
  useEffect(() => {
    setExclues(new Set())
    setForcees(new Set())
    setChoixCategorie(new Map())
  }, [lecture])

  if (!categories) return <main className="vue" />

  async function ouvrir(e: React.ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0]
    e.target.value = ''
    if (!fichier) return
    setErreur('')
    const t = extraireTableau(decoder(await fichier.arrayBuffer()))
    if (t.lignes.length === 0 || t.entetes.length < 2) {
      setErreur('Aucun tableau reconnu dans ce fichier. Est-ce bien un export CSV de relevé ?')
      setTableau(null)
      return
    }
    setNomFichier(fichier.name)
    setTableau(t)
    setCorresp(devinerColonnes(t))
    setInverser(false)
  }

  const lignes =
    lecture && connu
      ? lecture.valides.map((v) => {
          const doublon = connu.deja.has(v.empreinte)
          const appris = connu.appris.get(`${v.sens}|${cleLibelle(v.libelle)}`)
          const categorieId =
            choixCategorie.get(v.empreinte) ?? appris?.categorieId ?? categorieParDefaut(categories, v.sens)
          const potId = appris && appris.categorieId === categorieId ? appris.potId : undefined
          const rapprochee = doublon ? undefined : connu.rapprochees.get(v.empreinte)
          const retenue = doublon ? false : rapprochee ? forcees.has(v.empreinte) : !exclues.has(v.empreinte)
          return { ...v, doublon, rapprochee, categorieId, potId, retenue }
        })
      : []
  const retenues = lignes.filter((l) => l.retenue && l.categorieId !== undefined)
  const doublons = lignes.filter((l) => l.doublon).length
  const rapprochees = lignes.filter((l) => l.rapprochee).length

  async function importer() {
    setEnCours(true)
    const maintenant = Date.now()
    const nouvelles: Operation[] = retenues.map((l) => ({
      date: l.date,
      montant: l.montant,
      sens: l.sens,
      categorieId: l.categorieId!,
      potId: l.potId,
      libelle: l.libelle,
      empreinte: l.empreinte,
      creeLe: maintenant,
    }))
    // Le contrôle des doublons est refait dans la transaction : l'index
    // unique sur l'empreinte ferait échouer tout le lot sinon.
    await db.transaction('rw', db.operations, async () => {
      const deja = new Set(
        (await db.operations.where('empreinte').anyOf(nouvelles.map((n) => n.empreinte!)).toArray()).map(
          (o) => o.empreinte,
        ),
      )
      await db.operations.bulkAdd(nouvelles.filter((n) => !deja.has(n.empreinte)))
    })
    naviguer('/')
  }

  const colonnes = tableau?.entetes ?? []
  const selecteur = (cle: keyof Correspondance, nom: string) => (
    <label className="champ">
      <span className="champ-nom">{nom}</span>
      <select
        value={corresp![cle]}
        onChange={(e) => setCorresp({ ...corresp!, [cle]: Number(e.target.value) })}
      >
        <option value={-1}>—</option>
        {colonnes.map((c, i) => (
          <option key={i} value={i}>{c}</option>
        ))}
      </select>
    </label>
  )

  return (
    <main className="vue">
      <Link className="retour" to="/reglages">‹ Réglages</Link>
      <h1 className="vue-titre">Importer un relevé</h1>

      <section className="carte">
        <p className="note">
          Exporte tes opérations depuis l’espace en ligne de ta banque au format <b>CSV</b>, puis
          choisis le fichier. Les lignes déjà importées sont reconnues : tu peux réimporter un
          relevé qui chevauche le précédent sans créer de doublons.
        </p>
        <label className="bouton discret fichier">
          {nomFichier ? 'Choisir un autre fichier' : 'Choisir un fichier CSV'}
          <input type="file" accept=".csv,text/csv,text/plain" onChange={ouvrir} />
        </label>
        {nomFichier && <p className="note">Fichier : <b>{nomFichier}</b> · {tableau?.lignes.length} lignes</p>}
        {erreur && <p className="avertissement">{erreur}</p>}
      </section>

      {tableau && corresp && (
        <section className="carte">
          <span className="carte-titre">Colonnes</span>
          <div>
            {selecteur('date', 'Date')}
            {selecteur('libelle', 'Libellé')}
            <div className="segments">
              <button
                type="button"
                className="segment"
                aria-pressed={corresp.debit < 0}
                onClick={() => setCorresp({ ...corresp, debit: -1, credit: -1, montant: corresp.montant >= 0 ? corresp.montant : 0 })}
              >
                Un montant signé
              </button>
              <button
                type="button"
                className="segment"
                aria-pressed={corresp.debit >= 0}
                onClick={() => setCorresp({ ...corresp, montant: -1, debit: 0, credit: Math.min(1, colonnes.length - 1) })}
              >
                Débit et crédit
              </button>
            </div>
            {corresp.debit < 0 ? selecteur('montant', 'Montant') : (
              <>
                {selecteur('debit', 'Débit')}
                {selecteur('credit', 'Crédit')}
              </>
            )}
            {corresp.debit < 0 && (
              <label className="champ case">
                <span className="champ-nom">
                  Les dépenses sont positives
                  <small>À cocher si le fichier écrit les dépenses sans signe moins</small>
                </span>
                <input type="checkbox" checked={inverser} onChange={(e) => setInverser(e.target.checked)} />
              </label>
            )}
          </div>
        </section>
      )}

      {lecture && connu && (
        <>
          <section className="carte">
            <span className="carte-titre">Aperçu</span>
            <p className="note">
              <b>{retenues.length}</b> opération{retenues.length > 1 ? 's' : ''} à importer
              {doublons > 0 && ` · ${doublons} déjà importée${doublons > 1 ? 's' : ''}, ignorée${doublons > 1 ? 's' : ''}`}
              {rapprochees > 0 &&
                ` · ${rapprochees} semble${rapprochees > 1 ? 'nt' : ''} déjà saisie${rapprochees > 1 ? 's' : ''} (même montant à ${TOLERANCE_JOURS} jours près), décochée${rapprochees > 1 ? 's' : ''}`}
              {lecture.rejetees.length > 0 &&
                ` · ${lecture.rejetees.length} ligne${lecture.rejetees.length > 1 ? 's' : ''} illisible${lecture.rejetees.length > 1 ? 's' : ''}`}
              . La catégorie proposée reprend celle déjà donnée au même libellé.
            </p>
            {lecture.rejetees.length > 0 && (
              <details className="tableau-details">
                <summary>Lignes illisibles</summary>
                <ul className="note">
                  {lecture.rejetees.slice(0, 50).map((r) => (
                    <li key={r.numero}>Ligne {r.numero} : {r.raison}</li>
                  ))}
                </ul>
              </details>
            )}
            <div className="apercu">
              {lignes.map((l) => (
                <div key={l.empreinte} className={`apercu-ligne${l.retenue ? '' : ' ecartee'}`}>
                  <input
                    type="checkbox"
                    aria-label={`Importer ${l.libelle}`}
                    checked={l.retenue}
                    disabled={l.doublon}
                    onChange={() => {
                      const [ensemble, maj] = l.rapprochee ? [forcees, setForcees] : [exclues, setExclues]
                      const s = new Set(ensemble)
                      if (s.has(l.empreinte)) s.delete(l.empreinte)
                      else s.add(l.empreinte)
                      maj(s)
                    }}
                  />
                  <span className="apercu-texte">
                    <span className="ligne-nom">{l.libelle}</span>
                    <span className="ligne-detail">
                      {new Date(l.date + 'T12:00').toLocaleDateString('fr-FR')}
                      {l.doublon && ' · déjà importée'}
                      {l.rapprochee &&
                        ` · déjà saisie ? (${l.rapprochee.libelle}, ${versDate(l.rapprochee.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })})`}
                    </span>
                    {!l.doublon && (
                      <select
                        className="apercu-categorie"
                        aria-label="Catégorie"
                        value={l.categorieId ?? ''}
                        onChange={(e) => setChoixCategorie(new Map(choixCategorie).set(l.empreinte, Number(e.target.value)))}
                      >
                        {categories
                          // « Mis de côté » demande un pot, qui ne se choisit pas
                          // ici : il n'est proposé que s'il a été appris avec le sien.
                          .filter((c) => c.sens === l.sens && !c.archivee && (!c.epargne || c.id === l.categorieId))
                          .map((c) => (
                            <option key={c.id} value={c.id}>{c.nom}</option>
                          ))}
                      </select>
                    )}
                  </span>
                  <span className={`ligne-montant${l.sens === 'revenu' ? ' revenu' : ''}`}>
                    {eurosSignes(l.montant, l.sens)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <div className="actions actions-collees">
            <button className="bouton" disabled={retenues.length === 0 || enCours} onClick={importer}>
              Importer {retenues.length} opération{retenues.length > 1 ? 's' : ''}
            </button>
          </div>
        </>
      )}
    </main>
  )
}
