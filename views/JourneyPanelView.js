import { FOOD_NUTRIENTS, JOURNEY_FLUIDS, JOURNEY_PARTS, JOURNEY_STAGES, JOURNEY_STEPS } from '../data/foodJourney.js?v=20261225_v51';

const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1);

/**
 * JourneyPanelView
 * Giao diện của chế độ Hành trình thức ăn: nút chuyển bước dưới mô hình, panel giải thích hiện tượng
 * và chuyển hóa của bước đang xem ở cột phải, chú giải màu trên mô hình.
 */
export class JourneyPanelView {
  constructor(appVM) {
    this.appVM = appVM;
    this.journeyVM = appVM.journeyVM;
    const byId = (id) => document.getElementById(id);
    this.placeEl = byId('journey-place');
    this.stepNameEl = byId('journey-step-name');
    this.summaryEl = byId('journey-summary');
    this.explainEl = byId('journey-explain');
    this.barEl = byId('journey-bar');
    this.speedBtns = byId('journey-speed').querySelectorAll('[data-speed]');
    this.buttons = (action) => document.querySelectorAll(`[data-journey="${action}"]`);

    this._renderSteps();
    this._renderLegend();
    this._bindControls();
    this._bindViewModel();
    this._showStep();
    this._syncToggles();
  }

  /** Thanh tiến trình: mỗi bước một vạch, gom theo chặng. */
  _renderSteps() {
    const steps = JOURNEY_STEPS.map((step, index) => ({ step, index }));
    this.barEl.innerHTML = JOURNEY_STAGES.map((stage, stageIndex) => `
      <span class="journey-bar-stage" style="flex:${stage.steps.length}">
        ${steps.filter(({ step }) => step.stageIndex === stageIndex).map(({ step, index }) => `<button type="button" data-step="${index}" title="${index + 1}. ${step.name}" aria-label="Bước ${index + 1}, ${step.name}"><i></i></button>`).join('')}
      </span>
    `).join('');
    this.barItems = this.barEl.querySelectorAll('[data-step]');
  }

  _renderLegend() {
    this.legendEl = document.createElement('ul');
    this.legendEl.className = 'journey-legend only-journey';
    this.legendEl.setAttribute('aria-label', 'Màu của thức ăn và dịch tiêu hóa');
    document.getElementById('canvas-container').appendChild(this.legendEl);
  }

  _bindControls() {
    const vm = this.journeyVM;
    const onClick = (action, handler) => this.buttons(action).forEach(btn => btn.addEventListener('click', handler));
    onClick('previous', () => vm.goToPrevious());
    onClick('next', () => vm.goToNext());
    onClick('play', () => vm.togglePlay());
    onClick('continuous', () => vm.setContinuous(!vm.state.isContinuous));
    onClick('follow', () => vm.setFollowing(!vm.state.isFollowing));
    this.speedBtns.forEach(btn => btn.addEventListener('click', () => vm.setSpeed(parseFloat(btn.dataset.speed))));
    this.barItems.forEach((item, i) => item.addEventListener('click', () => vm.goToStep(i)));

    window.addEventListener('keydown', (e) => {
      if (this.appVM.state.activeMode !== 'physiology' || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === 'ArrowRight') vm.goToNext();
      else if (e.key === 'ArrowLeft') vm.goToPrevious();
      // Phím cách trên một nút hoặc liên kết vẫn là bấm nút đó
      else if (e.key === ' ' && !e.target.closest('button, a, input, summary')) vm.togglePlay();
      else return;
      e.preventDefault();
    });
  }

  _bindViewModel() {
    const vm = this.journeyVM;
    vm.subscribe('stepIndex', () => this._showStep());
    vm.subscribe('time', () => this._showProgress());
    ['isPaused', 'isContinuous', 'isFollowing', 'speed'].forEach(key => vm.subscribe(key, () => this._syncToggles()));

    this.appVM.subscribe('activeMode', (mode) => {
      if (mode !== 'physiology') {
        vm.pause();
        return;
      }
      vm.isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      vm.setFollowing(true);
      vm.goToStep(0);
    });
  }

  _syncToggles() {
    const { isContinuous, isFollowing, speed } = this.journeyVM.state;
    this.buttons('continuous').forEach(btn => this._press(btn, isContinuous));
    this.buttons('follow').forEach(btn => this._press(btn, isFollowing));
    this.speedBtns.forEach(btn => this._press(btn, parseFloat(btn.dataset.speed) === speed));
    this._showProgress();
  }

  _press(btn, isOn) {
    btn.classList.toggle('active', isOn);
    btn.setAttribute('aria-pressed', String(isOn));
  }

  _showProgress() {
    const vm = this.journeyVM;
    this.barItems[vm.state.stepIndex].style.setProperty('--progress', `${vm.stepProgress * 100}%`);
    const label = vm.isStepDone ? 'Xem lại' : vm.state.isPaused ? 'Chạy tiếp' : 'Dừng';
    this.buttons('play').forEach((btn) => { if (btn.textContent !== label) btn.textContent = label; });
  }

  _showStep() {
    const vm = this.journeyVM;
    const { stepIndex } = vm.state;
    const { step } = vm;
    const stage = JOURNEY_STAGES[step.stageIndex];
    const place = `Bước ${stepIndex + 1}/${JOURNEY_STEPS.length}, ${stage.name}`;
    this.placeEl.textContent = place;
    this.stepNameEl.textContent = step.name;
    this.summaryEl.textContent = step.summary;
    this.explainEl.innerHTML = `
      <p class="journey-place">${place}</p>
      <h2>${step.name}</h2>
      <h3>Hiện tượng</h3>
      <p>${step.phenomenon}</p>
      <h3>Chuyển hóa</h3>
      ${this._formsHtml(step)}
      ${step.absorption ? `<h3>Hấp thu</h3><p>${step.absorption}</p>` : ''}
      ${step.note ? `<h3>Lưu ý</h3><p>${step.note}</p>` : ''}
      <p class="journey-meta">Thời gian thật: ${stage.realTime}</p>
      ${stage.page ? `<p class="journey-meta">Giáo trình giải phẫu: trang ${stage.page}</p>` : ''}
    `;

    this.barItems.forEach((item, i) => {
      item.classList.toggle('is-active', i === stepIndex);
      item.style.setProperty('--progress', i < stepIndex ? '100%' : '0%');
      if (i === stepIndex) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
    this.buttons('previous').forEach((btn) => { btn.disabled = stepIndex === 0; });
    this.buttons('next').forEach((btn) => { btn.disabled = vm.isLastStep; });
    this._showProgress();
    this._scrollPanelToTop();

    const items = [
      ...FOOD_NUTRIENTS,
      ...JOURNEY_FLUIDS.filter(({ id }) => step.streams?.includes(id)),
      ...JOURNEY_PARTS.filter(({ id }) => step.parts?.includes(id))
    ];
    this.legendEl.innerHTML = items.map(({ name, color }) => `<li><span class="layer-dot" style="background:${color}"></span>${name}</li>`).join('');
  }

  /** Dạng hiện tại của từng chất; chất đổi dạng ở bước này được tô nền, ghi cả dạng cũ và cách chuyển hóa. */
  _formsHtml(step) {
    const intro = step.changes ? '' : '<p>Không có chất nào đổi dạng ở bước này.</p>';
    return `${intro}<ul class="journey-forms">${FOOD_NUTRIENTS.map(({ id, name, color }) => {
      const change = step.changes?.[id];
      const dot = `<span class="layer-dot" style="background:${color}"></span>`;
      if (!change) return `<li>${dot}<span>${name}: ${lowerFirst(step.after[id])}</span></li>`;
      return `<li class="is-changed">${dot}<div>
        <strong>${name}</strong>
        <p>Trước: ${lowerFirst(step.before[id])}</p>
        <p>Sau: <strong>${lowerFirst(change.form)}</strong></p>
        <p>${change.how}</p>
      </div></li>`;
    }).join('')}</ul>`;
  }

  /** Sang bước mới thì đưa phần giải thích về đầu, trên máy tính là cả cột, trên điện thoại là phần thân. */
  _scrollPanelToTop() {
    const column = document.getElementById('info-column');
    [column, column.querySelector('.info-column-body')].forEach((el) => { el.scrollTop = 0; });
  }
}
