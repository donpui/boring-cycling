import { CANVAS_WIDTH } from '../constants.js';
import { state } from '../state.js';
import { checkCollision } from '../utils.js';
import { far, groundAt, scaleAt } from './road.js';
import { drawSprite, randomLook } from './sprites.js';
import { drawPedestrian, spawnPedestrian } from './pedestrian.js';

const verge = 370; // where animals wait, beside the road

const types = {
    // stride is the ground covered by one full cycle of the legs.
    dog: { width: 106, crossing: true, stride: 62 },
    cat: { width: 74, crossing: true, stride: 40 },
    trash: { width: 78 },
    // Only the tyre can fall into a hole. This is the narrowest the scenery
    // draws one, so a wheel beside the visible edge is always safe.
    pothole: { width: 100, hole: 66 },
    // Another cyclist riding towards the player, in metres per second.
    rival: { width: 62, speed: 10, points: 3 },
};

// The lane furthest from everything the oncoming cyclist will ride past.
function clearLane() {
    const taken = [
        ...state.hazards.filter(({ type, passed }) => !passed && !types[type].crossing).map(({ lane }) => lane),
        ...state.pedestrians.map(({ laneX }) => laneX - CANVAS_WIDTH / 2),
    ];
    const room = lane => Math.min(...taken.map(other => Math.abs(other - lane)));
    const lanes = Array.from({ length: 6 }, () => (Math.random() - .5) * 244);
    return lanes.reduce((best, lane) => room(lane) > room(best) ? lane : best);
}

// Draw without replacement so short rides see variety.
export function spawnHazard() {
    const bag = state.hazardBag;
    if (!bag.length) bag.push('runner', 'runner', 'pothole', 'trash', 'dog', 'cat', 'rival');
    // An oncoming cyclist catches up with what is ahead, so hold them back
    // while an animal is crossing.
    const animals = state.hazards.some(({ type, passed }) => types[type].crossing && !passed);
    const choices = bag.filter(kind => kind !== 'rival' || !animals);
    const kind = choices.length ? choices[Math.floor(Math.random() * choices.length)] : 'trash';
    if (choices.length) bag.splice(bag.indexOf(kind), 1);
    if (kind === 'runner' && spawnPedestrian()) return;

    const type = kind === 'runner' ? 'trash' : kind;
    state.hazards.push({
        type,
        distance: far,
        lane: type === 'rival' ? clearLane() : (Math.random() - .5) * 244,
        direction: Math.random() < .5 ? 1 : -1,
        crossingPoint: 7 + Math.random() * 7,
        passed: false,
        look: randomLook(type),
    });
}

// Tie the legs to the ground covered so the paws do not slide. At speed the
// strides lengthen, which keeps the legs from blurring.
function step(hazard, lateral, travelled) {
    const moved = Math.abs(lateral - (hazard.lateral ?? lateral));
    hazard.lateral = lateral;
    if (travelled <= 0) return;
    hazard.trotting = moved > 0;
    const { stride } = types[hazard.type];
    hazard.gait = ((hazard.gait || 0) + moved / (stride * Math.max(1, state.speedKmh / 45))) % 1;
}

// Potholes on the road ahead, for the scenery to cut into the asphalt:
// metres across from the centre line, metres ahead, and a shape seed.
export function potholes() {
    return state.hazards.filter(({ type }) => type === 'pothole')
        .map(({ lane, distance }) => [lane / 100, distance, lane]);
}

// Where the bike touches the road, within its collision box.
function tyre({ x, y, width, height }) {
    return { x: x + width / 2 - 3, y: y + height - 14, width: 6, height: 14 };
}

export function updateHazards(seconds, travelled, bike, onCrash) {
    for (const hazard of state.hazards) {
        const { speed = 0, points } = types[hazard.type];
        hazard.distance -= travelled + speed * seconds;
        if (speed) hazard.crank = ((hazard.crank ?? hazard.lane) + seconds * 10) % (2 * Math.PI);
        const { type, distance, direction, crossingPoint } = hazard;
        const { width, crossing, hole } = types[type];
        const scale = scaleAt(distance);
        // Animals wait on the verge, then trot across to the other side.
        // Vary the crossing point so either side can be the safe route.
        const lateral = crossing
            ? direction * Math.min(verge, Math.max(-verge, (crossingPoint - distance) * 19))
            : hazard.lane;
        if (crossing) step(hazard, lateral, travelled);
        hazard.x = CANVAS_WIDTH / 2 + lateral * scale;
        hazard.y = groundAt(distance);
        hazard.width = width * scale;
        if (hazard.passed || !bike) continue;
        const hitWidth = hole ? hole * scale : hazard.width * (crossing ? .65 : .8);
        const hitHeight = (hole ? 24 : 34) * scale;
        const footprint = {
            x: hazard.x - hitWidth / 2, y: hazard.y - hitHeight,
            width: hitWidth, height: hitHeight,
        };
        if (checkCollision(footprint, hole ? tyre(bike) : bike)) {
            onCrash(type);
            return;
        }
        if (footprint.y > bike.y + bike.height) {
            hazard.passed = true;
            state.avoided += points || (crossing ? 2 : 1);
        }
    }
    state.hazards = state.hazards.filter(hazard => hazard.distance > 6);
}

// Everyone on the road, furthest first, since some are faster than others.
export function drawTraffic(ctx, withPotholes) {
    const traffic = [...state.hazards, ...state.pedestrians].sort((a, b) => b.distance - a.distance);
    for (const item of traffic) {
        const { type, x, y, width, distance, direction, trotting, gait, look, crank } = item;
        if (!type) {
            drawPedestrian(ctx, item);
            continue;
        }
        if (!width || (type === 'pothole' && !withPotholes)) continue;
        const crossing = types[type].crossing;
        drawSprite(ctx, type, x, y, width, {
            distance, look, crank, mirror: crossing && direction < 0,
            lean: crank === undefined ? 0 : Math.sin(crank) * .02,
            gait: trotting && !(state.crash && state.status !== 'crashing') ? gait : null,
        });
    }
}
