# TASK114 - Lint ESLint, E2E agenda, diagramme d'architecture

**Status:** Completed
**Added:** 2026-12-11
**Updated:** 2026-12-11

## Original Request

Diagramme d'architecture Archify, puis commits sur `develop`, correction du crash `pnpm lint` et de l'échec CI E2E `ADM-AGENDA-005`.

## Thought Process

- Lint : eslint-config-next déclare `react-hooks` uniquement pour les fichiers JS/TS ; notre bloc de règles sans `files` s'appliquait à tout.
- Le bundle `.github/skills/archify` génère des erreurs ; il est ignoré.
- E2E : date `2026-12-01` devenue passée, l'agenda public filtre `date_fin >= now`.

## Progress Log

### 2026-12-11

- Commits `432d8306` (README + diagramme), `.gitignore` (`.archify/`), `0f678379` (fix lint), poussés sur `develop`.
- `agenda.spec.ts` : date J+30 calculée (`Date.now() + 30j`).
- Reste : merge `develop` → `master`.
