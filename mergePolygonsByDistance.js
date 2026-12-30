const { setImmediate: nextTurn } = require('node:timers/promises');
const { concave } = require('@turf/concave');
const { convex } = require('@turf/convex');
const { distance } = require('@turf/distance');
const { featureCollection, multiPolygon, point } = require('@turf/helpers');
const { coordAll } = require('@turf/meta');

/**
 * Longitude difference, taken on the short side of the antimeridian
 * @returns {Number} degrees, between -180 and 180
 */
function longitudeDelta(from, to) {
  const delta = to - from;
  if (delta > 180) return delta - 360;
  if (delta < -180) return delta + 360;
  return delta;
}

/**
 * Position of the segment [start, end] that is the closest to a position.
 * A degree of longitude gets shorter towards the poles, so longitudes are scaled by the cosine of the latitude.
 */
function nearestPositionOnSegment(position, start, end) {
  const scale = Math.cos((position[1] * Math.PI) / 180);
  const segmentX = longitudeDelta(start[0], end[0]) * scale;
  const segmentY = end[1] - start[1];
  const lengthSquared = segmentX ** 2 + segmentY ** 2;
  if (lengthSquared === 0) return start;

  const positionX = longitudeDelta(start[0], position[0]) * scale;
  const positionY = position[1] - start[1];
  const ratio = (positionX * segmentX + positionY * segmentY) / lengthSquared;
  if (ratio <= 0) return start;
  if (ratio >= 1) return end;
  return [start[0] + ratio * longitudeDelta(start[0], end[0]), start[1] + ratio * segmentY];
}

/** Which side of the line (start, end) a position is on: positive, negative, or 0 when aligned */
function side(start, end, position) {
  return (end[0] - start[0]) * (position[1] - start[1]) - (end[1] - start[1]) * (position[0] - start[0]);
}

function segmentsCross([start1, end1], [start2, end2]) {
  return (
    side(start1, end1, start2) * side(start1, end1, end2) < 0 &&
    side(start2, end2, start1) * side(start2, end2, end1) < 0
  );
}

function getSegments(polygon) {
  return polygon.flatMap((ring) => ring.slice(1).map((end, index) => [ring[index], end]));
}

/** Even-odd rule: a position in a hole is outside the polygon */
function isInside([x, y], segments) {
  const crossed = segments.filter(
    ([[x1, y1], [x2, y2]]) => y1 > y !== y2 > y && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1),
  );
  return crossed.length % 2 === 1;
}

/**
 * Minimum distance between two polygons. It is 0 when they touch or overlap.
 * @param {Array} polygon1 coordinates of the first polygon
 * @param {Array} polygon2 coordinates of the second polygon
 * @param {String} [units=kilometers] can be degrees, radians, miles, or kilometers
 * @returns {Number} minimum distance between the polygons, in the given units
 */
function minDistanceBetweenPolygon(polygon1, polygon2, units = 'kilometers') {
  const segments1 = getSegments(polygon1);
  const segments2 = getSegments(polygon2);
  if (isInside(polygon1[0][0], segments2) || isInside(polygon2[0][0], segments1)) return 0;

  let minDistance = Infinity;
  for (const segment1 of segments1) {
    for (const segment2 of segments2) {
      if (segmentsCross(segment1, segment2)) return 0;
      minDistance = Math.min(
        minDistance,
        distance(segment1[0], nearestPositionOnSegment(segment1[0], ...segment2), { units }),
        distance(segment2[0], nearestPositionOnSegment(segment2[0], ...segment1), { units }),
      );
    }
  }
  return minDistance;
}

/**
 * All the points of a GeoJSON object
 * @param {Object} feature GeoJSON feature or geometry
 * @returns {Object} FeatureCollection of points
 */
function getAllPoints(feature) {
  return featureCollection(coordAll(feature).map((coordinates) => point(coordinates)));
}

async function groupPolygonsByDistance(polygons, maxDistance, units) {
  const groups = [];
  let ungrouped = polygons;
  while (ungrouped.length > 0) {
    const group = [ungrouped[0]];
    let toVisit = [ungrouped[0]];
    ungrouped = ungrouped.slice(1);
    while (toVisit.length > 0) {
      const [source, ...others] = toVisit;
      const near = [];
      const distant = [];
      for (const polygon of ungrouped) {
        const isNear = minDistanceBetweenPolygon(source, polygon, units) <= maxDistance;
        (isNear ? near : distant).push(polygon);
      }
      group.push(...near);
      toVisit = [...near, ...others];
      ungrouped = distant;
      // let the other tasks of the process run during long merges
      await nextTurn();
    }
    groups.push(group);
  }
  return groups;
}

/**
 * Outline of a group of polygons
 * @returns {Array} coordinates of one or several polygons
 */
function getHull(polygons, options) {
  const points = getAllPoints(multiPolygon(polygons));

  const concaveHull = concave(points, options);
  if (concaveHull?.geometry.type === 'MultiPolygon') return concaveHull.geometry.coordinates;
  if (concaveHull) return [concaveHull.geometry.coordinates];

  // no triangle between the points has all its edges within maxEdge
  const convexHull = convex(points);
  if (convexHull) return [convexHull.geometry.coordinates];

  // the points are all aligned: there is no area to outline
  return polygons;
}

/**
 * Merges the polygons that are near each other into bigger polygons
 * @param {Object} feature GeoJSON feature with a MultiPolygon geometry
 * @param {Object} feature.properties
 * @param {Object} feature.geometry
 * @param {Object} options
 * @param {Number} options.maxDistance maximum distance (in 'units') between two polygons of the same group
 * @param {Number} options.maxEdge maximum length (in 'units') of the edges used to draw the outline of a group. Must be greater than maxDistance, else maxDistance + 1 is used.
 * @param {String} [options.units=kilometers] can be degrees, radians, miles, or kilometers
 * @returns {Promise<Object>} feature with a MultiPolygon geometry. It is rejected with a TypeError when the geometry is not a MultiPolygon.
 */
async function mergePolygonsByDistance({ properties, geometry }, { maxDistance, units = 'kilometers', maxEdge }) {
  if (geometry?.type !== 'MultiPolygon') {
    throw new TypeError(
      `Expected a GeoJSON Feature with a MultiPolygon geometry, got ${geometry?.type ?? 'no geometry'}`,
    );
  }
  const groups = await groupPolygonsByDistance(geometry.coordinates, maxDistance, units);
  // a maxEdge lower than maxDistance would cut the links between the polygons of a group
  const hullOptions = { units, maxEdge: maxDistance >= maxEdge ? maxDistance + 1 : maxEdge };

  return multiPolygon(
    groups.flatMap((polygons) => getHull(polygons, hullOptions)),
    properties,
  );
}

module.exports = { mergePolygonsByDistance, minDistanceBetweenPolygon, getAllPoints };
