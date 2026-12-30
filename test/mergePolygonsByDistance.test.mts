import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import {
  mergePolygonsByDistance,
  minDistanceBetweenPolygon,
  getAllPoints,
  type MergeOptions,
} from '../dist/mergePolygonsByDistance.js';

// prettier-ignore
const SQUARE = [[[0, 45], [0.01, 45], [0.01, 45.01], [0, 45.01], [0, 45]]];
// prettier-ignore
const SQUARE_800M_EAST = [[[0.02, 45], [0.03, 45], [0.03, 45.01], [0.02, 45.01], [0.02, 45]]];
// prettier-ignore
const SQUARE_80KM_EAST = [[[1, 45], [1.01, 45], [1.01, 45.01], [1, 45.01], [1, 45]]];
// about 31 x 44 km: its corners are far from the middle of its sides
// prettier-ignore
const BIG_SQUARE = [[[0, 45], [0.4, 45], [0.4, 45.4], [0, 45.4], [0, 45]]];
// prettier-ignore
const SQUARE_NEAR_BIG_SIDE = [[[0.42, 45.2], [0.43, 45.2], [0.43, 45.21], [0.42, 45.21], [0.42, 45.2]]];
// prettier-ignore
const SQUARE_INSIDE_BIG = [[[0.2, 45.2], [0.21, 45.2], [0.21, 45.21], [0.2, 45.21], [0.2, 45.2]]];

describe('minDistanceBetweenPolygon', () => {
  it('should return the distance between the closest sides in kilometers by default', () => {
    const distance = minDistanceBetweenPolygon(SQUARE, SQUARE_800M_EAST);

    assert.equal(distance.toFixed(4), '0.7861');
  });

  it('should return the distance in the given units', () => {
    const distance = minDistanceBetweenPolygon(SQUARE, SQUARE_800M_EAST, 'miles');

    assert.equal(distance.toFixed(4), '0.4885');
  });

  it('should measure from the side of the first polygon when its corners are far away', () => {
    const distance = minDistanceBetweenPolygon(BIG_SQUARE, SQUARE_NEAR_BIG_SIDE);

    assert.equal(distance.toFixed(4), '1.5668');
  });

  it('should measure from the side of the second polygon when its corners are far away', () => {
    const distance = minDistanceBetweenPolygon(SQUARE_NEAR_BIG_SIDE, BIG_SQUARE);

    assert.equal(distance.toFixed(4), '1.5668');
  });

  it('should return 0 when the second polygon is inside the first one', () => {
    assert.equal(minDistanceBetweenPolygon(BIG_SQUARE, SQUARE_INSIDE_BIG), 0);
  });

  it('should return 0 when the first polygon is inside the second one', () => {
    assert.equal(minDistanceBetweenPolygon(SQUARE_INSIDE_BIG, BIG_SQUARE), 0);
  });

  it('should return 0 when the polygons cross without a corner in each other', () => {
    // prettier-ignore
    const horizontal = [[[0, 45], [0.4, 45], [0.4, 45.02], [0, 45.02], [0, 45]]];
    // prettier-ignore
    const vertical = [[[0.19, 44.8], [0.21, 44.8], [0.21, 45.2], [0.19, 45.2], [0.19, 44.8]]];

    assert.equal(minDistanceBetweenPolygon(horizontal, vertical), 0);
  });

  it('should measure to the edge of the hole when a polygon is inside a hole', () => {
    // prettier-ignore
    const withHole = [
      [[0, 45], [0.4, 45], [0.4, 45.4], [0, 45.4], [0, 45]],
      [[0.1, 45.1], [0.1, 45.3], [0.3, 45.3], [0.3, 45.1], [0.1, 45.1]],
    ];

    const distance = minDistanceBetweenPolygon(withHole, SQUARE_INSIDE_BIG);

    assert.equal(distance.toFixed(2), '7.05');
  });

  it('should use the real length of a degree of longitude far from the equator', () => {
    // prettier-ignore
    const triangle = [[[0, 60], [1, 61], [0, 61], [0, 60]]];
    // prettier-ignore
    const square = [[[0.6, 60.4], [0.61, 60.4], [0.61, 60.41], [0.6, 60.41], [0.6, 60.4]]];

    const distance = minDistanceBetweenPolygon(triangle, square);

    assert.equal(distance.toFixed(4), '9.3498');
  });

  it('should accept a point repeated twice in a row', () => {
    // prettier-ignore
    const repeated = [[[0, 45], [0.01, 45], [0.01, 45], [0.01, 45.01], [0, 45.01], [0, 45]]];

    const distance = minDistanceBetweenPolygon(repeated, SQUARE_800M_EAST);

    assert.equal(distance.toFixed(4), '0.7861');
  });

  it('should return exactly 0 when the polygons overlap and their sides are aligned', () => {
    // prettier-ignore
    const west = [[[-0.0405, 45.964], [-0.0405, 45.9373], [0.0309, 45.9373], [0.0309, 45.964], [-0.0405, 45.964]]];
    // prettier-ignore
    const east = [[[-0.0217, 45.964], [-0.0217, 45.9373], [0.0497, 45.9373], [0.0497, 45.964], [-0.0217, 45.964]]];

    assert.equal(minDistanceBetweenPolygon(west, east), 0);
  });

  it('should return exactly 0 below one micrometer in any unit', () => {
    // prettier-ignore
    const west = [[[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]]];
    // half a micrometer to the east
    // prettier-ignore
    const east = [[[0.010000000005, 0], [0.02, 0], [0.02, 0.01], [0.010000000005, 0.01], [0.010000000005, 0]]];

    assert.equal(minDistanceBetweenPolygon(west, east, 'meters'), 0);
  });

  it('should return the distance when polygons are half a meter apart', () => {
    // prettier-ignore
    const west = [[[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]]];
    // prettier-ignore
    const east = [[[0.010005, 0], [0.02, 0], [0.02, 0.01], [0.010005, 0.01], [0.010005, 0]]];

    const distance = minDistanceBetweenPolygon(west, east, 'meters');

    assert.equal(distance.toFixed(3), '0.556');
  });

  it('should measure to a side that crosses the antimeridian', () => {
    // prettier-ignore
    const crossing = [[[179.8, 0], [-179.8, 0], [-179.8, 0.4], [179.8, 0.4], [179.8, 0]]];
    // prettier-ignore
    const south = [[[179.99, -0.03], [179.995, -0.03], [179.995, -0.02], [179.99, -0.02], [179.99, -0.03]]];

    const distance = minDistanceBetweenPolygon(crossing, south);

    assert.equal(distance.toFixed(3), '2.224');
  });

  it('should measure to a side written on the other side of the antimeridian', () => {
    // prettier-ignore
    const beforeMinus180 = [[[-180.2, 0], [-179.8, 0], [-179.8, 0.4], [-180.2, 0.4], [-180.2, 0]]];
    // prettier-ignore
    const south = [[[179.99, -0.03], [179.995, -0.03], [179.995, -0.02], [179.99, -0.02], [179.99, -0.03]]];

    const distance = minDistanceBetweenPolygon(beforeMinus180, south);

    assert.equal(distance.toFixed(3), '2.224');
  });

  it('should not see a polygon that crosses the antimeridian as going around the world', () => {
    // prettier-ignore
    const crossing = [[[179.9, -17], [-179.9, -17], [-179.9, -16.8], [179.9, -16.8], [179.9, -17]]];
    // prettier-ignore
    const distant = [[[168, -16.95], [168.1, -16.95], [168.1, -16.85], [168, -16.85], [168, -16.95]]];

    const distance = minDistanceBetweenPolygon(crossing, distant);

    assert.equal(distance.toFixed(2), '1254.76');
  });

  it('should measure to the edge of a hole written on the other side of the antimeridian', () => {
    // prettier-ignore
    const withHole = [
      [[179.8, 0], [-179.8, 0], [-179.8, 0.4], [179.8, 0.4], [179.8, 0]],
      [[-179.95, 0.1], [-179.95, 0.3], [-179.85, 0.3], [-179.85, 0.1], [-179.95, 0.1]],
    ];
    // prettier-ignore
    const inHole = [[[-179.91, 0.19], [-179.89, 0.19], [-179.89, 0.21], [-179.91, 0.21], [-179.91, 0.19]]];

    const distance = minDistanceBetweenPolygon(withHole, inHole);

    assert.equal(distance.toFixed(3), '4.448');
  });

  it('should not depend on the side of the antimeridian a hole is written on', () => {
    // the hole is written from -178 to -176, instead of 182 to 184 like its outline
    // prettier-ignore
    const withHole = [
      [[178, 80], [186, 80], [186, 84], [178, 84], [178, 80]],
      [[-178, 81], [-178, 83], [-176, 83], [-176, 81], [-178, 81]],
    ];
    // prettier-ignore
    const triangle = [[[-151, 81], [-150, 79], [-149, 85], [-151, 81]]];

    const distance = minDistanceBetweenPolygon(withHole, triangle);

    assert.equal(distance.toFixed(2), '285.36');
  });

  it('should return 0 for a polygon inside a box around the world', () => {
    // prettier-ignore
    const world = [[[-180, -10], [180, -10], [180, 10], [-180, 10], [-180, -10]]];
    // prettier-ignore
    const inside = [[[50, 0], [51, 0], [51, 1], [50, 1], [50, 0]]];

    assert.equal(minDistanceBetweenPolygon(world, inside), 0);
  });

  it('should return 0 for a polygon inside a box of exactly 180 degrees', () => {
    // prettier-ignore
    const half = [[[0, -60], [180, -60], [180, 60], [0, 60], [0, -60]]];
    // prettier-ignore
    const inside = [[[50, 0], [51, 0], [51, 1], [50, 1], [50, 0]]];

    assert.equal(minDistanceBetweenPolygon(half, inside), 0);
  });

  it('should return 0 for a polygon inside a box a little wider than the world', () => {
    // prettier-ignore
    const wide = [[[-181, -10], [181, -10], [181, 10], [-181, 10], [-181, -10]]];
    // prettier-ignore
    const inside = [[[179.5, 0], [179.6, 0], [179.6, 0.1], [179.5, 0.1], [179.5, 0]]];

    assert.equal(minDistanceBetweenPolygon(wide, inside), 0);
  });

  it('should return 0 for a polygon inside a box that goes twice around the world', () => {
    // prettier-ignore
    const twice = [[[-360, -85], [360, -85], [360, 85], [-360, 85], [-360, -85]]];
    // prettier-ignore
    const inside = [[[10, 0], [11, 0], [11, 1], [10, 1], [10, 0]]];

    assert.equal(minDistanceBetweenPolygon(twice, inside), 0);
  });

  it('should measure to the edge of a hole that crosses the antimeridian in a box around the world', () => {
    // prettier-ignore
    const world = [
      [[-180, -10], [180, -10], [180, 10], [-180, 10], [-180, -10]],
      [[170, -5], [170, 5], [-170, 5], [-170, -5], [170, -5]],
    ];
    // prettier-ignore
    const inHole = [[[-175, 0], [-174, 0], [-174, 1], [-175, 1], [-175, 0]]];

    const distance = minDistanceBetweenPolygon(world, inHole);

    assert.equal(distance.toFixed(2), '444.71');
  });

  it('should measure to the outline of a ring that goes around a pole', () => {
    // prettier-ignore
    const star = [[[0, 60], [60, 80], [120, 60], [-180, 80], [-120, 60], [-60, 80], [0, 60]]];
    // prettier-ignore
    const distant = [[[179, 62], [180, 62], [180, 63], [179, 63], [179, 62]]];

    const distance = minDistanceBetweenPolygon(star, distant);

    assert.equal(distance.toFixed(0), '1389');
  });

  it('should reject a ring that is not closed', () => {
    // prettier-ignore
    const open = [[[0, 0], [1, 0], [1, 1], [0, 1]]];

    assert.throws(() => minDistanceBetweenPolygon(SQUARE, open), {
      name: 'TypeError',
      message: 'Expected the first and last positions of a ring to be the same, got [0,0] and [0,1]',
    });
  });

  it('should reject a hole that is not closed', () => {
    // prettier-ignore
    const openHole = [
      [[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]],
      [[1, 1], [1, 2], [2, 2], [2, 1]],
    ];

    assert.throws(() => minDistanceBetweenPolygon(SQUARE, openHole), {
      name: 'TypeError',
      message: 'Expected the first and last positions of a ring to be the same, got [1,1] and [2,1]',
    });
  });

  it('should reject unknown units', () => {
    // @ts-expect-error: only JavaScript code can pass unknown units
    assert.throws(() => minDistanceBetweenPolygon(SQUARE, SQUARE_800M_EAST, 'parsecs'), /units is invalid/);
  });
});

describe('getAllPoints', () => {
  it('should return every point with empty properties', () => {
    const points = getAllPoints({ type: 'LineString', coordinates: [[0, 45], [1, 46]] }); // prettier-ignore

    assert.deepEqual(points, {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [0, 45] } },
        { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [1, 46] } },
      ],
    });
  });
});

describe('mergePolygonsByDistance', () => {
  it('should merge two polygons closer than maxDistance', async () => {
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [SQUARE, SQUARE_800M_EAST] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 5 });

    // prettier-ignore
    assert.deepEqual(result, {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'MultiPolygon',
        coordinates: [
          [[[0.01, 45.01], [0.02, 45.01], [0.03, 45.01], [0.03, 45], [0.02, 45], [0.01, 45], [0, 45], [0, 45.01], [0.01, 45.01]]],
        ],
      },
    });
  });

  it('should keep the properties', async () => {
    const feature: Feature<MultiPolygon, { name: string }> = {
      type: 'Feature',
      properties: { name: 'near' },
      geometry: { type: 'MultiPolygon', coordinates: [SQUARE, SQUARE_800M_EAST] },
    };
    const options: MergeOptions = { maxDistance: 4, maxEdge: 5 };

    const result = await mergePolygonsByDistance(feature, options);

    // read before deepEqual, which gives its own type to the properties
    assert.equal(result.properties.name, 'near');
    assert.deepEqual(result.properties, { name: 'near' });
  });

  it('should keep apart two polygons farther than maxDistance', async () => {
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [SQUARE, SQUARE_80KM_EAST] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 5 });

    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should read maxDistance in the given units', async () => {
    // 0.49 miles apart, or 0.79 km
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [SQUARE, SQUARE_800M_EAST] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 0.6, maxEdge: 5, units: 'miles' });

    assert.equal(result.geometry.coordinates.length, 1);
  });

  it('should merge polygons that are only linked by a third one', async () => {
    // prettier-ignore
    const middle = [[[0.04, 45], [0.05, 45], [0.05, 45.01], [0.04, 45.01], [0.04, 45]]];
    // prettier-ignore
    const end = [[[0.08, 45], [0.09, 45], [0.09, 45.01], [0.08, 45.01], [0.08, 45]]];
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [SQUARE, end, middle] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 3, maxEdge: 5 });

    assert.equal(result.geometry.coordinates.length, 1);
  });

  it('should merge a small polygon near the side of a big one listed first', async () => {
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [BIG_SQUARE, SQUARE_NEAR_BIG_SIDE] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 100 });

    assert.equal(result.geometry.coordinates.length, 1);
  });

  it('should merge polygons that overlap when maxDistance is 0', async () => {
    // prettier-ignore
    const west = [[[-0.0405, 45.964], [-0.0405, 45.9373], [0.0309, 45.9373], [0.0309, 45.964], [-0.0405, 45.964]]];
    // prettier-ignore
    const east = [[[-0.0217, 45.964], [-0.0217, 45.9373], [0.0497, 45.9373], [0.0497, 45.964], [-0.0217, 45.964]]];
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [west, east] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 0, maxEdge: 20 });

    assert.equal(result.geometry.coordinates.length, 1);
  });

  it('should merge polygons that touch, except for the rounding, when maxDistance is 0', async () => {
    // prettier-ignore
    const west = [[[0.5, 0], [0.6, 0], [0.6, 0.1], [0.5, 0.1], [0.5, 0]]];
    // prettier-ignore
    const east = [[[0.6000000000000001, 0], [0.7, 0], [0.7, 0.1], [0.6000000000000001, 0.1], [0.6000000000000001, 0]]];
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [west, east] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 0, maxEdge: 50 });

    assert.equal(result.geometry.coordinates.length, 1);
  });

  it('should merge polygons that are only near at their end closest to the pole', async () => {
    // 39 km apart at latitude 88, and 2 km at latitude 89.9
    // prettier-ignore
    const west = [[[0, 88], [1, 88], [1, 89.9], [0, 89.9], [0, 88]]];
    // prettier-ignore
    const east = [[[11, 88], [12, 88], [12, 89.9], [11, 89.9], [11, 88]]];
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [west, east] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 300 });

    assert.equal(result.geometry.coordinates.length, 1);
  });

  it('should merge polygons that are only near at their southern end in the southern hemisphere', async () => {
    // prettier-ignore
    const west = [[[-70, -52], [-69, -52], [-69, -45], [-70, -45], [-70, -52]]];
    // prettier-ignore
    const east = [[[-68.95, -52], [-68, -52], [-68, -45], [-68.95, -45], [-68.95, -52]]];
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [west, east] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 3.6, maxEdge: 5000 });

    assert.equal(result.geometry.coordinates.length, 1);
  });

  it('should merge near polygons on both sides of the antimeridian', async () => {
    // prettier-ignore
    const west = [[[179.98, 0], [179.99, 0], [179.99, 0.01], [179.98, 0.01], [179.98, 0]]];
    // prettier-ignore
    const east = [[[-179.99, 0], [-179.98, 0], [-179.98, 0.01], [-179.99, 0.01], [-179.99, 0]]];
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [west, east] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 5 });

    assert.equal(result.geometry.coordinates.length, 1);
  });

  it('should merge near polygons when the one east of the antimeridian is listed first', async () => {
    // prettier-ignore
    const east = [[[-179.99, 0], [-179.98, 0], [-179.98, 0.01], [-179.99, 0.01], [-179.99, 0]]];
    // prettier-ignore
    const west = [[[179.98, 0], [179.99, 0], [179.99, 0.01], [179.98, 0.01], [179.98, 0]]];
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [east, west] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 5 });

    assert.equal(result.geometry.coordinates.length, 1);
  });

  it('should return the original longitudes of a polygon that crosses the antimeridian', async () => {
    // prettier-ignore
    const crossing = [[[179.9, -17], [-179.9, -17], [-179.9, -16.8], [179.9, -16.8], [179.9, -17]]];
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [crossing] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 100 });

    // prettier-ignore
    assert.deepEqual(result.geometry.coordinates, [
      [[[-179.9, -16.8], [179.9, -16.8], [179.9, -17], [-179.9, -17], [-179.9, -16.8]]],
    ]);
  });

  it('should visit the neighbors of a polygon just found before the others', async () => {
    // two rows of three squares: the order of the visit decides where the outline starts
    // prettier-ignore
    const squares = [
      [[[0.06, 45.02], [0.07, 45.02], [0.07, 45.03], [0.06, 45.03], [0.06, 45.02]]],
      [[[0.06, 45.04], [0.07, 45.04], [0.07, 45.05], [0.06, 45.05], [0.06, 45.04]]],
      [[[0.04, 45.02], [0.05, 45.02], [0.05, 45.03], [0.04, 45.03], [0.04, 45.02]]],
      [[[0.02, 45.04], [0.03, 45.04], [0.03, 45.05], [0.02, 45.05], [0.02, 45.04]]],
      [[[0.04, 45.04], [0.05, 45.04], [0.05, 45.05], [0.04, 45.05], [0.04, 45.04]]],
      [[[0.02, 45.02], [0.03, 45.02], [0.03, 45.03], [0.02, 45.03], [0.02, 45.02]]],
    ];
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: squares },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 1.2, maxEdge: 3 });

    // prettier-ignore
    assert.deepEqual(result.geometry.coordinates, [
      [[
        [0.02, 45.04], [0.02, 45.05], [0.03, 45.05], [0.04, 45.05], [0.05, 45.05], [0.06, 45.05], [0.07, 45.05], [0.07, 45.04], [0.07, 45.03],
        [0.07, 45.02], [0.06, 45.02], [0.05, 45.02], [0.04, 45.02], [0.03, 45.02], [0.02, 45.02], [0.02, 45.03], [0.02, 45.04],
      ]],
    ]);
  });

  it('should use maxDistance + 1 when maxEdge is equal to maxDistance', async () => {
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [SQUARE, SQUARE_800M_EAST] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 1, maxEdge: 1 });

    // prettier-ignore
    assert.deepEqual(result.geometry.coordinates, [
      [[[0.01, 45.01], [0.02, 45.01], [0.03, 45.01], [0.03, 45], [0.02, 45], [0.01, 45], [0, 45], [0, 45.01], [0.01, 45.01]]],
    ]);
  });

  it('should read maxEdge in the given units', async () => {
    // the north-south sides are 1112 m long, more than maxEdge: the result is the convex outline
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [SQUARE, SQUARE_800M_EAST] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 900, maxEdge: 1000, units: 'meters' });

    // prettier-ignore
    assert.deepEqual(result.geometry.coordinates, [
      [[[0.03, 45], [0, 45], [0, 45.01], [0.03, 45.01], [0.03, 45]]],
    ]);
  });

  it('should return separate polygons when the hull of a group is in several parts', async () => {
    // two triangles that share one corner, with edges of 1 km and other links of 2 km
    // prettier-ignore
    const left = [[[0, 0], [0.01, 0.005], [0, 0.01], [0, 0]]];
    // prettier-ignore
    const right = [[[0.01, 0.005], [0.02, 0], [0.02, 0.01], [0.01, 0.005]]];
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [left, right] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 0, maxEdge: 1.5 });

    // prettier-ignore
    assert.deepEqual(result.geometry.coordinates, [
      [[[0.01, 0.005], [0, 0], [0, 0.01], [0.01, 0.005]]],
      [[[0.01, 0.005], [0.02, 0.01], [0.02, 0], [0.01, 0.005]]],
    ]);
  });

  it('should return the convex outline when every edge is longer than maxEdge', async () => {
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [BIG_SQUARE] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 5 });

    // prettier-ignore
    assert.deepEqual(result.geometry.coordinates, [
      [[[0.4, 45], [0, 45], [0, 45.4], [0.4, 45.4], [0.4, 45]]],
    ]);
  });

  it('should keep a polygon whose points are all aligned', async () => {
    // prettier-ignore
    const flat = [[[0, 45], [0.01, 45], [0.02, 45], [0, 45]]];
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [flat] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 5 });

    // prettier-ignore
    assert.deepEqual(result.geometry.coordinates, [[[[0, 45], [0.01, 45], [0.02, 45], [0, 45]]]]);
  });

  it('should leave the input unchanged', async () => {
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [SQUARE, SQUARE_800M_EAST] },
    };

    await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 5 });

    // prettier-ignore
    assert.deepEqual(feature, {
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
  });

  it('should return an empty MultiPolygon when there is no polygon', async () => {
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 5 });

    assert.deepEqual(result.geometry, { type: 'MultiPolygon', coordinates: [] });
  });

  it('should reject a geometry that is not a MultiPolygon', async () => {
    const feature: Feature<Polygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: SQUARE },
    };

    // @ts-expect-error: only JavaScript code can pass another geometry
    await assert.rejects(mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 5 }), {
      name: 'TypeError',
      message: 'Expected a GeoJSON Feature with a MultiPolygon geometry, got Polygon',
    });
  });

  it('should reject a ring that is not closed, even when there is a single polygon', async () => {
    // prettier-ignore
    const open = [[[0, 0], [1, 0], [1, 1], [0, 1]]];
    const feature: Feature<MultiPolygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [open] },
    };

    await assert.rejects(mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 5 }), {
      name: 'TypeError',
      message: 'Expected the first and last positions of a ring to be the same, got [0,0] and [0,1]',
    });
  });

  it('should return the same result as version 1.1.3 with a large maxDistance', async () => {
    const example: Feature<MultiPolygon> = JSON.parse(
      fs.readFileSync(new URL('../example/example.geojson', import.meta.url), 'utf8'),
    );
    const expected: Feature<MultiPolygon> = JSON.parse(
      fs.readFileSync(new URL('fixtures/example_4km_6km.geojson', import.meta.url), 'utf8'),
    );

    const result = await mergePolygonsByDistance(example, { maxDistance: 4, maxEdge: 6 });

    assert.deepEqual(result, expected);
  });

  it('should return the same result as version 1.1.3 with a small maxDistance', async () => {
    const example: Feature<MultiPolygon> = JSON.parse(
      fs.readFileSync(new URL('../example/example.geojson', import.meta.url), 'utf8'),
    );
    const expected: Feature<MultiPolygon> = JSON.parse(
      fs.readFileSync(new URL('fixtures/example_1km_2km.geojson', import.meta.url), 'utf8'),
    );

    const result = await mergePolygonsByDistance(example, { maxDistance: 1, maxEdge: 2 });

    assert.deepEqual(result, expected);
  });
});
