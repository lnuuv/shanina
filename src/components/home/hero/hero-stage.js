'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import dynamic from '@/lib/compat/dynamic';
import { Component, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useMediaQuery } from '@/lib/client-hooks';
import { useTheme } from '@/components/providers/theme';
const loadScene = () => import('./scene');
const HeroScene = dynamic(loadScene, { ssr: false });
function webglAvailable() {
    try {
        const c = document.createElement('canvas');
        return !!(c.getContext('webgl2') || c.getContext('webgl'));
    }
    catch {
        return false;
    }
}
// Probed once per page load (creating GL contexts is not free). Without WebGL the stage stays empty.
let sceneCapable = null;
function canRenderScene() {
    if (sceneCapable === null)
        sceneCapable = webglAvailable();
    return sceneCapable;
}
// The scene chunk (three.js) starts downloading when the page has loaded, and the canvas mounts once the
// main thread is idle, so it never competes with the headline paint or hydration.
let settled = false;
const settledListeners = new Set();
function subscribeSettled(cb) {
    settledListeners.add(cb);
    if (!settled && settledListeners.size === 1) {
        const done = () => { settled = true; settledListeners.forEach((l) => l()); };
        const start = () => {
            if (canRenderScene())
                void loadScene().catch(() => { });
            // Safari has no requestIdleCallback.
            if (typeof window.requestIdleCallback === 'function')
                window.requestIdleCallback(done, { timeout: 1000 });
            else
                setTimeout(done, 200);
        };
        if (document.readyState === 'complete')
            start();
        else
            window.addEventListener('load', start, { once: true });
    }
    return () => { settledListeners.delete(cb); };
}
const isSettled = () => settled;
// Capability is unknown on the server and during hydration, so both start in the "loading" state.
const subscribeNoop = () => () => { };
/** A failed WebGL context or shader compile must never take the page down: the stage just stays empty. */
class SceneBoundary extends Component {
    state = { failed: false };
    static getDerivedStateFromError() {
        return { failed: true };
    }
    componentDidCatch() {
        this.props.onError();
    }
    render() {
        return this.state.failed ? null : this.props.children;
    }
}
/**
 * The real-time 3D scene only (no illustrated stand-in). Until its first frame is drawn the stage shows a
 * quiet loading indicator. It feeds the scene with pointer + scroll progress, and rendering stops when the
 * hero is off-screen or the tab is hidden.
 */
export function HeroStage({ label, sectionId }) {
    const { theme } = useTheme();
    const progress = useRef(0);
    const pointer = useRef({ x: 0, y: 0 });
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);
    const [active, setActive] = useState(true);
    const mobile = useMediaQuery('(max-width: 767px)');
    const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
    const pageSettled = useSyncExternalStore(subscribeSettled, isSettled, () => false);
    const capable = useSyncExternalStore(subscribeNoop, canRenderScene, () => true);
    const showScene = pageSettled && capable && !failed;
    const loading = capable && !failed && !ready;
    useEffect(() => {
        const section = document.getElementById(sectionId);
        if (!section)
            return;
        const onScroll = () => {
            const r = section.getBoundingClientRect();
            progress.current = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height)));
        };
        const onMove = (e) => {
            if (e.pointerType !== 'mouse')
                return;
            pointer.current = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 };
        };
        const io = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting && !document.hidden), { threshold: 0 });
        io.observe(section);
        const onVis = () => setActive(!document.hidden && section.getBoundingClientRect().bottom > 0);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('pointermove', onMove, { passive: true });
        document.addEventListener('visibilitychange', onVis);
        return () => {
            io.disconnect();
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('pointermove', onMove);
            document.removeEventListener('visibilitychange', onVis);
        };
    }, [sectionId]);
    return (_jsxs("div", { className: "relative h-full w-full", role: "img", "aria-label": label, "aria-busy": loading, children: [_jsx("div", { "aria-hidden": true, "data-hero-loading": loading ? '' : undefined, className: `pointer-events-none absolute inset-0 grid place-items-center transition-opacity duration-500 ${loading ? 'opacity-100' : 'opacity-0'}`, children: _jsx("span", { className: "block size-10 rounded-full border-2 border-brand/15 border-t-brand/60 animate-spin motion-reduce:animate-none" }) }), showScene && (_jsx("div", { className: `absolute inset-0 transition-opacity duration-1000 ease-[var(--ease-out-soft)] ${ready ? 'opacity-100' : 'opacity-0'}`, children: _jsx(SceneBoundary, { onError: () => setFailed(true), children: _jsx(HeroScene, { theme: theme, mobile: mobile, reducedMotion: reduced, progress: progress, pointer: pointer, active: active, onReady: () => setReady(true) }) }) }))] }));
}
