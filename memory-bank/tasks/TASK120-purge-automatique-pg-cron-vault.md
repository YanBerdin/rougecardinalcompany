# TASK120 - Rétablir la purge automatique (pg_cron, pg_net, Vault)

**Status:** Completed
**Added:** 2026-12-30
**Updated:** 2027-01-02

## Original Request

Analyser la PR #38, qui corrige la tâche planifiée de purge RGPD, puis la rendre applicable en staging et en production.

## Contexte

- La tâche `daily-data-retention-cleanup` (02:00 UTC) appelle l'Edge Function `scheduled-cleanup`, qui purge les données expirées (TASK053).
- **Staging** : elle échouait chaque nuit. Elle utilisait `extensions.http_post`, de l'extension `http`, qui n'est pas installée. Dernières purges enregistrées avant la correction : 2026-03-17.
- **Production** : aucune purge n'a jamais eu lieu. `pg_cron` n'y est pas installé et la fonction n'y est pas déployée.

## Thought Process

- La première version de la PR utilisait des placeholders à remplacer à la main. Elle aurait été marquée comme appliquée sans effet en production, et le jeton serait resté en clair dans `cron.job`.
- Version retenue : l'URL et le jeton sont lus dans Supabase Vault à chaque exécution. Le fichier est identique pour tous les projets.
- `select … into strict` fait échouer l'exécution si un secret manque. Sans cela, `pg_net` accepte des en-têtes vides et la tâche paraît réussie.
- `succeeded` dans `cron.job_run_details` signifie seulement que la requête est partie. La réponse est dans `net._http_response`, conservée 6 h.
- La fonction doit être déployée avec `--no-verify-jwt`, car `CRON_SECRET` n'est pas un JWT.

## Progress Tracking

**Overall Status:** Completed - 100%

### Subtasks

| ID | Description | Status | Updated | Notes |
| --- | --- | --- | --- | --- |
| 1.1 | Réécrire la migration avec Vault | Complete | 2026-12-30 | `20261230180000_fix_scheduled_cleanup_cron_job.sql` |
| 1.2 | Corriger `deploy-edge-function.sh`, `01_extensions.sql`, `migrations.md` | Complete | 2026-12-30 | Commits `d9adf9e8`, `6f29db87` |
| 1.3 | Tester en local, sur des bases jetables | Complete | 2026-12-30 | 158 migrations rejouées, une seule tâche créée |
| 1.4 | Installer et tester en staging | Complete | 2026-12-30 | Lancement manuel : HTTP 200, 4 purges réussies |
| 1.5 | Contrôler le premier passage automatique en staging | Complete | 2026-12-31 | 02:00 UTC : HTTP 200, 4 purges réussies |
| 1.6 | Installer en production | Complete | 2027-01-02 | Lancement manuel : HTTP 200, 1 226 statistiques supprimées |
| 1.7 | Fusionner la PR #38 | Complete | 2027-01-02 | `b03de175` |
| 1.8 | Contrôler le premier passage automatique en production | Complete | 2027-01-02 | 02:00 UTC : HTTP 200, 4 purges réussies |

## Progress Log

### 2026-12-30

- PR #38 analysée, puis réécrite avec Vault et poussée sur `vibe/fix-cron-purge-cb1081`. CI verte.
- Staging : nouveau `CRON_SECRET`, fonction redéployée, secrets Vault `project_url` et `cron_secret` créés, migration appliquée. `20260722145109`, absente de l'historique du staging, a été appliquée en même temps.
- Purge lancée à la main avec l'accord du propriétaire : 6 257 statistiques de plus de 90 jours supprimées, 161 conservées. Rien à supprimer dans les trois autres tables.
- Commande de production corrigée dans la procédure : avec `--linked`, la CLI vise le projet lié (staging), même avec `SUPABASE_ENV=production`. Utiliser `--remote=<ref>`.

### 2026-12-31

- Session documentée dans le memory-bank et dans l'audit du 2026-12-29.
- Premier passage automatique en staging réussi à 02:00 UTC (0 ligne à supprimer). `check_retention_health` ne signale plus que `data_retention_audit`.
- `index.ts` : instructions de déploiement mises à jour (`2e121e51`). CI de la PR verte.

### 2027-01-01

- Production inchangée : `pg_cron` absent, migration non appliquée, fonction non déployée, 1 226 statistiques de plus de 90 jours.
- Passage du 2027-01-01 en staging non contrôlé : accès refusé (403).

### 2027-01-02

- Passage du 2027-01-01 en staging contrôlé : réussi.
- Production installée avec l'accord du propriétaire : secret, fonction, Vault, migration `20261230180000`.
- Premier lancement en échec (`42501`) : `service_role` n'avait pas `execute` sur les fonctions `cleanup_*`. Corrigé par `20270102011500`, appliquée aux deux bases (`a4ae88ba`).
- Second lancement réussi : 1 226 statistiques supprimées, 905 conservées.
- Export préalable dans `~/exports-rgpd/` : données expirées, à supprimer après vérification.

## Points à surveiller

- **Suppression définitive en production** : 1 225 statistiques de plus de 90 jours au 2026-12-30.
- **Intégration GitHub de Supabase** : elle s'exécute sur `master`, mais rien ne prouve qu'elle applique les migrations. Appliquer la migration à la main avant de fusionner évite toute surprise.
- **Accès au staging** : le `SUPABASE_ACCESS_TOKEN` de `.env` et `.env.local` n'ouvre que la production. Le staging a été atteint avec la session `supabase login`, variable retirée de l'environnement.

## Hors périmètre

Défauts 4 à 6 du § 4.1 de l'[audit](../../doc/AUDIT-COMPORTEMENTS-NON-TESTES-2026-12-29.md) : journaux gardés environ 180 jours, abonnés sans filtre `subscribed = false`, historique des purges jamais purgé. Ce dernier explique le `has_health_issues: true` renvoyé par la fonction.
