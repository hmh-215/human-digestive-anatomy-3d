import * as THREE from 'three';
import { JOURNEY_PARTS } from '../../data/foodJourney.js?v=20261224_v44';

/**
 * SwallowRig.js
 * Cử động nhai và nuốt của vùng miệng. File GLB không có xương nên phần này tự dựng:
 * - Hàm dưới, khẩu cái mềm, xương móng: khối cứng, xoay hoặc trượt cả mesh.
 * - Lưỡi: uốn từng đỉnh. Mặt lưỡi lõm xuống dưới viên thức ăn, áp lên khẩu cái ở phía sau nó và đẩy nó đi.
 * - Nắp thanh môn: uốn cong dần từ gốc tới đầu, gập ra sau để che đường thở.
 *
 * Mọi cử động chỉ phụ thuộc vào vị trí `s` của viên thức ăn, nên nắp thanh môn luôn đóng trước khi thức ăn tới
 * và chỉ mở khi thức ăn đã vào thực quản. Tọa độ là cm trong hệ của mô hình; mặt cắt giữa là x = 0,
 * vì vậy các phép uốn chỉ tính trên (z, y).
 */

const { clamp, degToRad, lerp, smoothstep } = THREE.MathUtils;

const JAW_JOINT = new THREE.Vector3(0, 157.5, 0.7); // lồi cầu xương hàm dưới
const PALATE_HINGE = new THREE.Vector3(0, 155.2, 4.6); // bờ sau khẩu cái cứng
const HINGED = [
  { joint: 'jaw', pattern: /^(mandible|lower_)/i, pivot: JAW_JOINT, weight: 1 },
  { joint: 'jaw', pattern: /^(tongue|sublingual|submandibular)/i, pivot: JAW_JOINT, weight: 0.55 },
  { joint: 'palate', pattern: /^(soft_palate|uvula|palate_cap)/i, pivot: PALATE_HINGE, weight: 1 }
];
const TONGUE_JAW_WEIGHT = 0.55;

// Khi nuốt, xương móng và thanh quản đi lên và ra trước, mở rộng hầu ở phía sau
const LARYNX_LIFT = { y: 0.6, z: 0.55 };

// Nắp thanh môn lúc nghỉ: gốc, đầu. Lúc đóng: góc uốn tại gốc và tại đầu (độ), góc đầu nắp
// cụp thêm khi bị viên thức ăn đè lên, độ co ngắn
const EPIGLOTTIS = { base: { y: 148.1, z: 2.65 }, tip: { y: 151.05, z: 2.15 }, bendAtBase: 5, bendAtTip: 165, bendUnderFood: 30, shorten: 0.88 };

// Lưỡi đo theo tọa độ cực quanh một tâm trong thân lưỡi: 30 độ là đầu lưỡi, 90 độ là lưng lưỡi, 170 độ là gốc lưỡi
const TONGUE_CENTER = { y: 151.2, z: 5.0 };
const ANGLE_MIN = -70, ANGLE_STEP = 4, ANGLES = 91;
// Mặt dưới khẩu cái rồi thành sau hầu, [z, y]: chỗ lưỡi áp vào
const PALATE_AND_WALL = [[8.3, 153.4], [7.6, 153.9], [6.6, 154.5], [5.5, 154.75], [4.4, 154.78], [3, 154.8], [1.7, 154.7], [1.2, 153.8], [1.2, 152.8], [1.1, 152], [0.9, 151], [0.85, 150.4]];
const TONGUE_REACH = 1.15; // lưỡi vươn thêm tối đa, cm
const SKIN = 0.05; // khe hở giữa viên thức ăn và mô

export class SwallowRig {
  /** @param {FoodPath} path */
  constructor(meshes, path) {
    this.hinged = [];
    meshes.forEach((mesh) => {
      const hinge = HINGED.find(({ pattern }) => pattern.test(mesh.name));
      if (hinge) this.hinged.push({ mesh, ...hinge, rest: mesh.position.clone() });
    });
    const named = (pattern) => meshes.filter(mesh => pattern.test(mesh.name));
    this.hyoid = named(/^hyoid/i).map(mesh => ({ mesh, rest: mesh.position.clone() }));
    this.tongue = named(/^tongue/i).map(mesh => new SoftPart(mesh, 0.18));
    this.epiglottis = named(/^epiglottis/i).map(mesh => new SoftPart(mesh, 0.12));

    this.path = path;
    this.atEpiglottis = this._whereHeight(EPIGLOTTIS.tip.y);
    this.atLarynx = this._whereHeight(148.4);
    [this.atEsophagus] = path.section('esophagus').range;
    this.pushStart = lerp(...path.section('mouth').range, 0.68);
    this._measureTongue();
  }

  /** Vị trí s nơi viên thức ăn xuống tới độ cao y trong hầu. */
  _whereHeight(y) {
    let [s] = this.path.section('pharynx').range;
    s -= 2;
    const point = new THREE.Vector3();
    while (this.path.pointAt(s, point).y > y) s += 0.05;
    return s;
  }

  enter() {
    [...this.tongue, ...this.epiglottis].forEach(part => part.attach());
    // Nắp thanh môn mỏng và cùng màu với hầu, phải tô riêng mới thấy được nó gập
    const { color } = JOURNEY_PARTS.find(({ id }) => id === 'epiglottis');
    this.epiglottisLook = this.epiglottis.map(({ mesh: { material } }) => ({ material, color: material.color.getHex(), map: material.map }));
    this.epiglottisLook.forEach(({ material }) => {
      material.color.set(color);
      material.map = null;
      material.needsUpdate = true;
    });
  }

  exit() {
    this._pose({ jaw: 0, palate: 0, lift: 0, close: 0, pressed: 0, push: 0 }, null);
    [...this.tongue, ...this.epiglottis].forEach(part => part.detach());
    this.epiglottisLook.forEach(({ material, color, map }) => {
      material.color.setHex(color);
      material.map = map;
      material.needsUpdate = true;
    });
  }

  /**
   * @param {string} stageId
   * @param {number} u Tiến độ trong chặng, 0..1
   * @param {number} pulse Nhịp nhai, giây
   * @param {{s: number, half: number, radius: number}} bolus Viên thức ăn trên FoodPath
   */
  update(stageId, u, pulse, bolus) {
    const { s } = bolus;
    const between = (rise, fall) => smoothstep(s, ...rise) * (1 - smoothstep(s, ...fall));
    const tip = this.atEpiglottis, inlet = this.atLarynx, gate = this.atEsophagus;
    let jaw = 0;
    if (stageId === 'mouth') {
      const biting = 1 - smoothstep(u, 0.11, 0.18);
      const chewing = smoothstep(u, 0.14, 0.2) * (1 - smoothstep(u, 0.72, 0.8));
      jaw = 13 * biting + chewing * 9 * (0.5 - 0.5 * Math.cos(pulse * 7));
    }
    this._pose({
      jaw,
      push: between([this.pushStart, this.pushStart + 0.7], [inlet, gate + 0.2]),
      palate: 13 * between([tip - 3.2, tip - 1.8], [inlet, gate + 0.5]),
      lift: between([tip - 2.6, tip - 1.2], [gate + 0.6, gate + 1.8]),
      close: between([tip - 2.6, tip - 1.25], [gate + 0.5, gate + 1.8]),
      pressed: between([tip + 0.8, tip + 1.7], [inlet + 1, gate + 0.6])
    }, s < gate + 2 ? bolus : null);
  }

  _pose({ jaw, palate, lift, close, pressed, push }, bolus) {
    const angles = { jaw, palate };
    const offset = new THREE.Vector3();
    this.hinged.forEach(({ mesh, joint, pivot, weight, rest }) => {
      mesh.rotation.x = degToRad(angles[joint] * weight);
      offset.copy(pivot).applyEuler(mesh.rotation);
      mesh.position.copy(rest).add(pivot).sub(offset);
    });
    this.hyoid.forEach(({ mesh, rest }) => mesh.position.set(rest.x, rest.y + LARYNX_LIFT.y * lift, rest.z + LARYNX_LIFT.z * lift));

    const isResting = !bolus && lift === 0 && close === 0;
    if (isResting && this.wasResting) return;
    this.wasResting = isResting;
    this.epiglottis.forEach(part => part.deform((y, z, out) => bendEpiglottis(y, z, close, pressed, lift, out)));
    this._shapeTongue(push, bolus, degToRad(jaw * TONGUE_JAW_WEIGHT));
    this.tongue.forEach(part => part.deform((y, z, out) => this._bendTongue(y, z, lift, out)));
  }

  /* ---------- Lưỡi ---------- */

  /** Bán kính lưỡi lúc nghỉ và khoảng cách tới khẩu cái theo từng góc. */
  _measureTongue() {
    const outline = this.tongue.find(part => part.outline)?.outline || [];
    const angleOf = (i) => degToRad(ANGLE_MIN + i * ANGLE_STEP);
    this.restRadius = Float32Array.from({ length: ANGLES }, (_, i) => rayToPolyline(angleOf(i), [...outline, outline[0]], true) || 1);
    this.roofRadius = Float32Array.from({ length: ANGLES }, (_, i) => rayToPolyline(angleOf(i), PALATE_AND_WALL, false) || Infinity);
    this.radiusNow = this.restRadius.slice();
  }

  /** Bán kính lưỡi ở khung hình này: `push` = 1 là đang đẩy viên thức ăn. */
  _shapeTongue(push, bolus, jawAngle) {
    const { restRadius, roofRadius, radiusNow } = this;
    if (!bolus) {
      radiusNow.set(restRadius);
      return;
    }
    // Viên thức ăn là một chuỗi hình tròn dọc trục, đưa về hệ tọa độ của lưỡi (lưỡi xoay theo hàm)
    const circles = [];
    const point = new THREE.Vector3();
    for (let q = -1; q <= 1.001; q += 0.2) {
      this.path.pointAt(bolus.s + q * bolus.half, point);
      point.sub(JAW_JOINT).applyAxisAngle(X_AXIS, -jawAngle).add(JAW_JOINT);
      circles.push({ y: point.y - TONGUE_CENTER.y, z: point.z - TONGUE_CENTER.z, r: bolus.radius * Math.sqrt(Math.max(0, 1 - q * q)) + SKIN });
    }
    const tail = circles[2]; // lưỡi áp vào khẩu cái ngay sau đuôi viên thức ăn
    const tailAngle = THREE.MathUtils.radToDeg(Math.atan2(tail.y, tail.z));
    const wrappedTail = tailAngle < -90 ? tailAngle + 360 : tailAngle;

    const limit = new Float32Array(ANGLES).fill(Infinity);
    for (let i = 0; i < ANGLES; i++) {
      const degrees = ANGLE_MIN + i * ANGLE_STEP, a = degToRad(degrees);
      const dirY = Math.sin(a), dirZ = Math.cos(a);
      circles.forEach(({ y, z, r }) => {
        const reach = y * dirY + z * dirZ, miss = y * y + z * z - reach * reach;
        if (reach > 0 && miss < r * r) limit[i] = Math.min(limit[i], reach - Math.sqrt(r * r - miss));
      });
      const isBehind = 1 - smoothstep(degrees, wrappedTail - 22, wrappedTail - 2);
      const isFree = smoothstep(degrees, 18, 36) * (1 - smoothstep(degrees, 172, 190)); // sàn miệng và chỗ bám vào xương móng thì đứng yên
      const contact = Math.min(roofRadius[i] - SKIN, restRadius[i] + TONGUE_REACH);
      radiusNow[i] = lerp(restRadius[i], Math.max(contact, restRadius[i]), push * isBehind * isFree);
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1, before = radiusNow[0]; i < ANGLES - 1; i++) {
        const here = radiusNow[i];
        radiusNow[i] = Math.min(limit[i], (before + 2 * here + radiusNow[i + 1]) / 4);
        before = here;
      }
    }
    for (let i = 0; i < ANGLES; i++) radiusNow[i] = Math.max(0.45 * restRadius[i], Math.min(limit[i], radiusNow[i]));
  }

  _bendTongue(y, z, lift, out) {
    const dy = y - TONGUE_CENTER.y, dz = z - TONGUE_CENTER.z;
    const r = Math.hypot(dy, dz);
    let degrees = THREE.MathUtils.radToDeg(Math.atan2(dy, dz));
    if (degrees < ANGLE_MIN) degrees += 360;
    const f = clamp((degrees - ANGLE_MIN) / ANGLE_STEP, 0, ANGLES - 1.001), i = Math.floor(f);
    const rest = lerp(this.restRadius[i], this.restRadius[i + 1], f - i);
    const now = lerp(this.radiusNow[i], this.radiusNow[i + 1], f - i);
    // Mặt lưỡi đi trọn quãng, phần sâu đi ít hơn
    const depth = Math.min(1, r / rest);
    const k = 1 + (now / rest - 1) * depth * depth;
    // Sàn lưỡi được xương móng nâng lên
    const floor = 1 - smoothstep(y, 150.2, 152);
    out.y = TONGUE_CENTER.y + dy * k + LARYNX_LIFT.y * lift * floor;
    out.z = TONGUE_CENTER.z + dz * k;
  }
}

const X_AXIS = new THREE.Vector3(1, 0, 0);

/** Uốn nắp thanh môn thành cung tròn; `close` 0 là dựng đứng, 1 là gập hẳn ra sau; `pressed` 1 là đang bị thức ăn đè. */
function bendEpiglottis(y, z, close, pressed, lift, out) {
  const { base, tip, bendAtBase, bendAtTip, bendUnderFood, shorten } = EPIGLOTTIS;
  const length = Math.hypot(tip.y - base.y, tip.z - base.z);
  const ay = (tip.y - base.y) / length, az = (tip.z - base.z) / length;
  const t = (y - base.y) * ay + (z - base.z) * az; // dọc theo nắp
  const n = (y - base.y) * az - (z - base.z) * ay; // bề dày, dương là ra sau
  const start = degToRad(bendAtBase) * close, curl = degToRad(bendAtTip + bendUnderFood * pressed - bendAtBase) * close / length;
  const bend = start + curl * Math.max(0, t);
  const scale = lerp(1, shorten, close);
  const forward = t <= 0 || curl < 1e-5 ? t * Math.cos(start) : (Math.sin(bend) - Math.sin(start)) / curl;
  const back = t <= 0 || curl < 1e-5 ? t * Math.sin(start) : (Math.cos(start) - Math.cos(bend)) / curl;
  const alongAxis = forward * scale - n * Math.sin(bend), across = back * scale + n * Math.cos(bend);
  out.y = base.y + alongAxis * ay + across * az + LARYNX_LIFT.y * lift;
  out.z = base.z + alongAxis * az - across * ay + LARYNX_LIFT.z * lift;
}

/** Khoảng cách từ tâm lưỡi tới đường gấp khúc [z, y] theo một góc; `farthest` chọn giao điểm xa nhất. */
function rayToPolyline(angle, points, farthest) {
  const dy = Math.sin(angle), dz = Math.cos(angle);
  let found = 0;
  for (let i = 1; i < points.length; i++) {
    const [z0, y0] = points[i - 1], [z1, y1] = points[i];
    const az = z0 - TONGUE_CENTER.z, ay = y0 - TONGUE_CENTER.y, ez = z1 - z0, ey = y1 - y0;
    const det = ez * dy - ey * dz;
    if (Math.abs(det) < 1e-9) continue;
    const r = (ez * ay - ey * az) / det, e = (dz * ay - dy * az) / det;
    if (r > 0 && e >= 0 && e <= 1 && (!found || (farthest ? r > found : r < found))) found = r;
  }
  return found;
}

/**
 * Một mesh uốn được. Có hình học riêng, chia mịn hơn bản gốc; bản gốc được trả lại khi rời chế độ.
 * Mặt cắt phẳng ở x = 0 (tên có `_Cap`) được tạo lại từ đường viền để tam giác không bị gấp khi uốn mạnh.
 */
class SoftPart {
  constructor(mesh, edge) {
    this.mesh = mesh;
    this.original = mesh.geometry;
    if (/_cap$/i.test(mesh.name)) this._buildCap(edge);
    else this.geometry = subdivide(mesh.geometry);
    this.rest = this.geometry.attributes.position.array.slice();
    this.restNormals = this.geometry.attributes.normal.array.slice();
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 151.5, 5), 6);
  }

  attach() {
    this.mesh.geometry = this.geometry;
  }

  detach() {
    this.mesh.geometry = this.original;
  }

  _buildCap(edge) {
    const loop = resample(outlineOf(this.original), edge);
    this.outline = loop.map(({ y, z }) => [z, y]);
    const count = loop.length;
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute(loop.flatMap(({ y, z }) => [0, y, z]), 3));
    this.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(loop.flatMap(() => [1, 0, 0]), 3));
    this.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(loop.flatMap(({ uv }) => uv), 2));
    this.geometry.setIndex(new THREE.Uint16BufferAttribute(new Uint16Array((count - 2) * 3), 1));
    this.corners = loop.map(({ y, z }) => new THREE.Vector2(z, y));
    this._fillCap();
  }

  _fillCap() {
    const { index } = this.geometry;
    const triangles = THREE.ShapeUtils.triangulateShape(this.corners, []).flat();
    index.array.fill(0);
    index.array.set(triangles.slice(0, index.count));
    index.needsUpdate = true;
  }

  /** `bend(y, z, out)` ghi vị trí mới vào out.y, out.z. Pháp tuyến xoay theo độ biến dạng tại chỗ. */
  deform(bend) {
    const { position, normal } = this.geometry.attributes;
    const here = { y: 0, z: 0 }, up = { y: 0, z: 0 }, front = { y: 0, z: 0 };
    const H = 0.03;
    for (let i = 0; i < position.count; i++) {
      const y = this.rest[i * 3 + 1], z = this.rest[i * 3 + 2];
      bend(y, z, here);
      position.array[i * 3 + 1] = here.y;
      position.array[i * 3 + 2] = here.z;
      if (this.corners) {
        this.corners[i].set(here.z, here.y);
        continue;
      }
      bend(y + H, z, up);
      bend(y, z + H, front);
      const yy = (up.y - here.y) / H, zy = (up.z - here.z) / H, yz = (front.y - here.y) / H, zz = (front.z - here.z) / H;
      const ny = this.restNormals[i * 3 + 1], nz = this.restNormals[i * 3 + 2], det = yy * zz - yz * zy || 1;
      const outY = (zz * ny - zy * nz) / det, outZ = (yy * nz - yz * ny) / det, nx = this.restNormals[i * 3];
      const size = Math.hypot(nx, outY, outZ) || 1;
      normal.setXYZ(i, nx / size, outY / size, outZ / size);
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
    if (this.corners) this._fillCap();
  }
}

/** Chia mỗi tam giác thành bốn, giữ nguyên hình. */
function subdivide(geometry) {
  const names = ['position', 'normal', 'uv'].filter(name => geometry.attributes[name]);
  const data = Object.fromEntries(names.map(name => [name, [...geometry.attributes[name].array]]));
  const { index } = geometry;
  const corners = index ? index.array : Uint32Array.from({ length: geometry.attributes.position.count }, (_, i) => i);
  const middles = new Map();
  const middle = (a, b) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (!middles.has(key)) {
      middles.set(key, data.position.length / 3);
      names.forEach((name) => {
        const { itemSize } = geometry.attributes[name];
        for (let k = 0; k < itemSize; k++) data[name].push((data[name][a * itemSize + k] + data[name][b * itemSize + k]) / 2);
      });
    }
    return middles.get(key);
  };
  const triangles = [];
  for (let t = 0; t < corners.length; t += 3) {
    const a = corners[t], b = corners[t + 1], c = corners[t + 2];
    const ab = middle(a, b), bc = middle(b, c), ca = middle(c, a);
    triangles.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  const fine = new THREE.BufferGeometry();
  names.forEach(name => fine.setAttribute(name, new THREE.Float32BufferAttribute(data[name], geometry.attributes[name].itemSize)));
  fine.setIndex(triangles);
  return fine;
}

/** Đường viền dài nhất của một mặt phẳng tam giác, các đỉnh theo thứ tự. */
function outlineOf(geometry) {
  const { position, uv } = geometry.attributes;
  const ids = new Map(), points = [], edges = new Map();
  const idOf = (v) => {
    const key = `${position.getY(v).toFixed(3)},${position.getZ(v).toFixed(3)}`;
    if (!ids.has(key)) {
      ids.set(key, points.length);
      points.push({ y: position.getY(v), z: position.getZ(v), uv: uv ? [uv.getX(v), uv.getY(v)] : [0, 0] });
    }
    return ids.get(key);
  };
  const corners = geometry.index.array;
  for (let t = 0; t < corners.length; t += 3) {
    const tri = [idOf(corners[t]), idOf(corners[t + 1]), idOf(corners[t + 2])];
    if (new Set(tri).size < 3) continue;
    tri.forEach((a, k) => {
      const b = tri[(k + 1) % 3], key = a < b ? `${a},${b}` : `${b},${a}`;
      edges.set(key, [...(edges.get(key) || []), [a, b]]);
    });
  }
  const next = new Map();
  edges.forEach((uses) => { if (uses.length === 1) next.set(uses[0][0], uses[0][1]); });
  let best = [];
  while (next.size) {
    const loop = [];
    let [at] = next.keys();
    while (next.has(at)) {
      loop.push(points[at]);
      const to = next.get(at);
      next.delete(at);
      at = to;
    }
    if (loop.length > best.length) best = loop;
  }
  return best;
}

/** Thêm điểm giữa để không cạnh nào của vòng khép kín dài hơn `edge`. */
function resample(loop, edge) {
  return loop.flatMap((a, i) => {
    const b = loop[(i + 1) % loop.length];
    const parts = Math.max(1, Math.ceil(Math.hypot(b.y - a.y, b.z - a.z) / edge));
    return Array.from({ length: parts }, (_, k) => {
      const t = k / parts;
      return { y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), uv: [lerp(a.uv[0], b.uv[0], t), lerp(a.uv[1], b.uv[1], t)] };
    });
  });
}
