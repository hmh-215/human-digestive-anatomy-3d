import * as THREE from 'three';
import { labelComponents, nearestVertex } from './LumenAxis.js?v=20261225_v51';
import { applyTissue } from './TissueShader.js?v=20261225_v51';

/**
 * WallLayerLooks.js
 * Bề ngoài của từng lớp thành ống, từ ngoài vào trong: texture nào, dán theo hướng nào, ô texture dài bao
 * nhiêu cm, và chỗ nào trên ống thì đổi sang texture khác.
 */

const smoothstep = THREE.MathUtils.smoothstep;
const TAENIA = { color: '#f7e6d6', strength: 0.85 };

const serosa = (roughness = 0.42) => ({ map: 'serosa', tile: 9, roughness });
const submucosa = { map: 'submucosa', tile: 3, relief: 0.05, roughness: 0.55 };
const fibres = (map, tile, girth) => ({ map, tile, tileAround: girth || tile, relief: 0.05, roughness: 0.55 });

/**
 * tile, tileAround: chiều dài và chiều ngang một ô texture (cm). Có `tileAround` hoặc `around` nghĩa là texture
 * chạy theo trục ống. `zone`: hàm của một đỉnh, trả về tỷ lệ chuyển sang `second`.
 */
const LOOKS = {
  stomach: [
    serosa(),
    fibres('longitudinalMuscle', 6),
    fibres('circularMuscle', 6),
    { map: 'obliqueMuscle', tile: 6, relief: 0.05, roughness: 0.55 },
    submucosa,
    { map: 'gastricMucosa', tile: 7, relief: 0.35, roughness: 0.42 }
  ],
  duodenum: [
    serosa(),
    fibres('longitudinalMuscle', 4),
    fibres('circularMuscle', 4),
    // Tuyến Brunner khu trú ở đoạn đầu tá tràng (sách sinh lý tr. 252): hết dần quanh chỗ nhú tá lớn
    { map: 'brunnerGlands', tile: 4, second: 'submucosa', secondTile: 3, zone: ({ along }) => smoothstep(along, 5, 8.5), relief: 0.08, roughness: 0.55 },
    // Hành tá tràng nhẵn, nếp vòng bắt đầu sau đó
    { map: 'circularFolds', tile: 9, around: 0.45, second: 'velvetMucosa', secondTile: 3, zone: ({ along }) => 1 - smoothstep(along, 2, 3.6), relief: 0.3, roughness: 0.42 }
  ],
  small_intestine: [
    serosa(),
    fibres('longitudinalMuscle', 4),
    fibres('circularMuscle', 4),
    submucosa,
    // Nếp vòng dày ở hỗng tràng, nhỏ dần rồi gần như mất hẳn ở phần xa hồi tràng (giáo trình giải phẫu tr. 249-250)
    { map: 'circularFolds', tile: 10, around: 0.45, second: 'velvetMucosa', secondTile: 3, zone: ({ along, length }) => smoothstep(along / length, 0.4, 0.9), relief: 0.25, roughness: 0.42 }
  ],
  large_intestine: [
    { ...serosa(), taenia: { ...TAENIA, strength: 0.6 } },
    // Ba dải sán vẽ đúng vị trí ba dải sán có trong mô hình gốc
    { ...fibres('longitudinalMuscle', 5), taenia: TAENIA },
    fibres('circularMuscle', 5),
    submucosa,
    // Nếp bán nguyệt chỉ có ở đại tràng; trực tràng và ruột thừa nhẵn
    { map: 'semilunarFolds', tile: 10, around: 1, shift: 0.28, second: 'velvetMucosa', secondTile: 4, zone: ({ hasFolds }) => 1 - hasFolds, relief: 0.35, roughness: 0.42 }
  ],
  gallbladder_tree: [
    { ...serosa(0.34), color: 0xd9dfb4 }, // túi mật ánh xanh vì mật bên trong
    { map: 'gallbladderMuscle', tile: 4, relief: 0.05, roughness: 0.55 },
    submucosa,
    { map: 'gallbladderMucosa', tile: 1.8, relief: 0.1, roughness: 0.45 }
  ],
  bile_duct: [
    { map: 'bileAdventitia', tile: 2, around: 1, roughness: 0.4 },
    { map: 'circularMuscle', tile: 2, around: 0.5, relief: 0.03, roughness: 0.5 },
    { ...submucosa, tile: 2 },
    { map: 'bileMucosa', tile: 2, around: 0.5, relief: 0.05, roughness: 0.35 }
  ],
  esophagus: [
    { map: 'esophagusAdventitia', tile: 6, roughness: 0.5 },
    fibres('longitudinalMuscle', 4),
    fibres('circularMuscle', 4),
    submucosa,
    { map: 'esophagusMucosa', tile: 8, around: 0.8, relief: 0.2, roughness: 0.38 }
  ]
};

/** Tạng đặc, xương và phúc mạc: texture không hướng, chiếu ba mặt. */
const SOLID_LOOKS = {
  liver: { tile: 2.4 },
  pancreas: { tile: 3.6, relief: 0.08 },
  omentum: { tile: 8, mixTile: 4.7 },
  salivaryGland: { tile: 3, relief: 0.06 },
  gingiva: { tile: 4 },
  teeth: { tile: 2 },
  bone: { tile: 7 }
};

/**
 * Dán texture theo cm cho vật liệu tạng đặc; vật liệu khác (lưỡi, hầu, mạch máu) giữ nguyên.
 * `mixTile`: trộn cùng texture ở hai cỡ theo từng mảng ngẫu nhiên để mặt rộng không lộ ô lặp.
 */
export function applySolidLook(material, textures, geometry) {
  const name = Object.keys(SOLID_LOOKS).find(key => material.map && material.map === textures[key]);
  if (!name) return;
  const { mixTile, ...look } = SOLID_LOOKS[name];
  if (!mixTile) {
    applyTissue(material, look);
    return;
  }
  applyTissue(material, { ...look, second: textures[name], secondTile: mixTile });
  const pos = geometry.attributes.position;
  const field = new Float32Array(pos.count * 2);
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
    const patch = Math.sin(x * 1.3 + 2 * Math.sin(y * 0.7)) + Math.sin(y * 1.7 + 1.5 * Math.sin(x * 0.9 + z)) + Math.sin(z * 1.9 + x * 0.5);
    field[v * 2] = smoothstep(patch, -0.35, 0.35);
  }
  geometry.setAttribute('tissueField', new THREE.BufferAttribute(field, 2));
}

/** Miệng ống ở đầu nhận thức ăn, để `along` luôn đo xuôi dòng. */
const INLETS = {
  stomach: [1.1, 119.9, 1.7],
  duodenum: [-2.1, 113.2, 5.0],
  small_intestine: [2.5, 108.6, 4.0],
  esophagus: [0, 147.5, 0.5]
};

/**
 * uv theo trục ống: x = 0..1 trên nửa vòng (nửa trước và nửa sau đối xứng), y = cm dọc trục, xuôi dòng.
 */
export function assignTubeUVs(geometry, measure, organId) {
  const { along, toViewer, toSide, tubes } = measure;
  const pos = geometry.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const inlet = INLETS[organId] ? nearestVertex(pos.array, INLETS[organId]) : -1;
  tubes.forEach(({ verts, length }) => {
    const reversed = verts.includes(inlet) && along[inlet] > length / 2;
    verts.forEach((v) => {
      uv[v * 2] = Math.abs(Math.atan2(toViewer[v], toSide[v])) / Math.PI;
      uv[v * 2 + 1] = reversed ? length - along[v] : along[v];
    });
  });
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Khoảng cách từ mỗi đỉnh đại tràng tới đường viền gần nhất của các dải sán, 0 nếu nằm trong dải. */
function taeniaDistance(geometry, taeniae) {
  const pos = geometry.attributes.position;
  const cell = 0.6;
  const grid = new Map();
  const key = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512);
  const triangle = new THREE.Triangle();
  taeniae.forEach(({ attributes: { position }, index }) => {
    for (let t = 0; t < index.count; t += 3) {
      const corners = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(position, index.getX(t + k)));
      const cells = new Set(corners.map(c => key(Math.floor(c.x / cell), Math.floor(c.y / cell), Math.floor(c.z / cell))));
      cells.forEach((id) => { if (grid.has(id)) grid.get(id).push(corners); else grid.set(id, [corners]); });
    }
  });
  const out = new Float32Array(pos.count).fill(1);
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  for (let v = 0; v < pos.count; v++) {
    p.fromBufferAttribute(pos, v);
    const [ci, cj, ck] = [p.x, p.y, p.z].map(x => Math.floor(x / cell));
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let k = ck - 1; k <= ck + 1; k++) {
      (grid.get(key(i, j, k)) || []).forEach((corners) => {
        triangle.set(...corners).closestPointToPoint(p, q);
        out[v] = Math.min(out[v], p.distanceTo(q));
      });
    }
  }
  return out;
}

/** Trọng số nếp bán nguyệt theo đoạn đại tràng: 0 ở ruột thừa và trực tràng, chuyển êm qua chỗ nối sigma. */
export function colonSections(geometry) {
  const pos = geometry.attributes.position;
  const component = labelComponents(geometry.index.array, pos.count);
  const pieceAt = point => component[nearestVertex(pos.array, point)];
  const rectum = pieceAt([-0.2, 82.7, -5.2]);
  const appendix = pieceAt([-4, 95, 0.5]);
  const ascending = pieceAt([-10.5, 101, 1.5]);
  return {
    isRectum: v => component[v] === rectum,
    folds: Float32Array.from({ length: pos.count }, (_, v) => {
      if (component[v] === appendix) return 0;
      return component[v] === rectum ? smoothstep(pos.getY(v), 88.5, 91) : 1;
    }),
    hasFat: v => component[v] !== appendix && component[v] !== rectum && !(component[v] === ascending && pos.getY(v) < 96.5)
  };
}

/**
 * Tạo vật liệu và thuộc tính `tissueField` cho mọi lớp của một cơ quan.
 * @param {THREE.BufferGeometry} geometry Mặt ngoài nguyên vẹn, đã có uv của assignTubeUVs()
 * @param {THREE.BufferGeometry[]} [taeniae] Lưới các dải sán (đại tràng)
 * @returns {{ material: THREE.Material, field: Float32Array|null }[]}
 */
export function createWallLooks(organId, geometry, measure, textures, taeniae = []) {
  const uv = geometry.attributes.uv.array;
  const count = geometry.attributes.position.count;
  const lengthOf = new Float32Array(count);
  measure.tubes.forEach(({ verts, length }) => verts.forEach((v) => { lengthOf[v] = length; }));
  const mainTube = measure.tubes.reduce((a, b) => (b.verts.length > a.verts.length ? b : a));
  const halfGirth = Math.PI * mainTube.radius;
  const folds = organId === 'large_intestine' ? colonSections(geometry).folds : null;
  const bands = taeniae.length ? taeniaDistance(geometry, taeniae) : null;

  return LOOKS[organId].map(({ map, second, roughness, color = 0xffffff, zone, tileAround, around = tileAround && halfGirth / tileAround, taenia, ...look }) => {
    const material = new THREE.MeshStandardMaterial({ color, map: textures[map], roughness, metalness: 0.03, side: THREE.DoubleSide });
    applyTissue(material, { ...look, around, second: second && textures[second], taenia: bands ? taenia : undefined });
    if (!zone && !taenia) return { material, field: null };
    const field = new Float32Array(count * 2);
    for (let v = 0; v < count; v++) {
      field[v * 2] = zone ? zone({ along: uv[v * 2 + 1], length: lengthOf[v], hasFolds: folds ? folds[v] : 1 }) : 0;
      field[v * 2 + 1] = bands ? bands[v] : 1;
    }
    return { material, field };
  });
}
