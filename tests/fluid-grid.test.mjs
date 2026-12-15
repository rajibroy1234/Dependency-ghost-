import test from 'node:test';
import assert from 'node:assert/strict';
import { FluidGrid } from '../src/FluidGrid.ts';

test('fluid injection produces finite velocity and dye after solver ticks', () => {
  const grid = new FluidGrid(32, 18);
  grid.inject(0.5, 0.5, 8, -4, 0.8);
  for (let i = 0; i < 20; i++) grid.step();
  assert.ok(grid.dyeAmount > 0, 'dye should spread to neighboring cells');
  for (const field of [grid.u, grid.v, grid.dye]) {
    for (const value of field) assert.ok(Number.isFinite(value), 'solver should not create NaN or Infinity');
  }
});

test('clearing fluid resets density and velocity fields', () => {
  const grid = new FluidGrid(24, 14);
  grid.inject(0.4, 0.6, 4, 2, 1);
  grid.clear();
  assert.equal(grid.dyeAmount, 0);
  assert.equal(grid.u.some(value => value !== 0), false);
  assert.equal(grid.v.some(value => value !== 0), false);
});

test('painted obstacles block dye injection, can be erased, and reset cleanly', () => {
  const grid = new FluidGrid(24, 14);
  grid.paintObstacle(0.5, 0.5);
  assert.equal(grid.isSolidAt(0.5, 0.5), true);
  grid.inject(0.5, 0.5, 5, 2, 1);
  const center = (12 + 1) + (24 + 2) * (7 + 1);
  assert.equal(grid.dye[center], 0);
  grid.paintObstacle(0.5, 0.5, true);
  assert.equal(grid.isSolidAt(0.5, 0.5), false);
  grid.clear();
  assert.equal(grid.solid.some(value => value !== 0), false);
});
