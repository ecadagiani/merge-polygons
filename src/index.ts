#!/usr/bin/env node

import fs from 'node:fs';
import { parseArgs } from 'node:util';
import type { Units } from '@turf/helpers';
import type { Feature, MultiPolygon } from 'geojson';
import { mergePolygonsByDistance } from './mergePolygonsByDistance';

export { mergePolygonsByDistance, minDistanceBetweenPolygon, getAllPoints } from './mergePolygonsByDistance';
export type { MergeOptions } from './mergePolygonsByDistance';

// read with require, because the compiler refuses to import a file outside src
const { version }: { version: string } = require('../package.json');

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

function parseLength(name: string, value: string) {
  const length = Number(value);
  if (value.trim() === '' || !Number.isFinite(length) || length < 0) {
    throw new Error(`--${name} must be 0 or a positive number, got "${value}"`);
  }
  return length;
}

function parseOptions(args: string[]) {
  const { values } = parseArgs({
    // parseArgs does not support "-d=4", which the previous versions accepted. An empty value needs its own argument,
    // else parseArgs takes the next word.
    args: args
      .flatMap((arg) => (/^-[a-z]=$/.test(arg) ? [arg.slice(0, 2), ''] : arg.replace(/^(-[a-z])=/, '$1')))
      // one name per option, so that the last value given wins
      .map((arg) => arg.replace(/^--max-distance(?==|$)/, '--maxDistance').replace(/^--max-edge(?==|$)/, '--maxEdge')),
    options: {
      input: { type: 'string', short: 'i' },
      output: { type: 'string', short: 'o' },
      maxDistance: { type: 'string', short: 'd' },
      maxEdge: { type: 'string', short: 'e' },
      units: { type: 'string', short: 'u' },
    },
  });
  return {
    input: values.input,
    output: values.output || DEFAULTS.output,
    maxDistance: parseLength('maxDistance', values.maxDistance ?? DEFAULTS.maxDistance),
    maxEdge: parseLength('maxEdge', values.maxEdge ?? DEFAULTS.maxEdge),
    // Turf refuses an unknown unit
    units: (values.units || DEFAULTS.units) as Units,
  };
}

async function start() {
  const args = process.argv.slice(2);
  // read before the parsing, to answer even when another option is invalid
  if (args.includes('--help') || args.includes('-h')) {
    console.log(HELP);
    return;
  }
  if (args.includes('--version')) {
    console.log(version);
    return;
  }

  const { input, output, ...mergeOptions } = parseOptions(args);
  if (!input) {
    throw new Error('Please provide input file path with --input');
  }

  const geoInput: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(input, 'utf8'));
  const geoResult = await mergePolygonsByDistance(geoInput, mergeOptions);
  fs.writeFileSync(output, JSON.stringify(geoResult));
}

if (require.main === module) {
  start().catch((error: Error) => {
    console.error(`merge-polygons: ${error.message}\nRun merge-polygons --help to see the options.`);
    process.exitCode = 1;
  });
}
