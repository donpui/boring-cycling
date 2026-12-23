import { bends, hills, pivot } from './track.js';

const f = n => Number(n).toFixed(6);
const waves = (table, fn) => table.map(([a, l, p]) => fn(f(a), f(l), f(p))).join('+');
const track = (name, table) => `
float ${name}(float s) { return ${waves(table, (a, l, p) => `${a}*sin(s/${l}+${p})`)}; }
float ${name}Slope(float s) { return ${waves(table, (a, l, p) => `${a}/${l}*cos(s/${l}+${p})`)}; }`;

const common = `#version 300 es
precision highp float;
precision highp int;
uniform vec4 view;      // half width in units, units per pixel ratio (x / y), time, metres travelled
uniform vec4 camera;    // x, heading, y, pitch
const float SEA = -8.;
const float EYE = 4.05;
const float SUN = -.40;
float hash(ivec2 p) {
    uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u;
    h = (h ^ (h >> 13)) * 1274126177u;
    return float((h ^ (h >> 16)) & 65535u) / 65535.;
}
float noise(vec2 p) {
    ivec2 i = ivec2(floor(p));
    vec2 t = fract(p);
    t = t * t * (3. - 2. * t);
    return mix(mix(hash(i), hash(i + ivec2(1, 0)), t.x),
        mix(hash(i + ivec2(0, 1)), hash(i + ivec2(1, 1)), t.x), t.y);
}
float fbm(vec2 p) {
    float sum = 0., a = .5;
    for (int i = 0; i < 4; i++) { sum += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; }
    return sum;
}
// Sky without clouds. a is the compass angle, e the elevation, both in radians.
vec3 air(float a, float e) {
    float side = exp(-pow((a - SUN) * 1.25, 2.));
    vec3 low = mix(vec3(.70, .79, .90), vec3(1., .81, .59), side);
    vec3 high = mix(vec3(.13, .36, .71), vec3(.30, .50, .78), side * .6);
    vec3 c = mix(low, high, smoothstep(0., .2, e));
    float d = length(vec2(a - SUN, (e - .062) * 1.1));
    return c + vec3(1., .66, .32) * (.55 * exp(-d * 9.) + 1.4 * exp(-d * d * 1500.));
}
vec3 haze(vec3 c, float d, float a) {
    float amount = 1. - exp(-pow(max(d - 12., 0.) / 230., 1.25));
    return mix(c, mix(air(a, .012), vec3(.72, .70, .72), .25), amount * .9);
}
`;

const terrain = common + track('bend', bends) + track('hill', hills) + `
const float PIVOT = ${f(pivot)};
// Ground height beside the road: a cliff and wooded hill inland, a drop to the sea.
float ground(float lat, float s) {
    if (lat > 4.3) {
        float x = lat - 4.5 - noise(vec2(s * .21, 3.)) * 1.1;
        float tall = 1.3 + 3.4 * noise(vec2(s * .045, 9.));
        float rock = tall * smoothstep(-.1, 2.1, x + (noise(vec2(s * .9, lat * 1.4)) - .5) * .9);
        float rise = max(x - 1.6, 0.);
        return rock + rise * (.30 + .22 * noise(vec2(s * .02, 5.)))
            + min(rise, 4.) * .45 * (fbm(vec2(s * .16, lat * .16)) - .4);
    }
    if (lat < -4.9) {
        float x = -lat - 4.9;
        return -min(x, 4.) * (.22 + .25 * noise(vec2(s * .05, 7.))) - max(x - 4., 0.) * 1.25 + min(x, 3.) * .5 * (noise(vec2(s * .4, lat * .5)) - .6);
    }
    return 0.;
}
vec3 place(float lat, float y, float s) {
    float d = s - view.w;
    float ahead = max(d - PIVOT, 0.);
    if (ahead > 0.) {
        lat += bend(s) - camera.x - camera.y * ahead;
        y += hill(s) - camera.z - camera.w * ahead;
    }
    return vec3(lat, y, d);
}
vec4 project(vec3 p) {
    float y = p.z * (1. - 310. / 560.) - 1800. / 560. * (EYE - p.y);
    return vec4(900. * p.x / view.x, y, (p.z - .8) * 1.004 - .8, p.z);
}
`;

export const backdrop = {
    vertex: `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`,
    fragment: common + `
uniform vec2 size;
uniform sampler2D coast;
out vec4 color;

// The photographed coast wraps around the bay: it tapers into open sea
// towards the sun, and repeats mirrored behind the hill inland.
vec4 land(float a, float e) {
    float px = 640. + a * 2000.;
    float shrink = 1.;
    if (px < 0.) { shrink = max(1. + px / 420., .001); px = -px * .8; }
    if (px > 734.) px = 734. - abs(mod(px - 734., 1468.));
    px = abs(px);
    float row = 501. - e * 2000. / shrink;
    vec2 uv = vec2(px + .5, row - 262.) / vec2(736., 256.);
    vec4 c = textureLod(coast, uv, 0.);
    if (uv.y < 0. || uv.y > 1.) c.a = 0.;
    c.a *= smoothstep(0., .12, shrink);
    return c;
}
vec3 clouds(vec3 sky, float a, float e) {
    vec2 p = vec2(a, e * 1.8) * 3.4 + vec2(view.z * .006, 0.);
    p += .5 * vec2(fbm(p * 1.3 + 4.), fbm(p * 1.3 + 9.));
    float wisps = fbm(vec2(p.x * 1.1 + p.y * 2.2, p.y * 6. - p.x * 1.7) * 1.5);
    float cover = smoothstep(.43, .78, wisps + .20 * fbm(p * 1.1) - .06) * smoothstep(.0, .05, e);
    vec3 lit = mix(vec3(.96, .80, .76), vec3(1., .83, .60), exp(-pow((a - SUN) * 1.1, 2.)));
    return mix(sky, lit, cover * .72);
}
void main() {
    vec2 ndc = gl_FragCoord.xy / size * 2. - 1.;
    float x = ndc.x * view.x / 900.;
    float horizon = 155. + 900. * camera.w;
    float e = (horizon - (1. - ndc.y) * 280.) / 900. / view.y;
    float a = x + camera.y;
    vec3 c;
    if (e > 0.) {
        c = clouds(air(a, e), a, e);
    } else {
        float down = -e * view.y;
        float d = (EYE + camera.z - SEA) / max(down, .0004);
        vec2 p = vec2(x * d, d);
        p = vec2(camera.x, view.w) + vec2(p.x + p.y * camera.y, p.y - p.x * camera.y);
        // Two sets of swell run across each other. Distant waves average out.
        float t = view.z, calm = exp(-d / 420.);
        vec2 q = p * vec2(.22, .5);
        float w1 = noise(q + vec2(t * .35, t * .55)) - .5;
        float w2 = noise(q * 2.7 + vec2(-t * .7, t * .8)) - .5;
        float w3 = noise(q * 7.1 + vec2(t * 1.3, -t * 1.1)) - .5;
        float wave = w1 * .9 + w2 * .8 + w3 * .5;
        float tilt = wave * (.25 + .75 * calm);
        float grazing = exp(-down * 9.);
        vec3 water = mix(vec3(.02, .30, .42), vec3(.05, .55, .62), smoothstep(700., 40., d));
        water = mix(vec3(.015, .20, .33), water, .62) * (1. + tilt * .8);
        c = mix(water, air(a, .06 + abs(tilt) * .12) * vec3(.86, .92, 1.), clamp(.10 + .52 * grazing + tilt * .28, 0., 1.));
        vec4 mirror = land(a + tilt * .01, -e * 1.5 + abs(tilt) * .012);
        c = mix(c, mirror.rgb * .72, mirror.a * .55 * grazing);
        // Sun path on the water, broken up by the waves.
        float path = exp(-pow((a - SUN) * (5. + 26. * exp(-down * 22.)) * .55, 2.));
        float glint = smoothstep(.12, .62, wave + .34 * path + .22 * hash(ivec2(p * vec2(1.6, .9 * calm + .1) + t * 3.)) - .1);
        c += vec3(1., .76, .44) * path * (glint * .95 + .14);
        c += vec3(1., .95, .85) * smoothstep(.95, 1.25, wave + .5) * calm * .35;
        c = mix(c, air(a, .008), exp(-down * 260.) * .7);
    }
    vec4 shore = land(a, e);
    c = mix(c, mix(shore.rgb, air(a, .02), .06), shore.a);
    color = vec4(min(c, 1.), 1.);
}`,
};

export const maxHoles = 6;

export const strip = {
    vertex: terrain + `
layout(location = 0) in vec4 vertex; // row, lateral metres, extra height, material
uniform vec2 rows;                   // first row and row spacing in metres
out vec4 at;                         // lateral, along, height, distance
flat out int material;
out float up;
void main() {
    float s = rows.x + vertex.x * rows.y;
    float y = ground(vertex.y, s) + vertex.z;
    vec3 p = place(vertex.y, y, s);
    at = vec4(vertex.y, s - floor(view.w / 1024.) * 1024., y, p.z);
    up = hill(s) + y;
    material = int(vertex.w);
    gl_Position = project(p);
}`,
    fragment: terrain + `
in vec4 at;
flat in int material;
in float up;
uniform sampler2D asphalt, wall, rock;
uniform float blur;     // metres covered during one frame's exposure
uniform vec3 holes[${maxHoles}];   // metres across, metres ahead, seed
uniform int holeCount;

// How far a point lies inside a pothole: 1 at its centre, 0 on the broken rim.
float inside(vec2 q, float seed) {
    float turn = atan(q.y, q.x);
    vec2 ring = vec2(cos(turn), sin(turn));
    float ragged = noise(ring * 1.7 + seed) * .34 + noise(ring * 5. + seed) * .16;
    return 1. - length(q / vec2(.47, .52)) / (.72 + ragged);
}
vec3 pothole(vec3 c, vec3 hole, float lat, float d, float grain, float light, float blurry) {
    // The near rim sits where the obstacle's collision box begins.
    vec2 q = vec2(lat - hole.x, d - hole.y - .42);
    if (abs(q.x) > 1.1 || abs(q.y) > 1.3) return c;
    float rim = inside(q, hole.z);
    float soft = blurry * 1.7 + .02;
    // Worn, dusty asphalt with cracks running out from the hole.
    float turn = atan(q.y, q.x) * 2.2 + noise(q * 5. + hole.z) * 1.1;
    float crack = smoothstep(.10, .02, abs(fract(turn) - .5)) * smoothstep(-.62, -.1, rim);
    float ring = smoothstep(-.75, -.05, rim + (noise(q * 9.) - .5) * .5);
    c = mix(c, vec3(.56, .52, .47) * (.55 + .8 * grain) * light, ring * .72);
    c *= 1. - .5 * crack;
    c = mix(c, vec3(.86, .80, .70) * (.7 + .5 * grain) * light, smoothstep(-.16, -.03, rim + (grain - .5) * .12) * .9);
    // Look down into the hole: the floor shows further along the line of
    // sight, and where that passes the far rim the broken wall shows instead.
    float depth = .13;
    vec2 below = q + vec2(q.x * .03, depth * d / EYE);
    float bed = inside(below, hole.z);
    vec3 gravel = mix(vec3(.24, .20, .165), vec3(.40, .345, .28), noise(below * 13. + hole.z)) * (.5 + 1. * grain);
    gravel *= .55 + .55 * smoothstep(.0, .5, bed);
    vec3 side = vec3(.13, .105, .09) * (.6 + .8 * noise(vec2(q.x * 22., rim * 14.)));
    vec3 pit = mix(side, gravel, smoothstep(-.03, .05, bed)) * mix(light, 1., .4);
    return mix(c, pit, smoothstep(-soft, soft, rim));
}
out vec4 color;
void main() {
    float lat = at.x, s = at.y, d = at.w;
    float pixel = fwidth(lat);
    vec3 c;
    // Pine shade falls across the road, away from the low sun.
    vec2 q = vec2(lat * .20 + s * .05, s * .42 - lat * .10);
    float canopy = smoothstep(.35, .62, noise(vec2(s * .035, 2.)));
    float shade = smoothstep(.40, .60, fbm(q) + (canopy - .5) * .34 + .10 * (noise(q * 7.) - .5));
    if (material == 0) {
        vec2 uv = vec2(lat / 5.5, s / 1.5);
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        dy.y += sign(dy.y) * blur / 1.5;
        float grain = textureGrad(asphalt, uv, dx, dy).r;
        float worn = noise(vec2(lat * 1.1, s * .06)) * .5 + noise(vec2(lat * .5, s * .5)) * .5;
        float tyres = exp(-pow((abs(lat) - 1.75) * 2.2, 2.));
        c = vec3(.335, .315, .315) * (.55 + .9 * grain) * (.86 + .28 * worn - .07 * tyres);
        float soft = pixel + .012;
        float edge = 1. - smoothstep(.065 - soft, .065 + soft, abs(abs(lat) - 3.3));
        float along = fwidth(s) + blur * .5;
        float dash = 1. - smoothstep(1.5 - along, 1.5 + along, abs(mod(s, 8.) - 4.));
        float middle = (1. - smoothstep(.05 - soft, .05 + soft, abs(lat))) * dash;
        float chipped = .72 + .28 * smoothstep(.25, .5, grain + noise(vec2(lat * 9., s * 2.)) * .4);
        c = mix(c, vec3(.90, .88, .83), max(edge, middle) * chipped * .9);
        float verge = smoothstep(3.55, 3.75, abs(lat) + (noise(vec2(s * 2.1, lat * 3.)) - .5) * .35);
        c = mix(c, vec3(.60, .49, .35) * (.55 + .9 * grain), verge);
        float footprint = max(pixel, fwidth(d));
        vec3 light = mix(vec3(1.36, 1.22, 1.02), vec3(.60, .62, .76), shade);
        c *= light;
        for (int i = 0; i < holeCount; i++) c = pothole(c, holes[i], lat, d, grain, light.g, footprint);
    } else if (material == 1) {
        float v = at.z / .85;
        c = texture(wall, vec2(s / 6.4, 1. - v)).rgb * 1.75 * vec3(1.08, 1., .92);
        c *= (.55 + .45 * smoothstep(0., .3, v)) * mix(1.15, .72, shade);
    } else if (material == 2) {
        float slab = smoothstep(.0, .03, abs(fract(s / 1.15) - .5) - .012 - fwidth(s) * .3);
        c = vec3(.93, .77, .57) * (.72 + .4 * texture(asphalt, vec2(lat, s * .4)).r) * (.7 + .3 * slab);
        c *= mix(1.08, .66, shade);
    } else {
        // Blend two scales of the same rock face so its repeats do not line up.
        float h = at.z * .8 + (abs(lat) - 4.5) * .75;
        vec3 one = texture(rock, vec2(s / 8.5, .95 - h / 5.6)).rgb;
        vec3 two = texture(rock, vec2(.37 + s / 13.3, .8 - h / 8.3)).rgb;
        c = mix(one, two, smoothstep(.4, .6, noise(vec2(s * .13, h * .3))));
        float high = lat > 0. ? smoothstep(7.2, 9.5, lat + 2. * noise(vec2(s * .4, lat))) : .55;
        vec3 scrub = mix(vec3(.24, .25, .09), vec3(.55, .44, .20), noise(vec2(s * .7, lat * .9)))
            * (.4 + .5 * noise(vec2(s * 3.3, lat * 3.3)) + .9 * texture(asphalt, vec2(lat * .31, s * .23)).r);
        c = mix(c, scrub, high);
        if (lat > 0.) {
            float foot = 1. - smoothstep(.0, .55, at.z);
            c = mix(c, vec3(.60, .47, .30) * (.6 + .6 * texture(asphalt, vec2(s, lat) * .4).r), foot * .8);
            c *= mix(1.12, .74, shade * .8);
        } else if (up < SEA + .15 + .25 * sin(view.z * .9 + s * .3)) discard;
    }
    float a = camera.y + (gl_FragCoord.x == 0. ? 0. : lat / max(d, 4.));
    c = haze(c, d, a);
    color = vec4(c * (1. - .30 * smoothstep(20., 9., d)), 1.);
}`,
};

export const plants = {
    vertex: terrain + `
layout(location = 0) in vec4 where;  // lateral, along, width, height
layout(location = 1) in vec4 crop;   // atlas x, y, width, height
layout(location = 2) in vec4 look;   // foot in the crop, sway, brightness, sink
out vec2 uv;
out float base;                      // height above the foot, 0 to 1
out vec3 tone;                       // brightness, distance, compass angle
void main() {
    vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
    float s = where.y;
    vec3 p = place(where.x, ground(where.x, s) - look.w, s);
    float gust = sin(view.z * 1.7 - s * .13) + .5 * sin(view.z * 3.9 + s * 1.7);
    vec4 q = project(p);
    float width = where.z * (corner.x - look.x) + gust * look.y * corner.y * corner.y;
    q.x += 900. * width / view.x;
    q.y += 1800. / 560. * where.w * corner.y * view.y;
    gl_Position = q;
    uv = (crop.xy + vec2(corner.x, 1. - corner.y) * crop.zw) / 1024.;
    base = corner.y;
    tone = vec3(look.z, p.z, camera.y + p.x / max(p.z, 4.));
}`,
    fragment: common + `
in vec2 uv;
in float base;
in vec3 tone;
uniform sampler2D atlas;
out vec4 color;
void main() {
    vec4 c = texture(atlas, uv);
    if (c.a < .02) discard;
    vec3 rgb = haze(c.rgb / c.a * tone.x, tone.y, tone.z);
    // Fade out anything about to pass through the camera.
    float alpha = c.a * smoothstep(3.2, 5.5, tone.y) * smoothstep(0., .14, base);
    color = vec4(rgb, 1.) * alpha;
}`,
};
