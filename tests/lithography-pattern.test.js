const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function createCanvas() {
  const operations = [];
  const context = {
    fillRect: (...args) => operations.push(['fillRect', ...args]),
    strokeRect: (...args) => operations.push(['strokeRect', ...args]),
    clearRect: (...args) => operations.push(['clearRect', ...args]),
    beginPath: () => operations.push(['beginPath']),
    arc: (...args) => operations.push(['arc', ...args]),
    stroke: () => operations.push(['stroke']),
    moveTo: (...args) => operations.push(['moveTo', ...args]),
    lineTo: (...args) => operations.push(['lineTo', ...args])
  };
  return { operations, canvas: { getContext: () => context } };
}

test('photomask chrome and exposure textures change with the selected device pattern', () => {
  const core = fs.readFileSync(path.join(ROOT, 'js', 'silicon-run-core.js'), 'utf8');
  const start = core.indexOf('let _waferDieTexture=');
  const end = core.indexOf('function createFlatWaferGeometry(', start);
  assert(start >= 0 && end > start, 'Photomask texture helpers should be present in the core runtime');

  const canvases = [];
  class CanvasTexture {
    constructor(image) {
      this.image = image;
    }
  }
  const sandbox = {
    document: {
      createElement: () => {
        const result = createCanvas();
        canvases.push(result);
        return result.canvas;
      }
    },
    THREE: { CanvasTexture, SRGBColorSpace: 'srgb', LinearFilter: 'linear' },
    state: { pattern: 'Logic grid' }
  };
  vm.runInNewContext(`${core.slice(start, end)}\nthis.photomaskTextures = photomaskTextures;`, sandbox);

  const snapshots = ['Logic grid', 'Memory array', 'Sensor rings'].map(pattern => {
    const textures = sandbox.photomaskTextures(pattern);
    return {
      textures,
      chrome: JSON.stringify(textures.chrome.image === canvases[0].canvas ? canvases[0].operations : []),
      exposure: JSON.stringify(textures.exposure.image === canvases[1].canvas ? canvases[1].operations : [])
    };
  });

  assert(snapshots.every(snapshot => snapshot.textures.chrome === snapshots[0].textures.chrome));
  assert(snapshots.every(snapshot => snapshot.textures.exposure === snapshots[0].textures.exposure));
  assert.equal(new Set(snapshots.map(snapshot => snapshot.chrome)).size, 3);
  assert.equal(new Set(snapshots.map(snapshot => snapshot.exposure)).size, 3);

  const before = snapshots[2].chrome;
  sandbox.photomaskTextures('Sensor rings');
  assert.equal(JSON.stringify(canvases[0].operations), before, 'Repeated pattern selection should not redraw the reticle');
});
