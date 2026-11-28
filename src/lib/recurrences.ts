import db, { type Operation, type Recurrence } from '../db'
import { bornesMois, cleDuJour, decalerMois, joursDansMois, moisDe } from './dates'

/** Date de l'échéance d'un mois donné, le jour étant ramené à la fin des mois courts. */
export function echeanceDuMois(mois: string, jour: number): string {
  const j = Math.min(jour, joursDansMois(mois))
  return `${mois}-${String(j).padStart(2, '0')}`
}

/**
 * Échéances dues et pas encore générées, de la plus ancienne à la plus récente.
 *
 * Le curseur `genereJusqua` est comparé au mois, pas au jour : passer un
 * abonnement du 31 au 5 ne doit pas faire croire que le 5 de chaque mois
 * passé reste à générer, alors que le 31 l'a déjà été.
 */
export function echeancesDues(r: Recurrence, aujourdhui = cleDuJour()): string[] {
  const dates: string[] = []
  const limite = r.fin && r.fin < aujourdhui ? r.fin : aujourdhui
  for (let mois = moisDe(r.debut); mois <= moisDe(limite); mois = decalerMois(mois, 1)) {
    const date = echeanceDuMois(mois, r.jour)
    if (date < r.debut || date > limite) continue
    if (r.genereJusqua && moisDe(date) <= moisDe(r.genereJusqua)) continue
    dates.push(date)
  }
  return dates
}

/**
 * Échéances des mois strictement antérieurs à `avantMois` : ce qu'il faut
 * ajouter quand on avance la date de début d'un abonnement déjà en cours.
 * Ces mois ne peuvent contenir aucune opération de cet abonnement.
 */
export function echeancesAnterieures(r: Recurrence, avantMois: string): string[] {
  const veille = bornesMois(decalerMois(avantMois, -1))[1]
  return echeancesDues({ ...r, genereJusqua: undefined, fin: r.fin && r.fin < veille ? r.fin : veille })
}

/** Prochaine échéance à venir, pour l'afficher dans la liste des abonnements. */
export function prochaineEcheance(r: Recurrence, aujourdhui = cleDuJour()): string | null {
  // Un abonnement qui démarre plus tard commence à compter de son premier mois.
  const depart = moisDe(r.debut > aujourdhui ? r.debut : aujourdhui)
  for (let mois = depart, n = 0; n < 2; mois = decalerMois(mois, 1), n++) {
    const date = echeanceDuMois(mois, r.jour)
    if (date <= aujourdhui || date < r.debut) continue
    return r.fin && date > r.fin ? null : date
  }
  return null
}

/**
 * Passe en opérations toutes les échéances arrivées depuis la dernière visite.
 *
 * Tout se fait dans une transaction : React (StrictMode) lance l'effet deux
 * fois au démarrage, et deux onglets peuvent être ouverts. IndexedDB exécute
 * l'une après l'autre deux transactions qui écrivent sur les mêmes tables, la
 * seconde voit donc le curseur avancé par la première. L'index unique
 * [recurrenceId+date] reste un garde-fou si une opération existe déjà.
 */

/** Crée les opérations des dates données, sans toucher au curseur. */
export async function genererDates(r: Recurrence, dates: string[]): Promise<void> {
  await db.transaction('rw', db.operations, async () => {
    const existantes = new Set(
      (await db.operations.where('recurrenceId').equals(r.id!).toArray()).map((o) => o.date),
    )
    await db.operations.bulkAdd(
      dates
        .filter((d) => !existantes.has(d))
        .map((date) => ({
          date,
          montant: r.montant,
          sens: r.sens,
          categorieId: r.categorieId,
          potId: r.potId,
          libelle: r.libelle,
          recurrenceId: r.id,
          creeLe: Date.now(),
        })),
    )
  })
}

export async function rattraperEcheances(): Promise<number> {
  return db.transaction('rw', db.recurrences, db.operations, async () => {
    let creees = 0
    for (const r of await db.recurrences.toArray()) {
      const dates = echeancesDues(r)
      if (dates.length === 0) continue

      const existantes = new Set(
        (await db.operations.where('recurrenceId').equals(r.id!).toArray()).map((o) => o.date),
      )
      const nouvelles: Operation[] = dates
        .filter((date) => !existantes.has(date))
        .map((date) => ({
          date,
          montant: r.montant,
          sens: r.sens,
          categorieId: r.categorieId,
          potId: r.potId,
          libelle: r.libelle,
          recurrenceId: r.id,
          creeLe: Date.now(),
        }))

      await db.operations.bulkAdd(nouvelles)
      await db.recurrences.update(r.id!, { genereJusqua: dates[dates.length - 1] })
      creees += nouvelles.length
    }
    return creees
  })
}

/**
 * Échéances d'un mois que les abonnements n'ont pas encore passées en
 * opérations : celles à venir du mois en cours, et toutes celles d'un mois
 * futur. Elles s'affichent comme prévues, sans être enregistrées ; le jour
 * venu, le rattrapage les remplace par de vraies opérations.
 */
export function echeancesPrevues(recurrences: Recurrence[], mois: string): Operation[] {
  const fin = bornesMois(mois)[1]
  return recurrences.flatMap((r) =>
    echeancesDues(r, fin)
      .filter((date) => moisDe(date) === mois)
      .map((date) => ({
        date,
        montant: r.montant,
        sens: r.sens,
        categorieId: r.categorieId,
        potId: r.potId,
        libelle: r.libelle,
        recurrenceId: r.id,
        creeLe: 0,
      })),
  )
}
