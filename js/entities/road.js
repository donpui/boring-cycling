import { CANVAS_HEIGHT, CANVAS_WIDTH, ROAD_PARAMS } from '../constants.js';

export const horizon = 236;
const depth = CANVAS_HEIGHT - horizon;
export const projection = depth / (CANVAS_HEIGHT - ROAD_PARAMS.horizon);

// Distances in metres from the camera. Reserve the first few metres of
// visibility for a smooth fade in, before anything can touch the rider.
export const far = 45;
const near = 9;
export const scaleAt = distance => near / Math.max(distance, 1);
export const progressAt = distance => (scaleAt(distance) - near / far) / (1 - near / far);
export const groundAt = distance => ROAD_PARAMS.horizon + progressAt(distance) * (CANVAS_HEIGHT - ROAD_PARAMS.horizon);
// The distance at which the ground sits at a given height, the inverse of groundAt.
export const distanceAt = y => near / (near / far + (1 - near / far) * (y - ROAD_PARAMS.horizon) / (CANVAS_HEIGHT - ROAD_PARAMS.horizon));
// A rider seen from behind shrinks a little less than the road does, so they
// stay easy to follow when moving up the lane.
export const riderScale = foot => .4 + .6 * Math.min(1, foot / 510);
export const visibility = distance => Math.max(0, Math.min(1, (far - distance) / 4));

export function drawRoadMarkings(ctx, travelled) {
    const spacing = 6;
    for (let d = far - travelled % spacing; d > near - 2; d -= spacing) {
        const end = d + 2;
        ctx.fillStyle = '#fff9dfaa';
        ctx.beginPath();
        for (const [distance, side] of [[d,-1],[d,1],[end,1],[end,-1]]) {
            const z = progressAt(distance);
            ctx.lineTo(CANVAS_WIDTH / 2 + side * scaleAt(distance) * 5, horizon + z * depth);
        }
        ctx.fill();
    }
}
