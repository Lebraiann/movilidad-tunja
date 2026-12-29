import { expect, it } from 'vitest';
import { centroDeGeohash, geohash } from './geohash';

it('coincide con un valor conocido', () => {
  expect(geohash(57.64911, 10.40744, 11)).toBe('u4pruydqqvj');
});

it('el centro de la celda queda a menos de 110 m del punto', () => {
  const { lat, lon } = centroDeGeohash(geohash(5.53242, -73.3616));
  const metros = Math.hypot(lat - 5.53242, lon + 73.3616) * 111_195;
  expect(metros).toBeGreaterThan(0);
  expect(metros).toBeLessThan(110);
});
