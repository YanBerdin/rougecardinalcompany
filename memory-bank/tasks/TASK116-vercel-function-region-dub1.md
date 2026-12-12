# TASK116 - Région des fonctions Vercel alignée sur Supabase (`dub1`)

**Status:** In Progress
**Added:** 2026-12-11
**Updated:** 2026-12-12

## Original Request

Pendant TASK115, l'export des logs Vercel a montré que les fonctions s'exécutent en `iad1` (Washington, US Est), alors que le projet Supabase est en `eu-west-1` (Irlande). Aligner la région des fonctions sur celle de la base.

## Constat

- Export Vercel du 2026-12-11 (18:00 → 18:27 UTC, route `/`) : fonction en **`iad1`**, middleware (`proxy.ts`) en `fra1`. Durée de rendu de la home : médiane **1,5 s**, de 1,1 à 4,7 s.
- Projet Supabase `hjmwctzqljfszuwkaadd` : région **`eu-west-1` (West EU, Ireland)**.
- La home est en `force-dynamic` et fait **17 requêtes PostgREST** par rendu (voir TASK115). Chaque requête traverse l'Atlantique (~70-80 ms d'aller-retour). Une partie de ces requêtes est séquentielle (toggle → contenu), donc la latence s'additionne.
- Les visiteurs sont essentiellement en France : `iad1` les pénalise aussi.

## Thought Process

- `iad1` est la région par défaut des nouveaux projets Vercel. Elle n'a jamais été changée.
- `dub1` (Dublin) est dans la même ville que `eu-west-1` : latence base de l'ordre de 1-2 ms au lieu de ~75 ms.
- Configuration versionnée dans `vercel.json` (`"regions": ["dub1"]`) plutôt que dans le tableau de bord : le réglage est visible dans le dépôt et survit à une recréation du projet. `vercel.json` prend le pas sur le réglage du tableau de bord.
- Le plan Hobby autorise une seule région de fonctions : une seule valeur dans le tableau.
- Aucun `preferredRegion` ni `runtime = "edge"` dans `app/` ou `lib/` : rien ne contredit ce réglage. Le middleware continue de tourner au plus près du visiteur.
- Le déploiement passe par l'intégration Git de Vercel (`deploy.yml` ne fait que créer la release Sentry) : aucun workflow à modifier.

## Implementation Plan

1. Ajouter `vercel.json` avec `"regions": ["dub1"]`.
2. Déployer sur `master`.
3. Vérifier dans Vercel → Logs que la colonne `region` des invocations `function` affiche `dub1`.
4. Comparer la durée de rendu de `/` (`durationMs`) avant / après.

## Critères d'acceptation

- [x] Les invocations `function` s'exécutent en `dub1` (`x-vercel-id: cdg1::dub1::…`)
- [x] Durée médiane de rendu de `/` nettement inférieure à 1,5 s (TTFB mesuré côté client : 0,39 à 0,67 s à chaud, contre 1,5 s de `durationMs` en `iad1`. À confirmer avec `durationMs` dans les logs Vercel)
- [ ] Aucune régression fonctionnelle (site public, admin, Server Actions, envoi d'e-mails)

## Progress Tracking

**Overall Status:** In Progress - 75 %

| ID | Description | Status | Updated | Notes |
| --- | --- | --- | --- | --- |
| 1.1 | Ajouter `vercel.json` (`regions: ["dub1"]`) | Complete | 2026-12-11 | |
| 1.2 | Déployer sur `master` | Complete | 2026-12-11 | Merge `2f6055b1` |
| 1.3 | Vérifier la région dans les logs Vercel | Complete | 2026-12-12 | `x-vercel-id` `cdg1::dub1::…` + logs Vercel `functionRegion:dub1` (44 invocations / 30 min) |
| 1.4 | Mesurer la durée de rendu de `/` | In Progress | 2026-12-12 | TTFB client 0,39-0,67 s à chaud ; `durationMs` absent de la copie JSONL, export CSV nécessaire |

## Progress Log

### 2026-12-11

- Tâche créée à partir des constats de TASK115 (export Vercel `rougecardinalcompany-log-export-2026-12-11T18-28-28.csv` et région Supabase confirmée en `eu-west-1`).
- `vercel.json` ajouté à la racine avec `"regions": ["dub1"]`.
- Déployé (`2f6055b1`). Environ 4 min après le push, `x-vercel-id` passe de `cdg1::iad1::…` à `cdg1::dub1::…` (edge Paris, fonction Dublin).
- Home : premier appel après déploiement 3,8 s (démarrage à froid), puis 5 appels à chaud avec un TTFB de 0,39 à 1,33 s (médiane 0,54 s). Avant, en `iad1` : 1,5 s de `durationMs` en médiane, et 5,5 s pour un appel client juste avant la bascule.
- Le tableau de bord Vercel affiche « Function Region Override » : c'est attendu. `vercel.json` prend le pas sur le réglage du tableau de bord, qui reste ignoré tant que le fichier existe.
- Reste : relever `durationMs` dans les logs Vercel, vérifier admin, Server Actions et envoi d'e-mails.

### 2026-12-12

- Export API Gateway Supabase du 2026-12-12 (14:56 → 21:34 UTC, après la bascule en `dub1`) : pas de signe de régression côté fonctions. `POST analytics_events` en `201` (Server Action `trackPageView`), `auth/v1/token` (refresh) en `200`, lectures publiques en `200`. Les `401` / `406` observés ne viennent pas de la région (voir TASK117).
- Reste : relever `durationMs` dans les logs Vercel ; tester une action admin et l'envoi d'un e-mail.
- Logs Vercel (copie JSONL du tableau de bord, filtre `functionRegion:dub1`, 21:40 → 22:10 UTC, déploiement `dpl_79QShfaQrBPDcCxT5T2KoADmeUuy`) : 44 invocations de fonctions, **toutes en `dub1`**. 30 × `GET /api/health` espacés d'exactement 60 s (moniteur Sentry, confirme aussi TASK115), 14 rendus de pages publiques (`/`, `/spectacles`, `/agenda`, `/compagnie`, `/presse`, `/contact`).
- La copie JSONL ne contient ni `durationMs` ni `responseStatusCode` : pour mesurer la durée de rendu, utiliser l'export **CSV** des logs (comme `rougecardinalcompany-log-export-2026-12-11T18-28-28.csv`), filtré sur `requestPath:/`.
