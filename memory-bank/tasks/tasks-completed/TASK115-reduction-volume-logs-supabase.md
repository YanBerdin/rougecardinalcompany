# TASK115 - Réduction du volume de logs Supabase (requêtes API répétitives)

**Status:** Completed
**Added:** 2026-12-11
**Updated:** 2026-12-12

## Original Request

Le projet Supabase de production (`hjmwctzqljfszuwkaadd`, plan **Free**) consomme **0,841 Go de Log Ingestion sur 30 jours** pour 1 Go inclus (84 %). Comprendre l'origine du volume et le réduire sans désactiver les logs utiles (API Gateway, erreurs Postgres, Auth).

## Constat (investigation du 2026-12-11)

Export Logs Explorer (source API Gateway / edge_logs), 1 000 lignes, 22h41 → 23h39 UTC le 2026-12-09 :

- **17 requêtes par minute, chaque minute, sans creux** (min 14, max 17).
- **Horloge fixe** : 83 % des requêtes tombent à la seconde **:18** de chaque minute (16 % à :19, 1 % à :20). Ce n'est pas du trafic humain : un rendu de `/` est déclenché toutes les 60 s pile.
- 100 % `GET`, 100 % `200`, user-agent `node` : appels **serveur Next.js**, pas de navigateurs ni de bots.
- Répartition d'un rendu : `configurations_site` ×7 (6 display toggles lus un par un + `public:footer:content`), `evenements` ×2, puis 1 requête sur `medias`, `home_about_content`, `partners`, `compagnie_stats`, `articles_presse`, `spectacles`, `membres_equipe`, `home_hero_slides`.
- 17 × 1 440 min ≈ 24 500 req/jour, cohérent avec le pic de ~25,2k API Gateway observé. Environ 1,1 Ko par ligne de log (0,841 Go / ~735k req estimées).
- Postgres (15), Storage (21), Auth (0), Edge Functions (0) : négligeables. Le bruit pgbouncer de `supabase_storage_admin` (~10 lignes/h) est normal et non actionnable.

## Hypothèses à valider

| ID | Hypothèse | Comment vérifier |
| --- | --- | --- |
| H1 | Un moniteur d'uptime ou un cron externe visite `/` chaque minute | **Confirmée** (export Vercel du 2026-12-11, 18:00 → 18:27 UTC) : `SentryUptimeBot/1.0` (Sentry Uptime Monitoring) fait un `GET /` toutes les 60 s à la seconde :18. 28 sur 28 en `MISS`, fonction `iad1`, durée médiane 1,5 s (1,1 à 4,7 s) |
| H2 | ~~`revalidate = 60` sur la home~~ **Infirmée** : la home est en `export const dynamic = "force-dynamic"` (`app/(marketing)/page.tsx:9`), donc chaque visite déclenche les 17 requêtes. Même chose pour `/agenda`, `/presse` et `/compagnie`. Seules `/spectacles` et `/spectacles/[slug]` sont en `revalidate = 60` | Vérifié le 2026-12-11 |
| H3 | Les toggles sont lus un par un (`fetchDisplayToggle` ×6) sans cache partagé | **Confirmée** : `fetchDisplayToggle` n'a que `React.cache()` (déduplication dans une même requête) et utilise `createClient()` de `supabase/server.ts`, qui lit `cookies()` |
| H4 | Un workflow CI ou des scripts locaux ciblent le projet de prod | **Peu probable pour la cadence observée** : les crons GitHub sont quotidiens ou hebdomadaires (`monitor-detect-revoke` 06:30, `check-role-invariant` 07:00, `backup-database` dim. 03:00), et GitHub ne descend pas sous 5 min. Pas de `vercel.json` (pas de Vercel Cron). Scripts locaux à vérifier quand même |
| H5 | `PageViewTracker` ajoute 1 insert `analytics_events` par navigation (non visible dans l'échantillon, qui ne contient que des GET) | Re-exporter les logs avec `method = POST` |

## Thought Process

- Ne pas toucher aux réglages de logs Supabase : le volume vient d'appels légitimes mais inutilement fréquents, pas d'un excès de verbosité.
- **Levier principal = H1** : espacer ou rediriger le moniteur règle environ 95 % du volume sans toucher au code. Les optimisations de cache sont un second temps.
- La home est en `force-dynamic` depuis le commit `7347eb31` (fix ADM-CONFIG-003). Deux raisons : `createClient()` lit les cookies, ce qui rend l'ISR incompatible en Next.js 16, et l'ISR provoquait une race condition sur le cache au changement de toggle. Monter un `revalidate` est donc **sans effet** tant que `force-dynamic` reste en place.
- Pour mettre en cache les lectures publiques, il faut un **client Supabase anonyme sans cookies** (lectures `anon` soumises à la RLS). Il n'existe pas encore dans `supabase/`, or `cookies()` est interdit dans `unstable_cache`.
- Le contenu public est invalidé à la demande (`revalidatePath` dans les Server Actions admin). Une fois les lectures mises en cache, l'invalidation doit passer par des tags (`revalidateTag`) pour éviter les oublis de chemins.
- **Trou connu** : `display_toggle_home_team` (lu par `HomeTeamContainer.tsx:10`) est absent de `pathMap` (`lib/actions/site-config-actions.ts:51`). Le fallback ne revalide que `/admin/site-config`. C'est sans conséquence aujourd'hui grâce à `force-dynamic`, mais ce sera une régression de fraîcheur dès que la home sera mise en cache.
- Les toggles sont de la configuration quasi statique : une requête groupée + `unstable_cache` taggé est préférable à 6 requêtes par rendu.
- TASK113 (React Compiler) n'a pas d'impact attendu sur ce volume : à ne pas utiliser comme levier.

## Implementation Plan

1. **Diagnostic**
   - Identifier la source des visites régulières sur `/` (Vercel logs, moniteurs d'uptime, cron, CI).
   - Relire les `revalidate` de toutes les pages `(marketing)`.
   - Lire `lib/dal/site-config.ts` et lister les appels `fetchDisplayToggle`.
2. **Quick win : source des appels externes (prioritaire)**
   - Sentry → Alerts → Uptime Monitors : passer l'intervalle de 1 min à 5 min ou plus, **ou** viser un endpoint léger sans accès base.
   - `/api/health` **créé le 2026-12-11** (`app/api/health/route.ts`) : `GET` → `{ status: "ok" }` et `HEAD` → `200`, `Cache-Control: no-store`, `force-dynamic` pour exercer la fonction, sans Supabase. Exclu du matcher de `proxy.ts` (pas de `getClaims`). Test : `__tests__/api/health.test.ts`.
   - **Fait le 2026-12-11** : déployé sur `master` (`3ff84ae8`), moniteur Sentry redirigé vers `https://compagnie-rouge-cardinal.fr/api/health`.
   - **Surveillance de la base** : le plan Free de Sentry ne permet qu'un seul moniteur d'uptime, donc pas de second moniteur sur `/`. Une panne Supabase n'est plus détectée par l'uptime ; elle reste visible via les erreurs DAL remontées à Sentry quand un visiteur charge une page.
   - Effet attendu : 1 min → 5 min = −80 % ; `/api/health` = environ −100 % du volume généré par le moniteur.
3. **Cache des lectures publiques (prérequis)**
   - Créer un client Supabase anonyme sans cookies (ex. `supabase/public.ts`), réservé aux lectures publiques soumises à la RLS `anon`.
   - Migrer les DAL publiques de la home vers ce client, puis les envelopper dans `unstable_cache` avec des tags par domaine (`display-toggles`, `home-hero`, `partners`, `spectacles`…).
   - Retirer `force-dynamic` de `/` (puis `/agenda`, `/presse`, `/compagnie`) et rejouer **ADM-CONFIG-003** pour vérifier que la race condition de `7347eb31` ne revient pas.
   - Remplacer ou compléter `revalidatePath` par `revalidateTag` dans les Server Actions admin concernées (hero, about, partners, team, spectacles, agenda, presse, toggles, footer).
4. **Optimisation des toggles**
   - Ajouter `fetchAllDisplayToggles()` : une requête `key like 'display_toggle_%'` via le client anonyme, enveloppée dans `unstable_cache` avec le tag `display-toggles`.
   - Brancher `withDisplayToggle` et `HomeTeamContainer` sur ce résultat (plus de requête par toggle).
   - `revalidateTag("display-toggles")` dans `updateDisplayToggle`, ce qui couvre aussi `display_toggle_home_team`, absent de `pathMap`. Garder le fallback `{ enabled: true }` documenté.
5. **Validation**
   - Refaire un export API Gateway sur 24 h après déploiement : objectif **moins de 1 000 requêtes/jour** hors trafic réel.
   - Suivre l'onglet Usage → Log Ingestion pendant 30 jours : objectif **sous 0,3 Go**.
   - Tests : `pnpm type-check`, `pnpm lint`, `pnpm test:unit`, puis E2E `ADM-CONFIG-*` (toggles) et `CROSS-PERF-001` en projet unique.

## Critères d'acceptation

- [x] Source des visites toutes les minutes identifiée et documentée (Sentry Uptime Monitoring)
- [ ] ~~Rendu de la home : moins de 12 requêtes PostgREST lorsque le cache est froid, 0 lorsqu'il est chaud~~ → transféré à [TASK117](../TASK117-cache-lectures-publiques.md)
- [x] Modifier un toggle ou un contenu en admin met à jour le site public immédiatement (aucun cache ajouté, `force-dynamic` conservé : pas de régression possible ; le critère est repris dans TASK117)
- [x] Volume API Gateway mesuré en baisse d'au moins 90 % (1 h après la bascule : 2 lignes, −99,8 % ; sur 6 h 38 le 2026-12-12 : ~75 lignes/h contre ~1 020/h, soit **−93 %**, trafic réel uniquement)
- [x] Documentation mise à jour (`systemPatterns.md`, section Uptime Monitoring ; la section cache/toggles relève de TASK117)

## Requêtes utiles (Logs Explorer)

```sql
select
  request.path as path,
  request.method as method,
  request.headers.user_agent as ua,
  count(*) as n
from edge_logs
  cross join unnest(metadata) as m
  cross join unnest(m.request) as request
group by path, method, ua
order by n desc
limit 50
```

Pour détecter la régularité : grouper par minute (`timestamp_trunc(timestamp, minute)`) et vérifier un compte constant.

## Fichiers à examiner en priorité

- `app/(marketing)/page.tsx` (`force-dynamic`, voir commit `7347eb31`) + `agenda`, `presse`, `compagnie`
- `supabase/server.ts` (client à cookies) → futur client public sans cookies
- `lib/dal/site-config.ts`, `lib/utils/with-display-toggle.tsx`
- `components/features/public-site/home/**` (Containers, `HeroContainer`, `HomeTeamContainer`)
- `lib/actions/site-config-actions.ts` (`pathMap`, revalidation)
- `components/features/public-site/**/PageViewTracker` et la Server Action `trackPageView`
- `.github/workflows/e2e.yml`, `check-role-invariant.yml`, `backup-database.yml`

## Progress Tracking

**Overall Status:** Completed - 100 % (étapes cache transférées à TASK117)

| ID | Description | Status | Updated | Notes |
| --- | --- | --- | --- | --- |
| 1.1 | Identifier la source des visites régulières sur `/` | Complete | 2026-12-11 | `SentryUptimeBot/1.0`, `GET /` toutes les 60 s (export Vercel) |
| 1.2 | Auditer `revalidate`/`dynamic` des pages publiques | Complete | 2026-12-11 | `/`, `/agenda`, `/presse`, `/compagnie` en `force-dynamic` ; `/spectacles*` en `revalidate = 60` |
| 1.3 | Auditer la lecture des toggles | Complete | 2026-12-11 | 6 requêtes par rendu, `React.cache()` seul, client à cookies ; `display_toggle_home_team` absent de `pathMap` |
| 2.1 | Espacer / rediriger le moniteur (ou les scripts) | Complete | 2026-12-11 | Déployé (`3ff84ae8`), moniteur Sentry sur `/api/health` |
| 3.1 | Client Supabase anonyme sans cookies pour les lectures publiques | Moved | 2026-12-12 | Transféré à TASK117 |
| 3.2 | Retirer `force-dynamic` + cache taggé + `revalidateTag` admin | Moved | 2026-12-12 | Transféré à TASK117 |
| 4.1 | `fetchAllDisplayToggles` + `unstable_cache` + tag | Moved | 2026-12-12 | Transféré à TASK117 |
| 5.1 | Mesure post-déploiement (24 h puis 30 j) | Complete | 2026-12-12 | 6 h 38 : −93 %, trafic réel. Quota 30 j : suivi passif dans Usage → Log Ingestion |

## Progress Log

### 2026-12-11

- Création de la tâche après analyse de l'export `doc-perso/supabase_logs.csv` (1 000 lignes API Gateway). Cadence constante de 17 req/min, uniquement des GET `node`, cohérente avec un rendu de la home toutes les minutes.
- Vérification (même jour) : chiffres du CSV confirmés, plus une horloge fixe à la seconde :18, ce qui fait de H1 la piste prioritaire. H2 infirmée (`force-dynamic`, pas d'ISR). H3 confirmée. H4 peu probable. Plan révisé : le moniteur passe en premier, et le cache nécessite d'abord un client anonyme sans cookies. Trou `display_toggle_home_team` relevé dans `pathMap`.
- Export Vercel sur `/` (`rougecardinalcompany-log-export-2026-12-11T18-28-28.csv`, 18:00 → 18:27 UTC) : 28 `GET /` de `SentryUptimeBot/1.0`, un par minute à :18, contre seulement 3 visites humaines sur la période. **H1 confirmée : Sentry Uptime Monitoring.** À noter aussi : la fonction s'exécute en `iad1` (US Est) alors que le middleware tourne en `fra1`, avec une durée médiane de 1,5 s par rendu. Vérifier la région du projet Supabase : si elle est en UE, la home fait 17 allers-retours transatlantiques par rendu (piste perf hors périmètre, à reporter dans une tâche dédiée si confirmé).
- Plan Free : historique de logs limité à 7 jours, donc mesurer sur des fenêtres courtes et noter les résultats ici.
- Création de `app/api/health/route.ts` (sonde sans accès base), exclusion du matcher `proxy.ts`, test unitaire `__tests__/api/health.test.ts`. `pnpm type-check`, lint et test OK. Reste à faire : déployer, puis changer l'URL du moniteur Sentry Uptime.
- Déploiement (`3ff84ae8`), `/api/health` vérifié en production (`200`, `{"status":"ok"}`, `no-store`). Moniteur Sentry redirigé vers `/api/health`.
- Export API Gateway des 60 dernières minutes (`supabase_logs (1).csv`) : **2 lignes seulement**, `GET /auth/v1/health` et `GET /rest-admin/v1/ready` (user-agent `@supabase-infra/mgmt-api`, healthchecks internes à Supabase). Avant : ~1 020 lignes/h. Baisse de 99,8 % sur la première heure.
- Région Supabase confirmée : **`eu-west-1` (Irlande)**. Les fonctions Vercel tournent en `iad1` (Washington) : chaque requête PostgREST traverse l'Atlantique (~70-80 ms d'aller-retour, ×17 sur la home). Piste : passer la région des fonctions Vercel en `dub1` (Dublin). Hors périmètre logs : traité dans [TASK116](../TASK116-vercel-function-region-dub1.md).
- Sentry plan Free : un seul moniteur d'uptime, donc pas de second moniteur sur `/` pour surveiller la base.
- Création de TASK116 (région des fonctions Vercel en `dub1`, `vercel.json`).
- Hors périmètre : `pnpm audit` (6 vulnérabilités transitives) corrigé par des `pnpm.overrides` (`ws`, `minimatch`, `cross-spawn`, `terser`) ; audit à 0, type-check et lint OK.

### 2026-12-12

- Export API Gateway `supabase_logs (2).csv` : l'export est plafonné à **500 lignes**, il couvre 14:56 → 21:34 UTC (6 h 38) et non 24 h. Soit ~75 lignes/h contre ~1 020/h avant le correctif : **−93 %**. Extrapolé : ~1 800 lignes/jour contre ~24 500.
- Plus aucune cadence fixe : 22 rendus de la home sur la période, à des heures irrégulières (dont une rafale de 5 rendus à 16:27). Ce sont de vraies visites : user-agent `node` + `POST analytics_events` (5) + `auth/v1/token` (2).
- Le résidu vient du trafic réel × 17 requêtes par rendu de la home. Le réduire passe par le cache des lectures publiques : transféré à [TASK117](../TASK117-cache-lectures-publiques.md), avec deux anomalies relevées dans cet export :
  - 3 × `406` sur `evenements?select=ticket_url&spectacle_id=eq.20` : `fetchSpectacleTicketUrl` (`lib/dal/spectacles.ts:130`) utilise `.single()` ; sans événement à venir, PostgREST renvoie `406` (`PGRST116`). L'erreur est déjà filtrée côté code, mais elle génère une ligne de log en `406`. `.maybeSingle()` renverrait `200`.
  - 1 × `401` sur un toggle `configurations_site` à 16:07:40, 3 s après un `auth/v1/token?grant_type=refresh_token` : un admin connecté avec un JWT expiré charge une page publique, la lecture publique part avec son jeton et échoue (fallback `enabled: true`). Un client anonyme sans cookies pour les lectures publiques supprime ce cas.
- **Tâche close.** Le suivi du quota sur 30 jours (objectif < 0,3 Go) se fait passivement dans Supabase → Usage → Log Ingestion.
