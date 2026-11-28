/** Carré de couleur d'une catégorie. Toujours posé à côté de son nom. */
export default function Pastille({ teinte }: { teinte: number }) {
  return (
    <span
      className="pastille"
      aria-hidden="true"
      style={{ '--teinte': `var(--t${teinte})` } as React.CSSProperties}
    />
  )
}
