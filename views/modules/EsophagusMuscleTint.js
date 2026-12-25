import * as THREE from 'three';

/**
 * EsophagusMuscleTint.js
 * Tô đậm đoạn cơ vân trên hai lớp cơ của thực quản. Mô hình gốc chỉ có bề mặt ngoài, nên khác biệt
 * giữa cơ vân và cơ trơn được thể hiện bằng màu, hình dạng lớp cơ không đổi.
 *
 * Theo sách mô học: 1/4 trên là cơ vân, ở 3/4 dưới cơ trơn dần thay thế. Sách không nêu chỗ cơ vân
 * hết hẳn, nên màu được chuyển dần tới giữa thực quản cho dễ nhìn.
 */
const STRIATED_END = 0.25;
const SMOOTH_START = 0.5;
const STRIATED_TINT = new THREE.Color(0.62, 0.3, 0.34); // nhân với màu texture

/**
 * @param {THREE.Material} material Vật liệu của một lớp cơ
 * @param {THREE.Box3} box Hộp bao của thực quản trong toạ độ mesh, trục Y hướng lên
 */
export function tintStriatedMuscle(material, box) {
  const height = box.max.y - box.min.y;
  const uniforms = {
    uStriatedRange: { value: new THREE.Vector2(box.max.y - height * STRIATED_END, box.max.y - height * SMOOTH_START) },
    uStriatedTint: { value: STRIATED_TINT }
  };
  const previousHook = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `striated-esophagus|${previousKey}`;
  material.onBeforeCompile = (shader, renderer) => {
    previousHook.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `varying float vEsophagusY;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vEsophagusY = position.y;');
    shader.fragmentShader = `varying float vEsophagusY;\nuniform vec2 uStriatedRange;\nuniform vec3 uStriatedTint;\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
  diffuseColor.rgb *= mix(vec3(1.0), uStriatedTint, smoothstep(uStriatedRange.y, uStriatedRange.x, vEsophagusY));`);
  };
}
