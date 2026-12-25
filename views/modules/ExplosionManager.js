import * as THREE from 'three';
import { arrange, shelve } from './ExplodeLayout.js?v=20261225_v51';
import { HOLLOW, SOLID, SYSTEM, layerName } from '../../data/explodeLayouts.js?v=20261225_v51';
import { isOralRecord } from './OrganMembership.js?v=20261225_v51';

/**
 * ExplosionManager.js
 * Thanh bóc tách. Lớp thành tạng rỗng tách dọc theo một trục, đều nhau, nên lúc nào cũng thấy lớp nào trong lớp nào
 * ngoài. Các mảnh khác (phân thùy, xương hàm, hệ mạch...) và bảng toàn hệ thống đi từ chỗ giải phẫu ra một
 * mặt phẳng vuông góc với hướng nhìn, đúng tỉ lệ thật, không mảnh nào che mảnh nào.
 *
 * Mảnh nào có những mesh nào và đứng cạnh mảnh nào: data/explodeLayouts.js. Tính chỗ đứng: ExplodeLayout.js.
 * Vị trí chỉ phụ thuộc mức tách nên kéo thanh tới lui luôn ra cùng một hình. `frame` cho biết camera cần đứng đâu để
 * thấy trọn hình ở mức tách bất kỳ.
 */
const FOV_FILL = 0.95;          // phần khung hình dành cho cả hình khi đã tách hết
const HOME_FILL = 0.74;         // khi chưa tách: chừa chỗ cho nhãn rê chuột
const PIECE_WINDOW = 0.8;
const GATHER_END = 0.5;         // toàn hệ thống: nửa đầu các cơ quan rời nhau còn nguyên khối, nửa sau mới tách từng cơ quan
const LABEL_FROM = 0.9;         // mảnh gần tới chỗ thì hiện nhãn

const LAYER_LABEL_FROM = 0.3;   // mức tách mà các lớp đã đủ rời để đọc tên
const CLOUD = 1200;             // số đỉnh đại diện cho hình dạng một tạng khi tính khung nhìn

const smooth = (x) => { const t = THREE.MathUtils.clamp(x, 0, 1); return t * t * (3 - 2 * t); };

/** Góc quay quanh trục đứng (rad, dương = từ bên trái cơ thể) để nhìn thẳng vào mặt tách. */
const viewAngle = (recordId, isCut) => {
  // Miệng và thực quản cắt bỏ nửa trái: phải đứng chếch bên trái mới thấy mặt cắt
  if (isOralRecord(recordId)) return isCut ? 1.0 : 0.25;
  return recordId === 'esophagus' && isCut ? 1.05 : 0;
};

export class ExplosionManager {
  constructor(masterRoot, stomachBuilder) {
    this.masterRoot = masterRoot;
    this.stomachBuilder = stomachBuilder;
    this.meshes = [];
    this.view = { width: 860, height: 690, fov: 40 };
    this._plans = new Map();
    this._extents = new Map();
    this._animFrameId = null;
  }

  /** Gọi một lần sau khi dựng xong mọi mesh. */
  setMeshes(clickableMeshes) {
    this.meshes = clickableMeshes;
    clickableMeshes.forEach(({ userData, position, scale }) => {
      userData.initialPos ??= position.clone();
      userData.initialScale ??= scale.clone();
    });
    this._plans.clear();
  }

  /** @returns {boolean} khung hình có đổi hay không */
  setViewport(width, height, fov) {
    if (this.view.width === width && this.view.height === height && this.view.fov === fov) return false;
    this.view = { width, height, fov };
    this._plans.clear();
    return true;
  }

  _isNarrow() {
    return this.view.width < 500;
  }

  // ---------------------------------------------------------------- mảnh

  _named(pattern, organId) {
    return this.meshes.filter(m => pattern.test(m.name) && (!organId || m.userData.organId === organId));
  }

  /** Các mảnh của một hồ sơ: [{ id, label, meshes, layerId?, organId? }] theo thứ tự rời đi. */
  _pieces(recordId, isCut) {
    if (HOLLOW[recordId]) {
      const layers = this.stomachBuilder.organLayersMap;
      const companion = recordId === 'gallbladder_tree' ? layers.get('bile_duct') : null; // ống mật đi cùng lớp tương ứng của túi mật
      return (layers.get(recordId) || []).map((mesh, i) => ({
        id: mesh.userData.wallLayerId,
        label: layerName(mesh.userData.wallLayerId),
        layerId: mesh.userData.wallLayerId,
        meshes: companion?.[i] ? [mesh, companion[i]] : [mesh]
      }));
    }
    const { byOrgan, context, pieces } = SOLID[recordId] || {};
    if (byOrgan) {
      return Object.entries(byOrgan).map(([organId, label]) => ({
        id: organId, label, organId,
        meshes: this._named(/./, organId),
        around: organId === recordId ? this._named(/./, context) : []
      }));
    }
    const organId = isOralRecord(recordId) ? 'oral_cavity' : recordId;
    return Object.entries(pieces || {})
      .filter(([id]) => !(isCut && id.endsWith('_left')))
      .map(([id, [label, pattern, shortLabel]]) => ({
        id,
        label: this._isNarrow() && shortLabel ? shortLabel : label,
        // Cuống mạch của mỗi phân thùy đi theo phân thùy đó
        meshes: [...this._named(pattern, organId), ...(recordId === 'liver' ? this.meshes.filter(m => m.userData.couinaudSeg === `segment_${id}`) : [])]
      }));
  }

  _systemRuns() {
    const pieces = [];
    const runs = SYSTEM.runs.map(({ id, name, forward = 0, pieces: patterns }) => {
      let parts;
      if (patterns) parts = patterns.map((pattern, i) => ({ id: `${id}${i}`, meshes: this._named(pattern, id) }));
      else if (id === 'liver') {
        const ligaments = this.meshes.filter(m => m.userData.isLigament);
        parts = this._pieces(id).filter(p => /^[IV]+$/.test(p.id)).map(p => ({
          id: p.id,
          meshes: [...p.meshes.filter(m => m.userData.organId === id), ...ligaments.filter(m => m.userData.couinaudAnchor === `segment_${p.id}`)]
        }));
      } else parts = this._pieces(id);
      parts = parts.filter(({ meshes }) => meshes.length).map(({ id: partId, meshes }) => ({ id: `${id}/${partId}`, label: null, meshes, organId: id }));
      pieces.push(...parts);
      return { id, name, forward, ids: parts.map(p => p.id) };
    }).filter(({ ids }) => ids.length);
    return { runs, pieces };
  }

  /**
   * Hộp của mesh theo hệ trục nhìn (phải, lên, về phía người xem), tính từ đúng các đỉnh đang dùng: lợi trên và lợi dưới
   * dùng chung một bộ đỉnh nên không thể lấy boundingBox của geometry.
   */
  _extent(mesh, angle) {
    const geometry = mesh.userData.fullGeometry || mesh.geometry; // lớp thành đang mở mặt cắt vẫn tính theo hình đầy đủ
    const key = `${geometry.uuid}/${angle}`;
    if (!this._extents.has(key)) {
      const { position } = geometry.attributes, { index } = geometry;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      const count = index ? index.count : position.count;
      for (let i = 0; i < count; i++) {
        const v = index ? index.getX(i) : i;
        const x = position.getX(v), z = position.getZ(v);
        const p = [x * cos - z * sin, position.getY(v), x * sin + z * cos];
        for (let k = 0; k < 3; k++) { if (p[k] < min[k]) min[k] = p[k]; if (p[k] > max[k]) max[k] = p[k]; }
      }
      this._extents.set(key, { min, max });
    }
    return this._extents.get(key);
  }

  _box(meshes, angle) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    meshes.forEach(mesh => {
      const box = this._extent(mesh, angle);
      for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], box.min[k]); max[k] = Math.max(max[k], box.max[k]); }
    });
    return { center: min.map((v, k) => (v + max[k]) / 2), size: min.map((v, k) => max[k] - v) };
  }

  // ---------------------------------------------------------------- phương án xếp hình

  /** Chỗ đứng cuối cùng của mọi mảnh, tính một lần cho mỗi (hồ sơ, mặt cắt, cỡ khung hình). */
  _plan(recordId, isCut) {
    const key = `${recordId}/${viewAngle(recordId, isCut)}`;
    if (this._plans.has(key)) return this._plans.get(key);
    if (HOLLOW[recordId]) {
      this._plans.set(key, this._layerPlan(recordId, isCut));
      return this._plans.get(key);
    }

    const angle = viewAngle(recordId, isCut);
    const { runs, pieces: all } = recordId ? { pieces: this._pieces(recordId, isCut) } : this._systemRuns();
    const pieces = all.filter(({ meshes }) => meshes.length).map(piece => ({ ...piece, home: this._box([...piece.meshes, ...(piece.around || [])], angle) }));
    const byId = Object.fromEntries(pieces.map(p => [p.id, { w: p.home.size[0], h: p.home.size[1], label: p.label }]));
    const view = { w: this.view.width * FOV_FILL, h: this.view.height * FOV_FILL };
    const tree = SOLID[recordId]?.byOrgan ? { grid: pieces.map(p => p.id) } : (this._isNarrow() && SOLID[recordId]?.narrow) || SOLID[recordId]?.layout;
    const layout = runs ? shelve(runs, byId, view) : arrange(tree || { grid: [] }, byId, view);

    const whole = this._box(pieces.flatMap(p => [...p.meshes, ...(p.around || [])]), angle);
    const cells = new Map(layout?.cells.map(c => [c.id, c]));
    // Hệ mạch đang chọn đứng yên trong gan, hai hệ kia tránh sang chỗ trống
    const anchor = pieces.find(p => p.id === recordId);
    const origin = anchor
      ? [anchor.home.center[0] - cells.get(anchor.id).x, anchor.home.center[1] - cells.get(anchor.id).y]
      : whole.center;
    const span = PIECE_WINDOW;
    pieces.forEach((piece, i) => {
      const cell = cells.get(piece.id);
      piece.move = [origin[0] + cell.x - piece.home.center[0], origin[1] + cell.y - piece.home.center[1], whole.center[2] - piece.home.center[2]];
      if (piece === anchor) piece.move[2] = 0;
      piece.start = pieces.length > 1 ? (i / (pieces.length - 1)) * (1 - span) : 0;
      piece.span = span;
    });
    runs?.forEach(run => this._gather(run, pieces, whole));
    const plan = { angle, pieces, whole, origin, layout, labels: this._labels(pieces, layout, origin, whole, recordId) };
    this._plans.set(key, plan);
    return plan;
  }

  /**
   * Bảng toàn hệ thống: cả cơ quan đi nguyên khối tới giữa phần hàng của nó, rồi các mảnh mới tỏa ra hai bên trong phần
   * hàng đó. `forward` và `step` chỉ nhích về phía người xem khi đang đi, để hai cơ quan hoặc hai lớp không xuyên nhau.
   */
  _gather({ id, ids, forward }, pieces, whole) {
    const members = pieces.filter(p => ids.includes(p.id));
    const edge = (k, sign, isMoved) => sign * Math.max(...members.map(p => sign * (p.home.center[k] + (isMoved ? p.move[k] : 0)) + p.home.size[k] / 2));
    const middle = (k, isMoved) => (edge(k, 1, isMoved) + edge(k, -1, isMoved)) / 2;
    const gather = [middle(0, true) - middle(0, false), middle(1, true) - middle(1, false), whole.center[2] - middle(2, false)];
    members.forEach((piece, i) => Object.assign(piece, {
      gather, forward,
      step: HOLLOW[id] ? (i - (members.length - 1) / 2) * piece.home.size[2] * 0.5 : 0
    }));
  }

  /** Các lớp trải đều trên một trục, lớp giữa đứng yên. */
  _layerPlan(recordId, isCut) {
    const { axis, turn } = HOLLOW[recordId];
    const pieces = this._pieces(recordId, isCut).map((piece, i, { length }) => ({
      ...piece,
      step: new THREE.Vector3(...axis).multiplyScalar(i - (length - 1) / 2)
    }));
    // Mọi lớp cùng một dáng, nên chỉ cần lấy mẫu lớp ngoài cùng
    const cloud = pieces[0].meshes.flatMap(({ userData, geometry }) => {
      const { position } = (userData.fullGeometry || geometry).attributes;
      const stride = Math.max(1, Math.floor(position.count / CLOUD));
      return Array.from({ length: Math.floor(position.count / stride) }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i * stride));
    });
    const box = new THREE.Box3().setFromPoints(cloud);
    const home = viewAngle(recordId, isCut);
    return { isLayered: true, pieces, cloud, center: box.getCenter(new THREE.Vector3()), bottom: box.min.y, home, turn: home || turn };
  }

  _layerFrame({ pieces, cloud, center, home, turn }, t) {
    const angle = THREE.MathUtils.lerp(home, turn, smooth(t));
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const { width, height, fov } = this.view;
    const tanY = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * THREE.MathUtils.lerp(HOME_FILL, 0.86, smooth(t));
    const tanX = tanY * width / height;
    const tanDown = tanY * THREE.MathUtils.lerp(1, 0.82, smooth(t / LAYER_LABEL_FROM)); // chừa chỗ phía dưới cho tên lớp
    // Khoảng lùi nhỏ nhất để mọi điểm nằm trong nón nhìn, kể cả lớp trong đang tiến sát camera
    const reach = [-Infinity, -Infinity, -Infinity, -Infinity];
    pieces.forEach(({ step }) => cloud.forEach(point => {
      const x = point.x - center.x + step.x * t, y = point.y - center.y + step.y * t, z = point.z - center.z + step.z * t;
      const right = x * cos - z * sin, near = x * sin + z * cos;
      reach[0] = Math.max(reach[0], near + right / tanX);
      reach[1] = Math.max(reach[1], near - right / tanX);
      reach[2] = Math.max(reach[2], near + y / tanY);
      reach[3] = Math.max(reach[3], near - y / tanDown);
    }));
    const pan = [(reach[0] - reach[1]) / 2 * tanX, (reach[2] - reach[3]) / (1 / tanY + 1 / tanDown)];
    const distance = Math.max((reach[0] + reach[1]) / 2, (reach[2] * tanY + reach[3] * tanDown) / (tanY + tanDown));
    const scale = this.masterRoot.scale.x;
    const target = this._toRoot([pan[0], pan[1], 0], angle).add(center).multiplyScalar(scale).add(this.masterRoot.position);
    return { target, distance: distance * scale, angle };
  }

  _labels(pieces, layout, origin, whole, recordId) {
    if (!layout) return [];
    if (layout.labels) {
      return layout.labels.map(({ run, x, y }) => ({ text: run.name, organId: run.id, at: [origin[0] + x, origin[1] + y, whole.center[2]], after: 0.9 }));
    }
    return layout.cells.map(({ id, x, y }) => {
      const piece = pieces.find(p => p.id === id);
      return {
        text: piece.label, layerId: piece.layerId, organId: piece.organId === recordId ? undefined : piece.organId,
        // Mép trước của mảnh gần người xem hơn mặt phẳng giữa nên trông thấp hơn: hạ nhãn theo để không đè lên hình
        at: [origin[0] + x, origin[1] + y - piece.home.size[1] / 2, whole.center[2] + piece.home.size[2] * 0.35],
        after: piece.start + piece.span * LABEL_FROM
      };
    });
  }

  _offset({ move, start, span, gather, forward, step }, t) {
    if (gather) {
      const go = smooth(t / GATHER_END), spread = smooth((t - GATHER_END) / (1 - GATHER_END));
      const at = gather.map((v, k) => v * go + (move[k] - v) * spread);
      at[2] += forward * Math.sin(Math.PI * go) + step * Math.sin(Math.PI * spread);
      return at;
    }
    const p = smooth((t - start) / span);
    return [move[0] * p, move[1] * p, move[2] * p];
  }

  _toRoot([right, up, near], angle, target = new THREE.Vector3()) {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    return target.set(right * cos + near * sin, up, -right * sin + near * cos);
  }

  // ---------------------------------------------------------------- dùng từ SceneView

  updateExplosion({ explodeFactor, selectedOrganId, isCutawayOpen }) {
    const plan = this._plan(selectedOrganId, isCutawayOpen);
    const moved = new Map();
    if (explodeFactor > 0) {
      plan.pieces.forEach(piece => {
        const offset = plan.isLayered
          ? piece.step.clone().multiplyScalar(explodeFactor)
          : this._toRoot(this._offset(piece, explodeFactor), plan.angle);
        piece.meshes.forEach(mesh => moved.set(mesh, offset));
      });
    }
    this.meshes.forEach(mesh => {
      const { initialPos, initialScale } = mesh.userData;
      mesh.scale.copy(initialScale);
      mesh.position.copy(initialPos);
      if (moved.has(mesh)) mesh.position.add(moved.get(mesh));
      mesh.updateWorldMatrix(true, false);
    });
    this.stomachBuilder.updateClipping(selectedOrganId, isCutawayOpen);
  }

  /**
   * Chỗ camera cần đứng để thấy trọn hình ở mức tách `t`, theo toạ độ thế giới.
   * @returns {{ target: THREE.Vector3, distance: number, angle: number }}
   */
  frame(recordId, isCut, t) {
    const plan = this._plan(recordId, isCut);
    if (plan.isLayered) return this._layerFrame(plan, t);
    const { pieces, angle, whole, origin, layout } = plan;
    const min = [Infinity, Infinity], max = [-Infinity, -Infinity];
    let front = -Infinity;
    pieces.forEach(piece => {
      const offset = this._offset(piece, t);
      for (let k = 0; k < 2; k++) {
        const at = piece.home.center[k] + offset[k], half = piece.home.size[k] / 2;
        min[k] = Math.min(min[k], at - half);
        max[k] = Math.max(max[k], at + half);
      }
      front = Math.max(front, piece.home.center[2] + offset[2] + piece.home.size[2] / 2);
    });
    // Nhãn ở rìa rộng hơn mảnh của nó: khi gần tách hết thì tính theo cả bảng xếp, gồm chỗ của nhãn
    if (layout) {
      const spread = smooth(t * 2 - 1);
      [layout.w, layout.h].forEach((size, k) => {
        min[k] = THREE.MathUtils.lerp(min[k], Math.min(min[k], origin[k] - size / 2), spread);
        max[k] = THREE.MathUtils.lerp(max[k], Math.max(max[k], origin[k] + size / 2), spread);
      });
    }
    const { width, height, fov } = this.view;
    const fill = THREE.MathUtils.lerp(HOME_FILL, FOV_FILL, smooth(t));
    const halfTan = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * fill;
    const scale = this.masterRoot.scale.x;
    // Nhãn đứng trên mặt phẳng giữa, phần lồi ra trước của mảnh trông to hơn nên lùi thêm một phần
    const bulge = (front - whole.center[2]) * THREE.MathUtils.lerp(1, 0.75, smooth(t));
    const distance = Math.max((max[1] - min[1]) / 2 / halfTan, (max[0] - min[0]) / 2 / (halfTan * width / height)) + bulge;
    const target = this._toRoot([(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, whole.center[2]], angle).multiplyScalar(scale).add(this.masterRoot.position);
    return { target, distance: distance * scale, angle };
  }

  /** Nhãn của mức tách hiện tại: { text, world, isShown, layerId?, organId? } */
  labels(recordId, isCut, t) {
    const plan = this._plan(recordId, isCut);
    if (plan.isLayered) {
      // Hai lớp ngoài cùng và trong cùng được giữ chỗ trước, khi chật thì lớp giữa nhường
      const { pieces } = plan;
      return [pieces.at(-1), ...pieces.slice(0, -1)].map(({ label, layerId, step }) => ({
        text: label, layerId,
        isShown: t >= LAYER_LABEL_FROM,
        world: new THREE.Vector3(plan.center.x, plan.bottom, plan.center.z).addScaledVector(step, t)
          .multiplyScalar(this.masterRoot.scale.x).add(this.masterRoot.position)
      }));
    }
    const { labels, angle } = plan;
    return labels.map(label => ({
      ...label,
      isShown: t >= label.after,
      world: this._toRoot(label.at, angle).multiplyScalar(this.masterRoot.scale.x).add(this.masterRoot.position)
    }));
  }

  stopAnimation() {
    if (this._animFrameId) cancelAnimationFrame(this._animFrameId);
    this._animFrameId = null;
  }

  /** Chạy mức tách tới `target` rồi dừng. */
  animateExplodeTo(dissectionVM, target, durationMs = 1100) {
    this.stopAnimation();
    const from = dissectionVM.state.explodeFactor || 0;
    const startTime = performance.now();
    const step = (now) => {
      const progress = THREE.MathUtils.clamp((now - startTime) / durationMs, 0, 1);
      this._animFrameId = progress < 1 ? requestAnimationFrame(step) : null;
      dissectionVM.setExplodeFactor(THREE.MathUtils.lerp(from, target, 1 - (1 - progress) ** 2));
    };
    this._animFrameId = requestAnimationFrame(step);
  }
}
