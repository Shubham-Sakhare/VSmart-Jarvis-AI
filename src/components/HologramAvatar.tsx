import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { Box, Upload } from 'lucide-react';
import type { AssistantStatus } from '../../shared/types.ts';
import type { StoredCustomGlbRecord } from '../services/glbStorageService.ts';
import {
  buildCustomGlbSciFiField,
  updateCustomGlbSciFiField,
  type CustomGlbSciFiFieldRig,
} from '../services/customGlbSciFiField.ts';
import {
  buildJarvisNeuralCoreRig,
  updateJarvisNeuralCoreMotion,
  type JarvisCoreRig,
} from '../services/jarvisCoreBuilder.ts';
import {
  buildNeonOrb3DRig,
  updateNeonOrb3DMotion,
  type NeonOrb3DRig,
} from '../services/neonOrb3dBuilder.ts';
import { UI_THEME_HEX, type VsmartUiTheme } from '../services/uiTheme.ts';

export type BuiltInHologramStyle = 'neon_orb' | 'jarvis_core';

interface HologramAvatarProps {
  status: AssistantStatus;
  audioRms: number;
  voiceActive: boolean;
  privacyMuted: boolean;
  onClick: () => void;
  builtInStyle?: BuiltInHologramStyle;
  activeCustomGlb?: StoredCustomGlbRecord | null;
  activeClipIndex?: number;
  onClipNamesChange?: (names: string[]) => void;
  onDropGlbFile?: (file: File) => void;
  uiTheme?: VsmartUiTheme;
  calmMode?: boolean;
}

const _rimColorTarget = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat) continue;
        const std = mat as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.normalMap?.dispose();
        std.roughnessMap?.dispose();
        std.metalnessMap?.dispose();
        std.emissiveMap?.dispose();
        mat.dispose();
      }
    }
  });
}

export function HologramAvatar({
  status,
  audioRms,
  voiceActive,
  privacyMuted,
  onClick,
  builtInStyle = 'neon_orb',
  activeCustomGlb = null,
  activeClipIndex = 0,
  onClipNamesChange,
  onDropGlbFile,
  uiTheme = 'cyber_cyan',
  calmMode = false,
}: HologramAvatarProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const [isDraggingGlb, setIsDraggingGlb] = useState(false);
  const [loadingGlbName, setLoadingGlbName] = useState<string | null>(null);
  const [modelNotice, setModelNotice] = useState<string | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const loaderTimerRef = useRef<number | null>(null);

  // Mutable live state read inside the WebGL loop without resetting camera or canvas
  const liveStateRef = useRef({
    status,
    audioRms,
    voiceActive,
    privacyMuted,
    pointerX: 0,
    pointerY: 0,
    hasCustomGlb: Boolean(activeCustomGlb),
    builtInStyle,
    uiTheme,
    calmMode,
  });
  liveStateRef.current.status = status;
  liveStateRef.current.audioRms = audioRms;
  liveStateRef.current.voiceActive = voiceActive;
  liveStateRef.current.privacyMuted = privacyMuted;
  liveStateRef.current.builtInStyle = builtInStyle;
  liveStateRef.current.uiTheme = uiTheme;
  liveStateRef.current.calmMode = calmMode;

  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;
  const onClipNamesChangeRef = useRef(onClipNamesChange);
  onClipNamesChangeRef.current = onClipNamesChange;

  const loadedGlbIdRef = useRef<string | null>(null);
  const sceneApiRef = useRef<{
    loadGlbBuffer: (id: string, buffer: ArrayBuffer, fileName: string) => Promise<void>;
    clearCustomMesh: () => void;
    applyActiveVisibility: () => void;
    playClipByIndex: (idx: number) => void;
    applyCalmDpr: (calm: boolean) => void;
  } | null>(null);

  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount || typeof window === 'undefined') return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.32;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const initWidth = Math.max(240, mount.clientWidth || 440);
    const initHeight = Math.max(280, mount.clientHeight || 420);
    renderer.setSize(initWidth, initHeight, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Studio PBR environment reflections (RoomEnvironment + PMREMGenerator)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(37, initWidth / initHeight, 0.1, 60);
    camera.position.set(0, 1.18, 4.02);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.1, 0);
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.minDistance = 2.1;
    controls.maxDistance = 6.8;
    controls.minPolarAngle = Math.PI * 0.12;
    controls.maxPolarAngle = Math.PI * 0.85;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.update();

    const hemiLight = new THREE.HemisphereLight(0xd8f0ff, 0x091636, 1.32);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1e2, 2.45);
    keyLight.position.set(1.8, 3.8, 3.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.radius = 2.5;
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 14;
      keyLight.shadow.camera.left = -2.4;
      keyLight.shadow.camera.right = 2.4;
      keyLight.shadow.camera.top = 3.0;
      keyLight.shadow.camera.bottom = -1.2;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimThemeLight = new THREE.DirectionalLight(0x00f2ff, 2.65);
    rimThemeLight.position.set(-3.2, 2.5, -2.1);
    scene.add(rimThemeLight);

    const rimWarm = new THREE.DirectionalLight(0xffd7a8, 1.45);
    rimWarm.position.set(3.2, 2.0, -1.8);
    scene.add(rimWarm);

    let softboxTheme: THREE.RectAreaLight | null = null;
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softboxKey = new THREE.RectAreaLight(0xfff5ea, 3.2, 1.8, 2.4);
      softboxKey.position.set(2.2, 2.1, 2.4);
      softboxKey.lookAt(0, 1.2, 0);
      scene.add(softboxKey);

      softboxTheme = new THREE.RectAreaLight(0x22e8ff, 4.0, 1.7, 2.7);
      softboxTheme.position.set(-2.3, 1.65, 1.2);
      softboxTheme.lookAt(0, 1.15, 0);
      scene.add(softboxTheme);
    }

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const neonOrb3DRig: NeonOrb3DRig = buildNeonOrb3DRig(maxAniso);
    scene.add(neonOrb3DRig.group);

    const jarvisCoreRig: JarvisCoreRig = buildJarvisNeuralCoreRig(maxAniso);
    scene.add(jarvisCoreRig.group);

    // Floating custom .GLB/.GLTF container + glossy theme-reactive sci-fi orbital field & orbiting logo medallion
    const customStageGroup = new THREE.Group();
    customStageGroup.name = 'CustomGlbFloatingStage';
    customStageGroup.visible = false;
    scene.add(customStageGroup);

    const customModelPivot = new THREE.Group();
    customModelPivot.position.set(0, 1.08, 0);
    customStageGroup.add(customModelPivot);

    const sciFiField: CustomGlbSciFiFieldRig = buildCustomGlbSciFiField(maxAniso);
    customStageGroup.add(sciFiField.group);

    const applyActiveVisibility = () => {
      const hasCustom = liveStateRef.current.hasCustomGlb;
      const style = liveStateRef.current.builtInStyle;
      customStageGroup.visible = hasCustom;
      neonOrb3DRig.group.visible = !hasCustom && style === 'neon_orb';
      jarvisCoreRig.group.visible = !hasCustom && style === 'jarvis_core';
      controls.update();
    };

    applyActiveVisibility();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let activeCustomRoot: THREE.Object3D | null = null;
    let activeMixer: THREE.AnimationMixer | null = null;
    let activeClips: THREE.AnimationClip[] = [];
    let currentAction: THREE.AnimationAction | null = null;
    const gltfLoader = new GLTFLoader();

    const clearCustomMesh = () => {
      if (activeMixer) {
        activeMixer.stopAllAction();
        activeMixer = null;
      }
      currentAction = null;
      activeClips = [];
      if (activeCustomRoot) {
        customModelPivot.remove(activeCustomRoot);
        disposeObjectTree(activeCustomRoot);
        activeCustomRoot = null;
      }
      loadedGlbIdRef.current = null;
      liveStateRef.current.hasCustomGlb = false;
      onClipNamesChangeRef.current?.([]);
      applyActiveVisibility();
    };

    const playClipByIndex = (idx: number) => {
      if (!activeMixer || activeClips.length === 0) return;
      const safeIdx = Math.max(0, Math.min(idx, activeClips.length - 1));
      const nextAction = activeMixer.clipAction(activeClips[safeIdx]);
      if (currentAction && currentAction !== nextAction) {
        currentAction.fadeOut(0.35);
      }
      nextAction.reset().fadeIn(0.35).play();
      currentAction = nextAction;
    };

    const loadGlbBuffer = async (id: string, buffer: ArrayBuffer, fileName: string) => {
      const startTs = performance.now();
      setLoadingGlbName(fileName.replace(/\.(glb|gltf)$/i, ''));

      const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
        (resolve, reject) => {
          gltfLoader.parse(
            buffer.slice(0),
            '',
            (parsed) => resolve(parsed),
            (err) => reject(err instanceof Error ? err : new Error('Invalid GLB/GLTF file'))
          );
        }
      );

      clearCustomMesh();

      const model = gltf.scene;
      model.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = !isSoftwareGl;
          mesh.receiveShadow = !isSoftwareGl;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            const std = mat as THREE.MeshStandardMaterial;
            if (std && 'envMapIntensity' in std && std.envMapIntensity < 1.1) {
              std.envMapIntensity = 1.3;
            }
          }
        }
      });

      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      // Slightly larger heroic scale framed smoothly inside the orbiting glossy sci-fi circle & logo
      const scale = 2.18 / maxDim;
      model.scale.setScalar(scale);

      const scaledBox = new THREE.Box3().setFromObject(model);
      const scaledCenter = new THREE.Vector3();
      scaledBox.getCenter(scaledCenter);
      model.position.sub(scaledCenter);

      customModelPivot.add(model);
      activeCustomRoot = model;
      loadedGlbIdRef.current = id;
      liveStateRef.current.hasCustomGlb = true;
      applyActiveVisibility();

      if (gltf.animations && gltf.animations.length > 0) {
        activeMixer = new THREE.AnimationMixer(model);
        activeClips = gltf.animations;
        const names = gltf.animations.map((c, i) => c.name?.trim() || `Animation ${i + 1}`);
        onClipNamesChangeRef.current?.(names);
        playClipByIndex(0);
      } else {
        onClipNamesChangeRef.current?.([]);
      }

      const elapsedMs = performance.now() - startTs;
      const remainMs = Math.max(0, 750 - elapsedMs);
      if (loaderTimerRef.current) window.clearTimeout(loaderTimerRef.current);
      loaderTimerRef.current = window.setTimeout(() => {
        setLoadingGlbName(null);
        loaderTimerRef.current = null;
      }, remainMs);

      setModelNotice(
        gltf.animations.length > 0
          ? `Loaded ${fileName} (${gltf.animations.length} animations)`
          : `Loaded ${fileName}`
      );
    };

    const applyCalmDpr = (calm: boolean) => {
      const targetRatio = calm || isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      if (renderer.getPixelRatio() !== targetRatio) {
        renderer.setPixelRatio(targetRatio);
        handleResize();
      }
    };

    sceneApiRef.current = {
      loadGlbBuffer,
      clearCustomMesh,
      applyActiveVisibility,
      playClipByIndex,
      applyCalmDpr,
    };

    let disposed = false;

    const handleResize = () => {
      if (!mount || disposed) return;
      const w = Math.max(220, mount.clientWidth);
      const h = Math.max(240, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(mount);

    const clock = new THREE.Clock();
    let frameId = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      if (typeof document !== 'undefined' && document.hidden) {
        frameId = window.setTimeout(tick, 450);
        return;
      }
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const st = liveStateRef.current;

      // Sync rim light & studio softbox tint smoothly to active UI theme
      const palette = UI_THEME_HEX[st.uiTheme] ?? UI_THEME_HEX.cyber_cyan;
      _rimColorTarget.setHex(palette.primary);
      const cAlpha = 1 - Math.exp(-5.0 * delta);
      rimThemeLight.color.lerp(_rimColorTarget, cAlpha);
      if (softboxTheme) softboxTheme.color.lerp(_rimColorTarget, cAlpha);

      if (!st.hasCustomGlb && st.builtInStyle === 'neon_orb') {
        updateNeonOrb3DMotion(neonOrb3DRig, elapsed, delta, st);
      } else if (!st.hasCustomGlb && st.builtInStyle === 'jarvis_core') {
        updateJarvisNeuralCoreMotion(jarvisCoreRig, elapsed, delta, st);
      } else if (st.hasCustomGlb) {
        const floatAmp = st.calmMode ? 0.022 : 0.055;
        const offsetX = Math.sin(elapsed * (st.calmMode ? 0.35 : 0.65)) * (st.calmMode ? 0.01 : 0.022);
        const floatY = 1.08 + Math.sin(elapsed * (st.calmMode ? 0.72 : 1.32)) * floatAmp + Math.cos(elapsed * 0.66) * (st.calmMode ? 0.006 : 0.015);
        customModelPivot.position.x = offsetX;
        customModelPivot.position.y = floatY;
        customModelPivot.rotation.y = THREE.MathUtils.damp(
          customModelPivot.rotation.y,
          st.pointerX * 0.35 + Math.sin(elapsed * (st.calmMode ? 0.25 : 0.45)) * (st.calmMode ? 0.06 : 0.14),
          4.5,
          delta
        );
        customModelPivot.rotation.x = THREE.MathUtils.damp(
          customModelPivot.rotation.x,
          -st.pointerY * 0.14 + Math.cos(elapsed * 0.52) * (st.calmMode ? 0.01 : 0.022),
          4.5,
          delta
        );

        updateCustomGlbSciFiField(sciFiField, camera, elapsed, delta, offsetX, floatY, {
          status: st.status,
          audioRms: st.audioRms,
          voiceActive: st.voiceActive,
          privacyMuted: st.privacyMuted,
          uiTheme: st.uiTheme,
          calmMode: st.calmMode,
        });
      }

      if (activeMixer) {
        const speedBoost = st.calmMode
          ? 0.52
          : st.status === 'speaking'
            ? 1.25
            : st.status === 'thinking' || st.status === 'executing'
              ? 1.15
              : st.voiceActive && !st.privacyMuted
                ? 1.05 + Math.min(0.45, st.audioRms * 3.5)
                : 0.72;
        activeMixer.update(delta * speedBoost);
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else if (st.calmMode) {
        frameId = window.setTimeout(tick, 34);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      sceneApiRef.current = null;
      if (loaderTimerRef.current) window.clearTimeout(loaderTimerRef.current);
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      clearCustomMesh();
      controls.dispose();
      neonOrb3DRig.dispose();
      jarvisCoreRig.dispose();
      sciFiField.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Sync controlled built-in core model changes from TopNav dropdown
  useEffect(() => {
    liveStateRef.current.builtInStyle = builtInStyle;
    if (!activeCustomGlb) {
      sceneApiRef.current?.applyActiveVisibility();
    }
  }, [builtInStyle, activeCustomGlb]);

  // Sync controlled active custom .GLB record changes from TopNav dropdown / drag-drop
  useEffect(() => {
    const api = sceneApiRef.current;
    if (!api) return;
    if (!activeCustomGlb) {
      if (loadedGlbIdRef.current !== null) {
        api.clearCustomMesh();
      }
      return;
    }
    if (loadedGlbIdRef.current === activeCustomGlb.id) return;
    void api
      .loadGlbBuffer(activeCustomGlb.id, activeCustomGlb.buffer, activeCustomGlb.fileName)
      .catch(() => {
        setLoadingGlbName(null);
        setModelNotice('Failed to load 3D model. Try a valid .glb file.');
      });
  }, [activeCustomGlb]);

  // Sync controlled animation clip index from TopNav dropdown
  useEffect(() => {
    sceneApiRef.current?.playClipByIndex(activeClipIndex);
  }, [activeClipIndex]);

  // Adjust pixel ratio dynamically when Low-GPU / Calm Mode changes
  useEffect(() => {
    sceneApiRef.current?.applyCalmDpr(calmMode);
  }, [calmMode]);

  useEffect(() => {
    if (!modelNotice) return;
    const t = window.setTimeout(() => setModelNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [modelNotice]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    liveStateRef.current.pointerX = Math.max(-1, Math.min(1, nx));
    liveStateRef.current.pointerY = Math.max(-1, Math.min(1, ny));
  };

  const handlePointerLeave = () => {
    liveStateRef.current.pointerX = 0;
    liveStateRef.current.pointerY = 0;
    pointerDownPosRef.current = null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerDownPosRef.current;
    pointerDownPosRef.current = null;
    if (!start || privacyMuted) return;
    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    if (dist < 6) {
      onClickRef.current();
    }
  };

  const themePalette = UI_THEME_HEX[uiTheme] ?? UI_THEME_HEX.cyber_cyan;
  const isHoloActive =
    status === 'speaking' ||
    status === 'thinking' ||
    status === 'executing' ||
    status === 'transcribing' ||
    (voiceActive && !privacyMuted && (status === 'listening' || status === 'wake_armed'));

  return (
    <div
      data-testid="hologram-3d-stage"
      data-orbit-logo-mode="circle"
      data-ui-theme={uiTheme}
      data-holo-active={isHoloActive ? 'true' : 'false'}
      data-calm-mode={calmMode ? 'true' : 'false'}
      aria-label="Holographic AI Assistant"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingGlb(true);
      }}
      onDragLeave={() => setIsDraggingGlb(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingGlb(false);
        const file = e.dataTransfer.files?.[0];
        if (!file) return;
        const lower = file.name.toLowerCase();
        if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
          setModelNotice('Please drop a .glb or .gltf 3D model file');
          return;
        }
        setLoadingGlbName(file.name.replace(/\.(glb|gltf)$/i, ''));
        onDropGlbFile?.(file);
      }}
      className={`relative flex flex-col items-center w-full h-full justify-center select-none rounded-3xl transition-colors ${
        isDraggingGlb ? 'ring-2 ring-[var(--vsmart-accent)] bg-white/5' : ''
      }`}
    >
      {/* Dedicated Unobstructed Full-Height 3D WebGL Viewport (Zero Bottom Stand) */}
      <div
        role="button"
        tabIndex={privacyMuted ? -1 : 0}
        aria-label={voiceActive ? 'माइक बंद करें या बोलें' : 'VSmart से बात शुरू करें'}
        onKeyDown={(e) => {
          if (!privacyMuted && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onClick();
          }
        }}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        className="relative w-full h-full flex-1 min-h-[188px] sm:min-h-[260px] lg:min-h-[360px] xl:min-h-[430px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vsmart-accent)] rounded-2xl overflow-visible cursor-grab active:cursor-grabbing"
        title="Click to talk · Drag 360° to rotate · Drop any .GLB/.GLTF model"
      >
        {/* Theme-Synced + Electric Prismatic Neon Aurora Backdrop (Zero Hard Clipping) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-visible"
        >
          <div
            className={`absolute w-[190px] h-[190px] sm:w-[300px] sm:h-[300px] lg:w-[400px] lg:h-[400px] rounded-full blur-3xl transition-colors duration-500 ${themePalette.glowClass}`}
          />
          <div className="vsmart-holo-electric-aurora absolute w-[155px] h-[155px] sm:w-[250px] sm:h-[250px] lg:w-[330px] lg:h-[330px] rounded-full blur-[54px]" />
          <div className="vsmart-holo-electric-ring absolute w-[166px] h-[166px] sm:w-[264px] sm:h-[264px] lg:w-[348px] lg:h-[348px] rounded-full opacity-55" />
        </div>

        {/* Isolated Empty WebGL Mount Container */}
        <div
          ref={canvasMountRef}
          className={`absolute inset-0 z-10 w-full h-full transition-opacity duration-500 ${
            loadingGlbName ? 'opacity-20' : 'opacity-100'
          }`}
        />

        {/* Circular Animated VSmart AI Logo Loader during initial .GLB/.GLTF parse */}
        {loadingGlbName && (
          <div
            data-testid="glb-logo-loader"
            className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center"
          >
            <div className="relative w-40 h-40 sm:w-44 sm:h-44 flex items-center justify-center">
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full vsmart-logo-ring-glow vsmart-logo-orbit-cw"
              />
              <div
                aria-hidden="true"
                className="absolute inset-2.5 rounded-full border border-dashed border-[var(--vsmart-border)]/70 vsmart-logo-orbit-ccw"
              />
              <div className="relative w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center">
                <img
                  src="/assets/aistudio/favicon_b8874ef5.png"
                  alt="VSmart AI Logo"
                  className="w-20 h-20 sm:w-24 sm:h-24 object-contain vsmart-logo-core-breathe"
                />
              </div>
            </div>
            <p className="mt-4 text-xs font-semibold tracking-wide text-white truncate max-w-[220px]">
              {loadingGlbName}
            </p>
          </div>
        )}

        {modelNotice && !loadingGlbName && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-[#061126]/85 border border-[var(--vsmart-border)]/60 text-[11px] font-medium text-white whitespace-nowrap">
            {modelNotice}
          </div>
        )}

        {isDraggingGlb && (
          <div className="pointer-events-none absolute inset-4 z-30 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--vsmart-border)] bg-[#051026]/88 text-center px-4">
            <div className="relative w-20 h-20 flex items-center justify-center mb-3">
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full vsmart-logo-ring-glow vsmart-logo-orbit-cw"
              />
              <img
                src="/assets/aistudio/favicon_b8874ef5.png"
                alt=""
                className="w-11 h-11 object-contain vsmart-logo-core-breathe"
                aria-hidden="true"
              />
            </div>
            <Upload className="w-4 h-4 text-[var(--vsmart-accent)] mb-1" aria-hidden="true" />
            <p className="text-xs font-semibold text-white">Drop .GLB / .GLTF 3D Model</p>
            <p className="text-[11px] text-slate-300 mt-0.5">Saves to your TopBar model dropdown automatically</p>
          </div>
        )}

        {webglUnavailable && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center text-center px-4 bg-[#040E26]/90 rounded-2xl">
            <Box className="w-8 h-8 text-[var(--vsmart-accent)] mb-2" aria-hidden="true" />
            <p className="text-xs font-semibold text-white">3D WebGL Ready</p>
            <p className="text-[11px] text-slate-300 mt-1">
              Enable hardware acceleration in your browser or desktop app to view the 3D model.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
