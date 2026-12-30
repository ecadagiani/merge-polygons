import { setImmediate as nextTurn } from 'node:timers/promises';
import { concave } from '@turf/concave';
import { convex } from '@turf/convex';
import { distance } from '@turf/distance';
import {
  convertLength,
  degreesToRadians,
  featureCollection,
  multiPolygon,
  point,
  radiansToLength,
  type Units,
} from '@turf/helpers';
import { coordAll } from '@turf/meta';
import type { Feature, FeatureCollection, GeoJSON, GeoJsonProperties, MultiPolygon, Point, Position } from 'geojson';

// larger than the rounding of any distance, so that a shortcut never skips the nearest side
const ROUNDING_MARGIN_KM = 0.001;
// two polygons closer than this touch
const TOUCHING_KM = 1e-9;

type Ring = Position[];

interface Box {
  west: number;
  south: number;
  east: number;
  north: number;
  /** length of a degree of longitude where it is the shortest, relative to the equator */
  shortestDegree: number;
}

interface Segment {
  start: Position;
  end: Position;
  box: Box;
}

/** Everything the distance calculation needs to know about a polygon, computed only once */
interface PreparedPolygon {
  coordinates: Ring[];
  rings: Ring[];
  segments: Segment[];
  box: Box;
  hasInside: boolean;
}

export interface MergeOptions {
  /** Distance (in 'units') up to which two polygons are merged. Polygons linked through others can be farther apart. */
  maxDistance: number;
  /**
   * Maximum length (in 'units') of the edges of an outline, ignored when it leaves no triangle to draw: the outline is
   * then convex. Must be greater than maxDistance, else maxDistance + 1 is used.
   */
  maxEdge: number;
  /** Kilometers by default */
  units?: Units;
}

function checkRingIsClosed(ring: Ring) {
  const first = String(ring[0]);
  const last = String(ring[ring.length - 1]);
  if (first !== last) {
    throw new TypeError(`Expected the first and last positions of a ring to be the same, got [${first}] and [${last}]`);
  }
}

function moveRing(ring: Ring, turns: number) {
  return turns === 0 ? ring : ring.map(([x, y]) => [x + turns * 360, y]);
}

/**
 * Same ring, with longitudes that go past 180 instead of jumping to -180.
 * A side of exactly 360 degrees is kept: it goes around the world.
 */
function unwrapRing(ring: Ring) {
  let turns = 0;
  return ring.map(([x, y], index) => {
    const step = index === 0 ? 0 : x - ring[index - 1][0];
    if (Math.abs(step) > 180 && Math.abs(step) < 360) turns -= Math.sign(step);
    return [x + turns * 360, y];
  });
}

function getBox(positions: Position[]) {
  const box: Box = { west: Infinity, south: Infinity, east: -Infinity, north: -Infinity, shortestDegree: 0 };
  for (const [x, y] of positions) {
    box.west = Math.min(box.west, x);
    box.south = Math.min(box.south, y);
    box.east = Math.max(box.east, x);
    box.north = Math.max(box.north, y);
  }
  const farthestLatitude = Math.max(Math.abs(box.south), Math.abs(box.north));
  box.shortestDegree = Math.max(0, Math.cos(degreesToRadians(farthestLatitude)));
  return box;
}

function getSegments(rings: Ring[]): Segment[] {
  return rings.flatMap((ring) =>
    ring.slice(1).map((end, index) => ({ start: ring[index], end, box: getBox([ring[index], end]) })),
  );
}

function preparePolygon(coordinates: Ring[]): PreparedPolygon {
  coordinates.forEach(checkRingIsClosed);
  const [outline = [], ...holes] = coordinates.map(unwrapRing);
  const { west, east } = getBox(outline);
  const rings = [outline];
  for (const hole of holes) {
    const holeBox = getBox(hole);
    // a hole can be written one turn away from its outline
    rings.push(moveRing(hole, Math.round((west + east - holeBox.west - holeBox.east) / 720)));
  }
  return {
    coordinates,
    rings,
    segments: getSegments(rings),
    box: getBox(rings.flat()),
    // a ring around a pole ends one turn away from its start, so it has no inside in longitude and latitude
    hasInside: rings.every((ring) => ring[0]?.[0] === ring[ring.length - 1]?.[0]),
  };
}

/** Lower bound of the distance between two boxes, whatever the turn (360 degrees of longitude) each one is written in */
function minDistanceBetweenBoxes(box1: Box, box2: Box, units: Units) {
  const latitudeGap = Math.max(0, box1.south - box2.north, box2.south - box1.north);
  const eastwardGap = Math.max(box1.west - box2.east, box2.west - box1.east);
  const westwardGap = 360 - Math.max(box1.east, box2.east) + Math.min(box1.west, box2.west);
  const longitudeGap = Math.max(0, Math.min(eastwardGap, westwardGap));
  // haversine formula, with the smallest value of each term
  const haversine =
    Math.sin(degreesToRadians(latitudeGap) / 2) ** 2 +
    Math.sin(degreesToRadians(longitudeGap) / 2) ** 2 * box1.shortestDegree * box2.shortestDegree;
  return (
    radiansToLength(2 * Math.asin(Math.min(1, Math.sqrt(haversine))), units) -
    convertLength(ROUNDING_MARGIN_KM, 'kilometers', units)
  );
}

/**
 * Position of the segment [start, end] that is the closest to a position.
 * A degree of longitude gets shorter towards the poles, so longitudes are scaled by the cosine of the latitude.
 */
function nearestPositionOnSegment(position: Position, { start, end }: Segment): Position {
  const scale = Math.cos((position[1] * Math.PI) / 180);
  const segmentX = (end[0] - start[0]) * scale;
  const segmentY = end[1] - start[1];
  const lengthSquared = segmentX ** 2 + segmentY ** 2;
  if (lengthSquared === 0) return start;

  const positionX = (position[0] - start[0]) * scale;
  const positionY = position[1] - start[1];
  const ratio = (positionX * segmentX + positionY * segmentY) / lengthSquared;
  if (ratio <= 0) return start;
  if (ratio >= 1) return end;
  return [start[0] + ratio * (end[0] - start[0]), start[1] + ratio * segmentY];
}

/** Which side of the segment a position is on: positive, negative, or 0 when aligned */
function side({ start, end }: Segment, position: Position) {
  return (end[0] - start[0]) * (position[1] - start[1]) - (end[1] - start[1]) * (position[0] - start[0]);
}

function segmentsCross(segment1: Segment, segment2: Segment) {
  return (
    side(segment1, segment2.start) * side(segment1, segment2.end) < 0 &&
    side(segment2, segment1.start) * side(segment2, segment1.end) < 0
  );
}

/** In how many turns a position is inside a ring (even-odd rule). It can be several when the ring is wider than 360 degrees */
function countTurnsInside([longitude, y]: Position, ring: Ring, box: Box) {
  let count = 0;
  for (let x = longitude + 360 * Math.ceil((box.west - longitude) / 360); x <= box.east; x += 360) {
    let inside = false;
    for (let index = 1; index < ring.length; index++) {
      const [x1, y1] = ring[index - 1];
      const [x2, y2] = ring[index];
      if (y1 > y !== y2 > y && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) inside = !inside;
    }
    if (inside) count++;
  }
  return count;
}

function isInside(position: Position, { rings, box, hasInside }: PreparedPolygon) {
  if (!hasInside) return false;
  const [inOutline, ...inHoles] = rings.map((ring) => countTurnsInside(position, ring, box));
  // a hole can be in another turn than the outline around the position, so all the turns are counted together
  return inOutline > inHoles.reduce((sum, count) => sum + count, 0);
}

/** Minimum distance between two prepared polygons */
function getDistance(polygon1: PreparedPolygon, polygon2: PreparedPolygon, units: Units) {
  if (isInside(polygon1.rings[0][0], polygon2) || isInside(polygon2.rings[0][0], polygon1)) return 0;

  let minDistance = Infinity;
  // compare in every turn that puts the polygons at most half a world apart
  const firstTurn = Math.ceil((polygon1.box.west - polygon2.box.east - 180) / 360);
  const lastTurn = Math.floor((polygon1.box.east - polygon2.box.west + 180) / 360);
  for (let turn = firstTurn; turn <= lastTurn; turn++) {
    const segments2 = turn === 0 ? polygon2.segments : getSegments(polygon2.rings.map((ring) => moveRing(ring, turn)));
    for (const segment1 of polygon1.segments) {
      for (const segment2 of segments2) {
        if (minDistanceBetweenBoxes(segment1.box, segment2.box, units) >= minDistance) continue;
        if (segmentsCross(segment1, segment2)) return 0;
        minDistance = Math.min(
          minDistance,
          distance(segment1.start, nearestPositionOnSegment(segment1.start, segment2), { units }),
          distance(segment2.start, nearestPositionOnSegment(segment2.start, segment1), { units }),
        );
      }
    }
  }
  return minDistance < convertLength(TOUCHING_KM, 'kilometers', units) ? 0 : minDistance;
}

/**
 * Minimum distance between two polygons, in kilometers unless other units are given. It is 0 when they touch or overlap.
 * @param polygon1 coordinates of the first polygon
 * @param polygon2 coordinates of the second polygon
 * @throws {TypeError} when a ring is not closed
 */
export function minDistanceBetweenPolygon(
  polygon1: Position[][],
  polygon2: Position[][],
  units: Units = 'kilometers',
): number {
  return getDistance(preparePolygon(polygon1), preparePolygon(polygon2), units);
}

/** All the points of a GeoJSON object */
export function getAllPoints(feature: GeoJSON): FeatureCollection<Point> {
  return featureCollection(coordAll(feature).map((coordinates) => point(coordinates)));
}

async function groupPolygonsByDistance(polygons: Ring[][], maxDistance: number, units: Units) {
  const groups: Ring[][][] = [];
  let ungrouped = polygons.map(preparePolygon);
  while (ungrouped.length > 0) {
    const group = [ungrouped[0]];
    let toVisit = [ungrouped[0]];
    ungrouped = ungrouped.slice(1);
    while (toVisit.length > 0) {
      const [source, ...others] = toVisit;
      const near: PreparedPolygon[] = [];
      const distant: PreparedPolygon[] = [];
      for (const polygon of ungrouped) {
        const isNear =
          minDistanceBetweenBoxes(source.box, polygon.box, units) <= maxDistance &&
          getDistance(source, polygon, units) <= maxDistance;
        (isNear ? near : distant).push(polygon);
      }
      group.push(...near);
      toVisit = [...near, ...others];
      ungrouped = distant;
      // let the other tasks of the process run during long merges
      await nextTurn();
    }
    groups.push(group.map(({ coordinates }) => coordinates));
  }
  return groups;
}

/** Outline of a group of polygons: the coordinates of one or several polygons */
function getHull(polygons: Ring[][], options: { units: Units; maxEdge: number }): Ring[][] {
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
 * Merges the polygons that are near each other into bigger polygons.
 * The result keeps the properties, but `null` becomes an empty object. The `id` and the `bbox` of the feature are not kept.
 * @returns a promise rejected with a TypeError when the geometry is not a MultiPolygon or when a ring is not closed
 */
export async function mergePolygonsByDistance<P extends GeoJsonProperties = GeoJsonProperties>(
  { properties, geometry }: Feature<MultiPolygon, P>,
  { maxDistance, units = 'kilometers', maxEdge }: MergeOptions,
): Promise<Feature<MultiPolygon, P>> {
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

// Without it, `import x from 'merge-polygons'`, valid with version 1, is undefined once compiled by TypeScript or Babel.
export default { mergePolygonsByDistance, minDistanceBetweenPolygon, getAllPoints };
