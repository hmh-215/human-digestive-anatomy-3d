import * as THREE from 'three';

/**
 * CutawayGeometry.js
 * Dựng mặt cắt dọc 50% bằng hình học thật thay cho shader `discard`:
 *   1. measureTubes(): đo ống theo trục lòng ống; computeTubeCutField(): khoảng cách có dấu tới mặt cắt.
 *   2. buildCutTopology():    cắt tam giác theo đường đẳng trị 0 (một lần cho mỗi cơ quan).
 *   3. buildCutLayerGeometry(): áp cấu trúc đã cắt cho từng lớp mô học, kèm mặt cắt đặc
 *      có bề dày đúng bằng khoảng cách tới lớp kế trong.
 *
 * Quy ước: field > 0 là nửa bị bỏ, field <= 0 là nửa giữ lại.
 */

const CAP_UV_SPREAD = 997;
const FRONT = new THREE.Vector3(0, 0, 1);

class MinHeap {
  constructor() { this.keys = []; this.vals = []; }
  get size() { return this.keys.length; }
  push(key, val) {
    const { keys, vals } = this;
    let i = keys.length;
    keys.push(key); vals.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= key) break;
      keys[i] = keys[p]; vals[i] = vals[p];
      i = p;
    }
    keys[i] = key; vals[i] = val;
  }
  pop() {
    const { keys, vals } = this;
    const topKey = keys[0], topVal = vals[0];
    const key = keys.pop(), val = vals.pop();
    const n = keys.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && keys[c + 1] < keys[c]) c++;
        if (keys[c] >= key) break;
        keys[i] = keys[c]; vals[i] = vals[c];
        i = c;
      }
      keys[i] = key; vals[i] = val;
    }
    return [topKey, topVal];
  }
}

export function buildAdjacency(pos, index, count) {
  const degree = new Uint32Array(count + 1);
  for (let t = 0; t < index.length; t++) degree[index[t] + 1] += 2;
  for (let i = 0; i < count; i++) degree[i + 1] += degree[i];
  const start = degree.slice();
  const cursor = degree.slice();
  const nbr = new Uint32Array(index.length * 2);
  const len = new Float32Array(index.length * 2);
  for (let t = 0; t < index.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = index[t + k], b = index[t + (k + 1) % 3];
      const d = Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
      nbr[cursor[a]] = b; len[cursor[a]++] = d;
      nbr[cursor[b]] = a; len[cursor[b]++] = d;
    }
  }
  return { start, nbr, len };
}

/** Khoảng cách trắc địa trên bề mặt từ các đỉnh nguồn; trả về đỉnh xa nhất trong cùng mảnh lưới. */
export function geodesicFrom(sources, adj, dist, touched) {
  const heap = new MinHeap();
  sources.forEach(v => {
    dist[v] = 0;
    touched.push(v);
    heap.push(0, v);
  });
  let far = sources[0];
  while (heap.size > 0) {
    const [d, v] = heap.pop();
    if (d > dist[v]) continue;
    if (d > dist[far]) far = v;
    for (let e = adj.start[v]; e < adj.start[v + 1]; e++) {
      const w = adj.nbr[e];
      const nd = d + adj.len[e];
      if (nd < dist[w]) {
        if (dist[w] === Infinity) touched.push(w);
        dist[w] = nd;
        heap.push(nd, w);
      }
    }
  }
  return far;
}

export function gaussianSmooth(data, stride, weights, sigma) {
  const n = weights.length;
  const reach = Math.max(1, Math.ceil(sigma * 3));
  const out = new Float32Array(data.length);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = Math.max(0, i - reach); j <= Math.min(n - 1, i + reach); j++) {
      const w = weights[j] * Math.exp(-((i - j) * (i - j)) / (2 * sigma * sigma));
      sum += w;
      for (let k = 0; k < stride; k++) out[i * stride + k] += w * data[j * stride + k];
    }
    for (let k = 0; k < stride; k++) out[i * stride + k] = sum > 0 ? out[i * stride + k] / sum : data[i * stride + k];
  }
  return out;
}

/** Đỉnh trùng vị trí dùng chung một số, để các đoạn lưới chạm mép nhau được đo như một ống liền. */
function weldCoincident(pos, count) {
  const first = new Map();
  return Uint32Array.from({ length: count }, (_, v) => {
    const key = `${Math.round(pos[v * 3] * 500)},${Math.round(pos[v * 3 + 1] * 500)},${Math.round(pos[v * 3 + 2] * 500)}`;
    if (!first.has(key)) first.set(key, v);
    return first.get(key);
  });
}

/**
 * Đo lưới hình ống theo trục lòng ống của chính nó, mỗi mảnh lưới rời một trục.
 *
 * @returns {{ along: Float32Array, toViewer: Float32Array, toSide: Float32Array, radial: Float32Array, dist: Float64Array, tubes: object[] }}
 *   Theo từng đỉnh, đơn vị cm: `along` vị trí dọc trục tính từ một đầu; `toViewer`, `toSide` khoảng cách
 *   tới trục theo hướng về người xem và theo hướng ngang; `radial` véc tơ từ trục tới đỉnh.
 *   `dist` là khoảng cách trên bề mặt từ đầu ống; `tubes` liệt kê đỉnh, chiều dài và bán kính của từng mảnh.
 */
export function measureTubes(posAttr, indexAttr) {
  const pos = posAttr.array;
  const count = posAttr.count;
  const alias = weldCoincident(pos, count);
  const index = indexAttr.array.map(v => alias[v]);
  const along = new Float32Array(count);
  const toViewer = new Float32Array(count);
  const toSide = new Float32Array(count);
  const radial = new Float32Array(count * 3);
  const adj = buildAdjacency(pos, index, count);
  const dist = new Float64Array(count).fill(Infinity);
  const component = new Int32Array(count).fill(-1);
  const comps = [];

  for (let seed = 0; seed < count; seed++) {
    if (component[seed] !== -1 || alias[seed] !== seed) continue;
    const first = [];
    const end = geodesicFrom([seed], adj, dist, first);
    first.forEach(v => { dist[v] = Infinity; });
    const verts = [];
    const far = geodesicFrom([end], adj, dist, verts);
    verts.forEach(v => { component[v] = comps.length; });
    comps.push({ verts, length: dist[far], area: 0, tris: [] });
  }

  const triArea = new Float32Array(index.length / 3);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    triArea[t / 3] = area;
    const comp = comps[component[index[t]]];
    comp.area += area;
    comp.tris.push(t);
  }

  comps.forEach((comp) => {
    const { verts, length, area, tris } = comp;
    comp.radius = 0;
    if (length < 1e-6 || tris.length === 0) return;
    const radius = comp.radius = area / (2 * Math.PI * length);
    const bins = Math.max(4, Math.min(4000, Math.ceil(length / (radius * 0.35))));
    const step = length / bins;

    // Trục lòng ống: trọng tâm (theo diện tích) của từng vòng trắc địa
    const center = new Float32Array(bins * 3);
    const weight = new Float32Array(bins);
    tris.forEach(t => {
      const a = index[t], b = index[t + 1], c = index[t + 2];
      const s = (dist[a] + dist[b] + dist[c]) / 3;
      const bin = Math.min(bins - 1, Math.floor(s / step));
      const w = triArea[t / 3];
      weight[bin] += w;
      for (let k = 0; k < 3; k++) center[bin * 3 + k] += w * (pos[a * 3 + k] + pos[b * 3 + k] + pos[c * 3 + k]) / 3;
    });
    for (let i = 0; i < bins; i++) {
      if (weight[i] > 0) for (let k = 0; k < 3; k++) center[i * 3 + k] /= weight[i];
    }
    const axis = gaussianSmooth(center, 3, weight, 2.2);

    // Hướng mở mặt cắt: thành phần hướng về người xem, vuông góc với trục ống.
    // Đoạn ống chạy dọc theo hướng nhìn có trọng số nhỏ nên lấy hướng từ hai đoạn kề.
    const tangent = new THREE.Vector3();
    const open = new THREE.Vector3();
    const tangents = new Float32Array(bins * 3);
    const dirs = new Float32Array(bins * 3);
    const dirWeight = new Float32Array(bins);
    for (let i = 0; i < bins; i++) {
      const p = Math.max(0, i - 1) * 3, q = Math.min(bins - 1, i + 1) * 3;
      tangent.set(axis[q] - axis[p], axis[q + 1] - axis[p + 1], axis[q + 2] - axis[p + 2]).normalize();
      tangent.toArray(tangents, i * 3);
      open.copy(FRONT).addScaledVector(tangent, -FRONT.dot(tangent));
      const l = open.length();
      if (l > 1e-4) open.divideScalar(l).toArray(dirs, i * 3);
      dirWeight[i] = l * l * l + 1e-5;
    }
    const smoothDirs = gaussianSmooth(dirs, 3, dirWeight, 5);
    for (let i = 0; i < bins; i++) {
      tangent.fromArray(tangents, i * 3);
      open.fromArray(smoothDirs, i * 3).addScaledVector(tangent, -open.dot(tangent)).normalize().toArray(smoothDirs, i * 3);
    }

    // Chiếu từng đỉnh lên đoạn trục gần nhất quanh vòng trắc địa của nó
    const reach = Math.ceil((radius * 2.5) / step);
    verts.forEach(v => {
      const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
      const guess = Math.min(bins - 1, Math.floor(dist[v] / step));
      let best = Infinity;
      for (let i = Math.max(0, guess - reach); i <= Math.min(bins - 2, guess + reach); i++) {
        const p = i * 3, q = p + 3;
        const dx = axis[q] - axis[p], dy = axis[q + 1] - axis[p + 1], dz = axis[q + 2] - axis[p + 2];
        const l2 = dx * dx + dy * dy + dz * dz || 1e-12;
        const u = Math.max(0, Math.min(1, ((x - axis[p]) * dx + (y - axis[p + 1]) * dy + (z - axis[p + 2]) * dz) / l2));
        const rx = x - axis[p] - dx * u, ry = y - axis[p + 1] - dy * u, rz = z - axis[p + 2] - dz * u;
        const d2 = rx * rx + ry * ry + rz * rz;
        if (d2 < best) {
          best = d2;
          const ox = smoothDirs[p] * (1 - u) + smoothDirs[q] * u;
          const oy = smoothDirs[p + 1] * (1 - u) + smoothDirs[q + 1] * u;
          const oz = smoothDirs[p + 2] * (1 - u) + smoothDirs[q + 2] * u;
          const l = Math.sqrt(l2);
          along[v] = (i + 0.5 + u) * step;
          radial[v * 3] = rx; radial[v * 3 + 1] = ry; radial[v * 3 + 2] = rz;
          toViewer[v] = rx * ox + ry * oy + rz * oz;
          toSide[v] = (rx * (dy * oz - dz * oy) + ry * (dz * ox - dx * oz) + rz * (dx * oy - dy * ox)) / l;
        }
      }
    });
  });

  alias.forEach((source, v) => {
    if (source === v) return;
    along[v] = along[source];
    toViewer[v] = toViewer[source];
    toSide[v] = toSide[source];
    dist[v] = dist[source];
    radial.copyWithin(v * 3, source * 3, source * 3 + 3);
    comps[component[source]].verts.push(v);
  });

  return { along, toViewer, toSide, radial, tubes: comps.map(({ verts, length, radius }) => ({ verts, length, radius })), dist };
}

/**
 * Trường cắt dọc cho cơ quan hình ống. Mỗi quai được cắt đôi theo trục lòng ống của chính nó,
 * nên các quai chồng lên nhau khi nhìn từ trước (ruột non, góc đại tràng) không ảnh hưởng lẫn nhau.
 *
 * @param {object} measure Kết quả measureTubes()
 * @param {THREE.BufferAttribute} posAttr
 * @param {Float32Array} [jointMidZ] Chỉ dùng cho đại tràng, nơi trực tràng là một ống rời lồng vào đại tràng
 *   sigma: ở hai đầu mỗi ống, mặt cắt chuyển dần sang giá trị Z giữa chung này để chỗ nối liền mạch.
 */
export function computeTubeCutField(measure, posAttr, jointMidZ = null) {
  if (!jointMidZ) return measure.toViewer;
  const field = measure.toViewer.slice();
  measure.tubes.forEach(({ verts, length, radius }) => {
    if (!radius) return;
    verts.forEach(v => {
      const endDistance = Math.min(measure.dist[v], length - measure.dist[v]);
      const w = 1 - THREE.MathUtils.smoothstep(endDistance, radius * 1.5, radius * 4);
      field[v] += (posAttr.getZ(v) - jointMidZ[v] - field[v]) * w;
    });
  });
  return field;
}

/**
 * Ở góc gan và góc lách, đại tràng vừa rẽ ngang vừa đổi hướng trước sau. Cắt theo trục ống ở đó làm lộ một
 * gờ thành ruột giữa lòng ống. Quanh hai góc này mặt cắt đi qua giữa lòng ống nằm trước nhất theo hướng nhìn.
 *
 * @param {Float32Array} field Kết quả computeTubeCutField(), được sửa tại chỗ
 * @param {THREE.Vector3[]} corners Tâm chỗ nối ở mỗi góc
 */
export function levelCutAtCorners(field, posAttr, indexAttr, corners, near = 3, far = 5.5) {
  const cell = 0.2;
  const index = indexAttr.array;
  const pos = posAttr.array;
  corners.forEach((corner) => {
    const size = Math.ceil(far * 2 / cell);
    const x0 = corner.x - far, y0 = corner.y - far;
    const hits = Array.from({ length: size * size }, () => []);
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
      const minX = Math.min(pos[a], pos[b], pos[c]), maxX = Math.max(pos[a], pos[b], pos[c]);
      const minY = Math.min(pos[a + 1], pos[b + 1], pos[c + 1]), maxY = Math.max(pos[a + 1], pos[b + 1], pos[c + 1]);
      if (maxX < x0 || minX > x0 + 2 * far || maxY < y0 || minY > y0 + 2 * far) continue;
      const area = (pos[b] - pos[a]) * (pos[c + 1] - pos[a + 1]) - (pos[c] - pos[a]) * (pos[b + 1] - pos[a + 1]);
      if (Math.abs(area) < 1e-9) continue;
      for (let i = Math.max(0, Math.ceil((minX - x0) / cell)); i <= Math.min(size - 1, (maxX - x0) / cell); i++) {
        for (let j = Math.max(0, Math.ceil((minY - y0) / cell)); j <= Math.min(size - 1, (maxY - y0) / cell); j++) {
          const x = x0 + i * cell, y = y0 + j * cell;
          const wb = ((x - pos[a]) * (pos[c + 1] - pos[a + 1]) - (pos[c] - pos[a]) * (y - pos[a + 1])) / area;
          const wc = ((pos[b] - pos[a]) * (y - pos[a + 1]) - (x - pos[a]) * (pos[b + 1] - pos[a + 1])) / area;
          if (wb < 0 || wc < 0 || wb + wc > 1) continue;
          hits[i * size + j].push(pos[a + 2] * (1 - wb - wc) + pos[b + 2] * wb + pos[c + 2] * wc);
        }
      }
    }
    // Giữa hai mặt trước nhất của từng tia nhìn, rồi làm mượt giữa các tia
    const samples = [];
    hits.forEach((z, id) => {
      z.sort((p, q) => q - p);
      const back = z.find(value => value < z[0] - 0.6);
      if (back !== undefined) samples.push([x0 + Math.floor(id / size) * cell, y0 + (id % size) * cell, (z[0] + back) / 2]);
    });
    for (let v = 0; v < posAttr.count; v++) {
      const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
      const w = 1 - THREE.MathUtils.smoothstep(Math.hypot(x - corner.x, y - corner.y, z - corner.z), near, far);
      if (w <= 0) continue;
      let sum = 0, weight = 0;
      samples.forEach(([sx, sy, sz]) => {
        const d2 = (sx - x) ** 2 + (sy - y) ** 2;
        if (d2 > 2.5) return;
        const k = Math.exp(-d2 / 0.32);
        sum += k * sz;
        weight += k;
      });
      if (weight > 0) field[v] += (z - sum / weight - field[v]) * w;
    }
  });
}

/** Chép giá trị trường từ đỉnh gần nhất của lưới nguồn (tra bằng lưới băm không gian). */
export function transferFieldFromNearest(srcPos, srcField, dstPos, cell = 0.5) {
  const grid = new Map();
  const key = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512);
  for (let v = 0; v < srcPos.count; v++) {
    const id = key(Math.floor(srcPos.getX(v) / cell), Math.floor(srcPos.getY(v) / cell), Math.floor(srcPos.getZ(v) / cell));
    if (grid.has(id)) grid.get(id).push(v); else grid.set(id, [v]);
  }
  const out = new Float32Array(dstPos.count);
  for (let v = 0; v < dstPos.count; v++) {
    const x = dstPos.getX(v), y = dstPos.getY(v), z = dstPos.getZ(v);
    const ci = Math.floor(x / cell), cj = Math.floor(y / cell), ck = Math.floor(z / cell);
    let best = Infinity;
    for (let r = 1; r <= 4 && best === Infinity; r++) {
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) for (let k = ck - r; k <= ck + r; k++) {
        const bucket = grid.get(key(i, j, k));
        if (!bucket) continue;
        for (const s of bucket) {
          const d = (srcPos.getX(s) - x) ** 2 + (srcPos.getY(s) - y) ** 2 + (srcPos.getZ(s) - z) ** 2;
          if (d < best) { best = d; out[v] = srcField[s]; }
        }
      }
    }
  }
  return out;
}

/**
 * Cắt lưới tam giác theo đường field * side = 0.
 * `edges` liệt kê các đỉnh mới (a, b, t) trên cạnh bị cắt; `rim` là các đoạn viền mặt cắt.
 */
export function buildCutTopology(indexAttr, field, side = 1) {
  const index = indexAttr.array;
  const base = field.length;
  const edgeMap = new Map();
  const edgeA = [], edgeB = [], edgeT = [];
  const kept = [];
  const rim = [];
  const removed = (v) => field[v] * side > 0;

  const crossing = (a, b) => {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const key = lo * base + hi;
    let id = edgeMap.get(key);
    if (id === undefined) {
      id = edgeA.length;
      edgeMap.set(key, id);
      edgeA.push(lo); edgeB.push(hi);
      edgeT.push(field[lo] / (field[lo] - field[hi]));
    }
    return id;
  };

  for (let t = 0; t < index.length; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]];
    const out = tri.map(removed);
    const nOut = out[0] + out[1] + out[2];
    if (nOut === 3) continue;
    if (nOut === 0) { kept.push(tri[0], tri[1], tri[2]); continue; }
    // Xoay tam giác để đỉnh lẻ (khác phía với hai đỉnh kia) đứng đầu, giữ nguyên chiều quấn
    const lone = nOut === 1 ? out.indexOf(true) : out.indexOf(false);
    const a = tri[lone], b = tri[(lone + 1) % 3], c = tri[(lone + 2) % 3];
    const ab = crossing(a, b), ca = crossing(c, a);
    if (nOut === 2) {
      kept.push(a, base + ab, base + ca);
      rim.push(ab, ca);
    } else {
      kept.push(base + ab, b, c, base + ab, c, base + ca);
      rim.push(ca, ab);
    }
  }

  return { base, kept, rim, edgeA, edgeB, edgeT };
}

/**
 * Hình học đã cắt của một lớp mô học.
 * @param {THREE.BufferGeometry} layerGeo Lớp nguyên vẹn (đã co theo pháp tuyến)
 * @param {object} topology Kết quả buildCutTopology()
 * @param {number} thickness Bề dày mặt cắt, 0 để bỏ mặt cắt đặc
 * @param {THREE.BufferAttribute} insetNormals Pháp tuyến gốc dùng để co lớp
 */
export function buildCutLayerGeometry(layerGeo, topology, thickness, insetNormals) {
  const { base, kept, rim, edgeA, edgeB, edgeT } = topology;
  const E = edgeA.length;
  const caps = thickness > 0 ? 2 * E : 0;
  const total = base + E + caps;

  const src = {
    position: layerGeo.attributes.position.array,
    normal: layerGeo.attributes.normal.array,
    uv: layerGeo.attributes.uv.array
  };
  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  position.set(src.position);
  normal.set(src.normal);
  uv.set(src.uv);

  const inset = insetNormals.array;
  for (let e = 0; e < E; e++) {
    const a = edgeA[e], b = edgeB[e], t = edgeT[e];
    const v = base + e;
    const outer = base + E + e, inner = outer + E;
    for (let k = 0; k < 3; k++) {
      const p = src.position[a * 3 + k] * (1 - t) + src.position[b * 3 + k] * t;
      position[v * 3 + k] = p;
      normal[v * 3 + k] = src.normal[a * 3 + k] * (1 - t) + src.normal[b * 3 + k] * t;
      if (caps) {
        position[outer * 3 + k] = p;
        position[inner * 3 + k] = p - thickness * (inset[a * 3 + k] * (1 - t) + inset[b * 3 + k] * t);
      }
    }
    for (let k = 0; k < 2; k++) {
      const w = src.uv[a * 2 + k] * (1 - t) + src.uv[b * 2 + k] * t;
      uv[v * 2 + k] = w;
      // UV giãn rất rộng ép GPU lấy mức mipmap nhỏ nhất: mặt cắt mang màu trung bình của lớp, không bị sọc
      if (caps) { uv[outer * 2 + k] = w * CAP_UV_SPREAD; uv[inner * 2 + k] = w * CAP_UV_SPREAD + CAP_UV_SPREAD; }
    }
  }

  const index = new Uint32Array(kept.length + (caps ? rim.length * 3 : 0));
  index.set(kept);
  if (caps) {
    let w = kept.length;
    const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), q0 = new THREE.Vector3(), n = new THREE.Vector3();
    for (let r = 0; r < rim.length; r += 2) {
      const o0 = base + E + rim[r], o1 = base + E + rim[r + 1];
      const i0 = o0 + E, i1 = o1 + E;
      // Chiều quấn của `rim` khiến mặt cắt luôn quay ra phía nửa đã bỏ
      index[w++] = o0; index[w++] = i0; index[w++] = o1;
      index[w++] = o1; index[w++] = i0; index[w++] = i1;
      p0.fromArray(position, o0 * 3);
      p1.fromArray(position, o1 * 3).sub(p0);
      q0.fromArray(position, i0 * 3).sub(p0);
      n.crossVectors(q0, p1);
      [o0, o1, i0, i1].forEach(v => {
        normal[v * 3] += n.x; normal[v * 3 + 1] += n.y; normal[v * 3 + 2] += n.z;
      });
    }
    for (let v = base + E; v < total; v++) {
      const l = Math.hypot(normal[v * 3], normal[v * 3 + 1], normal[v * 3 + 2]) || 1;
      normal[v * 3] /= l; normal[v * 3 + 1] /= l; normal[v * 3 + 2] /= l;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (caps) {
    // Đánh dấu mặt cắt đặc để TissueShader lấy màu trung bình; lưới nguyên vẹn không có thuộc tính này nên bằng 0
    geo.setAttribute('cutFace', new THREE.BufferAttribute(new Float32Array(total).fill(1, base + E), 1));
  }
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  // Giữ khung bao của cơ quan nguyên vẹn để tâm camera và đường dẫn không nhảy khi bật/tắt mặt cắt
  geo.boundingBox = layerGeo.boundingBox.clone();
  geo.boundingSphere = layerGeo.boundingSphere.clone();
  geo.userData.cutTopology = topology;
  return geo;
}

/** Tính một thuộc tính đỉnh của hình học đã cắt từ thuộc tính cùng tên trên hình học nguyên vẹn. */
export function cutVertexAttribute(cutGeometry, fullAttribute) {
  const { base, edgeA, edgeB, edgeT } = cutGeometry.userData.cutTopology;
  const size = fullAttribute.itemSize;
  const src = fullAttribute.array;
  const out = new Float32Array(cutGeometry.attributes.position.count * size);
  out.set(src);
  // Sau các đỉnh gốc là viền lớp, rồi mép ngoài và mép trong của mặt cắt: cùng thứ tự cạnh
  for (let v = base; v < cutGeometry.attributes.position.count; v++) {
    const e = (v - base) % edgeA.length;
    for (let k = 0; k < size; k++) out[v * size + k] = src[edgeA[e] * size + k] * (1 - edgeT[e]) + src[edgeB[e] * size + k] * edgeT[e];
  }
  return new THREE.BufferAttribute(out, size);
}
