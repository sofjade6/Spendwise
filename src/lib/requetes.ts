import db, { type Categorie, type Operation } from '../db'
import { bornesMois, cleDuJour } from './dates'
import { echeancesPrevues } from './recurrences'

/** Opération affichée : enregistrée, ou échéance d'abonnement encore à venir. */
export type Ligne = Operation & {
  /** Échéance calculée, pas encore enregistrée. */
  virtuelle?: boolean
}

/** Une opération datée après aujourd'hui, ou pas encore enregistrée. */
export const estPrevue = (o: Ligne, aujourdhui = cleDuJour()): boolean => !!o.virtuelle || o.date > aujourdhui

/**
 * Opérations d'un mois, de la plus récente à la plus ancienne, échéances
 * d'abonnements à venir comprises : un mois futur se prépare à l'avance.
 */
export async function operationsDuMois(mois: string): Promise<Ligne[]> {
  const [debut, fin] = bornesMois(mois)
  const [ops, recurrences] = await Promise.all([
    db.operations.where('date').between(debut, fin, true, true).toArray(),
    db.recurrences.toArray(),
  ])
  const prevues: Ligne[] = echeancesPrevues(recurrences, mois).map((o) => ({ ...o, virtuelle: true }))
  return [...ops, ...prevues].sort((a, b) => b.date.localeCompare(a.date) || b.creeLe - a.creeLe)
}

/** Catégories triées, archivées comprises (elles restent sur leurs opérations). */
export const toutesCategories = (): Promise<Categorie[]> => db.categories.orderBy('ordre').toArray()

export interface Totaux {
  depenses: number
  revenus: number
  /** Dépenses des catégories Maison. */
  maison: number
  /** Dépenses des catégories À part, mises de côté comprises. */
  apart: number
  /** Dont épargne (catégorie d'épargne, avec ou sans pot). */
  misDeCote: number
  /** Solde des opérations encore à venir (négatif si ce sont des dépenses). */
  prevu: number
  /** Dépenses par catégorie. */
  parCategorie: Map<number, number>
}

export function totaliser(ops: Ligne[], categories: Map<number, Categorie>): Totaux {
  const t: Totaux = { depenses: 0, revenus: 0, maison: 0, apart: 0, misDeCote: 0, prevu: 0, parCategorie: new Map() }
  const aujourdhui = cleDuJour()
  for (const o of ops) {
    if (estPrevue(o, aujourdhui)) t.prevu += o.sens === 'revenu' ? o.montant : -o.montant
    if (o.sens === 'revenu') {
      t.revenus += o.montant
      continue
    }
    t.depenses += o.montant
    t.parCategorie.set(o.categorieId, (t.parCategorie.get(o.categorieId) ?? 0) + o.montant)
    const c = categories.get(o.categorieId)
    if (c?.groupe === 'maison') t.maison += o.montant
    else t.apart += o.montant
    if (c?.epargne) t.misDeCote += o.montant
  }
  return t
}

/** Index des catégories par identifiant. */
export const parId = (cats: Categorie[]): Map<number, Categorie> =>
  new Map(cats.map((c) => [c.id!, c]))
