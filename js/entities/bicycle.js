import { crashPose } from './effects.js';
import { state } from '../state.js';
import { drawSprite } from './sprites.js';

export function drawBicycle(ctx) {
    const bike = state.bicycle;
    const ready = state.status === 'ready';
    const cadence = Math.sin(state.crankAngle) * .018;
    const foot = bike.y + bike.height;
    const scale = Math.min(1, foot / 510);
    const pose = state.crash && !state.crash.reduced ? crashPose(state.crash) : null;
    const center = bike.x + bike.width / 2;
    const { a, d } = ctx.getTransform();
    const head = foot - 154 * scale * a / d;
    ctx.save();
    if (!state.crash) {
        for (const hazard of state.hazards) {
            if (hazard.passed || !hazard.width) continue;
            const overlapX = (hazard.width + 42 * scale) / 2 - Math.abs(hazard.x - center);
            const overlapY = Math.min(hazard.y - head, foot - hazard.y + hazard.width * .4);
            const fade = Math.max(0, Math.min(1, overlapX / 18, overlapY / 35));
            ctx.globalAlpha = Math.min(ctx.globalAlpha, 1 - .63 * fade);
        }
    }
    drawSprite(ctx, 'cyclist', center, ready ? 367 : foot,
        ready ? 74 : 62 * scale, { pose, lean: bike.sway + cadence, crank: ready ? undefined : state.crankAngle });
    ctx.restore();
}

export function getBikeCollisionRect() {
    const bike = state.bicycle;
    const paddingX = (bike.width - 50 * Math.min(1, (bike.y + bike.height) / 510)) / 2;
    const headOffset = bike.height * 0.25;
    return {
        x: bike.x + paddingX,
        y: bike.y + headOffset,
        width: bike.width - paddingX * 2,
        height: bike.height - headOffset * 0.9,
    };
}

export function bikeRectLowerHalf(fullRect) {
    return {
        x: fullRect.x,
        y: fullRect.y + fullRect.height * 0.45,
        width: fullRect.width,
        height: fullRect.height * 0.55,
    };
}
