import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createAmberGuide } from './amberGuide';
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
 * - 后续可将 GLTFLoader 接入 characterRoot 替换占位人形网格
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

    const camera = new THREE.PerspectiveCamera(
      38,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      50,
    );
    camera.position.set(0, 1.36, 4);
    camera.lookAt(0, 1.025, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setClearColor(0x000000, 0);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 灯光系统
    const ambient = new THREE.HemisphereLight(0xfff9f5, 0xc7d8ff, 1.82);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0xfff3e5, 2.12);
    keyLight.position.set(-3, 5, 5);
    const fill = new THREE.DirectionalLight(0xc6dcff, 1.2);
    fill.position.set(4, 2, 2);
    scene.add(fill);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(initialTheme.ring, 6, 10);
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
    scene.add(pedestal);

    const ringMat = new THREE.MeshBasicMaterial({ color: initialTheme.ring });
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(.603, .006, 10, 80), ringMat);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.01;
    scene.add(glowRing);
    const lightBand = new THREE.Mesh(
      new THREE.CylinderGeometry(.64, .65, .018, 80),
      new THREE.MeshBasicMaterial({ color: 0x709aff }),
    );
    lightBand.position.y = -.057;
    scene.add(lightBand);

    // 透明画布上用渐隐的接触阴影把脚和底座连接起来。
    const shade = new THREE.Mesh(new THREE.CircleGeometry(.47, 48), new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv;
        void main() { gl_FragColor = vec4(.14, .22, .46, .32 * (1. - smoothstep(.0, .5, distance(vUv, vec2(.5))))); }`,
    }));
    shade.rotation.x = -Math.PI / 2;
    shade.scale.y = .65;
    shade.position.y = .002;
    scene.add(shade);

    // 数字人根骨骼节点
    const characterRoot = new THREE.Group();
    scene.add(characterRoot);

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

    // 交互轨道控制（简易零依赖拖拽旋转+滚轮缩放）
    let isDragging = false;
    let prevX = 0;
    let targetYaw = 0;
    let targetCamZ = camera.position.z;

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
      (thinkHalo.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.lerp(
        (thinkHalo.material as THREE.MeshBasicMaterial).opacity,
        haloOpacity,
        0.1,
      );

      // 呼吸起伏 + 旋转控制
      characterRoot.position.y = .003;
      headGroup.position.y = 1.605 + Math.sin(elapsed * 1.8) * .008;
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
      const materials = new Set<THREE.Material>();
      const geometries = new Set<THREE.BufferGeometry>();
      scene.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        geometries.add(node.geometry);
        if (Array.isArray(node.material)) node.material.forEach((m) => materials.add(m));
        else materials.add(node.material);
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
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
        background: `var(--stage-backdrop, #${resolveSceneTheme(sceneName).bg.toString(16)})`,
        cursor: interactiveOrbit ? 'grab' : 'default',
      }}
    />
  );
};
