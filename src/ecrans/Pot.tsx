import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import db from '../db'
import { euros, lireMontant } from '../lib/argent'
import { cleDuJour, versDate } from '../lib/dates'
import { etatDesPots } from '../lib/epargne'

/** Fiche d'un pot : solde, objectif, historique, ajout et retrait. */
export default function Pot() {
  const { id } = useParams()
  const potId = Number(id)
  const naviguer = useNavigate()
  const etat = useLiveQuery(async () => {
    const pot = await db.pots.get(potId)
    if (!pot) return null
    const [ops, mouvements] = await Promise.all([
      db.operations.where('potId').equals(potId).toArray(),
      db.mouvements.where('potId').equals(potId).toArray(),
    ])
    return etatDesPots([pot], ops, mouvements)[0]
  }, [potId])

  const [sens, setSens] = useState<'ajout' | 'retrait' | null>(null)
  const [montant, setMontant] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(cleDuJour())

  if (etat === undefined) return <main className="vue" />
  if (etat === null) return <main className="vue"><p className="note">Pot introuvable.</p></main>

  const { pot, solde, prevu, historique } = etat
  const centimes = lireMontant(montant)
  const valide = centimes !== null && centimes > 0

  async function valider(e: React.FormEvent) {
    e.preventDefault()
    if (!valide || !sens) return
    await db.mouvements.add({
      potId,
      date,
      montant: sens === 'ajout' ? centimes! : -centimes!,
      note: note.trim() || undefined,
      creeLe: Date.now(),
    })
    setSens(null)
    setMontant('')
    setNote('')
    setDate(cleDuJour())
  }

  async function supprimerMouvement(mouvementId: number) {
    if (confirm('Supprimer ce mouvement ?')) await db.mouvements.delete(mouvementId)
  }

  async function supprimerPot() {
    const lies = historique.filter((h) => h.operationId !== undefined).length
    const message = lies
      ? `Supprimer « ${pot.nom} » ? Ses ${lies} mise${lies > 1 ? 's' : ''} de côté restent dans le journal, sans pot.`
      : `Supprimer « ${pot.nom} » et son historique ?`
    if (!confirm(message)) return
    await db.transaction('rw', db.pots, db.mouvements, db.operations, db.recurrences, async () => {
      await db.mouvements.where('potId').equals(potId).delete()
      await db.operations.where('potId').equals(potId).modify((o) => { delete o.potId })
      await db.recurrences.filter((r) => r.potId === potId).modify((r) => { delete r.potId })
      await db.pots.delete(potId)
    })
    naviguer('/epargne')
  }

  return (
    <main className="vue">
      <Link className="retour" to="/epargne">‹ Épargne</Link>
      <header className="vue-entete">
        <h1 className="vue-titre">{pot.nom}</h1>
      </header>

      <section className="carte chiffre carte-nuit">
        <span className="carte-titre">Sur le pot</span>
        <div className="chiffre-ligne">
          <span className="chiffre-valeur">{euros(solde)}</span>
        </div>
        {pot.objectif !== undefined && (
          <p className="chiffre-appui">
            {solde >= pot.objectif
              ? `Objectif de ${euros(pot.objectif)} atteint`
              : `Encore ${euros(pot.objectif - solde)} pour atteindre ${euros(pot.objectif)}`}
          </p>
        )}
        {prevu !== 0 && (
          <p className="chiffre-appui">
            {prevu > 0 ? '+' : '−'}
            {euros(Math.abs(prevu))} prévus à venir
          </p>
        )}
      </section>

      {sens === null ? (
        <div className="actions actions-ligne">
          <button className="bouton" onClick={() => setSens('ajout')}>+ Ajouter</button>
          <button className="bouton discret" onClick={() => setSens('retrait')}>− Retirer</button>
        </div>
      ) : (
        <form className="carte" onSubmit={valider}>
          <span className="carte-titre">{sens === 'ajout' ? 'Ajouter au pot' : 'Retirer du pot'}</span>
          <div>
            <label className="champ">
              <span className="champ-nom">Montant</span>
              <input inputMode="decimal" placeholder="0,00" value={montant} onChange={(e) => setMontant(e.target.value)} autoFocus aria-invalid={montant !== '' && !valide} />
            </label>
            <label className="champ">
              <span className="champ-nom">Date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </label>
            <label className="champ champ-large">
              <span className="champ-nom">Note</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={sens === 'ajout' ? 'Intérêts, cadeau…' : 'Achat, imprévu…'} />
            </label>
          </div>
          <p className="note">
            Ajout ou retrait direct sur le pot, sans passer par le journal. Pour mettre de côté une
            partie du mois, ajoute plutôt une dépense <b>Mis de côté</b> : elle compte aussi dans le
            reste du mois.
          </p>
          <div className="actions">
            <button className="bouton" disabled={!valide}>Valider</button>
            <button type="button" className="bouton discret" onClick={() => setSens(null)}>Annuler</button>
          </div>
        </form>
      )}

      <section className="groupe">
        <div className="groupe-tete">
          <h2 className="groupe-titre">Historique</h2>
        </div>
        {historique.length === 0 ? (
          <p className="vide">Rien pour l’instant.</p>
        ) : (
          <div className="carte lignes">
            {historique.map((h) => {
              const contenu = (
                <>
                  <span className="ligne-nom">
                    {h.libelle}
                    <span className="ligne-detail">
                      {h.date > cleDuJour() && <span className="badge">prévu</span>}
                      {versDate(h.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
                      {h.operationId !== undefined && ' · depuis le journal'}
                    </span>
                  </span>
                  <span className={`ligne-montant${h.montant > 0 ? ' revenu' : ''}`}>
                    {h.montant > 0 ? '+' : '−'}
                    {euros(Math.abs(h.montant))}
                  </span>
                </>
              )
              return h.operationId !== undefined ? (
                <Link key={h.cle} to={`/operation/${h.operationId}`} className="ligne">{contenu}</Link>
              ) : (
                <button key={h.cle} type="button" className="ligne ligne-bouton" onClick={() => supprimerMouvement(h.mouvementId!)} aria-label={`${h.libelle} : supprimer`}>
                  {contenu}
                </button>
              )
            })}
          </div>
        )}
        {historique.some((h) => h.mouvementId !== undefined) && (
          <p className="note">Touche un ajout ou un retrait fait sur le pot pour le supprimer.</p>
        )}
      </section>

      <div className="actions">
        <Link className="bouton discret" to={`/epargne/${potId}/modifier`}>Modifier le pot</Link>
        <button className="bouton danger" onClick={supprimerPot}>Supprimer le pot</button>
      </div>
    </main>
  )
}
