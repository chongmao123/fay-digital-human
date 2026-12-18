import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { DialogueState } from '@/types/client';

export interface DigitalHumanStage3DProps {
  /** 对应 3.2/4.3.1 的动画状态：待机、打招呼、聆听、思考、回复/讲解 */
  animationState: DialogueState | 'explaining';
  /** 是否正在语音输出（驱动唇形同步口型） */
  isSpeaking?: boolean;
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

/**
 * 基于 Three.js 的 3D 数字人渲染舞台底座：
 * - 支持待机/打招呼/聆听/思考/讲解动画平滑融合 (lerp)
 * - 支持 2~4 秒随机眨眼与语音口型驱动
 * - 优先加载 UE 导出的 Fay MetaHuman glb，失败时回退到程序化占位人形
 */
export const DigitalHumanStage3D: React.FC<DigitalHumanStage3DProps> = ({
  animationState,
  isSpeaking = false,
  avatarRole = '教育讲师',
  sceneName = '展厅',
  interactiveOrbit = true,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ animationState, isSpeaking, avatarRole, sceneName });
  stateRef.current = { animationState, isSpeaking, avatarRole, sceneName };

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
    camera.position.set(0, 1.55, 3.6);
    camera.lookAt(0, 1.2, 0);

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
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.14, 48), floorMat);
    pedestal.position.y = -0.07;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const ringMat = new THREE.MeshBasicMaterial({ color: initialTheme.ring });
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.018, 16, 64), ringMat);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.01;
    scene.add(glowRing);

    // 数字人根骨骼节点
    const characterRoot = new THREE.Group();
    scene.add(characterRoot);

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

    // 下肢/裙装底座
    const lowerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.85, 24), secondaryMat);
    lowerBody.position.y = 0.43;
    lowerBody.castShadow = true;
    characterRoot.add(lowerBody);

    // 躯干
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.62, 24), suitMat);
    torso.position.y = 1.15;
    torso.castShadow = true;
    characterRoot.add(torso);

    // 胸针/领饰
    const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), accentMat);
    badge.position.set(0.08, 1.28, 0.19);
    characterRoot.add(badge);

    // 头部组（支持点头、侧倾、眨眼、口型）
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

    // 眼睛（用于 2~4 秒随机眨眼）
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), eyeMat);
    leftEye.position.set(-0.065, 0.02, 0.165);
    const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), eyeMat);
    rightEye.position.set(0.065, 0.02, 0.165);
    headGroup.add(leftEye, rightEye);

    // 口型节点（用于 TTS 唇形同步）
    const mouthMat = new THREE.MeshBasicMaterial({ color: 0xb91c1c });
    const mouthMesh = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.015, 0.02), mouthMat);
    mouthMesh.position.set(0, -0.065, 0.172);
    headGroup.add(mouthMesh);

    // 左右手臂关节组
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

    // 思考状态头顶悬浮光环
    const thinkHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.012, 12, 48),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 }),
    );
    thinkHalo.rotation.x = Math.PI / 2;
    thinkHalo.position.set(0, 1.94, 0);
    characterRoot.add(thinkHalo);

    // UE 导出的 Fay MetaHuman 模型；加载成功后隐藏程序化占位人形。
    // 直接用面部骨骼在浏览器里驱动眨眼与口型，无需 UE 窗口。
    const proceduralParts = [...characterRoot.children];
    const loadedModels: THREE.Object3D[] = [];
    let ueHeadBone: THREE.Object3D | null = null;
    let jawBone: THREE.Object3D | null = null;
    let mouthUpper: THREE.Object3D | null = null;
    let mouthLower: THREE.Object3D | null = null;
    const eyelidBones: THREE.Object3D[] = [];
    const loader = new GLTFLoader();
    const textureLoader = new THREE.TextureLoader();
    // glb 因 UE 材质烘焙崩溃而丢失贴图，这里按材质名重新挂回 UE 烘焙贴图。
    const attachTexture = (material: THREE.Material, textureUrl: string) => {
      const standard = material as THREE.MeshStandardMaterial;
      textureLoader.load(textureUrl, (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        standard.map = texture;
        standard.color.set(0xffffff);
        standard.needsUpdate = true;
      });
    };
    const loadUeModel = (url: string, textureFor: (materialName: string) => string | null) => {
      loader.load(
        url,
        (gltf) => {
          gltf.scene.traverse((child) => {
            if (!ueHeadBone && child.name.toLowerCase() === 'head') {
              ueHeadBone = child;
            }
            if (!jawBone && child.name === 'FACIAL_C_Jaw') jawBone = child;
            if (!mouthUpper && child.name === 'FACIAL_C_MouthUpper') mouthUpper = child;
            if (!mouthLower && child.name === 'FACIAL_C_MouthLower') mouthLower = child;
            if (child.name.startsWith('FACIAL_L_EyelidUpper') ||
                child.name.startsWith('FACIAL_R_EyelidUpper')) {
              eyelidBones.push(child);
            }
            const mesh = child as THREE.Mesh;
            if (!mesh.isMesh) return;
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            materials.forEach((material) => {
              const textureUrl = textureFor(material?.name ?? '');
              if (textureUrl) attachTexture(material, textureUrl);
            });
          });
          characterRoot.add(gltf.scene);
          loadedModels.push(gltf.scene);
          if (loadedModels.length >= 4) {
            proceduralParts.forEach((part) => {
              part.visible = false;
            });
          }
        },
        undefined,
        () => {
          // 模型加载失败时保留程序化人形，数字人链路仍可用。
        },
      );
    };
    loadUeModel('/models/fay_body.glb', () => '/models/textures/body_bc.jpg');
    loadUeModel('/models/fay_face.glb', (name) => {
      if (name.includes('Skin')) return '/models/textures/head_bc.jpg';
      if (name.includes('Teeth')) return '/models/textures/teeth_bc.jpg';
      return null;
    });
    loadUeModel('/models/fay_suit.glb', () => '/models/textures/suit_diffuse.jpg');
    loadUeModel('/models/fay_heels.glb', () => null);

    // 交互轨道控制（简易零依赖拖拽旋转+滚轮缩放）
    let isDragging = false;
    let prevX = 0;
    let targetYaw = 0;
    let targetCamZ = 3.6;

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
      targetCamZ = THREE.MathUtils.clamp(targetCamZ + e.deltaY * 0.002, 2.2, 5.4);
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
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    // 随机眨眼调度器（2-4秒随机）
    let nextBlinkTime = performance.now() + 2000 + Math.random() * 2000;
    let blinkEndTime = 0;
    let animId = 0;

    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      const now = performance.now();
      const { animationState: curState, isSpeaking: speaking, avatarRole: curRole, sceneName: curScene } =
        stateRef.current;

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

      // 目标姿态角（用于动画融合）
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

      // 动画平滑融合 (Animation Blending)
      leftArmGroup.rotation.z = THREE.MathUtils.lerp(leftArmGroup.rotation.z, leftArmZ, 0.1);
      leftArmGroup.rotation.x = THREE.MathUtils.lerp(leftArmGroup.rotation.x, leftArmX, 0.1);
      rightArmGroup.rotation.z = THREE.MathUtils.lerp(rightArmGroup.rotation.z, rightArmZ, 0.1);
      rightArmGroup.rotation.x = THREE.MathUtils.lerp(rightArmGroup.rotation.x, rightArmX, 0.1);
      headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, headRotX, 0.1);
      headGroup.rotation.z = THREE.MathUtils.lerp(headGroup.rotation.z, headRotZ, 0.1);
      if (loadedModels.length >= 4 && ueHeadBone) {
        // 导入模型没有动画片段，用头骨做轻微姿态融合；幅度小于程序化人形以免夸张。
        ueHeadBone.rotation.x = THREE.MathUtils.lerp(ueHeadBone.rotation.x, headRotX * 0.35, 0.1);
        ueHeadBone.rotation.z = THREE.MathUtils.lerp(ueHeadBone.rotation.z, headRotZ * 0.35, 0.1);
      }
      if (loadedModels.length >= 4) {
        // 眨眼：眼睑骨骼短促下压。
        const blink = now < blinkEndTime ? 0.42 : 0;
        eyelidBones.forEach((bone) => {
          bone.rotation.x = THREE.MathUtils.lerp(bone.rotation.x, blink, 0.5);
        });
        // 口型：说话时下颌/上下唇随节奏开合，停说后回位。
        const open = speaking ? 0.10 + Math.abs(Math.sin(elapsed * 15)) * 0.26 : 0;
        if (jawBone) jawBone.rotation.x = THREE.MathUtils.lerp(jawBone.rotation.x, open, 0.35);
        if (mouthUpper) mouthUpper.rotation.x = THREE.MathUtils.lerp(mouthUpper.rotation.x, -open * 0.35, 0.35);
        if (mouthLower) mouthLower.rotation.x = THREE.MathUtils.lerp(mouthLower.rotation.x, open * 0.35, 0.35);
      }
      (thinkHalo.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.lerp(
        (thinkHalo.material as THREE.MeshBasicMaterial).opacity,
        haloOpacity,
        0.1,
      );

      // 呼吸起伏 + 旋转控制
      characterRoot.position.y = Math.sin(elapsed * 1.8) * 0.012;
      characterRoot.rotation.y = THREE.MathUtils.lerp(characterRoot.rotation.y, targetYaw, 0.12);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, 0.1);

      // 唇形驱动（口型张合）
      const mouthTargetY = speaking ? 1 + Math.abs(Math.sin(elapsed * 18)) * 2.4 : 1;
      mouthMesh.scale.y = THREE.MathUtils.lerp(mouthMesh.scale.y, mouthTargetY, 0.45);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      renderer.dispose();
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

