import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { AssistantStatus } from '../../shared/types.ts';

export interface VSmartHologramRig {
  root: THREE.Group;
  heroPivot: THREE.Group;
  builtInSuit: THREE.Group;
  customModelMount: THREE.Group;
  headRig: THREE.Group;
  leftArmRig: THREE.Group;
  rightArmRig: THREE.Group;
  leftForearmRig: THREE.Group;
  rightForearmRig: THREE.Group;
  torsoGroup: THREE.Group;
  reactorCoreGroup: THREE.Group;
  orbitalRingGroup: THREE.Group;
  orbitSpherePivot: THREE.Group;
  hudRingOuter: THREE.Mesh;
  hudRingInner: THREE.Mesh;
  spectrumBars: THREE.InstancedMesh;
  particles: THREE.InstancedMesh;
  pedestalCoreMat: THREE.MeshStandardMaterial;
  visorMat: THREE.MeshStandardMaterial;
  reactorMat: THREE.MeshStandardMaterial;
  accentLight: THREE.PointLight;
  dispose: () => void;
}

const SPECTRUM_COUNT = 24;
const PARTICLE_COUNT = 28;

// Pre-allocated animation scratch objects (zero per-frame GC allocations)
const _dummy = new THREE.Object3D();
const _targetColor = new THREE.Color();
const _cyanColor = new THREE.Color(0x22f3ff);
const _magentaColor = new THREE.Color(0xec4899);
const _goldColor = new THREE.Color(0xffb020);
const _blueColor = new THREE.Color(0x38bdf8);

const PARTICLE_SEEDS = Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
  angle: (i / PARTICLE_COUNT) * Math.PI * 2 + (i % 3) * 0.27,
  radius: 0.72 + ((i * 37) % 100) / 160,
  speed: 0.34 + ((i * 19) % 100) / 220,
  phase: ((i * 53) % 100) / 100,
  size: 0.016 + ((i * 13) % 10) * 0.0022,
}));

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
    grad.addColorStop(0, 'rgba(34, 243, 255, 0.55)');
    grad.addColorStop(0.42, 'rgba(37, 99, 235, 0.35)');
    grad.addColorStop(0.75, 'rgba(4, 8, 27, 0.45)');
    grad.addColorStop(1, 'rgba(4, 8, 27, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBrushedArmorTexture(
  baseHex: string,
  highlightHex: string,
  gridHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, highlightHex);
    grad.addColorStop(0.55, baseHex);
    grad.addColorStop(1, '#09153a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle brushed titanium micro-grain
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 256; y += 3) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }

    // Subtle hexagonal armored panel seams
    ctx.strokeStyle = gridHex;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(10, 10, 236, 236);
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createBeveledPlateGeometry(
  points: Array<[number, number]>,
  depth: number,
  bevelSize = 0.025
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  points.forEach(([x, y], idx) => {
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness: bevelSize,
  });
  geo.center();
  return geo;
}

/**
 * Builds the articulated 3D VSmart Iron-Man Hologram + 3D Emitter Stage.
 * Pivot is grounded at y = 0 so the pedestal rests cleanly on the stage floor.
 */
export function buildVSmartHologramRig(maxAnisotropy: number): VSmartHologramRig {
  const root = new THREE.Group();
  root.name = 'VSmartHologramRoot';

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMaterials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    t.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
    disposableTextures.push(t);
    return t;
  };

  // Procedural PBR textures
  const blueArmorTex = trackTex(createBrushedArmorTexture('#1d4ed8', '#38bdf8', 'rgba(103,248,255,0.22)'));
  const goldTrimTex = trackTex(createBrushedArmorTexture('#ff7a18', '#ffe14d', 'rgba(236,72,153,0.26)'));
  const shadowTex = trackTex(createContactShadowTexture());

  // Varied roughness/metalness PBR materials matching VSmart Logo palette
  const suitBlueMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1e60e8,
      map: blueArmorTex,
      metalness: 0.88,
      roughness: 0.22,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
      emissive: 0x07245e,
      emissiveIntensity: 0.35,
    })
  );

  const undersuitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b1437,
      metalness: 0.35,
      roughness: 0.64,
    })
  );

  const goldFaceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffa624,
      map: goldTrimTex,
      metalness: 0.94,
      roughness: 0.18,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      emissive: 0x5c1842,
      emissiveIntensity: 0.22,
    })
  );

  const magentaTrimMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xec4899,
      metalness: 0.78,
      roughness: 0.28,
      emissive: 0xb81d75,
      emissiveIntensity: 0.45,
    })
  );

  const visorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9efaff,
      emissive: 0x22f3ff,
      emissiveIntensity: 2.2,
      roughness: 0.12,
      metalness: 0.1,
    })
  );

  const reactorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x22f3ff,
      emissiveIntensity: 2.4,
      roughness: 0.1,
      metalness: 0.1,
    })
  );

  const pedestalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0d1b44,
      metalness: 0.85,
      roughness: 0.28,
      clearcoat: 0.5,
    })
  );

  const pedestalCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x67f8ff,
      emissive: 0x22f3ff,
      emissiveIntensity: 1.8,
      roughness: 0.15,
      metalness: 0.15,
    })
  );

  const holoRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x22f3ff,
      emissiveIntensity: 1.35,
      metalness: 0.5,
      roughness: 0.2,
      transparent: true,
      opacity: 0.82,
    })
  );

  const holoGoldRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffb020,
      emissive: 0xff7a18,
      emissiveIntensity: 1.2,
      metalness: 0.65,
      roughness: 0.24,
      transparent: true,
      opacity: 0.78,
    })
  );

  // ==========================================================
  // 1. PURE FLOATING HOLOGRAPHIC FIELD (ZERO PHYSICAL STAND)
  // ==========================================================
  const pedestalGroup = new THREE.Group();
  pedestalGroup.name = 'FloatingHologramField';
  root.add(pedestalGroup);

  // Subtle floating quantum horizon rings (only visible for Suit / Custom GLB; hidden for JARVIS Core)
  const hudRingOuter = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.18, 0.012, 10, 64)),
    holoRingMat
  );
  hudRingOuter.rotation.x = Math.PI / 2;
  hudRingOuter.position.y = 0.08;
  pedestalGroup.add(hudRingOuter);

  const hudRingInner = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.96, 0.01, 10, 56)),
    holoGoldRingMat
  );
  hudRingInner.rotation.x = Math.PI / 2;
  hudRingInner.position.y = 0.14;
  pedestalGroup.add(hudRingInner);

  // 24-Bar 3D InstancedMesh Radial Audio Spectrum Ring (used by VSmart Suit & Custom GLB)
  const spectrumBarGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.2, 0.032));
  const spectrumBarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22f3ff,
      emissive: 0x22f3ff,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.3,
    })
  );
  const spectrumBars = new THREE.InstancedMesh(spectrumBarGeo, spectrumBarMat, SPECTRUM_COUNT);
  spectrumBars.frustumCulled = false;
  spectrumBars.name = 'AudioSpectrumBars';
  for (let i = 0; i < SPECTRUM_COUNT; i++) {
    const col = i % 3 === 0 ? _cyanColor : i % 3 === 1 ? _goldColor : _magentaColor;
    spectrumBars.setColorAt(i, col);
  }
  if (spectrumBars.instanceColor) spectrumBars.instanceColor.needsUpdate = true;
  pedestalGroup.add(spectrumBars);

  // Floating Quantum Stardust Particles Orbiting Mid-Air (InstancedMesh)
  const particleGeo = trackGeo(new THREE.OctahedronGeometry(1, 0));
  const particleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x67f8ff,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const particles = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_COUNT);
  particles.frustumCulled = false;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    particles.setColorAt(i, i % 3 === 0 ? _cyanColor : i % 3 === 1 ? _goldColor : _magentaColor);
  }
  if (particles.instanceColor) particles.instanceColor.needsUpdate = true;
  root.add(particles);

  // Keep shadowTex unused reference clean (disposed via trackTex)
  void shadowTex;

  // ==========================================================
  // 2. FLOATING HERO PIVOT (HOLDS BUILT-IN SUIT OR CUSTOM GLB)
  // ==========================================================
  const heroPivot = new THREE.Group();
  heroPivot.name = 'HeroFloatingPivot';
  heroPivot.position.y = 0.48;
  root.add(heroPivot);

  const customModelMount = new THREE.Group();
  customModelMount.name = 'CustomGlbMount';
  customModelMount.visible = false;
  heroPivot.add(customModelMount);

  const builtInSuit = new THREE.Group();
  builtInSuit.name = 'VSmartIronManSuit';
  heroPivot.add(builtInSuit);

  // Dynamic accent point light near chest core
  const accentLight = new THREE.PointLight(0x22f3ff, 2.4, 5.5, 1.8);
  accentLight.position.set(0, 1.05, 0.72);
  heroPivot.add(accentLight);

  // --- TORSO ASSEMBLY ---
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'TorsoAssembly';
  torsoGroup.position.y = 0.78;
  builtInSuit.add(torsoGroup);

  // Waist / Pelvis Thruster Base (tapered holographic bust core)
  const waistCore = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.28, 0.16, 0.36, 8)),
    undersuitMat
  );
  waistCore.position.y = -0.34;
  torsoGroup.add(waistCore);

  // Abdominal armored rib plates
  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(
      trackGeo(
        createBeveledPlateGeometry(
          [
            [-0.22 + i * 0.02, -0.035],
            [0.22 - i * 0.02, -0.035],
            [0.26 - i * 0.02, 0.035],
            [-0.26 + i * 0.02, 0.035],
          ],
          0.18,
          0.015
        )
      ),
      i === 1 ? goldFaceMat : suitBlueMat
    );
    rib.position.set(0, -0.14 - i * 0.095, 0.08);
    rib.castShadow = true;
    torsoGroup.add(rib);
  }

  // Sculpted Heroic Chest Armor (Iron-Man Angular Pectoral Plates)
  const chestCore = new THREE.Mesh(
    trackGeo(
      createBeveledPlateGeometry(
        [
          [-0.32, -0.16],
          [0.32, -0.16],
          [0.44, 0.24],
          [0.22, 0.36],
          [-0.22, 0.36],
          [-0.44, 0.24],
        ],
        0.34,
        0.04
      )
    ),
    suitBlueMat
  );
  chestCore.position.set(0, 0.16, 0);
  chestCore.castShadow = true;
  torsoGroup.add(chestCore);

  // Left & Right Pectoral Accent Wing Plates
  const leftPec = new THREE.Mesh(
    trackGeo(
      createBeveledPlateGeometry(
        [
          [-0.18, -0.1],
          [0.14, -0.04],
          [0.18, 0.14],
          [-0.14, 0.12],
        ],
        0.08,
        0.02
      )
    ),
    goldFaceMat
  );
  leftPec.position.set(-0.22, 0.22, 0.19);
  leftPec.rotation.y = -0.22;
  torsoGroup.add(leftPec);

  const rightPec = new THREE.Mesh(
    trackGeo(
      createBeveledPlateGeometry(
        [
          [-0.14, -0.04],
          [0.18, -0.1],
          [0.14, 0.12],
          [-0.18, 0.14],
        ],
        0.08,
        0.02
      )
    ),
    goldFaceMat
  );
  rightPec.position.set(0.22, 0.22, 0.19);
  rightPec.rotation.y = 0.22;
  torsoGroup.add(rightPec);

  // Back Jetpack / Stabilizer Fins
  const backPack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.42, 0.44, 0.18)),
    undersuitMat
  );
  backPack.position.set(0, 0.2, -0.22);
  torsoGroup.add(backPack);

  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(
      trackGeo(
        createBeveledPlateGeometry(
          [
            [0, -0.16],
            [0.24 * side, -0.06],
            [0.18 * side, 0.22],
            [0, 0.18],
          ],
          0.04,
          0.012
        )
      ),
      side < 0 ? suitBlueMat : magentaTrimMat
    );
    fin.position.set(0.18 * side, 0.26, -0.28);
    fin.rotation.y = -0.35 * side;
    torsoGroup.add(fin);
  }

  // Collar Armor Frame
  const collar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.22, 0.045, 10, 24)),
    undersuitMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.44, 0);
  torsoGroup.add(collar);

  // --- ICONIC VSMART ARC REACTOR CORE ---
  const reactorCoreGroup = new THREE.Group();
  reactorCoreGroup.name = 'VSmartArcReactor';
  reactorCoreGroup.position.set(0, 0.18, 0.23);
  torsoGroup.add(reactorCoreGroup);

  const reactorBezel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.155, 0.17, 0.05, 6)),
    undersuitMat
  );
  reactorBezel.rotation.x = Math.PI / 2;
  reactorCoreGroup.add(reactorBezel);

  const reactorGlowDisc = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.115, 0.115, 0.058, 24)),
    reactorMat
  );
  reactorGlowDisc.rotation.x = Math.PI / 2;
  reactorCoreGroup.add(reactorGlowDisc);

  // VSmart signature "V" emblem embedded on the Arc Reactor
  const vLeftBlade = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.028, 0.13, 0.025)),
    suitBlueMat
  );
  vLeftBlade.position.set(-0.032, 0.005, 0.036);
  vLeftBlade.rotation.z = 0.42;
  reactorCoreGroup.add(vLeftBlade);

  const vRightBlade = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.028, 0.13, 0.025)),
    magentaTrimMat
  );
  vRightBlade.position.set(0.032, 0.005, 0.036);
  vRightBlade.rotation.z = -0.42;
  reactorCoreGroup.add(vRightBlade);

  // --- ARTICULATED NECK & IRON-MAN HELMET HEAD RIG ---
  const headRig = new THREE.Group();
  headRig.name = 'ArticulatedHeadRig';
  headRig.position.set(0, 0.56, 0.02);
  torsoGroup.add(headRig);

  const neckCyl = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 0.18, 16)),
    undersuitMat
  );
  neckCyl.position.y = -0.02;
  headRig.add(neckCyl);

  // Outer Cobalt-Titanium Helmet Dome
  const helmetDome = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.27, 28, 24)),
    suitBlueMat
  );
  helmetDome.scale.set(0.92, 1.12, 1.02);
  helmetDome.position.set(0, 0.25, -0.01);
  helmetDome.castShadow = true;
  headRig.add(helmetDome);

  // Crown Center Ridge
  const crownCrest = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.08, 0.11, 0.36)),
    undersuitMat
  );
  crownCrest.position.set(0, 0.49, 0.01);
  headRig.add(crownCrest);

  const crownNeonStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.024, 0.028, 0.26)),
    visorMat
  );
  crownNeonStrip.position.set(0, 0.545, 0.04);
  headRig.add(crownNeonStrip);

  // Iconic Angular Iron-Man Faceplate (Brushed Gold-Orange-Magenta)
  const faceplate = new THREE.Mesh(
    trackGeo(
      createBeveledPlateGeometry(
        [
          [-0.16, 0.21],
          [-0.06, 0.24],
          [-0.035, 0.17],
          [0.035, 0.17],
          [0.06, 0.24],
          [0.16, 0.21],
          [0.2, 0.02],
          [0.15, -0.17],
          [0.08, -0.24],
          [-0.08, -0.24],
          [-0.15, -0.17],
          [-0.2, 0.02],
        ],
        0.1,
        0.022
      )
    ),
    goldFaceMat
  );
  faceplate.position.set(0, 0.23, 0.2);
  faceplate.castShadow = true;
  headRig.add(faceplate);

  // Sculpted Cobalt Chin Guard
  const chinGuard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.16, 0.08, 0.11)),
    suitBlueMat
  );
  chinGuard.position.set(0, 0.04, 0.23);
  headRig.add(chinGuard);

  // Glowing Slit Visor Eyes (Left & Right)
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.115, 0.042, 0.03)),
      undersuitMat
    );
    socket.position.set(0.085 * side, 0.255, 0.265);
    socket.rotation.z = -0.16 * side;
    socket.rotation.y = 0.18 * side;
    headRig.add(socket);

    const eyeGlow = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.098, 0.026, 0.034)),
      visorMat
    );
    eyeGlow.position.set(0.085 * side, 0.255, 0.272);
    eyeGlow.rotation.z = -0.16 * side;
    eyeGlow.rotation.y = 0.18 * side;
    headRig.add(eyeGlow);

    // Side Ear Comm Pods
    const earPod = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.06, 16)),
      undersuitMat
    );
    earPod.rotation.z = Math.PI / 2;
    earPod.position.set(0.255 * side, 0.23, 0);
    headRig.add(earPod);

    const earGlow = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.044, 0.011, 8, 20)),
      side < 0 ? visorMat : magentaTrimMat
    );
    earGlow.rotation.y = Math.PI / 2;
    earGlow.position.set(0.286 * side, 0.23, 0);
    headRig.add(earGlow);
  }

  // Mouth Vocal Visor Bar
  const mouthBar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.1, 0.016, 0.028)),
    visorMat
  );
  mouthBar.position.set(0, 0.075, 0.282);
  headRig.add(mouthBar);

  // --- ARTICULATED SHOULDERS, UPPER ARMS & FOREARM REPULSORS ---
  function buildArm(side: -1 | 1): { armRig: THREE.Group; forearmRig: THREE.Group } {
    const armRig = new THREE.Group();
    armRig.name = side < 0 ? 'LeftArmRig' : 'RightArmRig';
    armRig.position.set(0.52 * side, 0.34, 0);

    // Sculpted Shoulder Pauldron
    const pauldron = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.19, 20, 16)),
      suitBlueMat
    );
    pauldron.scale.set(1.1, 0.92, 1.05);
    pauldron.castShadow = true;
    armRig.add(pauldron);

    const pauldronTrim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.22, 0.06, 0.24)),
      side < 0 ? goldFaceMat : magentaTrimMat
    );
    pauldronTrim.position.set(0.06 * side, 0.09, 0.03);
    pauldronTrim.rotation.z = -0.32 * side;
    armRig.add(pauldronTrim);

    // Upper Arm (Bicep)
    const upperArm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.1, 0.088, 0.36, 14)),
      undersuitMat
    );
    upperArm.position.set(0.06 * side, -0.22, 0);
    armRig.add(upperArm);

    const bicepPlate = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.116, 0.1, 0.22, 10)),
      suitBlueMat
    );
    bicepPlate.position.set(0.06 * side, -0.22, 0.01);
    armRig.add(bicepPlate);

    // Elbow & Articulated Forearm Gauntlet
    const forearmRig = new THREE.Group();
    forearmRig.name = side < 0 ? 'LeftForearmRig' : 'RightForearmRig';
    forearmRig.position.set(0.07 * side, -0.4, 0);
    armRig.add(forearmRig);

    const elbowJoint = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.086, 14, 12)),
      goldFaceMat
    );
    forearmRig.add(elbowJoint);

    const gauntlet = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.105, 0.076, 0.34, 12)),
      suitBlueMat
    );
    gauntlet.position.set(0, -0.19, 0.04);
    gauntlet.rotation.x = -0.22;
    gauntlet.castShadow = true;
    forearmRig.add(gauntlet);

    // Glowing Palm Repulsor Node
    const repulsorPalm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.054, 0.054, 0.032, 16)),
      visorMat
    );
    repulsorPalm.position.set(0, -0.37, 0.11);
    repulsorPalm.rotation.x = Math.PI / 2 - 0.35;
    forearmRig.add(repulsorPalm);

    torsoGroup.add(armRig);
    return { armRig, forearmRig };
  }

  const { armRig: leftArmRig, forearmRig: leftForearmRig } = buildArm(-1);
  const { armRig: rightArmRig, forearmRig: rightForearmRig } = buildArm(1);

  // --- SIGNATURE 3D VSMART TILTED ORBITAL RING & GLIDING ENERGY SPHERE ---
  const orbitalRingGroup = new THREE.Group();
  orbitalRingGroup.name = 'VSmartOrbitalRing';
  orbitalRingGroup.position.set(0, 0.94, 0);
  orbitalRingGroup.rotation.set(0.48, 0, -0.32);
  heroPivot.add(orbitalRingGroup);

  const mainOrbitTrack = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.06, 0.022, 12, 72)),
    holoRingMat
  );
  mainOrbitTrack.rotation.x = Math.PI / 2;
  orbitalRingGroup.add(mainOrbitTrack);

  const orbitSpherePivot = new THREE.Group();
  orbitalRingGroup.add(orbitSpherePivot);

  const orbitEnergySphere = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.085, 20, 16)),
    reactorMat
  );
  orbitEnergySphere.position.set(1.06, 0, 0);
  orbitSpherePivot.add(orbitEnergySphere);

  const orbitHaloRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.13, 0.012, 8, 24)),
    magentaTrimMat
  );
  orbitHaloRing.position.set(1.06, 0, 0);
  orbitSpherePivot.add(orbitHaloRing);

  const dispose = () => {
    for (const g of disposableGeometries) g.dispose();
    for (const m of disposableMaterials) m.dispose();
    for (const t of disposableTextures) t.dispose();
  };

  return {
    root,
    heroPivot,
    builtInSuit,
    customModelMount,
    headRig,
    leftArmRig,
    rightArmRig,
    leftForearmRig,
    rightForearmRig,
    torsoGroup,
    reactorCoreGroup,
    orbitalRingGroup,
    orbitSpherePivot,
    hudRingOuter,
    hudRingInner,
    spectrumBars,
    particles,
    pedestalCoreMat,
    visorMat,
    reactorMat,
    accentLight,
    dispose,
  };
}

/**
 * Updates per-frame articulated movement, audio spectrum bars, rising particles,
 * and responsive head/arm/reactor kinematics with zero GC allocations.
 */
export function updateVSmartHologramMotion(
  rig: VSmartHologramRig,
  elapsed: number,
  delta: number,
  state: {
    status: AssistantStatus;
    audioRms: number;
    voiceActive: boolean;
    privacyMuted: boolean;
    pointerX: number;
    pointerY: number;
    hasCustomGlb: boolean;
  }
): void {
  const isListening =
    state.voiceActive && !state.privacyMuted && (state.status === 'listening' || state.status === 'wake_armed');
  const isSpeaking = state.status === 'speaking';
  const isThinking =
    state.status === 'thinking' || state.status === 'executing' || state.status === 'transcribing';

  const energy = isListening
    ? Math.min(1, 0.32 + state.audioRms * 9.5)
    : isSpeaking
      ? 0.72 + Math.abs(Math.sin(elapsed * 9.2)) * 0.28
      : isThinking
        ? 0.72
        : 0.2;

  // Target accent color by live assistant state
  if (isListening) _targetColor.copy(_cyanColor);
  else if (isSpeaking) _targetColor.copy(_magentaColor);
  else if (isThinking) _targetColor.copy(_goldColor);
  else _targetColor.copy(_blueColor);

  const dampAlpha = 1 - Math.exp(-6 * Math.min(delta, 0.1));
  rig.visorMat.emissive.lerp(_targetColor, dampAlpha);
  rig.reactorMat.emissive.lerp(_targetColor, dampAlpha);
  rig.pedestalCoreMat.emissive.lerp(_targetColor, dampAlpha);
  rig.accentLight.color.lerp(_targetColor, dampAlpha);

  rig.visorMat.emissiveIntensity = THREE.MathUtils.damp(
    rig.visorMat.emissiveIntensity,
    isListening || isSpeaking ? 2.8 + energy * 1.4 : isThinking ? 2.4 : 1.7,
    8,
    delta
  );
  rig.reactorMat.emissiveIntensity = THREE.MathUtils.damp(
    rig.reactorMat.emissiveIntensity,
    1.8 + energy * 2.2,
    9,
    delta
  );
  rig.accentLight.intensity = THREE.MathUtils.damp(
    rig.accentLight.intensity,
    2.0 + energy * 2.4,
    7,
    delta
  );

  // 1. Floating Hover & Subtle Hero Breath
  const hoverAmp = isSpeaking ? 0.065 : isListening ? 0.055 : 0.042;
  const hoverSpeed = isThinking ? 2.8 : isSpeaking ? 2.4 : 1.45;
  const targetHeroY = 0.48 + Math.sin(elapsed * hoverSpeed) * hoverAmp;
  rig.heroPivot.position.y = THREE.MathUtils.damp(rig.heroPivot.position.y, targetHeroY, 7, delta);

  // Gentle torso sway (works for both built-in suit & custom GLB!)
  const targetHeroRotY =
    state.pointerX * 0.28 +
    (isThinking ? Math.sin(elapsed * 1.2) * 0.22 : Math.sin(elapsed * 0.65) * 0.09);
  rig.heroPivot.rotation.y = THREE.MathUtils.damp(rig.heroPivot.rotation.y, targetHeroRotY, 4.5, delta);

  if (!state.hasCustomGlb) {
    // 2. Living Articulated Head Tracking + Expressive Voice Movement
    const headLookY =
      state.pointerX * 0.34 +
      (isSpeaking
        ? Math.sin(elapsed * 3.1) * 0.14
        : isListening
          ? Math.sin(elapsed * 1.6) * 0.08
          : Math.sin(elapsed * 0.8) * 0.16);
    const headLookX =
      -state.pointerY * 0.22 +
      (isSpeaking
        ? Math.sin(elapsed * 5.6) * 0.075
        : isListening
          ? -0.06 + Math.sin(elapsed * 2.2) * 0.03
          : isThinking
            ? -0.1 + Math.sin(elapsed * 1.5) * 0.05
            : Math.sin(elapsed * 1.1) * 0.035);
    const headRollZ = isListening
      ? 0.085 + Math.sin(elapsed * 1.8) * 0.03
      : isThinking
        ? -0.075
        : Math.sin(elapsed * 0.9) * 0.03;

    rig.headRig.rotation.y = THREE.MathUtils.damp(rig.headRig.rotation.y, headLookY, 6, delta);
    rig.headRig.rotation.x = THREE.MathUtils.damp(rig.headRig.rotation.x, headLookX, 6, delta);
    rig.headRig.rotation.z = THREE.MathUtils.damp(rig.headRig.rotation.z, headRollZ, 5, delta);

    // 3. Chest Breathing + Arc Reactor Energy Pulse
    const breathScale = 1 + Math.sin(elapsed * 2.1) * 0.014 + energy * 0.025;
    rig.torsoGroup.scale.set(
      THREE.MathUtils.damp(rig.torsoGroup.scale.x, breathScale, 8, delta),
      1,
      THREE.MathUtils.damp(rig.torsoGroup.scale.z, breathScale, 8, delta)
    );
    const reactorPulse = 1 + energy * 0.16;
    rig.reactorCoreGroup.scale.setScalar(
      THREE.MathUtils.damp(rig.reactorCoreGroup.scale.x, reactorPulse, 10, delta)
    );

    // 4. Expressive Iron-Man Arm & Forearm Repulsor Gestures
    const leftShoulderZ = isSpeaking
      ? -0.24 - Math.sin(elapsed * 3.4) * 0.12
      : isListening
        ? -0.22 - energy * 0.12
        : isThinking
          ? -0.18
          : -0.12 - Math.sin(elapsed * 1.3) * 0.04;
    const rightShoulderZ = isSpeaking
      ? 0.24 + Math.cos(elapsed * 3.1) * 0.14
      : isListening
        ? 0.22 + energy * 0.12
        : isThinking
          ? 0.26
          : 0.12 + Math.sin(elapsed * 1.3) * 0.04;

    const leftShoulderX = isSpeaking
      ? -0.28 + Math.sin(elapsed * 4.2) * 0.14
      : isThinking
        ? -0.32
        : -0.06;
    const rightShoulderX = isSpeaking
      ? -0.32 + Math.cos(elapsed * 3.8) * 0.16
      : isListening
        ? -0.18
        : isThinking
          ? -0.45
          : -0.06;

    rig.leftArmRig.rotation.z = THREE.MathUtils.damp(rig.leftArmRig.rotation.z, leftShoulderZ, 6, delta);
    rig.rightArmRig.rotation.z = THREE.MathUtils.damp(rig.rightArmRig.rotation.z, rightShoulderZ, 6, delta);
    rig.leftArmRig.rotation.x = THREE.MathUtils.damp(rig.leftArmRig.rotation.x, leftShoulderX, 6, delta);
    rig.rightArmRig.rotation.x = THREE.MathUtils.damp(rig.rightArmRig.rotation.x, rightShoulderX, 6, delta);

    const leftElbowX = isSpeaking
      ? -0.42 - Math.abs(Math.sin(elapsed * 4.5)) * 0.22
      : isThinking
        ? -0.52
        : -0.18;
    const rightElbowX = isSpeaking
      ? -0.48 - Math.abs(Math.cos(elapsed * 4.1)) * 0.26
      : isListening
        ? -0.34 - energy * 0.14
        : isThinking
          ? -0.68
          : -0.18;

    rig.leftForearmRig.rotation.x = THREE.MathUtils.damp(rig.leftForearmRig.rotation.x, leftElbowX, 7, delta);
    rig.rightForearmRig.rotation.x = THREE.MathUtils.damp(rig.rightForearmRig.rotation.x, rightElbowX, 7, delta);
  }

  // 5. Rotating Orbital Ring, Gliding VSmart Sphere & Dual Counter-Rotating HUD Rings
  const orbitSpeed = isThinking ? 2.6 : isSpeaking ? 1.85 : isListening ? 1.35 : 0.72;
  rig.orbitSpherePivot.rotation.y += delta * orbitSpeed;
  rig.orbitalRingGroup.rotation.y = Math.sin(elapsed * 0.55) * 0.25;
  rig.hudRingOuter.rotation.z += delta * (isThinking ? 0.95 : 0.32);
  rig.hudRingInner.rotation.z -= delta * (isSpeaking || isThinking ? 1.2 : 0.45);

  // 6. 24-Bar 3D Live Radial Audio Spectrum Ring
  for (let i = 0; i < SPECTRUM_COUNT; i++) {
    const angle = (i / SPECTRUM_COUNT) * Math.PI * 2 + elapsed * 0.25;
    const wave = 0.5 + 0.5 * Math.sin(elapsed * (isSpeaking ? 9.5 : 6.2) + i * 0.75);
    const heightScale = isListening
      ? 0.45 + energy * (1.2 + wave * 2.1)
      : isSpeaking
        ? 0.55 + wave * 2.2
        : isThinking
          ? 0.45 + wave * 1.15
          : 0.25 + wave * 0.35;

    const r = 1.06;
    _dummy.position.set(Math.cos(angle) * r, 0.28 + heightScale * 0.11, Math.sin(angle) * r);
    _dummy.rotation.set(0, -angle, 0);
    _dummy.scale.set(1, heightScale, 1);
    _dummy.updateMatrix();
    rig.spectrumBars.setMatrixAt(i, _dummy.matrix);
  }
  rig.spectrumBars.instanceMatrix.needsUpdate = true;

  // 7. Rising Volumetric Energy Particles
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const seed = PARTICLE_SEEDS[i];
    const progress = (seed.phase + elapsed * seed.speed * (1 + energy * 0.8)) % 1;
    const angle = seed.angle + elapsed * 0.4;
    const radius = seed.radius * (1 - progress * 0.18);
    const y = 0.28 + progress * 2.15;
    const s = seed.size * Math.sin(progress * Math.PI) * (0.9 + energy * 0.65);

    _dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    _dummy.rotation.set(elapsed + i, elapsed * 0.7, 0);
    _dummy.scale.setScalar(Math.max(0.001, s));
    _dummy.updateMatrix();
    rig.particles.setMatrixAt(i, _dummy.matrix);
  }
  rig.particles.instanceMatrix.needsUpdate = true;
}

/**
 * Exports a 3D VSmart Hologram object as a real binary `.glb` file.
 * Safely clones and converts any custom ShaderMaterial meshes to standard PBR emissive materials
 * so GLTFExporter always generates a 100% standards-compliant `.glb`.
 */
export async function exportVSmartHologramGlb(sourceObject: THREE.Object3D): Promise<Blob> {
  const exportRoot = new THREE.Group();
  exportRoot.name = sourceObject.name || 'VSmartHologram';

  const cloned = sourceObject.clone(true);
  const toRemove: THREE.Object3D[] = [];
  const tempMaterials: THREE.Material[] = [];

  cloned.traverse((child) => {
    if ((child as THREE.Sprite).isSprite || (child as THREE.Light).isLight) {
      toRemove.push(child);
      return;
    }
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh.material) {
      const mat = mesh.material as THREE.Material;
      if ((mat as THREE.ShaderMaterial).isShaderMaterial) {
        const fallback = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x22f3ff,
          emissiveIntensity: 1.4,
          metalness: 0.4,
          roughness: 0.2,
          transparent: true,
          opacity: 0.72,
        });
        tempMaterials.push(fallback);
        mesh.material = fallback;
      }
    }
  });

  for (const obj of toRemove) {
    obj.parent?.remove(obj);
  }
  exportRoot.add(cloned);

  try {
    const exporter = new GLTFExporter();
    const binary = await exporter.parseAsync(exportRoot, { binary: true });
    if (binary instanceof ArrayBuffer) {
      return new Blob([binary], { type: 'model/gltf-binary' });
    }
    return new Blob([JSON.stringify(binary)], { type: 'model/gltf+json' });
  } finally {
    for (const m of tempMaterials) m.dispose();
  }
}
