import { BICYCLE_DIMENSIONS, BOSS_INTERVAL, ROAD_PARAMS, CANVAS_WIDTH, CANVAS_HEIGHT } from './constants.js';

const roadLeft = (CANVAS_WIDTH / 2) - (ROAD_PARAMS.bottomWidth / 2);

export const state = {
    status: 'ready',
    crash: null,
    bicycle: {
        x: roadLeft + (ROAD_PARAMS.bottomWidth - BICYCLE_DIMENSIONS.width) / 2,
        y: CANVAS_HEIGHT - 100, // Adjusted for new height
        width: BICYCLE_DIMENSIONS.width,
        height: BICYCLE_DIMENSIONS.height,
        sway: 0,
    },
    hazards: [],
    hazardBag: [],
    pedestrians: [],
    avoided: 0,
    spawnTimer: 0,
    spawnInterval: 2200,
    elapsed: 0,
    distance: 0,
    message: 'Tap any button or press space to ride',
    crankAngle: 0,
    speedKmh: 25,
    topSpeed: 25,
    boss: {
        nextSpawn: BOSS_INTERVAL,
        car: null,
    },
    palletJacks: [],
    palletJackTimer: 0,
};

export function resetState() {
    state.status = 'playing';
    state.crash = null;
    state.bicycle.x = roadLeft + (ROAD_PARAMS.bottomWidth - state.bicycle.width) / 2;
    state.bicycle.y = CANVAS_HEIGHT - 100;
    state.bicycle.sway = 0;
    state.hazards = [];
    state.hazardBag = [];
    state.pedestrians = [];
    state.avoided = 0;
    state.spawnInterval = 2200;
    state.spawnTimer = 1100;
    state.elapsed = 0;
    state.distance = 0;
    state.message = '';
    state.crankAngle = 0;
    state.speedKmh = 25;
    state.topSpeed = 25;
    state.boss = {
        nextSpawn: BOSS_INTERVAL,
        car: null,
    };
    state.palletJacks = [];
    state.palletJackTimer = 18000 + Math.random() * 8000;
}
