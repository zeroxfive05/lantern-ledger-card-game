// LANTERN LEDGER — tide-flipping trick engine.
// One twist, executed fully: the losing card of every trick sets the new
// tide (trump) suit, so the trump flips after every single trick and the
// card you sacrifice today arms your opponent's suit tomorrow.
'use strict';

const SUITS = [
  { id: 'lantern', name: 'Lantern', glyph: '🏮', color: '#ffb347', dark: '#7a3b00' },
  { id: 'anchor',  name: 'Anchor',  glyph: '⚓', color: '#7fd4ff', dark: '#0b3d5c' },
  { id: 'wave',    name: 'Wave',    glyph: '🌊', color: '#4fe3c1', dark: '#06473a' },
  { id: 'gull',    name: 'Gull',    glyph: '🕊', color: '#f2e7ff', dark: '#46306e' },
];
const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; // 11 = Crown
const HAND_SIZE = 5;
const MAX_TRICKS = 12;          // the fog clock
const LANTERNS_TO_WIN = 7;
const START_HULL = 30;
const TIDE_BONUS = 6;           // trump strength while a suit holds the tide
const SURGE_BONUS = 2;          // winning again with the same suit chains
const ENERGY_PER_TRICK = 3;
const ENERGY_CAP = 8;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function suitById(id) { return SUITS.find((s) => s.id === id); }
function rankLabel(value) { return value === 11 ? '👑' : String(value); }
function cardCost(value) { return Math.max(1, Math.ceil((value - 1) / 3)); } // 1..4
function cardName(card) {
  return (card.value === 11 ? 'Crown' : card.value) + ' of ' + suitById(card.suit).name + 's';
}

function buildFortyCardDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const value of RANKS) {
      deck.push({ id: suit.id + '-' + value, suit: suit.id, value, cost: cardCost(value) });
    }
  }
  return deck;
}

function shuffledDeck(seed) {
  const rand = mulberry32(seed);
  const deck = buildFortyCardDeck();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function newMatch(seed) {
  const deck = shuffledDeck(seed);
  const state = {
    seed,
    deck,
    playerHand: deck.splice(0, HAND_SIZE),
    captainHand: deck.splice(0, HAND_SIZE),
    discardCounts: { lantern: 0, anchor: 0, wave: 0, gull: 0 },
    tideSuit: 'lantern',
    leader: 'player',           // who leads the current trick
    table: { player: null, captain: null },
    trickNumber: 1,
    playerLanterns: 0,
    captainLanterns: 0,
    playerHull: START_HULL,
    captainHull: START_HULL,
    playerEnergy: 5,
    captainEnergy: 5,
    playerSurgeSuit: null,      // suit of your last trick win
    captainSurgeSuit: null,
    playerChain: 0,
    captainChain: 0,
    bestChain: 0,
    biggestMargin: 0,
    tricksPlayed: 0,
    phase: 'title',             // title | play | resolving | over
    winner: null,
    log: [],
    lastTrick: null,
    tell: '',
    message: 'Light the first lantern.',
  };
  state.tell = captainTell(state);
  return state;
}

// Effective power of a card on the table right now: face value, plus the
// tide bonus if its suit holds the tide, plus surge if it chains the suit
// its owner won the previous trick with.
function effectivePower(state, owner, card) {
  let power = card.value;
  if (card.suit === state.tideSuit) power += TIDE_BONUS;
  const surgeSuit = owner === 'player' ? state.playerSurgeSuit : state.captainSurgeSuit;
  if (card.suit === surgeSuit) power += SURGE_BONUS;
  return power;
}

function legalCards(state, owner) {
  const hand = owner === 'player' ? state.playerHand : state.captainHand;
  const energy = owner === 'player' ? state.playerEnergy : state.captainEnergy;
  const led = owner === 'player' ? state.table.captain : state.table.player;
  let pool = hand.slice();
  if (led) {
    const following = pool.filter((c) => c.suit === led.suit);
    if (following.length) pool = following; // follow the led suit if you can
  }
  const affordable = pool.filter((c) => c.cost <= energy);
  return affordable.length ? affordable : pool; // never soft-lock a hand
}

function isLegalPlay(state, owner, card) {
  return legalCards(state, owner).some((c) => c.id === card.id);
}

// Captain Sable's brain: she sees the table, prices every legal card, and
// prefers the cheapest win, guards her Crown, and spends tide cards only
// when the lantern is worth it. Her tell is derived from the same numbers,
// so the hint on screen is honest.
function captainChooseCard(state) {
  const legal = legalCards(state, 'captain');
  const led = state.table.player;
  let best = null;
  let bestScore = -Infinity;
  for (const card of legal) {
    const power = effectivePower(state, 'captain', card);
    let score = -card.cost * 1.6 - card.value * 0.35;
    if (led) {
      const ledPower = effectivePower(state, 'player', led);
      if (power > ledPower) score += 14 - (power - ledPower) * 0.8; // cheapest win
      else score -= 6 + power * 0.2;                                 // dump low
    } else {
      score += power * 0.9;                                          // lead strong
      if (card.suit === state.tideSuit) score += 2;
    }
    if (card.value === 11) score -= 3;                               // guard the Crown
    if (state.captainHull <= 10) score += power * 0.7;               // desperate
    if (score > bestScore) { bestScore = score; best = card; }
  }
  return best;
}

function captainIntent(state) {
  if (state.captainHull <= 10) return 'DESPERATE';
  if (state.captainLanterns >= 5) return 'HUNTING';
  if (state.playerLanterns >= 5) return 'GUARDING';
  return 'PATIENT';
}

function captainTell(state) {
  const hand = state.captainHand;
  const tideCards = hand.filter((c) => c.suit === state.tideSuit);
  const crown = hand.find((c) => c.value === 11);
  const intent = captainIntent(state);
  if (intent === 'DESPERATE') return 'Sable is desperate — she will spend big to stay afloat.';
  if (crown && crown.suit === state.tideSuit) {
    return 'Sable guards the ' + suitById(crown.suit).name + ' Crown — the tide makes it a monster.';
  }
  if (tideCards.length >= 2) {
    return 'Sable holds ' + tideCards.length + ' ' + suitById(state.tideSuit).name +
      ' cards while the tide favours them.';
  }
  if (tideCards.length === 0) {
    return 'Sable has no ' + suitById(state.tideSuit).name + ' — the tide is yours to ride.';
  }
  if (crown) return 'Sable is saving her ' + suitById(crown.suit).name + ' Crown for a bigger lantern.';
  return 'Sable watches the tide wheel, waiting for it to flip her way.';
}

function removeFromHand(hand, card) {
  const i = hand.findIndex((c) => c.id === card.id);
  if (i >= 0) hand.splice(i, 1);
}

// Play one card for an owner. Returns an event describing what happened so
// the renderer can animate it. When both table slots are full the trick
// resolves inside resolveTrick().
function playCard(state, owner, card) {
  if (state.phase !== 'play') return { type: 'ignored' };
  if (!isLegalPlay(state, owner, card)) return { type: 'illegal', card };
  if (owner === 'player') {
    removeFromHand(state.playerHand, card);
    state.playerEnergy = Math.max(0, state.playerEnergy - card.cost);
    state.table.player = card;
  } else {
    removeFromHand(state.captainHand, card);
    state.captainEnergy = Math.max(0, state.captainEnergy - card.cost);
    state.table.captain = card;
  }
  if (state.table.player && state.table.captain) return resolveTrick(state);
  return { type: 'led', owner, card };
}

function resolveTrick(state) {
  const pCard = state.table.player;
  const cCard = state.table.captain;
  const pPower = effectivePower(state, 'player', pCard);
  const cPower = effectivePower(state, 'captain', cCard);
  let winner;
  if (pPower === cPower) winner = state.leader; // the leader holds a tie
  else winner = pPower > cPower ? 'player' : 'captain';
  const margin = Math.abs(pPower - cPower);
  const damage = Math.min(6, Math.max(1, margin));
  const losingCard = winner === 'player' ? cCard : pCard;
  const winningCard = winner === 'player' ? pCard : cCard;

  if (winner === 'player') {
    state.playerLanterns += 1;
    state.captainHull = Math.max(0, state.captainHull - damage);
    state.playerChain = state.playerSurgeSuit === pCard.suit ? state.playerChain + 1 : 1;
    state.playerSurgeSuit = pCard.suit;
    state.captainChain = 0; state.captainSurgeSuit = null;
  } else {
    state.captainLanterns += 1;
    state.playerHull = Math.max(0, state.playerHull - damage);
    state.captainChain = state.captainSurgeSuit === cCard.suit ? state.captainChain + 1 : 1;
    state.captainSurgeSuit = cCard.suit;
    state.playerChain = 0; state.playerSurgeSuit = null;
  }
  state.bestChain = Math.max(state.bestChain, state.playerChain);
  state.biggestMargin = Math.max(state.biggestMargin, margin);
  state.tricksPlayed += 1;
  state.discardCounts[pCard.suit] += 1;
  state.discardCounts[cCard.suit] += 1;

  // THE TWIST: the losing card flips the tide to its own suit.
  const oldTide = state.tideSuit;
  state.tideSuit = losingCard.suit;

  state.lastTrick = {
    number: state.trickNumber, winner, pCard, cCard, pPower, cPower,
    margin, damage, oldTide, newTide: state.tideSuit,
  };
  state.log.unshift(
    'Trick ' + state.trickNumber + ': ' + (winner === 'player' ? 'You' : 'Sable') +
    ' win ' + Math.max(pPower, cPower) + '–' + Math.min(pPower, cPower) +
    ' with ' + cardName(winningCard) + ' · tide → ' + suitById(state.tideSuit).name);
  state.log = state.log.slice(0, 7);
  const tideWords = oldTide === state.tideSuit
    ? 'Tide holds on ' + suitById(state.tideSuit).name + '.'
    : 'Tide flips to ' + suitById(state.tideSuit).name + '.';
  state.message = winner === 'player'
    ? 'Lantern lit! ' + cardName(pCard) + ' beats ' + cardName(cCard) +
      ' (' + pPower + '–' + cPower + '). ' + tideWords
    : 'Sable takes the lantern (' + cPower + '–' + pPower + '). ' + tideWords +
      ' Ride it or break it.';

  const over = checkMatchEnd(state);
  return { type: 'trick', winner, margin, damage, over, lastTrick: state.lastTrick };
}

function checkMatchEnd(state) {
  if (state.playerLanterns >= LANTERNS_TO_WIN || state.captainHull <= 0) state.winner = 'player';
  else if (state.captainLanterns >= LANTERNS_TO_WIN || state.playerHull <= 0) state.winner = 'captain';
  else if (state.tricksPlayed >= MAX_TRICKS) {
    if (state.playerLanterns !== state.captainLanterns) {
      state.winner = state.playerLanterns > state.captainLanterns ? 'player' : 'captain';
    } else {
      state.winner = state.playerHull >= state.captainHull ? 'player' : 'captain';
    }
  }
  if (state.winner) state.phase = 'over';
  return Boolean(state.winner);
}

// Advance to the next trick: clear the table, draw back up, refill energy,
// winner leads. If Sable leads, she plays immediately so the player always
// answers a visible card.
function nextTrick(state) {
  if (state.phase === 'over') return { type: 'over' };
  state.table = { player: null, captain: null };
  state.trickNumber += 1;
  state.leader = state.lastTrick ? state.lastTrick.winner : 'player';
  state.playerEnergy = Math.min(ENERGY_CAP, state.playerEnergy + ENERGY_PER_TRICK);
  state.captainEnergy = Math.min(ENERGY_CAP, state.captainEnergy + ENERGY_PER_TRICK);
  while (state.playerHand.length < HAND_SIZE && state.deck.length) {
    state.playerHand.push(state.deck.pop());
  }
  while (state.captainHand.length < HAND_SIZE && state.deck.length) {
    state.captainHand.push(state.deck.pop());
  }
  sortHand(state.playerHand);
  sortHand(state.captainHand);
  state.tell = captainTell(state);
  state.phase = 'play';
  if (state.leader === 'captain') {
    const lead = captainChooseCard(state);
    removeFromHand(state.captainHand, lead);
    state.captainEnergy = Math.max(0, state.captainEnergy - lead.cost);
    state.table.captain = lead;
    state.message = 'Sable leads ' + cardName(lead) + '. Follow suit if you can — ' +
      suitById(state.tideSuit).name + ' holds the tide (+' + TIDE_BONUS + ').';
    return { type: 'captain-led', card: lead };
  }
  state.message = 'Your lead. ' + suitById(state.tideSuit).name + ' holds the tide (+' +
    TIDE_BONUS + '); the loser of this trick flips it.';
  return { type: 'player-leads' };
}

function sortHand(hand) {
  const order = { lantern: 0, anchor: 1, wave: 2, gull: 3 };
  hand.sort((a, b) => order[a.suit] - order[b.suit] || b.value - a.value);
}

// Full player move: play the chosen card; if the player led, Sable answers
// at once. Returns the trick event (or a lead event if somehow unresolved).
function playerPlaysCard(state, card) {
  const first = playCard(state, 'player', card);
  if (first.type !== 'led') return first;
  const answer = captainChooseCard(state);
  return playCard(state, 'captain', answer);
}

// Greedy policy used by the headless playtest: cheapest winning card when
// answering, strongest affordable lead otherwise.
function greedyPlayerCard(state) {
  const legal = legalCards(state, 'player');
  const led = state.table.captain;
  if (led) {
    const ledPower = effectivePower(state, 'captain', led);
    const winners = legal
      .filter((c) => effectivePower(state, 'player', c) > ledPower)
      .sort((a, b) => effectivePower(state, 'player', a) - effectivePower(state, 'player', b));
    if (winners.length) return winners[0];
    return legal.slice().sort((a, b) => a.value - b.value)[0];
  }
  return legal.slice().sort(
    (a, b) => effectivePower(state, 'player', b) - effectivePower(state, 'player', a))[0];
}

window.LanternLedgerEngine = {
  SUITS, RANKS, HAND_SIZE, MAX_TRICKS, LANTERNS_TO_WIN, START_HULL,
  TIDE_BONUS, SURGE_BONUS, suitById, rankLabel, cardName, newMatch,
  effectivePower, legalCards, isLegalPlay, captainChooseCard, captainTell,
  captainIntent, playCard, playerPlaysCard, nextTrick, sortHand, greedyPlayerCard,
};
