const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'cleanroom-lod.js'), 'utf8');

class SphereGeometry {
  constructor(radius, widthSegments, heightSegments, phiStart = 0, phiLength = Math.PI * 2, thetaStart = 0, thetaLength = Math.PI) {
    this.type = 'SphereGeometry';
    this.parameters = { radius, widthSegments, heightSegments, phiStart, phiLength, thetaStart, thetaLength };
    const count = widthSegments * heightSegments;
    const array = new Float32Array(count * 3);
    for (let i = 0; i < array.length; i++) array[i] = i / array.length;
    this.attributes = { position: { array, count } };
    this.groups = [];
    this.morphAttributes = {};
    this.index = null;
  }
  dispose() {}
}

function createSceneObject(children = []) {
  return {
    children,
    traverse(callback) {
      callback(this);
      this.children.forEach(child => child.traverse ? child.traverse(callback) : callback(child));
    }
  };
}

test('machine LOD swaps eligible geometry by distance and preserves interactive or modified geometry', () => {
  const scene = createSceneObject();
  const group = createSceneObject();
  const geometry = new SphereGeometry(1, 24, 16);
  const hull = { isMesh: true, geometry, position: { y: 1 }, userData: {}, children: [], visible: true };
  const interactiveGeometry = new SphereGeometry(1, 24, 16);
  const interactive = {
    isMesh: true,
    geometry: interactiveGeometry,
    position: { y: 1 },
    userData: { interactive: true },
    children: []
  };
  const modifiedGeometry = new SphereGeometry(1, 24, 16);
  modifiedGeometry.attributes.position.array[0] += 1;
  const modified = { isMesh: true, geometry: modifiedGeometry, position: { y: 1 }, userData: {}, children: [] };
  group.children.push(hull, interactive, modified);
  scene.children.push(group);

  const sandbox = {
    THREE: { SphereGeometry },
    scene,
    machines: [{ kind: 'fabrication', index: 0, group, world: { x: 0, z: 0 }, modelHull: hull }],
    player: { position: { x: 0, z: 0 } },
    status: [],
    designWorld: { active: false },
    performance: { now: () => 1000 },
    Math, Array, Object, Set, Map, WeakMap, Number
  };
  vm.runInNewContext(source, sandbox);
  sandbox.CleanroomLOD.init();

  sandbox.player.position.x = 15;
  sandbox.CleanroomLOD.update(1100);
  assert.equal(hull.geometry.parameters.widthSegments, 12, 'mid LOD should use a lower-segment sphere');

  sandbox.player.position.x = 30;
  sandbox.CleanroomLOD.update(1200);
  assert.equal(hull.geometry.parameters.widthSegments, 6, 'far LOD should use the coarsest sphere');
  assert.equal(hull.visible, true, 'the hull silhouette should remain visible');
  assert.equal(interactive.geometry, interactiveGeometry, 'interactive geometry must not be replaced');
  assert.equal(modified.geometry, modifiedGeometry, 'geometry with baked/custom vertex edits must not be replaced');

  sandbox.player.position.x = 0;
  sandbox.CleanroomLOD.update(1300);
  assert.equal(hull.geometry, geometry, 'near LOD should restore the original geometry');
});

test('machine chamber lights stay in the shader set and restore animated intensity in Near LOD', () => {
  const scene = createSceneObject();
  const group = createSceneObject();
  const geometry = new SphereGeometry(1, 24, 16);
  const hull = { isMesh: true, geometry, position: { y: 1 }, userData: {}, children: [], visible: true };
  const light = {
    isPointLight: true,
    intensity: 2,
    visible: true,
    userData: {},
    position: { y: 2, z: 0 },
    children: []
  };
  group.children.push(hull, light);
  scene.children.push(group);

  const sandbox = {
    THREE: { SphereGeometry },
    scene,
    machines: [{ kind: 'fabrication', index: 0, group, world: { x: 0, z: 0 }, modelHull: hull }],
    player: { position: { x: 0, z: 0 } },
    status: [],
    designWorld: { active: false },
    performance: { now: () => 1000 },
    animateEffects: () => { light.intensity = 3; },
    Math, Array, Object, Set, Map, WeakMap, Number
  };
  vm.runInNewContext(source, sandbox);
  sandbox.CleanroomLOD.init();

  sandbox.player.position.x = 15;
  sandbox.CleanroomLOD.update(1100);
  sandbox.animateEffects(0, 0.016);
  assert.equal(light.visible, true, 'the point light must remain visible outside Near LOD');
  assert.equal(light.intensity, 0, 'the point light must not illuminate outside Near LOD');
  assert.equal(light.userData.cleanroomLodIntensity, 3, 'the current animated intensity must be retained');

  sandbox.player.position.x = 0;
  sandbox.CleanroomLOD.update(1200);
  sandbox.animateEffects(0, 0.016);
  assert.equal(light.visible, true);
  assert.equal(light.intensity, 3, 'Near LOD must restore the latest animated intensity');
});

test('small static label batches hide only at Far LOD and restore in Mid and Near', () => {
  const scene = createSceneObject();
  const group = createSceneObject();
  const hull = { isMesh: true, geometry: null, position: { y: 1 }, userData: {}, children: [], visible: true };
  const detailLabels = {
    isMesh: true,
    geometry: null,
    position: { y: 2 },
    userData: { lodLabelBatch: 'detail' },
    children: [],
    visible: true
  };
  group.children.push(hull, detailLabels);
  scene.children.push(group);

  const sandbox = {
    THREE: { SphereGeometry },
    scene,
    machines: [{ kind: 'fabrication', index: 0, group, world: { x: 0, z: 0 }, modelHull: hull }],
    player: { position: { x: 0, z: 0 } },
    status: [],
    designWorld: { active: false },
    performance: { now: () => 1000 },
    Math, Array, Object, Set, Map, WeakMap, Number
  };
  vm.runInNewContext(source, sandbox);
  sandbox.CleanroomLOD.init();
  assert.equal(detailLabels.visible, true, 'Near LOD should show small labels');

  sandbox.player.position.x = 15;
  sandbox.CleanroomLOD.update(1100);
  assert.equal(detailLabels.visible, true, 'Mid LOD should retain small labels');

  sandbox.player.position.x = 30;
  sandbox.CleanroomLOD.update(1200);
  assert.equal(detailLabels.visible, false, 'Far LOD should hide small labels');

  sandbox.player.position.x = 0;
  sandbox.CleanroomLOD.update(1300);
  assert.equal(detailLabels.visible, true, 'Returning to Near LOD should restore labels');
});

test('LOD automatically selects Quest thresholds for active XR or a Quest browser', () => {
  const scene = createSceneObject();
  const renderer = { xr: { isPresenting: false } };
  const navigator = { userAgent: 'Desktop Browser' };
  const sandbox = {
    THREE: { SphereGeometry },
    scene,
    machines: [],
    player: { position: { x: 0, z: 0 } },
    status: [],
    designWorld: { active: false },
    renderer,
    navigator,
    performance: { now: () => 1000 },
    Math, Array, Object, Set, Map, WeakMap, Number
  };
  vm.runInNewContext(source, sandbox);
  sandbox.CleanroomLOD.init();
  assert.equal(sandbox.CleanroomLOD.getStats().profile, 'desktop');

  renderer.xr.isPresenting = true;
  sandbox.CleanroomLOD.update(1100);
  assert.equal(sandbox.CleanroomLOD.getStats().profile, 'quest');

  renderer.xr.isPresenting = false;
  navigator.userAgent = 'OculusBrowser';
  sandbox.CleanroomLOD.update(1200);
  assert.equal(sandbox.CleanroomLOD.getStats().profile, 'quest');

  navigator.userAgent = 'Desktop Browser';
  sandbox.CleanroomLOD.update(1300);
  assert.equal(sandbox.CleanroomLOD.getStats().profile, 'desktop');
});
