import * as THREE from 'three';

interface BoneEntry {
  bone: THREE.Object3D;
  rest: THREE.Quaternion;
}

const _euler = new THREE.Euler();
const _delta = new THREE.Quaternion();

/**
 * 按骨名管理已加载模型的骨骼。
 * body / face / heels 各带一套骨架，同名骨要一起驱动才能保持外观对齐；
 * 所有旋转都是“在静止四元数上叠加增量”，避免覆盖骨骼的 bind 旋转。
 */
export class DigitalHumanRig {
  private entries = new Map<string, BoneEntry[]>();

  addModel(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (!(obj as THREE.Bone).isBone) return;
      const list = this.entries.get(obj.name) ?? [];
      list.push({ bone: obj, rest: obj.quaternion.clone() });
      this.entries.set(obj.name, list);
    });
  }

  has(name: string): boolean {
    return (this.entries.get(name)?.length ?? 0) > 0;
  }

  /** 施加 XYZ 欧拉增量（弧度）。 */
  applyDelta(name: string, x: number, y: number, z: number): void {
    const list = this.entries.get(name);
    if (!list) return;
    _euler.set(x, y, z);
    _delta.setFromEuler(_euler);
    for (const { bone, rest } of list) {
      bone.quaternion.copy(rest).multiply(_delta);
    }
  }

  resetAll(): void {
    for (const list of this.entries.values()) {
      for (const { bone, rest } of list) bone.quaternion.copy(rest);
    }
  }

  clear(): void {
    this.entries.clear();
  }
}
