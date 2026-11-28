import { euros } from '../lib/argent'
import Pastille from './Pastille'

interface Props {
  nom: string
  teinte: number
  depense: number
  budget: number
  /** Part du mois écoulée (0 à 1), marquée sur la piste pour juger du rythme. */
  rythme: number
}

/** Seuil à partir duquel la jauge prévient, avant le dépassement. */
export const SEUIL_ATTENTION = 0.8

export type Etat = 'ok' | 'attention' | 'depasse'

export function etatBudget(depense: number, budget: number): Etat {
  if (depense > budget) return 'depasse'
  if (depense >= budget * SEUIL_ATTENTION) return 'attention'
  return 'ok'
}

const LIBELLES: Record<Etat, string> = { ok: '', attention: 'Bientôt atteint', depasse: 'Dépassé' }

/**
 * Jauge d'un budget de catégorie.
 *
 * La piste garde la teinte de la catégorie ; l'état (proche, dépassé) est dit
 * par un libellé et une couleur de statut à part, jamais par la teinte seule.
 */
export default function JaugeBudget({ nom, teinte, depense, budget, rythme }: Props) {
  const etat = etatBudget(depense, budget)
  const part = budget > 0 ? depense / budget : 1
  const reste = budget - depense

  return (
    <div className={`jauge etat-${etat}`}>
      <div className="jauge-tete">
        <span className="jauge-nom">
          <Pastille teinte={teinte} />
          {nom}
          {etat !== 'ok' && <span className="statut">{LIBELLES[etat]}</span>}
        </span>
        <span className="jauge-valeur">
          <b>{euros(depense)}</b> / {euros(budget)}
        </span>
      </div>
      <div
        className="jauge-piste"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={budget}
        aria-valuenow={Math.min(depense, budget)}
        aria-label={`${nom} : ${euros(depense)} dépensés sur ${euros(budget)}`}
      >
        <div
          className="jauge-remplissage"
          style={{ width: `${Math.min(part, 1) * 100}%`, '--teinte': `var(--t${teinte})` } as React.CSSProperties}
        />
        {rythme > 0 && rythme < 1 && <div className="jauge-rythme" style={{ left: `${rythme * 100}%` }} />}
      </div>
      <span className="jauge-pied">
        {reste >= 0 ? `Reste ${euros(reste)}` : `${euros(-reste)} au-delà du budget`}
      </span>
    </div>
  )
}
