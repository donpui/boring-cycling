import { backdrop, maxHoles, plants, strip } from './scenery.shaders.js';
import { follow } from './track.js';

// Atlas crops in assets/scenery/plants.webp, with the position of the foot
// across the crop, metres of sway at the top, and how far the base is buried.
const kinds = {
    pine: { crop: [0, 0, 564, 381], foot: .59, sway: .05, sink: .5 },
    stonePine: { crop: [0, 391, 498, 406], foot: .68, sway: .05, sink: .6 },
    cypress: { crop: [770, 390, 78, 312], foot: .5, sway: .05, sink: .5 },
    bush: { crop: [574, 4, 380, 290], foot: .5, sway: .025, sink: .3 },
    sage: { crop: [522, 398, 188, 182], foot: .5, sway: .025, sink: .22 },
    broom: { crop: [518, 638, 200, 190], foot: .3, sway: .03, sink: .2 },
    grass: { crop: [740, 760, 270, 150], foot: .5, sway: .07, sink: .06 },
    green: { crop: [740, 915, 270, 105], foot: .5, sway: .05, sink: .05 },
};

function random(index, salt) {
    let h = Math.imul(index, 374761393) + Math.imul(salt, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Each row plants one thing every so many metres. The choice depends only on
// its index along the road, so nothing needs to be spawned or remembered.
const rows = [
    { every: 9, reach: 330, salt: 1, pick: r => r(1) < .42 ? 'pine' : r(1) < .8 ? 'stonePine' : 'cypress',
        lateral: r => 7.6 + r(2) ** 1.6 * 13, height: r => 6.5 + r(3) * 4 },
    { every: 6, reach: 330, salt: 2, pick: r => r(1) < .45 ? 'cypress' : r(1) < .75 ? 'stonePine' : 'pine',
        lateral: r => 17 + r(2) * 32, height: r => 6 + r(3) * 5 },
    { every: 1.5, reach: 190, salt: 3, pick: r => r(1) < .55 ? 'bush' : r(1) < .9 ? 'sage' : 'broom',
        lateral: r => 6.9 + r(2) * 5, height: r => 1 + r(3) * 1.5 },
    { every: 1.3, reach: 300, salt: 4, pick: r => r(1) < .7 ? 'bush' : 'sage',
        lateral: r => 11 + r(2) * 26, height: r => 1.8 + r(3) * 2.4 },
    { every: .55, reach: 80, salt: 5, pick: r => r(1) < .72 ? 'grass' : 'green',
        lateral: r => 3.95 + r(2) * 1.1, height: r => .22 + r(3) * .5 },
    { every: 1.1, reach: 60, salt: 6, pick: r => r(1) < .6 ? 'grass' : 'green',
        lateral: r => -3.95 - r(2) * .3, height: r => .12 + r(3) * .22 },
    { every: 3.2, reach: 220, salt: 7, pick: r => r(1) < .6 ? 'bush' : r(1) < .85 ? 'sage' : 'broom',
        lateral: r => -5.9 - r(2) * 5, height: r => 1 + r(3) * 1.3 },
    { every: .5, reach: 75, salt: 9, pick: r => r(1) < .8 ? 'grass' : 'green',
        lateral: r => 6.6 + r(2) * 7, height: r => .4 + r(3) * .6 },
    { every: 47, reach: 330, salt: 8, pick: r => r(1) < .4 ? 'pine' : r(1) < .7 ? 'stonePine' : 'cypress',
        lateral: r => -7 - r(2) * 4, height: r => 6.5 + r(3) * 2.5 },
];
const capacity = rows.reduce((sum, { reach, every }) => sum + Math.ceil(reach / every) + 1, 0);
const stride = 12;

// Road, wall and slopes as columns across the road: [lateral, extra height], by material.
const profile = [
    [3, [-60, 0], [-40, 0], [-26, 0], [-18, 0], [-13, 0], [-10, 0], [-8, 0], [-6.6, 0], [-5.6, 0], [-4.91, 0]],
    [2, [-4.85, .85], [-4.35, .85]],
    [1, [-4.35, .85], [-4.3, 0]],
    [0, [-4.3, 0], [-1.5, 0], [1.5, 0], [4.3, 0]],
    [3, ...[4.3, 4.6, 4.9, 5.2, 5.5, 5.8, 6.1, 6.4, 6.7, 7, 7.3, 7.7, 8.2, 8.8, 9.6, 10.6, 12, 14, 16.5, 20, 25, 32, 42, 56, 80].map(x => [x, 0])],
];
const nearRows = 88;
const farStep = 4;

function buildStrip() {
    const vertices = [];
    const indices = [];
    for (const [material, ...columns] of profile) {
        const first = vertices.length / 4;
        for (let row = 0; row <= nearRows; row++) {
            for (const [lateral, lift] of columns) vertices.push(row, lateral, lift, material);
        }
        const across = columns.length;
        for (let row = 0; row < nearRows; row++) {
            for (let i = 0; i < across - 1; i++) {
                const a = first + row * across + i;
                indices.push(a, a + 1, a + across, a + 1, a + across + 1, a + across);
            }
        }
    }
    return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

const files = { coast: 0, asphalt: 1, wall: 2, rock: 3, atlas: 4 };

// A live coast road rendered behind the sprites, with the same camera.
// Throws when WebGL 2 is not available, so the caller can fall back.
export class Scenery {
    constructor(canvas) {
        this.canvas = canvas;
        canvas.classList.add('scenery');
        const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
        if (!gl) throw new Error('WebGL 2 is not available');
        this.gl = gl;
        this.instances = new Float32Array(capacity * stride);
        this.setup();
        this.ready = this.loadTextures();
        canvas.addEventListener('webglcontextlost', event => {
            event.preventDefault();
            this.loaded = false;
            canvas.classList.remove('is-live');
        });
        canvas.addEventListener('webglcontextrestored', () => {
            this.setup();
            this.ready = this.loadTextures();
        });
    }

    setup() {
        const { gl } = this;
        this.backdrop = this.program(backdrop);
        this.strip = this.program(strip);
        this.plants = this.program(plants);

        this.empty = gl.createVertexArray();
        this.stripArray = gl.createVertexArray();
        gl.bindVertexArray(this.stripArray);
        const { vertices, indices } = buildStrip();
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
        this.stripCount = indices.length;

        this.plantArray = gl.createVertexArray();
        gl.bindVertexArray(this.plantArray);
        this.plantBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.plantBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, this.instances.byteLength, gl.DYNAMIC_DRAW);
        for (let i = 0; i < 3; i++) {
            gl.enableVertexAttribArray(i);
            gl.vertexAttribPointer(i, 4, gl.FLOAT, false, stride * 4, i * 16);
            gl.vertexAttribDivisor(i, 1);
        }
        gl.bindVertexArray(null);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthFunc(gl.LEQUAL);
    }

    program({ vertex, fragment }) {
        const { gl } = this;
        const program = gl.createProgram();
        for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            gl.attachShader(program, shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
                throw new Error(gl.getShaderInfoLog(shader));
            }
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
            throw new Error(gl.getProgramInfoLog(program));
        }
        gl.useProgram(program);
        const uniforms = {};
        const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) || 0;
        for (let i = 0; i < count; i++) {
            const { name } = gl.getActiveUniform(program, i);
            uniforms[name] = gl.getUniformLocation(program, name);
            if (name in files) gl.uniform1i(uniforms[name], files[name]);
        }
        return { program, uniforms };
    }

    async loadTextures() {
        const { gl } = this;
        const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
        await Promise.all(Object.entries(files).map(async ([name, unit]) => {
            const image = new Image();
            const file = name === 'atlas' ? 'plants' : name;
            image.src = new URL(`../../assets/scenery/${file}.webp`, import.meta.url).href;
            await image.decode();
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, name === 'atlas');
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
            gl.generateMipmap(gl.TEXTURE_2D);
            const set = (key, value) => gl.texParameteri(gl.TEXTURE_2D, key, value);
            set(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            set(gl.TEXTURE_WRAP_S, name === 'coast' || name === 'atlas' ? gl.CLAMP_TO_EDGE : gl.REPEAT);
            set(gl.TEXTURE_WRAP_T, name === 'asphalt' ? gl.REPEAT : name === 'rock' ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE);
            if (name === 'atlas') set(gl.TEXTURE_MAX_LEVEL, 5);
            else if (aniso) set(aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
        }));
        this.loaded = true;
        this.canvas.classList.add('is-live');
    }

    // unitX and unitY are the CSS pixels per game unit in each direction.
    resize(unitX, unitY) {
        const { canvas } = this;
        const ratio = Math.min(1.5, window.devicePixelRatio, 1800 / canvas.clientWidth);
        canvas.width = Math.round(canvas.clientWidth * ratio);
        canvas.height = Math.round(canvas.clientHeight * ratio);
        this.halfWidth = canvas.clientWidth / 2 / unitX;
        this.aspect = unitX / unitY;
    }

    plant(travelled) {
        const found = [];
        for (const row of rows) {
            const last = Math.floor((travelled + row.reach) / row.every);
            for (let i = Math.ceil((travelled + 3) / row.every); i <= last; i++) {
                const r = salt => random(i, row.salt * 16 + salt);
                found.push({ row, r, along: (i + r(5) * .7) * row.every });
            }
        }
        found.sort((a, b) => b.along - a.along);
        const count = Math.min(found.length, capacity);
        for (let i = 0; i < count; i++) {
            const { row, r, along } = found[i];
            const kind = kinds[row.pick(r)];
            const [x, y, width, height] = kind.crop;
            const tall = row.height(r);
            const wide = tall * width / height;
            // Grow in from the haze rather than popping up.
            const grown = Math.min(1, (row.reach + 4 - (along - travelled)) / (row.reach * .15));
            this.instances.set([
                row.lateral(r), along, wide * grown, tall * grown,
                x, y, width, height,
                kind.foot, kind.sway * tall * .3, .86 + r(4) * .4, kind.sink * tall * .16,
            ], i * stride);
        }
        return count;
    }

    draw(travelled, time, speed = 0, holes = []) {
        const { gl, canvas } = this;
        if (!this.loaded || gl.isContextLost()) return;
        const { x, heading, y, pitch } = follow(travelled);
        const use = ({ program, uniforms }) => {
            gl.useProgram(program);
            gl.uniform4f(uniforms.view, this.halfWidth, this.aspect, time, travelled);
            gl.uniform4f(uniforms.camera, x, heading, y, pitch);
            return uniforms;
        };
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clear(gl.DEPTH_BUFFER_BIT);

        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.bindVertexArray(this.empty);
        gl.uniform2f(use(this.backdrop).size, canvas.width, canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.enable(gl.DEPTH_TEST);
        gl.bindVertexArray(this.stripArray);
        const uniforms = use(this.strip);
        gl.uniform1f(uniforms.blur, speed / 90);
        const holeCount = Math.min(holes.length, maxHoles);
        gl.uniform1i(uniforms.holeCount, holeCount);
        if (holeCount) gl.uniform3fv(uniforms['holes[0]'], holes.slice(0, holeCount).flat());
        const first = Math.floor(travelled / farStep) * farStep;
        gl.uniform2f(uniforms.rows, first + nearRows, farStep);
        gl.drawElements(gl.TRIANGLES, this.stripCount, gl.UNSIGNED_SHORT, 0);
        gl.uniform2f(uniforms.rows, first, 1);
        gl.drawElements(gl.TRIANGLES, this.stripCount, gl.UNSIGNED_SHORT, 0);

        const count = this.plant(travelled);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.plantBuffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instances, 0, count * stride);
        gl.bindVertexArray(this.plantArray);
        use(this.plants);
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
        gl.depthMask(true);
        gl.bindVertexArray(null);
    }
}
