/**
 * Pastille ronde d'une catégorie, avec son initiale.
 *
 * L'initiale double la couleur : deux catégories de teintes voisines restent
 * distinctes pour un œil daltonien, et en impression noir et blanc.
 */
export default function Avatar({ nom, teinte }: { nom: string; teinte: number }) {
  return (
    <span className="avatar" data-teinte={teinte} aria-hidden="true">
      {nom.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}
