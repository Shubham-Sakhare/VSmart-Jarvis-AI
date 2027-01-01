import * as THREE from 'three';
import type { AssistantStatus } from '../../shared/types.ts';
import { UI_THEME_HEX, type VsmartUiTheme } from './uiTheme.ts';
import { buildHoloWaveRibbon, type HoloWaveRibbonRig } from './holoWaveRibbon.ts';
import { buildElectricArcField, type ElectricArcFieldRig } from './electricHoloArcs.ts';

export interface CustomGlbSciFiFieldRig {
  group: THREE.Group;
  dispose: () => void;
}

const SPARK_COUNT = 56;
const TICK_COUNT = 48;
const HELIX_SEGS = 128;
const LOGO_ORBIT_RADIUS = 1.36;

const _dummy = new THREE.Object3D();
const _targetPrimary = new THREE.Color();
const _targetSecondary = new THREE.Color();
const _targetAccent = new THREE.Color();
const _targetSpark = new THREE.Color();
const _colWhite = new THREE.Color(0xffffff);
const _colGold = new THREE.Color(0xffd046);
const _colMagenta = new THREE.Color(0xff2ee6);
const _colAqua = new THREE.Color(0x00ffa6);
const _elecMixA = new THREE.Color();
const _elecMixB = new THREE.Color();
const _elecMixC = new THREE.Color();
const _tmpWorldPos = new THREE.Vector3();
const _parentWorldQuat = new THREE.Quaternion();

const SPARK_SEEDS = Array.from({ length: SPARK_COUNT }, (_, i) => ({
  angle: (i / SPARK_COUNT) * Math.PI * 2 + (i % 3) * 0.21,
  radius: 1.08 + ((i * 37) % 100) / 140,
  speed: 0.2 + ((i * 19) % 100) / 300,
  phase: (i * 0.71) % (Math.PI * 2),
  size: 0.01 + (i % 4) * 0.0042,
}));

function createRadialGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2 - 4);
    g.addColorStop(0, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.24, 'rgba(255,255,255,0.48)');
    g.addColorStop(0.58, 'rgba(255,255,255,0.14)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a razor-sharp 1024x1024 monochrome Stark-Tech telemetry iris ring texture.
 * Driven dynamically by material.color so it shifts seamlessly with the active UI theme.
 */
function createTelemetryIrisTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.translate(c, c);

    // Outer calibrated compass hairline
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 474, 0, Math.PI * 2);
    ctx.stroke();

    // Precision degree ticks (every 2.5 degrees)
    for (let deg = 0; deg < 360; deg += 2.5) {
      const rad = (deg * Math.PI) / 180;
      const major = deg % 30 === 0;
      const medium = deg % 10 === 0;
      const rIn = major ? 426 : medium ? 444 : 458;
      const rOut = 472;
      ctx.strokeStyle = major
        ? 'rgba(255,255,255,0.95)'
        : medium
          ? 'rgba(255,255,255,0.62)'
          : 'rgba(255,255,255,0.32)';
      ctx.lineWidth = major ? 3.6 : 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(rad) * rIn, Math.sin(rad) * rIn);
      ctx.lineTo(Math.cos(rad) * rOut, Math.sin(rad) * rOut);
      ctx.stroke();
    }

    // Segmented bold telemetry arc brackets + micro-data blocks
    const arcs: Array<[number, number, number, number, number]> = [
      [0.08, 0.88, 405, 9, 0.92],
      [1.22, 2.15, 405, 5, 0.58],
      [2.52, 3.45, 405, 9, 0.92],
      [3.88, 4.92, 405, 5, 0.58],
      [5.35, 6.02, 405, 9, 0.85],
      [0.32, 1.58, 370, 3.5, 0.5],
      [2.18, 3.62, 370, 3.5, 0.5],
      [4.28, 5.75, 370, 3.5, 0.5],
    ];
    for (const [start, end, r, width, alpha] of arcs) {
      ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r, start, end);
      ctx.stroke();
    }

    // Four precision cardinal reticle nodes
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const x = Math.cos(a) * 388;
      const y = Math.sin(a) * 388;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillRect(-5, -14, 10, 28);
      ctx.restore();
    }

    // Inner dashed targeting ring
    ctx.setLineDash([10, 14, 3, 14]);
    ctx.strokeStyle = 'rgba(255,255,255,0.48)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 338, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso || 4);
  return tex;
}

/**
 * Loads the official VSmart AI logo (/assets/aistudio/favicon_b8874ef5.png) onto a PURELY
 * TRANSPARENT 512x512 CanvasTexture with ZERO black/dark circle backing and smart chroma
 * edge keying so only the vibrant luminous logo floats inside the orbiting hologram ring.
 */
function createTransparentOrbitLogoTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const drawFallback = () => {
    if (!ctx) return;
    ctx.clearRect(0, 0, size, size);
    const g = ctx.createLinearGradient(120, 120, 390, 390);
    g.addColorStop(0, '#00f2ff');
    g.addColorStop(1, '#a855f7');
    ctx.fillStyle = g;
    ctx.font = 'bold 260px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('V', size / 2, size / 2 + 12);
  };

  drawFallback();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(8, maxAniso || 4);

  if (typeof Image !== 'undefined' && ctx) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.clearRect(0, 0, size, size);
      const pad = 28;
      ctx.drawImage(img, pad, pad, size - pad * 2, size - pad * 2);

      // Strip any residual near-black or near-white neutral backdrop pixels while preserving full logo colors
      try {
        const imageData = ctx.getImageData(0, 0, size, size);
        const data = imageData.data;
        const half = size * 0.5;
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const idx = (y * size + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if (a === 0) continue;

            const distNorm = Math.hypot(x - half, y - half) / half;
            if (distNorm > 0.96) {
              data[idx + 3] = 0;
              continue;
            }

            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            const sat = maxC - minC;
            const luma = (r + g + b) / 3;

            // Remove neutral dark/black background pixels softly
            if (luma < 26 && sat < 24) {
              const lumaFactor = Math.min(1, Math.max(0, (26 - luma) / 20));
              const satFactor = Math.min(1, Math.max(0, (24 - sat) / 18));
              data[idx + 3] = Math.round(a * (1 - lumaFactor * satFactor));
            } else if (luma > 224 && sat < 34) {
              // Remove neutral solid white background pixels softly
              const lumaFactor = Math.min(1, Math.max(0, (luma - 224) / 24));
              const satFactor = Math.min(1, Math.max(0, (34 - sat) / 22));
              data[idx + 3] = Math.round(a * (1 - lumaFactor * satFactor));
            } else {
              // Crisp holographic vibrance boost on kept emblem pixels
              data[idx] = Math.min(255, Math.round(r * 1.1));
              data[idx + 1] = Math.min(255, Math.round(g * 1.1));
              data[idx + 2] = Math.min(255, Math.round(b * 1.12));
            }
          }
        }
        ctx.putImageData(imageData, 0, 0);
      } catch {
        // Canvas pixel access restricted — still renders clean RGBA image with no added dark circle
      }
      tex.needsUpdate = true;
    };
    img.src = '/assets/aistudio/favicon_b8874ef5.png';
  }

  return tex;
}

const HOLO_SCAN_VERTEX = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const HOLO_SCAN_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uEnergy;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndv = abs(dot(normalize(vNormalW), viewDir));
    // Restrict glow strictly to grazing Fresnel silhouette so center .GLB stays crystal-clear
    float fresnel = pow(1.0 - ndv, 3.1);

    // Sweeping sci-fi vertical scanner wave + crisp micro latitude/longitude grid
    float scanBand = smoothstep(0.92, 1.0, sin(vWorldPos.y * 5.2 - uTime * 2.2) * 0.5 + 0.5);
    float latLine = smoothstep(0.94, 1.0, abs(sin(vUv.y * 38.0 * 3.14159)));
    float lonLine = smoothstep(0.96, 1.0, abs(sin(vUv.x * 24.0 * 3.14159)));
    float grid = max(latLine, lonLine) * 0.35;

    float alpha = fresnel * (0.28 + scanBand * 0.55 + grid * 0.55) * (0.72 + uEnergy * 0.45);
    vec3 col = mix(uColorPrimary, uColorSecondary, vUv.y * 0.6 + scanBand * 0.4);
    gl_FragColor = vec4(col * (1.25 + scanBand * 0.55), alpha);
  }
`;

interface InternalRefs {
  gyroOuter: THREE.Group;
  gyroInner: THREE.Group;
  telemetryPlaneOuter: THREE.Mesh;
  telemetryPlaneInner: THREE.Mesh;
  tickRing: THREE.InstancedMesh;
  waveRibbonA: HoloWaveRibbonRig;
  waveRibbonB: HoloWaveRibbonRig;
  waveRibbonC: HoloWaveRibbonRig;
  electricArcs: ElectricArcFieldRig;
  helixA: THREE.Line;
  helixB: THREE.Line;
  helixPosA: Float32Array;
  helixPosB: Float32Array;
  scanUniforms: {
    uTime: { value: number };
    uEnergy: { value: number };
    uColorPrimary: { value: THREE.Color };
    uColorSecondary: { value: THREE.Color };
  };
  logoOrbitTrack: THREE.Group;
  logoCarrier: THREE.Group;
  logoMedallion: THREE.Group;
  logoBezelA: THREE.Mesh;
  logoBezelB: THREE.Mesh;
  logoAuraSprite: THREE.Sprite;
  microOrbiterPivot: THREE.Group;
  sparks: THREE.InstancedMesh;
  glossyPrimaryMat: THREE.MeshPhysicalMaterial;
  glossySecondaryMat: THREE.MeshPhysicalMaterial;
  accentLineMat: THREE.MeshBasicMaterial;
  telemetryMatOuter: THREE.MeshBasicMaterial;
  telemetryMatInner: THREE.MeshBasicMaterial;
  tickMat: THREE.MeshBasicMaterial;
  helixMatA: THREE.LineBasicMaterial;
  helixMatB: THREE.LineBasicMaterial;
  trailMat: THREE.MeshBasicMaterial;
  logoAuraMat: THREE.SpriteMaterial;
  sparkMat: THREE.MeshBasicMaterial;
  appliedTheme: VsmartUiTheme | null;
  smoothEnergy: number;
}

const _rigRefs = new WeakMap<CustomGlbSciFiFieldRig, InternalRefs>();

export function buildCustomGlbSciFiField(maxAniso: number): CustomGlbSciFiFieldRig {
  const group = new THREE.Group();
  group.name = 'CustomGlbSciFiField';
  group.position.set(0, 1.08, 0);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    texs.push(t);
    return t;
  };

  const glowTex = trackTex(createRadialGlowTexture());
  const telemetryTex = trackTex(createTelemetryIrisTexture(maxAniso));
  const logoTex = trackTex(createTransparentOrbitLogoTexture(maxAniso));

  // Glossy metallic-neon PBR materials for authentic Stark-Tech shine
  const glossyPrimaryMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x00f2ff,
      emissive: 0x00f2ff,
      emissiveIntensity: 1.55,
      metalness: 0.78,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.9,
      envMapIntensity: 1.6,
    })
  );
  const glossySecondaryMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x818cf8,
      emissive: 0x818cf8,
      emissiveIntensity: 1.4,
      metalness: 0.74,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.84,
      envMapIntensity: 1.5,
    })
  );

  const accentLineMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  // 1. Subtle GLSL Holographic Fresnel Scan-Grid Energy Shell (zero center occlusion)
  const scanUniforms = {
    uTime: { value: 0 },
    uEnergy: { value: 0.2 },
    uColorPrimary: { value: new THREE.Color(0x00f2ff) },
    uColorSecondary: { value: new THREE.Color(0x818cf8) },
  };
  const scanShellMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: scanUniforms,
      vertexShader: HOLO_SCAN_VERTEX,
      fragmentShader: HOLO_SCAN_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    })
  );
  const scanShell = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.48, 42, 32)), scanShellMat);
  group.add(scanShell);

  // 2. Outer Glossy Gyro Ring Frame + Engineered Glow End-Cap Beads
  const gyroOuter = new THREE.Group();
  const capGeo = trackGeo(new THREE.SphereGeometry(0.028, 12, 10));
  const arcLenOuter = Math.PI * 0.66;
  for (let i = 0; i < 2; i++) {
    const startAngle = i * Math.PI;
    const arc = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.4, 0.015, 14, 96, arcLenOuter)),
      glossyPrimaryMat
    );
    arc.rotation.z = startAngle;
    gyroOuter.add(arc);

    // Glowing machined end-caps at both tips of each arc bracket
    for (const tipAngle of [startAngle, startAngle + arcLenOuter]) {
      const cap = new THREE.Mesh(capGeo, glossySecondaryMat);
      cap.position.set(Math.cos(tipAngle) * 1.4, Math.sin(tipAngle) * 1.4, 0);
      gyroOuter.add(cap);
    }
  }
  const fineOuterRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.48, 0.005, 8, 128)),
    accentLineMat
  );
  gyroOuter.add(fineOuterRing);
  group.add(gyroOuter);

  // 3. Inner Counter-Rotating Tri-Bracket Glossy Tech Arcs with Glowing Tips
  const gyroInner = new THREE.Group();
  const innerSegLen = Math.PI * 0.42;
  const innerCapGeo = trackGeo(new THREE.OctahedronGeometry(0.024, 0));
  for (let i = 0; i < 3; i++) {
    const baseAngle = (i * Math.PI * 2) / 3;
    const seg = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.19, 0.012, 12, 72, innerSegLen)),
      i === 1 ? glossyPrimaryMat : glossySecondaryMat
    );
    seg.rotation.z = baseAngle;
    gyroInner.add(seg);

    const tip = new THREE.Mesh(innerCapGeo, i === 1 ? glossySecondaryMat : glossyPrimaryMat);
    tip.position.set(
      Math.cos(baseAngle + innerSegLen) * 1.19,
      Math.sin(baseAngle + innerSegLen) * 1.19,
      0
    );
    gyroInner.add(tip);
  }
  gyroInner.rotation.set(0.55, 0.25, 0);
  group.add(gyroInner);

  // 4. Dual Counter-Rotating Crisp 1024x1024 Stark Telemetry Iris Dials
  const telemetryMatOuter = trackMat(
    new THREE.MeshBasicMaterial({
      map: telemetryTex,
      color: 0x00f2ff,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const telemetryPlaneOuter = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(3.12, 3.12)),
    telemetryMatOuter
  );
  telemetryPlaneOuter.rotation.x = Math.PI * 0.39;
  group.add(telemetryPlaneOuter);

  const telemetryMatInner = trackMat(
    new THREE.MeshBasicMaterial({
      map: telemetryTex,
      color: 0x818cf8,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const telemetryPlaneInner = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.38, 2.38)),
    telemetryMatInner
  );
  telemetryPlaneInner.rotation.set(-Math.PI * 0.36, 0.22, 0);
  group.add(telemetryPlaneInner);

  // 5. 48 Radial Telemetry Tick Dashes orbiting the equator
  const tickGeo = trackGeo(new THREE.BoxGeometry(0.058, 0.01, 0.01));
  const tickMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f2ff,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const tickRing = new THREE.InstancedMesh(tickGeo, tickMat, TICK_COUNT);
  tickRing.frustumCulled = false;
  for (let i = 0; i < TICK_COUNT; i++) {
    const a = (i / TICK_COUNT) * Math.PI * 2;
    const r = 1.28;
    _dummy.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    _dummy.rotation.set(0, -a, 0);
    _dummy.scale.set(i % 4 === 0 ? 1.85 : i % 2 === 0 ? 1.15 : 0.78, 1, 1);
    _dummy.updateMatrix();
    tickRing.setMatrixAt(i, _dummy.matrix);
  }
  tickRing.instanceMatrix.needsUpdate = true;
  group.add(tickRing);

  // 6. Triple-Layer Volumetric GLSL Glowing Harmonic Wave Ribbons (hot-white core + plasma surges)
  const waveRibbonA = buildHoloWaveRibbon({
    radius: 1.25,
    halfWidth: 0.048,
    segments: 128,
    primaryColor: 0x00f2ff,
    secondaryColor: 0x818cf8,
    baseOpacity: 0.92,
    pulseCount: 3,
  });
  group.add(waveRibbonA.mesh);

  const waveRibbonB = buildHoloWaveRibbon({
    radius: 1.36,
    halfWidth: 0.04,
    segments: 128,
    primaryColor: 0x818cf8,
    secondaryColor: 0x00f2ff,
    baseOpacity: 0.78,
    pulseCount: 4,
  });
  waveRibbonB.mesh.rotation.z = 0.28;
  group.add(waveRibbonB.mesh);

  const waveRibbonC = buildHoloWaveRibbon({
    radius: 1.44,
    halfWidth: 0.028,
    segments: 128,
    primaryColor: 0x38bdf8,
    secondaryColor: 0xa855f7,
    baseOpacity: 0.62,
    pulseCount: 5,
  });
  waveRibbonC.mesh.rotation.x = 0.42;
  waveRibbonC.mesh.rotation.z = -0.22;
  group.add(waveRibbonC.mesh);

  // 6b. Multi-color crackling electric plasma arcs wrapping the orbiting field
  const electricArcs = buildElectricArcField({
    baseRadius: 1.32,
    arcCount: 6,
    pointsPerArc: 22,
    jitterAmp: 0.09,
  });
  group.add(electricArcs.group);

  // 7. Quantum Double-Helix Energy Filaments spiraling around the floating .GLB
  const helixPosA = new Float32Array(HELIX_SEGS * 3);
  const helixGeoA = trackGeo(new THREE.BufferGeometry());
  helixGeoA.setAttribute('position', new THREE.BufferAttribute(helixPosA, 3));
  const helixMatA = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x00f2ff,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const helixA = new THREE.Line(helixGeoA, helixMatA);
  group.add(helixA);

  const helixPosB = new Float32Array(HELIX_SEGS * 3);
  const helixGeoB = trackGeo(new THREE.BufferGeometry());
  helixGeoB.setAttribute('position', new THREE.BufferAttribute(helixPosB, 3));
  const helixMatB = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x818cf8,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const helixB = new THREE.Line(helixGeoB, helixMatB);
  group.add(helixB);

  // 8. Dedicated Angled Orbital Circle carrying our **PURE TRANSPARENT VSmart AI Logo** around the .GLB!
  const logoOrbitTrack = new THREE.Group();
  logoOrbitTrack.name = 'VSmartLogoOrbitTrack';
  logoOrbitTrack.rotation.set(0.3, 0.0, -0.2);
  group.add(logoOrbitTrack);

  const orbitRail = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(LOGO_ORBIT_RADIUS, 0.0065, 10, 128)),
    accentLineMat
  );
  orbitRail.rotation.x = Math.PI / 2;
  logoOrbitTrack.add(orbitRail);

  const logoCarrier = new THREE.Group();
  logoOrbitTrack.add(logoCarrier);

  const trailMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f2ff,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const logoCometTrail = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(LOGO_ORBIT_RADIUS, 0.017, 10, 56, 0.82)),
    trailMat
  );
  logoCometTrail.rotation.x = Math.PI / 2;
  logoCometTrail.rotation.z = 0.04;
  logoCarrier.add(logoCometTrail);

  const oppTrail = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(LOGO_ORBIT_RADIUS, 0.011, 8, 40, 0.44)),
    glossySecondaryMat
  );
  oppTrail.rotation.x = Math.PI / 2;
  oppTrail.rotation.z = Math.PI + 0.04;
  logoCarrier.add(oppTrail);

  // PURE TRANSPARENT Orbiting VSmart AI Logo Crest (ZERO black/dark background circle!)
  const logoMedallion = new THREE.Group();
  logoMedallion.position.set(LOGO_ORBIT_RADIUS, 0, 0);
  logoCarrier.add(logoMedallion);

  const logoAuraMat = trackMat(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x00f2ff,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const logoAuraSprite = new THREE.Sprite(logoAuraMat);
  logoAuraSprite.scale.set(0.64, 0.64, 1);
  logoMedallion.add(logoAuraSprite);

  const logoDiscMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: logoTex,
      transparent: true,
      alphaTest: 0.02,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const logoPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.4, 0.4)), logoDiscMat);
  logoPlane.renderOrder = 12;
  logoMedallion.add(logoPlane);

  // Delicate holographic spinning rings framing the transparent emblem (no solid backing)
  const logoBezelA = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.228, 0.0085, 10, 48, Math.PI * 1.35)),
    glossyPrimaryMat
  );
  logoBezelA.renderOrder = 11;
  logoMedallion.add(logoBezelA);

  const logoBezelB = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.26, 0.005, 8, 48, Math.PI * 1.15)),
    glossySecondaryMat
  );
  logoBezelB.rotation.z = Math.PI;
  logoBezelB.renderOrder = 11;
  logoMedallion.add(logoBezelB);

  // 9. Twin Orbiting Plasma Micro-Nodes sweeping across a counter-angled plane
  const microOrbiterPivot = new THREE.Group();
  microOrbiterPivot.rotation.set(-0.42, 0, 0.36);
  group.add(microOrbiterPivot);

  const nodeGeo = trackGeo(new THREE.SphereGeometry(0.036, 16, 14));
  const nodeHaloGeo = trackGeo(new THREE.TorusGeometry(0.074, 0.0065, 8, 28));
  const nodeTrailGeo = trackGeo(new THREE.TorusGeometry(1.23, 0.01, 8, 32, 0.56));
  for (let i = 0; i < 2; i++) {
    const sign = i === 0 ? 1 : -1;
    const matA = i === 0 ? glossyPrimaryMat : glossySecondaryMat;
    const matB = i === 0 ? glossySecondaryMat : glossyPrimaryMat;
    const node = new THREE.Mesh(nodeGeo, matA);
    node.position.set(sign * 1.23, 0, 0);
    const halo = new THREE.Mesh(nodeHaloGeo, matB);
    halo.position.set(sign * 1.23, 0, 0);
    halo.rotation.x = Math.PI / 2;
    const trail = new THREE.Mesh(nodeTrailGeo, matA);
    trail.rotation.z = i === 0 ? -0.56 : Math.PI - 0.56;
    microOrbiterPivot.add(node, halo, trail);
  }

  // 10. 56 Glossy Diamond Energy Sparks orbiting around the .GLB in 3D space
  const sparkGeo = trackGeo(new THREE.OctahedronGeometry(1, 0));
  const sparkMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const sparks = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_COUNT);
  sparks.frustumCulled = false;
  group.add(sparks);

  const dispose = () => {
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
    waveRibbonA.dispose();
    waveRibbonB.dispose();
    waveRibbonC.dispose();
    electricArcs.dispose();
  };

  const rig: CustomGlbSciFiFieldRig = { group, dispose };
  _rigRefs.set(rig, {
    gyroOuter,
    gyroInner,
    telemetryPlaneOuter,
    telemetryPlaneInner,
    tickRing,
    waveRibbonA,
    waveRibbonB,
    waveRibbonC,
    electricArcs,
    helixA,
    helixB,
    helixPosA,
    helixPosB,
    scanUniforms,
    logoOrbitTrack,
    logoCarrier,
    logoMedallion,
    logoBezelA,
    logoBezelB,
    logoAuraSprite,
    microOrbiterPivot,
    sparks,
    glossyPrimaryMat,
    glossySecondaryMat,
    accentLineMat,
    telemetryMatOuter,
    telemetryMatInner,
    tickMat,
    helixMatA,
    helixMatB,
    trailMat,
    logoAuraMat,
    sparkMat,
    appliedTheme: null,
    smoothEnergy: 0.08,
  });

  return rig;
}

export function updateCustomGlbSciFiField(
  rig: CustomGlbSciFiFieldRig,
  camera: THREE.Camera,
  elapsed: number,
  delta: number,
  offsetX: number,
  floatY: number,
  state: {
    status: AssistantStatus;
    audioRms: number;
    voiceActive: boolean;
    privacyMuted: boolean;
    uiTheme: VsmartUiTheme;
    calmMode?: boolean;
  }
): void {
  const r = _rigRefs.get(rig);
  if (!r) return;

  const calm = Boolean(state.calmMode);
  const isListening =
    state.voiceActive && !state.privacyMuted && (state.status === 'listening' || state.status === 'wake_armed');
  const isSpeaking = state.status === 'speaking';
  const isThinking =
    state.status === 'thinking' || state.status === 'executing' || state.status === 'transcribing';
  const isActive = isListening || isSpeaking || isThinking;

  const rawTargetEnergy = isListening
    ? Math.min(1, 0.56 + state.audioRms * 14.0)
    : isSpeaking
      ? 0.78 + Math.abs(Math.sin(elapsed * 9.6)) * 0.22
      : isThinking
        ? 0.88
        : 0.08;
  const targetEnergy = calm ? Math.min(0.28, rawTargetEnergy * 0.32) : rawTargetEnergy;

  r.smoothEnergy = THREE.MathUtils.damp(r.smoothEnergy, targetEnergy, isActive ? 9.5 : 4.2, delta);
  const energy = r.smoothEnergy;
  const arcIntensity = calm
    ? 0.05
    : isActive
      ? THREE.MathUtils.clamp(0.62 + energy * 0.45, 0.62, 1.0)
      : 0.14;

  // Theme palette drives every holographic element seamlessly (calm drift on idle, vivid electric cycling when active)
  const palette = UI_THEME_HEX[state.uiTheme] ?? UI_THEME_HEX.cyber_cyan;
  _targetPrimary.setHex(palette.primary);
  _targetSecondary.setHex(isThinking ? _colGold.getHex() : palette.secondary);
  _targetAccent.setHex(palette.accent);
  _targetSpark.setHex(palette.spark);

  const hueShift = (elapsed * (calm ? 0.012 : isActive ? 0.11 : 0.025)) % 1;
  _elecMixA.setHSL(hueShift, 1.0, 0.58);
  _elecMixB.setHSL((hueShift + 0.34) % 1, 1.0, 0.6);
  _elecMixC.setHSL((hueShift + 0.66) % 1, 1.0, 0.58);
  const elecBlend = calm ? 0.06 : isActive ? 0.44 : 0.16;
  _targetPrimary.lerp(_elecMixA, elecBlend * 0.8);
  _targetSecondary.lerp(_elecMixB, elecBlend);
  _targetAccent.lerp(_elecMixC, elecBlend * 0.85);

  const cAlpha = 1 - Math.exp(-5.5 * Math.min(delta, 0.1));
  r.glossyPrimaryMat.color.lerp(_targetPrimary, cAlpha);
  r.glossyPrimaryMat.emissive.lerp(_targetPrimary, cAlpha);
  r.glossyPrimaryMat.emissiveIntensity = 1.0 + energy * 0.95;

  r.glossySecondaryMat.color.lerp(_targetAccent, cAlpha);
  r.glossySecondaryMat.emissive.lerp(_targetAccent, cAlpha);
  r.glossySecondaryMat.emissiveIntensity = 0.92 + energy * 0.85;

  r.accentLineMat.color.lerp(_targetSecondary, cAlpha);
  r.telemetryMatOuter.color.lerp(_targetPrimary, cAlpha);
  r.telemetryMatOuter.opacity = calm ? 0.24 : 0.3 + energy * 0.32;
  r.telemetryMatInner.color.lerp(_targetAccent, cAlpha);
  r.telemetryMatInner.opacity = calm ? 0.16 : 0.18 + energy * 0.22;
  r.tickMat.color.lerp(_targetPrimary, cAlpha);
  r.waveRibbonA.setColors(_targetPrimary, _targetAccent, cAlpha, _colAqua);
  r.waveRibbonB.setColors(_targetAccent, _targetSpark, cAlpha, _colGold);
  r.waveRibbonC.setColors(_targetSecondary, _targetPrimary, cAlpha, _colMagenta);
  r.electricArcs.setPalette(_targetPrimary, _colMagenta, _colAqua, cAlpha);
  r.helixMatA.color.lerp(_targetPrimary, cAlpha);
  r.helixMatB.color.lerp(_targetSpark, cAlpha);
  r.trailMat.color.lerp(_targetPrimary, cAlpha);
  r.logoAuraMat.color.lerp(_targetPrimary, cAlpha);

  r.scanUniforms.uTime.value = elapsed;
  r.scanUniforms.uEnergy.value = energy;
  r.scanUniforms.uColorPrimary.value.lerp(_targetPrimary, cAlpha);
  r.scanUniforms.uColorSecondary.value.lerp(_targetAccent, cAlpha);

  if (r.appliedTheme !== state.uiTheme) {
    r.appliedTheme = state.uiTheme;
    for (let i = 0; i < SPARK_COUNT; i++) {
      r.sparks.setColorAt(
        i,
        i % 4 === 0 ? _colWhite : i % 3 === 0 ? _targetAccent : i % 2 === 0 ? _targetPrimary : _targetSpark
      );
    }
    if (r.sparks.instanceColor) r.sparks.instanceColor.needsUpdate = true;
  }

  rig.group.position.set(offsetX, floatY, 0);

  const speedMult = calm
    ? isActive
      ? 0.65
      : 0.24
    : isThinking
      ? 2.35
      : isSpeaking
        ? 1.85
        : isListening
          ? 1.5
          : 0.42;

  // Glossy gyro rings & dual counter-rotating telemetry iris dials
  r.gyroOuter.rotation.z += delta * 0.48 * speedMult;
  r.gyroOuter.rotation.x = 0.52 + Math.sin(elapsed * (calm ? 0.26 : 0.52)) * (isActive && !calm ? 0.28 : 0.14);
  r.gyroOuter.rotation.y = Math.cos(elapsed * (calm ? 0.2 : 0.4)) * (isActive && !calm ? 0.24 : 0.12);

  r.gyroInner.rotation.z -= delta * 0.64 * speedMult;
  r.gyroInner.rotation.y += delta * 0.3 * speedMult;
  r.gyroInner.rotation.x = -0.32 + Math.sin(elapsed * (calm ? 0.28 : 0.6) + 1.2) * (isActive && !calm ? 0.28 : 0.13);

  r.telemetryPlaneOuter.rotation.z -= delta * 0.26 * speedMult;
  r.telemetryPlaneOuter.rotation.x = Math.PI * 0.39 + Math.sin(elapsed * 0.44) * (isActive && !calm ? 0.1 : 0.04);

  r.telemetryPlaneInner.rotation.z += delta * 0.36 * speedMult;
  r.telemetryPlaneInner.rotation.x = -Math.PI * 0.36 + Math.cos(elapsed * 0.48) * (isActive && !calm ? 0.1 : 0.04);

  r.tickRing.rotation.y += delta * 0.34 * speedMult;
  r.tickRing.rotation.x = Math.sin(elapsed * 0.46) * (isActive && !calm ? 0.16 : 0.07);

  // Triple-layer volumetric GLSL electric wave ribbons: serene on idle, electrifying on speaking/listening
  const waveAmpA = calm ? 0.012 : isListening ? 0.078 + energy * 0.145 : isSpeaking ? 0.142 : isThinking ? 0.102 : 0.018;
  const waveAmpB = calm ? 0.01 : isListening ? 0.066 + energy * 0.128 : isSpeaking ? 0.124 : isThinking ? 0.088 : 0.015;
  const waveAmpC = calm ? 0.008 : isListening ? 0.056 + energy * 0.114 : isSpeaking ? 0.108 : isThinking ? 0.078 : 0.012;
  const waveSpeed = calm ? 0.72 : isSpeaking ? 7.6 : isThinking ? 5.9 : isListening ? 5.4 : 1.15;
  const jitterBase = calm ? 0.0 : isActive ? 0.22 : 0.025;

  r.waveRibbonA.update({
    elapsed,
    energy,
    amp: waveAmpA,
    speed: waveSpeed,
    freqA: 4,
    freqB: 6,
    freqY: 3,
    phase: 0,
    electricJitter: jitterBase,
  });
  r.waveRibbonB.update({
    elapsed,
    energy,
    amp: waveAmpB,
    speed: waveSpeed * 0.94,
    freqA: 5,
    freqB: 7,
    freqY: 2,
    phase: 1.8,
    tiltWave: true,
    electricJitter: jitterBase * 1.15,
  });
  r.waveRibbonC.update({
    elapsed,
    energy,
    amp: waveAmpC,
    speed: waveSpeed * 1.12,
    freqA: 6,
    freqB: 9,
    freqY: 4,
    phase: 3.1,
    tiltWave: true,
    electricJitter: jitterBase * 1.3,
  });
  const ribbonRot = calm ? 0.22 : isActive ? 1.05 : 0.34;
  r.waveRibbonA.mesh.rotation.y -= delta * 0.36 * ribbonRot;
  r.waveRibbonA.mesh.rotation.x = Math.sin(elapsed * 0.52) * (isActive && !calm ? 0.2 : 0.08);
  r.waveRibbonB.mesh.rotation.y += delta * 0.3 * ribbonRot;
  r.waveRibbonC.mesh.rotation.y -= delta * 0.24 * ribbonRot;
  r.waveRibbonC.mesh.rotation.x = 0.42 + Math.cos(elapsed * 0.46) * (isActive && !calm ? 0.22 : 0.08);

  // Subtle calm arcs on idle; bright crackling lightning bolts while speaking/listening
  r.electricArcs.update(elapsed, energy, speedMult, arcIntensity);

  // Quantum Double-Helix Data Filaments spiraling vertically around the .GLB silhouette
  const helixSpeed = elapsed * (calm ? 0.35 : isActive ? 1.55 + energy * 1.15 : 0.52);
  for (let i = 0; i < HELIX_SEGS; i++) {
    const t = i / (HELIX_SEGS - 1);
    const y = (t - 0.5) * 2.24;
    const envelope = Math.sin(t * Math.PI); // taper neatly at top & bottom poles
    const rad = 1.06 + envelope * 0.26 + Math.sin(t * 8 + elapsed * (calm ? 1.0 : 2.4)) * (0.015 + energy * 0.045);
    const angA = t * Math.PI * 5 + helixSpeed;
    const angB = angA + Math.PI;
    r.helixPosA[i * 3] = Math.cos(angA) * rad;
    r.helixPosA[i * 3 + 1] = y;
    r.helixPosA[i * 3 + 2] = Math.sin(angA) * rad;

    r.helixPosB[i * 3] = Math.cos(angB) * rad;
    r.helixPosB[i * 3 + 1] = y;
    r.helixPosB[i * 3 + 2] = Math.sin(angB) * rad;
  }
  r.helixA.geometry.attributes.position.needsUpdate = true;
  r.helixB.geometry.attributes.position.needsUpdate = true;
  r.helixMatA.opacity = calm ? 0.16 : 0.2 + energy * 0.42;
  r.helixMatB.opacity = calm ? 0.14 : 0.17 + energy * 0.38;

  // **PURE TRANSPARENT ORBITING VSMART AI LOGO** gliding around the tilted 3D circle
  r.logoOrbitTrack.rotation.x = 0.28 + Math.sin(elapsed * 0.45) * (calm ? 0.04 : 0.1);
  r.logoOrbitTrack.rotation.z = -0.18 + Math.cos(elapsed * 0.38) * (calm ? 0.03 : 0.08);
  r.logoCarrier.rotation.y += delta * 0.72 * speedMult;

  r.logoMedallion.getWorldPosition(_tmpWorldPos);
  r.logoCarrier.getWorldQuaternion(_parentWorldQuat);
  r.logoMedallion.quaternion.copy(_parentWorldQuat).invert().multiply(camera.quaternion);

  const beat = calm ? 0 : Math.pow(Math.max(0, Math.sin(elapsed * (isActive ? 3.8 : 2.2))), 8) * (isActive ? 0.11 : 0.04);
  const frontBoost = THREE.MathUtils.clamp((_tmpWorldPos.z + 1.45) / 2.9, 0.86, 1.16);
  const logoScale = (1 + beat + energy * 0.08) * frontBoost;
  r.logoMedallion.scale.setScalar(logoScale);
  r.logoBezelA.rotation.z += delta * (calm ? 0.45 : isActive ? 2.1 + energy * 1.4 : 0.85);
  r.logoBezelB.rotation.z -= delta * (calm ? 0.6 : isActive ? 2.8 + energy * 1.7 : 1.1);
  const auraSize = 0.58 + beat * 1.1 + energy * 0.26;
  r.logoAuraSprite.scale.set(auraSize, auraSize, 1);
  r.logoAuraMat.opacity = calm ? 0.28 : 0.34 + beat * 1.4 + energy * 0.34;

  // Twin plasma micro-nodes sweeping counter-angled path
  r.microOrbiterPivot.rotation.z -= delta * 1.05 * speedMult;
  r.microOrbiterPivot.rotation.y += delta * 0.22 * speedMult;

  // 56 Spherical glossy diamond sparks orbiting the .GLB
  for (let i = 0; i < SPARK_COUNT; i++) {
    const s = SPARK_SEEDS[i];
    const a = s.angle + elapsed * s.speed * (calm ? 0.38 : isActive ? 1.55 : 0.68) * (1 + energy * 0.55);
    const el = Math.sin(elapsed * (calm ? 0.22 : 0.55) + s.phase) * 0.84;
    const rad = s.radius * (0.94 + Math.sin(elapsed * 0.9 + s.phase) * (isActive && !calm ? 0.16 : 0.07));
    const xz = Math.cos(el) * rad;
    const twinkle = calm ? 0.72 : 0.45 + 0.55 * Math.sin(elapsed * (isActive ? 4.2 : 2.1) + s.phase);
    _dummy.position.set(Math.cos(a) * xz, Math.sin(el) * rad * 0.86, Math.sin(a) * xz);
    _dummy.rotation.set(elapsed + s.phase, elapsed * 0.78, 0);
    _dummy.scale.setScalar(s.size * twinkle * (calm ? 0.72 : 0.88 + energy * 0.72));
    _dummy.updateMatrix();
    r.sparks.setMatrixAt(i, _dummy.matrix);
  }
  r.sparks.instanceMatrix.needsUpdate = true;
}
