"use client";
/* eslint-disable react-hooks/immutability, react-hooks/set-state-in-effect */
// (императивный three.js: мутации сцены/материалов и ref-ы внутри useFrame — штатный приём R3F)
// Интерактивная 3D-карта события (three.js + react-three-fiber). Грузится лениво через Card3DLazy.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Card2D } from "./Card2D";
import { drawBack, drawBump, drawFront, shade, CARD_RATIO, type CardEvent, type CardPerson } from "./cardTexture";
import type { CardDesign } from "@/lib/api";

export type { CardEvent, CardPerson } from "./cardTexture";

export interface Card3DProps {
  design: CardDesign;
  event: CardEvent;
  person?: CardPerson;
  size?: "sm" | "md" | "lg";
  initialSide?: "front" | "back";
  /** управляемая сторона (если задана, переключается снаружи) */
  side?: "front" | "back";
  onSideChange?: (side: "front" | "back") => void;
  interactive?: boolean;
  className?: string;
  /** первая отрисовка готова */
  onReady?: () => void;
}

const SIZE_CLASS = { sm: "max-w-[300px]", md: "max-w-[440px]", lg: "max-w-[600px]" } as const;

/* ---------- размеры карты в сцене ---------- */
const CH = 1;
const CW = CARD_RATIO * CH;
const RADIUS = 0.06;
const DEPTH = 0.022;
const BEVEL = 0.004;
const TOP = DEPTH / 2 + BEVEL;

function roundedShape(w: number, h: number, r: number): THREE.Shape {
  const x = -w / 2;
  const y = -h / 2;
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

function makeGeometries() {
  const shape = roundedShape(CW, CH, RADIUS);
  const face = new THREE.ShapeGeometry(shape, 14);
  const pos = face.attributes.position;
  const uv = face.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + CW / 2) / CW, (pos.getY(i) + CH / 2) / CH);
  uv.needsUpdate = true;
  const edge = new THREE.ExtrudeGeometry(shape, {
    depth: DEPTH,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 3,
    curveSegments: 14,
  });
  edge.translate(0, 0, -DEPTH / 2);
  return { face, edge };
}

/* ---------- WebGL ---------- */
let webglOk: boolean | null = null;
function hasWebGL(): boolean {
  if (webglOk !== null) return webglOk;
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    webglOk = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webglOk = false;
  }
  return webglOk;
}

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() {
    return { err: true };
  }
  render() {
    return this.state.err ? this.props.fallback : this.props.children;
  }
}

function useReducedMotion(): boolean {
  const [r, setR] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setR(mq.matches);
    const h = () => setR(mq.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);
  return r;
}

/* ---------- голографический слой ---------- */
const HOLO_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const HOLO_FRAG = /* glsl */ `
uniform float uTime; uniform float uMode; uniform float uStr; uniform vec2 uPtr;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
vec3 pal(float t){ return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67))); }
void main(){
  vec3 n = normalize(vN); vec3 v = normalize(vV);
  float fres = 1.0 - abs(dot(n, v));
  vec3 r = reflect(-v, n);
  float h = r.x * 1.1 + r.y * 0.7 + vUv.x * 0.55 + vUv.y * 0.35 + uPtr.x * 0.3 + uPtr.y * 0.2 + uTime * 0.02;
  float d = abs(fract(h * 0.55) - 0.5) * 2.0;
  float streak = exp(-d * d * (uMode > 1.5 ? 34.0 : 12.0));
  vec3 col; float a;
  if (uMode > 0.5 && uMode < 1.5) {
    float lines = 0.5 + 0.5 * sin((vUv.x * 1.3 - vUv.y) * 200.0 + h * 8.0);
    float band = 1.0 - abs(fract(h * 1.1) - 0.5) * 2.0;
    band = pow(clamp(band, 0.0, 1.0), 2.0);
    col = mix(pal(h * 1.6 + fres * 0.5), vec3(1.0), streak * 0.3);
    a = (0.16 + 0.3 * band + 0.06 * lines + 0.08 * streak) * (0.6 + 0.8 * fres);
  } else {
    col = vec3(1.0);
    a = streak * 0.3 * (0.7 + 0.6 * fres);
  }
  gl_FragColor = vec4(col, a * uStr);
  #include <colorspace_fragment>
}`;

/** [режим, сила] шире/уже полосы блика по материалам; matte без блика */
const SHEEN: Record<CardDesign["material"], [number, number]> = {
  metal: [0, 0.6], matte: [0, 0], glossy: [0, 0.8], holo: [1, 1], glass: [0, 0.7], carbon: [2, 0.7],
};

/* ---------- тень ---------- */
function makeShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, "rgba(0,0,0,0.65)");
  g.addColorStop(0.5, "rgba(0,0,0,0.25)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- текстуры карты ---------- */
interface TexSet {
  frontMap: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
  frontDecal: THREE.CanvasTexture;
  backDecal: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

function newTex(aniso: number): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(document.createElement("canvas"));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

function useCardTextures(design: CardDesign, event: CardEvent, person: CardPerson | undefined, texW: number, onUpdate: () => void) {
  const gl = useThree((s) => s.gl);
  const [tex, setTex] = useState<TexSet | null>(null);
  const [ready, setReady] = useState(false);
  const texRef = useRef<TexSet | null>(null);
  const runId = useRef(0);
  const first = useRef(true);

  useEffect(() => {
    const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    const set: TexSet = { frontMap: newTex(aniso), backMap: newTex(aniso), frontDecal: newTex(aniso), backDecal: newTex(aniso), bump: newTex(1) };
    set.bump.colorSpace = THREE.NoColorSpace;
    set.bump.wrapS = set.bump.wrapT = THREE.RepeatWrapping;
    texRef.current = set;
    setTex(set);
    return () => {
      Object.values(set).forEach((t) => t.dispose());
      texRef.current = null;
    };
  }, [gl]);

  const sig = JSON.stringify([design, event, person, texW]);
  useEffect(() => {
    const set = texRef.current;
    if (!set) return;
    const my = ++runId.current;
    const layered = design.material === "glass";
    const run = async () => {
      const f = set.frontMap.image as HTMLCanvasElement;
      const b = set.backMap.image as HTMLCanvasElement;
      const fd = set.frontDecal.image as HTMLCanvasElement;
      const bd = set.backDecal.image as HTMLCanvasElement;
      // рисуем во временные канвасы, чтобы не показывать полуготовый кадр, затем быстро копируем
      const jobs: Promise<void>[] = [];
      const tmp = () => document.createElement("canvas");
      const tf = tmp(), tb = tmp(), tfd = tmp(), tbd = tmp();
      jobs.push(drawFront(tf, texW, design, event, layered ? "bg" : "full"));
      jobs.push(drawBack(tb, texW, design, event, person, layered ? "bg" : "full"));
      if (layered) {
        jobs.push(drawFront(tfd, texW, design, event, "content"));
        jobs.push(drawBack(tbd, texW, design, event, person, "content"));
      }
      await Promise.all(jobs);
      if (my !== runId.current) return;
      const copy = (src: HTMLCanvasElement, dst: HTMLCanvasElement) => {
        if (dst.width !== src.width) [set.frontMap, set.backMap, set.frontDecal, set.backDecal].forEach((t) => t.dispose());
        dst.width = src.width;
        dst.height = src.height;
        dst.getContext("2d")!.drawImage(src, 0, 0);
      };
      copy(tf, f);
      copy(tb, b);
      if (layered) {
        copy(tfd, fd);
        copy(tbd, bd);
      }
      if (design.material === "carbon") drawBump(set.bump.image as HTMLCanvasElement, Math.round(texW / 2));
      [set.frontMap, set.backMap, set.frontDecal, set.backDecal, set.bump].forEach((t) => (t.needsUpdate = true));
      first.current = false;
      setReady(true);
      onUpdate();
    };
    const timer = window.setTimeout(() => void run(), first.current ? 0 : 160);
    return () => window.clearTimeout(timer);
  }, [sig, tex]); // eslint-disable-line react-hooks/exhaustive-deps

  return { tex, ready };
}

/* ---------- параметры материалов ---------- */
function faceProps(kind: CardDesign["material"]): THREE.MeshPhysicalMaterialParameters {
  switch (kind) {
    case "metal":
      return { metalness: 1, roughness: 0.27, envMapIntensity: 1.2 };
    case "matte":
      return { metalness: 0, roughness: 0.9, envMapIntensity: 0.35, specularIntensity: 0.5, sheen: 0.4, sheenRoughness: 0.5, sheenColor: new THREE.Color("#8fa4d0") };
    case "glossy":
      return { metalness: 0.08, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.5 };
    case "holo":
      return {
        metalness: 0.1, roughness: 0.45, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessMinimum: 250, iridescenceThicknessMaximum: 900,
        clearcoat: 0.3, clearcoatRoughness: 0.12, envMapIntensity: 0.35,
      };
    case "glass":
      return { metalness: 0, roughness: 0.14, transmission: 0.94, thickness: 0.5, ior: 1.5, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.4, specularIntensity: 1 };
    case "carbon":
      return { metalness: 0, roughness: 0.75, clearcoat: 1, clearcoatRoughness: 0.08, bumpScale: 0.6, envMapIntensity: 0.08, specularIntensity: 0.15 };
  }
}

function edgeProps(kind: CardDesign["material"], base: string): THREE.MeshPhysicalMaterialParameters {
  switch (kind) {
    case "metal":
      return { color: shade(base, 0.55), metalness: 1, roughness: 0.22, envMapIntensity: 1.2 };
    case "glass":
      return { color: "#ffffff", metalness: 0, roughness: 0.1, transmission: 0.9, thickness: 0.3, ior: 1.5 };
    case "carbon":
      return { color: "#15161a", metalness: 0.4, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05 };
    case "holo":
      return { color: shade(base, 0.35), metalness: 0.9, roughness: 0.2, iridescence: 1, envMapIntensity: 0.9 };
    default:
      return { color: shade(base, -0.15), metalness: 0.2, roughness: 0.5, envMapIntensity: 0.8 };
  }
}

/* ---------- сцена ---------- */
interface SceneProps extends Card3DProps {
  reduced: boolean;
  visible: boolean;
  hoverRef: React.RefObject<{ x: number; y: number; on: boolean }>;
  stateRef: React.RefObject<MotionState>;
}

interface MotionState {
  angle: number;
  vel: number;
  n: number;
  pitch: number;
  pvel: number;
  dragging: boolean;
  wake: number;
}

function Scene({ design, event, person, onReady, reduced, visible, hoverRef, stateRef }: SceneProps) {
  const { gl, scene, camera, size, invalidate, setDpr, viewport } = useThree();
  const group = useRef<THREE.Group>(null);
  const shadowRef = useRef<THREE.Mesh>(null);
  const orbs = useRef<THREE.Group>(null);
  const born = useRef(0);
  const frames = useRef({ n: 0, t: 0, done: false });

  const [env, setEnv] = useState<THREE.Texture | null>(null);
  const geo = useMemo(() => makeGeometries(), []);
  const shadowTex = useMemo(() => makeShadowTexture(), []);
  const sheenMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: HOLO_VERT,
        fragmentShader: HOLO_FRAG,
        uniforms: { uTime: { value: 0 }, uMode: { value: 0 }, uStr: { value: 1 }, uPtr: { value: new THREE.Vector2() } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      geo.face.dispose();
      geo.edge.dispose();
      shadowTex.dispose();
      sheenMat.dispose();
    };
  }, [geo, shadowTex, sheenMat]);

  // окружение: RoomEnvironment через PMREM, без сети
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 1;
    setEnv(env);
    room.dispose();
    pmrem.dispose();
    invalidate();
    return () => {
      scene.environment = null;
      env.dispose();
    };
  }, [gl, scene, invalidate]);

  useEffect(() => {
    if ("transmissionResolutionScale" in gl) (gl as unknown as { transmissionResolutionScale: number }).transmissionResolutionScale = 0.5;
  }, [gl]);

  // камера подгоняется под размер холста
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const tan = Math.tan((cam.fov * Math.PI) / 360);
    const aspect = size.width / Math.max(1, size.height);
    const zW = CW / 0.9 / (2 * tan * aspect);
    const zH = CH / 0.7 / (2 * tan);
    cam.position.set(0, 0.0, Math.max(zW, zH));
    cam.near = 1;
    cam.far = 14;
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    invalidate();
  }, [camera, size.width, size.height, invalidate]);

  const cardPx = size.width * 0.9 * viewport.dpr;
  const texW = cardPx * 1.25 <= 1000 ? 1024 : cardPx * 1.25 <= 1600 ? 1536 : 2048;
  const { tex, ready } = useCardTextures(design, event, person, texW, invalidate);
  useEffect(() => {
    if (!ready) return;
    born.current = performance.now();
    onReady?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    if (visible) invalidate();
  }, [visible, invalidate]);

  const kind = design.material;
  const fprops = useMemo(() => faceProps(kind), [kind]);
  const eprops = useMemo(() => edgeProps(kind, design.base), [kind, design.base]);
  const glass = kind === "glass";

  useFrame((state, dtRaw) => {
    const g = group.current;
    const s = stateRef.current;
    const hv = hoverRef.current;
    if (!g || !s || !hv) return;
    const dt = Math.min(dtRaw, 1 / 30);
    const t = state.clock.elapsedTime;

    // адаптивный DPR: если первые кадры тяжёлые — снижаем разрешение
    const fr = frames.current;
    if (!fr.done && ready) {
      fr.n++;
      fr.t += dtRaw;
      if (fr.n >= 50) {
        fr.done = true;
        if (fr.t / fr.n > 0.026) setDpr(1);
      }
    }

    // целевые значения
    const sway = reduced || hv.on ? 0 : 1;
    const targetYaw = s.n * Math.PI + sway * 0.3 * Math.sin(t * 0.55) + (hv.on ? hv.x * 0.45 : 0);
    const targetPitch = sway * 0.05 * Math.sin(t * 0.8 + 1) + (hv.on ? hv.y * 0.3 : 0);

    if (!s.dragging) {
      const K = 55, C = 11;
      s.vel += (K * (targetYaw - s.angle) - C * s.vel) * dt;
      s.angle += s.vel * dt;
    }
    {
      const K = 45, C = 10;
      if (s.dragging) s.pvel = 0;
      else {
        s.pvel += (K * (targetPitch - s.pitch) - C * s.pvel) * dt;
        s.pitch += s.pvel * dt;
      }
    }
    s.pitch = Math.max(-0.6, Math.min(0.6, s.pitch));

    const float = reduced ? 0 : Math.sin(t * 1.15) * 0.018;
    const lift = Math.min(0.1, Math.abs(s.vel) * 0.012);
    const appear = Math.min(1, (performance.now() - born.current) / 600);
    const ease = 1 - Math.pow(1 - appear, 3);
    g.visible = ready;
    g.rotation.set(s.pitch, s.angle, 0);
    g.position.set(0, float, lift * 2);
    g.scale.setScalar((0.9 + 0.1 * ease) * (1 + lift * 0.5));

    if (shadowRef.current) {
      const m = shadowRef.current.material as THREE.MeshBasicMaterial;
      m.opacity = (0.85 - float * 8 - lift * 2) * ease;
      shadowRef.current.scale.set(CW * 1.15 * (1 + float * 3), 0.3, 1);
    }
    sheenMat.uniforms.uTime.value = reduced ? 0 : t;
    sheenMat.uniforms.uMode.value = SHEEN[kind][0];
    sheenMat.uniforms.uStr.value = SHEEN[kind][1];
    sheenMat.uniforms.uPtr.value.set(hv.on ? hv.x : 0, hv.on ? hv.y : 0);
    if (orbs.current) {
      orbs.current.rotation.z = reduced ? 0 : t * 0.12;
    }

    // продолжаем кадры, пока что-то движется
    const moving =
      s.dragging || Math.abs(s.vel) > 0.002 || Math.abs(targetYaw - s.angle) > 0.002 || Math.abs(s.pvel) > 0.002 || Math.abs(targetPitch - s.pitch) > 0.002 || appear < 1 || performance.now() < s.wake;
    if (visible && (moving || !reduced)) invalidate();
  });

  const faceMat = (side: "front" | "back") => {
    if (!tex) return null;
    const map = side === "front" ? tex.frontMap : tex.backMap;
    return (
      <meshPhysicalMaterial
        key={kind + side}
        color="#ffffff"
        map={map}
        bumpMap={kind === "carbon" ? tex.bump : null}
        envMap={env}
        {...fprops}
      />
    );
  };

  return (
    <>
      <directionalLight position={[-2.5, 3, 4]} intensity={1.1} />
      <directionalLight position={[3, -1, 2]} intensity={0.35} color="#9fb8ff" />

      <mesh ref={shadowRef} position={[0, -0.82, -0.05]} rotation={[0, 0, 0]} renderOrder={-1}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      {glass && (
        <group ref={orbs} position={[0, 0, -1]}>
          <mesh position={[-0.55, 0.1, -0.5]}>
            <sphereGeometry args={[0.2, 32, 24]} />
            <meshBasicMaterial color={event.accent} toneMapped={false} />
          </mesh>
          <mesh position={[0.6, -0.08, -0.7]}>
            <sphereGeometry args={[0.26, 32, 24]} />
            <meshBasicMaterial color={shade(design.base, 0.55)} toneMapped={false} />
          </mesh>
          <mesh position={[0.0, 0.05, -1.0]}>
            <sphereGeometry args={[0.14, 32, 24]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
        </group>
      )}

      <group ref={group} visible={false}>
        <mesh geometry={geo.edge}>
          <meshPhysicalMaterial key={kind} envMap={env} {...eprops} />
        </mesh>
        {/* лицо */}
        <mesh geometry={geo.face} position={[0, 0, TOP + 0.0006]}>
          {faceMat("front")}
        </mesh>
        {/* оборот: тот же shape, повёрнут на π */}
        <mesh geometry={geo.face} position={[0, 0, -TOP - 0.0006]} rotation={[0, Math.PI, 0]}>
          {faceMat("back")}
        </mesh>
        {SHEEN[kind][1] > 0 && (
          <>
            <mesh geometry={geo.face} position={[0, 0, TOP + 0.0014]} material={sheenMat} renderOrder={2} />
            <mesh geometry={geo.face} position={[0, 0, -TOP - 0.0014]} rotation={[0, Math.PI, 0]} material={sheenMat} renderOrder={2} />
          </>
        )}
        {glass && tex && (
          <>
            <mesh geometry={geo.face} position={[0, 0, TOP + 0.0022]} renderOrder={3}>
              <meshBasicMaterial map={tex.frontDecal} transparent depthWrite={false} toneMapped={false} />
            </mesh>
            <mesh geometry={geo.face} position={[0, 0, -TOP - 0.0022]} rotation={[0, Math.PI, 0]} renderOrder={3}>
              <meshBasicMaterial map={tex.backDecal} transparent depthWrite={false} toneMapped={false} />
            </mesh>
          </>
        )}
      </group>
    </>
  );
}

/* ---------- обёртка: события указателя, видимость ---------- */
function Card3DGL(props: Card3DProps) {
  const { interactive = true, size = "md", initialSide = "front", side, onSideChange, className = "" } = props;
  const wrap = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [visible, setVisible] = useState(true);
  const hover = useRef({ x: 0, y: 0, on: false });
  const st = useRef<MotionState>({ angle: initialSide === "back" ? Math.PI : 0, vel: 0, n: initialSide === "back" ? 1 : 0, pitch: 0, pvel: 0, dragging: false, wake: 0 });
  const drag = useRef({ id: -1, x: 0, y: 0, lx: 0, ly: 0, lt: 0, startT: 0, dist: 0, vx: 0, touch: false });
  const onSide = useRef(onSideChange);
  useEffect(() => {
    onSide.current = onSideChange;
  });

  // внешнее управление стороной
  useEffect(() => {
    if (!side) return;
    const want = side === "back" ? 1 : 0;
    if (Math.abs(st.current.n % 2) !== want) {
      st.current.n += 1;
      st.current.wake = performance.now() + 1500;
    }
  }, [side]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "80px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const emit = useCallback(() => onSide.current?.(Math.abs(st.current.n % 2) === 1 ? "back" : "front"), []);
  const flip = useCallback(() => {
    st.current.n += 1;
    st.current.wake = performance.now() + 1500;
    emit();
  }, [emit]);

  const rel = (e: React.PointerEvent) => {
    const r = wrap.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1, w: r.width };
  };

  const down = (e: React.PointerEvent) => {
    if (!interactive) return;
    const d = drag.current;
    d.id = e.pointerId;
    d.x = d.lx = e.clientX;
    d.y = d.ly = e.clientY;
    d.lt = d.startT = performance.now();
    d.dist = 0;
    d.vx = 0;
    d.touch = e.pointerType !== "mouse";
    try {
      wrap.current?.setPointerCapture(e.pointerId);
    } catch {}
  };
  const move = (e: React.PointerEvent) => {
    if (!interactive) return;
    const s = st.current;
    const d = drag.current;
    const r = rel(e);
    if (e.pointerType === "mouse" && d.id < 0) {
      hover.current = { x: Math.max(-1, Math.min(1, r.x)), y: Math.max(-1, Math.min(1, r.y)), on: true };
      s.wake = performance.now() + 300;
    }
    if (d.id !== e.pointerId) return;
    const dx = e.clientX - d.lx;
    const dy = e.clientY - d.ly;
    d.dist += Math.abs(dx) + Math.abs(dy);
    if (d.dist > 7) s.dragging = true;
    if (s.dragging) {
      const now = performance.now();
      const dtm = Math.max(1, now - d.lt);
      const yaw = (dx / r.w) * Math.PI * 1.7;
      s.angle += yaw;
      d.vx = d.vx * 0.6 + ((yaw / dtm) * 1000) * 0.4;
      if (!d.touch) s.pitch = Math.max(-0.6, Math.min(0.6, s.pitch + (dy / r.w) * 1.6));
      d.lt = now;
    }
    d.lx = e.clientX;
    d.ly = e.clientY;
  };
  const end = (e: React.PointerEvent, cancelled: boolean) => {
    const d = drag.current;
    const s = st.current;
    if (d.id !== e.pointerId) return;
    d.id = -1;
    try {
      wrap.current?.releasePointerCapture(e.pointerId);
    } catch {}
    if (s.dragging) {
      s.dragging = false;
      s.vel = Math.max(-14, Math.min(14, d.vx));
      const before = s.n;
      s.n = Math.round((s.angle + s.vel * 0.22) / Math.PI);
      s.wake = performance.now() + 2000;
      if (s.n !== before && Math.abs(s.n % 2) !== Math.abs(before % 2)) emit();
    } else if (!cancelled && d.dist < 8 && performance.now() - d.startT < 600) {
      flip();
    }
  };

  const leave = () => {
    hover.current.on = false;
    st.current.wake = performance.now() + 1200;
  };

  return (
    <div className={`relative mx-auto w-full ${SIZE_CLASS[size]} ${className}`}>
      <div
        ref={wrap}
        role={interactive ? "button" : "img"}
        tabIndex={interactive ? 0 : -1}
        aria-label={interactive ? "Карточка события: нажмите, чтобы перевернуть, или потяните, чтобы повернуть" : "Карточка события"}
        onKeyDown={(e) => {
          if (interactive && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            flip();
          }
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => end(e, false)}
        onPointerCancel={(e) => end(e, true)}
        onPointerLeave={leave}
        className="relative aspect-[1.4/1] w-full select-none outline-none"
        style={{ touchAction: interactive ? "pan-y" : "auto", cursor: interactive ? "grab" : "default", WebkitTapHighlightColor: "transparent" }}
      >
        <Canvas
          frameloop="demand"
          dpr={[1, 2]}
          camera={{ fov: 30, position: [0, 0, 5], near: 1, far: 14 }}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance", toneMapping: THREE.NeutralToneMapping }}
          style={{ pointerEvents: "none", position: "absolute", inset: 0 }}
        >
          <Scene {...props} reduced={reduced} visible={visible} hoverRef={hover} stateRef={st} />
        </Canvas>
      </div>
    </div>
  );
}

export default function Card3D(props: Card3DProps) {
  const [gl] = useState(() => (typeof document === "undefined" ? true : hasWebGL()));
  const fallback = <Card2D {...props} />;
  if (!gl) return fallback;
  return (
    <Boundary fallback={fallback}>
      <Card3DGL {...props} />
    </Boundary>
  );
}
