import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createAmberGuide } from './amberGuide';
import { portraitView, preparePortrait, type StageFraming } from './stagePortrait';
import { loadAvaturnAvatar, type AvaturnAvatar } from './avaturnRig';
import { RocketboxRetarget } from './avaturnRetarget';
import {
  AvatarAnimator,
  clipSetUrl,
  loadAvatar,
  loadClipSet,
  type Avatar,
  type ClipSet,
} from 'rocketbox-threejs';
import type { DialogueState, SpeechCue } from '@/types/client';
import {
  buildVisemeSteps,
  getVisemeDuration,
  sampleViseme,
  type VisemeStep,
} from '@/utils/speechVisemes';

export type StageStatus = 'loading' | 'ready' | 'fallback' | 'unavailable';

export interface DigitalHumanStage3DProps {
  framing?: StageFraming;
  onStageStatus?: (status: StageStatus) => void;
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
  图书馆: { bg: 0xF3F1EC, floor: 0xF4F7FF, ring: 0x7894FF },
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

// 当前试验模型：外观用 Avaturn 示例形象（TalkingHead 示例，仅非商用），动作保留 Rocketbox
// 的 25 段共享动作库（MIT 可商用）。AVATAR_MODE = 'rocketbox' 时回退为纯 Rocketbox 外观 + 动作。
const AVATAR_MODE: 'rocketbox' | 'avaturn' = 'avaturn';
const AVATURN_MODEL_URL = '/avatars/avaturn/avatar.glb';
const AVATAR_BASE_URL = '/avatars/rocketbox/';
const AVATAR_ID = 'Business_Female_03';
const AVATAR_LOD = 'mid';
const AVATAR_CLIPS_URL = '/avatars/rocketbox/';

/**
 * 基于 Three.js 的 3D 数字人渲染舞台底座：
 * - 优先加载 Rocketbox 写实数字人（完整骨骼 + 表情形变 + 肢体动作），失败时回退到程序化占位人形
 * - 肢体动作由 AvatarAnimator 播放共享动作库；口型/眨眼/微笑/视线由 morph target 驱动
 * - 程序化占位人形保留原有姿态动画
 */
export const DigitalHumanStage3D: React.FC<DigitalHumanStage3DProps> = ({
  animationState,
  isSpeaking = false,
  speechCue = null,
  avatarRole = '教育讲师',
  sceneName = '展厅',
  interactiveOrbit = true,
  framing = 'full',
  onStageStatus,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ animationState, isSpeaking, speechCue, avatarRole, sceneName, framing, onStageStatus });
  stateRef.current = { animationState, isSpeaking, speechCue, avatarRole, sceneName, framing, onStageStatus };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const report = (status: StageStatus) => {
      container.dataset.modelStatus = status;
      stateRef.current.onStageStatus?.(status);
    };
    report('loading');
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      report('unavailable');
      return;
    }
    const scene = new THREE.Scene();
    const initialTheme = resolveSceneTheme(stateRef.current.sceneName);

    const camera = new THREE.PerspectiveCamera(
      28,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      50,
    );
    const camTarget = new THREE.Vector3(0, 1.025, 0);
    camera.position.set(0, 1.36, 4);
    camera.lookAt(camTarget);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // 默认 NoToneMapping 会把 >1 的亮度截断成白色，导致皮肤/头发洗白。
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 灯光系统：半球环境光 + 暖主光 + 冷补光 + 轮廓光，适配 Rocketbox PBR 贴图。
    const ambient = new THREE.HemisphereLight(0xfffbf7, 0xbad0ed, 1.45);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0xfff3e8, 2.25);
    keyLight.position.set(-2.2, 3.1, 3.6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = .012;
    Object.assign(keyLight.shadow.camera, { left: -1.5, right: 1.5, top: 2.3, bottom: -1.2, far: 10 });
    keyLight.shadow.camera.updateProjectionMatrix();
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xe8f0ff, 1.15);
    fillLight.position.set(2.4, 1.1, 3.2);
    scene.add(fillLight);
    const rimFill = new THREE.DirectionalLight(0xd4e6ff, 2.1);
    rimFill.position.set(1.6, 2.6, -2.5);
    scene.add(rimFill);
    const rimLight = new THREE.PointLight(initialTheme.ring, 0.35, 10);
    rimLight.position.set(-2, 2.5, -1.5);
    scene.add(rimLight);

    // 舞台底座与发光圆环
    const floorMat = new THREE.MeshStandardMaterial({
      color: initialTheme.floor,
      roughness: 0.45,
      metalness: 0.2,
    });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(.61, .65, .065, 80), floorMat);
    pedestal.position.y = -.033;
    pedestal.receiveShadow = true;
    const platform = new THREE.Group();
    platform.add(pedestal);
    scene.add(platform);

    const ringMat = new THREE.MeshBasicMaterial({ color: initialTheme.ring });
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(.59, .004, 10, 80), ringMat);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.01;
    platform.add(glowRing);
    const lightBand = new THREE.Mesh(
      new THREE.CylinderGeometry(.64, .65, .018, 80),
      new THREE.MeshBasicMaterial({ color: 0x709aff }),
    );
    lightBand.position.y = -.057;
    platform.add(lightBand);

    // 透明画布上用渐隐的接触阴影把脚和底座连接起来。
    const shade = new THREE.Mesh(new THREE.CircleGeometry(.47, 48), new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv;
        void main() { gl_FragColor = vec4(.09, .14, .31, .45 * (1. - smoothstep(.0, .5, distance(vUv, vec2(.5))))); }`,
    }));
    shade.rotation.x = -Math.PI / 2;
    shade.scale.y = .65;
    shade.position.y = .002;
    platform.add(shade);

    // 数字人根骨骼节点
    const characterRoot = new THREE.Group();
    scene.add(characterRoot);

    // ---------- 程序化占位人形（模型加载失败时兜底） ----------
    const palette = resolveRolePalette(stateRef.current.avatarRole);
    const {
      suitMat, secondaryMat, accentMat, headGroup, leftEye, rightEye, mouthMesh, leftArmGroup, rightArmGroup,
    } = createAmberGuide(characterRoot, palette);

    // 思考状态头顶悬浮光环
    const thinkHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.012, 12, 48),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 }),
    );
    thinkHalo.rotation.x = Math.PI / 2;
    thinkHalo.position.set(0, 2.165, 0);
    characterRoot.add(thinkHalo);

    const proceduralParts = [...characterRoot.children];
    // 先藏起占位人形，避免真实模型加载前闪现；全部加载失败时再恢复。
    proceduralParts.forEach((part) => {
      part.visible = false;
    });

    // ---------- Rocketbox 写实数字人（骨骼 + 表情形变 + 动作库） ----------
    let modelReady = false;
    let avatar: Avatar | null = null;
    let animator: AvatarAnimator | null = null;
    let clipSet: ClipSet | null = null;
    let avaturn: AvaturnAvatar | null = null;
    let retarget: RocketboxRetarget | null = null;
    let currentClipName = 'idle';
    let waveCueSeq = -1;
    let waveStartedAt = 0;
    let disposed = false;

    let height = 2.08;
    let feet = 0;
    let zoomFactor = 1;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const frameCamera = (dt: number) => {
      const view = portraitView(stateRef.current.framing, camera.aspect, height, modelReady);
      const distance = view.span / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      const blend = dt && !reduceMotion.matches ? 1 - Math.exp(-10 * dt) : 1;
      camTarget.y += (feet + view.target - camTarget.y) * blend;
      camera.position.y += (feet + view.eye - camera.position.y) * blend;
      camera.position.z += (camTarget.z + distance * zoomFactor - camera.position.z) * blend;
      camera.position.x = camTarget.x;
      camera.lookAt(camTarget);
    };
    frameCamera(0);

    const playClip = (name: string, restart = false) => {
      if (!animator || !clipSet || !avatar) return;
      const clip = clipSet.clipFor(name, avatar);
      if (!clip) return;
      animator.play(clip, { fade: name === 'wave' ? 0.25 : 0.4, restart });
      currentClipName = name;
      if (name === 'wave') waveStartedAt = performance.now();
    };

    let loadExpired = false;
    const deadline = window.setTimeout(() => {
      loadExpired = true;
      showFallback();
    }, 20_000);

    function showFallback() {
      if (disposed) return;
      animator?.dispose();
      animator = null;
      avaturn?.dispose();
      avaturn = null;
      retarget = null;
      avatar?.scene.removeFromParent();
      avatar?.dispose();
      avatar = null;
      modelReady = false;
      proceduralParts.forEach((part) => { part.visible = true; });
      frameCamera(0);
      report('fallback');
    }

    void (async () => {
      const loadedAvatar = await loadAvatar(
        `${AVATAR_BASE_URL}${AVATAR_ID}.${AVATAR_LOD}.glb`,
        { castShadow: true, receiveShadow: true },
      );
      if (disposed || loadExpired) {
        loadedAvatar.dispose();
        return;
      }
      avatar = loadedAvatar;
      const loadedClips = await loadClipSet(clipSetUrl('female', AVATAR_CLIPS_URL));
      // 等待动作库时若页面卸载，清理函数已释放 avatar。
      if (disposed || loadExpired) return;
      clipSet = loadedClips;
      animator = new AvatarAnimator(loadedAvatar, { fade: 0.4 });
      let appearance: THREE.Object3D = loadedAvatar.scene;
      if (AVATAR_MODE === 'avaturn') {
        const loadedAppearance = await loadAvaturnAvatar(AVATURN_MODEL_URL);
        if (disposed || loadExpired) {
          loadedAppearance.dispose();
          animator.dispose();
          return;
        }
        avaturn = loadedAppearance;
        retarget = new RocketboxRetarget(loadedAvatar.scene, loadedAppearance.scene);
        appearance = loadedAppearance.scene;
      } else {
        preparePortrait(loadedAvatar.scene);
      }
      characterRoot.add(appearance);
      playClip('idle');

      proceduralParts.forEach((part) => {
        part.visible = false;
      });
      modelReady = true;
      // 固定站姿基准，挥手或呼吸时不重复计算包围盒。
      characterRoot.updateMatrixWorld(true);
      const modelBox = new THREE.Box3().setFromObject(appearance);
      height = modelBox.max.y - modelBox.min.y;
      feet = modelBox.min.y;
      const center = modelBox.getCenter(new THREE.Vector3());
      // 写实角色比备用角色小，缩小底座以免碰到名牌和窗口下沿。
      platform.scale.setScalar(0.8);
      platform.position.y = feet;
      camTarget.set(center.x, center.y, center.z);
      zoomFactor = 1;
      frameCamera(0);
      report('ready');
    })().catch((error) => {
      if (disposed || loadExpired) return;
      console.warn('[DigitalHumanStage3D] Rocketbox avatar load failed, using placeholder:', error);
      showFallback();
    }).finally(() => window.clearTimeout(deadline));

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
      frameCamera(0);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    let animId = 0;
    const onContextLost = () => {
      cancelAnimationFrame(animId);
      window.clearTimeout(deadline);
      loadExpired = true;
      report('unavailable');
    };
    dom.addEventListener('webglcontextlost', onContextLost);
    // 随机眨眼调度器（2~4秒随机）
    let nextBlinkTime = performance.now() + 2000 + Math.random() * 2000;
    let blinkEndTime = 0;

    // 真实模型的表情/口型平滑值
    const pose = {
      gazeX: 0,
      gazeY: 0,
      open: 0,
      round: 0,
      smile: 0.12,
      lid: 0.0,
    };

    let lastCueSeq = -1;
    let visemeSteps: VisemeStep[] = [];
    let visemeTotalMs = 0;

    const clock = new THREE.Clock();
    const damp = THREE.MathUtils.damp;

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.06);
      animator?.update(dt);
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
      floorMat.color.setHex(theme.floor);
      ringMat.color.setHex(theme.ring);
      rimLight.color.setHex(theme.ring);

      const pal = resolveRolePalette(curRole);
      suitMat.color.setHex(pal.primary);
      secondaryMat.color.setHex(pal.secondary);
      accentMat.color.setHex(pal.accent);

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

      const eyeScale = now < blinkEndTime ? 0.1 : 1;
      leftEye.scale.y = rightEye.scale.y = damp(leftEye.scale.y, eyeScale, 24, dt);
      const mouthTargetY = speaking ? 1 + Math.abs(Math.sin(elapsed * 18)) * 2.4 : 1;
      mouthMesh.scale.y = THREE.MathUtils.lerp(mouthMesh.scale.y, mouthTargetY, 0.45);

      // 动作库自带骨盆起伏与呼吸，不再叠加整体上下浮动，只保留旋转控制。
      characterRoot.rotation.y = THREE.MathUtils.lerp(characterRoot.rotation.y, targetYaw, 0.12);
      frameCamera(dt);

      // ---------- Rocketbox 口型采样 ----------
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

      // ---------- Rocketbox：表情与视线目标 ----------
      const gazeXTarget = 0;
      let gazeYTarget = 0;
      let smileTarget = 0.12;

      if (curState === 'greeting') {
        smileTarget = 0.55;
      } else if (curState === 'listening') {
        smileTarget = 0.28;
      } else if (curState === 'thinking') {
        gazeYTarget = 0.6;
        smileTarget = 0.04;
      } else if (curState === 'replying' || curState === 'explaining') {
        smileTarget = 0.34;
      }
      // 后端 action / emotion 覆盖本地表情目标（无驱动时保持原行为）。
      const driveAction = cue?.action;
      if (driveAction) {
        const intensity = THREE.MathUtils.clamp(driveAction.intensity ?? 0, 0, 1);
        if (driveAction.behavior === 'nod' || driveAction.behavior === 'thanks') {
          smileTarget = Math.max(smileTarget, 0.4 + 0.3 * intensity);
        } else if (driveAction.behavior === 'think') {
          gazeYTarget = 0.6;
        } else if (driveAction.behavior === 'wave' || driveAction.behavior === 'invite') {
          smileTarget = 0.5 + 0.3 * intensity;
        } else if (driveAction.behavior === 'warn' || driveAction.behavior === 'reject') {
          smileTarget = 0.02;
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

      pose.gazeX = damp(pose.gazeX, gazeXTarget, 5, dt);
      pose.gazeY = damp(pose.gazeY, gazeYTarget, 5, dt);
      pose.open = damp(pose.open, mouthOpenTarget, 22, dt);
      pose.round = damp(pose.round, roundingTarget, 14, dt);
      pose.smile = damp(pose.smile, smileTarget, 6, dt);
      if (now >= nextBlinkTime) {
        blinkEndTime = now + 140;
        nextBlinkTime = now + 2000 + Math.random() * 2000;
      }

      if (modelReady && avaturn) {
        // ---------- Avaturn 外观：morph 表情 + Rocketbox 动作重定向 ----------
        const open = THREE.MathUtils.clamp(pose.open, 0, 1);
        const round = THREE.MathUtils.clamp(pose.round, 0, 1);
        avaturn.setMorph('jawOpen', open * 0.55);
        avaturn.setMorph('mouthOpen', open * 0.3);
        avaturn.setMorph('mouthFunnel', round * open * 0.5);
        avaturn.setMorph('mouthPucker', round * open * 0.35);
        const smile = THREE.MathUtils.clamp(pose.smile, 0, 1);
        avaturn.setMorph('mouthSmileLeft', smile * 0.75);
        avaturn.setMorph('mouthSmileRight', smile * 0.75);
        avaturn.setMorph('mouthSmile', smile * 0.55);
        const blink = now < blinkEndTime ? 1 : 0;
        pose.lid = damp(pose.lid, blink, now < blinkEndTime ? 32 : 16, dt);
        const lid = THREE.MathUtils.clamp(pose.lid, 0, 1);
        avaturn.setMorph('eyeBlinkLeft', lid);
        avaturn.setMorph('eyeBlinkRight', lid);
        avaturn.setMorph('eyesClosed', lid);
        const gazeY = THREE.MathUtils.clamp(pose.gazeY, 0, 1);
        avaturn.setMorph('eyeLookUpLeft', gazeY);
        avaturn.setMorph('eyeLookUpRight', gazeY);
        avaturn.setMorph('eyesLookUp', gazeY * 0.7);
        // 先让 Rocketbox 骨架播放动作，再把骨骼结果重定向到 Avaturn 骨架。
        if (animator) {
          let desiredClip = 'idle';
          if (curState === 'greeting') {
            if (cue) waveCueSeq = cue.seq;
            desiredClip = 'wave';
          } else if (curState === 'listening') {
            if (speaking && cue && cue.seq !== waveCueSeq && currentClipName !== 'wave') {
              waveCueSeq = cue.seq;
              playClip('wave', true);
            }
            const waveDone = currentClipName === 'wave' && now - waveStartedAt > 5200;
            desiredClip = waveDone ? 'listen' : currentClipName === 'wave' ? 'wave' : 'listen';
          } else if (curState === 'thinking') {
            desiredClip = 'idle_look_around';
          } else if (curState === 'replying' || curState === 'explaining') {
            desiredClip = speaking ? 'talk' : 'idle';
          }
          if (driveAction?.behavior === 'wave' || driveAction?.behavior === 'invite') {
            desiredClip = 'wave';
          } else if (driveAction?.behavior === 'nod' || driveAction?.behavior === 'thanks') {
            desiredClip = 'talk';
          }
          if (desiredClip !== currentClipName) {
            playClip(desiredClip, desiredClip === 'wave');
          } else if (desiredClip === 'wave' && animator.current?.paused) {
            playClip('idle');
          }
          retarget?.update();
        }
      } else if (modelReady && avatar) {
        // ---------- Rocketbox 表情形变：口型 + 眨眼 + 微笑 + 视线 ----------
        // 口型：开合度映射到 ARKit 的 JawOpen，圆唇度叠加 Funnel/Pucker；
        // 后端 viseme 时间轴与本地节拍估算都通过同一组 opening/rounding 采样。
        const open = THREE.MathUtils.clamp(pose.open, 0, 1);
        const round = THREE.MathUtils.clamp(pose.round, 0, 1);
        avatar.setMorph('AK_25_JawOpen', open * 0.55);
        avatar.setMorph('AK_32_MouthFunnel', round * open * 0.55);
        avatar.setMorph('AK_38_MouthPucker', round * open * 0.35);

        // 微笑：嘴角上扬 + 轻微眼轮匝肌收缩；情绪低时收窄。
        const smile = THREE.MathUtils.clamp(pose.smile, 0, 1);
        avatar.setMorph('AK_44_MouthSmileLeft', smile * 0.75);
        avatar.setMorph('AK_45_MouthSmileRight', smile * 0.75);
        avatar.setMorph('AK_42_MouthShrugLower', smile * 0.2);

        // 眨眼：随机 2~4 秒调度，EyeBlink 形变闭合上下眼睑。
        const blink = now < blinkEndTime ? 1 : 0;
        pose.lid = damp(pose.lid, blink, now < blinkEndTime ? 32 : 16, dt);
        const lid = THREE.MathUtils.clamp(pose.lid, 0, 1);
        avatar.setMorph('AK_09_EyeBlinkLeft', lid);
        avatar.setMorph('AK_10_EyeBlinkRight', lid);

        // 视线：思考时向上看（EyeLookUp）；gazeX 暂保持居中。
        const gazeY = THREE.MathUtils.clamp(pose.gazeY, 0, 1);
        avatar.setMorph('AK_17_EyeLookUpLeft', gazeY);
        avatar.setMorph('AK_18_EyeLookUpRight', gazeY);

        // 身体动作：按对话状态切换 Rocketbox 共享动作库（含完整肢体/手部动作）。
        if (animator) {
          let desiredClip = 'idle';
          if (curState === 'greeting') {
            if (cue) waveCueSeq = cue.seq;
            desiredClip = 'wave';
          } else if (curState === 'listening') {
            // 唤醒问候时 state 会很快从 greeting 切到 listening，这里在首个播报分段触发一次挥手。
            if (speaking && cue && cue.seq !== waveCueSeq && currentClipName !== 'wave') {
              waveCueSeq = cue.seq;
              playClip('wave', true);
            }
            const waveDone = currentClipName === 'wave' && now - waveStartedAt > 5200;
            desiredClip = waveDone ? 'listen' : currentClipName === 'wave' ? 'wave' : 'listen';
          } else if (curState === 'thinking') {
            desiredClip = 'idle_look_around';
          } else if (curState === 'replying' || curState === 'explaining') {
            desiredClip = speaking ? 'talk' : 'idle';
          }
          if (driveAction?.behavior === 'wave' || driveAction?.behavior === 'invite') {
            desiredClip = 'wave';
          } else if (driveAction?.behavior === 'nod' || driveAction?.behavior === 'thanks') {
            desiredClip = 'talk';
          }
          if (desiredClip !== currentClipName) {
            playClip(desiredClip, desiredClip === 'wave');
          } else if (desiredClip === 'wave' && animator.current?.paused) {
            playClip('idle');
          }
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      disposed = true;
      window.clearTimeout(deadline);
      dom.removeEventListener('webglcontextlost', onContextLost);
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);

      animator?.dispose();
      animator = null;
      clipSet = null;
      avaturn?.dispose();
      avaturn = null;
      retarget = null;
      avatar?.scene.removeFromParent();
      avatar?.dispose();
      avatar = null;
      modelReady = false;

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
      keyLight.shadow.dispose();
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
        background: `var(--stage-backdrop, #${resolveSceneTheme(sceneName).bg.toString(16)})`,
        cursor: interactiveOrbit ? 'grab' : 'default',
      }}
    />
  );
};
