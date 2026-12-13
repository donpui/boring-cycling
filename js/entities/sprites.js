import { drawSkid } from './effects.js';
import { drawPedaling } from './pedaling.js';
import { visibility } from './road.js';

const images = {};
for (const name of ['cyclist', 'runner', 'car', 'jack', 'cat', 'dog', 'pothole', 'trash']) {
    const image = new Image();
    image.src = new URL(`../../assets/${name}.webp`, import.meta.url).href;
    images[name] = image;
}
export const spritesReady = Promise.all(Object.values(images).map(image => image.decode()));

// Anchor each sprite at its contact with the road, in world coordinates.
export function drawSprite(ctx, name, x, y, width, { lean = 0, mirror = false, crank, pose, hop = 0, distance = 0 } = {}) {
    const image = images[name];
    if (!image.naturalWidth) return;
    const height = width * image.naturalHeight / image.naturalWidth;
    ctx.save();
    ctx.globalAlpha *= visibility(distance);
    ctx.translate(x, y);
    const { a, d } = ctx.getTransform();
    ctx.scale(1, a / d);
    if (pose) {
        ctx.translate(-pose.direction * 44 * pose.slide, -21 * pose.slide);
        drawSkid(ctx, pose);
    }
    const spread = pose ? Math.sin(pose.lean) : 0;
    const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shadow.addColorStop(0, 'rgba(12,10,19,.8)');
    shadow.addColorStop(1, 'rgba(12,10,19,0)');
    ctx.save();
    ctx.translate(width * (.18 + spread), 0);
    ctx.scale(width * (.84 + .65 * Math.abs(spread)), width * .13);
    ctx.fillStyle = shadow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    if (pose) {
        ctx.translate(0, -pose.lift);
        ctx.rotate(pose.lean + lean * (1 - pose.fall));
    } else {
        ctx.translate(0, -hop);
        ctx.rotate(lean);
    }
    if (mirror) ctx.scale(-1, 1);
    if (crank !== undefined) drawPedaling(ctx, image, width, crank, pose);
    else ctx.drawImage(image, -width / 2, -height, width, height);
    ctx.restore();
}
