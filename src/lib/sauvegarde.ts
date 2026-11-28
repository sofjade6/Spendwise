import db, { MAISON, MIS_DE_COTE, type CaseLibre, type Categorie, type Mouvement, type Operation, type Pot, type Recurrence } from '../db'

/** Version du format d'export, pour pouvoir migrer un jour sans casser l'ancien. */
export const FORMAT = 2

export interface Sauvegarde {
  format: number
  application: 'spendwise'
  exporteLe: string
  categories: Categorie[]
  operations: Operation[]
  recurrences: Recurrence[]
  /** Absents des sauvegardes au format 1, antérieures à l'épargne. */
  pots: Pot[]
  mouvements: Mouvement[]
  /** Absentes des sauvegardes antérieures à la case libre du journal. */
  cases?: CaseLibre[]
}

export async function construireSauvegarde(): Promise<Sauvegarde> {
  const [categories, operations, recurrences, pots, mouvements, cases] = await Promise.all([
    db.categories.toArray(),
    db.operations.toArray(),
    db.recurrences.toArray(),
    db.pots.toArray(),
    db.mouvements.toArray(),
    db.cases.toArray(),
  ])
  return {
    format: FORMAT,
    application: 'spendwise',
    exporteLe: new Date().toISOString(),
    categories,
    operations,
    recurrences,
    pots,
    mouvements,
    cases,
  }
}

export function nomFichier(date = new Date()): string {
  const mois = String(date.getMonth() + 1).padStart(2, '0')
  const jour = String(date.getDate()).padStart(2, '0')
  return `spendwise-${date.getFullYear()}-${mois}-${jour}.json`
}

export class SauvegardeInvalide extends Error {}

/** Contrôle la forme du fichier avant d'accepter d'écraser quoi que ce soit. */
export function analyser(texte: string): Sauvegarde {
  let brut: unknown
  try {
    brut = JSON.parse(texte)
  } catch {
    throw new SauvegardeInvalide('Ce fichier n’est pas du JSON.')
  }

  const s = brut as Partial<Sauvegarde>
  if (s?.application !== 'spendwise') {
    throw new SauvegardeInvalide('Ce fichier ne vient pas de Spendwise.')
  }
  if (typeof s.format !== 'number' || s.format > FORMAT) {
    throw new SauvegardeInvalide(
      'Sauvegarde créée par une version plus récente de l’app. Mets l’app à jour avant de la restaurer.',
    )
  }
  for (const cle of ['categories', 'operations', 'recurrences'] as const) {
    if (!Array.isArray(s[cle])) {
      throw new SauvegardeInvalide(`Sauvegarde incomplète : « ${cle} » manque.`)
    }
  }
  return migrer(s as Sauvegarde)
}

/**
 * Met une sauvegarde au format 1 au niveau de la base actuelle, comme la
 * migration de Dexie l'a fait pour les données de l'appareil : groupe des
 * catégories, catégorie d'épargne, pots vides. L'ancien nom « Mis de côté »
 * devient « Épargne » quel que soit le format, comme sur l'appareil.
 */
function migrer(s: Sauvegarde): Sauvegarde {
  const renommer = (c: Categorie) => (c.epargne && c.nom === 'Mis de côté' ? { ...c, nom: MIS_DE_COTE.nom } : c)
  if (s.format >= 2) return { ...s, categories: s.categories.map(renommer) }
  const categories = s.categories.map((c) =>
    c.sens === 'depense' && !c.groupe ? { ...c, groupe: MAISON.has(c.nom) ? ('maison' as const) : ('apart' as const) } : c,
  )
  if (!categories.some((c) => c.epargne)) {
    const id = Math.max(0, ...categories.map((c) => c.id ?? 0)) + 1
    const ordre = Math.max(0, ...categories.map((c) => c.ordre)) + 1
    categories.push({ ...MIS_DE_COTE, id, ordre })
  }
  return { ...s, categories, pots: s.pots ?? [], mouvements: s.mouvements ?? [] }
}

/**
 * Remplace le contenu de l'appareil par celui de la sauvegarde.
 *
 * Le remplacement est total et se fait dans une seule transaction : une
 * restauration interrompue à mi-chemin laisserait des opérations pointant
 * vers des catégories disparues.
 */
export async function restaurer(s: Sauvegarde): Promise<void> {
  const tables = [db.categories, db.operations, db.recurrences, db.pots, db.mouvements, db.cases]
  await db.transaction('rw', tables, async () => {
    await Promise.all(tables.map((t) => t.clear()))
    await db.categories.bulkPut(s.categories)
    await db.operations.bulkPut(s.operations)
    await db.recurrences.bulkPut(s.recurrences)
    await db.pots.bulkPut(s.pots)
    await db.mouvements.bulkPut(s.mouvements)
    await db.cases.bulkPut(s.cases ?? [])
  })
}

/**
 * Remet le fichier à l'utilisateur.
 *
 * Sur iPhone, le partage natif est préférable au téléchargement : il ouvre la
 * feuille de partage, d'où le fichier part vers Fichiers, iCloud Drive ou un
 * message. Le lien de téléchargement sert de repli ailleurs.
 */
export async function livrer(sauvegarde: Sauvegarde): Promise<'partage' | 'telechargement'> {
  const contenu = JSON.stringify(sauvegarde, null, 2)
  const nom = nomFichier()
  const fichier = new File([contenu], nom, { type: 'application/json' })

  if (navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier], title: 'Sauvegarde Spendwise' })
      return 'partage'
    } catch (erreur) {
      // Un partage annulé n'est pas une panne.
      if (erreur instanceof DOMException && erreur.name === 'AbortError') return 'partage'
    }
  }

  const url = URL.createObjectURL(new Blob([contenu], { type: 'application/json' }))
  const lien = document.createElement('a')
  lien.href = url
  lien.download = nom
  lien.click()
  URL.revokeObjectURL(url)
  return 'telechargement'
}
