/**
 * Nội dung chế độ Hành trình thức ăn: 9 chặng, mỗi chặng gồm vài bước.
 * Số liệu giải phẫu theo "Giải Phẫu Người", ĐH Y Hà Nội, NXB Y học 2006 (số trang in trên sách, ghi trong `page`).
 * Sinh lý, chuyển hóa và thời gian theo "Sinh lý học", ĐH Y Hà Nội, NXB Y học 2025, bài 11 (trang 228-264);
 * chỗ sách không nêu thì theo OpenStax Anatomy and Physiology, chương 23, mục 23.3 tới 23.7.
 *
 * Mỗi bước:
 * - seconds: thời lượng đoạn hoạt hình ở tốc độ 1x, không phải thời gian thật
 * - summary: một câu, hiện dưới mô hình trên điện thoại; phenomenon: hiện tượng, hiện trong panel
 * - changes: chất nào đổi dạng ở bước này. `form` là dạng sau bước đó, `how` là enzym hoặc cách chuyển hóa.
 *   `isAbsorbed`: từ bước này chất đó rời lòng ruột. Chất không có trong `changes` giữ dạng của bước trước.
 * - absorption: chất gì được hấp thu, đi đường nào
 * - streams: dịch hoặc dưỡng chất chảy trên mô hình, khớp với STREAMS trong FoodJourneyView.js
 * - parts: bộ phận tô màu riêng cần có trong chú giải, khớp với JOURNEY_PARTS
 * - streamsFrom: dòng chảy chỉ bắt đầu từ tỉ lệ này của bước
 * - organs: tạng hiện rõ, nếu khác với cả chặng
 */
export const JOURNEY_STAGES = [
  {
    id: 'mouth',
    name: 'Miệng',
    organs: ['oral_cavity'],
    realTime: 'Tùy thời gian nhai',
    steps: [
      {
        id: 'chew', name: 'Cắn và nhai', seconds: 4.4,
        summary: 'Hàm dưới nâng hạ, răng cắt và nghiền thức ăn thành mảnh nhỏ.',
        phenomenon: 'Hàm dưới nâng hạ để răng cắt và nghiền thức ăn. Lưỡi đảo thức ăn về phía răng. Mảnh càng nhỏ thì bề mặt tiếp xúc với enzym ở các bước sau càng lớn.',
        note: 'Đây là tiêu hóa cơ học. Thức ăn nhỏ đi nhưng chưa chất nào đổi cấu tạo hóa học.'
      },
      {
        id: 'saliva', name: 'Trộn với nước bọt', seconds: 4.4, streams: ['saliva'],
        summary: 'Nước bọt làm ướt thức ăn, amylase bắt đầu cắt tinh bột.',
        phenomenon: 'Ba đôi tuyến nước bọt lớn đổ nước bọt vào miệng. Chất nhầy làm thức ăn dính lại thành một viên mềm và trơn, dễ nuốt.',
        changes: {
          starch: { form: 'Một phần nhỏ thành maltose và dextrin', how: 'Amylase nước bọt cắt chuỗi tinh bột' }
        },
        note: 'Tuyến ở lưỡi tiết thêm lipase, nhưng enzym này xuống dạ dày mới hoạt động.'
      },
      {
        id: 'push', name: 'Lưỡi đẩy viên thức ăn', seconds: 3.6, streams: ['air'], parts: ['epiglottis'],
        summary: 'Lưỡi ép viên thức ăn lên khẩu cái rồi đẩy ra sau.',
        phenomenon: 'Đầu lưỡi áp lên khẩu cái cứng. Chỗ áp lan dần ra sau, ép viên thức ăn giữa lưỡi và khẩu cái rồi đẩy nó vào phần miệng của hầu. Đây là thì duy nhất của động tác nuốt mà ta điều khiển được theo ý muốn.',
        note: 'Lúc này nắp thanh môn còn dựng đứng và đường thở còn mở. Các chấm xanh xám trên mô hình là không khí.'
      }
    ]
  },
  {
    id: 'pharynx',
    name: 'Hầu',
    organs: ['oral_cavity'],
    realTime: 'Khoảng 1-2 giây',
    steps: [
      {
        id: 'close_airway', name: 'Đóng nắp thanh môn', seconds: 4, parts: ['epiglottis'],
        summary: 'Thức ăn chạm vào hầu làm nắp thanh môn gập xuống che đường thở.',
        phenomenon: 'Viên thức ăn chạm vào hầu thì phản xạ nuốt bắt đầu. Khẩu cái mềm và lưỡi gà nâng lên để đóng đường lên mũi. Xương móng và thanh quản đi lên và ra trước, nắp thanh môn gập ra sau che lối vào thanh quản. Gốc lưỡi tiếp tục đẩy, viên thức ăn trượt qua phía trên nắp đã đóng.',
        note: 'Ta ngừng thở trong chốc lát ở bước này. Giáo trình giải phẫu gọi nắp thanh môn là thượng thiệt.'
      },
      {
        id: 'enter_esophagus', name: 'Vào thực quản', seconds: 4, streams: ['air'], streamsFrom: 0.8, parts: ['epiglottis'], organs: ['oral_cavity', 'esophagus'],
        summary: 'Thức ăn vào thực quản rồi nắp thanh môn mới mở lại.',
        phenomenon: 'Các cơ khít hầu co lần lượt từ trên xuống để đẩy viên thức ăn. Cơ thắt thực quản trên giãn ra cho thức ăn đi qua. Khi thức ăn đã nằm trong thực quản, thanh quản hạ xuống, nắp thanh môn dựng lại và ta thở tiếp.'
      }
    ]
  },
  {
    id: 'esophagus',
    name: 'Thực quản',
    organs: ['esophagus'],
    realTime: 'Khoảng 8-10 giây, ăn ở tư thế đứng khoảng 5-8 giây',
    page: '229-230',
    steps: [
      {
        id: 'peristalsis', name: 'Sóng nhu động', seconds: 6.4,
        summary: 'Vòng co phía sau viên thức ăn đẩy nó xuống dạ dày.',
        phenomenon: 'Cơ vòng co lại ngay phía sau viên thức ăn, cơ dọc làm đoạn phía trước ngắn và rộng ra. Vòng co chạy dọc ống dài khoảng 25 cm, nên thức ăn vẫn xuống được khi ta nằm.',
        note: 'Tuyến ở thực quản chỉ tiết chất nhầy để bôi trơn, không có enzym tiêu hóa.'
      },
      {
        id: 'cardia', name: 'Qua tâm vị', seconds: 1.6, organs: ['esophagus', 'stomach'],
        summary: 'Cơ thắt thực quản dưới giãn ra trong chốc lát rồi đóng lại.',
        phenomenon: 'Thực quản căng ra làm cơ thắt thực quản dưới giãn trong chốc lát, thức ăn vào dạ dày. Sau đó cơ thắt co lại để acid không trào lên. Nếu cơ thắt đóng không kín, acid trào ngược gây ợ nóng.'
      }
    ]
  },
  {
    id: 'stomach',
    name: 'Dạ dày',
    organs: ['stomach'],
    realTime: '2-4 giờ, bữa nhiều mỡ có thể 6 giờ hoặc hơn',
    page: '244-245',
    steps: [
      {
        id: 'store', name: 'Chứa thức ăn', seconds: 3,
        summary: 'Dạ dày giãn ra để chứa, amylase nước bọt còn làm việc tiếp.',
        phenomenon: 'Phần trên dạ dày giãn ra để chứa thức ăn. Lúc này thức ăn chưa trộn đều với acid.',
        changes: {
          starch: { form: 'Một phần thành maltose và dextrin', how: 'Amylase nước bọt làm việc tiếp cho tới khi gặp acid' }
        }
      },
      {
        id: 'gastric_juice', name: 'Tiết dịch vị', seconds: 4.5, streams: ['gastric'],
        summary: 'Acid và pepsin bắt đầu cắt đạm.',
        phenomenon: 'Tuyến ở niêm mạc tiết acid HCl làm môi trường rất chua, dịch vị lúc mới tiết có pH khoảng 1. Acid biến pepsinogen thành pepsin là dạng hoạt động, làm việc mạnh nhất ở pH 2-3. Lớp chất nhầy giàu bicarbonat bảo vệ thành dạ dày khỏi acid.',
        changes: {
          protein: { form: 'Polypeptid', how: 'Pepsin cắt chuỗi đạm dài' },
          fat: { form: 'Một phần nhỏ thành acid béo', how: 'Lipase lưỡi và lipase dạ dày' }
        },
        note: 'Acid làm amylase nước bọt ngừng hoạt động nên tinh bột tạm dừng ở đây. Tế bào tiết acid cũng tiết yếu tố nội, cần cho việc hấp thu vitamin B12 ở hồi tràng.'
      },
      {
        id: 'mix', name: 'Nhào trộn thành vị trấp', seconds: 5.25, streams: ['gastric'],
        summary: 'Sóng trộn chạy về phía môn vị, thức ăn thành vị trấp lỏng.',
        phenomenon: 'Khoảng 20 giây lại có một sóng trộn chạy về phía môn vị, càng gần môn vị càng mạnh. Môn vị gần như đóng nên phần lớn thức ăn dội ngược lại và được trộn tiếp, tới khi thành vị trấp lỏng.',
        note: 'Pepsin tiếp tục cắt đạm. Dạ dày hầu như chưa hấp thu dưỡng chất.'
      },
      {
        id: 'pylorus', name: 'Qua môn vị từng đợt', seconds: 2.25, organs: ['stomach', 'duodenum'],
        summary: 'Mỗi sóng chỉ đẩy khoảng 3 ml vị trấp sang tá tràng.',
        phenomenon: 'Mỗi sóng chỉ đẩy khoảng 3 ml vị trấp qua môn vị. Nhờ vậy tá tràng có đủ thời gian trung hòa acid. Bữa nhiều tinh bột rời dạ dày nhanh nhất, bữa nhiều mỡ chậm nhất.'
      }
    ]
  },
  {
    id: 'duodenum',
    name: 'Tá tràng',
    organs: ['duodenum'],
    realTime: 'Cả ruột non khoảng 3-5 giờ',
    page: '248-249, 252',
    steps: [
      {
        id: 'neutralize', name: 'Trung hòa acid', seconds: 3.85, streams: ['pancreatic'],
        summary: 'Dịch tụy giàu bicarbonat làm vị trấp hết chua.',
        phenomenon: 'Vị trấp chua làm tá tràng tiết secretin vào máu. Secretin báo cho tụy tiết dịch giàu bicarbonat. Dịch theo ống tụy đổ vào phần xuống tá tràng ở nhú tá lớn.',
        note: 'Bicarbonat trung hòa acid. Pepsin ngừng hoạt động, và độ pH mới hợp với các enzym của ruột non.'
      },
      {
        id: 'bile', name: 'Mật làm nhỏ giọt mỡ', seconds: 2.75, streams: ['bile', 'pancreatic'],
        summary: 'Túi mật co lại, muối mật chia mỡ thành giọt rất nhỏ.',
        phenomenon: 'Mỡ và đạm trong vị trấp làm tá tràng tiết cholecystokinin. Chất này làm túi mật co lại và tụy tiết enzym. Mật đi theo ống túi mật và ống mật chủ xuống nhú tá lớn.',
        changes: {
          fat: { form: 'Giọt rất nhỏ, khoảng 1 micromet', how: 'Muối mật tách giọt mỡ lớn. Mật không phải là enzym' }
        }
      },
      {
        id: 'pancreatic_enzymes', name: 'Enzym tụy cắt cả ba chất', seconds: 4.4, streams: ['pancreatic'],
        summary: 'Amylase, trypsin và lipase của tụy cắt tinh bột, đạm và mỡ.',
        phenomenon: 'Dịch tụy có enzym cho cả tinh bột, đạm và mỡ. Enzym cắt đạm được tiết ở dạng chưa hoạt động để không làm hại tụy. Tới tá tràng, enteropeptidase ở niêm mạc mới biến trypsinogen thành trypsin.',
        changes: {
          starch: { form: 'Maltose, maltotriose và dextrin', how: 'Amylase tụy' },
          protein: { form: 'Peptid ngắn', how: 'Trypsin, chymotrypsin, elastase, carboxypeptidase' },
          fat: { form: 'Acid béo và monoglycerid', how: 'Lipase tụy, làm phần lớn việc tiêu hóa mỡ' }
        },
        absorption: 'Sắt và calci được hấp thu chủ yếu ở tá tràng.'
      }
    ]
  },
  {
    id: 'jejunum',
    name: 'Hỗng tràng',
    organs: ['small_intestine', 'portal_system'],
    realTime: 'Cả ruột non khoảng 3-5 giờ',
    page: '248-249',
    steps: [
      {
        id: 'brush_border', name: 'Cắt nốt ở niêm mạc', seconds: 4.9,
        summary: 'Enzym ở bờ bàn chải cắt ra đường đơn và acid amin.',
        phenomenon: 'Ruột co thắt từng đoạn xen kẽ để trộn vị trấp và đưa nó chạm vào niêm mạc. Nếp vòng, nhung mao và vi nhung mao làm diện tích tiếp xúc tăng hơn 600 lần.',
        changes: {
          starch: { form: 'Glucose', how: 'Maltase và dextrinase ở bờ bàn chải' },
          protein: { form: 'Acid amin, dipeptid và tripeptid', how: 'Aminopeptidase và dipeptidase ở bờ bàn chải' }
        },
        note: 'Cũng tại đây, sucrase cắt đường mía và lactase cắt đường sữa. Người thiếu lactase uống sữa dễ đầy bụng, tiêu chảy.'
      },
      {
        id: 'absorb_sugar', name: 'Hấp thu đường và acid amin', seconds: 4.9, streams: ['absorbed'],
        summary: 'Đường và acid amin vào máu, theo tĩnh mạch cửa về gan.',
        phenomenon: 'Tế bào ruột đưa đường đơn và acid amin từ lòng ruột vào mao mạch của nhung mao. Trên mô hình, hạt tinh bột và đạm thưa dần, còn trong tĩnh mạch có dòng dưỡng chất chảy về gan.',
        changes: {
          starch: { form: 'Glucose đã vào máu', isAbsorbed: true, how: 'Đi vào tế bào ruột cùng natri' },
          protein: { form: 'Acid amin đã vào máu', isAbsorbed: true, how: 'Vận chuyển chủ động, phần lớn cùng natri' }
        },
        absorption: 'Mao mạch của nhung mao, tĩnh mạch mạc treo tràng trên, tĩnh mạch cửa, rồi tới gan. Gan xử lý trước khi đưa dưỡng chất đi khắp cơ thể.'
      },
      {
        id: 'absorb_fat', name: 'Hấp thu mỡ', seconds: 4.2,
        summary: 'Mỡ đi đường bạch huyết, không qua gan trước.',
        phenomenon: 'Muối mật gói acid béo và monoglycerid thành hạt micel để đưa tới niêm mạc. Trong tế bào ruột, chúng được ghép lại thành triglycerid rồi bọc thành chylomicron.',
        changes: {
          fat: { form: 'Chylomicron trong bạch huyết', isAbsorbed: true, how: 'Micel đưa tới niêm mạc, tế bào ruột ghép lại thành triglycerid' }
        },
        absorption: 'Chylomicron quá lớn nên không vào được mao mạch. Chúng vào mạch bạch huyết của nhung mao, qua ống ngực rồi đổ vào tĩnh mạch dưới đòn. Vitamin A, D, E, K đi cùng mỡ.',
        note: 'Mô hình chưa có mạch bạch huyết nên chỉ thấy hạt mỡ thưa dần. Mỡ còn được hấp thu tiếp ở hồi tràng.'
      }
    ]
  },
  {
    id: 'ileum',
    name: 'Hồi tràng',
    organs: ['small_intestine', 'portal_system'],
    realTime: 'Cả ruột non khoảng 3-5 giờ',
    page: '248-250, 263',
    steps: [
      {
        id: 'absorb_b12', name: 'Hấp thu vitamin B12 và muối mật', seconds: 10.4, streams: ['bile_return'],
        summary: 'Đoạn cuối hồi tràng thu lại muối mật và lấy vitamin B12.',
        phenomenon: 'Nhịp co thắt chậm hơn ở tá tràng, khoảng 8 lần mỗi phút so với 12. Dưỡng chất gần như đã được hấp thu hết, phần còn lại đi tiếp chủ yếu là chất xơ và nước.',
        absorption: 'Vitamin B12 gắn với yếu tố nội của dạ dày rồi mới được hấp thu ở đoạn cuối. Muối mật theo tĩnh mạch cửa quay về gan để dùng lại, là dòng màu xanh trong tĩnh mạch trên mô hình.'
      },
      {
        id: 'ileocecal', name: 'Qua lỗ hồi tràng', seconds: 2.6, organs: ['small_intestine', 'large_intestine'],
        summary: 'Lỗ hồi tràng mở từng lúc cho bã sang manh tràng.',
        phenomenon: 'Bình thường lỗ hồi tràng khép lại. Khi hồi tràng co bóp mạnh hơn, lỗ mở ra cho bã sang manh tràng, rồi khép lại để bã không trào ngược.',
        note: 'Tới đây khoảng 90% nước đã được hấp thu ở ruột non.'
      }
    ]
  },
  {
    id: 'colon',
    name: 'Đại tràng',
    organs: ['large_intestine'],
    realTime: 'Khoảng 12-24 giờ',
    page: '262-266',
    steps: [
      {
        id: 'absorb_water', name: 'Hút nước', seconds: 6.4,
        summary: 'Bướu đại tràng co để trộn bã và hút phần lớn nước còn lại.',
        phenomenon: 'Mỗi lần co, các bướu đại tràng thắt mạnh dần trong khoảng 30 giây rồi giãn ra trong 60 giây, để trộn bã và đẩy sang bướu kế tiếp. Bã lỏng đặc dần lại.',
        absorption: 'Phần lớn nước còn lại được hút vào máu.',
        note: 'Đại tràng không tiết enzym tiêu hóa.'
      },
      {
        id: 'ferment', name: 'Vi khuẩn lên men', seconds: 4.8,
        summary: 'Vi khuẩn lên men chất xơ, sinh khí và một số vitamin.',
        phenomenon: 'Enzym của người không cắt được chất xơ, nhưng vi khuẩn trong đại tràng thì lên men được một phần. Quá trình này sinh khí hydro, carbon dioxid và metan.',
        changes: {
          fiber: { form: 'Một phần thành khí', how: 'Vi khuẩn đại tràng lên men' }
        },
        absorption: 'Vi khuẩn tạo vitamin K, B12, thiamin và riboflavin. Một phần được hấp thu ở đại tràng.'
      },
      {
        id: 'mass_movement', name: 'Sóng lớn đẩy phân', seconds: 4.8,
        summary: 'Mỗi ngày một vài đợt, sóng lớn đẩy phân về phía trực tràng.',
        phenomenon: 'Sóng co mạnh bắt đầu từ đại tràng ngang, ép phân thành khối và đẩy về phía trực tràng. Mỗi đợt kéo dài 10-30 phút, nửa ngày tới một ngày mới có lại, và mạnh hơn sau bữa ăn.',
        note: 'Phân gồm bã không tiêu hóa được, vi khuẩn, tế bào niêm mạc bong ra, muối vô cơ và nước.'
      }
    ]
  },
  {
    id: 'rectum',
    name: 'Trực tràng',
    organs: ['large_intestine'],
    realTime: 'Tới lần đại tiện',
    page: '266-267',
    steps: [
      {
        id: 'reflex', name: 'Phản xạ đại tiện', seconds: 3.5,
        summary: 'Phân làm căng trực tràng, cơ thắt trong tự giãn ra.',
        phenomenon: 'Phân làm căng thành trực tràng và gây phản xạ. Đại tràng sigma và trực tràng co lại, cơ thắt trong giãn ra. Cơ thắt trong là cơ trơn nên ta không điều khiển được.'
      },
      {
        id: 'defecate', name: 'Đại tiện', seconds: 3.5,
        summary: 'Ta chủ động giãn cơ thắt ngoài, phân ra khỏi ống hậu môn.',
        phenomenon: 'Cơ thắt ngoài là cơ vân nên ta chủ động giữ hoặc cho phân ra. Khi cơ thắt ngoài giãn, phân đi qua ống hậu môn và hành trình kết thúc.'
      }
    ]
  }
];

/** Thành phần của miếng thức ăn, mỗi loại một màu hạt trên mô hình. `share` là tỉ lệ số hạt, `form` là dạng lúc vào miệng. */
export const FOOD_NUTRIENTS = [
  { id: 'starch', name: 'Tinh bột', color: '#f4d58d', share: 0.34, form: 'Nguyên' },
  { id: 'protein', name: 'Đạm', color: '#e0705a', share: 0.24, form: 'Nguyên' },
  { id: 'fat', name: 'Mỡ', color: '#ffb52e', share: 0.18, form: 'Nguyên, là triglycerid' },
  { id: 'fiber', name: 'Chất xơ', color: '#6f9f4a', share: 0.24, form: 'Nguyên' }
];

/** Bộ phận được tô màu riêng cho dễ thấy, có tên trong chú giải ở các bước có `parts`. */
export const JOURNEY_PARTS = [
  { id: 'epiglottis', name: 'Nắp thanh môn', color: '#b9d7ea' }
];

/** Dịch tiêu hóa và các dòng chảy khác, `id` khớp với `streams` của từng bước. */
export const JOURNEY_FLUIDS = [
  { id: 'saliva', name: 'Nước bọt', color: '#6cc5e8' },
  { id: 'air', name: 'Không khí', color: '#7f97ad' },
  { id: 'gastric', name: 'Dịch vị', color: '#9b6bd6' },
  { id: 'bile', name: 'Mật', color: '#7a9a1e' },
  { id: 'pancreatic', name: 'Dịch tụy', color: '#3d8bd9' },
  { id: 'bile_return', name: 'Muối mật về gan', color: '#9dbb2a' }
];

/**
 * Mọi bước theo thứ tự, kèm vị trí trên trục thời gian hoạt hình (`start`, `end`, giây)
 * và dạng của từng chất trước (`before`) và sau (`after`) bước đó.
 */
export const JOURNEY_STEPS = (() => {
  let clock = 0;
  let forms = Object.fromEntries(FOOD_NUTRIENTS.map(({ id, form }) => [id, form]));
  return JOURNEY_STAGES.flatMap((stage, stageIndex) => stage.steps.map((step) => {
    const start = clock, before = forms;
    clock += step.seconds;
    forms = { ...forms };
    Object.entries(step.changes || {}).forEach(([id, { form }]) => { forms[id] = form; });
    return { ...step, stageIndex, start, end: clock, before, after: forms };
  }));
})();
