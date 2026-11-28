import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Sauvegarde from '../composants/Sauvegarde'

export default function Reglages() {
  const [persistant, setPersistant] = useState<boolean | null>(null)
  const [place, setPlace] = useState<string | null>(null)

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
        <span className="vue-date">Spendwise</span>
        <h1 className="vue-titre">Réglages</h1>
      </header>

      <section className="carte lignes">
        <Link to="/reglages/categories" className="ligne">
          <span className="ligne-nom">
            Catégories et budgets
            <span className="ligne-detail">Noms, couleurs, plafonds mensuels</span>
          </span>
          <span className="ligne-kcal">›</span>
        </Link>
        <Link to="/import" className="ligne">
          <span className="ligne-nom">
            Importer un relevé bancaire
            <span className="ligne-detail">Fichier CSV exporté depuis ta banque</span>
          </span>
          <span className="ligne-kcal">›</span>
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
