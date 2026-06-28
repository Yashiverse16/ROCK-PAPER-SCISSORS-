/**
 * YASHI RPS — Premium Rock Paper Scissors
 * app.js — Full game engine
 *
 * Features:
 *  - Smart AI with pattern-prediction (Markov-chain inspired)
 *  - Web Audio API sound synthesis (no external files)
 *  - Canvas particle explosion system
 *  - LocalStorage persistence
 *  - Responsive modal system
 */

'use strict';

/* ============================================================
   0. CONSTANTS
   ============================================================ */
const CHOICES = ['rock', 'paper', 'scissors'];
const BEATS   = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
const EMOJIS  = { rock: '🪨', paper: '📄', scissors: '✂️', '?': '❓' };
const BEATS_MSG = {
  rock:     'Rock crushes Scissors',
  paper:    'Paper covers Rock',
  scissors: 'Scissors cuts Paper'
};

/* ============================================================
   1. STATE
   ============================================================ */
let state = {
  playerScore:   0,
  aiScore:       0,
  round:         1,
  playerStreak:  0,
  aiStreak:      0,
  bestOf:        5,          // 0 = infinite
  difficulty:    'normal',   // easy | normal | hard
  soundOn:       true,
  particlesOn:   true,
  locked:        false,      // prevents clicks during animation
  history:       [],         // [{round, player, ai, result}]
  playerMoveHistory: [],     // for AI pattern analysis
  allTimeWins:   0,
  allTimeLosses: 0,
  allTimeDraws:  0,
  bestStreak:    0,
};

/* ============================================================
   2. DOM REFS
   ============================================================ */
const $ = id => document.getElementById(id);

const DOM = {
  scorePlayer:    $('score-player'),
  scoreAi:        $('score-ai'),
  streakPlayer:   $('streak-player'),
  streakAi:       $('streak-ai'),
  matchLabel:     $('match-label'),
  roundCount:     $('round-count'),

  playerEmoji:    $('player-emoji'),
  aiEmoji:        $('ai-emoji'),
  resultText:     $('result-text'),
  arenaResult:    $('arena-result'),
  arenaPlayerChoice: $('arena-player-choice'),
  arenaAiChoice:  $('arena-ai-choice'),

  historyLog:     $('history-log'),

  // Settings inputs
  toggleSound:    $('toggle-sound'),
  toggleParticles:$('toggle-particles'),

  // Stats
  statWins:       $('stat-wins'),
  statLosses:     $('stat-losses'),
  statDraws:      $('stat-draws'),
  statBestStreak: $('stat-best-streak'),

  // Match over
  matchResultIcon: $('match-result-icon'),
  matchOverTitle:  $('match-over-title'),
  matchOverSub:    $('match-over-sub'),
  mosPlayer:       $('mos-player'),
  mosAi:           $('mos-ai'),

  canvas: $('particle-canvas'),
};

/* ============================================================
   3. WEB AUDIO API — Sound Synthesis
   ============================================================ */
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

/**
 * Plays a synthesized tone.
 * @param {object} opts — frequency, type, duration, gain, glide
 */
function playTone({ frequency = 440, type = 'sine', duration = 0.25, gain = 0.35, glide = null } = {}) {
  if (!state.soundOn) return;
  try {
    const ctx  = getAudioContext();
    const osc  = ctx.createOscillator();
    const env  = ctx.createGain();

    osc.connect(env);
    env.connect(ctx.destination);

    osc.type = type;
    osc.frequency.setValueAtTime(frequency, ctx.currentTime);
    if (glide) osc.frequency.exponentialRampToValueAtTime(glide, ctx.currentTime + duration);

    env.gain.setValueAtTime(0, ctx.currentTime);
    env.gain.linearRampToValueAtTime(gain, ctx.currentTime + 0.015);
    env.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration + 0.05);
  } catch (e) {
    // Silence errors if audio context unavailable
  }
}

const SFX = {
  hover() {
    playTone({ frequency: 880, type: 'sine', duration: 0.08, gain: 0.08 });
  },
  select() {
    playTone({ frequency: 440, type: 'triangle', duration: 0.12, gain: 0.25 });
    setTimeout(() => playTone({ frequency: 660, type: 'triangle', duration: 0.1, gain: 0.2 }), 80);
  },
  win() {
    playTone({ frequency: 523, type: 'sine', duration: 0.15, gain: 0.35, glide: 1047 });
    setTimeout(() => playTone({ frequency: 659, type: 'sine', duration: 0.15, gain: 0.3,  glide: 1319 }), 120);
    setTimeout(() => playTone({ frequency: 784, type: 'sine', duration: 0.25, gain: 0.4,  glide: 1568 }), 240);
  },
  lose() {
    playTone({ frequency: 350, type: 'sawtooth', duration: 0.2,  gain: 0.25, glide: 220 });
    setTimeout(() => playTone({ frequency: 280, type: 'sawtooth', duration: 0.25, gain: 0.25, glide: 175 }), 160);
  },
  draw() {
    playTone({ frequency: 440, type: 'triangle', duration: 0.2, gain: 0.2 });
    setTimeout(() => playTone({ frequency: 440, type: 'triangle', duration: 0.2, gain: 0.15 }), 200);
  },
  matchWin() {
    [0, 120, 240, 380, 520].forEach((t, i) => {
      const freqs = [523, 659, 784, 1047, 1319];
      setTimeout(() => playTone({ frequency: freqs[i], type: 'sine', duration: 0.3, gain: 0.4 }), t);
    });
  },
  matchLose() {
    [0, 200, 400].forEach((t, i) => {
      const freqs = [350, 280, 220];
      setTimeout(() => playTone({ frequency: freqs[i], type: 'sawtooth', duration: 0.35, gain: 0.3 }), t);
    });
  },
};

/* ============================================================
   4. PARTICLE ENGINE
   ============================================================ */
const canvas = DOM.canvas;
const ctx2d  = canvas.getContext('2d');
let particles = [];
let animFrameId = null;

function resizeCanvas() {
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
}

function launchParticles(x, y, color, count = 60) {
  if (!state.particlesOn) return;
  for (let i = 0; i < count; i++) {
    const angle  = Math.random() * Math.PI * 2;
    const speed  = 2 + Math.random() * 6;
    const size   = 3 + Math.random() * 5;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - Math.random() * 3,
      size,
      color,
      alpha: 1,
      decay: 0.012 + Math.random() * 0.02,
      gravity: 0.12,
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 0.2,
    });
  }
  if (!animFrameId) renderParticles();
}

function renderParticles() {
  ctx2d.clearRect(0, 0, canvas.width, canvas.height);

  particles = particles.filter(p => p.alpha > 0.01);

  for (const p of particles) {
    p.x  += p.vx;
    p.y  += p.vy;
    p.vy += p.gravity;
    p.vx *= 0.99;
    p.alpha -= p.decay;
    p.rotation += p.rotationSpeed;

    ctx2d.save();
    ctx2d.globalAlpha = Math.max(0, p.alpha);
    ctx2d.translate(p.x, p.y);
    ctx2d.rotate(p.rotation);

    // Alternate between circles and squares for variety
    if (Math.random() > 0.5) {
      ctx2d.beginPath();
      ctx2d.arc(0, 0, p.size / 2, 0, Math.PI * 2);
      ctx2d.fillStyle = p.color;
      ctx2d.fill();
    } else {
      ctx2d.fillStyle = p.color;
      ctx2d.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    }

    ctx2d.restore();
  }

  if (particles.length > 0) {
    animFrameId = requestAnimationFrame(renderParticles);
  } else {
    animFrameId = null;
    ctx2d.clearRect(0, 0, canvas.width, canvas.height);
  }
}

function getChoiceColor(choice) {
  const map = {
    rock:     '#fb923c',
    paper:    '#38bdf8',
    scissors: '#a855f7',
    win:      '#39ff14',
    lose:     '#ff2d78',
    draw:     '#ffb703',
  };
  return map[choice] || '#00f5ff';
}

/* Get arena element center for particle origin */
function getArenaCenter(side) {
  const el = side === 'player' ? DOM.arenaPlayerChoice : DOM.arenaAiChoice;
  const rect = el.getBoundingClientRect();
  return {
    x: rect.left + rect.width  / 2,
    y: rect.top  + rect.height / 2,
  };
}

/* ============================================================
   5. AI LOGIC
   ============================================================ */

/**
 * Returns a weighted random index based on weights array.
 */
function weightedRandom(weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  let rand = Math.random() * total;
  for (let i = 0; i < weights.length; i++) {
    rand -= weights[i];
    if (rand <= 0) return i;
  }
  return weights.length - 1;
}

/**
 * Analyzes player's last N moves and predicts their next move.
 * Returns the AI's counter-choice.
 */
function getAiChoice() {
  const diff = state.difficulty;

  // Easy: pure random
  if (diff === 'easy') {
    return CHOICES[Math.floor(Math.random() * 3)];
  }

  // Normal: 70% random, 30% prediction
  // Hard: 30% random, 70% prediction
  const predictWeight = diff === 'hard' ? 0.7 : 0.3;

  const hist = state.playerMoveHistory;
  if (hist.length < 3) {
    return CHOICES[Math.floor(Math.random() * 3)];
  }

  // Build transition frequency map from last 10 moves
  const window = hist.slice(-10);
  const freq   = { rock: 0, paper: 0, scissors: 0 };

  // Count frequencies (recent moves weighted heavier)
  for (let i = 0; i < window.length; i++) {
    const weight = (i + 1) / window.length; // more recent = higher weight
    freq[window[i]] += weight;
  }

  // Also check last-move pattern
  const lastMove = hist[hist.length - 1];
  if (lastMove) freq[lastMove] += 1.5; // bias toward repeating

  // Build weights for each AI choice (we want to beat player's predicted choice)
  const weights = CHOICES.map(aiChoice => {
    // Score this AI choice: how well does it beat the predicted player choice?
    let score = 0;
    for (const [playerMove, playerFreq] of Object.entries(freq)) {
      if (BEATS[aiChoice] === playerMove) score += playerFreq; // we beat them
    }
    return score;
  });

  // Blend random vs predictive
  if (Math.random() > predictWeight) {
    return CHOICES[Math.floor(Math.random() * 3)];
  }

  const idx = weightedRandom(weights.map(w => Math.max(0.1, w)));
  return CHOICES[idx];
}

/* ============================================================
   6. GAME LOGIC
   ============================================================ */
function determineResult(player, ai) {
  if (player === ai) return 'draw';
  return BEATS[player] === ai ? 'win' : 'lose';
}

function getWinTarget() {
  return state.bestOf === 0 ? Infinity : Math.ceil(state.bestOf / 2);
}

function isMatchOver() {
  if (state.bestOf === 0) return false;
  const target = getWinTarget();
  return state.playerScore >= target || state.aiScore >= target;
}

async function playRound(playerChoice) {
  if (state.locked) return;
  state.locked = true;

  SFX.select();

  // Highlight selected card
  document.querySelectorAll('.choice-card').forEach(c => c.classList.remove('selected'));
  const selectedCard = document.getElementById('card-' + playerChoice);
  if (selectedCard) selectedCard.classList.add('selected');

  // Disable cards
  setCardsDisabled(true);

  // Reset arena
  DOM.arenaPlayerChoice.className = 'arena-choice';
  DOM.arenaAiChoice.className     = 'arena-choice';
  DOM.arenaResult.className       = 'arena-result';
  DOM.playerEmoji.textContent     = EMOJIS[playerChoice];
  DOM.aiEmoji.textContent         = '🤔';
  DOM.resultText.textContent      = 'Thinking...';

  // AI "thinking" delay
  await sleep(500);

  const aiChoice = getAiChoice();
  DOM.aiEmoji.textContent = EMOJIS[aiChoice];

  // Short dramatic pause
  await sleep(300);

  const result = determineResult(playerChoice, aiChoice);

  // Update scores
  if (result === 'win') {
    state.playerScore++;
    state.playerStreak++;
    state.aiStreak = 0;
    state.allTimeWins++;
    if (state.playerStreak > state.bestStreak) state.bestStreak = state.playerStreak;
  } else if (result === 'lose') {
    state.aiScore++;
    state.aiStreak++;
    state.playerStreak = 0;
    state.allTimeLosses++;
  } else {
    state.playerStreak = 0;
    state.aiStreak     = 0;
    state.allTimeDraws++;
  }

  // Track player history for AI
  state.playerMoveHistory.push(playerChoice);
  if (state.playerMoveHistory.length > 20) state.playerMoveHistory.shift();

  // Record in round history
  state.history.push({
    round:  state.round,
    player: playerChoice,
    ai:     aiChoice,
    result,
  });
  state.round++;

  // Update UI
  updateScoreboard(result);
  updateArena(result, playerChoice, aiChoice);
  appendHistory(state.history[state.history.length - 1]);
  persistState();

  // Particles
  if (result === 'win') {
    const p = getArenaCenter('player');
    launchParticles(p.x, p.y, getChoiceColor('win'), 70);
  } else if (result === 'lose') {
    const p = getArenaCenter('ai');
    launchParticles(p.x, p.y, getChoiceColor('lose'), 50);
  } else {
    const p1 = getArenaCenter('player');
    const p2 = getArenaCenter('ai');
    launchParticles(p1.x, p1.y, getChoiceColor('draw'), 30);
    launchParticles(p2.x, p2.y, getChoiceColor('draw'), 30);
  }

  // Sound
  if (result === 'win')       SFX.win();
  else if (result === 'lose') SFX.lose();
  else                        SFX.draw();

  // Check match end
  await sleep(700);

  if (isMatchOver()) {
    await sleep(500);
    showMatchOver();
  } else {
    state.locked = false;
    setCardsDisabled(false);
  }
}

/* ============================================================
   7. UI UPDATE FUNCTIONS
   ============================================================ */
function updateScoreboard(result) {
  // Score numbers with pop animation
  DOM.scorePlayer.textContent = state.playerScore;
  DOM.scoreAi.textContent     = state.aiScore;

  if (result === 'win') {
    DOM.scorePlayer.classList.remove('pop');
    void DOM.scorePlayer.offsetWidth;
    DOM.scorePlayer.classList.add('pop');
  } else if (result === 'lose') {
    DOM.scoreAi.classList.remove('pop');
    void DOM.scoreAi.offsetWidth;
    DOM.scoreAi.classList.add('pop');
  }

  DOM.streakPlayer.textContent = `🔥 ${state.playerStreak} streak`;
  DOM.streakAi.textContent     = `🔥 ${state.aiStreak} streak`;

  DOM.roundCount.textContent = `Round ${state.round}`;
}

function updateArena(result, playerChoice, aiChoice) {
  const playerClass = result === 'win' ? 'win' : result === 'lose' ? 'lose' : 'draw';
  const aiClass     = result === 'lose' ? 'win' : result === 'win' ? 'lose' : 'draw';

  DOM.arenaPlayerChoice.className = `arena-choice ${playerClass}`;
  DOM.arenaAiChoice.className     = `arena-choice ${aiClass}`;
  DOM.arenaResult.className       = `arena-result ${playerClass}`;

  if (result === 'win') {
    DOM.resultText.textContent = `✅ You Win! ${BEATS_MSG[playerChoice]}`;
  } else if (result === 'lose') {
    DOM.resultText.textContent = `❌ You Lose! ${BEATS_MSG[aiChoice]}`;
  } else {
    DOM.resultText.textContent = `🤝 Draw! Both chose ${playerChoice}`;
  }
}

function appendHistory(entry) {
  const log = DOM.historyLog;

  // Remove empty placeholder
  const empty = log.querySelector('.history-empty');
  if (empty) empty.remove();

  const item = document.createElement('div');
  item.className = `history-item ${entry.result}`;
  item.setAttribute('role', 'listitem');
  item.innerHTML = `
    <span class="history-round">R${entry.round}</span>
    <span class="history-choice">${EMOJIS[entry.player]} ${entry.player}</span>
    <span class="history-sep">vs</span>
    <span class="history-choice">${EMOJIS[entry.ai]} ${entry.ai}</span>
    <span class="history-badge">${entry.result.toUpperCase()}</span>
  `;
  log.prepend(item);
}

function setCardsDisabled(disabled) {
  document.querySelectorAll('.choice-card').forEach(c => {
    c.disabled = disabled;
  });
}

function showMatchOver() {
  const playerWon = state.playerScore > state.aiScore;
  const isDraw    = state.playerScore === state.aiScore;

  DOM.matchResultIcon.textContent   = playerWon ? '🏆' : isDraw ? '🤝' : '💀';
  DOM.matchOverTitle.textContent    = playerWon ? 'Victory!' : isDraw ? 'It\'s a Tie!' : 'Defeat!';
  DOM.matchOverSub.textContent      = playerWon
    ? 'Outstanding! You outsmarted the AI.'
    : isDraw
    ? 'An evenly-matched battle. Well played!'
    : 'The AI got you this time. Try again!';

  DOM.mosPlayer.textContent = state.playerScore;
  DOM.mosAi.textContent     = state.aiScore;

  if (playerWon)      SFX.matchWin();
  else if (!isDraw)   SFX.matchLose();

  // Celebration particles for match win
  if (playerWon && state.particlesOn) {
    const cx = window.innerWidth  / 2;
    const cy = window.innerHeight / 2;
    setTimeout(() => launchParticles(cx - 80, cy - 80, '#00f5ff', 80), 50);
    setTimeout(() => launchParticles(cx + 80, cy - 80, '#39ff14', 80), 150);
    setTimeout(() => launchParticles(cx,      cy - 120, '#ffb703', 80), 250);
  }

  openModal('modal-match-over');
}

/* ============================================================
   8. MODAL SYSTEM
   ============================================================ */
function openModal(id) {
  const overlay = document.getElementById(id);
  if (overlay) {
    overlay.classList.remove('hidden');
    overlay.setAttribute('aria-hidden', 'false');
    // Focus first focusable element
    const firstFocusable = overlay.querySelector('button, input, [tabindex]:not([tabindex="-1"])');
    if (firstFocusable) setTimeout(() => firstFocusable.focus(), 50);
  }
}

function closeModal(id) {
  const overlay = document.getElementById(id);
  if (overlay) {
    overlay.classList.add('hidden');
    overlay.setAttribute('aria-hidden', 'true');
  }
}

/* ============================================================
   9. SETTINGS
   ============================================================ */
function loadSettings() {
  const saved = JSON.parse(localStorage.getItem('yashiRPSSettings') || '{}');

  state.bestOf       = saved.bestOf      !== undefined ? saved.bestOf      : 5;
  state.difficulty   = saved.difficulty  || 'normal';
  state.soundOn      = saved.soundOn     !== undefined ? saved.soundOn     : true;
  state.particlesOn  = saved.particlesOn !== undefined ? saved.particlesOn : true;

  // Reflect in UI
  const matchRadio = document.querySelector(`input[name="match"][value="${state.bestOf}"]`);
  if (matchRadio) matchRadio.checked = true;

  const diffRadio = document.querySelector(`input[name="difficulty"][value="${state.difficulty}"]`);
  if (diffRadio) diffRadio.checked = true;

  DOM.toggleSound.checked     = state.soundOn;
  DOM.toggleParticles.checked = state.particlesOn;

  updateMatchLabel();
}

function saveSettings() {
  const matchVal = document.querySelector('input[name="match"]:checked')?.value;
  const diffVal  = document.querySelector('input[name="difficulty"]:checked')?.value;

  state.bestOf      = matchVal !== undefined ? parseInt(matchVal, 10) : 5;
  state.difficulty  = diffVal || 'normal';
  state.soundOn     = DOM.toggleSound.checked;
  state.particlesOn = DOM.toggleParticles.checked;

  localStorage.setItem('yashiRPSSettings', JSON.stringify({
    bestOf:      state.bestOf,
    difficulty:  state.difficulty,
    soundOn:     state.soundOn,
    particlesOn: state.particlesOn,
  }));

  updateMatchLabel();
  resetGame();
  closeModal('modal-settings');
}

function updateMatchLabel() {
  if (state.bestOf === 0) {
    DOM.matchLabel.textContent = '∞ Infinite';
  } else {
    DOM.matchLabel.textContent = `Best of ${state.bestOf}`;
  }
}

/* ============================================================
   10. PERSISTENCE
   ============================================================ */
function persistState() {
  const data = {
    allTimeWins:   state.allTimeWins,
    allTimeLosses: state.allTimeLosses,
    allTimeDraws:  state.allTimeDraws,
    bestStreak:    state.bestStreak,
  };
  localStorage.setItem('yashiRPSStats', JSON.stringify(data));
}

function loadAllTimeStats() {
  const saved = JSON.parse(localStorage.getItem('yashiRPSStats') || '{}');
  state.allTimeWins   = saved.allTimeWins   || 0;
  state.allTimeLosses = saved.allTimeLosses || 0;
  state.allTimeDraws  = saved.allTimeDraws  || 0;
  state.bestStreak    = saved.bestStreak    || 0;
}

function updateStatsDisplay() {
  DOM.statWins.textContent       = state.allTimeWins;
  DOM.statLosses.textContent     = state.allTimeLosses;
  DOM.statDraws.textContent      = state.allTimeDraws;
  DOM.statBestStreak.textContent = state.bestStreak;
}

function clearStats() {
  state.allTimeWins   = 0;
  state.allTimeLosses = 0;
  state.allTimeDraws  = 0;
  state.bestStreak    = 0;
  localStorage.removeItem('yashiRPSStats');
  updateStatsDisplay();
}

/* ============================================================
   11. RESET
   ============================================================ */
function resetGame() {
  state.playerScore       = 0;
  state.aiScore           = 0;
  state.round             = 1;
  state.playerStreak      = 0;
  state.aiStreak          = 0;
  state.locked            = false;
  state.history           = [];
  state.playerMoveHistory = [];

  // Reset DOM
  DOM.scorePlayer.textContent = '0';
  DOM.scoreAi.textContent     = '0';
  DOM.streakPlayer.textContent = '🔥 0 streak';
  DOM.streakAi.textContent     = '🔥 0 streak';
  DOM.roundCount.textContent   = 'Round 1';
  DOM.playerEmoji.textContent  = '❓';
  DOM.aiEmoji.textContent      = '❓';
  DOM.resultText.textContent   = 'Make your move!';
  DOM.arenaResult.className    = 'arena-result';
  DOM.arenaPlayerChoice.className = 'arena-choice idle';
  DOM.arenaAiChoice.className  = 'arena-choice idle';

  DOM.historyLog.innerHTML = `<p class="history-empty">No rounds played yet</p>`;

  document.querySelectorAll('.choice-card').forEach(c => {
    c.classList.remove('selected');
    c.disabled = false;
  });

  closeModal('modal-match-over');
}

/* ============================================================
   12. UTILITY
   ============================================================ */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/* ============================================================
   13. EVENT LISTENERS
   ============================================================ */
function initEventListeners() {
  // Choice cards
  document.querySelectorAll('.choice-card').forEach(card => {
    card.addEventListener('click', () => {
      const choice = card.dataset.choice;
      if (choice && !state.locked) {
        playRound(choice);
      }
    });

    card.addEventListener('mouseenter', () => SFX.hover());
  });

  // Nav buttons
  $('btn-rules').addEventListener('click', () => openModal('modal-rules'));
  $('btn-settings').addEventListener('click', () => {
    updateStatsDisplay();
    openModal('modal-settings');
  });

  // Close modals
  $('close-rules').addEventListener('click', () => closeModal('modal-rules'));
  $('close-settings').addEventListener('click', () => closeModal('modal-settings'));

  // Settings apply
  $('btn-apply-settings').addEventListener('click', saveSettings);

  // Clear stats
  $('btn-clear-stats').addEventListener('click', () => {
    clearStats();
    updateStatsDisplay();
  });

  // Reset game button
  $('btn-reset').addEventListener('click', () => {
    resetGame();
  });

  // Play again
  $('btn-play-again').addEventListener('click', () => {
    resetGame();
  });

  // Close modals on overlay click
  ['modal-rules', 'modal-settings', 'modal-match-over'].forEach(id => {
    const overlay = $(id);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        // Don't close match-over on overlay click
        if (id !== 'modal-match-over') closeModal(id);
      }
    });
  });

  // ESC key closes modals
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal('modal-rules');
      closeModal('modal-settings');
    }
  });

  // Keyboard shortcuts for choices: R, P, S
  document.addEventListener('keydown', (e) => {
    if (state.locked) return;
    if (document.querySelector('.modal-overlay:not(.hidden)')) return;
    const map = { r: 'rock', p: 'paper', s: 'scissors' };
    const choice = map[e.key.toLowerCase()];
    if (choice) playRound(choice);
  });

  // Canvas resize
  window.addEventListener('resize', resizeCanvas);
}

/* ============================================================
   14. INIT
   ============================================================ */
function init() {
  resizeCanvas();
  loadAllTimeStats();
  loadSettings();
  updateMatchLabel();

  // Show empty history placeholder
  DOM.historyLog.innerHTML = `<p class="history-empty">No rounds played yet</p>`;

  initEventListeners();

  console.log(
    '%c⚡ YASHI RPS loaded! %cPress R/P/S to play with keyboard.',
    'color:#00f5ff;font-weight:bold;font-size:14px;',
    'color:#94a3b8;font-size:12px;'
  );
}

document.addEventListener('DOMContentLoaded', init);
