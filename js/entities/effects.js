import { CANVAS_WIDTH } from '../constants.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export function beginCrash(bike) {
    const x = bike.x + bike.width / 2;
    const direction = x > CANVAS_WIDTH / 2 ? -1 : 1;
    return {
        direction,
        elapsed: 0,
        duration: reducedMotion.matches ? 180 : 1050,
        reduced: reducedMotion.matches,
    };
}

// The rear wheel slides out before the rider lands. The first bounce
// loses most of the fall energy and the second settles on the road.
export function crashPose(crash) {
    const { direction, elapsed } = crash;
    const t = elapsed / 1000;
    const fall = Math.min(1, t / .49);
    const slide = 1 - (1 - Math.min(1, t / .88)) ** 3;
    const after = Math.max(0, t - .49);
    const bounce = Math.abs(Math.sin(after * 14)) * Math.exp(-after * 8);
    return {
        direction,
        fall,
        slide,
        lean: direction * (1.42 * fall ** 1.65 - .42 * bounce),
        lift: 12 * Math.sin(Math.PI * fall) + 18 * bounce,
        after,
    };
}

// Local coordinates are centred on the rear tire with square pixels.
export function drawSkid(ctx, pose) {
    const { direction, slide, after } = pose;
    ctx.save();
    ctx.scale(direction, 1);
    ctx.strokeStyle = '#141316a8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(22 * slide, 12 * slide, 44 * slide, 21 * slide);
    ctx.stroke();
    if (after > 0) {
        ctx.translate(99, -4);
        for (let i = 0; i < 24; i++) {
            const life = .23 + (i % 6) * .06;
            const t = after / life;
            if (t >= 1) continue;
            const x = Math.sin(i * 42) * (40 + 4 * i) * t;
            const y = -4 * t * (1 - t) * (8 + i * 1.7);
            ctx.globalAlpha = (1 - t) ** 2;
            ctx.fillStyle = i % 3 ? '#ffca70' : '#fff3ce';
            ctx.beginPath();
            ctx.ellipse(x, y, 4 - t * 3, 1.1, Math.atan2(y, x), 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.restore();
}
