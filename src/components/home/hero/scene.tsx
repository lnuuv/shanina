'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import * as THREE from 'three'

export type SceneProps = {
  theme: 'light' | 'dark'
  mobile: boolean
  reducedMotion: boolean
  progress: React.RefObject<number> // 0 → 1 as the hero scrolls away
  pointer: React.RefObject<{ x: number; y: number }>
  active: boolean
  onReady: () => void
}

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */
const BOTTLE_PROFILE: [number, number][] = [
  [0, -1.6], [0.6, -1.6], [0.67, -1.57], [0.7, -1.48], [0.7, 0.28], [0.67, 0.52], [0.56, 0.78],
  [0.4, 1.02], [0.31, 1.18], [0.29, 1.3], [0.29, 1.44], [0.33, 1.47], [0.33, 1.52],
]
const MILK_PROFILE: [number, number][] = [
  [0, -1.56], [0.6, -1.56], [0.655, -1.5], [0.66, 0.27], [0.63, 0.5], [0.56, 0.66], [0, 0.66],
]

function lathe(profile: [number, number][], segments: number) {
  const g = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), segments)
  g.computeVertexNormals()
  return g
}

/** Brand label: the official badge (as an image, unaltered) on a green band with cream rules. */
function useLabelTexture() {
  const [tex, setTex] = useState<THREE.CanvasTexture | null>(null)
  useEffect(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 2048
    canvas.height = 512
    const ctx = canvas.getContext('2d')!
    const draw = (logo?: HTMLImageElement) => {
      ctx.fillStyle = '#005C28'
      ctx.fillRect(0, 0, 2048, 512)
      ctx.fillStyle = '#F4EEDF'
      ctx.fillRect(0, 34, 2048, 6)
      ctx.fillRect(0, 472, 2048, 6)
      ctx.globalAlpha = 0.9
      ctx.font = '600 54px Georgia, "Times New Roman", serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('MARJ ALHAMAM DAIRY', 1536, 230)
      ctx.font = '500 30px Georgia, serif'
      ctx.fillText('· SINCE 1987 ·', 1536, 300)
      ctx.globalAlpha = 1
      if (logo) {
        ctx.beginPath()
        ctx.arc(512, 256, 196, 0, Math.PI * 2)
        ctx.fillStyle = '#FBF8F1'
        ctx.fill()
        ctx.drawImage(logo, 512 - 180, 256 - 180, 360, 360)
      }
      const t = new THREE.CanvasTexture(canvas)
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
      t.wrapS = THREE.RepeatWrapping
      setTex(t)
    }
    const img = new Image()
    img.onload = () => draw(img)
    img.onerror = () => draw()
    img.src = '/brand/logo-256.webp'
  }, [])
  return tex
}

/* ------------------------------------------------------------------ */
/* Milk ribbon: a tapered tube spiralling around the bottle; the       */
/* surface ripples and "flows" via a tiny vertex-shader injection.     */
/* ------------------------------------------------------------------ */
function MilkRibbon({ mobile, still }: { mobile: boolean; still: boolean }) {
  const mat = useRef<THREE.MeshPhysicalMaterial>(null)
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), [])
  const geometry = useMemo(() => {
    const pts: THREE.Vector3[] = []
    const turns = 1.35
    for (let i = 0; i <= 64; i++) {
      const t = i / 64
      const a = t * Math.PI * 2 * turns - 0.9
      const r = 1.08 + 0.22 * Math.sin(t * Math.PI * 1.4) + 0.06 * Math.sin(t * 9)
      pts.push(new THREE.Vector3(Math.cos(a) * r, -2.05 + t * 4.1 + 0.12 * Math.sin(t * 7), Math.sin(a) * r))
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
    return new THREE.TubeGeometry(curve, mobile ? 220 : 420, 0.095, mobile ? 14 : 24, false)
  }, [mobile])

  useFrame((_, dt) => {
    if (!still) uniforms.uTime.value += dt
  })

  return (
    <mesh geometry={geometry} castShadow>
      <meshPhysicalMaterial
        ref={mat}
        color="#FFFDF6"
        roughness={0.22}
        clearcoat={1}
        clearcoatRoughness={0.18}
        sheen={1}
        sheenColor="#ffffff"
        sheenRoughness={0.5}
        onBeforeCompile={(shader) => {
          shader.uniforms.uTime = uniforms.uTime
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uTime;')
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
               float s = uv.x;
               float taper = pow(max(sin(3.14159 * s), 0.0), 0.55);
               float wave = sin(s * 38.0 - uTime * 2.2) * 0.018 + sin(s * 13.0 + uTime * 1.3) * 0.012;
               transformed += normal * (wave - 0.095 * (1.0 - taper));`,
            )
        }}
      />
    </mesh>
  )
}

function Droplets({ count, still }: { count: number; still: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const seeds = useMemo(
    () => Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + i * 0.7
      const r = 1.3 + ((i * 37) % 10) / 12
      return { x: Math.cos(a) * r, y: -1.4 + ((i * 53) % 30) / 10, z: Math.sin(a) * r * 0.6, s: 0.03 + ((i * 17) % 6) / 100, p: i * 1.3 }
    }),
    [count],
  )
  const m = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ clock }) => {
    if (!ref.current) return
    const t = still ? 0 : clock.elapsedTime
    seeds.forEach((d, i) => {
      m.position.set(d.x, d.y + Math.sin(t * 0.8 + d.p) * 0.12, d.z)
      m.scale.setScalar(d.s)
      m.updateMatrix()
      ref.current!.setMatrixAt(i, m.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <sphereGeometry args={[1, 20, 20]} />
      <meshPhysicalMaterial color="#FFFDF6" roughness={0.15} clearcoat={1} />
    </instancedMesh>
  )
}

function Bottle({ theme }: { theme: 'light' | 'dark' }) {
  const label = useLabelTexture()
  const glass = useMemo(() => lathe(BOTTLE_PROFILE, 96), [])
  const milk = useMemo(() => lathe(MILK_PROFILE, 72), [])
  return (
    <group>
      <mesh geometry={milk} castShadow receiveShadow>
        <meshPhysicalMaterial color="#FBF7EC" roughness={0.38} sheen={0.6} sheenColor="#ffffff" clearcoat={0.15} />
      </mesh>
      <mesh geometry={glass}>
        <meshPhysicalMaterial
          color="#ffffff" transmission={1} thickness={0.35} roughness={0.04} ior={1.47}
          attenuationColor={theme === 'dark' ? '#d8efe0' : '#eef7f1'} attenuationDistance={2.4}
          clearcoat={1} clearcoatRoughness={0.05} specularIntensity={1} envMapIntensity={1.2} transparent
        />
      </mesh>
      {label && (
        <mesh position={[0, -0.55, 0]} rotation={[0, Math.PI * 0.75 + 1.7, 0]}>
          <cylinderGeometry args={[0.708, 0.708, 0.95, 96, 1, true]} />
          <meshPhysicalMaterial map={label} roughness={0.55} clearcoat={0.4} side={THREE.FrontSide} />
        </mesh>
      )}
      <mesh position={[0, 1.6, 0]} castShadow>
        <cylinderGeometry args={[0.36, 0.36, 0.2, 64]} />
        <meshStandardMaterial color="#005C28" roughness={0.35} metalness={0.1} />
      </mesh>
      <mesh position={[0, 1.71, 0]}>
        <cylinderGeometry args={[0.34, 0.36, 0.03, 64]} />
        <meshStandardMaterial color="#00471f" roughness={0.4} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Choreography: pointer parallax, idle drift, scroll dolly            */
/* ------------------------------------------------------------------ */
function Rig({ children, mobile, reducedMotion, progress, pointer }: Pick<SceneProps, 'mobile' | 'reducedMotion' | 'progress' | 'pointer'> & { children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null)
  const { camera } = useThree()
  const base = mobile ? { z: 9.6, y: 0.25, scale: 0.9 } : { z: 8.6, y: 0.05, scale: 1 }

  useFrame(({ clock }, dt) => {
    const g = group.current
    if (!g) return
    const p = progress.current ?? 0
    const t = reducedMotion ? 0 : clock.elapsedTime
    const px = reducedMotion ? 0 : (pointer.current?.x ?? 0)
    const py = reducedMotion ? 0 : (pointer.current?.y ?? 0)
    const k = 1 - Math.exp(-dt * 3.2) // frame-rate independent damping
    // gentle sway that keeps the label facing the viewer; the pointer adds parallax, scrolling turns it
    g.rotation.y += (Math.sin(t * 0.32) * 0.38 + px * 0.5 + p * 1.6 - g.rotation.y) * k
    g.rotation.x += (-py * 0.12 + p * 0.18 - g.rotation.x) * k
    g.position.y += (Math.sin(t * 0.6) * 0.06 + p * 0.9 - g.position.y) * k
    camera.position.z += (base.z + p * 2.2 - camera.position.z) * k
    camera.position.y += (base.y + p * 0.4 - camera.position.y) * k
    camera.lookAt(0, base.y * 0.5, 0)
  })
  return <group ref={group} scale={base.scale}>{children}</group>
}

function FirstFrame({ onReady }: { onReady: () => void }) {
  const done = useRef(false)
  useFrame(() => {
    if (!done.current) { done.current = true; requestAnimationFrame(onReady) }
  })
  return null
}

export default function HeroScene({ theme, mobile, reducedMotion, progress, pointer, active, onReady }: SceneProps) {
  const [dpr, setDpr] = useState(mobile ? 1.25 : 1.6)
  const dark = theme === 'dark'
  return (
    <Canvas
      dpr={dpr}
      frameloop={!active ? 'never' : reducedMotion ? 'demand' : 'always'}
      camera={{ position: [0, 0.2, mobile ? 9.6 : 8.6], fov: 30, near: 0.1, far: 50 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: dark ? 0.95 : 1.05 }}
      shadows={!mobile}
      aria-hidden
    >
      <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(1, d - 0.4))} />
      <ambientLight intensity={dark ? 0.25 : 0.45} />
      <directionalLight position={[3.5, 5, 4]} intensity={dark ? 1.4 : 2.2} color={dark ? '#cfe3d6' : '#fff4e2'} castShadow={!mobile} shadow-mapSize={[1024, 1024]} />
      <pointLight position={[-3, 1.5, -2]} intensity={dark ? 12 : 6} color={dark ? '#e0b25c' : '#c9963f'} distance={10} />

      <Environment resolution={mobile ? 128 : 256} frames={1}>
        <Lightformer form="rect" intensity={dark ? 1.6 : 3} position={[0, 5, -2]} scale={[10, 2, 1]} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={dark ? 1.2 : 2.2} color={dark ? '#9fd0b0' : '#ffffff'} position={[-4, 0.5, 1]} scale={[1.2, 6, 1]} rotation-y={Math.PI / 2} />
        <Lightformer form="rect" intensity={dark ? 1.4 : 1.6} color={dark ? '#e0b25c' : '#f6ead2'} position={[4, 0, 1]} scale={[1.2, 6, 1]} rotation-y={-Math.PI / 2} />
        <Lightformer form="ring" intensity={0.8} position={[0, 1, 4]} scale={2.5} />
      </Environment>

      <Rig mobile={mobile} reducedMotion={reducedMotion} progress={progress} pointer={pointer}>
        <Bottle theme={theme} />
        <MilkRibbon mobile={mobile} still={reducedMotion} />
        <Droplets count={mobile ? 8 : 18} still={reducedMotion} />
      </Rig>
      <ContactShadows position={[0, -1.72, 0]} opacity={dark ? 0.55 : 0.32} scale={7} blur={2.6} far={3.2} resolution={mobile ? 256 : 512} color={dark ? '#000000' : '#1b2b20'} frames={reducedMotion || mobile ? 1 : Infinity} />
      <FirstFrame onReady={onReady} />
    </Canvas>
  )
}
