import * as THREE from 'three';

type Point = [number, number, number];
type Paint = THREE.Material;

/** 本地预览角色。对外只暴露舞台已有的关节与配色，不持有会话或语音状态。 */
export function createAmberGuide(characterRoot: THREE.Group, palette: {
  primary: number; secondary: number; accent: number;
}) {
  const enamel = (color: number, roughness = .48) => new THREE.MeshStandardMaterial({ color, roughness });
  const unlit = (color: number) => new THREE.MeshBasicMaterial({ color });
  const suitMat = enamel(palette.primary);
  const secondaryMat = enamel(palette.secondary);
  const accentMat = enamel(palette.accent);
  const porcelain = enamel(0xf6f9ff, .32);
  const hair = enamel(0x1b203c, .38);
  const sheen = enamel(0x2e3458, .37);
  const skin = enamel(0xffc5a1, .78);
  const amber = enamel(0xffa52b, .3);
  const ink = unlit(0x1a1731);
  const sparkle = unlit(0xffffff);
  const blueLight = unlit(0x79f1ff);
  const sphere = new THREE.SphereGeometry(1, 28, 20);

  function mesh(parent: THREE.Object3D, shape: THREE.BufferGeometry, paint: Paint, pos: Point) {
    const part = new THREE.Mesh(shape, paint);
    part.position.set(...pos);
    parent.add(part);
    return part;
  }

  function group(parent: THREE.Object3D, pos: Point) {
    const joint = new THREE.Group();
    joint.position.set(...pos);
    parent.add(joint);
    return joint;
  }

  function oval(parent: THREE.Object3D, paint: Paint, pos: Point, scale: Point) {
    const part = mesh(parent, sphere, paint, pos);
    part.scale.set(...scale);
    return part;
  }

  function line(parent: THREE.Object3D, paint: Paint, radius: number, points: Point[]) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    return mesh(parent, new THREE.TubeGeometry(curve, 20, radius, 8, false), paint, [0, 0, 0]);
  }

  // 横截面为椭圆的旋转体，用于外套、衣领、裙摆和鞋靴。
  function profile(parent: THREE.Object3D, paint: Paint, rows: [number, number][], depth = 1) {
    const shape = new THREE.LatheGeometry(rows.map(([r, y]) => new THREE.Vector2(r, y)), 40);
    const part = mesh(parent, shape, paint, [0, 0, 0]);
    part.scale.z = depth;
    return part;
  }

  const headGroup = group(characterRoot, [0, 1.605, 0]);
  const face = new THREE.SphereGeometry(1, 80, 56);
  const vertices = face.getAttribute('position');
  const colors = [];
  const cheek = new THREE.Color(0xff8b85);
  const peach = new THREE.Color(0xffd1b2);
  for (let i = 0; i < vertices.count; i++) {
    const x = Math.abs(vertices.getX(i));
    const y = vertices.getY(i);
    const weight = Math.exp(-(((x - .54) / .26) ** 2 + ((y + .30) / .14) ** 2));
    const color = peach.clone().lerp(cheek, weight * .8);
    colors.push(color.r, color.g, color.b);
  }
  face.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const faceMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 });
  mesh(headGroup, face, faceMat, [0, 0, 0]).scale.set(.385, .388, .36);
  oval(headGroup, skin, [0, -.093, .349], [.024, .018, .018]);

  function eye(side: number) {
    const joint = group(headGroup, [side * .143, -.027, .333]);
    joint.rotation.y = side * .36;
    oval(joint, sparkle, [0, 0, 0], [.076, .078, .019]);
    oval(joint, ink, [-side * .006, .004, .013], [.058, .075, .014]);
    oval(joint, unlit(0x785037), [-side * .006, -.004, .023], [.048, .061, .01]);
    oval(joint, ink, [-side * .006, .008, .03], [.041, .05, .01]);
    oval(joint, sparkle, [-.019, .032, .04], [.017, .017, .006]);
    oval(joint, sparkle, [.022, -.022, .04], [.008, .008, .004]);
    line(joint, ink, .008, [
      [-side * .066, .032, 0], [-side * .015, .078, .01],
      [side * .044, .069, .015], [side * .079, .041, 0], [side * .09, .052, 0],
    ]);
    line(headGroup, hair, .009, [
      [side * .088, .092, .342], [side * .146, .107, .326], [side * .2, .091, .301],
    ]);
    return joint;
  }
  const leftEye = eye(-1);
  const rightEye = eye(1);
  const mouthMesh = group(headGroup, [0, -.16, .329]);
  mouthMesh.rotation.x = .43;
  line(mouthMesh, unlit(0x923e47), .007, [
    [-.055, .01, -.002], [0, -.01, .006], [.055, .01, -.002],
  ]);
  oval(mouthMesh, unlit(0xb54853), [0, -.003, .004], [.037, .011, .004]);

  // 短发后片与前额分开成型，发际线绕开眼睛，侧面保留耳机的空间。
  oval(headGroup, hair, [0, .025, -.154], [.425, .443, .328]);
  oval(headGroup, hair, [0, .251, -.023], [.406, .225, .383]);
  for (const side of [-1, 1]) {
    oval(headGroup, hair, [side * .342, .002, -.005], [.105, .354, .28]).rotation.z = side * .11;
    oval(headGroup, hair, [side * .315, .152, .14], [.089, .278, .14]).rotation.z = side * .38;
    oval(headGroup, sheen, [side * .346, .185, .16], [.035, .213, .078]).rotation.z = side * .4;
    const headset = group(headGroup, [side * .398, -.051, .064]);
    headset.rotation.y = side * -.32;
    oval(headset, secondaryMat, [0, 0, 0], [.08, .156, .157]);
    oval(headset, porcelain, [side * .047, 0, 0], [.08, .142, .145]);
    oval(headset, suitMat, [side * .088, 0, 0], [.046, .114, .115]);
    mesh(headset, new THREE.TorusGeometry(.088, .009, 10, 48), blueLight, [side * .12, 0, 0]).rotation.y = Math.PI / 2;
    oval(headset, porcelain, [side * .122, 0, 0], [.02, .058, .058]);
  }
  // 偏分刘海和琥珀色发饰
  oval(headGroup, hair, [-.11, .258, .286], [.27, .109, .109]).rotation.z = .46;
  oval(headGroup, hair, [.219, .244, .238], [.177, .082, .096]).rotation.z = -.74;
  line(headGroup, sheen, .009, [[-.317,.178,.282],[-.21,.249,.37],[-.079,.31,.386],[.05,.4,.308]]);
  line(headGroup, amber, .014, [[.247, .224, .34], [.283, .202, .332], [.313, .178, .319]]);
  line(headGroup, blueLight, .009, [[.245, .193, .332], [.276, .174, .325], [.307, .154, .307]]);
  line(headGroup, secondaryMat, .012, [[-.469,-.093,.151],[-.39,-.16,.306],[-.264,-.187,.37],[-.16,-.186,.373]]);
  oval(headGroup, porcelain, [-.163,-.186,.373], [.049,.026,.026]);
  oval(headGroup, amber, [-.138,-.182,.395], [.011,.01,.007]);

  // 立领短外套，前襟和肩章共用原角色配色。
  profile(characterRoot, skin, [[.08,1.17],[.087,1.31]]);
  profile(characterRoot, porcelain, [[.01,.795],[.218,.8],[.226,.852],[.188,.969],[.222,1.11],[.203,1.165],[.124,1.21],[0,1.21]], .78);
  profile(characterRoot, suitMat, [[.12,1.166],[.135,1.223],[.094,1.24],[.069,1.224]]);
  profile(characterRoot, secondaryMat, [[0,.598],[.289,.602],[.296,.631],[.217,.826],[0,.83]], .75);
  profile(characterRoot, suitMat, [[.295,.616],[.296,.64],[.284,.659]], .758);
  profile(characterRoot, accentMat, [[.225,.81],[.229,.826],[.224,.842]], .8);
  line(characterRoot, suitMat, .009, [[0,.84,.178],[0,.86,.178],[0,.969,.15],[0,1.11,.175],[0,1.165,.162],[0,1.204,.129]]);
  mesh(characterRoot, new THREE.OctahedronGeometry(.043), amber, [.092,1.09,.158]);
  for (const side of [-1, 1]) {
    const foot = group(characterRoot, [side * .103, 0, side * -.024]);
    foot.rotation.y = side * .12;
    oval(foot, secondaryMat, [0,.471,0], [.079,.253,.078]);
    profile(foot, porcelain, [[.077,.077],[.075,.175],[.09,.369],[.084,.39],[0,.39]]);
    profile(foot, suitMat, [[.09,.345],[.093,.37],[.089,.385]]);
    oval(foot, suitMat, [0,.042,.038], [.098,.039,.141]);
    oval(foot, porcelain, [0,.087,.04], [.098,.07,.14]);
  }
  function arm(side: number) {
    const joint = group(characterRoot, [side * .208, 1.122, 0]);
    oval(joint, suitMat, [0,-.042,0], [.085,.109,.11]);
    oval(joint, porcelain, [0,-.203,.023], [.081,.225,.091]);
    mesh(joint, new THREE.CylinderGeometry(.071,.065,.055,28), suitMat, [0,-.369,.043]);
    oval(joint, skin, [0,-.45,.059], [.053,.087,.065]);
    oval(joint, skin, [-side * .037,-.437,.106], [.029,.053,.025]).rotation.z = -side * .44;
    return joint;
  }
  // 按关节绕 Z 轴的方向配对，使抬臂时手从身体外侧向上挥动。
  const leftArmGroup = arm(1);
  const rightArmGroup = arm(-1);
  return { suitMat, secondaryMat, accentMat, headGroup, leftEye, rightEye, mouthMesh, leftArmGroup, rightArmGroup };
}
