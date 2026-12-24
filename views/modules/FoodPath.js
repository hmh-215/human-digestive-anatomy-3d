import * as THREE from 'three';
import { gaussianSmooth } from './CutawayGeometry.js?v=20261224_v44';
import { labelComponents, nearestVertex, traceLumen } from './LumenAxis.js?v=20261224_v44';

/**
 * FoodPath.js
 * Đường đi của thức ăn: một trục liền từ môi tới hậu môn, bám theo lòng ống đo trên lưới 3D.
 * Mỗi đỉnh của tạng rỗng được "buộc" vào trục này (thuộc tính `lumen`: điểm trên trục và vị trí s),
 * nhờ vậy shader co bóp được thành ống quanh trục, giống như gắn xương dọc theo ruột.
 *
 * Toạ độ là toạ độ cục bộ của mô hình Z-Anatomy, đơn vị cm.
 */

const STEP = 0.4;
const DETACHED = -1000; // s của đỉnh không thuộc đường đi (ruột thừa)

// Miệng và hầu là khoang hở nên trục được đặt tay: trên mặt lưỡi, dưới khẩu cái, rồi sau nắp thanh môn
const MOUTH = [[0, 153.0, 11.5], [0, 153.4, 9.4], [0, 153.75, 7.6], [0, 154.0, 6.2], [0, 154.2, 5.0], [0, 154.1, 3.8], [0, 153.3, 2.55], [0, 152.2, 1.8]];
const PHARYNX = [[0, 151.2, 1.5], [0, 150.2, 1.3], [0, 149.2, 1.13], [0, 148.2, 0.98], [0, 147.45, 0.72], [0.02, 146.95, 0.42]];
// Dạ dày là túi rộng: trục đi từ lỗ tâm vị xuống thân vị rồi vòng theo hang môn vị
const STOMACH = [[1.1, 119.7, 1.7], [2.7, 119.4, 2.1], [4.3, 118.3, 3.0], [5.2, 116.7, 4.3], [5.1, 114.9, 5.6], [4.0, 113.4, 6.6], [2.3, 112.8, 7.2], [0.5, 112.9, 7.2], [-0.9, 113.0, 6.5], [-2.0, 113.2, 5.2]];

const wholeMesh = () => true;

/** Các đoạn của đường đi, theo thứ tự thức ăn đi qua. */
function describeSections(geometries) {
  const colon = geometries.get('large_intestine');
  const component = labelComponents(colon.index.array, colon.attributes.position.count);
  const pieceAt = (point) => {
    const piece = component[nearestVertex(colon.attributes.position.array, point)];
    return (v) => component[v] === piece;
  };
  return [
    { id: 'mouth', points: MOUTH },
    { id: 'pharynx', points: PHARYNX },
    { id: 'esophagus', organId: 'esophagus', end: [1.3, 119.9, 1.5], radius: 1.0, reversed: true, trim: [1.0, 0.4] },
    { id: 'stomach', organId: 'stomach', points: STOMACH },
    { id: 'duodenum', organId: 'duodenum', end: [-2.1, 113.2, 5.0], radius: 1.2, trim: [0.4, 1.2] },
    { id: 'small_intestine', organId: 'small_intestine', end: [2.5, 108.6, 4.0], radius: 1.3, trim: [0.8, 0.8] },
    { id: 'ascending', organId: 'large_intestine', end: [-9.8, 93.0, 1.4], radius: 1.6, belongs: pieceAt([-10.5, 101, 1.5]), trim: [3.6, 2.4] },
    { id: 'transverse', organId: 'large_intestine', end: [-7.4, 108.0, 3.6], radius: 1.4, belongs: pieceAt([0.5, 108.7, 8]), trim: [1.6, 2.0] },
    { id: 'descending', organId: 'large_intestine', end: [9.6, 112.7, 1.7], radius: 1.4, belongs: pieceAt([11, 101, 0.6]), trim: [1.6, 4.0] },
    { id: 'rectum', organId: 'large_intestine', end: [0.8, 90.2, -2.8], radius: 2.6, belongs: pieceAt([-0.2, 82.7, -5.2]), trim: [1.2, 0.4] }
  ];
}

export class FoodPath {
  /** @param {Map<string, THREE.BufferGeometry>} geometries Lớp ngoài cùng, nguyên vẹn, của từng tạng rỗng */
  constructor(geometries) {
    this.sections = describeSections(geometries);
    this._joinSections(geometries);
    this.radius = this._measureRadius(geometries);
  }

  /** Nối các đoạn thành một trục, chia đều theo STEP và làm trơn chỗ nối. */
  _joinSections(geometries) {
    const raw = [];
    this.sections.forEach((section) => {
      if (section.points) {
        section.first = raw.length;
        const curve = new THREE.CatmullRomCurve3(section.points.map(p => new THREE.Vector3(...p)));
        raw.push(...curve.getSpacedPoints(Math.ceil(curve.getLength() / STEP)));
      } else {
        const trace = traceLumen(geometries.get(section.organId), section.end, section.radius, section.belongs);
        const points = Array.from({ length: trace.bins }, (_, b) => new THREE.Vector3().fromArray(trace.axis, b * 3));
        // Hai đầu ống khép lại nên trục ở đó bị lệch, bỏ đi vài mm
        const from = Math.round(section.trim[0] / trace.step), to = trace.bins - Math.round(section.trim[1] / trace.step);
        const kept = points.slice(from, to);
        section.trace = trace;
        section.first = raw.length;
        section.firstBin = from;
        raw.push(...(section.reversed ? kept.reverse() : kept));
      }
      section.last = raw.length - 1;
    });

    const arc = [0];
    for (let i = 1; i < raw.length; i++) arc.push(arc[i - 1] + raw[i].distanceTo(raw[i - 1]));
    this.arc = arc;
    this.length = arc[arc.length - 1];
    this.sections.forEach((section) => { section.range = [arc[section.first], arc[section.last]]; });

    const count = Math.floor(this.length / STEP) + 1;
    const even = new Float32Array(count * 3);
    for (let i = 0, j = 0; i < count; i++) {
      while (j < raw.length - 2 && arc[j + 1] < i * STEP) j++;
      new THREE.Vector3().lerpVectors(raw[j], raw[j + 1], (i * STEP - arc[j]) / (arc[j + 1] - arc[j] || 1)).toArray(even, i * 3);
    }
    this.count = count;
    this.axis = gaussianSmooth(even, 3, new Float32Array(count).fill(1), 1.6);
  }

  section(id) {
    return this.sections.find(section => section.id === id);
  }

  pointAt(s, out = new THREE.Vector3()) {
    const f = Math.max(0, Math.min(this.count - 1.001, s / STEP));
    const i = Math.floor(f), u = f - i;
    return out.fromArray(this.axis, i * 3).multiplyScalar(1 - u)
      .addScaledVector(this._next.fromArray(this.axis, (i + 1) * 3), u);
  }

  _next = new THREE.Vector3();

  /** Hai vectơ vuông góc với trục tại s, dùng để rải hạt trong lòng ống. */
  frameAt(s, side, up) {
    const tangent = this.pointAt(s + 0.5, up).sub(this.pointAt(s - 0.5, side)).normalize();
    side.set(1, 0, 0).addScaledVector(tangent, -tangent.x);
    if (side.lengthSq() < 0.05) side.set(0, 0, 1).addScaledVector(tangent, -tangent.z);
    side.normalize();
    up.crossVectors(tangent, side);
  }

  radiusAt(s) {
    return this.radius[Math.max(0, Math.min(this.count - 1, Math.round(s / STEP)))];
  }

  /** Vị trí s gần đúng của một đỉnh, lấy từ phép đo trục của chính đoạn đó. */
  _guess(section, v) {
    const { trace, firstBin, first, last, reversed } = section;
    const kept = Math.max(0, Math.min(last - first, Math.round(trace.along[v] / trace.step) - firstBin));
    return this.arc[reversed ? last - kept : first + kept];
  }

  /** Buộc từng đỉnh của một tạng vào trục: xyz là điểm trên trục, w là vị trí s. */
  bind(geometry, organId) {
    const pos = geometry.attributes.position.array;
    const count = pos.length / 3;
    const sections = this.sections.filter(section => section.organId === organId);
    const lumen = new Float32Array(count * 4);
    for (let v = 0; v < count; v++) {
      const section = sections.find(({ belongs = wholeMesh }) => belongs(v));
      if (!section) {
        lumen.set([pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2], DETACHED], v * 4);
        continue;
      }
      const around = section.trace ? this._guess(section, v) : null;
      const from = around === null ? section.range[0] : Math.max(section.range[0], around - 3);
      const to = around === null ? section.range[1] : Math.min(section.range[1], around + 3);
      let best = Infinity, at = 0;
      for (let i = Math.floor(from / STEP); i <= Math.min(this.count - 1, Math.ceil(to / STEP)); i++) {
        const d = (pos[v * 3] - this.axis[i * 3]) ** 2 + (pos[v * 3 + 1] - this.axis[i * 3 + 1]) ** 2 + (pos[v * 3 + 2] - this.axis[i * 3 + 2]) ** 2;
        if (d < best) { best = d; at = i; }
      }
      this._projectOnAxis(pos, v, at, lumen);
    }
    return new THREE.BufferAttribute(lumen, 4);
  }

  /** Chiếu đỉnh v lên đoạn trục quanh mốc `at`, để s thay đổi liên tục chứ không nhảy theo từng mốc. */
  _projectOnAxis(pos, v, at, lumen) {
    const { axis } = this;
    const a = Math.max(0, at - 1), b = Math.min(this.count - 1, at + 1);
    let dot = 0, size = 0;
    for (let k = 0; k < 3; k++) {
      const edge = axis[b * 3 + k] - axis[a * 3 + k];
      dot += (pos[v * 3 + k] - axis[a * 3 + k]) * edge;
      size += edge * edge;
    }
    const u = Math.max(0, Math.min(1, dot / (size || 1)));
    for (let k = 0; k < 3; k++) lumen[v * 4 + k] = axis[a * 3 + k] * (1 - u) + axis[b * 3 + k] * u;
    lumen[v * 4 + 3] = (a + (b - a) * u) * STEP;
  }

  /** Bán kính lòng ống dọc đường đi. */
  _measureRadius(geometries) {
    const sum = new Float32Array(this.count), weight = new Float32Array(this.count);
    this.lumens = new Map();
    geometries.forEach((geometry, organId) => {
      const lumen = this.bind(geometry, organId);
      this.lumens.set(organId, lumen);
      const pos = geometry.attributes.position.array;
      for (let v = 0; v < lumen.count; v++) {
        if (lumen.getW(v) === DETACHED) continue;
        const i = Math.min(this.count - 1, Math.round(lumen.getW(v) / STEP));
        sum[i] += Math.hypot(pos[v * 3] - lumen.getX(v), pos[v * 3 + 1] - lumen.getY(v), pos[v * 3 + 2] - lumen.getZ(v));
        weight[i]++;
      }
    });
    const [, pharynxEnd] = this.section('pharynx').range;
    for (let i = 0; i < this.count; i++) {
      if (i * STEP <= pharynxEnd) { sum[i] = 0.8; weight[i] = 1; }
      else if (weight[i]) sum[i] /= weight[i];
    }
    return gaussianSmooth(sum, 1, weight, 2);
  }
}
