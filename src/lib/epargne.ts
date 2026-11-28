import db, { type Mouvement, type Operation, type Pot } from '../db'
import { cleDuJour } from './dates'

/** Une ligne de l'historique d'un pot, qu'elle vienne du journal ou du pot lui-même. */
export interface Entree {
  cle: string
  date: string
  /** Centimes signés : positif pour un ajout. */
  montant: number
  libelle: string
  /** Opération du journal correspondante, le cas échéant. */
  operationId?: number
  mouvementId?: number
}

export interface EtatPot {
  pot: Pot
  /** Ce qui est sur le pot aujourd'hui. */
  solde: number
  /** Mises de côté datées après aujourd'hui. */
  prevu: number
  historique: Entree[]
}

/**
 * Un pot se remplit de deux façons : par les mises de côté du journal
 * (opérations portant son potId) et par ses mouvements propres (solde de
 * départ, retraits). Les deux sources sont lues ensemble ; aucune n'est
 * recopiée dans l'autre, ce qui évite de les désynchroniser à la correction
 * ou à la suppression d'une opération.
 */
export function etatDesPots(pots: Pot[], ops: Operation[], mouvements: Mouvement[]): EtatPot[] {
  const aujourdhui = cleDuJour()
  return pots.map((pot) => {
    const historique: Entree[] = [
      ...ops
        .filter((o) => o.potId === pot.id)
        .map((o) => ({
          cle: `o${o.id}`,
          date: o.date,
          // Une mise de côté est une dépense du compte, donc un ajout au pot.
          montant: o.sens === 'depense' ? o.montant : -o.montant,
          libelle: o.libelle,
          operationId: o.id,
        })),
      ...mouvements
        .filter((m) => m.potId === pot.id)
        .map((m) => ({
          cle: `m${m.id}`,
          date: m.date,
          montant: m.montant,
          libelle: m.note || (m.montant >= 0 ? 'Ajout' : 'Retrait'),
          mouvementId: m.id,
        })),
    ].sort((a, b) => b.date.localeCompare(a.date))

    let solde = 0
    let prevu = 0
    for (const e of historique) {
      if (e.date > aujourdhui) prevu += e.montant
      else solde += e.montant
    }
    return { pot, solde, prevu, historique }
  })
}

export interface Epargne {
  pots: EtatPot[]
  /**
   * Épargne saisie dans le journal sans pot choisi. Elle fait partie du total
   * de côté même si elle n'est rangée nulle part.
   */
  sansPot: { solde: number; prevu: number }
}

/** Tout ce qu'il faut pour afficher l'épargne, en une lecture. */
export async function lireEpargne(): Promise<Epargne> {
  const [pots, categories, mouvements] = await Promise.all([
    db.pots.orderBy('ordre').toArray(),
    db.categories.filter((c) => !!c.epargne).toArray(),
    db.mouvements.toArray(),
  ])
  const ids = categories.map((c) => c.id!)
  const [avecPot, epargneJournal] = await Promise.all([
    db.operations.where('potId').above(0).toArray(),
    ids.length ? db.operations.where('categorieId').anyOf(ids).toArray() : Promise.resolve([]),
  ])

  const aujourdhui = cleDuJour()
  const sansPot = { solde: 0, prevu: 0 }
  for (const o of epargneJournal) {
    if (o.potId !== undefined && pots.some((p) => p.id === o.potId)) continue
    const montant = o.sens === 'depense' ? o.montant : -o.montant
    if (o.date > aujourdhui) sansPot.prevu += montant
    else sansPot.solde += montant
  }
  return { pots: etatDesPots(pots, avecPot, mouvements), sansPot }
}
