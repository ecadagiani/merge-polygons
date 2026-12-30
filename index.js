#!/usr/bin/env node

const fs = require('node:fs');
const { parseArgs } = require('node:util');
const { mergePolygonsByDistance, minDistanceBetweenPolygon, getAllPoints } = require('./mergePolygonsByDistance');
const { version } = require('./package.json');

// lengths are strings, like the values read from the command line
const DEFAULTS = { output: 'output.geojson', maxDistance: '4', maxEdge: '5', units: 'kilometers' };

const HELP = `Usage: merge-polygons -i <input> [options]

Options:
  -i, --input        Input path of geojson file                       [required]
  -o, --output       Output path of geojson file     [default: "${DEFAULTS.output}"]
  -d, --maxDistance  distance (in 'units') to consider polygons belonging to the
                     same group                                     [default: ${DEFAULTS.maxDistance}]
  -e, --maxEdge      the length (in 'units') of an edge necessary for part of
                     the hull to become concave. Must be greater than
                     maxDistance, else maxDistance + 1 is used.     [default: ${DEFAULTS.maxEdge}]
  -u, --units        can be kilometers, meters, centimeters, millimeters, miles,
                     nauticalmiles, yards, feet, inches, degrees, or radians
                                                         [default: "${DEFAULTS.units}"]
  -h, --help         Show help
      --version      Show version number`;

function parseLength(name, value) {
  const length = Number(value);
  if (value.trim() === '' || !Number.isFinite(length) || length < 0) {
    throw new Error(`--${name} must be 0 or a positive number, got "${value}"`);
  }
  return length;
}

function parseOptions(args) {
  const config = {
    // parseArgs does not support "-d=4", which the previous versions accepted. An empty value needs its own argument,
    // else parseArgs takes the next word.
    args: args.flatMap((arg) => (/^-[a-z]=$/.test(arg) ? [arg.slice(0, 2), ''] : arg.replace(/^(-[a-z])=/, '$1'))),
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
  };
  // the help and the version are printed even when another option is invalid
  const { help, version: showVersion } = parseArgs({ ...config, strict: false }).values;
  if (help || showVersion) return { help, showVersion };

  const { values } = parseArgs(config);
  return {
    input: values.input,
    output: values.output || DEFAULTS.output,
    maxDistance: parseLength('maxDistance', values.maxDistance ?? values['max-distance'] ?? DEFAULTS.maxDistance),
    maxEdge: parseLength('maxEdge', values.maxEdge ?? values['max-edge'] ?? DEFAULTS.maxEdge),
    units: values.units || DEFAULTS.units,
  };
}

async function start() {
  const { help, showVersion, input, output, ...mergeOptions } = parseOptions(process.argv.slice(2));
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
