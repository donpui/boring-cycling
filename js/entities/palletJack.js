import { far, progressAt, scaleAt } from './road.js';
import { drawSprite } from './sprites.js';
import { PALLET_JACK_PARAMS, ROAD_PARAMS, CANVAS_HEIGHT, CANVAS_WIDTH } from '../constants.js';
import { state } from '../state.js';
import { checkCollision } from '../utils.js';

export function spawnPalletJack() {
    const side = Math.random() > 0.5 ? 'left' : 'right';
    const jack = {
        side,
        width: PALLET_JACK_PARAMS.width,
        height: PALLET_JACK_PARAMS.height,
        forkLength: PALLET_JACK_PARAMS.forkLength,
        distance: far,
        scored: false,
    };

    state.palletJacks.push(jack);
}

export function updatePalletJacks(seconds, travelled, bikeLowerRect, triggerCrash) {
    for (const jack of state.palletJacks) {
        jack.distance -= travelled;
        const depth = progressAt(jack.distance);
        if (bikeLowerRect && !jack.scored && depth > 1) {
            jack.scored = true;
            state.avoided += 2;
        }

        if (jack.distance < 5) {
            jack.remove = true;
            continue;
        }

        const roadWidth = ROAD_PARAMS.topWidth + (ROAD_PARAMS.bottomWidth - ROAD_PARAMS.topWidth) * depth;
        const roadLeft = (CANVAS_WIDTH / 2) - (roadWidth / 2);
        const roadRight = (CANVAS_WIDTH / 2) + (roadWidth / 2);

        const scale = 1.55 * scaleAt(jack.distance);
        jack.currentWidth = jack.width * scale;
        jack.currentHeight = jack.height * scale;
        jack.currentForkLength = jack.forkLength * scale;

        jack.y = ROAD_PARAMS.horizon + (CANVAS_HEIGHT - ROAD_PARAMS.horizon) * depth - jack.currentHeight;

        // Nudge the body farther onto the shoulder so it blocks less of the lane
        if (jack.side === 'left') {
            jack.x = roadLeft - jack.currentWidth * 0.85;
        } else {
            jack.x = roadRight - jack.currentWidth * 0.15;
        }

        if (!bikeLowerRect) continue;

        // Collision box for forks
        // Forks stick out into the road
        let forkRect;
        if (jack.side === 'left') {
            forkRect = {
                x: jack.x + jack.currentWidth,
                y: jack.y + jack.currentHeight * 0.8,
                width: jack.currentForkLength,
                height: jack.currentHeight * 0.2
            };
        } else {
            forkRect = {
                x: jack.x - jack.currentForkLength,
                y: jack.y + jack.currentHeight * 0.8,
                width: jack.currentForkLength,
                height: jack.currentHeight * 0.2
            };
        }

        // Also check body collision
        const bodyRect = {
            x: jack.x,
            y: jack.y,
            width: jack.currentWidth,
            height: jack.currentHeight
        };

        if (checkCollision(forkRect, bikeLowerRect) || checkCollision(bodyRect, bikeLowerRect)) {
            triggerCrash('palletJack');
        }
    }

    state.palletJacks = state.palletJacks.filter(j => !j.remove);
}

export function drawPalletJacks(ctx) {
    for (const jack of state.palletJacks) {
        const mirror = jack.side === 'right';
        const width = jack.currentWidth + jack.currentForkLength;
        const left = jack.x - (mirror ? jack.currentForkLength : 0);
        drawSprite(ctx, 'jack', left + width / 2, jack.y + jack.currentHeight, width, { mirror, distance: jack.distance });
    }
}
