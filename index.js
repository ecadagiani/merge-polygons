#!/usr/bin/env node

const fs = require('node:fs');
const { parseArgs } = require('node:util');
const { mergePolygonsByDistance, minDistanceBetweenPolygon, getAllPoints } = require('./mergePolygonsByDistance');
const { version } = require('./package.json');

const HELP = `Usage: merge-polygons -i <input> [options]

Options:
  -i, --input        Input path of geojson file                       [required]
  -o, --output       Output path of geojson file     [default: "output.geojson"]
  -d, --maxDistance  distance (in 'units') to consider polygons belonging to the
                     same group                                     [default: 4]
  -e, --maxEdge      the length (in 'units') of an edge necessary for part of
                     the hull to become concave. Must be greater than
                     maxDistance, else maxDistance + 1 is used.     [default: 5]
  -u, --units        can be degrees, radians, miles, or kilometers
                                                         [default: "kilometers"]
  -h, --help         Show help
      --version      Show version number`;

function parseLength(name, value) {
  const length = Number(value);
  if (value.trim() === '' || !Number.isFinite(length) || length < 0) {
    throw new Error(`--${name} must be a positive number, got "${value}"`);
  }
  return length;
}

function parseOptions(args) {
  // parseArgs does not support "-d=4", which the previous versions accepted
  const { values } = parseArgs({
    args: args.map((arg) => arg.replace(/^(-[a-z])=/, '$1')),
    options: {
      input: { type: 'string', short: 'i' },
      output: { type: 'string', short: 'o' },
      maxDistance: { type: 'string', short: 'd' },
      'max-distance': { type: 'string' },
      maxEdge: { type: 'string', short: 'e' },
      'max-edge': { type: 'string' },
      units: { type: 'string', short: 'u' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean' },
    },
  });
  return {
    help: values.help,
    version: values.version,
    input: values.input,
    output: values.output || 'output.geojson',
    maxDistance: parseLength('maxDistance', values.maxDistance ?? values['max-distance'] ?? '4'),
    maxEdge: parseLength('maxEdge', values.maxEdge ?? values['max-edge'] ?? '5'),
    units: values.units || 'kilometers',
  };
}

async function start() {
  const { help, version: showVersion, input, output, ...mergeOptions } = parseOptions(process.argv.slice(2));
  if (help) {
    console.log(HELP);
    return;
  }
  if (showVersion) {
    console.log(version);
    return;
  }
  if (!input) {
    throw new Error('Please provide input file path with --input');
  }

  const geoInput = JSON.parse(fs.readFileSync(input, 'utf8'));
  const geoResult = await mergePolygonsByDistance(geoInput, mergeOptions);
  fs.writeFileSync(output, JSON.stringify(geoResult));
}

if (require.main === module) {
  start().catch((error) => {
    console.error(`merge-polygons: ${error.message}\nRun merge-polygons --help to see the options.`);
    process.exitCode = 1;
  });
}

module.exports = { mergePolygonsByDistance, minDistanceBetweenPolygon, getAllPoints };
