import { lireMontant } from './argent'

/**
 * Lecture des relevés bancaires au format CSV.
 *
 * Les exports des banques françaises ont leurs habitudes, qui sont toutes
 * prises en charge ici : séparateur « ; », virgule décimale, dates en
 * JJ/MM/AAAA, encodage Windows-1252, lignes d'en-tête avant le tableau, et
 * souvent deux colonnes Débit et Crédit au lieu d'un montant signé.
 */

/** Décode le fichier : UTF-8 s'il est valide, Windows-1252 sinon. */
export function decoder(octets: ArrayBuffer): string {
  let texte: string
  try {
    texte = new TextDecoder('utf-8', { fatal: true }).decode(octets)
  } catch {
    // Un « é » en Windows-1252 est un octet invalide en UTF-8 : c'est ce qui
    // fait échouer le décodage strict et nous amène ici.
    texte = new TextDecoder('windows-1252').decode(octets)
  }
  return texte.replace(/^﻿/, '')
}

/** Découpe un CSV en lignes de cellules, guillemets et retours à la ligne inclus. */
export function decouper(texte: string, separateur: string): string[][] {
  const lignes: string[][] = []
  let ligne: string[] = []
  let cellule = ''
  let entreGuillemets = false

  for (let i = 0; i < texte.length; i++) {
    const c = texte[i]
    if (entreGuillemets) {
      if (c === '"' && texte[i + 1] === '"') {
        cellule += '"'
        i++
      } else if (c === '"') {
        entreGuillemets = false
      } else {
        cellule += c
      }
    } else if (c === '"') {
      entreGuillemets = true
    } else if (c === separateur) {
      ligne.push(cellule)
      cellule = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texte[i + 1] === '\n') i++
      ligne.push(cellule)
      lignes.push(ligne)
      ligne = []
      cellule = ''
    } else {
      cellule += c
    }
  }
  if (cellule || ligne.length) {
    ligne.push(cellule)
    lignes.push(ligne)
  }
  return lignes
    .map((l) => l.map((c) => c.trim()))
    .filter((l) => l.some((c) => c !== ''))
}

/** Le séparateur qui donne le plus de lignes au même nombre de colonnes. */
export function deviserSeparateur(texte: string): string {
  const echantillon = texte.split(/\r?\n/).filter(Boolean).slice(0, 40).join('\n')
  let meilleur = ';'
  let score = -1
  for (const sep of [';', ',', '\t', '|']) {
    const largeurs = decouper(echantillon, sep).map((l) => l.length).filter((n) => n > 1)
    if (largeurs.length === 0) continue
    const mode = valeurLaPlusFrequente(largeurs)
    const s = largeurs.filter((n) => n === mode).length * Math.min(mode, 6)
    if (s > score) {
      score = s
      meilleur = sep
    }
  }
  return meilleur
}

function valeurLaPlusFrequente(valeurs: number[]): number {
  const comptes = new Map<number, number>()
  for (const v of valeurs) comptes.set(v, (comptes.get(v) ?? 0) + 1)
  return [...comptes].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]
}

/** Lit une date de relevé en clé AAAA-MM-JJ, ou null. */
export function lireDate(texte: string): string | null {
  const t = texte.trim()
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t)
  if (m) return composer(+m[1], +m[2], +m[3])
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t)
  if (m) {
    const annee = m[3].length === 2 ? 2000 + +m[3] : +m[3]
    return composer(annee, +m[2], +m[1])
  }
  return null
}

function composer(a: number, m: number, j: number): string | null {
  if (m < 1 || m > 12 || j < 1 || j > 31) return null
  const d = new Date(a, m - 1, j)
  if (d.getMonth() !== m - 1) return null // 31/02 et consorts
  return `${a}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`
}

export interface Tableau {
  entetes: string[]
  lignes: string[][]
}

/**
 * Isole le tableau des opérations.
 *
 * Beaucoup de banques font précéder le tableau de lignes d'information
 * (numéro de compte, solde, période). On retient le nombre de colonnes le
 * plus fréquent, et l'en-tête est la première ligne de cette largeur — sauf
 * si elle contient déjà une date, auquel cas le fichier n'a pas d'en-tête.
 */
export function extraireTableau(texte: string): Tableau {
  const brutes = decouper(texte, deviserSeparateur(texte))
  if (brutes.length === 0) return { entetes: [], lignes: [] }

  const largeur = valeurLaPlusFrequente(brutes.map((l) => l.length))
  const debut = brutes.findIndex((l) => l.length === largeur)
  const premiere = brutes[debut]
  const sansEntete = premiere.some((c) => lireDate(c) !== null)

  const entetes = sansEntete
    ? premiere.map((_, i) => `Colonne ${i + 1}`)
    : premiere.map((c, i) => c || `Colonne ${i + 1}`)
  const lignes = brutes
    .slice(sansEntete ? debut : debut + 1)
    // Les lignes plus courtes sont des totaux ou des pieds de page.
    .filter((l) => l.length >= largeur - 1)
    .map((l) => Array.from({ length: largeur }, (_, i) => l[i] ?? ''))

  return { entetes, lignes }
}

export interface Correspondance {
  date: number
  libelle: number
  /** Une colonne de montant signé, ou deux colonnes Débit / Crédit. */
  montant: number
  debit: number
  credit: number
}

const AUCUNE = -1

/** Devine le rôle de chaque colonne d'après les en-têtes, puis d'après le contenu. */
export function devinerColonnes({ entetes, lignes }: Tableau): Correspondance {
  const normal = entetes.map(normaliser)
  const chercher = (motif: RegExp) => normal.findIndex((e) => motif.test(e))
  const proportion = (i: number, test: (c: string) => boolean) =>
    lignes.length ? lignes.filter((l) => test(l[i])).length / lignes.length : 0

  let date = chercher(/^date( (op|operation|comptable))?/)
  if (date < 0) date = chercher(/date/)
  if (date < 0) date = entetes.findIndex((_, i) => proportion(i, (c) => lireDate(c) !== null) > 0.8)

  let debit = chercher(/debit/)
  let credit = chercher(/credit/)
  if (debit < 0 || credit < 0 || debit === credit) debit = credit = AUCUNE

  let montant = chercher(/montant|amount|somme|valeur/)
  if (montant < 0 && debit < 0) {
    montant = entetes.findIndex(
      (_, i) => i !== date && proportion(i, (c) => lireMontant(c) !== null) > 0.8,
    )
  }

  let libelle = chercher(/libelle|description|label|intitule|operation|detail|nature/)
  if (libelle < 0 || libelle === date) {
    // À défaut, la colonne au texte moyen le plus long.
    let longueur = 0
    entetes.forEach((_, i) => {
      if ([date, montant, debit, credit].includes(i)) return
      const moyenne = lignes.reduce((s, l) => s + l[i].length, 0) / Math.max(lignes.length, 1)
      if (moyenne > longueur) {
        longueur = moyenne
        libelle = i
      }
    })
  }

  return { date, libelle, montant: debit >= 0 ? AUCUNE : montant, debit, credit }
}

export const normaliser = (t: string): string =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

export interface LigneLue {
  date: string
  libelle: string
  /** Centimes, positifs. */
  montant: number
  sens: 'depense' | 'revenu'
  empreinte: string
}

export interface Lecture {
  valides: LigneLue[]
  /** Lignes illisibles, avec leur numéro dans le tableau (à partir de 1). */
  rejetees: { numero: number; raison: string }[]
}

/**
 * Convertit le tableau en opérations.
 *
 * L'empreinte identifie une ligne de relevé : date, montant signé, libellé
 * normalisé, et rang parmi les lignes identiques du fichier. Le rang est ce
 * qui distingue deux cafés à 2,50 € le même jour, tout en reconnaissant les
 * deux quand on réimporte un relevé qui chevauche le précédent.
 */
export function lire({ lignes }: Tableau, c: Correspondance): Lecture {
  const valides: LigneLue[] = []
  const rejetees: Lecture['rejetees'] = []
  const vus = new Map<string, number>()

  lignes.forEach((l, i) => {
    const numero = i + 1
    const date = lireDate(l[c.date] ?? '')
    if (!date) return rejetees.push({ numero, raison: `date illisible « ${l[c.date] ?? ''} »` })

    let signe: number | null
    if (c.debit >= 0) {
      const d = lireMontant(l[c.debit] ?? '')
      const r = lireMontant(l[c.credit] ?? '')
      // Selon les banques, le débit est écrit positif ou négatif.
      signe = d ? -Math.abs(d) : r ? Math.abs(r) : null
    } else {
      signe = lireMontant(l[c.montant] ?? '')
    }
    if (!signe) return rejetees.push({ numero, raison: 'montant vide ou illisible' })

    const libelle = (l[c.libelle] ?? '').replace(/\s+/g, ' ').trim() || 'Sans libellé'
    const cle = `${date}|${signe}|${normaliser(libelle)}`
    const rang = (vus.get(cle) ?? 0) + 1
    vus.set(cle, rang)

    valides.push({
      date,
      libelle,
      montant: Math.abs(signe),
      sens: signe < 0 ? 'depense' : 'revenu',
      empreinte: `${cle}|${rang}`,
    })
  })

  return { valides, rejetees }
}
