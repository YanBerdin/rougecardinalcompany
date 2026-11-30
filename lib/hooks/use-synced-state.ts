"use client";

import { useState, type Dispatch, type SetStateAction } from "react";

/**
 * Local state that resets whenever `source` changes (compared by reference).
 *
 * Replaces the `useEffect(() => setState(props), [props])` sync pattern:
 * the reset happens during render, so there is no extra commit with stale data.
 * Typical use: admin views that mutate a local copy optimistically and receive
 * fresh server data after `router.refresh()`.
 *
 * @see https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
 */
export function useSyncedState<T>(
    source: T
): [T, Dispatch<SetStateAction<T>>] {
    const [state, setState] = useState(source);
    const [previousSource, setPreviousSource] = useState(source);

    if (source !== previousSource) {
        setPreviousSource(source);
        setState(source);
    }

    return [state, setState];
}
