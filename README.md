# Spendwise

Suivi des dépenses, budgets et abonnements, sous forme de **PWA installable sur
iPhone**. Toutes les données restent sur l'appareil (IndexedDB) : aucun compte,
aucun serveur, aucun envoi de données bancaires.

## Fonctionnalités

- **Journal** : dépenses et revenus du mois, groupés par jour, avec ce qui
  reste. Une cascade montre où va l'argent : revenus − **Maison** = reste,
  reste − **À part** = ce qui reste vraiment.
- **Mois à venir** : jusqu'à 12 mois d'avance. Les échéances d'abonnements y
  apparaissent déjà, et l'on peut ajouter une dépense prévue ; tout ce qui
  n'est pas encore passé porte un badge « prévu » et compte dans le solde.
- **Maison / À part** : chaque catégorie de dépense appartient à un groupe.
  Maison pour ce qui part toujours (loyer, courses, factures), À part pour le
  reste (achats, sorties, argent mis de côté).
- **Budgets** : un plafond mensuel par catégorie, une jauge qui prévient à 80 %
  et signale le dépassement, et un repère de la part du mois écoulée.
- **Épargne** : des pots (Livret A, Vacances…) avec objectif facultatif. Une
  dépense de la catégorie « Épargne » compte dans l'épargne du mois et alimente
  le pot choisi s'il y en a un ; ajouts et
  retraits directs possibles, historique complet.
- **Abonnements** : loyer, forfaits, salaire, virement d'épargne… Les échéances
  passées sont ajoutées au journal automatiquement à chaque ouverture (un 31
  tombe en fin de mois les mois courts).
- **Stats** : dépenses et revenus sur 12 mois, répartition par catégorie.
- **Import CSV** : relevés exportés depuis la banque (séparateur `;` ou `,`,
  Windows-1252 ou UTF-8, montant signé ou colonnes Débit/Crédit). Réimporter un
  relevé ne crée pas de doublons, une ligne qui ressemble à une opération déjà
  saisie est décochée, et la catégorie déjà donnée à un libellé est reproposée.
- **Sauvegarde** : export / restauration JSON (format 2 ; les sauvegardes au
  format 1 restent restaurables). Les données n'étant que locales, c'est la
  seule protection contre la perte du téléphone.

## Prérequis

Node est installé via nvm (non disponible dans le PATH par défaut sous WSL) :

```bash
source ~/.nvm/nvm.sh   # à faire dans chaque nouveau shell
node --version         # v24.x
```

## Démarrage

```bash
npm install
python3 scripts/build_icons.py    # régénère les icônes PWA (déjà versionnées)
npm run dev
```

## Commandes

| Commande          | Rôle                                         |
| ----------------- | -------------------------------------------- |
| `npm run dev`     | serveur de développement                     |
| `npm run build`   | vérification TypeScript + build de production |
| `npm run lint`    | oxlint                                       |
| `npm run preview` | sert la build de production                  |

## Structure

```
scripts/            génération des icônes (Python, sans dépendance)
src/db.ts           schéma Dexie : catégories, opérations, abonnements,
                    pots d'épargne et leurs mouvements
src/lib/            logique sans interface : montants, dates, CSV,
                    échéances d'abonnements, sauvegarde
src/composants/     morceaux d'écran réutilisés (jauge, histogramme…)
src/ecrans/         un fichier par écran
```

## Choix techniques

- **Montants en centimes entiers.** Jamais de flottants : 0,1 + 0,2 ≠ 0,3.
- **Dates en clés locales `AAAA-MM-JJ`.** `toISOString()` est évité : il passe
  en UTC et décale les opérations du soir au lendemain.
- **Échéances idempotentes.** Chaque abonnement garde la date de sa dernière
  échéance générée, et un index unique `[recurrenceId+date]` empêche tout
  doublon, même avec deux onglets ouverts. Supprimer l'opération d'un mois
  sauté ne la fait pas réapparaître.
- **Solde des pots recalculé.** Il n'est jamais stocké : il se relit depuis
  les mises de côté du journal et les mouvements propres au pot, ce qui évite
  toute désynchronisation quand une opération est corrigée ou supprimée.
- **Échéances prévues non enregistrées.** Celles d'un mois futur sont
  calculées à l'affichage ; le jour venu, le rattrapage crée la vraie
  opération.
- **Palette des catégories** validée pour le daltonisme (ordre fixe de huit
  teintes, valeurs propres au mode sombre). Le nom de la catégorie est toujours
  écrit à côté de sa couleur.

## Déploiement

Hébergée sur Cloudflare Workers (assets statiques, aucun code serveur), via
**Workers Builds** connecté à ce dépôt : **tout push sur `main` déclenche une
build et une mise en ligne**. Réglages (Workers & Pages › spendwise ›
Settings › Builds) :

| Réglage | Valeur |
| --- | --- |
| Branche | `main` |
| Commande de build | `npm run build` |
| Commande de déploiement | `npx wrangler deploy` |
| Version de Node | lue dans `.node-version` |

Le `name` de `wrangler.jsonc` doit rester `spendwise`, le nom du Worker
connecté, sinon la build échoue. Déploiement manuel toujours possible :
`npm run build && npx wrangler deploy` (après `npx wrangler login`).

`wrangler.jsonc` sert `index.html` pour toute adresse inconnue (routage côté
client), et `public/_headers` empêche la mise en cache du service worker.
