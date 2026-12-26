import * as THREE from 'three';

/**
 * 把 Rocketbox（Bip01 骨架）的动作重定向到 Avaturn（Mixamo 命名骨架）。
 *
 * 外观与蒙皮完全保留 Avaturn 自己的骨架与网格；每帧由 Rocketbox 骨骼的动画结果
 * 驱动 Avaturn 对应骨骼的旋转/骨盆位移。两套骨架静止姿态不同（Rocketbox A-pose，
 * Avaturn T-pose）且局部轴向不同，所以：
 * 1. 静止时用「骨骼→子骨骼方向」求最小旋转 align，把 Avaturn 骨骼朝向对齐到
 *    Rocketbox 的 A-pose；
 * 2. 动画时求 Rocketbox 相对静止姿态的世界旋转增量 delta = animWorld * restWorld⁻¹；
 * 3. Avaturn 目标世界旋转 = delta * align * targetRestWorld，再换算回局部旋转。
 *
 * GLTFLoader 会把节点名里的空格换成下划线（Bip01 Pelvis → Bip01_Pelvis），
 * 所以骨骼查找统一用 normalize 后的名字。
 */
interface BonePair {
  source: THREE.Bone;
  target: THREE.Bone;
  sourceRestWorld: THREE.Quaternion;
  targetRestWorld: THREE.Quaternion;
  align: THREE.Quaternion;
}

const normalize = (name: string) => name.replace(/[\s_]/g, '').toLowerCase();

// [Rocketbox 骨骼, Avaturn 骨骼, Rocketbox 子骨骼, Avaturn 子骨骼]，父骨骼在前。
const BONE_MAP: Array<[string, string, string | null, string | null]> = [
  ['Bip01 Pelvis', 'Hips', 'Bip01 Spine', 'Spine'],
  ['Bip01 Spine', 'Spine', 'Bip01 Spine1', 'Spine1'],
  ['Bip01 Spine1', 'Spine1', 'Bip01 Spine2', 'Spine2'],
  ['Bip01 Spine2', 'Spine2', 'Bip01 Neck', 'Neck'],
  ['Bip01 Neck', 'Neck', 'Bip01 Head', 'Head'],
  ['Bip01 Head', 'Head', null, null],
  ['Bip01 L Clavicle', 'LeftShoulder', 'Bip01 L UpperArm', 'LeftArm'],
  ['Bip01 L UpperArm', 'LeftArm', 'Bip01 L Forearm', 'LeftForeArm'],
  ['Bip01 L Forearm', 'LeftForeArm', 'Bip01 L Hand', 'LeftHand'],
  ['Bip01 L Hand', 'LeftHand', 'Bip01 L Finger2', 'LeftHandMiddle1'],
  ['Bip01 R Clavicle', 'RightShoulder', 'Bip01 R UpperArm', 'RightArm'],
  ['Bip01 R UpperArm', 'RightArm', 'Bip01 R Forearm', 'RightForeArm'],
  ['Bip01 R Forearm', 'RightForeArm', 'Bip01 R Hand', 'RightHand'],
  ['Bip01 R Hand', 'RightHand', 'Bip01 R Finger2', 'RightHandMiddle1'],
  ['Bip01 L Thigh', 'LeftUpLeg', 'Bip01 L Calf', 'LeftLeg'],
  ['Bip01 L Calf', 'LeftLeg', 'Bip01 L Foot', 'LeftFoot'],
  ['Bip01 L Foot', 'LeftFoot', 'Bip01 L Toe0', 'LeftToeBase'],
  ['Bip01 R Thigh', 'RightUpLeg', 'Bip01 R Calf', 'RightLeg'],
  ['Bip01 R Calf', 'RightLeg', 'Bip01 R Foot', 'RightFoot'],
  ['Bip01 R Foot', 'RightFoot', 'Bip01 R Toe0', 'RightToeBase'],
];

// 手指：Rocketbox Finger0=拇指, 1=食指, 2=中指, 3=无名指, 4=小指；各 3 节。
const FINGER_NAMES = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const;
for (const side of ['L', 'R'] as const) {
  const dstSide = side === 'L' ? 'Left' : 'Right';
  FINGER_NAMES.forEach((finger, f) => {
    for (let seg = 0; seg < 3; seg++) {
      const srcChild = seg === 0 ? `Bip01 ${side} Finger${f}1` : seg === 1 ? `Bip01 ${side} Finger${f}2` : null;
      const dstChild = seg === 0 ? `${dstSide}Hand${finger}2` : seg === 1 ? `${dstSide}Hand${finger}3` : null;
      BONE_MAP.push([
        `Bip01 ${side} Finger${f}${seg === 0 ? '' : seg}`,
        `${dstSide}Hand${finger}${seg + 1}`,
        srcChild,
        dstChild,
      ]);
    }
  });
}

export class RocketboxRetarget {
  private readonly pairs: BonePair[] = [];
  private readonly sourceRoot: THREE.Object3D;
  private readonly sourcePelvis: THREE.Bone;
  private readonly targetHips: THREE.Bone;
  private readonly sourcePelvisRest = new THREE.Vector3();
  private readonly targetHipsRestLocal = new THREE.Vector3();
  private readonly pelvisScale: number;
  private readonly targetWorld = new Map<THREE.Bone, THREE.Quaternion>();

  constructor(sourceRoot: THREE.Object3D, targetRoot: THREE.Object3D) {
    this.sourceRoot = sourceRoot;
    sourceRoot.updateMatrixWorld(true);
    targetRoot.updateMatrixWorld(true);

    const sourceBones = new Map<string, THREE.Bone>();
    sourceRoot.traverse((o) => {
      if ((o as THREE.Bone).isBone) sourceBones.set(normalize(o.name), o as THREE.Bone);
    });
    const targetBones = new Map<string, THREE.Bone>();
    targetRoot.traverse((o) => {
      if ((o as THREE.Bone).isBone) targetBones.set(normalize(o.name), o as THREE.Bone);
    });

    const worldPos = (bone: THREE.Object3D) => bone.getWorldPosition(new THREE.Vector3());
    const missing: string[] = [];
    for (const [srcName, dstName, srcChildName, dstChildName] of BONE_MAP) {
      const src = sourceBones.get(normalize(srcName));
      const dst = targetBones.get(normalize(dstName));
      if (!src || !dst) {
        missing.push(`${srcName} -> ${dstName}`);
        continue;
      }
      const srcPos = worldPos(src);
      const dstPos = worldPos(dst);
      const srcDir = new THREE.Vector3();
      const dstDir = new THREE.Vector3();
      if (srcChildName && sourceBones.has(normalize(srcChildName))) {
        srcDir.copy(worldPos(sourceBones.get(normalize(srcChildName))!)).sub(srcPos);
      } else if (src.parent) {
        srcDir.copy(srcPos).sub(worldPos(src.parent));
      }
      if (dstChildName && targetBones.has(normalize(dstChildName))) {
        dstDir.copy(worldPos(targetBones.get(normalize(dstChildName))!)).sub(dstPos);
      } else if (dst.parent) {
        dstDir.copy(dstPos).sub(worldPos(dst.parent));
      }
      // 头部用双眼中点相对头骨的位置作为朝向（前上方）。
      if (srcName === 'Bip01 Head' || dstName === 'Head') {
        const sEyes = [sourceBones.get(normalize('Bip01 LEye')), sourceBones.get(normalize('Bip01 REye'))];
        if (sEyes[0] && sEyes[1]) {
          srcDir.copy(worldPos(sEyes[0]!)).add(worldPos(sEyes[1]!)).multiplyScalar(0.5).sub(srcPos);
        }
        const tEyes = [targetBones.get(normalize('LeftEye')), targetBones.get(normalize('RightEye'))];
        if (tEyes[0] && tEyes[1]) {
          dstDir.copy(worldPos(tEyes[0]!)).add(worldPos(tEyes[1]!)).multiplyScalar(0.5).sub(dstPos);
        }
      }
      const align = new THREE.Quaternion();
      if (srcDir.lengthSq() > 1e-10 && dstDir.lengthSq() > 1e-10) {
        align.setFromUnitVectors(dstDir.normalize(), srcDir.normalize());
      }
      const sourceRestWorld = src.getWorldQuaternion(new THREE.Quaternion());
      const targetRestWorld = dst.getWorldQuaternion(new THREE.Quaternion());
      this.pairs.push({ source: src, target: dst, sourceRestWorld, targetRestWorld, align });
    }
    if (missing.length) {
      console.warn('[RocketboxRetarget] unmatched bones:', missing);
    }

    this.sourcePelvis = sourceBones.get(normalize('Bip01 Pelvis'))!;
    this.targetHips = targetBones.get(normalize('Hips'))!;
    this.sourcePelvis.getWorldPosition(this.sourcePelvisRest);
    this.targetHipsRestLocal.copy(this.targetHips.position);
    const targetHipsWorld = worldPos(this.targetHips);
    this.pelvisScale = targetHipsWorld.y / Math.max(0.001, this.sourcePelvisRest.y);
  }

  /** 每帧在 AvatarAnimator.update 之后调用。 */
  update(): void {
    this.sourceRoot.updateMatrixWorld(true);
    this.targetWorld.clear();

    for (const pair of this.pairs) {
      // 源骨骼动画后的世界旋转相对静止姿态的世界旋转增量。
      const animWorld = pair.source.getWorldQuaternion(new THREE.Quaternion());
      const delta = animWorld.multiply(pair.sourceRestWorld.clone().invert());
      // 目标期望世界旋转 = delta * align * targetRestWorld
      const desired = delta.multiply(pair.align).multiply(pair.targetRestWorld);

      const parent = pair.target.parent;
      const parentWorld = parent && (parent as THREE.Bone).isBone
        ? (this.targetWorld.get(parent as THREE.Bone) ?? parent.getWorldQuaternion(new THREE.Quaternion()))
        : (parent ? parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion());
      // 目标局部旋转 = inv(parentWorld) * desired
      pair.target.quaternion.copy(parentWorld.clone().invert()).multiply(desired);
      this.targetWorld.set(pair.target, desired);
    }

    // 骨盆位移：源骨盆相对静止的世界位移按身高比例映射到 Avaturn Hips 局部坐标。
    const currentPelvis = this.sourcePelvis.getWorldPosition(new THREE.Vector3());
    const deltaPos = currentPelvis.sub(this.sourcePelvisRest).multiplyScalar(this.pelvisScale);
    const hipsParent = this.targetHips.parent;
    if (hipsParent) {
      const parentWorld = hipsParent.getWorldQuaternion(new THREE.Quaternion());
      deltaPos.applyQuaternion(parentWorld.invert());
    }
    this.targetHips.position.copy(this.targetHipsRestLocal).add(deltaPos);
  }
}
