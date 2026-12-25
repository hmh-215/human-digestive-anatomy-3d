/**
 * explodeLayouts.js
 * Nội dung của thanh bóc tách: mỗi hồ sơ cơ quan tách thành những mảnh nào, mảnh nào đứng cạnh mảnh nào và tên gọi.
 * Muốn đổi tên một nhãn hoặc đổi chỗ một mảnh thì sửa ở đây; cách tính khoảng cách nằm ở views/modules/ExplodeLayout.js.
 *
 * pieces: { id mảnh: [nhãn, mẫu tên mesh, nhãn ngắn cho màn hình hẹp (nếu cần)] }.
 * layout: cây sắp xếp { row }, { col } hoặc { auto } (hàng hay cột tùy khung hình), lá là id mảnh, nhìn từ phía trước (bên trái màn hình là bên phải cơ thể).
 * narrow: cây dùng cho màn hình hẹp, khi `layout` rộng quá khung.
 * Tạng rỗng (HOLLOW) tách các lớp thành dọc theo một trục, giữ đúng thứ tự trong ngoài suốt quãng đường.
 */

/** Lớp thành ống theo id trong organs.json (phần sau tiền tố của tạng). */
const LAYER_NAMES = [
  [/adventitia$/, 'Áo ngoài'],
  [/serosa/, 'Thanh mạc'],
  [/longitudinal$/, 'Cơ dọc'],
  [/circular$/, 'Cơ vòng'],
  [/oblique$/, 'Cơ chéo'],
  [/muscular/, 'Lớp cơ'],
  [/bile_submucosa$|lamina_propria$/, 'Lớp đệm'],
  [/submucosa$/, 'Dưới niêm mạc'],
  [/mucosa$/, 'Niêm mạc']
];

export const layerName = (wallLayerId) => LAYER_NAMES.find(([pattern]) => pattern.test(wallLayerId))?.[1] ?? '';

const FORWARD = 'Lớp trong tiến ra phía trước, lớp ngoài ở lại phía sau';
const SIDEWAYS = 'Từ trái sang phải: lớp ngoài cùng tới lớp trong cùng';

/**
 * axis: quãng đường giữa hai lớp liền nhau (cm, theo trục x trái cơ thể, y lên, z ra trước), đi từ lớp ngoài vào lớp trong.
 * turn: góc camera xoay sang bên trái cơ thể khi tách hết (rad), để nhìn chếch vào trục mà các lớp không che nhau.
 */
export const HOLLOW = {
  esophagus: { title: 'Tách lớp thực quản', hint: FORWARD, axis: [4.5, 0, 5.5], turn: 0 },
  stomach: { title: 'Tách lớp dạ dày', hint: FORWARD, axis: [-2.8, 1.2, 9.8], turn: 0.75 },
  duodenum: { title: 'Tách lớp tá tràng', hint: FORWARD, axis: [-5.2, 0.8, 8.5], turn: 0.5 },
  small_intestine: { title: 'Tách lớp ruột non', hint: FORWARD, axis: [0, 0, 14], turn: 0.9 },
  large_intestine: { title: 'Tách lớp đại tràng', hint: FORWARD, axis: [0, 0, 20], turn: 0.85 },
  gallbladder_tree: { title: 'Tách lớp túi mật và đường mật', hint: SIDEWAYS, axis: [6.8, 0, 0], turn: 0 },
  bile_duct: { title: 'Tách lớp ống mật', hint: SIDEWAYS, axis: [6.8, 0, 0], turn: 0 }
};

const UPPER_JAW = ['Hàm trên', /^(maxilla|upper_)/i];
const LOWER_JAW = ['Hàm dưới', /^(mandible|lower_)/i];
const PHARYNX = {
  nasopharynx: ['Tỵ hầu', /^nasopharynx/i],
  oropharynx: ['Khẩu hầu', /^oropharynx/i],
  laryngopharynx: ['Thanh hầu', /^laryngopharynx/i]
};
const PALATE = ['Khẩu cái mềm', /palate|uvula/i];
const TONGUE = ['Lưỡi', /^tongue/i];
/** Nửa trái bị bỏ khi mở mặt cắt dọc giữa, nên các mảnh đuôi _left không tham gia xếp hình lúc đó. */
const GLANDS = {
  parotid: ['Tuyến mang tai', /parotid.*r$/i, 'Mang tai'],
  submandibular: ['Tuyến dưới hàm', /^submandibular.*r$/i, 'Dưới hàm'],
  sublingual: ['Tuyến dưới lưỡi', /^sublingual.*r$/i, 'Dưới lưỡi'],
  parotid_left: ['Tuyến mang tai', /parotid.*l$/i, 'Mang tai'],
  submandibular_left: ['Tuyến dưới hàm', /^submandibular.*l$/i, 'Dưới hàm'],
  sublingual_left: ['Tuyến dưới lưỡi', /^sublingual.*l$/i, 'Dưới lưỡi']
};
const RIGHT_GLANDS = { col: ['parotid', 'submandibular', 'sublingual'] };
const LEFT_GLANDS = { col: ['parotid_left', 'submandibular_left', 'sublingual_left'] };

const VESSELS = {
  title: 'Tách ba hệ mạch của gan',
  hint: 'Mỗi hệ được giữ nguyên vẹn; hệ đang chọn ở lại đúng vị trí so với gan',
  context: 'liver', // gan mờ đứng cùng hệ đang chọn nên phải chừa chỗ
  byOrgan: { portal_system: 'Hệ tĩnh mạch cửa', hepatic_artery: 'Các động mạch', hepatic_veins: 'Tĩnh mạch gan, TMC dưới' }
};

export const SOLID = {
  liver: {
    title: 'Tách 8 phân thùy gan',
    hint: 'Các phân thùy xếp theo vị trí khi nhìn gan từ phía trước. DC: dây chằng',
    pieces: {
      VII: ['Phân thùy VII', /\(VII\)$/, 'VII'], VI: ['Phân thùy VI', /\(VI\)$/, 'VI'],
      VIII: ['Phân thùy VIII', /\(VIII\)$/, 'VIII'], V: ['Phân thùy V', /\(V\)$/, 'V'],
      I: ['Phân thùy I', /\(I\)$/, 'I'], IV: ['Phân thùy IV', /\(IV\)$/, 'IV'],
      II: ['Phân thùy II', /\(II\)$/, 'II'], III: ['Phân thùy III', /\(III\)$/, 'III'],
      right_triangular: ['DC tam giác phải', /^right_triangular/], left_triangular: ['DC tam giác trái', /^left_triangular/],
      coronary_superior: ['DC vành, lá trên', /^coronary_ligament_superior/], coronary_inferior: ['DC vành, lá dưới', /^coronary_ligament_inferior/],
      falciform: ['DC liềm', /^falciform/], round: ['DC tròn', /^round_ligament/], venosum: ['DC tĩnh mạch', /^ligamentum_venosum/]
    },
    layout: { col: [
      { row: ['right_triangular', 'coronary_superior', 'coronary_inferior', 'left_triangular'] },
      { row: [
        { col: ['VII', 'VI'] }, { col: ['VIII', 'V'] }, { col: ['I', 'IV'] }, { col: ['II', 'III'] },
        { col: ['falciform', 'round', 'venosum'] }
      ] }
    ] },
    narrow: { col: [
      { row: [{ col: ['VII', 'VI'] }, { col: ['VIII', 'V'] }, { col: ['I', 'IV'] }, { col: ['II', 'III'] }] },
      { row: ['coronary_superior', 'coronary_inferior'] },
      { row: ['round', 'falciform', 'venosum'] },
      { row: ['right_triangular', 'left_triangular'] }
    ] }
  },
  pancreas: {
    title: 'Tách tụy và ống tụy',
    hint: 'Ống tụy chính và ống tụy phụ vốn nằm trong nhu mô',
    pieces: {
      gland: ['Nhu mô tụy', /^Pancreas$/], main: ['Ống tụy chính', /^Pancreatic_duct$/], accessory: ['Ống tụy phụ', /^Accessory_pancreatic/]
    },
    layout: { auto: ['gland', 'main', 'accessory'] }
  },
  peritoneum_omentum: {
    title: 'Tách mạc nối và mạc treo',
    hint: 'Mạc nối lớn được để riêng vì nó phủ trước các quai ruột',
    pieces: {
      greater: ['Mạc nối lớn', /^Greater_omentum/], lesser: ['Mạc nối nhỏ', /^Lesser_omentum/],
      mesocolon: ['Mạc treo đại tràng ngang', /^Mesocolon/, 'Mạc treo ĐT ngang'], mesoappendix: ['Mạc treo ruột thừa', /^Meso-appendix/]
    },
    layout: { row: [{ col: ['lesser', 'mesocolon', 'mesoappendix'] }, 'greater'] }
  },
  oral_cavity: {
    title: 'Tách vùng miệng và hầu',
    hint: 'Răng và lợi đi cùng xương hàm; các tầng hầu xếp từ trên xuống',
    pieces: { upper: UPPER_JAW, lower: LOWER_JAW, tongue: TONGUE, palate: PALATE, ...PHARYNX, epiglottis: ['Nắp thanh môn', /^epiglottis/i], hyoid: ['Xương móng', /^hyoid/i], ...GLANDS },
    layout: { row: [
      RIGHT_GLANDS,
      { col: ['upper', 'tongue', 'lower'] },
      LEFT_GLANDS,
      { col: ['nasopharynx', 'palate', 'oropharynx', { row: ['epiglottis', 'hyoid'] }, 'laryngopharynx'] }
    ] },
    narrow: { col: [
      { row: [RIGHT_GLANDS, { col: ['upper', 'tongue', 'lower'] }, LEFT_GLANDS] },
      { row: ['nasopharynx', 'palate', 'oropharynx'] },
      { row: ['epiglottis', 'hyoid', 'laryngopharynx'] }
    ] }
  },
  pharynx: { title: 'Tách ba tầng hầu', hint: 'Theo thứ tự từ trên xuống, thanh hầu nối tiếp thực quản', pieces: PHARYNX, layout: { auto: ['nasopharynx', 'oropharynx', 'laryngopharynx'] } },
  tongue: { title: 'Tách lưỡi và khẩu cái mềm', hint: 'Khẩu cái mềm là phần sau của vòm miệng', pieces: { palate: PALATE, tongue: TONGUE }, layout: { auto: ['palate', 'tongue'] } },
  teeth_and_jaw: { title: 'Tách hai hàm', hint: 'Người lớn có 32 răng; mô hình có 28 răng, thiếu 4 răng khôn', pieces: { upper: UPPER_JAW, lower: LOWER_JAW }, layout: { auto: ['upper', 'lower'] } },
  salivary_glands: { title: 'Tách ba đôi tuyến nước bọt', hint: 'Bên trái màn hình là các tuyến bên phải cơ thể', pieces: GLANDS, layout: { row: [RIGHT_GLANDS, LEFT_GLANDS] } },
  portal_system: VESSELS,
  hepatic_artery: VESSELS,
  hepatic_veins: VESSELS
};

/** Bảng xếp toàn hệ thống: mỗi cơ quan là một dãy mảnh liền nhau, theo đường đi của thức ăn rồi tới gan mật tụy. */
export const SYSTEM = {
  title: 'Xếp hàng toàn hệ thống',
  hint: 'Các cơ quan rời nhau trước, sau đó từng cơ quan tách lớp từ ngoài vào trong',
  // forward: cm nhích về phía người xem khi đang đi, cơ quan nằm trước thì lớn hơn
  runs: [
    { id: 'oral_cavity', name: 'Miệng và hầu', pieces: [/^(maxilla|upper_|mandible|lower_|tongue)/i, /pharynx|palate|uvula|epiglottis|hyoid/i, /gland/i] },
    { id: 'esophagus', name: 'Thực quản' },
    { id: 'stomach', name: 'Dạ dày', forward: 18 },
    { id: 'duodenum', name: 'Tá tràng' },
    { id: 'liver', name: 'Gan', forward: 30 },
    { id: 'gallbladder_tree', name: 'Đường mật', forward: 12 },
    { id: 'pancreas', name: 'Tụy' },
    { id: 'small_intestine', name: 'Ruột non', forward: 26 },
    { id: 'large_intestine', name: 'Đại tràng', forward: 6 },
    { id: 'peritoneum_omentum', name: 'Phúc mạc', forward: 40 },
    { id: 'portal_system', name: 'TM cửa', pieces: [/./] },
    { id: 'hepatic_artery', name: 'Động mạch', pieces: [/./] },
    { id: 'hepatic_veins', name: 'TM gan', pieces: [/./] }
  ]
};
