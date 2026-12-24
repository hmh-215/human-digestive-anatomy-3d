import * as THREE from 'three';
import { FOOD_NUTRIENTS, JOURNEY_FLUIDS, JOURNEY_PARTS, JOURNEY_STAGES, JOURNEY_STEPS } from '../../data/foodJourney.js?v=20261224_v44';
import { JOURNEY_PART_LABELS, JOURNEY_PART_NAMES, JOURNEY_STREAM_LABELS, JOURNEY_WASTE_LABELS } from '../../data/journeyLabels.js?v=20261224_v44';

/**
 * JourneyCallout.js
 * Nhãn trong chế độ Hành trình thức ăn: chỉ vào thức ăn, dòng dịch hay tạng nào thì cho biết nó đang làm gì ở bước này.
 * Máy tính: rê chuột. Điện thoại: chạm để ghim nhãn, chạm chỗ trống để bỏ.
 *
 * Mô hình tự chuyển động nên khi chuột đứng yên nhãn vẫn được dò lại theo nhịp.
 */

const REACH = { mouse: 5, touch: 10 }; // px, khoảng lệch cho phép khi chỉ vào hạt hoặc dòng dịch
const RECHECK = 0.15; // giây giữa hai lần dò khi chuột đứng yên
const DWELL = 0.9; // giây giữ nhãn khi chuột đứng yên, để nhãn không nhấp nháy theo hạt trôi qua
const SUNK = 0.7; // cm, hạt nằm sau mặt mô chừng này vẫn coi là thấy được, vì thành ống trên màn hình đang co bóp
const SPHINCTER = 1.6; // cm cuối ống được coi là chỗ cơ thắt
const PART_COLOR = '#c8102e';

const nutrientById = new Map(FOOD_NUTRIENTS.map(item => [item.id, item]));
const fluidById = new Map(JOURNEY_FLUIDS.map(item => [item.id, item]));
const tintById = new Map(JOURNEY_PARTS.map(item => [item.id, item.color]));

/** Tên mesh -> thành phần, dò theo thứ tự. */
const NAMED_PARTS = [
  [/incisor|canine|molar/, 'teeth'], [/gingiva/, 'gingiva'], [/tongue/, 'tongue'], [/epiglottis/, 'epiglottis'], [/hyoid/, 'hyoid'],
  [/parotid/, 'parotid'], [/submandibular/, 'submandibular'], [/sublingual/, 'sublingual'], [/mandible/, 'mandible'], [/maxilla/, 'maxilla'],
  [/palate/, 'palate'], [/nasopharynx/, 'nasopharynx'], [/oropharynx/, 'oropharynx'], [/laryngopharynx/, 'laryngopharynx'],
  [/^gb_/, 'gallbladder'], [/^bile_/, 'bile_duct'], [/pancreatic_duct/, 'pancreatic_duct'], [/pancreas/, 'pancreas'],
  [/mesenteric_vein/, 'mesenteric_vein'], [/hepatic_portal_vein|portal_trunk|portal_vein/, 'portal_vein']
];

export class JourneyCallout {
  /**
   * @param {FoodJourneyView} journey
   * @param {HoverCalloutView} callout
   * @param {(hit: object) => boolean} isCutAway Điểm trúng nằm ở phần đã bị cắt bỏ
   */
  constructor(journey, callout, isCutAway) {
    Object.assign(this, { journey, callout, isCutAway });
    this.raycaster = new THREE.Raycaster();
    this.pointer = null; // vị trí chuột trên khung mô hình (px)
    this.hasMoved = false;
    this.shown = null;
    this.pinned = null;
    this.age = 0;
    this.sinceCheck = 0;
    journey.journeyVM.subscribe('stepIndex', () => this.clear());
  }

  clear() {
    this.pinned = null;
    this._show(null);
  }

  leave() {
    this.pointer = null;
    if (!this.pinned) this._show(null);
  }

  /** Chuột vừa di chuyển. Việc dò để tới khung hình kế tiếp, vì một khung hình có thể có nhiều lần di chuyển. */
  hover(pointer) {
    this.pinned = null;
    this.pointer = pointer;
    this.hasMoved = true;
  }

  /** Chạm trên màn hình cảm ứng: ghim nhãn vào đúng chỗ đã chạm. */
  pin(pointer) {
    this.pointer = null;
    this.pinned = this._find(pointer, REACH.touch);
    this._show(this.pinned, pointer);
  }

  /** Chặng cần nhảy tới khi bấm chuột vào một tạng đang mờ, -1 nếu không có. */
  stageUnder(pointer) {
    return this._find(pointer, REACH.mouse)?.stageIndex ?? -1;
  }

  /** Mỗi khung hình: nhãn ghim đi theo mô hình, nhãn dưới chuột được dò lại. */
  update(deltaSeconds) {
    this.age += deltaSeconds;
    if (this.pinned) {
      const at = this._project(this.pinned.anchor());
      if (at.isBehind) this.clear();
      else this._show(this.pinned, at);
      return;
    }
    this.sinceCheck += deltaSeconds;
    const { hasMoved } = this;
    if (!this.pointer || (!hasMoved && this.sinceCheck < RECHECK)) return;
    this.hasMoved = false;
    const found = this._find(this.pointer, REACH.mouse);
    if (!hasMoved && this.shown && found?.key !== this.shown.key && this.age < DWELL) return;
    this._show(found, this.pointer);
  }

  _show(target, at) {
    if (target?.key !== this.shown?.key) this.age = 0;
    this.sinceCheck = 0;
    this.shown = target;
    this.callout.update(target && { x: at.x, y: at.y, hint: '', isDocked: document.body.classList.contains('layout-portrait'), ...target.content });
  }

  /* ---------- Dò thành phần ---------- */

  _find(pointer, reach) {
    const { camera, root } = this.journey;
    const { width, height } = this._size;
    this.unit = root.matrixWorld.getMaxScaleOnAxis(); // 1 cm trên mô hình dài bao nhiêu trong cảnh
    this.pixelsAtOne = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    this.raycaster.setFromCamera(new THREE.Vector2(pointer.x / width * 2 - 1, 1 - pointer.y / height * 2), camera);

    const { solid, faded } = this._tissueUnder();
    const limit = solid ? solid.distance + SUNK * this.unit : Infinity;
    const small = [this._grainUnder(pointer, reach, limit), this._streamUnder(pointer, reach, limit)].filter(Boolean)
      .sort((a, b) => a.miss - b.miss || a.depth - b.depth)[0];
    if (small) return small.kind === 'grain' ? this._foodTarget(small) : this._streamTarget(small);
    if (solid) return this._partTarget(this._thinPartNear(pointer, reach, limit) || solid, true);
    return faded ? this._partTarget(faded, false) : null;
  }

  /** Mô gần nhất dưới con trỏ: `solid` là tạng đang hiện rõ, `faded` là tạng đang mờ. */
  _tissueUnder() {
    const looks = (hit) => this.journey.lookOf(hit.object);
    const hits = this.raycaster.intersectObjects(this.journey.meshes.filter(mesh => mesh.visible), false).filter(hit => !this.isCutAway(hit));
    const clear = hits.filter(hit => looks(hit) !== 'faded');
    let solid = clear[0];
    // Tạng nửa trong suốt: ống nằm bên trong nó mới là thứ người xem đang chỉ vào
    if (solid && looks(solid) === 'glass') {
      const organOf = ({ object }) => object.userData.organId;
      solid = clear.find(hit => organOf(hit) === organOf(solid) && looks(hit) === 'solid') || solid;
    }
    return { solid, faded: hits[0] };
  }

  /** Bộ phận mỏng có tô màu riêng (nắp thanh môn) khó chỉ trúng, nên dò thêm quanh con trỏ. */
  _thinPartNear(pointer, reach, limit) {
    const { step } = this.journey.journeyVM;
    const meshes = this.journey.meshes.filter(mesh => mesh.visible && step.parts?.some(id => mesh.name.toLowerCase().startsWith(id)));
    if (meshes.length === 0) return null;
    const { width, height } = this._size;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = pointer.x + dx * reach, y = pointer.y + dy * reach;
      this.raycaster.setFromCamera(new THREE.Vector2(x / width * 2 - 1, 1 - y / height * 2), this.journey.camera);
      const hit = this.raycaster.intersectObjects(meshes, false).find(found => found.distance < limit && !this.isCutAway(found));
      if (hit) return hit;
    }
    return null;
  }

  get _size() {
    const { clientWidth, clientHeight } = this.callout.container;
    return { width: clientWidth, height: clientHeight };
  }

  _project(point) {
    const { camera } = this.journey;
    const { width, height } = this._size;
    const world = point.clone().applyMatrix4(this.journey.root.matrixWorld);
    const depth = world.distanceTo(camera.position);
    world.project(camera);
    return { x: (world.x + 1) / 2 * width, y: (1 - world.y) / 2 * height, depth, isBehind: world.z > 1 };
  }

  /** Điểm trong `points` (toạ độ mô hình, kèm bán kính) gần con trỏ nhất và không bị mô che. */
  _nearest(pointer, reach, limit, points) {
    let best = null;
    points.forEach(({ point, radius, ...rest }) => {
      const at = this._project(point);
      if (at.isBehind || at.depth > limit) return;
      const miss = Math.max(0, Math.hypot(at.x - pointer.x, at.y - pointer.y) - radius * this.unit * this.pixelsAtOne / at.depth);
      if (miss > reach) return;
      if (!best || miss < best.miss || (miss === best.miss && at.depth < best.depth)) best = { ...rest, point, miss, depth: at.depth };
    });
    return best;
  }

  _grainUnder(pointer, reach, limit) {
    const found = this._nearest(pointer, reach, limit, this.journey.visibleGrains());
    return found && { kind: 'grain', ...found };
  }

  _streamUnder(pointer, reach, limit) {
    const found = this._nearest(pointer, reach, limit, this.journey.visibleStreamPoints());
    return found && { kind: 'stream', ...found };
  }

  /* ---------- Nội dung nhãn ---------- */

  _foodTarget({ index, nutrient }) {
    const { step } = this.journey.journeyVM;
    const stageId = JOURNEY_STAGES[step.stageIndex].id;
    const anchor = () => this.journey.grainPosition(index);
    const waste = JOURNEY_WASTE_LABELS[stageId];
    if (waste) return { key: 'waste', anchor, content: content(waste.name, waste.steps?.[step.id] || waste.label, '#7a4a26') };
    const { name, color } = nutrientById.get(nutrient);
    return { key: `food:${nutrient}`, anchor, content: content(name, this._formLabel(step, nutrient), color) };
  }

  _formLabel(step, nutrient) {
    const form = step.after[nutrient];
    const change = step.changes?.[nutrient];
    // Hạt còn thấy trong lòng ruột là phần chưa được hấp thu
    if (JOURNEY_STEPS.some(({ start, changes }) => start <= step.start && changes?.[nutrient]?.isAbsorbed)) return ['Đang được hấp thu', `Sau khi hấp thu: ${form.charAt(0).toLowerCase()}${form.slice(1)}.`];
    if (change) return [form, `${change.how}.`];
    if (form.startsWith('Nguyên')) return ['Còn nguyên', 'Chất này chưa đổi dạng kể từ lúc ăn.'];
    return [form, 'Không đổi dạng ở bước này.'];
  }

  _streamTarget({ id, point, color }) {
    const { step } = this.journey.journeyVM;
    const { name, label, steps } = JOURNEY_STREAM_LABELS[id];
    const fluid = fluidById.get(id);
    return { key: `stream:${id}`, anchor: () => point, content: content(name || fluid.name, steps?.[step.id] || label, fluid?.color || color) };
  }

  _partTarget(hit, isClear) {
    const { step } = this.journey.journeyVM;
    const { part, side } = this._partOf(hit);
    if (!part) return null;
    const labels = JOURNEY_PART_LABELS[step.id];
    const label = labels[`${part}:${side}`] || labels[part];
    const spot = this.journey.root.worldToLocal(hit.point.clone());
    const stageIndex = isClear ? -1 : this.journey.stageOfOrgan(hit.object.userData.organId);
    return {
      key: `part:${part}:${label?.[0]}`,
      anchor: () => spot,
      stageIndex,
      content: {
        ...content(JOURNEY_PART_NAMES[part], label || ['', 'Không có vai trò chính ở bước này.'], tintById.get(part) || PART_COLOR),
        hint: stageIndex >= 0 ? `Bấm để tới chặng ${JOURNEY_STAGES[stageIndex].name}` : ''
      }
    };
  }

  /** Thành phần ở điểm trúng. Ống tiêu hóa được chia theo vị trí s trên đường đi của thức ăn. */
  _partOf({ object, face }) {
    const { organId } = object.userData;
    if (organId === 'liver') return { part: 'liver' };
    const { lumen } = object.geometry.attributes;
    if (lumen) return this._tubePart(organId, lumen.getW(face.a));
    const name = object.name.toLowerCase();
    const named = NAMED_PARTS.find(([pattern]) => pattern.test(name));
    return { part: named ? named[1] : organId === 'portal_system' ? 'portal_branch' : null };
  }

  _tubePart(organId, s) {
    const { path, bolus } = this.journey;
    const [start, end] = path.section(organId === 'large_intestine' ? 'rectum' : organId).range;
    const isEnd = s > end - SPHINCTER;
    const side = s < bolus.s - bolus.half ? 'behind' : s > bolus.s + bolus.half ? 'ahead' : 'here';
    if (organId === 'large_intestine') return { side, part: s < 0 ? 'appendix' : s < start ? 'colon' : isEnd ? 'anal_canal' : 'rectum' };
    if (organId === 'small_intestine') return { side, part: isEnd ? 'ileocecal' : s < this.journey.ileumStart ? 'jejunum' : 'ileum' };
    if (organId === 'esophagus' && isEnd) return { side, part: 'cardia' };
    if (organId === 'stomach' && isEnd) return { side, part: 'pylorus' };
    return { side, part: organId };
  }
}

const content = (name, [title, text], color) => ({ tag: name, title, subtitle: text, color });
