import * as THREE from 'three';
import type { AssistantStatus } from '../../shared/types.ts';
import { UI_THEME_HEX, type VsmartUiTheme } from './uiTheme.ts';
import { buildHoloWaveRibbon, type HoloWaveRibbonRig } from './holoWaveRibbon.ts';
import { buildElectricArcField, type ElectricArcFieldRig } from './electricHoloArcs.ts';

export interface JarvisCoreRig {
  group: THREE.Group;
  corePivot: THREE.Group;
  plasmaCoreMesh: THREE.Mesh;
  logoHeartGroup: THREE.Group;
  heartAuraSprite: THREE.Sprite;
  heartAuraMat: THREE.SpriteMaterial;
  logoRingA: THREE.Mesh;
  logoRingB: THREE.Mesh;
  innerCageMesh: THREE.Mesh;
  neuralShellGroup: THREE.Group;
  synapseNodes: THREE.InstancedMesh;
  synapseLinesMat: THREE.LineBasicMaterial;
  bloomSprite: THREE.Sprite;
  ring1Group: THREE.Group;
  ring2Group: THREE.Group;
  ring3Group: THREE.Group;
  pearlPivot: THREE.Group;
  eqBars: THREE.InstancedMesh;
  waveRibbonA: HoloWaveRibbonRig;
  waveRibbonB: HoloWaveRibbonRig;
  waveRibbonC: HoloWaveRibbonRig;
  electricArcs: ElectricArcFieldRig;
  pulseHaloRing: THREE.Mesh;
  lightMotes: THREE.InstancedMesh;
  plasmaUniforms: {
    uTime: { value: number };
    uEnergy: { value: number };
    uColorPrimary: { value: THREE.Color };
    uColorSecondary: { value: THREE.Color };
    uColorAccent: { value: THREE.Color };
  };
  bloomMat: THREE.SpriteMaterial;
  pulseHaloMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

const SYNAPSE_COUNT = 64;
const EQ_BAR_COUNT = 36;
const MOTE_COUNT = 24;

// Pre-allocated animation scratch objects (zero per-frame GC allocations)
const _dummy = new THREE.Object3D();
const _targetPrimary = new THREE.Color();
const _targetSecondary = new THREE.Color();
const _targetAccent = new THREE.Color();

const _neonCyan = new THREE.Color(0x00f7ff);
const _neonBlue = new THREE.Color(0x0095ff);
const _neonMagenta = new THREE.Color(0xff2ee6);
const _neonViolet = new THREE.Color(0xa855f7);
const _neonAqua = new THREE.Color(0x00ffaa);
const _neonGold = new THREE.Color(0xffde38);
const _elecMixA = new THREE.Color();
const _elecMixB = new THREE.Color();
const _elecMixC = new THREE.Color();

// Deterministic golden-spiral Fibonacci sphere points for the 3D Neon J.A.R.V.I.S. Neural Matrix
const SYNAPSE_NODES = Array.from({ length: SYNAPSE_COUNT }, (_, i) => {
  const t = (i + 0.5) / SYNAPSE_COUNT;
  const phi = Math.acos(1 - 2 * t);
  const theta = Math.PI * (1 + Math.sqrt(5)) * i;
  const shellR = i % 3 === 0 ? 0.64 : i % 3 === 1 ? 0.57 : 0.71;
  return {
    x: Math.sin(phi) * Math.cos(theta) * shellR,
    y: Math.cos(phi) * shellR,
    z: Math.sin(phi) * Math.sin(theta) * shellR,
    phase: (i * 0.61) % (Math.PI * 2),
    baseSize: i % 5 === 0 ? 0.022 : 0.014,
  };
});

// 24 airy rising holographic neon sparks
const MOTE_SEEDS = Array.from({ length: MOTE_COUNT }, (_, i) => ({
  angle: (i / MOTE_COUNT) * Math.PI * 2 + (i % 4) * 0.28,
  radius: 0.8 + ((i * 29) % 100) / 145,
  yOffset: (((i * 43) % 100) / 100 - 0.5) * 1.6,
  speed: 0.24 + ((i * 17) % 100) / 300,
  phase: (i * 0.73) % (Math.PI * 2),
  size: 0.012 + (i % 4) * 0.0035,
}));

/**
 * Generates a soft circular atmospheric volumetric neon halo glow for the J.A.R.V.I.S. core.
 */
function createSoftBloomTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 248);
    grad.addColorStop(0.0, 'rgba(224, 255, 255, 0.88)');
    grad.addColorStop(0.2, 'rgba(0, 247, 255, 0.54)');
    grad.addColorStop(0.46, 'rgba(240, 56, 255, 0.26)');
    grad.addColorStop(0.74, 'rgba(0, 128, 255, 0.09)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an ultra-crisp, sleek 1024x1024 Neon J.A.R.V.I.S. concentric holographic dial texture.
 */
function createJarvisHudReticleTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const cx = size / 2;
    const cy = size / 2;

    // Clean calibrated Neon compass ticks (streamlined spacing)
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const isMajor = deg % 30 === 0;
      const isMid = deg % 15 === 0;
      const rIn = isMajor ? 432 : isMid ? 448 : 458;
      const rOut = 472;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * rIn, cy + Math.sin(rad) * rIn);
      ctx.lineTo(cx + Math.cos(rad) * rOut, cy + Math.sin(rad) * rOut);
      ctx.strokeStyle = isMajor
        ? 'rgba(0, 247, 255, 0.96)'
        : isMid
          ? 'rgba(240, 56, 255, 0.8)'
          : 'rgba(0, 149, 255, 0.38)';
      ctx.lineWidth = isMajor ? 4 : isMid ? 2.4 : 1.3;
      ctx.stroke();
    }

    // Two sleek concentric neon hairline orbital tracks
    const hairlines = [
      { r: 478, c: 'rgba(0, 247, 255, 0.55)', w: 2.2 },
      { r: 416, c: 'rgba(240, 56, 255, 0.42)', w: 1.8 },
    ];
    for (const h of hairlines) {
      ctx.beginPath();
      ctx.arc(cx, cy, h.r, 0, Math.PI * 2);
      ctx.strokeStyle = h.c;
      ctx.lineWidth = h.w;
      ctx.stroke();
    }

    // High-contrast Neon Cyan + Neon Magenta + Electric Blue telemetry arcs (trimmed for clarity)
    const arcs: Array<{ r: number; start: number; end: number; color: string; width: number }> = [
      { r: 400, start: 0.18, end: 1.48, color: 'rgba(0, 247, 255, 0.96)', width: 8 },
      { r: 400, start: 2.02, end: 3.18, color: 'rgba(240, 56, 255, 0.92)', width: 8 },
      { r: 400, start: 3.72, end: 4.88, color: 'rgba(0, 149, 255, 0.92)', width: 8 },
      { r: 400, start: 5.32, end: 6.08, color: 'rgba(0, 255, 170, 0.9)', width: 8 },
      { r: 356, start: 0.55, end: 2.15, color: 'rgba(240, 56, 255, 0.65)', width: 4 },
      { r: 356, start: 3.55, end: 5.15, color: 'rgba(0, 247, 255, 0.68)', width: 4 },
    ];
    for (const a of arcs) {
      ctx.beginPath();
      ctx.arc(cx, cy, a.r, a.start, a.end);
      ctx.strokeStyle = a.color;
      ctx.lineWidth = a.width;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // 4 Cardinal Neon Precision Reticle Brackets
    for (let k = 0; k < 4; k++) {
      const ang = (k * Math.PI) / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.strokeStyle = k % 2 === 0 ? 'rgba(0, 247, 255, 0.95)' : 'rgba(240, 56, 255, 0.92)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(478, -14);
      ctx.lineTo(494, -14);
      ctx.lineTo(494, 14);
      ctx.lineTo(478, 14);
      ctx.stroke();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Loads the official VSmart AI logo (/assets/aistudio/favicon_b8874ef5.png) onto a crisp 512x512
 * CanvasTexture and strips its solid white background cleanly via chroma/luma alpha keying,
 * turning the logo into a pure transparent glowing 3D holographic heart emblem.
 */
function createVSmartLogoHeartTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const drawFallbackVLogo = () => {
    if (!ctx) return;
    ctx.clearRect(0, 0, size, size);
    const cx = size / 2;
    const cy = size / 2;

    // Outer blue-gold-magenta ring
    const ringGrad = ctx.createLinearGradient(60, 60, size - 60, size - 60);
    ringGrad.addColorStop(0, '#00e5ff');
    ringGrad.addColorStop(0.5, '#ffb830');
    ringGrad.addColorStop(1, '#d946ef');
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, 215, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp V glyph fallback until PNG completes loading (~5ms)
    const vGrad = ctx.createLinearGradient(110, 120, 400, 380);
    vGrad.addColorStop(0, '#22f3ff');
    vGrad.addColorStop(0.55, '#2563eb');
    vGrad.addColorStop(1, '#ffb830');
    ctx.fillStyle = vGrad;
    ctx.beginPath();
    ctx.moveTo(118, 145);
    ctx.lineTo(192, 145);
    ctx.lineTo(256, 315);
    ctx.lineTo(320, 145);
    ctx.lineTo(394, 145);
    ctx.lineTo(286, 402);
    ctx.lineTo(226, 402);
    ctx.closePath();
    ctx.fill();
  };

  drawFallbackVLogo();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;

  if (typeof Image !== 'undefined' && ctx) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.clearRect(0, 0, size, size);
      const pad = 12;
      ctx.drawImage(img, pad, pad, size - pad * 2, size - pad * 2);

      // Smart white-background removal: cleanly dissolve white/gray background pixels
      // while preserving every vibrant cyan, blue, gold, orange & magenta pixel of the VSmart logo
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
            if (distNorm > 0.97) {
              data[idx + 3] = 0;
              continue;
            }

            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            const sat = maxC - minC;
            const luma = (r + g + b) / 3;

            if (luma > 218 && sat < 38) {
              const lumaFactor = Math.min(1, Math.max(0, (luma - 218) / 26));
              const satFactor = Math.min(1, Math.max(0, (38 - sat) / 24));
              const keyOut = lumaFactor * satFactor;
              data[idx + 3] = Math.round(a * (1 - keyOut));
            } else {
              // Subtle holographic vibrance boost so the logo glows vividly inside the 3D core
              data[idx] = Math.min(255, Math.round(r * 1.08));
              data[idx + 1] = Math.min(255, Math.round(g * 1.08));
              data[idx + 2] = Math.min(255, Math.round(b * 1.1));
            }
          }
        }
        ctx.putImageData(imageData, 0, 0);
        tex.needsUpdate = true;
      } catch {
        // Fallback if canvas pixel read is restricted
        tex.needsUpdate = true;
      }
    };
    img.src = '/assets/aistudio/favicon_b8874ef5.png';
  }

  return tex;
}

/**
 * Builds a precision 3D beveled Stark arc-reactor caliper bracket using ExtrudeGeometry.
 */
function createStarkCaliperGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.075, -0.022);
  shape.lineTo(0.075, -0.022);
  shape.lineTo(0.055, 0.026);
  shape.lineTo(-0.055, 0.026);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.006,
    bevelThickness: 0.006,
  });
  geo.center();
  return geo;
}

/**
 * Volumetric Liquid-Plasma + Holographic Scanline Fresnel Shader for the J.A.R.V.I.S. core.
 */
function createJarvisPlasmaShaderMaterial(
  uniforms: JarvisCoreRig['plasmaUniforms']
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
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
        // Organic energetic fluid-electric displacement reactive to voice & processing state
        float wave = sin(position.x * 6.8 + uTime * 2.9) * cos(position.y * 6.5 - uTime * 2.5)
                   + sin(position.z * 8.2 + uTime * 3.4) * 0.6
                   + cos((position.x + position.z) * 11.5 - uTime * 4.5) * 0.25;
        float disp = wave * (0.02 + uEnergy * 0.044);
        vec3 displaced = position + normal * disp;
        vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
        vViewPos = -mvPosition.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uEnergy;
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
        float fresnel = pow(1.0 - ndotv, 2.0);

        // Swirling holographic energy filaments + crackling electric veins across the sphere
        float veinA = sin(vLocalPos.x * 10.5 + vLocalPos.y * 7.5 + uTime * 2.8) * 0.5 + 0.5;
        float veinB = cos(vLocalPos.z * 11.5 - vLocalPos.y * 8.8 - uTime * 3.2) * 0.5 + 0.5;
        float filament = smoothstep(0.32, 0.90, veinA * 0.54 + veinB * 0.46);
        float lightning = sin(vLocalPos.x * 17.0 + vLocalPos.z * 14.0 - uTime * 7.5)
                        * cos(vLocalPos.y * 19.0 + uTime * 6.0);
        float arcVein = smoothstep(0.84, 0.99, abs(lightning));

        // Delicate holographic scanline shimmer
        float scan = 0.9 + 0.1 * sin(vLocalPos.y * 92.0 - uTime * 5.2);

        float ang = atan(vLocalPos.z, vLocalPos.x) / 6.2831853 + 0.5;
        vec3 rainbow = neonSpectrum(ang * 1.4 - uTime * 0.24 + vLocalPos.y * 0.5);
        vec3 coreCol = mix(uColorPrimary, uColorSecondary, filament * 0.68);
        coreCol = mix(coreCol, uColorAccent, fresnel * 0.52);
        coreCol = mix(coreCol, rainbow, 0.44);

        // Keep the center window crystal-clear so the VSmart Logo Heart shines unmistakably inside
        float rimWindow = smoothstep(0.08, 0.58, fresnel);
        float glow = (0.15 + fresnel * 2.2 + filament * 0.48 + arcVein * 1.15 * rimWindow + uEnergy * 0.54) * scan;
        vec3 rimHot = mix(vec3(0.92, 1.0, 1.0), rainbow, 0.28) * pow(fresnel, 3.1) * (1.1 + uEnergy * 0.72);
        vec3 finalCol = coreCol * glow + rimHot + vec3(1.0, 0.96, 1.0) * arcVein * rimWindow * (0.6 + uEnergy * 0.55);
        float alpha = clamp((0.04 + rimWindow * 0.88 + filament * 0.16 * rimWindow + arcVein * 0.34 * rimWindow) * (0.92 + uEnergy * 0.16), 0.0, 0.95);

        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
  });
}

/**
 * Builds the flagship authentic Iron-Man / Marvel J.A.R.V.I.S. 3D Holographic Neural Matrix:
 * - Radiant golden-cyan liquid-plasma core + crystalline inner energy heart
 * - 84 glowing 3D Fibonacci synaptic neuron nodes + 180+ neural web filament connections
 * - 48-bar 360° 3D live voice equalizer ring + 2 fluid 3D harmonic wave ribbons
 * - 3 precision multi-axis Stark HUD gyro-gimbals with beveled 3D metallic calipers & degree reticles
 * - Floating holographic light projection halo & 32 rising data sparks (zero bulky stand)
 */
export function buildJarvisNeuralCoreRig(maxAnisotropy: number): JarvisCoreRig {
  const group = new THREE.Group();
  group.name = 'JarvisNeuralCoreHologram';

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    t.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
    disposableTexs.push(t);
    return t;
  };

  const bloomTex = trackTex(createSoftBloomTexture());
  const hudReticleTex = trackTex(createJarvisHudReticleTexture());
  const vsmartLogoTex = trackTex(createVSmartLogoHeartTexture());

  const plasmaUniforms: JarvisCoreRig['plasmaUniforms'] = {
    uTime: { value: 0 },
    uEnergy: { value: 0.24 },
    uColorPrimary: { value: _neonCyan.clone() },
    uColorSecondary: { value: _neonMagenta.clone() },
    uColorAccent: { value: _neonBlue.clone() },
  };

  const plasmaMat = trackMat(createJarvisPlasmaShaderMaterial(plasmaUniforms));

  const cyanMetalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x00f7ff,
      emissive: 0x00eeff,
      emissiveIntensity: 2.25,
      metalness: 0.78,
      roughness: 0.14,
      clearcoat: 1.0,
    })
  );

  const neonAccentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf472ff,
      emissive: 0xe026ff,
      emissiveIntensity: 2.05,
      metalness: 0.82,
      roughness: 0.16,
      clearcoat: 1.0,
    })
  );

  const bloomMat = trackMat(
    new THREE.SpriteMaterial({
      map: bloomTex,
      color: 0x00f7ff,
      transparent: true,
      opacity: 0.64,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const pulseHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f7ff,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  // Mid-air centered floating pivot
  const corePivot = new THREE.Group();
  corePivot.name = 'JarvisCoreCenterPivot';
  corePivot.position.set(0, 1.12, 0);
  group.add(corePivot);

  // 1. Soft Volumetric Atmospheric Core Halo
  const bloomSprite = new THREE.Sprite(bloomMat);
  bloomSprite.scale.set(2.35, 2.35, 1);
  bloomSprite.renderOrder = 1;
  corePivot.add(bloomSprite);

  // 2. LIVING VSMART AI LOGO HEART — The Central Reactor Core of the Entire System!
  const logoHeartGroup = new THREE.Group();
  logoHeartGroup.name = 'VSmartLogoHeartCore';
  corePivot.add(logoHeartGroup);

  // Neon cyan-magenta rhythmic heartbeat aura directly behind the VSmart logo
  const heartAuraMat = trackMat(
    new THREE.SpriteMaterial({
      map: bloomTex,
      color: 0x00f7ff,
      transparent: true,
      opacity: 0.54,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const heartAuraSprite = new THREE.Sprite(heartAuraMat);
  heartAuraSprite.scale.set(0.95, 0.95, 1);
  heartAuraSprite.renderOrder = 4;
  logoHeartGroup.add(heartAuraSprite);

  // Crisp double-sided floating VSmart AI logo planes (readable from every 360° orbit angle)
  const logoPlaneGeo = trackGeo(new THREE.PlaneGeometry(0.64, 0.64));
  const logoPlaneMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: vsmartLogoTex,
      transparent: true,
      alphaTest: 0.04,
      depthWrite: false,
      toneMapped: false,
      side: THREE.FrontSide,
    })
  );
  const logoFrontMesh = new THREE.Mesh(logoPlaneGeo, logoPlaneMat);
  logoFrontMesh.position.z = 0.008;
  logoFrontMesh.renderOrder = 8;
  logoHeartGroup.add(logoFrontMesh);

  const logoBackMesh = new THREE.Mesh(logoPlaneGeo, logoPlaneMat);
  logoBackMesh.position.z = -0.008;
  logoBackMesh.rotation.y = Math.PI;
  logoBackMesh.renderOrder = 8;
  logoHeartGroup.add(logoBackMesh);

  // Delicate additive holographic bloom twin around the VSmart logo edges
  const logoGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: vsmartLogoTex,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    })
  );
  const logoGlowMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.69, 0.69)), logoGlowMat);
  logoGlowMesh.renderOrder = 7;
  logoHeartGroup.add(logoGlowMesh);

  // Precision 3D Neon Containment Rings framing the VSmart Logo Heart
  const logoRingA = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.355, 0.0075, 12, 64)),
    cyanMetalMat
  );
  logoHeartGroup.add(logoRingA);

  const logoRingB = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.39, 0.006, 10, 64, Math.PI * 1.45)),
    neonAccentMat
  );
  logoRingB.rotation.set(0.32, 0.18, 0);
  logoHeartGroup.add(logoRingB);

  const innerCageGeo = trackGeo(new THREE.IcosahedronGeometry(0.45, 1));
  const innerCageMesh = new THREE.Mesh(
    innerCageGeo,
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x00f7ff,
        wireframe: true,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
  );
  corePivot.add(innerCageMesh);

  // 3. Hero Volumetric Liquid-Plasma J.A.R.V.I.S. Sphere encapsulating the VSmart Logo Heart
  const plasmaCoreMesh = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(0.49, 5)),
    plasmaMat
  );
  plasmaCoreMesh.name = 'JarvisVolumetricPlasmaOrb';
  plasmaCoreMesh.renderOrder = 6;
  corePivot.add(plasmaCoreMesh);

  // 4. Sleek Neon J.A.R.V.I.S. 3D Synaptic Neural Web Shell (64 Nodes + clean synaptic filaments)
  const neuralShellGroup = new THREE.Group();
  neuralShellGroup.name = 'JarvisNeuralSynapticWeb';
  corePivot.add(neuralShellGroup);

  const synapseGeo = trackGeo(new THREE.OctahedronGeometry(1, 1));
  const synapseMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const synapseNodes = new THREE.InstancedMesh(synapseGeo, synapseMat, SYNAPSE_COUNT);
  synapseNodes.frustumCulled = false;
  const synPalette = [_neonCyan, _neonMagenta, _neonAqua, _neonViolet, _neonGold, _neonBlue];
  for (let i = 0; i < SYNAPSE_COUNT; i++) {
    synapseNodes.setColorAt(i, synPalette[i % synPalette.length]);
  }
  if (synapseNodes.instanceColor) synapseNodes.instanceColor.needsUpdate = true;
  neuralShellGroup.add(synapseNodes);

  // Connect neighboring 3D neural nodes into a clean airy neon holographic brain web
  const linePositions: number[] = [];
  const lineColors: number[] = [];
  for (let i = 0; i < SYNAPSE_COUNT; i++) {
    const a = SYNAPSE_NODES[i];
    let links = 0;
    for (let j = i + 1; j < SYNAPSE_COUNT && links < 3; j++) {
      const b = SYNAPSE_NODES[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (d < 0.34) {
        linePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
        const col = (i + j) % 3 === 0 ? _neonMagenta : _neonCyan;
        lineColors.push(col.r, col.g, col.b, col.r, col.g, col.b);
        links++;
      }
    }
  }
  const synapseLinesGeo = trackGeo(new THREE.BufferGeometry());
  synapseLinesGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
  synapseLinesGeo.setAttribute('color', new THREE.Float32BufferAttribute(lineColors, 3));
  const synapseLinesMat = trackMat(
    new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const synapseLines = new THREE.LineSegments(synapseLinesGeo, synapseLinesMat);
  neuralShellGroup.add(synapseLines);

  // 5. 36-Bar 360° 3D Live Neon Voice Spectrum Ring (Eq Visualizer orbiting equatorially)
  const eqBarGeo = trackGeo(new THREE.BoxGeometry(0.018, 0.14, 0.018));
  const eqBarMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const eqBars = new THREE.InstancedMesh(eqBarGeo, eqBarMat, EQ_BAR_COUNT);
  eqBars.frustumCulled = false;
  const eqPalette = [_neonCyan, _neonMagenta, _neonAqua, _neonGold, _neonViolet, _neonBlue];
  for (let i = 0; i < EQ_BAR_COUNT; i++) {
    eqBars.setColorAt(i, eqPalette[i % eqPalette.length]);
  }
  if (eqBars.instanceColor) eqBars.instanceColor.needsUpdate = true;
  corePivot.add(eqBars);

  // 6. Triple Volumetric GLSL Electric Neon Voice-Wave Ribbons
  const waveRibbonA = buildHoloWaveRibbon({
    radius: 0.74,
    halfWidth: 0.048,
    segments: 144,
    primaryColor: 0x00f7ff,
    secondaryColor: 0xff2ee6,
    tertiaryColor: 0x00ffaa,
    baseOpacity: 0.96,
    pulseCount: 3,
    electricBoost: 1.1,
  });
  waveRibbonA.mesh.rotation.x = 0.34;
  corePivot.add(waveRibbonA.mesh);

  const waveRibbonB = buildHoloWaveRibbon({
    radius: 0.91,
    halfWidth: 0.04,
    segments: 144,
    primaryColor: 0xff2ee6,
    secondaryColor: 0x00ffaa,
    tertiaryColor: 0xffde38,
    baseOpacity: 0.88,
    pulseCount: 4,
    electricBoost: 1.12,
  });
  waveRibbonB.mesh.rotation.x = -0.38;
  waveRibbonB.mesh.rotation.z = 0.45;
  corePivot.add(waveRibbonB.mesh);

  const waveRibbonC = buildHoloWaveRibbon({
    radius: 1.05,
    halfWidth: 0.028,
    segments: 144,
    primaryColor: 0xa855f7,
    secondaryColor: 0x00f7ff,
    tertiaryColor: 0xff2ee6,
    baseOpacity: 0.74,
    pulseCount: 5,
    electricBoost: 1.16,
  });
  waveRibbonC.mesh.rotation.x = 0.58;
  waveRibbonC.mesh.rotation.z = -0.34;
  corePivot.add(waveRibbonC.mesh);

  // 6b. Multi-color crackling electric plasma lightning arcs around the neural core
  const electricArcs = buildElectricArcField({
    baseRadius: 0.68,
    arcCount: 9,
    pointsPerArc: 26,
    jitterAmp: 0.09,
  });
  corePivot.add(electricArcs.group);

  // 7. Three Sleek Multi-Axis Neon HUD Gyro-Gimbal Rings (trimmed for clean visual hierarchy)
  // Ring 1: Inner 3D Neon Cyan & Magenta Gimbal + 4 Extruded Calipers + 2 Opposing Arcs
  const ring1Group = new THREE.Group();
  ring1Group.name = 'StarkGyroRing1';
  corePivot.add(ring1Group);

  ring1Group.add(
    new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.82, 0.011, 12, 96)), cyanMetalMat)
  );
  const caliperGeo = trackGeo(createStarkCaliperGeometry());
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const bracket = new THREE.Mesh(caliperGeo, i % 2 === 0 ? neonAccentMat : cyanMetalMat);
    bracket.position.set(Math.cos(angle) * 0.83, Math.sin(angle) * 0.83, 0);
    bracket.rotation.z = angle + Math.PI / 2;
    ring1Group.add(bracket);

    if (i % 2 === 0) {
      const arcSeg = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.82, 0.019, 10, 28, Math.PI * 0.24)),
        neonAccentMat
      );
      arcSeg.rotation.z = angle + 0.28;
      ring1Group.add(arcSeg);
    }
  }

  // Ring 2: Tilted High-Resolution 1024x1024 Neon Calibrated Reticle Dial
  const ring2Group = new THREE.Group();
  ring2Group.name = 'StarkHudDialRing2';
  ring2Group.rotation.set(0.38, 0.16, 0.22);
  corePivot.add(ring2Group);

  const hudReticleDisc = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.14, 2.14)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: hudReticleTex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
  );
  ring2Group.add(hudReticleDisc);

  // Ring 3: Sleek Outer Counter-Rotating Neon Orbital Gimbal + Twin Energy Pearls & Light Trails
  const ring3Group = new THREE.Group();
  ring3Group.name = 'StarkOuterOrbitalRing3';
  ring3Group.rotation.set(-0.48, -0.18, -0.28);
  corePivot.add(ring3Group);

  ring3Group.add(
    new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.12, 0.0085, 10, 96)), neonAccentMat)
  );

  const pearlPivot = new THREE.Group();
  ring3Group.add(pearlPivot);

  for (let p = 0; p < 2; p++) {
    const sign = p === 0 ? 1 : -1;
    const pearl = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.044, 18, 16)),
      p === 0 ? cyanMetalMat : neonAccentMat
    );
    pearl.position.set(sign * 1.12, 0, 0);
    pearlPivot.add(pearl);

    const pearlHalo = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.082, 0.007, 8, 28)),
      p === 0 ? neonAccentMat : cyanMetalMat
    );
    pearlHalo.position.set(sign * 1.12, 0, 0);
    pearlHalo.rotation.x = Math.PI / 2;
    pearlPivot.add(pearlHalo);

    const trail = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.12, 0.012, 8, 28, 0.58)),
      p === 0 ? cyanMetalMat : neonAccentMat
    );
    trail.rotation.z = p === 0 ? -0.6 : Math.PI - 0.6;
    pearlPivot.add(trail);
  }

  // 8. Expanding Neon Sonar Voice Pulse Ripple Ring
  const pulseHaloRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.68, 0.71, 72)),
    pulseHaloMat
  );
  corePivot.add(pulseHaloRing);

  // 9. 24 Floating Holographic Neon Starlight Data Sparks
  const moteGeo = trackGeo(new THREE.OctahedronGeometry(1, 0));
  const moteMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const lightMotes = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_COUNT);
  lightMotes.frustumCulled = false;
  const motePalette = [_neonCyan, _neonMagenta, _neonAqua, _neonGold, _neonViolet];
  for (let i = 0; i < MOTE_COUNT; i++) {
    lightMotes.setColorAt(i, motePalette[i % motePalette.length]);
  }
  if (lightMotes.instanceColor) lightMotes.instanceColor.needsUpdate = true;
  corePivot.add(lightMotes);

  const dispose = () => {
    for (const g of disposableGeos) g.dispose();
    for (const m of disposableMats) m.dispose();
    for (const t of disposableTexs) t.dispose();
    waveRibbonA.dispose();
    waveRibbonB.dispose();
    waveRibbonC.dispose();
    electricArcs.dispose();
  };

  return {
    group,
    corePivot,
    plasmaCoreMesh,
    logoHeartGroup,
    heartAuraSprite,
    heartAuraMat,
    logoRingA,
    logoRingB,
    innerCageMesh,
    neuralShellGroup,
    synapseNodes,
    synapseLinesMat,
    bloomSprite,
    ring1Group,
    ring2Group,
    ring3Group,
    pearlPivot,
    eqBars,
    waveRibbonA,
    waveRibbonB,
    waveRibbonC,
    electricArcs,
    pulseHaloRing,
    lightMotes,
    plasmaUniforms,
    bloomMat,
    pulseHaloMat,
    dispose,
  };
}

/**
 * Smooth frame-rate-independent living animation for the 3D J.A.R.V.I.S. Hologram Matrix.
 */
export function updateJarvisNeuralCoreMotion(
  jarvis: JarvisCoreRig,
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
    state.voiceActive && !state.privacyMuted && (state.status === 'listening' || state.status === 'wake_armed');
  const isSpeaking = state.status === 'speaking';
  const isThinking =
    state.status === 'thinking' || state.status === 'executing' || state.status === 'transcribing';
  const isActive = isListening || isSpeaking || isThinking;

  const rawTargetEnergy = isListening
    ? Math.min(1, 0.56 + state.audioRms * 14.0)
    : isSpeaking
      ? 0.78 + Math.abs(Math.sin(elapsed * 10.0)) * 0.22
      : isThinking
        ? 0.88
        : 0.08;
  const targetEnergy = calm ? Math.min(0.28, rawTargetEnergy * 0.32) : rawTargetEnergy;

  const smoothEnergy = THREE.MathUtils.damp(jarvis.plasmaUniforms.uEnergy.value, targetEnergy, isActive ? 9.5 : 4.2, delta);
  const arcIntensity = calm ? 0.05 : isActive ? THREE.MathUtils.clamp(0.62 + smoothEnergy * 0.45, 0.62, 1.0) : 0.16;
  jarvis.plasmaUniforms.uTime.value = elapsed;
  jarvis.plasmaUniforms.uEnergy.value = smoothEnergy;

  // Theme-synced glossy neon color choreography (adapts seamlessly to Cyber Cyan / Royal Purple / Emerald Matrix)
  const palette = UI_THEME_HEX[state.uiTheme ?? 'cyber_cyan'] ?? UI_THEME_HEX.cyber_cyan;
  _targetPrimary.setHex(palette.primary);
  if (isThinking) {
    _targetSecondary.copy(_neonGold);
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

  const colorAlpha = 1 - Math.exp(-5.0 * Math.min(delta, 0.1));
  const hueShift = (elapsed * (isActive ? 0.115 : 0.025)) % 1;
  _elecMixA.setHSL(hueShift, 1.0, 0.58);
  _elecMixB.setHSL((hueShift + 0.35) % 1, 1.0, 0.6);
  _elecMixC.setHSL((hueShift + 0.67) % 1, 1.0, 0.58);

  const elecBlend = isActive ? 0.46 : 0.18;
  _targetPrimary.lerp(_elecMixA, elecBlend * 0.8);
  _targetSecondary.lerp(_elecMixB, elecBlend);
  _targetAccent.lerp(_elecMixC, elecBlend * 0.85);

  jarvis.plasmaUniforms.uColorPrimary.value.lerp(_targetPrimary, colorAlpha);
  jarvis.plasmaUniforms.uColorSecondary.value.lerp(_targetSecondary, colorAlpha);
  jarvis.plasmaUniforms.uColorAccent.value.lerp(_targetAccent, colorAlpha);
  jarvis.bloomMat.color.lerp(_targetPrimary, colorAlpha);
  jarvis.waveRibbonA.setColors(_targetPrimary, _targetSecondary, colorAlpha, _neonAqua);
  jarvis.waveRibbonB.setColors(_targetSecondary, _neonAqua, colorAlpha, _neonGold);
  jarvis.waveRibbonC.setColors(_targetAccent, _targetPrimary, colorAlpha, _neonMagenta);
  jarvis.electricArcs.setPalette(_targetPrimary, _neonMagenta, _neonAqua, colorAlpha);
  jarvis.pulseHaloMat.color.lerp(_targetPrimary, colorAlpha);

  // Weightless Lissajous hovering + smooth cursor-tracking tilt
  jarvis.corePivot.position.x = Math.sin(elapsed * 0.68) * 0.024;
  jarvis.corePivot.position.y =
    1.14 + Math.sin(elapsed * 1.32) * 0.055 + Math.cos(elapsed * 0.66) * 0.018;
  const targetTiltX = -state.pointerY * 0.28 + Math.sin(elapsed * 0.5) * 0.04 + (isListening ? 0.05 : 0);
  const targetTiltY = state.pointerX * 0.38 + Math.sin(elapsed * 0.4) * 0.05;
  jarvis.corePivot.rotation.x = THREE.MathUtils.damp(jarvis.corePivot.rotation.x, targetTiltX, 5.2, delta);
  jarvis.corePivot.rotation.y = THREE.MathUtils.damp(jarvis.corePivot.rotation.y, targetTiltY, 5.2, delta);
  jarvis.corePivot.rotation.z = THREE.MathUtils.damp(
    jarvis.corePivot.rotation.z,
    Math.sin(elapsed * 0.56) * 0.026 - state.pointerX * 0.04,
    4.5,
    delta
  );

  // Breathing atmospheric halo (kept balanced so VSmart Logo Heart stays crystal-clear)
  const bloomSize = 2.25 + Math.sin(elapsed * 2.1) * 0.1 + smoothEnergy * 0.55;
  jarvis.bloomSprite.scale.set(bloomSize, bloomSize, 1);
  jarvis.bloomMat.opacity = THREE.MathUtils.damp(
    jarvis.bloomMat.opacity,
    0.34 + smoothEnergy * 0.24,
    8,
    delta
  );

  // Living organic lub-dub heartbeat pulse for the central VSmart AI Logo Heart!
  const beatRate = isThinking ? 3.8 : isSpeaking ? 3.4 : isListening ? 2.9 : 2.2;
  const lub = Math.pow(Math.max(0, Math.sin(elapsed * beatRate)), 8);
  const dub = Math.pow(Math.max(0, Math.sin(elapsed * beatRate - 0.58)), 12);
  const heartbeat = lub * 0.065 + dub * 0.038;

  const logoScaleTarget = 1 + heartbeat + smoothEnergy * 0.1;
  jarvis.logoHeartGroup.scale.setScalar(
    THREE.MathUtils.damp(jarvis.logoHeartGroup.scale.x, logoScaleTarget, 12, delta)
  );
  // Subtle expressive sway so the VSmart Logo Heart feels alive while staying crisp & centered
  jarvis.logoHeartGroup.rotation.y = Math.sin(elapsed * 0.9) * 0.14;
  jarvis.logoHeartGroup.rotation.z = Math.sin(elapsed * 0.65) * 0.03;

  // Heartbeat reactor aura & containment rings around the VSmart Logo
  const auraSize = 0.92 + heartbeat * 2.8 + smoothEnergy * 0.32;
  jarvis.heartAuraSprite.scale.set(auraSize, auraSize, 1);
  jarvis.heartAuraMat.opacity = 0.4 + heartbeat * 2.2 + smoothEnergy * 0.26;
  jarvis.heartAuraMat.color.lerp(_targetPrimary, colorAlpha);
  jarvis.logoRingA.rotation.z += delta * (0.75 + smoothEnergy * 1.4);
  jarvis.logoRingB.rotation.z -= delta * (1.05 + smoothEnergy * 1.8);
  jarvis.logoRingB.rotation.x = 0.32 + Math.sin(elapsed * 1.1) * 0.24;

  // Inner wireframe cage & outer volumetric liquid plasma orb motion
  const orbScale = 1 + Math.sin(elapsed * (isSpeaking ? 8.4 : isListening ? 4.2 : 1.45)) * (isActive ? 0.036 : 0.012) + smoothEnergy * 0.12;
  jarvis.plasmaCoreMesh.scale.setScalar(
    THREE.MathUtils.damp(jarvis.plasmaCoreMesh.scale.x, orbScale, 9, delta)
  );
  jarvis.plasmaCoreMesh.rotation.y += delta * (isThinking ? 1.25 : isSpeaking ? 0.68 : isListening ? 0.48 : 0.16);

  jarvis.innerCageMesh.rotation.y += delta * (isActive ? 0.65 : 0.2);
  jarvis.innerCageMesh.rotation.z -= delta * (isActive ? 0.42 : 0.14);

  // 3D J.A.R.V.I.S. Synaptic Neural Constellation rotation & live firing neurons
  const neuralSpeed = isThinking ? 1.25 : isSpeaking ? 0.85 : isListening ? 0.55 : 0.16;
  jarvis.neuralShellGroup.rotation.y += delta * neuralSpeed;
  jarvis.neuralShellGroup.rotation.x = Math.sin(elapsed * 0.42) * (isActive ? 0.2 : 0.08);
  jarvis.synapseLinesMat.opacity = 0.26 + smoothEnergy * 0.56;

  for (let i = 0; i < SYNAPSE_COUNT; i++) {
    const n = SYNAPSE_NODES[i];
    const pulse = 0.68 + 0.32 * Math.sin(elapsed * (3.2 + smoothEnergy * 3.5) + n.phase);
    const radialBoost = 1 + smoothEnergy * 0.1 * Math.sin(elapsed * 5.0 + n.phase);
    _dummy.position.set(n.x * radialBoost, n.y * radialBoost, n.z * radialBoost);
    _dummy.rotation.set(elapsed * 0.8 + n.phase, elapsed * 0.6, 0);
    _dummy.scale.setScalar(n.baseSize * pulse * (0.95 + smoothEnergy * 0.55));
    _dummy.updateMatrix();
    jarvis.synapseNodes.setMatrixAt(i, _dummy.matrix);
  }
  jarvis.synapseNodes.instanceMatrix.needsUpdate = true;

  // 36-Bar 360° 3D Live Equatorial Voice Spectrum Ring (subtle breath on idle)
  for (let i = 0; i < EQ_BAR_COUNT; i++) {
    const angle = (i / EQ_BAR_COUNT) * Math.PI * 2 + elapsed * (isActive ? 0.32 : 0.08);
    const eqRadius = 0.96;
    const wave =
      Math.abs(Math.sin(angle * 4 + elapsed * (isSpeaking ? 10.2 : isListening ? 5.6 : 1.8))) * 0.6 +
      Math.abs(Math.cos(angle * 7 - elapsed * (isActive ? 6.0 : 2.0))) * 0.4;
    const barScaleY = isActive
      ? 0.4 + wave * (1.45 + smoothEnergy * 2.2)
      : 0.14 + wave * 0.22;
    _dummy.position.set(Math.cos(angle) * eqRadius, 0, Math.sin(angle) * eqRadius);
    _dummy.rotation.set(0, -angle, 0);
    _dummy.scale.set(1, barScaleY, 1);
    _dummy.updateMatrix();
    jarvis.eqBars.setMatrixAt(i, _dummy.matrix);
  }
  jarvis.eqBars.instanceMatrix.needsUpdate = true;

  // Triple volumetric GLSL electric neon ribbons: serene on idle, electrifying on speaking/listening
  const waveAmpA = calm ? 0.012 : isListening ? 0.08 + smoothEnergy * 0.15 : isSpeaking ? 0.146 : isThinking ? 0.102 : 0.019;
  const waveAmpB = calm ? 0.01 : isListening ? 0.068 + smoothEnergy * 0.132 : isSpeaking ? 0.128 : isThinking ? 0.09 : 0.015;
  const waveAmpC = calm ? 0.008 : isListening ? 0.056 + smoothEnergy * 0.118 : isSpeaking ? 0.112 : isThinking ? 0.08 : 0.012;
  const waveSpeed = calm ? 0.72 : isSpeaking ? 7.6 : isThinking ? 5.8 : isListening ? 5.4 : 1.15;
  const jitterBase = calm ? 0.0 : isActive ? 0.24 : 0.025;

  jarvis.waveRibbonA.update({
    elapsed,
    energy: smoothEnergy,
    amp: waveAmpA,
    speed: waveSpeed,
    freqA: 3,
    freqB: 5,
    freqY: 2,
    phase: 0,
    electricJitter: jitterBase,
  });
  jarvis.waveRibbonB.update({
    elapsed,
    energy: smoothEnergy,
    amp: waveAmpB,
    speed: waveSpeed * 0.94,
    freqA: 4,
    freqB: 6,
    freqY: 3,
    phase: 1.6,
    tiltWave: true,
    electricJitter: jitterBase * 1.15,
  });
  jarvis.waveRibbonC.update({
    elapsed,
    energy: smoothEnergy,
    amp: waveAmpC,
    speed: waveSpeed * 1.14,
    freqA: 5,
    freqB: 8,
    freqY: 4,
    phase: 3.2,
    tiltWave: true,
    electricJitter: jitterBase * 1.3,
  });
  const ribbonRot = isActive ? 1.0 : 0.32;
  jarvis.waveRibbonA.mesh.rotation.y += delta * 0.44 * ribbonRot;
  jarvis.waveRibbonB.mesh.rotation.y -= delta * 0.36 * ribbonRot;
  jarvis.waveRibbonC.mesh.rotation.y += delta * 0.28 * ribbonRot;
  jarvis.waveRibbonC.mesh.rotation.z = -0.34 + Math.cos(elapsed * 0.5) * (isActive ? 0.22 : 0.08);

  // Subtle calm arcs on idle; bright crackling lightning bolts while speaking/listening
  jarvis.electricArcs.update(
    elapsed,
    smoothEnergy,
    isThinking ? 1.9 : isSpeaking ? 1.65 : isListening ? 1.4 : 0.42,
    arcIntensity
  );

  // Precision Multi-Axis Stark HUD Gyro-Gimbal Rotation
  const speedMult = calm ? (isActive ? 0.62 : 0.22) : isThinking ? 2.55 : isSpeaking ? 1.9 : isListening ? 1.52 : 0.4;
  jarvis.ring1Group.rotation.z += delta * 0.56 * speedMult;
  jarvis.ring1Group.rotation.x = Math.sin(elapsed * 0.52) * (isActive ? 0.36 : 0.16);
  jarvis.ring1Group.rotation.y = Math.cos(elapsed * 0.38) * (isActive ? 0.18 : 0.08);

  jarvis.ring2Group.rotation.z -= delta * 0.62 * speedMult;
  jarvis.ring2Group.rotation.y += delta * 0.28 * speedMult;
  jarvis.ring2Group.rotation.x = 0.22 + Math.sin(elapsed * 0.48 + 1.0) * (isActive ? 0.26 : 0.1);

  jarvis.ring3Group.rotation.z += delta * 0.36 * speedMult;
  jarvis.ring3Group.rotation.x = Math.cos(elapsed * 0.42) * (isActive ? 0.22 : 0.09);
  jarvis.pearlPivot.rotation.z -= delta * 1.35 * speedMult;

  // Expanding sonar ripple wave when active (soft gentle breath when idle)
  if (isActive) {
    const cycle = (elapsed * (isThinking ? 1.28 : isSpeaking ? 1.05 : 0.94)) % 1;
    jarvis.pulseHaloRing.scale.setScalar(0.88 + cycle * 1.35);
    jarvis.pulseHaloMat.opacity = (1 - cycle) * (0.48 + smoothEnergy * 0.34);
  } else {
    const idleCycle = (elapsed * 0.2) % 1;
    jarvis.pulseHaloRing.scale.setScalar(0.92 + idleCycle * 0.28);
    jarvis.pulseHaloMat.opacity = (1 - idleCycle) * 0.07;
  }

  // 24 drifting spherical starlight data sparks
  const moteSpeedScale = isActive ? 1.48 : 0.48;
  for (let i = 0; i < MOTE_COUNT; i++) {
    const m = MOTE_SEEDS[i];
    const a = m.angle + elapsed * m.speed * moteSpeedScale * (1 + smoothEnergy * 0.65);
    const el = Math.sin(elapsed * (isActive ? 0.68 : 0.34) + m.phase) * 0.72;
    const rad = m.radius * (0.9 + Math.sin(elapsed * (isActive ? 1.05 : 0.5) + m.phase) * 0.14);
    const y = Math.sin(el) * rad * 0.78;
    const xz = Math.cos(el) * rad;
    const twinkle = 0.55 + 0.45 * Math.sin(elapsed * (isActive ? 3.8 : 1.5) + m.phase);
    _dummy.position.set(Math.cos(a) * xz, y, Math.sin(a) * xz);
    _dummy.rotation.set(elapsed * (isActive ? 1.1 : 0.38) + m.phase, elapsed * 0.48, 0);
    _dummy.scale.setScalar(m.size * twinkle * (0.85 + smoothEnergy * 0.72));
    _dummy.updateMatrix();
    jarvis.lightMotes.setMatrixAt(i, _dummy.matrix);
  }
  jarvis.lightMotes.instanceMatrix.needsUpdate = true;
}
