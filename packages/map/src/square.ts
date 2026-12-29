import type { GeoPoint } from '@ride/api';

/** Corners of a square cell, which is named by its south-west corner. */
export const square = ({ latitude, longitude, size }: GeoPoint & { size: number }): GeoPoint[] =>
  [[0, 0], [0, 1], [1, 1], [1, 0]].map(([north, east]) => ({ latitude: latitude + north! * size, longitude: longitude + east! * size }));
