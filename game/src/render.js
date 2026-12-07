// All painting: stands and the reacting crowd, the pitch, players, the ball, the always-on
// scoreboard, menus, goal banners, confetti and the full-time / cup screens.
import { drawPitch, PITCH, VIEW } from './pitch.js';
import { drawBall } from './ball.js';
import { drawPlayer } from './players.js';
import { clockText, matchResultText } from './match.js';
import { TEAMS, DIFFICULTIES } from './players.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function crowdSeed(i) {
  let a = (i * 2654435761) >>> 0;
  a ^= a >>> 15;
  a = Math.imul(a, 2246822519) >>> 0;
  a ^= a >>> 13;
  return a / 4294967296;
}

const CROWD_COLORS = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#f472b6', '#e2e8f0', '#a78bfa', '#fb923c'];

/** The stands: rows of spectators who jump and wave when the crowd is excited. */
function drawStands(ctx, excitement, time) {
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, VIEW.width, PITCH.y);
  ctx.fillRect(0, PITCH.y + PITCH.height, VIEW.width, VIEW.height - PITCH.y - PITCH.height);
  const rows = 3;
  for (let row = 0; row < rows; row += 1) {
    for (let i = 0; i < 64; i += 1) {
      const x = 14 + i * 19.6 + (row % 2) * 9;
      const baseY = 14 + row * 16;
      const jump = excitement > 0.05 ? Math.abs(Math.sin(time * 9 + i * 0.9 + row)) * 9 * excitement : 0;
      const c = CROWD_COLORS[Math.floor(crowdSeed(i * 7 + row * 31) * CROWD_COLORS.length)];
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, baseY - jump, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(x - 4, baseY + 4 - jump, 8, 5);
    }
  }
  for (let row = 0; row < 2; row += 1) {
    for (let i = 0; i < 64; i += 1) {
      const x = 14 + i * 19.6 + (row % 2) * 9;
      const baseY = PITCH.y + PITCH.height + 12 + row * 15;
      const jump = excitement > 0.05 ? Math.abs(Math.sin(time * 9 + i * 0.7 + row * 2)) * 8 * excitement : 0;
      const c = CROWD_COLORS[Math.floor(crowdSeed(i * 13 + row * 47 + 5) * CROWD_COLORS.length)];
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, baseY - jump, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Advertising boards between the stands and the pitch.
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, PITCH.y - 2, VIEW.width, 2);
  ctx.fillRect(0, PITCH.y + PITCH.height, VIEW.width, 2);
}

function drawScoreboard(ctx, match) {
  const cx = VIEW.width / 2;
  const w = 460;
  const h = 44;
  const x = cx - w / 2;
  const y = 6;
  ctx.fillStyle = 'rgba(10,15,26,0.88)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 8);
  ctx.stroke();
  // Team chips.
  drawTeamChip(ctx, x + 12, y + h / 2, match.home.def, 'left');
  drawTeamChip(ctx, x + w - 12, y + h / 2, match.away.def, 'right');
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 26px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${match.homeScore}  –  ${match.awayScore}`, cx, y + h / 2 - 1);
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillStyle = '#facc15';
  ctx.fillText(clockText(match), cx, y + h - 12);
  // Mode + difficulty tag: a dark pill just under the board, readable over the pitch.
  const modeLabel = match.mode === 'penalty' ? 'PENALTY SHOOTOUT' : match.mode === 'cup' ? `GARUDA CUP — ${match.cup.rounds[match.cup.round].toUpperCase()}` : 'FULL MATCH';
  const tag = `${modeLabel}  •  ${match.difficulty.name.toUpperCase()}`;
  ctx.font = `bold 12px ${FONT}`;
  const tagW = ctx.measureText(tag).width + 22;
  ctx.fillStyle = 'rgba(10,15,26,0.85)';
  roundRect(ctx, cx - tagW / 2, y + h + 4, tagW, 20, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tag, cx, y + h + 14);
}

function drawTeamChip(ctx, x, y, def, align) {
  ctx.fillStyle = def.shirt;
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = align === 'left' ? 'left' : 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(def.short, x + (align === 'left' ? 18 : -18), y);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPowerups(ctx, match, time) {
  for (const pu of match.powerups) {
    const bob = Math.sin(time * 4 + pu.x) * 3;
    const color = pu.type === 'energy' ? '#4ade80' : '#facc15';
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(pu.x, pu.y + 12, 12, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pu.x, pu.y + bob, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pu.type === 'energy' ? '⚡' : '★', pu.x, pu.y + bob + 0.5);
  }
}

function drawChargeBar(ctx, match, charge, charging) {
  if (!charging && charge <= 0.02) return;
  const controlled = match.controlled;
  if (!controlled) return;
  const w = 90;
  const x = controlled.x - w / 2;
  const y = controlled.y - 52;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x - 2, y - 2, w + 4, 12, 5);
  ctx.fill();
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, '#4ade80');
  grad.addColorStop(0.6, '#facc15');
  grad.addColorStop(1, '#ef4444');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w * charge, 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 10px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(charge > 0.66 ? 'POWER SHOT!' : 'SHOOT', controlled.x, y - 6);
}

function drawEventFeed(ctx, match) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let y = PITCH.y + PITCH.height - 8;
  for (let i = match.events.length - 1; i >= 0; i -= 1) {
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    const w = ctx.measureText(match.events[i]).width + 14;
    roundRect(ctx, 30, y - 22, w, 18, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(match.events[i], 37, y - 13);
    y -= 22;
  }
}

function drawHint(ctx, match) {
  ctx.font = `12px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  const text = match.mode === 'penalty'
    ? 'Aim with mouse — click to shoot • Move keeper with mouse'
    : 'WASD / Arrows move • Shift sprint • X / Right-click pass • Hold Click / Space = charge shot • P pause';
  ctx.fillText(text, VIEW.width - 16, VIEW.height - 12);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const confetti = [];
  const buttons = [];

  function resize() {
    const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    canvas.width = Math.round(VIEW.width * scale * (window.devicePixelRatio || 1));
    canvas.height = Math.round(VIEW.height * scale * (window.devicePixelRatio || 1));
    canvas.style.width = `${Math.round(VIEW.width * scale)}px`;
    canvas.style.height = `${Math.round(VIEW.height * scale)}px`;
  }
  window.addEventListener('resize', resize);
  resize();

  function spawnConfetti() {
    for (let i = 0; i < 160; i += 1) {
      confetti.push({
        x: 200 + Math.random() * 880,
        y: -20 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 90,
        vy: 120 + Math.random() * 160,
        size: 4 + Math.random() * 7,
        color: CROWD_COLORS[Math.floor(Math.random() * CROWD_COLORS.length)],
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 8,
      });
    }
  }

  function drawConfetti(dt) {
    for (let i = confetti.length - 1; i >= 0; i -= 1) {
      const c = confetti[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      if (c.y > VIEW.height + 20) confetti.splice(i, 1);
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
      ctx.restore();
    }
  }

  function button(x, y, w, h, label, sub, active, id) {
    buttons.push({ id, x, y, w, h });
    ctx.fillStyle = active ? '#facc15' : 'rgba(15,23,42,0.85)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = active ? '#ffffff' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = active ? 3 : 1.5;
    roundRect(ctx, x, y, w, h, 10);
    ctx.stroke();
    ctx.fillStyle = active ? '#0f172a' : '#ffffff';
    ctx.font = `bold ${sub ? 17 : 20}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 - (sub ? 8 : 0));
    if (sub) {
      ctx.fillStyle = active ? '#334155' : 'rgba(255,255,255,0.7)';
      ctx.font = `12px ${FONT}`;
      ctx.fillText(sub, x + w / 2, y + h / 2 + 14);
    }
  }

  function drawTitle(game, time) {
    // Backdrop: a dimmed pitch with two teams lined up.
    drawPitch(ctx);
    drawStands(ctx, 0.25, time);
    ctx.fillStyle = 'rgba(6,12,24,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Badge.
    ctx.fillStyle = '#d92626';
    ctx.beginPath();
    ctx.arc(640, 118, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText('⚽', 640, 120);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText('GARUDA CUP', 640, 208);
    ctx.fillStyle = '#facc15';
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('NUSANTARA DERBY  •  5 v 5  •  FULL MATCH — PENALTIES — TOURNAMENT', 640, 248);

    // Mode buttons.
    const modes = [
      { id: 'mode-match', label: 'FULL MATCH', sub: 'vs AI • 90 menit' },
      { id: 'mode-penalty', label: 'PENALTY SHOOTOUT', sub: '5 tendangan' },
      { id: 'mode-cup', label: 'GARUDA CUP', sub: 'QF → SF → Final' },
    ];
    modes.forEach((m, i) => {
      button(220 + i * 300, 292, 270, 62, m.label, m.sub, game.mode === m.id.slice(5), m.id);
    });

    // Team select.
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('PILIH TIMMU', 640, 392);
    TEAMS.forEach((t, i) => {
      const x = 120 + i * 270;
      button(x, 408, 250, 64, t.name, `${t.short} • ${t.rating} • ${t.desc}`, game.homeTeam.id === t.id, `team-${t.id}`);
      ctx.fillStyle = t.shirt;
      ctx.beginPath();
      ctx.arc(x + 22, 440, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    });

    // Difficulty.
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('KESULITAN', 640, 500);
    DIFFICULTIES.forEach((d, i) => {
      button(340 + i * 200, 516, 180, 52, d.name, d.label, game.difficulty.id === d.id, `diff-${d.id}`);
    });

    button(490, 596, 300, 58, '▶  KICK OFF', game.mode === 'cup' ? 'Mulai Garuda Cup' : game.mode === 'penalty' ? 'Mulai adu penalti' : 'Mulai pertandingan', true, 'play');
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = `13px ${FONT}`;
    ctx.fillText('WASD / panah gerak • Shift sprint • X operan • Tahan klik / Spasi = tembakan', 640, 676);
  }

  function drawPlay(game, time, dt, charge, charging) {
    const match = game.match;
    drawStands(ctx, match.celebration, time);
    drawPitch(ctx);
    drawPowerups(ctx, match, time);
    // Players: keepers first, then outfielders, ball on top.
    for (const team of [match.home, match.away]) {
      for (const p of team.players) {
        if (p.role === 'GK') drawPlayer(ctx, p, false, time);
      }
    }
    for (const team of [match.home, match.away]) {
      for (const p of team.players) {
        if (p.role !== 'GK') drawPlayer(ctx, p, match.mode !== 'penalty' && p === match.controlled, time);
      }
    }
    drawBall(ctx, match.ball);
    drawChargeBar(ctx, match, charge, charging);
    drawScoreboard(ctx, match);
    drawEventFeed(ctx, match);
    drawHint(ctx, match);
    if (match.superShot) {
      ctx.fillStyle = '#facc15';
      ctx.font = `bold 15px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('★ SUPER SHOT READY', 30, 30);
    }
    drawConfetti(dt);
    // Goal banner.
    if (match.banner) {
      const pop = match.bannerTime < 0.25 ? match.bannerTime / 0.25 : 1;
      const scale = 0.7 + 0.3 * pop;
      ctx.save();
      ctx.translate(640, 300);
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, -260, -52, 520, 104, 16);
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      roundRect(ctx, -260, -52, 520, 104, 16);
      ctx.stroke();
      ctx.fillStyle = match.banner === 'GOAL!' ? '#facc15' : '#ffffff';
      ctx.font = `bold 58px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(match.banner, 0, -6);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 18px ${FONT}`;
      ctx.fillText(`${match.home.def.short} ${match.homeScore} – ${match.awayScore} ${match.away.def.short}`, 0, 32);
      ctx.restore();
    }
    // Penalty shootout tally.
    if (match.mode === 'penalty' && match.penalties) {
      const pen = match.penalties;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      roundRect(ctx, 490, 640, 300, 40, 10);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 16px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${match.home.def.short}  ${'●'.repeat(pen.homeMade)}${'○'.repeat(Math.max(0, pen.homeKicks - pen.homeMade))}   ${pen.homeMade} – ${pen.awayMade}   ${'○'.repeat(Math.max(0, pen.awayKicks - pen.awayMade))}${'●'.repeat(pen.awayMade)}  ${match.away.def.short}`, 640, 660);
      if (pen.stage === 'aim') {
        ctx.fillStyle = pen.turn === 'home' ? '#facc15' : '#93c5fd';
        ctx.font = `bold 18px ${FONT}`;
        ctx.fillText(pen.turn === 'home' ? 'YOUR KICK — aim & click to shoot!' : 'THEIR KICK — move your keeper with the mouse!', 640, 610);
      }
    }
    // Phase overlays.
    if (match.phase === 'fulltime' || match.phase === 'over' || match.phase === 'cupadvance' || match.phase === 'cupwon' || match.phase === 'cupout') {
      drawResult(game, time);
    }
  }

  function drawResult(game, time) {
    const match = game.match;
    ctx.fillStyle = 'rgba(6,12,24,0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (match.phase === 'cupwon') {
      ctx.font = 'bold 72px Georgia, serif';
      ctx.fillStyle = '#facc15';
      ctx.fillText('🏆', 640, 150);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 54px ${FONT}`;
      ctx.fillText('GARUDA CUP CHAMPIONS!', 640, 240);
      ctx.fillStyle = '#facc15';
      ctx.font = `bold 22px ${FONT}`;
      ctx.fillText(`${match.home.def.name} menjuarai Garuda Cup — QF, SF & Final dimenangkan!`, 640, 292);
    } else if (match.phase === 'cupadvance') {
      ctx.fillStyle = '#4ade80';
      ctx.font = `bold 50px ${FONT}`;
      ctx.fillText('MENANG! LANJUT KE ' + match.cup.rounds[match.cup.round].toUpperCase(), 640, 220);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 22px ${FONT}`;
      ctx.fillText(`Skor ${match.homeScore} – ${match.awayScore} vs ${match.away.def.name}`, 640, 272);
      ctx.fillText(`Lawan berikutnya: ${match.cup.opponents[match.cup.round] === 'samudra' ? 'Samudra United' : 'Komodo Biru'}`, 640, 306);
    } else if (match.phase === 'cupout') {
      ctx.fillStyle = '#f87171';
      ctx.font = `bold 50px ${FONT}`;
      ctx.fillText('TERHENTI DI ' + match.cup.rounds[match.cup.round].toUpperCase(), 640, 220);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 22px ${FONT}`;
      ctx.fillText(`Kalah ${match.homeScore} – ${match.awayScore} dari ${match.away.def.name}`, 640, 272);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 54px ${FONT}`;
      ctx.fillText('FULL TIME', 640, 190);
      ctx.fillStyle = '#facc15';
      ctx.font = `bold 30px ${FONT}`;
      ctx.fillText(matchResultText(match), 640, 248);
    }
    // Score line (except the cup-won screen, which shows the trophy).
    if (match.phase !== 'cupwon') {
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 44px ${FONT}`;
      ctx.fillText(`${match.home.def.name}  ${match.homeScore} – ${match.awayScore}  ${match.away.def.name}`, 640, 350);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = `16px ${FONT}`;
      ctx.fillText(`${match.mode === 'penalty' ? 'Penalty shootout' : 'Full match'}  •  ${match.difficulty.name}`, 640, 396);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = `16px ${FONT}`;
      ctx.fillText(`Final: ${match.home.def.name} ${match.homeScore} – ${match.awayScore} ${match.away.def.name}  •  ${match.difficulty.name}`, 640, 330);
    }
    button(400, 460, 200, 56, '↻  MAIN LAGI', null, false, 'again');
    button(680, 460, 200, 56, 'MENU', null, false, 'menu');
    if (match.phase === 'cupadvance') {
      button(490, 540, 300, 56, '▶  LANJUT BABAK BERIKUTNYA', null, true, 'next-round');
    }
  }

  return {
    draw(game, time, dt, charge, charging) {
      buttons.length = 0;
      const scale = (window.devicePixelRatio || 1) * Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      if (game.screen === 'title') drawTitle(game, time);
      else drawPlay(game, time, dt, charge, charging);
    },
    celebrate() {
      spawnConfetti();
    },
    buttons() {
      return buttons;
    },
    resize,
  };
}
