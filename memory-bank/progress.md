# Progression du projet

**Dernière mise à jour :** 2027-01-01

Ce fichier synthétise l’état des tâches récentes. Les comptes rendus détaillés conservés avant compaction sont disponibles dans [l’archive complète](archive/progress/2026-08-20-before-compaction.md).

## Terminées récemment

### TASK116 — Région des fonctions Vercel

- **Statut :** terminé (2026-12-13).
- **Fait :** `vercel.json` avec `"regions": ["dub1"]` (Supabase en `eu-west-1`). Home en 342 ms de `durationMs` à chaud (contre 1,5 s en `iad1`), 2-4 s à froid. Toggle admin et newsletter testés sans régression.
- **Suite :** démarrages à froid → cache des lectures publiques (TASK117). Constats hors périmètre : première adresse de test sur la liste de suppression Resend (nouvelle adresse : envoi OK), e-mail du destinataire loggé en clair (`lib/email/actions.ts`), lien admin `/admin/settings` en `404`.
- **Détails :** [TASK116](tasks/tasks-completed/TASK116-vercel-function-region-dub1.md)

### TASK115 — Volume de logs Supabase

- **Statut :** terminé (2026-12-12).
- **Fait :** cause trouvée (Sentry Uptime Monitoring sur `/` toutes les 60 s, home en `force-dynamic` → 17 requêtes PostgREST par check) ; sonde `/api/health` sans accès base ; moniteur redirigé. −93 % mesuré sur 6 h 38 (trafic réel seul).
- **Suite :** cache des lectures publiques dans TASK117 ; quota 30 j à surveiller (< 0,3 Go).
- **Détails :** [TASK115](tasks/tasks-completed/TASK115-reduction-volume-logs-supabase.md)

### TASK113 — Avertissements React Compiler

- **Statut :** terminé (2026-11-30).
- **Fait :** `form.watch()` → `useWatch` ; `set-state-in-effect` corrigé dans ~30 composants (`useSyncedState`, props directes, `useSyncExternalStore`, resets au rendu) ; scripts `test:spectacles:crud` (9/9) et `test:spectacles:dal` (6/6). Guide CRUD v1.2.
- **Reste à faire :** test manuel de MediaLibraryPicker et du carousel ; `no-console` hors périmètre.
- **Détails :** [TASK113](tasks/TASK113-react-compiler-lint-cleanup.md)

### TASK112 — Webhook Resend : signature Svix

- **Statut :** terminé (2026-11-28).
- **Fait :** correctif CodeQL format string ; vérification de signature Svix ; schéma Zod strict aligné sur le vrai payload Resend ; `RESEND_WEBHOOK_SECRET` dans T3 Env. Test local 4/4 et événement réel `email.delivered` reçu en 200.
- **Reste à faire :** variable sur Vercel ; tests bounce / complaint ; rotation des secrets exposés.
- **Détails :** [TASK112](tasks/TASK112-resend-webhook-signature.md)

### SEC-2026-11-27 — Audit npm et configuration MCP

- **Statut :** terminé (2026-11-27).
- **Fait :** 10 avis modérés corrigés (Next.js 16.4.6, overrides `glob` / `minimatch`) ; audit propre, type-check, lint et 164 tests réussis. Configuration MCP déplacée dans `.mcp.json`, URL GitHub MCP corrigée.
- **CI :** workflow E2E épinglé sur `ubuntu-24.04` ; 7 checks verts sur `develop`, mergé sur `master`.
- **Reste à faire :** un `next build` local ; vérifier la reconnexion du serveur `github` MCP.

### TASK111 — Incident 504 production

- **Statut :** terminé (2026-11-04).
- **Fait :** diagnostic (logs Vercel, PostgREST, Postgres), `Restart project` Supabase, timeout 5 s sur `/rest/v1/` dans `supabase/server.ts`.
- **Détails :** [TASK111](tasks/TASK111-incident-504-postgrest-pool.md)

## En cours

### TASK121 — Nettoyage des routes de développement

- **Statut :** en cours.
- **Déjà fait :** routes désactivées en local, build et tests réussis.
- **Reste à faire :** PR, déploiement, contrôle en production, second lot.

### TASK120 — Purge automatique RGPD (pg_cron, Vault)

- **Statut :** en cours (PR #38).
- **Déjà fait :** migration réécrite avec Vault ; 158 migrations rejouées en local ; staging installé et validé, passage automatique du 2026-12-31 compris.
- **Reste à faire :** installer en production, fusionner la PR.
- **Détails :** [TASK120](tasks/TASK120-purge-automatique-pg-cron-vault.md)

### TASK110 — Jetons de session dans les logs

- **Statut :** en cours.
- **Déjà fait :** trois blocs de diagnostic du middleware commentés ; `beforeSend` + `beforeBreadcrumb` Sentry serveur et edge ; règle ESLint `no-console` ; checklist OWASP. Type-check, tests Sentry 5/5 et lint (0 erreur) réussis.
- **Reste à faire :** invalider les sessions admin, vérifier les accès aux logs (Vercel, Sentry), supprimer définitivement les blocs commentés.
- **Détails :** [TASK110](tasks/TASK110-sessionTokensLeakInLogs.md)

### TASK200 — Migration Sharp / nft

- **Statut :** en cours.
- **Déjà validé :** Next.js et eslint-config-next 16.4.3, Sharp 0.35.5, `@sentry/nextjs` 10.76.2, audit sans vulnérabilité connue, type-check, 159 tests unitaires et build Next.js 16.4.3 avec traces Sharp 0.35.5 / libvips 8.18.7 (2026-10-25). Les validations antérieures des manifests `.nft.json` et de la preview Vercel restent valides avec le workaround.
- **Reste à faire :** diagnostiquer le blocage local du hook Sentry `runAfterProductionCompile`, exécuter les E2E avec Supabase local, tester Sharp après cold start, valider upload/thumbnail/régénération, puis retirer isolément le workaround de tracing.
- **Détails :** [TASK200](tasks/TASK200-migration-correctif-upstream-sharp-nft.md)

### TASK107 — Sitemap production

- **Statut :** en cours.
- **Déjà validé :** `/sitemap.xml` répond `200 OK`, fournit un XML valide avec 9 URLs publiques, et `robots.txt` pointe vers l’URL canonique.
- **Reste à faire :** soumettre à nouveau le sitemap dans la propriété Search Console `https://compagnie-rouge-cardinal.fr/`, puis attendre le nouveau crawl.
- **Détails :** [TASK107](tasks/TASK107-sitemap-404.md)

## Planifiées

- **TASK117 :** cache des lectures publiques (client anonyme sans cookies, toggles groupés, retrait de `force-dynamic`), suite de TASK115.
- **TASK118 :** masquer les adresses e-mail dans les logs, corriger le lien admin `/admin/settings` (`404`), traiter `email.suppressed` dans le webhook Resend (constats de TASK116).
- **TASK109 :** garde-fou du dernier admin planifié ; libellés de rôles du formulaire d'invitation corrigés.
- **TASK108 :** durcir les en-têtes HTTP, ajouter leur validation automatisée et supprimer obligatoirement `'unsafe-inline'` dans une phase CSP stricte différée.
- **TASK105 :** créer le profil admin manquant en production.
- **TASK103 :** retirer le grant `authenticated` résiduel de `cleanup_expired_audit_logs()`.
- Les détails et critères sont centralisés dans [l’index des tâches](tasks/_index.md).

## Réalisations récentes

- **FIX-2026-10-25 / régression Zod 4.6 :** la montée Zod 4.1 → 4.6.7 de SEC-2026-10-25 cassait la production (pages détail spectacle « Evènement introuvable ») et 6 E2E (ADM-SPEC-004/005/006/009, ADM-HERO-003/007). Deux changements de comportement : une clé `z.unknown()` absente est désormais rejetée (`SpectacleDbSchema.search_vector`, non sélectionnée, faisait renvoyer `null` à `fetchSpectacleById` / `fetchSpectacleBySlug`) ; `.partial()` sur un schéma raffiné lève une exception (`HeroSlideInputSchema.partial()` bloquait toute mise à jour de slide). Correctifs : `search_vector` en `.optional()`, nouveau `HeroSlideUpdateSchema` (base sans refine + `.partial()` + refines réappliqués). Seul schéma raffiné utilisé avec `.partial()` (vérifié au runtime sur les 15 schémas concernés). Type-check et 36 tests de schémas réussis ; E2E non relancés localement (Docker absent). Les hausses de timeout E2E du commit `8f24806` ont été annulées : elles ne traitaient pas la cause.

- **SEC-2026-10-25 / TASK200 :** 44 avis `pnpm audit` corrigés (4 critiques : 3 RCE Next.js, contournement du middleware via le tunnel Sentry). Next.js et eslint-config-next 16.4.3, `@sentry/nextjs` 10.76.2, Sharp 0.35.5, Zod 4.6.7, Vite 8.3.5, Vitest 4.1.12 ; overrides relevés pour brace-expansion, js-yaml, markdown-it, katex, source-map-js, postcss-selector-parser et fast-uri. Audit propre, type-check et 159 tests unitaires réussis. `eslint-plugin-react-hooks` 7.1.1 (tiré par eslint-config-next 16.4.3) bloquait la CI : `set-state-in-effect` passé en `warn` (pattern CRUD de synchronisation props → state), lecture de ref pendant le rendu corrigée dans `SpectacleCarousel`. CI GitHub verte, branche `fix/deps-security-2026-10-25` mergée sur `master`.

- **Fix typage `as any` (2026-10-24) :** suppression des 4 `as any` du champ image admin et de la médiathèque. `ImageFieldProvider` lit l'erreur via `form.getFieldState()` ; le générique du formulaire effacé par le contexte passe par `as unknown as` documenté (`ImageFieldProvider`, `useImageFieldContext`) ; `listMediaItems()` déclare `thumbnail_path` et rend `is_used_public` / `usage_locations` obligatoires, ce qui supprime le cast dans `listMediaItemsAction()`. Type-check, lint, création de membre avec téléversement et `/admin/media/library` validés.
- **Fix page détail spectacle :** lieu, billetterie et tarifs absents pour un événement déjà commencé ; les requêtes de `lib/dal/spectacles.ts` utilisent désormais le critère de l'agenda (`date_fin >= now`, ou `date_debut >= now` si `date_fin` est null).
- **SEC-2026-09-21 / TASK200 :** quatre vulnérabilités corrigées, dont deux RCE critiques Next.js ; `pnpm audit` est propre après passage à Next.js 16.3.3 et Sharp 0.35.4.
- **TASK106 :** correction locale CodeQL XSS sur l’acceptation d’invitation ; validation URL, type-check et tests du validateur réussis.
- **TASK104 :** résolution du 500 Sharp/Vercel et correction des vulnérabilités Dependabot ; déploiement production validé.
- **TASK101 :** réorganisation drag-and-drop des articles de presse, migrations et tests validés.
- **TASK100 :** coordonnées dynamiques sur la page Contact, alimentées par la configuration publique.

## Blocages et actions manuelles

- TASK110 : changer le mot de passe admin, supprimer ses sessions Supabase, vérifier « Secure password change », les log drains et membres Vercel, la 2FA Vercel/GitHub et les breadcrumbs Sentry.
- Le hook Sentry `runAfterProductionCompile` est resté bloqué après une compilation Next.js réussie ; le build local a été interrompu avant sa terminaison complète.
- Après déploiement du correctif Zod 4.6 : vérifier en production une page détail spectacle et la mise à jour d'un hero slide, puis confirmer la CI E2E verte.
- Les E2E de la remédiation du 2026-09-21 nécessitent le démarrage de Supabase local.
- Search Console doit rafraîchir son état après la nouvelle soumission du sitemap.
- Le test de protection contre les mots de passe compromis reste dépendant de l’activation de l’option Supabase Pro.
- Le secret CI `INVARIANT_DB_URL` doit être configuré pour le workflow de vérification des rôles.
- Les avertissements Browserslist sont connus et non bloquants ; le lint peut rester affecté par la fixture E2E indépendante documentée dans l’archive.

## Références

- [Contexte actif](activeContext.md)
- [Index des tâches](tasks/_index.md)
- [Archive complète de l’ancien progress.md](archive/progress/2026-08-20-before-compaction.md)
- [Index des archives](archive/progress/README.md)

## Règle de maintenance

Garder ici les tâches en cours, les derniers résultats utiles et les blocages actionnables. Déplacer les détails d’implémentation dans les fichiers de tâches ou les rapports `doc/`. Archiver les anciennes synthèses lors d’une prochaine compaction.
