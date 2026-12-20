import * as THREE from 'three';
import type { AssistantStatus } from '../../shared/types.ts';
import { UI_THEME_HEX, type VsmartUiTheme } from './uiTheme.ts';
import { buildHoloWaveRibbon, type HoloWaveRibbonRig } from './holoWaveRibbon.ts';
import { buildElectricArcField, type ElectricArcFieldRig } from './electricHoloArcs.ts';

export interface NeonOrb3DRig {
  group: THREE.Group;
  orbPivot: THREE.Group;
  plasmaShell: THREE.Mesh;
  innerGlowSphere: THREE.Mesh;
  logoGroup: THREE.Group;
  logoAuraSprite: THREE.Sprite;
  logoAuraMat: THREE.SpriteMaterial;
  coreRingCyan: THREE.Mesh;
  coreRingViolet: THREE.Mesh;
  coreRingTilt: THREE.Mesh;
  geodesicGroup: THREE.Group;
  geodesicNodes: THREE.InstancedMesh;
  geodesicLinesMat: THREE.LineBasicMaterial;
  orbitRingA: THREE.Group;
  orbitRingB: THREE.Group;
  orbitRingC: THREE.Group;
  orbitRingD: THREE.Group;
  voiceWaveRibbonA: HoloWaveRibbonRig;
  voiceWaveRibbonB: HoloWaveRibbonRig;
  voiceWaveRibbonC: HoloWaveRibbonRig;
  electricArcs: ElectricArcFieldRig;
  sonarRing: THREE.Mesh;
  sonarMat: THREE.MeshBasicMaterial;
  ambientHaloSprite: THREE.Sprite;
  ambientHaloMat: THREE.SpriteMaterial;
  risingSparks: THREE.InstancedMesh;
  uniforms: {
    uTime: { value: number };
    uEnergy: { value: number };
    uColorPrimary: { value: THREE.Color };
    uColorSecondary: { value: THREE.Color };
    uColorAccent: { value: THREE.Color };
  };
  dispose: () => void;
}

const NODE_COUNT = 54;
const SPARK_COUNT = 30;

// Pre-allocated animation scratch objects (zero per-frame GC allocations)
const _dummy = new THREE.Object3D();
const _targetPrimary = new THREE.Color();
const _targetSecondary = new THREE.Color();
const _targetAccent = new THREE.Color();

const _colCyan = new THREE.Color(0x00f7ff);
const _colBlue = new THREE.Color(0x288fff);
const _colViolet = new THREE.Color(0xb838ff);
const _colMagenta = new THREE.Color(0xff2ee6);
const _colAqua = new THREE.Color(0x00ffa6);
const _colGold = new THREE.Color(0xffde38);
const _electricMixA = new THREE.Color();
const _electricMixB = new THREE.Color();
const _electricMixC = new THREE.Color();

// Deterministic Fibonacci sphere nodes for the outer geodesic energy lattice
const LATTICE_NODES = Array.from({ length: NODE_COUNT }, (_, i) => {
  const t = (i + 0.5) / NODE_COUNT;
  const phi = Math.acos(1 - 2 * t);
  const theta = Math.PI * (1 + Math.sqrt(5)) * i;
  const r = 0.72 + (i % 3 === 0 ? 0.03 : 0);
  return {
    x: Math.sin(phi) * Math.cos(theta) * r,
    y: Math.cos(phi) * r,
    z: Math.sin(phi) * Math.sin(theta) * r,
    phase: (i * 0.57) % (Math.PI * 2),
    size: i % 5 === 0 ? 0.02 : 0.012,
  };
});

// Deterministic rising holographic sparks
const SPARK_SEEDS = Array.from({ length: SPARK_COUNT }, (_, i) => ({
  angle: (i / SPARK_COUNT) * Math.PI * 2 + (i % 3) * 0.25,
  radius: 0.42 + ((i * 37) % 100) / 140,
  baseY: ((i * 29) % 100) / 100,
  speed: 0.18 + ((i * 19) % 100) / 380,
  phase: (i * 0.79) % (Math.PI * 2),
  size: 0.009 + (i % 4) * 0.0032,
}));

function createRadialGlowTexture(
  stops: Array<[number, string]>,
  size = 512
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 4, half, half, half - 4);
    for (const [offset, color] of stops) {
      grad.addColorStop(offset, color);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVSmartLogoTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Crisp fallback V-ring rendered immediately before PNG finishes loading
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const ringGrad = ctx.createLinearGradient(50, 50, size - 50, size - 50);
    ringGrad.addColorStop(0, '#00f2ff');
    ringGrad.addColorStop(0.5, '#ffb830');
    ringGrad.addColorStop(1, '#d946ef');
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 212, 0, Math.PI * 2);
    ctx.stroke();

    const vGrad = ctx.createLinearGradient(120, 130, 390, 390);
    vGrad.addColorStop(0, '#22f3ff');
    vGrad.addColorStop(0.55, '#2563eb');
    vGrad.addColorStop(1, '#ffb830');
    ctx.fillStyle = vGrad;
    ctx.beginPath();
    ctx.moveTo(118, 150);
    ctx.lineTo(194, 150);
    ctx.lineTo(256, 318);
    ctx.lineTo(318, 150);
    ctx.lineTo(394, 150);
    ctx.lineTo(286, 404);
    ctx.lineTo(226, 404);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;

  if (typeof Image !== 'undefined' && ctx) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.clearRect(0, 0, size, size);
      // Official favicon_b8874ef5.png is already RGBA transparent — draw cleanly without stripping highlights
      const pad = 10;
      ctx.drawImage(img, pad, pad, size - pad * 2, size - pad * 2);
      tex.needsUpdate = true;
    };
    img.src = '/assets/aistudio/favicon_b8874ef5.png';
  }

  return tex;
}

/**
 * Custom translucent Fresnel + swirling energy filament holographic orb ShaderMaterial.
 * Keeps the central viewing window crystal-clear so the official VSmart AI logo floats crisply inside!
 */
function createOrbFresnelShaderMaterial(
  uniforms: NeonOrb3DRig['uniforms'],
  opacityScale: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...uniforms,
      uOpacityScale: { value: opacityScale },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uEnergy;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;

      void main() {
        vLocalPos = position;
        // Multi-harmonic liquid-electric plasma waving around the orb contour
        float waveA = sin(position.x * 7.8 + uTime * 2.8) * cos(position.y * 7.4 - uTime * 2.3);
        float waveB = sin(position.z * 9.2 + uTime * 3.4) * cos(position.x * 6.2 - uTime * 2.1) * 0.55;
        float waveC = sin((position.y + position.z) * 12.0 - uTime * 4.8) * 0.25;
        float ripple = waveA + waveB + waveC;
        vec3 displaced = position + normal * ripple * (0.015 + uEnergy * 0.038);
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vViewPos = -mvPos.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uEnergy;
      uniform float uOpacityScale;
      uniform vec3 uColorPrimary;
      uniform vec3 uColorSecondary;
      uniform vec3 uColorAccent;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;

      vec3 neonSpectrum(float t) {
        return 0.52 + 0.48 * cos(6.2831853 * (t + vec3(0.0, 0.30, 0.63)));
      }

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewPos);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.05);

        // Swirling curved electric plasma ribbons + high-voltage crackling veins
        float waveA = sin(vLocalPos.x * 9.5 + vLocalPos.y * 7.5 + uTime * 2.6) * 0.5 + 0.5;
        float waveB = cos(vLocalPos.z * 11.0 - vLocalPos.y * 8.5 - uTime * 3.1) * 0.5 + 0.5;
        float meridian = abs(sin((atan(vLocalPos.z, vLocalPos.x) + uTime * 0.42) * 6.0));
        float filament = smoothstep(0.42, 0.92, waveA * 0.46 + waveB * 0.36 + (1.0 - meridian) * 0.30);

        // Razor-thin electric plasma arc veins sweeping across the rim
        float lightning = sin(vLocalPos.x * 16.0 - vLocalPos.z * 14.0 + uTime * 7.2)
                        * cos(vLocalPos.y * 18.0 + uTime * 5.8);
        float arcVein = smoothstep(0.84, 0.99, abs(lightning));

        // Fine vertical scanline shimmer
        float scan = 0.88 + 0.12 * sin(vLocalPos.y * 96.0 - uTime * 5.2);

        // Crystal-clear center window so the floating 3D VSmart AI logo stays ultra-sharp
        float edgeMask = smoothstep(0.06, 0.56, fresnel);
        float angleGrad = atan(vLocalPos.z, vLocalPos.x) / 6.2831853 + 0.5;
        vec3 rainbow = neonSpectrum(angleGrad * 1.35 + vLocalPos.y * 0.55 - uTime * 0.22);

        vec3 baseTheme = mix(uColorPrimary, uColorAccent, clamp(vLocalPos.x * 0.65 + 0.5, 0.0, 1.0));
        baseTheme = mix(baseTheme, uColorSecondary, filament * 0.58);
        vec3 col = mix(baseTheme, rainbow, 0.46);

        float glow = (0.14 + fresnel * 2.25 + filament * 0.56 * edgeMask + arcVein * 1.15 * edgeMask + uEnergy * 0.48) * scan;
        vec3 hotRim = mix(vec3(0.92, 1.0, 1.0), rainbow, 0.28) * pow(fresnel, 3.2) * (1.1 + uEnergy * 0.72);
        vec3 finalCol = col * glow + hotRim + vec3(1.0, 0.96, 1.0) * arcVein * edgeMask * (0.65 + uEnergy * 0.6);
        float alpha = clamp((edgeMask * 0.86 + filament * 0.2 * edgeMask + arcVein * 0.34 * edgeMask + fresnel * 0.32) * uOpacityScale, 0.0, 0.94);

        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
  });
}

/**
 * Builds the true 3D fully-transparent volumetric Neon Orb hologram inspired by the user's artwork:
 * - Floating official VSmart AI logo heart (double-sided 3D transparent emblem with heartbeat aura)
 * - Inner & outer translucent Fresnel plasma spheres (crystal-clear center, glowing cyan/violet rim)
 * - Sweeping 3D curved atomic orbital rings with glowing energy pearls & light trails
 * - Geodesic neural network sphere + 54 pulsing instanced synaptic nodes
 * - Live voice-reactive 3D harmonic wave ribbons, electric arcs & sonar pulse ring
 */
export function buildNeonOrb3DRig(maxAnisotropy: number): NeonOrb3DRig {
  const group = new THREE.Group();
  group.name = 'VSmartNeonOrb3DHologram';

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
    t.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
    texs.push(t);
    return t;
  };

  const haloTex = trackTex(
    createRadialGlowTexture([
      [0.0, 'rgba(220, 255, 255, 0.82)'],
      [0.24, 'rgba(0, 240, 255, 0.45)'],
      [0.52, 'rgba(168, 56, 255, 0.22)'],
      [0.78, 'rgba(0, 128, 255, 0.08)'],
      [1.0, 'rgba(0, 0, 0, 0)'],
    ])
  );
  const logoAuraTex = trackTex(
    createRadialGlowTexture([
      [0.0, 'rgba(200, 252, 255, 0.72)'],
      [0.32, 'rgba(0, 229, 255, 0.36)'],
      [0.64, 'rgba(168, 85, 247, 0.16)'],
      [1.0, 'rgba(0, 0, 0, 0)'],
    ])
  );
  const logoTex = trackTex(createVSmartLogoTexture());

  const uniforms: NeonOrb3DRig['uniforms'] = {
    uTime: { value: 0 },
    uEnergy: { value: 0.22 },
    uColorPrimary: { value: _colCyan.clone() },
    uColorSecondary: { value: _colViolet.clone() },
    uColorAccent: { value: _colBlue.clone() },
  };

  const cyanGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f2ff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  const violetGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xc038ff,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  const blueGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x268cff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  const hotWhiteMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe6ffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );

  // Main hovering orb pivot centered cleanly inside the viewport
  const orbPivot = new THREE.Group();
  orbPivot.name = 'NeonOrbCenterPivot';
  orbPivot.position.set(0, 1.16, 0);
  group.add(orbPivot);

  // 1. Soft Transparent Atmospheric Halo Behind Sphere
  const ambientHaloMat = trackMat(
    new THREE.SpriteMaterial({
      map: haloTex,
      color: 0x24dfff,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const ambientHaloSprite = new THREE.Sprite(ambientHaloMat);
  ambientHaloSprite.scale.set(2.55, 2.55, 1);
  ambientHaloSprite.renderOrder = 1;
  orbPivot.add(ambientHaloSprite);

  // 2. Center Official VSmart AI Logo Heart (double-sided for 360° 3D rotation!)
  const logoGroup = new THREE.Group();
  logoGroup.name = 'NeonOrbLogoHeart';
  orbPivot.add(logoGroup);

  const logoAuraMat = trackMat(
    new THREE.SpriteMaterial({
      map: logoAuraTex,
      color: 0x00f2ff,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const logoAuraSprite = new THREE.Sprite(logoAuraMat);
  logoAuraSprite.scale.set(0.92, 0.92, 1);
  logoAuraSprite.renderOrder = 3;
  logoGroup.add(logoAuraSprite);

  const logoPlaneGeo = trackGeo(new THREE.PlaneGeometry(0.62, 0.62));
  const logoPlaneMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: logoTex,
      transparent: true,
      alphaTest: 0.04,
      depthWrite: false,
      toneMapped: false,
      side: THREE.FrontSide,
    })
  );
  const logoFront = new THREE.Mesh(logoPlaneGeo, logoPlaneMat);
  logoFront.position.z = 0.008;
  logoFront.renderOrder = 9;
  logoGroup.add(logoFront);

  const logoBack = new THREE.Mesh(logoPlaneGeo, logoPlaneMat);
  logoBack.position.z = -0.008;
  logoBack.rotation.y = Math.PI;
  logoBack.renderOrder = 9;
  logoGroup.add(logoBack);

  // Delicate holographic twin rim glow hugging the logo
  const logoGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: logoTex,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    })
  );
  const logoGlowMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.68, 0.68)), logoGlowMat);
  logoGlowMesh.renderOrder = 8;
  logoGroup.add(logoGlowMesh);

  // Concentric inner neon containment rings around the logo (matching image_39138059 core sphere)
  const coreRingCyan = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.37, 0.009, 14, 72)),
    cyanGlowMat
  );
  coreRingCyan.renderOrder = 6;
  logoGroup.add(coreRingCyan);

  const coreRingViolet = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.41, 0.007, 12, 72, Math.PI * 1.48)),
    violetGlowMat
  );
  coreRingViolet.rotation.set(0.18, 0.22, 0.6);
  coreRingViolet.renderOrder = 6;
  logoGroup.add(coreRingViolet);

  const coreRingTilt = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.44, 0.005, 10, 72, Math.PI * 1.25)),
    blueGlowMat
  );
  coreRingTilt.rotation.set(0.65, -0.35, 1.8);
  coreRingTilt.renderOrder = 6;
  logoGroup.add(coreRingTilt);

  // 3. Inner Transparent Glowing Containment Bubble directly around the logo
  const innerGlowSphere = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.42, 48, 36)),
    trackMat(createOrbFresnelShaderMaterial(uniforms, 0.72))
  );
  innerGlowSphere.renderOrder = 5;
  orbPivot.add(innerGlowSphere);

  // 4. Outer Volumetric Transparent Neon Orb Shell
  const plasmaShell = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(0.76, 5)),
    trackMat(createOrbFresnelShaderMaterial(uniforms, 0.92))
  );
  plasmaShell.name = 'NeonOrbOuterPlasmaShell';
  plasmaShell.renderOrder = 7;
  orbPivot.add(plasmaShell);

  // 5. Geodesic Luminous Network Lattice + 54 Pulsing Energy Nodes (recreates intricate glowing blue sphere web!)
  const geodesicGroup = new THREE.Group();
  geodesicGroup.name = 'NeonOrbGeodesicWeb';
  orbPivot.add(geodesicGroup);

  const linePositions: number[] = [];
  const lineColors: number[] = [];

  // Subtle curved latitude & longitude holographic arcs on sphere r=0.735
  const R = 0.735;
  const segs = 48;
  const latAngles = [-0.85, -0.42, 0, 0.42, 0.85];
  for (const lat of latAngles) {
    const ry = Math.sin(lat) * R;
    const rr = Math.cos(lat) * R;
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI * 2;
      const a1 = ((s + 1) / segs) * Math.PI * 2;
      linePositions.push(Math.cos(a0) * rr, ry, Math.sin(a0) * rr, Math.cos(a1) * rr, ry, Math.sin(a1) * rr);
      const col = Math.abs(lat) < 0.1 ? _colCyan : _colBlue;
      lineColors.push(col.r, col.g, col.b, col.r, col.g, col.b);
    }
  }
  for (let m = 0; m < 6; m++) {
    const lon = (m / 6) * Math.PI;
    const cosL = Math.cos(lon);
    const sinL = Math.sin(lon);
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI * 2;
      const a1 = ((s + 1) / segs) * Math.PI * 2;
      linePositions.push(
        Math.cos(a0) * R * cosL,
        Math.sin(a0) * R,
        Math.cos(a0) * R * sinL,
        Math.cos(a1) * R * cosL,
        Math.sin(a1) * R,
        Math.cos(a1) * R * sinL
      );
      const col = m % 2 === 0 ? _colCyan : _colViolet;
      lineColors.push(col.r, col.g, col.b, col.r, col.g, col.b);
    }
  }

  // Organic synaptic web chords connecting neighboring Fibonacci nodes
  for (let i = 0; i < NODE_COUNT; i++) {
    const a = LATTICE_NODES[i];
    let links = 0;
    for (let j = i + 1; j < NODE_COUNT && links < 3; j++) {
      const b = LATTICE_NODES[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (d < 0.42) {
        linePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
        const col = (i + j) % 3 === 0 ? _colViolet : _colCyan;
        lineColors.push(col.r, col.g, col.b, col.r, col.g, col.b);
        links++;
      }
    }
  }

  const geoLines = trackGeo(new THREE.BufferGeometry());
  geoLines.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
  geoLines.setAttribute('color', new THREE.Float32BufferAttribute(lineColors, 3));
  const geodesicLinesMat = trackMat(
    new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  geodesicGroup.add(new THREE.LineSegments(geoLines, geodesicLinesMat));

  const nodeGeo = trackGeo(new THREE.OctahedronGeometry(1, 1));
  const nodeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const geodesicNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, NODE_COUNT);
  geodesicNodes.frustumCulled = false;
  const nodePalette = [_colCyan, _colMagenta, _colAqua, _colViolet, _colGold, _colBlue];
  for (let i = 0; i < NODE_COUNT; i++) {
    geodesicNodes.setColorAt(i, nodePalette[i % nodePalette.length]);
  }
  if (geodesicNodes.instanceColor) geodesicNodes.instanceColor.needsUpdate = true;
  geodesicGroup.add(geodesicNodes);

  // Helper to attach glowing energy pearl + comet trail arc on an orbital ring
  const addOrbitalPearl = (parent: THREE.Group, radius: number, angle: number, primary: boolean) => {
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius;

    const core = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(primary ? 0.036 : 0.028, 16, 14)),
      hotWhiteMat
    );
    core.position.set(px, py, 0);
    parent.add(core);

    const halo = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(primary ? 0.068 : 0.052, 0.006, 8, 24)),
      primary ? cyanGlowMat : violetGlowMat
    );
    halo.position.set(px, py, 0);
    halo.rotation.x = Math.PI / 2;
    parent.add(halo);

    const trail = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(radius, 0.015, 8, 32, 0.72)),
      primary ? cyanGlowMat : violetGlowMat
    );
    trail.rotation.z = angle - 0.72;
    parent.add(trail);
  };

  // 6. Iconic Sweeping 3D Orbital Energy Rings (faithful to user's Neon Orb image!)
  // Orbit A: Primary bright cyan diagonal ring with twin energy pearls
  const orbitRingA = new THREE.Group();
  orbitRingA.name = 'NeonOrbitRingA';
  orbitRingA.rotation.set(0.55, 0.25, -0.48);
  orbitRingA.add(new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.02, 0.011, 12, 108)), cyanGlowMat));
  addOrbitalPearl(orbitRingA, 1.02, 0.4, true);
  addOrbitalPearl(orbitRingA, 1.02, Math.PI + 0.4, true);
  orbPivot.add(orbitRingA);

  // Orbit B: Opposite diagonal royal-violet/magenta ring with glowing pearls
  const orbitRingB = new THREE.Group();
  orbitRingB.name = 'NeonOrbitRingB';
  orbitRingB.rotation.set(-0.58, -0.22, 0.52);
  orbitRingB.add(new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.08, 0.01, 12, 108)), violetGlowMat));
  addOrbitalPearl(orbitRingB, 1.08, 1.2, false);
  addOrbitalPearl(orbitRingB, 1.08, Math.PI + 1.2, false);
  orbPivot.add(orbitRingB);

  // Orbit C: Steep electric-blue swooping meridian ring
  const orbitRingC = new THREE.Group();
  orbitRingC.name = 'NeonOrbitRingC';
  orbitRingC.rotation.set(0.18, 1.08, 0.92);
  orbitRingC.add(new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.95, 0.0075, 10, 96)), blueGlowMat));
  addOrbitalPearl(orbitRingC, 0.95, 2.4, true);
  orbPivot.add(orbitRingC);

  // Orbit D: Delicate wide equatorial hairline tracking arc
  const orbitRingD = new THREE.Group();
  orbitRingD.name = 'NeonOrbitRingD';
  orbitRingD.rotation.set(Math.PI / 2 - 0.16, 0.1, 0);
  orbitRingD.add(
    new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.16, 0.0045, 8, 112, Math.PI * 1.35)), cyanGlowMat)
  );
  const orbitDArc = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.16, 0.0045, 8, 64, Math.PI * 0.45)),
    violetGlowMat
  );
  orbitDArc.rotation.z = Math.PI * 1.48;
  orbitRingD.add(orbitDArc);
  orbPivot.add(orbitRingD);

  // 7. Triple Volumetric GLSL Electric Neon Harmonic Wave Ribbons circling the orb
  const voiceWaveRibbonA = buildHoloWaveRibbon({
    radius: 0.86,
    halfWidth: 0.05,
    segments: 144,
    primaryColor: 0x00f7ff,
    secondaryColor: 0xff2ee6,
    tertiaryColor: 0x00ffa6,
    baseOpacity: 0.96,
    pulseCount: 3,
    electricBoost: 1.05,
  });
  voiceWaveRibbonA.mesh.rotation.x = 0.24;
  orbPivot.add(voiceWaveRibbonA.mesh);

  const voiceWaveRibbonB = buildHoloWaveRibbon({
    radius: 0.98,
    halfWidth: 0.038,
    segments: 144,
    primaryColor: 0xff2ee6,
    secondaryColor: 0x00ffa6,
    tertiaryColor: 0xffde38,
    baseOpacity: 0.86,
    pulseCount: 4,
    electricBoost: 1.1,
  });
  voiceWaveRibbonB.mesh.rotation.x = -0.34;
  voiceWaveRibbonB.mesh.rotation.z = 0.36;
  orbPivot.add(voiceWaveRibbonB.mesh);

  const voiceWaveRibbonC = buildHoloWaveRibbon({
    radius: 1.09,
    halfWidth: 0.028,
    segments: 144,
    primaryColor: 0x8b5cf6,
    secondaryColor: 0x00f7ff,
    tertiaryColor: 0xff2ee6,
    baseOpacity: 0.72,
    pulseCount: 5,
    electricBoost: 1.15,
  });
  voiceWaveRibbonC.mesh.rotation.x = 0.56;
  voiceWaveRibbonC.mesh.rotation.z = -0.44;
  orbPivot.add(voiceWaveRibbonC.mesh);

  // 7b. Multi-color crackling 3D electric lightning arcs around the orb shell
  const electricArcs = buildElectricArcField({
    baseRadius: 0.77,
    arcCount: 10,
    pointsPerArc: 26,
    jitterAmp: 0.088,
  });
  orbPivot.add(electricArcs.group);

  // 8. Expanding Sonar Pulse Ring (lights up on voice/thinking/speaking)
  const sonarMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f2ff,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const sonarRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.76, 0.79, 84)), sonarMat);
  orbPivot.add(sonarRing);

  // 9. Rising Holographic Neon Energy Sparks
  const sparkGeo = trackGeo(new THREE.OctahedronGeometry(1, 0));
  const sparkMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const risingSparks = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_COUNT);
  risingSparks.frustumCulled = false;
  const sparkPalette = [_colCyan, _colMagenta, _colAqua, _colGold, _colViolet];
  for (let i = 0; i < SPARK_COUNT; i++) {
    risingSparks.setColorAt(i, sparkPalette[i % sparkPalette.length]);
  }
  if (risingSparks.instanceColor) risingSparks.instanceColor.needsUpdate = true;
  group.add(risingSparks);

  const dispose = () => {
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
    voiceWaveRibbonA.dispose();
    voiceWaveRibbonB.dispose();
    voiceWaveRibbonC.dispose();
    electricArcs.dispose();
  };

  return {
    group,
    orbPivot,
    plasmaShell,
    innerGlowSphere,
    logoGroup,
    logoAuraSprite,
    logoAuraMat,
    coreRingCyan,
    coreRingViolet,
    coreRingTilt,
    geodesicGroup,
    geodesicNodes,
    geodesicLinesMat,
    orbitRingA,
    orbitRingB,
    orbitRingC,
    orbitRingD,
    voiceWaveRibbonA,
    voiceWaveRibbonB,
    voiceWaveRibbonC,
    electricArcs,
    sonarRing,
    sonarMat,
    ambientHaloSprite,
    ambientHaloMat,
    risingSparks,
    uniforms,
    dispose,
  };
}

/**
 * Smooth frame-rate-independent living animation for the true 3D Transparent Neon Orb.
 */
export function updateNeonOrb3DMotion(
  orb: NeonOrb3DRig,
  elapsed: number,
  delta: number,
  state: {
    status: AssistantStatus;
    audioRms: number;
    voiceActive: boolean;
    privacyMuted: boolean;
    pointerX: number;
    pointerY: number;
    uiTheme?: VsmartUiTheme;
    calmMode?: boolean;
  }
): void {
  const calm = Boolean(state.calmMode);
  const isListening =
    state.voiceActive &&
    !state.privacyMuted &&
    (state.status === 'listening' || state.status === 'wake_armed');
  const isSpeaking = state.status === 'speaking';
  const isThinking =
    state.status === 'thinking' || state.status === 'executing' || state.status === 'transcribing';
  const isActive = isListening || isSpeaking || isThinking;

  const rawTargetEnergy = isListening
    ? Math.min(1, 0.56 + state.audioRms * 14.0)
    : isSpeaking
      ? 0.78 + Math.abs(Math.sin(elapsed * 9.8)) * 0.22
      : isThinking
        ? 0.88
        : 0.08;
  const targetEnergy = calm ? Math.min(0.28, rawTargetEnergy * 0.32) : rawTargetEnergy;

  const energy = THREE.MathUtils.damp(orb.uniforms.uEnergy.value, targetEnergy, isActive ? 9.5 : 4.2, delta);
  const arcIntensity = calm ? 0.05 : isActive ? THREE.MathUtils.clamp(0.62 + energy * 0.45, 0.62, 1.0) : 0.16;
  orb.uniforms.uTime.value = elapsed;
  orb.uniforms.uEnergy.value = energy;

  // Theme-synced glossy neon color choreography (adapts seamlessly to Cyber Cyan / Royal Purple / Emerald Matrix)
  const palette = UI_THEME_HEX[state.uiTheme ?? 'cyber_cyan'] ?? UI_THEME_HEX.cyber_cyan;
  _targetPrimary.setHex(palette.primary);
  if (isThinking) {
    _targetSecondary.copy(_colGold);
    _targetAccent.setHex(palette.accent);
  } else if (isSpeaking) {
    _targetSecondary.setHex(palette.accent);
    _targetAccent.setHex(palette.spark);
  } else if (isListening) {
    _targetSecondary.setHex(palette.spark);
    _targetAccent.setHex(palette.secondary);
  } else {
    _targetSecondary.setHex(palette.accent);
    _targetAccent.setHex(palette.secondary);
  }

  const cAlpha = 1 - Math.exp(-5.0 * Math.min(delta, 0.1));
  // Subtle gentle color drift on idle; vivid rainbow-electric cycling on speaking/listening
  const hueShift = (elapsed * (isActive ? 0.11 : 0.025)) % 1;
  _electricMixA.setHSL(hueShift, 1.0, 0.58);
  _electricMixB.setHSL((hueShift + 0.34) % 1, 1.0, 0.6);
  _electricMixC.setHSL((hueShift + 0.66) % 1, 1.0, 0.58);

  const elecBlend = isActive ? 0.46 : 0.18;
  _targetPrimary.lerp(_electricMixA, elecBlend * 0.8);
  _targetSecondary.lerp(_electricMixB, elecBlend);
  _targetAccent.lerp(_electricMixC, elecBlend * 0.85);

  orb.uniforms.uColorPrimary.value.lerp(_targetPrimary, cAlpha);
  orb.uniforms.uColorSecondary.value.lerp(_targetSecondary, cAlpha);
  orb.uniforms.uColorAccent.value.lerp(_targetAccent, cAlpha);
  orb.ambientHaloMat.color.lerp(_targetPrimary, cAlpha);
  orb.logoAuraMat.color.lerp(_targetPrimary, cAlpha);
  orb.voiceWaveRibbonA.setColors(_targetPrimary, _targetSecondary, cAlpha, _colAqua);
  orb.voiceWaveRibbonB.setColors(_targetSecondary, _colAqua, cAlpha, _colGold);
  orb.voiceWaveRibbonC.setColors(_targetAccent, _targetPrimary, cAlpha, _colMagenta);
  orb.electricArcs.setPalette(_targetPrimary, _colMagenta, _colAqua, cAlpha);
  orb.sonarMat.color.lerp(_targetSecondary, cAlpha);

  // Smooth Lissajous zero-gravity levitation + responsive cursor-parallax tilt
  orb.orbPivot.position.x = Math.sin(elapsed * 0.72) * 0.024;
  orb.orbPivot.position.y =
    1.16 + Math.sin(elapsed * 1.38) * 0.055 + Math.cos(elapsed * 0.69) * 0.018;
  const targetRotX = -state.pointerY * 0.24 + Math.sin(elapsed * 0.54) * 0.04;
  const targetRotY = state.pointerX * 0.34 + Math.sin(elapsed * 0.42) * 0.05;
  orb.orbPivot.rotation.x = THREE.MathUtils.damp(orb.orbPivot.rotation.x, targetRotX, 5.2, delta);
  orb.orbPivot.rotation.y = THREE.MathUtils.damp(orb.orbPivot.rotation.y, targetRotY, 5.2, delta);
  orb.orbPivot.rotation.z = THREE.MathUtils.damp(
    orb.orbPivot.rotation.z,
    Math.sin(elapsed * 0.6) * 0.028 - state.pointerX * 0.04,
    4.5,
    delta
  );

  // Organic heartbeat pulse on the central official VSmart AI logo
  const beatRate = isThinking ? 3.8 : isSpeaking ? 3.3 : isListening ? 2.8 : 2.1;
  const beat =
    Math.pow(Math.max(0, Math.sin(elapsed * beatRate)), 8) * 0.062 +
    Math.pow(Math.max(0, Math.sin(elapsed * beatRate - 0.56)), 12) * 0.036;

  const targetLogoScale = 1 + beat + energy * 0.1;
  orb.logoGroup.scale.setScalar(
    THREE.MathUtils.damp(orb.logoGroup.scale.x, targetLogoScale, 12, delta)
  );
  // Subtle living breathing sway while keeping the VSmart logo crisp & forward-readable
  orb.logoGroup.rotation.y = Math.sin(elapsed * 0.9) * 0.18;
  orb.logoGroup.rotation.z = Math.sin(elapsed * 0.65) * 0.028;

  const auraScale = 0.94 + beat * 2.8 + energy * 0.34;
  orb.logoAuraSprite.scale.set(auraScale, auraScale, 1);
  orb.logoAuraMat.opacity = 0.42 + beat * 2.1 + energy * 0.28;

  const haloSize = 2.52 + Math.sin(elapsed * 1.75) * 0.12 + energy * 0.52;
  orb.ambientHaloSprite.scale.set(haloSize, haloSize, 1);
  orb.ambientHaloMat.opacity = THREE.MathUtils.damp(
    orb.ambientHaloMat.opacity,
    0.36 + energy * 0.25,
    8,
    delta
  );

  // Containment rings spinning calmly on idle and energetically when active
  const speedMult = calm ? (isActive ? 0.62 : 0.22) : isThinking ? 2.45 : isSpeaking ? 1.92 : isListening ? 1.56 : 0.42;
  orb.coreRingCyan.rotation.z += delta * 0.72 * speedMult;
  orb.coreRingCyan.rotation.y = Math.sin(elapsed * 0.65) * (isActive ? 0.28 : 0.14);
  orb.coreRingViolet.rotation.z -= delta * 1.05 * speedMult;
  orb.coreRingViolet.rotation.x = 0.2 + Math.sin(elapsed * 0.9) * (isActive ? 0.36 : 0.16);
  orb.coreRingTilt.rotation.y += delta * 0.88 * speedMult;
  orb.coreRingTilt.rotation.z = Math.cos(elapsed * 0.7) * (isActive ? 0.24 : 0.12);

  // Transparent Fresnel plasma spheres breathing calmly on idle, pulsing vividly when active
  const orbScale = 1 + Math.sin(elapsed * (isSpeaking ? 8.4 : isListening ? 4.2 : 1.45)) * (isActive ? 0.032 : 0.012) + energy * 0.09;
  orb.plasmaShell.scale.setScalar(THREE.MathUtils.damp(orb.plasmaShell.scale.x, orbScale, 9, delta));
  orb.plasmaShell.rotation.y += delta * (isThinking ? 1.15 : isSpeaking ? 0.65 : isListening ? 0.45 : 0.16);
  orb.plasmaShell.rotation.z = Math.sin(elapsed * 0.45) * (isActive ? 0.09 : 0.04);
  orb.innerGlowSphere.rotation.y -= delta * (isActive ? 0.56 : 0.2);
  orb.innerGlowSphere.rotation.x = Math.sin(elapsed * 0.5) * (isActive ? 0.15 : 0.06);

  // Rotating geodesic energy web & pulsing lattice nodes
  orb.geodesicGroup.rotation.y += delta * 0.28 * speedMult;
  orb.geodesicGroup.rotation.x = Math.sin(elapsed * 0.48) * 0.24;
  orb.geodesicGroup.rotation.z = Math.cos(elapsed * 0.36) * 0.12;
  orb.geodesicLinesMat.opacity = 0.3 + energy * 0.38;

  for (let i = 0; i < NODE_COUNT; i++) {
    const n = LATTICE_NODES[i];
    const pulse = 0.64 + 0.36 * Math.sin(elapsed * (3.1 + energy * 3.6) + n.phase);
    const boost = 1 + energy * 0.1 * Math.sin(elapsed * 4.8 + n.phase);
    _dummy.position.set(n.x * boost, n.y * boost, n.z * boost);
    _dummy.rotation.set(elapsed * 0.9 + n.phase, elapsed * 0.6, 0);
    _dummy.scale.setScalar(n.size * pulse * (0.95 + energy * 0.55));
    _dummy.updateMatrix();
    orb.geodesicNodes.setMatrixAt(i, _dummy.matrix);
  }
  orb.geodesicNodes.instanceMatrix.needsUpdate = true;

  // Multi-axis gyroscopic 3D orbital energy rings gliding smoothly out of phase
  orb.orbitRingA.rotation.z += delta * 0.78 * speedMult;
  orb.orbitRingA.rotation.x = 0.35 + Math.sin(elapsed * 0.68) * 0.32;
  orb.orbitRingB.rotation.z -= delta * 0.64 * speedMult;
  orb.orbitRingB.rotation.y = Math.cos(elapsed * 0.55) * 0.36;
  orb.orbitRingC.rotation.z += delta * 0.48 * speedMult;
  orb.orbitRingC.rotation.x = -0.45 + Math.sin(elapsed * 0.74 + 1.2) * 0.28;
  orb.orbitRingD.rotation.z -= delta * 0.38 * speedMult;
  orb.orbitRingD.rotation.y = Math.sin(elapsed * 0.49 + 2.0) * 0.24;

  // Triple volumetric GLSL electric neon ribbons: serene in idle, electrifying on speaking/listening
  const waveAmpA = calm ? 0.012 : isListening ? 0.082 + energy * 0.15 : isSpeaking ? 0.148 : isThinking ? 0.105 : 0.019;
  const waveAmpB = calm ? 0.01 : isListening ? 0.068 + energy * 0.132 : isSpeaking ? 0.128 : isThinking ? 0.092 : 0.015;
  const waveAmpC = calm ? 0.008 : isListening ? 0.058 + energy * 0.118 : isSpeaking ? 0.112 : isThinking ? 0.082 : 0.012;
  const waveSpeed = calm ? 0.72 : isSpeaking ? 7.8 : isThinking ? 6.0 : isListening ? 5.6 : 1.18;
  const jitterBase = calm ? 0.0 : isActive ? 0.24 : 0.025;
  orb.voiceWaveRibbonA.update({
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
  orb.voiceWaveRibbonB.update({
    elapsed,
    energy,
    amp: waveAmpB,
    speed: waveSpeed * 0.94,
    freqA: 5,
    freqB: 7,
    freqY: 2,
    phase: 2.0,
    tiltWave: true,
    electricJitter: jitterBase * 1.15,
  });
  orb.voiceWaveRibbonC.update({
    elapsed,
    energy,
    amp: waveAmpC,
    speed: waveSpeed * 1.12,
    freqA: 6,
    freqB: 9,
    freqY: 4,
    phase: 3.7,
    tiltWave: true,
    electricJitter: jitterBase * 1.3,
  });
  const ribbonRot = isActive ? 1.0 : 0.34;
  orb.voiceWaveRibbonA.mesh.rotation.y += delta * 0.44 * ribbonRot;
  orb.voiceWaveRibbonA.mesh.rotation.x = Math.sin(elapsed * 0.62) * (isActive ? 0.24 : 0.1);
  orb.voiceWaveRibbonB.mesh.rotation.y -= delta * 0.36 * ribbonRot;
  orb.voiceWaveRibbonB.mesh.rotation.x = -0.3 + Math.cos(elapsed * 0.54) * (isActive ? 0.22 : 0.09);
  orb.voiceWaveRibbonC.mesh.rotation.y += delta * 0.28 * ribbonRot;
  orb.voiceWaveRibbonC.mesh.rotation.z = -0.44 + Math.sin(elapsed * 0.48) * (isActive ? 0.24 : 0.09);

  // Subtle calm arcs on idle; bright crackling lightning bolts while speaking/listening
  orb.electricArcs.update(elapsed, energy, speedMult, arcIntensity);

  // Expanding sonar pulse ring when active (very soft breath when idle)
  if (isActive) {
    const cycle = (elapsed * (isThinking ? 1.28 : isSpeaking ? 1.05 : 0.92)) % 1;
    orb.sonarRing.scale.setScalar(0.86 + cycle * 1.32);
    orb.sonarMat.opacity = (1 - cycle) * (0.48 + energy * 0.3);
  } else {
    const idleCycle = (elapsed * 0.2) % 1;
    orb.sonarRing.scale.setScalar(0.94 + idleCycle * 0.28);
    orb.sonarMat.opacity = (1 - idleCycle) * 0.07;
  }

  // Zero-gravity spherical plasma sparks: slow drift in idle, energetic swirl when active
  const sparkSpeedScale = isActive ? 1.55 : 0.52;
  for (let i = 0; i < SPARK_COUNT; i++) {
    const s = SPARK_SEEDS[i];
    const orbit = s.angle + elapsed * s.speed * sparkSpeedScale * (1 + energy * 0.65);
    const elevation = s.phase + elapsed * (0.16 + s.speed * (isActive ? 0.52 : 0.22));
    const sphereRad = 0.86 + Math.sin(elapsed * (isActive ? 1.1 : 0.55) + s.phase) * 0.22 + energy * 0.14;
    const cosEl = Math.cos(Math.sin(elevation) * 0.85);
    const sinEl = Math.sin(Math.sin(elevation) * 0.85);
    const x = Math.cos(orbit) * sphereRad * cosEl;
    const y = 1.16 + sinEl * (sphereRad * 0.86);
    const z = Math.sin(orbit) * sphereRad * cosEl;
    const twinkle = 0.55 + 0.45 * Math.sin(elapsed * (isActive ? 3.8 : 1.5) + s.phase);
    _dummy.position.set(x, y, z);
    _dummy.rotation.set(elapsed * (isActive ? 1.2 : 0.4) + s.phase, elapsed * 0.5, 0);
    _dummy.scale.setScalar(s.size * twinkle * (0.85 + energy * 0.72));
    _dummy.updateMatrix();
    orb.risingSparks.setMatrixAt(i, _dummy.matrix);
  }
  orb.risingSparks.instanceMatrix.needsUpdate = true;
}
