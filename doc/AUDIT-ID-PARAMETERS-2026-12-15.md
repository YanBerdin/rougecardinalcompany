# Audit : paramètres d'identifiants positionnels et branded types

**Date :** 2026-12-15
**Tâche de suivi :** [TASK119](../memory-bank/tasks/TASK119-parametres-objet-ids.md)
**Règle issue de l'audit :** `.github/instructions/2-typescript.instructions.md`, section « Identifiants (IDs) »

## Contexte

Question de départ : pourquoi le projet n'utilise-t-il pas de branded types (`type SpectacleId = number & { __brand: "SpectacleId" }`) ?

Constat : aucune décision documentée. Ni `memory-bank/systemPatterns.md`, ni `AGENTS.md`, ni les instructions Copilot n'en parlaient. Le code ne contient aucun `__brand`, `Brand<>` ou `z.brand()`. C'était un angle mort, pas un choix.

## Pourquoi les branded types n'ont pas émergé

1. **Types dérivés de Zod.** Les types viennent de `z.infer<>` et des types Supabase générés. Un brand demande `.brand<"X">()` sur chaque schéma, et les types Supabase restent en `number`.
2. **Un même ID a trois représentations.** Voir « BigInt Serialization Pattern » dans `memory-bank/systemPatterns.md` : `bigint` en base et dans une partie du DAL, `string` dans les formulaires et certaines Server Actions, `number` dans les DTO client. Il existe déjà environ 96 conversions `Number(...)` / `BigInt(...)` dans `lib/dal`, `lib/actions` et `app`. Avec des brands, chaque conversion devrait aussi réappliquer la marque.
3. **Filets à l'exécution.** Les clés étrangères Postgres, la RLS et la validation Zod à l'entrée des Server Actions rattrapent une partie des erreurs d'ID.

## Risque réel

Tous les IDs ont le même type (`number`, `string` ou `bigint`). TypeScript accepte donc une inversion d'arguments :

```ts
deleteSpectaclePhoto(mediaId, spectacleId) // compile, arguments inversés
```

- **Meilleur cas :** aucune ligne touchée, ou erreur de clé étrangère.
- **Pire cas :** la paire inversée existe aussi, et la mauvaise ligne est modifiée ou supprimée sans erreur. La RLS ne protège pas : l'admin a les droits sur les deux.

Le risque ne concerne que les fonctions qui prennent **plusieurs IDs en paramètres positionnels**. Les DTO (`event.id`, `event.lieu_id`) et les entrées objet validées par Zod nomment chaque champ, donc l'inversion y est peu probable.

## Méthode

Analyse AST (compilateur TypeScript) des fonctions déclarées dans `lib/`, `app/` et `components/`, hors tests. Critère : au moins deux paramètres dont le nom correspond à `id`, `*Id`, `*_id`, `*Ids` ou `*_ids`. Les appelants ont été recensés par `grep`.

## Résultats : 15 fonctions

| Fonction | Fichier | Paramètres d'ID | Appelant(s) | Risque |
| --- | --- | --- | --- | --- |
| `addSpectaclePhoto` | `lib/dal/spectacle-photos.ts:157` | `spectacleId: number, mediaId: number, ordre: number` | `spectacle-photo-actions.ts:49` | 🔴 trois `number` à la suite |
| `addSpectacleGalleryPhoto` | `lib/dal/spectacle-photos.ts:389` | `spectacleId: number, mediaId: number, ordre: number` | `spectacle-photo-actions.ts:138` | 🔴 trois `number` à la suite |
| `deleteSpectaclePhoto` | `lib/dal/spectacle-photos.ts:222` | `spectacleId: string, mediaId: string` | `spectacle-photo-actions.ts:97` | 🟠 suppression |
| `deleteSpectacleGalleryPhoto` | `lib/dal/spectacle-photos.ts:464` | `spectacleId: string, mediaId: string` | `spectacle-photo-actions.ts:182` | 🟠 suppression |
| `deletePhotoAction` | `app/(admin)/admin/spectacles/spectacle-photo-actions.ts:90` | `spectacleId: string, mediaId: string` | `SpectaclePhotoManager.tsx:152` | 🟠 suppression, frontière client |
| `deleteGalleryPhotoAction` | `app/(admin)/admin/spectacles/spectacle-photo-actions.ts:176` | `spectacleId: string, mediaId: string` | `SpectacleGalleryManager.tsx:164` | 🟠 suppression, frontière client |
| `bulkTagMediaAction` | `lib/actions/media-bulk-actions.ts:134` | `mediaIds: number[], tagIds: number[]` | `MediaBulkActions.tsx:134` | 🟠 deux listes de même type |
| `bulkUntagMediaAction` | `lib/actions/media-bulk-actions.ts:188` | `mediaIds: number[], tagIds: number[]` | `MediaBulkActions.tsx:143` | 🟠 deux listes de même type |
| `reorderSpectacleGalleryPhotos` | `lib/dal/spectacle-photos.ts:510` | `spectacleId: bigint, orderedMediaIds: bigint[]` | `spectacle-photo-actions.ts:219` | 🟡 types distincts (scalaire / tableau) |
| `reorderGalleryPhotosAction` | `app/(admin)/admin/spectacles/spectacle-photo-actions.ts:213` | `spectacleId: string, orderedMediaIds: string[]` | `SpectacleGalleryManager.tsx:205` | 🟡 types distincts |
| `bulkMoveMediaAction` | `lib/actions/media-bulk-actions.ts:91` | `mediaIds: number[], folderId: number \| null` | `MediaBulkActions.tsx:124` | 🟡 types distincts |
| `moveMediaItemsToFolder` | `lib/dal/media-move.ts:175` | `mediaIds: readonly number[], folderId: number \| null` | `media-bulk-actions.ts:104`, `media-actions.ts:392` | 🟡 types distincts |
| `logInvitationAuditRecord` | `lib/dal/admin-users.ts:470` | `currentAdminId: string \| null, userId: string` | `admin-users.ts:564` | 🟡 inversion = journal d'audit faux |
| `addMediaItemTags` | `lib/dal/media.ts:691` | `mediaId: bigint, tagIds: bigint[]` | **aucun** | ⚪ code mort probable |
| `removeMediaItemTags` | `lib/dal/media.ts:721` | `mediaId: bigint, tagIds: bigint[]` | **aucun** | ⚪ code mort probable |

Légende : 🔴 inversion non détectée et paramètres de même type contigus · 🟠 inversion non détectée sur une mutation destructive ou une liste · 🟡 inversion partiellement détectée par les types (scalaire / tableau / nullable) ou impact limité · ⚪ non appelée.

## Constats annexes

1. **Pas de validation Zod sur les actions de suppression.** `deletePhotoAction` et `deleteGalleryPhotoAction` reçoivent des `string` du client et les transmettent tels quels. `deleteSpectaclePhoto` applique ensuite `Number(...)` : `Number("abc")` donne `NaN`, qui n'est pas rejeté avant la requête. `reorderGalleryPhotosAction` appelle `BigInt(...)` sans validation, ce qui lève une `SyntaxError` sur une entrée invalide (rattrapée par le `catch`, mais avec un message peu clair). Ces actions contournent la règle « `input: unknown` + Zod » appliquée aux actions d'ajout.
2. **Typage incohérent entre ajout et suppression.** Ajout : `number` validé par Zod. Suppression : `string` non validé. Réordonnancement : `string` dans l'action, `bigint` dans le DAL.
3. **Code mort probable.** `addMediaItemTags` / `removeMediaItemTags` n'ont aucun appelant (les actions groupées passent par d'autres fonctions). À confirmer, puis supprimer.

## Décision d'architecture

**Les branded types ne sont pas adoptés de manière générale.** Le coût (re-branding à chaque conversion `bigint` / `string` / `number`, et incompatibilité avec les types Supabase générés) dépasse le gain sur une surface de 15 fonctions.

**Règle retenue :** dès qu'une fonction prend au moins deux identifiants, elle reçoit un **paramètre objet nommé**, validé par Zod quand il franchit la frontière client. Les branded types (`z.brand()`) restent possibles au cas par cas, si un futur domaine multiplie les IDs interchangeables.

La règle est inscrite dans `.github/instructions/2-typescript.instructions.md`. La remédiation est suivie dans TASK119.
