# Rouge Cardinal - Site web

![Home page desktop](<public/home-page-desktop.jpeg>)

Plateforme web officielle de la compagnie de théâtre Rouge Cardinal : vitrine publique, médiathèque, espace presse et CMS sur mesure conçu pour permettre à l'équipe non technique de gérer le contenu du site en autonomie.

![Lighthouse score](public/image.png)

---

## Table des matières

1. [Stack technique](#stack-technique)
2. [Architecture](#architecture)
3. [Sécurité](#sécurité)
4. [Installation](#installation)
5. [Commandes utiles](#commandes-utiles)
6. [Déploiement et migrations](#déploiement-et-migrations)
7. [État du projet](#état-du-projet)

---

## Stack technique

| Couche | Technologie | Version |
| -------- | ------------- | --------- |
| **Framework** | Next.js (App Router, Turbopack) | 16.4.6 |
| **Runtime** | React + React DOM | 19.2.0 |
| **Langage** | TypeScript (strict mode) | 5.x |
| **UI** | Tailwind CSS + shadcn/ui (Radix) | 3.4.18 |
| **Base de données** | Supabase PostgreSQL | 17.6.1.063 |
| **Auth** | Supabase Auth — `getClaims()` ~2-5ms | @supabase/ssr |
| **Validation** | Zod | 4.6.7 |
| **Email** | React Email + Resend SDK | 6.1.2 |
| **Formulaires** | react-hook-form + @hookform/resolvers | 7.65.0 |
| **Monitoring** | Sentry (client + server + edge) | 10.76.2 |
| **Env** | T3 Env (@t3-oss/env-nextjs) | 0.13.10 |
| **Images** | Sharp (thumbnails 300×300 JPEG) | 0.35.5 |
| **Graphiques** | Recharts | 3.8.1 |
| **DnD** | @dnd-kit/core + @dnd-kit/sortable | — |
| **Tests** | Vitest + Playwright | 4.1.12 + 1.57.0 |
| **Package manager** | pnpm | 9+ |

**Extensions PostgreSQL actives :** `pgcrypto`, `pg_trgm`, `unaccent`, `citext`

---

## Architecture

L'application suit le pattern App Router de Next.js avec une séparation stricte entre routes publiques `(marketing)` et protégées `(admin)`.

La couche intermédiaire applique les principes de Clean Architecture avec une Data Access Layer (DAL) serveur-only interfaçant exclusivement Supabase (PostgreSQL, Auth, Storage).

```mermaid
flowchart LR
  subgraph L1["Présentation"]
    PUBP["Pages publiques\n(marketing)/"]
    ADMP["Pages admin\n(admin)/"]
  end

  subgraph L2["Application"]
    MIDDLE["Proxy Next.js\nAuth + Rate limiting"]
    SA["Server Actions\nlib/actions/*"]
    APIR["API Routes\napp/api/*"]
  end

  subgraph L3["Data Access"]
    DAL["lib/dal/\nserver-only · DALResult<T> · cache()"]
    SCHEMA["lib/schemas/*\nZod validation"]
  end

  subgraph L4["Infrastructure"]
    PG["Supabase PostgreSQL\nRLS sur toutes les tables applicatives"]
    STORAGE["Supabase Storage\nbucket medias + backups"]
    AUTH["Supabase Auth\nJWT via GoTrue"]
  end

  PUBP & ADMP --> MIDDLE
  MIDDLE --> SA & APIR
  SA & APIR --> DAL
  DAL --> SCHEMA
  DAL --> PG & STORAGE & AUTH
```

**Surfaces principales :**

- Site public, backoffice hiérarchisé et routes d'authentification
- DAL serveur, Server Actions et Route Handlers spécialisés
- Schéma Supabase déclaratif, migrations versionnées et RLS
- Tests Vitest unitaires et d'intégration, plus suites E2E Playwright

![runtime architecture](/public/runtime-architecture.png)

---

## Sécurité

La sécurité est organisée en sept couches de défense en profondeur :

```mermaid
flowchart TB
  L1["1 · Réseau — Vercel Edge, DDoS/SSL"]
  L2["2 · Middleware — JWT via getClaims() ~2-5ms · isRoleAtLeast()"]
  L3["3 · Server Actions — requireBackofficeAccess() / requireAdminOnly(), Zod"]
  L4["4 · RLS PostgreSQL — tables applicatives · has_min_role()"]
  L5["5 · Fonctions DB — SECURITY DEFINER rétention"]
  L6["6 · Storage RLS — medias public · backups service_role"]
  L7["7 · Audit & Monitoring — triggers immuables · Sentry P0/P1"]

  L1 --> L2 --> L3 --> L4 --> L5 --> L6 --> L7
```

**Modèle d'autorisation hiérarchique :** `user (0) < editor (1) < admin (2)` — fonction SQL `has_min_role()` + guards TypeScript (`lib/auth/roles.ts`). Le backoffice exige au minimum `editor` : un compte `user` n'y a aucun accès, même en lecture. Détail : `memory-bank/acl-permissions-role.md`.

**Principes appliqués :** zero trust · least privilege · defense in depth · auditabilité · fail-secure

**Headers de sécurité (OWASP A05) :** CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy

> [!NOTE]
> `script-src` contient encore `'unsafe-inline'` et `'unsafe-eval'`
> TODO pour la production : migrer vers nonces ou hashes.

### Audit Log — traçabilité immuable (couche 7)

L'audit log est un système de traçabilité automatique qui enregistre toutes les opérations de modification (INSERT, UPDATE, DELETE) sur les tables critiques de l'application.

**Utilité :**

| Besoin | Ce qu'il résout |
| --- | --- |
| Sécurité | Qui a modifié quoi, depuis quelle IP, avec quel navigateur |
| RGPD | Preuve des actions sur données personnelles (newsletter, contacts) |
| Débogage | Historique complet avec `old_values`/`new_values` en JSONB |
| Audit interne | Contrôle des actions des administrateurs et éditeurs |
| Détection d'anomalies | Identifier des patterns suspects ou accès non autorisés |

**Fonctionnement en 4 couches :**

1. **Trigger PostgreSQL** (`audit_trigger()`, `SECURITY DEFINER`) — déclenché automatiquement `AFTER INSERT OR UPDATE OR DELETE` sur les tables critiques. Capture `user_id`, `action`, `table_name`, `record_id`, `old_values`/`new_values` (JSONB), `ip_address`, `user_agent`.
2. **Intégrité du log** — `INSERT` direct dans `logs_audit` bloqué par RLS (aucune policy INSERT utilisateur). Seul le trigger `SECURITY DEFINER` peut écrire → impossibilité de falsifier les logs.
3. **RPC PostgreSQL** (`get_audit_logs_with_email`) — résout les emails depuis `auth.users` (inaccessible directement). Gère filtres, pagination et recherche côté DB.
4. **Rétention RGPD** — colonne `expires_at` (90 jours) + fonction `cleanup_expired_audit_logs()` planifiable via GitHub Actions.

Les tables critiques sont suivies avec une rétention automatique à 90 jours (RGPD).

**Interface admin (`/admin/audit-logs`) :** filtres multiples (action, table, utilisateur, plage de dates, recherche libre), pagination, modal détails JSON, export CSV jusqu'à 10 000 entrées.

---

## Installation

### Prérequis

- Node.js 24 LTS
- pnpm 9+
- Supabase CLI (pour les migrations locales)
- Un projet Supabase configuré

### Étapes

```bash
# 1. Cloner et installer
git clone https://github.com/YanBerdin/rougecardinalcompany.git
cd rougecardinalcompany
pnpm install

# 2. Configurer les variables d'environnement
cp .env.example .env.local
# Éditez .env.local avec vos credentials Supabase et Resend

# 3. Valider les variables d'environnement (T3 Env)
pnpm exec tsx scripts/test-env-validation.ts

# 4. Initialiser Supabase local et l'utilisateur admin
pnpm dlx supabase start
pnpm db:reset
pnpm db:init-admin

# 5. Démarrer le serveur de développement
pnpm dev
```

L'application sera disponible sur [http://localhost:3000](http://localhost:3000).

> [!NOTE]
> Pour tester les invitations par email et les notifications
> avec Resend en mode test, activez la redirection d'email dans `.env.local` :
>
>```env
> EMAIL_DEV_REDIRECT=true
> EMAIL_DEV_REDIRECT_TO=your-dev-email@example.com
>```

---

> [!CAUTION]
> Désactivez cette option avant tout déploiement en production.

---

## Commandes utiles

```bash
# Développement
pnpm dev            # Serveur dev (Turbopack)
pnpm build          # Build production
pnpm start          # Serveur production local

# Qualité
pnpm lint           # ESLint
pnpm lint:md        # Markdownlint
pnpm type-check     # TypeScript sans émission

# Tests
pnpm test:unit        # Vitest unitaire, sans dépendance externe
pnpm test:integration # RLS et audit, Supabase local requis
pnpm test:e2e         # Suite Playwright complète
pnpm test:coverage    # Couverture des couches unit-testables

# Scripts
pnpm exec tsx scripts/<nom-du-script>.ts

# Base de données (Supabase CLI)
pnpm dlx supabase start          # Démarrer la DB locale
pnpm dlx supabase db diff -f <nom>  # Générer une migration
pnpm dlx supabase db push           # Appliquer les migrations
```

---

## Déploiement et migrations

**Déploiement recommandé :** Vercel (frontend) + Supabase Cloud (DB + Storage + Edge Functions)

### Workflow migrations (schéma déclaratif)

> [!IMPORTANT]
> Modifier d'abord `supabase/schemas/`, qui décrit l'état final attendu.
> Les migrations manuelles sont réservées aux cas non capturés par le diff
> (DML, certains grants, vues et changements RLS) et aux hotfixes documentés.

```bash
# Modifier le schéma
code supabase/schemas/XX_feature.sql

# Générer et appliquer la migration
pnpm dlx supabase db diff -f nom_migration
pnpm dlx supabase db push
```

### Edge Functions

```bash
pnpm dlx supabase functions deploy <function-name>
```

---

## État du projet

| Fonctionnalité | Statut |
| --- | --- |
| Site public (home, spectacles, presse, compagnie, agenda, contact) | ✅ Complet |
| RLS sur toutes les tables applicatives | ✅ Complet |
| Dashboard admin (équipe, médias, partenaires, presse, config) | ✅ Complet |
| Modèle d'autorisation hiérarchique (`user < editor < admin`) | ✅ Complet |
| Intégration email (Resend + React Email) | ✅ Complet |
| Versioning contenu (9 types d'entités) | ✅ Complet |
| Médiathèque (SHA-256, tags, dossiers, thumbnails) | ✅ Complet |
| Accessibilité WCAG 2.2 Level AA (site public + admin) | ✅ Complet |
| Composition patterns (Context/Compound Components) | ✅ Complet |
| Couverture audit/triggers des tables critiques | ✅ Complet |
| Rétention RGPD automatisée (Edge Function) | ✅ Complet |
| Monitoring Sentry multi-runtime | ✅ Complet |
| Backups automatiques (GitHub Actions hebdomadaire) | ✅ Complet |
| CI/CD (GitHub Actions : tests, lint, déploiement) | ✅ Complet |
| Audit trail protégé en base avec traçabilité des actions administratives | ✅ Complet |
| Optimisation de l’authentification JWT réduisant le temps de validation de ~300 ms à 2–5 ms grâce à `getClaims()` de Supabase Auth, améliorant significativement les performances globales de l'application | ✅ Complet |
| Tests unitaires Vitest | ✅ 164/164 validés localement |
| Tests d'intégration RLS/audit | ✅ 81/81 validés localement |
| Tests E2E Playwright | 🔄 Public, auth et permissions validés ; admin/cross à confirmer en CI |
| Déploiement production | ✅ Complet |

**Phase actuelle :** infrastructure, site public et backoffice finalisés. La stratégie de tests est en cours de validation sur GitHub Actions ; la suite E2E complète dépasse la mémoire disponible sur la machine locale et doit être confirmée en CI.

---

## Documentation interne

- Architecture détaillée :
  - `memory-bank/`
  - `memory-bank/architecture/Project_Architecture_Blueprint.md`
  - `memory-bank/architecture/Email_Service_Architecture.md`
  - `memory-bank/architecture/Project_Folders_Structure_Blueprint.md`
  - `memory-bank/systemPatterns.md`
- Guides opérationnels :
  - `memory-bank/procedures/admin-user-registration.md`
  - `doc/`
  - `memory-bank/architecture/dev-email-redirect.md`
  - `memory-bank/guide-url-images-externes.md`
  - `memory-bank/rate-limiting-media-upload.md`
- Schémas SQL : `supabase/schemas/`
  - `supabase/CLI-Supabase-Cloud.md`
  - `supabase/CLI-Supabase-Local.md`
  - `supabase/README.md`
  - `supabase/schemas/README.md`
- Scripts de test/audit :
  - `scripts/`
  - `scripts/README.md`
  - `doc/Email-Resend/TESTING_RESEND.md`

[![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/YanBerdin/rougecardinalcompany)
