import db, { type Categorie, type Operation } from '../db'
import { bornesMois } from './dates'

/** Opérations d'un mois, de la plus récente à la plus ancienne. */
export async function operationsDuMois(mois: string): Promise<Operation[]> {
  const [debut, fin] = bornesMois(mois)
  const ops = await db.operations.where('date').between(debut, fin, true, true).toArray()
  return ops.sort((a, b) => b.date.localeCompare(a.date) || b.creeLe - a.creeLe)
}

/** Catégories triées, archivées comprises (elles restent sur leurs opérations). */
export const toutesCategories = (): Promise<Categorie[]> => db.categories.orderBy('ordre').toArray()

export interface Totaux {
  depenses: number
  revenus: number
  /** Dépenses par catégorie. */
  parCategorie: Map<number, number>
}

export function totaliser(ops: Operation[]): Totaux {
  const t: Totaux = { depenses: 0, revenus: 0, parCategorie: new Map() }
  for (const o of ops) {
    if (o.sens === 'revenu') {
      t.revenus += o.montant
    } else {
      t.depenses += o.montant
      t.parCategorie.set(o.categorieId, (t.parCategorie.get(o.categorieId) ?? 0) + o.montant)
    }
  }
  return t
}

/** Index des catégories par identifiant. */
export const parId = (cats: Categorie[]): Map<number, Categorie> =>
  new Map(cats.map((c) => [c.id!, c]))
