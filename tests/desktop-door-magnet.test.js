const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function createDesktopDoorHarness(amount) {
  const source = fs.readFileSync(path.join(ROOT, 'js', 'design-world-runtime.js'), 'utf8');
  const start = source.indexOf('const v812UpdateDoors=updateDoors;');
  const end = source.indexOf('const v811PhysicalSystem=', start);
  assert(start >= 0 && end > start, 'Desktop door update wrapper should be present');

  const station = {
    state: 'loadedDoorOpen',
    doorAmount: amount,
    doorTarget: 0,
    doorManual: false
  };
  const machine = {
    kind: 'fabrication',
    door: { rotation: { y: 0 } },
    doorMaxAngle: Math.PI / 2
  };
  const sandbox = {
    Math,
    DOOR_MAGNET_ANGLE: 5 / 90,
    clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    renderer: { xr: { isPresenting: false } },
    status: [station],
    machines: [null, machine],
    phys: { doorVelocities: [0] },
    desktopDoorGrab: null,
    updateDoors: () => {},
    isDoorWithinMagnetDistance: () => false,
    updateCarriageCollider: () => {},
    completeStage: () => {}
  };
  vm.runInNewContext(source.slice(start, end), sandbox);
  return { station, updateDoors: sandbox.updateDoors };
}

test('desktop door only magnetically pulls within five degrees of closed', () => {
  const fullyOpen = createDesktopDoorHarness(1.5);
  const sixDegreesOpen = createDesktopDoorHarness(6 / 90 * 1.5);
  const fourDegreesOpen = createDesktopDoorHarness(4 / 90 * 1.5);

  for (let frame = 0; frame < 60; frame++) {
    fullyOpen.updateDoors(1 / 60);
    sixDegreesOpen.updateDoors(1 / 60);
  }
  assert.equal(fullyOpen.station.doorAmount, 1.5, 'An uncommanded fully open door should stay open');
  assert.equal(sixDegreesOpen.station.doorAmount, 6 / 90 * 1.5, 'Door outside the latch zone should stay open');

  for (let frame = 0; frame < 60; frame++) fourDegreesOpen.updateDoors(1 / 60);
  assert.equal(fourDegreesOpen.station.doorAmount, 0, 'Magnetic attraction should finish closing inside the latch zone');
});
