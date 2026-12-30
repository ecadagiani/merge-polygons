import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Feature, MultiPolygon } from 'geojson';
import packageJson from '../package.json' with { type: 'json' };

const { version } = packageJson;

const CLI = fileURLToPath(new URL('../dist/index.js', import.meta.url));
// two squares, 800 m apart
// prettier-ignore
const INPUT = JSON.stringify({
  type: 'Feature',
  properties: {},
  geometry: {
    type: 'MultiPolygon',
    coordinates: [
      [[[0, 45], [0.01, 45], [0.01, 45.01], [0, 45.01], [0, 45]]],
      [[[0.02, 45], [0.03, 45], [0.03, 45.01], [0.02, 45.01], [0.02, 45]]],
    ],
  },
});
// two triangles that share a corner: 4.9 km between their other corners at the bottom, 5.1 km at the top
// prettier-ignore
const TRIANGLES = JSON.stringify({
  type: 'Feature',
  properties: {},
  geometry: {
    type: 'MultiPolygon',
    coordinates: [
      [[[0, 0], [0.022, 0.015], [-0.001, 0.03], [0, 0]]],
      [[[0.022, 0.015], [0.044, 0], [0.045, 0.03], [0.022, 0.015]]],
    ],
  },
});

describe('merge-polygons command', () => {
  let folder: string;

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'merge-polygons-'));
    fs.writeFileSync(path.join(folder, 'input.geojson'), INPUT);
  });

  afterEach(() => {
    fs.rmSync(folder, { recursive: true });
  });

  it('should write the result to output.geojson by default', () => {
    const { status } = spawnSync(process.execPath, [CLI, '-i', 'input.geojson'], { cwd: folder });

    assert.equal(status, 0);
    assert.equal(fs.existsSync(path.join(folder, 'output.geojson')), true);
  });

  it('should merge the polygons up to 4 km apart by default', () => {
    // three squares: 3.9 km between the first two, 4.1 km between the last two
    // prettier-ignore
    const squares = {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'MultiPolygon',
        coordinates: [
          [[[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]]],
          [[[0.045, 0], [0.055, 0], [0.055, 0.01], [0.045, 0.01], [0.045, 0]]],
          [[[0.092, 0], [0.102, 0], [0.102, 0.01], [0.092, 0.01], [0.092, 0]]],
        ],
      },
    };
    fs.writeFileSync(path.join(folder, 'squares.geojson'), JSON.stringify(squares));

    spawnSync(process.execPath, [CLI, '-i', 'squares.geojson'], { cwd: folder });

    const result: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should cut the edges longer than 5 km by default', () => {
    fs.writeFileSync(path.join(folder, 'triangles.geojson'), TRIANGLES);

    spawnSync(process.execPath, [CLI, '-i', 'triangles.geojson'], { cwd: folder });

    const result: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    // prettier-ignore
    assert.deepEqual(result.geometry.coordinates, [
      [[[0.044, 0], [0, 0], [-0.001, 0.03], [0.022, 0.015], [0.045, 0.03], [0.044, 0]]],
    ]);
  });

  it('should write the result to the path of --output', () => {
    const args = ['--input=input.geojson', '--output', 'out.json'];
    spawnSync(process.execPath, [CLI, ...args], { cwd: folder });

    assert.equal(fs.existsSync(path.join(folder, 'out.json')), true);
  });

  it('should write the result to the path of -o', () => {
    spawnSync(process.execPath, [CLI, '-i', 'input.geojson', '-o', 'out.json'], { cwd: folder });

    assert.equal(fs.existsSync(path.join(folder, 'out.json')), true);
  });

  it('should use --maxDistance', () => {
    spawnSync(process.execPath, [CLI, '-i', 'input.geojson', '--maxDistance', '0.7'], { cwd: folder });

    const result: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should use --max-distance', () => {
    spawnSync(process.execPath, [CLI, '-i', 'input.geojson', '--max-distance', '0.7'], { cwd: folder });

    const result: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should use the last length when -d and --max-distance are both given', () => {
    const args = ['-i', 'input.geojson', '-d', '1', '--max-distance', '0.7'];
    spawnSync(process.execPath, [CLI, ...args], { cwd: folder });

    const result: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should use --maxEdge', () => {
    fs.writeFileSync(path.join(folder, 'triangles.geojson'), TRIANGLES);

    spawnSync(process.execPath, [CLI, '-i', 'triangles.geojson', '--maxEdge', '4.5'], { cwd: folder });

    const result: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should use --max-edge', () => {
    fs.writeFileSync(path.join(folder, 'triangles.geojson'), TRIANGLES);

    spawnSync(process.execPath, [CLI, '-i', 'triangles.geojson', '--max-edge', '4.5'], { cwd: folder });

    const result: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should use -e', () => {
    fs.writeFileSync(path.join(folder, 'triangles.geojson'), TRIANGLES);

    spawnSync(process.execPath, [CLI, '-i', 'triangles.geojson', '-e', '4.5'], { cwd: folder });

    const result: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should use --units', () => {
    spawnSync(process.execPath, [CLI, '-i', 'input.geojson', '-d', '700', '--units', 'meters'], { cwd: folder });

    const result: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should use -u', () => {
    spawnSync(process.execPath, [CLI, '-i', 'input.geojson', '-d', '700', '-u', 'meters'], { cwd: folder });

    const result: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should accept an equal sign after a short option', () => {
    spawnSync(process.execPath, [CLI, '-i=input.geojson', '-d=0.7'], { cwd: folder });

    const result: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should accept a value attached to a short option', () => {
    spawnSync(process.execPath, [CLI, '-i', 'input.geojson', '-d0.7'], { cwd: folder });

    const result: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should use the default output when -o= is empty', () => {
    spawnSync(process.execPath, [CLI, '-i', 'input.geojson', '-o='], { cwd: folder });

    assert.equal(fs.existsSync(path.join(folder, 'output.geojson')), true);
  });

  it('should not take the word after an empty -o= as the output', () => {
    const args = ['-i', 'input.geojson', '-o=', 'out.json'];
    const { stderr } = spawnSync(process.execPath, [CLI, ...args], { cwd: folder, encoding: 'utf8' });

    assert.match(stderr, /Unexpected argument 'out.json'/);
    assert.equal(fs.existsSync(path.join(folder, 'out.json')), false);
  });

  it('should use the default units when -u= is empty', () => {
    spawnSync(process.execPath, [CLI, '-i', 'input.geojson', '-u='], { cwd: folder });

    const result: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 1);
  });

  it('should fail when -d= is empty', () => {
    const args = ['-i', 'input.geojson', '-d='];
    const { status, stderr } = spawnSync(process.execPath, [CLI, ...args], { cwd: folder, encoding: 'utf8' });

    assert.equal(status, 1);
    assert.match(stderr, /--maxDistance must be 0 or a positive number, got ""/);
  });

  it('should fail when -e= is empty', () => {
    const args = ['-i', 'input.geojson', '-e='];
    const { status, stderr } = spawnSync(process.execPath, [CLI, ...args], { cwd: folder, encoding: 'utf8' });

    assert.equal(status, 1);
    assert.match(stderr, /--maxEdge must be 0 or a positive number, got ""/);
  });

  it('should accept a maxDistance of 0', () => {
    spawnSync(process.execPath, [CLI, '-i', 'input.geojson', '-d', '0'], { cwd: folder });

    const result: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should use maxDistance + 1 when maxEdge is 0', () => {
    fs.writeFileSync(path.join(folder, 'triangles.geojson'), TRIANGLES);

    spawnSync(process.execPath, [CLI, '-i', 'triangles.geojson', '-d', '3', '-e', '0'], { cwd: folder });

    const result: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should fail when the input is missing', () => {
    const { status, stderr } = spawnSync(process.execPath, [CLI], { cwd: folder, encoding: 'utf8' });

    assert.equal(status, 1);
    assert.match(stderr, /Please provide input file path/);
  });

  it('should fail without writing a file when a distance is not a number', () => {
    const args = ['-i', 'input.geojson', '-d', 'abc'];
    const { status, stderr } = spawnSync(process.execPath, [CLI, ...args], { cwd: folder, encoding: 'utf8' });

    assert.equal(status, 1);
    assert.match(stderr, /--maxDistance must be 0 or a positive number, got "abc"/);
    assert.equal(fs.existsSync(path.join(folder, 'output.geojson')), false);
  });

  it('should fail when a length is negative', () => {
    const args = ['-i', 'input.geojson', '-d=-2'];
    const { status, stderr } = spawnSync(process.execPath, [CLI, ...args], { cwd: folder, encoding: 'utf8' });

    assert.equal(status, 1);
    assert.match(stderr, /--maxDistance must be 0 or a positive number, got "-2"/);
  });

  it('should fail when a length is infinite', () => {
    const args = ['-i', 'input.geojson', '-d', 'Infinity'];
    const { status, stderr } = spawnSync(process.execPath, [CLI, ...args], { cwd: folder, encoding: 'utf8' });

    assert.equal(status, 1);
    assert.match(stderr, /--maxDistance must be 0 or a positive number, got "Infinity"/);
  });

  it('should fail when an option is unknown', () => {
    const args = ['-i', 'input.geojson', '--maxdistance', '1'];
    const { status, stderr } = spawnSync(process.execPath, [CLI, ...args], { cwd: folder, encoding: 'utf8' });

    assert.equal(status, 1);
    assert.match(stderr, /Unknown option '--maxdistance'/);
  });

  it('should print the help', () => {
    const { status, stdout } = spawnSync(process.execPath, [CLI, '--help'], { encoding: 'utf8' });

    assert.equal(status, 0);
    assert.match(stdout, /Usage: merge-polygons -i <input> \[options\]/);
  });

  it('should print the help with -h', () => {
    const { status, stdout } = spawnSync(process.execPath, [CLI, '-h'], { encoding: 'utf8' });

    assert.equal(status, 0);
    assert.match(stdout, /Usage: merge-polygons -i <input> \[options\]/);
  });

  it('should print the help when --help follows an option without its value', () => {
    const { status, stdout } = spawnSync(process.execPath, [CLI, '-d', '--help'], { encoding: 'utf8' });

    assert.equal(status, 0);
    assert.match(stdout, /Usage: merge-polygons -i <input> \[options\]/);
  });

  it('should print the help when a length is negative', () => {
    const args = ['--help', '-d', '-2'];
    const { status, stdout } = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });

    assert.equal(status, 0);
    assert.match(stdout, /Usage: merge-polygons -i <input> \[options\]/);
  });

  it('should print the version when --version follows an option without its value', () => {
    const { status, stdout } = spawnSync(process.execPath, [CLI, '-i', '--version'], { encoding: 'utf8' });

    assert.equal(status, 0);
    assert.equal(stdout, `${version}\n`);
  });

  it('should print the version when a length is not a number', () => {
    const args = ['--version', '-d', 'abc'];
    const { status, stdout } = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });

    assert.equal(status, 0);
    assert.equal(stdout, `${version}\n`);
  });

  it('should print the version of the package', () => {
    const { stdout } = spawnSync(process.execPath, [CLI, '--version'], { encoding: 'utf8' });

    assert.equal(stdout, `${version}\n`);
  });
});
