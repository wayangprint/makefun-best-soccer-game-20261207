// The match: clock, score, kick-offs, goals and celebrations, power-ups, penalty
// shootouts, and the Garuda Cup tournament bracket (QF -> SF -> Final).
import { BALL_R, createBall, kickBall, resetBall, updateBall } from './ball.js';
import { GOAL_LEFT, GOAL_RIGHT, PITCH, pitchCentre, pitchCentreY } from './pitch.js';
import {
  TEAMS,
  createTeam,
  nearestOutfielder,
  teamGoalX,
  updateAIPlayer,
  updateControlledPlayer,
  updateKeeper,
  carryBall,
} from './players.js';

export const MATCH_SECONDS = 150; // a full match lasts 150 real seconds, shown as 90 minutes
export const CUP_MATCH_SECONDS = 90; // cup ties are shorter

export const POWERUP_TYPES = {
  energy: { name: 'Energy Drink', color: '#4ade80', label: '⚡' },
  super: { name: 'Super Shot', color: '#facc15', label: '★' },
};

function mulberry(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createMatch(mode, difficulty, homeDef, awayDef, seed) {
  const random = mulberry(seed || 1);
  const match = {
    mode, // 'match' | 'penalty' | 'cup'
    difficulty,
    home: createTeam(homeDef, 'home', difficulty),
    away: createTeam(awayDef, 'away', difficulty),
    ball: createBall(),
    homeScore: 0,
    awayScore: 0,
    elapsed: 0,
    duration: mode === 'cup' ? CUP_MATCH_SECONDS : MATCH_SECONDS,
    phase: 'kickoff', // kickoff | play | goal | fulltime | penalty | over
    phaseTime: 0,
    banner: null,
    bannerTime: 0,
    celebration: 0,
    lastScorer: null,
    kickoffSide: 'home',
    controlled: null,
    powerups: [],
    powerupTimer: 6 + random() * 6,
    superShot: false,
    random,
    // Penalty shootout state.
    penalties: null,
    // Cup bracket state.
    cup: null,
    events: [],
    sfx: [],
  };
  if (mode === 'penalty') startPenalties(match);
  if (mode === 'cup') {
    match.cup = {
      round: 0, // 0 QF, 1 SF, 2 Final
      rounds: ['Quarter-Final', 'Semi-Final', 'GRAND FINAL'],
      opponents: ['merapi', 'samudra', 'komodo'],
      wins: 0,
    };
  }
  resetKickoff(match, 'home');
  match.controlled = nearestOutfielder(match.home, match.ball);
  // Penalties set their own scene after the kick-off reset above.
  if (mode === 'penalty') startPenalties(match);
  return match;
}

function logEvent(match, text) {
  match.events.push(text);
  if (match.events.length > 6) match.events.shift();
}

export function resetKickoff(match, side) {
  const centre = pitchCentre();
  resetBall(match.ball, centre.x, centre.y);
  for (const team of [match.home, match.away]) {
    for (const p of team.players) {
      p.x = p.homeX;
      p.y = p.homeY;
      p.stamina = Math.min(100, p.stamina + 25);
      p.hasBall = false;
      p.dive = 0;
      p.kickCooldown = 0;
    }
  }
  // The kicking-off forward takes the ball at the centre spot.
  const kicker = (side === 'home' ? match.home : match.away).players[4];
  kicker.x = centre.x - (side === 'home' ? 14 : -14);
  kicker.y = centre.y;
  kicker.faceX = side === 'home' ? 1 : -1;
  match.ball.owner = kicker;
  kicker.hasBall = true;
  match.kickoffSide = side;
  match.phase = 'kickoff';
  match.phaseTime = 0;
}

export function clockMinutes(match) {
  return Math.min(90, Math.floor((match.elapsed / match.duration) * 90));
}

export function clockText(match) {
  if (match.mode === 'penalty' && match.penalties) {
    const pen = match.penalties;
    const round = Math.min(5, Math.floor((pen.homeKicks + pen.awayKicks) / 2) + 1);
    return `PEN ${round}/5`;
  }
  const min = clockMinutes(match);
  const sec = Math.floor((((match.elapsed / match.duration) * 90) % 1) * 60);
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function spawnPowerup(match) {
  const types = Object.keys(POWERUP_TYPES);
  const type = types[Math.floor(match.random() * types.length)];
  match.powerups.push({
    type,
    x: PITCH.x + 120 + match.random() * (PITCH.width - 240),
    y: PITCH.y + 80 + match.random() * (PITCH.height - 160),
    born: match.elapsed,
    life: 14,
  });
}

function checkPowerupPickup(match, player) {
  for (let i = match.powerups.length - 1; i >= 0; i -= 1) {
    const pu = match.powerups[i];
    if (Math.hypot(player.x - pu.x, player.y - pu.y) < 30) {
      match.powerups.splice(i, 1);
      if (pu.type === 'energy') {
        player.stamina = 100;
        logEvent(match, `${player.team.short} #${player.number} grabs Energy!`);
      } else {
        match.superShot = player.side === 'home';
        logEvent(match, `${player.team.short} #${player.number} has SUPER SHOT!`);
      }
      return pu.type;
    }
  }
  return null;
}

/** Pass toward the mouse: pick the teammate best aligned with that direction. */
export function doPass(match, from, mouse) {
  const team = from.side === 'home' ? match.home : match.away;
  const dx = mouse.x - from.x;
  const dy = mouse.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team.players) {
    if (mate === from || mate.role === 'GK') continue;
    const mx = mate.x - from.x;
    const my = mate.y - from.y;
    const d = Math.hypot(mx, my) || 1;
    const align = (mx * ux + my * uy) / d;
    const score = align * 2 - d / 500;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return false;
  const lead = 0.12;
  kickBall(match.ball, best.x + best.vx * lead * 60, best.y + best.vy * lead * 60, 560, 0.08, from);
  from.hasBall = false;
  from.kickCooldown = 0.5;
  return true;
}

/** Shoot at the opposing goal, steered by the mouse: aim near the post the mouse points at. */
export function doShoot(match, from, mouse, charge) {
  const goalX = teamGoalX(from.side);
  const cy = pitchCentreY();
  // Mouse height picks the corner; clamp inside the mouth so shots stay on target.
  const aimY = Math.max(cy - GOAL_LEFT.half + 14, Math.min(cy + GOAL_LEFT.half - 14, mouse.y));
  const superShot = match.superShot && from.side === 'home';
  const power = (520 + charge * 720) * (superShot ? 1.35 : 1);
  const loft = 0.22 + charge * 0.42 + (superShot ? 0.2 : 0);
  kickBall(match.ball, goalX, aimY, power, loft, from);
  from.hasBall = false;
  from.kickCooldown = 0.7;
  if (superShot) match.superShot = false;
  return superShot;
}

/** AI shooting: aim at a corner with an error that shrinks on higher difficulties. */
function aiShoot(match, player, power01) {
  const goalX = teamGoalX(player.side);
  const cy = pitchCentreY();
  const corner = (Math.random() < 0.5 ? -1 : 1) * (GOAL_LEFT.half - 16);
  const err = (Math.random() - 0.5) * 2 * match.difficulty.shotError;
  kickBall(match.ball, goalX, cy + corner + err, 560 + power01 * 520, 0.3 + power01 * 0.3, player);
  player.hasBall = false;
  player.kickCooldown = 0.7;
}

function aiPass(match, player) {
  const team = player.side === 'home' ? match.home : match.away;
  const mates = team.players.filter((m) => m !== player && m.role !== 'GK');
  const mate = mates[Math.floor(Math.random() * mates.length)];
  if (!mate) return;
  kickBall(match.ball, mate.x, mate.y, 540, 0.08, player);
  player.hasBall = false;
  player.kickCooldown = 0.5;
}

function onGoal(match, side) {
  if (side === 'home') match.homeScore += 1;
  else match.awayScore += 1;
  const scorer = match.ball.lastTouch;
  match.lastScorer = scorer;
  match.phase = 'goal';
  match.phaseTime = 0;
  match.celebration = 1;
  const team = side === 'home' ? match.home : match.away;
  match.banner = side === 'home' ? 'GOAL!' : 'GOAL — OPPONENT';
  match.bannerTime = 0;
  logEvent(match, `GOAL! ${team.def.short} ${match.homeScore}-${match.awayScore}`);
  match.sfx.push('goal');
  return side;
}

/** Trap a slow ball that reaches a player's feet; keepers react to faster balls. */
function tryTrap(match, player) {
  const ball = match.ball;
  if (ball.owner || ball.z > 26 || player.trapCooldown > 0) return false;
  const speed = Math.hypot(ball.vx, ball.vy);
  // Keepers can stop fast shots when they are in position; outfielders only slow balls.
  const maxSpeed = player.role === 'GK' ? 1250 : 620;
  const reach = player.role === 'GK' ? 30 : 26;
  const d = Math.hypot(player.x - ball.x, player.y - ball.y);
  if (d < reach && speed < maxSpeed) {
    if (ball.owner) ball.owner.hasBall = false;
    ball.owner = player;
    player.hasBall = true;
    ball.vx = 0;
    ball.vy = 0;
    if (player.role === 'GK') player.kickCooldown = 0.35; // keeper holds it briefly, then distributes
    return true;
  }
  return false;
}

/** Steal: an opponent touching a carried ball closely knocks it loose — but a tackle
 *  can miss, and a missed tackle leaves the tackler beaten for a moment. */
function tryTackle(match, carrier, tackler) {
  const ball = match.ball;
  if (!carrier || !ball.owner) return;
  const d = Math.hypot(tackler.x - ball.x, tackler.y - ball.y);
  if (d < 24 && tackler.kickCooldown <= 0) {
    // Keepers holding the ball are protected: a tackle on one rarely comes off.
    const successChance = carrier.role === 'GK' ? 0.35 : 0.6;
    if (Math.random() < successChance) {
      // Knock the ball past the tackler, away from the carrier, so it cannot be re-trapped
      // instantly by the player who just lost it.
      const dir = Math.atan2(tackler.y - carrier.y, tackler.x - carrier.x);
      kickBall(ball, ball.x + Math.cos(dir) * 90, ball.y + Math.sin(dir) * 90, 380, 0.1, tackler);
      carrier.hasBall = false;
      carrier.trapCooldown = 0.8;
      tackler.kickCooldown = 0.8;
    } else {
      tackler.kickCooldown = 1.1;
    }
  }
}

function updatePlay(match, dt, input, actions) {
  match.elapsed += dt;
  const ball = match.ball;

  // Power-up spawns.
  match.powerupTimer -= dt;
  if (match.powerupTimer <= 0) {
    spawnPowerup(match);
    match.powerupTimer = 9 + match.random() * 8;
  }
  match.powerups = match.powerups.filter((pu) => match.elapsed - pu.born < pu.life);

  // Human control: steer the nearest outfielder to the ball — and when a home player
  // carries the ball, that carrier is the one you steer.
  const carrierNow = ball.owner;
  const controlled = carrierNow && carrierNow.side === 'home' && carrierNow.role !== 'GK'
    ? carrierNow
    : nearestOutfielder(match.home, ball);
  match.controlled = controlled;
  if (controlled) {
    const move = input.move();
    updateControlledPlayer(controlled, move, input.sprinting(), dt);
    if (controlled.hasBall) carryBall(controlled, ball);
    const pickup = checkPowerupPickup(match, controlled);
    if (pickup) match.lastPickup = pickup;
  }

  // AI teammates of the human side hold shape / chase the loose ball.
  for (const p of match.home.players) {
    if (p === controlled || p.role === 'GK') continue;
    updateAIPlayer(p, match.home, ball, { ...match.difficulty, aiSpeed: match.difficulty.aiSpeed * 0.92, shotError: 26 }, dt, match.away.players);
  }
  // Opponent AI.
  for (const p of match.away.players) {
    if (p.role === 'GK') continue;
    const action = updateAIPlayer(p, match.away, ball, match.difficulty, dt, match.home.players);
    if (action && action.type === 'shoot') aiShoot(match, p, action.power);
    if (action && action.type === 'pass') aiPass(match, p);
    if (p.hasBall) carryBall(p, ball);
  }
  // Keepers.
  updateKeeper(match.home.players[0], ball, match.difficulty, dt);
  updateKeeper(match.away.players[0], ball, match.difficulty, dt);
  // A keeper who catches the ball carries it, then distributes upfield — at once when
  // an opponent closes in, so a save never becomes a rebound tap-in.
  for (const team of [match.home, match.away]) {
    const gk = team.players[0];
    gk.trapCooldown = Math.max(0, gk.trapCooldown - dt);
    if (gk.hasBall) {
      carryBall(gk, ball);
      const foes = gk.side === 'home' ? match.away.players : match.home.players;
      const pressed = foes.some((f) => Math.hypot(f.x - gk.x, f.y - gk.y) < 48);
      if (gk.kickCooldown <= 0 || pressed) {
        const mates = team.players.filter((m) => m.role !== 'GK');
        // Clear to the most advanced teammate, up the field.
        const forward = gk.side === 'home' ? 1 : -1;
        const mate = mates.reduce((best, m) => (!best || forward * m.x > forward * best.x ? m : best), null);
        if (mate) kickBall(ball, mate.x, mate.y, 950, 0.55, gk);
        gk.hasBall = false;
        gk.kickCooldown = 1;
      }
    }
  }
  for (const team of [match.home, match.away]) {
    for (const p of team.players) p.trapCooldown = Math.max(0, p.trapCooldown - dt);
  }

  // Human pass / shoot (only while carrying the ball).
  if (controlled && controlled.hasBall) {
    if (actions & 1) {
      if (doPass(match, controlled, input.mouse())) match.sfx.push('pass');
    }
    if (actions & 8) {
      const superShot = doShoot(match, controlled, input.mouse(), input.charge(0));
      match.sfx.push(superShot ? 'super' : 'kick');
    }
  }

  // Ball physics and goals.
  const goal = updateBall(ball, dt);
  if (goal) onGoal(match, goal);

  // Trapping and tackling.
  if (!ball.owner) {
    for (const team of [match.home, match.away]) {
      for (const p of team.players) {
        if (tryTrap(match, p)) break;
      }
      if (ball.owner) break;
    }
  }
  if (ball.owner) {
    const carrier = ball.owner;
    const foes = carrier.side === 'home' ? match.away.players : match.home.players;
    for (const foe of foes) {
      if (foe.role !== 'GK' || Math.hypot(foe.x - ball.x, foe.y - ball.y) < 30) tryTackle(match, carrier, foe);
    }
  }

  // Full time.
  if (match.elapsed >= match.duration) {
    endMatch(match);
  }
}

function endMatch(match) {
  match.phase = 'fulltime';
  match.phaseTime = 0;
  match.banner = 'FULL TIME';
  match.bannerTime = 0;
  match.sfx.push('whistle');
  if (match.mode === 'cup') {
    const cup = match.cup;
    if (match.homeScore > match.awayScore) {
      cup.wins += 1;
      if (cup.round === 2) {
        match.phase = 'cupwon';
      } else {
        cup.round += 1;
        match.phase = 'cupadvance';
      }
    } else if (match.homeScore === match.awayScore) {
      startPenalties(match, true);
      match.phase = 'penalty';
    } else {
      match.phase = 'cupout';
    }
  }
}

/** Advance the cup to the next round after a win (fresh tie, harder opponent). */
export function advanceCup(match) {
  const cup = match.cup;
  const oppId = cup.opponents[cup.round];
  const oppDef = TEAMS.find((t) => t.id === oppId);
  const fresh = createMatch('cup', match.difficulty, match.home.def, oppDef, 7 + cup.round);
  fresh.cup = cup;
  fresh.homeScore = 0;
  fresh.awayScore = 0;
  return fresh;
}

/** Penalty shootout: 5 rounds, alternating kicks; sudden death after 5 if level. */
export function startPenalties(match, cupDecider) {
  match.penalties = {
    round: 0,
    turn: 'home', // who kicks now
    homeKicks: 0,
    awayKicks: 0,
    homeMade: 0,
    awayMade: 0,
    stage: 'aim', // aim | flying | done
    stageTime: 0,
    cupDecider: !!cupDecider,
    winner: null,
  };
  match.phase = 'penalty';
  match.phaseTime = 0;
  // Set the scene: shooter on the spot, keeper on the line.
  const centre = pitchCentre();
  resetBall(match.ball, PITCH.x + PITCH.width - 105, pitchCentreY());
  const shooter = match.home.players[4];
  shooter.x = PITCH.x + PITCH.width - 150;
  shooter.y = pitchCentreY();
  shooter.faceX = 1;
  const keeper = match.away.players[0];
  keeper.x = GOAL_RIGHT.x - 26;
  keeper.y = pitchCentreY();
}

function updatePenalties(match, dt, input, actions) {
  const pen = match.penalties;
  if (!pen || pen.stage === 'done') return;
  pen.stageTime += dt;
  const ball = match.ball;
  if (pen.stage === 'aim') {
    // The keeper shuffles; the shooter aims with the mouse.
    const keeper = pen.turn === 'home' ? match.away.players[0] : match.home.players[0];
    const mouse = input.mouse();
    const targetY = Math.max(pitchCentreY() - 60, Math.min(pitchCentreY() + 60, mouse.y));
    keeper.y += (targetY - keeper.y) * Math.min(1, dt * 3);
    keeper.x = (pen.turn === 'home' ? GOAL_RIGHT.x : GOAL_LEFT.x) + (pen.turn === 'home' ? -26 : 26);
    if (pen.turn === 'home' && (actions & 8)) {
      // Player shoots: power from the charge.
      const charge = input.charge(0);
      const aimY = Math.max(pitchCentreY() - GOAL_LEFT.half + 12, Math.min(pitchCentreY() + GOAL_LEFT.half - 12, mouse.y));
      kickBall(ball, teamGoalX('home'), aimY, 620 + charge * 500, 0.22 + charge * 0.3, match.home.players[4]);
      pen.stage = 'flying';
      pen.stageTime = 0;
      pen.saved = false;
      match.sfx.push('kick');
      // The AI keeper dives at a corner — and guesses wrong about half the time.
      const diveErr = match.difficulty.shotError * 2.4;
      keeper.dive = 0.5;
      const wrong = Math.random() < 0.5;
      const diveTarget = wrong
        ? pitchCentreY() - (aimY - pitchCentreY()) + (Math.random() - 0.5) * 40
        : aimY + (Math.random() - 0.5) * diveErr * 4;
      keeper.diveY = Math.max(pitchCentreY() - GOAL_LEFT.half, Math.min(pitchCentreY() + GOAL_LEFT.half, diveTarget));
    } else if (pen.turn === 'away' && pen.stageTime > 0.9) {
      // AI shoots: pick a corner; the human keeper's position decides the save.
      const humanKeeper = match.home.players[0];
      const corner = (Math.random() < 0.5 ? -1 : 1) * (GOAL_LEFT.half - 18);
      const err = (Math.random() - 0.5) * match.difficulty.shotError;
      kickBall(ball, teamGoalX('away'), pitchCentreY() + corner + err, 640, 0.35, match.away.players[4]);
      pen.stage = 'flying';
      pen.stageTime = 0;
      match.sfx.push('kick');
      humanKeeper.dive = 0.55;
      const diveTo = Math.max(pitchCentreY() - GOAL_LEFT.half, Math.min(pitchCentreY() + GOAL_LEFT.half, pitchCentreY() + corner + (Math.random() - 0.5) * 40));
      humanKeeper.diveY = diveTo;
    }
    return;
  }
  // Flying: ball physics + keeper dive, then resolve the kick.
  updateBall(ball, dt);
  const keeper = pen.turn === 'home' ? match.away.players[0] : match.home.players[0];
  if (keeper.dive > 0) {
    keeper.dive -= dt;
    const diveSpeed = 500 * match.difficulty.gkSpeed;
    const dy = keeper.diveY - keeper.y;
    keeper.y += Math.max(-diveSpeed * dt, Math.min(diveSpeed * dt, dy));
  }
  // A save happens only when the ball actually passes through the keeper's reach.
  if (!pen.saved && Math.abs(ball.y - keeper.y) < 22 && Math.abs(ball.x - keeper.x) < 26 && ball.z < 40) {
    pen.saved = true;
  }
  const scored = ball.x + BALL_R >= GOAL_RIGHT.x || ball.x - BALL_R <= GOAL_LEFT.x;
  const saved = !!pen.saved;
  if (pen.stageTime > 0.55 || scored || saved) {
    const made = scored && !saved;
    if (pen.turn === 'home') {
      pen.homeKicks += 1;
      if (made) pen.homeMade += 1;
    } else {
      pen.awayKicks += 1;
      if (made) pen.awayMade += 1;
    }
    match.banner = made ? 'GOAL!' : 'SAVED!';
    match.bannerTime = 0;
    match.celebration = made ? 1 : 0;
    match.sfx.push(made ? 'goal' : 'save');
    pen.turn = pen.turn === 'home' ? 'away' : 'home';
    pen.stage = 'aim';
    pen.stageTime = 0;
    // Next kick: reset the scene.
    const spotX = pen.turn === 'home' ? PITCH.x + PITCH.width - 105 : PITCH.x + 105;
    resetBall(ball, spotX, pitchCentreY());
    const shooter = pen.turn === 'home' ? match.home.players[4] : match.away.players[4];
    shooter.x = spotX + (pen.turn === 'home' ? -45 : 45);
    shooter.y = pitchCentreY();
    shooter.faceX = pen.turn === 'home' ? 1 : -1;
    const nextKeeper = pen.turn === 'home' ? match.away.players[0] : match.home.players[0];
    nextKeeper.x = (pen.turn === 'home' ? GOAL_RIGHT.x : GOAL_LEFT.x) + (pen.turn === 'home' ? -26 : 26);
    nextKeeper.y = pitchCentreY();
    nextKeeper.dive = 0;
    // Early finish: one side cannot catch up.
    const homeLeft = 5 - pen.homeKicks;
    const awayLeft = 5 - pen.awayKicks;
    let done = false;
    if (pen.homeKicks >= 5 && pen.awayKicks >= 5) {
      if (pen.homeMade !== pen.awayMade) done = true;
    } else if (pen.homeMade > pen.awayMade + awayLeft) done = true;
    else if (pen.awayMade > pen.homeMade + homeLeft) done = true;
    if (done) {
      pen.stage = 'done';
      pen.winner = pen.homeMade > pen.awayMade ? 'home' : 'away';
      match.phase = 'over';
      match.phaseTime = 0;
      if (pen.cupDecider) {
        if (pen.winner === 'home') {
          match.cup.wins += 1;
          match.phase = match.cup.round === 2 ? 'cupwon' : 'cupadvance';
          if (match.phase === 'cupadvance') match.cup.round += 1;
        } else {
          match.phase = 'cupout';
        }
      }
    }
  }
}

/** One fixed simulation step. `actions` are the one-shot flags the main loop took this frame. */
export function updateMatch(match, dt, input, actions) {
  match.bannerTime += dt;
  if (match.bannerTime > 2.6) match.banner = null;
  if (match.phase === 'goal') {
    match.phaseTime += dt;
    match.celebration = Math.max(0, match.celebration - dt * 0.4);
    if (match.phaseTime > 2.4) {
      resetKickoff(match, match.lastScorer && match.lastScorer.side === 'home' ? 'away' : 'home');
      match.phase = 'play';
    }
    return;
  }
  if (match.phase === 'kickoff') {
    match.phaseTime += dt;
    if (match.phaseTime > 0.9) match.phase = 'play';
    return;
  }
  if (match.phase === 'penalty') {
    if (input) updatePenalties(match, dt, input, actions || 0);
    return;
  }
  if (match.phase === 'play' && input) updatePlay(match, dt, input, actions || 0);
}

export function matchResultText(match) {
  if (match.homeScore > match.awayScore) return `${match.home.def.name} WIN!`;
  if (match.homeScore < match.awayScore) return `${match.away.def.name} WIN!`;
  return 'DRAW';
}
