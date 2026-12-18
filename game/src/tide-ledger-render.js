// LANTERN LEDGER renderer: draws the whole duel from engine state — both
// hands face-up, the tide wheel, hull bars, lantern pips and the trick
// ledger — so a single screenshot tells the entire story of the match.
'use strict';

const E = window.LanternLedgerEngine;
const A = window.LanternLedgerAudio;
const $ = (id) => document.getElementById(id);

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261218);
let state = E.newMatch(seed);
let selectedCardId = null;
let resolveTimer = null;
let instantMode = params.get('instant') === '1';
let freezeResolve = false; // screenshot staging holds the winning frame

function fitStageToWindow() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 800);
  $('stage').style.transform = 'scale(' + scale + ')';
}
addEventListener('resize', fitStageToWindow);

function cardGradient(card) {
  const suit = E.suitById(card.suit);
  return 'linear-gradient(160deg, #fffdf4 0%, ' + suit.color + ' 58%, ' + suit.dark + ' 135%)';
}

function powerBadgeText(owner, card) {
  const parts = [];
  if (card.suit === state.tideSuit) parts.push('TIDE +' + E.TIDE_BONUS);
  const surgeSuit = owner === 'player' ? state.playerSurgeSuit : state.captainSurgeSuit;
  if (card.suit === surgeSuit) parts.push('SURGE +' + E.SURGE_BONUS);
  if (!parts.length) return '';
  const marks = (card.suit === state.tideSuit ? ' 🌊' : '') +
    (card.suit === surgeSuit ? ' 🔥' : '');
  return '<div class="powerBadge" title="' + parts.join(' + ') + '">⚡' +
    E.effectivePower(state, owner, card) + marks + '</div>';
}

function cardHtml(card, owner, sizeClass, extraClass) {
  const suit = E.suitById(card.suit);
  const pips = '<i></i>'.repeat(card.cost);
  return '<div class="card ' + sizeClass + ' ' + (extraClass || '') + '" data-card-id="' + card.id +
    '" role="button" aria-label="' + E.cardName(card) + ', cost ' + card.cost + '"' +
    ' style="background:' + cardGradient(card) + '">' +
    '<div class="corner tl">' + E.rankLabel(card.value) + '<br>' + suit.glyph + '</div>' +
    '<div class="costPips" title="Energy cost ' + card.cost + '">' + pips + '</div>' +
    powerBadgeText(owner, card) +
    '<div class="bigGlyph">' + suit.glyph + '</div>' +
    '<div class="cardName">' + E.cardName(card) + '</div>' +
    '</div>';
}

function lanternPips(count) {
  return '🏮'.repeat(count) + '<span style="opacity:.28">' +
    '🏮'.repeat(Math.max(0, E.LANTERNS_TO_WIN - count)) + '</span>';
}

function renderCaptainHand() {
  $('captainHand').innerHTML = state.captainHand
    .map((c) => cardHtml(c, 'captain', 'small', '')).join('');
  $('captainEnergyLabel').textContent = '⚡' + state.captainEnergy + ' energy';
}

function renderPlayerHand() {
  const legal = new Set(E.legalCards(state, 'player').map((c) => c.id));
  $('playerHand').innerHTML = state.playerHand.map((c) => {
    const cls = (state.phase === 'resolving' ? '' : legal.has(c.id) && state.phase === 'play' ? 'legal' : 'illegal') +
      (c.id === selectedCardId ? ' selected' : '');
    return cardHtml(c, 'player', 'big', cls);
  }).join('');
  $('playerEnergyLabel').textContent = '⚡' + state.playerEnergy + ' energy';
  for (const el of $('playerHand').querySelectorAll('.card')) {
    el.addEventListener('click', () => selectPlayerCard(el.dataset.cardId));
  }
}

function renderDuelSlots() {
  const last = state.lastTrick;
  const showWinner = state.phase === 'resolving' && last;
  const slot = (card, owner, emptyText) => {
    if (!card) return '<div class="emptySlot">' + emptyText + '</div>';
    const glow = showWinner && last.winner === owner ? 'winnerGlow' : '';
    return cardHtml(card, owner, 'duel', 'playedIn ' + glow + (showWinner ? ' noBadge' : ''));
  };
  $('captainSlot').innerHTML = slot(state.table.captain, 'captain',
    state.leader === 'captain' ? 'Sable is leading…' : 'Sable answers your lead');
  $('playerSlot').innerHTML = slot(state.table.player, 'player',
    state.leader === 'player' ? 'You lead — pick a card below' : 'Answer Sable’s lead');
  if (state.table.player && state.table.captain) {
    const cPow = showWinner ? last.cPower : E.effectivePower(state, 'captain', state.table.captain);
    const pPow = showWinner ? last.pPower : E.effectivePower(state, 'player', state.table.player);
    $('vsBadge').innerHTML = cPow + '<br>VS<br>' + pPow;
  } else {
    $('vsBadge').textContent = 'VS';
  }
}

function renderRails() {
  const tide = E.suitById(state.tideSuit);
  $('headTrick').textContent = 'Trick ' + Math.min(state.trickNumber, E.MAX_TRICKS) + '/' + E.MAX_TRICKS;
  $('headTide').textContent = tide.glyph + ' ' + tide.name + ' +' + E.TIDE_BONUS;
  $('headDeck').textContent = String(state.deck.length);
  $('intentBadge').textContent = 'INTENT: ' + E.captainIntent(state);
  $('tellBox').textContent = '💬 ' + E.captainTell(state);
  $('tideWheel').innerHTML = E.SUITS.map((s) =>
    '<div class="tideCell' + (s.id === state.tideSuit ? ' active' : '') + '">' +
    '<span class="g">' + s.glyph + '</span>' + s.name + '</div>').join('');
  $('ledgerRows').innerHTML = E.SUITS.map((s) =>
    '<div class="miniRow"><span>' + s.glyph + ' ' + s.name + 's played</span><b>' +
    state.discardCounts[s.id] + ' / 10</b></div>').join('') +
    '<div class="miniRow"><span>🃏 Cards in deck</span><b>' + state.deck.length + '</b></div>' +
    '<div class="miniRow"><span>👑 Crowns seen</span><b>' +
    (state.log.join(' ').split('Crown').length - 1) + '</b></div>';
  $('playerPips').innerHTML = lanternPips(state.playerLanterns);
  $('captainPips').innerHTML = lanternPips(state.captainLanterns);
  $('playerHullFill').style.width = (state.playerHull / E.START_HULL * 100) + '%';
  $('captainHullFill').style.width = (state.captainHull / E.START_HULL * 100) + '%';
  $('playerHullText').textContent = 'YOUR HULL ' + state.playerHull + '/' + E.START_HULL;
  $('captainHullText').textContent = 'SABLE HULL ' + state.captainHull + '/' + E.START_HULL;
  $('playerEnergyPips').textContent = '●'.repeat(state.playerEnergy) +
    '○'.repeat(Math.max(0, 8 - state.playerEnergy));
  $('surgeLabel').textContent = state.playerChain > 0
    ? '🔥 x' + state.playerChain + ' ' + E.suitById(state.playerSurgeSuit).name + ' (+' + E.SURGE_BONUS + ')'
    : 'win twice with one suit';
  const left = E.MAX_TRICKS - state.tricksPlayed;
  $('fogLabel').textContent = left + ' tricks left';
  $('fogClock').innerHTML = Array.from({ length: E.MAX_TRICKS }, (_, i) =>
    '<i class="' + (i < state.tricksPlayed ? 'done' : '') + '"></i>').join('');
  $('trickLog').innerHTML = state.log.length
    ? state.log.map((line) => '<li>' + line + '</li>').join('')
    : '<li>No tricks yet — the ledger is blank, the fog is listening.</li>';
  $('messageText').textContent = state.message;
  const canPlay = state.phase === 'play' && selectedCardId;
  $('playButton').disabled = !canPlay;
  $('playButton').textContent = selectedCardId
    ? '▶ Play ' + E.cardName(state.playerHand.find((c) => c.id === selectedCardId) || { suit: 'lantern', value: 2 })
    : '▶ Play card';
}

function renderEndOverlay() {
  const over = state.phase === 'over';
  $('endOverlay').classList.toggle('show', over);
  if (!over) return;
  const won = state.winner === 'player';
  $('endKicker').textContent = won ? 'THE FOG RETREATS' : 'THE FOG TAKES THE LEDGER';
  $('endTitle').textContent = won ? '🏮 YOU WIN THE LEDGER' : '👻 SABLE KEEPS THE LEDGER';
  $('endSub').textContent = won
    ? 'Seven lanterns burn against the fog — Captain Sable salutes and fades.'
    : 'Sable’s ghost crew rows your lanterns into the dark. Flip the tide earlier next time.';
  $('endStats').innerHTML =
    '<div><b>' + state.playerLanterns + '–' + state.captainLanterns + '</b><span>LANTERNS</span></div>' +
    '<div><b>' + state.playerHull + '–' + state.captainHull + '</b><span>HULL LEFT</span></div>' +
    '<div><b>🔥 x' + Math.max(1, state.bestChain) + '</b><span>BEST SURGE</span></div>' +
    '<div><b>' + state.biggestMargin + '</b><span>BIGGEST MARGIN</span></div>' +
    '<div><b>' + state.tricksPlayed + '/' + E.MAX_TRICKS + '</b><span>TRICKS SAILED</span></div>';
}

function renderAll() {
  renderCaptainHand();
  renderPlayerHand();
  renderDuelSlots();
  renderRails();
  renderEndOverlay();
  $('titleOverlay').classList.toggle('show', state.phase === 'title');
}

function selectPlayerCard(cardId) {
  if (state.phase !== 'play') return;
  const card = state.playerHand.find((c) => c.id === cardId);
  if (!card || !E.isLegalPlay(state, 'player', card)) {
    state.message = 'That card cannot sail now — follow the led suit, and mind your ⚡ energy.';
    renderAll();
    return;
  }
  selectedCardId = cardId;
  A.playCardSlapSound();
  renderAll();
}

function showDamagePop(text, leftPercent) {
  const pop = document.createElement('div');
  pop.className = 'damagePop';
  pop.textContent = text;
  pop.style.left = leftPercent + '%';
  pop.style.top = '38%';
  $('duel').appendChild(pop);
  setTimeout(() => pop.remove(), 1600);
}

function confirmPlaySelectedCard() {
  if (state.phase !== 'play' || !selectedCardId) return { type: 'ignored' };
  const card = state.playerHand.find((c) => c.id === selectedCardId);
  selectedCardId = null;
  const event = E.playerPlaysCard(state, card);
  if (event.type === 'trick') {
    state.phase = state.winner ? 'over' : 'resolving';
    A.playCardSlapSound();
    if (!instantMode && event.winner === 'player') {
      A.playLanternChimeSound(state.playerChain);
      showDamagePop('🏮 +' + '1 · −' + event.damage + ' hull', 24);
    } else if (!instantMode) {
      A.playHullThudSound();
      showDamagePop('💥 −' + event.damage + ' hull', 62);
    }
    A.playTideFlipSound();
    renderAll();
    if (state.phase === 'over') {
      if (state.winner === 'player') A.playVictoryFanfareSound(); else A.playDefeatDroneSound();
    } else if (freezeResolve) {
      // staging: hold this exact frame for the screenshot
    } else if (instantMode) {
      advanceToNextTrick();
    } else {
      clearTimeout(resolveTimer);
      resolveTimer = setTimeout(advanceToNextTrick, 1750);
    }
  } else {
    renderAll();
  }
  return event;
}

function advanceToNextTrick() {
  if (state.phase === 'over') { renderAll(); return; }
  E.nextTrick(state);
  selectedCardId = null;
  renderAll();
}

function startMatch(newSeed) {
  clearTimeout(resolveTimer);
  state = E.newMatch(newSeed);
  E.sortHand(state.playerHand);
  E.sortHand(state.captainHand);
  state.phase = 'play';
  selectedCardId = null;
  state.message = 'Your lead. Lantern holds the tide (+' + E.TIDE_BONUS +
    ') — remember, the losing card flips it.';
  renderAll();
}

// Screenshot staging: deterministic, honest mid-match states reached by
// actually playing the engine with the greedy policy, never by faking DOM.
function stageScreenshotScene(name) {
  instantMode = true;
  freezeResolve = false;
  if (name === 'title') {
    state = E.newMatch(seed);
    E.sortHand(state.playerHand); E.sortHand(state.captainHand);
    selectedCardId = null;
    renderAll();
    return snapshotState();
  }
  if (name === 'end') {
    // Sail deterministic seeds until the greedy keeper actually wins, so
    // the victory frame is a real won match, never a faked overlay.
    for (let s = 0; s < 80; s++) {
      const end = autoPlayFullMatch(seed + s * 7919);
      if (end.winner === 'player') break;
    }
    renderAll();
    return snapshotState();
  }
  if (name === 'surge') {
    // Hunt deterministic seeds for a real player surge chain (x2+) and
    // freeze that exact winning frame.
    for (let s = 0; s < 60; s++) {
      startMatch(seed + s * 104729);
      let g = 0;
      while (state.phase === 'play' && g++ < 14) {
        freezeResolve = true;
        selectedCardId = E.greedyPlayerCard(state).id;
        const ev = confirmPlaySelectedCard();
        freezeResolve = false;
        if (ev.winner === 'player' && state.playerChain >= 2 && state.tricksPlayed >= 5) {
          renderAll();
          return snapshotState();
        }
        if (state.phase === 'resolving') advanceToNextTrick();
        if (state.phase === 'over') break;
      }
    }
    renderAll();
    return snapshotState();
  }
  startMatch(seed);
  const targetTricks = 5;
  let guard = 0;
  while (state.phase === 'play' && state.tricksPlayed < targetTricks && guard++ < 40) {
    const card = E.greedyPlayerCard(state);
    selectedCardId = card.id;
    confirmPlaySelectedCard();
    if (state.phase === 'resolving') advanceToNextTrick();
  }
  // One more real trick, frozen on the resolving frame: both duel cards,
  // the winner glow and the flipped tide are all on screen at once.
  if (state.phase === 'play') {
    freezeResolve = true;
    selectedCardId = E.greedyPlayerCard(state).id;
    confirmPlaySelectedCard();
    freezeResolve = false;
  }
  renderAll();
  return snapshotState();
}

function snapshotState() {
  return {
    phase: state.phase, winner: state.winner, trick: state.trickNumber,
    tricksPlayed: state.tricksPlayed, playerLanterns: state.playerLanterns,
    captainLanterns: state.captainLanterns, playerHull: state.playerHull,
    captainHull: state.captainHull, tideSuit: state.tideSuit,
    playerHand: state.playerHand.map((c) => c.id),
    captainHand: state.captainHand.map((c) => c.id),
    selectedCardId, message: state.message,
  };
}

// Headless playtest hook: plays one full match with the greedy policy and
// reports the result; used by the local QA runner, invisible in normal play.
function autoPlayFullMatch(matchSeed) {
  instantMode = true;
  startMatch(matchSeed);
  let guard = 0;
  while (state.phase !== 'over' && guard++ < 60) {
    if (state.phase === 'resolving') { advanceToNextTrick(); continue; }
    const card = E.greedyPlayerCard(state);
    selectedCardId = card.id;
    confirmPlaySelectedCard();
  }
  return snapshotState();
}

$('startButton').addEventListener('click', () => startMatch(seed));
$('againButton').addEventListener('click', () => startMatch(seed + Math.floor(Math.random() * 100000)));
$('restartButton').addEventListener('click', () => startMatch(seed + Math.floor(Math.random() * 100000)));
$('playButton').addEventListener('click', confirmPlaySelectedCard);
$('muteButton').addEventListener('click', () => {
  $('muteButton').textContent = A.toggleMute() ? '🔇 Muted' : '🔊 Sound';
});
addEventListener('keydown', (ev) => {
  if (state.phase === 'title' && (ev.key === 'Enter' || ev.key === ' ')) { startMatch(seed); return; }
  if (state.phase === 'over' && (ev.key === 'r' || ev.key === 'R')) {
    startMatch(seed + Math.floor(Math.random() * 100000)); return;
  }
  if (ev.key >= '1' && ev.key <= '5') {
    const card = state.playerHand[Number(ev.key) - 1];
    if (card) selectPlayerCard(card.id);
  } else if (ev.key === 'Enter' || ev.key === ' ') {
    ev.preventDefault();
    confirmPlaySelectedCard();
  } else if (ev.key === 'm' || ev.key === 'M') {
    $('muteButton').textContent = A.toggleMute() ? '🔇 Muted' : '🔊 Sound';
  }
});

E.sortHand(state.playerHand);
E.sortHand(state.captainHand);
fitStageToWindow();
renderAll();

window.LanternLedger = {
  startMatch, selectPlayerCard, confirmPlaySelectedCard, advanceToNextTrick,
  stageScreenshotScene, autoPlayFullMatch, snapshotState,
  getState: () => state,
};
