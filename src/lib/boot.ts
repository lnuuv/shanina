// Tiny store the opening splash uses to know the home page's 3D scene is on screen.
let ready = false
const listeners = new Set<() => void>()
export function markSceneReady() { if (!ready) { ready = true; listeners.forEach((l) => l()) } }
export function sceneIsReady() { return ready }
export function onSceneReady(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb) } }
