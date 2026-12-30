const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { afterEach, beforeEach, describe, it } = require('node:test');

const { version } = require('../package.json');

const CLI = path.join(__dirname, '../index.js');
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

describe('merge-polygons command', () => {
  let folder;

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'merge-polygons-'));
    fs.writeFileSync(path.join(folder, 'input.geojson'), INPUT);
  });

  afterEach(() => {
    fs.rmSync(folder, { recursive: true });
  });

  it('should merge within 4 km into output.geojson by default', () => {
    const { status } = spawnSync(process.execPath, [CLI, '-i', 'input.geojson'], { cwd: folder });

    const result = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
    assert.equal(status, 0);
    assert.equal(result.geometry.coordinates.length, 1);
  });

  it('should use the long options', () => {
    const args = ['--input=input.geojson', '--output', 'out.json', '--maxDistance', '700', '--maxEdge', '900'];
    spawnSync(process.execPath, [CLI, ...args, '--units', 'meters'], { cwd: folder });

    const result = JSON.parse(fs.readFileSync(path.join(folder, 'out.json'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should use the short options, with or without an equal sign', () => {
    const args = ['-i=input.geojson', '-o', 'out.json', '-d=700', '-e900', '-u', 'meters'];
    spawnSync(process.execPath, [CLI, ...args], { cwd: folder });

    const result = JSON.parse(fs.readFileSync(path.join(folder, 'out.json'), 'utf8'));
    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should use the kebab-case options', () => {
    const args = ['-i', 'input.geojson', '--max-distance', '0.7', '--max-edge', '0.9'];
    spawnSync(process.execPath, [CLI, ...args], { cwd: folder });

    const result = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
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

    const result = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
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

    const result = JSON.parse(fs.readFileSync(path.join(folder, 'output.geojson'), 'utf8'));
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

  it('should print the help when a length is negative', () => {
    const args = ['--help', '-d', '-2'];
    const { status, stdout } = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });

    assert.equal(status, 0);
    assert.match(stdout, /Usage: merge-polygons -i <input> \[options\]/);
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
