import * as THREE from 'three';

export interface HoloWaveRibbonOptions {
  radius: number;
  halfWidth: number;
  segments?: number;
  primaryColor?: number;
  secondaryColor?: number;
  tertiaryColor?: number;
  baseOpacity?: number;
  pulseCount?: number;
  electricBoost?: number;
}

export interface HoloWaveRibbonUpdateParams {
  elapsed: number;
  energy: number;
  amp: number;
  speed: number;
  freqA?: number;
  freqB?: number;
  freqY?: number;
  phase?: number;
  tiltWave?: boolean;
  electricJitter?: number;
}

export interface HoloWaveRibbonRig {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  uniforms: {
    uTime: { value: number };
    uEnergy: { value: number };
    uOpacity: { value: number };
    uPulseCount: { value: number };
    uElectricBoost: { value: number };
    uColorPrimary: { value: THREE.Color };
    uColorSecondary: { value: THREE.Color };
    uColorTertiary: { value: THREE.Color };
  };
  update: (params: HoloWaveRibbonUpdateParams) => void;
  setColors: (
    primary: THREE.Color,
    secondary: THREE.Color,
    alpha: number,
    tertiary?: THREE.Color
  ) => void;
  dispose: () => void;
}

const RIBBON_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIBBON_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uEnergy;
  uniform float uOpacity;
  uniform float uPulseCount;
  uniform float uElectricBoost;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  uniform vec3 uColorTertiary;
  varying vec2 vUv;

  // Smooth neon prismatic spectrum helper for electric chromatic sheen
  vec3 electricSpectrum(float t) {
    return 0.54 + 0.46 * cos(6.2831853 * (t + vec3(0.0, 0.31, 0.64)));
  }

  void main() {
    // Distance from ribbon centerline (0 at center filament, 1 at outer tapered edge)
    float edgeDist = abs(vUv.y - 0.5) * 2.0;

    // Electric filament jitter along UV so the core crackles subtly like high-voltage plasma
    float tau = 6.283185307;
    float crackleOffset =
      sin(vUv.x * tau * 14.0 - uTime * 9.5) * 0.045 +
      cos(vUv.x * tau * 23.0 + uTime * 13.0) * 0.032;
    float sparkDist = abs(vUv.y - 0.5 + crackleOffset * (0.4 + uEnergy * 0.85)) * 2.0;

    // Razor-sharp incandescent white-hot core + electric secondary filament + lush aurora halo
    float coreLine = pow(max(0.0, 1.0 - edgeDist), 7.8);
    float electricLine = pow(max(0.0, 1.0 - sparkDist), 10.5) * uElectricBoost;
    float innerGlow = pow(max(0.0, 1.0 - edgeDist), 2.15);
    float softHalo = pow(max(0.0, 1.0 - edgeDist), 1.08);

    // Triple counter-traveling plasma surge packets racing around the 360° wave
    float surgeA = smoothstep(0.30, 1.0, sin(vUv.x * tau * uPulseCount - uTime * 3.4) * 0.5 + 0.5);
    float surgeB = smoothstep(0.45, 1.0, cos(vUv.x * tau * (uPulseCount + 2.0) + uTime * 2.6) * 0.5 + 0.5);
    float surgeC = smoothstep(0.72, 1.0, sin(vUv.x * tau * (uPulseCount * 2.0 + 1.0) - uTime * 6.2) * 0.5 + 0.5);
    float surge = surgeA * 0.52 + surgeB * 0.30 + surgeC * 0.42;

    // Vibrant 3-color + prismatic neon blend flowing smoothly around the wave
    float blend1 = sin(vUv.x * tau * 1.0 - uTime * 0.95) * 0.5 + 0.5;
    float blend2 = cos(vUv.x * tau * 2.0 + uTime * 1.35) * 0.5 + 0.5;
    vec3 triCol = mix(uColorPrimary, uColorSecondary, blend1);
    triCol = mix(triCol, uColorTertiary, blend2 * 0.62);
    vec3 rainbow = electricSpectrum(vUv.x * 1.5 - uTime * 0.18 + (vUv.y - 0.5) * 0.25);
    vec3 baseCol = mix(triCol, rainbow, 0.34 * uElectricBoost + surgeC * 0.22);

    // Incandescent electric-white hot core + subtle chromatic rim dispersion
    vec3 col = mix(baseCol, vec3(0.96, 1.0, 1.0), clamp(coreLine * (0.72 + uEnergy * 0.24) + electricLine * 0.65, 0.0, 1.0));
    col *= 1.18 + surge * (0.52 + uEnergy * 0.62);

    float energyBoost = 0.86 + uEnergy * 0.6;
    float alpha = (coreLine * 0.96 + electricLine * 0.72 + innerGlow * 0.54 + softHalo * 0.22)
      * (0.64 + surge * 0.48)
      * uOpacity
      * energyBoost;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

/**
 * Builds a volumetric, double-sided glowing 3D electric neon wave ribbon using a custom
 * GLSL triangle strip shader with multi-color prismatic plasma surges & crackling filament core.
 */
export function buildHoloWaveRibbon(options: HoloWaveRibbonOptions): HoloWaveRibbonRig {
  const {
    radius,
    halfWidth,
    segments = 144,
    primaryColor = 0x00f7ff,
    secondaryColor = 0xff2ee6,
    tertiaryColor = 0x00ffa6,
    baseOpacity = 0.94,
    pulseCount = 3,
    electricBoost = 1.0,
  } = options;

  const vertCount = (segments + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const baseIdx = i * 2;
    uvs[baseIdx * 2] = u;
    uvs[baseIdx * 2 + 1] = 0;
    uvs[(baseIdx + 1) * 2] = u;
    uvs[(baseIdx + 1) * 2 + 1] = 1;

    if (i < segments) {
      const a = baseIdx;
      const b = baseIdx + 1;
      const c = baseIdx + 2;
      const d = baseIdx + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);

  const uniforms = {
    uTime: { value: 0 },
    uEnergy: { value: 0.25 },
    uOpacity: { value: baseOpacity },
    uPulseCount: { value: pulseCount },
    uElectricBoost: { value: electricBoost },
    uColorPrimary: { value: new THREE.Color(primaryColor) },
    uColorSecondary: { value: new THREE.Color(secondaryColor) },
    uColorTertiary: { value: new THREE.Color(tertiaryColor) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: RIBBON_VERTEX,
    fragmentShader: RIBBON_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;

  const update = (params: HoloWaveRibbonUpdateParams) => {
    const {
      elapsed,
      energy,
      amp,
      speed,
      freqA = 4,
      freqB = 7,
      freqY = 3,
      phase = 0,
      tiltWave = false,
      electricJitter = 0.0,
    } = params;

    uniforms.uTime.value = elapsed;
    uniforms.uEnergy.value = energy;

    const tau = Math.PI * 2;
    const widthScale = 0.88 + energy * 0.72;

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const theta = u * tau;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Multi-harmonic organic fluid wave + optional crisp electric harmonic ripple
      const hA = Math.sin(theta * freqA + elapsed * speed + phase);
      const hB = Math.cos(theta * freqB - elapsed * speed * 1.32 + phase * 1.4);
      const hC = Math.sin(theta * (freqA + freqB) * 0.5 + elapsed * speed * 0.84);
      const hElec =
        electricJitter > 0
          ? Math.sin(theta * 15 - elapsed * speed * 2.8 + phase) *
            Math.cos(theta * 21 + elapsed * 7.2) *
            electricJitter
          : 0;
      const combined = hA * 0.48 + hB * 0.34 + hC * 0.18 + hElec;

      const rad = radius + combined * amp;
      const yBase =
        Math.sin(theta * freqY - elapsed * (speed * 0.58) + phase) * amp * (tiltWave ? 1.25 : 0.96) +
        Math.cos(theta * (freqY + 2) + elapsed * (speed * 0.38)) * amp * 0.34 +
        hElec * amp * 0.65;

      // Dynamic ribbon thickness breathes thicker along glowing crests
      const crestThick = 0.76 + Math.abs(combined) * 0.84;
      const hw = halfWidth * widthScale * crestThick;

      // Radial flare on edges creates dramatic 3D glossy ribbon curl from every camera angle
      const rFlare = hw * 0.38;
      const idx = i * 6;

      positions[idx] = cosT * (rad - rFlare);
      positions[idx + 1] = yBase - hw;
      positions[idx + 2] = sinT * (rad - rFlare);

      positions[idx + 3] = cosT * (rad + rFlare);
      positions[idx + 4] = yBase + hw;
      positions[idx + 5] = sinT * (rad + rFlare);
    }

    posAttr.needsUpdate = true;
  };

  // Seed initial geometry immediately so frame 0 renders cleanly even in SSR / snapshot tests
  update({ elapsed: 0, energy: 0.28, amp: 0.048, speed: 2.2 });

  const setColors = (
    primary: THREE.Color,
    secondary: THREE.Color,
    alpha: number,
    tertiary?: THREE.Color
  ) => {
    uniforms.uColorPrimary.value.lerp(primary, alpha);
    uniforms.uColorSecondary.value.lerp(secondary, alpha);
    if (tertiary) {
      uniforms.uColorTertiary.value.lerp(tertiary, alpha);
    }
  };

  const dispose = () => {
    geometry.dispose();
    material.dispose();
  };

  return { mesh, material, uniforms, update, setColors, dispose };
}
