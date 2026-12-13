import { state, resetState } from './state.js';
import { keys, initInput, clearInput } from './input.js';
import { ROAD_PARAMS, CANVAS_HEIGHT, CANVAS_WIDTH } from './constants.js';
import { drawRoadMarkings, projection } from './entities/road.js';
import { drawBicycle, getBikeCollisionRect, bikeRectLowerHalf } from './entities/bicycle.js';
import { drawHazards, drawWarnings, spawnHazard, updateHazards } from './entities/hazards.js';
import { updatePedestrians, drawPedestrians } from './entities/pedestrian.js';
import { updateBossCar, drawBossCar } from './entities/boss.js';
import { updatePalletJacks, drawPalletJacks } from './entities/palletJack.js';
import { beginCrash } from './entities/effects.js';
import { Landscape } from './entities/landscape.js';
import { spritesReady } from './entities/sprites.js';
import { checkCollision } from './utils.js';

const bestKey = 'boring-cycling-best';

export class Game {
    constructor(canvas, callbacks = {}) {
        this.canvas = canvas;
        this.maxBikeY = CANVAS_HEIGHT - state.bicycle.height - 10;
        this.ctx = canvas.getContext('2d');
        this.landscape = new Landscape(document.getElementById('landscape'));
        const controls = document.querySelector('.controls');
        new ResizeObserver(() => {
            const ratio = Math.min(2, window.devicePixelRatio);
            this.landscape.resize();
            canvas.width = Math.round(canvas.clientWidth * ratio);
            canvas.height = Math.round(canvas.clientHeight * ratio);
            this.ctx.setTransform(canvas.width / 540, 0, 0, canvas.height / CANVAS_HEIGHT, canvas.width / 6, 0);
            // Keep the rear tire above the touch controls, including safe-area insets.
            const inset = controls.offsetHeight ? canvas.clientHeight - controls.offsetTop : 0;
            const margin = 10 + inset * CANVAS_HEIGHT / canvas.clientHeight / projection;
            this.maxBikeY = CANVAS_HEIGHT - state.bicycle.height - margin;
            if (state.status !== 'ready') state.bicycle.y = Math.min(state.bicycle.y, this.maxBikeY);
            this.draw();
        }).observe(canvas.parentElement);

        this.lastTime = 0;
        this.callbacks = callbacks;

        this.score = document.getElementById('avoidedCount');
        this.speed = document.getElementById('speedValue');
        this.meter = document.getElementById('meter');
        this.best = document.getElementById('bestScore');
        try {
            this.best.textContent = (localStorage.getItem(bestKey) || '0').padStart(6, '0');
        } catch { /* Storage is optional in private browsing. */ }
        this.rideButton = document.getElementById('rideButton');
        this.pauseButton = document.getElementById('pauseButton');
        this.result = document.getElementById('rideResult');
        this.rideButton.addEventListener('click', () => this.startOrResume());
        this.pauseButton.addEventListener('click', () => this.pause());
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) this.pause();
        });
        const details = document.getElementById('details');
        for (const button of document.querySelectorAll('[data-panel]')) {
            button.addEventListener('click', () => {
                this.pause();
                for (const panel of details.querySelectorAll('.panel')) {
                    panel.hidden = !panel.classList.contains(button.dataset.panel);
                }
                details.setAttribute('aria-label', button.getAttribute('aria-label'));
                details.showModal();
            });
        }
        this.showRidePrompt();
        initInput(() => {
            if (state.status !== 'playing') this.startOrResume();
        }, () => {
            if (state.status === 'paused') this.startOrResume();
            else this.pause();
        });

        this.loop = this.loop.bind(this);
        spritesReady.then(() => this.draw()).catch(() => {
            this.result.hidden = false;
            this.result.textContent = 'Could not load the ride. Reload to try again.';
        });
    }

    pause() {
        if (state.status !== 'playing') return;
        state.status = 'paused';
        clearInput();
        this.pauseButton.hidden = true;
        this.rideButton.hidden = false;
        this.rideButton.textContent = 'Resume ride';
    }

    startOrResume() {
        if (state.status === 'crashing') return;
        if (state.status !== 'paused') {
            this.reset();
            return;
        }
        state.status = 'playing';
        this.lastTime = performance.now();
        this.scheduleFrame();
        this.pauseButton.hidden = false;
        this.rideButton.hidden = true;
    }

    reset() {
        resetState();
        state.bicycle.y = Math.min(state.bicycle.y, this.maxBikeY);
        this.lastTime = performance.now();
        this.scheduleFrame();
        this.result.hidden = true;
        this.pauseButton.hidden = false;
        this.rideButton.hidden = true;
        this.updateCounters();
        if (typeof this.callbacks.onGameStart === 'function') {
            this.callbacks.onGameStart();
        }
    }

    triggerCrash(cause = 'generic') {
        if (state.status !== 'playing') return;
        this.pauseButton.hidden = true;
        this.updateCounters();
        const hazard = {
            pedestrian: 'Runner', palletJack: 'Pallet jack', car: 'Car',
            cat: 'Cat crossing', dog: 'Dog crossing', pothole: 'Pothole', trash: 'Trash',
        };
        this.result.textContent = [hazard[cause] || 'Crash', 'Score ' + state.avoided, state.topSpeed + ' km/h peak'].join(' · ');
        clearInput();
        state.crash = beginCrash(state.bicycle);
        state.status = 'crashing';
        document.querySelector('nav').inert = true;
    }

    updateCrash(delta) {
        const crash = state.crash;
        crash.elapsed += delta;
        const remaining = Math.max(0, 1 - crash.elapsed / crash.duration);
        const speed = state.speedKmh * remaining ** 3;
        this.speed.textContent = String(Math.round(speed));
        this.meter.setAttribute('stroke-dasharray', `${speed * .75} 120`);
        if (!crash.reduced) {
            // Coast to a stop without spawning hazards or awarding more points.
            const seconds = delta / 1000;
            const travelled = speed * seconds / 3.6;
            state.distance += travelled;
            state.crankAngle += remaining * delta * .004;
            updateHazards(travelled);
            updatePedestrians(seconds * remaining, travelled);
            updateBossCar(seconds * remaining, travelled);
            updatePalletJacks(seconds, travelled);
        }
        if (remaining > 0) return;

        clearInput();
        state.status = 'gameover';
        document.querySelector('nav').inert = false;
        this.result.hidden = false;
        if (state.avoided > Number(this.best.textContent)) {
            this.best.textContent = this.score.textContent;
            try {
                localStorage.setItem(bestKey, this.best.textContent);
            } catch { /* Keep the session best when storage is disabled. */ }
        }

        this.showRidePrompt();
        this.callbacks.onGameOver?.(state.avoided, state.topSpeed);
    }

    update(delta) {
        const seconds = delta / 1000;
        const travelled = seconds * state.speedKmh / 3.6;
        const direction = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);

        // Move bicycle
        const bikeMoveSpeed = 300 * seconds;
        const bikeVerticalSpeed = 150 * seconds; // Slower vertical movement
        if (keys.left) state.bicycle.x -= bikeMoveSpeed;
        if (keys.right) state.bicycle.x += bikeMoveSpeed;

        // Vertical movement
        if (keys.up) state.bicycle.y -= bikeVerticalSpeed;
        if (keys.down) state.bicycle.y += bikeVerticalSpeed;

        // Clamp bicycle position
        // Horizontal
        const roadLeft = (CANVAS_WIDTH / 2) - (ROAD_PARAMS.bottomWidth / 2);
        const roadRight = (CANVAS_WIDTH / 2) + (ROAD_PARAMS.bottomWidth / 2);
        state.bicycle.x = Math.max(roadLeft - 20, Math.min(roadRight - state.bicycle.width + 20, state.bicycle.x));

        // Vertical clamp
        const minY = ROAD_PARAMS.horizon;
        const maxY = this.maxBikeY;
        state.bicycle.y = Math.max(minY, Math.min(maxY, state.bicycle.y));

        // Sway effect
        state.bicycle.sway += (direction * 0.12 - state.bicycle.sway) * Math.min(1, seconds * 12);

        // Update road animation only if playing
        state.distance += travelled;
        const rpm = Math.min(110, 66 + state.speedKmh * .6);
        state.crankAngle = (state.crankAngle + rpm * seconds * Math.PI / 30) % (2 * Math.PI);

        state.elapsed += delta;
        // Display a road speed starting at 25 km/h, climbing by ~1 km/h every 5 seconds of play
        state.speedKmh = Math.min(120, Math.floor(25 + state.elapsed / 5000));
        state.topSpeed = Math.max(state.topSpeed, state.speedKmh);
        this.updateCounters();

        state.spawnInterval = Math.max(700, 2200 - state.elapsed / 40); // Slower spawn rate increase
        state.spawnTimer -= delta;
        state.palletJackTimer -= delta;
        const untilCar = state.boss.nextSpawn - state.elapsed;
        if (state.spawnTimer <= 0 && untilCar > 3500 && !state.boss.car) {
            spawnHazard();
            state.spawnTimer = state.spawnInterval;
        }

        const bikeRect = getBikeCollisionRect();
        const bikeLowerRect = bikeRectLowerHalf(bikeRect);

        updateHazards(travelled, bikeLowerRect, cause => this.triggerCrash(cause));
        if (state.status !== 'playing') return;
        updatePedestrians(seconds, travelled);

        // Check collisions for pedestrians
        for (const ped of state.pedestrians) {
            const pedRect = {
                x: ped.x + ped.width * 0.15,
                y: ped.y + ped.height * 0.5,
                width: ped.width * 0.7,
                height: ped.height * 0.45,
            };

            if (checkCollision(pedRect, bikeLowerRect)) {
                this.triggerCrash('pedestrian');
                return;
            }
        }

        updateBossCar(seconds, travelled, bikeLowerRect, () => this.triggerCrash('car'));
        if (state.status !== 'playing') return;
        updatePalletJacks(seconds, travelled, bikeLowerRect, cause => this.triggerCrash(cause));
    }

    draw() {
        this.ctx.clearRect(-90, 0, 540, CANVAS_HEIGHT);
        if (state.status !== 'ready') {
            this.landscape.draw(state.distance);
            drawRoadMarkings(this.ctx, state.distance);
        }

        this.ctx.save();
        this.ctx.translate(0, CANVAS_HEIGHT * (1 - projection));
        this.ctx.scale(1, projection);
        drawHazards(this.ctx);
        drawPedestrians(this.ctx);
        drawPalletJacks(this.ctx);
        drawBossCar(this.ctx);
        drawBicycle(this.ctx);
        drawWarnings(this.ctx);
        this.ctx.restore();
        if (state.boss.car && !state.crash) {
            this.ctx.fillStyle = '#fff';
            this.ctx.font = 'bold 15px monospace';
            this.ctx.fillText('CAR!', 160, 115);
        }
    }

    showRidePrompt() {
        const replay = state.status === 'gameover';
        this.rideButton.hidden = false;
        this.rideButton.textContent = replay ? 'Ride again' : 'Start ride';
    }

    updateCounters() {
        const score = String(state.avoided).padStart(6, '0');
        const speed = String(state.speedKmh);
        if (this.score.textContent !== score) this.score.textContent = score;
        if (this.speed.textContent !== speed) {
            this.speed.textContent = speed;
            this.meter.setAttribute('stroke-dasharray', `${state.speedKmh * .75} 120`);
        }
    }

    scheduleFrame() {
        cancelAnimationFrame(this.frame);
        this.frame = requestAnimationFrame(this.loop);
    }

    loop(timestamp) {
        const delta = Math.max(0, Math.min(50, timestamp - this.lastTime));
        this.lastTime = timestamp;

        // Short simulation steps keep fast obstacles from skipping the collision zone.
        const steps = Math.max(1, Math.ceil(delta / 12));
        for (let i = 0; i < steps && state.status === 'playing'; i++) {
            this.update(delta / steps);
        }
        if (state.status === 'crashing') this.updateCrash(delta);
        this.draw();

        if (state.status === 'playing' || state.status === 'crashing') this.scheduleFrame();
    }
}
