import db, { type Categorie, type Operation, type Recurrence } from '../db'

/** Version du format d'export, pour pouvoir migrer un jour sans casser l'ancien. */
export const FORMAT = 1

export interface Sauvegarde {
  format: number
  application: 'spendwise'
  exporteLe: string
  categories: Categorie[]
  operations: Operation[]
  recurrences: Recurrence[]
}

export async function construireSauvegarde(): Promise<Sauvegarde> {
  const [categories, operations, recurrences] = await Promise.all([
    db.categories.toArray(),
    db.operations.toArray(),
    db.recurrences.toArray(),
  ])
  return {
    format: FORMAT,
    application: 'spendwise',
    exporteLe: new Date().toISOString(),
    categories,
    operations,
    recurrences,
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
  return s as Sauvegarde
}

/**
 * Remplace le contenu de l'appareil par celui de la sauvegarde.
 *
 * Le remplacement est total et se fait dans une seule transaction : une
 * restauration interrompue à mi-chemin laisserait des opérations pointant
 * vers des catégories disparues.
 */
export async function restaurer(s: Sauvegarde): Promise<void> {
  await db.transaction('rw', db.categories, db.operations, db.recurrences, async () => {
    await Promise.all([db.categories.clear(), db.operations.clear(), db.recurrences.clear()])
    await db.categories.bulkPut(s.categories)
    await db.operations.bulkPut(s.operations)
    await db.recurrences.bulkPut(s.recurrences)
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
