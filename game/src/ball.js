// The ball: position, velocity, height (lofted shots rise and cast a shrinking shadow),
// friction, wall bounces, goal detection and trapping.
import { GOAL_LEFT, GOAL_RIGHT, PITCH, inLeftGoalMouth, inRightGoalMouth } from './pitch.js';

export const BALL_R = 9;

export function createBall() {
  return {
    x: 640,
    y: 360,
    z: 0,
    vz: 0,
    vx: 0,
    vy: 0,
    spin: 0,
    owner: null,
    lastTouch: null,
  };
}

export function resetBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vz = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.owner = null;
  ball.lastTouch = null;
}

/**
 * Launch the ball: `power` in px/s toward (tx, ty), `loft` 0..1 lifts it off the ground
 * (a shot that rises), `by` names the kicker for the last-touch record.
 */
export function kickBall(ball, tx, ty, power, loft, by) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * power;
  ball.vy = (dy / len) * power;
  ball.vz = loft * 420;
  ball.z = Math.max(ball.z, 2);
  ball.owner = null;
  ball.lastTouch = by;
  // The kicker cannot re-trap his own kick on the next step.
  if (by) by.trapCooldown = 0.6;
}

/** Advance the ball one step. Returns 'home' | 'away' when it crosses a goal line, else null. */
export function updateBall(ball, dt) {
  if (ball.owner) return null;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0 || ball.vz > 0) ball.vz -= 1500 * dt;
  if (ball.z <= 0) {
    ball.z = 0;
    ball.vz = 0;
  }
  // Air drag is lighter than ground friction, so lofted shots carry further.
  const drag = ball.z > 4 ? 0.35 : 1.15;
  const damp = Math.max(0, 1 - drag * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < 8) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.02;

  // Goal lines (only inside the mouth); the ball must be low enough to count (under the bar).
  if (ball.x - BALL_R <= GOAL_LEFT.x && ball.z < 64) {
    if (inLeftGoalMouth(ball.y)) return 'away';
    ball.x = GOAL_LEFT.x + BALL_R;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x + BALL_R >= GOAL_RIGHT.x && ball.z < 64) {
    if (inRightGoalMouth(ball.y)) return 'home';
    ball.x = GOAL_RIGHT.x - BALL_R;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  // Touchlines and the lines behind the goals bounce the ball back (no throw-ins: keeps the
  // match flowing in a short arcade game).
  const top = PITCH.y + BALL_R;
  const bottom = PITCH.y + PITCH.height - BALL_R;
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  return null;
}

/** Draw the ball with its shadow; the higher it flies, the smaller and fainter the shadow. */
export function drawBall(ctx, ball) {
  const lift = ball.z;
  const shadowScale = Math.max(0.45, 1 - lift / 220);
  ctx.fillStyle = `rgba(0,0,0,${0.35 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, BALL_R * shadowScale, (BALL_R * 0.45) * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const y = ball.y - lift * 0.55;
  const r = BALL_R * (1 + lift / 500);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Classic pentagon patches, rotated by spin so the ball reads at speed.
  ctx.fillStyle = '#1c1c1c';
  ctx.beginPath();
  ctx.arc(ball.x, y, r * 0.38, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i += 1) {
    const a = ball.spin + (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  // Speed streak when the ball is flying.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 500) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * 26, y - (ball.vy / speed) * 26);
    ctx.lineTo(ball.x - (ball.vx / speed) * 8, y - (ball.vy / speed) * 8);
    ctx.stroke();
  }
}
