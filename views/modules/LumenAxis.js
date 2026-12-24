import { buildAdjacency, geodesicFrom, gaussianSmooth } from './CutawayGeometry.js?v=20261224_v44';

/**
 * LumenAxis.js
 * Tìm trục lòng ống của một tạng rỗng ngay trên lưới 3D. Phân vùng (OrganRegions) và hành trình thức ăn
 * (FoodPath) cùng đo theo trục này.
 */

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Mỗi đỉnh nhận số của mảnh lưới liền khối chứa nó. */
export function labelComponents(index, count) {
  const parent = Int32Array.from({ length: count }, (_, i) => i);
  const root = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let t = 0; t < index.length; t += 3) {
    const a = root(index[t]);
    parent[root(index[t + 1])] = a;
    parent[root(index[t + 2])] = a;
  }
  return parent.map((_, i) => root(i));
}

/** Đỉnh gần nhất với một điểm. */
export function nearestVertex(pos, [x, y, z]) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    const d = (pos[i] - x) ** 2 + (pos[i + 1] - y) ** 2 + (pos[i + 2] - z) ** 2;
    if (d < bestD) { bestD = d; best = i / 3; }
  }
  return best;
}

/**
 * Đo dọc trục lòng ống từ một đầu.
 * @param {number[]} end Tâm miệng ống ở đầu bắt đầu
 * @param {number} radius Bán kính gom các đỉnh quanh miệng ống
 * @param {(v: number) => boolean} [belongs] Giới hạn trong một mảnh lưới
 * @returns {{ axis: Float32Array, along: Float32Array, bins: number, step: number }}
 *   `axis`: các điểm trên trục, cách nhau `step` cm; `along[v]`: vị trí của đỉnh v dọc trục (cm)
 */
export function traceLumen(geometry, end, radius, belongs = () => true) {
  const pos = geometry.attributes.position.array;
  const count = pos.length / 3;
  const seeds = [];
  for (let v = 0; v < count; v++) {
    if (belongs(v) && Math.hypot(pos[v * 3] - end[0], pos[v * 3 + 1] - end[1], pos[v * 3 + 2] - end[2]) < radius) seeds.push(v);
  }
  const dist = new Float64Array(count).fill(Infinity);
  const reached = [];
  const length = dist[geodesicFrom(seeds, buildAdjacency(pos, geometry.index.array, count), dist, reached)];

  const step = 0.4;
  const bins = Math.ceil(length / step) + 1;
  const center = new Float32Array(bins * 3);
  const weight = new Float32Array(bins);
  reached.forEach(v => {
    const b = Math.floor(dist[v] / step);
    weight[b]++;
    for (let k = 0; k < 3; k++) center[b * 3 + k] += pos[v * 3 + k];
  });
  for (let b = 0; b < bins; b++) if (weight[b]) for (let k = 0; k < 3; k++) center[b * 3 + k] /= weight[b];
  const axis = gaussianSmooth(center, 3, weight, 2);

  const along = new Float32Array(count);
  const reach = Math.ceil(radius * 1.5 / step) + 1;
  reached.forEach(v => {
    const guess = Math.floor(dist[v] / step);
    let best = Infinity;
    for (let b = Math.max(0, guess - reach); b < Math.min(bins - 1, guess + reach); b++) {
      const p = b * 3;
      const dx = axis[p + 3] - axis[p], dy = axis[p + 4] - axis[p + 1], dz = axis[p + 5] - axis[p + 2];
      const u = clamp01(((pos[v * 3] - axis[p]) * dx + (pos[v * 3 + 1] - axis[p + 1]) * dy + (pos[v * 3 + 2] - axis[p + 2]) * dz) / (dx * dx + dy * dy + dz * dz || 1e-9));
      const d = Math.hypot(pos[v * 3] - axis[p] - dx * u, pos[v * 3 + 1] - axis[p + 1] - dy * u, pos[v * 3 + 2] - axis[p + 2] - dz * u);
      if (d < best) { best = d; along[v] = (b + u) * step; }
    }
  });

  return { axis, along, bins, step };
}
