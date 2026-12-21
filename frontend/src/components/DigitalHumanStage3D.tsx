import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { DialogueState, SpeechCue } from '@/types/client';
import { DigitalHumanRig } from './digitalHumanRig';
import {
  buildVisemeSteps,
  getVisemeDuration,
  sampleViseme,
  type VisemeStep,
} from '@/utils/speechVisemes';

export interface DigitalHumanStage3DProps {
  /** 对应 3.2/4.3.1 的动画状态：待机、打招呼、聆听、思考、回复/讲解 */
  animationState: DialogueState | 'explaining';
  /** 是否正在语音输出（驱动唇形同步口型） */
  isSpeaking?: boolean;
  /** 当前播报的分段（用于按音节节拍生成基本口型） */
  speechCue?: SpeechCue | null;
  /** 预设角色名称，用于切换形象配色与配饰风格 */
  avatarRole?: string;
  /** 预设场景名称：黑盒子/白盒子/白色站台/展厅/通道/图书馆 */
  sceneName?: string;
  /** 允许鼠标拖拽旋转预览（3D模型展示或预览时开启） */
  interactiveOrbit?: boolean;
}

const ROLE_PALETTE: Record<string, { primary: number; secondary: number; accent: number }> = {
  教育讲师: { primary: 0x2563eb, secondary: 0x1e293b, accent: 0x38bdf8 },
  历史人物: { primary: 0x0d9488, secondary: 0xf5f5f4, accent: 0xfbbf24 },
  虚拟医生: { primary: 0xf8fafc, secondary: 0x0284c7, accent: 0x34d399 },
  文旅导游: { primary: 0xdb2777, secondary: 0xfef3c7, accent: 0xf472b6 },
  党建专家: { primary: 0x1e293b, secondary: 0xdc2626, accent: 0xf59e0b },
  卡通人物: { primary: 0xf59e0b, secondary: 0x3b82f6, accent: 0xfde047 },
};

const SCENE_THEME: Record<string, { bg: number; floor: number; ring: number }> = {
  // 白拟物基线：舞台也保持浅色，只有状态环和角色使用彩色。
  黑盒子: { bg: 0xE6EAF1, floor: 0xFFFFFF, ring: 0x2246D8 },
  白盒子: { bg: 0xF6F8FB, floor: 0xFFFFFF, ring: 0x2246D8 },
  白色站台: { bg: 0xEEF3FA, floor: 0xFFFFFF, ring: 0x2246D8 },
  展厅: { bg: 0xEDF0F4, floor: 0xFFFFFF, ring: 0x2246D8 },
  通道: { bg: 0xEAEFF7, floor: 0xFFFFFF, ring: 0x4A6FE3 },
  图书馆: { bg: 0xF3F1EC, floor: 0xFFFFFF, ring: 0xC77A12 },
};

function resolveSceneTheme(sceneName?: string) {
  if (!sceneName) return SCENE_THEME['展厅'];
  const key = Object.keys(SCENE_THEME).find((k) => sceneName.includes(k));
  return key ? SCENE_THEME[key] : SCENE_THEME['展厅'];
}

function resolveRolePalette(avatarRole?: string) {
  if (!avatarRole) return ROLE_PALETTE['教育讲师'];
  const key = Object.keys(ROLE_PALETTE).find((k) => avatarRole.includes(k));
  return key ? ROLE_PALETTE[key] : ROLE_PALETTE['教育讲师'];
}

const UNIFIED_MODEL_URL = '/models/unified.glb';

/**
 * 完整 Fay_IDLE 会旋转手臂骨骼，制服蒙皮在 Three.js 里会撕成尖刺；
 * 头颈与面部骨骼由 DigitalHumanRig 按对话状态/后端驱动信号驱动。
 * 因此只播放躯干等安全轨道，保留真实动画的呼吸微动。
 */
const IDLE_TRACK_EXCLUDE =
  /arm|hand|finger|thumb|index|middle|ring|pinky|clavicle|shoulder|twist|bulge|palm|mcp|dip|half|side_inn|side_out|scap|pec|head|neck|facial|eye|jaw|mouth|lip|lid|brow/i;

/**
 * 基于 Three.js 的 3D 数字人渲染舞台底座：
 * - 优先加载 UE 导出的 Fay MetaHuman glb，失败时回退到程序化占位人形
 * - 修复 UE 导出材质缺失 PBR 参数导致的发黑，按材质名回挂烘焙贴图
 * - 用骨骼增量驱动头部/口型/眨眼/视线（真实模型），程序化人形保留原有姿态动画
 */
export const DigitalHumanStage3D: React.FC<DigitalHumanStage3DProps> = ({
  animationState,
  isSpeaking = false,
  speechCue = null,
  avatarRole = '教育讲师',
  sceneName = '展厅',
  interactiveOrbit = true,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ animationState, isSpeaking, speechCue, avatarRole, sceneName });
  stateRef.current = { animationState, isSpeaking, speechCue, avatarRole, sceneName };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const initialTheme = resolveSceneTheme(stateRef.current.sceneName);
    scene.background = new THREE.Color(initialTheme.bg);
    scene.fog = new THREE.FogExp2(initialTheme.bg, 0.06);

    const camera = new THREE.PerspectiveCamera(
      38,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      50,
    );
    const camTarget = new THREE.Vector3(0, 1.15, 0);
    camera.position.set(0, 1.2, 3.6);
    camera.lookAt(camTarget);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    // 默认 NoToneMapping 会把 >1 的亮度截断成白色，导致皮肤/头发洗白。
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 灯光系统：降低总强度，避免烘焙贴图在强光下过曝。
    const ambient = new THREE.AmbientLight(0xffffff, 0.45);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0xffffff, 0.95);
    keyLight.position.set(2.5, 4, 3);
    keyLight.castShadow = true;
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(initialTheme.ring, 0.5, 10);
    rimLight.position.set(-2, 2.5, -1.5);
    scene.add(rimLight);

    // 舞台底座与发光圆环
    const floorMat = new THREE.MeshStandardMaterial({
      color: initialTheme.floor,
      roughness: 0.45,
      metalness: 0.2,
    });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.9, 0.12, 48), floorMat);
    pedestal.position.y = -0.06;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const ringMat = new THREE.MeshBasicMaterial({ color: initialTheme.ring });
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.014, 16, 64), ringMat);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.002;
    scene.add(glowRing);

    // 数字人根骨骼节点
    const characterRoot = new THREE.Group();
    scene.add(characterRoot);

    // ---------- 程序化占位人形（模型加载失败时兜底） ----------
    const palette = resolveRolePalette(stateRef.current.avatarRole);
    const suitMat = new THREE.MeshStandardMaterial({ color: palette.primary, roughness: 0.5 });
    const secondaryMat = new THREE.MeshStandardMaterial({ color: palette.secondary, roughness: 0.6 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde2c8, roughness: 0.55 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: palette.accent,
      emissive: palette.accent,
      emissiveIntensity: 0.25,
    });

    const lowerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.85, 24), secondaryMat);
    lowerBody.position.y = 0.43;
    lowerBody.castShadow = true;
    characterRoot.add(lowerBody);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.62, 24), suitMat);
    torso.position.y = 1.15;
    torso.castShadow = true;
    characterRoot.add(torso);

    const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), accentMat);
    badge.position.set(0.08, 1.28, 0.19);
    characterRoot.add(badge);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.63, 0);
    characterRoot.add(headGroup);

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.185, 28, 28), skinMat);
    headMesh.castShadow = true;
    headGroup.add(headMesh);

    const hairMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.195, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat,
    );
    hairMesh.position.y = 0.02;
    hairMesh.rotation.x = -0.18;
    headGroup.add(hairMesh);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), eyeMat);
    leftEye.position.set(-0.065, 0.02, 0.165);
    const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), eyeMat);
    rightEye.position.set(0.065, 0.02, 0.165);
    headGroup.add(leftEye, rightEye);

    const mouthMat = new THREE.MeshBasicMaterial({ color: 0xb91c1c });
    const mouthMesh = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.015, 0.02), mouthMat);
    mouthMesh.position.set(0, -0.065, 0.172);
    headGroup.add(mouthMesh);

    const leftArmGroup = new THREE.Group();
    leftArmGroup.position.set(-0.26, 1.4, 0);
    const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.42, 8, 16), suitMat);
    leftArm.position.y = -0.22;
    leftArmGroup.add(leftArm);
    characterRoot.add(leftArmGroup);

    const rightArmGroup = new THREE.Group();
    rightArmGroup.position.set(0.26, 1.4, 0);
    const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.42, 8, 16), suitMat);
    rightArm.position.y = -0.22;
    rightArmGroup.add(rightArm);
    characterRoot.add(rightArmGroup);

    const thinkHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.012, 12, 48),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 }),
    );
    thinkHalo.rotation.x = Math.PI / 2;
    thinkHalo.position.set(0, 1.94, 0);
    characterRoot.add(thinkHalo);

    const proceduralParts = [...characterRoot.children];
    // 先藏起占位人形，避免真实模型加载前闪现；全部加载失败时再恢复。
    proceduralParts.forEach((part) => {
      part.visible = false;
    });

    // ---------- 真实 MetaHuman 模型 ----------
    const rig = new DigitalHumanRig();
    let modelReady = false;
    let mixer: THREE.AnimationMixer | null = null;
    let disposed = false;

    let framingReady = false;
    const modelBox = new THREE.Box3();
    let homeDistance = 3.6;
    let zoomFactor = 1;

    const computeHomeDistance = (aspect: number) => {
      if (!framingReady) return 3.6;
      const size = modelBox.getSize(new THREE.Vector3());
      const fitHeight = Math.max(1.2, size.y * 1.22);
      const fitWidth = Math.max(0.7, size.x * 1.22);
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      return Math.max(fitHeight / (2 * tan), fitWidth / (2 * tan * Math.max(0.4, aspect)));
    };

    const gltfLoader = new GLTFLoader();

    void gltfLoader.loadAsync(UNIFIED_MODEL_URL).then((gltf) => {
      if (disposed) return;
      const root = gltf.scene;
      root.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) mesh.frustumCulled = false;
      });
      // 先记录绑定姿态，再启动动画，避免 rig 把动画中的姿态误当成静止姿态。
      rig.addModel(root);
      characterRoot.add(root);

      // 统一 GLB 已内嵌贴图与显式 PBR。手臂轨道会让制服蒙皮撕成尖刺，
      // 头颈/面部由 rig 按状态驱动，所以这里只播放过滤后的躯干轨道。
      const clip = gltf.animations?.[0];
      if (clip) {
        const tracks = clip.tracks.filter((t) => !IDLE_TRACK_EXCLUDE.test(t.name));
        if (tracks.length) {
          mixer = new THREE.AnimationMixer(root);
          mixer.clipAction(new THREE.AnimationClip(clip.name + '_web', clip.duration, tracks)).play();
        }
      }

      proceduralParts.forEach((part) => {
        part.visible = false;
      });
      modelReady = true;

      // 按模型包围盒取景：全身入镜、居中，不切脚。
      characterRoot.updateMatrixWorld(true);
      modelBox.makeEmpty();
      modelBox.expandByObject(root);
      const size = modelBox.getSize(new THREE.Vector3());
      const center = modelBox.getCenter(new THREE.Vector3());
      camTarget.set(center.x, center.y + size.y * 0.03, center.z);
      framingReady = true;
      zoomFactor = 1;
      homeDistance = computeHomeDistance(camera.aspect);
      camera.position.set(camTarget.x, camTarget.y + size.y * 0.04, camTarget.z + homeDistance);
      camera.lookAt(camTarget);
    }).catch(() => {
      if (disposed) return;
      // 加载失败时恢复程序化占位人形，避免白屏。
      proceduralParts.forEach((part) => {
        part.visible = true;
      });
    });

    // 交互轨道控制（简易零依赖拖拽旋转+滚轮缩放）
    let isDragging = false;
    let prevX = 0;
    let targetYaw = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (!interactiveOrbit) return;
      isDragging = true;
      prevX = e.clientX;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      targetYaw += (e.clientX - prevX) * 0.008;
      prevX = e.clientX;
    };
    const onPointerUp = () => {
      isDragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (!interactiveOrbit) return;
      zoomFactor = THREE.MathUtils.clamp(zoomFactor + e.deltaY * 0.001, 0.72, 1.45);
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      homeDistance = computeHomeDistance(camera.aspect);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    // 随机眨眼调度器（2-4秒随机）
    let nextBlinkTime = performance.now() + 2000 + Math.random() * 2000;
    let blinkEndTime = 0;
    let animId = 0;

    // 真实模型的平滑姿态值
    const pose = {
      pitch: 0,
      yaw: 0,
      roll: 0,
      gazeX: 0,
      gazeY: 0,
      jaw: 0,
      rounding: 0,
      smile: 0.12,
      lid: 0.62,
    };

    let lastCueSeq = -1;
    let visemeSteps: VisemeStep[] = [];
    let visemeTotalMs = 0;

    const clock = new THREE.Clock();
    const damp = THREE.MathUtils.damp;

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.06);
      if (mixer) mixer.update(dt);
      const elapsed = clock.elapsedTime;
      const now = performance.now();
      const {
        animationState: curState,
        isSpeaking: speaking,
        speechCue: cue,
        avatarRole: curRole,
        sceneName: curScene,
      } = stateRef.current;

      // 实时同步场景和角色配色
      const theme = resolveSceneTheme(curScene);
      (scene.background as THREE.Color).setHex(theme.bg);
      floorMat.color.setHex(theme.floor);
      ringMat.color.setHex(theme.ring);
      rimLight.color.setHex(theme.ring);

      const pal = resolveRolePalette(curRole);
      suitMat.color.setHex(pal.primary);
      secondaryMat.color.setHex(pal.secondary);
      accentMat.color.setHex(pal.accent);

      // 眨眼（2~4秒随机间隔）
      if (now >= nextBlinkTime) {
        blinkEndTime = now + 140;
        nextBlinkTime = now + 2000 + Math.random() * 2000;
      }
      const eyeScaleY = now < blinkEndTime ? 0.1 : 1;
      leftEye.scale.y = THREE.MathUtils.lerp(leftEye.scale.y, eyeScaleY, 0.45);
      rightEye.scale.y = THREE.MathUtils.lerp(rightEye.scale.y, eyeScaleY, 0.45);

      // ---------- 程序化占位人形姿态（原有逻辑） ----------
      let leftArmZ = 0.14;
      let leftArmX = 0;
      let rightArmZ = -0.14;
      let rightArmX = 0;
      let headRotX = 0;
      let headRotZ = 0;
      let haloOpacity = 0;

      if (curState === 'greeting') {
        rightArmZ = -2.35 + Math.sin(elapsed * 8) * 0.35;
        rightArmX = -0.25;
        headRotX = Math.sin(elapsed * 3) * 0.08;
      } else if (curState === 'listening') {
        headRotZ = 0.08;
        headRotX = -0.04;
        leftArmZ = 0.22;
        rightArmZ = -0.22;
      } else if (curState === 'thinking') {
        rightArmZ = -0.85;
        rightArmX = -0.95;
        headRotZ = -0.1;
        headRotX = 0.08;
        haloOpacity = 0.85;
        thinkHalo.rotation.z = elapsed * 2;
      } else if (curState === 'replying' || curState === 'explaining') {
        leftArmZ = 0.35 + Math.sin(elapsed * 3.5) * 0.18;
        leftArmX = -0.35 + Math.cos(elapsed * 2.5) * 0.15;
        rightArmZ = -0.35 - Math.cos(elapsed * 3.2) * 0.18;
        rightArmX = -0.35 + Math.sin(elapsed * 2.8) * 0.15;
        headRotX = Math.sin(elapsed * 2.2) * 0.06;
      } else {
        // idle 待机呼吸微动
        leftArmZ = 0.14 + Math.sin(elapsed * 1.5) * 0.03;
        rightArmZ = -0.14 - Math.sin(elapsed * 1.5) * 0.03;
      }

      leftArmGroup.rotation.z = THREE.MathUtils.lerp(leftArmGroup.rotation.z, leftArmZ, 0.1);
      leftArmGroup.rotation.x = THREE.MathUtils.lerp(leftArmGroup.rotation.x, leftArmX, 0.1);
      rightArmGroup.rotation.z = THREE.MathUtils.lerp(rightArmGroup.rotation.z, rightArmZ, 0.1);
      rightArmGroup.rotation.x = THREE.MathUtils.lerp(rightArmGroup.rotation.x, rightArmX, 0.1);
      headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, headRotX, 0.1);
      headGroup.rotation.z = THREE.MathUtils.lerp(headGroup.rotation.z, headRotZ, 0.1);
      (thinkHalo.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.lerp(
        (thinkHalo.material as THREE.MeshBasicMaterial).opacity,
        haloOpacity,
        0.1,
      );

      const mouthTargetY = speaking ? 1 + Math.abs(Math.sin(elapsed * 18)) * 2.4 : 1;
      mouthMesh.scale.y = THREE.MathUtils.lerp(mouthMesh.scale.y, mouthTargetY, 0.45);

      // 呼吸起伏（整体，含真实模型与制服）+ 旋转控制
      characterRoot.position.y = Math.sin(elapsed * 1.8) * 0.006;
      characterRoot.rotation.y = THREE.MathUtils.lerp(characterRoot.rotation.y, targetYaw, 0.12);
      camera.position.z = damp(camera.position.z, camTarget.z + homeDistance * zoomFactor, 7, dt);
      camera.position.y = damp(camera.position.y, camTarget.y, 6, dt);
      camera.position.x = camTarget.x;
      camera.lookAt(camTarget);

      // ---------- 真实 MetaHuman：口型采样 ----------
      let mouthOpenTarget = 0;
      let roundingTarget = 0;
      if (speaking) {
        if (cue) {
          if (cue.seq !== lastCueSeq) {
            lastCueSeq = cue.seq;
            // 后端有 viseme 时间轴时优先使用；无驱动信号时回退本地估算。
            visemeSteps = cue.visemes?.length ? cue.visemes : buildVisemeSteps(cue.text, cue.rate);
            visemeTotalMs = getVisemeDuration(visemeSteps);
          }
          const cueMs = now - cue.startedAt + (cue.driveOffsetMs ?? 0);
          const sample = sampleViseme(visemeSteps, cueMs);
          if (sample) {
            mouthOpenTarget = sample.opening;
            roundingTarget = sample.rounding;
          } else if (cueMs > visemeTotalMs + 40) {
            // 估算时长偏短但实际还在播：退化成通用开合，避免提前闭嘴。
            mouthOpenTarget = 0.25 + 0.35 * Math.abs(Math.sin(elapsed * 11));
            roundingTarget = (Math.sin(elapsed * 4) + 1) * 0.5;
          }
        } else {
          // 没有文本线索（资源讲解等场景）时用固定节奏开合兜底。
          mouthOpenTarget = 0.28 + 0.34 * Math.abs(Math.sin(elapsed * 12));
          roundingTarget = (Math.sin(elapsed * 4.3) + 1) * 0.5;
        }
      }

      // ---------- 真实 MetaHuman：状态姿态目标 ----------
      let pitchTarget = 0.02 + Math.sin(elapsed * 0.55) * 0.025; // 轻微点头呼吸
      let yawTarget = Math.sin(elapsed * 0.4) * 0.07;
      let rollTarget = Math.sin(elapsed * 0.32) * 0.025;
      const gazeXTarget = 0;
      let gazeYTarget = 0;
      let smileTarget = 0.12;

      if (curState === 'greeting') {
        pitchTarget = 0.14 + Math.sin(elapsed * 4) * 0.06;
        rollTarget = 0.03;
        smileTarget = 0.55;
      } else if (curState === 'listening') {
        rollTarget = 0.1 + Math.sin(elapsed * 0.8) * 0.02;
        pitchTarget = 0.03;
        smileTarget = 0.28;
      } else if (curState === 'thinking') {
        pitchTarget = -0.08 + Math.sin(elapsed * 1.1) * 0.02;
        rollTarget = -0.07;
        yawTarget = 0.12 + Math.sin(elapsed * 0.6) * 0.03;
        gazeYTarget = 0.6;
        smileTarget = 0.04;
      } else if (curState === 'replying' || curState === 'explaining') {
        pitchTarget = Math.sin(elapsed * 2.2) * 0.03;
        smileTarget = 0.34;
      }
      // 后端 action / emotion 覆盖本地姿态目标（无驱动时保持原行为）。
      const driveAction = cue?.action;
      if (driveAction) {
        const intensity = THREE.MathUtils.clamp(driveAction.intensity ?? 0, 0, 1);
        if (driveAction.behavior === 'nod' || driveAction.behavior === 'thanks') {
          pitchTarget += 0.12 * intensity;
        } else if (driveAction.behavior === 'think') {
          gazeYTarget = 0.6;
        } else if (driveAction.behavior === 'wave' || driveAction.behavior === 'invite') {
          smileTarget = 0.5 + 0.3 * intensity;
        } else if (driveAction.behavior === 'warn' || driveAction.behavior === 'reject') {
          smileTarget = 0.02;
          pitchTarget -= 0.05 * intensity;
        }
        if (driveAction.affect === 'warm' || driveAction.affect === 'excited') {
          smileTarget = Math.max(smileTarget, 0.5 + 0.3 * intensity);
        } else if (driveAction.affect === 'sad' || driveAction.affect === 'sorry' || driveAction.affect === 'serious') {
          smileTarget = Math.min(smileTarget, 0.06);
        }
      }
      if (typeof cue?.emotion === 'number') {
        smileTarget = THREE.MathUtils.clamp(
          smileTarget + THREE.MathUtils.clamp(cue.emotion, -2, 2) * 0.12,
          0,
          1,
        );
      }
      if (speaking) {
        smileTarget += 0.06;
      }

      pose.pitch = damp(pose.pitch, pitchTarget, 5, dt);
      pose.yaw = damp(pose.yaw, yawTarget, 5, dt);
      pose.roll = damp(pose.roll, rollTarget, 5, dt);
      pose.gazeX = damp(pose.gazeX, gazeXTarget, 5, dt);
      pose.gazeY = damp(pose.gazeY, gazeYTarget, 5, dt);
      pose.jaw = damp(pose.jaw, mouthOpenTarget, 22, dt);
      pose.rounding = damp(pose.rounding, roundingTarget, 14, dt);
      pose.smile = damp(pose.smile, smileTarget, 6, dt);
      pose.lid = damp(pose.lid, now < blinkEndTime ? 0 : 0.62, now < blinkEndTime ? 32 : 16, dt);

      if (modelReady) {
        // 头颈：在静止四元数上叠加增量。已按 glTF 局部轴标定：
        // 绕 X = 转头（yaw），绕 Y 负 = 点头俯仰（pitch），绕 Z = 侧倾（roll）。
        const neckYaw = pose.yaw * 0.35;
        const neckPitch = -pose.pitch * 0.35;
        const neckRoll = pose.roll * 0.35;
        rig.applyDelta('neck_01', neckYaw, neckPitch, neckRoll);
        rig.applyDelta('head', pose.yaw * 0.65, -pose.pitch * 0.65, pose.roll * 0.65);

        // 口型：FACIAL_C_Jaw 只驱动下颌线/喉部、对嘴唇权重为 0，
        // 真正张嘴的是 FACIAL_C_MouthLower 的 X 轴（实测沿此轴正转下唇下移、喉部不动）。
        const open = pose.jaw;
        rig.applyDelta('FACIAL_C_MouthLower', open * 0.22, 0, 0);
        // 上唇随开口轻微上抬，避免只有下唇动、看起来像下颚错位。
        rig.applyDelta('FACIAL_C_MouthUpper', -open * 0.04, 0, 0);

        // 微笑/圆唇：只驱动嘴角的少量角度，避免夸张。
        const cornerUp = pose.smile * 0.05;
        const cornerRound = pose.rounding * 0.04;
        rig.applyDelta('FACIAL_L_LipCorner', 0, 0, cornerUp - cornerRound);
        rig.applyDelta('FACIAL_R_LipCorner', 0, 0, -cornerUp + cornerRound);

        // 眨眼：左右上眼睑的 A/B 主骨一起收拢闭合。
        const lid = pose.lid * 0.3;
        rig.applyDelta('FACIAL_L_EyelidUpperA', -lid, 0, 0);
        rig.applyDelta('FACIAL_R_EyelidUpperA', -lid, 0, 0);
        rig.applyDelta('FACIAL_L_EyelidUpperB', -lid * 0.8, 0, 0);
        rig.applyDelta('FACIAL_R_EyelidUpperB', -lid * 0.8, 0, 0);

        // 视线：思考时眼球向上看。
        rig.applyDelta('FACIAL_L_Eye', -pose.gazeY * 0.12, pose.gazeX * 0.12, 0);
        rig.applyDelta('FACIAL_R_Eye', -pose.gazeY * 0.12, pose.gazeX * 0.12, 0);

        // 双手腹前交叠：直接使用 UE Fay_IDLE 动画中的绝对骨骼旋转（t=1s），
        // 与制作端蒙皮完全一致，避免手动增量拉伸制服校正骨。
        // 制服蒙皮在 Three.js 中无法承受手臂骨骼旋转（会撕成尖刺），保持 A-pose 站姿。
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);

      rig.resetAll();
      rig.clear();
      mixer?.stopAllAction();

      const materials = new Set<THREE.Material>();
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        const meshMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        meshMaterials.forEach((material) => materials.add(material));
      });
      materials.forEach((material) => {
        Object.values(material).forEach((value) => {
          if (value instanceof THREE.Texture) value.dispose();
        });
        material.dispose();
      });
      renderer.dispose();
      dom.remove();
    };
  }, [interactiveOrbit]);

  return (
    <div
      ref={mountRef}
      style={{
        width: '100%',
        height: '100%',
        minHeight: 360,
        cursor: interactiveOrbit ? 'grab' : 'default',
      }}
    />
  );
};
