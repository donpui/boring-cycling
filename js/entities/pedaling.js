// Rear-view rig, measured in the rider artwork's 240 x 595 coordinate space.
// Each crank pin drives an ankle. Solve the knee in the sagittal plane,
// then project the joints into the rear view.
function segment(ctx, x, y, endX, endY, startRadius, endRadius, colors) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(x - endX, endY - y));
    const length = Math.hypot(endX - x, endY - y);
    const radius = Math.max(startRadius, endRadius);
    const shade = ctx.createLinearGradient(-radius, 0, radius, 0);
    colors.forEach((color, i) => shade.addColorStop(i / (colors.length - 1), color));
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(0, 0, startRadius, Math.PI, 2 * Math.PI);
    ctx.arc(0, length, endRadius, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

const shorts = ['#544d46', '#302e30', '#1d1b20', '#0d0e12'];
const skin = ['#ffc888', '#b97b52', '#895639', '#58372b', '#a16b47'];
const sock = ['#fff8df', '#f4f3fa', '#bbc2d2', '#747d90'];
const rubber = ['#55545a', '#19171a', '#080808'];

function leg(ctx, side, angle, front) {
    const hip = 120 + side * 38;
    const ankle = 120 + side * 43;
    const forward = 45 + 60 * Math.sin(angle);
    const drop = 201 + 60 * Math.cos(angle);
    const reach = Math.hypot(forward, drop);
    const bend = Math.sqrt(140 ** 2 - (reach / 2) ** 2);
    const kneeY = 220 + drop / 2 - bend * forward / reach;
    const kneeX = hip + side * (6 + bend * .05);
    const ankleY = 220 + drop;
    const pedalY = ankleY + 36;
    segment(ctx, 120 + side * 22, 457, ankle, pedalY, 6, 5, rubber);
    segment(ctx, kneeX, kneeY, ankle, ankleY, 21, 13, skin);
    segment(ctx, hip, 221, kneeX, kneeY - 14, 30, 25, shorts);
    segment(ctx, ankle, ankleY - 44, ankle, ankleY + 9, 17, 14, sock);
    segment(ctx, ankle, ankleY + 17, ankle + side * 3, pedalY, 17, 19, rubber);
    segment(ctx, ankle, ankleY + 7, ankle + side * 3, pedalY - 9, 15, 18, sock);
    if (front) {
        // Toe box and straps of a cycling shoe.
        ctx.fillStyle = '#3b3e46';
        for (const drop of [12, 20]) ctx.fillRect(ankle - 14, ankleY + drop, 28, 3);
        ctx.fillStyle = '#888991';
        ctx.fillRect(ankle - 16, ankleY - 46, 32, 3);
        return;
    }
    // Heel cup, reflective strip and the ribbed sock cuff.
    ctx.save();
    ctx.translate(ankle, ankleY);
    ctx.rotate(.13 * Math.sin(angle));
    ctx.strokeStyle = '#615c60';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-15, 2);
    ctx.quadraticCurveTo(0, 15, 15, 2);
    ctx.stroke();
    ctx.fillStyle = '#5c6066';
    ctx.fillRect(-6, 16, 12, 4);
    ctx.fillStyle = '#888991';
    ctx.fillRect(-16, -46, 32, 3);
    ctx.fillRect(-16, -40, 32, 2);
    ctx.restore();
}

// The oncoming rider uses the same rig: front marks artwork seen face on.
export function drawPedaling(ctx, image, width, angle, pose, front = false) {
    ctx.save();
    ctx.translate(-width / 2, -width * 595 / 240);
    ctx.scale(width / 240, width / 240);
    const artwork = () => ctx.drawImage(image, 0, 0, 240, 595);
    // Keep the frame, seat stays and rear tire behind the crank assembly.
    ctx.save();
    ctx.clip(new Path2D('M105 217H135L139 355L151 500H132V595H108V500H94L102 350Z'));
    artwork();
    ctx.restore();
    if (pose) {
        // The rider slips forward off the saddle as the bike goes down.
        ctx.translate(0, -90 * pose.fall ** 2);
        angle += pose.direction * pose.fall;
    }
    leg(ctx, -1, angle, front);
    leg(ctx, 1, angle + Math.PI, front);
    ctx.clip(new Path2D('M0 0H240V300H190V235Q120 278 50 235V300H0Z'));
    artwork();
    ctx.restore();
}
