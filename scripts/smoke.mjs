// End-to-end smoke test for the room API.
// Usage: node scripts/smoke.mjs [baseUrl]
const BASE = process.argv[2] ?? "http://localhost:3100";

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERT: ${message}`);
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
    throw new Error(`${method} ${path} -> ${response.status} ${JSON.stringify(data)}`);
  }
  return data;
}

const settings = {
  rounds: 2,
  bansPerPlayer: 1,
  randomUnitBans: 2,
  randomClassBans: 1,
  randomAttributeBans: 0,
  turnSeconds: 0,
  pickMode: "choose",
  classes: [],
  attributes: [],
};

console.log("create room…");
const created = await call("/api/rooms", {
  method: "POST",
  body: { name: "Host", settings },
});
const code = created.state.code;
assert(code.length === 5, "room code is 5 chars");
const hostToken = created.token;
console.log(`  room ${code}`);

console.log("join as guest…");
const joined = await call(`/api/rooms/${code}/join`, {
  method: "POST",
  body: { name: "Guest" },
});
assert(joined.state.players.length === 2, "two players in room");

const guestToken = joined.token;

console.log("ready both…");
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

console.log("start…");
let state = (
  await call(`/api/rooms/${code}/action`, {
    method: "POST",
    token: hostToken,
    body: { type: "start", settings },
  })
).state;

assert(state.phase === "bans", `starts in ban phase (got ${state.phase})`);
assert(state.bans.classes.length === 1, "one class banned at random");
assert(state.bans.units.length === 2, "two random unit bans resolved");
assert(state.turn?.slot === "p1", "host bans first");

const tokens = { p1: hostToken, p2: guestToken };
let guard = 0;

while (state.phase !== "done" && guard++ < 30) {
  const turn = state.turn;
  assert(turn, "active turn while not done");
  const taken = new Set([
    ...state.bans.units,
    ...state.picks.p1,
    ...state.picks.p2,
  ]);
  const unitId = state.pool.find((id) => !taken.has(id));
  assert(unitId, "an available unit exists");
  state = (
    await call(`/api/rooms/${code}/action`, {
      method: "POST",
      token: tokens[turn.slot],
      body: { type: "select", unitId },
    })
  ).state;
  console.log(`  ${turn.slot} ${turn.kind} -> ${unitId}`);
}

assert(state.phase === "done", "draft finishes");
assert(state.picks.p1.length === 2, "p1 has two picks");
assert(state.picks.p2.length === 2, "p2 has two picks");
assert(state.bans.units.length === 4, "2 random + 2 interactive bans");

console.log("turn enforcement…");
const bad = await fetch(`${BASE}/api/rooms/${code}/action`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-player-token": guestToken },
  body: JSON.stringify({ type: "reset" }),
});
assert(bad.status === 400, "guest cannot reset (host only)");

console.log("rematch…");
state = (
  await call(`/api/rooms/${code}/action`, {
    method: "POST",
    token: hostToken,
    body: { type: "reset" },
  })
).state;
assert(state.phase === "lobby", "reset returns to lobby");

console.log("pages…");
for (const path of ["/", `/room/${code}`]) {
  const response = await fetch(`${BASE}${path}`);
  assert(response.status === 200, `${path} renders (${response.status})`);
}

console.log("\nOK — full draft completed, rematch resets, pages render.");
