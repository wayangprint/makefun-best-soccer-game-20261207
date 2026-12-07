// Screenshot scenes behind ?shot=cover|goal|penalty|cup (with &seed=N). Each one stages a real
// match state — the same code the live game runs — so every screenshot is a genuine render.
import { PITCH, pitchCentreY } from './pitch.js';
import { createMatch, resetKickoff } from './match.js';
import { TEAMS, DIFFICULTIES } from './players.js';

function garuda() {
  return TEAMS.find((t) => t.id === 'garuda');
}
function komodo() {
  return TEAMS.find((t) => t.id === 'komodo');
}
function pro() {
  return DIFFICULTIES.find((d) => d.id === 'pro');
}

function placePlayers(match, seed) {
  // Spread both teams across the pitch in a believable mid-match shape.
  const homeSpots = [
    [0.10, 0.50], [0.30, 0.24], [0.30, 0.76], [0.52, 0.42], [0.62, 0.55],
  ];
  const awaySpots = [
    [0.90, 0.50], [0.68, 0.28], [0.70, 0.72], [0.48, 0.58], [0.44, 0.34],
  ];
  const jitter = (i) => ((seed * (i + 3) * 37) % 23) - 11;
  match.home.players.forEach((p, i) => {
    p.x = PITCH.x + homeSpots[i][0] * PITCH.width + jitter(i);
    p.y = PITCH.y + homeSpots[i][1] * PITCH.height + jitter(i + 5);
    p.faceX = 1;
    p.faceY = 0;
  });
  match.away.players.forEach((p, i) => {
    p.x = PITCH.x + awaySpots[i][0] * PITCH.width + jitter(i + 2);
    p.y = PITCH.y + awaySpots[i][1] * PITCH.height + jitter(i + 9);
    p.faceX = -1;
    p.faceY = 0;
  });
}

/**
 * Stage the named scene on a fresh match and return the game screen to draw.
 * cover: mid-match, 1-0, 34th minute, ball at the feet of the Garuda striker.
 * goal:  GOAL! banner, confetti, crowd jumping, 2-1 in the 67th minute.
 * penalty: penalty shootout, 2-2 after four kicks, Garuda to shoot.
 * cup: Garuda Cup champions screen after winning the final 2-1.
 */
export function stageShot(name, game) {
  const seed = game.seed || 1;
  if (name === 'penalty') {
    const match = createMatch('penalty', pro(), garuda(), komodo(), seed);
    match.penalties.homeKicks = 2;
    match.penalties.awayKicks = 2;
    match.penalties.homeMade = 2;
    match.penalties.awayMade = 2;
    match.penalties.turn = 'home';
    match.penalties.stage = 'aim';
    match.homeScore = 2;
    match.awayScore = 2;
    game.match = match;
    game.screen = 'play';
    return;
  }
  if (name === 'cup') {
    const match = createMatch('cup', pro(), garuda(), komodo(), seed);
    match.cup.round = 2;
    match.cup.wins = 2;
    match.homeScore = 2;
    match.awayScore = 1;
    match.elapsed = match.duration;
    match.phase = 'cupwon';
    match.banner = null;
    game.match = match;
    game.screen = 'play';
    return;
  }
  const match = createMatch('match', pro(), garuda(), komodo(), seed);
  placePlayers(match, seed);
  if (name === 'goal') {
    match.homeScore = 2;
    match.awayScore = 1;
    match.elapsed = (67 / 90) * match.duration;
    match.phase = 'goal';
    match.phaseTime = 0.6;
    match.banner = 'GOAL!';
    match.bannerTime = 0.6;
    match.celebration = 1;
    match.ball.x = PITCH.x + PITCH.width - 60;
    match.ball.y = pitchCentreY() - 20;
    match.ball.z = 30;
    match.ball.vz = 120;
    match.events = ['GOAL! Garuda Merah 2-1', 'Komodo Biru pressing tinggi', 'Tembakan keras dari #9!'];
    game.match = match;
    game.screen = 'play';
    game.celebrate = true;
    return;
  }
  // cover (default): mid-match, 1-0, 34th minute.
  match.homeScore = 1;
  match.awayScore = 0;
  match.elapsed = (34 / 90) * match.duration;
  match.phase = 'play';
  const striker = match.home.players[4];
  match.ball.owner = striker;
  striker.hasBall = true;
  match.ball.x = striker.x + 16;
  match.ball.y = striker.y;
  match.controlled = striker;
  match.powerups = [{ type: 'super', x: 880, y: 250, born: match.elapsed, life: 14 }];
  match.events = ['Garuda Merah unggul 1-0', 'Umpan terobosan dari #8', 'Komodo Biru menekan'];
  game.match = match;
  game.screen = 'play';
}
