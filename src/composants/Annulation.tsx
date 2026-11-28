import { useEffect, useRef, useState } from 'react'
import db, { type Operation } from '../db'

/** Durée pendant laquelle une suppression peut être annulée. */
const DELAI = 5000
/** Un mois entier vidé laisse plus de temps pour se raviser. */
const DELAI_LOT = 10000

/**
 * Suppression d'opérations avec possibilité d'annuler.
 *
 * Les opérations sont supprimées tout de suite, et gardées en mémoire le temps
 * du bandeau : « Annuler » les remet avec leurs identifiants, donc aussi avec
 * leurs liens d'abonnement ou de pot.
 */
export function useSuppression() {
  const [dernieres, setDernieres] = useState<Operation[] | null>(null)
  const minuteur = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(minuteur.current), [])

  async function supprimerLot(ids: number[]) {
    const ops = (await db.operations.bulkGet(ids)).filter((o): o is Operation => !!o)
    if (ops.length === 0) return
    await db.operations.bulkDelete(ops.map((o) => o.id!))
    clearTimeout(minuteur.current)
    setDernieres(ops)
    minuteur.current = setTimeout(() => setDernieres(null), ops.length > 1 ? DELAI_LOT : DELAI)
  }

  const supprimer = (id: number) => supprimerLot([id])

  async function annuler() {
    if (!dernieres) return
    clearTimeout(minuteur.current)
    await db.operations.bulkPut(dernieres)
    setDernieres(null)
  }

  const bandeau = dernieres && (
    <div className="annulation" role="status">
      <span>
        {dernieres.length === 1
          ? `« ${dernieres[0].libelle} » supprimée`
          : `${dernieres.length} opérations supprimées`}
      </span>
      <button type="button" onClick={annuler}>Annuler</button>
    </div>
  )

  return { supprimer, supprimerLot, bandeau }
}
