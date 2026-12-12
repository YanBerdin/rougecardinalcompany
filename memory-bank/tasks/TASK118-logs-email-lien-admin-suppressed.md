# TASK118 - E-mails en clair dans les logs, lien admin `/admin/settings`, événement `email.suppressed`

**Status:** Pending
**Added:** 2026-12-13
**Updated:** 2026-12-13

## Original Request

Traiter trois constats relevés pendant les tests de non-régression de [TASK116](tasks-completed/TASK116-vercel-function-region-dub1.md) (exports Vercel du 2026-12-12, 22:56 et 23:03 UTC).

## Constat

1. **Adresse e-mail du destinataire en clair dans les logs Vercel**
   - `lib/email/actions.ts:46` : `console.log(\`[Email] Sending to ${emailTo}: ${emailSubject}\`)` dans `sendEmail` (newsletter, contact…).
   - `lib/email/actions.ts:98` : `Sending to ${recipientEmail}` (et `Redirecting from ${params.email}` en dev) dans l'envoi des invitations.
   - Donnée personnelle (RGPD) conservée dans les logs Vercel et potentiellement envoyée à Sentry. Même famille de problème que [TASK110](TASK110-sessionTokensLeakInLogs.md).
   - Accessoire : `lib/email/actions.ts:95` contient une adresse personnelle en dur comme fallback de `EMAIL_DEV_REDIRECT_TO` (dev uniquement).
2. **Lien admin « Paramètres » en `404`**
   - `components/admin/AdminSidebar.tsx:156` : `href: "/admin/settings"`, mais aucune page `app/(admin)/admin/settings/` n'existe. Le clic (et le prefetch du lien) renvoie `404`.
3. **`email.suppressed` non traité par le webhook Resend**
   - `app/api/webhooks/resend/route.ts` : l'événement tombe dans le `default` (`console.debug("[Resend Webhook] Unhandled: %s")`).
   - Resend accepte l'envoi puis le bloque si l'adresse est sur sa liste de suppression (rebond ou plainte antérieurs). L'abonné reste actif dans `abonnes_newsletter` alors qu'il ne recevra jamais rien.
   - Contre-test du 2026-12-12 : avec une nouvelle adresse, `email.sent` normal. Seule l'adresse supprimée est concernée.

## Thought Process

- **Logs** : masquer l'adresse plutôt que la supprimer du log, pour garder un minimum de diagnostic (ex. `y***@domaine.fr`), ou ne logger que l'identifiant Resend (`result.data.id`), qui suffit pour retrouver l'envoi dans le tableau de bord Resend. Vérifier s'il existe déjà un helper de masquage (`lib/sentry/scrub-sensitive.ts`, TASK110) avant d'en écrire un.
- **Fallback en dur** : le remplacer par une erreur explicite ou par `env.EMAIL_CONTACT` si `EMAIL_DEV_REDIRECT_TO` manque.
- **Lien admin** : retirer l'entrée de la barre latérale (la plus simple), ou la rediriger vers une page existante (`/admin/site-config`). Pas de page « Paramètres » prévue à ce jour.
- **`email.suppressed`** : le traiter comme `email.bounced` permanent, c'est-à-dire `unsubscribe(event.data.to, "suppressed")`. Vérifier d'abord la forme exacte du payload Resend pour cet événement et l'ajouter au schéma Zod strict (`ResendWebhookSchema`, TASK112) s'il diffère.

## Implementation Plan

1. Masquer ou retirer les adresses dans les `console.log` de `lib/email/actions.ts` (lignes 46 et 98) ; retirer le fallback en dur ligne 95.
2. Retirer ou corriger le lien « Paramètres » de `AdminSidebar.tsx`.
3. Ajouter `case "email.suppressed"` dans le webhook Resend avec désabonnement (`reason: "suppressed"`) ; test unitaire du handler si un test existe pour le webhook.
4. Validation : `pnpm type-check`, `pnpm lint`, `pnpm test:unit` ; contrôle d'un envoi réel dans les logs Vercel (plus d'adresse en clair).

## Critères d'acceptation

- [ ] Aucune adresse e-mail en clair dans les logs Vercel lors d'un envoi (newsletter, contact, invitation)
- [ ] Plus d'adresse personnelle en dur dans le code
- [ ] La barre latérale admin ne contient plus de lien vers une page `404`
- [ ] Un `email.suppressed` désabonne l'adresse dans `abonnes_newsletter`

## Progress Tracking

**Overall Status:** Not Started - 0 %

| ID | Description | Status | Updated | Notes |
| --- | --- | --- | --- | --- |
| 1.1 | Masquer les adresses dans les logs e-mail | Not Started | 2026-12-13 | `lib/email/actions.ts:46`, `:98` |
| 1.2 | Retirer le fallback d'adresse en dur | Not Started | 2026-12-13 | `lib/email/actions.ts:95` |
| 2.1 | Corriger le lien « Paramètres » | Not Started | 2026-12-13 | `AdminSidebar.tsx:156` |
| 3.1 | Traiter `email.suppressed` dans le webhook | Not Started | 2026-12-13 | Vérifier le payload |
| 4.1 | Validation | Not Started | 2026-12-13 | |

## Progress Log

### 2026-12-13

- Tâche créée à partir des constats hors périmètre de TASK116.
