# TASK119 - Paramètres objet pour les fonctions à plusieurs identifiants

**Status:** Pending
**Added:** 2026-12-15
**Updated:** 2026-12-15

## Original Request

Après la question « pourquoi les branded types ne sont pas utilisés ? », appliquer l'option retenue : remplacer les paramètres d'identifiants positionnels par des paramètres objet nommés, plutôt que d'introduire des branded types. Audit complet : [`doc/AUDIT-ID-PARAMETERS-2026-12-15.md`](../../doc/AUDIT-ID-PARAMETERS-2026-12-15.md).

## Constat

- 15 fonctions prennent au moins deux identifiants en paramètres positionnels. Tous les IDs ont le même type (`number`, `string` ou `bigint`), donc TypeScript ne détecte pas une inversion d'arguments.
- Risque concentré dans `lib/dal/spectacle-photos.ts` : `addSpectaclePhoto` / `addSpectacleGalleryPhoto` prennent trois `number` à la suite (`spectacleId, mediaId, ordre`), et les suppressions prennent deux `string` interchangeables.
- `deletePhotoAction`, `deleteGalleryPhotoAction` et `reorderGalleryPhotosAction` ne valident pas leurs IDs avec Zod (`Number("abc")` donne `NaN` ; `BigInt("abc")` lève une exception).
- `addMediaItemTags` / `removeMediaItemTags` (`lib/dal/media.ts:691`, `:721`) n'ont aucun appelant.

## Thought Process

- **Pas de branded types en général** : chaque conversion `bigint` / `string` / `number` devrait réappliquer la marque, et les types Supabase générés restent en `number`. Trop coûteux pour 15 fonctions. Décision inscrite dans `.github/instructions/2-typescript.instructions.md`.
- **Paramètre objet** : `addSpectaclePhoto({ spectacleId, mediaId, ordre })`. Une inversion devient visible à la lecture, et un champ mal nommé ne compile pas.
- **Côté Server Actions**, aligner les suppressions sur les ajouts : `input: unknown`, puis un schéma Zod (`DeletePhotoInputSchema` avec `spectacle_id` / `media_id` en `z.coerce.number().int().positive()`). Les composants client passent alors un objet.
- **Réutiliser les types existants** : les schémas `AddPhotoInputSchema` / `AddGalleryPhotoInputSchema` (`lib/schemas/spectacles.ts:190`, `:243`) ont déjà la bonne forme. Le DAL peut accepter `Pick<AddPhotoInput, "spectacle_id" | "media_id" | "ordre">`, ou un type dédié en camelCase. Choisir une seule convention et s'y tenir.
- **Hors périmètre** (🟡, types déjà distincts) : `moveMediaItemsToFolder`, `bulkMoveMediaAction`, `reorderSpectacleGalleryPhotos`, `logInvitationAuditRecord`. À convertir seulement si on touche ces fichiers pour une autre raison.

## Implementation Plan

1. **DAL photos** (`lib/dal/spectacle-photos.ts`) : `addSpectaclePhoto`, `addSpectacleGalleryPhoto`, `deleteSpectaclePhoto`, `deleteSpectacleGalleryPhoto` passent en paramètre objet. Mettre à jour les JSDoc `@example`.
2. **Schémas** (`lib/schemas/spectacles.ts`) : ajouter `DeletePhotoInputSchema` (et sa variante galerie si les règles diffèrent) et `ReorderGalleryPhotosInputSchema`.
3. **Server Actions** (`app/(admin)/admin/spectacles/spectacle-photo-actions.ts`) : `deletePhotoAction`, `deleteGalleryPhotoAction` et `reorderGalleryPhotosAction` passent en `input: unknown` avec validation Zod. Adapter les appels au DAL.
4. **Composants client** : `SpectaclePhotoManager.tsx:152`, `SpectacleGalleryManager.tsx:164` et `:205` passent un objet.
5. **Actions de tags groupées** (`lib/actions/media-bulk-actions.ts:134`, `:188`) : `bulkTagMediaAction({ mediaIds, tagIds })` / `bulkUntagMediaAction({ mediaIds, tagIds })`, appelées depuis `MediaBulkActions.tsx:134`, `:143`.
6. **Code mort** : confirmer que `addMediaItemTags` / `removeMediaItemTags` ne sont pas utilisées (y compris par les scripts), puis les supprimer.
7. **Validation** : `pnpm type-check`, `pnpm lint`, `pnpm test:unit`, `pnpm test:spectacles:dal`. Test manuel admin : ajout, suppression et réordonnancement de photos paysage et galerie ; tag et détag groupés dans la médiathèque.

## Critères d'acceptation

- [ ] Plus aucune fonction 🔴 / 🟠 de l'audit ne prend plusieurs IDs en paramètres positionnels
- [ ] Les actions de suppression et de réordonnancement des photos valident leurs entrées avec Zod
- [ ] `addMediaItemTags` / `removeMediaItemTags` supprimées, ou leur usage justifié
- [ ] Type-check, lint et tests verts ; parcours photos et tags groupés testés dans l'admin

## Progress Tracking

**Overall Status:** Not Started - 0 %

| ID | Description | Status | Updated | Notes |
| --- | --- | --- | --- | --- |
| 1.1 | DAL photos en paramètre objet | Not Started | 2026-12-15 | 4 fonctions |
| 2.1 | Schémas Zod suppression / réordonnancement | Not Started | 2026-12-15 | |
| 3.1 | Server Actions photos en `input: unknown` | Not Started | 2026-12-15 | 3 actions |
| 4.1 | Appelants client photos | Not Started | 2026-12-15 | 3 appels |
| 5.1 | Actions de tags groupées | Not Started | 2026-12-15 | `MediaBulkActions.tsx` |
| 6.1 | Supprimer le code mort des tags | Not Started | 2026-12-15 | `lib/dal/media.ts:691`, `:721` |
| 7.1 | Validation | Not Started | 2026-12-15 | |

## Progress Log

### 2026-12-15

- Tâche créée à partir de l'audit `doc/AUDIT-ID-PARAMETERS-2026-12-15.md`.
- Règle « Identifiants (IDs) » ajoutée à `.github/instructions/2-typescript.instructions.md` : paramètre objet obligatoire au-delà d'un ID ; branded types non adoptés par défaut.
