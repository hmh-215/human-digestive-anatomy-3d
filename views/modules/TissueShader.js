import * as THREE from 'three';

/**
 * TissueShader.js
 * Dán texture mô lên mesh theo kích thước thật (cm) thay cho phép chiếu phẳng từ phía trước:
 *   - Texture có hướng (thớ cơ, nếp niêm mạc) đi theo trục ống: uv.x = 0..1 nửa vòng ống, uv.y = cm dọc trục.
 *     Nửa trước và nửa sau đối xứng nhau nên không có đường nối.
 *   - Texture không hướng (thanh mạc, mỡ, nhu mô) chiếu theo ba mặt nên không bị kéo giãn ở mặt bên.
 * Độ gồ bề mặt lấy từ chính độ sáng của texture, nên luôn khớp với nếp nhìn thấy.
 *
 * Thuộc tính đỉnh `tissueField`: x = tỷ lệ chuyển sang texture thứ hai (0..1), y = khoảng cách tới dải sán (cm).
 */

const PARS_VERTEX = `
  attribute vec2 tissueField;
  attribute float cutFace;
  varying vec3 vTissuePosition;
  varying vec3 vTissueNormal;
  varying vec2 vTissueUv;
  varying vec2 vTissueField;
  varying float vCutFace;
`;

const PARS_FRAGMENT = `
  varying vec3 vTissuePosition;
  varying vec3 vTissueNormal;
  varying vec2 vTissueUv;
  varying vec2 vTissueField;
  varying float vCutFace;
  uniform vec4 uTissueTile;   // số ô quanh nửa vòng, lệch ngang, số ô trên 1 cm, số ô trên 1 cm của texture thứ hai
  uniform sampler2D uTissueSecond;
  uniform vec4 uTaenia;       // màu dải sán, độ đậm

  // Độ dốc được truyền sẵn nên chỉ mặt chiếu nào thật sự góp màu mới phải đọc texture
  vec3 boxTexel(sampler2D tex, vec3 p, vec3 px, vec3 py) {
    vec3 w = abs(vTissueNormal);
    w *= w; w = w * w * w;
    w = max(w / (w.x + w.y + w.z) - 0.04, 0.0);
    w /= w.x + w.y + w.z;
    vec3 color = vec3(0.0);
    if (w.x > 0.0) color += w.x * textureGrad(tex, p.zy, px.zy, py.zy).rgb;
    if (w.y > 0.0) color += w.y * textureGrad(tex, p.xz, px.xz, py.xz).rgb;
    if (w.z > 0.0) color += w.z * textureGrad(tex, p.xy, px.xy, py.xy).rgb;
    return color;
  }
`;

/** Thân hàm tissueTexel(): màu mô tại một điểm, chưa tính mặt cắt. */
function texelBody({ tube, second, taenia }) {
  const main = tube
    ? 'textureGrad(map, vec2(uv.x * uTissueTile.x + uTissueTile.y, uv.y * uTissueTile.z), ux * uTissueTile.xz, uy * uTissueTile.xz).rgb'
    : 'boxTexel(map, p * uTissueTile.z, px * uTissueTile.z, py * uTissueTile.z)';
  return `
  vec3 tissueTexel(vec3 p, vec2 uv, vec3 px, vec3 py, vec2 ux, vec2 uy) {
    ${second ? `float zone = clamp(vTissueField.x, 0.0, 1.0);
    vec3 color = vec3(0.0);
    if (zone < 1.0) color += (1.0 - zone) * ${main};
    if (zone > 0.0) color += zone * boxTexel(uTissueSecond, p * uTissueTile.w, px * uTissueTile.w, py * uTissueTile.w);` : `vec3 color = ${main};`}
    ${taenia ? 'color = mix(color, uTaenia.rgb * (0.55 + 0.45 * color / max(color.r, 0.05)), uTaenia.a * (1.0 - smoothstep(0.1, 0.3, vTissueField.y)));' : ''}
    return color;
  }
  vec3 tissueColor() {
    vec3 px = dFdx(vTissuePosition), py = dFdy(vTissuePosition);
    vec2 ux = dFdx(vTissueUv), uy = dFdy(vTissueUv);
    // Mặt cắt đặc mang màu trung bình của lớp (mức mipmap nhỏ nhất) để ranh giới các lớp dễ thấy
    if (vCutFace > 0.5) return textureLod(map, vec2(0.5), 12.0).rgb;
    return tissueTexel(vTissuePosition, vTissueUv, px, py, ux, uy);
  }`;
}

const RELIEF = `vec2 dHdxy_fwd() {
    vec3 px = dFdx(vTissuePosition), py = dFdy(vTissuePosition);
    vec2 ux = dFdx(vTissueUv), uy = dFdy(vTissueUv);
    if (vCutFace > 0.5) return vec2(0.0);
    const vec3 toHeight = vec3(0.3, 0.5, 0.2);
    float here = dot(tissueTexel(vTissuePosition, vTissueUv, px, py, ux, uy), toHeight);
    return bumpScale * vec2(
      dot(tissueTexel(vTissuePosition + px, vTissueUv + ux, px, py, ux, uy), toHeight) - here,
      dot(tissueTexel(vTissuePosition + py, vTissueUv + uy, px, py, ux, uy), toHeight) - here);
  }`;

/**
 * @param {THREE.MeshStandardMaterial} material Đã có `map`
 * @param {object} look
 * @param {number} look.tile Chiều dài một ô texture (cm), dọc trục nếu là ống
 * @param {number} [look.around] Số ô quanh nửa vòng ống; bỏ trống thì chiếu ba mặt
 * @param {number} [look.shift] Lệch ngang của texture trên ống
 * @param {number} [look.relief] Độ gồ bề mặt; bỏ trống thì phẳng
 * @param {THREE.Texture} [look.second] Texture thứ hai, trộn theo tissueField.x
 * @param {number} [look.secondTile] Chiều dài một ô của texture thứ hai (cm)
 * @param {{ color: string, strength: number }} [look.taenia] Vẽ dải sán theo tissueField.y
 */
export function applyTissue(material, { tile, around, shift = 0, relief = 0, second, secondTile = tile, taenia }) {
  const features = { tube: around !== undefined, second: Boolean(second), taenia: Boolean(taenia) };
  const band = new THREE.Color(taenia ? taenia.color : 0xffffff);
  const uniforms = {
    uTissueTile: { value: new THREE.Vector4(around || 1, shift, 1 / tile, 1 / secondTile) },
    uTissueSecond: { value: second || null },
    uTaenia: { value: new THREE.Vector4(band.r, band.g, band.b, taenia ? taenia.strength : 0) }
  };
  material.bumpMap = relief ? material.map : null;
  material.bumpScale = relief;

  const previousHook = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `tissue-${Object.values(features).map(Number).join('')}|${previousKey}`;
  material.onBeforeCompile = (shader, renderer) => {
    previousHook.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = PARS_VERTEX + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vTissuePosition = position;
      vTissueNormal = normal;
      vTissueUv = uv;
      vTissueField = tissueField;
      vCutFace = cutFace;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
        #ifdef USE_MAP
        ${PARS_FRAGMENT}
        ${texelBody(features)}
        #endif`)
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          diffuseColor.rgb *= tissueColor();
        #endif`)
      .replace('#include <bumpmap_pars_fragment>', THREE.ShaderChunk.bumpmap_pars_fragment
        .replace(/vec2 dHdxy_fwd\(\) \{[\s\S]*?\n\t\}/, RELIEF));
  };
}
