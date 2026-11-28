import Dexie, { type EntityTable } from 'dexie'

export type Sens = 'depense' | 'revenu'

/**
 * Groupe d'une catégorie de dépense. « Maison » regroupe ce qui part toujours
 * (loyer, courses, factures) ; « À part » le reste : achats, sorties, et
 * l'argent mis de côté. Le journal en déduit ce qui reste une fois la maison
 * payée.
 */
export type Groupe = 'maison' | 'apart'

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
  /** Pour une dépense : Maison ou À part. Absent pour un revenu. */
  groupe?: Groupe
  /**
   * Catégorie d'épargne : ses opérations comptent dans l'épargne du mois, et
   * alimentent le pot choisi s'il y en a un.
   */
  epargne?: boolean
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
  /** Pot d'épargne alimenté, pour une opération de mise de côté. */
  potId?: number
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
  /** Pot alimenté chaque mois, pour un virement d'épargne. */
  potId?: number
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

/** Un pot d'épargne : Livret A, Vacances, Urgence… */
export interface Pot {
  id?: number
  nom: string
  teinte: number
  /** Montant visé, en centimes. */
  objectif?: number
  ordre: number
}

/**
 * Ajout ou retrait fait directement sur un pot, hors du journal : solde de
 * départ, intérêts, retrait pour un achat. Les mises de côté saisies dans le
 * journal ne passent pas par ici, elles sont lues sur les opérations.
 */
export interface Mouvement {
  id?: number
  potId: number
  date: string
  /** Centimes, positif pour un ajout, négatif pour un retrait. */
  montant: number
  note?: string
  creeLe: number
}

/**
 * Case libre du journal : un montant noté pour le mois, avec un nom si l'on
 * veut. Elle ne compte dans aucun calcul.
 */
export interface CaseLibre {
  /** Mois concerné, AAAA-MM. */
  mois: string
  libelle?: string
  /** Centimes. */
  montant?: number
}

const db = new Dexie('spendwise') as Dexie & {
  categories: EntityTable<Categorie, 'id'>
  operations: EntityTable<Operation, 'id'>
  recurrences: EntityTable<Recurrence, 'id'>
  pots: EntityTable<Pot, 'id'>
  mouvements: EntityTable<Mouvement, 'id'>
  cases: EntityTable<CaseLibre, 'mois'>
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

/** Groupe proposé pour les catégories de départ, par nom. */
export const MAISON = new Set(['Logement', 'Courses', 'Transport', 'Santé', 'Abonnements'])

/** Catégorie d'épargne, créée avec la base ou à la migration. */
export const MIS_DE_COTE = { nom: 'Épargne', sens: 'depense', teinte: 3, groupe: 'apart', epargne: true } as const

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
].map((c) => (c.sens === 'depense' ? { ...c, groupe: MAISON.has(c.nom) ? 'maison' : 'apart' } : c)) as Omit<
  Categorie,
  'id' | 'ordre'
>[]

db.version(2)
  .stores({
    operations: '++id, date, categorieId, recurrenceId, potId, &[recurrenceId+date], &empreinte',
    pots: '++id, ordre',
    mouvements: '++id, potId, date',
  })
  .upgrade(async (tx) => {
    // Les catégories existantes reçoivent un groupe d'après leur nom ; celles
    // créées à la main partent dans « À part », à reclasser dans Réglages.
    const categories = tx.table<Categorie, number>('categories')
    await categories.toCollection().modify((c) => {
      if (c.sens === 'depense' && !c.groupe) c.groupe = MAISON.has(c.nom) ? 'maison' : 'apart'
    })
    const dernier = await categories.orderBy('ordre').last()
    await categories.add({ ...MIS_DE_COTE, ordre: (dernier?.ordre ?? 0) + 1 })
  })

// La catégorie d'épargne s'appelait « Mis de côté » : on la renomme, sauf si
// l'utilisateur lui a déjà donné un autre nom.
db.version(3)
  .stores({})
  .upgrade(async (tx) => {
    await tx
      .table<Categorie, number>('categories')
      .filter((c) => !!c.epargne && c.nom === 'Mis de côté')
      .modify({ nom: MIS_DE_COTE.nom })
  })

db.version(4).stores({ cases: 'mois' })

// `populate` ne s'exécute qu'à la création de la base : supprimer toutes ses
// catégories ne les fait pas revenir à l'ouverture suivante.
db.on('populate', (tx) => {
  tx.table('categories').bulkAdd(
    [...DEPART.slice(0, 9), MIS_DE_COTE, ...DEPART.slice(9)].map((c, ordre) => ({ ...c, ordre })),
  )
})

export default db
