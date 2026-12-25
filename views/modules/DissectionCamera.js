import * as THREE from 'three';

/**
 * DissectionCamera.js
 * Đưa camera tới chỗ thấy trọn hình. Khi kéo thanh bóc tách, camera lùi hoặc tiến theo hình và trả dần góc xoay, mức
 * phóng của người dùng về góc chuẩn; khi thanh đứng yên thì không đụng vào, người dùng xoay thoải mái.
 *
 * Khung nhìn: { target, distance, angle } lấy từ ExplosionManager.frame.
 */
const DURATION = 420; // ms
const RETURN = 4;     // càng lớn, góc nhìn càng về chuẩn sớm khi kéo thanh

export class DissectionCamera {
  constructor(camera, controls) {
    this.camera = camera;
    this.controls = controls;
    this._run = 0;
  }

  stop() {
    this._run++;
  }

  eyeOf({ target, distance, angle }) {
    return new THREE.Vector3(Math.sin(angle), 0.03, Math.cos(angle)).multiplyScalar(distance).add(target);
  }

  flyToFrame(frame) {
    this.flyTo(frame.target, this.eyeOf(frame));
  }

  flyTo(target, eye) {
    const run = ++this._run;
    const fromTarget = this.controls.target.clone(), fromEye = this.camera.position.clone();
    const startTime = performance.now();
    const step = (now) => {
      if (run !== this._run) return;
      const progress = THREE.MathUtils.clamp((now - startTime) / DURATION, 0, 1);
      const t = 1 - (1 - progress) ** 3;
      this.controls.target.lerpVectors(fromTarget, target, t);
      if (eye) this.camera.position.lerpVectors(fromEye, eye, t);
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /** Khung hình chuẩn vừa đổi từ `before` sang `after` vì thanh bóc tách nhích đi `delta` (0..1). */
  follow(before, after, delta) {
    this.stop();
    const { controls, camera } = this;
    const keep = Math.max(0, 1 - delta) ** RETURN;
    const pan = controls.target.clone().sub(before.target).multiplyScalar(keep * after.distance / before.distance);
    const seen = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const wanted = new THREE.Spherical().setFromVector3(this.eyeOf(after).sub(after.target));
    const usual = new THREE.Spherical().setFromVector3(this.eyeOf(before).sub(before.target));
    const turn = THREE.MathUtils.euclideanModulo(seen.theta - usual.theta + Math.PI, 2 * Math.PI) - Math.PI;
    const zoom = 1 + (seen.radius / before.distance - 1) * keep;
    const eye = new THREE.Spherical(after.distance * zoom, THREE.MathUtils.lerp(wanted.phi, seen.phi, keep), wanted.theta + turn * keep);
    controls.target.copy(after.target).add(pan);
    camera.position.setFromSpherical(eye).add(controls.target);
  }
}
