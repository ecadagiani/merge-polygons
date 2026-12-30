# merge-polygons

npm package, library and command, that merges the nearby polygons of a GeoJSON `MultiPolygon`. `README.md` covers installation, options, and usage. This file holds what the code does not tell you.

## Compatibility

Unknown npm users depend on this package, so a renamed option or a different result breaks code nobody here can see. The public API is:

- the exports of `index.js`;
- every option form that `parseOptions` accepts, including those missing from the help, such as `--max-distance` and `-d=4`;
- the coordinates returned for a given input, in the same order.

Fixing a wrong result changes the API too. When a change touches any of these, or raises `engines.node`, say so explicitly, add it to `CHANGELOG.md`, and leave the version number and the npm release to the maintainer.

## Traps

- `test/fixtures/` holds results recorded with version 1.1.3, not snapshots of the current code. When a test that reads them fails, the result changed for users: fix the code, and never regenerate a fixture to make the test pass.
- `files` in `package.json` lists each published source file. Add every new one: the tests pass without it, but the published package fails on `require`. Check the list with `npm pack --dry-run`.
- `minDistanceBetweenPolygon` computes distances by hand on purpose. Turf's `pointToLineDistance` is slower and follows the curve of the Earth, while a GeoJSON side is a straight line in longitude and latitude, so using it changes results.
- The merge skips polygons and sides whose bounding boxes are too far apart. If `minDistanceBetweenBoxes` returns more than the real distance, at any latitude or across the 180° meridian, polygons silently stay apart. When you change it, compare the groups with and without the skips on random inputs.
- The option descriptions exist in both `HELP` in `index.js` and `README.md`, and no test compares them: change both.
- Run `npm test` on the oldest Node.js version that `engines` allows when you use a Node.js API that is new to the code. `npm run lint` needs a more recent version.
- `devEngines` in both `package.json` files requires npm 11.10 or later, because older versions ignore `min-release-age` in `.npmrc`, the 7-day wait on new dependency versions. npm before 10.9 ignores `devEngines` too: never add or update a dependency with it.
- The commands in the Example section of the README overwrite `example/example_merged.geojson`, which Git tracks. Write to another path, or leave that file out of your change.
