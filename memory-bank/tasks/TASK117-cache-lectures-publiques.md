# TASK117 - Cache des lectures publiques (home, toggles, pages marketing)

**Status:** Pending
**Added:** 2026-12-12
**Updated:** 2026-12-14

## Original Request

Suite de [TASK115](tasks-completed/TASK115-reduction-volume-logs-supabase.md). Le moniteur Sentry n'appelle plus `/`, mais chaque vraie visite de la home déclenche toujours **17 requêtes PostgREST** (home en `force-dynamic`, aucun cache). Mettre en cache les lectures publiques pour réduire la charge Supabase, les logs restants et le temps de rendu, sans perdre la fraîcheur après une modification en admin.

## Constat

- Export API Gateway du 2026-12-12 (6 h 38, trafic réel) : ~75 lignes/h, dont `configurations_site` ×188 sur 500 (toggles lus un par un).
- `/`, `/agenda`, `/presse`, `/compagnie` en `export const dynamic = "force-dynamic"`. Commit `7347eb31` : l'ISR avait été retiré car `createClient()` (`supabase/server.ts`) lit `cookies()`, et l'ISR causait une race condition sur ADM-CONFIG-003 (toggle Hero).
- `fetchDisplayToggle` (`lib/dal/site-config.ts`) : `React.cache()` seulement (déduplication dans une requête), 6 requêtes par rendu.
- `display_toggle_home_team` (lu par `HomeTeamContainer.tsx:10`) est absent de `pathMap` (`lib/actions/site-config-actions.ts:51`) : le fallback ne revalide que `/admin/site-config`. Sans conséquence tant que la home est en `force-dynamic` ; **devient un bug de fraîcheur dès qu'on ajoute du cache**.
- `401` observé sur un toggle public, juste après un refresh de token : la lecture publique part avec le JWT (expiré) d'un admin connecté. Un client anonyme supprime ce cas.
- `406` répétés sur `fetchSpectacleTicketUrl` (`lib/dal/spectacles.ts:130`) : `.single()` sans résultat → `PGRST116`. Déjà filtré côté code, mais bruit de logs.

- **Hypothèse prefetch (à vérifier)** : logs Vercel du 2026-12-12 à 22:08:18 → 22:08:21, en 3 s, deux rendus de chacune des pages du menu (`/`, `/spectacles`, `/agenda`, `/compagnie`, `/presse`, `/contact`). Signature typique du prefetch des `<Link>` du header / footer (`components/layout/header.tsx`, `footer.tsx`, sans prop `prefetch`) sur des pages `force-dynamic` sans `loading.tsx` dans `(marketing)`. La rafale de 5 rendus de la home en 30 s dans les logs Supabase (16:27) va dans le même sens. Si confirmé, une seule visite déclenche plusieurs rendus complets, donc plusieurs fois 17 requêtes PostgREST.
  - **Complément 2026-12-13** (export Vercel `…2026-12-12T22-56-54.csv`) : le motif se reproduit en admin (toutes les pages de la barre latérale rendues deux fois en 1 s) et sur le site public. Mais ces invocations durent **9 à 64 ms**, contre 342 ms pour un vrai rendu de la home : elles ressemblent à un prefetch partiel (layout seulement), probablement sans les requêtes de données de la page. Reste à le confirmer dans les logs Supabase avant d'agir.

- **Démarrages à froid** (constat TASK116, 2026-12-12) : la home est rendue en ~0,55 s à chaud mais 2 à 4 s à froid. Le trafic étant faible, et le moniteur Sentry ne réchauffant plus la fonction de `/`, beaucoup de visites tombent à froid. Une page servie depuis le cache évite complètement l'exécution de la fonction : argument supplémentaire pour retirer `force-dynamic`.

- **Investigation `force-dynamic` de la home** (2026-12-14, rapport `doc-perso/force-dynamic-scan.md`) :
  - **`revalidate` est sans effet tant que `cookies()` est appelé.** Build local du 2026-11-30 : `/spectacles` (`revalidate = 60` depuis juillet) est absent de `.next/prerender-manifest.json`, donc rendue à chaque requête. La home de janvier à avril 2026 (`44ac9b81` → `7347eb31`) était donc probablement déjà dynamique malgré son `revalidate = 60`. Le commentaire de `app/(marketing)/page.tsx:6-8` est trompeur.
  - **Le Footer garde le layout dynamique** : `components/layout/footer.tsx:16` → `fetchFooterConfig` (`lib/dal/footer-config.ts:28`) → `createClient()`. Retirer `force-dynamic` de `/` ne suffit pas si le footer n'utilise pas le client public.
  - **Spectacles en brouillon : pas d'écart réel.** `fetchFeaturedShows` filtre `.neq("status", "archived")` (`lib/dal/home-shows.ts:96`) et la RLS `authenticated` laisse tout voir à un éditeur+ (`supabase/schemas/61_rls_main_tables.sql:65-78`). Mais la combinaison `public = true` + `draft` est refusée par le formulaire admin (`lib/forms/spectacle-form-helpers.ts:76-85`) : un admin ne voit aucun brouillon sur le site public, et la home est identique pour anon et authenticated. Règle imposée seulement côté formulaire (ni `CreateSpectacleSchema` ni la base). Le client public (RLS anon) rend la question sans objet.
  - **`/` non invalidé par certaines mutations** : spectacles (`app/(admin)/admin/spectacles/actions.ts:53-54`, seulement `/spectacles`), équipe (`app/(admin)/admin/team/actions.ts`, seulement `/admin/team`), agenda (`app/(admin)/admin/agenda/actions.ts:65-66`, seulement `/agenda`). La home affiche pourtant spectacles, dates, billets et équipe.
  - **Filtres dépendants de l'heure** figés pendant la fenêtre de cache : `filterActiveSlides(now)` (`lib/dal/home-hero.ts:109-110`), `.gte("date_debut", new Date())` (`lib/dal/spectacles.ts:208`). Acceptable avec une revalidation temporelle courte en filet de sécurité.
  - **ADM-CONFIG-003 n'existe plus** (supprimé en TASK089 avec le toggle Hero, `specs/PLAN_DE_TEST_COMPLET.md:387`). Les tests à rejouer sont ADM-CONFIG-004 à 008 et 013 (toggles de la home, `e2e/tests/admin/site-config/site-config.spec.ts`).
  - Le proxy (`proxy.ts:19`, `getClaims()` dans `supabase/middleware.ts:107`) continue de s'exécuter sur `/` même avec une page en cache.

## Thought Process

- `cookies()` est interdit dans `unstable_cache` : il faut d'abord un **client Supabase anonyme sans cookies**, réservé aux lectures publiques et soumis à la RLS `anon`. Ne jamais l'utiliser pour des lectures admin ou des écritures.
- Invalidation par **tags** (`revalidateTag`) plutôt que par chemins : un tag par domaine évite les oublis comme `display_toggle_home_team`.
- Retirer `force-dynamic` page par page, en commençant par `/`, et rejouer les E2E toggles de la home (ADM-CONFIG-004 à 008, 013) à chaque étape.
- Vérifier si l'option `cacheComponents` / `"use cache"` de Next.js 16 est préférable à `unstable_cache` avant de commencer (docs Next 16).
- Le retrait de `force-dynamic` n'a d'effet que si **aucune** lecture du rendu (page + layout `(marketing)`) n'appelle `cookies()`. Preuve à apporter par `pnpm build` : `/` doit apparaître dans `prerender-manifest.json`.

## Implementation Plan

0. **(Optionnel) Protection en profondeur** : `.eq("status", "published")` dans `fetchFeaturedShows` (`lib/dal/home-shows.ts:96`). Pas d'écart observable aujourd'hui.
1. **Client public** : `supabase/public.ts` (`createClient` de `@supabase/supabase-js`, clé publishable, `persistSession: false`, sans cookies).
2. **Toggles** : `fetchAllDisplayToggles()` (une requête `key like 'display_toggle_%'`), en cache taggé `display-toggles`. Brancher `withDisplayToggle` et `HomeTeamContainer` dessus. `revalidateTag("display-toggles")` dans `updateDisplayToggle`.
3. **DAL publiques de la home** (hero, about, partners, spectacles, évènements, presse, équipe, stats, **footer**) : client public + cache taggé par domaine. `revalidateTag` dans les Server Actions admin correspondantes, **y compris spectacles, équipe et agenda** qui n'invalident pas `/` aujourd'hui.
4. **Pages** : retirer `force-dynamic` de `/` (et corriger le commentaire de `page.tsx`), puis `/agenda`, `/presse`, `/compagnie`. Vérifier `/spectacles` et `/spectacles/[slug]`, dont le `revalidate = 60` est aujourd'hui sans effet. Contrôler `prerender-manifest.json` après `pnpm build`.
5. **Bruit de logs** : `.single()` → `.maybeSingle()` dans `fetchSpectacleTicketUrl`.
5bis. **Prefetch** : vérifier dans DevTools (onglet Réseau, requêtes `_rsc`) et les logs Supabase si le prefetch des liens du menu déclenche les requêtes PostgREST. Si oui, le cache (étapes 2-4) suffit ; sinon, envisager `prefetch={false}` sur les liens vers les pages encore dynamiques.
6. **Validation** : `pnpm type-check`, `pnpm lint`, `pnpm test:unit`, `pnpm build` (`/` dans `prerender-manifest.json`), E2E `ADM-CONFIG-004` à `008` et `013`, `CROSS-PERF-001` ; export API Gateway avant / après.

## Critères d'acceptation

- [ ] Rendu de la home : moins de 12 requêtes PostgREST lorsque le cache est froid, 0 lorsqu'il est chaud
- [ ] `/` présent dans `.next/prerender-manifest.json` après `pnpm build`
- [ ] Modifier un toggle (dont `display_toggle_home_team`) ou un contenu en admin (y compris spectacles, équipe, agenda) met à jour le site public immédiatement
- [ ] ADM-CONFIG-004 à 008 et 013 passent sans race condition
- [ ] Plus de `401` sur les lectures publiques pour un admin à session expirée
- [ ] Plus de `406` sur `fetchSpectacleTicketUrl`
- [ ] Documentation mise à jour (`systemPatterns.md`, section cache/toggles)

## Progress Tracking

**Overall Status:** Not Started - 0 %

| ID | Description | Status | Updated | Notes |
| --- | --- | --- | --- | --- |
| 0.1 | (Optionnel) `.eq("status", "published")` dans `fetchFeaturedShows` | Not Started | 2026-12-14 | Protection en profondeur, pas d'écart réel |
| 1.1 | Client Supabase public sans cookies | Not Started | 2026-12-12 | Ex-TASK115 3.1 |
| 2.1 | `fetchAllDisplayToggles` + cache taggé + `revalidateTag` | Not Started | 2026-12-12 | Ex-TASK115 4.1 ; couvre `display_toggle_home_team` |
| 3.1 | DAL publiques de la home + footer en cache taggé | Not Started | 2026-12-14 | Ex-TASK115 3.2 ; invalidation spectacles / équipe / agenda |
| 4.1 | Retirer `force-dynamic` des pages publiques | Not Started | 2026-12-14 | Vérifier `prerender-manifest.json` ; E2E ADM-CONFIG-004 à 008, 013 |
| 5.1 | `.maybeSingle()` dans `fetchSpectacleTicketUrl` | Not Started | 2026-12-12 | Bruit `406` |
| 5.2 | Vérifier l'hypothèse prefetch des liens du menu | Not Started | 2026-12-12 | Rafales de rendus observées |
| 6.1 | Validation + mesure | Not Started | 2026-12-12 | |

## Progress Log

### 2026-12-12

- Tâche créée à la clôture de TASK115 : reprise des étapes 3.1, 3.2 et 4.1, et des anomalies `401` / `406` relevées dans l'export `supabase_logs (2).csv`.
- Hypothèse prefetch ajoutée à partir des logs Vercel du 2026-12-12 (rafale de rendus de toutes les pages du menu en 3 s).

### 2026-12-14

- Investigation du `force-dynamic` de la home (rapport `doc-perso/force-dynamic-scan.md`) intégrée : `revalidate` ignoré tant que `cookies()` est appelé (preuve `prerender-manifest.json`), footer du layout à basculer sur le client public, filtre `status` des spectacles en protection optionnelle (le formulaire admin interdit déjà les brouillons publics), invalidations manquantes de `/` (spectacles, équipe, agenda), ADM-CONFIG-003 supprimé → tests de référence ADM-CONFIG-004 à 008 et 013.
