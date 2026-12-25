/**
 * Bảng màu phân vùng, xếp từ nóng đến lạnh. Đây là nguồn màu duy nhất cho bề mặt 3D, chấm và đường dẫn
 * của nhãn, và thẻ trong cột thông tin.
 */
const THERMAL_STOPS = [
  '#ff477e', // Hồng san hô (nóng nhất)
  '#ff8533', // Cam đào
  '#ffd13b', // Vàng bơ
  '#7bed9f', // Xanh lục nhạt
  '#2fe091', // Xanh bạc hà
  '#38e1ff', // Xanh da trời
  '#54a0ff', // Xanh lam
  '#a55eea', // Tím oải hương
  '#ff78cb'  // Hồng phong lan (lạnh nhất)
];

/** Với mỗi số vùng, chọn các màu cách nhau xa nhất để hai vùng cạnh nhau không bị lẫn. */
const PALETTE_STOPS = {
  2: [0, 6],
  3: [0, 2, 6],
  4: [0, 2, 5, 7],
  5: [0, 2, 4, 6, 7],
  6: [0, 1, 2, 4, 6, 7],
  7: [0, 1, 2, 4, 5, 6, 7],
  8: [0, 1, 2, 3, 5, 6, 7, 8],
  9: [0, 1, 2, 3, 4, 5, 6, 7, 8]
};

function buildSectionList(organId, tag, definitions) {
  const stops = PALETTE_STOPS[definitions.length];
  return definitions.map((def, index) => ({
    ...def,
    organId,
    tag,
    color: THERMAL_STOPS[stops[index]]
  }));
}

export const HEATMAP_CATALOG = {
  stomach: buildSectionList('stomach', 'Phân vùng dạ dày', [
    {
      key: 'fundus',
      badge: 'Túi Hơi Dạ Dày',
      title: 'Đáy Vị (Fundus Gastricum)',
      subtitle: 'Phần nằm trên mặt phẳng ngang qua lỗ tâm vị, thường chứa túi hơi dạ dày quan sát rõ trên phim X-quang bụng đứng không chuẩn bị.'
    },
    {
      key: 'cardia',
      badge: 'Chống Trào Ngược',
      title: 'Tâm Vị & Ấn Tâm Vị (Pars Cardiaca & Incisura Cardiaca)',
      subtitle: 'Vùng quanh lỗ tâm vị, nơi thực quản đổ vào dạ dày; tuyến tâm vị tiết chất nhầy kiềm bảo vệ niêm mạc chống trào ngược dịch vị acid.'
    },
    {
      key: 'corpus',
      badge: 'Tiết Acid & Pepsin',
      title: 'Thân Vị (Corpus Gastricum)',
      subtitle: 'Từ đáy vị tới mặt phẳng qua khuyết góc bờ cong nhỏ; chứa tuyến vị với tế bào viền (tiết HCl và yếu tố nội giúp hấp thu B12) và tế bào chính (tiết pepsinogen tiêu đạm).'
    },
    {
      key: 'antrum',
      badge: 'Tiết Gastrin',
      title: 'Hang Môn Vị (Antrum Pyloricum)',
      subtitle: 'Phần phình trước môn vị, chứa tế bào G tiết hoóc-môn Gastrin kích thích bài tiết acid dịch vị; đây là vị trí phổ biến nhất của viêm loét dạ dày do H. pylori.'
    },
    {
      key: 'pylorus',
      badge: 'Cơ Thắt Môn Vị',
      title: 'Ống Môn Vị & Môn Vị (Canalis Pyloricus & Pylorus)',
      subtitle: 'Đoạn hẹp dài 2-3cm nối hang môn vị với tá tràng, có cơ thắt môn vị rất dày điều hòa từng đợt vị trấp xuống tá tràng.'
    }
  ]),

  pancreas: buildSectionList('pancreas', 'Phân vùng tuyến tụy', [
    {
      key: 'head',
      badge: 'Ngoại Tiết 99%',
      title: 'Đầu Tụy & Mỏm Móc (Caput & Processus Uncinatus)',
      subtitle: 'Nằm trong vòng cung tá tràng, mỏm móc nhô sang trái ở sau các mạch mạc treo tràng trên; nang tuyến ngoại tiết sản xuất enzym tiêu hóa (Amylase, Lipase, Trypsin) và kiềm NaHCO3.'
    },
    {
      key: 'neck',
      badge: 'Khuyết Tụy & TM Cửa',
      title: 'Cổ Tụy & Khuyết Tụy (Collum Pancreatis)',
      subtitle: 'Vùng hơi thắt dài khoảng 2cm giữa đầu và thân tụy; mặt trước bờ phải có rãnh động mạch vị tá tràng, mặt sau bờ trái có khuyết chứa tĩnh mạch mạc treo tràng trên và chỗ bắt đầu tĩnh mạch cửa.'
    },
    {
      key: 'body',
      badge: 'Băng Ngang L1-L2',
      title: 'Thân Tụy (Corpus Pancreatis)',
      subtitle: 'Chạy vắt ngang trước cột sống thắt lưng L1-L2, đè lên đám rối tạng giải thích cơ chế cơn đau xuyên lưng trong viêm tụy cấp.'
    },
    {
      key: 'tail',
      badge: 'Đảo Langerhans Nội Tiết',
      title: 'Đuôi Tụy (Cauda Pancreatis)',
      subtitle: 'Phần hẹp ở đầu trái, di động trong dây chằng lách thận và thường tới sát lách; tập trung mật độ cao nhất các Đảo tụy Langerhans (tế bào Beta tiết Insulin, tế bào Alpha tiết Glucagon).'
    }
  ]),

  duodenum: buildSectionList('duodenum', 'Phân vùng tá tràng', [
    {
      key: 'd1',
      badge: 'Hành Tá Tràng D1',
      title: 'Phần Trên & Hành Tá Tràng (Pars Superior & Ampulla)',
      subtitle: 'Từ môn vị chạy lên trên, sang phải và ra sau tới cổ túi mật, tận cùng ở góc tá tràng trên; nửa trái phình to là hành tá tràng, vị trí hay gặp loét tá tràng nhất.'
    },
    {
      key: 'd2',
      badge: 'Nhú Tá Lớn Vater',
      title: 'Phần Xuống & Nhú Tá Lớn (Pars Descendens & Papilla Duodeni Major)',
      subtitle: 'Chạy xuống bên phải đầu tụy, dọc các thân đốt sống L1-L3 tới góc tá tràng dưới; nhú tá lớn ở thành sau trong, chỗ nối 2/3 trên với 1/3 dưới, là nơi dịch mật và dịch tụy đổ vào.'
    },
    {
      key: 'd3',
      badge: 'Bắt Chéo ĐMC & SMA',
      title: 'Phần Ngang (Pars Horizontalis)',
      subtitle: 'Chạy sang trái dưới đầu tụy, bắt chéo trước tĩnh mạch chủ dưới, thân đốt sống L3 và động mạch chủ bụng; mặt trước bị các mạch mạc treo tràng trên bắt chéo.'
    },
    {
      key: 'd4',
      badge: 'Dây Chằng Treitz',
      title: 'Phần Lên & Góc Tá Hỗng Tràng (Pars Ascendens & Flexura Duodenojejunalis)',
      subtitle: 'Đoạn ngắn chạy lên dọc bờ trái động mạch chủ bụng tới góc tá hỗng tràng ngang bờ trên L2, cố định bởi dây chằng Treitz, mốc phân định xuất huyết tiêu hóa trên và dưới.'
    }
  ]),

  large_intestine: buildSectionList('large_intestine', 'Phân vùng đại tràng', [
    {
      key: 'cecum',
      badge: 'Điểm McBurney',
      title: 'Manh Tràng & Ruột Thừa (Caecum & Appendix Vermiformis)',
      subtitle: 'Phần nằm dưới mức lỗ hồi tràng, ở hố chậu phải; ruột thừa bám vào manh tràng, điểm đau ngoại khoa kinh điển McBurney trong viêm ruột thừa cấp.'
    },
    {
      key: 'ascending',
      badge: 'Mạc Dính Toldt P',
      title: 'Đại Tràng Lên & Góc Gan (Colon Ascendens & Flexura Coli Dextra)',
      subtitle: 'Chạy dọc rãnh đại tràng phải lên bờ dưới gan tạo Góc gan; cố định bởi mạc dính Toldt phải và hấp thu chủ yếu nước, điện giải.'
    },
    {
      key: 'transverse',
      badge: 'Mạc Treo Di Động',
      title: 'Đại Tràng Ngang & Góc Lách (Colon Transversum & Flexura Coli Sinistra)',
      subtitle: 'Đoạn dài nhất và di động nhất nhờ mạc treo đại tràng ngang; uốn cong hình chữ U từ góc gan sang góc lách.'
    },
    {
      key: 'descending',
      badge: 'Mạc Dính Toldt T',
      title: 'Đại Tràng Xuống (Colon Descendens)',
      subtitle: 'Chạy từ góc lách dọc mạn sườn trái xuống mào chậu, vòng trước cơ chậu và cơ thắt lưng lớn tới eo trên; cố định bởi mạc dính Toldt trái.'
    },
    {
      key: 'sigmoid',
      badge: 'Mạc Treo Sigma',
      title: 'Đại Tràng Sigma (Colon Sigmoideum)',
      subtitle: 'Quai ruột di động có mạc treo, từ eo trên tới trước đốt sống cùng S3 thì nối tiếp trực tràng; vị trí hay gặp túi thừa và xoắn đại tràng sigma.'
    },
    {
      key: 'rectum',
      badge: 'Bóng Trực Tràng',
      title: 'Trực Tràng (Rectum)',
      subtitle: 'Bắt đầu trước đốt sống cùng S3, dài khoảng 12cm, đi theo độ cong xương cùng; không có bướu và túi thừa mạc nối, phần dưới phình ra thành bóng trực tràng.'
    },
    {
      key: 'anal_canal',
      badge: 'Cơ Thắt Hậu Môn',
      title: 'Ống Hậu Môn (Canalis Analis)',
      subtitle: 'Dài khoảng 4cm, bắt đầu ở chỗ bóng trực tràng hẹp lại đột ngột và tận cùng ở hậu môn; có cơ thắt trong và cơ thắt ngoài bao quanh.'
    }
  ]),

  esophagus: buildSectionList('esophagus', 'Phân vùng thực quản', [
    {
      key: 'cervical',
      badge: 'Miệng Thực Quản C6',
      title: 'Đoạn Cổ Thực Quản (Pars Cervicalis Oesophagi)',
      subtitle: 'Khởi đầu từ bờ dưới sụn nhẫn C6 (chỗ hẹp trên cùng ~15cm từ cung răng), đi sau khí quản và trước cột sống cổ.'
    },
    {
      key: 'thoracic',
      badge: 'Chỗ Hẹp T4-T5',
      title: 'Đoạn Ngực Thực Quản (Pars Thoracica Oesophagi)',
      subtitle: 'Đi qua trung thất trên rồi trung thất sau, áp sát mặt sau tâm nhĩ trái và phế quản chính trái (hai chỗ hẹp ~22,5cm và 27,5cm từ cung răng).'
    },
    {
      key: 'abdominal',
      badge: 'Lỗ Cơ Hoành T10',
      title: 'Đoạn Bụng Thực Quản (Pars Abdominalis Oesophagi)',
      subtitle: 'Chui qua lỗ thực quản cơ hoành ngang mức T10, dài khoảng 2cm, đổ vào tâm vị ngang mức T11 tại góc His; cơ thắt thực quản dưới ngăn trào ngược.'
    }
  ]),

  gallbladder_tree: buildSectionList('gallbladder_tree', 'Phân vùng đường mật', [
    {
      key: 'fundus',
      badge: 'Điểm Đau Murphy',
      title: 'Đáy Túi Mật (Fundus Vesicae Biliaris)',
      subtitle: 'Đầu phình vượt quá bờ dưới gan, tiếp xúc thành bụng trước ở nơi bờ ngoài cơ thẳng bụng phải gặp bờ sườn, ứng với điểm Murphy.'
    },
    {
      key: 'corpus',
      badge: 'Cô Đặc Dịch Mật',
      title: 'Thân Túi Mật (Corpus Vesicae Biliaris)',
      subtitle: 'Áp sát vào hố túi mật ở mặt tạng gan; niêm mạc tổ ong cô đặc dịch mật khoảng 5 lần nhờ tái hấp thu nước và điện giải.'
    },
    {
      key: 'neck',
      badge: 'Túi Cùng Hartmann',
      title: 'Cổ Túi Mật & Túi Cùng Hartmann (Collum & Infundibulum)',
      subtitle: 'Phần thu hẹp, uốn cong ở đầu phải cửa gan rồi nối vào ống túi mật; phần phình Hartmann là nơi sỏi mật hay kẹt gây viêm túi mật cấp.'
    },
    {
      key: 'cystic_duct',
      badge: 'Tam Giác Calot',
      title: 'Ống Túi Mật (Ductus Cysticus)',
      subtitle: 'Dài 3-4cm, nối cổ túi mật với ống gan chung, niêm mạc có 5-12 nếp xoắn; cùng ống gan chung và bờ dưới gan tạo tam giác Calot, mốc tìm động mạch túi mật khi mổ cắt túi mật.'
    },
    {
      key: 'bile_duct',
      badge: 'Đổ Vào Nhú Tá Lớn',
      title: 'Ống Mật Chủ (Ductus Choledochus)',
      subtitle: 'Dài khoảng 7,5cm, do ống gan chung và ống túi mật hợp thành; đi sau phần trên tá tràng và đầu tụy, cùng ống tụy đổ vào nhú tá lớn.'
    }
  ]),

  small_intestine: buildSectionList('small_intestine', 'Phân vùng ruột non', [
    {
      key: 'jejunum',
      badge: '2/5 Trên Ruột Non',
      title: 'Hỗng Tràng (Jejunum)',
      subtitle: 'Chiếm 2/5 trên ruột non ở ô bụng trên trái; thành dày, mạch máu dồi dào, nếp vòng Kerckring và nhung mao dày đặc tối ưu hấp thu đường đạm.'
    },
    {
      key: 'ileum',
      badge: '3/5 Dưới Ruột Non',
      title: 'Hồi Tràng (Ileum)',
      subtitle: 'Chiếm 3/5 dưới ruột non ở ô bụng dưới phải đổ vào manh tràng tại nhú hồi tràng, còn gọi là van Bauhin; chứa mảng Peyer miễn dịch và tái hấp thu muối mật, vitamin B12.'
    }
  ]),

  liver: buildSectionList('liver', 'Phân thùy gan Couinaud', [
    {
      key: 'seg_1',
      badge: 'Phân Thùy I',
      title: 'Phân Thùy I — Thùy Đuôi, Phân Thùy Sau (Lobus Caudatus)',
      subtitle: 'Nằm ở mặt sau cạnh tĩnh mạch chủ dưới; nhận máu trực tiếp từ cả nhánh cửa phải và trái, dẫn lưu tĩnh mạch riêng đổ thẳng vào IVC (bảo tồn trong hội chứng Budd-Chiari).'
    },
    {
      key: 'seg_2',
      badge: 'Phân Thùy II',
      title: 'Phân Thùy II — Bên Trái Sau (Left Lateral Posterior)',
      subtitle: 'Phần sau trên của gan trái, bên trái dây chằng liềm, tiếp xúc vòm hoành trái.'
    },
    {
      key: 'seg_3',
      badge: 'Phân Thùy III',
      title: 'Phân Thùy III — Bên Trái Trước (Left Lateral Anterior)',
      subtitle: 'Phần trước dưới thùy gan trái nằm bên trái dây chằng liềm, tựa lên mặt trước dạ dày.'
    },
    {
      key: 'seg_4',
      badge: 'Phân Thùy IV',
      title: 'Phân Thùy IV — Giữa Trái (Left Medial)',
      subtitle: 'Giới hạn bởi dây chằng liềm bên trái và khe cửa chính, nơi có tĩnh mạch gan trung gian, ở bên phải; chia nhỏ thành IVa (trên) và IVb (dưới).'
    },
    {
      key: 'seg_5',
      badge: 'Phân Thùy V',
      title: 'Phân Thùy V — Giữa Phải Trước (Right Medial Anterior)',
      subtitle: 'Phần trước dưới gan phải nằm ngay cạnh hố túi mật và bờ dưới gan.'
    },
    {
      key: 'seg_6',
      badge: 'Phân Thùy VI',
      title: 'Phân Thùy VI — Bên Phải Trước (Right Lateral Anterior)',
      subtitle: 'Phần ngoài dưới gan phải tạo ấn thận rõ rệt khi áp sát thận phải.'
    },
    {
      key: 'seg_7',
      badge: 'Phân Thùy VII',
      title: 'Phân Thùy VII — Bên Phải Sau (Right Lateral Posterior)',
      subtitle: 'Nằm ở vòm sau trên gan phải sát vùng trần và tĩnh mạch gan phải, ít di động do dây chằng tam giác phải.'
    },
    {
      key: 'seg_8',
      badge: 'Phân Thùy VIII',
      title: 'Phân Thùy VIII — Giữa Phải Sau (Right Medial Posterior)',
      subtitle: 'Khối nhu mô lớn ở vòm hoành phải giữa khe cửa chính, nơi có tĩnh mạch gan trung gian, và tĩnh mạch gan phải.'
    }
  ]),

  peritoneum_omentum: buildSectionList('peritoneum_omentum', 'Phân vùng phúc mạc', [
    {
      key: 'lesser_omentum',
      badge: 'Cuống Gan & Lỗ Winslow',
      title: 'Mạc Nối Nhỏ (Omentum Minus / Lesser Omentum)',
      subtitle: 'Nếp phúc mạc căng từ cửa gan đến bờ cong nhỏ dạ dày và tá tràng; bờ tự do bên phải chứa cuống gan và giới hạn trước của lỗ mạc nối, còn gọi là lỗ Winslow.'
    },
    {
      key: 'mesocolon',
      badge: 'Chia 2 Tầng Ổ Bụng',
      title: 'Mạc Treo Đại Tràng Ngang (Mesocolon Transversum)',
      subtitle: 'Bản phúc mạc treo đại tràng ngang vào thành bụng sau, phân chia ổ phúc mạc thành tầng trên mạc treo và tầng dưới mạc treo.'
    },
    {
      key: 'greater_omentum',
      badge: 'Người Cảnh Sát Ổ Bụng',
      title: 'Mạc Nối Lớn (Omentum Majus / Greater Omentum)',
      subtitle: 'Tạp dề 4 lá phúc mạc rủ xuống từ bờ cong lớn dạ dày phủ trước các quai ruột non, có khả năng di chuyển khu trú ổ viêm nhiễm ổ bụng.'
    },
    {
      key: 'meso_appendix',
      badge: 'ĐM Ruột Thừa',
      title: 'Mạc Treo Ruột Thừa & Hố Chậu Phải (Meso-appendix)',
      subtitle: 'Nếp phúc mạc tam giác chứa động mạch ruột thừa (nhánh ĐM hồi đại tràng) — mốc kẹp thắt mạch then chốt khi cắt ruột thừa.'
    }
  ]),

  oral_cavity: buildSectionList('oral_cavity', 'Miệng và hầu', [
    {
      key: 'gingiva',
      badge: 'Bám Quanh Cổ Răng',
      title: 'Lợi (Gingiva)',
      subtitle: 'Niêm mạc dày bám chắc vào mỏm huyệt răng và ôm quanh cổ răng; viêm lợi do mảng bám là giai đoạn đầu của bệnh nha chu.'
    },
    {
      key: 'tongue',
      badge: 'Nhai, Nuốt, Vị Giác',
      title: 'Lưỡi (Lingua)',
      subtitle: 'Khối cơ vân phủ niêm mạc có các nhú vị giác; đảo trộn thức ăn, đẩy viên thức ăn ra sau để khởi động động tác nuốt.'
    },
    {
      key: 'teeth',
      badge: 'Tiêu Hóa Cơ Học',
      title: 'Răng (Dentes)',
      subtitle: 'Răng cửa cắn, răng nanh xé, răng tiền cối và răng cối nghiền; nhai làm tăng diện tích tiếp xúc của thức ăn với enzym.'
    },
    {
      key: 'salivary',
      badge: 'Amylase Nước Bọt',
      title: 'Tuyến Nước Bọt Lớn (Glandulae Salivariae Majores)',
      subtitle: 'Gồm tuyến mang tai, tuyến dưới hàm và tuyến dưới lưỡi; nước bọt làm ẩm thức ăn và bắt đầu tiêu hóa tinh bột.'
    },
    {
      key: 'laryngopharynx',
      badge: 'Che Đường Thở Khi Nuốt',
      title: 'Thanh Hầu & Thượng Thiệt (Pars Laryngea Pharyngis & Epiglottis)',
      subtitle: 'Từ bờ trên thượng thiệt tới ngang C6 rồi nối tiếp thực quản; khi nuốt, thượng thiệt đậy lối vào thanh quản để tránh sặc.'
    },
    {
      key: 'nasopharynx',
      badge: 'Đường Thở',
      title: 'Tỵ Hầu (Pars Nasalis Pharyngis)',
      subtitle: 'Nằm sau hốc mũi, phía trên khẩu cái mềm; chỉ dẫn khí, có lỗ vòi tai và hạnh nhân hầu.'
    },
    {
      key: 'oropharynx',
      badge: 'Ngã Tư Hô Hấp Tiêu Hóa',
      title: 'Khẩu Hầu (Pars Oralis Pharyngis)',
      subtitle: 'Từ khẩu cái mềm tới bờ trên thượng thiệt, thông với ổ miệng qua eo họng; thức ăn và không khí cùng đi qua đây.'
    },
    {
      key: 'jaw',
      badge: 'Khung Xương Nâng Đỡ',
      title: 'Xương Hàm & Xương Móng (Maxilla, Mandibula & Os Hyoideum)',
      subtitle: 'Xương hàm trên và hàm dưới mang răng, là chỗ bám của cơ nhai; xương móng là chỗ bám của các cơ sàn miệng, được kéo lên khi nuốt.'
    },
    {
      key: 'palate',
      badge: 'Đóng Đường Mũi Khi Nuốt',
      title: 'Khẩu Cái Mềm & Lưỡi Gà (Palatum Molle & Uvula)',
      subtitle: 'Phần sau của vòm miệng, nâng lên khi nuốt để ngăn thức ăn trào lên hầu mũi.'
    }
  ]),

  portal_system: buildSectionList('portal_system', 'Phân vùng hệ cửa', [
    {
      key: 'portal_trunk',
      badge: 'Hợp Thành Sau Cổ Tụy',
      title: 'Thân Tĩnh Mạch Cửa (Vena Portae Hepatis)',
      subtitle: 'Do tĩnh mạch mạc treo tràng trên và tĩnh mạch lách hợp lại ở sau cổ tụy, chạy lên trong mạc nối nhỏ rồi chia hai nhánh ở cửa gan; đưa máu từ ống tiêu hóa về gan.'
    },
    {
      key: 'portal_right',
      badge: 'Phân Thùy V-VIII',
      title: 'Nhánh Phải Tĩnh Mạch Cửa (Ramus Dexter)',
      subtitle: 'Chia nhánh trước cho phân thùy V, VIII và nhánh sau cho phân thùy VI, VII.'
    },
    {
      key: 'portal_left',
      badge: 'Phân Thùy I-IV',
      title: 'Nhánh Trái Tĩnh Mạch Cửa (Ramus Sinister)',
      subtitle: 'Phần ngang cho nhánh vào thùy đuôi, phần rốn cho nhánh vào phân thùy II, III và IV.'
    },
    {
      key: 'superior_mesenteric',
      badge: 'Ruột Non & Đại Tràng Phải',
      title: 'Tĩnh Mạch Mạc Treo Tràng Trên & Các Nhánh (Vena Mesenterica Superior)',
      subtitle: 'Nhận máu từ ruột non, manh tràng, đại tràng lên và đại tràng ngang; nhận thêm tĩnh mạch vị mạc nối phải.'
    },
    {
      key: 'splenic_vein',
      badge: 'Lách, Tụy & Bờ Cong Lớn',
      title: 'Tĩnh Mạch Lách & Các Nhánh (Vena Splenica)',
      subtitle: 'Chạy sau thân và đuôi tụy, nhận máu từ lách, tụy và tĩnh mạch vị mạc nối trái; huyết khối ở đây gây giãn tĩnh mạch phình vị đơn độc.'
    },
    {
      key: 'inferior_mesenteric',
      badge: 'Đại Tràng Trái',
      title: 'Tĩnh Mạch Mạc Treo Tràng Dưới (Vena Mesenterica Inferior)',
      subtitle: 'Nhận máu từ đại tràng xuống, đại tràng sigma và phần trên trực tràng; thường đổ vào tĩnh mạch lách.'
    }
  ]),

  hepatic_artery: buildSectionList('hepatic_artery', 'Phân vùng động mạch', [
    {
      key: 'coeliac',
      badge: 'Ba Nhánh Tận',
      title: 'Động Mạch Thân Tạng (Truncus Coeliacus)',
      subtitle: 'Nhánh dài khoảng 1,25cm từ mặt trước động mạch chủ bụng, chia thành động mạch vị trái, động mạch lách và động mạch gan chung.'
    },
    {
      key: 'hepatic',
      badge: 'Cấp Máu Cho Gan',
      title: 'Động Mạch Gan & Các Nhánh (Arteria Hepatica)',
      subtitle: 'Động mạch gan chung thành động mạch gan riêng sau khi cho động mạch vị tá tràng và động mạch vị phải, rồi chia nhánh phải và trái vào các phân thùy.'
    },
    {
      key: 'left_gastric',
      badge: 'Bờ Cong Nhỏ',
      title: 'Động Mạch Vị Trái (Arteria Gastrica Sinistra)',
      subtitle: 'Nhánh nhỏ nhất của thân tạng, chạy dọc bờ cong nhỏ và cho nhánh lên đoạn bụng thực quản.'
    },
    {
      key: 'superior_mesenteric',
      badge: 'Ngang Đĩa Đệm T12-L1',
      title: 'Động Mạch Mạc Treo Tràng Trên & Các Nhánh (Arteria Mesenterica Superior)',
      subtitle: 'Cấp máu từ phần dưới tá tràng tới hai phần ba phải đại tràng ngang, qua các nhánh ruột non, hồi đại tràng, đại tràng phải và đại tràng giữa.'
    },
    {
      key: 'gastroduodenal',
      badge: 'Chảy Máu Loét Tá Tràng',
      title: 'Động Mạch Vị Tá Tràng (Arteria Gastroduodenalis)',
      subtitle: 'Chạy sau hành tá tràng; ổ loét mặt sau hành tá tràng có thể ăn thủng động mạch này gây chảy máu nặng.'
    },
    {
      key: 'splenic',
      badge: 'Bờ Trên Tụy',
      title: 'Động Mạch Lách & Các Nhánh (Arteria Splenica)',
      subtitle: 'Đường đi ngoằn ngoèo dọc bờ trên tụy tới rốn lách, cho nhánh vào thân và đuôi tụy cùng các động mạch vị ngắn.'
    },
    {
      key: 'left_colic',
      badge: 'Đại Tràng Xuống',
      title: 'Động Mạch Đại Tràng Trái (Arteria Colica Sinistra)',
      subtitle: 'Nhánh của động mạch mạc treo tràng dưới, cấp máu cho đại tràng xuống và nối với động mạch đại tràng giữa gần góc lách.'
    }
  ]),

  hepatic_veins: buildSectionList('hepatic_veins', 'Phân vùng tĩnh mạch gan', [
    {
      key: 'right',
      badge: 'Khe Phải',
      title: 'Tĩnh Mạch Gan Phải (Vena Hepatica Dextra)',
      subtitle: 'Nằm trong khe phải, ngăn tiểu phần giữa-phải (phân thùy V, VIII) với tiểu phần bên-phải (phân thùy VI, VII).'
    },
    {
      key: 'middle',
      badge: 'Khe Cửa Chính',
      title: 'Tĩnh Mạch Gan Trung Gian (Vena Hepatica Media)',
      subtitle: 'Còn gọi là tĩnh mạch gan giữa; nằm trong khe cửa chính, mặt phẳng qua hố túi mật và rãnh tĩnh mạch chủ dưới, ngăn gan phải với gan trái.'
    },
    {
      key: 'left',
      badge: 'Khe Trái',
      title: 'Tĩnh Mạch Gan Trái (Vena Hepatica Sinistra)',
      subtitle: 'Dẫn lưu chủ yếu phân thùy II và III, thường hợp với tĩnh mạch gan trung gian trước khi đổ vào tĩnh mạch chủ dưới.'
    },
    {
      key: 'vena_cava',
      badge: 'Đưa Máu Về Tim',
      title: 'Tĩnh Mạch Chủ Dưới (Vena Cava Inferior)',
      subtitle: 'Đi trong rãnh ở mặt sau gan, nhận ba tĩnh mạch gan ngay dưới cơ hoành rồi đổ vào tâm nhĩ phải.'
    }
  ])
};

export function getOrganHeatmapRegions(organId) {
  return HEATMAP_CATALOG[organId] || null;
}
