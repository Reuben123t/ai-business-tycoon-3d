'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Mail,
  ArrowUpCircle,
  TrendingUp,
  Cpu,
  Trophy,
  Compass,
  Sparkles,
} from 'lucide-react';
import { getBusinessDefinition } from '@/lib/sim/catalog';
import type { BusinessTypeId, StationId, UpgradesState } from '@/lib/sim/types';

export interface BusinessScene3DProps {
  businessType: BusinessTypeId;
  businessName: string;
  customFocus?: string | null;
  businessLevel: number;
  cash: number;
  reputation: number;
  upgrades: UpgradesState;
  activeStation: StationId | null;
  unreadEmailsCount: number;
  onSelectStation: (station: StationId) => void;
}

type CameraPresetId = 'overview' | 'email' | 'investments' | 'automation';

interface CameraPreset {
  id: CameraPresetId;
  label: string;
  azimuth: number;
  elevation: number;
  distance: number;
  target: [number, number, number];
}

const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'overview',
    label: 'Overview',
    azimuth: 0.65,
    elevation: 0.56,
    distance: 15.5,
    target: [0, 1.2, 0],
  },
  {
    id: 'email',
    label: 'Email Desk',
    azimuth: -0.78,
    elevation: 0.48,
    distance: 9.5,
    target: [-4.2, 1.1, 2.8],
  },
  {
    id: 'investments',
    label: 'Market',
    azimuth: 0.85,
    elevation: 0.48,
    distance: 9.8,
    target: [4.4, 1.2, 2.6],
  },
  {
    id: 'automation',
    label: 'AI Core',
    azimuth: 2.35,
    elevation: 0.52,
    distance: 10.2,
    target: [3.8, 1.4, -3.4],
  },
];

const STATION_META: Record<
  StationId,
  {
    title: string;
    subtitle: string;
    pos: [number, number, number];
    color: string;
    azimuth: number;
  }
> = {
  email: {
    title: 'Inbox Terminal',
    subtitle: 'Fake Email App',
    pos: [-4.2, 0, 2.8],
    color: '#38bdf8',
    azimuth: -0.78,
  },
  upgrades: {
    title: 'Ops Console',
    subtitle: 'Business Upgrades',
    pos: [-4.0, 0, -3.2],
    color: '#34d399',
    azimuth: -2.2,
  },
  investments: {
    title: 'Market Vault',
    subtitle: 'Investments',
    pos: [4.4, 0, 2.6],
    color: '#a855f7',
    azimuth: 0.85,
  },
  automation: {
    title: 'AI Core',
    subtitle: 'BYOK Automation',
    pos: [3.8, 0, -3.4],
    color: '#22d3ee',
    azimuth: 2.35,
  },
  leaderboard: {
    title: 'Hall of Fame',
    subtitle: 'Leaderboard',
    pos: [0, 0, 5.2],
    color: '#fbbf24',
    azimuth: 0.05,
  },
};

function createGridTexture(primaryHex: string, floorHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = floorHex;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = primaryHex;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 2;
    const step = 32;
    for (let i = 0; i <= 512; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 508, 508);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 6);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createSignTexture(
  title: string,
  subtitle: string,
  accentHex: string,
  bgHex = '#09111f'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 192);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 176);

    ctx.fillStyle = accentHex;
    ctx.fillRect(24, 24, 10, 144);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    const clippedTitle = title.length > 22 ? `${title.slice(0, 21)}…` : title;
    ctx.fillText(clippedTitle, 52, 74);

    ctx.fillStyle = accentHex;
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    const clippedSub = subtitle.length > 32 ? `${subtitle.slice(0, 31)}…` : subtitle;
    ctx.fillText(clippedSub, 52, 126);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createStationLabelTexture(
  title: string,
  subtitle: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 110;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 320, 110);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.beginPath();
    ctx.roundRect(6, 6, 308, 98, 16);
    ctx.fill();

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(6, 6, 308, 98, 16);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 160, 44);

    ctx.fillStyle = accentHex;
    ctx.font = '600 17px system-ui, -apple-system, sans-serif';
    ctx.fillText(subtitle, 160, 76);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        const std = mat as THREE.MeshStandardMaterial & { map?: THREE.Texture | null };
        if (std.map) std.map.dispose();
        mat.dispose();
      }
    }
    if (obj instanceof THREE.Sprite) {
      obj.material.map?.dispose();
      obj.material.dispose();
    }
  });
}

function probeWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    const probe = document.createElement('canvas');
    const gl2 = probe.getContext('webgl2', { failIfMajorPerformanceCaveat: false });
    if (gl2) return true;
    const gl1 =
      probe.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
      probe.getContext('experimental-webgl');
    return Boolean(gl1);
  } catch {
    return false;
  }
}

export default function BusinessScene3D({
  businessType,
  businessName,
  customFocus,
  businessLevel,
  upgrades,
  activeStation,
  unreadEmailsCount,
  onSelectStation,
}: BusinessScene3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [webglAvailable, setWebglAvailable] = useState<boolean>(() => probeWebGLSupport());
  const [hoveredStation, setHoveredStation] = useState<StationId | null>(null);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('overview');

  const onSelectStationRef = useRef(onSelectStation);
  onSelectStationRef.current = onSelectStation;

  const activeStationRef = useRef<StationId | null>(activeStation);
  activeStationRef.current = activeStation;

  const sceneRefs = useRef<{
    scene: THREE.Scene | null;
    worldGroup: THREE.Group | null;
    dynamicGroup: THREE.Group | null;
    stationGroups: Map<StationId, THREE.Group>;
    stationRings: Map<StationId, THREE.Mesh>;
    hitMeshes: THREE.Mesh[];
    animatedDrones: THREE.Object3D[];
    animatedCore: THREE.Object3D[];
    cameraGoal: {
      azimuth: number;
      elevation: number;
      distance: number;
      target: THREE.Vector3;
    };
  }>({
    scene: null,
    worldGroup: null,
    dynamicGroup: null,
    stationGroups: new Map(),
    stationRings: new Map(),
    hitMeshes: [],
    animatedDrones: [],
    animatedCore: [],
    cameraGoal: {
      azimuth: CAMERA_PRESETS[0].azimuth,
      elevation: CAMERA_PRESETS[0].elevation,
      distance: CAMERA_PRESETS[0].distance,
      target: new THREE.Vector3(...CAMERA_PRESETS[0].target),
    },
  });

  // Core renderer + camera + interaction loop (mounted once if WebGL is supported)
  useEffect(() => {
    if (!webglAvailable) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglAvailable(false);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 160);

    const worldGroup = new THREE.Group();
    const dynamicGroup = new THREE.Group();
    worldGroup.add(dynamicGroup);
    scene.add(worldGroup);

    const refs = sceneRefs.current;
    refs.scene = scene;
    refs.worldGroup = worldGroup;
    refs.dynamicGroup = dynamicGroup;

    // Ambient starfield / data dust
    const particleCount = 160;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const angle = (i / particleCount) * Math.PI * 2 * 5;
      const radius = 6 + (i % 14) * 1.15;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = 1.2 + ((i * 7) % 10) * 0.9;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0x7dd3fc,
      size: 0.11,
      transparent: true,
      opacity: 0.55,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // Camera spherical orbit state
    const currentCam = {
      azimuth: CAMERA_PRESETS[0].azimuth,
      elevation: CAMERA_PRESETS[0].elevation,
      distance: CAMERA_PRESETS[0].distance,
      target: new THREE.Vector3(...CAMERA_PRESETS[0].target),
    };

    const syncSize = () => {
      const width = Math.max(container.clientWidth, 1);
      const height = Math.max(container.clientHeight, 1);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    syncSize();

    const resizeObserver = new ResizeObserver(() => {
      syncSize();
    });
    resizeObserver.observe(container);

    // Pointer drag orbit + raycast click/hover
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDragging = false;
    let movedDistance = 0;
    let lastX = 0;
    let lastY = 0;

    const updatePointerNdc = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const pickStation = (): StationId | null => {
      const hitMeshes = sceneRefs.current.hitMeshes;
      if (hitMeshes.length === 0) return null;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const sid = hits[0].object.userData.stationId as StationId | undefined;
        return sid ?? null;
      }
      return null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      isDragging = true;
      movedDistance = 0;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const handlePointerMove = (e: PointerEvent) => {
      updatePointerNdc(e.clientX, e.clientY);
      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        movedDistance += Math.abs(dx) + Math.abs(dy);
        lastX = e.clientX;
        lastY = e.clientY;

        sceneRefs.current.cameraGoal.azimuth -= dx * 0.0065;
        sceneRefs.current.cameraGoal.elevation = Math.max(
          0.18,
          Math.min(1.22, sceneRefs.current.cameraGoal.elevation + dy * 0.0055)
        );
      } else {
        const picked = pickStation();
        setHoveredStation((prev) => (prev === picked ? prev : picked));
        canvas.style.cursor = picked ? 'pointer' : 'grab';
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      if (movedDistance < 8) {
        updatePointerNdc(e.clientX, e.clientY);
        const picked = pickStation();
        if (picked) {
          const meta = STATION_META[picked];
          sceneRefs.current.cameraGoal.target.set(meta.pos[0] * 0.65, 1.2, meta.pos[2] * 0.65);
          sceneRefs.current.cameraGoal.distance = 11.2;
          sceneRefs.current.cameraGoal.azimuth = meta.azimuth;
          onSelectStationRef.current(picked);
        }
      }
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      sceneRefs.current.cameraGoal.distance = Math.max(
        6.5,
        Math.min(26, sceneRefs.current.cameraGoal.distance + e.deltaY * 0.01)
      );
    };

    canvas.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('wheel', handleWheel, { passive: false });

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      // Smooth camera interpolation
      const goal = sceneRefs.current.cameraGoal;
      currentCam.azimuth += (goal.azimuth - currentCam.azimuth) * 0.08;
      currentCam.elevation += (goal.elevation - currentCam.elevation) * 0.08;
      currentCam.distance += (goal.distance - currentCam.distance) * 0.08;
      currentCam.target.lerp(goal.target, 0.08);

      const cosEl = Math.cos(currentCam.elevation);
      camera.position.set(
        currentCam.target.x + Math.sin(currentCam.azimuth) * cosEl * currentCam.distance,
        currentCam.target.y + Math.sin(currentCam.elevation) * currentCam.distance,
        currentCam.target.z + Math.cos(currentCam.azimuth) * cosEl * currentCam.distance
      );
      camera.lookAt(currentCam.target);

      // Animate centerpiece elements & AI drones
      for (let i = 0; i < sceneRefs.current.animatedCore.length; i++) {
        const item = sceneRefs.current.animatedCore[i];
        item.rotation.y = elapsed * (0.35 + i * 0.12);
        if (item.userData.floatBase !== undefined) {
          item.position.y =
            (item.userData.floatBase as number) + Math.sin(elapsed * 1.8 + i) * 0.14;
        }
      }

      for (let i = 0; i < sceneRefs.current.animatedDrones.length; i++) {
        const drone = sceneRefs.current.animatedDrones[i];
        const radius = (drone.userData.orbitRadius as number) ?? 3.6;
        const speed = (drone.userData.orbitSpeed as number) ?? 0.9;
        const phase = (drone.userData.orbitPhase as number) ?? 0;
        const baseY = (drone.userData.baseY as number) ?? 3.2;
        const angle = elapsed * speed + phase;
        drone.position.set(
          Math.cos(angle) * radius,
          baseY + Math.sin(elapsed * 2.2 + phase) * 0.25,
          Math.sin(angle) * radius
        );
        drone.rotation.y = -angle;
      }

      // Subtle pulse on active/hovered station rings
      sceneRefs.current.stationRings.forEach((ring, sid) => {
        const isSelected = activeStationRef.current === sid;
        const pulse = isSelected
          ? 1.15 + Math.sin(elapsed * 4.5) * 0.08
          : 1 + Math.sin(elapsed * 2.1) * 0.03;
        ring.scale.set(pulse, pulse, 1);
      });

      particles.rotation.y = elapsed * 0.025;
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('wheel', handleWheel);

      disposeObjectTree(scene);
      renderer.dispose();

      refs.scene = null;
      refs.worldGroup = null;
      refs.dynamicGroup = null;
      refs.hitMeshes = [];
      refs.animatedDrones = [];
      refs.animatedCore = [];
      refs.stationGroups.clear();
      refs.stationRings.clear();
    };
  }, [webglAvailable]);

  // Rebuild business-specific architecture & upgrade visuals whenever state changes
  useEffect(() => {
    const scene = sceneRefs.current.scene;
    const dynamicGroup = sceneRefs.current.dynamicGroup;
    if (!scene || !dynamicGroup || !webglAvailable) return;

    // Clear previous dynamic children cleanly
    while (dynamicGroup.children.length > 0) {
      const child = dynamicGroup.children[0];
      dynamicGroup.remove(child);
      disposeObjectTree(child);
    }
    sceneRefs.current.hitMeshes = [];
    sceneRefs.current.animatedDrones = [];
    sceneRefs.current.animatedCore = [];
    sceneRefs.current.stationGroups.clear();
    sceneRefs.current.stationRings.clear();

    const def = getBusinessDefinition(businessType);
    const primaryColor = new THREE.Color(def.themeColors.primary);
    const accentColor = new THREE.Color(def.themeColors.accent);
    const skyColor = new THREE.Color(def.themeColors.sky);

    scene.background = skyColor;
    scene.fog = new THREE.FogExp2(def.themeColors.sky, 0.022);

    // Lighting tailored to business palette
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.72);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(10, 16, 10);
    const rimLight = new THREE.PointLight(primaryColor, 3.8, 28);
    rimLight.position.set(-6, 6, -6);
    const accentLight = new THREE.PointLight(accentColor, 3.2, 26);
    accentLight.position.set(6, 5, 6);
    dynamicGroup.add(ambient, keyLight, rimLight, accentLight);

    // Procedural grid floor + circular plaza
    const gridTex = createGridTexture(def.themeColors.primary, def.themeColors.floor);
    const floorMat = new THREE.MeshStandardMaterial({
      map: gridTex,
      roughness: 0.72,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 0.35, 48), floorMat);
    floor.position.y = -0.2;
    dynamicGroup.add(floor);

    const plazaRingMat = new THREE.MeshStandardMaterial({
      color: primaryColor,
      emissive: primaryColor,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    const plazaRing = new THREE.Mesh(new THREE.RingGeometry(6.8, 7.05, 64), plazaRingMat);
    plazaRing.rotation.x = -Math.PI / 2;
    plazaRing.position.y = 0.01;
    dynamicGroup.add(plazaRing);

    // Central Architectural Centerpiece per businessType
    const centerGroup = new THREE.Group();
    const basePlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.7, 0.45, 8),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.6,
        roughness: 0.35,
      })
    );
    basePlinth.position.y = 0.22;
    centerGroup.add(basePlinth);

    const primaryMat = new THREE.MeshStandardMaterial({
      color: primaryColor,
      emissive: primaryColor,
      emissiveIntensity: 0.35,
      metalness: 0.55,
      roughness: 0.25,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 0.5,
      metalness: 0.65,
      roughness: 0.2,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.38,
      metalness: 0.85,
      roughness: 0.12,
    });

    if (businessType === 'software') {
      // SaaS Studio: twin server monoliths + glowing floating code cube
      for (const x of [-0.95, 0.95]) {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.5, 0.85), new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.3 }));
        rack.position.set(x, 1.5, 0);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.1, 0.9), primaryMat);
        strip.position.set(x, 1.5, 0);
        centerGroup.add(rack, strip);
      }
      const codeCube = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), accentMat);
      codeCube.position.set(0, 3.2, 0);
      codeCube.userData.floatBase = 3.2;
      centerGroup.add(codeCube);
      sceneRefs.current.animatedCore.push(codeCube);
    } else if (businessType === 'finance') {
      // Trading floor: glass ticker spire + spinning financial ring
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.1, 3.1, 6), glassMat);
      spire.position.y = 1.9;
      const tickerRing = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.08, 12, 40), accentMat);
      tickerRing.position.y = 2.4;
      tickerRing.rotation.x = Math.PI / 2.4;
      centerGroup.add(spire, tickerRing);
      sceneRefs.current.animatedCore.push(tickerRing);
    } else if (businessType === 'investments') {
      // Hedge penthouse: holographic portfolio globe + tilted orbital ring
      const globe = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.05, 1),
        new THREE.MeshStandardMaterial({
          color: primaryColor,
          emissive: primaryColor,
          emissiveIntensity: 0.45,
          wireframe: true,
        })
      );
      globe.position.y = 2.45;
      globe.userData.floatBase = 2.45;
      const orbit = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.06, 10, 48), accentMat);
      orbit.position.y = 2.45;
      orbit.rotation.x = 1.1;
      centerGroup.add(globe, orbit);
      sceneRefs.current.animatedCore.push(globe, orbit);
    } else if (businessType === 'bank') {
      // Commercial bank: classical columns + heavy octagonal vault door + bullion
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.25, 2.7, 12),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 })
        );
        col.position.set(Math.cos(a) * 1.55, 1.6, Math.sin(a) * 1.55);
        centerGroup.add(col);
      }
      const vaultBody = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.55, 12), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 }));
      vaultBody.rotation.x = Math.PI / 2;
      vaultBody.position.set(0, 1.85, 0);
      const vaultWheel = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 8, 24), accentMat);
      vaultWheel.position.set(0, 1.85, 0.32);
      centerGroup.add(vaultBody, vaultWheel);
      sceneRefs.current.animatedCore.push(vaultWheel);
    } else if (businessType === 'college') {
      // Academic quad: clocktower spire + illuminated knowledge pyramid
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 2.8, 1.3),
        new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.65 })
      );
      tower.position.y = 1.75;
      const spireRoof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.35, 4), accentMat);
      spireRoof.position.y = 3.8;
      spireRoof.rotation.y = Math.PI / 4;
      const clockDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 20), new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 0.55 }));
      clockDisc.rotation.x = Math.PI / 2;
      clockDisc.position.set(0, 2.55, 0.68);
      centerGroup.add(tower, spireRoof, clockDisc);
    } else if (businessType === 'ai_lab') {
      // Neural core chamber: suspended glowing octahedron + twin cooling pylons
      const neuralCore = new THREE.Mesh(new THREE.OctahedronGeometry(1.0, 1), primaryMat);
      neuralCore.position.y = 2.5;
      neuralCore.userData.floatBase = 2.5;
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.06, 10, 42), accentMat);
      ringA.position.y = 2.5;
      ringA.rotation.x = Math.PI / 3;
      centerGroup.add(neuralCore, ringA);
      sceneRefs.current.animatedCore.push(neuralCore, ringA);
    } else {
      // Custom modular venture HQ
      const hub = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), primaryMat);
      hub.position.y = 2.35;
      hub.userData.floatBase = 2.35;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.07, 10, 36), accentMat);
      ring.position.y = 2.35;
      ring.rotation.x = Math.PI / 2.2;
      centerGroup.add(hub, ring);
      sceneRefs.current.animatedCore.push(hub, ring);
    }

    dynamicGroup.add(centerGroup);

    // Dynamic Infrastructure Progression (tiers 0..5 -> structural expansion wings & pillars)
    const infraTier = Math.max(0, Math.min(5, upgrades.infrastructure));
    for (let i = 0; i < infraTier; i++) {
      const angle = (i / 5) * Math.PI * 2 + 0.35;
      const dist = 5.6 + (i % 2) * 0.9;
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 1.8 + i * 0.45, 0.75),
        new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          metalness: 0.55,
          roughness: 0.35,
        })
      );
      pillar.position.set(Math.cos(angle) * dist, (1.8 + i * 0.45) / 2, Math.sin(angle) * dist);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 0.84), primaryMat);
      cap.position.set(pillar.position.x, 1.8 + i * 0.45 + 0.08, pillar.position.z);
      dynamicGroup.add(pillar, cap);
    }
    if (infraTier >= 2) {
      const mezzanineRing = new THREE.Mesh(
        new THREE.TorusGeometry(3.25, 0.09, 10, 48),
        new THREE.MeshStandardMaterial({
          color: primaryColor,
          emissive: primaryColor,
          emissiveIntensity: 0.25 + infraTier * 0.08,
          metalness: 0.6,
          roughness: 0.3,
        })
      );
      mezzanineRing.rotation.x = Math.PI / 2;
      mezzanineRing.position.y = 1.45 + infraTier * 0.15;
      dynamicGroup.add(mezzanineRing);
    }

    // Dynamic Talent Progression (tiers 0..5 -> glowing workstations + stylized team avatars)
    const talentTier = Math.max(0, Math.min(5, upgrades.talent));
    for (let i = 0; i < talentTier; i++) {
      const angle = (i / 5) * Math.PI * 2 - 0.6;
      const r = 3.2;
      const deskGroup = new THREE.Group();
      deskGroup.position.set(Math.cos(angle) * r, 0, Math.sin(angle) * r);
      deskGroup.lookAt(0, 0, 0);

      const desk = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.55, 0.5),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 })
      );
      desk.position.y = 0.28;
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.32, 0.05),
        accentMat
      );
      screen.position.set(0, 0.72, 0.12);
      const avatarBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.18, 0.5, 10),
        primaryMat
      );
      avatarBody.position.set(0, 0.45, -0.35);
      const avatarHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
      );
      avatarHead.position.set(0, 0.82, -0.35);
      deskGroup.add(desk, screen, avatarBody, avatarHead);
      dynamicGroup.add(deskGroup);
    }

    // Dynamic Marketing Progression (holographic signboard showing business name & level)
    const marketingTier = Math.max(0, Math.min(5, upgrades.marketing));
    const subLabel = customFocus
      ? `${def.name} • ${customFocus}`
      : `${def.name} • Lv.${businessLevel}`;
    const signTex = createSignTexture(businessName, subLabel, def.themeColors.primary);
    const signWidth = 3.8 + marketingTier * 0.28;
    const signHeight = 1.4 + marketingTier * 0.1;
    const signMat = new THREE.MeshBasicMaterial({
      map: signTex,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
    });
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(signWidth, signHeight), signMat);
    signMesh.position.set(0, 4.65 + infraTier * 0.1, -3.2);
    dynamicGroup.add(signMesh);

    if (marketingTier > 0) {
      for (const sideX of [-2.4, 2.4]) {
        const beacon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.12, 4.2, 8),
          accentMat
        );
        beacon.position.set(sideX, 2.1, -3.2);
        dynamicGroup.add(beacon);
      }
    }

    // Dynamic Automation Progression (orbital glowing AI drones)
    const autoTier = Math.max(0, Math.min(5, upgrades.automation));
    const droneCount = 1 + autoTier; // always show at least 1 scout drone, scale up to 6
    for (let i = 0; i < droneCount; i++) {
      const drone = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        autoTier > 0 ? accentMat : primaryMat
      );
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.04, 8, 20), primaryMat);
      halo.rotation.x = Math.PI / 2;
      drone.add(core, halo);
      drone.userData.orbitRadius = 2.6 + (i % 3) * 0.95;
      drone.userData.orbitSpeed = 0.75 + i * 0.16;
      drone.userData.orbitPhase = (i / droneCount) * Math.PI * 2;
      drone.userData.baseY = 3.1 + (i % 2) * 0.7;
      dynamicGroup.add(drone);
      sceneRefs.current.animatedDrones.push(drone);
    }

    // Build the 5 Interactive Raycasted Stations
    (Object.keys(STATION_META) as StationId[]).forEach((sid) => {
      const meta = STATION_META[sid];
      const stColor = new THREE.Color(meta.color);
      const isSelected = activeStation === sid;
      const isHovered = hoveredStation === sid;

      const group = new THREE.Group();
      group.position.set(meta.pos[0], 0, meta.pos[2]);

      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 1.05, 0.32, 16),
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          metalness: 0.65,
          roughness: 0.3,
        })
      );
      pedestal.position.y = 0.16;

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.15, 32),
        new THREE.MeshStandardMaterial({
          color: stColor,
          emissive: stColor,
          emissiveIntensity: isSelected ? 1.1 : isHovered ? 0.85 : 0.45,
          side: THREE.DoubleSide,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;

      const iconMat = new THREE.MeshStandardMaterial({
        color: stColor,
        emissive: stColor,
        emissiveIntensity: isSelected ? 0.95 : isHovered ? 0.75 : 0.45,
        metalness: 0.5,
        roughness: 0.25,
      });

      let iconMesh: THREE.Mesh;
      if (sid === 'email') {
        iconMesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.18), iconMat);
      } else if (sid === 'upgrades') {
        iconMesh = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.0, 6), iconMat);
      } else if (sid === 'investments') {
        iconMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), iconMat);
      } else if (sid === 'automation') {
        iconMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), iconMat);
      } else {
        iconMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.3, 0.95, 8), iconMat);
      }
      iconMesh.position.y = 1.05;
      iconMesh.userData.floatBase = 1.05;
      sceneRefs.current.animatedCore.push(iconMesh);

      const labelTex = createStationLabelTexture(
        meta.title,
        sid === 'email' && unreadEmailsCount > 0
          ? `${unreadEmailsCount} Unread`
          : meta.subtitle,
        meta.color
      );
      const spriteMat = new THREE.SpriteMaterial({
        map: labelTex,
        transparent: true,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.set(0, 2.25, 0);
      sprite.scale.set(2.45, 0.84, 1);

      // Generous invisible hitbox for smooth raycast clicking
      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.25, 1.25, 2.6, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 1.3;
      hitMesh.userData.stationId = sid;

      group.add(pedestal, ring, iconMesh, sprite, hitMesh);
      dynamicGroup.add(group);
      sceneRefs.current.stationGroups.set(sid, group);
      sceneRefs.current.stationRings.set(sid, ring);
      sceneRefs.current.hitMeshes.push(hitMesh);
    });
  }, [
    webglAvailable,
    businessType,
    businessName,
    customFocus,
    businessLevel,
    upgrades,
    activeStation,
    hoveredStation,
    unreadEmailsCount,
  ]);

  const applyCameraPreset = (preset: CameraPreset) => {
    setActivePreset(preset.id);
    sceneRefs.current.cameraGoal.azimuth = preset.azimuth;
    sceneRefs.current.cameraGoal.elevation = preset.elevation;
    sceneRefs.current.cameraGoal.distance = preset.distance;
    sceneRefs.current.cameraGoal.target.set(...preset.target);
  };

  const def = getBusinessDefinition(businessType);

  return (
    <div
      ref={containerRef}
      data-testid="business-scene-3d"
      className="relative h-full w-full overflow-hidden bg-slate-950 select-none"
    >
      {webglAvailable ? (
        <canvas
          ref={canvasRef}
          data-testid="three-canvas"
          className="block h-full w-full touch-none outline-none"
        />
      ) : (
        <div
          data-testid="scene-fallback"
          className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 p-6 text-center"
        >
          <div className="mb-6 max-w-xl rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-2xl">
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-300">
              <Sparkles className="h-3.5 w-3.5" />
              Interactive HQ Schematic Mode (WebGL Unavailable)
            </div>
            <h2 className="text-xl font-bold text-white">{businessName}</h2>
            <p className="mt-1 text-sm text-slate-400">
              {def.name} • Lv.{businessLevel}
              {customFocus ? ` • ${customFocus}` : ''}
            </p>
          </div>

          <div className="grid w-full max-w-4xl grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {(Object.keys(STATION_META) as StationId[]).map((sid) => {
              const meta = STATION_META[sid];
              const isSelected = activeStation === sid;
              return (
                <button
                  key={sid}
                  type="button"
                  onClick={() => onSelectStation(sid)}
                  className={`flex flex-col items-center gap-2 rounded-xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-sky-400 bg-sky-500/15 shadow-lg shadow-sky-500/10'
                      : 'border-slate-800 bg-slate-900/80 hover:border-slate-700 hover:bg-slate-800/80'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: meta.color }}
                  />
                  <span className="text-sm font-semibold text-white">{meta.title}</span>
                  <span className="text-xs text-slate-400">{meta.subtitle}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Camera Preset & Station Quick-Select Overlay */}
      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex flex-col items-center gap-2 px-4">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-slate-800/90 bg-slate-950/85 px-3 py-2 shadow-2xl backdrop-blur-md">
          <span className="mr-1 hidden items-center gap-1 text-xs font-medium text-slate-400 sm:inline-flex">
            <Compass className="h-3.5 w-3.5 text-sky-400" />
            Camera:
          </span>
          {CAMERA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyCameraPreset(preset)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                activePreset === preset.id
                  ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/50'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {preset.label}
            </button>
          ))}
          <span className="mx-1 h-4 w-px bg-slate-800" />
          <button
            type="button"
            onClick={() => onSelectStation('email')}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-sky-300 ring-1 ring-slate-700 hover:bg-slate-800"
          >
            <Mail className="h-3.5 w-3.5" />
            Inbox
            {unreadEmailsCount > 0 && (
              <span className="rounded-full bg-sky-500 px-1.5 text-[10px] font-bold text-slate-950">
                {unreadEmailsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onSelectStation('upgrades')}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-emerald-300 ring-1 ring-slate-700 hover:bg-slate-800"
          >
            <ArrowUpCircle className="h-3.5 w-3.5" />
            Upgrades
          </button>
          <button
            type="button"
            onClick={() => onSelectStation('investments')}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-purple-300 ring-1 ring-slate-700 hover:bg-slate-800"
          >
            <TrendingUp className="h-3.5 w-3.5" />
            Markets
          </button>
          <button
            type="button"
            onClick={() => onSelectStation('automation')}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-cyan-300 ring-1 ring-slate-700 hover:bg-slate-800"
          >
            <Cpu className="h-3.5 w-3.5" />
            AI Auto
          </button>
          <button
            type="button"
            onClick={() => onSelectStation('leaderboard')}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-amber-300 ring-1 ring-slate-700 hover:bg-slate-800"
          >
            <Trophy className="h-3.5 w-3.5" />
            Ranks
          </button>
        </div>
        <p className="hidden text-[11px] text-slate-400/80 md:block">
          Drag to orbit • Scroll to zoom • Click any 3D station pedestal to open its console
        </p>
      </div>
    </div>
  );
}
