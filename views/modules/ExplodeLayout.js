/**
 * ExplodeLayout.js
 * Xếp các mảnh tách rời lên một mặt phẳng vuông góc với hướng nhìn sao cho không mảnh nào che mảnh nào và cả hình
 * vừa khung. Chỉ có toán hộp 2D: không biết gì về mesh, camera hay tên cơ quan.
 *
 * Mảnh: { w, h, label }, w và h theo đơn vị mô hình. Nhãn có cỡ chữ cố định theo pixel nên chỗ dành cho nhãn phụ thuộc
 * tỉ lệ đơn vị trên pixel, và tỉ lệ đó lại phụ thuộc kích thước cả hình: `solve` dò tỉ lệ để hai bên khớp nhau.
 */
const gapFor = (view) => (view.w < 480 ? 12 : 22); // px giữa hai mảnh
const LABEL_HEIGHT = 30;   // px dưới mỗi mảnh có nhãn
const LABEL_PADDING = 18;  // px hai bên chữ
const LETTER = 6.6;        // px, bề rộng trung bình một chữ ở cỡ 13px

const labelWidth = (label) => (label ? label.length * LETTER + LABEL_PADDING : 0);

/** Ghép các ô con theo hàng hoặc cột, căn giữa theo chiều còn lại. */
function stack(boxes, isRow, gap) {
  const along = isRow ? 'w' : 'h', across = isRow ? 'h' : 'w';
  const size = { [along]: gap * (boxes.length - 1), [across]: 0 };
  boxes.forEach(box => { size[along] += box[along]; size[across] = Math.max(size[across], box[across]); });
  let cursor = isRow ? -size.w / 2 : size.h / 2;
  const cells = [];
  boxes.forEach(box => {
    const half = box[along] / 2;
    const [dx, dy] = isRow ? [cursor + half, 0] : [0, cursor - half];
    cursor += (isRow ? 1 : -1) * (box[along] + gap);
    box.cells.forEach(cell => cells.push({ ...cell, x: cell.x + dx, y: cell.y + dy }));
  });
  return { ...size, cells };
}

const chunk = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

function measure(node, pieces, view, upp) {
  if (typeof node === 'string') {
    const piece = pieces[node];
    if (!piece) return null;
    const labelH = piece.label ? LABEL_HEIGHT * upp : 0;
    const w = Math.max(piece.w, labelWidth(piece.label) * upp), h = piece.h + labelH;
    return { w, h, cells: [{ id: node, x: 0, y: labelH / 2 }] };
  }
  const children = (node.row || node.col || node.auto || node.grid).map(child => measure(child, pieces, view, upp)).filter(Boolean);
  if (!children.length) return null;
  const gap = gapFor(view) * upp;
  if (node.row) return stack(children, true, gap);
  if (node.col) return stack(children, false, gap);
  if (node.auto) return best([stack(children, false, gap), stack(children, true, gap)], view);
  // Lưới: các ô bằng nhau, chọn số cột cho hình to nhất
  const w = Math.max(...children.map(c => c.w)), h = Math.max(...children.map(c => c.h));
  const cells = children.map(c => ({ ...c, w, h }));
  return best(children.map((_, i) => stack(chunk(cells, i + 1).map(row => stack(row, true, gap)), false, gap)), view);
}

const need = (box, view) => Math.max(box.w / view.w, box.h / view.h);
const best = (options, view) => options.reduce((a, b) => (need(b, view) < need(a, view) - 1e-9 ? b : a));

/** Tỉ lệ nhỏ nhất (hình to nhất) mà cả mảnh lẫn nhãn vừa khung. */
function solve(build, view) {
  let box = build(0);
  if (!box) return null;
  const bare = need(box, view);
  // Quá 4 lần thì riêng chữ đã rộng hơn khung: chấp nhận nhãn chạm nhau thay vì thu hình nhỏ mãi
  for (let upp = bare; upp < bare * 4; upp *= 1.03) {
    box = build(upp);
    if (need(box, view) <= upp) return { ...box, upp };
  }
  box = build(bare * 1.6);
  return { ...box, upp: need(box, view), isCrowded: true };
}

/** @returns {{w, h, upp, cells: {id, x, y}[]}} tâm từng mảnh so với tâm hình */
export const arrange = (tree, pieces, view) => solve(upp => measure(tree, pieces, view, upp), view);

/**
 * Xếp nhiều dãy (mỗi dãy một cơ quan) lần lượt vào các hàng như xếp sách. Một dãy luôn nằm trọn trên
 * một hàng, để các lớp của nó tách ra ngang mà không băng qua cơ quan khác.
 * @param {{name: string, ids: string[]}[]} runs
 * @returns cells như `arrange`, thêm labels: { name, x, y } dưới mỗi dãy
 */
export function shelve(runs, pieces, view) {
  const items = runs.flatMap(run => run.ids.map(id => ({ id, run, ...pieces[id] })));
  const total = items.reduce((sum, { w }) => sum + w, 0);

  const build = (upp, rowWidth) => {
    const gap = gapFor(view) * 0.45 * upp, runGap = gapFor(view) * 1.2 * upp, labelH = LABEL_HEIGHT * upp, rowGap = 12 * upp;
    const rows = [];
    const runWidth = run => Math.max(run.ids.reduce((sum, id) => sum + pieces[id].w + gap, -gap), labelWidth(run.name) * upp);
    let row = null;
    items.forEach(item => {
      const isNewRun = !row || row.segments.at(-1).run !== item.run;
      const step = row ? (isNewRun ? runGap : gap) : 0;
      if (!row || (isNewRun && row.w + step + runWidth(item.run) > rowWidth)) {
        row = { w: 0, h: 0, segments: [] };
        rows.push(row);
      } else row.w += step;
      if (row.segments.at(-1)?.run !== item.run) row.segments.push({ run: item.run, from: row.w, items: [] });
      const segment = row.segments.at(-1);
      segment.items.push({ id: item.id, x: row.w + item.w / 2 });
      // Dãy hẹp hơn tên của nó thì chừa đủ chỗ cho tên
      row.w = Math.max(row.w + item.w, segment.from + (segment.items.length === item.run.ids.length ? labelWidth(item.run.name) * upp : 0));
      segment.to = row.w;
      row.h = Math.max(row.h, item.h);
    });
    const w = Math.max(...rows.map(r => r.w)), h = rows.reduce((sum, r) => sum + r.h + labelH, rowGap * (rows.length - 1));
    const cells = [], labels = [];
    let top = h / 2;
    rows.forEach(r => {
      r.segments.forEach(s => {
        const shift = (s.from + s.to) / 2 - (s.items[0].x - pieces[s.items[0].id].w / 2 + s.items.at(-1).x + pieces[s.items.at(-1).id].w / 2) / 2;
        s.items.forEach(({ id, x }) => cells.push({ id, x: x + shift - r.w / 2, y: top - r.h / 2 }));
        labels.push({ run: s.run, x: (s.from + s.to) / 2 - r.w / 2, y: top - r.h });
      });
      top -= r.h + labelH + rowGap;
    });
    return { w, h, cells, labels };
  };

  const widest = Math.max(...runs.map(({ ids }) => ids.reduce((sum, id) => sum + pieces[id].w, 0)));
  const widths = Array.from({ length: 48 }, (_, i) => widest + (total * 1.3 - widest) * (i / 47) ** 2);
  return solve(upp => best(widths.map(rowWidth => build(upp, rowWidth)), view), view);
}
