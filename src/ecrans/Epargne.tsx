import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import Avatar from '../composants/Avatar'
import { euros } from '../lib/argent'
import { lireEpargne } from '../lib/epargne'
import EpargneDuMois from '../composants/EpargneDuMois'
import { useMois } from '../composants/NavMois'

export default function Epargne() {
  const epargne = useLiveQuery(lireEpargne)
  const mois = useMois()
  if (!epargne) return <main className="vue" />

  const { pots: etats, sansPot } = epargne
  const total = etats.reduce((s, e) => s + e.solde, 0) + sansPot.solde
  const prevu = etats.reduce((s, e) => s + e.prevu, 0) + sansPot.prevu

  return (
    <main className="vue">
      <header className="vue-entete">
        <h1 className="vue-titre">Épargne</h1>
        <p className="vue-surtitre">Ce que nous avons de côté</p>
      </header>

      <section className="carte chiffre carte-nuit" aria-label="Total de côté">
        <span className="carte-titre">Total de côté</span>
        <div className="chiffre-ligne">
          <span className="chiffre-valeur">{euros(total)}</span>
        </div>
        {prevu !== 0 && (
          <p className="chiffre-appui">
            {prevu > 0 ? '+' : '−'}
            {euros(Math.abs(prevu))} prévus à venir
          </p>
        )}
      </section>

      <EpargneDuMois mois={mois} />

      <h2 className="carte-titre titre-section">Pots</h2>

      {(sansPot.solde !== 0 || sansPot.prevu !== 0) && (
        <section className="carte pot">
          <div className="pot-tete">
            <Avatar nom="É" teinte={0} />
            <span className="ligne-nom">
              Sans pot
              <span className="ligne-detail">
                Épargne du journal rangée nulle part
                {sansPot.prevu !== 0 && ` · ${sansPot.prevu > 0 ? '+' : '−'}${euros(Math.abs(sansPot.prevu))} prévus`}
              </span>
            </span>
            <span className="pot-solde">{euros(sansPot.solde)}</span>
          </div>
        </section>
      )}

      {etats.length === 0 ? (
        <p className="vide">
          Crée un pot par usage (Livret A, Vacances, Urgence…) avec ce qu’il contient déjà. Ensuite,
          une dépense de la catégorie <b>Épargne</b> dans le journal l’alimente toute seule.
        </p>
      ) : (
        <section className="pots">
          {etats.map(({ pot, solde, prevu }) => {
            const part = pot.objectif ? Math.min(solde / pot.objectif, 1) : null
            return (
              <Link key={pot.id} to={`/epargne/${pot.id}`} className="carte pot">
                <div className="pot-tete">
                  <Avatar nom={pot.nom} teinte={pot.teinte} />
                  <span className="ligne-nom">
                    {pot.nom}
                    {prevu !== 0 && (
                      <span className="ligne-detail">
                        {prevu > 0 ? '+' : '−'}
                        {euros(Math.abs(prevu))} prévus
                      </span>
                    )}
                  </span>
                  <span className="pot-solde">{euros(solde)}</span>
                </div>
                {part !== null && (
                  <div className="pot-objectif">
                    <div
                      className="jauge-piste"
                      role="meter"
                      aria-valuemin={0}
                      aria-valuemax={pot.objectif}
                      aria-valuenow={Math.max(0, Math.min(solde, pot.objectif!))}
                      aria-label={`${pot.nom} : ${euros(solde)} sur ${euros(pot.objectif!)}`}
                    >
                      <div
                        className="jauge-remplissage"
                        style={{ width: `${Math.max(part, 0) * 100}%`, '--teinte': `var(--t${pot.teinte})` } as React.CSSProperties}
                      />
                    </div>
                    <span className="jauge-pied">
                      {solde >= pot.objectif!
                        ? 'Objectif atteint'
                        : `${Math.round(Math.max(part, 0) * 100)} % de ${euros(pot.objectif!)}`}
                    </span>
                  </div>
                )}
              </Link>
            )
          })}
        </section>
      )}

      <div className="actions">
        <Link className="bouton" to="/epargne/nouveau">+ Nouveau pot</Link>
      </div>
    </main>
  )
}
