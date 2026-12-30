import fs from 'node:fs';
import { simplify } from '@turf/simplify';
import type { Feature, GeometryCollection, MultiPolygon, Polygon } from 'geojson';
import mapshaper from 'mapshaper';
import { mergePolygonsByDistance } from 'merge-polygons';

async function main() {
  const exampleFilePath = 'example_complex.geojson';
  const geoValue: Feature<MultiPolygon> = JSON.parse(fs.readFileSync(exampleFilePath, 'utf8'));

  const { 'result.geojson': buffer } = await mapshaper.applyCommands(
    `${exampleFilePath} -dissolve2 gap-fill-area=5km2 -o result.geojson`,
  );
  const result: GeometryCollection<Polygon | MultiPolygon> = JSON.parse(buffer.toString());
  if (result.geometries[0].type === 'Polygon') {
    geoValue.geometry.coordinates = [result.geometries[0].coordinates];
  } else {
    geoValue.geometry.coordinates = result.geometries[0].coordinates;
  }

  const simplifiedGeoValue = simplify(geoValue, { tolerance: 0.001, highQuality: false, mutate: true });

  const geoResult = await mergePolygonsByDistance(simplifiedGeoValue, {
    maxDistance: 3,
    units: 'kilometers',
    maxEdge: 4,
  });
  fs.writeFileSync('example_merged.geojson', JSON.stringify(geoResult), { flag: 'w' });
}
main();
