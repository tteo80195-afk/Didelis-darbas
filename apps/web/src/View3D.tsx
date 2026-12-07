import { useMemo } from 'react';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, Environment, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import type { DerivedBuilding, Mesh, PartMaterial } from '@hc/geometry';
import { useStore, type Selection } from './store.ts';
import { materialColor } from './catalog.ts';
import { colorHex } from './colors.ts';

function useGeometry(m: Mesh) {
  return useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(m.positions, 3));
    g.setIndex(m.indices);
    g.computeVertexNormals();
    return g;
  }, [m]);
}

interface Look { color: string; roughness?: number; metalness?: number; opacity?: number }

function Solid({ mesh, look, selected, onPick }: { mesh: Mesh; look: Look; selected?: boolean; onPick?: () => void }) {
  const geometry = useGeometry(mesh);
  const transparent = look.opacity !== undefined && look.opacity < 1;
  return (
    <mesh geometry={geometry} castShadow receiveShadow
      onClick={onPick ? (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onPick(); } : undefined}>
      <meshStandardMaterial color={look.color} roughness={look.roughness ?? 0.8} metalness={look.metalness ?? 0}
        transparent={transparent} opacity={look.opacity ?? 1} emissive={selected ? '#f59e0b' : '#000000'} emissiveIntensity={selected ? 0.35 : 0}
        side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={1} />
    </mesh>
  );
}

function partLook(m: PartMaterial): Look {
  if (m.kind === 'glass') return { color: '#9cc3d5', roughness: 0.05, metalness: 0.1, opacity: 0.35 };
  if (m.kind === 'color') return { color: colorHex(m.code, '#eeeeee'), roughness: 0.5 };
  return materialColor(m.id);
}

const isSel = (s: Selection, id: string) => s?.kind === 'element' && s.id === id;

export function View3D({ derived }: { derived: DerivedBuilding }) {
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const showRoof = useStore((s) => s.showRoof);
  const center = useMemo(() => {
    const all = derived.walls.flatMap((w) => w.pieces.flatMap((p) => p.piece.polygon));
    if (!all.length) return { x: 0, y: 0 };
    const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  }, [derived]);
  return (
    <Canvas shadows camera={{ position: [16, 12, 18], fov: 40, near: 0.1, far: 500 }} onPointerMissed={() => select(null)} data-testid="view3d">
      <color attach="background" args={['#e9eef2']} />
      <hemisphereLight args={['#ffffff', '#b8b0a0', 0.6]} />
      <directionalLight position={[20, 30, 12]} intensity={2.2} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-20} shadow-camera-right={20} shadow-camera-top={20} shadow-camera-bottom={-20} />
      <Environment preset="city" environmentIntensity={0.35} />
      {/* project space: millimetres, z up -> three: metres, y up */}
      <group rotation={[-Math.PI / 2, 0, 0]} scale={0.001} position={[-center.x / 1000, 0, center.y / 1000]}>
        {derived.walls.map((w) => w.pieces.map((p, i) => (
          <Solid key={`${w.elementId}-${i}`} mesh={p.mesh} look={materialColor(p.piece.materialId, p.piece.role)}
            selected={isSel(selection, w.elementId)} onPick={() => select({ kind: 'element', id: w.elementId })} />
        )))}
        {derived.openings.map((o) => o.parts.map((p, i) => (
          <Solid key={`${o.elementId}-${i}`} mesh={p.mesh} look={partLook(p.material)}
            selected={isSel(selection, o.elementId)} onPick={() => select({ kind: 'element', id: o.elementId })} />
        )))}
        {derived.slabs.map((s) => <Solid key={s.elementId} mesh={s.mesh} look={{ color: '#bdb8ae' }} selected={isSel(selection, s.elementId)} onPick={() => select({ kind: 'element', id: s.elementId })} />)}
        {derived.boxes.map((x) => <Solid key={x.elementId} mesh={x.mesh} look={materialColor(x.materialId)} selected={isSel(selection, x.elementId)} onPick={() => select({ kind: 'element', id: x.elementId })} />)}
        {showRoof && derived.roofs.map((r) => r.meshes.map((m) => (
          <Solid key={`${r.volumeId}-${m.faceIndex}`} mesh={m.mesh} look={materialColor(r.coveringMaterial, 'covering')}
            selected={selection?.kind === 'roof' && selection.volumeId === r.volumeId} onPick={() => select({ kind: 'roof', volumeId: r.volumeId })} />
        )))}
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
