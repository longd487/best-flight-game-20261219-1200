// Ridge Runner II — drawing the aircraft from the chase camera.
// The player's courier plane is built from shaded polygons: fuselage,
// high wing, tail feathers, struts, gear, spinning prop and a lit canopy,
// so it reads as a built machine at screenshot size, banked or level.

function poly(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/**
 * Draw the courier plane centred at (cx, cy). `size` is the wingspan in
 * pixels; roll banks the whole airframe, pitch foreshortens the fuselage.
 * `livery` swaps the paint for the rival courier.
 */
export function drawAircraft(ctx, cx, cy, size, roll, pitch, time, livery = 'courier') {
  const paint = livery === 'rival'
    ? { body: '#b03a30', wing: '#c94a3c', trim: '#f2d492', dark: '#6e2019' }
    : { body: '#e8e2d4', wing: '#d94f30', trim: '#2b5ea7', dark: '#8a8272' };
  const s = size / 100; // design units: wingspan = 100
  const squash = 1 - Math.abs(pitch) * 0.55;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(roll);
  ctx.scale(s, s * squash);

  // Soft shadow blob is the renderer's job; here: tail first, then wing.
  // Horizontal stabiliser and fin.
  poly(ctx, [[-26, 16], [26, 16], [19, 23], [-19, 23]], paint.wing);
  poly(ctx, [[-3, 18], [3, 18], [2, -2], [-2, -2]], paint.trim);
  poly(ctx, [[0, -4], [4, 16], [-4, 16]], paint.wing);

  // Main wing with dihedral, aileron shading and navigation lights.
  poly(ctx, [[-50, -6], [-8, -13], [-8, -3], [-46, 3]], paint.wing);
  poly(ctx, [[50, -6], [8, -13], [8, -3], [46, 3]], paint.wing);
  poly(ctx, [[-50, -6], [-46, 3], [-38, 2], [-42, -6]], paint.dark);
  poly(ctx, [[50, -6], [46, 3], [38, 2], [42, -6]], paint.dark);
  ctx.fillStyle = '#ff4444';
  ctx.beginPath(); ctx.arc(-49, -4, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#44ff77';
  ctx.beginPath(); ctx.arc(49, -4, 2.2, 0, Math.PI * 2); ctx.fill();

  // Wing struts down to the fuselage.
  ctx.strokeStyle = paint.dark;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-30, -4); ctx.lineTo(-6, 12);
  ctx.moveTo(30, -4); ctx.lineTo(6, 12);
  ctx.stroke();

  // Fuselage: tapered body, cheatline stripe, engine cowling.
  poly(ctx, [[-8, -16], [8, -16], [6, 20], [-6, 20]], paint.body);
  poly(ctx, [[-8, -2], [8, -2], [7, 4], [-7, 4]], paint.trim);
  poly(ctx, [[-7, -22], [7, -22], [8, -15], [-8, -15]], paint.dark);

  // Canopy glass with a warm instrument glow inside.
  const glass = ctx.createLinearGradient(0, -16, 0, 2);
  glass.addColorStop(0, '#bfe3f2');
  glass.addColorStop(0.55, '#5d8fb8');
  glass.addColorStop(1, '#2c4a68');
  poly(ctx, [[-6, -14], [6, -14], [5, -1], [-5, -1]], glass);
  ctx.fillStyle = 'rgba(255,196,92,0.85)';
  ctx.beginPath(); ctx.arc(0, -4, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  poly(ctx, [[-5, -14], [-1, -14], [-3, -2], [-5, -2]], 'rgba(255,255,255,0.5)');

  // Landing gear legs and wheels.
  ctx.strokeStyle = '#3a3a3a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-6, 8); ctx.lineTo(-13, 20);
  ctx.moveTo(6, 8); ctx.lineTo(13, 20);
  ctx.stroke();
  ctx.fillStyle = '#22252a';
  ctx.beginPath(); ctx.ellipse(-14, 22, 3.4, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(14, 22, 3.4, 4.6, 0, 0, Math.PI * 2); ctx.fill();

  // Propeller disc, blurred blades and spinner, ahead of the cowling.
  const propR = 17;
  ctx.fillStyle = 'rgba(30,30,36,0.16)';
  ctx.beginPath(); ctx.ellipse(0, -24, propR, propR * 0.92, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(0, -24);
  ctx.rotate(time * 38);
  ctx.fillStyle = 'rgba(38,34,30,0.75)';
  poly(ctx, [[-1.6, 0], [1.6, 0], [2.4, -propR], [-2.4, -propR]], 'rgba(38,34,30,0.75)');
  poly(ctx, [[-1.6, 0], [1.6, 0], [2.4, propR], [-2.4, propR]], 'rgba(38,34,30,0.75)');
  ctx.restore();
  ctx.fillStyle = paint.trim;
  ctx.beginPath(); ctx.arc(0, -24, 3.2, 0, Math.PI * 2); ctx.fill();

  ctx.restore();
}

/** A distant rival: same airframe, red livery, sized by projection. */
export function drawRival(ctx, sx, sy, size, roll, time) {
  drawAircraft(ctx, sx, sy, Math.max(14, size), roll, 0, time, 'rival');
}
