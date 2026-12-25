/**
 * ExplodeLabels.js
 * Tên của từng mảnh khi bóc tách, là chữ HTML nằm ngay dưới mảnh và bám theo khi xoay mô hình.
 * Bấm vào tên lớp thì chọn lớp đó, bấm vào tên cơ quan ở bảng toàn hệ thống thì mở cơ quan đó.
 */
export class ExplodeLabels {
  /** @param {(label: {layerId?: string, organId?: string}) => void} onPick */
  constructor(container, onPick) {
    this.root = document.createElement('div');
    this.root.className = 'explode-labels';
    container.appendChild(this.root);
    this.onPick = onPick;
    this.labels = [];
    this._key = '';
  }

  set(labels) {
    const key = labels.map(({ text, layerId, organId }) => `${text}/${layerId}/${organId}`).join('|');
    if (key !== this._key) {
      this._key = key;
      this.root.replaceChildren(...labels.map(label => {
        const isPickable = Boolean(label.layerId || label.organId);
        const el = document.createElement(isPickable ? 'button' : 'span');
        if (isPickable) {
          el.type = 'button';
          el.addEventListener('click', () => this.onPick(label));
        }
        el.className = 'explode-label';
        el.textContent = label.text;
        return el;
      }));
      this._sizes = [...this.root.children].map(el => ({ w: el.offsetWidth, h: el.offsetHeight }));
    }
    this.labels = labels;
  }

  highlight(layerId) {
    this.labels.forEach((label, i) => this.root.children[i].classList.toggle('active', Boolean(layerId) && label.layerId === layerId));
  }

  /** Gọi mỗi khung hình. @param project (Vector3) => { x, y, visible } theo pixel */
  update(project) {
    if (!this.labels.length) return;
    const taken = [], floor = this.root.clientHeight - 2;
    this.labels.forEach((label, i) => {
      const el = this.root.children[i], { w, h } = this._sizes[i];
      const { x, y, visible } = project(label.world);
      const box = { left: x - w / 2, right: x + w / 2, top: y + 4, bottom: y + 4 + h };
      const overlaps = () => taken.some(b => box.left < b.right && box.right > b.left && box.top < b.bottom && box.bottom > b.top);
      // Tên lớp nằm sát nhau thì so le xuống dòng dưới; tên khác thì tạm ẩn
      for (let row = 0; label.layerId && row < 5 && overlaps(); row++) { box.top += h + 2; box.bottom += h + 2; }
      if (label.layerId && box.bottom > floor) { box.top = floor - h; box.bottom = floor; }
      const isFree = !overlaps();
      const isShown = label.isShown && visible && isFree;
      el.classList.toggle('shown', isShown);
      if (!isShown) return;
      taken.push(box);
      el.style.transform = `translate(${box.left.toFixed(1)}px, ${box.top.toFixed(1)}px)`;
    });
  }
}
