#!/usr/bin/env python3
"""Genere les icones PNG de la PWA (manifeste + apple-touch-icon).

Aucune dependance : encodeur PNG minimal + rasterisation par sur-echantillonnage.
La marque est un petit histogramme de trois barres croissantes, aux teintes des
categories de l'app, pose sur une ligne de base : une depense suivie mois apres
mois.

Usage : python3 scripts/build_icons.py
"""

import struct
import zlib
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
ICONES = RACINE / "public" / "icons"

FOND = (0x10, 0x14, 0x18)
SOCLE = (0x3A, 0x44, 0x4A)
# (couleur, hauteur relative de la barre)
BARRES = [
    ((0x39, 0x87, 0xE5), 0.45),
    ((0xD9, 0x59, 0x26), 0.70),
    ((0x19, 0x9E, 0x70), 1.00),
]

SUR_ECHANTILLONNAGE = 4


def ecrire_png(chemin: Path, largeur: int, hauteur: int, pixels: bytearray) -> None:
    lignes = b"".join(
        b"\x00" + bytes(pixels[y * largeur * 4 : (y + 1) * largeur * 4])
        for y in range(hauteur)
    )

    def bloc(nom: bytes, donnees: bytes) -> bytes:
        corps = nom + donnees
        return (
            struct.pack(">I", len(donnees))
            + corps
            + struct.pack(">I", zlib.crc32(corps) & 0xFFFFFFFF)
        )

    chemin.write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + bloc(b"IHDR", struct.pack(">IIBBBBB", largeur, hauteur, 8, 6, 0, 0, 0))
        + bloc(b"IDAT", zlib.compress(lignes, 9))
        + bloc(b"IEND", b"")
    )


def dans_rect_arrondi(x, y, x0, y0, x1, y1, r) -> bool:
    if not (x0 <= x <= x1 and y0 <= y <= y1):
        return False
    cx = min(max(x, x0 + r), x1 - r)
    cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def couleur_en(x: float, y: float, taille: int, maskable: bool):
    """Couleur du point (x, y) en coordonnees pixel, ou None hors de l'icone."""
    if not maskable:
        # Coin arrondi facon iOS. Une icone maskable occupe tout le canevas :
        # c'est le systeme qui applique son propre masque.
        r = taille * 0.22
        if not dans_rect_arrondi(x, y, 0, 0, taille, taille, r):
            return None

    # Une icone maskable doit tenir dans le cercle de securite (80 % du canevas).
    cote = taille * (0.44 if maskable else 0.56)
    gauche = (taille - cote) / 2
    haut = (taille - cote) / 2
    bas = haut + cote

    epaisseur_socle = cote * 0.06
    if dans_rect_arrondi(x, y, gauche, bas - epaisseur_socle, gauche + cote, bas, epaisseur_socle / 2):
        return SOCLE

    ecart = cote * 0.08
    largeur = (cote - 2 * ecart) / 3
    plafond = bas - epaisseur_socle - ecart
    for i, (couleur, hauteur) in enumerate(BARRES):
        x0 = gauche + i * (largeur + ecart)
        y0 = plafond - hauteur * (plafond - haut)
        if dans_rect_arrondi(x, y, x0, y0, x0 + largeur, plafond, largeur * 0.22):
            return couleur
    return FOND


def dessiner(taille: int, maskable: bool) -> bytearray:
    pixels = bytearray(taille * taille * 4)
    pas = 1.0 / SUR_ECHANTILLONNAGE
    poids = SUR_ECHANTILLONNAGE * SUR_ECHANTILLONNAGE

    for y in range(taille):
        for x in range(taille):
            r = v = b = a = 0
            for sy in range(SUR_ECHANTILLONNAGE):
                for sx in range(SUR_ECHANTILLONNAGE):
                    echantillon = couleur_en(
                        x + (sx + 0.5) * pas, y + (sy + 0.5) * pas, taille, maskable
                    )
                    if echantillon is not None:
                        r += echantillon[0]
                        v += echantillon[1]
                        b += echantillon[2]
                        a += 255
            i = (y * taille + x) * 4
            if a:
                # Les composantes ne sont moyennees que sur les sous-pixels opaques,
                # sinon les bords arrondis viraient au noir.
                opaques = a // 255
                pixels[i] = r // opaques
                pixels[i + 1] = v // opaques
                pixels[i + 2] = b // opaques
            pixels[i + 3] = a // poids
    return pixels


def main() -> None:
    ICONES.mkdir(parents=True, exist_ok=True)
    cibles = [
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("icon-512-maskable.png", 512, True),
        ("apple-touch-icon.png", 180, True),  # iOS applique deja ses coins arrondis
    ]
    for nom, taille, maskable in cibles:
        chemin = ICONES / nom
        ecrire_png(chemin, taille, taille, dessiner(taille, maskable))
        print(f"{nom:26} {taille}x{taille}  {chemin.stat().st_size / 1024:.1f} Ko")


if __name__ == "__main__":
    main()
