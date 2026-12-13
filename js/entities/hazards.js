import { CANVAS_WIDTH, PALLET_JACK_PARAMS } from '../constants.js';
import { state } from '../state.js';
import { checkCollision } from '../utils.js';
import { far, groundAt, scaleAt, visibility } from './road.js';
import { drawSprite } from './sprites.js';
import { spawnPedestrian } from './pedestrian.js';
import { spawnPalletJack } from './palletJack.js';

const types = {
    dog: { width: 106, crossing: true },
    cat: { width: 74, crossing: true },
    trash: { width: 78 },
    pothole: { width: 100 },
};

// Draw without replacement so short rides see variety. A pallet jack takes
// a regular slot instead of arriving alongside another obstacle.
export function spawnHazard() {
    if (state.palletJackTimer <= 0) {
        spawnPalletJack();
        state.palletJackTimer = PALLET_JACK_PARAMS.spawnInterval;
        return;
    }
    const bag = state.hazardBag;
    if (!bag.length) bag.push('runner', 'runner', 'pothole', 'trash', 'dog', 'cat');
    const [kind] = bag.splice(Math.floor(Math.random() * bag.length), 1);
    if (kind === 'runner' && spawnPedestrian()) return;

    const type = kind === 'runner' ? 'trash' : kind;
    state.hazards.push({
        type,
        distance: far,
        lane: (Math.random() - .5) * 244,
        direction: Math.random() < .5 ? 1 : -1,
        crossingPoint: 7 + Math.random() * 7,
        passed: false,
    });
}

export function updateHazards(travelled, bike, onCrash) {
    for (const hazard of state.hazards) {
        hazard.distance -= travelled;
        const { type, distance, direction, crossingPoint } = hazard;
        const { width, crossing } = types[type];
        const scale = scaleAt(distance);
        // Animals approach from the shoulder and continue across the lane.
        // Vary the crossing point so either side can be the safe route.
        const lateral = crossing
            ? direction * Math.min(210, Math.max(-210, (crossingPoint - distance) * 19))
            : hazard.lane;
        hazard.x = CANVAS_WIDTH / 2 + lateral * scale;
        hazard.y = groundAt(distance);
        hazard.width = width * scale;
        if (hazard.passed || !bike) continue;
        const hitWidth = hazard.width * (crossing ? .65 : .8);
        const hitHeight = (type === 'pothole' ? 24 : 34) * scale;
        const footprint = {
            x: hazard.x - hitWidth / 2, y: hazard.y - hitHeight,
            width: hitWidth, height: hitHeight,
        };
        if (checkCollision(footprint, bike)) {
            onCrash(type);
            return;
        }
        if (footprint.y > bike.y + bike.height) {
            hazard.passed = true;
            state.avoided += crossing ? 2 : 1;
        }
    }
    state.hazards = state.hazards.filter(hazard => hazard.distance > 6);
}

export function drawHazards(ctx) {
    for (let i = state.hazards.length - 1; i >= 0; i--) {
        const { type, x, y, width, distance, direction } = state.hazards[i];
        if (!width) continue;
        const crossing = types[type].crossing;
        const stride = crossing ? Math.sin(distance * 1.65) : 0;
        drawSprite(ctx, type, x, y, width, {
            distance, mirror: crossing && direction < 0,
            lean: stride * direction * .055,
            hop: Math.abs(stride) * width * .06,
        });
    }
}

// Low obstacles can disappear behind the cyclist on the approach.
export function drawWarnings(ctx) {
    if (state.crash) return;
    for (const { type, x, y, width, distance, passed } of state.hazards) {
        if (passed || types[type].crossing || !width) continue;
        ctx.save();
        ctx.globalAlpha = visibility(distance);
        ctx.translate(x, y);
        const { a, d } = ctx.getTransform();
        ctx.scale(1, a / d);
        ctx.translate(0, -width * (type === 'trash' ? .67 : .38) - 6);
        ctx.beginPath();
        ctx.moveTo(-7, -5);
        ctx.lineTo(0, 0);
        ctx.lineTo(7, -5);
        ctx.lineJoin = 'round';
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#211708';
        ctx.stroke();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ffc43b';
        ctx.stroke();
        ctx.restore();
    }
}
