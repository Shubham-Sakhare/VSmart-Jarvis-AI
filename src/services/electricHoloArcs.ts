import * as THREE from 'three';

export interface ElectricArcFieldOptions {
  baseRadius: number;
  arcCount?: number;
  pointsPerArc?: number;
  jitterAmp?: number;
  colors?: number[];
}

export interface ElectricArcFieldRig {
  group: THREE.Group;
  update: (elapsed: number, energy: number, speedMult?: number, intensity?: number) => void;
  setPalette: (c1: THREE.Color, c2: THREE.Color, c3: THREE.Color, alpha: number) => void;
  dispose: () => void;
}

interface ArcSeed {
  latA: number;
  lonA: number;
  latB: number;
  lonB: number;
  speed: number;
  phase: number;
  radiusOffset: number;
  colorSlot: 0 | 1 | 2;
  line: THREE.Line;
  pos: Float32Array;
  posAttr: THREE.BufferAttribute;
  mat: THREE.LineBasicMaterial;
}

const DEFAULT_ELECTRIC_COLORS = [0x00f7ff, 0xff2ee6, 0x00ffa6, 0x8b5cf6, 0xffde38];

const _tmpColor = new THREE.Color();

/**
 * Generates animated multi-color crackling 3D electric lightning plasma arcs
 * wrapping organically across the surface of a spherical hologram core.
 * Zero per-frame GC allocations; full clean disposal.
 */
export function buildElectricArcField(options: ElectricArcFieldOptions): ElectricArcFieldRig {
  const {
    baseRadius,
    arcCount = 8,
    pointsPerArc = 26,
    jitterAmp = 0.085,
    colors = DEFAULT_ELECTRIC_COLORS,
  } = options;

  const group = new THREE.Group();
  group.name = 'ElectricPlasmaArcField';

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const arcs: ArcSeed[] = [];

  for (let i = 0; i < arcCount; i++) {
    const pos = new Float32Array(pointsPerArc * 3);
    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(pos, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geos.push(geo);

    const mat = new THREE.LineBasicMaterial({
      color: colors[i % colors.length],
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    mats.push(mat);

    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    line.renderOrder = 10;
    group.add(line);

    const seed = i * 1.6180339;
    arcs.push({
      latA: Math.sin(seed * 2.1) * 0.92,
      lonA: (i / arcCount) * Math.PI * 2,
      latB: Math.cos(seed * 3.3) * 0.92,
      lonB: (i / arcCount) * Math.PI * 2 + 1.15 + (i % 3) * 0.35,
      speed: 0.52 + (i % 4) * 0.16,
      phase: seed * 3.14,
      radiusOffset: (i % 3 === 0 ? 0.06 : i % 3 === 1 ? 0.14 : 0.22),
      colorSlot: (i % 3) as 0 | 1 | 2,
      line,
      pos,
      posAttr,
      mat,
    });
  }

  const update = (elapsed: number, energy: number, speedMult = 1.0, intensity = 1.0) => {
    const flickerRate = 4.5 + intensity * (14 + energy * 18);
    const flickerClock = Math.floor(elapsed * flickerRate);

    for (let aIdx = 0; aIdx < arcs.length; aIdx++) {
      const arc = arcs[aIdx];
      // Show only a few soft arcs when idle; ignite all arcs on speaking/listening
      const idleGate = intensity < 0.35 && aIdx % 2 === 1 ? 0.22 : 1.0;
      const burstWave = Math.sin(elapsed * (1.4 + intensity * (1.8 + energy * 2.8)) + arc.phase * 1.7);
      const visibility = Math.max(0.14, Math.pow(burstWave * 0.5 + 0.5, 1.35));
      arc.mat.opacity = (0.14 + intensity * (0.28 + energy * 0.52)) * visibility * idleGate;

      const drift = elapsed * arc.speed * (0.18 + intensity * 0.38) * speedMult;
      const lat1 = arc.latA * 0.95 + Math.sin(drift + arc.phase) * (0.14 + intensity * 0.2);
      const lon1 = arc.lonA + drift * 0.72;
      const lat2 = arc.latB * 0.95 + Math.cos(drift * 0.85 + arc.phase) * (0.14 + intensity * 0.2);
      const lon2 = arc.lonB + drift * 0.48 + Math.sin(elapsed * 0.5 + arc.phase) * (0.16 + intensity * 0.22);

      const ax = Math.cos(lat1) * Math.cos(lon1);
      const ay = Math.sin(lat1);
      const az = Math.cos(lat1) * Math.sin(lon1);

      const bx = Math.cos(lat2) * Math.cos(lon2);
      const by = Math.sin(lat2);
      const bz = Math.cos(lat2) * Math.sin(lon2);

      for (let i = 0; i < pointsPerArc; i++) {
        const t = i / (pointsPerArc - 1);
        // Slerp-like spherical interpolation normalized outward to hug the holographic orb
        let x = ax + (bx - ax) * t;
        let y = ay + (by - ay) * t;
        let z = az + (bz - az) * t;
        const len = Math.hypot(x, y, z) || 1;
        x /= len;
        y /= len;
        z /= len;

        // Taper jitter strictly to 0 at endpoints so arcs arc cleanly from pole to pole
        const env = Math.sin(t * Math.PI);
        const h1 = Math.sin(t * 23.0 + flickerClock * 1.73 + arc.phase * 5.0);
        const h2 = Math.cos(t * 31.0 - flickerClock * 2.11 + aIdx * 3.7);
        const h3 = Math.sin(t * 17.0 + elapsed * 14.0 + arc.phase);
        const amp = jitterAmp * env * (0.75 + energy * 1.35);

        const r =
          baseRadius +
          arc.radiusOffset * (0.55 + env * 0.75) +
          (h1 * 0.52 + h2 * 0.3 + h3 * 0.18) * amp;

        // Slight tangential electric zig-zag perpendicular to arc path
        const perpX = -z;
        const perpZ = x;
        const zig = h2 * amp * 0.55;

        const idx = i * 3;
        arc.pos[idx] = x * r + perpX * zig;
        arc.pos[idx + 1] = y * r + h1 * amp * 0.45;
        arc.pos[idx + 2] = z * r + perpZ * zig;
      }

      arc.posAttr.needsUpdate = true;
    }
  };

  // Pre-seed initial electric bolt positions so frame 0 renders immediately
  update(0, 0.35, 1.0);

  const setPalette = (c1: THREE.Color, c2: THREE.Color, c3: THREE.Color, alpha: number) => {
    for (let i = 0; i < arcs.length; i++) {
      const arc = arcs[i];
      if (arc.colorSlot === 0) _tmpColor.copy(c1);
      else if (arc.colorSlot === 1) _tmpColor.copy(c2);
      else _tmpColor.copy(c3);
      arc.mat.color.lerp(_tmpColor, alpha);
    }
  };

  const dispose = () => {
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
  };

  return { group, update, setPalette, dispose };
}
