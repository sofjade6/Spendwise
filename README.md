# Spendwise

Suivi des dépenses, budgets et abonnements, sous forme de **PWA installable sur
iPhone**. Toutes les données restent sur l'appareil (IndexedDB) : aucun compte,
aucun serveur, aucun envoi de données bancaires.

## Fonctionnalités

- **Journal** : dépenses et revenus du mois, groupés par jour, avec le solde.
- **Budgets** : un plafond mensuel par catégorie, une jauge qui prévient à 80 %
  et signale le dépassement, et un repère de la part du mois écoulée.
- **Abonnements** : loyer, forfaits, salaire… Les échéances passées sont
  ajoutées au journal automatiquement à chaque ouverture (un 31 tombe en fin de
  mois les mois courts).
- **Stats** : dépenses et revenus sur 12 mois, répartition par catégorie.
- **Import CSV** : relevés exportés depuis la banque (séparateur `;` ou `,`,
  Windows-1252 ou UTF-8, montant signé ou colonnes Débit/Crédit). Réimporter un
  relevé ne crée pas de doublons, et la catégorie déjà donnée à un libellé est
  reproposée.
- **Sauvegarde** : export / restauration JSON. Les données n'étant que locales,
  c'est la seule protection contre la perte du téléphone.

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
src/db.ts           schéma Dexie : catégories, opérations, abonnements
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
- **Palette des catégories** validée pour le daltonisme (ordre fixe de huit
  teintes, valeurs propres au mode sombre). Le nom de la catégorie est toujours
  écrit à côté de sa couleur.

## Déploiement

Hébergée sur Cloudflare (assets statiques, aucun code serveur). Deux voies :

- **Intégration Git** (comme KcalApp) : projet connecté à ce dépôt, tout push
  sur `main` déclenche une mise en ligne. Build `npm run build`, sortie
  `dist`, version de Node lue dans `.node-version`.
- **À la main** : `npm run build && npx wrangler deploy` (nécessite
  `npx wrangler login`).

`wrangler.jsonc` sert `index.html` pour toute adresse inconnue (routage côté
client), et `public/_headers` empêche la mise en cache du service worker.
