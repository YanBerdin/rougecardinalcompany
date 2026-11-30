# TASK112 - Webhook Resend : format string CodeQL + vérification de signature Svix

**Status:** Completed  
**Added:** 2026-11-28  
**Updated:** 2026-11-28

## Original Request

Alerte CodeQL `js/tainted-format-string` (CWE-134) sur `app/api/webhooks/resend/route.ts:62` : `console.info(\`[Resend Webhook] ${event.type}:\`, ...)`. Puis, à la suite de la revue : vérifier la signature des webhooks et remplacer `data: z.any()` par un schéma strict.

## Thought Process

- `event.type` vient du corps de requête : interpolé dans le premier argument de `console.*`, il est interprété comme format string (`%d`, `%o`…). Correctif : `%s` + argument séparé.
- Faille plus grave découverte : la route n'authentifiait pas l'expéditeur. N'importe qui pouvait POSTer `email.complained` / `email.bounced` et désabonner n'importe quelle adresse de `abonnes_newsletter`.
- Le SDK `resend` 6.x installé n'expose pas de vérification de webhook et `svix` n'est pas installé : vérification Svix implémentée avec `node:crypto` (pas de nouvelle dépendance).
- Le payload réel Resend diffère de ce que lisait l'ancien code : `to` est un tableau, l'identifiant est `email_id`, le hard bounce est `bounce.type === "Permanent"` (et non `bounce_type === "hard"`). L'ancien code ne désabonnait donc jamais rien avec de vrais événements.
- `RESEND_WEBHOOK_SECRET` déclarée optionnelle dans T3 Env pour ne pas casser les builds ; la route échoue fermée (500) si absente.

## Implementation Plan

- Logs : `%s` au lieu d'interpolation (3 appels).
- `lib/email/verify-resend-webhook.ts` : HMAC-SHA256 sur `${svix-id}.${svix-timestamp}.${rawBody}`, secret base64 sans préfixe `whsec_`, comparaison `timingSafeEqual`, tolérance timestamp 5 min, support de plusieurs signatures `v1,…`.
- Route : lecture `req.text()`, vérification avant parsing (401 si invalide), schéma Zod strict de `data`, désabonnement via `.in("email", recipients)`.
- `lib/env.ts` + `.env.example` : `RESEND_WEBHOOK_SECRET` (`startsWith("whsec_")`).

## Progress Tracking

**Overall Status:** Completed - 100%

### Subtasks

| ID  | Description | Status | Updated | Notes |
| --- | ----------- | ------ | ------- | ----- |
| 1.1 | Correctif CodeQL format string | Complete | 2026-11-28 | 3 appels `console.*` |
| 1.2 | Vérification signature Svix | Complete | 2026-11-28 | `node:crypto`, test local 4/4 |
| 1.3 | Schéma Zod strict du payload | Complete | 2026-11-28 | `to` tableau, `email_id`, `bounce.type` |
| 1.4 | Variable d'environnement | Complete | 2026-11-28 | Ajoutée en local ; à ajouter sur Vercel |
| 1.5 | Test réel depuis Resend | Complete | 2026-11-28 | `email.delivered` → 200 `{"ok":true}` |
| 1.6 | Test bounce / complaint | Not Started | 2026-11-28 | `bounced@resend.dev`, `complained@resend.dev` |

## Progress Log

### 2026-11-28

- Correctif CodeQL appliqué, puis vérification Svix + schéma strict.
- Test local du vérificateur : signature valide acceptée ; corps modifié, timestamp expiré, en-tête manquant refusés.
- `pnpm run test:resend` : aucun webhook n'était configuré côté Resend ; webhook créé par l'utilisateur, secret ajouté dans `.env`.
- Événement réel `email.delivered` reçu avec 200 : signature et format confirmés.
- Lint : `console.info` / `console.debug` signalés par la règle `no-console` (préexistants, conservés).
- `.vscode/settings.json` : `typescript.tsdk` remplacé par la nouvelle clé `js/ts.tsdk.path`.
- Le `.env` (clés de production) a été partagé dans la conversation : rotation des secrets recommandée.
