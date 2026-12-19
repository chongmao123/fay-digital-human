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

const MODEL_URLS = [
  '/models/fay_body.glb',
  '/models/fay_face.glb',
  '/models/fay_suit.glb',
  '/models/fay_heels.glb',
  '/models/fay_hair.glb',
];

const TEXTURE_URLS = {
  body: '/models/textures/body_bc.webp',
  head: '/models/textures/head_bc.webp',
  teeth: '/models/textures/teeth_bc.webp',
  suit: '/models/textures/suit_diffuse.webp',
  hairAlpha: '/models/textures/hair_alpha_1024.png',
  eye: '/models/textures/eye_baked.webp',
} as const;

type TextureKey = keyof typeof TEXTURE_URLS;

/** 这些面部附层在浏览器里没有贴图，白/透明叠层会显得发光，直接隐藏。 */
const HIDDEN_FACE_MATERIALS = new Set([
  'MI_Face_EyeShell',
  'MI_Face_Eyelashes',
  'MI_Face_EyelashesHiLODs',
  'MI_Face_LacrimalFluid',
  'M_Hide',
]);

/**
 * 身体与制服是两套独立蒙皮网格，躯干/大腿会从制服里顶出来。
 * 只隐藏被制服覆盖的区域（躯干、大腿、腋下内臂），保留完整手臂和小腿，
 * 这样袖口与手之间没有断缝。
 */
function hideBodyFacesCoveredByOutfit(root: THREE.Object3D): void {
  const keepPatterns = [
    'lowerarm', 'wrist', 'hand', 'finger', 'thumb', 'pinky', 'ring', 'index', 'middle',
    'foot', 'toe', 'calf',
  ];
  root.traverse((obj) => {
    const mesh = obj as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const geometry = mesh.geometry;
    const index = geometry.getIndex();
    const skinIndex = geometry.getAttribute('skinIndex');
    const skinWeight = geometry.getAttribute('skinWeight');
    const position = geometry.getAttribute('position');
    if (!index || !skinIndex || !skinWeight || !position) return;

    const keepBone = new Set<number>();
    mesh.skeleton.bones.forEach((bone, i) => {
      const name = bone.name.toLowerCase();
      if (keepPatterns.some((p) => name.includes(p))) keepBone.add(i);
    });

    const hidden = new Uint8Array(skinIndex.count);
    for (let i = 0; i < skinIndex.count; i++) {
      let maxW = -1;
      let dominant = 0;
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(i, k);
        if (w > maxW) { maxW = w; dominant = skinIndex.getComponent(i, k); }
      }
      const name = mesh.skeleton.bones[dominant]?.name.toLowerCase() ?? '';
      const isArm = name.includes('upperarm');
      const armExposed = isArm && Math.abs(position.getX(i)) > 0.27;
      const keep = keepBone.has(dominant) || armExposed || position.getY(i) < 0.69;
      hidden[i] = keep ? 0 : 1;
    }

    const kept: number[] = [];
    for (let t = 0; t < index.count; t += 3) {
      const a = index.getX(t);
      const b = index.getX(t + 1);
      const c = index.getX(t + 2);
      // 三个顶点全被覆盖才隐藏，避免袖口处出现断缝。
      if (hidden[a] && hidden[b] && hidden[c]) continue;
      kept.push(a, b, c);
    }
    geometry.setIndex(kept);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  });
}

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
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 灯光系统
    const ambient = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
    keyLight.position.set(2.5, 4, 3);
    keyLight.castShadow = true;
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(initialTheme.ring, 1.6, 10);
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
    const loadedScenes: THREE.Object3D[] = [];
    const textures: Partial<Record<TextureKey, THREE.Texture>> = {};
    let modelReady = false;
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

    const assignTexture = (material: THREE.MeshStandardMaterial, key: TextureKey) => {
      const texture = textures[key];
      if (!texture) return;
      material.map = texture;
      material.color.set(0xffffff);
      material.needsUpdate = true;
    };

    const configureMaterial = (material: THREE.Material) => {
      const name = material.name;
      if (HIDDEN_FACE_MATERIALS.has(name)) return;
      const standard = material as THREE.MeshStandardMaterial;
      if (!('metalness' in standard) || !('roughness' in standard)) return;

      // glTF 未写 pbrMetallicRoughness 时 metallicFactor 默认是 1；
      // 没有环境贴图时金属材质几乎只剩暗色高光，所以这里显式改成非金属。
      standard.metalness = 0;

      if (name.startsWith('MI_Face_Skin_Baked')) {
        standard.roughness = 0.55;
        assignTexture(standard, 'head');
      } else if (name === 'MI_Body_Baked') {
        standard.roughness = 0.62;
        assignTexture(standard, 'body');
      } else if (name === 'MI_Teeth_Baked') {
        standard.roughness = 0.35;
        assignTexture(standard, 'teeth');
      } else if (name === 'FaySuitMaterial') {
        standard.roughness = 0.78;
        assignTexture(standard, 'suit');
      } else if (name === 'NewMaterial') {
        // 真实角色的鞋子（Outfits 骨架网格）
        standard.roughness = 0.42;
        standard.color.set(0x1c2c4a);
      } else if (name === 'WorldGridMaterial') {
        // 头发卡片：用 CardsAtlas 的 R 通道（发丝覆盖）做 alpha 裁剪
        standard.roughness = 0.55;
        standard.color.set(0x8a7264);
        const hairAlpha = textures.hairAlpha;
        if (hairAlpha) {
          standard.alphaMap = hairAlpha;
          standard.alphaTest = 0.18;
          standard.side = THREE.DoubleSide;
          standard.needsUpdate = true;
        }
      } else if (name === 'MI_EyeL_Baked' || name === 'MI_EyeR_Baked') {
        // 眼球网格的 UV 是以前向为圆心的极坐标展开，因此径向合成的虹膜/巩膜贴图可直接贴合。
        standard.roughness = 0.18;
        const eyeTexture = textures.eye;
        if (eyeTexture) {
          standard.map = eyeTexture;
          standard.color.set(0xffffff);
          standard.needsUpdate = true;
        } else {
          standard.color.set(0x2b2019);
        }
      } else if (name === 'HeelsMaterial') {
        standard.roughness = 0.5;
      }
    };

    const gltfLoader = new GLTFLoader();
    const textureLoader = new THREE.TextureLoader();

    const loadTextures = Promise.all(
      (Object.entries(TEXTURE_URLS) as Array<[TextureKey, string]>).map(async ([key, url]) => {
        try {
          const texture = await textureLoader.loadAsync(url);
          if (disposed) {
            texture.dispose();
            return;
          }
          if (key === 'hairAlpha') {
            texture.colorSpace = THREE.NoColorSpace;
          } else {
            texture.colorSpace = THREE.SRGBColorSpace;
          }
          // GLTFLoader 按 glTF 约定关闭了 UV 翻转；手工挂的贴图也要保持同一约定，
          // 否则贴图上下颠倒（脸部错位、制服 UV 岛对不上出现破洞）。
          texture.flipY = false;
          texture.needsUpdate = true;
          texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
          textures[key] = texture;
        } catch {
          // 贴图缺失不阻塞模型：保留纯色材质即可。
        }
      }),
    );
    const loadModels = Promise.all(MODEL_URLS.map((url) => gltfLoader.loadAsync(url).catch(() => null)));

    void Promise.all([loadTextures, loadModels]).then(([, gltfs]) => {
      if (disposed) return;
      if (gltfs.some((gltf) => gltf === null)) {
        // 任一模型失败就整体回退占位人形，避免只显示半个人。
        proceduralParts.forEach((part) => {
          part.visible = true;
        });
        return;
      }

      gltfs.forEach((gltf) => {
        const root = gltf!.scene;
        root.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          const meshMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          meshMaterials.forEach((material) => configureMaterial(material));
          if (meshMaterials.every((material) => HIDDEN_FACE_MATERIALS.has(material.name))) {
            mesh.visible = false;
            return;
          }
          if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) mesh.frustumCulled = false;
        });
        characterRoot.add(root);
        loadedScenes.push(root);
        rig.addModel(root);
      });

      // 隐藏躯干/大腿等被制服覆盖的身体面，保留手臂与小腿，让袖口与手自然相连。
      hideBodyFacesCoveredByOutfit(loadedScenes[0]);

      // 头发是静态卡片网格（世界坐标在头顶），挂到 body 的 head 骨上跟随转头/点头。
      const hairRoot = loadedScenes[MODEL_URLS.length - 1];
      let headBone: THREE.Object3D | null = null;
      const findHeadBone = (root: THREE.Object3D): THREE.Object3D | null => {
        let found: THREE.Object3D | null = null;
        root.traverse((obj) => {
          if (!found && obj.name === 'head' && (obj as THREE.Bone).isBone) found = obj;
        });
        return found;
      };
      headBone = findHeadBone(loadedScenes[0]);
      if (headBone && hairRoot) {
        characterRoot.updateMatrixWorld(true);
        headBone.attach(hairRoot);
      }

      proceduralParts.forEach((part) => {
        part.visible = false;
      });
      modelReady = true;

      // 按模型包围盒取景：全身入镜、居中，不切脚。
      characterRoot.updateMatrixWorld(true);
      modelBox.makeEmpty();
      loadedScenes.forEach((root) => modelBox.expandByObject(root));
      const size = modelBox.getSize(new THREE.Vector3());
      const center = modelBox.getCenter(new THREE.Vector3());
      camTarget.set(center.x, center.y + size.y * 0.03, center.z);
      framingReady = true;
      zoomFactor = 1;
      homeDistance = computeHomeDistance(camera.aspect);
      camera.position.set(camTarget.x, camTarget.y + size.y * 0.04, camTarget.z + homeDistance);
      camera.lookAt(camTarget);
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
            visemeSteps = buildVisemeSteps(cue.text, cue.rate);
            visemeTotalMs = getVisemeDuration(visemeSteps);
          }
          const cueMs = now - cue.startedAt;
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
      Object.values(textures).forEach((texture) => texture?.dispose());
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
