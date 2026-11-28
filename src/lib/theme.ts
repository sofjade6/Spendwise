export type Theme = 'auto' | 'light' | 'dark'

const CLE = 'spendwise.theme'

/** Couleur de la barre d'état, alignée sur le fond de chaque thème. */
const FONDS = { light: '#f2f3f8', dark: '#0b0d17' }

/**
 * Thème choisi sur cet appareil. Une préférence d'affichage, pas une donnée :
 * le localStorage suffit, et une lecture impossible (navigation privée)
 * retombe simplement sur le thème du système.
 */
export function lireTheme(): Theme {
  try {
    const t = localStorage.getItem(CLE)
    return t === 'light' || t === 'dark' ? t : 'auto'
  } catch {
    return 'auto'
  }
}

export function choisirTheme(theme: Theme): void {
  try {
    if (theme === 'auto') localStorage.removeItem(CLE)
    else localStorage.setItem(CLE, theme)
  } catch {
    /* le choix vaut alors pour cette session seulement */
  }
  appliquerTheme(theme)
}

/**
 * Pose le thème sur <html> et recolore la barre d'état. Les deux balises
 * theme-color de index.html portent une requête média : en thème forcé, les
 * deux prennent la couleur choisie, sinon chacune retrouve celle de son mode.
 */
export function appliquerTheme(theme: Theme): void {
  const racine = document.documentElement
  if (theme === 'auto') racine.removeAttribute('data-theme')
  else racine.setAttribute('data-theme', theme)

  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    const mode = meta.media.includes('dark') ? 'dark' : 'light'
    meta.content = FONDS[theme === 'auto' ? mode : theme]
  })
}
