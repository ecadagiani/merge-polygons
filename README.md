# merge-polygons

https://www.npmjs.com/package/merge-polygons

Merge non-contiguous GeoJSON polygons into multiple concave polygons based on the distance between them.

![Before: many separate polygons](https://raw.githubusercontent.com/ecadagiani/merge-polygons/main/docs/nonMerged.png)
![After: the near polygons are merged](https://raw.githubusercontent.com/ecadagiani/merge-polygons/main/docs/merged.png)

Requires Node.js 18.11 or later.

Coming from version 1? Read the [changelog](https://github.com/ecadagiani/merge-polygons/blob/main/CHANGELOG.md).

## Usage

The input is a GeoJSON `Feature` with a `MultiPolygon` geometry, and so is the output.

### Command

```bash
npx merge-polygons -i input.geojson -o output.geojson --maxDistance 4 --maxEdge 6 --units kilometers
```

```
Options:
  -i, --input        Input path of geojson file                       [required]
  -o, --output       Output path of geojson file     [default: "output.geojson"]
  -d, --maxDistance  distance (in 'units') to consider polygons belonging to the
                     same group                                     [default: 4]
  -e, --maxEdge      the length (in 'units') of an edge necessary for part of
                     the hull to become concave. Must be greater than
                     maxDistance, else maxDistance + 1 is used.     [default: 5]
  -u, --units        can be kilometers, meters, centimeters, millimeters, miles,
                     nauticalmiles, yards, feet, inches, degrees, or radians
                                                         [default: "kilometers"]
  -h, --help         Show help
      --version      Show version number
```

### Install

```bash
npm install merge-polygons
```

### Library

```javascript
const { mergePolygonsByDistance } = require('merge-polygons');

const geoResult = await mergePolygonsByDistance(geoInput, { maxDistance: 5, units: 'kilometers', maxEdge: 6 });
```

`maxDistance` and `maxEdge` have no default value in the library.

The TypeScript types are included.

## Tips

- Every polygon is redrawn from its points, even one that is merged with no other: its holes and its hollow parts can be filled.
- `maxEdge` also applies to the sides of your polygons: the parts whose points are farther apart than `maxEdge` are cut out. If a large polygon with long straight sides disappears from the result, increase `maxEdge`.
- The outline of a group on both sides of the 180° meridian is wrong when its longitudes jump from 180 to -180. To avoid it, write the longitudes past 180 (181 instead of -179).
- To improve performance, simplify your geometry before merging it, for example with `mapshaper` and `@turf/simplify`. This is the `mapshaper` step:

```javascript
const { 'result.geojson': buffer } = await mapshaper.applyCommands(
  `${path} -dissolve2 gap-fill-area=5km2 -o result.geojson`,
);
```

It returns a `GeometryCollection`, which `mergePolygonsByDistance` refuses: put its coordinates in a `Feature` first. See [`example/example.mts`](https://github.com/ecadagiani/merge-polygons/blob/main/example/example.mts) for the complete code.

## Example

Working in the repository, for this example or for development, requires Node.js 24, which runs TypeScript files, and npm 11.10 or later, which Node.js includes since version 24.14.1.

Clone the repository, install the dependencies, then compile the package:

```bash
npm install
npm run build
```

**Test from the command**:

```bash
npx merge-polygons -i example/example.geojson -o example/example_merged.geojson --maxDistance 4 --maxEdge 6 --units kilometers
```

**Test from code**:

```bash
cd example && npm install && npm start
```

> This will launch `example/example.mts`, which simplifies `example_complex.geojson` and merges its polygons.

## Development

The code is in `src/`. `npm test` compiles it to `dist/`, then tests the result. See [Example](#example) for the versions of Node.js and npm.

```bash
npm install
npm test
npm run lint
```

`npm run format` fixes the formatting.

To check the types of the sources, the tests and the example, install the dependencies of the example first:

```bash
npm ci --prefix example
npm run typecheck
```
