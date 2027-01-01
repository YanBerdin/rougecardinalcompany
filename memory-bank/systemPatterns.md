# System Patterns

**Last Updated**: 2026-10-28

## Database Infrastructure

- **SGBD** : PostgreSQL 17.6.1.063 (Supabase Cloud)
- **Hébergement** : Supabase Cloud
- **Dernière mise à jour** : 2026-01-08 (upgrade depuis 17.4.1.069)
- **Extensions actives** : pgcrypto, pg_trgm, unaccent, citext
- **Historique versions Postgres** :
  - 2026-01-08 : Upgrade vers 17.6.1.063 (correctifs sécurité)
  - Précédent : 17.4.1.069

---

### Architecture et patterns observés dans le projet

- App Router Next.js 16 (app/) pour pages et layouts.
- Pattern **Smart/Dumb** components: containers server-side pour la data, composants clients pour l'interactivité.
- DAL pattern recommandé: `lib/dal/` pour centraliser l'accès à la base (server-only modules).
- **DAL SOLID Pattern (Nov 2025)**: Tous les DAL retournent `DALResult<T>`, helpers centralisés dans `lib/dal/helpers/`.
- **Handler Factorization Pattern (Dec 2025)**: Logique partagée dans `lib/actions/*-server.ts`, réutilisée par API Routes et Server Actions.
- **ImageField Compound Component Pattern (Mar 2026)**: Remplace `ImageFieldGroup` (supprimé). API composable `ImageField.Provider / .SourceActions / .Preview / .AltText`. 10 consommateurs migrés.
- **Upload Générique Pattern (Dec 2025, hardened Feb 2026)**: `uploadMediaImage(formData, folder)` configurable par entité, magic bytes MIME, sanitize filename.
- **T3 Env Pattern (Dec 2025)**: Variables d'environnement type-safe avec validation Zod au démarrage via `lib/env.ts`.
- **Embla Carousel Pattern (Feb 2026)**: Carousel galerie spectacle avec branching 0/1/2+, scale tween, autoplay, WCAG (44px targets, `prefers-reduced-motion`).
- **`buildMediaPublicUrl` Helper Pattern (Feb 2026)**: Helper sync centralisé dans `lib/dal/helpers/media-url.ts` pour construire les URLs publiques Supabase Storage (T3 Env, évite les doublons).
- **Compound Components Composition Pattern (Mar 2026)**: Pattern `{ state, actions, meta }` Context Provider + compound sub-components. Utilisé dans 6 features : agenda (public), media library (admin), media details (admin), ImageField (admin), newsletter (public), compagnie (public). React 19 `use()` dans les sous-composants.
- **Role-Based Auth Guard Pattern (TASK076, Mar 2026 ; durci TASK096, Mai 2026)**: Hiérarchie `user < editor < admin`. Guards dans `lib/auth/roles.ts` (+ `role-helpers.ts`) : `requireMinRole()` (throw), `requireBackofficeAccess()` (editor+), `requireAdminOnly()` (admin), `requireBackofficePageAccess()` / `requireAdminPageAccess()` (redirect `/auth/login`). Rôle lu depuis `app_metadata` du JWT signé via `getClaims()` (jamais `user_metadata`). `lib/auth/is-admin.ts` supprimé (TASK096).
- **`dalSuccess()` / `dalError()` Factory Pattern (Mar 2026)**: Fonctions factory type-safe pour `DALResult<T>`, avec `HttpStatusCode` optionnel. Remplacent les littéraux `{ success: true, data }` dans 20+ DAL.
- **`withDisplayToggle` RSC Helper (Mar 2026)**: Async RSC helper qui skip rendu + fetch si toggle DB désactivé. `lib/utils/with-display-toggle.tsx`.
- **`SECTION_RENDERERS` Map Pattern (Mar 2026)**: `Record<string, ComponentType>` pour dispatch de sections par `kind`, élimine switch/if-else. Premier usage : `public-site/compagnie`.
- **Sécurité**: combinaison GRANT (table-level) + RLS (policies) requise — ne pas considérer RLS comme substitut au GRANT.
- **Session-Safe Logging Pattern (TASK110, Oct 2026)**: Ne jamais journaliser l'en-tête `cookie` / `authorization`, un JWT, un refresh token ou des claims complets (tous niveaux `console.*`, pas seulement `log`). ESLint `no-console` (autorise `error`/`warn`) bloquant sur `proxy.ts`, `supabase/*.ts`, `lib/auth/**`. Sentry serveur + edge : `beforeSend: scrubSensitiveHeaders`, `beforeBreadcrumb: dropSensitiveConsoleBreadcrumb` (`lib/sentry/scrub-sensitive.ts`).
- **RLS display_toggle Pattern (Mar 2026)**: Les clés `display_toggle_*` dans `configurations_site` doivent être lisibles par anon+authenticated. La policy SELECT doit inclure `key like 'display_toggle_%'` en plus de `key like 'public:%'`. GRANT SELECT requis. Le fallback `{ enabled: true }` dans le DAL ne doit pas masquer un bug RLS.
- **Editor Role Hierarchy Pattern (TASK076, Mar 2026)**: Policies RLS d'écriture des tables éditoriales migrées de `is_admin()` vers `has_min_role('editor')` (~60 policies, migration `20260311120000`). Depuis la migration `20260502120000`, `is_admin()` et `has_min_role()` sont `SECURITY INVOKER` et lisent `auth.jwt()->'app_metadata'->>'role'` en priorité (fallback `profiles.role`).
- **Profile/Auth Role Sync Pattern (TASK096, Mai 2026)**: `app_metadata.role` est la source de vérité signée ; des triggers synchronisent `profiles.role` ↔ `auth.users.app_metadata.role` (`05_profiles_auto_sync.sql`, `21_functions_auth_sync.sql`). CI cron `check-role-invariant.yml` vérifie l'invariant. `PasswordSchema` (min 12 chars, 4 classes) dans `lib/schemas/auth.ts` ; `setupAccountAction` dans `lib/actions/auth-setup-actions.ts`.
- **Sharp Vercel Tracing Workaround (TASK104, Août 2026)**: `next.config.ts` externalise Sharp (`serverExternalPackages: ["sharp"]`) et force le tracing physique de `libvips-cpp.so` via `outputFileTracingIncludes` depuis `node_modules/.pnpm/`. Ne PAS hoister `@img/sharp-*` : Vercel rejette les packages serverless contenant les répertoires symlinkés pnpm. Retrait du workaround suivi par TASK200 (Next.js 16.3.0 embarque le correctif upstream nft, validation cold start Vercel en cours).
- **DnD Reorder Pattern (TASK101, Jul 2026)**: Réorganisation drag-and-drop avec `@dnd-kit/sortable` + PointerSensor (8px) + KeyboardSensor. Colonne `display_order` avec backfill `row_number()`, Server Action de reorder, tri public synchronisé (ex. articles de presse).
- **Migrations**: `supabase/migrations/` est la source de vérité pour les modifications appliquées en base; `supabase/schemas/` sert de documentation/declarative reference.
- **Tests & CI**: vérifier explicitement que les roles `anon` et `authenticated` peuvent accéder aux DTO nécessaires (tests d'intégration DAL).
- **E2E Page Object Model Pattern (Mar 2026)**: Classe par page dans `e2e/pages/public/`, méthodes `goto()`, `expect*()` encapsulant les sélecteurs. Fixtures Playwright injectent le POM dans chaque spec. Tests `serial` + emails `Date.now()` pour rate limiter. Config ESM (`playwright.config.ts`, `fileURLToPath`), 1 worker, timeout 90 s, retries 2.
- **E2E Stability Patterns — CSS/UI Timing (Mar 2026)** :
  - **P1 `networkidle`** : Utiliser `{ waitUntil: 'networkidle' }` dans `page.goto()` pour attendre la fin des requêtes réseau avant d'analyser le layout (évite assertions sur layout incomplet post-hydratation).
  - **P2 `toPass()` UI** : Encapsuler les assertions sur des états UI asynchrones (sidebar ouverte/fermée, breakpoints css) dans `expect(async () => { ... }).toPass({ timeout: 5_000 })` au lieu de `waitForTimeout()`.
  - **P3 `toPass()` axe-core** : Pour les checks accessibilité (`AxeBuilder.analyze()`), encapsuler dans `expect().toPass({ timeout: 10_000 })` car les CSS custom properties peuvent ne pas être résolues immédiament.
  - **P4 Sidebar dual-mode** : En mobile (viewport < 768px), la sidebar Radix UI passe en mode `Sheet` (overlay `[role="dialog"]`) — la détection doit combiner `data-state` ET présence du dialog pour éviter `null`.
  - **P5 Scroll conditionnel** : `body.scrollWidth` inclut la largeur de la sidebar fixe. Vérifier `overflow-x-auto` avant d'affirmer absence de scroll horizontal (faux positif sinon).

**Conventions importantes**:

1. Tous les changements de schéma doivent être accompagnés d'une migration.
2. Les migrations dangereuses (REVOKE massifs) doivent être revues et, si nécessaire, déplacées vers `supabase/migrations/legacy-migrations`.
3. Les scripts d'audit doivent être alignés avec le modèle de sécurité (ne pas considérer un GRANT comme "exposé" quand il est requis pour RLS).
4. **Variables d'environnement** : Accès UNIQUEMENT via `import { env } from '@/lib/env'`, JAMAIS `process.env.*` directement.

- **Runtime Environment Validation Pattern (Mar 2026)**: Module `lib/env-validation.ts` complète T3 Env (validation statique Zod) avec des vérifications runtime de cohérence inter-variables. Injection de dépendances (`envVars = process.env`) pour testabilité sans mock. 4 checks : URL ref vs PROJECT_REF, NON_PRODUCTION_REFS blocklist, format clé anon, format clé secrète. Appelé dans `instrumentation.ts register()`. Blocklist hardcodée (pas en env var) — un guard-rail ne doit pas dépendre du mécanisme qu'il surveille.

## Compound Components Composition Pattern (Mar 2026)

**Pattern** pour les features complexes (publiques ET admin) nécessitant un état partagé entre plusieurs composants enfants, sans prop drilling.

### Principe

Remplacer un monolithe Client Component (>200L, >5 props drillées) par :

1. **Context Provider** (`FeatureContext.tsx`) — expose `{ state, actions, meta }` via React Context
2. **Compound sub-components** — consomment le contexte via React 19 `use()`
3. **Barrel exports** — namespace `Feature.*` pour composition explicite

### Structure type

```bash
components/features/[public-site|admin]/[feature]/
  [Feature]Context.tsx          # Context definition (interface { state, actions, meta })
  [Feature]Provider.tsx         # Provider with state logic (useState, useMemo, useCallback)
  [Feature]SubComponent.tsx     # Compound sub-component (use(FeatureContext))
  [Feature]ClientContainer.tsx  # Composition: <Provider> + sub-components
  [Feature]Container.tsx        # Server Component: DAL fetch + Suspense
  types.ts                      # State/Actions/Meta interfaces
  index.ts                      # Barrel named exports
```

### Context Interface (tri-part `{ state, actions, meta }`)

```typescript
interface FeatureContextValue {
  state: FeatureState;       // Données réactives (query, filters, selectedItem, etc.)
  actions: FeatureActions;   // Handlers (setQuery, handleClick, handleDelete, etc.)
  meta: FeatureMeta;         // Données statiques/read-only (availableTags, folders, etc.)
}
```

### Règles

- **React 19** : `use(FeatureContext)` au lieu de `useContext(FeatureContext)` dans tous les sous-composants
- **Pas de prop drilling** : les sous-composants accèdent à l'état via le contexte, pas via des props
- **Provider wrapping** : le ClientContainer wrap les sous-composants dans le Provider
- **Server Component** : le Container fait le fetch DAL et passe les données initiales au ClientContainer
- **Barrel exports** : `index.ts` exporte tous les composants publics par nom
- **useMemo** : `contextValue` wrappé dans `useMemo` pour éviter re-renders superflus

### Implémentations

| Feature | Scope | Context | Sub-components | Props éliminées | TASK |
| ------- | ----- | ------- | -------------- | --------------- | ---- |
| **Agenda** | public | `AgendaContext` | Hero, Filters, EventList, Newsletter | 14 → 3 | TASK068 |
| **Media Library** | admin | `MediaLibraryContext` | View, Upload, Card, BulkActions | 9+ props | TASK075 |
| **Media Details** | admin | `MediaDetailsContext` | EditForm, Actions, FileInfo, Preview | 8+ props | TASK075 |
| **ImageField** | admin | `ImageFieldContext` | SourceActions, Preview, AltText | 4 booleans + ref | TASK075 |
| **Newsletter** | public | `NewsletterContext` | Form, Card | 8 props | TASK072 |
| **Compagnie** | public | `SECTION_RENDERERS` map | 6 section components | switch/if-else | TASK069 |

## DAL SOLID Architecture (Nov 2025)

### T3 Env Pattern (Dec 2025)

**Pattern unifié** pour l'accès aux variables d'environnement avec validation type-safe.

#### Configuration centrale

```typescript
// lib/env.ts
import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    // Variables server-only (sensibles)
    SUPABASE_SECRET_KEY: z.string().min(1),
    RESEND_API_KEY: z.string().min(1),
    EMAIL_FROM: z.string().email(),
    EMAIL_CONTACT: z.string().email(),
    EMAIL_DEV_REDIRECT: z
      .string()
      .default("false")
      .transform(val => val === "true"), // boolean transform
    // ... optional MCP variables
  },
  client: {
    // Variables client-accessible (publiques)
    NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY: z.string().min(1),
    NEXT_PUBLIC_SITE_URL: z.string().url(),
  },
  runtimeEnv: {
    // Manual destructuring for Edge Runtime
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    // ... all variables
  },
  skipValidation: !!process.env.SKIP_ENV_VALIDATION, // Docker builds
  emptyStringAsUndefined: true,
});
```

#### Règles d'utilisation

> [!CAUTION]
> **Règle critique ⚠️** :
>
> - TOUJOURS utiliser `import { env } from '@/lib/env'`
> - JAMAIS accéder directement à `process.env.*`
> - NEXT_PUBLIC_* variables DOIVENT être dans la section `client` uniquement

#### Pattern d'import

```typescript
// ✅ CORRECT
import { env } from '@/lib/env';

const apiKey = env.RESEND_API_KEY;
const siteUrl = env.NEXT_PUBLIC_SITE_URL;

// ❌ INCORRECT
const apiKey = process.env.RESEND_API_KEY;
```

#### Bénéfices

- **Fail Fast** : App crash au démarrage si variables requises manquantes
- **Type Safety** : Full TypeScript inference (autocomplete `env.*`)
- **Security** : Séparation client/server enforced par Zod
- **Documentation** : Single source of truth pour toutes les variables
- **Testing** : `SKIP_ENV_VALIDATION=1` pour CI/Docker builds

#### Fichiers impactés

- `lib/site-config.ts` — Utilise `env.EMAIL_FROM`, `env.NEXT_PUBLIC_SITE_URL`

---

### BigInt Serialization Pattern (Jan 2026)

**Pattern critique** pour gérer les IDs PostgreSQL `bigint` dans React Server Actions sans erreurs de sérialisation.

#### Problème

React Server Actions ne peuvent pas sérialiser les valeurs `BigInt`:

```typescript
// ❌ BROKEN: Zod validation avec bigint
const EventSchema = z.object({
  lieu_id: z.coerce.bigint(),  // ← Crée un BigInt
});

export async function createEvent(input: unknown) {
  const validated = EventSchema.parse(input);  // validated.lieu_id est BigInt
  return { success: true, data: validated };  // ❌ TypeError: Cannot serialize BigInt
}
```

#### Solution: Three-Layer Type System

```bash
┌─────────────────────────────────────────────────────┐
│  UI Layer (Client)                                  │
│  └─ number IDs (EventFormSchema, LieuFormSchema)    │
│                     ↓                               │
│  Transport Layer (Server Actions)                   │
│  └─ string IDs (EventDataTransport)                 │
│                     ↓                               │
│  DAL Layer (Server-Only)                            │
│  └─ bigint IDs (EventInputSchema)                   │
└─────────────────────────────────────────────────────┘
```

#### Pattern Complet

```typescript
// ✅ STEP 1: Separate Server/UI Schemas
// lib/schemas/admin-events.ts

// Server Schema (DAL/Database)
export const EventInputSchema = z.object({
  titre: z.string().min(1),
  lieu_id: z.coerce.bigint(),  // ✅ bigint for database
});
export type EventInput = z.infer<typeof EventInputSchema>;

// UI Schema (React Hook Form)
export const EventFormSchema = z.object({
  titre: z.string().min(1),
  lieu_id: z.number().int().positive(),  // ✅ number for forms
});
export type EventFormValues = z.infer<typeof EventFormSchema>;

// Transport Type (Server Action → DAL)
export interface EventDataTransport {
  titre: string;
  lieu_id: string;  // ✅ string to avoid BigInt serialization
}

// ✅ STEP 2: Server Action (NO BigInt Validation)
export async function createEventAction(input: unknown): Promise<ActionResult> {
  const transportSchema = z.object({
    titre: z.string().min(1),
    lieu_id: z.string().regex(/^\d+$/),  // ✅ Validate string format
  });
  const validated: EventDataTransport = transportSchema.parse(input);
  
  // ✅ Manual BigInt conversion
  const eventData: EventInput = {
    ...validated,
    lieu_id: BigInt(validated.lieu_id),  // ✅ Convert here, not in Zod
  };
  
  const result = await createEvent(eventData);
  if (!result.success) return result;
  
  return { success: true };  // ✅ NO data (prevents BigInt serialization)
}

// ✅ STEP 3: Client Component (Uses number)
const form = useForm<EventFormValues>({
  resolver: zodResolver(EventFormSchema),  // ✅ UI schema
  defaultValues: event ? {
    lieu_id: Number(event.lieu_id),  // ✅ Convert bigint → number
  } : {},
});
```

#### Règles Critiques (Apply Project-Wide)

| Layer | Type | Schema | Used In |
| ------- | ------ | -------- | --------- |
| **UI** | `number` | `EventFormSchema` | React Hook Form, Client Components |
| **Transport** | `string` | Custom validation | Server Actions (Action → DAL) |
| **DAL** | `bigint` | `EventInputSchema` | Database operations, DAL functions |

**Critical Rules:**

1. ✅ **Server Schemas:** Use `z.coerce.bigint()` for database IDs
2. ✅ **UI Schemas:** Use `z.number().int().positive()` for form IDs
3. ✅ **Transport Types:** Use `string` IDs in Server Actions
4. ✅ **ActionResult:** Return `{ success: true/false }` ONLY, NEVER return data
5. ✅ **Data Refresh:** Use `router.refresh()` to fetch updated data via Server Component
6. ✅ **Manual Conversion:** `BigInt(stringId)` in Server Action before DAL call

#### Fichiers impactés

- `lib/schemas/admin-events.ts` — Dual schemas (Server: bigint, UI: number)
- `lib/schemas/admin-lieux.ts` — Dual schemas (Server: bigint, UI: number)
- `app/(admin)/admin/agenda/actions.ts` — EventDataTransport pattern
- `app/(admin)/admin/lieux/actions.ts` — LieuDataTransport pattern
- `components/features/admin/agenda/EventForm.tsx` — Uses EventFormSchema
- `components/features/admin/lieux/LieuForm.tsx` — Uses LieuFormSchema

#### Documentation

- Détails techniques: `memory-bank/tasks/tasks-completed/TASK055-bigint-fix.md`
- Architecture: `memory-bank/architecture/Project_Architecture_Blueprint.md` (Section 2.2)

---

### Sentry Error Monitoring Pattern (Jan 2026)

**Pattern complet de monitoring d'erreurs** avec alertes P0/P1, error boundaries multi-niveaux et incident response.

#### Configuration Multi-Runtime

```typescript
// sentry.client.config.ts (Browser)
import * as Sentry from "@sentry/nextjs";
import { supabaseIntegration } from "@supabase/sentry-js-integration";
import { env } from "@/lib/env";

Sentry.init({
  dsn: env.NEXT_PUBLIC_SENTRY_DSN,
  environment: env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
  tracesSampleRate: 0.1,
  replaysSessionSampleRate: 0.1,
  integrations: [
    supabaseIntegration(SupabaseClient, Sentry, { tracing: true }),
  ],
});

// sentry.server.config.ts (Node.js)
// sentry.edge.config.ts (Edge Runtime)
// Similar configuration adapted per runtime
```

#### Error Boundary Hierarchy

```typescript
// 3 levels: Root → Page → Component

// 1. Root Error Boundary (app-level)
<RootErrorBoundary>
  <ThemeProvider>
    {children}
  </ThemeProvider>
</RootErrorBoundary>

// 2. Page Error Boundary (route-level)
<PageErrorBoundary route="/admin/team">
  <TeamManagement />
</PageErrorBoundary>

// 3. Component Error Boundary (reusable)
<ComponentErrorBoundary name="UserList">
  <UserList users={users} />
</ComponentErrorBoundary>
```

#### Custom Error Context

```typescript
// lib/sentry/capture-error.ts
export function captureWithContext(
  error: Error,
  context: {
    userId?: string;
    route?: string;
    action?: string;
    metadata?: Record<string, unknown>;
  }
) {
  Sentry.withScope((scope) => {
    if (context.userId) scope.setUser({ id: context.userId });
    if (context.route) scope.setTag("route", context.route);
    if (context.action) scope.setTag("action", context.action);
    if (context.metadata) scope.setContext("metadata", context.metadata);
    
    Sentry.captureException(error);
  });
}
```

#### Alert Configuration

| Alert | Condition | Severity | Notification | Response Time |
| ------- | ----------- | ---------- | -------------- | --------------- |
| **P0** | >10 errors/min | Critical | Email <2min | 15 min |
| **P1** | >50 errors/hour | Warning | Email | 1 hour |
| Daily Digest | >1 error/24h | Low | Email | Next day |

#### Production Readiness Checklist

- ✅ Sentry DSN configuré via T3 Env
- ✅ 4 runtime configs (client, server, edge, instrumentation)
- ✅ Supabase integration avec span deduplication
- ✅ Source maps upload (next.config.ts)
- ✅ Error boundaries (3 niveaux)
- ✅ P0 alert tested (<2min email delivery)
- ✅ GitHub SENTRY_AUTH_TOKEN configured
- ✅ Incident response runbook documented

#### Fichiers impactés

- `sentry.client.config.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`, `instrumentation.ts` — Core configs
- `components/error-boundaries/` — React error boundaries (Root, Page, Component)
- `lib/sentry/capture-error.ts` — Custom context helpers
- `app/error.tsx`, `app/global-error.tsx` — Next.js error pages
- `doc/sentry/` — Alert configuration, testing guide, incident response runbook

#### Références

- **Documentation** : `doc/sentry/sentry-alerts-configuration.md`
- **Tests** : `doc/sentry/sentry-testing-guide.md`
- **Runbook** : `doc/sentry/incident-response-runbook.md`
- **TASK** : `memory-bank/tasks/TASK051-error-monitoring-alerting.md`

#### Uptime Monitoring (TASK115, Dec 2026)

- Le moniteur Sentry Uptime vise **`/api/health`**, jamais une page publique. La home et `/agenda`, `/presse`, `/compagnie` sont en `force-dynamic` : chaque check sur `/` déclenchait 17 requêtes PostgREST, ce qui consommait 84 % du quota de logs Supabase (plan Free).
- `app/api/health/route.ts` : `GET`/`HEAD` → 200, `Cache-Control: no-store`, `force-dynamic` (on teste la fonction, pas le CDN). Aucun appel Supabase, aucun cookie. La route est exclue du matcher de `proxy.ts`.
- Limite : la sonde ne détecte pas une panne Supabase. Le plan Free de Sentry n'autorise qu'un moniteur d'uptime ; une panne base reste visible via les erreurs DAL remontées à Sentry.
- Règle : toute nouvelle sonde automatique (uptime, cron, CI) doit viser une route sans accès base, ou une page mise en cache.

### Désactiver une page en gardant son code (Jan 2027, TASK121)

- Une `page.tsx` entièrement commentée fait échouer le build : elle n'exporte plus de composant.
- La renommer en `page.disabled.tsx` : Next.js l'ignore et l'adresse répond 404.
- Un `route.ts` entièrement commenté ne bloque pas le build et répond 405.

### Tâche planifiée pg_cron → Edge Function (Dec 2026, TASK120)

- `pg_cron` déclenche la tâche, `net.http_post` (pg_net) appelle l'Edge Function. Ne pas utiliser `extensions.http_*`, dont l'extension n'est pas installée.
- L'URL et le jeton sont lus dans Supabase Vault à chaque exécution (`project_url`, `cron_secret`), jamais écrits dans la migration ni dans `cron.job`.
- Lire les secrets avec `select … into strict`, pour que l'exécution échoue si l'un d'eux manque.
- `CRON_SECRET` existe à deux endroits, avec la même valeur : les secrets de la fonction et Vault. Il n'a rien à faire dans Vercel, GitHub ou `.env`.
- Déployer la fonction avec `--no-verify-jwt` : elle contrôle elle-même le jeton.
- `succeeded` dans `cron.job_run_details` ne prouve pas que la fonction a réussi. Contrôler `net._http_response` (conservé 6 h) et `data_retention_audit`.

### JSON Operator Safe Field Access Pattern (Jan 2026)

**Pattern pour trigger functions génériques** supportant tables avec différentes colonnes de clé primaire (id, key, uuid).

#### Problème Résolu

**Erreur** : `[ERR_CONFIG_003] record "new" has no field "id"` sur fonction `audit_trigger()` appliquée à 14 tables.

**Cause** : Accès direct `new.id::text` échoue si la table n'a pas de colonne `id` (ex: `configurations_site` utilise `key`).

#### Solution : JSON Operator avec Fallback Chain

```sql
-- ❌ Pattern direct field access (fragile)
record_id_text := coalesce(new.id::text, null);  -- Erreur si pas de colonne id

-- ✅ Pattern JSON operator (robuste)
record_id_text := coalesce(
  (to_json(new) ->> 'id'),    -- Tables avec id column
  (to_json(new) ->> 'key'),   -- Tables comme configurations_site
  (to_json(new) ->> 'uuid'),  -- Tables avec uuid
  null                        -- Fallback si aucune colonne trouvée
);
```

#### Avantages

- **Flexible** : Supporte tous types de PK (bigint, text, uuid)
- **Safe** : Retourne `NULL` si champ absent (pas d'erreur PostgreSQL)
- **Generic** : Une fonction pour toutes les tables
- **Maintainable** : Facile d'ajouter nouveaux types PK dans le fallback

#### Cas d'usage

- **Trigger functions génériques** : audit_trigger(), updated_at_trigger(), etc.
- **Fonctions SECURITY DEFINER** : Accès dynamique à records sans connaître structure exacte
- **Vues dynamiques** : Construction de requêtes sur tables hétérogènes

#### Fichiers impactés

- `supabase/schemas/02b_functions_core.sql` (ligne ~119)
- `supabase/migrations/20260110011128_fix_audit_trigger_no_id_column.sql`
- Tables supportées : 14 tables avec audit_trigger (profiles, medias, spectacles, configurations_site, etc.)

#### Migration associée

- **Date** : 2026-01-10 01:11 UTC
- **Commit** : `fix(db): [ERR_CONFIG_003] audit_trigger no id column`
- **Validation** : 10/10 display toggles fonctionnels après fix

### Admin Views Security Hardening Pattern (Jan 2026)

**Pattern de sécurité renforcée** pour isoler les vues admin avec ownership dédié et prévention de la vulnérabilité empty array.

#### Problème Résolu

**Vulnérabilité** : RLS bypass via empty array (`auth.uid() = any('{}'::uuid[])`) permettait aux utilisateurs authentifiés non-admin d'accéder aux vues admin.

**Cause** : Ownership des vues admin par `postgres` (super-user) avec GRANT `SELECT` au rôle `authenticated`.

#### Solution : Admin Views Owner Role

**Création du rôle dédié** :

```sql
-- Migration 20260105120000_admin_views_security_hardening.sql
create role admin_views_owner nologin;

-- Transfert ownership des 7 vues admin
alter view configurations_site_dashboard owner to admin_views_owner;
alter view medias_admin owner to admin_views_owner;
alter view spectacles_dashboard owner to admin_views_owner;
-- ... (4 autres vues)

-- Révocation accès authenticated (sauf tables publiques sous-jacentes)
revoke select on configurations_site_dashboard from authenticated;
revoke select on medias_admin from authenticated;
-- ... (5 autres vues)
```

#### Bénéfices

- **Zero Trust** : Aucun accès par défaut aux vues admin
- **Defense in Depth** : RLS + ownership + GRANT (3 niveaux)
- **Principe du moindre privilège** : Role dédié sans login
- **Audit trail** : Propriété claire des objets admin

#### Fichiers Impactés

**Migration** (1):

- `supabase/migrations/20260105120000_admin_views_security_hardening.sql`

**Schémas Déclaratifs** (5):

- `supabase/schemas/09b_views_admin_configurations_site.sql`
- `supabase/schemas/09f_views_admin_medias.sql`
- `supabase/schemas/09h_views_admin_spectacles.sql`
- `supabase/schemas/09i_views_admin_press_releases.sql`
- `supabase/schemas/09j_views_admin_events.sql`

**Scripts de Validation** (3):

- `scripts/test-admin-access.ts` (13/13 tests passed)
- `scripts/check-admin-views-grants.ts`
- `scripts/validate-admin-views-isolation.ts`

#### Références

- **Documentation** : `doc/ADMIN-VIEWS-SECURITY-HARDENING-SUMMARY.md`
- **Plan** : `.github/prompts/plan-adminViewsSecurityHardening.prompt.md`
- **TASK** : `memory-bank/tasks/TASK037-admin-views-security-hardening.md`

---

### Embla Carousel Pattern (Feb 2026)

**Pattern de carousel galerie** pour les pages spectacles — affichage conditionnel selon le nombre d'images, scale tween Embla, accessibilité WCAG 2.2.

#### Architecture de branchement (0/1/2+ images)

```typescript
// SpectacleCarousel.tsx — branching logique de rendu
export function SpectacleCarousel({ images, title }: SpectacleCarouselProps) {
  if (images.length === 0) return null;                   // 0 → invisible
  if (images.length === 1) return <SingleImage />;        // 1 → simple, pas de contrôles
  return <MultiImageCarousel />;                          // 2+ → carousel complet
}
```

#### Paramètres techniques

| Paramètre | Valeur | Description |
| ----------- | -------- | ------------- |
| `TWEEN_FACTOR_BASE` | `0.40` | Scale des slides latéraux |
| Slide width | `flex-[0_0_72%]` | Slides voisins partiellement visibles |
| Autoplay delay | `5000ms` | Default, stop on interaction |
| Nav buttons | `h-11 w-11` (44px) | WCAG 2.2 target size |
| Aspect ratio | `16/9` | Photos gallery horizontales |

#### Accessibilité WCAG 2.2

- `role="region"` + `aria-roledescription="carousel"` sur le conteneur
- Chaque slide : `role="group"` + `aria-roledescription="slide"` + `aria-label`
- Keyboard : ArrowLeft/Right **scopé au conteneur** (pas `window`)
- `prefers-reduced-motion` : désactive autoplay ET transitions (JS `window.matchMedia`)
- `priority` image 0, `lazy` images suivantes (Next.js Image)
- Boutons de navigation : 44×44px minimum (WCAG 2.2 target size)

#### Intégration dans la page spectacle

```typescript
// app/(marketing)/spectacles/[slug]/page.tsx
const [landscapePhotos, galleryPhotos, venue] = await Promise.all([
  fetchSpectacleLandscapePhotos(BigInt(spectacle.id)),
  fetchSpectacleGalleryPhotos(BigInt(spectacle.id)),  // ← NOUVEAU
  fetchSpectacleNextVenue(spectacle.id),
]);
```

**Règle** : `fetchSpectacleBySlug` n'est JAMAIS modifié pour ajouter des fetches — pattern parallèle séparé dans la page.

#### Vue SQL admin — pattern is_admin()

```sql
-- spectacles_gallery_photos_admin (Security INVOKER + guard explicite)
create view public.spectacles_gallery_photos_admin
as
select ... from public.spectacles_medias sm
join public.medias m on sm.media_id = m.id
where sm.type = 'gallery'
  and (select public.is_admin()) = true;  -- ← OBLIGATOIRE pattern TASK037

grant select on public.spectacles_gallery_photos_admin to authenticated;
revoke select on public.spectacles_gallery_photos_admin from anon;
```

#### Fichiers de référence

- `components/features/public-site/spectacles/SpectacleCarousel.tsx` (389 lignes)
- `lib/dal/spectacle-photos.ts` — `fetchSpectacleGalleryPhotos`, fonctions CRUD
- `lib/dal/helpers/media-url.ts` — `buildMediaPublicUrl`
- `supabase/schemas/42_views_spectacle_gallery.sql`
- Plan : `.github/prompts/plan-embla_caroussel_implementation.md`

---

### `buildMediaPublicUrl` Helper Pattern (Feb 2026)

**Helper centralisé sync** pour construire les URLs publiques Supabase Storage sans duplication.

```typescript
// lib/dal/helpers/media-url.ts
import { env } from "@/lib/env";

/**
 * Construit l'URL publique d'un fichier du bucket `medias` (Supabase Storage).
 * Sync, null-safe, supprime les slashes initiaux du path.
 */
export function buildMediaPublicUrl(storagePath: string | null): string | null {
  if (!storagePath) return null;
  const cleanPath = storagePath.replace(/^\/+/, "");
  return `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/medias/${cleanPath}`;
}
```

**Règle** : Utiliser `buildMediaPublicUrl` (sync) pour les cas habituels. La version async `getMediaPublicUrl()` dans `lib/dal/media.ts` reste disponible pour les cas nécessitant l'URL signée.

---

### LogoCloud Marquee Pattern (Jan 2026)

**Pattern de composant générique réutilisable** pour affichage de logos avec animation marquee infinie (deux rangées).

#### Architecture

**Separation of Concerns** :

- **Generic Component** (`components/LogoCloud/`) : Logique d'affichage réutilisable
- **Model Component** (`components/LogoCloudModel/`) : Données spécifiques (partners logos)

#### Composant Générique

```typescript
// components/LogoCloud/LogoCloud.tsx
import { Logo } from './types';

interface LogoCloudProps {
  logos: Logo[];
  title?: string;
  description?: string;
}

export function LogoCloud({ logos, title, description }: LogoCloudProps) {
  const row1 = logos.slice(0, Math.ceil(logos.length / 2));
  const row2 = logos.slice(Math.ceil(logos.length / 2));

  return (
    <section>
      {title && <h2>{title}</h2>}
      {description && <p>{description}</p>}
      <div className="marquee-container">
        {/* Row 1: Left to Right */}
        <div className="marquee-row">
          {row1.concat(row1).map((logo, i) => (
            <img key={i} src={logo.src} alt={logo.alt} />
          ))}
        </div>
        {/* Row 2: Right to Left */}
        <div className="marquee-row reverse">
          {row2.concat(row2).map((logo, i) => (
            <img key={i} src={logo.src} alt={logo.alt} />
          ))}
        </div>
      </div>
    </section>
  );
}
```

#### Animation CSS

```css
/* Pure CSS animation - no JavaScript */
.marquee-row {
  display: flex;
  animation: scroll-left 40s linear infinite;
}

.marquee-row.reverse {
  animation: scroll-right 40s linear infinite;
}

@keyframes scroll-left {
  0% { transform: translateX(0); }
  100% { transform: translateX(-50%); }
}

@keyframes scroll-right {
  0% { transform: translateX(-50%); }
  100% { transform: translateX(0); }
}

/* Respect user motion preferences */
@media (prefers-reduced-motion: reduce) {
  .marquee-row {
    animation: none;
  }
}
```

#### Modèle Spécifique (Partners)

```typescript
// components/LogoCloudModel/BrandLogos.tsx
export const partnerLogos: Logo[] = [
  { src: '/partners/logo-1.png', alt: 'Partner 1' },
  { src: '/partners/logo-2.png', alt: 'Partner 2' },
  // ...
];

// components/LogoCloudModel/LogoCloudModel.tsx
import { LogoCloud } from '@/components/LogoCloud';
import { partnerLogos } from './BrandLogos';

export function PartnersLogoCloud() {
  return (
    <LogoCloud
      logos={partnerLogos}
      title="Nos Partenaires"
      description="Ils nous font confiance"
    />
  );
}
```

#### Bénéfices

- **Performance** : Animation CSS pure (no JavaScript overhead)
- **Réutilisable** : Generic component pour autres sections (sponsors, clients, etc.)
- **Accessible** : `prefers-reduced-motion` support, alt text requis
- **Maintenable** : Séparation données/logique/présentation
- **Smooth UX** : Infinite scroll fluide (no lag, no jumps)

#### Cas d'Usage

- ✅ Partners/Sponsors sections
- ✅ Client logos showcase
- ✅ Technology stack display
- ✅ Awards/Certifications gallery

#### Migration Depuis 3D Flip Cards

**Before** (problématique) :

- Heavy 3D CSS transforms (`rotateY`, `perspective`)
- JavaScript event handlers for flip animation
- Performance lag on mobile devices
- Accessibility issues (no motion preferences)

**After** (optimisé) :

- Pure CSS marquee animation
- No JavaScript required
- Smooth on all devices
- Motion-safe by default

#### Fichiers Créés

**Generic Component** (4):

- `components/LogoCloud/LogoCloud.tsx`
- `components/LogoCloud/types.ts`
- `components/LogoCloud/README.md`
- `components/LogoCloud/index.ts`

**Model Component** (2):

- `components/LogoCloudModel/LogoCloudModel.tsx`
- `components/LogoCloudModel/BrandLogos.tsx`

#### Commits

- `ea86302` — feat(partners): refactor LogoCloud component with two-row marquee animation
- `0d75c61` — refactor(partners): replace 3D flip cards with LogoCloud infinite scroll
- `114e2e5` — chore(style): move animation to css file
- `987d2ee` — fix(logocloudmodel): change naming

---

## Database Infrastructure - Problème Résolu

**Pattern de sécurité multi-couches** pour isolation stricte des vues admin avec rôle dédié.

### Problème Résolu

**Vulnérabilité** : Vues admin retournaient tableaux vides `[]` au lieu d'erreur `permission denied` pour utilisateurs non-admin.

**Cause** : DEFAULT PRIVILEGES Supabase accordent automatiquement `SELECT` aux rôles `anon`/`authenticated` lors de la création de vues dans le schéma `public`, même avec REVOKE explicite.

#### Architecture Role-Based Isolation

```sql
-- Création rôle dédié (hors DEFAULT PRIVILEGES)
create role admin_views_owner nologin noinherit;

-- Membership pour opérations (postgres/service_role)
grant admin_views_owner to postgres, service_role;

-- Permission schéma pour ALTER VIEW...OWNER
grant usage, create on schema public to admin_views_owner;

-- Transfert ownership (7 vues admin)
alter view public.communiques_presse_dashboard owner to admin_views_owner;
alter view public.membres_equipe_admin owner to admin_views_owner;
-- ...

-- Révocation stricte
revoke all on public.communiques_presse_dashboard from anon, authenticated;

-- Grant minimal service_role uniquement
grant select on public.communiques_presse_dashboard to service_role;

-- Modification DEFAULT PRIVILEGES pour futures vues
alter default privileges for role admin_views_owner in schema public
  revoke all on tables from anon, authenticated;
```

#### Pattern Schéma Déclaratif

```sql
-- supabase/schemas/41_views_communiques.sql

-- 1. Définition vue avec is_admin() guard
create or replace view public.communiques_presse_dashboard
with (security_invoker = true) as
select * from public.communiques_presse
where (select public.is_admin());

-- 2. Configuration sécurité (4 lignes pattern)
alter view public.communiques_presse_dashboard owner to admin_views_owner;
revoke all on public.communiques_presse_dashboard from anon, authenticated;
grant select on public.communiques_presse_dashboard to service_role;
comment on view public.communiques_presse_dashboard is 'Admin dashboard view';
```

#### CRITICAL: SECURITY INVOKER Enforcement

**Vulnérabilité RLS Bypass** : Vues avec `SECURITY DEFINER` exécutent avec privilèges owner, bypassant complètement les RLS policies.

**Solution** : Toujours utiliser `WITH (security_invoker = true)` pour exécution avec privilèges caller.

```sql
-- ✅ CORRECT : Respecte RLS
create or replace view public.my_view
with (security_invoker = true) as
select * from public.my_table;

-- ❌ DANGEREUX : Bypass RLS (défaut PostgreSQL)
create or replace view public.my_view as
select * from public.my_table;
```

**Validation** :

```sql
-- Vérifier toutes les vues
select schemaname, viewname, viewowner,
       coalesce((reloptions::text[] && '{security_invoker=true}'), false) as is_invoker
from pg_views
where schemaname = 'public';
```

#### Tests de Validation

```typescript
// scripts/test-views-security-authenticated.ts

const adminViews = [
  'communiques_presse_dashboard',
  'membres_equipe_admin',
  'compagnie_presentation_sections_admin',
  'partners_admin',
  'messages_contact_admin',
  'content_versions_detailed',
  'analytics_summary'
];

for (const viewName of adminViews) {
  const { data, error } = await supabase.from(viewName).select('*');
  
  // ✅ DOIT retourner erreur 42501 (permission denied)
  if (!error || error.code !== '42501') {
    throw new Error(`Security vulnerability: ${viewName} returned ${data?.length ?? 0} rows`);
  }
}
```

#### Security Layers (Defense in Depth)

1. **RLS Policies** (Layer 1): Row Level Security sur tables de base
2. **SECURITY INVOKER** (Layer 2): Vues exécutées avec privilèges caller (13/13 vues)
3. **Base Table Grants** (Layer 3): GRANTs minimaux sur tables de base
4. **View Ownership Isolation** (Layer 4): Rôle dédié `admin_views_owner` hors DEFAULT PRIVILEGES

#### Vues Admin Concernées (7)

| Vue | Owner | Fichier Schéma |
| ----- | ------- | ---------------- |
| `communiques_presse_dashboard` | admin_views_owner | `41_views_communiques.sql` |
| `membres_equipe_admin` | admin_views_owner | `41_views_admin_content_versions.sql` |
| `compagnie_presentation_sections_admin` | admin_views_owner | `41_views_admin_content_versions.sql` |
| `partners_admin` | admin_views_owner | `41_views_admin_content_versions.sql` |
| `content_versions_detailed` | admin_views_owner | `15_content_versioning.sql` |
| `messages_contact_admin` | admin_views_owner | `10_tables_system.sql` |
| `analytics_summary` | admin_views_owner | `13_analytics_events.sql` |

#### Migrations

- `20260105120000_admin_views_security_hardening.sql` — Création rôle + ownership transfer
- `20260105130000_fix_security_definer_views.sql` — CRITICAL hotfix SECURITY INVOKER

#### Références

- Task: `memory-bank/tasks/TASK037-admin-views-security-hardening.md`
- Plan: `.github/prompts/plan-adminViewsSecurityHardening.prompt.md`
- Doc: `doc/ADMIN-VIEWS-SECURITY-HARDENING-SUMMARY.md`

---

### Audit Logs Viewer Pattern (Jan 2026)

**Pattern complet** pour interface admin d'audit logs avec rétention automatique, filtres avancés et export CSV paginé.

#### Architecture URL-Based State Management

```bash
Audit Logs Viewer
├── Page (Server Component)
│   ├── Receives searchParams from URL
│   └── Passes to Container
├── Container (Server Component)
│   ├── Parses searchParams → AuditLogFilter
│   ├── Fetches data via DAL with filters
│   └── Passes initialFilters to View
└── View (Client Component)
    ├── useSyncedState(initialFilters) ; logs/totalCount lus directement depuis les props
    ├── handleFilterChange → router.push() with query params
    └── CSV export uses local filters state
```

#### DAL Pattern (RPC Function)

```typescript
// lib/dal/audit-logs.ts
export async function fetchAuditLogs(
  filters: AuditLogFilter
): Promise<DALResult<AuditLogsResponse>> {
  const validated = AuditLogFilterSchema.parse(filters);
  
  const { data, error } = await supabase.rpc('get_audit_logs_with_email', {
    p_action: validated.action,
    p_table_name: validated.table_name,
    // ... all filter params
  });
  
  if (error) return { success: false, error: error.message };
  return { success: true, data: { logs, totalCount } };
}
```

#### CSV Export Pagination Pattern

```typescript
// app/(admin)/admin/audit-logs/actions.ts
export async function exportAuditLogsCSV(filters: AuditLogFilter) {
  const PAGE_SIZE = 100; // Max allowed by Zod schema
  const allLogs: AuditLogDTO[] = [];
  
  // First page
  const firstResult = await fetchAuditLogs({ ...filters, page: 1, limit: PAGE_SIZE });
  allLogs.push(...firstResult.data.logs);
  
  // Remaining pages
  const maxPages = Math.min(
    Math.ceil(totalCount / PAGE_SIZE),
    Math.ceil(MAX_EXPORT_ROWS / PAGE_SIZE)
  );
  
  for (let page = 2; page <= maxPages; page++) {
    const result = await fetchAuditLogs({ ...filters, page });
    allLogs.push(...result.data.logs);
  }
  
  return stringify(allLogs.slice(0, MAX_EXPORT_ROWS), { header: true });
}
```

#### Skeleton Loader Pattern

```typescript
// AuditLogsView.tsx
const [isInitialLoading, setIsInitialLoading] = useState(true);

useEffect(() => {
  const timer = setTimeout(() => setIsInitialLoading(false), 800);
  return () => clearTimeout(timer);
}, []);

const handleRefresh = () => {
  startTransition(() => {
    setTimeout(() => router.refresh(), 500); // Visible feedback
  });
};

return (
  {(isPending || isInitialLoading) ? (
    <Skeleton className="h-[400px] w-full" />
  ) : (
    <Table />
  )}
);
```

#### Responsive Table Pattern

```typescript
// Horizontal scroll with negative margins compensation
<div className="overflow-x-auto -mx-3 sm:-mx-4 md:-mx-6 px-3 sm:px-4 md:px-6">
  <Table />
</div>

// Adaptive padding
<Card className="p-3 sm:p-4 md:p-6">

// Mobile-optimized buttons
<Button className="flex-1 sm:flex-none min-w-[120px]">
```

#### Database Retention Pattern

```sql
-- Auto-expiration column
alter table logs_audit 
add column expires_at timestamptz default (now() + interval '90 days');

create index idx_audit_logs_expires_at on logs_audit (expires_at);

-- Cleanup function (cron job)
create function cleanup_expired_audit_logs() returns void as $$
begin
  delete from public.logs_audit where expires_at < now();
end;
$$ language plpgsql security definer;
```

#### RPC Function Pattern (Email Resolution)

```sql
create function get_audit_logs_with_email(
  p_action text default null,
  p_table_name text default null,
  -- ... filters
  p_page integer default 1,
  p_limit integer default 50
) returns table(...) as $$
declare
  v_offset integer;
begin
  -- Admin-only guard
  if not (select public.is_admin()) then
    raise exception 'Permission denied';
  end if;
  
  v_offset := (p_page - 1) * p_limit;
  
  return query
  with filtered_logs as (
    select al.*, au.email as user_email
    from public.logs_audit al
    left join auth.users au on al.user_id = au.id
    where (p_action is null or al.action = p_action)
      and (p_table_name is null or al.table_name = p_table_name)
      -- ... all filters
  ),
  total as (select count(*) from filtered_logs)
  select *, (select count from total) as total_count
  from filtered_logs
  order by created_at desc
  limit p_limit offset v_offset;
end;
$$ language plpgsql security definer set search_path = '';
```

#### Key Benefits

- **URL-based state** : SSR-compatible, shareable links, browser back/forward
- **Paginated export** : Respects Zod validation while supporting large exports
- **Skeleton loader** : Improved perceived performance
- **Responsive design** : Mobile-first with adaptive layouts
- **Multi-layer security** : RLS + RPC guard + DAL auth checks

#### Files Modified (TASK033)

- 2 database schemas (retention + RPC)
- 1 migration (192 lines)
- 3 backend files (schemas, DAL, actions)
- 10 frontend components (UI + features)
- 2 pages (route + loading)
- 1 admin sidebar link
- 2 test scripts (cloud verification)

### Media Library Pattern (Dec 2025)

**Pattern complet** pour gestion de médias avec organisation, thumbnails, usage tracking et accessibilité.

#### Architecture en Phases

```bash
Media Library System
├── Phase 0: Foundation
│   ├── Duplicate detection (SHA-256 hash)
│   ├── 3-phase upload (hashing/uploading/success)
│   └── Toast feedback (isDuplicate flag)
├── Phase 1: Organization
│   ├── Tags system (many-to-many)
│   ├── Folders system (hierarchical tree)
│   └── Advanced filters (query + tags + folder)
├── Phase 2: Bulk Operations
│   ├── Multi-select checkboxes
│   ├── Bulk move/tag/delete
│   ├── Warning dialogs (usage detection)
│   └── Rate limiting (10 uploads/min)
├── Phase 3: Thumbnails
│   ├── API Route /api/admin/media/thumbnail
│   ├── Sharp processing (300x300 JPEG)
│   ├── Pattern Warning (bulk generation)
│   └── Lazy loading + blur placeholder
└── Phase 4: Polish & Accessibility
    ├── 4.1: Animations (hover + reduced-motion)
    ├── 4.2: WCAG 2.1 AA (keyboard + ARIA + screen readers)
    └── 4.3: Usage tracking (7 tables, bulk Map optimization)
```

#### DAL Layer Structure

```typescript
// lib/dal/media.ts (864 lines) - Core media operations
export async function uploadToStorage(file, folder): Promise<DALResult<string>>
export async function createMediaRecord(data): Promise<DALResult<MediaItem>>
export async function findMediaByHash(hash): Promise<DALResult<MediaItem | null>>
export async function listMediaItems(filters): Promise<DALResult<MediaItemExtended[]>>

// lib/dal/media-tags.ts (146 lines) - Tags CRUD
export async function listMediaTags(): Promise<DALResult<MediaTag[]>>
export async function createMediaTag(input): Promise<DALResult<MediaTag>>
export async function addMediaItemTags(mediaId, tagIds): Promise<DALResult<void>>

// lib/dal/media-folders.ts (133 lines) - Folders CRUD
export async function listMediaFolders(): Promise<DALResult<MediaFolder[]>>
export async function createMediaFolder(input): Promise<DALResult<MediaFolder>>
export async function getFolderIdFromPath(storagePath): Promise<bigint | null>

// lib/dal/media-usage.ts (262 lines) - Usage tracking
export async function checkMediaUsagePublic(mediaId): Promise<DALResult<MediaUsageCheck>>
export async function bulkCheckMediaUsagePublic(mediaIds): Promise<Map<string, MediaUsageCheck>>

// lib/dal/media.ts - Stats function (added 2025-12-30)
export async function fetchMediaStats(): Promise<DALResult<MediaStats>>
```

#### Storage/Folders Synchronization Pattern (2025-12-30)

**Architecture**: Le champ `slug` dans `media_folders` correspond au premier segment du `storage_path` (medias/{slug}/).

```typescript
// DAL helper pour auto-assign folder_id
export async function getFolderIdFromPath(storagePath: string): Promise<bigint | null> {
  // Extract slug from path: "medias/spectacles/abc.jpg" → "spectacles"
  const match = storagePath.match(/^medias\/([^/]+)\//);
  if (!match) return null;
  
  const slug = match[1];
  const folder = await findFolderBySlug(slug);
  return folder?.id ?? null;
}

// Upload auto-assigns folder
export async function uploadMedia(file, folder: string): Promise<DALResult<MediaItem>> {
  const storagePath = `medias/${folder}/${uuid}.${ext}`;
  
  // Upload to Storage...
  
  // Auto-assign folder_id via path match
  const folderId = await getFolderIdFromPath(storagePath);
  
  return createMediaRecord({
    ...data,
    folder_id: folderId, // Automatically linked
  });
}
```

**9 Base Folders (seeded via migration)**:

| Name | Slug | Storage Path |
| ---- | ---- | ------------ |
| Équipe | equipe | medias/equipe/* |
| À propos (Accueil) | home-about | medias/home-about/* |
| Hero (Accueil) | home-hero | medias/home-hero/* |
| Spectacles | spectacles | medias/spectacles/* |
| Partenaires | partenaires | medias/partenaires/* |
| Presse | presse | medias/presse/* |
| Compagnie | compagnie | medias/compagnie/* |
| Agenda | agenda | medias/agenda/* |
| Autres | autres | medias/autres/* |

#### Server Actions Pattern

```typescript
// lib/actions/media-tags-actions.ts
"use server";
import "server-only";
import { revalidatePath } from "next/cache";

export async function createMediaTagAction(input: unknown): Promise<ActionResult<MediaTagDTO>> {
  // 1. Validation Zod
  const validated = MediaTagInputSchema.parse(input);
  
  // 2. DAL call
  const result = await createMediaTag(validated);
  if (!result.success) return { success: false, error: result.error };
  
  // 3. Revalidation (UNIQUEMENT ICI, pas dans DAL)
  revalidatePath("/admin/media");
  
  return { success: true, data: toMediaTagDTO(result.data) };
}
```

#### UI Components Hierarchy (updated Mar 2026 — Composition Patterns)

```bash
MediaLibraryContainer (Server) — Fetches initial data
  └─ MediaLibraryProvider (Client) — Context { state, actions, meta }
      └─ MediaLibraryView (Client) — Consumes context via use()
          ├─ MediaUploadDialog (Client) — 3-phase upload
          ├─ MediaTagsView (Client) — Tags CRUD + AlertDialog
          ├─ MediaFoldersView (Client) — Folders tree + AlertDialog
          ├─ MediaBulkActions (Client) — Bulk operations toolbar
          ├─ MediaDetailsProvider (Client) — Context { state, actions, meta }
          │   └─ MediaDetailsPanel (Client) — Consumes context via use()
          │       ├─ MediaPreview (Client)
          │       ├─ MediaEditForm (Client)
          │       ├─ MediaFileInfo (Client)
          │       └─ MediaDetailActions (Client)
          └─ MediaCard[] (Client) — Grid of cards
              ├─ Thumbnail (lazy-loaded)
              ├─ Footer (filename + badges)
              └─ Keyboard handlers (Space/Enter)
```

#### MediaLibraryContext Pattern (TASK075)

```typescript
// components/features/admin/media/MediaLibraryContext.tsx
interface MediaLibraryContextValue {
  state: MediaLibraryState;     // search, selectedFolder/Tag/Media, selectionMode, filteredMedia
  actions: MediaLibraryActions;  // setSearch, handleCardClick, handleUpload, handleBulk*
  meta: MediaLibraryMeta;        // availableTags, availableFolders
}
```

#### MediaDetailsContext Pattern (TASK075)

```typescript
// components/features/admin/media/MediaDetailsContext.tsx
interface MediaDetailsContextValue {
  state: MediaDetailsState;     // isUpdating, isDeleting, isRegenerating, publicUrl, form
  actions: MediaDetailsActions;  // handleUpdate, handleDelete, handleRegenerateThumbnail, onClose
  meta: MediaDetailsMeta;        // media item, folders, tags
}
```

#### Schémas Dual Pattern (Server vs UI)

```typescript
// lib/schemas/media.ts

// SERVER SCHEMA (bigint pour DB)
export const MediaTagSchema = z.object({
  id: z.coerce.bigint(),
  name: z.string().min(1).max(50),
  slug: z.string(),
  color: z.string().nullable(),
});

// UI/DTO SCHEMA (number pour JSON serialization)
export const MediaTagDTOSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1).max(50),
  slug: z.string(),
  color: z.string().nullable(),
});

export type MediaTag = z.infer<typeof MediaTagSchema>;
export type MediaTagDTO = z.infer<typeof MediaTagDTOSchema>;
```

#### Usage Tracking Optimization

```typescript
// Bulk optimization avec Map-based caching
export async function bulkCheckMediaUsagePublic(
  mediaIds: bigint[]
): Promise<Map<string, MediaUsageCheck>> {
  const usageMap = new Map<string, MediaUsageCheck>();
  
  // Check 7 tables en parallèle
  const [heroResults, aboutResults, teamResults, ...] = await Promise.all([
    checkTableUsage("home_hero_slides", "image_media_id", mediaIds),
    checkTableUsage("home_about_content", "image_media_id", mediaIds),
    // ... 5 autres tables
  ]);
  
  // Merge results dans Map pour O(1) lookup
  for (const mediaId of mediaIds) {
    const locations = collectLocations(mediaId, heroResults, aboutResults, ...);
    usageMap.set(String(mediaId), {
      is_used: locations.length > 0,
      locations,
    });
  }
  
  return usageMap;
}
```

#### Thumbnail Generation Pattern Warning

> ⚠️ **IMPORTANT**: La génération de thumbnails en masse est **NON recommandée**.

**Raison**: Charge serveur élevée (Sharp processing + multiples Storage uploads)

**Pattern recommandé**:

- Génération à la demande (1 média à la fois)
- API Route POST `/api/admin/media/thumbnail`
- UI: Bouton "Générer thumbnail" dans MediaDetailsPanel
- Fallback: Afficher image originale si thumbnail manquant

```typescript
// app/api/admin/media/thumbnail/route.ts
export async function POST(request: NextRequest) {
  // 1. Check admin auth
  // 2. Extract media_id
  // 3. Generate thumbnail avec Sharp (300x300, quality 80)
  // 4. Upload vers medias/thumbnails/
  // 5. Update medias.thumbnail_path
  // 6. Return success
}
```

#### Accessibilité WCAG 2.1 AA

**Navigation clavier complète**:

```typescript
// MediaCard.tsx
const handleKeyDown = (e: React.KeyboardEvent) => {
  if (e.key === " " || e.key === "Enter") {
    e.preventDefault();
    onSelect?.(media);
  }
};

<div
  role="button"
  tabIndex={0}
  aria-label={`${isSelected ? "Désélectionner" : "Sélectionner"} ${media.filename}`}
  aria-selected={isSelected}
  onKeyDown={handleKeyDown}
  className="focus:outline-none focus:ring-2 focus:ring-primary"
>
```

**Reduced Motion Support**:

```css
/* globals.css */
@media (prefers-reduced-motion: reduce) {
  * {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

#### Rate Limiting Pattern

```typescript
// lib/utils/rate-limit.ts — store Map en mémoire, sliding window
// ⚠️ Non distribué entre instances Vercel — à remplacer/compléter avant montée en charge

export function checkRateLimit(
  key: string,        // identifiant unique (user_id, IP)
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number; resetAt: Date }

// Variante atomique check + enregistrement
export function recordRequest(
  key: string,
  maxRequests: number,
  windowMs: number
): { success: boolean; remaining: number; resetAt: Date }

// Usage dans Server Action (lib/actions/media-actions.ts)
const rateLimitResult = recordRequest(`upload:${userId}`, 10, 60 * 1000);
if (!rateLimitResult.success) {
  return { success: false, error: "Trop d'uploads, réessayez plus tard" };
}

// Testing : resetRateLimit(key) + cleanupExpiredEntries(windowMs) périodique (5 min)
```

#### Conformité Patterns Projet (updated Mar 2026)

- ✅ **CRUD Server Actions Pattern** — Toutes mutations via Server Actions avec revalidatePath
- ✅ **DAL SOLID Pattern** — `dalSuccess()/dalError()` partout, helpers centralisés, pas de revalidatePath dans DAL
- ✅ **Dual Schema Pattern** — Server (bigint) vs UI (number) pour éviter casting dangereux
- ✅ **Clean Code** — Fichiers <300 lignes (monolithes splittés dans campagne audit)
- ✅ **TypeScript Strict** — Aucun `any`, type guards, interfaces extensibles
- ✅ **Declarative Schema** — Migrations générées via `supabase db diff`
- ✅ **RLS Granular** — 15 policies (3 tables × 5: select anon/auth, insert/update/delete admin)
- ✅ **Composition Patterns** — Context Providers + compound sub-components (MediaLibrary, MediaDetails, ImageField)
- ✅ **Role guards** — `requireBackofficeAccess()` / `requireAdminOnly()` dans les Server Actions et pages admin
- ✅ **AlertDialog** — Confirmations destructives via shadcn AlertDialog (pas window.confirm)

#### Métriques

- **7 phases** complétées (0, 1, 2, 2.4, 3, 4.1, 4.2, 4.3)
- **3 tables** créées (tags, folders, assignments)
- **4 DAL modules** (3500+ lignes total)
- **8 UI components** (Card, Upload, Picker, Tags, Folders, Bulk, Details, Library)
- **15 RLS policies** granulaires
- **7 bugs critiques** résolus (Phase 4.3)
- **100% WCAG 2.1 AA** conformité

#### Documentation

- Plan principal: `.github/prompts/plan-TASK029-MediaLibrary/plan-TASK029-MediaLibrary.prompt.md`
- Phase reports: `phase3-compliance-report.md`, `phase4-summary.md`, `phase4.3-complete-report.md`
- Implementation guides: `doc/phase3-thumbnails-implementation.md`
- `lib/resend.ts` — Utilise `env.RESEND_API_KEY`
- `supabase/server.ts, client.ts, admin.ts` — Utilise `env` pour credentials
- `lib/dal/*` — Accès uniquement via `env` (pas `process.env`)
- `scripts/*` — Imports `env` (pas dotenv)

### DALResult<T> Pattern (updated Mar 2026)

**Pattern unifié** pour tous les modules DAL (20+ compliant):

```typescript
// lib/dal/helpers/error.ts

// Type definitions (readonly for safety)
export type DALSuccess<T> = { readonly success: true; readonly data: T };
export type DALError = { readonly success: false; readonly error: string; readonly status?: HttpStatusCode };
export type DALResult<T> = DALSuccess<T> | DALError;

// ✅ Factory functions (Mar 2026 — preferred over object literals)
export function dalSuccess<T>(data: T): DALSuccess<T> {
  return { success: true, data };
}

export function dalError(error: string, status?: HttpStatusCode): DALError {
  return { success: false, error, ...(status && { status }) };
}

// Safe error extraction (gère Error, objets { message }, strings)
export function getErrorMessage(err: unknown): string { ... }

// ⚠️ toDALResult() a été supprimé — utiliser exclusivement dalSuccess()/dalError()
```

**Usage** :

```typescript
// ✅ PREFERRED (Mar 2026+)
import { dalSuccess, dalError } from "@/lib/dal/helpers";

export async function fetchItems(): Promise<DALResult<Item[]>> {
  const { data, error } = await supabase.from("items").select("*");
  if (error) return dalError(`[ERR_ITEM_001] ${error.message}`);
  return dalSuccess(data ?? []);
}

// ❌ LEGACY (still works but verbose)
if (error) return { success: false, error: error.message };
return { success: true, data };
```

### DAL Helpers Structure (updated Mar 2026)

```bash
lib/dal/helpers/
├── error.ts      # DALResult<T>, dalSuccess(), dalError(), getErrorMessage()
├── format.ts     # formatTime(), toISODateString(), bytesToHuman(), formatDateFr()
├── slug.ts       # generateSlug()
├── media-url.ts  # buildMediaPublicUrl() (sync, T3 Env)
├── serialize.ts  # BigInt serialization helpers
└── index.ts      # Barrel exports
```

### Server Actions Location

**Pattern** : Server Actions colocalisées avec les pages admin:

```bash
app/(admin)/admin/<feature>/
├── page.tsx        # Server Component
└── actions.ts      # Server Actions (validation + DAL + revalidatePath)
```

> [!CAUTION]
> **Règle critique ⚠️** : `revalidatePath()` UNIQUEMENT dans les Server Actions, JAMAIS dans le DAL.

### Schemas Dual Pattern

**Pattern** : Schémas Server (bigint) + UI (number) séparés:

```typescript
// lib/schemas/<feature>.ts

// Server schema (pour DAL/BDD)
export const FeatureInputSchema = z.object({
  id: z.coerce.bigint(),
  // ...
});

// UI schema (pour formulaires)
export const FeatureFormSchema = z.object({
  id: z.number().int().positive(),
  // ...
});
```

### Props Colocation Pattern

**Pattern** : Props composants colocalisées avec les composants:

```bash
components/features/admin/<feature>/
├── types.ts              # Props interfaces + re-exports
├── Container.tsx         # Smart component
├── View.tsx              # Client component
└── Form.tsx              # Form component
```

### Media Duplicate Prevention Pattern (Dec 2025)

**Pattern** : Détection de fichiers dupliqués via hash SHA-256 avant upload.

#### Architecture

```typescript
// 1. Client: Hash computation
import { computeFileHash } from '@/lib/utils/file-hash';

const fileHash = await computeFileHash(file, (progress) => {
  setHashProgress(progress.percent);
});

// 2. Server Action: Duplicate check
import { findMediaByHash, uploadMedia } from '@/lib/dal/media';

export async function uploadMediaImage(formData: FormData) {
  const fileHash = formData.get('fileHash');
  
  if (fileHash && typeof fileHash === 'string') {
    const existingMedia = await findMediaByHash(fileHash);
    
    if (existingMedia.success && existingMedia.data) {
      return {
        success: true,
        data: {
          mediaId: existingMedia.data.id,
          publicUrl: await getMediaPublicUrl(existingMedia.data.storage_path),
          isDuplicate: true,
        },
      };
    }
  }
  
  // Upload new file with hash
  return await uploadMedia({ file, fileHash });
}

// 3. UI: Toast feedback
if (result.data.isDuplicate) {
  toast.success("Image déjà présente", {
    description: "L'image existe déjà, elle a été réutilisée",
    icon: <CheckCircle2 />,
  });
}
```

#### Database Schema

```sql
-- medias table extension
ALTER TABLE medias ADD COLUMN file_hash char(64);
COMMENT ON COLUMN medias.file_hash IS 'SHA-256 hash for duplicate detection (64 hex chars)';

-- Partial unique index (only non-null hashes)
CREATE UNIQUE INDEX medias_file_hash_unique_idx ON medias(file_hash)
WHERE file_hash IS NOT NULL;
```

#### Hash Utility

**Location**: `lib/utils/file-hash.ts`

**Functions**:

- `computeFileHash(file, onProgress?)` — SHA-256 with chunking
- `isValidFileHash(hash)` — Validate 64 hex chars

**Features**:

- Web Crypto API (browser native)
- 2MB chunk size (memory-efficient)
- Progress callbacks for large files
- ArrayBuffer → hex string conversion

#### DAL Functions

**Location**: `lib/dal/media.ts`

**Exports**:

- `findMediaByHash(fileHash)` — Query by hash
- `getMediaPublicUrl(storagePath)` — Get public URL
- `createMediaRecord()` — Save file_hash on insert

#### UI Pattern

**3-Phase State Machine**:

1. **"hashing"** — Compute SHA-256 + progress bar
2. **"uploading"** — Upload to Storage/DB
3. **"idle"** — Reset after success/error

**Toast Messages**:

- Duplicate: "Image déjà présente" (CheckCircle2 icon)
- New upload: "Image téléversée"

#### Benefits

- ✅ **Storage Economy**: No duplicate files in Supabase
- ✅ **Performance**: O(1) lookup via unique index
- ✅ **UX Clarity**: Explicit user feedback
- ✅ **Data Integrity**: SHA-256 guarantees uniqueness
- ✅ **Scalability**: Chunked reading for large files

#### Related Files

- Migration: `20251222120000_add_media_file_hash.sql`
- Utils: `lib/utils/file-hash.ts`
- DAL: `lib/dal/media.ts`
- Actions: `lib/actions/media-actions.ts`
- Types: `lib/actions/types.ts` (MediaUploadData.isDuplicate)
- UI: `components/features/admin/media/MediaUploadDialog.tsx`

---

### Media DAL Pattern (Dec 2025)

**Pattern** : Centralized Storage/DB operations for media files.

**Location**: `lib/dal/media.ts`

**Exports** (3 public functions):

- `uploadMedia(file, folder, fileName?)` — Full upload workflow
- `deleteMedia(mediaId)` — Full delete workflow (Storage + DB)
- `getMediaById(mediaId)` — Fetch media record

**Helpers** (4 private functions):

- `uploadToStorage(supabase, file, folder, fileName)` — Handle Supabase Storage upload
- `getPublicUrl(supabase, path)` — Retrieve public URL
- `createMediaRecord(supabase, data)` — Insert database record
- `cleanupStorage(supabase, path)` — Best-effort file cleanup

**Usage in Server Actions**:

```typescript
// lib/actions/media-actions.ts
import { uploadMedia, deleteMedia } from '@/lib/dal/media';

export async function uploadMediaImage(formData, folder) {
  const file = formData.get('file');
  const result = await uploadMedia(file, folder);
  
  if (!result.success) {
    return { success: false, error: result.error };
  }
  
  revalidatePath('/admin/medias');
  return { success: true, data: result.data };
}
```

**Benefits**:

- ✅ Eliminates code duplication (120+ lines removed from team/actions.ts)
- ✅ All functions < 30 lines (SOLID compliance)
- ✅ Type-safe with DALResult<T>
- ✅ No revalidatePath() in DAL (respects boundaries)
- ✅ Centralized error handling

**Related Refactoring**:

- `lib/actions/media-actions.ts` — Refactored from 263 to 156 lines (41% reduction)
- `app/(admin)/admin/team/actions.ts` — Removed duplicate Storage helpers

---

### CRUD Pages Pattern (Dec 2025)

**Pattern** : Formulaires CRUD sur pages dédiées (plus inline):

```bash
app/(admin)/admin/<feature>/
├── page.tsx              # Liste avec bouton "Ajouter"
├── loading.tsx           # Skeleton liste
├── actions.ts            # Server Actions CRUD
├── new/
│   ├── page.tsx          # Création (Server Component + FormWrapper)
│   └── loading.tsx       # Skeleton création
└── [id]/
    └── edit/
        ├── page.tsx      # Édition (Server Component + FormWrapper)
        └── loading.tsx   # Skeleton édition
```

**Composants associés** :

```bash
components/features/admin/<feature>/
├── <Feature>ManagementContainer.tsx   # Server Component (liste)
├── <Feature>Form.tsx                   # Form fields (react-hook-form)
├── <Feature>FormWrapper.tsx            # Bridge: sanitize → Server Action → redirect
├── <Feature>List.tsx                   # Liste/grille dumb component
└── <Feature>Card.tsx                   # Card individuel
```

**Avantages** :

- UX améliorée : URL dédiée, navigation back, refresh page
- Séparation claire : Container/Wrapper/Form responsibilities
- `sanitizePayload()` pour contraintes DB (empty string → null)

### React Hook Form Hydration Fix Pattern (Dec 2025)

**Pattern** : Éviter les hydration mismatches avec React Hook Form en utilisant Client Component + next/dynamic.

#### Problème

React Hook Form génère des IDs aléatoires (`_R_xxx`) pour les champs. Ces IDs diffèrent entre:

- Rendu serveur (SSR) : `_R_qinebn5ritrknelb_`
- Rendu client (hydratation) : `_R_6klritpesnesnelb_`

**Erreur résultante** : "A tree hydrated but some attributes of the server rendered HTML didn't match the client properties."

#### Solution

Créer un **Client Component wrapper** utilisant `next/dynamic` avec `ssr: false`.

**Structure** :

```bash
Components Hierarchy:
  Container.tsx (Server Component)
    ↓ fetches data via DAL
  FormWrapper.tsx (Client Component - "use client")
    ↓ next/dynamic with ssr: false
  Form.tsx (Client Component - loaded client-side only)
```

**Implementation** :

```typescript
// FormWrapper.tsx (Client Component)
"use client";

import dynamic from "next/dynamic";
import type { EntityDTO } from "@/lib/schemas/entity";

const EntityForm = dynamic(
  () => import("./EntityForm").then((mod) => ({ default: mod.EntityForm })),
  { 
    ssr: false,
    loading: () => (
      <div className="space-y-4">
        <div className="h-12 w-full animate-pulse rounded-md bg-muted" />
        <div className="h-12 w-full animate-pulse rounded-md bg-muted" />
      </div>
    )
  }
);

interface FormWrapperProps {
  entity: EntityDTO | null;
}

export function FormWrapper({ entity }: FormWrapperProps) {
  return <EntityForm entity={entity} />;
}
```

**Usage in Server Component** :

```typescript
// Container.tsx (Server Component)
import { fetchEntity } from "@/lib/dal/entity";
import { FormWrapper } from "./FormWrapper";

export async function EntityContainer() {
  const result = await fetchEntity();
  
  if (!result.success) {
    return <div>Error: {result.error}</div>;
  }
  
  return <FormWrapper entity={result.data} />;
}
```

#### Files Using This Pattern

- `components/features/admin/home/AboutContentFormWrapper.tsx` — About content form
- `components/features/admin/team/TeamMemberFormClient.tsx` — Team member form

#### Benefits

- ✅ Eliminates hydration mismatch errors
- ✅ Forms render ONLY client-side (consistent IDs)
- ✅ Proper loading states with skeleton
- ✅ Conforme Next.js 16 (`ssr: false` must be in Client Component)
- ✅ Works with react-hook-form, shadcn/ui forms

#### Related Issues Fixed

- React Hook Form ID mismatches on About content form
- React Hook Form ID mismatches on Team member forms (new/edit)

---

### Clean Code Pattern (Dec 2025)

**Pattern** : Extraction logique dans hooks et constantes pour conformité Clean Code.

#### Constants Pattern

**Location** : `lib/constants/<feature>.ts`

```typescript
// lib/constants/hero-slides.ts
export const HERO_SLIDE_LIMITS = {
  TITLE_MAX_LENGTH: 80,
  SUBTITLE_MAX_LENGTH: 120,
  DESCRIPTION_MAX_LENGTH: 500,
} as const;

export const HERO_SLIDE_DEFAULTS = {
  title: "",
  is_active: true,
} as const;

export const ANIMATION_CONFIG = {
  duration: 0.2,
  ease: "easeInOut",
} as const;
```

**Naming** : `*_LIMITS`, `*_DEFAULTS`, `*_CONFIG`

#### Hooks Extraction Pattern

**Location** : `lib/hooks/use<Feature><Action>.ts`

```bash
lib/hooks/
├── useHeroSlideForm.ts       # Form state + submission (53 lines)
├── useHeroSlideFormSync.ts   # Props/form sync via useEffect + form.reset() (38 lines)
├── useHeroSlidesDnd.ts       # Drag & drop with @dnd-kit (73 lines)
└── useHeroSlidesDelete.ts    # Delete confirmation dialog (61 lines)
```

**Rules** :

- Extraire quand composant > 300 lignes
- Hook max ~70-80 lignes
- Single responsibility per hook

#### DRY Component Pattern

**Pattern** : Composant config-driven pour éliminer la duplication.

```typescript
// CtaFieldGroup.tsx — DRY CTA Primary/Secondary
const CTA_CONFIGS = {
  primary: { enabledField: "cta_primary_enabled", labelField: "cta_primary_label", urlField: "cta_primary_url" },
  secondary: { enabledField: "cta_secondary_enabled", ... },
} as const;

export function CtaFieldGroup({ form, type }: Props) {
  const config = CTA_CONFIGS[type];
  // Render fields using config...
}
```

#### ImageField Compound Component Pattern (Mar 2026, replaces ImageFieldGroup)

**Pattern** : Compound component API composable pour tous les champs image admin, remplaçant `ImageFieldGroup.tsx` (supprimé).

**Problème résolu** :

- `ImageFieldGroup` utilisait 4 booleans (`showMediaLibrary`, `showExternalUrl`, `showAltText`, `required`) + prop drilling multi-niveaux
- Non conforme aux Composition Patterns (pas de contexte, pas de composabilité)

**Solution** :

**Compound API** : `components/features/admin/media/ImageField.tsx`

```typescript
export const ImageField = {
  Provider: ImageFieldProvider,     // Context + state management
  SourceActions: ImageFieldSourceActions,  // MediaLibrary picker + URL input
  Preview: ImageFieldPreview,       // Image preview with fallback
  AltText: ImageFieldAltText,       // Alt text field (accessibility)
};
```

**Context** : `image-field/ImageFieldContext.tsx` — interface `{ state, actions, meta }`

```typescript
interface ImageFieldContextValue {
  state: {
    imageUrl: string;
    isValidating: boolean;
    validationError: string | null;
  };
  actions: {
    handleMediaSelect: (media: MediaDTO) => void;
    handleUrlChange: (url: string) => void;
    handleClear: () => void;
  };
  meta: {
    label: string;
    required: boolean;
    form: UseFormReturn<any>;
    imageUrlField: string;
    imageMediaIdField?: string;
  };
}
```

**Usage** :

```tsx
// Composable — chaque sous-composant est optionnel
<ImageField.Provider form={form} imageUrlField="image_url" imageMediaIdField="image_media_id" label="Image">
  <ImageField.SourceActions />
  <ImageField.Preview />
  <ImageField.AltText altTextField="alt_text" />
</ImageField.Provider>

// Minimal (pas de alt text)
<ImageField.Provider form={form} imageUrlField="image_url" label="Photo">
  <ImageField.SourceActions />
  <ImageField.Preview />
</ImageField.Provider>
```

**10 consommateurs migrés** :

- `HeroSlideForm`, `AboutContentForm`, `PresentationFormFields`, `PartnerForm`, `TeamMemberForm`
- `ArticleEditForm`, `ArticleNewForm`, `PressReleaseEditForm`, `PressReleaseNewForm`, `SpectacleFormImageSection`

**Fichiers** :

```bash
components/features/admin/media/
  ImageField.tsx                    # Compound namespace export
  image-field/
    ImageFieldContext.tsx            # Context definition
    ImageFieldProvider.tsx           # State management + validation
    ImageFieldSourceActions.tsx      # MediaLibrary + URL input
    ImageFieldPreview.tsx            # Preview with fallback
    ImageFieldAltText.tsx            # Alt text accessibility
    index.ts                        # Barrel exports
  ImageFieldGroup.tsx               # ❌ SUPPRIMÉ (remplacé)
```

**Fonctionnalités conservées** :

- SSRF Protection via `validateImageUrl()` avec hostname allowlist
- MediaLibraryPicker intégration
- External URL avec validation
- Preview avec fallback SVG placeholder
- Alt text champ accessibilité
- Type-safe génériques TypeScript

#### Clean Code Compliance Checklist (updated Mar 2026)

- ✅ Max 30 lignes par fonction
- ✅ Max 300 lignes par fichier (monolithes splittés dans campagne audit)
- ✅ Aucun commentaire (code auto-documenté)
- ✅ Aucun magic number (constantes nommées dans `lib/constants/`)
- ✅ DRY (pas de duplication — helpers centralisés, compound components)
- ✅ Aucun console.log (supprimés dans campagne audit, `console.error` conservés)
- ✅ `types.ts` colocalisé à côté des composants
- ✅ `AlertDialog` pour confirmations destructives (jamais `window.confirm()`)
- ✅ Dead code purgé (hooks.ts commentés supprimés)
- ✅ Guards de rôle (`requireBackofficeAccess()` / `requireAdminOnly()`) dans toutes les Server Actions admin

### Handler Factorization Pattern (Dec 2025)

**Pattern** : Extraire la logique métier dans des handlers partagés réutilisés par API Routes et Server Actions.

#### Structure

```bash
lib/actions/
├── contact-server.ts      # handleContactSubmission()
├── newsletter-server.ts   # handleNewsletterSubscription()
├── media-actions.ts       # uploadMediaImage(), deleteMediaImage()
├── types.ts               # ActionResult<T>
└── index.ts               # Barrel exports

app/actions/
├── contact.actions.ts     # Server Action wrapper
└── newsletter.actions.ts  # Server Action wrapper

app/api/
├── contact/route.ts       # Délègue à handleContactSubmission()
└── newsletter/route.ts    # Délègue à handleNewsletterSubscription()
```

#### Handler Pattern

```typescript
// lib/actions/contact-server.ts
"use server";
import "server-only";
import { z } from "zod";
import { createContactMessage } from "@/lib/dal/contact";
import { sendContactNotification } from "@/lib/email/actions";
import type { ActionResult } from "./types";

const ContactSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  message: z.string().min(10),
});

export async function handleContactSubmission(
  input: unknown
): Promise<ActionResult<{ status: "sent" }>> {
  try {
    // 1. Validation
    const validated = ContactSchema.parse(input);
    
    // 2. Persist (DAL)
    await createContactMessage(validated);
    
    // 3. Notification (non-bloquante)
    try {
      await sendContactNotification(validated);
    } catch (emailError) {
      console.error("[Contact] Email failed:", emailError);
      // Ne pas échouer l'opération principale
    }
    
    return { success: true, data: { status: "sent" } };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}
```

#### Idempotent DAL Pattern (Newsletter)

```typescript
// lib/dal/newsletter-subscriber.ts
export async function createNewsletterSubscriber(
  email: string
): Promise<DALResult<{ isNew: boolean }>> {
  const supabase = await createClient();
  
  const { error } = await supabase
    .from("abonnes_newsletter")
    .insert({ email, active: true });
  
  // unique_violation = déjà abonné = succès idempotent
  if (error && isUniqueViolation(error)) {
    return { success: true, data: { isNew: false } };
  }
  
  if (error) {
    return { success: false, error: error.message };
  }
  
  return { success: true, data: { isNew: true } };
}
```

#### Avantages

- ✅ **DRY** : Logique centralisée, pas de duplication entre API Route et Server Action
- ✅ **Rétrocompatibilité** : Routes API conservées pour clients externes (curl, mobile)
- ✅ **Progressive Enhancement** : Server Actions pour formulaires JS
- ✅ **Graceful Degradation** : Erreur email ne fait pas échouer l'opération
- ✅ **Idempotence** : Newsletter gère les doublons comme succès

### Upload Générique Pattern (Dec 2025 — Security Hardened Feb 2026)

**Pattern** : Actions d'upload configurables par folder pour toutes les entités, avec validation côté serveur robuste (magic bytes, taille, sanitisation filename).

#### Sécurité (ajoutée 2026-02-18)

**3 protections côté serveur** :

1. **Magic bytes MIME** — détection réelle du format (résiste au spoofing `file.type`)
2. **Taille max 10MB** — vérifiée avant lecture bytes
3. **Sanitisation filename** — path traversal, chars spéciaux, longueur 100 chars

```typescript
// lib/utils/mime-verify.ts
export async function verifyFileMime(file: File): Promise<AllowedUploadMimeType | null> {
  const bytes = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  return detectMimeFromBytes(bytes);
}
// Supporte: image/jpeg, image/png, image/webp, image/avif, image/gif, image/svg+xml, application/pdf
```

```typescript
// lib/dal/media.ts
const MAX_FILENAME_LENGTH = 100;

function sanitizeFilename(rawFilename: string): string {
  const basename = rawFilename.split(/[\/\\]/).pop() ?? "upload";
  const cleaned = basename
    .replace(/[^a-zA-Z0-9._-]/g, "-")  // whitelist
    .replace(/^-+|-+$/g, "")           // trim
    .slice(0, MAX_FILENAME_LENGTH);
  return cleaned || "upload";
}
// Appliqué dans generateStoragePath() ET createMediaRecord() (champ filename BDD)
```

#### Formats Acceptés (7 types MIME)

```typescript
// lib/schemas/media.ts
export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg", "image/png", "image/webp", "image/avif", "image/gif", "image/svg+xml",
] as const;

export const ALLOWED_DOCUMENT_MIME_TYPES = ["application/pdf"] as const;

export const ALLOWED_UPLOAD_MIME_TYPES = [...ALLOWED_IMAGE_MIME_TYPES, ...ALLOWED_DOCUMENT_MIME_TYPES] as const;
export type AllowedUploadMimeType = (typeof ALLOWED_UPLOAD_MIME_TYPES)[number];

export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export function isAllowedUploadMimeType(mime: string): mime is AllowedUploadMimeType { ... }
```

#### Structure

```typescript
// lib/actions/media-actions.ts
"use server";
import "server-only";
import { requireMinRole } from "@/lib/auth/roles";
import { verifyFileMime } from "@/lib/utils/mime-verify";
import { compressImage } from "@/lib/utils/image-compress";
import { recordRequest } from "@/lib/utils/rate-limit";
import type { MediaUploadResult } from "./types";

export async function uploadMediaImage(
  formData: FormData,
  folder: string = "medias"  // bucket par défaut
): Promise<MediaUploadResult> {
  // 0. Auth : editor ou admin requis
  await requireMinRole("editor");

  // 1. Size check 10MB (avant lecture bytes)
  // 2. Magic bytes verification (verifyFileMime — résiste au spoofing file.type)
  // 3. Compression Sharp côté serveur (compressImage, raster only — TASK087)
  // 4. Rate limiting : 10 uploads/min par user (recordRequest)
  // 5. Déduplication SHA-256 (findMediaByHash → isDuplicate)
  // 6. Upload Storage + insert medias (sanitizeFilename appliqué dans le DAL)
}
```

#### Usage

```typescript
// Team photos
const result = await uploadMediaImage(formData, "team");

// Spectacle images
const result = await uploadMediaImage(formData, "spectacles");

// Press releases
const result = await uploadMediaImage(formData, "press");
```

#### ActionResult<T> Type

```typescript
// lib/actions/types.ts
export type ActionResult<T = void> =
  | { success: true; data: T; warning?: string }
  | { success: false; error: string; status?: number };

export function isActionSuccess<T>(
  result: ActionResult<T>
): result is { success: true; data: T } { ... }

export function isActionError<T>(
  result: ActionResult<T>
): result is { success: false; error: string } { ... }
```

### Bfcache Handler Pattern (Dec 2025)

**Pattern** : Prévenir les erreurs d'hydratation React causées par le browser bfcache.

#### Problème

Quand un utilisateur navigue en arrière (ex: depuis une page 404), le browser peut restaurer la page depuis son bfcache (back-forward cache). React tente de re-hydrater avec de nouveaux IDs (`useId()`), causant un mismatch avec les IDs stockés dans le DOM bfcache.

```bash
Error: Hydration failed because the server rendered HTML didn't match the client.
React tree: id="_R_39bn5ri..."
Server HTML: id="_R_d5esnebn..."
```

#### Solution

**Composant** : `components/admin/BfcacheHandler.tsx`

```typescript
"use client";
import { useEffect } from "react";

export function BfcacheHandler() {
  useEffect(() => {
    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) {
        window.location.reload();
      }
    }
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);
  return null;
}
```

**Intégration** : Ajouter au layout admin (ou tout layout avec formulaires React).

```tsx
// app/(admin)/layout.tsx
import { BfcacheHandler } from "@/components/admin/BfcacheHandler";

export default function AdminLayout({ children }) {
  return (
    <>
      <BfcacheHandler />
      {/* ... rest of layout */}
    </>
  );
}
```

#### Conformité

- ✅ **web.dev/bfcache** : Pattern `pageshow` + `event.persisted` + `reload()` explicitement recommandé par Google
- ✅ **Next.js** : bfcache est distinct du Router Cache, pas de solution built-in
- ✅ **React** : Seule solution fiable pour les formulaires avec `useId()`

#### Quand utiliser

- Layouts admin avec formulaires contrôlés (react-hook-form)
- Pages utilisant `useId()` pour les IDs de formulaires
- Applications où les utilisateurs naviguent fréquemment en arrière

#### Référence

- [web.dev/articles/bfcache](https://web.dev/articles/bfcache) — Documentation officielle Google
- Section "Mettre à jour des données obsolètes ou sensibles après la restauration de bfcache"

---

### Role-Based Auth Guard Pattern (TASK076, Mar 2026 — durci TASK096, Mai 2026)

**Pattern** : Guards d'autorisation basés sur la hiérarchie `user < editor < admin`, définis dans [lib/auth/roles.ts](../lib/auth/roles.ts) (+ `role-helpers.ts`). `lib/auth/is-admin.ts` a été supprimé (TASK096) — ne plus l'utiliser.

#### Lecture du rôle (source de vérité)

`getCurrentUserRole()` :

1. `getClaims()` (~2-5ms) : rôle lu depuis `app_metadata` du JWT signé.
2. **Fallback** `getUser()` : appelé **uniquement si le claim vaut `user`**, pour voir immédiatement une promotion depuis `user` (toujours `app_metadata`). Une rétrogradation ou une promotion `editor → admin` n'est prise en compte qu'à l'expiration du JWT (fenêtre acceptée, voir TASK109 et `acl-permissions-role.md`).

**Rôles** : `user` n'a aucun accès au backoffice (middleware + `requireBackofficeAccess()` dans le layout admin exigent `editor`) ; il n'existe pas de rôle « lecture seule du backoffice ». `editor` gère le contenu éditorial, `admin` a l'accès complet.

> [!CAUTION]
> `user_metadata` est modifiable par l'utilisateur et ne doit JAMAIS servir à l'autorisation. Seul `app_metadata` (server-only, signé dans le JWT) est fiable.

#### Guards disponibles

| Guard | Comportement | Usage |
| ----- | ------------ | ----- |
| `requireMinRole(role)` | throw si rôle insuffisant | Server Actions / DAL granulaire |
| `requireBackofficeAccess()` | throw si < editor | Server Actions / DAL éditorial |
| `requireAdminOnly()` | throw si < admin | Server Actions / DAL admin-only |
| `requireBackofficePageAccess()` | redirect `/auth/login` si < editor | Pages admin (Server Components) |
| `requireAdminPageAccess()` | redirect `/auth/login` si < admin | Pages admin-only |

#### Usage

```typescript
// Server Action (contenu éditorial)
export async function updateFeatureAction(id: string): Promise<ActionResult> {
  await requireBackofficeAccess(); // editor ou admin
  // ...
}

// Server Action (admin-only)
export async function deleteUserAction(id: string): Promise<ActionResult> {
  await requireAdminOnly();
  // ...
}

// Page admin Server Component
export default async function AdminTeamPage() {
  await requireBackofficePageAccess(); // redirect si < editor
  const result = await fetchTeamMembers();
  // ...
}
```

**Côté SQL** : même hiérarchie via `public.has_min_role('editor')` / `public.is_admin()` dans les policies RLS — toutes deux `SECURITY INVOKER` + `STABLE` + `set search_path = ''` (voir `supabase/schemas/02b_functions_core.sql`).

---

### `withDisplayToggle` RSC Helper Pattern (Mar 2026)

**Pattern** : Async RSC helper qui skip le rendu ET le data-fetch si un toggle DB est désactivé.

**Fichier** : `lib/utils/with-display-toggle.tsx`

```typescript
export async function withDisplayToggle(
  toggleKey: string,
  renderFn: () => ReactNode | Promise<ReactNode>
): Promise<ReactNode | null> {
  const toggle = await fetchDisplayToggle(toggleKey);
  if (toggle && !toggle.enabled) return null; // Skip render + fetch
  return renderFn(); // Only fetch data + render if enabled
}
```

**Usage dans une page** :

```tsx
// app/(marketing)/page.tsx
export default async function HomePage() {
  return (
    <>
      <HeroContainer />
      {await withDisplayToggle("agenda_accueil", () => <AgendaContainer />)}
      {await withDisplayToggle("newsletter_accueil", () => <NewsletterContainer />)}
    </>
  );
}
```

**Avantages** : Si toggle désactivé, aucun fetch DAL n'est exécuté (vs approach naïve qui fetch puis masque côté client).

---

### `SECTION_RENDERERS` Map-Based Dispatch Pattern (Mar 2026)

**Pattern** : `Record<string, ComponentType>` pour dispatch de sections par clé, éliminant switch/if-else chains.

**Fichier** : `components/features/public-site/compagnie/CompagnieView.tsx`

```typescript
const SECTION_RENDERERS: Record<string, ComponentType<SectionRendererProps>> = {
  hero: SectionHero,
  history: SectionHistory,
  quote: SectionQuote,
  values: SectionValues,
  team: SectionTeam,
  mission: SectionMission,
};

export function CompagnieView({ sections }: CompagnieViewProps) {
  return (
    <>
      {sections.map((section) => {
        const Renderer = SECTION_RENDERERS[section.kind];
        if (!Renderer) return null;
        return <Renderer key={section.id} section={section} />;
      })}
    </>
  );
}
```

**Avantages** : Ajout de nouvelles sections = 1 ligne dans le map + 1 composant. Élimine les monolithes (242L → 49L pour CompagnieView).

---

### `ToggleSection` Admin Component Pattern (Mar 2026)

**Pattern** : Composant DRY pour sections de toggles dans l'admin site-config.

**Fichier** : `components/features/admin/site-config/ToggleSection.tsx`

```typescript
interface ToggleSectionProps {
  config: ToggleSectionConfig;  // { title, description, toggleKeys[] }
  toggles: ToggleMap;
  updatingKey: string | null;
  onToggle: (key: string, enabled: boolean) => void;
}

export function ToggleSection({ config, toggles, updatingKey, onToggle }: ToggleSectionProps)
```

**Types** : `components/features/admin/site-config/types.ts` — `ToggleSectionConfig`, `ToggleCardProps`, `DisplayTogglesViewProps`.

---

### `formatDateFr` Helper (Mar 2026)

**Pattern** : Formatage de date ISO en français avec fallback.

**Fichier** : `lib/dal/helpers/format.ts`

```typescript
export function formatDateFr(
  dateString: string | null,
  fallback = "Non définie"
): string {
  if (!dateString) return fallback;
  try {
    return new Intl.DateTimeFormat("fr-FR", {
      day: "numeric", month: "long", year: "numeric"
    }).format(new Date(dateString));
  } catch {
    return fallback;
  }
}
```

Re-exporté via `lib/dal/helpers/index.ts`.

---

### Audit Remediation Campaign Patterns Summary (Feb-Mar 2026)

**Campagne d'audit systématique** sur 14 features (TASK063-TASK075 + AUDIT-*), établissant des standards récurrents :

#### Standards appliqués uniformément

| Standard | Description | Enforcement |
| -------- | ----------- | ----------- |
| **Role guards** | `requireBackofficeAccess()` / `requireAdminOnly()` dans les Server Actions admin | `lib/auth/roles.ts` |
| **force-dynamic / revalidate** | ISR (`revalidate = 60`) ou `force-dynamic`, jamais les deux | Pages publiques / admin |
| **console.log suppression** | Zéro `console.log` en production, `console.error` conservés | DAL + components |
| **types.ts colocalisé** | Props interfaces dans `types.ts` à côté des composants | `components/features/*/types.ts` |
| **AlertDialog** | `AlertDialog` shadcn pour confirmations destructives, jamais `window.confirm()` | Toutes les actions de suppression |
| **Dead code purge** | `hooks.ts` mort supprimé, code commenté supprimé | 8+ fichiers hooks.ts purgés |
| **WCAG 2.2 AA** | `aria-label`, `aria-required`, keyboard navigation, `focus:ring-2` | Tous les formulaires |
| **SRP splitting** | Monolithes >300L splittés en sous-composants | CompagnieView 242→49L, MediaDetails 324→267L, etc. |
| **dalSuccess/dalError** | Factory functions au lieu de littéraux | 20+ DAL migrés |
| **cache() wrapper** | `React.cache()` sur les DAL read-only fréquemment appelés | 21 fonctions DAL |

## Patterns Architecturaux

### Security Patterns (Database)

#### RLS-Only Access Control Model

**Pattern** : Utiliser exclusivement les politiques RLS pour le contrôle d'accès, jamais de table-level grants.

```sql
-- ❌ ANTI-PATTERN: Table-level grants bypass RLS
GRANT SELECT ON TABLE public.articles_presse TO authenticated;

-- ✅ PATTERN: RLS policies only
CREATE POLICY "Public read published articles"
  ON public.articles_presse FOR SELECT
  TO anon, authenticated
  USING (published_at IS NOT NULL);
```

**Rationale** : Table-level grants court-circuitent RLS et créent des failles de sécurité.

#### SECURITY INVOKER Views Pattern

**Pattern** : Toujours utiliser `WITH (security_invoker = true)` pour les vues.

```sql
-- ❌ ANTI-PATTERN: SECURITY DEFINER (default) = privilege escalation risk
CREATE VIEW public.articles_presse_public AS
  SELECT * FROM articles_presse WHERE published_at IS NOT NULL;

-- ✅ PATTERN: SECURITY INVOKER = principle of least privilege
CREATE VIEW public.articles_presse_public
WITH (security_invoker = true) AS
  SELECT * FROM articles_presse WHERE published_at IS NOT NULL;

-- ⚠️ REQUIRED: Grant permissions on base table for SECURITY INVOKER
GRANT SELECT ON public.articles_presse TO anon, authenticated;
```

**Defense in Depth** :

1. VIEW filtrage (published_at IS NOT NULL)
2. GRANT permissions (table base)
3. RLS policies (row-level filtering)

#### Function Security Pattern

**Pattern** : `SECURITY INVOKER` par défaut, `SECURITY DEFINER` uniquement si justifié.

```sql
-- ✅ DEFAULT PATTERN: SECURITY INVOKER + SET search_path
CREATE OR REPLACE FUNCTION public.generate_slug(input_text text)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER  -- Runs with caller's privileges
AS $$
BEGIN
  SET search_path = '';  -- Prevent SQL injection
  -- Function logic...
END;
$$;

-- ✅ PATTERN ACTUEL (TASK096 + migration 20260502120000): is_admin() en SECURITY INVOKER
-- Rôle lu depuis app_metadata du JWT signé (source de vérité), fallback profiles.role
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT coalesce(
    auth.jwt()->'app_metadata'->>'role',
    (SELECT p.role FROM public.profiles p WHERE p.user_id = auth.uid())
  ) = 'admin';
$$;

-- Hiérarchie user < editor < admin (TASK076) : même structure pour has_min_role(text)
-- voir supabase/schemas/02b_functions_core.sql

-- ⚠️ EXCEPTION PATTERN: SECURITY DEFINER uniquement avec header de rationale documentée
-- (template obligatoire : .github/instructions/Database_Create_functions.instructions.md)
```

#### Admin Authorization Pattern

> [!CAUTION]
> **CRITICAL REQUIREMENT ⚠️** :
> Admin users MUST have profile entry with `role='admin'`

**Pattern** : Profile-based authorization avec `is_admin()` function pour RLS policies.

```sql
-- 1. Profile table with role column
CREATE TABLE public.profiles (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text,
  role text default 'user',
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  constraint profiles_userid_unique unique (user_id)
);

-- 2. is_admin() / has_min_role() (SECURITY INVOKER — TASK096, migration 20260502120000)
-- Source de vérité : app_metadata du JWT signé (fallback profiles.role)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT coalesce(
    auth.jwt()->'app_metadata'->>'role',
    (SELECT p.role FROM public.profiles p WHERE p.user_id = auth.uid())
  ) = 'admin';
$$;

-- 3. RLS policies : has_min_role('editor') pour les tables éditoriales (TASK076),
--    is_admin() réservé aux opérations admin-only
CREATE POLICY "Editors can create spectacles"
ON public.spectacles
FOR INSERT
TO authenticated
WITH CHECK ( (SELECT public.has_min_role('editor')) );

-- 4. Admin profile registration (manual)
INSERT INTO public.profiles (user_id, role, display_name)
VALUES (
  'UUID_FROM_AUTH_USERS',
  'admin',
  'Admin Name'
)
ON CONFLICT (user_id) 
DO UPDATE SET role = 'admin';
```

**Architecture Defense in Depth** :

1. **Middleware Level** : Route protection (`/admin/*` requires auth)
2. **API Level** : `withAdminAuth()` wrapper for endpoints
3. **Database Level** : RLS policies with `is_admin()`

**Common Pitfall** : Authenticated user ≠ Authorized admin

```typescript
// ❌ WRONG: Assume authenticated = admin
const { data: { user } } = await supabase.auth.getUser();
if (user) {
  // User is authenticated but might not be admin!
  await supabase.from('spectacles').insert(data); // RLS ERROR 42501
}

// ✅ CORRECT: Check admin status
const { data: { user } } = await supabase.auth.getUser();
if (!user) {
  return { error: 'Not authenticated', status: 401 };
}

const { data: isAdmin } = await supabase.rpc('is_admin');
if (!isAdmin) {
  return { error: 'Not authorized', status: 403 };
}

// Now safe to perform admin operations
await supabase.from('spectacles').insert(data);
```

**Registration Workflow** :

1. User registers via Supabase Auth → Entry in `auth.users`
2. Admin manually creates profile → Entry in `profiles` table with `role='admin'`
3. `is_admin()` function returns true → RLS allows admin operations

**Troubleshooting** :

```sql
-- Check if profile exists
SELECT * FROM profiles WHERE user_id = auth.uid();

-- Test is_admin() (from application, NOT SQL Editor)
SELECT public.is_admin();

-- Verify auth.uid() (from application)
SELECT auth.uid();
```

**⚠️ SQL Editor Limitation** : Supabase SQL Editor uses `service_role` without user session. `auth.uid()` returns NULL in this environment. Always test user-context functions from the application.

**Complete Procedure** : See `memory-bank/procedures/admin-user-registration.md`

**Discovered in** : TASK021 - Admin Backoffice Spectacles CRUD (16 November 2025)

#### Whitelist Audit Pattern

**Pattern** : Exclure les objets système de l'audit de sécurité pour focus sur business objects.

```sql
-- audit_grants_filtered.sql (production)
SELECT
  schemaname,
  tablename,
  grantee,
  privilege_type
FROM information_schema.table_privileges
WHERE schemaname NOT IN ('information_schema', 'pg_catalog', 'auth', 'extensions')
  AND schemaname NOT LIKE 'pg_%'
  AND grantee IN ('PUBLIC', 'anon', 'authenticated')
  -- Whitelist système Supabase
  AND NOT (schemaname = 'realtime' AND tablename IN ('messages', 'schema_migrations', 'subscription'))
  AND NOT (schemaname = 'storage' AND tablename IN ('buckets', 'objects', 'prefixes', 's3_multipart_uploads', 's3_multipart_uploads_parts'))
ORDER BY schemaname, tablename;
```

**Rationale** : Objets système PostgreSQL/Supabase se ré-appliquent automatiquement; focus sur business objects.

### App Router Pattern

```typescript
// Structure type d'une route
app / layout.tsx; // Layout partagé
page.tsx; // Page principale
loading.tsx; // État de chargement
error.tsx[param] / // Gestion d'erreur // Route dynamique
  page.tsx; // Page avec paramètre
```

### Route Groups Pattern (Next.js 15)

**Introduced**: 11 novembre 2025 - Migration architecture layouts

**Pattern** : Utiliser les parenthèses pour organiser les routes sans affecter l'URL.

```bash
// Structure avec route groups
app/
  layout.tsx                    // Root: HTML shell + ThemeProvider
  (admin)/                      // Route group: admin zone
    layout.tsx                  // Admin layout: AppSidebar + requireBackofficeAccess()
    admin/
      team/page.tsx             // URL: /admin/team
      debug-auth/page.tsx       // URL: /admin/debug-auth
  (marketing)/                  // Route group: public zone
    layout.tsx                  // Public layout: Header + Footer
    page.tsx                    // URL: /
    spectacles/page.tsx         // URL: /spectacles
    compagnie/page.tsx          // URL: /compagnie
```

**Avantages** :

1. **Isolation zones fonctionnelles** : Comportements distincts (auth, UI, navigation)
2. **Layouts dédiés** : Chaque zone a son propre layout sans affecter l'URL
3. **Zero breaking URL** : `/admin/team` reste `/admin/team` (pas `/(admin)/admin/team`)
4. **Meilleure organisation** : Structure claire admin vs public

**Root Layout Pattern** :

```typescript
// app/layout.tsx - HTML shell only
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body className={inter.className}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
```

**Admin Layout Pattern** :

```typescript
// app/(admin)/layout.tsx - Protected with sidebar
import { requireBackofficeAccess, getCurrentUserRole } from "@/lib/auth/roles";
import { AppSidebar } from "@/components/admin/AdminSidebar";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireBackofficeAccess(); // Auth guard (throw if < editor)
  
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <main className="flex-1 p-6">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
```

**Marketing Layout Pattern** :

```typescript
// app/(marketing)/layout.tsx - Public with header/footer
import { Header } from "@/components/marketing/Header";
import { Footer } from "@/components/marketing/Footer";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        {children}
      </main>
      <Footer />
    </div>
  );
}
```

**Middleware Matching avec Route Groups** :

```typescript
// proxy.ts (Next.js 16 — ex middleware.ts, renommé lors de TASK042)
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const claims = await supabase.auth.getClaims();

  // Redirect to login if accessing admin routes without auth
  if (
    !claims &&
    request.nextUrl.pathname.startsWith('/admin')
  ) {
    const url = request.nextUrl.clone();
    url.pathname = '/auth/login';
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Match all paths except:
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico
     * - api/auth (Supabase auth endpoints)
     * - public assets
     */
    '/((?!_next/static|_next/image|favicon.ico|api/auth|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
```

**BREAKING CHANGES** (migration checklist) :

- ✅ Vérifier tous imports/paths relatifs dans les composants
- ✅ Mettre à jour middleware matchers si nécessaire
- ✅ Tester navigation entre zones (admin ↔ public)
- ✅ Valider que layouts s'appliquent correctement
- ✅ Vérifier hydration warnings (pas de html/body dupliqués dans route groups)

**Références** :

- Documentation : `memory-bank/changes/2025-11-11-layouts-admin-sidebar.md`
- Blueprint : `memory-bank/architecture/Project_Architecture_Blueprint_v3.md`
- Commit : 6a2c7d8 "feat(architecture): Complete route groups migration"

### Server Actions Layer Pattern (Next.js 16)

**Introduced**: 27 novembre 2025 - Clean Code & TypeScript Conformity

**Pattern** : Architecture 4-layer avec Server Actions comme couche d'orchestration.

```bash
┌─────────────────────────────────────────────────────────────────┐
│  Presentation (Client Components)                               │
│  └── Form.tsx uses UI schema (number for IDs)                   │
├─────────────────────────────────────────────────────────────────┤
│  Server Actions (lib/actions/)                                  │
│  └── Validation + DAL call + revalidatePath() ← SEUL ENDROIT    │
├─────────────────────────────────────────────────────────────────┤
│  Data Access Layer (lib/dal/)                                   │
│  └── Database ops + DALResult<T> + error codes [ERR_*]          │
├─────────────────────────────────────────────────────────────────┤
│  Database (Supabase)                                            │
│  └── RLS policies + is_admin() checks                           │
└─────────────────────────────────────────────────────────────────┘
```

**Server Action Pattern** :

```typescript
// lib/actions/feature-actions.ts
"use server";
import "server-only";
import { revalidatePath } from "next/cache";
import { createFeature, updateFeature } from "@/lib/dal/feature";
import { FeatureInputSchema } from "@/lib/schemas/feature";

export type ActionResult<T = unknown> =
  | { success: true; data?: T; warning?: string }
  | { success: false; error: string; status?: number };

// Note : la définition canonique (lib/actions/types.ts) utilise T = void par défaut
// et expose les type guards isActionSuccess() / isActionError().

export async function createFeatureAction(input: unknown): Promise<ActionResult> {
  try {
    // 1. Validation Zod (Server schema)
    const validated = FeatureInputSchema.parse(input);
    
    // 2. Appel DAL
    const result = await createFeature(validated);
    
    if (!result.success) {
      return { success: false, error: result.error ?? "Create failed" };
    }
    
    // 3. ✅ Revalidation UNIQUEMENT ICI
    revalidatePath("/admin/feature");
    
    return { success: true, data: result.data };
  } catch (err: unknown) {
    return { 
      success: false, 
      error: err instanceof Error ? err.message : "Unknown error" 
    };
  }
}
```

**DAL Pattern (NO revalidatePath)** :

```typescript
// lib/dal/feature.ts
"use server";
import "server-only";
import { createClient } from "@/supabase/server";
import { requireAdminOnly } from "@/lib/auth/roles";
import type { FeatureInput, FeatureDTO } from "@/lib/schemas/feature";

// ❌ NE PAS importer revalidatePath ici
// import { revalidatePath } from "next/cache";

export interface DALResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function createFeature(
  input: FeatureInput
): Promise<DALResult<FeatureDTO>> {
  await requireAdminOnly();
  
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("features")
    .insert(input)
    .select()
    .single();

  if (error) {
    // Error codes for debugging: [ERR_FEATURE_001]
    return { success: false, error: `[ERR_FEATURE_001] ${error.message}` };
  }

  // ❌ PAS DE revalidatePath() ICI
  return { success: true, data };
}
```

**Dual Zod Schemas Pattern** :

```typescript
// lib/schemas/feature.ts
import { z } from "zod";

// ✅ Schéma SERVER (pour DAL/BDD) — utilise bigint
export const FeatureInputSchema = z.object({
  title: z.string().min(1).max(80),
  image_media_id: z.coerce.bigint().optional(),
});
export type FeatureInput = z.infer<typeof FeatureInputSchema>;

// ✅ Schéma UI (pour formulaires) — utilise number
export const FeatureFormSchema = z.object({
  title: z.string().min(1).max(80),
  image_media_id: z.number().int().positive().optional(),
});
export type FeatureFormValues = z.infer<typeof FeatureFormSchema>;
```

**Client Component with useSyncedState** :

```typescript
// components/features/admin/feature/View.tsx
"use client";
import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useSyncedState } from "@/lib/hooks/use-synced-state";
import { deleteFeatureAction } from "@/lib/actions/feature-actions";

export function View({ initialItems }: { initialItems: FeatureDTO[] }) {
  const router = useRouter();
  // ✅ CRITIQUE : resets during render when props change (after router.refresh())
  const [items, setItems] = useSyncedState(initialItems);

  const handleDelete = useCallback(async (id: bigint) => {
    const result = await deleteFeatureAction(String(id));
    if (result.success) {
      router.refresh(); // ✅ Déclenche re-fetch Server Component
    }
  }, [router]);

  return (/* UI */);
}
```

> [!CAUTION]
> **Règles Critiques** :
>
>1. `revalidatePath()` UNIQUEMENT dans Server Actions
>2. DAL retourne `DALResult<T>` sans revalidation
>3. Schémas UI (number) ≠ Schémas Server (bigint)
>4. `useSyncedState` (jamais `useEffect` + setState) pour re-render après router.refresh() ; `useWatch` au lieu de `form.watch()`
>5. Composants > 300 lignes doivent être splittés

**Références** :

- Documentation : `.github/instructions/crud-server-actions-pattern.instructions.md`
- Blueprint : `memory-bank/architecture/Project_Architecture_Blueprint.md`
- Commit : 8aaefe1 "refactor: Clean Code & TypeScript conformity for TASK026"

#### Patterns compatibles React Compiler (TASK113)

Les règles `react-hooks/set-state-in-effect` et `react-hooks/incompatible-library` sont à 0 ; ne pas les réintroduire.

| Besoin | Pattern |
| --- | --- |
| État local resynchronisé après `router.refresh()` | `useSyncedState(prop)` (`lib/hooks/use-synced-state.ts`) |
| Aucune mutation locale | Lire la prop directement, pas de `useState` |
| Valeur dérivée (avertissement, filtre, groupe) | Calcul pendant le rendu |
| Champ RHF observé | `useWatch({ control, name })`, jamais `form.watch("x")` |
| Media query / préférence système | `useMediaQuery` (`useSyncExternalStore`) |
| État d'une lib externe (embla…) | `useSyncExternalStore` avec snapshot primitif stable |
| Reset à l'ouverture d'un dialog / changement d'entité | Comparer à l'état précédent pendant le rendu (`wasOpen`, `previousFolder`) |
| Fetch au montage | `.then()` + drapeau `isCancelled` ; `setLoading(true)` hors de la fonction appelée par l'effet |

Le setter retourné par `useSyncedState` doit figurer dans les deps des `useCallback`. `form.watch(callback)` (abonnement, ex. `use-form-autosave.ts`) n'est pas signalé.

### Pattern de Server Components et Client Components

```typescript
// Composant Server par défaut
export default async function PageComponent() {
  const data = await fetchData();
  return <ClientComponent initialData={data} />;
}

// Composant Client explicite
"use client";
export function ClientComponent({ initialData }) {
  const [state, setState] = useState(initialData);
  // ...
}
```

### Pattern d'Authentification Optimisée (Next.js 15 + Supabase)

⚠️ **Best Practice 2025** : Utiliser `getClaims()` au lieu de `getUser()` pour une performance 100x meilleure.

```typescript
// ❌ ANCIEN PATTERN (lent ~300ms)
export async function AuthButton() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser(); // Appel réseau
  return user ? <UserMenu user={user} /> : <SignInButton />;
}

// ✅ NOUVEAU PATTERN (rapide ~2-5ms) - Client Component avec réactivité
"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/supabase/client";

interface UserClaims {
  sub: string;
  email?: string;
  [key: string]: unknown;
}

export function AuthButton() {
  const [userClaims, setUserClaims] = useState<UserClaims | null>(null);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    // ✅ OPTIMIZED: getClaims() = ~2-5ms (vérification JWT locale)
    const getClaims = async () => {
      const { data } = await supabase.auth.getClaims();
      setUserClaims(data?.claims ?? null);
      setLoading(false);
    };

    getClaims();

    // Écoute les changements auth en temps réel
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (session?.user) {
          setUserClaims({
            sub: session.user.id,
            email: session.user.email,
            ...session.user.user_metadata,
          });
        } else {
          setUserClaims(null);
        }
        setLoading(false);
      }
    );

    return () => subscription.unsubscribe();
  }, [supabase.auth]);

  if (loading) return <LoadingButton />;
  return userClaims ? <UserMenu email={userClaims.email} /> : <SignInButton />;
}
```

**Avantages** :

- Performance : 2-5ms au lieu de 300ms (100x plus rapide)
- Réactivité : mise à jour automatique via `onAuthStateChange()`
- Compatible : fonctionne dans les layouts qui ne se re-rendent pas
- Conformité : respecte `.github/instructions/nextjs-supabase-auth-2025.instructions.md`

### Pattern DAL (Data Access Layer) côté serveur

```typescript
// lib/dal/home-news.ts
import "server-only";
import { createClient } from "@/supabase/server";

export async function fetchFeaturedPressReleases(limit = 3) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("communiques_presse")
    .select("id, title, slug, description, date_publication, image_url")
    .eq("public", true)
    .order("date_publication", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data ?? [];
}
```

### Pattern DAL Decomposition (Novembre 2025)

**Règle** : Toute fonction DAL > 30 lignes doit être décomposée en helpers focused (< 30 lignes chacun).

**Principes** :

1. **Single Responsibility** : Chaque helper une seule responsabilité (validation, opération DB, gestion erreurs)
2. **Type Guards** : error: unknown avec instanceof checks au lieu de type assertions
3. **Safety Checks** : Vérifications RGPD pour opérations destructives (hard-delete)
4. **JSDoc complète** : Documentation des comportements critiques

```typescript
// lib/dal/team.ts
import "server-only";
import { createClient } from "@/supabase/server";
import { requireAdminOnly } from "@/lib/auth/roles";

type DalResponse<T = null> = {
  success: boolean;
  data?: T;
  error?: string;
  status?: number;
};

/**
 * Permanently deletes a team member from the database (RGPD compliance).
 *
 * CRITICAL: This operation is irreversible. The team member must be inactive
 * before deletion to prevent accidental data loss.
 *
 * @param id - Team member ID to delete
 * @returns Response indicating success or failure
 */
export async function hardDeleteTeamMember(id: number): Promise<DalResponse> {
  try {
    await requireAdminOnly();

    // Helper 1: Validation
    const validationResult = await validateTeamMemberForDeletion(id);
    if (!validationResult.success) return validationResult;

    // Helper 2: DB operation
    const deletionResult = await performTeamMemberDeletion(id);
    if (!deletionResult.success) return deletionResult;

    // revalidatePath() reste dans la Server Action appelante — jamais dans le DAL
    return { success: true };
  } catch (error: unknown) {
    // Helper 3: Error handling
    return handleHardDeleteError(error);
  }
}

// ============================================================================
// Hard Delete Helpers (< 30 lines each)
// ============================================================================

/**
 * Validates team member exists and is inactive before deletion.
 * RGPD safety: prevents accidental deletion of active members.
 */
async function validateTeamMemberForDeletion(
  id: number
): Promise<DalResponse> {
  const member = await fetchTeamMemberById(id);

  if (!member) {
    return {
      success: false,
      error: "Team member not found",
      status: 404,
    };
  }

  if (member.active) {
    return {
      success: false,
      error: "Cannot delete active team member. Deactivate first.",
      status: 400,
    };
  }

  return { success: true };
}

/**
 * Performs database deletion operation.
 */
async function performTeamMemberDeletion(id: number): Promise<DalResponse> {
  const supabase = await createClient();
  const { error: deleteError } = await supabase
    .from("membres_equipe")
    .delete()
    .eq("id", id);

  if (deleteError) {
    console.error("[DAL] Hard delete failed:", deleteError);
    return {
      success: false,
      error: "Failed to delete team member",
      status: 500,
    };
  }

  return { success: true };
}

/**
 * Handles errors with type guards (no assertions).
 */
function handleHardDeleteError(error: unknown): DalResponse {
  console.error("[DAL] hardDeleteTeamMember error:", error);

  // Type guard pattern instead of assertion
  if (error instanceof Error && error.message.includes("Forbidden")) {
    return {
      success: false,
      error: "Insufficient permissions",
      status: 403,
    };
  }

  return {
    success: false,
    error: "Internal error during deletion",
    status: 500,
  };
}
```

**Avantages** :

- ✅ Clean Code compliance (toutes fonctions < 30 lignes)
- ✅ Testabilité maximale (chaque helper testable indépendamment)
- ✅ Maintenabilité (responsabilités séparées)
- ✅ Sécurité RGPD (safety checks explicites)
- ✅ Type safety (type guards au lieu d'assertions)

### Pattern Next.js 15 Async Params (Novembre 2025)

**Nouveau pattern obligatoire** : Migration vers `await context.params` pour compatibilité future.

```typescript
// app/api/admin/team/[id]/hard-delete/route.ts

// ❌ OLD PATTERN (deprecated)
export async function POST(
  request: Request,
  { params }: { params: { id: string } | Promise<{ id: string }> }
) {
  const resolved = (await params) as { id: string }; // Type assertion nécessaire
  const id = Number(resolved.id);
  // ...
}

// ✅ NEW PATTERN (Next.js 15 compatible)
type RouteContext = {
  params: Promise<{ id: string }> | { id: string };
};

export async function POST(_request: Request, context: RouteContext) {
  // Await context.params (compatible Promise ou objet direct)
  const { id: idString } = await context.params;
  
  // Helper pour validation
  const id = parseTeamMemberId(idString);
  
  if (!id) {
    return NextResponse.json(
      { error: "Invalid team member ID" },
      { status: 400 }
    );
  }
  
  // Continue logic...
}

// Helper function pour validation ID
function parseTeamMemberId(id: string): number | null {
  const parsed = Number(id);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
```

**Avantages** :

- ✅ Type-safe sans assertions
- ✅ Compatible Next.js 15 async params
- ✅ Pattern consistant pour tous endpoints
- ✅ Validation centralisée dans helper

### Pattern Server Actions (Next.js 15)

⚠️ **Contrainte critique** : Dans un fichier marqué `"use server"`, tous les exports doivent être des fonctions async.

```typescript
// ❌ INCORRECT - Provoque "Server Actions must be async functions"
"use server";
export const MySchema = z.object({ ... }); // ❌ Export non-async

// ✅ CORRECT - Schema local, seules les fonctions sont exportées
"use server";
const MySchema = z.object({ ... }); // ✅ Local scope
export async function myAction(input) { // ✅ Async export
  const validated = MySchema.parse(input);
  // ...
}

// ✅ CORRECT - Types peuvent être exportés
export type MyInput = z.infer<typeof MySchema>;
```

### Pattern Upload Supabase Storage (TASK022)

**Upload Server Action avec Rollback :**

```typescript
"use server";
import { createClient } from "@/supabase/server";

export async function uploadTeamMemberPhoto(formData: FormData) {
  const supabase = await createClient();
  const file = formData.get("file") as File;
  
  // 1. Validation
  if (!file || file.size > 5 * 1024 * 1024) {
    throw new Error("File too large (max 5MB)");
  }
  
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/avif"];
  if (!allowedTypes.includes(file.type)) {
    throw new Error("Invalid file type");
  }
  
  // 2. Upload to Storage
  const fileName = `team/${Date.now()}-${file.name}`;
  const { data: uploadData, error: uploadError } = await supabase.storage
    .from("medias")
    .upload(fileName, file);
    
  if (uploadError) throw uploadError;
  
  try {
    // 3. Insert metadata to database
    const { data: media, error: dbError } = await supabase
      .from("medias")
      .insert({
        category_id: categoryId,
        storage_path: uploadData.path,
        file_name: file.name,
        file_size: file.size,
        mime_type: file.type,
      })
      .select()
      .single();
      
    if (dbError) throw dbError;
    return media;
    
  } catch (error) {
    // 4. Rollback: delete uploaded file if DB insert fails
    await supabase.storage.from("medias").remove([uploadData.path]);
    throw error;
  }
}
```

**Storage Bucket RLS Policies :**

```sql
-- Public read
create policy "Public read medias"
  on storage.objects for select
  to public
  using ( bucket_id = 'medias' );

-- Authenticated upload
create policy "Authenticated users can upload medias"
  on storage.objects for insert
  to authenticated
  with check ( bucket_id = 'medias' );

-- Authenticated update
create policy "Authenticated users can update medias"
  on storage.objects for update
  to authenticated
  using ( bucket_id = 'medias' )
  with check ( bucket_id = 'medias' );

-- Admin delete
create policy "Admins can delete medias"
  on storage.objects for delete
  to authenticated
  using ( bucket_id = 'medias' and (select public.is_admin()) );
```

**Exemple DAL + Actions avec validation séparée :**

```typescript
// lib/dal/contact.ts
"use server";
const ContactSchema = z.object({ ... }); // Local
export type ContactInput = z.infer<typeof ContactSchema>;
export async function createContact(input: ContactInput) {
  const validated = ContactSchema.parse(input);
  // ...
}

// components/.../actions.ts
"use server";
const FormSchema = z.object({ ... }); // Dupliqué mais nécessaire
export async function submitForm(formData: FormData) {
  const parsed = FormSchema.parse(extractFromFormData(formData));
  await createContact(parsed as ContactInput);
}
```

Principes:

1. Modules `lib/dal/*` marqués `server-only` et sans code client.
2. Les pages/composants serveur appellent la DAL directement; les composants client reçoivent des props sérialisables.
3. Les requêtes respectent les RLS (lecture publique) et délèguent la logique métier au SQL quand pertinent.

### Pattern Suspense + Skeletons

```tsx
import { Suspense } from "react";
import { NewsSkeleton } from "./NewsSkeleton";
import NewsContainer from "./NewsContainer";

export function NewsSection() {
  return (
    <Suspense fallback={<NewsSkeleton />}>
      {/* Server Component */}
      <NewsContainer />
    </Suspense>
  );
}
```

Conseils:

- Les « containers » serveur peuvent inclure un délai artificiel temporaire pour valider l’UX des skeletons.
- Retirer les délais avant prod; garder Suspense pour les vrais temps réseau.
- Toujours retourner `null` si aucune donnée n’est disponible pour éviter un rendu vide cassé.

### Pattern de Gestion d'État

1. **Local State**: useState pour l'état des composants
2. **Global State**: Context API pour les données partagées
3. **Server State**: Server Components pour les données du serveur

## Patterns de Données

### Modèle d'Accès aux Données

```typescript
// Pattern de service Supabase
export async function fetchFeaturedShows(limit = 3) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("spectacles")
    .select("id, title, slug, image_url")
    .eq("public", true)
    .order("updated_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data ?? [];
}
```

### Pattern de Validation

```typescript
// Schéma de validation Zod
const spectacleSchema = z.object({
  title: z.string().min(1),
  date: z.string().datetime(),
  location: z.string(),
  description: z.string(),
});
```

## Patterns d'Interface Utilisateur

### Pattern de Layout

```typescript
// Layout de base
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr">
      <body>
        <Header />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
```

### Pattern de Composant Section

```typescript
// Structure type d'une section
export function Section({
  title,
  description,
  children
}: SectionProps) {
  return (
    <section className="py-12">
      <div className="container">
        <h2>{title}</h2>
        <p>{description}</p>
        {children}
      </div>
    </section>
  );
}
```

## Patterns de Sécurité

### Pattern d'Authentification

```typescript
// Middleware de protection des routes
export const config = {
  matcher: ["/protected/:path*"],
};

export async function middleware(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.redirect("/auth/login");
  }
  return NextResponse.next();
}
```

### Pattern de Protection des Données

```sql
-- Politique RLS Supabase type (exemples)
create policy "Accès public aux spectacles"
  on spectacles
  for select
  to anon, authenticated
  using (public = true);

-- Lecture publique des articles de presse publiés (RLS co-localisé dans 08_table_articles_presse.sql)
create policy "Public press articles are viewable by everyone"
  on articles_presse
  for select
  to anon, authenticated
  using (published_at is not null);

-- Gestion admin
create policy "Admins can update press articles"
  on articles_presse
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- Vue publique pour contourner les problèmes RLS/JWT Signing Keys (oct. 2025)
-- SECURITY INVOKER: runs with querying user privileges (not creator/definer)
create view articles_presse_public
with (security_invoker = true)
as
select id, title, author, type, chapo, excerpt, source_publication, source_url, published_at, created_at
from articles_presse
where published_at is not null;

-- IMPORTANT: SECURITY INVOKER views require base table GRANT permissions
grant select on articles_presse to anon, authenticated;
grant select on articles_presse_public to anon, authenticated;
```

**Pattern Defense in Depth (oct. 2025)** :

Modèle de sécurité en trois couches pour SECURITY INVOKER views :

1. **VIEW (SECURITY INVOKER)** : Filtre WHERE + exécution avec privilèges utilisateur
2. **GRANT PERMISSIONS** : Contrôle d'accès de base sur table (anon/authenticated SELECT)
3. **RLS POLICIES** : Filtrage fin au niveau des lignes

**Root cause patterns (Troubleshooting RLS)** :

- RLS activé sans policies → PostgreSQL deny all by default (comportement sécurisé)
- SECURITY INVOKER sans GRANT → Vue inaccessible pour anon users
- **Fix** : Appliquer policies RLS + GRANT SELECT sur table base

Optimisations RLS recommandées:

- Appeler les fonctions dans les policies via `(select ...)` pour initPlan.
- Index partiels alignés sur les filtres RLS (ex: `published_at is not null` sur `articles_presse`).
- **Vues publiques** : pour contourner incompatibilités RLS avec JWT Signing Keys, créer des vues avec permissions directes.
- **Testing** : Toujours tester avec `SET ROLE anon` pour simuler utilisateurs anonymes

Documentation complète : `doc/rls-policies-troubleshooting.md`

Optimisations RLS recommandées:

- Appeler les fonctions dans les policies via `(select ...)` pour initPlan.
- Index partiels alignés sur les filtres RLS (ex: `published_at is not null` sur `articles_presse`).

## Patterns de Performance

### Pattern de Chargement d'Image

```typescript
// Utilisation optimisée des images
<Image
  src={imageUrl}
  alt={description}
  width={800}
  height={600}
  placeholder="blur"
  priority={isPriority}
/>
```

### Pattern de Loading State

```typescript
// État de chargement type
export default function Loading() {
  return (
    <div className="loading-container">
      <LoadingSpinner />
      <p>Chargement en cours...</p>
    </div>
  );
}
```

## Patterns de Test

### Pattern de Test Unitaire

```typescript
// Structure type d'un test
describe('SpectacleCard', () => {
  it('affiche correctement les informations du spectacle', () => {
    const spectacle = {
      title: 'Test Spectacle',
      date: '2025-12-01',
    };
    render(<SpectacleCard spectacle={spectacle} />);
    expect(screen.getByText('Test Spectacle')).toBeInTheDocument();
  });
});
```

## Documentation des Patterns

### Pattern de Documentation de Composant

```typescript
/**
 * Affiche une carte de spectacle avec les informations essentielles
 * @param {Spectacle} spectacle - Les données du spectacle à afficher
 * @param {boolean} [isPreview] - Si true, affiche une version réduite
 * @returns {JSX.Element} Carte de spectacle
 */
export function SpectacleCard({ spectacle, isPreview }: SpectacleCardProps) {
  // Implementation
}
```

## Patterns d'Extension

### Pattern de Plugin

```typescript
// Structure type d'un plugin
export interface Plugin {
  name: string;
  init: () => Promise<void>;
  hooks: {
    beforeRender?: () => Promise<void>;
    afterRender?: () => Promise<void>;
  };
}
```

## Pattern WCAG 2.5.5 Target Size (Accessibilité AAA)

Objectif: garantir une taille minimale de 44×44px pour tous les éléments interactifs (boutons, liens, champs de saisie) conformément au critère WCAG 2.5.5 (niveau AAA).

### 1. Composants UI de base (mise à niveau globale)

**Button (`components/ui/button.tsx`):**

```typescript
size: {
  default: "h-11 px-4 py-2",     // 44px (était 36px)
  sm: "h-11 rounded-md px-3",    // 44px (était 32px)
  lg: "h-12 rounded-md px-8",    // 48px (était 40px)
  icon: "h-11 w-11",             // 44px (était 36px)
}
```

**Input (`components/ui/input.tsx`):**

```typescript
className: "h-11 w-full ..."; // 44px (était 36px)
```

### 2. Plugin Tailwind touch-hitbox

Pour les éléments visuellement petits qui nécessitent une zone tactile étendue (ex: indicateurs de slides) :

**Plugin (`lib/plugins/touch-hitbox-plugin.js`):**

```javascript
'.touch-hitbox::before': {
  content: '""',
  position: 'absolute',
  minWidth: '44px',
  minHeight: '44px',
  // ... positionnement centré
}
```

**Usage:**

```tsx
<button className="touch-hitbox overflow-hidden">
  <span className="block w-3 h-3 rounded-full transition-all hover:scale-110">
    {/* Élément visuel petit (12px) */}
  </span>
</button>
```

### 3. Exceptions WCAG autorisées

- **Exception inline** : Liens dans un paragraphe de texte (ex: "Voir nos [<conditions générales>](`/`)")
- **Exception équivalente** : Si plusieurs cibles effectuent la même action, une seule doit respecter 44px
- **Exception essentielle** : Quand modifier la taille changerait l'information (rare, documenter)

### 4. Recommandations mobiles (bis)

```css
@media (max-width: 768px) {
  .interactive-element {
    min-width: 48px; /* Plus généreux sur tactile */
    min-height: 48px;
  }
}
```

Principes:

- **Cohérence** : Tous les boutons/inputs respectent automatiquement 44px minimum
- **Zone stable** : Le plugin `touch-hitbox` crée une zone de détection fixe indépendante des effets visuels (scale, hover)
- **Prévention du trembling** : L'effet `hover:scale-XX` s'applique sur l'enfant, pas sur la zone tactile
- **Documentation** : Voir `.github/copilot/wcag_target_size.instructions.md` et `touch_hitbox.instructions.md`

## Mise à Jour des Patterns

Ces patterns sont mis à jour au fur et à mesure que le projet évolue. Chaque nouveau pattern significatif doit être documenté ici pour maintenir la cohérence du code.

## Cartographie Épiques ↔ Schéma SQL

## Pattern Newsletter Unifiée

Objectif: unifier l'inscription newsletter derrière une API unique, factoriser la logique client via un hook partagé et contrôler l'affichage via un réglage DAL côté serveur.

Composants clés:

### 1. API route `app/api/newsletter/route.ts`

>

- Méthode POST, corps validé par Zod `{ email, consent?, source? }`.
- Upsert idempotent sur `public.abonnes_newsletter` avec `onConflict: 'email'`.
- Stocke `metadata` JSON: `{ consent, source }`.
- Retourne `{ status: 'subscribed' }` en succès, erreurs typées sinon.

### 2. Hook partagé `lib/hooks/useNewsletterSubscribe.ts`

>

- Signature: `useNewsletterSubscribe({ source?: string })`.
- Gère `email`, `isSubscribed`, `isLoading`, `errorMessage` et handlers `handleEmailChange`, `handleSubmit`.
- Appelle `POST /api/newsletter`; surface d'erreur unifiée pour l'UI.

### 3. Gating via DAL `lib/dal/home-newsletter.ts`

- Marqué `server-only`.
- Lit `configurations_site` clé `public:home:newsletter`.
- Valide via Zod et applique des valeurs par défaut (fallback sûrs).
- Les containers serveur retournent `null` si désactivé.

### 4. Server/Client split + Suspense

- Server Container: `NewsletterContainer.tsx` appelle la DAL et rend le Client seulement si activé.
- Client Container: consomme le hook partagé et passe l'état/handlers à la View.
- Envelopper dans `<Suspense fallback={<NewsletterSkeleton />}>` avec délai artificiel (1500 ms) temporaire pour valider l'UX; à retirer avant prod.

Principes:

- Aucune duplication entre Home et Contact: tous les formulaires postent vers la même API et réutilisent le même hook.
- RLS: insert anonyme autorisé sur `abonnes_newsletter` uniquement; lecture/gestion réservées aux admins.
- UI: affiche les messages d'erreur (`errorMessage`) et l'état de succès; neutralise les délais artificiels avant production.

## Pattern Page éditoriale (DAL + Fallback + Suspense)

Objectif: structurer une page éditoriale 100% Server Components en lisant les contenus via une DAL server-only, en enveloppant l’affichage avec Suspense + skeleton, et en garantissant un contenu de secours en cas d’absence de données en base (fallback automatique).

Composants clés (exemple « La Compagnie »):

1. DAL server-only
   - `lib/dal/compagnie.ts` → valeurs institutionnelles, membres d’équipe (RLS lecture publique).
   - `lib/dal/compagnie-presentation.ts` → sections éditoriales dynamiques depuis `public.compagnie_presentation_sections` (triées par `position`, `active = true`).
   - Validation Zod des enregistrements, mapping des champs spécifiques (`quote_text`, `quote_author` → bloc citation), et retour de types sérialisables.

2. Conteneur serveur (orchestration)
   - `components/features/public-site/compagnie/CompagnieContainer.tsx` (Server Component async): agrège les fetchs DAL en parallèle (`Promise.all`), peut inclure un délai artificiel temporaire (1500 ms) pour valider les skeletons durant le design/UX.
   - Passe des props propres à la View (sections, valeurs, équipe) — aucun état client ici.

3. View présentielle (dumb component)
   - `components/features/public-site/compagnie/CompagnieView.tsx`: rend les sections/valeurs/équipe à partir de props; aucun accès direct à la DAL.

4. Suspense + Skeleton
   - `app/compagnie/page.tsx` enveloppe `<CompagnieContainer />` dans `<Suspense fallback={<CompagnieSkeleton />}>`.
   - Conserver Suspense en prod; supprimer les délais artificiels.

5. Fallback automatique (robustesse)
   - Dans `lib/dal/compagnie-presentation.ts`: si la requête échoue ou retourne 0 lignes, retourner un contenu local de secours `compagniePresentationFallback` (ancien mock renommé et marqué « `[DEPRECATED FALLBACK]` »).
   - But: éviter les pages vides en environnement vierge ou lors d’un incident ponctuel; tracer l’erreur côté logs si pertinent.

6. Dépréciation des mocks
   - Les anciens hooks/données mocks sont conservés de façon transitoire avec en-tête `[DEPRECATED MOCK]` et ne doivent plus être importés directement. Toute lecture passe par la DAL côté serveur.

Principes:

- Serveur par défaut pour la lecture; aucune logique de fetching dans les composants client.
- Zod au plus près des frontières de données (DAL) pour sécuriser l’UI.
- Idempotence/robustesse: fallback local strictement limité à l’affichage public.
- Respect RLS: politiques SELECT publiques sur les tables éditoriales; mutations uniquement via back‑office.

## Pattern Page Spectacles (DAL + Suspense + dépréciation hooks)

Objectif: afficher la liste des spectacles à partir de la BDD en lecture serveur, en suivant le même pattern que les autres pages publiques (Server Container, DAL, Suspense/Skeleton), et en dépréciant les anciens hooks clients de mock.

Composants clés:

### 1. DAL server-only

- `lib/dal/spectacles.ts` → lit `public.spectacles` (id, title, slug, short_description, image_url, premiere, public). Retourne un tableau typed; logge les erreurs et fallback vide.

### 2. Conteneur serveur

- `components/features/public-site/spectacles/SpectaclesContainer.tsx` (async Server Component): ajoute un délai artificiel (≈1200 ms) pour valider les skeletons (TODO: remove), récupère les spectacles via DAL, mappe vers les props de `SpectaclesView` et split courant/archives en attendant une logique métier plus fine.

### 3. View présentielle (Client)

## Pattern Kit Média avec URLs Externes

Objectif: permettre le téléchargement de médias (logos, photos, PDFs) via URLs externes stockées dans metadata, sans dépendre de Supabase Storage pour les seeds de démo.

Composants clés:

### 1. Schéma de données flexible

- Table `medias` avec colonne `metadata jsonb` pour stocker des propriétés arbitraires
- Champ `metadata.external_url` (string optionnel) pour URLs de téléchargement externes
- Champ `metadata.type` pour catégoriser les médias (logo, photo, press_kit, etc.)

### 2. Seed avec URLs externes

```sql
-- Exemple de seed avec URL externe
insert into public.medias (storage_path, filename, mime, size_bytes, alt_text, metadata)
select 'photos/spectacle-scene-1.jpg', 'spectacle-scene-1.jpg', 'image/jpeg', 2048000,
  'Scène du spectacle - Photo 1',
  '{"type": "photo", "resolution": "300dpi", "usage": "press", "external_url": "https://images.unsplash.com/photo-xxx?w=1920"}' ::jsonb
where not exists (select 1 from public.medias where storage_path = 'photos/spectacle-scene-1.jpg');
```

### 3. DAL avec priorisation des URLs externes

```typescript
// lib/dal/presse.ts
interface MediaMetadata {
  type?: string;
  title?: string;
  external_url?: string;
  [key: string]: string | number | boolean | undefined;
}

interface MediaRow {
  storage_path: string;
  metadata: MediaMetadata | null;
  // ...
}

export async function fetchMediaKit(): Promise<MediaKitItemDTO[]> {
  const { data } = await supabase
    .from("medias")
    .select("storage_path, metadata, ...")
    .or("storage_path.like.press-kit/%,storage_path.like.photos/%");

  return (data ?? []).map((row: MediaRow) => {
    // Prioriser l'URL externe si disponible
    const externalUrl = row.metadata?.external_url;
    const fileUrl = externalUrl
      ? String(externalUrl)
      : `/storage/v1/object/public/${row.storage_path}`;

    return { fileUrl /* ... */ };
  });
}
```

### 4. Types stricts (pas de `any`)

```typescript
// Interfaces explicites pour chaque type de row
interface MediaRow {
  storage_path: string;
  filename: string | null;
  metadata: MediaMetadata | null;
  // ...
}

// Utilisation stricte dans les maps
return (data ?? []).map((row: MediaRow) => {
  /* ... */
});
```

Principes:

- **Hybride Storage/Externe** : Les médias peuvent pointer vers Supabase Storage (chemin local) OU vers une URL externe (metadata.external_url)
- **Priorisation** : La DAL priorise toujours `metadata.external_url` si présent, sinon utilise `storage_path`
- **Idempotence** : Seeds utilisent `WHERE NOT EXISTS` pour éviter les duplications
- **Conformité TypeScript** : Aucun `any`, interfaces explicites pour tous les types de données
- **Flexibilité** : Permet des seeds de démo fonctionnels (Unsplash, PDFs publics) sans configuration Storage complexe

### 3. View présentielle (Client) (bis)

- `components/features/public-site/spectacles/SpectaclesView.tsx` (client) rend l’UI; affiche `<SpectaclesSkeleton />` si `loading`.

### 4. Suspense + Skeleton

- La page `app/spectacles/page.tsx` peut envelopper le container dans `<Suspense fallback={<SpectaclesSkeleton />}>` pour du streaming progressif.

### 5. Dépréciation des hooks mocks

- `components/features/public-site/spectacles/hooks.ts` → marqué `[DEPRECATED MOCK]`. L’export est retiré du barrel file; toute lecture passe par la DAL côté serveur.

Notes:

- - TODO remapper `genre`, `duration_minutes`, `cast`, `status`, `awards` selon le schéma réel lorsqu'ils seront disponibles (actuellement valeurs par défaut documentées dans le container).

## Pattern Spectacles Archivés (Octobre 2025)

Objectif: afficher les spectacles archivés de manière contrôlée via toggle utilisateur, en utilisant une approche RLS simplifiée.

### Approche choisie

Au lieu de créer une politique RLS complexe, les spectacles archivés sont marqués :

- `public = true` (comme les spectacles courants)
- `status = 'archive'` (pour différenciation)

### Avantages

1. **Simplicité RLS** : Pas besoin de politique additionnelle, la politique standard `public = true` fonctionne
2. **Flexibilité UI** : Le filtrage se fait côté application (Container/View)
3. **Maintenance** : Moins de complexité dans les politiques de sécurité

### Implémentation

```typescript
// Container (Server Component)
const allSpectacles = await fetchAllSpectacles();
const archivedShows = allSpectacles.filter((s) => s.status === "archive");
const currentShows = allSpectacles.filter((s) => s.status !== "archive");

// View (Client Component)
const [showAllArchived, setShowAllArchived] = useState(false);
const displayedArchived = showAllArchived
  ? archivedShows
  : archivedShows.slice(0, threshold);
```

### Migration de données

```sql
-- Seed migration (20250926153000_seed_spectacles.sql)
UPDATE public.spectacles
SET public = true
WHERE status = 'archive';
```

## Pattern UI Flexbox pour Alignement (Octobre 2025)

Objectif: garantir l'alignement des boutons d'action en bas des cartes, indépendamment de la hauteur du contenu variable.

### Pattern de base

```tsx
<Card className="flex flex-col">
  <CardHeader>
    <CardTitle>{title}</CardTitle>
  </CardHeader>
  <CardContent className="flex-1 flex flex-col">
    <div className="flex-1">
      {/* Contenu variable (description, etc.) */}
      <p>{description}</p>
    </div>
    <Button className="mt-auto">Action</Button>
  </CardContent>
</Card>
```

### Classes clés

- `flex flex-col` sur Card : Active le flex vertical
- `flex-1 flex flex-col` sur CardContent : Prend tout l'espace disponible et active flex interne
- `flex-1` sur le conteneur de contenu : Pousse le contenu vers le haut
- `mt-auto` sur le Button : Pousse le bouton vers le bas

### Cas d'usage

- Press releases cards avec descriptions de longueurs variables
- Cards de spectacles avec différentes quantités d'informations
- Toute grille de cartes nécessitant un alignement cohérent

### Exemple appliqué (PresseView.tsx)

```tsx
{
  pressReleases.map((release) => (
    <Card
      key={release.id}
      className="flex flex-col overflow-hidden hover:shadow-lg transition-shadow"
    >
      <CardHeader>
        <CardTitle className="text-xl">{release.title}</CardTitle>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col">
        <div className="flex-1 space-y-4">
          <p className="text-muted-foreground">{release.description}</p>
          <p className="text-sm text-muted-foreground">
            {format(new Date(release.date_publication), "d MMMM yyyy", {
              locale: fr,
            })}
          </p>
        </div>
        <Button asChild className="mt-auto">
          <Link href={release.pdf_url} target="_blank">
            <Download className="mr-2 h-4 w-4" />
            Télécharger le PDF
          </Link>
        </Button>
      </CardContent>
    </Card>
  ));
}
```

### Résultat

Tous les boutons "Télécharger le PDF" sont parfaitement alignés horizontalement, même si les titres et descriptions ont des longueurs différentes.

## Pattern Warning System (Octobre 2025)

Objectif: permettre les opérations critiques (BDD) même si les opérations secondaires (email) échouent, en retournant un avertissement.

### Pattern de base

```typescript
// API Route avec warning pattern
export async function POST(request: NextRequest) {
  const validated = Schema.parse(await request.json());

  // 1. Opération critique (BDD) toujours prioritaire
  await createRecord(validated);

  // 2. Opération secondaire (email) avec catch silencieux
  let emailSent = true;
  try {
    await sendEmail(validated);
  } catch (error) {
    console.error("[Email] Failed:", error);
    emailSent = false; // Ne pas throw, juste logger
  }

  // 3. Retour avec warning optionnel
  return NextResponse.json(
    {
      status: "success",
      ...(!emailSent && { warning: "Email notification could not be sent" }),
    },
    { status: 201 }
  );
}
```

### Server Action avec warning

```typescript
"use server";

export async function submitAction(formData: FormData) {
  const validated = Schema.parse(extractData(formData));

  // Opération BDD
  await createRecord(validated);

  // Email avec catch
  let emailSent = true;
  try {
    await sendEmail(validated);
  } catch (error) {
    console.error("[Action] Email failed:", error);
    emailSent = false;
  }

  return {
    success: true,
    ...(!emailSent && { warning: "Email could not be sent" }),
  };
}
```

### Cas d'usage

- Newsletter: `{status:'subscribed', warning?:'Confirmation email could not be sent'}`
- Contact: `{status:'sent', warning?:'Admin notification could not be sent'}`
- Toute opération où l'email est secondaire

## Pattern RGPD Data Protection (Octobre 2025)

Objectif: protéger les données personnelles via RLS Supabase et pattern d'insertion sécurisé conforme RGPD.

### DAL avec INSERT sans SELECT

```typescript
"use server";
import "server-only";

export async function createContactMessage(input: ContactInput) {
  const supabase = await createClient();

  // RGPD: INSERT sans SELECT pour éviter exposition RLS
  // Si RLS bloque SELECT, l'erreur n'affecte pas l'insertion
  const { error } = await supabase.from("messages_contact").insert(payload);
  // ❌ PAS DE .select() ici

  if (error) {
    // Idempotence: unique_violation = déjà enregistré = succès
    if (error.code === "23505") {
      return { success: true };
    }
    throw new Error(`Database error: ${error.message}`);
  }

  return { success: true };
}
```

### RLS Policies Pattern

```sql
-- Lecture: Admin seulement (protection données sensibles)
CREATE POLICY "Admin can read personal data"
  ON messages_contact FOR SELECT
  TO authenticated
  USING ((SELECT public.is_admin()));

-- Insertion: Public (formulaires)
CREATE POLICY "Anyone can insert messages"
  ON messages_contact FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);
```

### Commentaires RGPD dans le code

```typescript
// lib/dal/contact.ts
// RGPD: Utilise .insert() sans .select() pour éviter les blocages RLS
// Les données personnelles (email, nom) ne sont lisibles que par les admins

// supabase/schemas/10_tables_system.sql
-- RGPD: Seuls les admins peuvent lire les données personnelles
-- (prénom, nom, email, téléphone)
CREATE POLICY "Admin can read all contact messages"...
```

### Principes RGPD

1. **Data Minimization**: Ne retourner que le nécessaire
2. **Access Control**: RLS empêche lecture publique
3. **Insert-only Pattern**: `.insert()` sans `.select()` évite erreurs RLS
4. **Audit Trail**: Logs SQL pour traçabilité
5. **Idempotence**: Error 23505 traité comme succès

### Documentation conformité

- Vérifier conformité avec `.github/instructions/Create_RLS_policies.Instructions.md`
- Vérifier conformité avec `.github/instructions/Declarative_Database_Schema.Instructions.md`
- Documenter dans `doc/RGPD-Compliance-Validation.md`

## Pattern Email Service Architecture (Octobre 2025)

Objectif: architecture en couches pour l'envoi d'emails transactionnels via Resend avec templates React Email, validation Zod, et logging en base de données.

### Architecture en couches

```bash
User → API Endpoint → Zod Validation → DAL Insert →
  Email Action → Template Render → Resend API → Email Sent
```

### Composants clés

**1. Template Layer** (`emails/`)

- Templates React Email avec Tailwind CSS
- `email-layout.tsx` : Layout partagé (header/footer branding)
- `components.utils.tsx` : Composants réutilisables (sections, boutons, texte)
- Templates : `newsletter-confirmation.tsx`, `contact-message-notification.tsx`

**2. Action Layer** (`lib/email/actions.ts`)

```typescript
"use server";

import { Resend } from "resend";
import { SITE_CONFIG } from "@/lib/site-config";

const resend = new Resend(process.env.RESEND_API_KEY);

export async function sendEmail({
  to,
  subject,
  react
}: SendEmailParams) {
  const { data, error } = await resend.emails.send({
    from: SITE_CONFIG.EMAIL.FROM,
    to,
    subject,
    react
  });

  if (error) {
    throw new Error(`Email send failed: ${error.message}`);
  }

  return data;
}

export async function sendNewsletterConfirmation(email: string) {
  await sendEmail({
    to: email,
    subject: "Confirmation d'inscription newsletter",
    react: <NewsletterConfirmation email={email} />
  });
}
```

**3. Validation Layer** (`lib/email/schemas.ts`)

```typescript
import { z } from "zod";

export const NewsletterSubscriptionSchema = z.object({
  email: z.string().email("Email invalide"),
  consent: z.boolean().optional(),
  source: z.string().optional(),
});

export type NewsletterSubscription = z.infer<
  typeof NewsletterSubscriptionSchema
>;
```

**4. API Layer** (`app/api/newsletter/route.ts`)

```typescript
import { NextRequest, NextResponse } from "next/server";
import { NewsletterSubscriptionSchema } from "@/lib/email/schemas";
import { createNewsletterSubscription } from "@/lib/dal/home-newsletter";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validated = NewsletterSubscriptionSchema.parse(body);

    // Insert en base (triggers email via Supabase function)
    await createNewsletterSubscription(validated);

    return NextResponse.json({ status: "subscribed" }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: "Subscription failed" }, { status: 500 });
  }
}
```

**5. Custom Hooks** (`lib/hooks/`)

```typescript
// lib/hooks/useNewsletterSubscribe.ts
"use client";

import { useState, FormEvent } from "react";

export function useNewsletterSubscribe({ source }: { source?: string } = {}) {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubscribed, setIsSubscribed] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage("");

    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, consent: true, source }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Subscription failed");
      }

      setIsSubscribed(true);
      setEmail("");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unknown error");
    } finally {
      setIsLoading(false);
    }
  };

  return {
    email,
    setEmail,
    handleSubmit,
    isLoading,
    errorMessage,
    isSubscribed,
  };
}
```

### Principes

- **Server-only actions** : Directive `"use server"` obligatoire sur tous les fichiers d'actions email
- **Validation Zod** : Double validation (runtime + types) pour sécurité maximale
- **Error handling** : Gestion explicite des erreurs avec messages utilisateur clairs
- **Database logging** : Tous les emails envoyés sont loggés dans Supabase pour audit
- **Template consistency** : Utilisation du layout partagé pour branding cohérent
- **Hook reusability** : Hooks partagés dans `lib/hooks/` pour éviter duplication

### Database Tables

```sql
-- abonnes_newsletter
CREATE TABLE public.abonnes_newsletter (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  date_inscription timestamptz DEFAULT now(),
  statut text DEFAULT 'active',
  metadata jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- messages_contact
CREATE TABLE public.messages_contact (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name text NOT NULL,
  last_name text NOT NULL,
  email text NOT NULL,
  phone text,
  message text NOT NULL,
  consent boolean NOT NULL,
  metadata jsonb,
  created_at timestamptz DEFAULT now()
);
```

### Testing

> **Scripts de test** (`scripts/`)

- `test-email-integration.ts` : Test envoi emails via API (désactivé)
- `check-email-logs.ts` : Vérification logs base de données
- `test-webhooks.ts` : Test configuration webhooks Resend

> **Commandes**

```bash
# pnpm run test:email     # Test emails (supprimé)
pnpm run test:logs      # Check DB logs
pnpm run test:webhooks  # Test webhooks
pnpm run test:resend    # Run all tests
```

### Documentation

- `memory-bank/architecture/Email_Service_Architecture.md` : Architecture complète
- `TESTING_RESEND.md` : Guide de test
- `.github/instructions/resend_supabase_integration.md` : Instructions d'intégration

### Admin Invitation System Patterns (Novembre 2025)

**Introduced**: 21 novembre 2025 - TASK032 Admin User Invitation System

**Pattern**: Architecture sécurisée pour inviter des utilisateurs externes à devenir admins, avec validation, rate limiting, audit logging et email notifications.

#### Core Components Pattern

```typescript
// 1. DAL Layer - Server-only data access with validation
// lib/dal/admin-users.ts
"use server";
import "server-only";
import { z } from "zod";
import { createClient } from "@/supabase/server";
import { requireAdminOnly } from "@/lib/auth/roles";

const InviteUserSchema = z.object({
  email: z.string().email(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
});

export async function inviteUser(input: unknown) {
  // Validation
  const validated = InviteUserSchema.parse(input);
  
  // Admin authorization
  await requireAdminOnly();
  
  // Rate limiting (5 invites/hour per admin)
  await checkRateLimit();
  
  // Business logic
  const supabase = await createClient();
  const { data: existingUser } = await supabase.auth.admin.getUserByEmail(validated.email);
  
  if (existingUser) {
    throw new Error("User already exists");
  }
  
  // Create invitation record
  const invitation = await createInvitationRecord(validated);
  
  // Send invitation email
  await sendInvitationEmail(invitation);
  
  // Audit logging
  await logAdminAction('user_invitation', { email: validated.email });
  
  return invitation;
}
```

#### Email Service Integration Pattern

```typescript
// 2. Email Actions - React Email templates with Resend
// lib/email/actions.ts
"use server";

import { Resend } from "resend";
import { InvitationEmail } from "@/emails/invitation-email";

export async function sendInvitationEmail(invitation: InvitationData) {
  const resend = new Resend(process.env.RESEND_API_KEY);
  
  const { data, error } = await resend.emails.send({
    from: process.env.EMAIL_FROM!,
    to: invitation.email,
    subject: "Invitation à rejoindre l'équipe admin",
    react: <InvitationEmail 
      firstName={invitation.firstName}
      inviteLink={invitation.inviteLink}
      expiresAt={invitation.expiresAt}
    />
  });
  
  if (error) {
    console.error("[Email] Invitation failed:", error);
    throw new Error("Failed to send invitation email");
  }
  
  return data;
}
```

#### Database Schema Pattern

```sql
-- 3. Database Tables - Invitation tracking with expiration
CREATE TABLE public.user_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  first_name text NOT NULL,
  last_name text NOT NULL,
  invite_token text NOT NULL UNIQUE,
  invite_link text NOT NULL,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'cancelled')),
  expires_at timestamptz NOT NULL,
  invited_by uuid REFERENCES auth.users(id),
  accepted_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- RLS Policies - Admin-only access
CREATE POLICY "Admins can manage invitations"
  ON public.user_invitations
  FOR ALL
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));
```

#### Admin UI Pattern

```typescript
// 4. Admin UI - Smart/Dumb component separation
// components/features/admin/users/UsersManagementContainer.tsx (Smart)
export async function UsersManagementContainer() {
  const invitations = await fetchPendingInvitations();
  const users = await fetchAdminUsers();
  
  return (
    <UsersManagementView 
      invitations={invitations}
      users={users}
      onInvite={inviteUserAction}
      onCancel={cancelInvitationAction}
    />
  );
}

// components/features/admin/users/UsersManagementView.tsx (Dumb)
interface UsersManagementViewProps {
  invitations: Invitation[];
  users: User[];
  onInvite: (data: InviteFormData) => Promise<void>;
  onCancel: (id: string) => Promise<void>;
}

export function UsersManagementView({ 
  invitations, 
  users, 
  onInvite, 
  onCancel 
}: UsersManagementViewProps) {
  // Pure presentation logic
  return (
    <div className="space-y-6">
      <InviteUserForm onSubmit={onInvite} />
      <InvitationsList invitations={invitations} onCancel={onCancel} />
      <AdminUsersList users={users} />
    </div>
  );
}
```

#### Security Patterns

**Rate Limiting Pattern**:

```typescript
// Rate limiting - 5 invites per hour per admin
async function checkRateLimit() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  
  const { count } = await supabase
    .from('user_invitations')
    .select('*', { count: 'exact', head: true })
    .eq('invited_by', user!.id)
    .gte('created_at', oneHourAgo.toISOString());
    
  if (count >= 5) {
    throw new Error("Rate limit exceeded: 5 invitations per hour");
  }
}
```

**Audit Logging Pattern**:

```typescript
// Audit trail for admin actions
async function logAdminAction(action: string, details: any) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  await supabase.from('admin_audit_log').insert({
    admin_id: user!.id,
    action,
    details,
    ip_address: getClientIP(),
    user_agent: getUserAgent(),
  });
}
```

#### Error Handling Pattern

```typescript
// Graceful degradation - Primary operations succeed even if secondary fail
export async function inviteUser(input: unknown) {
  try {
    // Primary: Create invitation record
    const invitation = await createInvitationRecord(validated);
    
    // Secondary: Send email (don't fail if email fails)
    try {
      await sendInvitationEmail(invitation);
    } catch (emailError) {
      console.error("[Invitation] Email failed:", emailError);
      // Log but don't throw - invitation is still valid
    }
    
    return { success: true, invitation };
  } catch (error) {
    return { 
      success: false, 
      error: error instanceof Error ? error.message : "Unknown error" 
    };
  }
}
```

#### Testing Patterns

**Integration Testing**:

```typescript
// scripts/test-full-invitation.js
async function testInvitationFlow() {
  console.log("🧪 Testing admin invitation flow...");
  
  // 1. Create invitation
  const inviteResult = await createTestInvitation();
  expect(inviteResult.success).toBe(true);
  
  // 2. Verify database record
  const dbRecord = await checkInvitationInDB(inviteResult.invitation.id);
  expect(dbRecord.status).toBe('pending');
  
  // 3. Verify email sent (mock or check logs)
  const emailSent = await checkEmailLogs(inviteResult.invitation.email);
  expect(emailSent).toBe(true);
  
  console.log("✅ Invitation flow test passed");
}
```

**Security Testing**:

```typescript
// scripts/test-admin-access.ts
async function testInvitationSecurity() {
  // Test 1: Non-admin cannot invite
  const nonAdminResult = await attemptInviteAsNonAdmin();
  expect(nonAdminResult.error).toContain("Unauthorized");
  
  // Test 2: Rate limiting works
  await createMultipleInvitations(6); // Exceed limit
  const rateLimitResult = await createOneMoreInvitation();
  expect(rateLimitResult.error).toContain("Rate limit exceeded");
  
  // Test 3: Duplicate emails blocked
  const duplicateResult = await inviteExistingEmail();
  expect(duplicateResult.error).toContain("User already exists");
}
```

#### Migration Patterns

**Database Migrations**:

```sql
-- 20251121185458_allow_admin_update_profiles.sql
-- Allow admins to update user profiles for invitation management
GRANT UPDATE ON public.profiles TO authenticated;
-- Note: RLS policies restrict to admin users only

-- 20251120231121_create_user_invitations.sql
CREATE TABLE public.user_invitations (...);
-- RLS policies ensure only admins can manage invitations

-- 20251120231146_create_pending_invitations.sql
-- Additional indexes and constraints for performance
CREATE INDEX idx_user_invitations_status_expires 
ON public.user_invitations(status, expires_at);
```

**Environment Variables**:

```bash
# .env.example updates
# Email service for invitations
RESEND_API_KEY=your_resend_api_key
EMAIL_FROM=noreply@yourdomain.com

# Invitation settings
INVITATION_EXPIRE_HOURS=24
MAX_INVITES_PER_HOUR=5
```

#### Dev/Redirect Pattern for Emails

```typescript
// lib/email/utils/dev-redirect.ts
export function getEmailRecipient(originalEmail: string): string {
  if (process.env.NODE_ENV === 'development') {
    return process.env.DEV_EMAIL_REDIRECT || 'dev@example.com';
  }
  return originalEmail;
}

// Usage in email actions
const recipient = getEmailRecipient(invitation.email);
await sendEmail({ to: recipient, ... });
```

**Benefits**:

1. **Development Safety**: All emails redirect to dev email in development
2. **Production Integrity**: Real emails sent in production
3. **Testing Flexibility**: Easy to test email flows without spamming real users
4. **Configuration Simplicity**: Single environment variable controls behavior

#### Complete Flow Architecture

```bash
Admin UI → Server Action → DAL Validation → Database Insert → Email Service → Audit Log
     ↓              ↓              ↓                    ↓              ↓            ↓
  Form       Rate Limiting   Admin Auth         RLS Policies    React Email   Admin Log
```

**Key Principles**:

- **Defense in Depth**: Multiple security layers (auth, RLS, rate limiting, validation)
- **Graceful Degradation**: Core functionality works even if email fails
- **Audit Trail**: All admin actions logged for compliance
- **User Experience**: Clear error messages and loading states
- **Testability**: Comprehensive test scripts for all components
- **Scalability**: Rate limiting and efficient database queries

**References**:

- Implementation: `lib/dal/admin-users.ts`, `lib/email/actions.ts`
- UI: `app/(admin)/admin/users/`, `components/features/admin/users/`
- Database: `supabase/migrations/2025112*`
- Tests: `scripts/test-full-invitation.js`, `scripts/test-admin-access.ts`
- Documentation: `memory-bank/tasks/TASK032-user-role-management.md`

## Pattern Client-Side Token Processing for Invitations (Novembre 2025)

**Introduced**: 22 novembre 2025 - Critical fix for invitation system 404 error

> **Mise à jour TASK106 (Août 2026)** : la page intermédiaire `/auth/accept-invitation` revalide l'URL Supabase et le paramètre `redirect_to` via une Server Action (`lib/utils/validate-invitation-url.ts`) avant `redirect()` — remédiation CodeQL #28 (client-side XSS / open redirect). La page `setup-account` détecte d'abord les erreurs de hash Supabase (`otp_expired`, `access_denied`) pour afficher un message actionnable. Le type d'événement est `invite` (pas `signup`).

**Problem**: Users clicking invitation email links were getting 404 errors on `/auth/setup-account` because Supabase invitation tokens are passed in the URL hash (`#access_token=...`) instead of query parameters, but server-side middleware couldn't access hash-based tokens.

**Root Cause**:

- Supabase Auth uses URL fragments (`#`) for sensitive tokens to prevent server-side logging
- Next.js middleware runs server-side and cannot read `window.location.hash`
- Server Components cannot access client-side URL state**Solution Pattern**: Convert setup-account page to Client Component that extracts tokens from `window.location.hash` and establishes Supabase session client-side.

### Client Component Pattern for Auth Pages

```typescript
// app/(marketing)/auth/setup-account/page.tsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/supabase/client";
import { SetupAccountForm } from "@/components/auth/SetupAccountForm";

export default function SetupAccountPage() {
  const [isProcessing, setIsProcessing] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    async function processInvitationToken() {
      try {
        // Extract tokens from URL hash (client-side only)
        const hashParams = new URLSearchParams(window.location.hash.substring(1));
        const accessToken = hashParams.get("access_token");
        const refreshToken = hashParams.get("refresh_token");
        const type = hashParams.get("type");

        if (!accessToken || type !== "invite") {
          setError("Invalid or expired invitation link");
          setIsProcessing(false);
          return;
        }

        // Establish Supabase session with invitation tokens
        const { data, error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken || "",
        });

        if (sessionError || !data.user) {
          throw sessionError || new Error("Failed to establish session");
        }

        // Clear URL hash for security
        window.history.replaceState(null, "", window.location.pathname);

        setUser(data.user);
        setIsProcessing(false);
      } catch (err) {
        console.error("[SetupAccount] Token processing failed:", err);
        setError(err instanceof Error ? err.message : "Authentication failed");
        setIsProcessing(false);
      }
    }

    processInvitationToken();
  }, [supabase.auth]);

  if (isProcessing) {
    return <LoadingSpinner />;
  }

  if (error) {
    return <ErrorDisplay error={error} />;
  }

  // La session est établie côté client ; le formulaire de définition du mot de passe
  // appelle setupAccountAction (lib/actions/auth-setup-actions.ts) avec PasswordSchema
  return <SetupAccountForm />;
}
```

#### Key Implementation Details

**1. Client-Side Token Extraction**:

```typescript
// ❌ Server-side approach (doesn't work)
const searchParams = useSearchParams(); // Cannot access hash
const token = searchParams.get("access_token"); // null

// ✅ Client-side approach
const hashParams = new URLSearchParams(window.location.hash.substring(1));
const accessToken = hashParams.get("access_token"); // Works!
```

**2. Session Establishment**:

```typescript
const { data, error } = await supabase.auth.setSession({
  access_token: accessToken,
  refresh_token: refreshToken || "",
});
```

**3. Security Cleanup**:

```typescript
// Remove sensitive tokens from URL after processing
window.history.replaceState(null, "", window.location.pathname);
```

**4. Error Handling with User Context**:

```typescript
if (error.includes("expired")) {
  return <ExpiredInvitation onResend={handleResend} />;
}
if (error.includes("already accepted")) {
  return <AlreadyAccepted redirectTo="/auth/login" />;
}
```

#### Database Schema Updates

```sql
-- Add invite_token column for token lookup
ALTER TABLE public.user_invitations 
ADD COLUMN invite_token text UNIQUE;

-- Update invitation creation to generate secure tokens
UPDATE public.user_invitations 
SET invite_token = encode(gen_random_bytes(32), 'hex')
WHERE invite_token IS NULL;
```

#### Email Template Updates

```typescript
// lib/email/actions.ts
const inviteLink = `${env.NEXT_PUBLIC_SITE_URL}/auth/setup-account#access_token=${accessToken}&refresh_token=${refreshToken}&type=invite`;
```

#### Testing Pattern

```typescript
// scripts/test-invitation-flow.ts
async function testInvitationFlow() {
  // 1. Create invitation
  const invitation = await createTestInvitation();
  
  // 2. Simulate email click (construct URL with hash)
  const inviteUrl = `${BASE_URL}/auth/setup-account#access_token=${invitation.accessToken}&type=invite`;
  
  // 3. Test page load and token processing
  const pageResponse = await fetch(inviteUrl);
  expect(pageResponse.status).toBe(200);
  
  // 4. Verify session establishment
  const { data: { user } } = await supabase.auth.getUser();
  expect(user?.email).toBe(invitation.email);
}
```

#### Security Considerations

**Token Handling**:

- Tokens processed client-side only (never server-side)
- URL hash cleared after session establishment
- Tokens expire after 24 hours (configurable)

**Session Security**:

- `setSession()` establishes authenticated session
- Automatic token refresh via Supabase
- Middleware protects admin routes

**Error Boundaries**:

- Invalid tokens show user-friendly error messages
- Expired invitations offer resend option
- Network errors handled gracefully

#### Migration Checklist

- [x] Convert `/auth/setup-account` to Client Component
- [x] Update email templates to use hash-based URLs
- [x] Add `invite_token` column to database
- [x] Update invitation creation logic
- [x] Test end-to-end invitation flow
- [x] Update documentation

#### Performance Impact

- **Before**: 404 errors, broken user experience
- **After**: Seamless invitation acceptance, ~2-5ms token processing
- **JWT Optimization**: Uses fast `getClaims()` instead of `getUser()`

#### References

- Implementation: `app/(marketing)/auth/setup-account/page.tsx`
- Email templates: `emails/invitation-email.tsx`
- Database: `supabase/migrations/20251122*`
- Tests: `scripts/test-invitation-flow.ts`
- Documentation: `memory-bank/activeContext.md` (entry 2025-11-22)
