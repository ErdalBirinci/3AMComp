// Print-and-play sheet — built from the same card data the screen version uses.
import { ACTS, ROLES, SCENARIOS } from "./data.js";
import { START_BW, results } from "./game.js";

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ENTITIES[char]);
const roleName = (id) => (ROLES.find((r) => r.id === id) || { name: String(id) }).name;
const cardsOf = (actIndex) => SCENARIOS.filter((scenario) => scenario.act === actIndex);
// Number what a reader can actually count: blank slots never become a missing number.
const optionsOf = (scenario) =>
  Array.from(scenario.options || []).filter((option) => option && option.label);
const MAX_OPTIONS = SCENARIOS.reduce((n, s) => Math.max(n, optionsOf(s).length), 0);

function cover() {
  return `
  <header class="cover">
    <p class="eyebrow">An empathy card game · print &amp; play</p>
    <h1 class="title">3 A.M.<span class="title__sub">Compression Low</span></h1>
    <p class="pitch">It is 3 a.m. and the alarm on both your phones goes off at the same moment. You have three choices, a limited amount of energy, and someone you love half asleep next to you.</p>
    <p class="meta">2–5 players · about 15 minutes · one sheet per table · cut along the lines</p>
  </header>

  <section class="panel">
    <h2 class="panel__title">Before you deal</h2>
    <ol class="rules">
      <li>
        <b>One phone, one sheet, one turn each.</b> The host reads a card aloud. The active player
        chooses one numbered option; everyone else is the table and keeps their opinion until asked.
        Each player takes one turn per act.
      </li>
      <li>
        <b>Bandwidth is energy for caring.</b> Everyone starts with ${START_BW}. Every option costs
        Bandwidth — write it off on the host sheet. There are no refills, and when it is gone only the
        cheap answers are left.
      </li>
      <li>
        <b>Every option has a cost.</b> The free option is still a choice, and it still has consequences.
        The expensive option is not automatically the kind one.
      </li>
      <li>
        <b>Trust is hidden.</b> The host notes the chosen option's Trust value on the host sheet and
        never says it out loud. It is only read at dawn, when the night is over.
      </li>
      <li>
        <b>Ask the table, once per act.</b> A stuck player may ask for a read: the table gives one honest
        clue about the options. Once per act, per player.
      </li>
      <li>
        <b>Three acts, then dawn.</b> Morning, then evening, then 3 a.m. Do not skip ahead — the last act
        arrives when Bandwidth is lowest. After the third act the host reads the ending.
      </li>
    </ol>

    <p class="panel__note">
      <b>Role options.</b> Some cards carry a fourth option marked with a role. Only a player holding
      that role may take it; everyone else plays the three numbered options.
    </p>
    <p class="panel__note">
      <b>Not a medical guide.</b> Nothing here is medical advice, and several options are deliberately
      bad. Real treatment depends on the person, their insulin, their devices and their clinician's plan.
      In an emergency — severe low, seizure, ketones and vomiting — follow their emergency plan and call
      for help.
    </p>
    <p class="screen-note">
      Screen version: open <a href="./index.html">the game on one phone</a> and it keeps score for you.
    </p>
  </section>`;
}

function card(scenario) {
  const options = optionsOf(scenario)
    .map(
      (option, index) => `
      <li class="opt">
        <span class="opt__num">${index + 1}</span>
        <span class="opt__label">${esc(option.label)}</span>
        <span class="opt__cost">${option.cost} BW</span>
        ${option.role ? `<span class="opt__role">${esc(roleName(option.role))}</span>` : ""}
      </li>`
    )
    .join("");

  return `
    <article class="card">
      <p class="card__clock">${esc(scenario.clock)}<span class="card__id">${esc(scenario.id.toUpperCase())}</span></p>
      <h3 class="card__title">${esc(scenario.title)}</h3>
      <p class="card__body">${esc(scenario.body)}</p>
      <ol class="opts">${options}</ol>
    </article>`;
}

function actSection(act, index) {
  return `
  <section class="act">
    <header class="act__head">
      <p class="act__kicker">${esc(act.kicker)} · ${esc(act.clock)}</p>
      <h2 class="act__name">${esc(act.name)}</h2>
      <p class="act__tag">${esc(act.tag)} — ${esc(act.line)}</p>
      <p class="act__note">${esc(act.note)}</p>
    </header>
    <div class="cards">${cardsOf(index).map(card).join("")}</div>
  </section>`;
}

// Average Trust decides the ending; read the thresholds from the game itself so
// this sheet never restates text that lives in game.js.
function endings() {
  const endingAt = (avg) =>
    results({ players: [{ name: "", trust: avg, bw: START_BW }], log: [] }).ending;

  const segments = [];
  for (let avg = 30; avg >= -30; avg -= 1) {
    const ending = endingAt(avg);
    const last = segments[segments.length - 1];
    if (last && last.title === ending.title) last.min = avg;
    else segments.push({ ...ending, min: avg, max: avg });
  }

  return segments
    .map((segment, index) => {
      let range;
      if (index === 0) range = `average ${segment.min} or more`;
      else if (index === segments.length - 1) range = `average ${segment.max} or less`;
      else range = `average ${segment.min}–${segment.max}`;
      return `
      <tr>
        <td class="ending__range">${esc(range)}</td>
        <td><b>${esc(segment.title)}</b><br />${esc(segment.blurb)}</td>
      </tr>`;
    })
    .join("");
}

function hostSheet() {
  const head = Array.from({ length: MAX_OPTIONS }, (_, i) => `<th scope="col">${i + 1}</th>`).join("");

  const rows = SCENARIOS.map((scenario) => {
    const cells = Array.from({ length: MAX_OPTIONS }, (_, i) => {
      const option = optionsOf(scenario)[i];
      if (!option) return `<td class="num">—</td>`;
      const role = option.role ? `<span class="host__role">${esc(roleName(option.role))}</span>` : "";
      return `<td class="num">${option.trust}${role}</td>`;
    }).join("");
    return `
      <tr>
        <th scope="row" class="host__id">${esc(scenario.id.toUpperCase())}</th>
        <td class="host__name">${esc(scenario.title)}</td>
        ${cells}
      </tr>`;
  }).join("");

  const tally = Array.from(
    { length: 5 },
    (_, i) => `
      <tr>
        <th scope="row">${i + 1}</th>
        <td></td>
        <td></td>
        <td></td>
        <td></td>
      </tr>`
  ).join("");

  const lessons = SCENARIOS.map(
    (scenario) => `<li><b>${esc(scenario.title)}</b> — ${esc(scenario.lesson)}</li>`
  ).join("");

  return `
  <section class="host">
    <header class="act__head">
      <p class="act__kicker">Host sheet — do not deal</p>
      <h2 class="act__name">Trust, tallies and dawn</h2>
      <p class="act__tag">Trust values, endings, and the night's arithmetic.</p>
    </header>

    <table class="host__table">
      <caption>
        Trust per option. Options marked with a role name are only available to the player holding
        that role.
      </caption>
      <thead>
        <tr><th scope="col">Card</th><th scope="col">Title</th>${head}</tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>

    <h3 class="host__h">Tally</h3>
    <table class="host__tally">
      <caption>Bandwidth starts at ${START_BW}. Cross it off as it is spent; note Trust as it changes.</caption>
      <thead>
        <tr><th scope="col">Player</th><th scope="col">Name</th><th scope="col">Role</th><th scope="col">Bandwidth</th><th scope="col">Trust</th></tr>
      </thead>
      <tbody>${tally}</tbody>
    </table>

    <h3 class="host__h">Dawn</h3>
    <table class="host__endings">
      <caption>
        Add up every player's Trust and divide by the number of players, to one decimal. Read the row
        that fits, then stop reading.
      </caption>
      <tbody>${endings()}</tbody>
    </table>

    <h3 class="host__h">Why each card exists</h3>
    <ul class="host__lessons">${lessons}</ul>

    <p class="screen-note">
      Pencils down? The same three acts are scored for you in <a href="./index.html">the screen version</a>.
    </p>
  </section>`;
}

const sheet = document.getElementById("sheet");
sheet.innerHTML = `${cover()}${ACTS.map(actSection).join("")}${hostSheet()}`;
