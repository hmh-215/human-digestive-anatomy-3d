import * as THREE from 'three';
import { HEATMAP_CATALOG } from '../../data/heatmapCatalog.js?v=20261224_v44';
import { transferFieldFromNearest, cutVertexAttribute } from './CutawayGeometry.js?v=20261224_v44';
import { labelComponents, nearestVertex, traceLumen } from './LumenAxis.js?v=20261224_v44';

/**
 * OrganRegions.js
 * Nguồn duy nhất quyết định một điểm trên bề mặt tạng thuộc phân vùng nào. Màu 3D, thẻ khi rê chuột
 * và chấm ghim đều đọc từ đây nên luôn khớp nhau.
 *
 * - Tạng gồm nhiều mesh rời (gan, phúc mạc, vùng miệng, mạch máu): mỗi mesh là một vùng (PART_RULES).
 * - Tạng liền khối: mỗi đỉnh mang hai giá trị (thuộc tính `regionField`):
 *     x: toạ độ dọc chuỗi vùng, phần nguyên là số thứ tự vùng trong `chain`
 *     y: vùng chồng (tâm vị, mỏm móc), > 0 là thuộc vùng `overlay`
 *   Shader nội suy hai giá trị này rồi mới chọn màu, nên ranh giới sắc nét và không phụ thuộc cỡ tam giác.
 *
 * Ranh giới đặt theo mốc trong "Giải Phẫu Người" (Bộ môn Giải phẫu, ĐH Y Hà Nội, NXB Y học 2006); số trang ghi
 * cạnh từng ranh giới. Chỗ nào sách không cho mốc đo được thì ghi rõ "sách không nêu".
 *
 * Toạ độ trong file là toạ độ cục bộ của mô hình Z-Anatomy: đơn vị cm, -X là bên phải cơ thể, +Y hướng lên, +Z ra trước.
 */

const MAX_SLOTS = 9;
const NO_OVERLAY = -1;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/**
 * Ghép các khoảng cách có dấu tới từng ranh giới (âm: vùng trước, dương: vùng sau) thành toạ độ chuỗi.
 * Hai ranh giới liền nhau phải cách nhau ít nhất BAND cm; tam giác nhỏ hơn BAND thì ranh giới là đường phẳng.
 */
const BAND = 1.6;
const chainCoordinate = (first, ...distances) => distances.reduce((sum, d) => sum + clamp01(d / BAND + 0.5), first + 0.5);

/* ---------- Đo dọc lòng ống ---------- */

/**
 * Mặt phẳng cắt vuông góc với ống. Trả về hàm `cutAt(s)`: khoảng cách có dấu của đỉnh v tới mặt phẳng
 * vuông góc với ống tại vị trí cách đầu ống s cm. Tham số xem traceLumen().
 */
function measureTube(geometry, end, radius, belongs) {
  const pos = geometry.attributes.position.array;
  const { axis, along, bins, step } = traceLumen(geometry, end, radius, belongs);

  return (s) => {
    const at = (b, k) => axis[Math.max(0, Math.min(bins - 1, b)) * 3 + k];
    const b = Math.round(s / step);
    const origin = new THREE.Vector3(at(b, 0), at(b, 1), at(b, 2));
    const normal = new THREE.Vector3(at(b + 2, 0) - at(b - 2, 0), at(b + 2, 1) - at(b - 2, 1), at(b + 2, 2) - at(b - 2, 2)).normalize();
    const p = new THREE.Vector3();
    return (v) => {
      const d = along[v] - s;
      // Mặt phẳng chỉ có nghĩa quanh chỗ cắt; xa hơn thì ống có thể đã uốn vòng lại
      return Math.abs(d) > radius * 1.5 ? d : p.fromArray(pos, v * 3).sub(origin).dot(normal);
    };
  };
}

/** Điền `regionField` cho mọi đỉnh. `at(x, y, z, v)` trả về [toạ độ chuỗi, vùng chồng]. */
function buildField(geometry, at) {
  const pos = geometry.attributes.position;
  const out = new Float32Array(pos.count * 2);
  for (let v = 0; v < pos.count; v++) {
    const [chain, overlay = -1] = at(pos.getX(v), pos.getY(v), pos.getZ(v), v);
    out[v * 2] = chain;
    out[v * 2 + 1] = overlay;
  }
  return out;
}

/* ---------- Tạng liền khối ---------- */

const STOMACH = {
  chain: ['pylorus', 'antrum', 'corpus', 'fundus'],
  overlay: 'cardia',
  build: (geometry) => buildField(geometry, (x, y, z) => {
    // Thân vị / phần môn vị: mặt phẳng qua khuyết góc bờ cong nhỏ, xuống bờ cong lớn (tr. 245)
    const pastAngularNotch = (x - 2.3) * 0.91 + (y - 114.3) * 0.42;
    // Ống môn vị: dài 2-3 cm, đo từ lỗ môn vị (tr. 245)
    const pastCanal = (x + 2.1) * 0.8 - (y - 113.2) * 0.1 + (z - 5.3) * 0.6 - 2.5;
    // Tâm vị: vùng quanh lỗ tâm vị (tr. 245); sách không nêu bán kính
    const cardia = 2.0 - Math.hypot(x - 1.1, y - 119.9, z - 1.7);
    // Đáy vị: phía trên mặt phẳng ngang qua lỗ tâm vị, y = 119.9 (tr. 245)
    return [chainCoordinate(0, pastAngularNotch > 0 ? 1 : pastCanal, pastAngularNotch, y - 119.9), cardia];
  })
};

const PANCREAS = {
  chain: ['head', 'neck', 'body', 'tail'],
  overlay: 'head', // mỏm móc nằm dưới và sau cổ tụy nhưng thuộc đầu tụy
  build: (geometry) => buildField(geometry, (x, y) => [
    // Cổ tụy dài 2 cm: bờ phải là rãnh động mạch vị tá tràng, bờ trái là khuyết chứa tĩnh mạch mạc treo
    // tràng trên và chỗ bắt đầu tĩnh mạch cửa (tr. 251). Thân / đuôi: sách không nêu mốc đo.
    chainCoordinate(0, x + 1.9, x - 0.1, x - 4.9),
    110.7 - y
  ])
};

const DUODENUM = {
  chain: ['d1', 'd2', 'd3', 'd4'],
  build: (geometry) => {
    // Bốn phần (tr. 248-249): cắt tại góc tá tràng trên, góc tá tràng dưới (chỗ ống đổi hướng nhiều nhất), và
    // ngay bên trái chỗ mạch mạc treo tràng trên bắt chéo trước phần ngang
    const cuts = [3.2, 9.7, 12.8].map(measureTube(geometry, [-2.1, 113.2, 5.0], 1.2));
    return buildField(geometry, (x, y, z, v) => [chainCoordinate(0, ...cuts.map(cut => cut(v)))]);
  }
};

const LARGE_INTESTINE = {
  chain: ['cecum', 'ascending', 'transverse', 'descending', 'sigmoid', 'rectum', 'anal_canal'],
  build: (geometry) => {
    const pos = geometry.attributes.position.array;
    const component = labelComponents(geometry.index.array, geometry.attributes.position.count);
    const pieceAt = (point) => component[nearestVertex(pos, point)];
    const ascending = pieceAt([-10.5, 101, 1.5]);
    const transverse = pieceAt([0.5, 108.7, 8]);
    const descending = pieceAt([11, 101, 0.6]);
    const rectum = pieceAt([-0.2, 82.7, -5.2]);
    // Đại tràng xuống thành đại tràng sigma ở eo trên, sau khi đã vòng qua trước cơ thắt lưng lớn (tr. 265)
    const pastPelvicInlet = measureTube(geometry, [8.4, 111.3, 2.1], 2.6, v => component[v] === descending)(18.7);
    // Ống hậu môn bắt đầu ở chỗ bóng trực tràng hẹp lại đột ngột (tr. 267)
    const pastAmpulla = measureTube(geometry, [0.8, 90.2, -2.8], 2.6, v => component[v] === rectum)(6.4);
    return buildField(geometry, (x, y, z, v) => {
      switch (component[v]) {
        case ascending: return [chainCoordinate(0, y - 96.5)]; // ngang lỗ hồi tràng (tr. 263)
        case transverse: return [chainCoordinate(2)];
        case descending: return [chainCoordinate(2, 109.5 - y, pastPelvicInlet(v))];
        case rectum: return [chainCoordinate(5, pastAmpulla(v))];
        default: return [chainCoordinate(0)]; // ruột thừa
      }
    });
  }
};

const ESOPHAGUS = {
  chain: ['cervical', 'thoracic', 'abdominal'],
  // Cổ / ngực: ngang khuyết trên ức, sách không nêu chiều dài đoạn cổ nên mức này là gần đúng.
  // Đoạn bụng: 2 cm tính từ lỗ tâm vị (tr. 230).
  build: (geometry) => buildField(geometry, (x, y) => [chainCoordinate(0, 142.0 - y, 121.9 - y)])
};

const GALLBLADDER = {
  chain: ['neck', 'corpus', 'fundus'],
  build: (geometry) => buildField(geometry, (x, y, z) => {
    const s = (x + 3.0) * -0.463 + (y - 115.7) * -0.669 + (z - 3.9) * 0.583; // dọc trục cổ -> đáy
    // Đáy là phần nhô khỏi bờ dưới gan, cổ là phần thu hẹp (tr. 257)
    return [chainCoordinate(0, s - 1.4, s - 4.8)];
  })
};

const BILE_DUCT = {
  chain: ['cystic_duct', 'bile_duct'],
  build: (geometry) => {
    const pastCysticDuct = measureTube(geometry, [-3.0, 115.7, 3.9], 0.4)(3.5); // ống túi mật dài 3-4 cm (tr. 258)
    return buildField(geometry, (x, y, z, v) => [chainCoordinate(0, pastCysticDuct(v))]);
  }
};

const SMALL_INTESTINE = {
  chain: ['jejunum', 'ileum'],
  build: (geometry) => {
    // Hỗng tràng là 2/5 đầu (tr. 248; thực tế không có ranh giới rõ) của ống dài 168 cm trong mô hình, tính từ góc tá hỗng tràng
    const pastJejunum = measureTube(geometry, [2.5, 108.6, 4.0], 1.3)(0.4 * 168);
    return buildField(geometry, (x, y, z, v) => [chainCoordinate(0, pastJejunum(v))]);
  }
};

/* ---------- Tạng gồm nhiều mesh rời ---------- */

const RIGHT_LIVER = /segment_(v|vi|vii|viii)$/;
const PART_RULES = {
  liver: [
    [/\(i\)/, 'seg_1'], [/\(ii\)/, 'seg_2'], [/\(iii\)/, 'seg_3'], [/\(iv\)/, 'seg_4'],
    [/\(v\)/, 'seg_5'], [/\(vi\)/, 'seg_6'], [/\(vii\)/, 'seg_7'], [/\(viii\)/, 'seg_8']
  ],
  peritoneum_omentum: [
    [/lesser/, 'lesser_omentum'], [/mesocolon/, 'mesocolon'], [/greater/, 'greater_omentum'], [/appendix/, 'meso_appendix']
  ],
  oral_cavity: [
    [/incisor|canine|premolar|molar/, 'teeth'], [/gingiva/, 'gingiva'], [/mandib|maxill|hyoid/, 'jaw'],
    [/palate|uvula/, 'palate'], [/tongue/, 'tongue'], [/gland/, 'salivary'],
    [/nasopharynx/, 'nasopharynx'], [/oropharynx/, 'oropharynx'], [/laryngopharynx|epiglottis/, 'laryngopharynx']
  ],
  portal_system: [
    [/hepatic_portal_vein/, 'portal_trunk'], [/right_portal_trunk/, 'portal_right'], [RIGHT_LIVER, 'portal_right'],
    [/left_portal_trunk|portal_vein_segment/, 'portal_left'], [/splenic|left_gastro-omental/, 'splenic_vein'],
    [/inferior_mesenteric/, 'inferior_mesenteric'], [/superior_mesenteric|colic|right_gastro-omental/, 'superior_mesenteric']
  ],
  hepatic_artery: [
    [/coeliac/, 'coeliac'], [/gastroduodenal/, 'gastroduodenal'], [/hepatic/, 'hepatic'], [/splenic/, 'splenic'],
    [/left_gastric/, 'left_gastric'], [/left_colic/, 'left_colic'], [/mesenteric|colic/, 'superior_mesenteric']
  ],
  hepatic_veins: [
    [/right_hepatic_vein/, 'right'], [/middle_hepatic_vein/, 'middle'], [/left_hepatic_vein/, 'left'], [/cava|hepatic_veins/, 'vena_cava']
  ]
};

const FIELD_ORGANS = {
  stomach: STOMACH,
  pancreas: PANCREAS,
  duodenum: DUODENUM,
  large_intestine: LARGE_INTESTINE,
  esophagus: ESOPHAGUS,
  small_intestine: SMALL_INTESTINE
};

/* ---------- Shader ---------- */

function regionUniforms() {
  return {
    uRegionMode: { value: 0 }, // 0: tắt, 1: cả mesh một vùng, 2: tra theo regionField
    uRegionColors: { value: Array.from({ length: MAX_SLOTS }, () => new THREE.Vector3(1, 1, 1)) },
    uRegionLast: { value: 0 },
    uRegionOverlay: { value: NO_OVERLAY }
  };
}

/** Gắn phần tô vùng vào shader của vật liệu, giữ nguyên hook sẵn có (mặt cắt vùng miệng, mạch máu). */
function installRegionShader(material) {
  if (material.userData.regionUniforms) return;
  const uniforms = material.userData.regionUniforms = regionUniforms();
  const previousHook = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `organ-regions|${previousKey}`;
  material.onBeforeCompile = (shader, renderer) => {
    previousHook.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `
      attribute vec2 regionField;
      varying vec2 vRegionField;
    ` + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRegionField = regionField;');
    shader.fragmentShader = `
      uniform int uRegionMode;
      uniform int uRegionLast;
      uniform int uRegionOverlay;
      uniform vec3 uRegionColors[${MAX_SLOTS}];
      varying vec2 vRegionField;
      vec3 regionColor() {
        if (uRegionMode == 1) return uRegionColors[0];
        // Mỗi vùng một màu đặc; chỉ làm mượt đúng một pixel tại ranh giới
        float border = floor(vRegionField.x + 0.5);
        float after = clamp((vRegionField.x - border) / max(fwidth(vRegionField.x), 1e-5) + 0.5, 0.0, 1.0);
        int next = clamp(int(border), 0, uRegionLast);
        int prev = clamp(int(border) - 1, 0, uRegionLast);
        vec3 color = mix(uRegionColors[prev], uRegionColors[next], after);
        if (uRegionOverlay >= 0) {
          color = mix(color, uRegionColors[uRegionOverlay], clamp(vRegionField.y / max(fwidth(vRegionField.y), 1e-5) + 0.5, 0.0, 1.0));
        }
        return color;
      }
    ` + shader.fragmentShader.replace('#include <dithering_fragment>', `
      #include <dithering_fragment>
      if (uRegionMode > 0) {
        // Màu lấy thẳng từ bảng màu của thẻ, chỉ đổ bóng nhẹ ở mép để còn thấy hình khối
        float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        gl_FragColor.rgb = regionColor() * mix(0.62, 1.0, smoothstep(0.0, 0.75, facing));
      }`);
  };
  material.needsUpdate = true;
}

/* ---------- Giao diện cho SceneView ---------- */

export class OrganRegions {
  constructor() {
    this.assignments = new Map(); // mesh -> { organId, slots, overlay, build }
  }

  /** Mesh này được chia vùng ra sao; null nếu không thuộc phân vùng nào (ống tụy, dây chằng). */
  _assignment(mesh) {
    if (!this.assignments.has(mesh)) this.assignments.set(mesh, this._classify(mesh));
    return this.assignments.get(mesh);
  }

  _classify(mesh) {
    const { organId, isLigament } = mesh.userData;
    const name = mesh.name.toLowerCase();
    if (isLigament || (organId === 'pancreas' && name.includes('duct'))) return null;
    if (PART_RULES[organId]) {
      const rule = PART_RULES[organId].find(([pattern]) => pattern.test(name));
      return rule ? { organId, slots: [rule[1]], overlay: NO_OVERLAY, build: null } : null;
    }
    const organ = organId === 'gallbladder_tree' ? (name.startsWith('gb_') ? GALLBLADDER : BILE_DUCT) : FIELD_ORGANS[organId];
    if (!organ) return null;
    const slots = [...organ.chain];
    let overlay = NO_OVERLAY;
    if (organ.overlay) {
      overlay = slots.indexOf(organ.overlay);
      if (overlay < 0) overlay = slots.push(organ.overlay) - 1;
    }
    return { organId, slots, last: organ.chain.length - 1, overlay, build: organ.build };
  }

  /** Bảo đảm hình học đang hiển thị có `regionField`; hình học đã cắt được nội suy từ bản nguyên vẹn. */
  _ensureField(mesh, build) {
    const geometry = mesh.geometry;
    if (geometry.attributes.regionField) return;
    const full = mesh.userData.fullGeometry || geometry;
    if (!full.attributes.regionField) {
      full.setAttribute('regionField', new THREE.BufferAttribute(this._fullField(mesh, full, build), 2));
    }
    if (geometry !== full) {
      geometry.setAttribute('regionField', cutVertexAttribute(geometry, full.attributes.regionField));
    }
  }

  _fullField(mesh, full, build) {
    if (!mesh.userData.isEpiploicAppendage) return build(full);
    // Bọng mỡ lấy vùng của đoạn đại tràng mà nó bám vào
    const colon = mesh.parent;
    this._ensureField(colon, build);
    const colonFull = colon.userData.fullGeometry;
    const chain = colonFull.attributes.regionField.array.filter((_, i) => i % 2 === 0);
    const nearest = transferFieldFromNearest(colonFull.attributes.position, chain, full.attributes.position);
    return buildField(full, (x, y, z, v) => [nearest[v]]);
  }

  /** Tô màu các vùng lên mesh. Trả về false nếu mesh không có phân vùng. */
  paint(mesh) {
    const assignment = this._assignment(mesh);
    if (!assignment) return false;
    if (assignment.build) this._ensureField(mesh, assignment.build);
    installRegionShader(mesh.material);
    const uniforms = mesh.material.userData.regionUniforms;
    uniforms.uRegionMode.value = assignment.build ? 2 : 1;
    uniforms.uRegionLast.value = assignment.last || 0;
    uniforms.uRegionOverlay.value = assignment.overlay;
    assignment.slots.forEach((key, i) => {
      const hex = parseInt(this.region(assignment.organId, key).color.slice(1), 16);
      uniforms.uRegionColors.value[i].set(hex >> 16 & 255, hex >> 8 & 255, hex & 255).divideScalar(255);
    });
    return true;
  }

  unpaint(mesh) {
    const uniforms = mesh.material.userData.regionUniforms;
    if (uniforms) uniforms.uRegionMode.value = 0;
  }

  region(organId, key) {
    return HEATMAP_CATALOG[organId].find(r => r.key === key);
  }

  _keyFromField({ slots, last, overlay }, chain, over) {
    if (overlay >= 0 && over > 0) return slots[overlay];
    return slots[Math.max(0, Math.min(last, Math.floor(chain)))];
  }

  /** Phân vùng tại điểm tia chiếu chạm vào (đúng phép nội suy mà shader dùng để chọn màu). */
  regionAtHit({ object: mesh, face, point }) {
    const assignment = this._assignment(mesh);
    if (!assignment) return null;
    if (!assignment.build) return this.region(assignment.organId, assignment.slots[0]);
    this._ensureField(mesh, assignment.build);
    const { position, regionField } = mesh.geometry.attributes;
    const corner = (i) => new THREE.Vector3().fromBufferAttribute(position, i);
    const local = mesh.worldToLocal(point.clone());
    const w = THREE.Triangle.getBarycoord(local, corner(face.a), corner(face.b), corner(face.c), new THREE.Vector3())
      || new THREE.Vector3(1, 0, 0);
    const lerp = (get) => get(face.a) * w.x + get(face.b) * w.y + get(face.c) * w.z;
    return this.region(assignment.organId, this._keyFromField(assignment, lerp(i => regionField.getX(i)), lerp(i => regionField.getY(i))));
  }

  /** Các đỉnh đang được vẽ của một vùng (lấy thưa bớt trên lưới dày), trong toạ độ thế giới. */
  _regionSurface(organId, key, meshes) {
    const samples = [];
    meshes.forEach(mesh => {
      const assignment = this._assignment(mesh);
      if (!mesh.visible || !assignment || assignment.organId !== organId || !assignment.slots.includes(key)) return;
      if (assignment.build) this._ensureField(mesh, assignment.build);
      mesh.updateWorldMatrix(true, false);
      const { index, attributes: { position, normal, regionField } } = mesh.geometry;
      const drawn = [...new Set(index ? index.array : Array(position.count).keys())];
      const stride = Math.ceil(drawn.length / 3000);
      for (let n = 0; n < drawn.length; n += stride) {
        const i = drawn[n];
        if (regionField && this._keyFromField(assignment, regionField.getX(i), regionField.getY(i)) !== key) continue;
        samples.push({
          point: new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld),
          normal: new THREE.Vector3().fromBufferAttribute(normal, i).transformDirection(mesh.matrixWorld)
        });
      }
    });
    return samples;
  }

  /**
   * Điểm đặt ghim cho một vùng: nằm trên bề mặt vùng, gần giữa vùng và không bị che. Nếu từ camera hiện tại
   * không thấy vùng đó, tìm góc nhìn gần nhất quanh `target` thấy được nó.
   * @param {(ray: THREE.Raycaster) => object|null} pick Điểm chạm đầu tiên đang hiển thị trên tia
   * @returns {{ point: THREE.Vector3, eye: THREE.Vector3|null }|null} `eye` khác null là vị trí camera cần xoay tới
   */
  findAnchor(organId, key, meshes, camera, target, pick) {
    const samples = this._regionSurface(organId, key, meshes);
    if (samples.length === 0) return null;
    const ray = new THREE.Raycaster();
    const seesRegion = (eye, point) => {
      ray.set(eye, point.clone().sub(eye).normalize());
      const hit = pick(ray);
      return Boolean(hit) && Math.abs(hit.distance - point.distanceTo(eye)) < 0.06 && this.regionAtHit(hit)?.key === key;
    };

    const visiblePoint = (eye, tries) => {
      const right = new THREE.Vector3().crossVectors(camera.up, eye.clone().sub(target)).setLength(0.03);
      const facing = ({ point, normal }) => normal.dot(eye.clone().sub(point).normalize());
      let onEdge = null;
      // Mặt ngoài trước; khi mở mặt cắt thì mặt trong của tạng cũng nhìn thấy được
      for (const side of [1, -1]) {
        const front = samples.filter(sample => side * facing(sample) > 0.35);
        const center = front.reduce((c, { point }) => c.add(point), new THREE.Vector3()).divideScalar(front.length || 1);
        front.sort((a, b) => a.point.distanceToSquared(center) - b.point.distanceToSquared(center));
        for (let t = 0; t < Math.min(tries, front.length); t++) {
          const { point } = front[Math.floor((t / tries) ** 2 * front.length)];
          if (!seesRegion(eye, point)) continue;
          // Ưu tiên điểm có cả hai bên cùng thuộc vùng, tránh ghim sát mép
          if (seesRegion(eye, point.clone().add(right)) && seesRegion(eye, point.clone().sub(right))) return point;
          onEdge = onEdge || point;
        }
      }
      return onEdge;
    };

    const here = camera.position.clone();
    const point = visiblePoint(here, 14);
    if (point) return { point, eye: null };

    const from = new THREE.Spherical().setFromVector3(here.clone().sub(target));
    const views = [];
    for (let turn = -3; turn <= 4; turn++) {
      for (const phi of [Math.PI * 0.5, Math.PI * 0.3, Math.PI * 0.7]) {
        views.push(new THREE.Vector3().setFromSpherical(new THREE.Spherical(from.radius, phi, from.theta + turn * Math.PI / 4)).add(target));
      }
    }
    views.sort((a, b) => a.distanceToSquared(here) - b.distanceToSquared(here));
    for (const eye of views) {
      const seen = visiblePoint(eye, 6);
      if (seen) return { point: seen, eye };
    }
    return { point: samples[0].point, eye: null };
  }
}
