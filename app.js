import { ACTS, ROLES } from "./data.js";
import {
  FULL_TRACK,
  MAX_PLAYERS,
  MIN_PLAYERS,
  SHORT_TRACK,
  START_BW,
  actMood,
  activePlayer,
  advance,
  askTable,
  beginAct,
  beginTurn,
  chooseOption,
  createGame,
  getScenario,
  lastEntry,
  optionsFor,
  pickedOption,
  results,
} from "./game.js";

const KEY = "amcl.game.v2";
const SEEN_KEY = "amcl.seen.v1";
const TEXT_KEY = "amcl.text.v1";
const TAUGHT_KEY = "amcl.taught.v1";

const app = document.getElementById("app");
const live = document.getElementById("live");

const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );

const role = (id) => ROLES.find((r) => r.id === id) || ROLES[0];
const actLabel = (i) => `${ACTS[i].kicker} · ${ACTS[i].name}`;

const read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: keep playing in memory */
  }
};

const loadSeen = () => {
  try {
    const parsed = JSON.parse(read(SEEN_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
};

const markSeen = (id) => {
  if (!id) return;
  const seen = loadSeen();
  if (seen.includes(id)) return;
  seen.push(id);
  write(SEEN_KEY, JSON.stringify(seen));
};

const TEXT_STEPS = ["sm", "md", "lg"];
const applyTextSize = (value) => {
  const size = TEXT_STEPS.includes(value) ? value : "md";
  document.documentElement.dataset.text = size;
  return size;
};
let textSize = applyTextSize(read(TEXT_KEY) || "md");

const hasBeenTaught = () => read(TAUGHT_KEY) === "1";

function freshSetup() {
  return {
    count: 3,
    length: "full",
    players: Array.from({ length: MAX_PLAYERS }, (_, i) => ({
      name: "",
      role: ROLES[i % ROLES.length].id,
    })),
  };
}

function load() {
  try {
    const raw = read(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.v !== 2 || !Array.isArray(parsed.players) || !parsed.players.length) {
      return null;
    }
    if (!Array.isArray(parsed.track) || !parsed.track.length) return null;
    return parsed;
  } catch {
    return null;
  }
}

let game = load();
let ui = { screen: "home", setup: freshSetup(), readOpen: false, coach: !hasBeenTaught() };
let installPrompt = null;

/* Playtest instrument: open the game with #debug and every deal, read, pick and
   advance is timed and kept on the device. Nothing is sent anywhere. */
const DEBUG = /(^|[#&])debug\b/.test(window.location.hash);
const DEBUG_KEY = "amcl.debug.v1";
const debugEntries = [];
let turnStartedAt = 0;

function debugLog(event, data = {}) {
  if (!DEBUG) return;
  debugEntries.push({ at: new Date().toISOString(), event, ...data });
  if (debugEntries.length > 400) debugEntries.shift();
  write(DEBUG_KEY, JSON.stringify(debugEntries));
}

function sessionLog() {
  return JSON.stringify(
    {
      exported: new Date().toISOString(),
      game: game && {
        mode: game.mode,
        track: game.track,
        players: game.players.map((p) => ({ name: p.name, role: p.role, trust: p.trust, bw: p.bw })),
      },
      entries: DEBUG ? debugEntries : [],
    },
    null,
    2
  );
}

if (DEBUG) window.amclSession = sessionLog;

const save = () => {
  if (!game) return;
  write(KEY, JSON.stringify(game));
};

const announce = (message) => {
  if (live) live.textContent = message;
};

function toast(message) {
  let node = document.querySelector(".toast");
  if (!node) {
    node = document.createElement("div");
    node.className = "toast";
    document.body.appendChild(node);
  }
  node.textContent = message;
  node.classList.add("is-on");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove("is-on"), 2600);
}

/* ------------------------------------------------------------------ */
/* Small shared pieces                                                 */
/* ------------------------------------------------------------------ */

function pips(bw) {
  let out = "";
  const cells = Math.max(START_BW, bw);
  for (let i = 0; i < cells; i += 1) {
    out += `<span class="pip${i < bw ? " is-on" : ""}"></span>`;
  }
  return `<span class="pips" aria-hidden="true">${out}</span>`;
}

function statBlock(player, { compact = false } = {}) {
  return `
    <div class="who${compact ? " who--compact" : ""}">
      ${
        compact
          ? ""
          : `<div class="who__id">
        <span class="who__name">${esc(player.name)}</span>
        <span class="who__role">${player.role ? role(player.role).name : "One card"}</span>
      </div>`
      }
      <div class="who__stats">
        <div class="stat">
          <span class="stat__k">Bandwidth</span>
          <span class="stat__v">${player.bw}</span>
          ${pips(player.bw)}
        </div>
        <div class="stat stat--trailing">
          <span class="stat__k">Trust</span>
          <span class="stat__v stat__v--hidden" aria-label="Trust is hidden until dawn">—</span>
        </div>
      </div>
    </div>`;
}

function standingsHTML(players, { blind = false } = {}) {
  return `<ul class="standings${blind ? " standings--blind" : ""}">${players
    .map(
      (player, index) => `
      <li class="standing">
        <span class="standing__rank">${index + 1}</span>
        <span class="standing__who">
          <span class="standing__name">${esc(player.name)}</span>
          <span class="standing__role">${role(player.role).name}</span>
        </span>
        <span class="standing__score"${
          blind ? ' aria-label="Trust is hidden until dawn"' : ""
        }>${blind ? "—" : player.trust}<em>${blind ? "hidden" : "trust"}</em></span>
        <span class="standing__bw">${player.bw}<em>bw</em></span>
      </li>`
    )
    .join("")}</ul>`;
}

function optionHTML(option, index, { locked, showHint }) {
  const head = `
    <span class="option__head">
      <span class="option__text">${esc(option.label)}</span>
      <span class="cost" aria-label="Costs ${option.cost} Bandwidth"><b>${option.cost}</b><i>BW</i></span>
    </span>`;
  const hint = showHint
    ? `<span class="option__hint"><b>Read</b>${esc(option.hint)}</span>`
    : `<span class="option__placeholder">${locked ? "Not enough Bandwidth" : ""}</span>`;
  return `
    <li class="options__item" style="--i:${index}">
      <button class="option${locked ? " is-locked" : ""}${showHint ? " has-hint" : ""}"
        ${locked ? 'disabled aria-disabled="true"' : `data-action="pick" data-index="${index}"`}>
        ${head}${hint}
      </button>
    </li>`;
}

function textSizeHTML() {
  const step = (size, label, hint) => `
    <button class="textsize__btn${textSize === size ? " is-on" : ""}" data-action="text"
      data-size="${size}" aria-pressed="${textSize === size}" aria-label="${hint}">${label}</button>`;
  return `
    <div class="textsize" role="group" aria-label="Text size">
      <span class="textsize__label">Text</span>
      ${step("sm", "A−", "Smaller text")}
      ${step("md", "A", "Normal text size")}
      ${step("lg", "A+", "Larger text")}
    </div>`;
}

/* ------------------------------------------------------------------ */
/* Screens outside the game                                            */
/* ------------------------------------------------------------------ */

function homeHTML() {
  const resumable = Boolean(game) && game.mode !== "sample";
  const continueLabel =
    game && game.stage === "final"
      ? "See your results"
      : game
        ? `Continue — ${actLabel(game.act)}`
        : "";
  return `
  <section class="screen screen--home">
    <p class="eyebrow"><span class="eyebrow__dot"></span>An empathy card game</p>
    <h1 class="lockup">
      <span class="lockup__big">3 A.M.</span>
      <span class="lockup__small">Compression&nbsp;Low</span>
    </h1>
    <p class="lede">It is 3 a.m. and the alarm on both your phones goes off at the same moment. You have three choices, a limited amount of energy, and someone you love half asleep next to you.</p>
    <p class="lede lede--soft">Somewhere in the middle of that, this game asks what kind of person you are at 3 a.m.</p>
    <p class="meta"><span>${MIN_PLAYERS}–${MAX_PLAYERS} players</span><span>one phone</span><span>about 15 min</span></p>
    <div class="actions">
      ${
        resumable
          ? `<button class="btn btn--primary" data-action="resume">${continueLabel}</button>
             <button class="btn btn--ghost" data-action="newgame">Start a new game</button>`
          : `<button class="btn btn--primary" data-action="setup">Start a new game</button>`
      }
      <button class="btn btn--ghost" data-action="sample">Deal one card</button>
      <button class="btn btn--ghost" data-action="rules">How to play</button>
    </div>
    ${textSizeHTML()}
    <p class="disclaimer">A game about empathy, not a medical guide. In real life, follow your person's care plan.</p>
  </section>`;
}

function rulesHTML() {
  const rules = [
    [
      "One phone, passed around",
      "Every turn, one player faces a situation and chooses how to handle it. Everyone else is the table — you watch, you wince, you help if you are asked.",
    ],
    [
      "Bandwidth is your energy for caring",
      `Everyone starts with ${START_BW}. Every choice costs Bandwidth. Run out and only the free, easy answers stay available — which is exactly how it feels in real life.`,
    ],
    [
      "Trust is the score",
      "It rises and falls silently. You will not see how much an option is worth before you pick it, and you will not see the total until dawn — the expensive option is not always the good one.",
    ],
    [
      "Your role opens one extra line",
      "Each situation hides a fourth option that only one role at the table gets to see — the partner, the parent, the sibling, the friend or the roommate. If two people share a role, they both get it. The line is never free, and never automatically right.",
    ],
    [
      "Ask the table, once per act",
      "Stuck? Ask the table for a read and everyone gets one honest clue about each option. Once per act, per player. Use it when the night gets hard.",
    ],
    [
      "Three acts, then dawn",
      "Morning, evening, and 3 a.m. Each act is one turn per player. The last act is the one that counts, and it arrives when your Bandwidth is lowest. Short on time? Choose the short night on the setup screen and play 3 a.m. only.",
    ],
  ];
  return `
  <section class="screen">
    <header class="screen__head">
      <button class="back" data-action="home" aria-label="Back to start">←</button>
      <p class="kicker">How to play</p>
      <h2 class="heading">Three acts, one phone.</h2>
    </header>
    <ol class="rules">
      ${rules
        .map(
          ([title, body], i) => `
        <li class="rule">
          <span class="rule__num">${i + 1}</span>
          <div><h3 class="rule__title">${esc(title)}</h3><p>${esc(body)}</p></div>
        </li>`
        )
        .join("")}
    </ol>
    <aside class="note">
      <p><b>The point is not to win.</b> The point is that for fifteen minutes, the mental load of type 1 diabetes is not one person's private job — it is something a whole table has to make decisions about, with too little energy.</p>
    </aside>
    <div class="actions">
      <button class="btn btn--primary" data-action="setup">Start a game</button>
      <button class="btn btn--ghost" data-action="about">What is type 1?</button>
      <a class="btn btn--ghost btn--sm" href="./print.html">Print the deck</a>
    </div>
  </section>`;
}

function aboutHTML() {
  return `
  <section class="screen">
    <header class="screen__head">
      <button class="back" data-action="home" aria-label="Back to start">←</button>
      <p class="kicker">About</p>
      <h2 class="heading">The invisible load.</h2>
    </header>
    <div class="prose">
      <p><b>Type 1 diabetes</b> is an autoimmune condition. The immune system destroys the cells that make insulin, so the body cannot move glucose out of the blood on its own. It is not caused by eating sugar, and it cannot be cured by cinnamon, willpower, or being more careful.</p>
      <p>People with type 1 manage it every hour of every day: counting carbohydrates, estimating doses, watching a sensor, treating lows that make thinking hard, replacing failed sites, explaining themselves to strangers. The medical part is measured at appointments. The <i>load</i> happens in kitchens, restaurants, cars and at 3 a.m.</p>
      <p>This game is about the second thing. You play the partner, parent, sibling, roommate or friend — the person standing next to it, who has to decide whether to help, how to help, and whether helping is even the right move.</p>
    </div>
    <aside class="note note--warn">
      <p><b>It is a game, not a guide.</b> Nothing here is medical advice, and several options are deliberately bad. Real treatment depends on the person, their insulin, their devices and their clinician's plan. In an emergency — severe low, seizure, ketones and vomiting — follow their emergency plan and call for help.</p>
    </aside>
    <div class="prose prose--small">
      <p>Numbers appear in mg/dL. Divide by 18 for mmol/L. Scenarios are written from the common experiences of people living with type 1 diabetes and the people who love them; individual experiences vary, and nobody in this game is a model patient — least of all the person playing the partner.</p>
      <p>Made to be played by two to five people on one phone, in about fifteen minutes, with something warm to drink. Offline it works too, and there is a print-and-play sheet for tables without a phone to spare.</p>
    </div>
    <div class="actions">
      <button class="btn btn--primary" data-action="setup">Start a game</button>
      <a class="btn btn--ghost" href="./print.html">Print the deck</a>
      <button class="btn btn--ghost" data-action="home">Back to start</button>
    </div>
  </section>`;
}

function setupHTML() {
  const { count, players, length } = ui.setup;
  const rows = players.slice(0, count).map(
    (player, index) => `
    <li class="seat">
      <span class="seat__num">${index + 1}</span>
      <div class="seat__fields">
        <input class="input" type="text" maxlength="14" autocomplete="off" spellcheck="false"
          placeholder="Name" aria-label="Player ${index + 1} name"
          data-field="name" data-index="${index}" value="${esc(player.name)}" />
        <select class="select" aria-label="Player ${index + 1} role" data-field="role" data-index="${index}">
          ${ROLES.map(
            (r) => `<option value="${r.id}"${r.id === player.role ? " selected" : ""}>${r.name}</option>`
          ).join("")}
        </select>
        <p class="seat__blurb" data-blurb="${index}">${esc(role(player.role).blurb)}</p>
      </div>
    </li>`
  );
  return `
  <section class="screen">
    <header class="screen__head">
      <button class="back" data-action="home" aria-label="Back to start">←</button>
      <p class="kicker">New game</p>
      <h2 class="heading">Who is at the table?</h2>
      <p class="sub">Give everyone a name and a role. Your role decides which one extra line only you get to see — it does not change the rules for anyone else.</p>
    </header>
    <div class="counter" role="group" aria-label="Number of players">
      <span class="counter__label">Players</span>
      <div class="counter__chips">
        ${Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i)
          .map(
            (n) =>
              `<button class="chip${n === count ? " is-on" : ""}" data-action="count" data-count="${n}"
                aria-pressed="${n === count}">${n}</button>`
          )
          .join("")}
      </div>
    </div>
    <div class="counter" role="group" aria-label="Length of the night">
      <span class="counter__label">Night</span>
      <div class="counter__chips">
        <button class="chip chip--wide${length === "full" ? " is-on" : ""}" data-action="length"
          data-length="full" aria-pressed="${length === "full"}">Full · 3 acts</button>
        <button class="chip chip--wide${length === "short" ? " is-on" : ""}" data-action="length"
          data-length="short" aria-pressed="${length === "short"}">Short · 3 a.m.</button>
      </div>
    </div>
    <ul class="seats">${rows.join("")}</ul>
    <div class="actions">
      <button class="btn btn--primary" data-action="begin">Deal the first card</button>
      <p class="fine">You can leave and come back — the game is saved on this device.</p>
    </div>
  </section>`;
}

/* ------------------------------------------------------------------ */
/* Game screens                                                        */
/* ------------------------------------------------------------------ */

function handoffHTML() {
  const player = activePlayer(game);
  const act = ACTS[game.act];
  return `
  <section class="screen screen--handoff">
    <div class="actbar">
      <span class="actbar__kicker">${act.kicker}</span>
      <span class="actbar__name">${esc(act.name)}</span>
      <span class="actbar__turn">Turn ${game.turn + 1} of ${game.players.length}</span>
    </div>
    <div class="handoff">
      <p class="handoff__label">Pass the phone to</p>
      <h2 class="handoff__name">${esc(player.name)}</h2>
      <p class="handoff__role">${role(player.role).name}</p>
      <p class="handoff__blurb">"${esc(role(player.role).blurb)}"</p>
    </div>
    ${statBlock(player, { compact: true })}
    ${ui.coach ? coachHTML() : ""}
    <div class="actions">
      <button class="btn btn--primary btn--wide" data-action="deal" autofocus>I'm ${esc(player.name)} — deal it</button>
      <p class="fine">Everyone else: hands off. This card is theirs.</p>
    </div>
  </section>`;
}

function coachHTML({ slim = false } = {}) {
  return `
  <aside class="coach${slim ? " coach--slim" : ""}">
    <p><b>First turn:</b> each line costs the Bandwidth in its pill, and ${
      slim ? "trust stays hidden until dawn." : "that is spent for good. Trust stays hidden until dawn."
    }</p>
    ${slim ? "" : `<button class="btn btn--ghost btn--sm" data-action="coach">Got it</button>`}
  </aside>`;
}

function turnHTML() {
  const player = activePlayer(game);
  const scenario = getScenario(game.current.scenarioId);
  const showHint = ui.readOpen || player.read[game.act];
  const options = optionsFor(game);
  const lockedAny = options.some(({ option }) => option.cost > player.bw);
  const sample = game.mode === "sample";
  return `
  <section class="screen screen--turn">
    <div class="actbar">
      <span class="actbar__kicker">${sample ? "One card" : ACTS[game.act].kicker}</span>
      <span class="actbar__name">${esc(sample ? "A sample turn" : ACTS[game.act].name)}</span>
      <span class="actbar__turn">Turn ${game.turn + 1} of ${game.players.length}</span>
    </div>
    ${statBlock(player, { compact: sample })}
    <article class="card scenario">
      <p class="scenario__clock">${esc(scenario.clock)}</p>
      <h2 class="scenario__title">${esc(scenario.title)}</h2>
      <p class="scenario__body">${esc(scenario.body)}</p>
    </article>
    ${sample && ui.coach ? coachHTML({ slim: true }) : ""}
    <p class="prompt">What do you do?</p>
    <ul class="options">
      ${options
        .map(({ option }, i) =>
          optionHTML(option, i, { locked: option.cost > player.bw, showHint })
        )
        .join("")}
    </ul>
    ${
      lockedAny && player.bw <= 1
        ? `<p class="warning"><span aria-hidden="true">!</span> You are nearly out of Bandwidth. The expensive option was visible. It was not available.</p>`
        : ""
    }
    ${
      sample
        ? `<p class="fine fine--left">With a table, you could ask them for a read here — once per act, and free.</p>`
        : `<button class="ask" data-action="read" ${showHint ? "disabled" : ""}>
      ${showHint ? "The table has spoken" : "Ask the table for a read"}
      <span>once per act · free</span>
    </button>`
    }
  </section>`;
}

function revealHTML() {
  const player = activePlayer(game);
  const scenario = getScenario(game.current.scenarioId);
  const entry = lastEntry(game);
  const option = pickedOption(game);
  const exhausted = player.bw === 0;
  const cost = `<span class="delta delta--bw"><span aria-hidden="true">↓</span>${entry.cost} Bandwidth</span>`;
  const back = entry.restore
    ? `<span class="delta delta--up"><span aria-hidden="true">↑</span>${entry.restore} back</span>`
    : "";
  return `
  <section class="screen screen--reveal">
    <p class="kicker">${esc(scenario.clock)} · ${esc(player.name)}</p>
    <div class="deltas">${cost}${back}</div>
    <article class="card card--result">
      <p class="card__label">You chose</p>
      <p class="choice">"${esc(option ? option.label : "")}"</p>
      <p class="outcome">${esc(option ? option.outcome : "")}</p>
    </article>
    <aside class="lesson">
      <p class="lesson__label">What is actually happening</p>
      <p>${esc(scenario.lesson)}</p>
    </aside>
    ${
      exhausted
        ? `<p class="warning"><span aria-hidden="true">!</span> ${esc(player.name)} is out of Bandwidth. From here on, only the free answers are available — and they will be watched for.</p>`
        : ""
    }
    <div class="actions actions--sticky">
      <button class="btn btn--primary btn--wide" data-action="next" autofocus>Continue</button>
      <p class="fine">${esc(player.name)}: ${player.bw} Bandwidth left. Trust stays hidden until dawn.</p>
    </div>
  </section>`;
}

function interludeHTML() {
  const act = ACTS[game.act];
  const prevAct = game.track[game.trackIndex - 1];
  const mood = actMood(game, prevAct);
  const sorted = game.players.slice().sort((a, b) => b.bw - a.bw || a.name.localeCompare(b.name));
  return `
  <section class="screen screen--interlude">
    <p class="kicker">End of ${ACTS[prevAct].name.toLowerCase()}</p>
    <h2 class="interlude__title">${act.kicker}</h2>
    <p class="interlude__name">${esc(act.name)}</p>
    <p class="interlude__line">${esc(act.line)}</p>
    <p class="interlude__note">${esc(act.note)}</p>
    ${mood ? `<p class="interlude__mood">${esc(mood.line)}</p>` : ""}
    ${standingsHTML(sorted, { blind: true })}
    <div class="actions">
      <button class="btn btn--primary btn--wide" data-action="act">Begin ${act.name}</button>
      <p class="fine">Trust is kept face down until dawn — including by the app.</p>
    </div>
  </section>`;
}

function sampleEndHTML() {
  const entry = lastEntry(game);
  const scenario = entry ? getScenario(entry.scenarioId) : null;
  return `
  <section class="screen screen--sample">
    <p class="kicker">One card</p>
    <h2 class="heading">That was a turn.</h2>
    <p class="sub">You spent Bandwidth, the story answered, and the number behind it stayed hidden${scenario ? ` — "${esc(scenario.title)}"` : ""}. A real game gives every player one turn per act, across three acts, and keeps the trust face down until dawn.</p>
    <div class="actions">
      <button class="btn btn--primary" data-action="setup">Play with your table</button>
      <button class="btn btn--ghost" data-action="sample">Deal another card</button>
      <button class="btn btn--ghost btn--sm" data-action="home">Back to start</button>
    </div>
  </section>`;
}

function finalHTML() {
  const r = results(game);
  const sorted = game.players.slice().sort((a, b) => b.trust - a.trust || b.bw - a.bw);
  const best = r.best ? getScenario(r.best.scenarioId) : null;
  const worst = r.worst && r.worst !== r.best ? getScenario(r.worst.scenarioId) : null;
  return `
  <section class="screen screen--final">
    <p class="kicker">${esc(r.ending.kicker)}</p>
    <h2 class="ending__title">${esc(r.ending.title)}</h2>
    <p class="ending__blurb">${esc(r.ending.blurb)}</p>
    <div class="scoreline">
      <div class="scoreline__item"><b>${r.totalTrust}</b><span>Table trust</span></div>
      <div class="scoreline__item"><b>${r.totalBw}</b><span>Bandwidth left</span></div>
      <div class="scoreline__item"><b>${game.log.length}</b><span>decisions made</span></div>
    </div>
    ${r.footnote ? `<p class="footnote">${esc(r.footnote)}</p>` : ""}
    ${standingsHTML(sorted)}
    <div class="moments">
      ${
        best
          ? `<div class="moment"><p class="moment__label">Best moment</p><p class="moment__title">${esc(best.title)}</p><p class="moment__text">The table's highest-trust call of the night.</p></div>`
          : ""
      }
      ${
        worst
          ? `<div class="moment moment--hard"><p class="moment__label">The one that stung</p><p class="moment__title">${esc(worst.title)}</p><p class="moment__text">The lowest. It is in the game because it is real.</p></div>`
          : ""
      }
    </div>
    <aside class="note">
      <p>Now close the app and ask the person this was about one question: <b>what is the thing I do at 3 a.m. that actually helps?</b> Then listen to the whole answer, including the part where they correct you.</p>
    </aside>
    <div class="actions">
      <button class="btn btn--primary" data-action="again">Play again</button>
      <button class="btn btn--ghost" data-action="share">Copy tonight's summary</button>
      ${DEBUG ? '<button class="btn btn--ghost" data-action="debug">Export session log</button>' : ""}
      ${
        installPrompt
          ? `<button class="btn btn--ghost" data-action="install">Add to home screen</button>`
          : ""
      }
      <button class="btn btn--ghost btn--sm" data-action="home">Back to start</button>
    </div>
    <p class="support">If tonight landed closer to your real life than you would like: that is diabetes distress, it is common, and it is not a personality flaw. Say the sentence out loud to someone at this table, tell your person's care team, and ask a diabetes educator for the parts nobody printed on the box.</p>
    <p class="disclaimer">Numbers are illustrative. This game is not medical advice.</p>
  </section>`;
}

/* ------------------------------------------------------------------ */
/* Render + events                                                     */
/* ------------------------------------------------------------------ */

function render() {
  document.body.dataset.act = String(game ? game.act : 0);
  let html;
  if (ui.screen === "home") html = homeHTML();
  else if (ui.screen === "rules") html = rulesHTML();
  else if (ui.screen === "about") html = aboutHTML();
  else if (ui.screen === "setup") html = setupHTML();
  else if (!game) {
    ui.screen = "home";
    html = homeHTML();
  } else if (game.stage === "handoff") html = handoffHTML();
  else if (game.stage === "turn") html = turnHTML();
  else if (game.stage === "reveal") html = revealHTML();
  else if (game.stage === "interlude") html = interludeHTML();
  else if (game.stage === "sampleEnd") html = sampleEndHTML();
  else html = finalHTML();

  app.innerHTML = html;
  window.scrollTo(0, 0);
  if (game && game.current && (game.stage === "turn" || game.stage === "handoff")) {
    markSeen(game.current.scenarioId);
  }
  const target = app.querySelector("[autofocus]");
  if (target) target.focus({ preventScroll: true });
}

function startGame() {
  const { count, players, length } = ui.setup;
  const draft = players.slice(0, count).map((player, index) => ({
    name: player.name.trim() || `Player ${index + 1}`,
    role: player.role,
  }));
  const short = length === "short";
  game = createGame(draft, {
    track: short ? SHORT_TRACK : FULL_TRACK,
    seen: loadSeen(),
    mode: short ? "short" : "full",
  });
  beginTurn(game);
  ui.screen = "game";
  ui.readOpen = false;
  markSeen(game.current.scenarioId);
  save();
  debugLog("game", {
    mode: game.mode,
    track: game.track,
    players: game.players.map((p) => ({ name: p.name, role: p.role })),
  });
  render();
  announce(`Game started. Pass the phone to ${activePlayer(game).name}.`);
}

function startSample() {
  game = createGame([{ name: "You", role: null }], {
    track: [0],
    seen: loadSeen(),
    mode: "sample",
  });
  beginTurn(game);
  game.stage = "turn";
  ui.screen = "game";
  ui.readOpen = false;
  markSeen(game.current.scenarioId);
  turnStartedAt = performance.now();
  save();
  debugLog("deal", { sample: true, scenarioId: game.current.scenarioId, act: game.act });
  render();
  announce("One sample card. Pick a line to see how a turn resolves.");
}

function pick(index) {
  if (!game || game.stage !== "turn") return;
  const scenario = game.current && getScenario(game.current.scenarioId);
  const chosen = optionsFor(game)[index];
  if (!chooseOption(game, index)) return;
  retireCoach();
  debugLog("pick", {
    scenarioId: game.current.scenarioId,
    act: game.act,
    playerIndex: game.turn,
    role: activePlayer(game).role,
    ms: turnStartedAt ? Math.round(performance.now() - turnStartedAt) : null,
    cost: chosen ? chosen.option.cost : null,
    gated: Boolean(chosen && chosen.option.role),
    optionsShown: optionsFor(game).length,
    scenarioTitle: scenario ? scenario.title : null,
  });
  save();
  render();
  const entry = lastEntry(game);
  announce(
    `${scenario ? scenario.title : "Card"}. ${entry.cost} bandwidth spent. ${activePlayer(game).bw} left.`
  );
}

function doRead() {
  if (!game) return;
  if (askTable(game)) {
    ui.readOpen = true;
    save();
    debugLog("read", {
      scenarioId: game.current && game.current.scenarioId,
      act: game.act,
      playerIndex: game.turn,
      ms: turnStartedAt ? Math.round(performance.now() - turnStartedAt) : null,
    });
    render();
    announce("The table gives you one read on each option.");
  }
}

function nextTurn() {
  if (!game) return;
  ui.readOpen = false;
  debugLog("advance", { fromAct: game.act, stageBefore: game.stage });
  advance(game);
  save();
  render();
  if (game.stage === "handoff") {
    announce(`Pass the phone to ${activePlayer(game).name}.`);
  } else if (game.stage === "interlude") {
    announce(`End of the act. ${ACTS[game.act].kicker} begins next.`);
  } else if (game.stage === "final") {
    announce(`Dawn. ${results(game).ending.title}.`);
  }
}

function playAgain() {
  const draft = game.players.map((player) => ({ name: player.name, role: player.role }));
  const mode = game.mode === "sample" ? "full" : game.mode;
  game = createGame(draft, {
    track: game.track,
    seen: loadSeen(),
    mode,
  });
  beginTurn(game);
  ui.screen = "game";
  ui.readOpen = false;
  markSeen(game.current.scenarioId);
  save();
  render();
}

function retireCoach() {
  if (!ui.coach) return;
  ui.coach = false;
  write(TAUGHT_KEY, "1");
}

function dismissCoach() {
  retireCoach();
  render();
}

function setTextSize(size) {
  textSize = applyTextSize(size);
  write(TEXT_KEY, textSize);
  render();
  announce(`Text size ${textSize === "sm" ? "smaller" : textSize === "lg" ? "larger" : "normal"}.`);
}

function summaryText() {
  const r = results(game);
  const url = new URL("./", window.location.href).href;
  return [
    "3 A.M. Compression Low — an empathy card game about type 1 diabetes.",
    `${game.players.length} players · ${game.log.length} decisions · table trust ${r.totalTrust} · ${r.totalBw} Bandwidth left.`,
    `Ending: "${r.ending.title}".`,
    url,
  ].join("\n");
}

async function share() {
  if (!game) return;
  const text = summaryText();
  try {
    if (navigator.share) {
      await navigator.share({ title: "3 A.M. Compression Low", text });
      return;
    }
    await navigator.clipboard.writeText(text);
    toast("Summary copied — paste it in the group chat");
  } catch (err) {
    if (err && err.name === "AbortError") return;
    toast("Could not copy on this device");
  }
}

async function install() {
  if (!installPrompt) return;
  installPrompt.prompt();
  try {
    await installPrompt.userChoice;
  } catch {
    /* dismissed */
  }
  installPrompt = null;
  render();
}

app.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-action]");
  if (!trigger || trigger.disabled) return;
  const action = trigger.dataset.action;

  switch (action) {
    case "home":
      ui.screen = "home";
      render();
      break;
    case "rules":
      ui.screen = "rules";
      render();
      break;
    case "about":
      ui.screen = "about";
      render();
      break;
    case "setup":
      ui.screen = "setup";
      render();
      break;
    case "newgame":
      ui.setup = freshSetup();
      ui.screen = "setup";
      render();
      break;
    case "sample":
      startSample();
      break;
    case "debug":
      navigator.clipboard
        .writeText(sessionLog())
        .then(() => toast("Session log copied"))
        .catch(() => toast("Could not copy the log"));
      break;
    case "resume":
      ui.screen = "game";
      ui.readOpen = Boolean(game && game.stage === "turn" && activePlayer(game).read[game.act]);
      render();
      break;
    case "count":
      ui.setup.count = Number(trigger.dataset.count);
      render();
      break;
    case "length":
      ui.setup.length = trigger.dataset.length === "short" ? "short" : "full";
      render();
      break;
    case "begin":
      startGame();
      break;
    case "deal":
      game.stage = "turn";
      ui.readOpen = activePlayer(game).read[game.act];
      turnStartedAt = performance.now();
      retireCoach();
      debugLog("deal", {
        scenarioId: game.current && game.current.scenarioId,
        act: game.act,
        playerIndex: game.turn,
        role: activePlayer(game).role,
        optionsShown: optionsFor(game).length,
      });
      save();
      render();
      break;
    case "pick":
      pick(Number(trigger.dataset.index));
      break;
    case "read":
      doRead();
      break;
    case "coach":
      dismissCoach();
      break;
    case "text":
      setTextSize(trigger.dataset.size);
      break;
    case "next":
      nextTurn();
      break;
    case "act":
      beginAct(game);
      ui.readOpen = false;
      save();
      render();
      break;
    case "again":
      playAgain();
      break;
    case "share":
      share();
      break;
    case "install":
      install();
      break;
    default:
      break;
  }
});

app.addEventListener("input", (event) => {
  const field = event.target.closest("[data-field]");
  if (!field || field.dataset.field !== "name") return;
  const index = Number(field.dataset.index);
  if (ui.setup.players[index]) ui.setup.players[index].name = field.value;
});

app.addEventListener("change", (event) => {
  const field = event.target.closest("[data-field]");
  if (!field || field.dataset.field !== "role") return;
  const index = Number(field.dataset.index);
  if (!ui.setup.players[index]) return;
  ui.setup.players[index].role = field.value;
  const blurb = app.querySelector(`[data-blurb="${index}"]`);
  if (blurb) blurb.textContent = role(field.value).blurb;
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  if (game && game.stage === "final") render();
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch(() => {});
  });
}

render();
