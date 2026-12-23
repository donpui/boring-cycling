import { far, groundAt, scaleAt } from './road.js';
import { drawSprite, randomLook } from './sprites.js';
import { PEDESTRIAN_DIMENSIONS, MIN_PED_X_GAP, MIN_PED_Y_GAP, ROAD_PARAMS, CANVAS_WIDTH } from '../constants.js';
import { state } from '../state.js';

export function spawnPedestrian() {
    const roadLeft = (CANVAS_WIDTH / 2) - (ROAD_PARAMS.bottomWidth / 2);
    const roadRight = (CANVAS_WIDTH / 2) + (ROAD_PARAMS.bottomWidth / 2);

    const spawnLeft = roadLeft + 20; // Reduced padding for narrower road
    const spawnRight = roadRight - 20;

    for (let attempt = 0; attempt < 5; attempt += 1) {
        const centerX = spawnLeft + Math.random() * (spawnRight - spawnLeft);
        if (!canSpawnPedestrianAt(centerX)) {
            continue;
        }

        const ped = {
            laneX: centerX,
            centerX,
            x: centerX - PEDESTRIAN_DIMENSIONS.width / 2,
            y: ROAD_PARAMS.horizon - PEDESTRIAN_DIMENSIONS.height,
            footY: ROAD_PARAMS.horizon,
            baseWidth: PEDESTRIAN_DIMENSIONS.width,
            baseHeight: PEDESTRIAN_DIMENSIONS.height,
            width: PEDESTRIAN_DIMENSIONS.width,
            height: PEDESTRIAN_DIMENSIONS.height,
            distance: far,
            speed: 1.5 + Math.random() * 1.3,
            counted: false,
            gait: Math.random(),
            look: randomLook('runner'),
        };

        state.pedestrians.push(ped);
        return true;
    }

    return false;
}

function canSpawnPedestrianAt(centerX) {
    for (const ped of state.pedestrians) {
        if (ped.y > MIN_PED_Y_GAP) {
            continue;
        }
        const existingCenter = ped.laneX;
        if (Math.abs(existingCenter - centerX) < MIN_PED_X_GAP) {
            return false;
        }
    }
    return true;
}

export function updatePedestrians(seconds, travelled) {
    const bikeFoot = state.bicycle.y + state.bicycle.height;

    for (const pedestrian of state.pedestrians) {
        pedestrian.distance -= travelled + pedestrian.speed * seconds;
        // About 160 steps a minute, a little quicker for the faster runners.
        pedestrian.gait = (pedestrian.gait + seconds * (.95 + .18 * pedestrian.speed)) % 1;
        pedestrian.footY = groundAt(pedestrian.distance);
        const scale = scaleAt(pedestrian.distance);
        pedestrian.centerX = CANVAS_WIDTH / 2 + (pedestrian.laneX - CANVAS_WIDTH / 2) * scale;
        pedestrian.width = pedestrian.baseWidth * scale;
        pedestrian.height = pedestrian.baseHeight * scale;
        pedestrian.x = pedestrian.centerX - pedestrian.width / 2;
        pedestrian.y = pedestrian.footY - pedestrian.height;

        if (state.status === 'playing' && !pedestrian.counted && pedestrian.footY - pedestrian.height / 2 > bikeFoot) {
            pedestrian.counted = true;
            state.avoided += 1;
        }
    }

    // Remove off-screen pedestrians
    state.pedestrians = state.pedestrians.filter((ped) => ped.distance > 3);
}

export function drawPedestrian(ctx, { centerX, footY, width, gait, look, distance }) {
    drawSprite(ctx, 'runner', centerX, footY, width, { gait, look, distance });
}
