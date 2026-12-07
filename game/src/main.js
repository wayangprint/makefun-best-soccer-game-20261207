// GARUDA CUP — boot and the one loop. Screens: title (mode / team / difficulty) and play
// (full match, penalties, cup). Fixed 1/60 s steps, input taken once per frame and handed to
// the match, sounds drained from the match's sfx queue.
//
// ?shot=cover|goal|penalty|cup (&seed=N) stages that scene instead of running the loop and
// sets window.__shotReady once painted, for screenshots.
// ?selftest=1 runs a scripted play-through in-page and writes the result into #testout.
import { STEP } from './config.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { TEAMS, DIFFICULTIES } from './players.js';
import { createMatch, updateMatch, advanceCup } from './match.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const selftest = params.get('selftest') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();

const game = {
  screen: 'title', // title | play
  mode: 'match', // match | penalty | cup
  homeTeam: TEAMS[0],
  awayTeam: TEAMS[1],
  difficulty: DIFFICULTIES[1],
  match: null,
  seed,
  celebrate: false,
  paused: false,
};

function announce(message) {
  status.textContent = message;
}

function startMatch() {
  audio.unlock();
  const away = game.mode === 'cup'
    ? TEAMS.find((t) => t.id === 'merapi')
    : game.mode === 'penalty'
      ? TEAMS[1]
      : game.awayTeam;
  game.match = createMatch(game.mode, game.difficulty, game.homeTeam, away, game.seed);
  game.screen = 'play';
  game.paused = false;
  audio.whistle(1);
  audio.setCrowd(0.05);
  announce(`Kick off! ${game.homeTeam.name} versus ${away.name}.`);
}

function toLogical(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * 1280,
    y: ((clientY - rect.top) / rect.height) * 720,
  };
}

function handleButton(id) {
  audio.unlock();
  audio.click();
  if (id === 'play') {
    startMatch();
    return;
  }
  if (id === 'again') {
    startMatch();
    return;
  }
  if (id === 'menu') {
    game.screen = 'title';
    game.match = null;
    audio.setCrowd(0);
    return;
  }
  if (id === 'next-round') {
    if (game.match && game.match.phase === 'cupadvance') {
      game.match = advanceCup(game.match);
      audio.whistle(1);
      announce(`Next round: ${game.match.cup.rounds[game.match.cup.round]}.`);
    }
    return;
  }
  if (id.startsWith('mode-')) {
    game.mode = id.slice(5);
    return;
  }
  if (id.startsWith('team-')) {
    const team = TEAMS.find((t) => t.id === id.slice(5));
    if (team) game.homeTeam = team;
    return;
  }
  if (id.startsWith('diff-')) {
    const diff = DIFFICULTIES.find((d) => d.id === id.slice(5));
    if (diff) game.difficulty = diff;
  }
}

canvas.addEventListener('pointerdown', (event) => {
  const p = toLogical(event.clientX, event.clientY);
  for (const b of renderer.buttons()) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      handleButton(b.id);
      return;
    }
  }
});

function drainSfx() {
  const match = game.match;
  if (!match) return;
  for (const sfx of match.sfx) {
    if (sfx === 'goal') {
      audio.cheer(true);
      renderer.celebrate();
    } else if (sfx === 'kick') audio.kick(0.8);
    else if (sfx === 'super') {
      audio.kick(1);
      audio.cheer(false);
    } else if (sfx === 'pass') audio.pass();
    else if (sfx === 'save') audio.cheer(false);
    else if (sfx === 'whistle') audio.whistle(3);
  }
  match.sfx.length = 0;
}

function runShot(name) {
  stageShot(name, game);
  if (game.celebrate) renderer.celebrate();
  // Paint many frames so confetti falls into view and the crowd settles.
  let painted = 0;
  const total = name === 'goal' ? 42 : 3;
  function paint() {
    const t = 1.2 + painted * 0.05;
    renderer.draw(game, t, 0.05, 0, false);
    painted += 1;
    if (painted < total) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** Scripted play-through for headless verification: starts a match, shoots, runs the clock. */
function runSelfTest() {
  const out = [];
  const log = (line) => out.push(line);
  try {
    // 1. Full match starts and the clock runs.
    game.mode = 'match';
    startMatch();
    const m = game.match;
    log(`start: phase=${m.phase} score=${m.homeScore}-${m.awayScore} clock=${m.elapsed.toFixed(1)}`);
    for (let i = 0; i < 600; i += 1) updateMatch(m, STEP, input, 0);
    log(`after 10s: phase=${m.phase} elapsed=${m.elapsed.toFixed(1)} min=${Math.floor((m.elapsed / m.duration) * 90)}`);
    // 2. Force shots on goal from the striker and see if one can score.
    let scored = false;
    let attempts = 0;
    for (attempts = 0; attempts < 5 && !scored; attempts += 1) {
      const striker = m.home.players[4];
      m.ball.owner = striker;
      striker.hasBall = true;
      striker.x = 1000;
      striker.y = 360;
      striker.faceX = 1;
      m.ball.x = 1016;
      m.ball.y = 360;
      input.testMouse(1256, 300);
      updateMatch(m, STEP, input, 8);
      for (let i = 0; i < 240; i += 1) {
        updateMatch(m, STEP, input, 0);
        if (m.homeScore > 0 || m.phase === 'goal') {
          scored = true;
          break;
        }
        if (m.ball.owner && m.ball.owner.side === 'away') break;
      }
      if (m.phase === 'goal') {
        for (let i = 0; i < 200; i += 1) updateMatch(m, STEP, input, 0);
      }
    }
    log(`shot: scored=${scored} attempts=${attempts} homeScore=${m.homeScore} phase=${m.phase}`);
    // 3. Run the clock to full time.
    for (let i = 0; i < 60 * 200 && m.phase !== 'fulltime' && m.phase !== 'over' && !m.phase.startsWith('cup'); i += 1) {
      updateMatch(m, STEP, input, 0);
    }
    log(`end: phase=${m.phase} score=${m.homeScore}-${m.awayScore} elapsed=${m.elapsed.toFixed(1)}`);
    // 4. Penalty mode opens and a kick resolves.
    const pen = createMatch('penalty', game.difficulty, game.homeTeam, game.awayTeam, 3);
    input.testMouse(1256, 300);
    updateMatch(pen, STEP, input, 8);
    for (let i = 0; i < 300; i += 1) updateMatch(pen, STEP, input, 0);
    log(`penalty: stage=${pen.penalties.stage} kicks=${pen.penalties.homeKicks + pen.penalties.awayKicks} made=${pen.penalties.homeMade}-${pen.penalties.awayMade}`);
    // 5. Cup mode opens.
    const cup = createMatch('cup', game.difficulty, game.homeTeam, TEAMS[2], 5);
    log(`cup: mode=${cup.mode} round=${cup.cup.rounds[cup.cup.round]} duration=${cup.duration}`);
    log('SELFTEST OK');
  } catch (err) {
    log(`SELFTEST FAIL: ${err && err.message}`);
  }
  const pre = document.getElementById('testout');
  if (pre) pre.textContent = out.join('\n');
  window.__testResult = out.join('\n');
  document.title = out.join(' | ');
}

if (shot) {
  runShot(shot);
} else if (selftest) {
  runSelfTest();
  renderer.draw(game, 0.5, 0.016, 0, false);
  window.__shotReady = true;
} else {
  const loop = (() => {
    let last = performance.now();
    let accumulator = 0;
    let prevPhase = null;
    return function frame(now) {
      requestAnimationFrame(frame);
      const frameDt = Math.min(MAX_FRAME, (now - last) / 1000);
      last = now;
      accumulator += frameDt;
      const actions = input.takeActions();
      if (actions & ACTION_PAUSE && game.screen === 'play' && game.match) {
        game.paused = !game.paused;
        announce(game.paused ? 'Paused.' : 'Resumed.');
      }
      if (actions & ACTION_CONFIRM && game.screen === 'title') startMatch();
      const charge = input.charge(frameDt);
      let stepActions = actions;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        if (game.screen === 'play' && game.match && !game.paused) {
          updateMatch(game.match, STEP, input, stepActions);
          stepActions = 0; // one-shot presses fire once, on the first step of the frame
          if (game.match.phase !== prevPhase) {
            prevPhase = game.match.phase;
            if (game.match.phase === 'goal') announce(`Goal! ${game.match.homeScore} - ${game.match.awayScore}.`);
            if (game.match.phase === 'fulltime') announce(`Full time. ${game.match.homeScore} - ${game.match.awayScore}.`);
          }
          drainSfx();
        }
      }
      renderer.draw(game, now / 1000, frameDt, charge, input.isCharging());
    };
  })();
  requestAnimationFrame(loop);
}
