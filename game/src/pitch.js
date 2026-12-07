// The pitch: geometry constants and the painted field (grass stripes, marked areas, goals).
// The play area is a fixed 1280x720 logical canvas; the renderer scales it to the window.

export const VIEW = { width: 1280, height: 720 };

// Stands occupy the top and bottom strips; the pitch sits between them.
export const PITCH = {
  x: 24,
  y: 64,
  width: 1232,
  height: 592,
  goalDepth: 30,
  goalHalf: 78,
  boxDepth: 150,
  boxHalf: 190,
  sixDepth: 62,
  sixHalf: 105,
  centreR: 82,
  spotDist: 105,
};

export const GOAL_LEFT = { x: PITCH.x, cy: PITCH.y + PITCH.height / 2, half: PITCH.goalHalf };
export const GOAL_RIGHT = { x: PITCH.x + PITCH.width, cy: PITCH.y + PITCH.height / 2, half: PITCH.goalHalf };

export function pitchCentre() {
  return { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };
}

export function pitchCentreY() {
  return PITCH.y + PITCH.height / 2;
}

/** Is (x, y) inside the left goal mouth (the ball crossing the line counts as a goal)? */
export function inLeftGoalMouth(y) {
  return Math.abs(y - GOAL_LEFT.cy) < GOAL_LEFT.half - 4;
}

export function inRightGoalMouth(y) {
  return Math.abs(y - GOAL_RIGHT.cy) < GOAL_RIGHT.half - 4;
}

const STRIPES = 12;

function drawGoal(ctx, gx, cy, half, depth, facing) {
  // Net box behind the line.
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(facing > 0 ? gx - depth : gx, cy - half, depth, half * 2);
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 2;
  for (let i = 1; i < 5; i += 1) {
    const y = cy - half + (i * half * 2) / 5;
    ctx.beginPath();
    ctx.moveTo(facing > 0 ? gx - depth : gx, y);
    ctx.lineTo(facing > 0 ? gx : gx + depth, y);
    ctx.stroke();
  }
  for (let i = 1; i < 4; i += 1) {
    const x = facing > 0 ? gx - (i * depth) / 4 : gx + (i * depth) / 4;
    ctx.beginPath();
    ctx.moveTo(x, cy - half);
    ctx.lineTo(x, cy + half);
    ctx.stroke();
  }
  // Posts.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(gx - 3, cy - half - 3, 6, 6);
  ctx.fillRect(gx - 3, cy + half - 3, 6, 6);
}

/** Paint the whole pitch: mown stripes, white markings, both goals. */
export function drawPitch(ctx) {
  const p = PITCH;
  // Grass stripes.
  for (let i = 0; i < STRIPES; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3c';
    ctx.fillRect(p.x + (i * p.width) / STRIPES, p.y, p.width / STRIPES + 1, p.height);
  }
  // Surround.
  ctx.fillStyle = '#1d7a2e';
  ctx.fillRect(0, p.y, p.x, p.height);
  ctx.fillRect(p.x + p.width, p.y, VIEW.width - p.x - p.width, p.height);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;

  // Boundary.
  ctx.strokeRect(p.x, p.y, p.width, p.height);
  // Halfway line and centre circle + spot.
  const cx = p.x + p.width / 2;
  const cy = p.y + p.height / 2;
  ctx.beginPath();
  ctx.moveTo(cx, p.y);
  ctx.lineTo(cx, p.y + p.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, p.centreR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes, six-yard boxes, spots and corner arcs, both ends.
  for (const side of [1, -1]) {
    const gx = side === 1 ? p.x : p.x + p.width;
    const bx = side === 1 ? p.x + p.boxDepth : p.x + p.width - p.boxDepth;
    const sx = side === 1 ? p.x + p.sixDepth : p.x + p.width - p.sixDepth;
    const boxX = Math.min(bx, gx);
    const sixX = Math.min(sx, gx);
    ctx.strokeRect(boxX, cy - p.boxHalf, Math.abs(gx - bx), p.boxHalf * 2);
    ctx.strokeRect(sixX, cy - p.sixHalf, Math.abs(gx - sx), p.sixHalf * 2);
    const spotX = side === 1 ? p.x + p.spotDist : p.x + p.width - p.spotDist;
    ctx.beginPath();
    ctx.arc(spotX, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(spotX, cy, 62, side === 1 ? -0.9 : Math.PI - 0.9, side === 1 ? 0.9 : Math.PI + 0.9);
    ctx.stroke();
    // Corner arcs.
    for (const cornerY of [p.y, p.y + p.height]) {
      ctx.beginPath();
      ctx.arc(gx, cornerY, 14, side === 1 ? (cornerY === p.y ? 0 : -Math.PI / 2) : (cornerY === p.y ? Math.PI / 2 : Math.PI), side === 1 ? (cornerY === p.y ? Math.PI / 2 : 0) : (cornerY === p.y ? Math.PI : Math.PI * 1.5));
      ctx.stroke();
    }
  }

  // Goals sit on the lines, nets pointing outward.
  drawGoal(ctx, p.x, cy, p.goalHalf, p.goalDepth, -1);
  drawGoal(ctx, p.x + p.width, cy, p.goalHalf, p.goalDepth, 1);
}
