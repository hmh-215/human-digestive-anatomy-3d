import * as THREE from 'three';
import { transferFieldFromNearest } from './CutawayGeometry.js?v=20261225_v51';

/**
 * EpiploicFat.js
 * Dựng các túi thừa mạc nối: những mẩu mỡ nhỏ nằm rải rác trên mặt tự do của đại tràng, không có ở
 * manh tràng, ruột thừa và trực tràng (giáo trình giải phẫu tr. 263). File gốc không có cấu trúc này,
 * nên vị trí được rải dọc hai dải sán có trong file gốc, kích thước và số lượng chỉ để minh hoạ.
 */
const SPACING = 1.5; // cm giữa hai mẩu mỡ
const DOWN = new THREE.Vector3(0, -1, 0);

const random = (i, salt) => {
  const x = Math.sin(i * 91.7 + salt * 47.3) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * @param {THREE.BufferGeometry[]} taeniae Lưới các dải sán làm mốc
 * @param {THREE.BufferGeometry} colon Mặt ngoài đại tràng
 * @param {(v: number) => boolean} hasFat Đỉnh này của đại tràng có thuộc đoạn mang túi thừa mạc nối không
 * @returns {THREE.BufferGeometry} Mọi mẩu mỡ trong một lưới; `userData.anchors` là đỉnh đại tràng mà mỗi đỉnh bám vào
 */
export function buildEpiploicFat(taeniae, colon, hasFat) {
  const ids = Float32Array.from({ length: colon.attributes.position.count }, (_, i) => i);
  const wall = colon.attributes.position, outward = colon.attributes.normal;
  const position = [], uv = [], index = [], anchors = [];
  const lobe = new THREE.SphereGeometry(1, 12, 9);
  const spots = [];
  const p = new THREE.Vector3(), n = new THREE.Vector3(), side = new THREE.Vector3(), hang = new THREE.Vector3(), q = new THREE.Vector3();

  taeniae.forEach(({ attributes: { position: strip } }, row) => {
    const nearest = transferFieldFromNearest(wall, ids, strip);
    for (let k = 0; k < strip.count; k++) {
      const v = Math.floor(random(k, row + 1) * strip.count);
      const anchor = nearest[v];
      p.fromBufferAttribute(strip, v);
      if (!hasFat(anchor) || spots.some(s => s.distanceToSquared(p) < SPACING * SPACING)) continue;
      spots.push(p.clone());
      const seed = spots.length;
      n.fromBufferAttribute(outward, anchor);
      p.fromBufferAttribute(wall, anchor);
      // Rủ xuống theo thành ruột, lệch ngẫu nhiên sang hai bên
      side.set(random(seed, 5) - 0.5, random(seed, 6) - 0.5, random(seed, 7) - 0.5);
      hang.copy(DOWN).addScaledVector(side, 1.4).addScaledVector(n, -hang.dot(n) + 0.35).normalize();
      const size = 0.24 + 0.16 * random(seed, 8);
      for (let part = 0; part < 4; part++) {
        const r = size * [1, 0.9, 0.8, 0.6][part];
        const base = position.length / 3;
        const jitter = [9, 10, 11].map(salt => (random(seed * 7 + part, salt) - 0.5) * size * 1.1);
        q.copy(p).addScaledVector(n, size * 0.35).addScaledVector(hang, size * 0.62 * part);
        for (let i = 0; i < lobe.attributes.position.count; i++) {
          const x = lobe.attributes.position.getX(i), y = lobe.attributes.position.getY(i), z = lobe.attributes.position.getZ(i);
          const bumpy = r * (1 + 0.16 * Math.sin(x * 5 + seed) * Math.sin(y * 6 + part) + 0.12 * Math.sin(z * 7 + seed * 2)); // mỡ lổn nhổn
          position.push(q.x + jitter[0] + x * bumpy, q.y + jitter[1] + y * bumpy, q.z + jitter[2] + z * bumpy);
          uv.push(0, 0);
          anchors.push(anchor);
        }
        lobe.index.array.forEach(i => index.push(base + i));
      }
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.userData.anchors = Uint32Array.from(anchors);
  return geometry;
}
