# Changelog

## 2.0.0

The functions and the command options keep their names. This is a major version because the minimum Node.js version changes, because the command is stricter, and because some results change where version 1 was wrong.

### Breaking changes

- Node.js 18.11 or later is required.
- The command stops with an error on these forms, which version 1 accepted without a warning:
  - The abbreviations `--i`, `--o`, `--d`, `--e` and `--u`. They worked: use one dash (`-i`) or the full name (`--input`).
  - A negative or infinite length. Version 1 used it as given.
  - A length that is empty or not a number, such as `-d=`, `-d abc` or `-d 3km`. Version 1 used the default value.
  - An option without its value, such as `-o` at the end or `-d -o out.geojson`. Version 1 used the default value. `-o=` and `-u=` still do.
  - An unknown option. Version 1 ignored it, except in the rare forms below. Its README showed `--maxdistance`, which never worked: use `--maxDistance` or `--max-distance`.
  - An extra argument, such as the second file of `-i *.geojson`, or an option after `--`. Version 1 ignored it, except the word `help`, which printed the help.
  - Rare forms: grouped short options (`-od 2`, `-hd`), other spellings (`--max-Distance`, `--h`), options that start with `--no-` (`--no-output`), and a value attached to `--help` or `--version` (`--help=false`).
- `-od2` now means `--output d2`. In version 1, it meant `-o -d 2`.
- `mergePolygonsByDistance` rejects a geometry that is not a `MultiPolygon` with a clear `TypeError`.
- `mergePolygonsByDistance` and `minDistanceBetweenPolygon` reject a ring whose first and last positions differ, which is not valid GeoJSON. Version 1 only checked some of the polygons.
- The command help and error messages are in English only.
- The files of version 1 have moved: importing one by its path, such as `merge-polygons/mergePolygonsByDistance`, no longer works. Import `merge-polygons`, which has the same functions. Installing from the Git repository no longer works either: only the npm package contains the compiled files.

### Fixed

- The result is always a correctly nested `MultiPolygon`. When the hull of a group was in several parts, version 1 nested a `MultiPolygon` in the result: these parts are now separate polygons.
- The distance between two polygons no longer depends on their order. Version 1 only measured from the points of the first one, so it could miss a small polygon close to the side of a large one. More polygons are merged as a result. A large polygon that is now grouped with a small one can disappear from the result when its sides are longer than `maxEdge`: increase `maxEdge`.
- Polygons that touch, that overlap, or that contain one another, are at a distance of exactly 0 and are always in the same group. For a polygon in a hole, the distance is measured to the edge of the hole.
- The distance is right near the 180° meridian, for a polygon that crosses it, that is split there, or whose longitudes go past 180. Version 1 could measure 1255 km or 5.6 km for the same two polygons, depending on their order. A side that spans more than 180° and less than 360° of longitude is read as crossing this meridian. The returned coordinates stay as they were written, so the outline of a group on both sides of this meridian is still wrong, as in version 1. To avoid it, write the longitudes past 180 (181 instead of -179).
- For a ring that goes around a pole without a side along this pole, the distance is always measured to the ring, even from a polygon closer to the pole.
- `--maxDistance 0` is no longer replaced by 4.
- `--maxEdge 0` is no longer replaced by 5. It follows the documented rule: `maxDistance + 1` is used.
- When an option is repeated, as in `-d 1 -d 2`, the last value is used. Version 1 gave a wrong result or crashed.
- A text value attached to its short option is used, as in `-umeters` or `-oresult.geojson`. Version 1 read each letter as an option, or crashed.
- The nearest point on a side is computed with the real length of a degree of longitude. Version 1 overestimated some distances, more so far from the equator.
- Polygons whose points are all aligned no longer crash the merge.
- `getAllPoints` returns points with empty `properties`, instead of their index.

### Changed

- The TypeScript types are included.
- The package is about 24 kB instead of 127 MB: version 1.1.x contained the `node_modules` of the example.
- The merge is faster: the example takes about 0.1 s instead of 1.7 s. The gain depends on the shapes. Polygons with detailed holes can take longer than with version 1, which ignored the holes.
- Turf is updated from version 6 to 7, and the package depends only on the five modules it uses. `bluebird`, `lodash` and `yargs` are removed. `@types/geojson` is added for the types.
- In Turf 7, 1 degree is 0.12% shorter in kilometers than in Turf 6. Merges with `units: 'degrees'` can differ slightly.
- The command and the library also accept the short unit names of Turf 7: `km`, `m`, `cm`, `mm`, `mi`, `nmi`, `yd`, `ft`, `in`, `deg` and `rad`.
