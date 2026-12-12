'use client';
import { useCallback, useSyncExternalStore } from 'react';
const noopSubscribe = () => () => { };
/** false during SSR and hydration, true afterwards — without a setState-in-effect render pass. */
export function useHydrated() {
    return useSyncExternalStore(noopSubscribe, () => true, () => false);
}
/** Live `matchMedia` result; `serverValue` is used for SSR and the hydration pass. */
export function useMediaQuery(query, serverValue = false) {
    const subscribe = useCallback((cb) => {
        const mq = window.matchMedia(query);
        mq.addEventListener('change', cb);
        return () => mq.removeEventListener('change', cb);
    }, [query]);
    return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => serverValue);
}
