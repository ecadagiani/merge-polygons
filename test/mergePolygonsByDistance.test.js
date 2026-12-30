const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { describe, it } = require('node:test');
const { mergePolygonsByDistance, minDistanceBetweenPolygon, getAllPoints } = require('..');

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

  it('should measure across the antimeridian', () => {
    // prettier-ignore
    const west = [[[179.98, 0], [179.99, 0], [179.99, 0.01], [179.98, 0.01], [179.98, 0]]];
    // prettier-ignore
    const east = [[[-179.99, 0], [-179.98, 0], [-179.98, 0.01], [-179.99, 0.01], [-179.99, 0]]];

    const distance = minDistanceBetweenPolygon(west, east);

    assert.equal(distance.toFixed(3), '2.224');
  });

  it('should reject unknown units', () => {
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
    const feature = {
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
    const feature = {
      type: 'Feature',
      properties: { name: 'near' },
      geometry: { type: 'MultiPolygon', coordinates: [SQUARE, SQUARE_800M_EAST] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 5 });

    assert.deepEqual(result.properties, { name: 'near' });
  });

  it('should keep apart two polygons farther than maxDistance', async () => {
    const feature = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [SQUARE, SQUARE_80KM_EAST] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 5 });

    assert.equal(result.geometry.coordinates.length, 2);
  });

  it('should merge polygons that are only linked by a third one', async () => {
    // prettier-ignore
    const middle = [[[0.04, 45], [0.05, 45], [0.05, 45.01], [0.04, 45.01], [0.04, 45]]];
    // prettier-ignore
    const end = [[[0.08, 45], [0.09, 45], [0.09, 45.01], [0.08, 45.01], [0.08, 45]]];
    const feature = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [SQUARE, end, middle] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 3, maxEdge: 5 });

    assert.equal(result.geometry.coordinates.length, 1);
  });

  it('should merge a small polygon near the side of a big one listed first', async () => {
    const feature = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: [BIG_SQUARE, SQUARE_NEAR_BIG_SIDE] },
    };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 100 });

    assert.equal(result.geometry.coordinates.length, 1);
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
    const feature = { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: squares } };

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
    const feature = {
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
    // the sides are 1112 m long, more than maxEdge: the result is the convex outline
    const feature = {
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
    const feature = {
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
    const feature = {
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
    const feature = { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: [flat] } };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 5 });

    // prettier-ignore
    assert.deepEqual(result.geometry.coordinates, [[[[0, 45], [0.01, 45], [0.02, 45], [0, 45]]]]);
  });

  it('should leave the input unchanged', async () => {
    const feature = {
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
    const feature = { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: [] } };

    const result = await mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 5 });

    assert.deepEqual(result.geometry, { type: 'MultiPolygon', coordinates: [] });
  });

  it('should reject a geometry that is not a MultiPolygon', async () => {
    const feature = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: SQUARE } };

    await assert.rejects(mergePolygonsByDistance(feature, { maxDistance: 4, maxEdge: 5 }), {
      name: 'TypeError',
      message: 'Expected a GeoJSON Feature with a MultiPolygon geometry, got Polygon',
    });
  });

  it('should return the same result as version 1.1.3 with a large maxDistance', async () => {
    const example = JSON.parse(fs.readFileSync(path.join(__dirname, '../example/example.geojson'), 'utf8'));
    const expected = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/example_4km_6km.geojson'), 'utf8'));

    const result = await mergePolygonsByDistance(example, { maxDistance: 4, maxEdge: 6 });

    assert.deepEqual(result, expected);
  });

  it('should return the same result as version 1.1.3 with a small maxDistance', async () => {
    const example = JSON.parse(fs.readFileSync(path.join(__dirname, '../example/example.geojson'), 'utf8'));
    const expected = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/example_1km_2km.geojson'), 'utf8'));

    const result = await mergePolygonsByDistance(example, { maxDistance: 1, maxEdge: 2 });

    assert.deepEqual(result, expected);
  });
});
