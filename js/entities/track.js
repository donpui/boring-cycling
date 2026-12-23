import { projection, scaleAt } from './road.js';

// The road's centreline and elevation, in metres, as sums of long waves.
// Rows are [amplitude, wavelength / 2π, phase]. The scenery shader evaluates
// the same tables, so sprites and landscape stay on the same road.
export const bends = [[17, 78, 0], [4.2, 37, 1.1]];
export const hills = [[1.5, 64, .4], [.35, 27, 2]];

// Bends start beyond this distance, which keeps steering around the rider
// independent of the road ahead.
export const pivot = 10;

const height = (waves, s) => waves.reduce((sum, [a, l, p]) => sum + a * Math.sin(s / l + p), 0);
const slope = (waves, s) => waves.reduce((sum, [a, l, p]) => sum + a / l * Math.cos(s / l + p), 0);
const curve = (waves, s) => waves.reduce((sum, [a, l, p]) => sum - a / l ** 2 * Math.sin(s / l + p), 0);

const flat = { x: 0, y: 0 };
let position = null;

// Everything the renderer needs to place the camera on the track.
export function follow(travelled) {
    position = travelled;
    const s = travelled + pivot;
    return { x: height(bends, s), heading: slope(bends, s), y: height(hills, s), pitch: slope(hills, s) };
}

function drift(waves, distance) {
    const s = position + pivot;
    return height(waves, position + distance) - height(waves, s) - slope(waves, s) * (distance - pivot);
}

// Screen offset of an object standing on the road, in the sprites' coordinates.
export function bendAt(distance) {
    if (position === null || distance <= pivot) return flat;
    const scale = 100 * scaleAt(distance);
    return { x: drift(bends, distance) * scale, y: -drift(hills, distance) * scale / projection };
}

// Lean the rider into the corner, more at speed.
export function cornering(speedKmh) {
    if (position === null) return 0;
    const pull = curve(bends, position + pivot) * (speedKmh / 3.6) ** 2 / 9.8;
    return Math.max(-.13, Math.min(.13, pull));
}
