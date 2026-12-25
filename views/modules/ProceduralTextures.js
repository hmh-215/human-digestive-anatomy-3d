import * as THREE from 'three';
import { TEXTURE_AVERAGE_COLORS } from '../../data/textureManifest.js?v=20261225_v51';

/**
 * ProceduralTextures.js
 * Module 1: tải và chia sẻ texture mô cho mọi tạng.
 * Ảnh trong ./assets/textures/webp/ được nén từ PNG gốc (do AI vẽ) bằng scripts/build_webp_textures.py.
 * Độ gồ bề mặt không cần ảnh riêng: TissueShader lấy từ độ sáng của chính texture.
 */
const TEXTURE_VERSION = '20261225_v51';

// Texture nhìn thấy ngay ở màn hình đầu; phần còn lại thuộc các lớp trong và được tải sau
const FIRST_VIEW_TEXTURES = new Set([
  'serosa', 'esophagus_adventitia', 'greater_omentum', 'liver_parenchyma', 'pancreas_lobular',
  'tongue', 'pharynx', 'gingiva', 'palate', 'teeth', 'salivary_gland', 'bone'
]);

export class ProceduralTextures {
  constructor() {
    this._cache = null;
    this._images = new Map(); // tên file -> { source, variants, promise }
    this._uploadQueue = Promise.resolve();
  }

  /**
   * Returns cached textures or loads/generates them on first request.
   */
  getTextures() {
    if (this._cache) {
      return this._cache;
    }
    this._cache = this._buildAllTextures();
    return this._cache;
  }

  /**
   * Tải texture của màn hình đầu. Promise xong khi ảnh đã giải mã và đưa lên GPU.
   */
  loadFirstView(renderer) {
    this.getTextures();
    const names = Array.from(this._images.keys()).filter(name => FIRST_VIEW_TEXTURES.has(name));
    return Promise.all(names.map(name => this._loadImage(name, renderer)));
  }

  /**
   * Tải các texture còn lại (lớp trong). Ảnh tải và giải mã song song, đưa lên GPU mỗi khung hình
   * một ảnh để không giật.
   */
  loadRemaining(renderer) {
    return Promise.all(Array.from(this._images.keys(), name => this._loadImage(name, renderer)));
  }

  _loadImage(name, renderer) {
    const entry = this._images.get(name);
    if (!entry.promise) {
      const url = `./assets/textures/webp/${name}_diffuse.webp?v=${TEXTURE_VERSION}`;
      entry.promise = this._decodeImage(url).then(async ({ image, flipY }) => {
        if (!FIRST_VIEW_TEXTURES.has(name)) await this._nextUploadSlot();
        // Ảnh tạm 1x1 và ảnh thật khác kích thước nên phải giải phóng bản GPU cũ trước khi thay
        entry.variants.forEach(tex => tex.dispose());
        entry.source.data = image;
        entry.variants.forEach(tex => {
          tex.flipY = flipY;
          tex.needsUpdate = true;
          if (renderer) renderer.initTexture(tex);
        });
      }).catch(err => {
        console.warn(`Không tải được texture ${name}, dùng màu trung bình thay thế:`, err);
      });
    }
    return entry.promise;
  }

  _nextUploadSlot() {
    this._uploadQueue = this._uploadQueue.then(() => new Promise(resolve => setTimeout(resolve, 16)));
    return this._uploadQueue;
  }

  /** Giải mã ảnh ngoài luồng chính khi trình duyệt hỗ trợ. */
  async _decodeImage(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    try {
      const image = await createImageBitmap(blob, {
        imageOrientation: 'flipY',
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none'
      });
      return { image, flipY: false };
    } catch (err) {
      const image = new Image();
      image.src = URL.createObjectURL(blob);
      await image.decode();
      URL.revokeObjectURL(image.src);
      return { image, flipY: true };
    }
  }

  /**
   * Tạo một texture lặp. Các texture cùng file dùng chung một ảnh và một bản trên GPU,
   * chỉ khác hệ số lặp. Trước khi ảnh tải xong, texture mang màu trung bình của ảnh.
   */
  _diffuse(name, repeatX = 1, repeatY = 1) {
    let entry = this._images.get(name);
    if (!entry) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = TEXTURE_AVERAGE_COLORS[name] || '#d8c0b0';
      ctx.fillRect(0, 0, 1, 1);
      entry = { source: new THREE.Source(canvas), variants: [], promise: null };
      this._images.set(name, entry);
    }
    const tex = new THREE.Texture();
    tex.source = entry.source;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace; // ảnh màu mã hoá sRGB; thiếu khai báo này màu mô bị nhạt
    tex.needsUpdate = true;
    entry.variants.push(tex);
    return tex;
  }

  _buildAllTextures() {
    return {
      // Các lớp thành ống: kích thước ô và hướng dán do WallLayerLooks + TissueShader quyết định
      serosa: this._diffuse('serosa'),
      esophagusAdventitia: this._diffuse('esophagus_adventitia'),
      bileAdventitia: this._drawBileAdventitia(),
      longitudinalMuscle: this._diffuse('longitudinal_muscle'),
      circularMuscle: this._diffuse('circular_muscle'),
      obliqueMuscle: this._diffuse('stomach_oblique'),
      gallbladderMuscle: this._diffuse('gallbladder_muscle'),
      submucosa: this._diffuse('submucosa'),
      brunnerGlands: this._diffuse('duodenum_brunner'),
      gastricMucosa: this._diffuse('mucosa'),
      circularFolds: this._diffuse('duodenum_kerckring'),
      velvetMucosa: this._diffuse('small_intestine_villi'),
      semilunarFolds: this._diffuse('colon_semilunar'),
      gallbladderMucosa: this._diffuse('gallbladder_honeycomb'),
      esophagusMucosa: this._diffuse('esophagus_squamous'),
      bileMucosa: this._drawBileMucosa(),

      // Tạng đặc và phúc mạc
      liver: this._diffuse('liver_parenchyma'),
      pancreas: this._diffuse('pancreas_lobular'),
      omentum: this._diffuse('greater_omentum'),

      // Vùng miệng và họng
      tongue: this._diffuse('tongue', 3, 3),
      pharynx: this._diffuse('pharynx', 2, 2),
      gingiva: this._diffuse('gingiva'),
      palate: this._diffuse('palate', 2, 2),
      teeth: this._diffuse('teeth'),
      salivaryGland: this._diffuse('salivary_gland'),
      bone: this._diffuse('bone')
    };
  }

  /** Canvas vẽ tay thành texture lặp. */
  _canvasTexture(draw) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    draw(canvas.getContext('2d'));
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  /** Vỏ xơ ngoài của ống mật. */
  _drawBileAdventitia() {
    return this._canvasTexture((ctx) => {
      ctx.fillStyle = '#6b7f5e';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = 'rgba(215, 230, 200, 0.45)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 40; i++) {
        const x = Math.random() * 256;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + (Math.random() - 0.5) * 25, 75, x + (Math.random() - 0.5) * 25, 175, x, 256);
        ctx.stroke();
      }
    });
  }

  /** Niêm mạc ống mật: các nếp dọc mảnh trên nền vàng mật. */
  _drawBileMucosa() {
    return this._canvasTexture((ctx) => {
      ctx.fillStyle = '#cf9f3d';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = 'rgba(110, 75, 15, 0.45)';
      ctx.lineWidth = 3;
      for (let x = 8; x < 256; x += 16) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + 4, 85, x - 4, 170, x, 256);
        ctx.stroke();
      }
    });
  }
}
