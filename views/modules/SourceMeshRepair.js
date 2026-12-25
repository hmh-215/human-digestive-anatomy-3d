import * as THREE from 'three';
import { gaussianSmooth, transferFieldFromNearest } from './CutawayGeometry.js?v=20261225_v51';
import { labelComponents } from './LumenAxis.js?v=20261225_v51';

/**
 * SourceMeshRepair.js
 * Sửa các lỗi có sẵn trong lưới gốc Z-Anatomy ngay sau khi tải, không đổi file .glb.
 * Mọi số đo tính bằng cm trong toạ độ mô hình.
 */

const VESSEL_RING = 10; // file gốc dựng mạch máu bằng các vòng 10 đỉnh
const RADIAL = 12;

/** Chia mỗi tam giác thành bốn, điểm giữa cạnh được đẩy theo độ cong bề mặt nên khối ít cạnh trông tròn hơn. */
export function roundedSubdivide(geometry) {
  const names = ['position', 'normal', 'uv'].filter(name => geometry.attributes[name]);
  const data = Object.fromEntries(names.map(name => [name, Array.from(geometry.attributes[name].array)]));
  const { position: p, normal: n } = data;
  const corners = geometry.index ? geometry.index.array : Uint32Array.from({ length: p.length / 3 }, (_, i) => i);
  const middles = new Map();
  const middle = (a, b) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (!middles.has(key)) {
      const id = p.length / 3;
      middles.set(key, id);
      const d = [0, 1, 2].map(k => p[b * 3 + k] - p[a * 3 + k]);
      const riseA = d[0] * n[a * 3] + d[1] * n[a * 3 + 1] + d[2] * n[a * 3 + 2];
      const riseB = -(d[0] * n[b * 3] + d[1] * n[b * 3 + 1] + d[2] * n[b * 3 + 2]);
      const middleNormal = new THREE.Vector3(...[0, 1, 2].map(k => n[a * 3 + k] + n[b * 3 + k])).normalize();
      // Điểm giữa cạnh của tam giác PN (Vlachos 2001)
      for (let k = 0; k < 3; k++) p.push((p[a * 3 + k] + p[b * 3 + k]) / 2 - (riseA * n[a * 3 + k] + riseB * n[b * 3 + k]) / 8);
      n.push(...middleNormal.toArray());
      if (data.uv) for (let k = 0; k < 2; k++) data.uv.push((data.uv[a * 2 + k] + data.uv[b * 2 + k]) / 2);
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
  fine.computeBoundingBox();
  fine.computeBoundingSphere();
  return fine;
}

/* ---------- Mạch máu ---------- */

/** Trục và bán kính của một mạch, lấy từ các vòng đỉnh của lưới gốc. */
function readVessel(mesh) {
  const pos = mesh.geometry.attributes.position;
  if (pos.count % VESSEL_RING || pos.count < VESSEL_RING * 5) return null;
  const centers = [], v = new THREE.Vector3();
  let radius = 0;
  for (let r = 0; r < pos.count; r += VESSEL_RING) {
    const c = new THREE.Vector3();
    for (let k = 0; k < VESSEL_RING; k++) c.add(v.fromBufferAttribute(pos, r + k));
    c.divideScalar(VESSEL_RING);
    for (let k = 0; k < VESSEL_RING; k++) radius += v.fromBufferAttribute(pos, r + k).distanceTo(c);
    centers.push(c);
  }
  return { mesh, centers, radius: radius / pos.count };
}

/** Các điểm cách đều nhau trên đường gấp khúc. */
function resample(points, step) {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + points[i].distanceTo(points[i - 1]));
  const length = at[at.length - 1];
  const count = Math.max(6, Math.round(length / step));
  const out = [];
  for (let i = 0, k = 0; i <= count; i++) {
    const s = length * i / count;
    while (k < points.length - 2 && at[k + 1] < s) k++;
    out.push(points[k].clone().lerp(points[k + 1], (s - at[k]) / (at[k + 1] - at[k] || 1)));
  }
  return out;
}

function smoothPath(points, sigma) {
  const n = points.length;
  const smooth = gaussianSmooth(Float32Array.from(points.flatMap(p => p.toArray())), 3, new Float32Array(n).fill(1), sigma);
  // Giữ nguyên hai đầu: phần lệch ở mỗi đầu được trả lại và tắt dần vào trong
  const shift = [points[0], points[n - 1]].map((p, i) => p.clone().sub(new THREE.Vector3().fromArray(smooth, i * (n - 1) * 3)));
  return points.map((_, i) => new THREE.Vector3().fromArray(smooth, i * 3)
    .addScaledVector(shift[0], Math.exp(-((i / sigma) ** 2) / 2))
    .addScaledVector(shift[1], Math.exp(-(((n - 1 - i) / sigma) ** 2) / 2)));
}

function tubeGeometry(path, radius) {
  const n = path.length;
  const position = [], normal = [], uv = [], index = [];
  const tangent = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3();
  let along = 0;
  for (let i = 0; i < n; i++) {
    tangent.subVectors(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]).normalize();
    if (i === 0) side.set(Math.abs(tangent.x) < 0.8 ? 1 : 0, 0, Math.abs(tangent.x) < 0.8 ? 0 : 1);
    else along += path[i].distanceTo(path[i - 1]);
    side.addScaledVector(tangent, -side.dot(tangent)).normalize(); // khung song song, ống không bị xoắn
    up.crossVectors(tangent, side);
    for (let k = 0; k <= RADIAL; k++) {
      const a = k / RADIAL * Math.PI * 2;
      dir.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
      position.push(path[i].x + dir.x * radius, path[i].y + dir.y * radius, path[i].z + dir.z * radius);
      normal.push(dir.x, dir.y, dir.z);
      uv.push(k / RADIAL, along);
    }
  }
  const row = RADIAL + 1;
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < RADIAL; k++) {
    const a = i * row + k, b = a + row;
    index.push(a, a + 1, b, a + 1, b + 1, b);
  }
  // Bịt hai đầu bằng chỏm để không nhìn thấy lòng ống rỗng
  [0, n - 1].forEach((i) => {
    const out = new THREE.Vector3().subVectors(path[i], path[i ? i - 1 : 1]).normalize();
    const tip = position.length / 3;
    const p = path[i].clone().addScaledVector(out, radius * 0.5);
    position.push(p.x, p.y, p.z); normal.push(out.x, out.y, out.z); uv.push(0, 0);
    for (let k = 0; k < RADIAL; k++) {
      const a = i * row + k;
      if (i) index.push(a, a + 1, tip); else index.push(a + 1, a, tip);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Điểm trên trục `path` gần p nhất. */
function closestIndex(path, p) {
  let best = 0;
  path.forEach((q, i) => { if (q.distanceToSquared(p) < path[best].distanceToSquared(p)) best = i; });
  return best;
}

/**
 * Trục mạch máu trong file gốc gãy khúc (có chỗ gập ngược 150 độ). Làm mượt trục rồi dựng lại ống;
 * đầu nhánh nào vốn bám vào thân mạch khác thì được dời theo thân đó để không bị hở.
 */
export function smoothVessels(meshes) {
  const step = 0.12;
  const vessels = meshes.map(readVessel).filter(Boolean);
  vessels.forEach((vessel) => {
    vessel.before = resample(vessel.centers, step);
    vessel.after = smoothPath(vessel.before, 0.55 / step);
  });
  vessels.forEach((vessel) => {
    const n = vessel.before.length;
    vessel.moves = [0, n - 1].map((end) => {
      const tip = vessel.before[end];
      let host = null, gap = Infinity;
      vessels.forEach((other) => {
        if (other === vessel) return;
        const i = closestIndex(other.before, tip);
        const d = other.before[i].distanceTo(tip) - other.radius;
        if (d < gap) { gap = d; host = { other, i }; }
      });
      if (!host || gap > 0.25) return null;
      return host.other.after[host.i].clone().sub(host.other.before[host.i]);
    });
  });
  vessels.forEach(({ mesh, after, moves, radius }) => {
    const reach = 1.2 / step, last = after.length - 1;
    moves.forEach((move, side) => {
      if (move) after.forEach((p, i) => p.addScaledVector(move, Math.exp(-(((side ? last - i : i) / reach) ** 2))));
    });
    mesh.geometry = tubeGeometry(after, radius);
  });
}

/* ---------- Ống tụy ---------- */

/**
 * Ống tụy phụ trong file gốc chui ra trước mặt đầu tụy. Đẩy các đoạn nằm quá nông vào sâu trong nhu mô.
 * Đoạn cuối ở phía tá tràng (x < exitX) được giữ nguyên vì ống tụy phải đi ra để tới nhú tá tràng.
 */
export function tuckDucts(ductMeshes, pancreas, exitX = -4.0, depth = 0.3) {
  const surface = pancreas.geometry.attributes.position;
  const outward = pancreas.geometry.attributes.normal;
  const ids = Float32Array.from({ length: surface.count }, (_, i) => i);
  ductMeshes.forEach(({ geometry }) => {
    const pos = geometry.attributes.position;
    const nearest = transferFieldFromNearest(surface, ids, pos);
    const push = new Float32Array(pos.count);
    const cell = 0.12;
    const cells = new Map();
    for (let v = 0; v < pos.count; v++) {
      const i = nearest[v];
      const height = (pos.getX(v) - surface.getX(i)) * outward.getX(i) + (pos.getY(v) - surface.getY(i)) * outward.getY(i) + (pos.getZ(v) - surface.getZ(i)) * outward.getZ(i);
      if (outward.getZ(i) > 0.35 && pos.getX(v) > exitX) push[v] = Math.max(0, height + depth) / outward.getZ(i);
      if (push[v] > 0) {
        const key = `${Math.round(pos.getX(v) / cell)},${Math.round(pos.getY(v) / cell)}`;
        const c = cells.get(key);
        if (!c || push[v] > c.push) cells.set(key, { x: pos.getX(v), y: pos.getY(v), push: push[v] });
      }
    }
    if (!cells.size) return;
    // Độ lùi theo Z biến đổi êm theo x, y nên ống không bị bẹp hay gãy
    const list = [...cells.values()];
    for (let v = 0; v < pos.count; v++) {
      let best = 0;
      const fade = THREE.MathUtils.smoothstep(pos.getX(v), exitX - 0.4, exitX + 0.4);
      list.forEach((c) => {
        const d2 = (c.x - pos.getX(v)) ** 2 + (c.y - pos.getY(v)) ** 2;
        if (d2 < 2.25) best = Math.max(best, c.push * Math.exp(-d2 / 0.5));
      });
      pos.setZ(v, pos.getZ(v) - best * fade);
    }
    pos.needsUpdate = true;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  });
}

/* ---------- Thành ống nằm lọt vào trong lòng ống, chỉ thấy khi mở mặt cắt ---------- */

const triangleCorners = (geometry, t) => [0, 1, 2].map(k => geometry.index.getX(t + k));

/** Các cạnh nằm trên mép hở của lưới. */
function rimEdges(geometry) {
  const { array } = geometry.index;
  const { count } = geometry.attributes.position;
  const open = new Map();
  for (let t = 0; t < array.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = array[t + k], b = array[t + (k + 1) % 3];
    const key = Math.min(a, b) * count + Math.max(a, b);
    if (!open.delete(key)) open.set(key, [a, b]);
  }
  return [...open.values()];
}

/** Pháp tuyến ở mép hở trong file gốc bị kéo lệch vì từng nối với vỏ trong; tính lại từ các mặt quanh đỉnh. */
export function fixRimNormals(geometry) {
  const { position, normal } = geometry.attributes;
  const sums = new Map(rimEdges(geometry).flat().map(v => [v, new THREE.Vector3()]));
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let t = 0; t < geometry.index.count; t += 3) {
    const corners = triangleCorners(geometry, t);
    if (!corners.some(v => sums.has(v))) continue;
    a.fromBufferAttribute(position, corners[0]);
    b.fromBufferAttribute(position, corners[1]).sub(a);
    c.fromBufferAttribute(position, corners[2]).sub(a);
    b.cross(c);
    corners.forEach(v => sums.get(v)?.add(b));
  }
  sums.forEach((n, v) => {
    if (n.lengthSq() > 0) normal.setXYZ(v, ...n.normalize().toArray());
  });
}

/**
 * Khít mép hai đoạn ruột kề nhau (file gốc lệch tới 1 mm) và cho chúng chung hướng co, nếu không các lớp
 * trong bị hở thành một khe ở góc gan và góc lách.
 */
export function joinRims(geometry, gap = 0.2) {
  const { position, normal } = geometry.attributes;
  const piece = labelComponents(geometry.index.array, position.count);
  const at = (attribute, v) => new THREE.Vector3().fromBufferAttribute(attribute, v);
  const edges = rimEdges(geometry).map(([a, b]) => ({
    piece: piece[a], line: new THREE.Line3(at(position, a), at(position, b)), normals: [at(normal, a), at(normal, b)]
  }));
  const q = new THREE.Vector3();
  const moves = [];
  new Set(rimEdges(geometry).flat()).forEach((v) => {
    const p = at(position, v);
    let best = gap, target = null;
    edges.forEach(({ piece: other, line, normals }) => {
      if (other === piece[v]) return;
      const t = line.closestPointToPointParameter(p, true);
      const d = line.at(t, q).distanceTo(p);
      if (d < best) { best = d; target = { point: q.clone(), normal: normals[0].clone().lerp(normals[1], t), isMover: piece[v] < other }; }
    });
    if (target) moves.push({ v, ...target });
  });
  moves.forEach(({ v, point, normal: other, isMover }) => {
    if (isMover) position.setXYZ(v, point.x, point.y, point.z);
    normal.setXYZ(v, ...at(normal, v).add(other).normalize().toArray());
  });
}

/**
 * Đầu đại tràng sigma trong file gốc cắm lọt vào trong trực tràng, nên mặt cắt lộ thêm một vách.
 * Trả về index đã bỏ phần sigma nằm trong lòng trực tràng.
 */
export function withoutTelescopedEnd(geometry, isOuter) {
  const pos = geometry.attributes.position, normal = geometry.attributes.normal;
  const box = new THREE.Box3();
  const p = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3();
  const outer = [];
  for (let v = 0; v < pos.count; v++) if (isOuter(v)) {
    outer.push(v);
    box.expandByPoint(p.fromBufferAttribute(pos, v));
  }
  const rim = [...new Set(rimEdges(geometry).flat())].filter(isOuter);
  const inside = Uint8Array.from({ length: pos.count }, (_, v) => {
    if (isOuter(v) || !box.containsPoint(p.fromBufferAttribute(pos, v))) return 0;
    let near = -1, best = Infinity;
    outer.forEach((w) => {
      const d = q.fromBufferAttribute(pos, w).distanceToSquared(p);
      if (d < best) { best = d; near = w; }
    });
    // Gần miệng hở của trực tràng thì sigma chính là thành ruột, phải giữ lại
    if (rim.some(w => q.fromBufferAttribute(pos, w).distanceToSquared(n.fromBufferAttribute(pos, near)) < 0.5)) return 0;
    const height = p.sub(q.fromBufferAttribute(pos, near)).dot(n.fromBufferAttribute(normal, near));
    return height < -0.4 && height < -0.5 * Math.sqrt(best) ? 1 : 0;
  });
  return keepTriangles(geometry, corners => !corners.every(v => inside[v]));
}

/** Ở khúc gập gắt, các vòng ống ruột non trong file gốc chồng qua nhau và lật ngược. Bỏ phần bị lật. */
export function withoutFlippedFolds(geometry, { radial }) {
  const pos = geometry.attributes.position;
  const [a, b, c, out, r] = Array.from({ length: 5 }, () => new THREE.Vector3());
  return keepTriangles(geometry, (corners) => {
    a.fromBufferAttribute(pos, corners[0]);
    b.fromBufferAttribute(pos, corners[1]).sub(a);
    c.fromBufferAttribute(pos, corners[2]).sub(a);
    out.set(0, 0, 0);
    corners.forEach(v => out.add(r.fromArray(radial, v * 3)));
    return b.cross(c).dot(out) > 0;
  });
}

function keepTriangles(geometry, test) {
  const kept = [];
  for (let t = 0; t < geometry.index.count; t += 3) {
    const corners = triangleCorners(geometry, t);
    if (test(corners)) kept.push(...corners);
  }
  return new THREE.BufferAttribute(new Uint32Array(kept), 1);
}

/** Chạy mọi chỉnh sửa không phụ thuộc vào việc dựng lớp, ngay khi các file .glb vừa tải xong. */
export function repairSourceMeshes(meshes) {
  const named = pattern => meshes.filter(mesh => pattern.test(mesh.name));
  smoothVessels(named(/artery|vein|coeliac|portal_trunk/i));
  const [pancreas] = named(/^pancreas$/i);
  if (pancreas) tuckDucts(named(/pancreatic_duct/i), pancreas);
  named(/gland/i).forEach((mesh) => {
    while (mesh.geometry.attributes.position.count < 2500) mesh.geometry = roundedSubdivide(mesh.geometry);
  });
}

/**
 * Tách lợi thành lợi trên và lợi dưới. Hai cung lợi là hai khối rời nhưng chồng độ cao ở phía răng hàm, nên phải xét
 * độ cao trung bình của cả khối thay vì của từng tam giác.
 * @returns {{ upper: number[], lower: number[] }} chỉ số đỉnh
 */
export function splitGingiva({ attributes: { position }, index }) {
  const first = new Map(), parent = [];
  for (let v = 0; v < position.count; v++) {
    const key = [position.getX(v), position.getY(v), position.getZ(v)].map(c => c.toFixed(3)).join();
    if (!first.has(key)) first.set(key, v);
    parent[v] = first.get(key);
  }
  const root = (v) => {
    while (parent[v] !== v) v = parent[v] = parent[parent[v]];
    return v;
  };
  const corners = Array.from(index.array);
  for (let i = 0; i < corners.length; i += 3) {
    parent[root(corners[i])] = root(corners[i + 1]);
    parent[root(corners[i + 2])] = root(corners[i + 1]);
  }
  const heights = new Map();
  corners.forEach(v => {
    const sum = heights.get(root(v)) ?? [0, 0];
    heights.set(root(v), [sum[0] + position.getY(v), sum[1] + 1]);
  });
  const isUpper = (v) => { const [sum, count] = heights.get(root(v)); return sum / count > 153.5; };
  return { upper: corners.filter(isUpper), lower: corners.filter(v => !isUpper(v)) };
}
