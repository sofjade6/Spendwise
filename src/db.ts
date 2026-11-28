import Dexie, { type EntityTable } from 'dexie'

export type Sens = 'depense' | 'revenu'

/**
 * Une catégorie de dépense ou de revenu.
 *
 * La teinte est un rang dans la palette (1 à 8), pas une couleur en dur : la
 * palette a deux jeux de valeurs, clair et sombre, et c'est la feuille de
 * style qui choisit le bon.
 */
export interface Categorie {
  id?: number
  nom: string
  sens: Sens
  teinte: number
  /** Plafond mensuel en centimes. Absent : pas de budget suivi. */
  budget?: number
  ordre: number
  /** Une catégorie archivée disparaît des choix mais reste sur ses opérations. */
  archivee?: boolean
}

/**
 * Une opération : dépense ou revenu.
 *
 * Les montants sont des centimes entiers, toujours positifs, le sens portant
 * le signe. Des euros en virgule flottante finiraient par afficher
 * 0,30000000000000004 € au bas d'un total.
 */
export interface Operation {
  id?: number
  /** Jour local au format AAAA-MM-JJ. */
  date: string
  montant: number
  sens: Sens
  categorieId: number
  libelle: string
  note?: string
  /** Abonnement qui a généré l'opération, le cas échéant. */
  recurrenceId?: number
  /** Empreinte de la ligne de relevé importée, pour ne jamais l'importer deux fois. */
  empreinte?: string
  creeLe: number
}

/** Une opération qui revient chaque mois : loyer, abonnement, salaire. */
export interface Recurrence {
  id?: number
  libelle: string
  montant: number
  sens: Sens
  categorieId: number
  /**
   * Jour du mois, de 1 à 31. Un 31 tombe le dernier jour des mois plus courts
   * plutôt que de sauter février.
   */
  jour: number
  /** Premier mois concerné, AAAA-MM-JJ. Rien n'est généré avant. */
  debut: string
  /** Dernier jour inclus, quand l'abonnement est résilié. */
  fin?: string
  /**
   * Dernière échéance déjà passée en opération. On avance ce curseur plutôt
   * que de chercher les échéances sans opération : sinon, supprimer le
   * prélèvement d'un mois sauté le ferait réapparaître à l'ouverture suivante.
   */
  genereJusqua?: string
}

const db = new Dexie('spendwise') as Dexie & {
  categories: EntityTable<Categorie, 'id'>
  operations: EntityTable<Operation, 'id'>
  recurrences: EntityTable<Recurrence, 'id'>
}

db.version(1).stores({
  categories: '++id, sens, ordre',
  // L'index unique [recurrenceId+date] garantit qu'un abonnement ne produit
  // qu'une opération par échéance, même si deux onglets rattrapent les
  // échéances en même temps. Les opérations saisies à la main n'ont pas de
  // recurrenceId : IndexedDB ne les inscrit pas dans cet index.
  operations: '++id, date, categorieId, recurrenceId, &[recurrenceId+date], &empreinte',
  recurrences: '++id',
})

/** Catégories créées à la première ouverture. Modifiables ensuite dans Réglages. */
const DEPART: Omit<Categorie, 'id' | 'ordre'>[] = [
  { nom: 'Logement', sens: 'depense', teinte: 1 },
  { nom: 'Courses', sens: 'depense', teinte: 2 },
  { nom: 'Transport', sens: 'depense', teinte: 3 },
  { nom: 'Restaurants', sens: 'depense', teinte: 4 },
  { nom: 'Loisirs', sens: 'depense', teinte: 5 },
  { nom: 'Santé', sens: 'depense', teinte: 6 },
  { nom: 'Abonnements', sens: 'depense', teinte: 7 },
  { nom: 'Shopping', sens: 'depense', teinte: 8 },
  { nom: 'Divers', sens: 'depense', teinte: 0 },
  { nom: 'Salaire', sens: 'revenu', teinte: 6 },
  { nom: 'Autres revenus', sens: 'revenu', teinte: 1 },
]

// `populate` ne s'exécute qu'à la création de la base : supprimer toutes ses
// catégories ne les fait pas revenir à l'ouverture suivante.
db.on('populate', (tx) => {
  tx.table('categories').bulkAdd(DEPART.map((c, ordre) => ({ ...c, ordre })))
})

export default db
