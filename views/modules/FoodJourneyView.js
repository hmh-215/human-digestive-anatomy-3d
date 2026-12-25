import * as THREE from 'three';
import { FoodPath } from './FoodPath.js?v=20261225_v51';
import { SwallowRig } from './SwallowRig.js?v=20261225_v51';
import { cutVertexAttribute } from './CutawayGeometry.js?v=20261225_v51';
import { FOOD_NUTRIENTS, JOURNEY_FLUIDS, JOURNEY_STAGES } from '../../data/foodJourney.js?v=20261225_v51';

/**
 * FoodJourneyView.js
 * Phần 3D của chế độ Hành trình thức ăn: thức ăn chạy dọc FoodPath, thành ống co bóp quanh nó,
 * dịch tiêu hóa chảy trong ống tuyến, camera đi theo. Cử động nhai và nuốt nằm ở SwallowRig.js.
 *
 * Mọi chuyển động là hàm của thời gian trong JourneyViewModel (tua tới đâu cũng ra đúng hình), trừ camera.
 */

const GRAINS = 150;
const DROPS = 90;
const GRAIN_REACH = 1.55; // hạt to nhất, kể cả chỗ sần, so với cỡ hạt chung
const GHOST = 0.1;
const TUBE_ORGANS = ['esophagus', 'stomach', 'duodenum', 'small_intestine', 'large_intestine'];
const HIDDEN_ORGANS = new Set(['peritoneum_omentum', 'hepatic_artery', 'hepatic_veins']);

/**
 * Kịch bản chuyển động của từng chặng.
 * - from/to: đoạn đường đi, viết là [đoạn của FoodPath, tỉ lệ dọc đoạn]
 * - pace: [tỉ lệ thời gian, tỉ lệ quãng đường]; đường nằm ngang là chỗ thức ăn dừng lại để nhào trộn
 * - spread: chiều dài khối thức ăn dọc lòng ống (cm), đầu chặng -> cuối chặng
 * - fill: phần lòng ống mà thức ăn chiếm; grain: cỡ hạt (cm)
 * - view: góc camera quanh trục đứng, góc ngẩng (độ), khoảng cách; follow: 0 nhìn cả tạng, 1 bám thức ăn
 * - bolus: viên thức ăn nguyên khối [bán kính, nửa chiều dài] (cm), dùng thay cho spread và fill; thành ống nở ra vừa đủ để ôm viên này
 * - closeUps: góc nhìn riêng cho một bước, đè lên view và follow của chặng
 * - squeeze: vòng co phía sau thức ăn; churn: co bóp nhào trộn (kind: 'travel' chạy dọc ống, 'segment' xen kẽ tại chỗ)
 */
const SCRIPT = {
  mouth: {
    from: ['mouth', 0], to: ['mouth', 0.8], pace: [[0, 0], [0.14, 0.62], [0.72, 0.68], [1, 1]],
    bolus: [[0.5, 0.95], [0.48, 0.75]], grain: [0.19, 0.17],
    view: { yaw: 72, pitch: 6, distance: 2.4 }, follow: 0.35, closeUps: { push: { yaw: 76, pitch: 3, distance: 1.7, follow: 0.7 } }
  },
  pharynx: {
    from: ['mouth', 0.8], to: ['esophagus', 0.09], pace: [[0, 0], [0.5, 0.42], [1, 1]],
    bolus: [[0.48, 0.75], [0.42, 1.0]], grain: [0.17, 0.16],
    view: { yaw: 76, pitch: 3, distance: 1.7 }, follow: 0.8, closeUps: { enter_esophagus: { follow: 0.75 } }
  },
  esophagus: {
    from: ['esophagus', 0.09], to: ['stomach', 0.12], pace: [[0, 0], [1, 1]],
    bolus: [[0.42, 1.0], [0.42, 1.0]], grain: [0.16, 0.16],
    view: { yaw: 62, pitch: 4, distance: 2.2 }, follow: 1, squeeze: 0.55, bulge: 0,
    closeUps: { cardia: { yaw: 42, distance: 2.2 } }
  },
  stomach: {
    from: ['stomach', 0.12], to: ['stomach', 1], pace: [[0, 0], [0.12, 0.3], [0.3, 0.45], [0.8, 0.62], [1, 1]],
    spread: [2, 11], fill: [0.14, 0.72], grain: [0.2, 0.24],
    view: { yaw: -8, pitch: 6, distance: 3.6 }, follow: 0,
    closeUps: { pylorus: { yaw: -14, distance: 2.5, follow: 0.75 } }, churn: { kind: 'travel', depth: 0.34, length: 7, period: 2.4 }
  },
  duodenum: {
    from: ['stomach', 1], to: ['duodenum', 0.8], pace: [[0, 0], [0.35, 0.36], [0.7, 0.55], [1, 1]],
    spread: [11, 7], fill: [0.6, 0.6], grain: [0.24, 0.2],
    view: { yaw: -14, pitch: 6, distance: 3.2 }, follow: 0, squeeze: 0.25, churn: { kind: 'segment', depth: 0.25, length: 3, period: 1.4 }
  },
  jejunum: {
    from: ['duodenum', 0.8], to: ['small_intestine', 0.4], pace: [[0, 0], [1, 1]],
    spread: [7, 12], fill: [0.62, 0.62], grain: [0.2, 0.18],
    view: { yaw: 0, pitch: 4, distance: 4.4 }, follow: 0.3, squeeze: 0.3, churn: { kind: 'segment', depth: 0.28, length: 2.6, period: 1.4 }
  },
  ileum: {
    from: ['small_intestine', 0.4], to: ['small_intestine', 1], pace: [[0, 0], [1, 1]],
    spread: [12, 9], fill: [0.62, 0.62], grain: [0.18, 0.2],
    view: { yaw: 0, pitch: 4, distance: 4.4 }, follow: 0.3, squeeze: 0.3, churn: { kind: 'segment', depth: 0.28, length: 2.6, period: 2.1 },
    closeUps: { ileocecal: { distance: 2.4, follow: 1 } }
  },
  colon: {
    from: ['small_intestine', 1], to: ['rectum', 0.05], pace: [[0, 0], [0.4, 0.3], [0.55, 0.4], [1, 1]],
    spread: [9, 6], fill: [0.6, 0.5], grain: [0.3, 0.42],
    view: { yaw: 0, pitch: 3, distance: 5.2 }, follow: 0.1, squeeze: 0.3, churn: { kind: 'segment', depth: 0.16, length: 4.5, period: 3 }
  },
  rectum: {
    from: ['rectum', 0.05], to: ['rectum', 1], pace: [[0, 0], [0.45, 0.45], [0.6, 0.5], [1, 1]],
    spread: [6, 5.5], fill: [0.5, 0.45], grain: [0.42, 0.4],
    view: { yaw: 24, pitch: 2, distance: 3.2 }, follow: 0.2, squeeze: 0.35, bulge: 0.12
  }
};

// Tĩnh mạch mạc treo tràng trên, tĩnh mạch cửa, tới cửa gan
const PORTAL_ROUTE = [[-2.7, 103.4, 3.1], [-1.2, 104.6, 4.8], [-1.4, 106.5, 5.4], [-1.2, 108.6, 5.5], [-0.9, 109.7, 4.3], [-0.2, 111.6, 3.4], [-0.1, 113.3, 3.0], [-0.4, 115.0, 3.0], [-0.6, 117.4, 3.1], [-1.6, 117.6, 3.1], [-3.0, 117.2, 3.1], [-4.6, 117.0, 3.4]];

/** Đường chảy của các dịch và của dưỡng chất về gan, lấy theo tâm ống trên mô hình. `id` khớp với `streams` của từng bước. */
const STREAMS = [
  { id: 'saliva', points: [[-4.8, 155.0, 3.4], [-4.4, 155.3, 5.4], [-3.2, 154.9, 6.4], [-1.4, 154.4, 6.2]] },
  { id: 'saliva', points: [[-2.4, 151.6, 4.2], [-1.6, 151.9, 5.8], [-0.6, 152.6, 7.6], [-0.3, 153.9, 7.2]] },
  { id: 'air', size: 0.09, points: [[-0.35, 157.6, 3.4], [-0.35, 156.6, 1.9], [-0.35, 155.2, 1.3], [-0.35, 153.4, 1.65], [-0.35, 151.4, 1.55], [-0.35, 149.8, 1.75], [-0.35, 148.4, 2.1], [-0.35, 146.6, 2.1]] },
  { id: 'bile', points: [[-5.2, 112.6, 6.6], [-4.8, 113.8, 4.9], [-4.1, 114.9, 3.9], [-3.0, 115.8, 3.9], [-1.7, 115.7, 3.9], [-1.4, 114.0, 3.9], [-1.9, 112.5, 3.8], [-3.3, 111.6, 3.9], [-4.5, 110.6, 3.9], [-5.4, 109.3, 3.4]] },
  { id: 'pancreatic', points: [[6.4, 114.6, 0.2], [4.5, 113.7, 0.7], [2.7, 113.2, 2.2], [1.0, 112.6, 3.8], [-0.5, 112.1, 3.9], [-1.8, 111.6, 3.3], [-3.1, 110.6, 3.2], [-3.1, 109.9, 3.5], [-4.2, 109.1, 3.4], [-5.1, 109.3, 3.4]] },
  { id: 'absorbed', points: PORTAL_ROUTE },
  { id: 'bile_return', points: PORTAL_ROUTE }
];

const { clamp, degToRad, lerp, smoothstep } = THREE.MathUtils;
const STOOL = new THREE.Color('#7a4a26');
const CHYME = new THREE.Color('#d9b777');
const FADED = new THREE.Color('#b9aeab');

/** Nội suy trên đường gấp khúc [[x, y], ...], có vuốt nhẹ ở hai đầu mỗi đoạn. */
function along(points, x) {
  let i = 0;
  while (i < points.length - 2 && points[i + 1][0] < x) i++;
  const [x0, y0] = points[i], [x1, y1] = points[i + 1];
  const u = clamp((x - x0) / (x1 - x0), 0, 1);
  return lerp(y0, y1, points.length > 2 ? lerp(u, u * u * (3 - 2 * u), 0.5) : u);
}

/** Dãy số cố định trong [0, 1) để các hạt luôn rải giống nhau. */
const scatter = (i, salt) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/* ---------- Co bóp thành ống ---------- */

const PERISTALSIS_GLSL = `
  attribute vec4 lumen;
  uniform float uGutMotion;
  uniform vec4 uFood;    // vị trí, nửa chiều dài, độ phình, độ co phía sau
  uniform vec4 uChurn;   // độ sâu, số sóng trên 1 cm, pha, 1 = xen kẽ tại chỗ
  uniform vec4 uChurnRange; // bắt đầu, vuốt vào, kết thúc, vuốt ra
  uniform vec2 uBolus;   // bán kính, nửa chiều dài của viên thức ăn nguyên khối
  float gutScale(float s) {
    float ahead = s - uFood.x;
    float bulge = uFood.z * exp(-pow(ahead / (uFood.y + 0.6), 2.0));
    float ring = uFood.w * exp(-pow((ahead + uFood.y + 1.6) / 1.1, 2.0));
    float zone = smoothstep(uChurnRange.x, uChurnRange.x + uChurnRange.y, s) * (1.0 - smoothstep(uChurnRange.z, uChurnRange.z + uChurnRange.w, s));
    float travel = pow(0.5 + 0.5 * cos(uChurn.y * s - uChurn.z), 6.0);
    float segment = pow(max(0.0, sin(uChurn.y * s) * sin(uChurn.z)), 1.5);
    return 1.0 + bulge - ring - uChurn.x * zone * mix(travel, segment, uChurn.w);
  }
  // Ống dẹt lúc nghỉ, nở tròn quanh viên thức ăn. Mọi lớp luôn cách trục xa hơn mặt viên, thứ tự lớp giữ nguyên
  vec3 gutShape(vec3 fromAxis, float s) {
    float radius = length(fromAxis);
    float push = uBolus.x * exp(-0.5 * pow((s - uFood.x) / uBolus.y, 2.0));
    return fromAxis * (sqrt(radius * radius + push * push) / max(radius, 1e-4)) * gutScale(s);
  }
`;

/** Thêm phần co bóp vào vật liệu, giữ nguyên hook sẵn có. Khi `uGutMotion` = 0 thì hình không đổi. */
function installPeristalsis(material, uniforms) {
  if (material.userData.hasPeristalsis) return;
  material.userData.hasPeristalsis = true;
  const previousHook = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `peristalsis|${previousKey}`;
  material.onBeforeCompile = (shader, renderer) => {
    previousHook.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = PERISTALSIS_GLSL + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      if (uGutMotion > 0.0) transformed = lumen.xyz + mix(transformed - lumen.xyz, gutShape(transformed - lumen.xyz, lumen.w), uGutMotion);`);
  };
  material.needsUpdate = true;
}

/** Viên cầu sần, một hình chung cho mọi hạt thức ăn. */
function lumpyGrain() {
  const geometry = new THREE.IcosahedronGeometry(1, 2);
  const { position } = geometry.attributes;
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    p.multiplyScalar(1 + 0.13 * Math.sin(p.x * 5 + 1) * Math.sin(p.y * 4.3) + 0.1 * Math.sin(p.z * 6.1 + p.x * 3));
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export class FoodJourneyView {
  /**
   * @param {object} scene
   * @param {THREE.Group} scene.root Nhóm chứa mô hình, toạ độ cm
   * @param {THREE.Mesh[]} scene.meshes Mọi mesh giải phẫu
   * @param {StomachLayersBuilder} scene.layers Các lớp thành ống và hình học đã cắt
   */
  constructor({ root, meshes, layers, camera, controls }, journeyVM) {
    Object.assign(this, { root, meshes, layers, camera, controls, journeyVM });
    this.isActive = false;
    this.path = null;
    this.opacity = new Map(); // mesh -> độ đậm hiện tại
    this.uniforms = {
      uGutMotion: { value: 0 },
      uFood: { value: new THREE.Vector4() },
      uBolus: { value: new THREE.Vector2(0, 1) },
      uChurn: { value: new THREE.Vector4() },
      uChurnRange: { value: new THREE.Vector4() }
    };
    controls.addEventListener('start', () => { this.glide = null; });
    journeyVM.subscribe('isFollowing', () => { this.lastFocus = null; });
  }

  /* ---------- Vào, ra ---------- */

  enter() {
    if (!this.path) this._build();
    this.isActive = true;
    this.uniforms.uGutMotion.value = 1;
    this.props.visible = true;
    this.shownStep = -1;
    this.lastFocus = null;
    this.swallow.enter();
    this.restLook = new Map(this.meshes.map(({ material }) => {
      const { opacity, transparent, depthWrite } = material;
      return [material, { opacity, transparent, depthWrite }];
    }));
    this.meshes.forEach((mesh) => this.opacity.set(mesh, mesh.visible ? 1 : 0));
    this.update(0);
  }

  exit() {
    if (!this.isActive) return;
    this.isActive = false;
    this.uniforms.uGutMotion.value = 0;
    this.props.visible = false;
    this.swallow.exit();
    // Trả lại độ đậm ban đầu, kể cả các lớp đang ẩn mà chế độ khác không tự cập nhật
    this.restLook.forEach((look, material) => Object.assign(material, look));
  }

  _build() {
    const outer = new Map(TUBE_ORGANS.map(id => [id, this.layers.organLayersMap.get(id)[0].userData.fullGeometry]));
    this.path = new FoodPath(outer);
    TUBE_ORGANS.forEach((organId) => {
      const cuts = this.layers.prepareCutaway(organId);
      const lumen = cutVertexAttribute(cuts[0], this.path.lumens.get(organId));
      if (organId === 'stomach') this.stomachLining = cuts[cuts.length - 1];
      this.layers.organLayersMap.get(organId).forEach((mesh, i) => {
        cuts[i].setAttribute('lumen', lumen);
        installPeristalsis(mesh.material, this.uniforms);
      });
    });

    this.stages = JOURNEY_STAGES.map(({ id }) => {
      const script = SCRIPT[id];
      const place = ([sectionId, f]) => {
        const [a, b] = this.path.section(sectionId).range;
        return lerp(a, b, f);
      };
      return { id, ...script, s0: place(script.from), s1: place(script.to) };
    });

    this.props = new THREE.Group();
    this.props.name = 'food_journey';
    this.root.add(this.props);
    this._buildGrains();
    this._buildStreams();
    this.swallow = new SwallowRig(this.meshes, this.path);
    this.centers = new Map();
  }

  _buildGrains() {
    const kinds = [];
    FOOD_NUTRIENTS.forEach(({ id, color, share }) => {
      for (let n = 0; n < Math.round(share * GRAINS); n++) kinds.push({ id, color: new THREE.Color(color) });
    });
    this.grains = kinds.map((kind, i) => {
      const angle = scatter(i, 1) * Math.PI * 2;
      return {
        ...kind,
        at: scatter(i, 2) - 0.5, // chỗ trong khối thức ăn, dọc lòng ống
        angle,
        out: Math.sqrt(scatter(i, 3)), // xa trục bao nhiêu
        size: 0.7 + 0.6 * scatter(i, 4),
        spin: new THREE.Euler(scatter(i, 5) * 6.3, scatter(i, 6) * 6.3, 0),
        // Chất xơ không được hấp thu. Khớp với các bước hấp thu: đường, đạm trước, mỡ sau và kéo dài tới hồi tràng
        gone: kind.id === 'fiber' ? Infinity : kind.id === 'fat' ? lerp(0.27, 0.92, scatter(i, 7)) : lerp(0.13, 0.36, scatter(i, 7))
      };
    });
    this.food = new THREE.InstancedMesh(lumpyGrain(), new THREE.MeshStandardMaterial({ roughness: 0.55 }), this.grains.length);
    this.food.frustumCulled = false;
    this.props.add(this.food);
  }

  _buildStreams() {
    const colors = new Map(JOURNEY_FLUIDS.map(({ id, color }) => [id, new THREE.Color(color)]));
    const nutrient = (id) => new THREE.Color(FOOD_NUTRIENTS.find(n => n.id === id).color);
    const sugarAndProtein = [nutrient('starch'), nutrient('protein')];
    this.streams = [...STREAMS, ...this._gastricStreams()].map(({ id, points, size = 0.2 }) => {
      const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
      return { id, size, curve, length: curve.getLength(), colors: colors.has(id) ? [colors.get(id)] : sugarAndProtein };
    });
    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshStandardMaterial({ roughness: 0.25 }), DROPS);
    this.drops.frustumCulled = false;
    this.props.add(this.drops);
  }

  /** Dịch vị rỉ từ các điểm trên niêm mạc còn lại sau khi cắt mở, vào phía giữa lòng dạ dày. */
  _gastricStreams() {
    const [a, b] = this.path.section('stomach').range;
    const { position, lumen } = this.stomachLining.attributes;
    const wall = new THREE.Vector3(), axis = new THREE.Vector3();
    const streams = [];
    for (let i = 0; streams.length < 12 && i < 2000; i++) {
      const v = Math.floor(scatter(i, 11) * position.count), f = (lumen.getW(v) - a) / (b - a);
      if (f < 0.15 || f > 0.75) continue;
      wall.fromBufferAttribute(position, v);
      axis.set(lumen.getX(v), lumen.getY(v), lumen.getZ(v));
      streams.push({ id: 'gastric', points: [0.03, 0.35, 0.7].map(t => wall.clone().lerp(axis, t).toArray()) });
    }
    return streams;
  }

  /* ---------- Mỗi khung hình ---------- */

  update(deltaSeconds) {
    if (!this.isActive) return;
    const { stageIndex, stepIndex } = this.journeyVM.state;
    const { step, pulse } = this.journeyVM;
    const u = clamp(this.journeyVM.stageProgress, 0, 1);
    const stage = this.stages[stageIndex];
    const s = lerp(stage.s0, stage.s1, along(stage.pace, u));
    const changed = this.shownStep !== stepIndex;
    this.shownStep = stepIndex;

    this._showOrgans(stage.id, step.organs || JOURNEY_STAGES[stageIndex].organs, changed && deltaSeconds === 0 ? Infinity : deltaSeconds);
    const bolus = this._bolusAt(stage, s, u);
    this.bolus = bolus;
    this._squeezeWalls(stage, bolus, u, pulse);
    this._placeFood(stage, stageIndex, bolus, u, pulse, Object.keys(step.changes || {}));
    this._runStreams(step, clamp(this.journeyVM.stepProgress, 0, 1), pulse);
    this.swallow.update(stage.id, u, pulse, bolus);
    this._moveCamera(stage, step, s, changed, deltaSeconds);
  }

  /** Tạng của bước đang xem hiện rõ, đã mở mặt cắt; các tạng khác mờ đi để không che thức ăn. */
  _showOrgans(stageId, organs, deltaSeconds) {
    const blend = 1 - Math.exp(-6 * deltaSeconds);
    this.meshes.forEach((mesh) => {
      const { organId, wallLayerIndex = 0, isLigament, isEpiploicAppendage } = mesh.userData;
      const isMain = organs.includes(organId);
      const isGland = stageId === 'duodenum' && ['gallbladder_tree', 'bile_duct', 'pancreas'].includes(organId);
      let target = GHOST;
      if (HIDDEN_ORGANS.has(organId) || isLigament || isEpiploicAppendage) target = 0;
      else if (organId === 'portal_system') target = isMain ? 0.45 : 0; // thành mạch trong để thấy dưỡng chất chảy bên trong
      else if (isMain || organId === 'oral_cavity') target = 1;
      else if (isGland) target = organId === 'pancreas' && !mesh.name.toLowerCase().includes('duct') ? 0.4 : 1;

      const before = this.opacity.get(mesh);
      const opacity = Math.abs(target - before) < 0.02 ? target : lerp(before, target, blend);
      this.opacity.set(mesh, opacity);
      // Các lớp trong chỉ hiện ở tạng đang mở; tạng mờ chỉ cần lớp ngoài
      mesh.visible = opacity > 0.01 && (wallLayerIndex === 0 || (target === 1 && opacity > 0.5));
      mesh.material.transparent = opacity < 1;
      mesh.material.opacity = opacity;
      mesh.material.depthWrite = opacity > 0.5;
    });
  }

  /** Khối thức ăn trên đường đi: vị trí, nửa chiều dài, và bán kính nếu còn là viên nguyên khối (0 nếu đã rời). */
  _bolusAt({ bolus, spread }, s, u) {
    if (!bolus) return { s, half: lerp(...spread, u) / 2, radius: 0 };
    const [[r0, h0], [r1, h1]] = bolus;
    const v = smoothstep(u, 0, 0.35);
    return { s, half: lerp(h0, h1, v), radius: lerp(r0, r1, v) };
  }

  _squeezeWalls(stage, { s, half, radius }, u, pulse) {
    const { squeeze = 0, bulge = 0.1, churn } = stage;
    this.uniforms.uBolus.value.set(radius, half);
    this.uniforms.uFood.value.set(s, half, bulge, squeeze);
    if (!churn) {
      this.uniforms.uChurn.value.setX(0);
      return;
    }
    const isTravelling = churn.kind === 'travel';
    this.uniforms.uChurn.value.set(churn.depth, 2 * Math.PI / churn.length, 2 * Math.PI * pulse / churn.period, isTravelling ? 0 : 1);
    if (isTravelling) {
      // Dạ dày: sóng bắt đầu từ giữa thân vị và sâu dần về phía môn vị
      const [a, b] = this.path.section('stomach').range;
      this.uniforms.uChurnRange.value.set(lerp(a, b, 0.35), (b - a) * 0.5, b - 0.8, 0.8);
    } else {
      this.uniforms.uChurnRange.value.set(s - half - 9, 6, s + half + 3, 6);
    }
  }

  /** Phần đường đã đi trong ruột non, 0..1: quyết định hạt nào đã được hấp thu. */
  _absorptionAt(s) {
    const { s0 } = this.stages.find(({ id }) => id === 'jejunum');
    const { s1 } = this.stages.find(({ id }) => id === 'ileum');
    return (s - s0) / (s1 - s0);
  }

  /** `changing`: các chất đang đổi dạng ở bước này, hiện rõ hơn các chất còn lại. */
  _placeFood(stage, stageIndex, { s, half, radius }, u, pulse, changing) {
    const size = lerp(...stage.grain, u), fill = stage.fill && lerp(...stage.fill, u);
    // Tâm hạt lùi vào trong một bán kính hạt để cả viên không lấn ra ngoài
    const skin = size * GRAIN_REACH, coreHalf = Math.max(0.1, half - (radius && skin)), coreRadius = Math.max(0, radius - skin);
    const stageId = stage.id;
    const isLiquid = stageIndex > 3;
    // Màu: miếng thức ăn nhiều màu -> lẫn dần thành vị trấp trong dạ dày -> nâu dần trong đại tràng
    const mixed = stageId === 'stomach' ? 0.55 * u : isLiquid ? 0.55 : 0;
    const stool = stageId === 'colon' ? smoothstep(u, 0.1, 0.75) : stageId === 'rectum' ? 1 : 0;
    const leaving = stageId === 'rectum' ? smoothstep(u, 0.88, 1) : 0; // ra khỏi ống hậu môn thì kết thúc
    const churnSpin = stageId === 'stomach' ? pulse * 1.1 : stageId === 'mouth' ? Math.sin(pulse * 2.6) * 0.8 : 0;
    const absorbed = this._absorptionAt(s);
    const center = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
    const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), scale = new THREE.Vector3(), color = new THREE.Color();

    this.grains.forEach((grain, i) => {
      const own = clamp(s + grain.at * 2 * coreHalf, 0, this.path.length);
      this.path.pointAt(own, center);
      this.path.frameAt(own, side, up);
      // Khối thuôn hai đầu; hạt đang được hấp thu thì dạt ra thành ruột rồi biến mất
      const vanish = clamp((absorbed - grain.gone) / 0.05, 0, 1);
      const taper = Math.sqrt(Math.max(radius ? 0 : 0.15, 1 - (2 * grain.at) ** 2));
      const reach = radius
        ? coreRadius * taper * grain.out
        : this.path.radiusAt(own) * lerp(fill * taper * grain.out, 1, vanish < 1 ? vanish : 0);
      const angle = grain.angle + churnSpin * (0.6 + 0.4 * grain.out);
      center.addScaledVector(side, Math.cos(angle) * reach).addScaledVector(up, Math.sin(angle) * reach);
      // Phân còn có nước và vi khuẩn nên khối phân đầy lại dù dưỡng chất đã hết
      const present = Math.max(1 - vanish, stool) * (1 - leaving);
      const isDimmed = changing.length > 0 && stool < 0.5 && !changing.includes(grain.id);
      turn.setFromEuler(grain.spin);
      matrix.compose(center, turn, scale.setScalar(Math.max(1e-4, size * grain.size * present * (isDimmed ? 0.8 : 1.1))));
      this.food.setMatrixAt(i, matrix);
      color.copy(grain.color).lerp(CHYME, changing.length > 0 && !isDimmed ? mixed * 0.4 : mixed).lerp(STOOL, stool);
      if (isDimmed) color.lerp(FADED, 0.65);
      this.food.setColorAt(i, color);
    });
    this.food.instanceMatrix.needsUpdate = true;
    this.food.instanceColor.needsUpdate = true;
  }

  /** Các dòng chảy của bước đang xem. Dòng vẫn chảy khi thức ăn đã dừng ở cuối bước. */
  _runStreams({ streams = [], streamsFrom = 0 }, progress, pulse) {
    const active = this.streams.filter(({ id }) => streams.includes(id));
    const strength = smoothstep(progress, streamsFrom, streamsFrom + 0.15);
    this.drops.visible = active.length > 0 && strength > 0;
    if (!this.drops.visible) return;
    const matrix = new THREE.Matrix4(), point = new THREE.Vector3();
    const room = Math.floor(DROPS / active.length);
    // Số giọt theo chiều dài đường chảy để giọt cách đều nhau, không dính thành sợi
    const drops = active.flatMap((stream) => {
      const count = Math.min(room, Math.ceil(stream.length * 2));
      return Array.from({ length: count }, (_, n) => ({ stream, at: n / count }));
    });
    for (let i = 0; i < DROPS; i++) {
      if (i >= drops.length) {
        matrix.makeScale(0, 0, 0);
      } else {
        const { stream, at } = drops[i];
        const f = (pulse * 2.4 / stream.length + at) % 1;
        stream.curve.getPointAt(f, point);
        const size = stream.size * strength * Math.min(1, f * 10, (1 - f) * 10);
        matrix.makeScale(size, size, size).setPosition(point);
        this.drops.setColorAt(i, stream.colors[i % stream.colors.length]);
      }
      this.drops.setMatrixAt(i, matrix);
    }
    this.drops.instanceMatrix.needsUpdate = true;
    if (this.drops.instanceColor) this.drops.instanceColor.needsUpdate = true;
  }

  /* ---------- Cho JourneyCallout: thứ gì đang thấy được, ở đâu (toạ độ mô hình) ---------- */

  /** 'solid' hiện rõ, 'glass' trong suốt một nửa để thấy bên trong, 'faded' chỉ còn bóng mờ. */
  lookOf(mesh) {
    const opacity = this.opacity.get(mesh);
    return opacity > 0.5 ? 'solid' : opacity > 0.3 ? 'glass' : 'faded';
  }

  visibleGrains() {
    const matrix = new THREE.Matrix4();
    return this.grains.flatMap(({ id }, index) => {
      this.food.getMatrixAt(index, matrix);
      const radius = matrix.getMaxScaleOnAxis();
      return radius < 0.03 ? [] : [{ index, nutrient: id, radius, point: this.grainPosition(index) }];
    });
  }

  grainPosition(index) {
    const matrix = new THREE.Matrix4();
    this.food.getMatrixAt(index, matrix);
    return new THREE.Vector3().setFromMatrixPosition(matrix);
  }

  /** Các điểm rải đều trên đường chảy, không phải từng giọt, để nhãn không nhấp nháy khi giọt trôi qua. */
  visibleStreamPoints() {
    if (!this.drops.visible) return [];
    const { streams = [] } = this.journeyVM.step;
    return this.streams.filter(({ id }) => streams.includes(id)).flatMap(({ id, curve, length, size, colors }) => (
      curve.getSpacedPoints(Math.ceil(length / 0.25)).map(point => ({ id, point, radius: size, color: `#${colors[0].getHexString()}` }))
    ));
  }

  /** Chỗ hỗng tràng chuyển sang hồi tràng trên đường đi. */
  get ileumStart() {
    return this.stages.find(({ id }) => id === 'ileum').s0;
  }

  /* ---------- Camera ---------- */

  _centerOf(organs) {
    const key = organs.join();
    if (!this.centers.has(key)) {
      const box = new THREE.Box3();
      this.meshes.filter(mesh => organs.includes(mesh.userData.organId)).forEach(mesh => box.expandByObject(mesh));
      this.centers.set(key, box.getCenter(new THREE.Vector3()));
    }
    return this.centers.get(key);
  }

  /**
   * Camera trượt theo thức ăn nhưng giữ nguyên góc người xem đã xoay. Sang bước mới thì chuyển sang
   * góc nhìn của bước đó; người xem kéo chuột thì dừng việc chuyển góc.
   */
  _moveCamera(stage, step, s, changed, deltaSeconds) {
    if (!this.journeyVM.state.isFollowing) {
      this.lastFocus = null;
      return;
    }
    const wanted = this.path.pointAt(s, new THREE.Vector3()).applyMatrix4(this.root.matrixWorld);
    const { yaw, pitch, distance, follow } = { follow: stage.follow, ...stage.view, ...stage.closeUps?.[step.id] };
    wanted.lerp(this._centerOf([JOURNEY_STAGES[step.stageIndex].organs[0]]), 1 - follow);

    if (changed || !this.lastFocus) {
      // Cột mô hình hẹp hơn bề ngang chuẩn thì lùi ra cho vừa
      const fit = clamp(1.15 / this.camera.aspect, 1, 1.7);
      this.glide = new THREE.Spherical(distance * fit, degToRad(90 - pitch), degToRad(yaw));
    }
    const jump = this.lastFocus === null;
    this.lastFocus = wanted;

    const offset = this.camera.position.clone().sub(this.controls.target);
    const blend = jump && deltaSeconds === 0 ? 1 : 1 - Math.exp(-3 * deltaSeconds);
    this.controls.target.lerp(wanted, blend);
    if (this.glide) {
      const now = new THREE.Spherical().setFromVector3(offset);
      const turn = THREE.MathUtils.euclideanModulo(this.glide.theta - now.theta + Math.PI, 2 * Math.PI) - Math.PI;
      now.set(lerp(now.radius, this.glide.radius, blend), lerp(now.phi, this.glide.phi, blend), now.theta + turn * blend);
      offset.setFromSpherical(now);
    }
    this.camera.position.copy(this.controls.target).add(offset);
  }

  /** Chặng cần nhảy tới khi người xem bấm vào một tạng; -1 nếu đang xem đúng tạng đó hoặc tạng không có chặng riêng. */
  stageOfOrgan(organId) {
    if (JOURNEY_STAGES[this.journeyVM.state.stageIndex].organs.includes(organId)) return -1;
    return JOURNEY_STAGES.findIndex(({ organs }) => organs.includes(organId));
  }
}
