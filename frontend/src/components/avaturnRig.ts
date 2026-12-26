import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface AvaturnAvatar {
  scene: THREE.Group;
  setMorph(name: string, weight: number): boolean;
  dispose(): void;
}

/** 加载 Avaturn GLB，并用与 Rocketbox Avatar 相同的 setMorph 接口暴露表情形变。 */
export async function loadAvaturnAvatar(url: string): Promise<AvaturnAvatar> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const root = gltf.scene;
  const morphMeshes: THREE.Mesh[] = [];
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    obj.frustumCulled = false;
    geometries.add(obj.geometry);
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((m) => {
      materials.add(m);
      if (m.name === 'avaturn_hair_1_material' && m.transparent) {
        // 长发片层用 alphaTest 做透明裁剪，避免透明排序造成的整片发丝消失。
        m.transparent = false;
        m.alphaTest = 0.08;
        m.depthWrite = true;
        m.side = THREE.DoubleSide;
        m.needsUpdate = true;
      }
    });
    if (obj.morphTargetDictionary && obj.morphTargetInfluences) morphMeshes.push(obj);
  });
  const setMorph = (name: string, weight: number): boolean => {
    let found = false;
    for (const mesh of morphMeshes) {
      const index = mesh.morphTargetDictionary?.[name];
      if (index === undefined || !mesh.morphTargetInfluences) continue;
      mesh.morphTargetInfluences[index] = THREE.MathUtils.clamp(weight, 0, 1);
      found = true;
    }
    return found;
  };
  return {
    scene: root,
    setMorph,
    dispose: () => {
      root.removeFromParent();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => {
        Object.values(m).forEach((v) => {
          if (v instanceof THREE.Texture) v.dispose();
        });
        m.dispose();
      });
    },
  };
}
