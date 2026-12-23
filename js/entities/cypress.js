// Cache the fine foliage once. Each roadside tree keeps its silhouette
// as it crosses the field of view.
function cypress(seed) {
    const tree = document.createElement('canvas');
    tree.width = 150;
    tree.height = 600;
    const ctx = tree.getContext('2d');
    const random = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
    };
    const bark = ctx.createLinearGradient(64, 0, 85, 0);
    bark.addColorStop(0, '#c39260');
    bark.addColorStop(.4, '#584636');
    bark.addColorStop(1, '#201e1a');
    ctx.fillStyle = bark;
    ctx.fillRect(65, 430, 20, 170);
    const bend = random() * 18 - 9;
    for (let i = 0; i < 4600; i++) {
        const t = random();
        const radius = 52 * Math.pow(Math.sin(Math.PI * t), .55) * (.63 + t * .6);
        const offset = random() * 2 - 1;
        const x = 75 + offset * radius + bend * (1 - t);
        const y = 18 + t * 525;
        const lit = Math.max(0, -offset + random() * .5 - .27);
        const light = 8 + random() * 9 + lit * 29;
        ctx.fillStyle = `hsl(${88 - lit * 32} ${36 + lit * 28}% ${light}%)`;
        for (let j = 0; j < 8; j++) {
            ctx.beginPath();
            ctx.ellipse(x + random() * 12 - 6, y + random() * 16, 1 + random() * 4,
                2 + random() * 11, offset * .25, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    return tree;
}

let trees;
export function drawCypress(ctx, index, x, y, height, opacity) {
    if (!trees) trees = [cypress(52), cypress(169), cypress(347)];
    const tree = trees[index % trees.length];
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(x, y);
    ctx.scale(height / tree.height, height / tree.height);
    ctx.fillStyle = '#100d1755';
    ctx.beginPath();
    ctx.ellipse(70, 0, 100, 8, .03, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(tree, -75, -600);
    ctx.restore();
}
