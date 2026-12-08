const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

test('machine control labels wrap inside fixed-size instrument housings', () => {
  const core = fs.readFileSync(path.join(ROOT, 'js', 'silicon-run-core.js'), 'utf8');
  const start = core.indexOf('function wrapControlLabelText(');
  const end = core.indexOf('function addControlScaleLabel(', start);
  assert(start >= 0 && end > start, 'The bounded control-label helper should be present');

  const drawnLines = [];
  let font = '';
  const context = {
    measureText: text => ({ width: text.length * Number(font.match(/(\d+)px/)?.[1] || 12) * .56 }),
    fillText: (text, x, y, maxWidth) => drawnLines.push({ text, maxWidth })
  };
  class CanvasTexture {
    constructor(image) { this.image = image; }
  }
  class Mesh {
    constructor(geometry, material) {
      this.geometry = geometry;
      this.material = material;
      this.userData = {};
    }
  }
  class PlaneGeometry {
    constructor(width, height) {
      this.width = width;
      this.height = height;
    }
  }
  const sandbox = {
    document: { createElement: () => ({ getContext: () => context }) },
    THREE: {
      CanvasTexture,
      LinearFilter: 'linear',
      SRGBColorSpace: 'srgb',
      PlaneGeometry,
      MeshBasicMaterial: class { constructor(options) { Object.assign(this, options); } },
      Mesh
    }
  };
  Object.defineProperty(context, 'font', {
    get: () => font,
    set: value => { font = value; }
  });
  vm.runInNewContext(`${core.slice(start, end)}\nthis.controlLabelMesh = controlLabelMesh;`, sandbox);

  const label = sandbox.controlLabelMesh('Accumulated UV dose · mJ/cm²', '#c9e1e9', .2, .105, 11, 3);
  assert.equal(label.geometry.width, .2, 'The label mesh must stay within its assigned width');
  assert.equal(label.geometry.height, .105, 'The label mesh must stay within its assigned height');
  assert.equal(label.userData.fitLines.join(' ').replace(/\s+/g, ' '), 'ACCUMULATED UV DOSE · MJ/CM²');
  assert(label.userData.fitLines.length > 1, 'Long labels should wrap instead of overlapping adjacent controls');
  assert(drawnLines.every(line => line.maxWidth <= 496), 'Canvas text must be drawn within the inset label footprint');

  const increments = sandbox.controlScaleRowMesh(['TMAH 2.38%', 'KOH 5%', 'DI water only'], '#c9e1e9', .66, .12, 12, 3);
  assert.equal(increments.geometry.width, .66, 'Increment labels must use the full, bounded scale row');
  assert.equal(increments.geometry.height, .12);
  const incrementText=increments.userData.fitLines.join(' ').replace(/\s+/g,' ');
  assert(incrementText.includes('TMAH 2.38%')&&incrementText.includes('KOH 5%')&&incrementText.includes('DI WATER ONLY'),
    'Wrapped scale labels must retain all three increments');

  assert(core.includes('makeControlHousing(parent,c,x,y,z,color,width=.72,height=.56)'),
    'Standard machine inputs should use the shared instrument housing');
  assert(core.includes('makeControlHousing(panel,spec,position.x,position.y,position.z,color,.54,.50)'),
    'Spin-coater inputs should use the shared instrument housing');
  assert(core.includes('makeControlHousing(controlGroup,spec,dialPosition.x,dialPosition.y,dialPosition.z'),
    'Furnace inputs should use the shared instrument housing');
});

test('static batching combines matching opaque meshes and preserves interactive and textured meshes', () => {
  const core = fs.readFileSync(path.join(ROOT, 'js', 'silicon-run-core.js'), 'utf8');
  const start = core.indexOf('function batchStaticMeshesByMaterial(');
  const end = core.indexOf('function canvasTexture(', start);
  assert(start >= 0 && end > start, 'The static batching helper should be present');

  class BufferAttribute {
    constructor(array, itemSize) {
      this.array = array;
      this.itemSize = itemSize;
      this.count = array.length / itemSize;
    }
  }
  class BufferGeometry {
    constructor() {
      this.attributes = {};
      this.groups = [];
      this.morphAttributes = {};
      this.index = null;
    }
    setAttribute(name, attribute) { this.attributes[name] = attribute; }
    computeBoundingBox() {}
    computeBoundingSphere() {}
    computeVertexNormals() {}
    dispose() { this.disposed = true; }
  }
  class Vector3 {
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    applyMatrix4(matrix) {
      const e = matrix.elements;
      this.set(e[0] * this.x + e[4] * this.y + e[8] * this.z + e[12],
        e[1] * this.x + e[5] * this.y + e[9] * this.z + e[13],
        e[2] * this.x + e[6] * this.y + e[10] * this.z + e[14]);
      return this;
    }
    applyNormalMatrix() { return this; }
  }
  class Matrix3 {
    getNormalMatrix() { return this; }
  }
  class Matrix4 {
    constructor() {
      this.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    }
    copy(matrix) { this.elements = [...matrix.elements]; return this; }
    invert() {
      this.elements[12] *= -1;
      this.elements[13] *= -1;
      this.elements[14] *= -1;
      return this;
    }
    multiply(matrix) {
      this.elements[12] += matrix.elements[12];
      this.elements[13] += matrix.elements[13];
      this.elements[14] += matrix.elements[14];
      return this;
    }
    multiplyMatrices(a, b) {
      this.copy(a);
      this.elements[12] += b.elements[12];
      this.elements[13] += b.elements[13];
      this.elements[14] += b.elements[14];
      return this;
    }
  }
  class Mesh {
    constructor(geometry, material) {
      this.isMesh = true;
      this.geometry = geometry;
      this.material = material;
      this.position = new Vector3().set(0, 0, 0);
      this.matrix = new Matrix4();
      this.matrixWorld = new Matrix4();
      this.matrixAutoUpdate = true;
      this.userData = {};
      this.children = [];
      this.visible = true;
      this.castShadow = true;
      this.receiveShadow = true;
      this.renderOrder = 0;
      this.frustumCulled = true;
      this.layers = { mask: 1 };
    }
    updateMatrix() {
      this.matrix.elements[12] = this.position.x;
      this.matrix.elements[13] = this.position.y;
      this.matrix.elements[14] = this.position.z;
    }
    updateWorldMatrix(updateParents, updateChildren) {
      if (updateParents && this.parent?.updateWorldMatrix) this.parent.updateWorldMatrix(true, false);
      if (this.matrixAutoUpdate) this.updateMatrix();
      if (this.parent?.matrixWorld) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      else this.matrixWorld.copy(this.matrix);
      if (updateChildren) this.children.forEach(child => child.updateWorldMatrix?.(false, true));
    }
  }
  class Group {
    constructor() {
      this.children = [];
      this.position = new Vector3().set(0, 0, 0);
      this.matrix = new Matrix4();
      this.matrixWorld = new Matrix4();
      this.matrixAutoUpdate = true;
    }
    add(object) { this.children.push(object); object.parent = this; }
    remove(object) {
      this.children = this.children.filter(child => child !== object);
      object.parent = null;
    }
    traverse(callback) {
      callback(this);
      this.children.forEach(child => child.traverse ? child.traverse(callback) : callback(child));
    }
    updateMatrix() {
      this.matrix.elements[12] = this.position.x;
      this.matrix.elements[13] = this.position.y;
      this.matrix.elements[14] = this.position.z;
    }
    updateWorldMatrix(updateParents, updateChildren) {
      if (updateParents && this.parent?.updateWorldMatrix) this.parent.updateWorldMatrix(true, false);
      if (this.matrixAutoUpdate) this.updateMatrix();
      if (this.parent?.matrixWorld) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      else this.matrixWorld.copy(this.matrix);
      if (updateChildren) this.children.forEach(child => child.updateWorldMatrix?.(false, true));
    }
  }
  const color = hex => ({ getHex: () => hex, getHexString: () => hex.toString(16).padStart(6, '0') });
  const material = () => ({
    type: 'MeshStandardMaterial',
    color: color(0x243846),
    emissive: color(0),
    roughness: .5,
    metalness: .1,
    emissiveIntensity: 0,
    opacity: 1,
    transparent: false,
    side: 0,
    depthWrite: true,
    colorWrite: true,
    toneMapped: true,
    alphaTest: 0,
    wireframe: false
  });
  const geometry = x => {
    const result = new BufferGeometry();
    result.groups = [{ start: 0, count: 3, materialIndex: 0 }];
    result.attributes.position = new BufferAttribute(new Float32Array([x, 0, 0, x + 1, 0, 0, x, 1, 0]), 3);
    result.attributes.normal = new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3);
    result.attributes.uv = new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1]), 2);
    return result;
  };
  const parent = new Group();
  const first = new Mesh(geometry(0), material());
  const second = new Mesh(geometry(2), material());
  const interactive = new Mesh(geometry(4), material());
  interactive.userData.interactive = true;
  const textured = new Mesh(geometry(6), { ...material(), map: {} });
  const transparent = new Mesh(geometry(8), { ...material(), transparent: true });
  interactive.castShadow = textured.castShadow = transparent.castShadow = false;
  [first, second, interactive, textured, transparent].forEach(mesh => parent.add(mesh));

  const sandbox = { THREE: { BufferGeometry, BufferAttribute, Vector3, Matrix3, Matrix4, Mesh } };
  vm.runInNewContext(`${core.slice(start, end)}\nthis.batchStaticMeshesByMaterial = batchStaticMeshesByMaterial;`, sandbox);
  const beforeCasters = parent.children.filter(mesh => mesh.castShadow).length;
  const result = sandbox.batchStaticMeshesByMaterial(parent);
  const batches = parent.children.filter(mesh => mesh.userData?.staticBatch);

  assert.equal(result.sourceMeshesRemoved, 2);
  assert.equal(result.mergedMeshes, 1);
  assert.equal(result.callsSaved, 1);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].geometry.attributes.position.count, 6);
  assert.equal(parent.children.includes(interactive), true, 'Interactive controls must remain individual meshes');
  assert.equal(parent.children.includes(textured), true, 'Mapped readouts must remain individual meshes');
  assert.equal(parent.children.includes(transparent), true, 'Transparent parts must remain individual meshes');
  assert.equal(beforeCasters, 2);
  assert.equal(parent.children.filter(mesh => mesh.castShadow).length, 1, 'Merging should reduce shadow-caster objects');

  const nestedParent = new Group();
  const left = new Group(), right = new Group();
  left.position.x = 10;
  right.position.x = 20;
  const nestedFirst = new Mesh(geometry(0), material());
  const nestedSecond = new Mesh(geometry(2), material());
  left.add(nestedFirst);
  right.add(nestedSecond);
  nestedParent.add(left);
  nestedParent.add(right);
  const nestedResult = sandbox.batchStaticMeshesByMaterial(nestedParent, {
    includeMeshes: [nestedFirst, nestedSecond],
    transformToParent: true
  });
  const nestedBatch = nestedParent.children.find(mesh => mesh.userData?.staticBatch);
  assert.equal(nestedResult.callsSaved, 1, 'Matching static meshes can batch across separate model subgroups');
  assert.equal(nestedBatch.geometry.attributes.position.array[0], 10);
  assert.equal(nestedBatch.geometry.attributes.position.array[9], 22,
    'Cross-subgroup batching must bake each source transform into the merged geometry');
});

test('shadow casting is limited to substantial opaque geometry', () => {
  const core = fs.readFileSync(path.join(ROOT, 'js', 'silicon-run-core.js'), 'utf8');
  const start = core.indexOf('function shouldCastStructuralShadow(');
  const end = core.indexOf('\nfunction mesh(', start);
  assert(start >= 0 && end > start, 'The structural shadow policy should be present');
  const sandbox = {};
  vm.runInNewContext(`${core.slice(start, end)}\nthis.shouldCastStructuralShadow = shouldCastStructuralShadow;`, sandbox);
  const boxGeometry = (width, height, depth) => ({
    type: 'BoxGeometry',
    parameters: { width, height, depth }
  });
  const material = overrides => ({
    transparent: false,
    opacity: 1,
    map: null,
    emissive: { getHex: () => 0 },
    emissiveIntensity: 0,
    ...overrides
  });

  assert.equal(sandbox.shouldCastStructuralShadow(boxGeometry(1, 1, 1), material({})), true);
  assert.equal(sandbox.shouldCastStructuralShadow(boxGeometry(.1, .1, .1), material({})), false);
  assert.equal(sandbox.shouldCastStructuralShadow(boxGeometry(.08, .08, 2), material({})), false);
  assert.equal(sandbox.shouldCastStructuralShadow(boxGeometry(1, 1, 1), material({ transparent: true })), false);
  assert.equal(sandbox.shouldCastStructuralShadow(boxGeometry(1, 1, 1), material({ opacity: .5 })), false);
});
