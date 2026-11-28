import { useEffect } from 'react'
import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import Journal from './ecrans/Journal'
import Operation from './ecrans/Operation'
import Budgets from './ecrans/Budgets'
import Stats from './ecrans/Stats'
import Abonnements from './ecrans/Abonnements'
import Abonnement from './ecrans/Abonnement'
import Reglages from './ecrans/Reglages'
import Categories from './ecrans/Categories'
import CategorieEcran from './ecrans/Categorie'
import Import from './ecrans/Import'
import Copier from './ecrans/Copier'
import Epargne from './ecrans/Epargne'
import Pot from './ecrans/Pot'
import PotForm from './ecrans/PotForm'
import { rattraperEcheances } from './lib/recurrences'

const ONGLETS = [
  {
    chemin: '/',
    nom: 'Journal',
    icone: (
      <>
        <path d="M4 6.5h16" />
        <path d="M4 12h16" />
        <path d="M4 17.5h10" />
      </>
    ),
  },
  {
    chemin: '/budgets',
    nom: 'Budgets',
    icone: (
      <>
        <path d="M4 8h16M4 16h16" />
        <path d="M4 8h10M4 16h6" strokeWidth="3.2" />
      </>
    ),
  },
  {
    chemin: '/epargne',
    nom: 'Épargne',
    icone: (
      // Tirelire stylisée : un pot et sa fente.
      <>
        <path d="M5 11.5a7 6 0 0 1 14 0v3.5a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z" />
        <path d="M10 8.5h4" />
        <path d="M9 18v2M15 18v2" />
      </>
    ),
  },
  {
    chemin: '/stats',
    nom: 'Stats',
    icone: <path d="M4 20V13M9.3 20V8M14.7 20v-5M20 20V5" />,
  },
  {
    chemin: '/abonnements',
    nom: 'Abos',
    icone: (
      <>
        <path d="M19 12a7 7 0 1 1-2.05-4.95" />
        <path d="M19.5 4.5v3.5H16" />
      </>
    ),
  },
  {
    chemin: '/reglages',
    nom: 'Réglages',
    icone: (
      <>
        <path d="M4 8.5h8M17 8.5h3M4 15.5h3M12 15.5h8" />
        <circle cx="14.5" cy="8.5" r="2.2" />
        <circle cx="9.5" cy="15.5" r="2.2" />
      </>
    ),
  },
]

/**
 * Passe en opérations les échéances d'abonnements arrivées depuis la dernière
 * ouverture, puis recommence quand l'app revient au premier plan : une PWA
 * peut rester des jours en arrière-plan sans être rechargée.
 */
function Echeances() {
  useEffect(() => {
    const rattraper = () => {
      if (document.visibilityState === 'visible') void rattraperEcheances()
    }
    rattraper()
    document.addEventListener('visibilitychange', rattraper)
    return () => document.removeEventListener('visibilitychange', rattraper)
  }, [])
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="app">
        <Echeances />
        <Routes>
          <Route path="/" element={<Journal />} />
          <Route path="/operation/nouvelle" element={<Operation />} />
          <Route path="/operation/:id" element={<Operation />} />
          <Route path="/budgets" element={<Budgets />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/abonnements" element={<Abonnements />} />
          <Route path="/abonnements/nouveau" element={<Abonnement />} />
          <Route path="/abonnements/:id" element={<Abonnement />} />
          <Route path="/reglages" element={<Reglages />} />
          <Route path="/reglages/categories" element={<Categories />} />
          <Route path="/reglages/categories/nouvelle" element={<CategorieEcran />} />
          <Route path="/reglages/categories/:id" element={<CategorieEcran />} />
          <Route path="/import" element={<Import />} />
          <Route path="/copier" element={<Copier />} />
          <Route path="/epargne" element={<Epargne />} />
          <Route path="/epargne/nouveau" element={<PotForm />} />
          <Route path="/epargne/:id" element={<Pot />} />
          <Route path="/epargne/:id/modifier" element={<PotForm />} />
          {/* Une URL inconnue ramène à l'accueil plutôt qu'à un écran blanc. */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>

        <nav className="onglets" aria-label="Navigation principale">
          {ONGLETS.map(({ chemin, nom, icone }) => (
            <NavLink key={chemin} to={chemin} end={chemin === '/'} className="onglet">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {icone}
              </svg>
              {nom}
            </NavLink>
          ))}
        </nav>
      </div>
    </BrowserRouter>
  )
}
