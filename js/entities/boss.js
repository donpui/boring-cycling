import { far, groundAt, scaleAt } from './road.js';
import { drawSprite } from './sprites.js';
import { BOSS_CAR_BASE, BOSS_INTERVAL, ROAD_PARAMS, CANVAS_HEIGHT, CANVAS_WIDTH } from '../constants.js';
import { state } from '../state.js';
import { checkCollision } from '../utils.js';

export function spawnBossCar() {
    const lanePadding = 100;
    const roadLeft = (CANVAS_WIDTH / 2) - (ROAD_PARAMS.bottomWidth / 2);
    const roadRight = (CANVAS_WIDTH / 2) + (ROAD_PARAMS.bottomWidth / 2);

    const minX = roadLeft + lanePadding;
    const maxX = roadRight - lanePadding;
    const centerX = minX + Math.random() * (maxX - minX);

    state.boss.car = {
        centerX,
        baseWidth: BOSS_CAR_BASE.width,
        baseHeight: BOSS_CAR_BASE.height,
        width: BOSS_CAR_BASE.width * 0.6,
        height: BOSS_CAR_BASE.height * 0.6,
        x: centerX - (BOSS_CAR_BASE.width * 0.6) / 2,
        y: ROAD_PARAMS.horizon - BOSS_CAR_BASE.height * 0.6 - 40,
        groundY: ROAD_PARAMS.horizon,
        distance: far,
        speed: 11,
        scored: false,
    };
}

export function updateBossCar(seconds, travelled, bikeLowerRect, triggerCrash) {
    const boss = state.boss;

    if (bikeLowerRect && !boss.car && state.elapsed >= boss.nextSpawn) {
        spawnBossCar();
    }

    const car = boss.car;
    if (!car) {
        return;
    }

    car.distance -= travelled + car.speed * seconds;
    car.groundY = groundAt(car.distance);
    const scale = scaleAt(car.distance);
    car.width = car.baseWidth * scale;
    car.height = car.baseHeight * scale;

    const roadLeft = (CANVAS_WIDTH / 2) - (ROAD_PARAMS.bottomWidth / 2);
    const roadRight = (CANVAS_WIDTH / 2) + (ROAD_PARAMS.bottomWidth / 2);

    const clampedCenter = Math.max(
        roadLeft + car.width / 2 + 20,
        Math.min(roadRight - car.width / 2 - 20, CANVAS_WIDTH / 2 + (car.centerX - CANVAS_WIDTH / 2) * scale)
    );
    car.x = clampedCenter - car.width / 2;
    car.y = car.groundY - car.height;

    const carRect = {
        x: car.x + car.width * 0.12,
        y: car.y + car.height * 0.5,
        width: car.width * 0.76,
        height: car.height * 0.45,
    };

    if (bikeLowerRect && checkCollision(carRect, bikeLowerRect)) {
        triggerCrash();
    }

    if (car.distance < 5) {
        if (bikeLowerRect && !car.scored) {
            car.scored = true;
            state.avoided += 10;
        }
        boss.car = null;
        boss.nextSpawn += BOSS_INTERVAL;
    }
}

export function drawBossCar(ctx) {
    const car = state.boss.car;
    if (car) drawSprite(ctx, 'car', car.x + car.width / 2, car.groundY, car.width, { distance: car.distance });
}
