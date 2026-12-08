const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('child-friendly mode is an unchecked, persisted launch preference', () => {
  const html = read('index.html');
  const core = read('js/silicon-run-core.js');

  const checkbox = html.match(/<input id="childModeToggle" type="checkbox"[^>]*>/);
  assert(checkbox, 'Launch menu must expose the child-friendly checkbox');
  assert(!/\bchecked\b/.test(checkbox[0]), 'Child-friendly mode must remain opt-in by default');
  assert.match(core, /childMode:value\.childMode===true/);
  assert.match(core, /userPreferences\.childMode=childModeEnabled/);
  assert.match(core, /tutorial=!!tutorial\|\|childModeEnabled/);
});

test('child run uses only oxide, coating, and soft-bake before delivery', () => {
  const core = read('js/silicon-run-core.js');
  const parallel = read('js/parallel-wafer-runtime.js');
  const stageList = core.match(/const CHILD_STAGES=\[([^\]]+)\]/);
  const transition = parallel.match(/function nextFabricationStage\(index\)\{[^}]+\}/);

  assert(stageList, 'Core must define the child-mode stage sequence');
  assert(transition, 'Parallel wafer runtime must define the stage transition');
  assert.deepEqual(stageList[1].split(',').map(Number), [1, 2, 3]);

  const sandbox = {};
  vm.runInNewContext(`
    let childModeEnabled = true;
    const CHILD_STAGES = [${stageList[1]}];
    const stations = Array.from({ length: 11 });
    ${transition[0]}
    globalThis.nextFabricationStage = nextFabricationStage;
    globalThis.setChildMode = value => { childModeEnabled = value; };
  `, sandbox);

  assert.deepEqual([1, 2, 3].map(index => sandbox.nextFabricationStage(index)), [2, 3, 11]);
  sandbox.setChildMode(false);
  assert.deepEqual([1, 2, 3].map(index => sandbox.nextFabricationStage(index)), [2, 3, 4]);
  assert.match(parallel, /childModeEnabled&&st\.metric>=station\.metric\.target/);
  assert.match(parallel, /control\.key,control\.target/);
});
