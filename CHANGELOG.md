# Changelog

## 2.0.0

The functions and the command options keep their names. This is a major version because the minimum Node.js version changes, and because some results change where version 1 was wrong.

### Breaking changes

- Node.js 18.11 or later is required.
- The command stops with an error on an unknown option or an invalid number. Before, it ignored them and used the default values without a warning. The README of version 1 showed `--maxdistance`, which never worked: use `--maxDistance` or `--max-distance`.
- `mergePolygonsByDistance` rejects a geometry that is not a `MultiPolygon` with a clear `TypeError`.
- `mergePolygonsByDistance` and `minDistanceBetweenPolygon` reject a ring whose first and last positions differ, which is not valid GeoJSON. Version 1 only checked some of the polygons.
- The command help and error messages are in English only.

### Fixed

- The result is always valid GeoJSON. When the hull of a group was in several parts, version 1 nested a `MultiPolygon` in the result: these parts are now separate polygons.
- The distance between two polygons no longer depends on their order. Version 1 only measured from the points of the first one, so it could miss a small polygon close to the side of a large one.
- Polygons that touch, that overlap, or that contain one another, are at a distance of exactly 0 and are always merged. For a polygon in a hole, the distance is measured to the edge of the hole.
- The distance is right near the 180° meridian, for a polygon that crosses it, that is split there, or whose longitudes go past 180. Version 1 could measure 1255 km or 5.6 km for the same two polygons, depending on their order. A side that spans more than 180° and less than 360° of longitude is read as crossing this meridian. The returned coordinates stay as they were written.
- For a ring that goes around a pole without a side along this pole, the distance is always measured to the ring, even from a polygon closer to the pole.
- `--maxDistance 0` is no longer replaced by 4.
- The nearest point on a side is computed with the real length of a degree of longitude. Version 1 overestimated some distances, more so far from the equator.
- Polygons whose points are all aligned no longer crash the merge.
- `getAllPoints` returns points with empty `properties`, instead of their index.

### Changed

- The package is 15 kB instead of 127 MB: version 1.1.x contained the `node_modules` of the example.
- The merge is faster: the example takes about 0.1 s instead of 1.7 s. In tests on polygons of 4 to 500 sides, it was 3 to 50 times faster, and 1.3 to 4 times faster on polygons with detailed holes, which version 1 ignored.
- Turf is updated from version 6 to 7, and only the five modules in use are installed. `bluebird`, `lodash` and `yargs` are removed.
- In Turf 7, 1 degree is 0.12% shorter in kilometers than in Turf 6. Merges with `units: 'degrees'` can differ slightly.
