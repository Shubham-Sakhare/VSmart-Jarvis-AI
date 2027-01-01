import * as THREE from 'three';
import type { AssistantStatus } from '../../shared/types.ts';

export interface VSmartHumanoid3DRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  headRig: THREE.Group;
  leftEyeMesh: THREE.Mesh;
  rightEyeMesh: THREE.Mesh;
  voiceBarMesh: THREE.Mesh;
  rightArmRig: THREE.Group;
  rightForearmRig: THREE.Group;
  leftArmRig: THREE.Group;
  leftWingRig: THREE.Group;
  rightWingRig: THREE.Group;
  leftDroneRig: THREE.Group;
  rightDroneRig: THREE.Group;
  chestCoreGroup: THREE.Group;
  arcTurbineGroup: THREE.Group;
  arcHoloRingA: THREE.Mesh;
  arcHoloRingB: THREE.Mesh;
  arcGlowDisc: THREE.Mesh;
  arcPointLight: THREE.PointLight;
  palmHaloGroup: THREE.Group;
  backHudOuter: THREE.Mesh;
  backHudInner: THREE.Mesh;
  audioCrownMesh: THREE.InstancedMesh;
  upperOrbitRing: THREE.Group;
  midOrbitRing: THREE.Group;
  baseBeamRings: THREE.Group;
  sparks: THREE.InstancedMesh;
  visorShaderUniforms: {
    uTime: { value: number };
    uEnergy: { value: number };
    uColor: { value: THREE.Color };
  };
  energyMat: THREE.MeshStandardMaterial;
  eyeGlowMat: THREE.MeshStandardMaterial;
  trimEmissiveMat: THREE.MeshStandardMaterial;
  arcDiscMat: THREE.MeshBasicMaterial;
  palmHaloMat: THREE.MeshBasicMaterial;
  audioCrownMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

const SPARK_COUNT = 34;
const AUDIO_BAR_COUNT = 32;
const _dummy = new THREE.Object3D();
const _targetGlow = new THREE.Color();
const _targetEye = new THREE.Color();

const _iceCyan = new THREE.Color(0x38f2ff);
const _electricBlue = new THREE.Color(0x1fd8ff);
const _warmGoldPulse = new THREE.Color(0xffc952);
const _violetShimmer = new THREE.Color(0xb78cff);

const SPARK_SEEDS = Array.from({ length: SPARK_COUNT }, (_, i) => ({
  angle: (i / SPARK_COUNT) * Math.PI * 2 + (i % 5) * 0.24,
  radius: 0.64 + ((i * 29) % 100) / 140,
  yPhase: ((i * 41) % 100) / 100,
  speed: 0.16 + ((i * 17) % 100) / 310,
  size: 0.008 + (i % 3) * 0.003,
}));

/**
 * Generates high-detail procedural brushed anodized armor panel texture (bump + subtle roughness variation)
 * featuring aerospace micro-brushing, crisp recessed panel seams, and precision micro-rivets.
 */
function createArmorPanelTexture(maxAnisotropy: number, direction: 'h' | 'v' = 'h'): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#848484';
    ctx.fillRect(0, 0, size, size);

    // Deterministic LCG micro-brushing streaks
    let seed = direction === 'h' ? 2027 : 7027;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < 1800; i++) {
      const tone = Math.floor(108 + rand() * 52);
      const alpha = 0.08 + rand() * 0.18;
      ctx.fillStyle = `rgba(${tone},${tone},${tone},${alpha.toFixed(3)})`;
      if (direction === 'h') {
        const y = Math.floor(rand() * size);
        const x = Math.floor(rand() * size);
        const w = 28 + Math.floor(rand() * 140);
        ctx.fillRect(x, y, w, 1);
      } else {
        const x = Math.floor(rand() * size);
        const y = Math.floor(rand() * size);
        const h = 28 + Math.floor(rand() * 140);
        ctx.fillRect(x, y, 1, h);
      }
    }

    // Aerospace panel seam grooves + subtle beveled specular highlight lip
    ctx.strokeStyle = 'rgba(34,34,34,0.52)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, size * 0.5);
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.5, size);
    ctx.stroke();

    // Diagonal chamfered panel cut line
    ctx.beginPath();
    ctx.moveTo(0, size * 0.25);
    ctx.lineTo(size * 0.25, 0);
    ctx.moveTo(size * 0.75, size);
    ctx.lineTo(size, size * 0.75);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(220,220,220,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5 + 2);
    ctx.lineTo(size, size * 0.5 + 2);
    ctx.moveTo(size * 0.5 + 2, 0);
    ctx.lineTo(size * 0.5 + 2, size);
    ctx.stroke();

    // Precision micro-rivets along panel seam corners
    const rivets = [
      [size * 0.46, size * 0.46],
      [size * 0.54, size * 0.46],
      [size * 0.46, size * 0.54],
      [size * 0.54, size * 0.54],
      [size * 0.12, size * 0.46],
      [size * 0.88, size * 0.54],
    ];
    for (const [rx, ry] of rivets) {
      ctx.fillStyle = 'rgba(28,28,28,0.55)';
      ctx.beginPath();
      ctx.arc(rx, ry, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(225,225,225,0.28)';
      ctx.beginPath();
      ctx.arc(rx - 0.8, ry - 0.8, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates procedural hexagonal carbon-fiber weave texture for flexible inner joints & neck undersuit.
 */
function createCarbonWeaveTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#141922';
    ctx.fillRect(0, 0, size, size);

    const step = 16;
    for (let y = 0; y < size + step; y += step) {
      for (let x = 0; x < size + step; x += step) {
        const offset = ((y / step) % 2) * (step / 2);
        const cx = x + offset;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
          const px = cx + Math.cos(a) * 6.5;
          const py = y + Math.sin(a) * 6.5;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = (x + y) % 32 === 0 ? '#232c3b' : '#181f2b';
        ctx.fill();
        ctx.strokeStyle = '#0b0f16';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates ultra-crisp 1024×1024 vertical Stark holographic telemetry iris ring
 * mounted floating right behind the Iron Man Lady's head & shoulders.
 */
function createStarkBackHudTexture(maxAnisotropy: number, variant: 'outer' | 'inner'): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    if (variant === 'outer') {
      // Hairline outer champagne-gold calibrated compass arc + cyan secondary segments
      const segments: Array<[number, number, number, string, number]> = [
        [458, 0.05, 0.92, 'rgba(244,200,112,0.58)', 3.5],
        [458, 1.18, 2.08, 'rgba(56,242,255,0.45)', 2.4],
        [458, 2.38, 3.22, 'rgba(244,200,112,0.52)', 3.0],
        [458, 3.56, 4.46, 'rgba(56,242,255,0.48)', 2.4],
        [458, 4.78, 5.75, 'rgba(244,200,112,0.44)', 3.0],
      ];
      for (const [r, start, end, color, lw] of segments) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, start, end);
        ctx.strokeStyle = color;
        ctx.lineWidth = lw;
        ctx.stroke();
      }

      // Precision radial degree tick marks
      for (let deg = 0; deg < 360; deg += 3) {
        const rad = (deg * Math.PI) / 180;
        const major = deg % 30 === 0;
        const mid = deg % 15 === 0;
        const rIn = major ? 416 : mid ? 426 : 434;
        const rOut = 446;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(rad) * rIn, cy + Math.sin(rad) * rIn);
        ctx.lineTo(cx + Math.cos(rad) * rOut, cy + Math.sin(rad) * rOut);
        ctx.strokeStyle = major
          ? 'rgba(252,216,136,0.85)'
          : mid
            ? 'rgba(92,244,255,0.52)'
            : 'rgba(92,244,255,0.2)';
        ctx.lineWidth = major ? 3.2 : mid ? 1.8 : 1.0;
        ctx.stroke();
      }

      // Outer faint guide circle
      ctx.beginPath();
      ctx.arc(cx, cy, 482, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(56,242,255,0.16)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else {
      // Inner rotating precision iris notches + segmented glowing cyan arcs
      ctx.beginPath();
      ctx.arc(cx, cy, 342, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(56,242,255,0.24)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * Math.PI * 2 + 0.1;
        const a1 = a0 + 0.72;
        ctx.beginPath();
        ctx.arc(cx, cy, 368, a0, a1);
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(56,242,255,0.68)' : 'rgba(244,200,112,0.56)';
        ctx.lineWidth = 6.5;
        ctx.stroke();

        // Corner precision bracket dot
        ctx.fillStyle = i % 2 === 0 ? 'rgba(180,252,255,0.92)' : 'rgba(255,222,148,0.92)';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a0 - 0.05) * 368, cy + Math.sin(a0 - 0.05) * 368, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Geometric hexagonal faint core frame
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
        const px = cx + Math.cos(a) * 316;
        const py = cy + Math.sin(a) * 316;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(120,245,255,0.22)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates high-resolution luminous holographic Stark workshop pedestal telemetry disc.
 */
function createProjectionDiscTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, 24, cx, cy, 492);
    grad.addColorStop(0.0, 'rgba(145, 248, 255, 0.56)');
    grad.addColorStop(0.28, 'rgba(14, 185, 255, 0.28)');
    grad.addColorStop(0.58, 'rgba(232, 184, 102, 0.2)');
    grad.addColorStop(0.84, 'rgba(0, 210, 255, 0.08)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const rings = [
      { r: 446, w: 5.0, c: 'rgba(56, 242, 255, 0.72)' },
      { r: 382, w: 3.6, c: 'rgba(238, 192, 108, 0.74)' },
      { r: 298, w: 4.0, c: 'rgba(56, 189, 248, 0.58)' },
      { r: 204, w: 2.8, c: 'rgba(210, 248, 255, 0.54)' },
    ];
    for (const r of rings) {
      ctx.beginPath();
      ctx.arc(cx, cy, r.r, 0, Math.PI * 2);
      ctx.strokeStyle = r.c;
      ctx.lineWidth = r.w;
      ctx.stroke();
    }

    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const major = deg % 30 === 0;
      const mid = deg % 15 === 0;
      const rIn = major ? 392 : mid ? 406 : 418;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * rIn, cy + Math.sin(rad) * rIn);
      ctx.lineTo(cx + Math.cos(rad) * 436, cy + Math.sin(rad) * 436);
      ctx.strokeStyle = major
        ? 'rgba(248, 206, 118, 0.92)'
        : mid
          ? 'rgba(94, 242, 255, 0.62)'
          : 'rgba(94, 242, 255, 0.24)';
      ctx.lineWidth = major ? 4.2 : 1.6;
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates radial plasma bloom sprite texture for the chest Arc Reactor core glow.
 */
function createArcGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 126);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.18, 'rgba(195, 252, 255, 0.92)');
    grad.addColorStop(0.42, 'rgba(24, 222, 255, 0.56)');
    grad.addColorStop(0.72, 'rgba(14, 150, 255, 0.16)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates precision Repulsor holographic reticle ring texture floating over the open right palm.
 */
function createReticleTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(100, 248, 255, 0.9)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      const a0 = i * (Math.PI / 2) + 0.18;
      ctx.beginPath();
      ctx.arc(cx, cy, 98, a0, a0 + 1.18);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(248, 206, 118, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 74, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
      ctx.lineTo(cx + Math.cos(a) * 116, cy + Math.sin(a) * 116);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Custom GLSL iridescent scanline AR holo-visor shield hovering subtly over the Iron Man Lady's glowing eyes.
 */
function createHoloVisorShaderMaterial(
  uniforms: VSmartHumanoid3DRig['visorShaderUniforms']
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uEnergy;
      uniform vec3 uColor;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec2 vUv;
      void main() {
        vec3 N = normalize(vNormalView);
        vec3 V = normalize(vViewPos);
        float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.4);
        float scan = 0.5 + 0.5 * sin(vUv.y * 58.0 - uTime * 5.2);
        float sweep = smoothstep(0.0, 0.08, fract(vUv.x * 1.4 - uTime * 0.45)) *
                      (1.0 - smoothstep(0.08, 0.22, fract(vUv.x * 1.4 - uTime * 0.45)));
        float edgeFade = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x)) *
                         smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
        float alpha = (0.08 + fresnel * 0.34 + sweep * 0.28 + scan * 0.06) * (0.65 + uEnergy * 0.65) * edgeFade;
        gl_FragColor = vec4(uColor * (1.1 + sweep * 0.6), clamp(alpha, 0.0, 0.55));
      }
    `,
  });
}

function createArmorTube(
  points: Array<[number, number, number]>,
  radius: number,
  tubularSegments = 26,
  radialSegments = 10
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
}

function createAlmondEyeGeometry(side: -1 | 1): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.0, -0.0085);
  shape.quadraticCurveTo(side * 0.022, 0.0095, side * 0.053, 0.0115);
  shape.quadraticCurveTo(side * 0.036, -0.009, 0.0, -0.0085);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.002,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createFaceplateBrowGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.02);
  shape.quadraticCurveTo(0.056, 0.048, 0.1, 0.03);
  shape.lineTo(0.094, 0.072);
  shape.quadraticCurveTo(0.046, 0.098, 0, 0.102);
  shape.quadraticCurveTo(-0.046, 0.098, -0.094, 0.072);
  shape.lineTo(-0.1, 0.03);
  shape.quadraticCurveTo(-0.056, 0.048, 0, 0.02);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -0.021);
  return geo;
}

function createJawPlateGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.074, 0.078);
  shape.quadraticCurveTo(-0.048, 0.012, -0.026, -0.025);
  shape.quadraticCurveTo(0, -0.04, 0.026, -0.025);
  shape.quadraticCurveTo(0.048, 0.012, 0.074, 0.078);
  shape.lineTo(0.058, 0.094);
  shape.quadraticCurveTo(0, 0.064, -0.058, 0.094);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.046,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.007,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -0.023);
  return geo;
}

function createFinGeometry(height: number, width: number, sweep: number, depth = 0.018): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(width, 0.016);
  shape.quadraticCurveTo(width * 0.72, height * 0.56, sweep, height);
  shape.lineTo(sweep - 0.026, height * 0.88);
  shape.quadraticCurveTo(-0.012, height * 0.42, 0, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function createSternumPlateGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.15, 0.095);
  shape.lineTo(-0.062, 0.042);
  shape.lineTo(0, 0.016);
  shape.lineTo(0.062, 0.042);
  shape.lineTo(0.15, 0.095);
  shape.lineTo(0.114, -0.036);
  shape.lineTo(0.066, -0.098);
  shape.lineTo(0, -0.118);
  shape.lineTo(-0.066, -0.098);
  shape.lineTo(-0.114, -0.036);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.007,
    bevelSegments: 3,
  });
  geo.center();
  return geo;
}

/**
 * Builds the signature "Mark-V Valkyrie" 3D Iron Man Lady AI Showcase:
 * 4-tone luxury PBR armor (Candy Crimson, Brushed Champagne-Gold, Pearl-Titanium Platinum, Hex-Carbon),
 * procedural panel-seam & rivet metal maps, GLSL iridescent AR holo-visor shield,
 * 3D parallax Arc Reactor projection rings + chin-bounce PointLight,
 * articulated dynamic flaring dorsal wing-thrusters, twin autonomous orbiting shoulder sentinel drones,
 * floating Stark geometric iris HUD halo, and live voice-reactive 32-bar 3D audio crown.
 */
export function buildVSmartHumanoid3DRig(maxAnisotropy = 4): VSmartHumanoid3DRig {
  const group = new THREE.Group();
  group.name = 'IronManLadyMarkVValkyrie';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // High-resolution procedural PBR maps (linear for bump/roughness, sRGB for color maps)
  const panelBumpH = trackTex(createArmorPanelTexture(maxAnisotropy, 'h'));
  const panelBumpV = trackTex(createArmorPanelTexture(maxAnisotropy, 'v'));
  const carbonMap = trackTex(createCarbonWeaveTexture(maxAnisotropy));

  // ==================== 4-TONE LUXURY PBR ARMOR MATERIALS ====================
  const crimsonArmorMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x9b1024,
      metalness: 0.91,
      roughness: 0.2,
      roughnessMap: panelBumpH,
      bumpMap: panelBumpH,
      bumpScale: 0.0042,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 1.0,
      envMapIntensity: 1.45,
    })
  );

  const deepCrimsonMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x5c0a17,
      metalness: 0.89,
      roughness: 0.27,
      bumpMap: panelBumpV,
      bumpScale: 0.0034,
      clearcoat: 0.88,
      clearcoatRoughness: 0.11,
      envMapIntensity: 1.25,
    })
  );

  const brushedGoldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe8c276,
      metalness: 0.96,
      roughness: 0.16,
      roughnessMap: panelBumpV,
      bumpMap: panelBumpV,
      bumpScale: 0.0028,
      anisotropy: 0.86,
      clearcoat: 0.78,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.5,
    })
  );

  const platinumArmorMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd8e2ee,
      metalness: 0.94,
      roughness: 0.15,
      bumpMap: panelBumpH,
      bumpScale: 0.0024,
      anisotropy: 0.8,
      clearcoat: 0.85,
      clearcoatRoughness: 0.09,
      envMapIntensity: 1.55,
    })
  );

  const carbonSuitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2534,
      map: carbonMap,
      bumpMap: carbonMap,
      bumpScale: 0.0055,
      metalness: 0.36,
      roughness: 0.64,
      envMapIntensity: 0.82,
    })
  );

  const gunmetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x202836,
      metalness: 0.88,
      roughness: 0.34,
      envMapIntensity: 1.15,
    })
  );

  const copperJointMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc57d58,
      metalness: 0.92,
      roughness: 0.25,
      envMapIntensity: 1.25,
    })
  );

  const energyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe8fcff,
      emissive: 0x22f0ff,
      emissiveIntensity: 3.4,
      roughness: 0.08,
      metalness: 0.15,
      toneMapped: false,
    })
  );

  const eyeGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x52f8ff,
      emissiveIntensity: 3.8,
      roughness: 0.04,
      metalness: 0.1,
      toneMapped: false,
      side: THREE.DoubleSide,
    })
  );

  const trimEmissiveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa2f8ff,
      emissive: 0x0ee2ff,
      emissiveIntensity: 2.25,
      roughness: 0.12,
      metalness: 0.2,
      toneMapped: false,
    })
  );

  const visorShaderUniforms = {
    uTime: { value: 0 },
    uEnergy: { value: 0.25 },
    uColor: { value: _iceCyan.clone() },
  };
  const visorShieldMat = trackMat(createHoloVisorShaderMaterial(visorShaderUniforms));

  // Main hovering bust pivot
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.39, 0);
  group.add(bodyPivot);

  // ==================== 1. SCULPTED FEMININE HOURGLASS ARMOR TORSO & WAIST ====================
  const torsoProfile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.185, 0.02),
    new THREE.Vector2(0.205, 0.12),
    new THREE.Vector2(0.194, 0.27),
    new THREE.Vector2(0.228, 0.42),
    new THREE.Vector2(0.294, 0.59),
    new THREE.Vector2(0.328, 0.74),
    new THREE.Vector2(0.324, 0.87),
    new THREE.Vector2(0.28, 0.96),
    new THREE.Vector2(0.146, 1.03),
    new THREE.Vector2(0.12, 1.09),
  ];
  const torsoGeo = trackGeo(new THREE.LatheGeometry(torsoProfile, 52));
  torsoGeo.scale(1.12, 1.0, 0.74);
  const torsoCore = new THREE.Mesh(torsoGeo, crimsonArmorMat);
  torsoCore.castShadow = true;
  torsoCore.receiveShadow = true;
  bodyPivot.add(torsoCore);

  // Sculpted carbon-weave side flanks, pearl-platinum inlay ribs, gold waist straps & glowing micro-vents
  for (const side of [-1, 1]) {
    const flankGeo = trackGeo(new THREE.CapsuleGeometry(0.072, 0.34, 12, 20));
    flankGeo.scale(0.68, 1.0, 1.28);
    const flank = new THREE.Mesh(flankGeo, carbonSuitMat);
    flank.position.set(side * 0.23, 0.34, 0.01);
    flank.rotation.z = side * -0.14;
    bodyPivot.add(flank);

    const waistStrapGeo = trackGeo(
      createArmorTube(
        [
          [side * 0.24, 0.52, 0.152],
          [side * 0.256, 0.36, 0.136],
          [side * 0.202, 0.18, 0.146],
          [side * 0.14, 0.08, 0.156],
        ],
        0.012,
        24
      )
    );
    bodyPivot.add(new THREE.Mesh(waistStrapGeo, brushedGoldMat));

    const platinumRibGeo = trackGeo(
      createArmorTube(
        [
          [side * 0.195, 0.635, 0.215],
          [side * 0.265, 0.56, 0.155],
          [side * 0.24, 0.42, 0.16],
        ],
        0.009,
        20
      )
    );
    bodyPivot.add(new THREE.Mesh(platinumRibGeo, platinumArmorMat));

    const ribVentGeo = trackGeo(
      createArmorTube(
        [
          [side * 0.268, 0.62, 0.15],
          [side * 0.285, 0.55, 0.11],
          [side * 0.265, 0.48, 0.09],
        ],
        0.0055,
        14
      )
    );
    bodyPivot.add(new THREE.Mesh(ribVentGeo, trimEmissiveMat));
  }

  // Stacked beveled abdominal chevron armor plates (alternating gold / platinum / burgundy!)
  for (let i = 0; i < 3; i++) {
    const y = 0.16 + i * 0.105;
    const widthScale = 0.88 + i * 0.12;
    const abGeo = trackGeo(
      new THREE.CylinderGeometry(0.16 * widthScale, 0.148 * widthScale, 0.082, 28, 1, false, -0.78, 1.56)
    );
    abGeo.scale(1.04, 1.0, 0.84);
    const mat = i === 1 ? platinumArmorMat : i === 0 ? brushedGoldMat : deepCrimsonMat;
    const abPlate = new THREE.Mesh(abGeo, mat);
    abPlate.position.set(0, y, 0.078 + i * 0.012);
    abPlate.rotation.x = 0.06;
    bodyPivot.add(abPlate);
  }

  // Contoured Feminine Armored Chest Carapace with pearl-platinum sculpted pectoral trim
  for (const side of [-1, 1]) {
    const chestPlateGeo = trackGeo(new THREE.SphereGeometry(0.154, 34, 24));
    chestPlateGeo.scale(1.08, 0.94, 0.86);
    const chestPlate = new THREE.Mesh(chestPlateGeo, crimsonArmorMat);
    chestPlate.position.set(side * 0.132, 0.725, 0.148);
    chestPlate.rotation.set(-0.14, side * 0.22, side * -0.14);
    chestPlate.castShadow = true;
    bodyPivot.add(chestPlate);

    const clavicleGeo = trackGeo(
      createArmorTube(
        [
          [side * 0.09, 0.935, 0.156],
          [side * 0.22, 0.918, 0.152],
          [side * 0.34, 0.868, 0.095],
          [side * 0.415, 0.805, 0.0],
        ],
        0.023,
        26,
        10
      )
    );
    bodyPivot.add(new THREE.Mesh(clavicleGeo, brushedGoldMat));

    const clavicleInlayGeo = trackGeo(
      createArmorTube(
        [
          [side * 0.12, 0.905, 0.178],
          [side * 0.24, 0.888, 0.168],
          [side * 0.345, 0.835, 0.105],
        ],
        0.0085,
        18
      )
    );
    bodyPivot.add(new THREE.Mesh(clavicleInlayGeo, platinumArmorMat));

    const pecSeamGeo = trackGeo(
      createArmorTube(
        [
          [side * 0.082, 0.618, 0.24],
          [side * 0.185, 0.6, 0.228],
          [side * 0.278, 0.658, 0.15],
        ],
        0.01,
        20
      )
    );
    bodyPivot.add(new THREE.Mesh(pecSeamGeo, deepCrimsonMat));
  }

  // Beveled Center Gold Sternum Bridge with inset glowing cyan diamond
  const sternumPlate = new THREE.Mesh(trackGeo(createSternumPlateGeometry()), brushedGoldMat);
  sternumPlate.position.set(0, 0.86, 0.185);
  sternumPlate.rotation.x = -0.34;
  bodyPivot.add(sternumPlate);

  const sternumJewel = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.022, 0)), energyMat);
  sternumJewel.scale.set(0.75, 1.25, 0.5);
  sternumJewel.position.set(0, 0.875, 0.214);
  sternumJewel.rotation.x = -0.34;
  bodyPivot.add(sternumJewel);

  // ==================== 2. SCULPTED ARMOR GORGET & CARBON NECK ====================
  const collarBaseGeo = trackGeo(new THREE.CylinderGeometry(0.158, 0.218, 0.128, 38, 1, false));
  collarBaseGeo.scale(1.08, 1.0, 0.9);
  const collarBase = new THREE.Mesh(collarBaseGeo, deepCrimsonMat);
  collarBase.position.set(0, 0.985, 0.0);
  bodyPivot.add(collarBase);

  const collarGoldRimGeo = trackGeo(new THREE.TorusGeometry(0.154, 0.012, 12, 48));
  collarGoldRimGeo.scale(1.08, 0.9, 1.0);
  const collarGoldRim = new THREE.Mesh(collarGoldRimGeo, brushedGoldMat);
  collarGoldRim.position.set(0, 1.046, 0.008);
  collarGoldRim.rotation.x = Math.PI / 2 - 0.12;
  bodyPivot.add(collarGoldRim);

  const collarPlatinumRimGeo = trackGeo(new THREE.TorusGeometry(0.172, 0.006, 10, 48));
  collarPlatinumRimGeo.scale(1.08, 0.9, 1.0);
  const collarPlatinumRim = new THREE.Mesh(collarPlatinumRimGeo, platinumArmorMat);
  collarPlatinumRim.position.set(0, 1.015, 0.006);
  collarPlatinumRim.rotation.x = Math.PI / 2 - 0.12;
  bodyPivot.add(collarPlatinumRim);

  const collarGlowGeo = trackGeo(new THREE.TorusGeometry(0.132, 0.0045, 8, 40));
  collarGlowGeo.scale(1.08, 0.9, 1.0);
  const collarGlow = new THREE.Mesh(collarGlowGeo, trimEmissiveMat);
  collarGlow.position.set(0, 1.028, 0.012);
  collarGlow.rotation.x = Math.PI / 2 - 0.1;
  bodyPivot.add(collarGlow);

  // ==================== 3. 360° DORSAL SPINE & DYNAMIC FLARING WING-THRUSTERS ====================
  const spineCoreGeo = trackGeo(
    createArmorTube(
      [
        [0, 0.98, -0.175],
        [0, 0.78, -0.244],
        [0, 0.56, -0.205],
        [0, 0.3, -0.165],
        [0, 0.08, -0.155],
      ],
      0.036,
      24,
      10
    )
  );
  bodyPivot.add(new THREE.Mesh(spineCoreGeo, brushedGoldMat));

  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const vertGeo = trackGeo(new THREE.BoxGeometry(0.088 - t * 0.02, 0.036, 0.052));
    const vert = new THREE.Mesh(vertGeo, i % 2 === 0 ? platinumArmorMat : gunmetalMat);
    vert.position.set(0, 0.88 - t * 0.56, -0.232 + Math.abs(t - 0.32) * 0.075);
    vert.rotation.x = 0.18 - t * 0.35;
    bodyPivot.add(vert);
  }

  // Articulated Twin Wing-Thruster Stabilizer Assemblies (flare gracefully when speaking/thinking!)
  const createWingAssembly = (side: -1 | 1): THREE.Group => {
    const wingPivot = new THREE.Group();
    wingPivot.position.set(side * 0.185, 0.76, -0.205);

    const podGeo = trackGeo(new THREE.CapsuleGeometry(0.068, 0.25, 12, 20));
    podGeo.scale(0.95, 1.0, 0.72);
    const pod = new THREE.Mesh(podGeo, crimsonArmorMat);
    pod.rotation.set(0.16, side * -0.22, side * -0.24);
    wingPivot.add(pod);

    // Primary brushed platinum stabilizer blade
    const mainBlade = new THREE.Mesh(trackGeo(createFinGeometry(0.46, 0.125, -0.09, 0.014)), platinumArmorMat);
    mainBlade.position.set(side * 0.03, 0.04, -0.025);
    mainBlade.rotation.set(-0.26, side * 0.48, side * -0.42);
    wingPivot.add(mainBlade);

    // Secondary lower champagne-gold swept flap
    const subBlade = new THREE.Mesh(trackGeo(createFinGeometry(0.28, 0.085, -0.055, 0.012)), brushedGoldMat);
    subBlade.position.set(side * 0.045, -0.1, -0.02);
    subBlade.rotation.set(-0.18, side * 0.56, side * -0.78);
    wingPivot.add(subBlade);

    // Glowing cyan ion micro-thruster exhaust nozzle
    const exhaustRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.036, 0.0085, 10, 24)), gunmetalMat);
    exhaustRim.position.set(side * 0.01, -0.135, -0.055);
    exhaustRim.rotation.x = 0.22;
    wingPivot.add(exhaustRim);

    const exhaustCore = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.031, 20)), energyMat);
    exhaustCore.position.set(side * 0.01, -0.135, -0.062);
    exhaustCore.rotation.y = Math.PI;
    exhaustCore.rotation.x = -0.22;
    wingPivot.add(exhaustCore);

    // Subtle energy trailing strip along upper blade spine
    const stripGeo = trackGeo(new THREE.BoxGeometry(0.008, 0.28, 0.018));
    const strip = new THREE.Mesh(stripGeo, trimEmissiveMat);
    strip.position.set(side * 0.085, 0.2, -0.045);
    strip.rotation.set(-0.26, side * 0.48, side * -0.42);
    wingPivot.add(strip);

    return wingPivot;
  };

  const leftWingRig = createWingAssembly(1);
  const rightWingRig = createWingAssembly(-1);
  bodyPivot.add(leftWingRig, rightWingRig);

  // ==================== 4. 3D PARALLAX ARC REACTOR (RT UNIT) + CHIN BOUNCE LIGHT ====================
  const chestCoreGroup = new THREE.Group();
  chestCoreGroup.name = 'MarkVValkyrieArcReactor';
  chestCoreGroup.position.set(0, 0.725, 0.244);
  chestCoreGroup.rotation.x = -0.14;
  bodyPivot.add(chestCoreGroup);

  const socketHousing = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.12, 0.13, 0.046, 40)),
    gunmetalMat
  );
  socketHousing.rotation.x = Math.PI / 2;
  socketHousing.position.z = -0.012;
  chestCoreGroup.add(socketHousing);

  const goldBezel = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.116, 0.014, 14, 48)),
    brushedGoldMat
  );
  goldBezel.position.z = 0.01;
  chestCoreGroup.add(goldBezel);

  const platinumBezel = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.098, 0.007, 12, 42)),
    platinumArmorMat
  );
  platinumBezel.position.z = 0.015;
  chestCoreGroup.add(platinumBezel);

  // 10 precision micro-bolts on the Arc Reactor bezel (InstancedMesh)
  const boltGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.012, 8));
  boltGeo.rotateX(Math.PI / 2);
  const bolts = new THREE.InstancedMesh(boltGeo, gunmetalMat, 10);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    _dummy.position.set(Math.cos(a) * 0.116, Math.sin(a) * 0.116, 0.02);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    bolts.setMatrixAt(i, _dummy.matrix);
  }
  bolts.instanceMatrix.needsUpdate = true;
  bolts.computeBoundingSphere();
  chestCoreGroup.add(bolts);

  // Rotating 12-blade internal palladium/copper turbine ring
  const arcTurbineGroup = new THREE.Group();
  arcTurbineGroup.position.z = 0.015;
  chestCoreGroup.add(arcTurbineGroup);

  const turbineBladeGeo = trackGeo(new THREE.BoxGeometry(0.012, 0.032, 0.012));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const blade = new THREE.Mesh(turbineBladeGeo, i % 2 === 0 ? copperJointMat : gunmetalMat);
    blade.position.set(Math.cos(a) * 0.074, Math.sin(a) * 0.074, 0.004);
    blade.rotation.z = a + Math.PI / 2;
    arcTurbineGroup.add(blade);
  }

  // Faceted incandescent plasma heart core
  const plasmaRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.056, 0.012, 14, 36)), energyMat);
  plasmaRing.position.z = 0.017;
  chestCoreGroup.add(plasmaRing);

  const innerHexCore = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 6)),
    energyMat
  );
  innerHexCore.rotation.x = Math.PI / 2;
  innerHexCore.position.z = 0.019;
  chestCoreGroup.add(innerHexCore);

  // Forward-projected 3D parallax holographic chevron iris rings emerging off the chest!
  const arcHoloRingA = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.106, 0.0032, 8, 42, Math.PI * 1.4)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38f2ff,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
  );
  arcHoloRingA.position.z = 0.048;
  chestCoreGroup.add(arcHoloRingA);

  const arcHoloRingB = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.082, 0.003, 8, 36, Math.PI * 1.1)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf4c973,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
  );
  arcHoloRingB.position.z = 0.078;
  chestCoreGroup.add(arcHoloRingB);

  const arcGlowTex = trackTex(createArcGlowTexture());
  const arcDiscMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: arcGlowTex,
      color: 0x5af4ff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const arcGlowDisc = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.36, 0.36)), arcDiscMat);
  arcGlowDisc.position.z = 0.032;
  chestCoreGroup.add(arcGlowDisc);

  const arcPointLight = new THREE.PointLight(0x28eeff, 2.35, 1.55, 2);
  arcPointLight.position.set(0, 0.02, 0.14);
  chestCoreGroup.add(arcPointLight);

  // ==================== 5. SCULPTED HELMET, GOLD FACEPLATE & IRIDESCENT HOLO-VISOR ====================
  const headRig = new THREE.Group();
  headRig.name = 'MarkVValkyrieHeadRig';
  headRig.position.set(0, 1.07, 0.012);
  bodyPivot.add(headRig);

  const neckGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.088, 0.175, 28));
  const neckMesh = new THREE.Mesh(neckGeo, carbonSuitMat);
  neckMesh.position.set(0, 0.055, -0.012);
  headRig.add(neckMesh);

  for (const side of [-1, 1]) {
    const pistonGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.013, 0.165, 12));
    const piston = new THREE.Mesh(pistonGeo, copperJointMat);
    piston.position.set(side * 0.076, 0.062, 0.016);
    piston.rotation.z = side * 0.24;
    piston.rotation.x = -0.1;
    headRig.add(piston);

    const collarClip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.017, 0.017, 0.022, 12)), platinumArmorMat);
    collarClip.position.set(side * 0.072, 0.078, 0.014);
    collarClip.rotation.z = side * 0.24;
    headRig.add(collarClip);
  }

  // Primary sleek feminine aerodynamic cranium shell
  const craniumProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.048, 0.016),
    new THREE.Vector2(0.09, 0.058),
    new THREE.Vector2(0.118, 0.122),
    new THREE.Vector2(0.138, 0.205),
    new THREE.Vector2(0.15, 0.295),
    new THREE.Vector2(0.145, 0.375),
    new THREE.Vector2(0.118, 0.432),
    new THREE.Vector2(0.064, 0.466),
    new THREE.Vector2(0.0, 0.478),
  ];
  const craniumGeo = trackGeo(new THREE.LatheGeometry(craniumProfile, 52));
  craniumGeo.scale(0.92, 1.0, 1.08);
  const cranium = new THREE.Mesh(craniumGeo, crimsonArmorMat);
  cranium.position.set(0, 0.11, -0.01);
  cranium.castShadow = true;
  cranium.receiveShadow = true;
  headRig.add(cranium);

  // Sculpted platinum-trimmed crown center crest ridge
  const crownRidgeGeo = trackGeo(
    createArmorTube(
      [
        [0, 0.562, 0.066],
        [0, 0.598, -0.008],
        [0, 0.568, -0.098],
        [0, 0.452, -0.172],
        [0, 0.258, -0.152],
      ],
      0.019,
      26,
      10
    )
  );
  headRig.add(new THREE.Mesh(crownRidgeGeo, deepCrimsonMat));

  const crownPipingGeo = trackGeo(
    createArmorTube(
      [
        [0, 0.578, 0.045],
        [0, 0.614, -0.008],
        [0, 0.584, -0.088],
      ],
      0.0055,
      18
    )
  );
  headRig.add(new THREE.Mesh(crownPipingGeo, brushedGoldMat));

  // Twin layered Valkyrie swept metallic crown winglet fins
  for (const side of [-1, 1]) {
    const finGold = new THREE.Mesh(trackGeo(createFinGeometry(0.185, 0.062, -0.072, 0.01)), brushedGoldMat);
    finGold.position.set(side * 0.128, 0.388, -0.03);
    finGold.rotation.set(-0.76, side * 0.28, side * -0.24);
    headRig.add(finGold);

    const finPlat = new THREE.Mesh(trackGeo(createFinGeometry(0.125, 0.042, -0.055, 0.008)), platinumArmorMat);
    finPlat.position.set(side * 0.136, 0.345, -0.045);
    finPlat.rotation.set(-0.84, side * 0.32, side * -0.34);
    headRig.add(finPlat);

    const templeGlowGeo = trackGeo(
      createArmorTube(
        [
          [side * 0.118, 0.425, 0.068],
          [side * 0.144, 0.375, -0.015],
          [side * 0.132, 0.32, -0.105],
        ],
        0.0045,
        18
      )
    );
    headRig.add(new THREE.Mesh(templeGlowGeo, trimEmissiveMat));
  }

  // Stepped rear occipital armor plates
  for (let i = 0; i < 3; i++) {
    const plateGeo = trackGeo(
      new THREE.CylinderGeometry(0.11 - i * 0.014, 0.102 - i * 0.012, 0.068, 28, 1, false, Math.PI * 0.65, Math.PI * 0.7)
    );
    const mat = i === 1 ? platinumArmorMat : i === 2 ? brushedGoldMat : deepCrimsonMat;
    const plate = new THREE.Mesh(plateGeo, mat);
    plate.position.set(0, 0.28 - i * 0.062, -0.028 - i * 0.004);
    plate.rotation.x = 0.22;
    headRig.add(plate);
  }

  // Faceplate assembly (calibrated Z depths — zero clipping!)
  const faceplateGroup = new THREE.Group();
  faceplateGroup.name = 'GoldFaceplateAssembly';
  faceplateGroup.position.set(0, 0.11, 0.008);
  headRig.add(faceplateGroup);

  const browPlate = new THREE.Mesh(trackGeo(createFaceplateBrowGeometry()), brushedGoldMat);
  browPlate.position.set(0, 0.268, 0.132);
  browPlate.rotation.x = -0.16;
  faceplateGroup.add(browPlate);

  const foreheadCrestGeo = trackGeo(new THREE.BoxGeometry(0.026, 0.068, 0.022));
  const foreheadCrest = new THREE.Mesh(foreheadCrestGeo, crimsonArmorMat);
  foreheadCrest.position.set(0, 0.342, 0.144);
  foreheadCrest.rotation.x = -0.26;
  faceplateGroup.add(foreheadCrest);

  // Subtle glowing micro jewel crowning the forehead crest
  const browGem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.011, 0)), energyMat);
  browGem.scale.set(0.7, 1.2, 0.5);
  browGem.position.set(0, 0.326, 0.158);
  browGem.rotation.x = -0.26;
  faceplateGroup.add(browGem);

  // Recessed dark obsidian visor socket behind eyes
  const visorMaskGeo = trackGeo(new THREE.CylinderGeometry(0.104, 0.094, 0.068, 28, 1, false, -0.82, 1.64));
  visorMaskGeo.scale(0.96, 1.0, 1.05);
  const visorMask = new THREE.Mesh(visorMaskGeo, gunmetalMat);
  visorMask.position.set(0, 0.252, 0.025);
  faceplateGroup.add(visorMask);

  // Sculpted delicate feminine brushed-gold nose bridge & tip
  const noseBridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.088, 0.032)), brushedGoldMat);
  noseBridge.position.set(0, 0.232, 0.154);
  noseBridge.rotation.x = -0.18;
  faceplateGroup.add(noseBridge);

  const noseTipGeo = trackGeo(new THREE.ConeGeometry(0.02, 0.044, 4));
  noseTipGeo.rotateY(Math.PI / 4);
  noseTipGeo.scale(1.1, 1.0, 0.9);
  const noseTip = new THREE.Mesh(noseTipGeo, brushedGoldMat);
  noseTip.position.set(0, 0.194, 0.162);
  noseTip.rotation.x = 0.24;
  faceplateGroup.add(noseTip);

  for (const side of [-1, 1]) {
    const cheekCurveGeo = trackGeo(
      createArmorTube(
        [
          [side * 0.024, 0.205, 0.148],
          [side * 0.072, 0.214, 0.132],
          [side * 0.115, 0.242, 0.082],
          [side * 0.126, 0.285, 0.028],
        ],
        0.026,
        18,
        10
      )
    );
    faceplateGroup.add(new THREE.Mesh(cheekCurveGeo, brushedGoldMat));

    const jawWingGeo = trackGeo(
      createArmorTube(
        [
          [side * 0.072, 0.112, 0.098],
          [side * 0.108, 0.168, 0.056],
          [side * 0.124, 0.238, 0.0],
        ],
        0.022,
        16,
        10
      )
    );
    faceplateGroup.add(new THREE.Mesh(jawWingGeo, crimsonArmorMat));

    // 3-tier precision temple ear gyro-pods
    const earOuter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.022, 24)), brushedGoldMat);
    earOuter.rotation.z = Math.PI / 2;
    earOuter.position.set(side * 0.136, 0.248, -0.012);
    faceplateGroup.add(earOuter);

    const earPlat = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.025, 24)), platinumArmorMat);
    earPlat.rotation.z = Math.PI / 2;
    earPlat.position.set(side * 0.138, 0.248, -0.012);
    faceplateGroup.add(earPlat);

    const earInner = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 20)), gunmetalMat);
    earInner.rotation.z = Math.PI / 2;
    earInner.position.set(side * 0.141, 0.248, -0.012);
    faceplateGroup.add(earInner);

    const earRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.02, 0.004, 8, 24)), trimEmissiveMat);
    earRing.rotation.y = Math.PI / 2;
    earRing.position.set(side * 0.156, 0.248, -0.012);
    faceplateGroup.add(earRing);
  }

  const jawPlate = new THREE.Mesh(trackGeo(createJawPlateGeometry()), brushedGoldMat);
  jawPlate.position.set(0, 0.088, 0.12);
  jawPlate.rotation.x = 0.08;
  faceplateGroup.add(jawPlate);

  const mouthSlit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.056, 0.008, 0.024)), gunmetalMat);
  mouthSlit.position.set(0, 0.128, 0.15);
  faceplateGroup.add(mouthSlit);

  // Voice-reactive micro-equalizer lip bar inside breather slit
  const voiceBarMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.0038, 0.012)), trimEmissiveMat);
  voiceBarMesh.position.set(0, 0.128, 0.157);
  faceplateGroup.add(voiceBarMesh);

  const chinAccent = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.018, 0.022)), crimsonArmorMat);
  chinAccent.position.set(0, 0.072, 0.144);
  chinAccent.rotation.x = 0.24;
  faceplateGroup.add(chinAccent);

  // Slanted glowing cat-eyes proud of recessed visor socket
  const leftEyeMesh = new THREE.Mesh(trackGeo(createAlmondEyeGeometry(1)), eyeGlowMat);
  leftEyeMesh.position.set(0.052, 0.256, 0.149);
  leftEyeMesh.rotation.set(-0.08, 0.28, 0.08);
  faceplateGroup.add(leftEyeMesh);

  const rightEyeMesh = new THREE.Mesh(trackGeo(createAlmondEyeGeometry(-1)), eyeGlowMat);
  rightEyeMesh.position.set(-0.052, 0.256, 0.149);
  rightEyeMesh.rotation.set(-0.08, -0.28, -0.08);
  faceplateGroup.add(rightEyeMesh);

  // SIGNATURE: Translucent curved GLSL iridescent AR Holo-Visor Shield floating across eye line!
  const visorShieldGeo = trackGeo(
    new THREE.CylinderGeometry(0.142, 0.136, 0.072, 32, 1, true, -0.82, 1.64)
  );
  visorShieldGeo.scale(1.0, 1.0, 1.06);
  const visorShield = new THREE.Mesh(visorShieldGeo, visorShieldMat);
  visorShield.position.set(0, 0.255, 0.022);
  faceplateGroup.add(visorShield);

  // ==================== 6. 3-TIER LAYERED PAULDRONS, ARMS & REPULSOR RETICLE ====================
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.118, 22, 18)), carbonSuitMat);
    socket.position.set(side * 0.34, 0.82, -0.005);
    bodyPivot.add(socket);

    const innerPauldronGeo = trackGeo(new THREE.SphereGeometry(0.142, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.56));
    innerPauldronGeo.scale(1.12, 0.96, 1.02);
    const innerPauldron = new THREE.Mesh(innerPauldronGeo, crimsonArmorMat);
    innerPauldron.position.set(side * 0.39, 0.82, -0.005);
    innerPauldron.rotation.z = side * -0.58;
    innerPauldron.castShadow = true;
    bodyPivot.add(innerPauldron);

    // Outer scalloped brushed pearl-platinum armor cap tier
    const outerCapGeo = trackGeo(new THREE.SphereGeometry(0.152, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.36));
    outerCapGeo.scale(1.14, 0.92, 0.98);
    const outerCap = new THREE.Mesh(outerCapGeo, platinumArmorMat);
    outerCap.position.set(side * 0.402, 0.838, -0.005);
    outerCap.rotation.z = side * -0.66;
    bodyPivot.add(outerCap);

    const pauldronTrimGeo = trackGeo(new THREE.TorusGeometry(0.138, 0.011, 10, 32, Math.PI * 1.15));
    const pauldronTrim = new THREE.Mesh(pauldronTrimGeo, brushedGoldMat);
    pauldronTrim.position.set(side * 0.428, 0.8, 0.0);
    pauldronTrim.rotation.set(Math.PI * 0.42, side * 0.25, side * -0.62);
    bodyPivot.add(pauldronTrim);

    // Recessed cyan micro-light accent slit on pauldron rim
    const pGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.01, 0.055, 0.018)), trimEmissiveMat);
    pGlow.position.set(side * 0.478, 0.805, 0.072);
    pGlow.rotation.z = side * -0.45;
    bodyPivot.add(pGlow);
  }

  // Right Arm — poised Repulsor-ready welcoming gesture
  const rightArmRig = new THREE.Group();
  rightArmRig.position.set(-0.4, 0.8, 0.0);
  rightArmRig.rotation.set(0.32, 0.14, 0.16);
  bodyPivot.add(rightArmRig);

  const upperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.072, 0.27, 14, 22));
  const rightUpperArm = new THREE.Mesh(upperArmGeo, crimsonArmorMat);
  rightUpperArm.position.set(0, -0.2, 0);
  rightArmRig.add(rightUpperArm);

  const rightBicepGold = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.073, 0.009, 10, 28)), brushedGoldMat);
  rightBicepGold.position.set(0, -0.14, 0);
  rightBicepGold.rotation.x = Math.PI / 2;
  rightArmRig.add(rightBicepGold);

  const rightElbow = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.068, 18, 16)), gunmetalMat);
  rightElbow.position.set(0, -0.36, 0.01);
  rightArmRig.add(rightElbow);

  const rightForearmRig = new THREE.Group();
  rightForearmRig.position.set(0, -0.36, 0.015);
  rightForearmRig.rotation.set(-1.38, 0.28, -0.16);
  rightArmRig.add(rightForearmRig);

  const forearmGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.052, 0.285, 22));
  const rightForearm = new THREE.Mesh(forearmGeo, crimsonArmorMat);
  rightForearm.position.set(0, -0.165, 0);
  rightForearmRig.add(rightForearm);

  const gauntletStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.22, 0.016)), platinumArmorMat);
  gauntletStrip.position.set(-0.056, -0.16, 0.022);
  gauntletStrip.rotation.z = 0.05;
  rightForearmRig.add(gauntletStrip);

  const rightCuff = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.054, 0.0085, 10, 28)), brushedGoldMat);
  rightCuff.position.set(0, -0.305, 0);
  rightCuff.rotation.x = Math.PI / 2;
  rightForearmRig.add(rightCuff);

  // Armored Open-Palm Repulsor Hand + Dual-Layer Parallax Holographic Reticle
  const handGroup = new THREE.Group();
  handGroup.position.set(0, -0.365, 0.01);
  handGroup.rotation.set(0.16, 0.1, 0.05);
  rightForearmRig.add(handGroup);

  handGroup.add(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.088, 0.095, 0.032)), crimsonArmorMat));

  const repulsorBezel = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.025, 0.006, 10, 24)), brushedGoldMat);
  repulsorBezel.position.set(0, -0.008, 0.018);
  handGroup.add(repulsorBezel);

  const repulsorCore = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.021, 20)), energyMat);
  repulsorCore.position.set(0, -0.008, 0.02);
  handGroup.add(repulsorCore);

  const fingerSpecs: Array<{ x: number; y: number; len: number; rotZ: number; rotX: number }> = [
    { x: -0.036, y: -0.068, len: 0.062, rotZ: 0.16, rotX: -0.3 },
    { x: -0.012, y: -0.078, len: 0.074, rotZ: 0.05, rotX: -0.25 },
    { x: 0.013, y: -0.076, len: 0.07, rotZ: -0.05, rotX: -0.25 },
    { x: 0.036, y: -0.064, len: 0.058, rotZ: -0.15, rotX: -0.3 },
  ];
  for (const f of fingerSpecs) {
    const finger = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.0095, f.len, 6, 10)), brushedGoldMat);
    finger.position.set(f.x, f.y, 0.014);
    finger.rotation.set(f.rotX, 0, f.rotZ);
    handGroup.add(finger);
  }
  const thumb = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.011, 0.048, 6, 10)), brushedGoldMat);
  thumb.position.set(-0.056, -0.016, 0.02);
  thumb.rotation.set(-0.22, 0.1, 0.66);
  handGroup.add(thumb);

  const palmHaloGroup = new THREE.Group();
  palmHaloGroup.position.set(0, -0.008, 0.085);
  const reticleTex = trackTex(createReticleTexture());
  const palmHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: reticleTex,
      color: 0x52f7ff,
      transparent: true,
      opacity: 0.66,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const reticlePlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.155, 0.155)), palmHaloMat);
  palmHaloGroup.add(reticlePlane);
  handGroup.add(palmHaloGroup);

  // Left Arm — poised confident stance
  const leftArmRig = new THREE.Group();
  leftArmRig.position.set(0.4, 0.8, 0.0);
  leftArmRig.rotation.set(0.06, -0.08, -0.14);
  bodyPivot.add(leftArmRig);

  const leftUpperArm = new THREE.Mesh(upperArmGeo, crimsonArmorMat);
  leftUpperArm.position.set(0, -0.2, 0);
  leftArmRig.add(leftUpperArm);

  const leftBicepGold = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.073, 0.009, 10, 28)), brushedGoldMat);
  leftBicepGold.position.set(0, -0.14, 0);
  leftBicepGold.rotation.x = Math.PI / 2;
  leftArmRig.add(leftBicepGold);

  const leftElbow = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.068, 18, 16)), gunmetalMat);
  leftElbow.position.set(0, -0.36, 0.01);
  leftArmRig.add(leftElbow);

  const leftForearm = new THREE.Mesh(forearmGeo, crimsonArmorMat);
  leftForearm.position.set(-0.02, -0.5, 0.065);
  leftForearm.rotation.set(-0.28, 0, 0.08);
  leftArmRig.add(leftForearm);

  const leftGauntletStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.22, 0.016)), platinumArmorMat);
  leftGauntletStrip.position.set(0.036, -0.495, 0.084);
  leftGauntletStrip.rotation.set(-0.28, 0, 0.08);
  leftArmRig.add(leftGauntletStrip);

  const leftWristGold = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.054, 0.0085, 10, 28)), brushedGoldMat);
  leftWristGold.position.set(-0.032, -0.635, 0.105);
  leftWristGold.rotation.set(Math.PI / 2 - 0.28, 0, 0.08);
  leftArmRig.add(leftWristGold);

  // ==================== 7. SIGNATURE AUTONOMOUS SENTINEL SHOULDER MICRO-DRONES ====================
  const createMicroDrone = (): THREE.Group => {
    const drone = new THREE.Group();
    const coreShell = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.056, 0)), platinumArmorMat);
    coreShell.scale.set(0.95, 1.35, 0.9);
    drone.add(coreShell);

    const goldRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.072, 0.006, 8, 28)), brushedGoldMat);
    goldRing.rotation.x = Math.PI / 2.4;
    drone.add(goldRing);

    const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.019, 12, 12)), energyMat);
    eye.position.set(0, 0, 0.044);
    drone.add(eye);
    return drone;
  };

  const leftDroneRig = createMicroDrone();
  leftDroneRig.position.set(-0.74, 1.54, 0.06);
  group.add(leftDroneRig);

  const rightDroneRig = createMicroDrone();
  rightDroneRig.position.set(0.74, 1.54, 0.06);
  group.add(rightDroneRig);

  // ==================== 8. FLOATING STARK TELEMETRY IRIS HALO & LIVE 32-BAR AUDIO CROWN ====================
  const backHudOuterTex = trackTex(createStarkBackHudTexture(maxAnisotropy, 'outer'));
  const backHudInnerTex = trackTex(createStarkBackHudTexture(maxAnisotropy, 'inner'));

  const backHudOuter = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.96, 1.96)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: backHudOuterTex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    )
  );
  backHudOuter.position.set(0, 1.24, -0.34);
  group.add(backHudOuter);

  const backHudInner = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.48, 1.48)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: backHudInnerTex,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    )
  );
  backHudInner.position.set(0, 1.24, -0.31);
  group.add(backHudInner);

  // 32-Bar Voice-Reactive 3D Holographic Equalizer Crown Arc behind shoulders
  const barGeo = trackGeo(new THREE.BoxGeometry(0.014, 1.0, 0.008));
  const audioCrownMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x42f4ff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const audioCrownMesh = new THREE.InstancedMesh(barGeo, audioCrownMat, AUDIO_BAR_COUNT);
  audioCrownMesh.frustumCulled = false;
  group.add(audioCrownMesh);

  // ==================== 9. MACHINED LEVITATION PLINTH & ORBITAL ENERGY RINGS ====================
  const waistCapGeo = trackGeo(new THREE.CylinderGeometry(0.206, 0.172, 0.068, 40));
  waistCapGeo.scale(1.12, 1.0, 0.74);
  const waistCap = new THREE.Mesh(waistCapGeo, gunmetalMat);
  waistCap.position.set(0, 0.0, 0);
  bodyPivot.add(waistCap);

  const plinthGoldRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.194, 0.01, 12, 48)), brushedGoldMat);
  plinthGoldRing.scale.set(1.12, 0.74, 1.0);
  plinthGoldRing.rotation.x = Math.PI / 2;
  plinthGoldRing.position.set(0, -0.022, 0);
  bodyPivot.add(plinthGoldRing);

  const waistGlowRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.176, 0.0065, 10, 48)), trimEmissiveMat);
  waistGlowRing.scale.set(1.12, 0.74, 1.0);
  waistGlowRing.rotation.x = Math.PI / 2;
  waistGlowRing.position.set(0, -0.036, 0);
  bodyPivot.add(waistGlowRing);

  const upperOrbitRing = new THREE.Group();
  upperOrbitRing.position.set(0, 1.24, 0);
  upperOrbitRing.rotation.set(Math.PI * 0.45, 0.16, 0.08);
  upperOrbitRing.add(
    new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.92, 0.0085, 10, 64, Math.PI * 0.62)),
      trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x38f2ff,
          transparent: true,
          opacity: 0.56,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    )
  );
  const upperGoldArc = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.92, 0.011, 10, 48, Math.PI * 0.34)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf4c973,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
  );
  upperGoldArc.rotation.z = Math.PI;
  upperOrbitRing.add(upperGoldArc);
  group.add(upperOrbitRing);

  const midOrbitRing = new THREE.Group();
  midOrbitRing.position.set(0, 0.88, 0);
  midOrbitRing.rotation.set(Math.PI * 0.48, -0.2, -0.09);
  midOrbitRing.add(
    new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.08, 0.006, 10, 96)),
      trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    )
  );
  const goldPearl = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.025, 14, 14)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
  );
  goldPearl.position.set(1.08, 0, 0);
  midOrbitRing.add(goldPearl);
  group.add(midOrbitRing);

  const baseBeamRings = new THREE.Group();
  baseBeamRings.position.set(0, 0.28, 0);
  group.add(baseBeamRings);

  const projTex = trackTex(createProjectionDiscTexture(maxAnisotropy));
  const projDisc = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.94, 1.94)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: projTex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    )
  );
  projDisc.rotation.x = -Math.PI / 2;
  baseBeamRings.add(projDisc);

  const coneMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.84, 0.56, 0.78, 36, 1, true)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x16c2f5,
        transparent: true,
        opacity: 0.05,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    )
  );
  coneMesh.position.set(0, 0.39, 0);
  baseBeamRings.add(coneMesh);

  const sparks = new THREE.InstancedMesh(
    trackGeo(new THREE.SphereGeometry(1, 8, 8)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xa6f4ff,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    ),
    SPARK_COUNT
  );
  sparks.frustumCulled = false;
  group.add(sparks);

  return {
    group,
    bodyPivot,
    headRig,
    leftEyeMesh,
    rightEyeMesh,
    voiceBarMesh,
    rightArmRig,
    rightForearmRig,
    leftArmRig,
    leftWingRig,
    rightWingRig,
    leftDroneRig,
    rightDroneRig,
    chestCoreGroup,
    arcTurbineGroup,
    arcHoloRingA,
    arcHoloRingB,
    arcGlowDisc,
    arcPointLight,
    palmHaloGroup,
    backHudOuter,
    backHudInner,
    audioCrownMesh,
    upperOrbitRing,
    midOrbitRing,
    baseBeamRings,
    sparks,
    visorShaderUniforms,
    energyMat,
    eyeGlowMat,
    trimEmissiveMat,
    arcDiscMat,
    palmHaloMat,
    audioCrownMat,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}

export interface Humanoid3DMotionInput {
  status: AssistantStatus;
  audioRms: number;
  voiceActive: boolean;
  privacyMuted: boolean;
  pointerX: number;
  pointerY: number;
}

/**
 * Smooth frame-rate-independent living animation for the Mark-V Valkyrie 3D Iron Man Lady showcase.
 */
export function updateVSmartHumanoid3DMotion(
  rig: VSmartHumanoid3DRig,
  elapsed: number,
  delta: number,
  input: Humanoid3DMotionInput
): void {
  const isListening =
    input.voiceActive && !input.privacyMuted && (input.status === 'listening' || input.status === 'wake_armed');
  const isSpeaking = input.status === 'speaking';
  const isThinking =
    input.status === 'thinking' || input.status === 'executing' || input.status === 'transcribing';

  const voiceLevel =
    isListening || isSpeaking
      ? Math.min(1, input.audioRms * 5.2 + (isSpeaking ? 0.4 + Math.sin(elapsed * 11.5) * 0.2 : 0.18))
      : 0;
  const energyTarget = isSpeaking
    ? Math.max(0.62, voiceLevel)
    : isListening
      ? Math.max(0.46, voiceLevel)
      : isThinking
        ? 0.72
        : 0.2;

  const smoothAlpha = 1 - Math.exp(-delta * 5.2);
  rig.visorShaderUniforms.uTime.value = elapsed;
  rig.visorShaderUniforms.uEnergy.value = THREE.MathUtils.damp(
    rig.visorShaderUniforms.uEnergy.value,
    energyTarget,
    6,
    delta
  );
  const energy = rig.visorShaderUniforms.uEnergy.value;

  // Cohesive dynamic glow shifts while keeping metallic 4-tone armor rich & photorealistic
  if (isThinking) {
    _targetGlow.copy(_warmGoldPulse);
    _targetEye.setHex(0xffe08a);
  } else if (isSpeaking) {
    _targetGlow.copy(_electricBlue);
    _targetEye.copy(_violetShimmer).lerp(_iceCyan, 0.5 + 0.5 * Math.sin(elapsed * 7));
  } else {
    _targetGlow.copy(_iceCyan);
    _targetEye.setHex(0x52f8ff);
  }

  rig.energyMat.emissive.lerp(_targetGlow, smoothAlpha);
  rig.eyeGlowMat.emissive.lerp(_targetEye, smoothAlpha);
  rig.trimEmissiveMat.emissive.lerp(_targetGlow, smoothAlpha);
  rig.arcDiscMat.color.lerp(_targetGlow, smoothAlpha);
  rig.arcPointLight.color.lerp(_targetGlow, smoothAlpha);
  rig.palmHaloMat.color.lerp(_targetGlow, smoothAlpha);
  rig.audioCrownMat.color.lerp(_targetGlow, smoothAlpha);
  rig.visorShaderUniforms.uColor.value.lerp(_targetGlow, smoothAlpha);

  // Weightless hovering + natural breathing sway
  rig.bodyPivot.position.y = 0.39 + Math.sin(elapsed * 1.45) * 0.025;
  const targetBodyYaw = input.pointerX * 0.18 + Math.sin(elapsed * 0.55) * 0.032;
  rig.bodyPivot.rotation.y = THREE.MathUtils.damp(rig.bodyPivot.rotation.y, targetBodyYaw, 4.5, delta);

  // Expressive head tracking + subtle speaking/thinking tilts
  const speakNod = isSpeaking ? Math.sin(elapsed * 6.4) * 0.048 : 0;
  const thinkTilt = isThinking ? Math.sin(elapsed * 2.1) * 0.062 : 0;
  const targetHeadYaw = input.pointerX * 0.36 + (isSpeaking ? Math.sin(elapsed * 2.4) * 0.075 : 0);
  const targetHeadPitch = -input.pointerY * 0.16 + speakNod;
  rig.headRig.rotation.y = THREE.MathUtils.damp(rig.headRig.rotation.y, targetHeadYaw, 6, delta);
  rig.headRig.rotation.x = THREE.MathUtils.damp(rig.headRig.rotation.x, targetHeadPitch, 6, delta);
  rig.headRig.rotation.z = THREE.MathUtils.damp(rig.headRig.rotation.z, thinkTilt, 5, delta);

  // Subtle realistic visor eye blink every ~4.2 seconds
  const blinkCycle = elapsed % 4.2;
  const blinkScaleY =
    blinkCycle > 3.92 && blinkCycle < 4.08
      ? 0.25 + 0.75 * Math.abs((blinkCycle - 4.0) / 0.08)
      : 1.0;
  rig.leftEyeMesh.scale.y = THREE.MathUtils.damp(rig.leftEyeMesh.scale.y, blinkScaleY, 24, delta);
  rig.rightEyeMesh.scale.y = THREE.MathUtils.damp(rig.rightEyeMesh.scale.y, blinkScaleY, 24, delta);

  // Voice-reactive micro-equalizer mouth bar inside helmet breather slit
  const mouthPulse = isSpeaking ? 0.8 + Math.abs(Math.sin(elapsed * 16)) * 1.45 : isListening ? 0.65 + voiceLevel * 0.6 : 0.45;
  rig.voiceBarMesh.scale.set(0.65 + energy * 0.4, mouthPulse, 1);

  // Dynamic Dorsal Wing-Thrusters flare open when speaking or thinking!
  const targetWingFlare = isSpeaking ? 0.26 : isThinking ? 0.34 : isListening ? 0.14 : 0.02;
  rig.leftWingRig.rotation.y = THREE.MathUtils.damp(rig.leftWingRig.rotation.y, -targetWingFlare, 4.5, delta);
  rig.rightWingRig.rotation.y = THREE.MathUtils.damp(rig.rightWingRig.rotation.y, targetWingFlare, 4.5, delta);

  // Articulated right arm & palm repulsor gesture
  const gestureWave = isSpeaking
    ? Math.sin(elapsed * 4.4) * 0.085
    : isListening
      ? Math.sin(elapsed * 2.6) * 0.045
      : Math.sin(elapsed * 1.35) * 0.022;
  rig.rightArmRig.rotation.x = 0.32 + gestureWave;
  rig.rightForearmRig.rotation.x = -1.38 - gestureWave * 0.85;
  rig.leftArmRig.rotation.z = -0.14 - Math.sin(elapsed * 1.45) * 0.024;

  // Autonomous floating shoulder sentinel micro-drones bob & track gaze softly
  rig.leftDroneRig.position.y = 1.54 + Math.sin(elapsed * 2.1 + 0.6) * 0.055;
  rig.rightDroneRig.position.y = 1.54 + Math.sin(elapsed * 2.1 + 2.4) * 0.055;
  rig.leftDroneRig.rotation.y = THREE.MathUtils.damp(
    rig.leftDroneRig.rotation.y,
    input.pointerX * 0.55 + Math.sin(elapsed * 0.9) * 0.18,
    5,
    delta
  );
  rig.rightDroneRig.rotation.y = THREE.MathUtils.damp(
    rig.rightDroneRig.rotation.y,
    input.pointerX * 0.55 - Math.sin(elapsed * 0.9) * 0.18,
    5,
    delta
  );
  if (isThinking) {
    rig.leftDroneRig.rotation.z += delta * 2.2;
    rig.rightDroneRig.rotation.z -= delta * 2.2;
  } else {
    rig.leftDroneRig.rotation.z = THREE.MathUtils.damp(rig.leftDroneRig.rotation.z, 0, 5, delta);
    rig.rightDroneRig.rotation.z = THREE.MathUtils.damp(rig.rightDroneRig.rotation.z, 0, 5, delta);
  }

  // Arc Reactor turbine spin, 3D parallax projection iris rings & dynamic chin bounce light
  const pulseWave = Math.sin(elapsed * 3.1) * 0.04;
  rig.arcTurbineGroup.rotation.z -= delta * (0.5 + energy * 2.5);
  rig.arcHoloRingA.rotation.z += delta * (0.9 + energy * 1.8);
  rig.arcHoloRingB.rotation.z -= delta * (1.25 + energy * 2.2);
  rig.arcGlowDisc.scale.setScalar(0.95 + energy * 0.3 + pulseWave);
  rig.arcDiscMat.opacity = 0.44 + energy * 0.46;
  rig.energyMat.emissiveIntensity = 2.6 + energy * 2.2;
  rig.eyeGlowMat.emissiveIntensity = 2.9 + energy * 2.1;
  rig.trimEmissiveMat.emissiveIntensity = 1.65 + energy * 1.5;
  rig.arcPointLight.intensity = 1.7 + energy * 2.2;

  // Palm Repulsor parallax reticle
  rig.palmHaloGroup.rotation.z = elapsed * (1.1 + energy * 2.4);
  rig.palmHaloGroup.scale.setScalar(0.88 + energy * 0.42 + Math.sin(elapsed * 4) * 0.05);
  rig.palmHaloMat.opacity = 0.32 + energy * 0.56;

  // Counter-rotating floating vertical Stark iris telemetry halo behind head
  rig.backHudOuter.rotation.z += delta * (0.08 + energy * 0.22);
  rig.backHudInner.rotation.z -= delta * (0.14 + energy * 0.34);

  // Live 32-Bar Voice-Reactive 3D Holographic Audio Crown Arc behind shoulders
  const crownRadius = 0.94;
  for (let i = 0; i < AUDIO_BAR_COUNT; i++) {
    const t = i / (AUDIO_BAR_COUNT - 1);
    const angle = Math.PI * 0.14 + t * Math.PI * 0.72; // Graceful upper rainbow arch behind bust
    const wave =
      0.5 +
      0.5 * Math.sin(elapsed * (3.8 + energy * 6.5) + i * 0.52) *
        Math.sin(t * Math.PI); // Taper gracefully near ends
    const height = 0.025 + wave * (0.055 + energy * 0.19);
    const bx = Math.cos(angle) * crownRadius;
    const by = 1.24 + Math.sin(angle) * crownRadius * 0.92;
    _dummy.position.set(bx, by, -0.32);
    _dummy.rotation.set(0, 0, angle - Math.PI / 2);
    _dummy.scale.set(1, height, 1);
    _dummy.updateMatrix();
    rig.audioCrownMesh.setMatrixAt(i, _dummy.matrix);
  }
  rig.audioCrownMesh.instanceMatrix.needsUpdate = true;
  rig.audioCrownMat.opacity = 0.38 + energy * 0.48;

  // Sweeping outer rings & pedestal disc
  const spinSpeed = 1 + energy * 1.35;
  rig.upperOrbitRing.rotation.z += delta * 0.42 * spinSpeed;
  rig.midOrbitRing.rotation.z -= delta * 0.34 * spinSpeed;
  rig.baseBeamRings.rotation.y += delta * 0.2 * spinSpeed;

  // Rising ambient energy sparks
  for (let i = 0; i < SPARK_COUNT; i++) {
    const s = SPARK_SEEDS[i];
    const progress = (s.yPhase + elapsed * s.speed * 0.32) % 1;
    const angle = s.angle + elapsed * s.speed * 0.52;
    const r = s.radius * (0.94 + Math.sin(elapsed + i) * 0.06);
    const y = 0.28 + progress * 1.82;
    const fade = Math.sin(progress * Math.PI);
    _dummy.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.setScalar(s.size * (0.35 + fade * (0.85 + energy * 0.5)));
    _dummy.updateMatrix();
    rig.sparks.setMatrixAt(i, _dummy.matrix);
  }
  rig.sparks.instanceMatrix.needsUpdate = true;
}
