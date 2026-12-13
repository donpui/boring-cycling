import { drawCypress } from './cypress.js';
import { CANVAS_HEIGHT } from '../constants.js';
import { far, horizon, progressAt, visibility } from './road.js';

// Build a seamless repeating strip from the foreground asphalt only.
const asphalt = document.createElement('canvas');
const surface = new Image();
surface.onload = () => {
    asphalt.width = surface.naturalWidth;
    asphalt.height = 144;
    const ctx = asphalt.getContext('2d');
    const top = surface.naturalHeight - 166;
    ctx.drawImage(surface, 0, top, asphalt.width, 144, 0, 0, asphalt.width, 144);
    for (let i = 0; i < 22; i++) {
        ctx.globalAlpha = 1 - i / 22;
        ctx.drawImage(surface, 0, top + 144 + i, asphalt.width, 1, 0, i, asphalt.width, 1);
    }
};
surface.src = new URL('../../assets/riviera.webp', import.meta.url).href;

// Project the asphalt onto a moving ground plane. Cache the perspective
// lookup when the viewport changes, leaving only texture sampling per frame.
export class Landscape {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
    }

    resize() {
        const { canvas, ctx } = this;
        const ratio = Math.min(1.5, window.devicePixelRatio, 1800 / canvas.clientWidth);
        canvas.width = Math.round(canvas.clientWidth * ratio);
        canvas.height = Math.round(canvas.clientHeight * ratio);
        const { width, height } = canvas;
        this.sky = Math.round(height * horizon / CANVAS_HEIGHT);
        this.span = Math.max(width, 1.5 * height);
        this.rows = [];
        for (let y = this.sky; y < height; y += 2) {
            const t = (y - this.sky) / (height - this.sky);
            const half = Math.min(width / 2, this.span * 1.52 * t);
            const sample = half / (this.span * (1 + 4 * t)) * 1.33;
            this.rows.push({ y, half, sample, distance: 45 / (1 + 4 * t), alpha: Math.min(.9, t * 5) });
        }
        this.shade = ctx.createLinearGradient(0, height * .6, 0, height);
        this.shade.addColorStop(0, '#04081000');
        this.shade.addColorStop(1, '#040810c9');
    }

    draw(travelled) {
        const { canvas, ctx, span, sky } = this;
        if (!surface.complete || !surface.naturalWidth) return;
        const { width, height } = canvas;
        ctx.clearRect(0, 0, width, height);
        const w = asphalt.width;
        for (const row of this.rows) {
            if (!row.half) continue;
            const v = 1 - ((row.distance + travelled) % 8) / 8;
            ctx.globalAlpha = row.alpha;
            ctx.drawImage(asphalt, (.5 - row.sample) * w, 142 * v,
                row.sample * w * 2, 2, width / 2 - row.half, row.y, row.half * 2, 2);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = this.shade;
        ctx.fillRect(0, sky, width, height - sky);

        // Trees stand farther from the road than the reflector posts.
        const first = Math.ceil((travelled + 9) / 11);
        for (let i = first + 3; i >= first; i--) {
            const d = i * 11 - travelled;
            if (d >= far) continue;
            const z = progressAt(d);
            const x = width / 2 + span * 2.14 * z;
            const size = height * (0.055 + 1.53 * z) * (1 + (i % 3) * .12);
            if (x - size / 8 < width) {
                drawCypress(ctx, i, x, sky + z * (height - sky), size, visibility(d));
            }
        }

        // Reflector posts along the two shoulders have the same world speed
        // as the lane paint, but sweep outwards with the road edges.
        for (let d = far - travelled % 7; d > 9; d -= 7) {
            const z = progressAt(d);
            const y = sky + z * (height - sky);
            const size = height * (.012 + .26 * z);
            for (const side of [-1, 1]) {
                const x = width / 2 + side * span * 1.59 * z;
                if (x < -size || x > width + size) continue;
                ctx.save();
                ctx.globalAlpha = visibility(d);
                ctx.translate(x, y);
                ctx.scale(size, size);
                ctx.fillStyle = '#17172470';
                ctx.beginPath();
                ctx.ellipse(.46, .04, .55, .058, .08, 0, Math.PI * 2);
                ctx.fill();
                const light = ctx.createLinearGradient(-.09, 0, .09, 0);
                light.addColorStop(0, '#fff5db');
                light.addColorStop(.6, '#ded5bf');
                light.addColorStop(.61, '#807975');
                light.addColorStop(1, '#534f4a');
                ctx.fillStyle = light;
                ctx.beginPath();
                ctx.roundRect(-.09, -1, .18, 1, [.035, .035, 0, 0]);
                ctx.fill();
                ctx.fillStyle = '#272427';
                ctx.fillRect(-.09, -.9, .18, .24);
                ctx.fillStyle = side < 0 ? '#fff1be' : '#ff5523';
                ctx.fillRect(-.063, -.85, .075, .14);
                ctx.restore();
            }
        }
    }
}
