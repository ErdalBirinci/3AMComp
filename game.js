import { SCENARIOS } from "./data.js";

export const START_BW = 6;
export const MAX_BW = 8;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 5;
export const FULL_TRACK = [0, 1, 2];
export const SHORT_TRACK = [2];

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function getScenario(id) {
  return SCENARIOS.find((s) => s.id === id) || null;
}

/* Cards nobody at this table has met yet come first, in a random order, so a
   second evening is not a rerun of the first. */
function buildDecks(track, seen = []) {
  const seenSet = new Set(seen);
  return track.map((act) => {
    const ids = SCENARIOS.filter((scenario) => scenario.act === act).map((scenario) => scenario.id);
    return [...shuffle(ids.filter((id) => !seenSet.has(id))), ...shuffle(ids.filter((id) => seenSet.has(id)))];
  });
}

export function createGame(draft, { track = FULL_TRACK, seen = [], mode = "full" } = {}) {
  const safeTrack = Array.isArray(track) && track.length ? track.slice() : FULL_TRACK.slice();
  return {
    v: 2,
    mode,
    track: safeTrack,
    trackIndex: 0,
    act: safeTrack[0],
    players: draft.map((player, index) => ({
      id: `p${index}`,
      name: String(player.name || "").trim() || `Player ${index + 1}`,
      role: player.role || null,
      trust: 0,
      bw: START_BW,
      turns: 0,
      read: [false, false, false],
    })),
    turn: 0,
    decks: buildDecks(safeTrack, seen),
    draws: safeTrack.map(() => 0),
    current: null,
    log: [],
    stage: "handoff",
  };
}

export const activePlayer = (game) => game.players[game.turn];

export function currentScenario(game) {
  return game && game.current ? getScenario(game.current.scenarioId) : null;
}

/* The options this seat may actually see, in the order they are dealt: one
   role-gated line for the player who is that role, everyone else gets three. */
export function optionsFor(game) {
  const scenario = currentScenario(game);
  if (!scenario) return [];
  const order = game.current && Array.isArray(game.current.order) ? game.current.order : null;
  const indices = order || scenario.options.map((_, index) => index);
  return indices
    .filter((index) => scenario.options[index])
    .map((index) => ({ index, option: scenario.options[index] }));
}

export function beginTurn(game) {
  const player = activePlayer(game);
  const deck = game.decks[game.trackIndex] || [];
  const draw = game.draws[game.trackIndex] || 0;
  const scenarioId = deck[draw % deck.length];
  game.draws[game.trackIndex] = draw + 1;

  const scenario = getScenario(scenarioId);
  const order = shuffle(
    scenario.options
      .map((option, index) => ({ option, index }))
      .filter(({ option }) => !option.role || option.role === player.role)
      .map(({ index }) => index)
  );

  game.current = { playerId: player.id, scenarioId, picked: null, order };
  game.stage = "handoff";
  return game;
}

export function chooseOption(game, displayIndex) {
  if (!game.current || game.current.picked !== null) return false;
  const entry = optionsFor(game)[displayIndex];
  if (!entry) return false;
  const option = entry.option;
  const player = activePlayer(game);
  if (option.cost > player.bw) return false;

  const restore = option.restore || 0;
  player.bw = clamp(player.bw - option.cost + restore, 0, MAX_BW);
  player.trust += option.trust;
  player.turns += 1;

  game.current.picked = entry.index;
  game.log.push({
    act: game.act,
    playerId: player.id,
    scenarioId: game.current.scenarioId,
    option: entry.index,
    trust: option.trust,
    cost: option.cost,
    restore,
    bwAfter: player.bw,
  });
  game.stage = "reveal";
  return true;
}

export function pickedOption(game) {
  const scenario = currentScenario(game);
  if (!scenario || game.current.picked === null) return null;
  return scenario.options[game.current.picked] || null;
}

export function askTable(game) {
  const player = activePlayer(game);
  if (player.read[game.act]) return false;
  player.read[game.act] = true;
  return true;
}

export function advance(game) {
  if (game.mode === "sample") {
    game.current = null;
    game.stage = "sampleEnd";
    return game;
  }
  if (game.turn < game.players.length - 1) {
    game.turn += 1;
    beginTurn(game);
    return game;
  }
  if (game.trackIndex < game.track.length - 1) {
    game.trackIndex += 1;
    game.act = game.track[game.trackIndex];
    game.turn = 0;
    game.current = null;
    game.stage = "interlude";
    return game;
  }
  game.current = null;
  game.stage = "final";
  return game;
}

export function beginAct(game) {
  beginTurn(game);
  return game;
}

export function lastEntry(game) {
  return game.log.length ? game.log[game.log.length - 1] : null;
}

/* One public, nameless signal per act: whether the table ended the act warmer,
   colder, or about where it started. No numbers — trust stays hidden. */
export function actMood(game, act) {
  const entries = game.log.filter((entry) => entry.act === act);
  if (!entries.length) return null;
  const sum = entries.reduce((total, entry) => total + entry.trust, 0);
  const tone = sum >= 2 ? "warm" : sum <= -2 ? "cold" : "even";
  const name = ["morning", "evening", "night"][act] || "act";
  const line = {
    warm: `The table came out of the ${name} a little warmer than it went in.`,
    even: `The table came out of the ${name} about where it started.`,
    cold: `The table came out of the ${name} a little further apart.`,
  }[tone];
  return { sum, tone, line };
}

const ENDINGS = [
  {
    min: 6,
    title: "The 3 A.M. Person",
    kicker: "Dawn, and you are the one who wakes up",
    blurb:
      "You know what the number means, where the juice is, and — most of the time — when to keep your mouth shut. That is not a personality trait. It is a skill, and you built it in the dark, one alarm at a time.",
  },
  {
    min: 4,
    title: "Tired, But There",
    kicker: "Dawn, and you are still standing",
    blurb:
      "You got some of it right and some of it wrong and you showed up for all of it. This is what most households with type 1 actually look like on a good year — not perfect, just present.",
  },
  {
    min: 2,
    title: "Still Learning",
    kicker: "Dawn, and there is more to learn",
    blurb:
      "You hesitated. You hoped it would sort itself out. You are human, and the human response to an alarm you cannot fix is to look away from it. The good news: none of this requires being perfect. It requires being in the room.",
  },
  {
    min: -99,
    title: "Watching From The Doorway",
    kicker: "Dawn, and the phone is in your hand",
    blurb:
      "You cared from a distance, and the distance is what got remembered. Nobody is angry about it — you cannot help with something nobody taught you. But the difference between a witness and a partner is one step, taken at an inconvenient hour.",
  },
];

export function results(game) {
  const players = game.players;
  const totalTrust = players.reduce((n, p) => n + p.trust, 0);
  const totalBw = players.reduce((n, p) => n + p.bw, 0);
  const avg = players.length ? totalTrust / players.length : 0;
  const ending = ENDINGS.find((e) => avg >= e.min) || ENDINGS[ENDINGS.length - 1];

  const sorted = game.log.slice().sort((a, b) => a.trust - b.trust);
  const worst = sorted[0] || null;
  const best = sorted[sorted.length - 1] || null;
  const drained = players.filter((p) => p.bw === 0);
  const bestPlayer = players
    .slice()
    .sort((a, b) => b.trust - a.trust || b.bw - a.bw)[0];

  let footnote = "";
  if (drained.length === players.length) {
    footnote =
      "Every single one of you ended at zero Bandwidth. That is not a failure of love — it is what caring without a rota looks like.";
  } else if (drained.length) {
    const names = drained.map((p) => p.name).join(" and ");
    footnote = `${names} finished the night with nothing left. In a real kitchen, that is the moment somebody else puts the kettle on.`;
  } else if (totalBw >= players.length * 4) {
    footnote =
      "You all finished with energy in reserve. Either you paced yourselves, or someone at this table is very good at saying 'I need a minute.'";
  }

  return {
    totalTrust,
    totalBw,
    avg,
    ending,
    best,
    worst,
    drained,
    bestPlayer: bestPlayer || null,
    footnote,
  };
}
