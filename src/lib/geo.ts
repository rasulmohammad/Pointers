// Walking geometry for the member app. Plain math, no dependencies.
// Positions stay on the phone. Nothing here talks to the server.

export interface LatLng {
  lat: number;
  lng: number;
}

export interface TimedPoint extends LatLng {
  /** Milliseconds since 1970. */
  timestamp: number;
}

// ASSUMPTION: below this speed the member is standing, not walking.
// Normal walking is about 1.3 m/s. GPS drift while standing is often 0.2 to 0.4 m/s.
export const WALKING_SPEED_MPS = 0.5;

// ASSUMPTION: a place counts as ahead within this angle of the walking direction (DESIGN.md).
export const AHEAD_HALF_ANGLE_DEG = 45;

// ASSUMPTION: closer than this, the bearing to a place is noise. The member is at the place.
export const MIN_BEARING_DISTANCE_METRES = 10;

const EARTH_RADIUS_METRES = 6_371_000;

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

/**
 * Straight-line distance in metres (haversine).
 * Guess: in a street grid, straight-line distance is close enough to walking distance for ranking.
 */
export function walkingDistance(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METRES * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Compass bearing from a to b, in degrees from 0 (north) to 360. */
export function bearing(a: LatLng, b: LatLng): number {
  const φ1 = toRad(a.lat);
  const φ2 = toRad(b.lat);
  const dλ = toRad(b.lng - a.lng);
  const y = Math.sin(dλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(dλ);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** Smallest angle between two bearings, from 0 to 180 degrees. */
export function angleBetween(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/**
 * Walking direction from the last 3 positions, not the compass.
 * Uses the oldest and the newest of the last 3, which smooths GPS jitter.
 * Returns null when there are fewer than 2 positions or the speed is below walking speed.
 */
export function walkingHeading(points: readonly TimedPoint[]): number | null {
  const last = points.slice(-3);
  if (last.length < 2) return null;
  const first = last[0];
  const newest = last[last.length - 1];
  const seconds = (newest.timestamp - first.timestamp) / 1000;
  if (seconds <= 0) return null;
  const speed = walkingDistance(first, newest) / seconds;
  if (speed < WALKING_SPEED_MPS) return null;
  return bearing(first, newest);
}

/**
 * True when the place is within 45 degrees of the walking direction.
 * Always false when heading is null (below walking speed) or when the member is at the place.
 */
export function isAhead(heading: number | null, here: LatLng, place: LatLng): boolean {
  if (heading === null) return false;
  if (walkingDistance(here, place) < MIN_BEARING_DISTANCE_METRES) return false;
  return angleBetween(heading, bearing(here, place)) <= AHEAD_HALF_ANGLE_DEG;
}
