/**
 * Nhãn hiện khi rê chuột hoặc chạm vào mô hình trong chế độ Hành trình thức ăn.
 * Nhãn nói thành phần đó đang làm gì ở bước đang xem; phần giải thích đầy đủ nằm ở `foodJourney.js`.
 * Nội dung lấy từ cùng nguồn với `foodJourney.js`.
 */

/** Tên của các thành phần giải phẫu. `id` do JourneyCallout.js suy ra từ mesh và vị trí trên đường đi. */
export const JOURNEY_PART_NAMES = {
  teeth: 'Răng',
  gingiva: 'Lợi',
  tongue: 'Lưỡi',
  mandible: 'Xương hàm dưới',
  maxilla: 'Xương hàm trên',
  palate: 'Khẩu cái mềm và lưỡi gà',
  parotid: 'Tuyến mang tai',
  submandibular: 'Tuyến dưới hàm',
  sublingual: 'Tuyến dưới lưỡi',
  nasopharynx: 'Tỵ hầu',
  oropharynx: 'Khẩu hầu',
  laryngopharynx: 'Thanh hầu',
  epiglottis: 'Nắp thanh môn',
  hyoid: 'Xương móng',
  esophagus: 'Thực quản',
  cardia: 'Tâm vị',
  stomach: 'Dạ dày',
  pylorus: 'Môn vị',
  duodenum: 'Tá tràng',
  jejunum: 'Hỗng tràng',
  ileum: 'Hồi tràng',
  ileocecal: 'Lỗ hồi tràng',
  colon: 'Đại tràng',
  appendix: 'Ruột thừa',
  rectum: 'Trực tràng',
  anal_canal: 'Ống hậu môn',
  liver: 'Gan',
  gallbladder: 'Túi mật',
  bile_duct: 'Đường mật',
  pancreas: 'Tụy',
  pancreatic_duct: 'Ống tụy',
  portal_vein: 'Tĩnh mạch cửa',
  mesenteric_vein: 'Tĩnh mạch mạc treo',
  portal_branch: 'Nhánh của hệ tĩnh mạch cửa'
};

const GLANDS = (label) => ({ parotid: label, submandibular: label, sublingual: label });
const PORTAL = (label) => ({ portal_vein: label, mesenteric_vein: label });

/**
 * Bước -> thành phần -> [đang làm gì, một câu giải thích].
 * Khoá có đuôi `:behind` hoặc `:ahead` dành cho đoạn ống phía sau hoặc phía trước thức ăn, được ưu tiên hơn khoá không đuôi.
 */
export const JOURNEY_PART_LABELS = {
  chew: {
    teeth: ['Cắt và nghiền thức ăn', 'Răng cửa cắt, răng hàm nghiền thành mảnh nhỏ.'],
    mandible: ['Nâng lên, hạ xuống', 'Cơ nhai kéo hàm dưới để răng hai hàm ép vào nhau.'],
    maxilla: ['Đứng yên làm chỗ tì', 'Chỉ hàm dưới cử động khi nhai.'],
    tongue: ['Đảo thức ăn về phía răng', 'Nhờ vậy thức ăn được nghiền đều.']
  },
  saliva: {
    ...GLANDS(['Tiết nước bọt', 'Nước bọt có chất nhầy và amylase, theo ống tuyến đổ vào miệng.']),
    tongue: ['Trộn thức ăn với nước bọt', 'Thức ăn dính lại thành viên mềm và trơn. Tuyến ở lưỡi tiết thêm lipase.'],
    teeth: ['Tiếp tục nghiền thức ăn', 'Mảnh nhỏ thì nước bọt thấm đều hơn.'],
    mandible: ['Nâng lên, hạ xuống', 'Nhai làm thức ăn trộn đều với nước bọt.']
  },
  push: {
    tongue: ['Đẩy viên thức ăn ra sau', 'Lưỡi áp lên khẩu cái, chỗ áp lan dần từ trước ra sau.'],
    maxilla: ['Làm mặt tì cho lưỡi', 'Lưỡi ép viên thức ăn vào khẩu cái cứng, là phần xương ở vòm miệng.'],
    palate: ['Sắp nâng lên', 'Khẩu cái mềm sẽ đóng đường lên mũi khi thức ăn chạm vào hầu.'],
    epiglottis: ['Còn dựng đứng, đường thở mở', 'Nắp chỉ gập xuống khi thức ăn tới hầu.'],
    oropharynx: ['Chờ đón viên thức ăn', 'Thức ăn chạm vào đây thì phản xạ nuốt bắt đầu.']
  },
  close_airway: {
    epiglottis: ['Gập xuống che lối vào thanh quản', 'Thức ăn trượt qua phía trên nắp nên không vào đường thở.'],
    tongue: ['Gốc lưỡi đẩy thức ăn xuống', 'Gốc lưỡi ép ra sau, về phía thành hầu.'],
    palate: ['Nâng lên đóng đường lên mũi', 'Nhờ vậy thức ăn không trào lên mũi.'],
    hyoid: ['Đi lên và ra trước', 'Xương móng kéo thanh quản lên, giúp nắp thanh môn gập lại.'],
    nasopharynx: ['Được khẩu cái mềm đóng lại', 'Không khí và thức ăn không qua chỗ này khi đang nuốt.'],
    oropharynx: ['Đón viên thức ăn', 'Thức ăn chạm vào hầu gây ra phản xạ nuốt.'],
    laryngopharynx: ['Nhận thức ăn từ khẩu hầu', 'Đoạn này nằm sau thanh quản và dẫn xuống thực quản.']
  },
  enter_esophagus: {
    oropharynx: ['Co lại đẩy thức ăn xuống', 'Các cơ khít hầu co lần lượt từ trên xuống.'],
    laryngopharynx: ['Co lại đẩy thức ăn xuống', 'Các cơ khít hầu co lần lượt từ trên xuống.'],
    esophagus: ['Mở ra đón thức ăn', 'Cơ thắt thực quản trên giãn ra cho thức ăn đi qua.'],
    epiglottis: ['Dựng lại khi thức ăn đã đi qua', 'Đường thở mở lại và ta thở tiếp.'],
    palate: ['Hạ xuống', 'Đường từ mũi xuống hầu mở lại.'],
    hyoid: ['Trở về vị trí cũ', 'Thanh quản hạ xuống theo.'],
    tongue: ['Trở về vị trí nghỉ', 'Phần còn lại của động tác nuốt là phản xạ.']
  },
  peristalsis: {
    'esophagus:behind': ['Cơ vòng co lại', 'Vòng co ngay phía sau đẩy viên thức ăn đi xuống.'],
    'esophagus:ahead': ['Giãn ra chờ thức ăn', 'Cơ dọc làm đoạn phía trước ngắn và rộng ra.'],
    esophagus: ['Ôm lấy viên thức ăn', 'Thành ống căng ra quanh viên thức ăn khi nó đi qua.'],
    cardia: ['Còn đóng', 'Cơ thắt thực quản dưới sẽ giãn ra khi thức ăn tới gần.']
  },
  cardia: {
    cardia: ['Mở ra trong chốc lát', 'Cơ thắt thực quản dưới giãn cho thức ăn qua, rồi co lại để acid không trào lên.'],
    esophagus: ['Đẩy thức ăn vào dạ dày', 'Sóng nhu động đi tới cuối thực quản.'],
    stomach: ['Đón thức ăn', 'Phần trên dạ dày giãn ra để chứa.'],
    pylorus: ['Gần như đóng', 'Thức ăn vào sẽ được giữ lại trong dạ dày.']
  },
  store: {
    stomach: ['Giãn ra để chứa thức ăn', 'Thức ăn chưa trộn đều với acid nên amylase nước bọt còn làm việc.'],
    pylorus: ['Gần như đóng', 'Thức ăn được giữ lại trong dạ dày.']
  },
  gastric_juice: {
    stomach: ['Niêm mạc tiết dịch vị', 'Lớp chất nhầy giàu bicarbonat bảo vệ thành dạ dày khỏi acid.'],
    pylorus: ['Gần như đóng', 'Thức ăn được giữ lại để trộn với dịch vị.']
  },
  mix: {
    stomach: ['Co bóp để nhào trộn', 'Khoảng 20 giây có một sóng chạy về phía môn vị, càng gần môn vị càng mạnh.'],
    pylorus: ['Gần như đóng', 'Phần lớn thức ăn dội ngược lại và được trộn tiếp.']
  },
  pylorus: {
    pylorus: ['Hé mở từng đợt', 'Mỗi sóng chỉ đẩy khoảng 3 ml vị trấp sang tá tràng.'],
    stomach: ['Co bóp đẩy vị trấp xuống', 'Sóng co mạnh dần về phía môn vị.'],
    duodenum: ['Nhận từng đợt vị trấp', 'Lượng nhỏ mỗi lần giúp tá tràng kịp trung hòa acid.']
  },
  neutralize: {
    duodenum: ['Tiết secretin vào máu', 'Hormon này báo cho tụy tiết dịch giàu bicarbonat.'],
    pancreas: ['Tiết dịch giàu bicarbonat', 'Dịch này làm vị trấp hết chua.'],
    pancreatic_duct: ['Dẫn dịch tụy xuống tá tràng', 'Ống tụy chính đổ vào nhú tá lớn.']
  },
  bile: {
    gallbladder: ['Co lại đẩy mật ra', 'Cholecystokinin từ tá tràng làm túi mật co.'],
    bile_duct: ['Dẫn mật xuống tá tràng', 'Mật đi theo ống túi mật và ống mật chủ xuống nhú tá lớn.'],
    liver: ['Tạo ra mật', 'Mật được trữ và cô đặc trong túi mật giữa các bữa ăn.'],
    duodenum: ['Tiết cholecystokinin', 'Hormon này làm túi mật co lại và tụy tiết enzym.'],
    pancreas: ['Tiết enzym', 'Cholecystokinin kích thích tụy.'],
    pancreatic_duct: ['Dẫn dịch tụy xuống tá tràng', 'Ống tụy chính đổ vào nhú tá lớn.']
  },
  pancreatic_enzymes: {
    pancreas: ['Tiết enzym cho cả ba chất', 'Enzym cắt đạm được tiết ở dạng chưa hoạt động để không làm hại tụy.'],
    pancreatic_duct: ['Dẫn enzym xuống tá tràng', 'Ống tụy chính đổ vào nhú tá lớn.'],
    duodenum: ['Hoạt hóa trypsin, trộn vị trấp', 'Enteropeptidase ở niêm mạc biến trypsinogen thành trypsin.']
  },
  brush_border: {
    jejunum: ['Co từng đoạn, cắt nốt dưỡng chất', 'Enzym ở bờ bàn chải của niêm mạc cắt ra đường đơn và acid amin.'],
    ileum: ['Chờ vị trấp từ hỗng tràng', 'Hồi tràng là đoạn sau của ruột non.']
  },
  absorb_sugar: {
    jejunum: ['Hấp thu đường và acid amin', 'Tế bào ruột đưa chúng vào mao mạch của nhung mao.'],
    ileum: ['Chờ vị trấp từ hỗng tràng', 'Hồi tràng là đoạn sau của ruột non.'],
    ...PORTAL(['Đưa dưỡng chất về gan', 'Máu từ ruột non đi theo hệ tĩnh mạch cửa.']),
    liver: ['Nhận và xử lý dưỡng chất', 'Gan xử lý trước khi đưa dưỡng chất đi khắp cơ thể.']
  },
  absorb_fat: {
    jejunum: ['Hấp thu mỡ', 'Tế bào ruột ghép lại thành triglycerid, bọc thành chylomicron rồi đưa vào bạch huyết.'],
    ileum: ['Sẽ hấp thu phần mỡ còn lại', 'Mỡ được hấp thu tiếp ở đây.'],
    ...PORTAL(['Không chở phần mỡ này', 'Chylomicron quá lớn nên đi đường bạch huyết, không vào tĩnh mạch cửa.'])
  },
  absorb_b12: {
    jejunum: ['Đã xong phần việc chính', 'Phần lớn đường và acid amin được hấp thu ở đây trước đó.'],
    ileum: ['Hấp thu vitamin B12 và muối mật', 'Việc này diễn ra ở đoạn cuối hồi tràng.'],
    ...PORTAL(['Đưa muối mật về gan', 'Muối mật được dùng lại nhiều lần.']),
    liver: ['Nhận lại muối mật', 'Gan dùng lại muối mật để tạo mật.']
  },
  ileocecal: {
    ileocecal: ['Mở từng lúc cho bã đi qua', 'Sau đó lỗ khép lại để bã không trào ngược.'],
    ileum: ['Co mạnh hơn để đẩy bã', 'Nhờ vậy lỗ hồi tràng mở ra.'],
    colon: ['Manh tràng nhận bã', 'Manh tràng là đoạn đầu của đại tràng.']
  },
  absorb_water: {
    colon: ['Co bóp và hút nước', 'Các bướu đại tràng co khoảng 30 phút một lần, bã đặc dần lại.']
  },
  ferment: {
    colon: ['Nơi vi khuẩn lên men chất xơ', 'Quá trình này sinh khí và tạo vitamin K, biotin.']
  },
  mass_movement: {
    colon: ['Co mạnh đẩy cả khối phân', 'Sóng lớn này xảy ra 3-4 lần mỗi ngày, thường quanh bữa ăn.'],
    rectum: ['Sắp nhận phân', 'Bình thường trực tràng gần như rỗng.']
  },
  reflex: {
    rectum: ['Căng ra và gây phản xạ', 'Trực tràng co lại, cơ thắt trong tự giãn.'],
    colon: ['Đại tràng sigma co lại', 'Đoạn cuối đại tràng đẩy phân xuống trực tràng.'],
    anal_canal: ['Cơ thắt trong tự giãn', 'Cơ thắt ngoài vẫn đóng theo ý muốn.']
  },
  defecate: {
    anal_canal: ['Cơ thắt ngoài giãn theo ý muốn', 'Phân đi qua ống hậu môn ra ngoài.'],
    rectum: ['Co lại đẩy phân ra', 'Hành trình kết thúc ở đây.']
  }
};

/** Dòng chảy: `id` khớp với `streams` của bước. Bước có nội dung riêng thì ghi ở `steps`. */
export const JOURNEY_STREAM_LABELS = {
  saliva: { label: ['Được tiết vào miệng', 'Chất nhầy làm ướt thức ăn, amylase bắt đầu cắt tinh bột.'] },
  air: {
    label: ['Đi từ mũi xuống thanh quản', 'Nắp thanh môn đang mở nên ta vẫn thở được.'],
    steps: { enter_esophagus: ['Lưu thông trở lại', 'Nắp thanh môn đã mở sau khi thức ăn qua hết.'] }
  },
  gastric: {
    label: ['Được tiết ra từ niêm mạc', 'Acid HCl làm môi trường rất chua, pepsin cắt đạm thành polypeptid.'],
    steps: { mix: ['Trộn đều với thức ăn', 'Pepsin tiếp tục cắt đạm trong lúc dạ dày co bóp.'] }
  },
  bile: { label: ['Chảy từ túi mật xuống tá tràng', 'Muối mật tách mỡ thành giọt rất nhỏ. Mật không phải là enzym.'] },
  pancreatic: {
    label: ['Đổ vào tá tràng qua nhú tá lớn', 'Có bicarbonat và enzym cho tinh bột, đạm, mỡ.'],
    steps: { neutralize: ['Đổ vào tá tràng để trung hòa acid', 'Bicarbonat trong dịch tụy làm vị trấp hết chua.'] }
  },
  absorbed: { name: 'Đường và acid amin', label: ['Theo máu về gan', 'Đi qua tĩnh mạch mạc treo tràng trên rồi tới tĩnh mạch cửa.'] },
  bile_return: { label: ['Được thu lại ở cuối hồi tràng', 'Theo tĩnh mạch cửa về gan để dùng lại.'] }
};

/** Khối thức ăn không còn tách theo từng chất: chặng -> nhãn, bước có nội dung riêng thì ghi ở `steps`. */
export const JOURNEY_WASTE_LABELS = {
  colon: {
    name: 'Bã thức ăn',
    label: ['Đặc dần thành phân', 'Gồm chất xơ, vi khuẩn, tế bào bong ra, muối vô cơ và nước.'],
    steps: { ferment: ['Chất xơ đang được lên men', 'Vi khuẩn biến một phần chất xơ thành khí.'] }
  },
  rectum: { name: 'Phân', label: ['Đi về phía ống hậu môn', 'Gồm bã không tiêu hóa được, vi khuẩn, tế bào niêm mạc bong ra, muối vô cơ và nước.'] }
};
