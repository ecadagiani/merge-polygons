# Changelog

## 2.0.0

The functions and the command options keep their names. This is a major version because the minimum Node.js version changes, and because some results change where version 1 was wrong.

### Breaking changes

- Node.js 18.11 or later is required.
- The command stops with an error on an unknown option or an invalid number. Before, it ignored them and used the default values without a warning. The README of version 1 showed `--maxdistance`, which never worked: use `--maxDistance` or `--max-distance`.
- `mergePolygonsByDistance` rejects a geometry that is not a `MultiPolygon` with a clear `TypeError`.
- The command help and error messages are in English only.

### Fixed

- The result is always valid GeoJSON. When the hull of a group was in several parts, version 1 nested a `MultiPolygon` in the result: these parts are now separate polygons.
- The distance between two polygons no longer depends on their order. Version 1 only measured from the points of the first one, so it could miss a small polygon close to the side of a large one.
- Polygons that overlap, or that contain one another, are at a distance of 0 and are always merged. For a polygon in a hole, the distance is measured to the edge of the hole.
- `--maxDistance 0` is no longer replaced by 4.
- The nearest point on a side is computed with the real length of a degree of longitude. Version 1 overestimated some distances, more so far from the equator.
- Polygons whose points are all aligned no longer crash the merge.
- `getAllPoints` returns points with empty `properties`, instead of their index.

### Changed

- The package is 15 kB instead of 127 MB: version 1.1.x contained the `node_modules` of the example.
- The merge of the example takes about 30% less time.
- Turf is updated from version 6 to 7, and only the five modules in use are installed. `bluebird`, `lodash` and `yargs` are removed.
- In Turf 7, 1 degree is 0.12% shorter in kilometers than in Turf 6. Merges with `units: 'degrees'` can differ slightly.
