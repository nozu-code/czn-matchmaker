// End-to-end smoke test for the room API and draft rulelets.
// Usage: node scripts/smoke.mjs [baseUrl]
import fs from "node:fs";

const BASE = process.argv[2] ?? "http://localhost:3100";

const UNITS = JSON.parse(
  fs.readFileSync(new URL("../src/data/units.json", import.meta.url), "utf8"),
);
const UNIT_BY_ID = new Map(UNITS.map((unit) => [unit.id, unit]));
const FIVE_STAR_COST = 2;
const FOUR_STAR_COST = 1;

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERT: ${message}`);
}

function cost(id) {
  return UNIT_BY_ID.get(id)?.rarity >= 5 ? FIVE_STAR_COST : FOUR_STAR_COST;
}

function otherSlot(slot) {
  return slot === "p1" ? "p2" : "p1";
}

async function call(path, { method = "GET", body, token } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { "x-player-token": token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      `${method} ${path} -> ${response.status} ${JSON.stringify(data)}`,
    );
  }
  return data;
}

async function expectError(path, options, contains) {
  const response = await fetch(`${BASE}${path}`, {
    method: options.method ?? "POST",
    headers: {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(options.token ? { "x-player-token": options.token } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  assert(
    response.status === 400,
    `${options.body?.type ?? path} rejected (got ${response.status})`,
  );
  if (contains) {
    assert(
      String(data.error ?? "").toLowerCase().includes(contains.toLowerCase()),
      `error mentions "${contains}" (got ${JSON.stringify(data.error)})`,
    );
  }
  return data;
}

async function createStarted(settings) {
  const created = await call("/api/rooms", {
    method: "POST",
    body: { name: "Host", settings },
  });
  const code = created.state.code;
  const hostToken = created.token;
  const joined = await call(`/api/rooms/${code}/join`, {
    method: "POST",
    body: { name: "Guest" },
  });
  const guestToken = joined.token;
  const tokens = { p1: hostToken, p2: guestToken };

  await call(`/api/rooms/${code}/action`, {
    method: "POST",
    token: hostToken,
    body: { type: "ready", ready: true },
  });
  await call(`/api/rooms/${code}/action`, {
    method: "POST",
    token: guestToken,
    body: { type: "ready", ready: true },
  });

  const started = await call(`/api/rooms/${code}/action`, {
    method: "POST",
    token: hostToken,
    body: { type: "start", settings },
  });

  return { code, tokens, state: started.state };
}

async function act(code, token, action) {
  return call(`/api/rooms/${code}/action`, {
    method: "POST",
    token,
    body: action,
  });
}

function taken(state, id) {
  return (
    state.bans.units.includes(id) ||
    state.picks.p1.includes(id) ||
    state.picks.p2.includes(id)
  );
}

function availableForBan(state) {
  return state.pool.find((id) => !taken(state, id));
}

function sameClassAvailable(state, slot, unitId) {
  const unit = UNIT_BY_ID.get(unitId);
  const own = state.picks[slot].filter((id) => id !== state.wildcard);
  return state.pool.find((id) => {
    if (taken(state, id)) return false;
    if (!state.settings.mirrorPicks && state.picks[otherSlot(slot)].includes(id)) {
      return false;
    }
    if (own.includes(id)) return false;
    return UNIT_BY_ID.get(id)?.class === unit.class;
  });
}

function sameAttributeAvailable(state, slot, unitId) {
  const unit = UNIT_BY_ID.get(unitId);
  const own = state.picks[slot].filter((id) => id !== state.wildcard);
  return state.pool.find((id) => {
    if (taken(state, id)) return false;
    if (!state.settings.mirrorPicks && state.picks[otherSlot(slot)].includes(id)) {
      return false;
    }
    if (own.includes(id)) return false;
    return (
      UNIT_BY_ID.get(id)?.attribute === unit.attribute &&
      UNIT_BY_ID.get(id)?.class !== unit.class
    );
  });
}

function legalPick(state, slot) {
  const picks = state.picks[slot];
  const wildcard = state.wildcard;
  const composed = picks.filter((id) => id !== wildcard);
  const attributes = new Set(
    picks.map((id) => UNIT_BY_ID.get(id)?.attribute).filter(Boolean),
  );
  const spent = composed.reduce((sum, id) => sum + cost(id), 0);
  const draftPicks = Math.max(
    0,
    state.settings.rounds - (state.settings.wildcard ? 1 : 0),
  );

  return state.pool.find((id) => {
    const unit = UNIT_BY_ID.get(id);
    if (!unit) return false;
    if (taken(state, id)) return false;
    if (picks.includes(id)) return false;
    if (
      !state.settings.mirrorPicks &&
      state.picks[otherSlot(slot)].includes(id)
    ) {
      return false;
    }

    const sameClass = composed.filter(
      (picked) => UNIT_BY_ID.get(picked)?.class === unit.class,
    ).length;
    if (
      state.settings.maxPerClass > 0 &&
      sameClass >= state.settings.maxPerClass
    ) {
      return false;
    }

    const sameAttribute = composed.filter(
      (picked) => UNIT_BY_ID.get(picked)?.attribute === unit.attribute,
    ).length;
    if (
      state.settings.maxPerAttribute > 0 &&
      sameAttribute >= state.settings.maxPerAttribute
    ) {
      return false;
    }

    if (state.settings.minAttributes > 0) {
      const next = new Set(attributes);
      next.add(unit.attribute);
      const remaining = Math.max(
        0,
        state.settings.rounds - picks.length - 1,
      );
      if (next.size + remaining < state.settings.minAttributes) return false;
    }

    if (state.settings.pointBudget > 0) {
      const remainingPicks = Math.max(
        0,
        draftPicks - composed.length - 1,
      );
      if (
        spent + cost(id) + remainingPicks * FOUR_STAR_COST >
        state.settings.pointBudget
      ) {
        return false;
      }
    }

    return true;
  });
}

function baseSettings(overrides) {
  return {
    rounds: 2,
    bansPerPlayer: 0,
    midBansPerPlayer: 0,
    blindBans: false,
    mirrorPicks: false,
    firstPick: "host",
    reserveSeconds: 0,
    maxPerClass: 0,
    maxPerAttribute: 0,
    minAttributes: 0,
    pointBudget: 0,
    wildcard: false,
    randomUnitBans: 0,
    randomClassBans: 0,
    randomAttributeBans: 0,
    turnSeconds: 0,
    pickMode: "choose",
    classes: [],
    attributes: [],
    ...overrides,
  };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* ------------------------------------------------------------------ */
/* 1: guest first pick, mirror picks, mid bans, wildcard, composition  */
/* ------------------------------------------------------------------ */
console.log("\n[1] mirror picks · guest first · mid bans · wildcard · caps");
{
  const settings = baseSettings({
    rounds: 4,
    bansPerPlayer: 1,
    midBansPerPlayer: 1,
    mirrorPicks: true,
    firstPick: "guest",
    maxPerClass: 1,
    maxPerAttribute: 1,
    minAttributes: 2,
    wildcard: true,
  });
  const { code, tokens, state: initial } = await createStarted(settings);
  let state = initial;

  assert(state.phase === "bans", "starts in bans");
  assert(state.firstSlot === "p2", "guest gets first slot");
  assert(state.turn?.slot === "p2", "guest bans first");
  assert(state.wildcard, "wildcard rolled");
  assert(
    state.picks.p1.includes(state.wildcard) &&
      state.picks.p2.includes(state.wildcard),
    "wildcard added to both teams",
  );

  let firstPickSlot = null;
  let midBanSeen = false;
  let mirrorChecked = false;
  let classCapChecked = false;
  let attrCapChecked = false;
  let guard = 0;

  while (state.phase !== "done" && guard++ < 40) {
    const turn = state.turn;
    assert(turn, "active turn while drafting");
    assert(!turn.simultaneous, "this room has no blind phase");

    if (turn.kind === "ban") {
      if (turn.stage === "mid") midBanSeen = true;
      const unitId = availableForBan(state);
      assert(unitId, "available unit to ban");
      state = (await act(code, tokens[turn.slot], {
        type: "select",
        unitId,
      })).state;
      continue;
    }

    if (!firstPickSlot) {
      firstPickSlot = turn.slot;
      assert(firstPickSlot === "p2", "guest makes the first pick");
    }

    if (!mirrorChecked && turn.slot === "p1") {
      const mirrored = state.picks.p2.find((id) => id !== state.wildcard);
      assert(mirrored, "P2 has a drafted unit to mirror");
      state = (await act(code, tokens.p1, {
        type: "select",
        unitId: mirrored,
      })).state;
      assert(
        state.picks.p1.includes(mirrored),
        "P1 mirrored P2's unit",
      );
      mirrorChecked = true;
      continue;
    }

    if (
      !classCapChecked &&
      turn.slot === "p1" &&
      state.picks.p1.filter((id) => id !== state.wildcard).length === 1
    ) {
      const first = state.picks.p1.find((id) => id !== state.wildcard);
      const sameClass = sameClassAvailable(state, "p1", first);
      if (sameClass) {
        await expectError(
          `/api/rooms/${code}/action`,
          {
            token: tokens.p1,
            body: { type: "select", unitId: sameClass },
          },
          "cap",
        );
        classCapChecked = true;
      }
    }

    if (
      !attrCapChecked &&
      turn.slot === "p1" &&
      state.picks.p1.filter((id) => id !== state.wildcard).length === 1
    ) {
      const first = state.picks.p1.find((id) => id !== state.wildcard);
      const sameAttr = sameAttributeAvailable(state, "p1", first);
      if (sameAttr) {
        await expectError(
          `/api/rooms/${code}/action`,
          {
            token: tokens.p1,
            body: { type: "select", unitId: sameAttr },
          },
          "cap",
        );
        attrCapChecked = true;
      }
    }

    const unitId = legalPick(state, turn.slot);
    assert(unitId, `legal pick for ${turn.slot}`);
    state = (await act(code, tokens[turn.slot], {
      type: "select",
      unitId,
    })).state;
  }

  assert(state.phase === "done", "draft finishes");
  assert(mirrorChecked, "mirror pick exercised");
  assert(midBanSeen, "mid-draft bans appeared after two picks each");
  assert(classCapChecked, "class cap rejection exercised");
  assert(attrCapChecked, "attribute cap rejection exercised");
  assert(state.picks.p1.length === 4, "P1 has four units");
  assert(state.picks.p2.length === 4, "P2 has four units");
  assert(
    state.picks.p1.includes(state.wildcard) &&
      state.picks.p2.includes(state.wildcard),
    "wildcard still on both final teams",
  );

  for (const slot of ["p1", "p2"]) {
    const drafted = state.picks[slot].filter((id) => id !== state.wildcard);
    const classes = new Set(drafted.map((id) => UNIT_BY_ID.get(id).class));
    const attrs = new Set(drafted.map((id) => UNIT_BY_ID.get(id).attribute));
    assert(classes.size === 3, `${slot} respected max 1 per class`);
    assert(attrs.size === 3, `${slot} respected max 1 per attribute`);
  }

  await expectError(
    `/api/rooms/${code}/action`,
    { token: tokens.p2, body: { type: "reset" } },
    "host",
  );
  const reset = await act(code, tokens.p1, { type: "reset" });
  assert(reset.state.phase === "lobby", "host reset returns to lobby");
  assert(reset.state.wildcard === null, "reset clears wildcard");
  assert(reset.state.picks.p1.length === 0, "reset clears teams");
}

/* ------------------------------------------------------------------ */
/* 2: blind bans, hidden choices, duplicate collapse, mid blind bans   */
/* ------------------------------------------------------------------ */
console.log("\n[2] blind bans · secrets hidden · duplicate collapse · mid blind");
{
  const settings = baseSettings({
    rounds: 4,
    bansPerPlayer: 2,
    midBansPerPlayer: 1,
    blindBans: true,
    firstPick: "random",
  });
  const { code, tokens, state: initial } = await createStarted(settings);
  let state = initial;

  assert(state.turn?.simultaneous, "opening phase is simultaneous");
  assert(state.blind?.required === 2, "two bans required per player");
  assert(state.blind?.stage === "initial", "opening blind stage");

  const pub = (await call(`/api/rooms/${code}`)).state;
  assert(pub.blind?.required === 2, "public blind progress is exposed");
  assert(!("p1" in pub.blind), "public blind state has no P1 choices");
  assert(!("p2" in pub.blind), "public blind state has no P2 choices");

  const available = state.pool.filter((id) => !taken(state, id)).slice(0, 3);
  assert(available.length === 3, "three ban targets available");
  const [a, b, c] = available;

  state = (await act(code, tokens.p1, {
    type: "blindBans",
    unitIds: [a, b],
  })).state;
  assert(state.blind?.locked.p1, "P1 locked");
  assert(!state.blind?.locked.p2, "P2 still choosing");
  assert(state.blind?.counts.p1 === 2, "P1 count exposed, choices hidden");
  assert(!state.bans.units.includes(a), "P1 ban stays hidden until reveal");

  const pubLocked = (await call(`/api/rooms/${code}`)).state;
  assert(!("p1" in pubLocked.blind), "locked choices never enter public state");

  state = (await act(code, tokens.p2, {
    type: "blindBans",
    unitIds: [a, c],
  })).state;
  assert(state.blind === null, "blind phase resolved");
  assert(state.bans.units.length === 3, "duplicate ban collapsed to one");
  for (const id of [a, b, c]) {
    assert(state.bans.units.includes(id), `ban revealed: ${id}`);
  }

  const firstPickSlot = state.turn?.slot;
  assert(
    firstPickSlot === state.firstSlot,
    "first pick follows the seeded coin flip",
  );

  let midBlindSeen = false;
  let guard = 0;
  while (state.phase !== "done" && guard++ < 40) {
    const turn = state.turn;
    assert(turn, "active turn while drafting");

    if (turn.simultaneous) {
      assert(state.blind?.required === 1, "mid blind requires one ban");
      assert(state.blind?.stage === "mid", "mid blind stage");
      const before = state.bans.units.length;
      const id = availableForBan(state);
      assert(id, "mid blind ban target exists");
      state = (await act(code, tokens.p1, {
        type: "blindBans",
        unitIds: [id],
      })).state;
      state = (await act(code, tokens.p2, {
        type: "blindBans",
        unitIds: [id],
      })).state;
      assert(state.blind === null, "mid blind resolved");
      assert(
        state.bans.units.length === before + 1,
        "duplicate mid ban collapsed to one",
      );
      midBlindSeen = true;
      continue;
    }

    assert(turn.kind === "pick", "only picks remain outside blind phases");
    const id = legalPick(state, turn.slot);
    assert(id, `legal pick for ${turn.slot}`);
    state = (await act(code, tokens[turn.slot], {
      type: "select",
      unitId: id,
    })).state;
  }

  assert(state.phase === "done", "blind draft finishes");
  assert(midBlindSeen, "mid blind ban phase appeared");
  assert(state.picks.p1.length === 4, "P1 has four picks");
  assert(state.picks.p2.length === 4, "P2 has four picks");
  assert(state.bans.units.length === 4, "3 opening + 1 mid ban");
}

/* ------------------------------------------------------------------ */
/* 3: point-buy budget rejects a pick that would strand the remainder  */
/* ------------------------------------------------------------------ */
console.log("\n[3] point-buy budget");
{
  const settings = baseSettings({
    rounds: 2,
    pointBudget: 3,
  });
  const { code, tokens, state: initial } = await createStarted(settings);
  let state = initial;

  assert(state.turn?.slot === "p1", "host picks first");
  const fiveP1 = state.pool.find((id) => cost(id) === FIVE_STAR_COST);
  assert(fiveP1, "a five-star unit is available");
  state = (await act(code, tokens.p1, {
    type: "select",
    unitId: fiveP1,
  })).state;

  const p2First = legalPick(state, "p2");
  state = (await act(code, tokens.p2, {
    type: "select",
    unitId: p2First,
  })).state;

  const p2Second = legalPick(state, "p2");
  state = (await act(code, tokens.p2, {
    type: "select",
    unitId: p2Second,
  })).state;

  assert(state.turn?.slot === "p1", "P1 has the final pick");
  const fiveP1Again = state.pool.find(
    (id) =>
      cost(id) === FIVE_STAR_COST &&
      !taken(state, id) &&
      !state.picks.p1.includes(id),
  );
  assert(fiveP1Again, "a second five-star is available");
  await expectError(
    `/api/rooms/${code}/action`,
    {
      token: tokens.p1,
      body: { type: "select", unitId: fiveP1Again },
    },
    "budget",
  );

  const fourP1 = state.pool.find(
    (id) => cost(id) === FOUR_STAR_COST && !taken(state, id),
  );
  assert(fourP1, "a four-star is available");
  state = (await act(code, tokens.p1, {
    type: "select",
    unitId: fourP1,
  })).state;

  assert(state.phase === "done", "budget draft finishes");
  const points = state.picks.p1.reduce((sum, id) => sum + cost(id), 0);
  assert(points === 3, `P1 spent exactly the budget (got ${points})`);
}

/* ------------------------------------------------------------------ */
/* 4: reserve time bank spends automatically on timeout                */
/* ------------------------------------------------------------------ */
console.log("\n[4] reserve time bank");
{
  const settings = baseSettings({
    rounds: 1,
    reserveSeconds: 1,
    turnSeconds: 1,
  });
  const { code, tokens, state: initial } = await createStarted(settings);
  let state = initial;

  assert(state.turn?.slot === "p1", "P1 starts on the clock");
  const firstEndsAt = state.turn.endsAt;
  assert(firstEndsAt, "turn has a deadline");
  assert(state.timeBanks.p1 === 1, "P1 has a one second bank");

  await wait(1200);
  state = (await act(code, tokens.p1, { type: "timeout" })).state;
  assert(state.timeBanks.p1 === 0, "bank consumed on first timeout");
  assert(state.turn?.slot === "p1", "P1 keeps the turn after using the bank");
  assert(state.picks.p1.length === 0, "no random pick was made yet");
  assert(
    state.turn.endsAt > firstEndsAt,
    "deadline was extended by the bank",
  );

  await wait(1300);
  state = (await act(code, tokens.p1, { type: "timeout" })).state;
  assert(state.picks.p1.length === 1, "empty bank rolls a random pick");
  assert(state.turn?.slot === "p2", "turn passed to P2");
  assert(state.timeBanks.p2 === 1, "P2 still has their own bank");

  const p2Pick = legalPick(state, "p2");
  state = (await act(code, tokens.p2, {
    type: "select",
    unitId: p2Pick,
  })).state;
  assert(state.phase === "done", "time-bank draft finishes");
}

/* ------------------------------------------------------------------ */
console.log("\n[5] pages render");
const pageRoom = await call("/api/rooms", {
  method: "POST",
  body: { name: "Host" },
});
for (const path of ["/", `/room/${pageRoom.state.code}`]) {
  const response = await fetch(`${BASE}${path}`);
  assert(response.status === 200, `${path} renders (${response.status})`);
}

console.log(
  "\nOK — mirror picks, first-slot priority, mid bans, blind secrecy, duplicate collapse, caps, point budget, wildcard, time bank, pages.",
);
