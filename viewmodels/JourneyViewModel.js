import { Observable } from './Observable.js';
import { JOURNEY_STAGES, JOURNEY_STEPS } from '../data/foodJourney.js?v=20261225_v51';

/**
 * JourneyViewModel
 * Trạng thái của chế độ Hành trình thức ăn. Mỗi bước là một đoạn trên trục `time`: chạy hết đoạn thì
 * thức ăn dừng lại chờ người xem bấm sang bước khác, còn `pulse` vẫn chạy để tạng tiếp tục co bóp.
 * Vị trí thức ăn trên mô hình chỉ phụ thuộc vào `time`, nên chuyển bước chỉ là đổi con số này.
 */
export class JourneyViewModel extends Observable {
  constructor(appVM) {
    super({
      stepIndex: 0,
      stageIndex: 0,
      time: 0, // giây hoạt hình, nằm trong [start, end] của bước đang xem
      isPaused: true, // người xem bấm Dừng: mọi thứ đứng yên
      isContinuous: false, // hết bước thì tự sang bước sau
      speed: 1,
      isFollowing: true // camera đi theo thức ăn
    });
    this.appVM = appVM;
    this.pulse = 0; // giây, nhịp của các cử động lặp lại; đổi mỗi khung hình nên không cần báo cho giao diện
    this.isStill = false; // người dùng tắt hiệu ứng chuyển động trên máy
    this.stageStarts = JOURNEY_STAGES.map((_, i) => JOURNEY_STEPS.find(step => step.stageIndex === i).start);
    this.stageEnds = JOURNEY_STAGES.map((_, i) => JOURNEY_STEPS.findLast(step => step.stageIndex === i).end);
  }

  get step() {
    return JOURNEY_STEPS[this.state.stepIndex];
  }

  /** Đã chạy hết đoạn hoạt hình của bước đang xem. */
  get isStepDone() {
    return this.state.time >= this.step.end;
  }

  get isLastStep() {
    return this.state.stepIndex === JOURNEY_STEPS.length - 1;
  }

  /** Vị trí trong bước đang xem, 0..1. */
  get stepProgress() {
    return (this.state.time - this.step.start) / this.step.seconds;
  }

  /** Vị trí trong chặng đang xem, 0..1. */
  get stageProgress() {
    const start = this.stageStarts[this.state.stageIndex];
    return (this.state.time - start) / (this.stageEnds[this.state.stageIndex] - start);
  }

  goToStep(index) {
    const stepIndex = Math.max(0, Math.min(JOURNEY_STEPS.length - 1, index));
    const step = JOURNEY_STEPS[stepIndex];
    this.batch(() => {
      this.state.stepIndex = stepIndex;
      this.state.stageIndex = step.stageIndex;
      this.state.time = this.isStill ? step.end : step.start;
      this.state.isPaused = this.isStill;
    });
  }

  goToPrevious() {
    this.goToStep(this.state.stepIndex - 1);
  }

  goToNext() {
    this.goToStep(this.state.stepIndex + 1);
  }

  goToStage(stageIndex) {
    this.goToStep(JOURNEY_STEPS.findIndex(step => step.stageIndex === stageIndex));
  }

  /** Nút giữa: đang chạy thì dừng, đang dừng thì chạy tiếp, hết bước thì xem lại bước đó. */
  togglePlay() {
    if (this.isStepDone) {
      this.batch(() => {
        this.state.time = this.step.start;
        this.state.isPaused = false;
      });
    } else {
      this.state.isPaused = !this.state.isPaused;
    }
  }

  pause() {
    this.state.isPaused = true;
  }

  setContinuous(isContinuous) {
    this.state.isContinuous = Boolean(isContinuous);
  }

  setSpeed(speed) {
    this.state.speed = speed;
  }

  setFollowing(isFollowing) {
    this.state.isFollowing = Boolean(isFollowing);
  }

  /** Gọi mỗi khung hình với số giây đã trôi qua. */
  tick(deltaSeconds) {
    if (this.state.isPaused) return;
    const elapsed = deltaSeconds * this.state.speed;
    this.pulse += elapsed;
    if (!this.isStepDone) {
      this.state.time = Math.min(this.step.end, this.state.time + elapsed);
    } else if (this.state.isContinuous && !this.isLastStep) {
      this.goToNext();
    }
  }
}
