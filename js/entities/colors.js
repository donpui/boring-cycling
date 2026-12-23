// Recolours parts of the artwork while keeping its light and folds. Each part
// has a test for its pixels, from 0 to 1, and the brightness of the original.
const ramp = (value, from, to) => Math.max(0, Math.min(1, (value - from) / (to - from)));
const parts = {
    // The runner's red shirt. Skin has more green in it, but so has the shirt
    // where the sun catches it, so allow more in bright pixels.
    shirt: {
        light: .47,
        match: (r, g, b) => {
            if (r <= 30) return 0;
            const limit = .48 + .16 * ramp(r, 190, 240);
            return ramp(g / r, limit, limit - .08) * ramp(b / r, .56, .46);
        },
    },
    shorts: { light: .16, match: (r, g, b) => ramp(b / Math.max(r, 1), 1.12, 1.4) * ramp(b, 175, 140) },
    jersey: { light: .74, match: (r, g, b) => ramp(g / Math.max(r, 1), .76, .88) * ramp(b / Math.max(g, 1), .72, .5) },
    // The golden coats, leaving eyes, nose, tongue and white fur alone.
    coat: { light: .55, match: (r, g, b) => r > 12 ? ramp((r - b) / r, .16, .36) * ramp(b / Math.max(g, 1), .98, .82) : 0 },
};

// Colours are what the part looks like in plain light. Contrast above 1
// deepens stripes and folds.
const fur = (color, contrast = 1) => ({ coat: { color, contrast } });
const kit = (shirt, shorts) => ({ shirt: { color: shirt }, shorts: { color: shorts } });
const jersey = color => ({ jersey: { color } });

// Looks besides the artwork itself.
export const wardrobe = {
    rival: [jersey([226, 62, 48]), jersey([40, 122, 214]), jersey([240, 240, 236]), jersey([238, 104, 168])],
    runner: [kit([44, 118, 196], [38, 40, 46]), kit([238, 236, 230], [150, 44, 52]), kit([34, 146, 112], [96, 100, 108]), kit([244, 170, 40], [44, 54, 92])],
    dog: [fur([62, 56, 56], .9), fur([122, 74, 48]), fur([232, 214, 184], .55)],
    cat: [fur([142, 142, 146], 1.5), fur([50, 48, 52], 1.1)],
};

// Tables hold the brightness curve, which is slow to work out per pixel.
function mix(outfit) {
    return Object.entries(outfit).map(([part, { color, contrast = 1 }]) => {
        const { match, light } = parts[part];
        return { match, color, shades: Float32Array.from({ length: 256 }, (_, i) => (i / 255 / light) ** contrast) };
    });
}

function dye(data, dyes) {
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0) continue;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        for (let k = 0; k < dyes.length; k++) {
            const { match, color, shades } = dyes[k];
            const amount = match(r, g, b);
            if (amount === 0) continue;
            const shade = shades[(77 * r + 151 * g + 28 * b) >> 8];
            data[i] = r + (color[0] * shade - r) * amount;
            data[i + 1] = g + (color[1] * shade - g) * amount;
            data[i + 2] = b + (color[2] * shade - b) * amount;
            break; // one dye per pixel, so shorts never tint a blue shirt
        }
    }
}

const band = 96;

// Works through the picture in bands, giving way to the game in between.
export async function recolor(image, outfit) {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const dyes = mix(outfit);
    for (let y = 0; y < canvas.height; y += band) {
        const picture = ctx.getImageData(0, y, canvas.width, Math.min(band, canvas.height - y));
        dye(picture.data, dyes);
        ctx.putImageData(picture, 0, y);
        await new Promise(resolve => setTimeout(resolve));
    }
    return createImageBitmap(canvas);
}
