import * as THREE from 'three';

export type StageFraming = 'full' | 'half' | 'close';

/** 身高为一个单位，按待机姿势取景，不跟随每帧变化的手臂包围盒。 */
export function portraitView(framing: StageFraming, aspect: number, height: number, realistic: boolean) {
  const full = framing === 'full';
  const half = framing === 'half';
  const frameHeight = full ? 1.25 : half ? (realistic ? .57 : .76) : (realistic ? .32 : .58);
  const minWidth = full ? .67 : realistic ? (half ? .4 : .26) : .58;
  const span = Math.max(frameHeight, minWidth / Math.max(.2, aspect));
  // 窄屏先给肩膀留空间，再下移焦点，避免头顶留白过多。
  const focus = full ? .47 : Math.max(.5, 1 - span * .4);
  return {
    target: focus * height,
    eye: height * (full ? .7 : realistic ? .925 : .78),
    span: height * span,
  };
}

/** 当前 GLB 的 body 贴图还包含颈部、手和腿。仅在确认模型布局后调色。 */
function tintUniform(geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial) {
  const uv = geometry.getAttribute('uv');
  if (uv?.count !== 3738 || geometry.index?.count !== 15546 || geometry.hasAttribute('color')) return;
  // 检查裙装、衬衫、西装和颈部各自首个顶点的 UV，重排过的模型保留原色。
  if (Math.abs(uv.getX(846) - .05835) > .00001 || Math.abs(uv.getX(1466) - .46105) > .00001 ||
      Math.abs(uv.getX(1725) - .37069) > .00001 || Math.abs(uv.getX(2661) - .49377) > .00001) return;

  // 同一连通网格使用相同的线性色彩倍率，保留衣料原有的明暗、缝线与褶皱。
  const colors = new THREE.BufferAttribute(new Float32Array(uv.count * 3).fill(1), 3);
  const tint = (start: number, end: number, r: number, g: number, b: number) => {
    for (let i = start; i < end; i++) colors.setXYZ(i, r, g, b);
  };
  tint(846, 1218, .74, 1.55, 4.35); // 深蓝裙装
  tint(1466, 1682, 8.7, 18.4, 30); // 翻领
  tint(1682, 1725, 14, 29, 49); // 衬衫前片
  tint(1725, 2661, .85, 1.82, 5.95); // 蓝靛外套
  geometry.setAttribute('color', colors);
  material.vertexColors = true;
}

export function preparePortrait(root: THREE.Object3D) {
  root.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const material = mesh.material;
    if (!(material instanceof THREE.MeshStandardMaterial)) return;
    if (material.name === 'f016_body') {
      tintUniform(mesh.geometry, material);
    } else if (material.name === 'f016_head') {
      // 避免透明发片将整块阴影投到双眼上，保留皮肤自身的法线明暗。
      mesh.receiveShadow = false;
      material.normalScale.multiplyScalar(.63);
    }
  });
}
