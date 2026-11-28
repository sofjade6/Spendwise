import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Sauvegarde from '../composants/Sauvegarde'
import { choisirTheme, lireTheme, type Theme } from '../lib/theme'

const THEMES: { valeur: Theme; nom: string }[] = [
  { valeur: 'auto', nom: 'Auto' },
  { valeur: 'light', nom: 'Clair' },
  { valeur: 'dark', nom: 'Sombre' },
]

export default function Reglages() {
  const [persistant, setPersistant] = useState<boolean | null>(null)
  const [place, setPlace] = useState<string | null>(null)
  const [theme, setTheme] = useState(lireTheme)

  function changerTheme(t: Theme) {
    choisirTheme(t)
    setTheme(t)
  }

  useEffect(() => {
    if (!navigator.storage?.estimate) return
    navigator.storage.persisted?.().then(setPersistant)
    navigator.storage.estimate().then(({ usage }) => {
      if (usage != null) setPlace(`${(usage / 1024).toFixed(0)} Ko`)
    })
  }, [])

  async function demanderPersistance() {
    setPersistant((await navigator.storage?.persist?.()) ?? false)
  }

  return (
    <main className="vue">
      <header className="vue-entete">
        <span className="vue-surtitre">Spendwise</span>
        <h1 className="vue-titre">Réglages</h1>
      </header>

      <section className="carte">
        <h2 className="carte-titre">Apparence</h2>
        <div className="segments segments-3" role="radiogroup" aria-label="Thème">
          {THEMES.map(({ valeur, nom }) => (
            <button
              key={valeur}
              type="button"
              role="radio"
              className="segment"
              aria-checked={theme === valeur}
              onClick={() => changerTheme(valeur)}
            >
              {nom}
            </button>
          ))}
        </div>
        <p className="note">Auto suit le réglage clair ou sombre du téléphone.</p>
      </section>

      <section className="carte lignes">
        <Link to="/reglages/categories" className="ligne">
          <span className="ligne-nom">
            Catégories et budgets
            <span className="ligne-detail">Noms, couleurs, plafonds mensuels</span>
          </span>
          <span className="ligne-montant">›</span>
        </Link>
        <Link to="/import" className="ligne">
          <span className="ligne-nom">
            Importer un relevé bancaire
            <span className="ligne-detail">Fichier CSV exporté depuis ta banque</span>
          </span>
          <span className="ligne-montant">›</span>
        </Link>
      </section>

      <Sauvegarde />

      <section className="carte">
        <h2 className="carte-titre">Données locales</h2>
        <dl>
          <div className="etat"><dt>Espace utilisé</dt><dd>{place ?? '—'}</dd></div>
          <div className="etat">
            <dt>Stockage persistant</dt>
            <dd>{persistant === null ? '—' : persistant ? 'oui' : 'non'}</dd>
          </div>
          <div className="etat"><dt>Version de l’app</dt><dd>{__BUILD__}</dd></div>
        </dl>
        {persistant === false && (
          <button className="bouton discret" onClick={demanderPersistance}>
            Demander le stockage persistant
          </button>
        )}
        <p className="note">
          Sans stockage persistant, le navigateur peut effacer les données d’un site peu visité
          quand l’appareil manque de place. Ajouter l’app à l’écran d’accueil l’en protège aussi.
        </p>
      </section>
    </main>
  )
}
