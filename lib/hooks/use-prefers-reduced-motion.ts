"use client";

import { useMediaQuery } from "./use-media-query";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * Détecte si l'utilisateur préfère réduire les animations
 * (paramètre d'accessibilité système « prefers-reduced-motion »).
 *
 * @returns `true` si la préférence système est "reduce", `false` sinon.
 */
export function usePrefersReducedMotion(): boolean {
    return useMediaQuery(REDUCED_MOTION_QUERY);
}
