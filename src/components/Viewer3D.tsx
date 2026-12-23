"use client";
import { useEffect, useMemo, useRef } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { BufferAttribute, BufferGeometry, CanvasTexture, DirectionalLight, DoubleSide, type InstancedMesh, Matrix4, type PerspectiveCamera, Quaternion, SRGBColorSpace, Vector3 } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Plan } from "@/engine/model";
import { buildModel, type Box, type Layer, type Material, type Mesh } from "@/three/build";

const COLOUR: Record<Material, string> = {
  wall: "#efe9dc", inner: "#f6f3ec", floor: "#cfc3ad", wet: "#b7ccd0", paving: "#bdb9ae", grass: "#a9bd94", court: "#8fb07a", road: "#6d706c", glass: "#7fa3ab", frame: "#3b423f",
  door: "#7a4a2c", step: "#d9d2c3", roof: "#8e3a26", fascia: "#f3efe6", tank: "#23303a", earth: "#9b8a70", metal: "#7e8784", fence: "#d8d2c4", car: "#5b6f7d",
};

function Boxes({ boxes, m }: { boxes: Box[]; m: Material }) {
  const ref = useRef<InstancedMesh>(null), invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const mesh = ref.current!, x = new Matrix4(), q = new Quaternion();
    boxes.forEach((b, i) => mesh.setMatrixAt(i, x.compose(new Vector3(b.x, b.y, b.z), q, new Vector3(b.w, b.h, b.d))));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate();
  }, [boxes, invalidate]);
  const solid = m === "wall" || m === "inner" || m === "fence" || m === "tank" || m === "car" || m === "metal" || m === "fascia";
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, boxes.length]} castShadow={solid} receiveShadow={m !== "glass"}>
      <boxGeometry />
      <meshLambertMaterial color={COLOUR[m]} transparent={m === "glass"} opacity={m === "glass" ? 0.6 : 1} />
    </instancedMesh>
  );
}

function Roof({ mesh }: { mesh: Mesh }) {
  const g = useMemo(() => { const b = new BufferGeometry(); b.setAttribute("position", new BufferAttribute(new Float32Array(mesh.positions), 3)); b.computeVertexNormals(); return b; }, [mesh]);
  useEffect(() => () => g.dispose(), [g]);
  return <mesh geometry={g} castShadow receiveShadow><meshLambertMaterial color={COLOUR[mesh.m]} side={DoubleSide} /></mesh>;
}

function Tag({ text, at }: { text: string; at: [number, number, number] }) {
  const [map, ratio] = useMemo(() => {
    const c = document.createElement("canvas"), x = c.getContext("2d")!, font = `600 44px ${getComputedStyle(document.body).fontFamily}`;
    x.font = font;
    const w = Math.ceil(x.measureText(text).width) + 36;
    c.width = w; c.height = 68; x.font = font;
    x.fillStyle = "#17231f"; x.fillRect(0, 0, w, 68);
    x.fillStyle = "#fff"; x.textBaseline = "middle"; x.fillText(text, 18, 36);
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
    return [t, w / 68] as const;
  }, [text]);
  useEffect(() => () => map.dispose(), [map]);
  return <sprite position={at} scale={[0.52 * ratio, 0.52, 1]} renderOrder={5}><spriteMaterial map={map} depthTest={false} /></sprite>;
}

const LayerView = ({ layer, labels }: { layer: Layer; labels: boolean }) => {
  const groups = useMemo(() => { const g = new Map<Material, Box[]>(); for (const b of layer.boxes) { const l = g.get(b.m); if (l) l.push(b); else g.set(b.m, [b]); } return [...g]; }, [layer]);
  return <group>{groups.map(([m, b]) => <Boxes key={m} m={m} boxes={b} />)}{layer.meshes.map((x, i) => <Roof key={i} mesh={x} />)}{labels && layer.labels.map((l) => <Tag key={l.text + l.x + l.z} text={l.text} at={[l.x, l.y, l.z]} />)}</group>;
};

function Orbit({ target, distance, top }: { target: [number, number, number]; distance: number; top: boolean }) {
  const { camera, gl, invalidate } = useThree();
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement), cam = camera as PerspectiveCamera;
    const t = new Vector3(...target), half = (cam.fov * Math.PI) / 360, sees = Math.sin(Math.min(half, Math.atan(Math.tan(half) * cam.aspect)));
    cam.position.copy(t).add(new Vector3(top ? 0.12 : 0.62, top ? 1.25 : 0.62, top ? 0.55 : 0.95).normalize().multiplyScalar((distance / sees) * (top ? 0.95 : 1)));
    c.target.copy(t); c.maxPolarAngle = Math.PI / 2 - 0.04; c.minDistance = 4; c.maxDistance = (distance / sees) * 3; c.enableDamping = false;
    const f = () => invalidate();
    c.addEventListener("change", f);
    c.listenToKeyEvents(gl.domElement); c.keyPanSpeed = 24;
    c.update(); invalidate();
    return () => { c.removeEventListener("change", f); c.dispose(); };
  }, [camera, gl, invalidate, target, distance, top]);
  return null;
}

function Sun({ w, d, r }: { w: number; d: number; r: number }) {
  const light = useMemo(() => {
    const l = new DirectionalLight("#fff8ea", 2.1), c = l.shadow.camera;
    l.position.set(w / 2 - r, r * 1.5, -d / 2 + r * 1.1); l.target.position.set(w / 2, 0, -d / 2);
    l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.05;
    c.left = c.bottom = -r * 1.15; c.right = c.top = r * 1.15; c.far = r * 5;
    return l;
  }, [w, d, r]);
  useEffect(() => () => light.dispose(), [light]);
  return <><primitive object={light} /><primitive object={light.target} /></>;
}

export default function Viewer3D({ plan, roof, level, onFail }: { plan: Plan; roof: boolean; level: number; onFail: () => void }) {
  const model = useMemo(() => buildModel(plan), [plan]);
  const show = (l: Layer) => l.kind === "site" || (l.kind === "roof" ? roof : roof || l.level <= level);
  const size = useMemo<{ target: [number, number, number]; distance: number }>(() => {
    const xs = plan.buildings[0]!.storeys[0]!.rooms.map((r) => r.shape), x0 = Math.min(...xs.map((r) => r.x)), x1 = Math.max(...xs.map((r) => r.x + r.w)), y0 = Math.min(...xs.map((r) => r.y)), y1 = Math.max(...xs.map((r) => r.y + r.h));
    return { target: [(x0 + x1) / 2, 1.2, -(y0 + y1) / 2], distance: (Math.hypot(x1 - x0 + 1.2, y1 - y0 + 1.2, 6) / 2) * 1.06 };
  }, [plan]);
  const [W, D] = [plan.plot.width, plan.plot.depth], r = model.radius;
  return (
    <Canvas shadows="percentage" frameloop="demand" dpr={[1, 1.75]} camera={{ fov: 38, near: 0.5, far: r * 14 }} gl={{ antialias: true, powerPreference: "low-power" }}
      onCreated={({ gl }) => { gl.domElement.tabIndex = 0; gl.domElement.setAttribute("role", "img"); gl.domElement.setAttribute("aria-label", "3D model of the house. Drag to turn it, pinch or scroll to zoom."); gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); onFail(); }); }}>
      <color attach="background" args={["#d6e0e0"]} />
      <hemisphereLight args={["#ffffff", "#b9b39f", 1.9]} />
      <Sun w={W} d={D} r={r} />
      {model.layers.filter(show).map((l) => <LayerView key={l.key} layer={l} labels={!roof && l.kind === "storey" && l.level === (l.building === "bq" ? 0 : level)} />)}
      <Orbit target={size.target} distance={size.distance} top={!roof} />
    </Canvas>
  );
}
