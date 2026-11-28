import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import db, { type CaseLibre as Enregistrement } from '../db'
import { lireMontant, versSaisie } from '../lib/argent'

/**
 * Case du journal où noter un montant pour le mois, avec un nom si l'on veut.
 * Simple aide-mémoire : elle n'entre dans aucun total.
 */
export default function CaseLibre({ mois }: { mois: string }) {
  const enregistree = useLiveQuery(async () => (await db.cases.get(mois)) ?? null, [mois])
  if (enregistree === undefined) return null
  // Une saisie par mois : changer de mois repart de ce qui est enregistré.
  return <Saisie key={mois} mois={mois} depart={enregistree} />
}

function Saisie({ mois, depart }: { mois: string; depart: Enregistrement | null }) {
  const [libelle, setLibelle] = useState(depart?.libelle ?? '')
  const [montant, setMontant] = useState(depart?.montant !== undefined ? versSaisie(depart.montant) : '')
  const centimes = montant.trim() ? lireMontant(montant) : undefined

  // Enregistré à chaque frappe : une appli fermée d'un geste ne perd rien.
  async function enregistrer(l: string, m: string) {
    const c = m.trim() ? lireMontant(m) : undefined
    if (c === null) return // saisie en cours d'écriture, illisible pour l'instant
    if (!l.trim() && c === undefined) await db.cases.delete(mois)
    else await db.cases.put({ mois, libelle: l.trim() || undefined, montant: c })
  }

  return (
    <section className="carte case-libre" aria-label="Case libre">
      <input
        className="case-libre-nom"
        value={libelle}
        placeholder="Montant libre"
        onChange={(e) => {
          setLibelle(e.target.value)
          void enregistrer(e.target.value, montant)
        }}
        aria-label="Nom de la case"
      />
      <label className="copie-montant">
        <input
          inputMode="decimal"
          value={montant}
          placeholder="0,00"
          onChange={(e) => {
            setMontant(e.target.value)
            void enregistrer(libelle, e.target.value)
          }}
          onBlur={() => {
            if (centimes !== undefined && centimes !== null) setMontant(versSaisie(centimes))
          }}
          aria-label="Montant"
          aria-invalid={centimes === null}
        />
        <span aria-hidden="true">€</span>
      </label>
    </section>
  )
}
