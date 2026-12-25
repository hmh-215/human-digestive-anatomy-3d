import * as THREE from 'three';
import { measureTubes, computeTubeCutField, levelCutAtCorners, buildCutTopology, buildCutLayerGeometry, cutVertexAttribute } from './CutawayGeometry.js?v=20261225_v51';
import { assignTubeUVs, createWallLooks, colonSections } from './WallLayerLooks.js?v=20261225_v51';
import { buildEpiploicFat } from './EpiploicFat.js?v=20261225_v51';
import { roundedSubdivide, fixRimNormals, joinRims, withoutTelescopedEnd, withoutFlippedFolds } from './SourceMeshRepair.js?v=20261225_v51';
import { tintStriatedMuscle } from './EsophagusMuscleTint.js?v=20261225_v51';

/**
 * StomachLayersBuilder.js (HollowOrganLayersBuilder)
 * Module 2: Builds concentric histological layers for all 6 hollow visceral organs:
 *   1. Stomach (Dạ dày - 6 layers)
 *   2. Duodenum (Tá tràng - 5 layers with Brunner's glands & Kerckring folds)
 *   3. Small Intestine (Ruột non - 5 layers with Auerbach plexus & Villi, tube-safe inset)
 *   4. Large Intestine / Colon (Đại tràng toàn khung - 5 layers merging Ascending, Transverse,
 *      Descending, Sigmoid, Appendix with Solidify inner-shell stripping for 100% outward normals)
 *   5. Gallbladder (Túi mật - 4 layers: Serosa/Fibrous, Muscularis, Lamina Propria, Honeycomb Mucosa)
 *   6. Esophagus (Thực quản - 5 layers: Adventitia, Longitudinal, Circular, Submucosa, Squamous Mucosa)
 *
 * Guarantees strict histological ordering from INSIDE to OUTSIDE:
 *   Mucosa (innermost, smallest radius) -> Submucosa -> Stratum Circulare -> Stratum Longitudinale -> Serosa (outermost, largest radius)
 */
// Cơ quan hình ống cuộn/gập: cắt theo trục lòng ống thay vì theo một mặt phẳng chung
const TUBE_CUT_ORGANS = new Set(['small_intestine', 'large_intestine', 'bile_duct', 'gallbladder_tree']);

// Tâm chỗ nối đại tràng lên - ngang và ngang - xuống trong file gốc (cm)
const COLON_CORNERS = [new THREE.Vector3(-7.5, 109.6, 2.9), new THREE.Vector3(8.3, 111.0, 2.6)];

export class StomachLayersBuilder {
  constructor(proceduralTextures) {
    this.proceduralTextures = proceduralTextures;
    this.organLayersMap = new Map();
    this.baseCenterMap = new Map();
    this.stomachWallMeshes = [];
    this.duodenumWallMeshes = [];
    this.smallIntestineWallMeshes = [];
    this.colonWallMeshes = [];
    this.gallbladderWallMeshes = [];
    this.bileDuctWallMeshes = [];
    this.esophagusWallMeshes = [];
    this.baseCenterWorld = new THREE.Vector3(0.688, 0.339, 0.206);
    this.cutSources = new Map(); // organId -> { geometry, measure, thickness, field, layersBySide }

    // Meshes in DigestiveSystem.glb that have a Blender Solidify inner duplicate shell (second half of vertices)
    this.solidifyMeshNames = new Set([
      'Ascending_colon',
      'Transverse_colon',
      'Descending_colon',
      'Sigmoid_colon',
      'Oesophagus'
    ]);

    // Direction/side multiplier for cutaway: 1.0 (default, discards vCutDist > 0) or -1.0 (opposite half)
    // Esophagus defaults to 1.0 which hides the anatomical left half (+X) as requested by user.
    this.organCutSides = {
      esophagus: 1.0,
      stomach: 1.0,
      duodenum: 1.0
    };
  }

  setOrganCutSide(organId, side = 1.0) {
    this.organCutSides[organId] = side;
    const meshes = this.organLayersMap.get(organId);
    if (meshes && meshes[0] && meshes[0].geometry.userData.cutTopology) {
      this._setOrganCut(organId, true);
    }
  }

  getOrganCutSide(organId) {
    return this.organCutSides[organId] !== undefined ? this.organCutSides[organId] : 1.0;
  }

  /**
   * Strips the Blender Solidify inner duplicate shell (vertices >= total/2) from meshes
   * like Ascending_colon, Transverse_colon, Descending_colon, Sigmoid_colon, and Oesophagus.
   * This ensures 100% of remaining vertices belong to the single-walled outer surface
   * with strictly OUTWARD-pointing normals, so subtracting `normal * d` always shrinks
   * inner layers (Mucosa < Submucosa < Stratum < Serosa) inward toward the lumen!
   */
  _extractOuterSurfaceGeometry(mesh) {
    const srcGeo = mesh.geometry;
    if (!srcGeo) return null;

    const posAttr = srcGeo.attributes.position;
    const normAttr = srcGeo.attributes.normal;
    const totalVerts = posAttr.count;
    const isSolidified = this.solidifyMeshNames.has(mesh.name) && (totalVerts % 2 === 0);

    if (!isSolidified) {
      const cloned = srcGeo.clone();
      if (!cloned.attributes.normal) {
        cloned.computeVertexNormals();
      }
      return cloned;
    }

    const half = totalVerts / 2;
    const newPositions = new Float32Array(half * 3);
    const newNormals = new Float32Array(half * 3);
    for (let i = 0; i < half; i++) {
      newPositions[i * 3]     = posAttr.getX(i);
      newPositions[i * 3 + 1] = posAttr.getY(i);
      newPositions[i * 3 + 2] = posAttr.getZ(i);
      if (normAttr) {
        newNormals[i * 3]     = normAttr.getX(i);
        newNormals[i * 3 + 1] = normAttr.getY(i);
        newNormals[i * 3 + 2] = normAttr.getZ(i);
      }
    }

    const newIndices = [];
    if (srcGeo.index) {
      const idxArr = srcGeo.index.array;
      for (let t = 0; t < idxArr.length; t += 3) {
        const a = idxArr[t];
        const b = idxArr[t + 1];
        const c = idxArr[t + 2];
        if (a < half && b < half && c < half) {
          newIndices.push(a, b, c);
        }
      }
    } else {
      for (let t = 0; t < half; t += 3) {
        newIndices.push(t, t + 1, t + 2);
      }
    }

    const cleanGeo = new THREE.BufferGeometry();
    cleanGeo.setAttribute('position', new THREE.BufferAttribute(newPositions, 3));
    if (normAttr) {
      cleanGeo.setAttribute('normal', new THREE.BufferAttribute(newNormals, 3));
    } else {
      cleanGeo.computeVertexNormals();
    }
    cleanGeo.setIndex(newIndices);
    fixRimNormals(cleanGeo);
    cleanGeo.computeBoundingBox();
    cleanGeo.computeBoundingSphere();
    return cleanGeo;
  }

  /**
   * Computes the longitudinal tube centerline X for the esophagus
   * using continuous 1D Gaussian weighting along Y.
   * This splits the esophagus along the longitudinal vertical axis (as shown in user illustration 1)
   * with 100% C^inf smoothness and zero jagged edges.
   */
  _computeEsophagusCutMidX(posAttr, stepY = 0.8) {
    const count = posAttr.count;
    const midX = new Float32Array(count);

    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < count; i++) {
      const y = posAttr.getY(i);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    const anchors = [];
    const radius = stepY * 1.5;
    for (let yg = minY; yg <= maxY; yg += stepY) {
      let localMinX = Infinity, localMaxX = -Infinity;
      let localCount = 0;
      for (let i = 0; i < count; i++) {
        const dy = Math.abs(posAttr.getY(i) - yg);
        if (dy < radius) {
          const x = posAttr.getX(i);
          if (x < localMinX) localMinX = x;
          if (x > localMaxX) localMaxX = x;
          localCount++;
        }
      }
      if (localCount >= 2) {
        anchors.push({ y: yg, x: 0.5 * (localMinX + localMaxX) });
      }
    }

    const sigma = stepY * 1.35;
    const twoSigmaSq = 2.0 * sigma * sigma;
    const cutoffSq = 9.0 * sigma * sigma;

    for (let i = 0; i < count; i++) {
      const qy = posAttr.getY(i);
      let weightSum = 0;
      let sumX = 0;
      for (let j = 0; j < anchors.length; j++) {
        const a = anchors[j];
        const dy = a.y - qy;
        const distSq = dy * dy;
        if (distSq < cutoffSq) {
          const w = Math.exp(-distSq / twoSigmaSq);
          weightSum += w;
          sumX += w * a.x;
        }
      }
      midX[i] = (weightSum > 1e-6) ? (sumX / weightSum) : posAttr.getX(i);
    }

    return midX;
  }

  /**
   * Computes the local 50% anterior-posterior tube centerline Z for each vertex
   * of a hollow segment using Continuous Gaussian Moving Least Squares (GMLS).
   * Unlike discrete voxel/bucket grids, continuous Gaussian kernel weighting guarantees
   * C^inf mathematical smoothness across every triangle, eliminating all jagged steps
   * and staircase quantization artifacts along the cutaway boundary!
   */
  _computeSubMeshCutMidZ(posAttr, cellSize = 0.9) {
    const count = posAttr.count;
    const midZ = new Float32Array(count);

    // 1. Collect dense landmark anchors on a fine 2D lattice
    const gridRes = cellSize;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    const anchors = [];
    const radiusSq = (gridRes * 1.5) * (gridRes * 1.5);
    for (let xg = minX; xg <= maxX; xg += gridRes) {
      for (let yg = minY; yg <= maxY; yg += gridRes) {
        let localMinZ = Infinity, localMaxZ = -Infinity;
        let localCount = 0;
        for (let i = 0; i < count; i++) {
          const dx = posAttr.getX(i) - xg;
          const dy = posAttr.getY(i) - yg;
          if (dx * dx + dy * dy < radiusSq) {
            const z = posAttr.getZ(i);
            if (z < localMinZ) localMinZ = z;
            if (z > localMaxZ) localMaxZ = z;
            localCount++;
          }
        }
        if (localCount >= 2) {
          anchors.push({ x: xg, y: yg, z: 0.5 * (localMinZ + localMaxZ) });
        }
      }
    }

    // 2. Continuous Gaussian Moving Least Squares evaluation
    const sigma = gridRes * 1.35;
    const twoSigmaSq = 2.0 * sigma * sigma;
    const cutoffSq = 9.0 * sigma * sigma; // 3-sigma cutoff

    for (let i = 0; i < count; i++) {
      const qx = posAttr.getX(i);
      const qy = posAttr.getY(i);
      let weightSum = 0;
      let sumZ = 0;

      for (let j = 0; j < anchors.length; j++) {
        const a = anchors[j];
        const distSq = (a.x - qx) * (a.x - qx) + (a.y - qy) * (a.y - qy);
        if (distSq < cutoffSq) {
          const w = Math.exp(-distSq / twoSigmaSq);
          weightSum += w;
          sumZ += w * a.z;
        }
      }

      midZ[i] = (weightSum > 1e-6) ? (sumZ / weightSum) : posAttr.getZ(i);
    }

    return midZ;
  }

  /**
   * Merges an array of Three.js Meshes into a single unified BufferGeometry
   * in their parent's local coordinate space, stripping any Solidify inner shells first.
   */
  _mergeMeshesToGeometry(meshes) {
    const positions = [];
    const normals = [];
    const indices = [];
    let vertexOffset = 0;

    meshes.forEach((m) => {
      if (!m || !m.geometry) return;
      m.updateMatrix();
      const g = this._extractOuterSurfaceGeometry(m);
      if (!g) return;
      g.applyMatrix4(m.matrix);
      if (!g.attributes.normal) {
        g.computeVertexNormals();
      }

      const posAttr = g.attributes.position;
      const normAttr = g.attributes.normal;
      const isAppendix = (m.name || '').toLowerCase().includes('appendix');
      const insetScale = isAppendix ? 0.22 : 1.0;

      for (let i = 0; i < posAttr.count; i++) {
        positions.push(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
        normals.push(
          normAttr.getX(i) * insetScale,
          normAttr.getY(i) * insetScale,
          normAttr.getZ(i) * insetScale
        );
      }

      if (g.index) {
        const idxArr = g.index.array;
        for (let i = 0; i < idxArr.length; i++) {
          indices.push(idxArr[i] + vertexOffset);
        }
      } else {
        for (let i = 0; i < posAttr.count; i++) {
          indices.push(i + vertexOffset);
        }
      }
      vertexOffset += posAttr.count;
    });

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    merged.setIndex(indices);
    joinRims(merged);
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    return merged;
  }

  /**
   * uv chiếu phẳng từ phía trước, chỉ còn dùng cho lưỡi, hầu và khẩu cái. Các mô khác xem TissueShader.
   */
  assignPlanarUVs(geo) {
    if (!geo.boundingBox) geo.computeBoundingBox();
    const { min, max } = geo.boundingBox;
    const pos = geo.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = (pos.getX(i) - min.x) / Math.max(0.001, max.x - min.x) * 2.2 + (pos.getZ(i) - min.z) / Math.max(0.001, max.z - min.z) * 0.85;
      uv[i * 2 + 1] = (pos.getY(i) - min.y) / Math.max(0.001, max.y - min.y) * 2.6;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }

  /**
   * Builds 5 concentric histological layers for the ENTIRE Large Intestine (Colon) frame
   * by merging the pure single-walled outer surfaces of Ascending, Transverse, Descending,
   * Sigmoid colon & Vermiform appendix.
   *
   * Strict concentric order from outside to inside:
   *   idx = 0: Serosa (outermost, d = 0.00 cm)
   *   idx = 1: Stratum Longitudinale & Taeniae Coli (d = 0.045 cm inward)
   *   idx = 2: Stratum Circulare (d = 0.090 cm inward)
   *   idx = 3: Submucosa (d = 0.135 cm inward)
   *   idx = 4: Mucosa (innermost, d = 0.180 cm inward)
   */
  createColonCompositeLayers(colonWallMeshes, taeniaMeshes, organsData, parentGroup) {
    if (!colonWallMeshes || colonWallMeshes.length === 0) return [];

    const baseWallGeo = this._mergeMeshesToGeometry(colonWallMeshes);

    // Hide original separate colon & taenia meshes so only the 5 concentric layers render without Z-fighting
    colonWallMeshes.forEach(m => { m.visible = false; });
    if (taeniaMeshes) {
      taeniaMeshes.forEach(m => { m.visible = false; });
    }

    const dummyMesh = new THREE.Mesh(baseWallGeo);
    dummyMesh.position.set(0, 0, 0);
    dummyMesh.rotation.set(0, 0, 0);
    dummyMesh.scale.set(1, 1, 1);
    parentGroup.add(dummyMesh);

    const layers = this.createLayers('large_intestine', dummyMesh, organsData, taeniaMeshes.map(m => m.geometry));
    parentGroup.remove(dummyMesh);

    // Túi thừa mạc nối bám dọc dải sán mạc nối và dải sán tự do, đi cùng lớp thanh mạc
    const fatRows = taeniaMeshes.filter(m => m.name !== 'Mesocolic_taenia').map(m => m.geometry);
    if (fatRows.length > 0 && layers.length > 0) {
      const colonGeo = this.cutSources.get('large_intestine').geometry;
      const epiploicGeo = buildEpiploicFat(fatRows, colonGeo, colonSections(colonGeo).hasFat);
      const epiploicMesh = new THREE.Mesh(epiploicGeo, new THREE.MeshStandardMaterial({ color: 0xe9bd55, roughness: 0.5, metalness: 0.02, side: THREE.DoubleSide }));
      epiploicMesh.name = 'colon_epiploic_appendages';
      epiploicMesh.castShadow = true;
      epiploicMesh.receiveShadow = true;
      epiploicMesh.userData = {
        ...layers[0].userData,
        isEpiploicAppendage: true,
        fullGeometry: epiploicGeo,
        wallLayerName: 'Túi thừa mạc nối (Appendices epiploicae)',
        wallLayerDesc: 'Các mẩu mỡ nhỏ nằm rải rác trên mặt tự do của đại tràng, không có ở manh tràng, ruột thừa và trực tràng',
        wallLayerColor: '#eab308'
      };

      // Group directly with Serosa layer (layers[0])
      layers[0].add(epiploicMesh);
      layers[0].userData.epiploicMesh = epiploicMesh;
      this.epiploicMesh = epiploicMesh;
    }

    return layers;
  }

  /**
   * Builds concentric layer meshes from a base hollow organ mesh.
   * @param {THREE.BufferGeometry[]} [taeniae] Lưới các dải sán, chỉ dùng cho đại tràng
   */
  createLayers(organId, baseMesh, organsData, taeniae = []) {
    if (!baseMesh) return [];

    // Strip any Blender Solidify inner shell (e.g. Oesophagus) so all normals point strictly outward
    let origGeo = this._extractOuterSurfaceGeometry(baseMesh);
    // Lưới gốc ít đỉnh (tá tràng 887, túi mật 363) được chia nhỏ và bo tròn để mặt cắt và viền ngoài không gãy cạnh
    while (origGeo.attributes.position.count < 2500) origGeo = roundedSubdivide(origGeo);
    origGeo.computeBoundingSphere();
    origGeo.computeBoundingBox();

    const localCenter = new THREE.Vector3();
    const localSize = new THREE.Vector3(8, 8, 8);
    if (origGeo.boundingBox) {
      origGeo.boundingBox.getCenter(localCenter);
      origGeo.boundingBox.getSize(localSize);
    }

    let organData = (organsData || []).find(o => o.id === organId);
    if (!organData && organId === 'bile_duct') {
      organData = {
        id: 'bile_duct',
        vietnameseName: 'Ống Dẫn Mật (Bile Duct)',
        wallLayers: [
          {
            id: 'bile_adventitia',
            name: 'Lớp 1: Vỏ Xơ Ngoài (Tunica Adventitia / Fibrosa)',
            latinName: 'Tunica Fibrosa Ductus Choledochi',
            layerOrder: 1,
            color: '#84cc16'
          },
          {
            id: 'bile_muscularis',
            name: 'Lớp 2: Lớp Cơ Trơn & Cơ Vòng Oddi (Tunica Muscularis & Sphincter Oddi)',
            latinName: 'Tunica Muscularis & Sphincter Oddi',
            layerOrder: 2,
            color: '#be123c'
          },
          {
            id: 'bile_submucosa',
            name: 'Lớp 3: Lớp Đệm Có Tuyến Nhầy (Lamina Propria & Glandulae Biliosae)',
            latinName: 'Lamina Propria Mucosae & Glandulae Biliosae',
            layerOrder: 3,
            color: '#e2e8f0'
          },
          {
            id: 'bile_mucosa',
            name: 'Lớp 4: Niêm Mạc Biểu Mô Trụ Đơn (Tunica Mucosa)',
            latinName: 'Tunica Mucosa Ductus Biliaris',
            layerOrder: 4,
            color: '#eab308'
          }
        ]
      };
    }
    const wallLayersDef = (organData && organData.wallLayers) || [];
    const count = wallLayersDef.length || (organId === 'stomach' ? 6 : 5);

    // Tube-safe maximum normal inset (in Z-Anatomy local centimeter units).
    // Because all meshes now have strictly OUTWARD normals:
    //   idx = 0 (Serosa/Adventitia) has inset = 0 (OUTERMOST, largest radius)
    //   ...
    //   idx = count - 1 (Mucosa) has inset = maxInset (INNERMOST, smallest radius)
    const safeMaxInsetMap = {
      stomach: 0.28,
      duodenum: 0.14,
      small_intestine: 0.035,
      large_intestine: 0.44,
      gallbladder_tree: 0.08,
      bile_duct: 0.042,
      esophagus: 0.12
    };
    const maxInset = safeMaxInsetMap[organId] !== undefined ? safeMaxInsetMap[organId] : 0.08;

    const insets = [];
    for (let i = 0; i < count; i++) {
      insets.push(i * (maxInset / Math.max(1, count - 1)));
    }

    const tex = this.proceduralTextures.getTextures();
    const measure = measureTubes(origGeo.attributes.position, origGeo.index);
    assignTubeUVs(origGeo, measure, organId);
    const looks = createWallLooks(organId, origGeo, measure, tex, taeniae);
    if (organId === 'esophagus') {
      looks.slice(1, 3).forEach(({ material }) => tintStriatedMuscle(material, origGeo.boundingBox)); // cơ dọc, cơ vòng
    }

    const organSysVecs = {
      stomach: new THREE.Vector3(12.0, 7.0, 7.0),
      duodenum: new THREE.Vector3(-4.0, -1.0, 8.0),
      small_intestine: new THREE.Vector3(0.0, -10.0, 11.0),
      large_intestine: new THREE.Vector3(0.0, -4.0, 3.0),
      gallbladder_tree: new THREE.Vector3(-8.0, 2.0, 12.0),
      bile_duct: new THREE.Vector3(-8.0, 2.0, 12.0),
      esophagus: new THREE.Vector3(2.0, 15.0, -4.0)
    };
    const sysVec = organSysVecs[organId] || new THREE.Vector3(0, 0, 5);

    const layerMeshes = [];

    wallLayersDef.forEach((layerDef, idx) => {
      const d = insets[idx] || 0;
      const geo = origGeo.clone();
      const posAttr = geo.attributes.position;
      const normAttr = geo.attributes.normal;

      if (d > 0) {
        for (let i = 0; i < posAttr.count; i++) {
          posAttr.setXYZ(
            i,
            posAttr.getX(i) - normAttr.getX(i) * d,
            posAttr.getY(i) - normAttr.getY(i) * d,
            posAttr.getZ(i) - normAttr.getZ(i) * d
          );
        }
      }

      const { material, field } = looks[idx];
      if (field) geo.setAttribute('tissueField', new THREE.BufferAttribute(field, 2));

      const mesh = new THREE.Mesh(geo, material);
      mesh.name = layerDef.id;
      mesh.renderOrder = -idx; // khi mở mặt cắt lớp trong nằm trước, vẽ trước để GPU bỏ qua phần bị che
      mesh.position.copy(baseMesh.position);
      mesh.rotation.copy(baseMesh.rotation);
      mesh.scale.copy(baseMesh.scale);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      mesh.userData = {
        organId: organId,
        organTitle: organData ? organData.vietnameseName : organId,
        isWallLayer: true,
        isStomachWallLayer: (organId === 'stomach'),
        wallLayerId: layerDef.id,
        wallLayerOrder: layerDef.layerOrder || (idx + 1),
        wallLayerIndex: idx,
        totalLayers: count,
        wallLayerName: layerDef.name,
        wallLayerColor: layerDef.color || '#e11d48',
        wallLayerThickness: layerDef.thickness || '',
        wallLayerDesc: layerDef.description || '',
        rawName: layerDef.name,
        fullGeometry: geo,
        localCenter: localCenter.clone(),
        localSize: localSize.clone(),
        initialPos: baseMesh.position.clone(),
        initialScale: baseMesh.scale.clone(),
        systemExplodeVec: sysVec.clone()
      };

      baseMesh.parent.add(mesh);
      layerMeshes.push(mesh);
    });

    baseMesh.visible = false;
    this.organLayersMap.set(organId, layerMeshes);
    this.cutSources.set(organId, {
      geometry: origGeo,
      measure,
      thickness: maxInset / Math.max(1, count - 1),
      field: null,
      layersBySide: new Map()
    });

    if (organId === 'stomach') {
      this.stomachWallMeshes = layerMeshes;
    } else if (organId === 'duodenum') {
      this.duodenumWallMeshes = layerMeshes;
    } else if (organId === 'small_intestine') {
      this.smallIntestineWallMeshes = layerMeshes;
    } else if (organId === 'large_intestine') {
      this.colonWallMeshes = layerMeshes;
    } else if (organId === 'gallbladder_tree') {
      this.gallbladderWallMeshes = layerMeshes;
    } else if (organId === 'bile_duct') {
      this.bileDuctWallMeshes = layerMeshes;
    } else if (organId === 'esophagus') {
      this.esophagusWallMeshes = layerMeshes;
    }

    return layerMeshes;
  }

  /**
   * Records the normalized world-space center of all hollow organs after masterRoot is scaled/positioned.
   */
  recordBaseCenterWorld(specificOrganId) {
    const organsToRecord = specificOrganId ? [specificOrganId] : Array.from(this.organLayersMap.keys());
    organsToRecord.forEach(organId => {
      const meshes = this.organLayersMap.get(organId);
      if (meshes && meshes.length > 0) {
        const m0 = meshes[0];
        m0.updateWorldMatrix(true, false);
        const box0 = new THREE.Box3().setFromObject(m0);
        const center = new THREE.Vector3();
        box0.getCenter(center);
        this.baseCenterMap.set(organId, center);
        if (organId === 'stomach') {
          this.baseCenterWorld.copy(center);
        }
      }
    });
  }

  getBaseCenter(organId) {
    return this.baseCenterMap.get(organId) || this.baseCenterWorld;
  }

  /**
   * Trường khoảng cách tới mặt cắt của một cơ quan (> 0 là nửa bị bỏ). Chỉ tính một lần.
   */
  _getCutField(organId) {
    const source = this.cutSources.get(organId);
    if (!source.field) {
      const geo = source.geometry;
      const pos = geo.attributes.position;
      if (TUBE_CUT_ORGANS.has(organId)) {
        source.field = computeTubeCutField(source.measure, pos, organId === 'large_intestine' ? this._computeSubMeshCutMidZ(pos, 0.7) : null);
        if (organId === 'large_intestine') levelCutAtCorners(source.field, pos, geo.index, COLON_CORNERS);
      } else {
        // Thực quản cắt đứng dọc (nửa trái/phải), các tạng còn lại cắt đứng ngang (nửa trước/sau)
        const isSagittal = organId === 'esophagus';
        const mid = isSagittal ? this._computeEsophagusCutMidX(pos, 0.75) : this._computeSubMeshCutMidZ(pos, organId === 'duodenum' ? 0.75 : 1.0);
        source.field = mid.map((m, i) => (isSagittal ? pos.getX(i) : pos.getZ(i)) - m);
      }
    }
    return source.field;
  }

  /**
   * Dựng (và nhớ lại) hình học đã cắt cho mọi lớp của một cơ quan.
   */
  prepareCutaway(organId) {
    const source = this.cutSources.get(organId);
    const meshes = this.organLayersMap.get(organId);
    if (!source || !meshes) return null;
    const side = this.getOrganCutSide(organId);
    if (!source.layersBySide.has(side)) {
      let { index } = source.geometry;
      if (organId === 'large_intestine') index = withoutTelescopedEnd(source.geometry, colonSections(source.geometry).isRectum);
      if (organId === 'small_intestine') index = withoutFlippedFolds(source.geometry, source.measure);
      const topology = buildCutTopology(index, this._getCutField(organId), side);
      const normals = source.geometry.attributes.normal;
      source.layersBySide.set(side, meshes.map(({ userData: { fullGeometry } }) => {
        const geometry = buildCutLayerGeometry(fullGeometry, topology, source.thickness, normals);
        const { tissueField } = fullGeometry.attributes;
        if (tissueField) geometry.setAttribute('tissueField', cutVertexAttribute(geometry, tissueField));
        return geometry;
      }));
    }
    return source.layersBySide.get(side);
  }

  /** Dựng sẵn mặt cắt trong lúc trình duyệt rảnh, mỗi lượt một cơ quan. */
  prewarmCutaways() {
    const queue = Array.from(this.cutSources.keys());
    const schedule = window.requestIdleCallback
      ? (cb) => window.requestIdleCallback(cb, { timeout: 250 })
      : (cb) => setTimeout(cb, 60);
    const next = () => {
      const organId = queue.shift();
      if (!organId) return;
      this.prepareCutaway(organId);
      if (organId === 'large_intestine' && this.epiploicMesh) this._getEpiploicCutGeometry();
      schedule(next);
    };
    schedule(next);
  }

  /**
   * Mỗi túi thừa mạc nối ở lại hoặc bị bỏ nguyên cả mẩu, theo chỗ nó bám trên thanh mạc.
   */
  _getEpiploicCutGeometry() {
    const side = this.getOrganCutSide('large_intestine');
    const cache = this.epiploicMesh.userData.cutBySide || (this.epiploicMesh.userData.cutBySide = new Map());
    if (!cache.has(side)) {
      const full = this.epiploicMesh.userData.fullGeometry;
      const wall = this._getCutField('large_intestine');
      const field = Float32Array.from(full.userData.anchors, v => wall[v]);
      cache.set(side, buildCutLayerGeometry(full, buildCutTopology(full.index, field, side), 0, full.attributes.normal));
    }
    return cache.get(side);
  }

  _setOrganCut(organId, isCut) {
    const meshes = this.organLayersMap.get(organId);
    const cutGeometries = isCut ? this.prepareCutaway(organId) : null;
    meshes.forEach((mesh, idx) => {
      mesh.geometry = cutGeometries ? cutGeometries[idx] : mesh.userData.fullGeometry;
    });
    if (organId === 'large_intestine' && this.epiploicMesh) {
      this.epiploicMesh.geometry = isCut ? this._getEpiploicCutGeometry() : this.epiploicMesh.userData.fullGeometry;
    }
  }

  /**
   * Bật/tắt mặt cắt dọc 50%: cơ quan đang chọn, hoặc mọi tạng rỗng khi xem toàn hệ thống.
   */
  updateClipping(selectedOrganId, isCutawayOpen) {
    this.organLayersMap.forEach((meshes, organId) => {
      const isTarget = !selectedOrganId || selectedOrganId === organId ||
        (selectedOrganId === 'gallbladder_tree' && organId === 'bile_duct');
      this._setOrganCut(organId, Boolean(isCutawayOpen && isTarget));
    });
  }
}
