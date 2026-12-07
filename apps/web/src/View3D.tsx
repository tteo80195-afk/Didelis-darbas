import { useEffect, useMemo } from 'react';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OrbitControls, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import type { DerivedBuilding, Mesh } from '@hc/geometry';
import { useStore } from './store.ts';
import { buildBatches, ownerOf, selectedMeshes, type Batch } from './scene.ts';
import { patternTexture } from './patterns.ts';

/** Geometry that is disposed when it is replaced or unmounted (no GPU memory growth while editing). */
function useDisposable<T extends { dispose(): void }>(make: () => T, deps: unknown[]): T {
  const v = useMemo(make, deps);
  useEffect(() => () => v.dispose(), [v]);
  return v;
}

/**
 * Image-based lighting generated locally (no HDR download): a remote environment map suspends the whole
 * app while it loads and fails offline, which froze the plan editor.
 */
function LocalEnvironment({ intensity = 0.35 }: { intensity?: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const tex = pmrem.fromScene(room, 0.04).texture;
    scene.environment = tex;
    scene.environmentIntensity = intensity;
    return () => { scene.environment = null; tex.dispose(); room.dispose(); pmrem.dispose(); };
  }, [gl, scene, intensity]);
  return null;
}

function BatchMesh({ batch }: { batch: Batch }) {
  const select = useStore((s) => s.select);
  const geometry = useDisposable(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(batch.positions, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(batch.uvs, 2));
    g.setIndex(new THREE.BufferAttribute(batch.indices, 1));
    g.computeVertexNormals();
    return g;
  }, [batch]);
  const l = batch.look;
  const transparent = l.opacity < 1;
  // the pattern texture carries the colour (with per-unit variation); textures are shared, so a clone carries the repeat
  const map = useMemo(() => {
    if (!l.pattern) return undefined;
    const t = patternTexture(l.pattern, l.color);
    if (!t) return undefined;
    const m = t.texture.clone();
    m.needsUpdate = true;
    m.repeat.set(1 / t.repeatMm.w, 1 / t.repeatMm.h);
    return m;
  }, [l.pattern, l.color]);
  useEffect(() => () => map?.dispose(), [map]);
  return (
    <mesh geometry={geometry} castShadow={!transparent} receiveShadow
      onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); const s = e.faceIndex != null ? ownerOf(batch, e.faceIndex) : undefined; if (s) select(s); }}>
      <meshStandardMaterial color={map ? '#ffffff' : l.color} map={map ?? null} roughness={l.roughness} metalness={l.metalness} transparent={transparent} opacity={l.opacity}
        depthWrite={!transparent} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
    </mesh>
  );
}

function Highlight({ meshes }: { meshes: Mesh[] }) {
  const geometry = useDisposable(() => {
    const pos: number[] = [], idx: number[] = [];
    for (const m of meshes) { const base = pos.length / 3; pos.push(...m.positions); for (const i of m.indices) idx.push(i + base); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
  }, [meshes]);
  if (!meshes.length) return null;
  return (
    <mesh geometry={geometry} renderOrder={10}>
      <meshBasicMaterial color="#f59e0b" transparent opacity={0.35} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

export function View3D({ derived }: { derived: DerivedBuilding }) {
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const showRoof = useStore((s) => s.showRoof);
  const batches = useMemo(() => buildBatches(derived, { showRoof }), [derived, showRoof]);
  const highlight = useMemo(() => selectedMeshes(derived, selection), [derived, selection]);
  const center = useMemo(() => {
    const all = derived.walls.flatMap((w) => w.pieces.flatMap((p) => p.piece.polygon));
    if (!all.length) return { x: 0, y: 0 };
    const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  }, [derived]);
  return (
    <Canvas shadows camera={{ position: [16, 12, 18], fov: 40, near: 0.1, far: 500 }} onPointerMissed={() => select(null)} data-testid="view3d"
      gl={{ antialias: true, powerPreference: 'high-performance' }} dpr={[1, 2]} frameloop="demand"
      onCreated={({ gl }) => { (window as unknown as { __hcRenderer?: THREE.WebGLRenderer }).__hcRenderer = gl; }}>
      <color attach="background" args={['#e9eef2']} />
      <hemisphereLight args={['#ffffff', '#b8b0a0', 0.6]} />
      <LocalEnvironment />
      <directionalLight position={[20, 30, 12]} intensity={2.2} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-20} shadow-camera-right={20} shadow-camera-top={20} shadow-camera-bottom={-20} />

      {/* project space: millimetres, z up -> three: metres, y up */}
      <group rotation={[-Math.PI / 2, 0, 0]} scale={0.001} position={[-center.x / 1000, 0, center.y / 1000]}>
        {batches.map((b) => <BatchMesh key={b.key} batch={b} />)}
        <Highlight meshes={highlight} />
      </group>
      <ContactShadows position={[0, -0.005, 0]} opacity={0.35} scale={40} blur={2} far={10} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[80, 80]} />
        <meshStandardMaterial color="#cdd5c0" roughness={1} />
      </mesh>
      <OrbitControls makeDefault target={[0, 3, 0]} maxPolarAngle={Math.PI / 2.05} />
    </Canvas>
  );
}
