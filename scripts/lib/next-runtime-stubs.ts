/**
 * Preload for CLI scripts that import server-only DAL modules outside Next.js.
 *
 * Usage: tsx --import ./scripts/lib/next-runtime-stubs.ts <script>
 *
 * - `server-only` becomes a no-op (it throws outside a React Server bundle).
 * - `next/headers` exposes an empty cookie store, so `@/supabase/server`
 *   builds an anonymous client: reads behave exactly like a public visitor (RLS applies).
 */
import { registerHooks } from "node:module";

const STUB_URL_PREFIX = "next-runtime-stub:";

const STUB_SOURCES: Record<string, string> = {
  "server-only": "export {};",
  "next/headers": `
    const emptyCookieStore = {
      getAll: () => [],
      get: () => undefined,
      has: () => false,
      set: () => {},
      delete: () => {},
    };
    export async function cookies() { return emptyCookieStore; }
    export async function headers() { return new Headers(); }
  `,
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier in STUB_SOURCES) {
      return { url: `${STUB_URL_PREFIX}${specifier}`, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith(STUB_URL_PREFIX)) {
      const specifier = url.slice(STUB_URL_PREFIX.length);
      return {
        format: "module",
        source: STUB_SOURCES[specifier],
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});
