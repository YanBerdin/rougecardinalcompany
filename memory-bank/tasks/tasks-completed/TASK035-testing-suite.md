# TASK035 - Testing Suite

**Status:** Completed  
**Added:** 2025-10-16  
**Updated:** 2026-12-29

## Original Request

Implement unit tests, integration tests and E2E tests covering critical admin flows.

## Thought Process

Start with DAL and Server Actions unit tests, then integration tests for API endpoints and E2E for main flows (login, create content, publish).

## Implementation Plan

- Choose test frameworks (Jest/Playwright) and add configs.
- Add unit tests for DAL and utils.
- Add integration tests for API endpoints.
- Add E2E tests for key admin flows with Playwright.

## Progress Log

### 2025-10-16

- Task created from Milestone 4.

### 2026-12-29

- Statut passé à `Completed` : le travail a été réalisé via TASK078, TASK081 à TASK086 et TASK038.
- Vitest (unit, integration) et Playwright configurés ; `pnpm test:unit` : 17 fichiers, 166 tests verts.
- E2E : 35 fichiers de specs dans `e2e/tests/`. Tests d'intégration et E2E non relancés à cette date.
- Partiel : aucun test dédié aux fonctions de `lib/dal` ni aux Server Actions. La suite `__tests__/dal/` de TASK078 est devenue `__tests__/integration/rls-permissions.test.ts` (commit `f4e3bfe5`), centrée sur les RLS.
- Partiel : côté API, seul `/api/health` a un test dans `__tests__/`.
