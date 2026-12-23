import { drawSkid } from './effects.js';
import { drawPedaling } from './pedaling.js';
import { recolor, wardrobe } from './colors.js';
import { visibility } from './road.js';
import { bendAt } from './track.js';

// Moving figures: a sheet of numbered frames, four to a row. The animals have
// one more frame, standing still. The runner's frames leave room at the sides
// for the arms, so they are drawn wider than the figure.
const frames = 16;
const sheets = {
    dog: { width: 370, height: 238 },
    cat: { width: 370, height: 293 },
    runner: { width: 210, height: 534, margin: 140 / 120, ground: .968 },
};

const images = {};
for (const name of ['cyclist', 'runner', 'car', 'cat', 'dog', 'pothole', 'trash', 'rival']) {
    const image = new Image();
    image.src = new URL(`../../assets/${name in sheets ? `${name}-run` : name}.webp`, import.meta.url).href;
    images[name] = image;
}

export const spritesReady = Promise.all(Object.values(images).map(image => image.decode()));

// Every look of a figure: the artwork itself, then its recoloured copies.
// These are made in the background, and join in as they are finished.
const looks = Object.fromEntries(Object.keys(wardrobe).map(name => [name, [images[name]]]));
async function dress() {
    await spritesReady;
    for (const [name, outfits] of Object.entries(wardrobe)) {
        for (const outfit of outfits) looks[name].push(await recolor(images[name], outfit));
    }
}
dress().catch(error => console.warn('Some colours are missing:', error.message));

// The oncoming rider's own jersey matches the player's, so avoid that one.
export function randomLook(name) {
    const { length = 1 } = looks[name] || [];
    const first = name === 'rival' && length > 1 ? 1 : 0;
    return first + Math.floor(Math.random() * (length - first));
}

// Anchor each sprite at its contact with the road, in world coordinates.
export function drawSprite(ctx, name, x, y, width, { lean = 0, mirror = false, crank, pose, gait, look = 0, distance = 0 } = {}) {
    if (!images[name].naturalWidth) return;
    const image = looks[name]?.[look] || images[name];
    const sheet = sheets[name];
    const { width: w, height: h, margin = 1, ground = .98 } = sheet || { width: images[name].naturalWidth, height: images[name].naturalHeight };
    const height = width * h / w;
    ctx.save();
    ctx.globalAlpha *= visibility(distance);
    const bend = bendAt(distance);
    ctx.translate(x + bend.x, y + bend.y);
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
        ctx.rotate(lean);
    }
    if (mirror) ctx.scale(-1, 1);
    if (crank !== undefined) drawPedaling(ctx, image, width, crank, pose, name === 'rival');
    else if (sheet) {
        const frame = gait === null ? frames : Math.floor(gait * frames) % frames;
        ctx.drawImage(image, frame % 4 * w + 1, Math.floor(frame / 4) * h + 1, w - 2, h - 2,
            -width * margin / 2, -height * margin * ground, width * margin, height * margin);
    } else ctx.drawImage(image, -width / 2, -height, width, height);
    ctx.restore();
}
