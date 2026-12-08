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
