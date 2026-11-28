import { Link } from 'react-router-dom'
import type { Categorie } from '../db'
import { eurosSignes } from '../lib/argent'
import { estPrevue, type Ligne } from '../lib/requetes'
import Avatar from './Avatar'
import LigneGlissable from './LigneGlissable'

interface Props {
  o: Ligne
  categorie?: Categorie
  nomPot?: string
  aujourdhui: string
  onSupprimer: (id: number) => void
  /** Texte de détail à la place du nom de catégorie (la date, par exemple). */
  detail?: string
  /**
   * Vu depuis l'épargne : une dépense Épargne sort du compte mais entre dans
   * l'épargne, elle s'affiche donc en ajout.
   */
  versEpargne?: boolean
}

/**
 * Une opération dans une liste : touchée, elle s'ouvre ; glissée vers la
 * gauche, elle se supprime. Une échéance seulement prévue mène à son
 * abonnement et ne se glisse pas : elle n'est enregistrée nulle part.
 */
export default function LigneOperation({ o, categorie, nomPot, aujourdhui, onSupprimer, detail, versEpargne }: Props) {
  const sens = versEpargne ? (o.sens === 'depense' ? 'revenu' : 'depense') : o.sens
  const prevue = estPrevue(o, aujourdhui)
  const lien = o.virtuelle ? `/abonnements/${o.recurrenceId}` : `/operation/${o.id}`
  return (
    <LigneGlissable desactive={o.virtuelle} libelle={o.libelle} onSupprimer={() => onSupprimer(o.id!)}>
      <Link to={lien} className={`ligne${prevue ? ' prevue' : ''}`} draggable={false}>
        <Avatar nom={categorie?.nom ?? '?'} teinte={categorie?.teinte ?? 0} />
        <span className="ligne-nom">
          {o.libelle}
          <span className="ligne-detail">
            {prevue && <span className="badge">prévu</span>}
            {detail ?? categorie?.nom ?? 'Sans catégorie'}
            {nomPot && ` → ${nomPot}`}
            {o.recurrenceId !== undefined && ' · abonnement'}
            {o.note && ` · ${o.note}`}
          </span>
        </span>
        <span className={`ligne-montant${sens === 'revenu' ? ' revenu' : ''}`}>{eurosSignes(o.montant, sens)}</span>
      </Link>
    </LigneGlissable>
  )
}
