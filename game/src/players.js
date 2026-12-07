// Teams and players: four original fictional Nusantara clubs, formations, stamina, and the
// opponent AI (pressing, positioning, an active keeper). Home attacks right, away attacks left.
import { GOAL_LEFT, GOAL_RIGHT, PITCH, pitchCentreY } from './pitch.js';

export const TEAMS = [
  { id: 'garuda', name: 'Garuda Merah', short: 'GRD', shirt: '#d92626', shorts: '#ffffff', trim: '#ffd23f', rating: 82, desc: 'Sayap cepat' },
  { id: 'komodo', name: 'Komodo Biru', short: 'KMD', shirt: '#1d4fd7', shorts: '#0b2a6b', trim: '#7dd3fc', rating: 86, desc: 'Bertahan kuat' },
  { id: 'merapi', name: 'Merapi FC', short: 'MRP', shirt: '#f97316', shorts: '#1f2937', trim: '#fde68a', rating: 78, desc: 'Tembakan jauh' },
  { id: 'samudra', name: 'Samudra United', short: 'SMD', shirt: '#0d9488', shorts: '#ffffff', trim: '#a7f3d0', rating: 80, desc: 'Umpan rapi' },
];

export const DIFFICULTIES = [
  { id: 'amateur', name: 'Amateur', aiSpeed: 0.82, aiReact: 0.55, gkSpeed: 0.8, shotError: 34, label: 'Santai' },
  { id: 'pro', name: 'Pro', aiSpeed: 1.0, aiReact: 0.8, gkSpeed: 1.0, shotError: 20, label: 'Seimbang' },
  { id: 'legend', name: 'Legend', aiSpeed: 1.16, aiReact: 1.0, gkSpeed: 1.2, shotError: 10, label: 'Keras!' },
];

const ROLES = ['GK', 'DF', 'DF', 'MF', 'FW'];

// Formation spots as fractions of the pitch, from the team's own goal outward.
const SPOTS_HOME = [
  [0.06, 0.5],
  [0.28, 0.26],
  [0.28, 0.74],
  [0.55, 0.5],
  [0.72, 0.5],
];
const SPOTS_AWAY = SPOTS_HOME.map(([fx, fy]) => [1 - fx, fy]);

export function createPlayer(team, side, index, difficulty) {
  const spots = side === 'home' ? SPOTS_HOME : SPOTS_AWAY;
  const [fx, fy] = spots[index];
  const quality = team.rating / 82;
  return {
    id: `${side}-${index}`,
    team,
    side,
    index,
    role: ROLES[index],
    x: PITCH.x + fx * PITCH.width,
    y: PITCH.y + fy * PITCH.height,
    homeX: PITCH.x + fx * PITCH.width,
    homeY: PITCH.y + fy * PITCH.height,
    vx: 0,
    vy: 0,
    speed: (index === 0 ? 215 : 205) * quality,
    stamina: 100,
    sprinting: false,
    hasBall: false,
    dive: 0,
    diveY: 0,
    kickCooldown: 0,
    trapCooldown: 0,
    aiTimer: Math.random() * 0.3,
    faceX: side === 'home' ? 1 : -1,
    faceY: 0,
    number: [1, 4, 5, 8, 9][index],
  };
}

export function createTeam(teamDef, side, difficulty) {
  const players = [];
  for (let i = 0; i < 5; i += 1) players.push(createPlayer(teamDef, side, i, difficulty));
  return { def: teamDef, side, players };
}

export function teamGoalX(side) {
  return side === 'home' ? GOAL_RIGHT.x : GOAL_LEFT.x;
}

export function teamOwnGoalX(side) {
  return side === 'home' ? GOAL_LEFT.x : GOAL_RIGHT.x;
}

function clampToPitch(p, margin) {
  p.x = Math.max(PITCH.x + margin, Math.min(PITCH.x + PITCH.width - margin, p.x));
  p.y = Math.max(PITCH.y + margin, Math.min(PITCH.y + PITCH.height - margin, p.y));
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) return 0;
  const step = Math.min(d, speed * dt);
  p.x += (dx / d) * step;
  p.y += (dy / d) * step;
  p.faceX = dx / d;
  p.faceY = dy / d;
  return step;
}

function drainStamina(p, sprinting, dt) {
  if (sprinting) p.stamina = Math.max(0, p.stamina - 32 * dt);
  else p.stamina = Math.min(100, p.stamina + (p.hasBall ? 9 : 14) * dt);
}

function speedFactor(p) {
  return 0.72 + (p.stamina / 100) * 0.28;
}

/** The outfield player nearest the ball (the one the human steers). */
export function nearestOutfielder(team, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of team.players) {
    if (p.role === 'GK') continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Steer the human-controlled player with the keyboard; sprint drains stamina. */
export function updateControlledPlayer(p, move, sprinting, dt) {
  const wantSprint = sprinting && p.stamina > 4 && move.active;
  const speed = p.speed * (wantSprint ? 1.28 : 1) * speedFactor(p);
  if (move.active) {
    p.x += move.x * speed * dt;
    p.y += move.y * speed * dt;
    p.faceX = move.x;
    p.faceY = move.y;
  }
  p.sprinting = wantSprint;
  drainStamina(p, wantSprint, dt);
  clampToPitch(p, 14);
}

/**
 * One AI outfielder's brain, run every step:
 * - ball carrier: dribble at goal, shoot in range, pass when closed down;
 * - nearest to the ball: press the carrier; next one cuts the passing lane;
 * - everyone else: hold a formation spot shifted toward the ball.
 * Returns an action for the match layer: { type: 'shoot' | 'pass', ... } or null.
 */
export function updateAIPlayer(p, team, ball, difficulty, dt, opponents) {
  p.aiTimer -= dt;
  p.kickCooldown = Math.max(0, p.kickCooldown - dt);
  const attackX = teamGoalX(p.side);
  const ballDist = Math.hypot(p.x - ball.x, p.y - ball.y);
  const carrier = ball.owner;
  const myTeamHasBall = carrier && carrier.side === p.side;
  const speed = p.speed * difficulty.aiSpeed * speedFactor(p);
  let action = null;

  if (myTeamHasBall && carrier === p) {
    // Dribble toward goal, veering away from the nearest opponent.
    let tx = attackX;
    let ty = pitchCentreY() + Math.sin((p.y - pitchCentreY()) * 0.01) * 30;
    const nearestOpp = opponents.reduce((best, o) => {
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      return !best || d < best.d ? { o, d } : best;
    }, null);
    if (nearestOpp && nearestOpp.d < 90) {
      ty += (p.y > nearestOpp.o.y ? 1 : -1) * 60;
    }
    const goalDist = Math.hypot(attackX - p.x, pitchCentreY() - p.y);
    const shootRange = 240 + difficulty.aiReact * 50;
    if (goalDist < shootRange && p.kickCooldown <= 0 && p.aiTimer <= 0) {
      action = { type: 'shoot', player: p, power: 0.55 + Math.random() * 0.45 };
      p.aiTimer = 1.3;
      p.kickCooldown = 1.4;
    } else if (nearestOpp && nearestOpp.d < 46 && p.kickCooldown <= 0 && p.aiTimer <= 0) {
      action = { type: 'pass', player: p };
      p.aiTimer = 0.7;
      p.kickCooldown = 0.9;
    } else {
      const sprint = goalDist < 260;
      p.sprinting = sprint;
      moveToward(p, tx, ty, speed * (sprint ? 1.18 : 1), dt);
    }
  } else if (!myTeamHasBall && carrier) {
    // Pressing: the closest AI hunts the ball, the next cuts the lane to goal.
    const rank = team.players
      .filter((q) => q.role !== 'GK')
      .map((q) => ({ q, d: Math.hypot(q.x - ball.x, q.y - ball.y) }))
      .sort((a, b) => a.d - b.d);
    const myRank = rank.findIndex((r) => r.q === p);
    if (myRank === 0) {
      const lead = 0.18 * difficulty.aiReact;
      moveToward(p, ball.x + ball.vx * lead, ball.y + ball.vy * lead, speed * 1.22, dt);
      p.sprinting = ballDist > 120;
    } else if (myRank === 1) {
      const gx = teamOwnGoalX(p.side);
      moveToward(p, (ball.x + gx) / 2, (ball.y + pitchCentreY()) / 2, speed * 0.9, dt);
    } else {
      const shift = (ball.x - (PITCH.x + PITCH.width / 2)) * 0.22;
      const dir = p.side === 'home' ? 1 : -1;
      moveToward(p, p.homeX + shift * dir, p.homeY + (ball.y - pitchCentreY()) * 0.18, speed * 0.8, dt);
    }
  } else {
    // Loose ball: chase it if closest, else hold shape.
    const rank = team.players
      .filter((q) => q.role !== 'GK')
      .map((q) => ({ q, d: Math.hypot(q.x - ball.x, q.y - ball.y) }))
      .sort((a, b) => a.d - b.d);
    if (rank[0] && rank[0].q === p) {
      moveToward(p, ball.x, ball.y, speed, dt);
      p.sprinting = ballDist > 140;
    } else {
      const shift = (ball.x - (PITCH.x + PITCH.width / 2)) * 0.22;
      const dir = p.side === 'home' ? 1 : -1;
      moveToward(p, p.homeX + shift * dir, p.homeY + (ball.y - pitchCentreY()) * 0.18, speed * 0.75, dt);
    }
  }
  if (!p.sprinting) p.sprinting = false;
  drainStamina(p, p.sprinting, dt);
  clampToPitch(p, 14);
  return action;
}

/** The keeper: holds the line, tracks the ball, and dives at shots heading for goal. */
export function updateKeeper(p, ball, difficulty, dt) {
  const ownX = teamOwnGoalX(p.side);
  const dir = p.side === 'home' ? 1 : -1;
  const lineX = ownX + dir * 26;
  const speed = p.speed * difficulty.gkSpeed;
  p.kickCooldown = Math.max(0, p.kickCooldown - dt);
  if (p.dive > 0) {
    p.dive -= dt;
    const diveSpeed = 470 * difficulty.gkSpeed;
    const dy = p.diveY - p.y;
    p.y += Math.max(-diveSpeed * dt, Math.min(diveSpeed * dt, dy));
    return;
  }
  // Shot incoming toward my goal? Dive at the predicted crossing height.
  const towardMe = (p.side === 'home' && ball.vx < -260) || (p.side === 'away' && ball.vx > 260);
  if (towardMe && ball.z < 50) {
    const t = (ownX - ball.x) / (ball.vx || 1);
    if (t > 0 && t < 0.9) {
      const crossY = ball.y + ball.vy * t;
      if (Math.abs(crossY - pitchCentreY()) < GOAL_LEFT.half + 30) {
        p.dive = 0.55;
        // Keepers guess: a wrong corner sometimes, and an error that shrinks on Legend.
        const wrongSide = Math.random() < 0.22;
        const err = (Math.random() - 0.5) * 2 * (difficulty.shotError + 8);
        const target = wrongSide ? pitchCentreY() - (crossY - pitchCentreY()) : crossY + err;
        p.diveY = Math.max(pitchCentreY() - GOAL_LEFT.half, Math.min(pitchCentreY() + GOAL_LEFT.half, target));
        return;
      }
    }
  }
  // Otherwise shuffle along the line, tracking the ball.
  const targetY = pitchCentreY() + (ball.y - pitchCentreY()) * 0.42;
  const clampedY = Math.max(pitchCentreY() - GOAL_LEFT.half + 8, Math.min(pitchCentreY() + GOAL_LEFT.half - 8, targetY));
  moveToward(p, lineX, clampedY, speed, dt);
}

/** A player with the ball dribbles it along at his feet. */
export function carryBall(p, ball) {
  ball.x = p.x + p.faceX * 16;
  ball.y = p.y + p.faceY * 16;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
}

export function drawPlayer(ctx, p, isControlled, time) {
  const bob = p.sprinting ? Math.sin(time * 18 + p.index) * 1.5 : Math.sin(time * 6 + p.index) * 0.8;
  const y = p.y + bob * 0.3;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 12, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  const run = p.sprinting ? 5 : 2.5;
  const swing = Math.sin(time * (p.sprinting ? 16 : 8) + p.index * 2) * run;
  ctx.beginPath();
  ctx.moveTo(p.x, y + 4);
  ctx.lineTo(p.x - 4 + swing, y + 13);
  ctx.moveTo(p.x, y + 4);
  ctx.lineTo(p.x + 4 - swing, y + 13);
  ctx.stroke();
  // Body (shirt).
  ctx.fillStyle = p.team.shirt;
  ctx.beginPath();
  ctx.arc(p.x, y - 2, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.team.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Shorts + head.
  ctx.fillStyle = p.team.shorts;
  ctx.fillRect(p.x - 6, y + 4, 12, 6);
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(p.x, y - 15, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(p.x, y - 17, 7, Math.PI, 0);
  ctx.fill();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, y - 2);
  // Keeper gloves + distinct kit.
  if (p.role === 'GK') {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(p.x - 12, y - 4, 3.5, 0, Math.PI * 2);
    ctx.arc(p.x + 12, y - 4, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Controlled-player ring.
  if (isControlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, y + 1, 18 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, y - 30);
    ctx.lineTo(p.x - 6, y - 38);
    ctx.lineTo(p.x + 6, y - 38);
    ctx.closePath();
    ctx.fill();
  }
  // Stamina bar under the controlled player.
  if (isControlled) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(p.x - 18, y + 18, 36, 5);
    ctx.fillStyle = p.stamina > 35 ? '#4ade80' : '#f87171';
    ctx.fillRect(p.x - 17, y + 19, 34 * (p.stamina / 100), 3);
  }
}
