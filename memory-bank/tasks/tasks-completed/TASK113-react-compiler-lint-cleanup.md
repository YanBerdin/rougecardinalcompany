# TASK113 - Nettoyage des avertissements React Compiler

**Status:** Completed  
**Added:** 2026-11-30  
**Updated:** 2026-11-30

## Original Request

Avertissement React Compiler « Compilation Skipped: Use of incompatible library » sur `form.watch()` dans `SpectacleForm.tsx`, puis correction de tous les avertissements `incompatible-library` et `set-state-in-effect` remontés par `pnpm lint`. Rendre `scripts/test-spectacles-dal.ts` exécutable et ajouter les scripts CRUD/DAL à `package.json`.

## Thought Process

- `form.watch()` empêche la mémoïsation du composant entier : remplacé par `useWatch`.
- Le pattern `useEffect(() => setState(props), [props])` (documenté dans le guide CRUD) provoque un rendu en cascade avec des données périmées. Remplacé par un reset pendant le rendu (`useSyncedState`) ou par une lecture directe de la prop quand il n'y a pas de mutation locale.
- Les cas particuliers (media queries, embla, dialogs, fetch au montage) ont chacun un pattern dédié (voir `systemPatterns.md`, section « Patterns compatibles React Compiler »).
- Hors périmètre : `no-console` (154) et `no-location-assign-relative-destination` (2).

## Implementation Plan

- Créer `useSyncedState` et `useMediaQuery`.
- Remplacer tous les `form.watch("x")` par `useWatch`.
- Corriger chaque `set-state-in-effect` au cas par cas.
- Préload `scripts/lib/next-runtime-stubs.ts` pour les scripts DAL hors Next.js.
- Mettre à jour le guide CRUD et `systemPatterns.md`.

## Progress Tracking

**Overall Status:** Completed - 100%

### Subtasks

| ID  | Description | Status | Updated | Notes |
| --- | --- | --- | --- | --- |
| 1.1 | `form.watch` → `useWatch` (12 formulaires) | Complete | 2026-11-30 | Avertissements dérivés au rendu |
| 1.2 | Hooks `useSyncedState`, `useMediaQuery` | Complete | 2026-11-30 | `use-mobile`, `use-prefers-reduced-motion` réécrits |
| 1.3 | `set-state-in-effect` dans ~20 vues admin | Complete | 2026-11-30 | `useSyncedState` ou props directes |
| 1.4 | Cas particuliers (MediaLibraryPicker, dialogs, carousel, gallery/photo managers, test-connection, drafts) | Complete | 2026-11-30 | |
| 1.5 | Scripts `test:spectacles:crud` / `test:spectacles:dal` | Complete | 2026-11-30 | 9/9 et 6/6 |
| 1.6 | Documentation (guide CRUD v1.2, systemPatterns) | Complete | 2026-11-30 | |

## Progress Log

### 2026-11-30

- `useWatch` dans SpectacleForm, FooterConfigForm, PresentationFormFields, AboutContentForm, PressContact(Edit|New)Form, PressRelease(FormFields|New|Edit)Form, CtaFieldGroup, HeroSlideFormFields, ImageFieldProvider.
- `useSyncedState` dans Events, Presentation, Values, FooterConfig, HeroSlides, Stats, Lieux, MediaFolders, MediaTags, MediaLibraryProvider, useMediaLibraryState, Partners, Articles, PressContacts, PressReleases, TeamManagementContainer, AuditLogs (filtres).
- Props lues directement : AnalyticsDashboard, DisplayTogglesView, HeroClient, AuditLogsView (logs, totalCount).
- MediaLibraryPicker : reset à l'ouverture via `wasOpen` comparé au rendu ; chargement initial par l'effet debouncé (délai 0 si requête vide).
- MediaFolderFormDialog / MediaTagFormDialog : reset au changement d'entité via `previousFolder` / `previousTag`.
- SpectacleGalleryManager / SpectaclePhotoManager : fonctions de chargement module-level, `.then()` + `isCancelled`.
- SpectacleCarousel : `selectedIndex` et nombre de slides via `useSyncExternalStore` (événements embla `select` / `reInit`).
- ArticleNewForm / PressReleaseNewForm : suppression de l'effet redondant de copie de `draftId`.
- `scripts/lib/next-runtime-stubs.ts` (stub `server-only` et `next/headers` via `module.registerHooks`).
- Vérifié : `tsc --noEmit` propre, lint sans `set-state-in-effect` / `incompatible-library` / `exhaustive-deps`, Vitest 164 tests passés.
- Non vérifié : test manuel navigateur de MediaLibraryPicker et du carousel.
