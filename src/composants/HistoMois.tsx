import { eurosRonds } from '../lib/argent'
import { nomMois } from '../lib/dates'

// Abréviations faites main : celles d'Intl donnent « juin » et « juil. »,
// qui une fois coupés à trois lettres deviennent tous deux « jui ».
const ABREGES = ['jan', 'fév', 'mar', 'avr', 'mai', 'juin', 'juil', 'aoû', 'sep', 'oct', 'nov', 'déc']

export interface PointMois {
  mois: string
  depenses: number
  revenus: number
}

interface Props {
  points: PointMois[]
  choisi: string
  onChoisir: (mois: string) => void
}

const L = 340
const H = 180
const MARGE = { haut: 10, bas: 22, gauche: 2, droite: 44 }
const BARRE = 9
const ECART = 2

/** Plafond d'axe « rond » : 1, 2 ou 5 fois une puissance de dix. */
function plafondRond(max: number): number {
  if (max <= 0) return 10_000 // 100 € : un axe vide garde une échelle lisible
  const p = 10 ** Math.floor(Math.log10(max))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= max) return m * p
  return 10 * p
}

/** Colonne à coins hauts arrondis de 4 px, carrée sur la ligne de base. */
function colonne(x: number, y: number, l: number, sol: number): string {
  const h = sol - y
  if (h <= 0) return ''
  const r = Math.min(4, h, l / 2)
  return `M${x} ${sol}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + l - r}Q${x + l} ${y} ${x + l} ${y + r}V${sol}Z`
}

/**
 * Dépenses et revenus mois par mois, en colonnes groupées.
 *
 * Toucher un mois le sélectionne : la répartition affichée en dessous suit ce
 * mois-là. Les valeurs exactes restent lisibles sans survol, dans la lecture
 * au-dessus du graphique et dans le tableau.
 */
export default function HistoMois({ points, choisi, onChoisir }: Props) {
  const max = plafondRond(Math.max(...points.flatMap((p) => [p.depenses, p.revenus])))
  const sol = H - MARGE.bas
  const largeurUtile = L - MARGE.gauche - MARGE.droite
  const pas = largeurUtile / points.length
  const y = (v: number) => MARGE.haut + (1 - v / max) * (sol - MARGE.haut)
  const graduations = [0, max / 2, max]

  return (
    <figure className="histo">
      <ul className="legende" aria-hidden="true">
        <li><span className="legende-cle" style={{ background: 'var(--t2)' }} />Dépenses</li>
        <li><span className="legende-cle" style={{ background: 'var(--t1)' }} />Revenus</li>
      </ul>
      <svg viewBox={`0 0 ${L} ${H}`} role="group" aria-label="Dépenses et revenus par mois">
        {graduations.map((v) => (
          <g key={v}>
            <line
              className={v === 0 ? 'axe' : 'grille'}
              x1={MARGE.gauche}
              x2={L - MARGE.droite}
              y1={y(v)}
              y2={y(v)}
            />
            <text className="graduation" x={L - MARGE.droite + 6} y={y(v) + 4}>
              {eurosRonds(v)}
            </text>
          </g>
        ))}

        {points.map((p, i) => {
          const centre = MARGE.gauche + pas * (i + 0.5)
          const actif = p.mois === choisi
          const x1 = centre - BARRE - ECART / 2
          const x2 = centre + ECART / 2
          return (
            <g
              key={p.mois}
              className={`histo-mois${actif ? ' actif' : ''}`}
              role="button"
              tabIndex={0}
              aria-pressed={actif}
              aria-label={`${nomMois(p.mois)} : dépenses ${eurosRonds(p.depenses)}, revenus ${eurosRonds(p.revenus)}`}
              onClick={() => onChoisir(p.mois)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onChoisir(p.mois)
                }
              }}
            >
              {/* Zone de toucher : toute la largeur du mois, pas seulement les barres. */}
              <rect className="histo-cible" x={centre - pas / 2} y={0} width={pas} height={H} />
              <path d={colonne(x1, y(p.depenses), BARRE, sol)} fill="var(--t2)" />
              <path d={colonne(x2, y(p.revenus), BARRE, sol)} fill="var(--t1)" />
              <text className="histo-etiquette" x={centre} y={H - 6} textAnchor="middle">
                {ABREGES[Number(p.mois.slice(5)) - 1]}
              </text>
            </g>
          )
        })}
      </svg>
    </figure>
  )
}
