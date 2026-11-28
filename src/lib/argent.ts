const FORMAT = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
const FORMAT_ROND = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
})

/** 123456 → « 1 234,56 € ». */
export const euros = (centimes: number): string => FORMAT.format(centimes / 100)

/** Sans les centimes, pour les axes et les gros chiffres. */
export const eurosRonds = (centimes: number): string => FORMAT_ROND.format(Math.round(centimes / 100))

/** Montant signé : « −12,50 € » ou « +1 800,00 € ». */
export function eurosSignes(centimes: number, sens: 'depense' | 'revenu'): string {
  return (sens === 'depense' ? '−' : '+') + euros(centimes)
}

/**
 * Lit un montant saisi ou importé, en centimes.
 *
 * Accepte la virgule comme le point, les espaces (y compris insécables) de
 * séparation des milliers, et le symbole €. Quand virgule et point sont
 * tous deux présents, le dernier est le séparateur décimal :
 * « 1.234,56 » et « 1,234.56 » valent tous deux 1 234,56.
 * Renvoie null pour une saisie illisible, plutôt que 0 qui passerait inaperçu.
 */
export function lireMontant(texte: string): number | null {
  let t = texte.replace(/[\s  €]/g, '').replace(/^\+/, '')
  if (!t) return null
  const negatif = /^[-−]/.test(t)
  t = t.replace(/^[-−]/, '')

  const virgule = t.lastIndexOf(',')
  const point = t.lastIndexOf('.')
  if (virgule >= 0 && point >= 0) {
    const decimal = virgule > point ? ',' : '.'
    const milliers = decimal === ',' ? '.' : ','
    t = t.split(milliers).join('').replace(decimal, '.')
  } else if (virgule >= 0) {
    t = t.replace(',', '.')
  }

  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  const centimes = Math.round(Number(t) * 100)
  return negatif ? -centimes : centimes
}

/** Centimes → texte d'un champ de saisie (« 12,5 » → « 12,50 »). */
export const versSaisie = (centimes: number): string => (centimes / 100).toFixed(2).replace('.', ',')
