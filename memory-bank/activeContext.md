# Contexte actif

**Dernière mise à jour :** 2027-01-02

Ce fichier est un tableau de bord opérationnel. L’historique détaillé est conservé dans [l’archive complète](archive/active-context/2026-08-20-before-compaction.md).

## Incident récent

### TASK121 — Nettoyage des routes de développement (2027-01-01)

- **Statut :** lot 1 en production (PR #39, 2027-01-02) ; lot 2 en cours de livraison.
- **Fait :** routes de développement désactivées en conservant leur code ; inscription et changement de mot de passe redirigés vers `/` ; commande `test:email` retirée.
- **Vérifié :** type-check, lint, 211 tests, build, routes sur un serveur local.
- **Prochaine action :** déployer le second lot et le contrôler en production.

### TASK120 — Purge automatique RGPD en panne (2026-12-30)

- **Statut :** en place en staging et en production ; PR #38 fusionnée.
- **Cause :** en staging, la tâche `pg_cron` appelait l'extension `http`, non installée. En production, ni `pg_cron` ni la fonction `scheduled-cleanup` ne sont en place : aucune purge n'a jamais eu lieu.
- **Correctif :** `net.http_post` (pg_net), URL et jeton lus dans Supabase Vault.
- **Vérifié :** en staging, lancement manuel puis passage automatique du 2026-12-31 réussis ; 6 257 statistiques expirées supprimées.
- **Production (2027-01-02) :** installée et lancée à la main, 1 226 statistiques supprimées. Il manquait `execute` à `service_role` sur les fonctions `cleanup_*` (migration `20270102011500`).
- **Passage automatique en production :** réussi le 2027-01-02 à 02:00 UTC ; tâche terminée.
- **Référence :** [TASK120](./tasks/TASK120-purge-automatique-pg-cron-vault.md)

### Audit des dépendances (2026-12-25)

- **Statut :** corrigé en local ; `pnpm audit` passe de 11 vulnérabilités (1 critique, 3 hautes, 7 modérées) à 0.
- **Correctif :** `vite` ^8.4.6 (faille critique corrigée dès 8.3.7) ; overrides `es-toolkit` ≥ 1.53.1 (`recharts`), `postcss-selector-parser` ≥ 7.1.8, `semver` 6.3.2 / 7.8.6, `html-to-text>htmlparser2` 12.x (apporte `domutils` 4.x).
- **À surveiller :** `htmlparser2` 12 est ESM uniquement et sort de la plage déclarée par `html-to-text` (rendu texte des e-mails). Retirer l'override quand `@react-email/render` embarquera `domutils` ≥ 4.1.0.
- **Vérifié :** rendu HTML et texte des 3 templates identique avant/après, type-check, lint, 166 tests, build. `vitest.config.ts` : `import.meta.dirname` (avertissement Vite 8.4).

### Audit des dépendances (2026-12-11)

- **Statut :** terminé ; `pnpm audit` passait de 6 vulnérabilités (1 critique, 3 hautes) à 0.
- **Correctif :** `pnpm.overrides` de `package.json` : `ws` ≥ 8.23.0, `minimatch` ≥ 11.0.10, `cross-spawn` ≥ 7.1.1, `terser` ≥ 5.51.3 (tous transitifs : `eslint`, `supabase-js`, `vite`).
- **Vérifié :** `pnpm audit`, type-check, lint. Tests unitaires ok.

### TASK116 — Région des fonctions Vercel (2026-12-11 → 2026-12-13)

- **Statut :** terminé ; déployé (`2f6055b1`), région `dub1` confirmée (`x-vercel-id: cdg1::dub1::…`). Toggle admin et inscription newsletter testés sans régression.
- **Cause :** fonctions en `iad1` (défaut Vercel), Supabase en `eu-west-1` : ~75 ms par requête PostgREST, ×17 sur la home.
- **Mesure :** home en 342 ms de `durationMs` à chaud (contre 1,5 s en `iad1`), 2-4 s à froid : le moniteur Sentry ne réchauffe plus la fonction de `/`.
- **Constats hors périmètre :** première adresse de test sur la liste de suppression Resend (`email.suppressed`) ; contre-test avec une nouvelle adresse : `email.sent`, envoi OK ; adresse e-mail du destinataire loggée en clair (`lib/email/actions.ts:46`, `:99`) ; lien admin « Paramètres » vers `/admin/settings` en `404` (`components/admin/AdminSidebar.tsx:156`). Suivi dans [TASK118](./tasks/TASK118-logs-email-lien-admin-suppressed.md).
- **Référence :** [TASK116](./tasks/tasks-completed/TASK116-vercel-function-region-dub1.md)

### TASK115 — Volume de logs Supabase (2026-12-11 → 2026-12-12)

- **Statut :** terminé. Sonde `/api/health` déployée (`3ff84ae8`), moniteur Sentry redirigé. Mesure du 2026-12-12 sur 6 h 38 : ~75 lignes/h contre ~1 020/h (−93 %), trafic réel uniquement. Quota 30 j à suivre dans Usage → Log Ingestion (objectif < 0,3 Go).
- **Constat :** 0,841 Go sur 1 Go de Log Ingestion (plan Free) en 30 jours. API Gateway : 17 GET `node` par minute, sans interruption, toujours à la seconde :18.
- **Cause :** Sentry Uptime Monitoring (`SentryUptimeBot/1.0`) appelle `GET /` toutes les 60 s. La home est en `force-dynamic` (commit `7347eb31`), donc chaque check fait un rendu complet : 17 requêtes PostgREST, ~24 500 par jour. Sur 27 min, 28 checks contre 3 visites humaines.
- **Correctif :** `app/api/health/route.ts` (`GET` → `{ status: "ok" }`, `HEAD` → 200, `no-store`, sans Supabase ni cookies), exclue du matcher `proxy.ts`. Test `__tests__/api/health.test.ts`.
- **Suite :** [TASK117](./tasks/TASK117-cache-lectures-publiques.md) (planifiée) : client Supabase anonyme sans cookies, cache taggé des lectures publiques, toggles groupés, `display_toggle_home_team` absent de `pathMap`, bruit `401` / `406`.
- **À noter :** la fonction s'exécute en `iad1` (middleware en `fra1`), rendu médian 1,5 s. Supabase est en `eu-west-1` (Irlande) : 17 allers-retours transatlantiques par rendu. Traité dans TASK116.
- **Référence :** [TASK115](./tasks/tasks-completed/TASK115-reduction-volume-logs-supabase.md)

### TASK114 — Lint ESLint, E2E agenda et diagramme d'architecture (2026-12-11)

- **Statut :** terminé ; `develop` poussé (sauf correctif E2E, commité avec cette mise à jour).
- **Architecture :** diagramme Archify généré (`public/runtime-architecture.png`, intégré au README). `.archify/` (artefacts temporaires) ajouté à `.gitignore`.
- **Lint :** `pnpm lint` plantait (`react-hooks` introuvable) : le bloc de règles de `eslint.config.mjs` n'avait pas de `files`. Ajout de `files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"]` et ignore de `.github/skills/**` et `.archify/**` (code vendored). Lint : 0 erreur.
- **CI E2E :** `ADM-AGENDA-005` échouait car la date en dur `2026-12-01` était passée ; l'agenda public (`lib/dal/agenda.ts`) ne liste que les événements à venir. Le test utilise désormais J+30. Code applicatif inchangé. `ADM-AGENDA-002` garde une date passée (admin uniquement, sans impact).
- **Règle :** pas de dates en dur dans les tests E2E qui vérifient une page publique.
- **Merge :** `develop` → `master` effectué.

### TASK113 — Avertissements React Compiler (2026-11-30)

- **Statut :** terminé ; lint à 0 pour `set-state-in-effect`, `incompatible-library` et `exhaustive-deps`. Restent `no-console` (154) et `no-location-assign` (2), hors périmètre.
- **Fait :** `useWatch` à la place de `form.watch()` ; nouveaux hooks `useSyncedState` et `useMediaQuery` ; corrections au cas par cas (MediaLibraryPicker, dialogs média, carousel, gallery/photo managers). Scripts `test:spectacles:crud` et `test:spectacles:dal` (préload `scripts/lib/next-runtime-stubs.ts`).
- **Vérifié :** `tsc`, lint, Vitest 164 tests. **Reste :** test manuel navigateur de MediaLibraryPicker et du carousel.
- **Référence :** [TASK113](./tasks/TASK113-react-compiler-lint-cleanup.md)

### TASK112 — Webhook Resend non authentifié (2026-11-28)

- **Statut :** terminé ; testé avec un vrai événement `email.delivered` (200).
- **Cause :** alerte CodeQL `js/tainted-format-string` sur les logs, puis faille découverte : `/api/webhooks/resend` ne vérifiait pas la signature, n'importe qui pouvait désabonner une adresse de `abonnes_newsletter`.
- **Correctif :** logs en `%s` ; vérification Svix maison (`lib/email/verify-resend-webhook.ts`, `node:crypto`, tolérance 5 min) ; schéma Zod strict (`to` tableau, `email_id`, `bounce.type === "Permanent"`) ; nouvelle variable `RESEND_WEBHOOK_SECRET` (route en 500 si absente).
- **Reste à faire :** ajouter `RESEND_WEBHOOK_SECRET` sur Vercel ; tester `bounced@resend.dev` et `complained@resend.dev` ; faire tourner les secrets du `.env` partagés dans la conversation.
- **Divers :** `.vscode/settings.json` passe de `typescript.tsdk` à `js/ts.tsdk.path`.
- **Référence :** [TASK112](./tasks/TASK112-resend-webhook-signature.md)

### SEC-2026-11-27 — Audit npm et configuration MCP

- **Statut :** terminé ; CI verte sur `develop` (7 checks), mergé sur `master` le 2026-11-28.
- **Audit :** `pnpm audit` passé de 10 avis modérés (7 Next.js, 1 glob, 2 minimatch) à 0. Next.js et eslint-config-next 16.4.6 ; overrides `glob >=14.0.2` et `minimatch >=11.0.1` (l'ancienne entrée `minimatch >=10.2.3` dupliquée et supprimée).
- **MCP :** configuration déplacée de `.vscode/mcp.json` vers `.mcp.json` (racine, secrets via `${env:…}`). URL du serveur `github` corrigée en `https://api.individual.githubcopilot.com/mcp/` (erreur « Protected resource does not match expected »). Reconnexion à vérifier au redémarrage de la session.
- **CI E2E :** job épinglé sur `ubuntu-24.04` (Playwright 1.57 ne supporte pas Ubuntu 26.04, derrière `ubuntu-latest`). Les autres workflows `ubuntu-latest` (unit-tests, deploy, check-role-invariant, invitation-email-test, copilot-setup-steps, monitor-detect-revoke, detect-revoke-warn, reorder-sql-tests) restent à épingler si besoin.
- **Vérifié :** type-check, lint (0 erreur), 164 tests unitaires. `next build` non relancé.

### TASK111 — 504 production (pool PostgREST bloqué)

- **Statut :** résolu le 2026-11-04.
- **Cause :** PostgREST du projet prod bloqué (`PGRST003`, puis `PGRST002`), Postgres sain. Résolu par `Restart project` (dashboard Supabase).
- **Garde-fou :** timeout 5 s sur les requêtes `/rest/v1/` dans `supabase/server.ts`.
- **Référence :** [TASK111](./tasks/TASK111-incident-504-postgrest-pool.md)

### CI — Weekly Database Backup en échec (2026-11-09)

- **Statut :** corrigé dans `.github/workflows/backup-database.yml`, à valider par un `workflow_dispatch`.
- **Cause :** `ubuntu-latest` pointe vers Ubuntu 26.04, qui n'a pas `postgresql-client-16` (`E: Unable to locate package`).
- **Correctif :** runner épinglé sur `ubuntu-24.04` ; actions passées en `checkout@v7`, `setup-node@v7`, `pnpm/action-setup@v6` (avertissement Node 20 déprécié).
- **Reste à faire :** les autres workflows utilisent encore des actions `@v4` (e2e, copilot-setup-steps, invitation-email-test, detect-revoke-warn, monitor-detect-revoke, reorder-sql-tests).

## Priorités actuelles

### TASK110 — Jetons de session dans les logs

- **Statut :** correctif de code fait, actions manuelles en attente.
- **Objectif :** stopper la fuite de l'en-tête `cookie` (access + refresh tokens) dans les logs du middleware et empêcher sa réapparition.
- **Prochaine action :** changer le mot de passe admin, supprimer ses sessions (`auth.sessions`), vérifier log drains Vercel, 2FA et breadcrumbs Sentry.
- **Référence :** [TASK110](./tasks/TASK110-sessionTokensLeakInLogs.md)

### TASK200 — Sharp / nft

- **Statut :** en cours.
- **Objectif :** valider en production Next.js 16.4.6 (16.4.3 lors de la remédiation), Sharp 0.35.5 et `@sentry/nextjs` 10.76.2 après la remédiation du 2026-10-25 (44 avis, dont 4 critiques).
- **Déjà validé :** audit sans vulnérabilité connue, type-check, 159 tests unitaires et build Next.js 16.4.3 (traces `.nft.json` avec `libvips-cpp.so.8.18.7` et `sharp-linux-x64-0.35.5.node`).
- **Prochaine action :** diagnostiquer le hook Sentry post-compilation, puis tester Sharp après cold start Vercel et valider les parcours upload, thumbnail et régénération.
- **Référence :** [TASK200](./tasks/TASK200-migration-correctif-upstream-sharp-nft.md)

### TASK107 — Sitemap

- **Statut :** en cours.
- **Objectif :** finaliser le sitemap du site public.
- **Prochaine action :** vérifier la configuration Search Console et confirmer l’indexation après déploiement.
- **Référence :** [TASK107](./tasks/TASK107-sitemap-404.md)

## Actions planifiées

- **TASK109 :** garde-fou du dernier admin (Phase 1) ; fenêtre de révocation JWT acceptée pour un admin unique. Voir [TASK109](./tasks/TASK109-roleRevocationLatency.md).
- **TASK108 :** établir la baseline HTTP puis durcir la CSP statique ; la suppression de `'unsafe-inline'` par nonce ou alternative stricte reste une tâche obligatoire différée. Voir [TASK108](./tasks/TASK108-securityHeadersHardening.md).
- **TASK105 :** reprendre selon les critères indiqués dans [l’index des tâches](tasks/_index.md).
- **TASK103 :** reprendre selon les critères indiqués dans [l’index des tâches](tasks/_index.md).

## Décisions récentes à retenir

- Les lectures de données passent par les Server Components et le DAL.
- Les mutations internes passent par des Server Actions validées et autorisées, avec revalidation côté action.
- Les accès Supabase utilisent le pattern SSR `getAll()` / `setAll()` et `getClaims()` pour les contrôles rapides.
- Le schéma déclaratif dans `supabase/schemas/` reste la source de vérité pour les changements de base de données.
- Les archives de contexte sont conservées séparément afin de garder ce fichier court et utile au démarrage d’une session.
- Un événement « à venir ou en cours » se filtre par `date_fin >= now` (ou `date_debut >= now` si `date_fin` est null), pas par `date_debut` seul ; helper `upcomingOrOngoingFilter()` dans `lib/dal/spectacles.ts`.
- Aucun `as any` : corriger le type source (ex. type de retour du DAL aligné sur le schéma Zod) ; si un générique est effacé par un contexte React, utiliser `as unknown as X` avec un commentaire d'une ligne.
- Zod ≥ 4.6 : ne jamais appeler `.partial()` / `.pick()` / `.omit()` sur un schéma contenant `.refine()` (exception runtime) ; garder un `z.object` de base et réappliquer les refines (modèle : `HeroSlideUpdateSchema`). Toute clé `z.unknown()` / `z.any()` pouvant manquer doit être `.optional()`. Après une montée de Zod, relancer les E2E admin de mise à jour avant de merger.
- Ne jamais journaliser l'en-tête `cookie` / `authorization`, un JWT, un refresh token ou des claims complets, quel que soit le niveau `console.*`. `no-console` est bloquant sur `proxy.ts`, `supabase/*.ts` et `lib/auth/**` ; Sentry nettoie en-têtes et breadcrumbs via `lib/sentry/scrub-sensitive.ts`.
- React Compiler : jamais de `setState` synchrone dans un `useEffect` ni de `form.watch("x")`. Utiliser `useSyncedState`, une dérivation au rendu ou `useWatch` (table des patterns dans `systemPatterns.md`).
- Le rôle `user` n'a aucun accès au backoffice (pas de rôle « lecture seule »). JWT signés en ES256 : `getClaims()` vérifie localement.

## Références rapides

- [Progression du projet](progress.md)
- [Index des tâches](tasks/_index.md)
- [Patterns système](systemPatterns.md)
- [Contexte technique](techContext.md)
- [Brief projet](projectbrief.md)
- [Archive complète de l’ancien contexte](archive/active-context/2026-08-20-before-compaction.md)
- [Index des archives](archive/active-context/README.md)

## Règle de maintenance

Ajouter ici uniquement les tâches actives, les décisions encore applicables et les prochaines actions immédiates. Déplacer les comptes rendus détaillés dans les fichiers de tâches, `progress.md` ou l’archive mensuelle.
