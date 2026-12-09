import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCompetition, decodeRoundSummary, type TeamDefinition } from '../src/gameplay/competition.ts';

const teams: TeamDefinition[] = [
  { team: 0, name: 'Red', constructor: 'Rally' },
  { team: 1, name: 'Blue', constructor: 'Muscle' },
  { team: 2, name: 'Green', constructor: 'Rally' },
];
const driver = { id: 'local:0', name: 'Driver' };
const passenger = { id: 'peer:7:0', name: 'Passenger' };
function fixture() {
  const competition = createCompetition();
  competition.begin(1, teams, [100, 0, 0]);
  return competition;
}

test('round facts use point deltas, elapsed simulation and the player actually driving', () => {
  const competition = fixture();
  const sample = { team: 0, alive: true, speedMps: 10, burnS: 2.3, driver, occupants: [driver, passenger] };
  competition.sample([sample], 0.5);
  competition.sample([{ ...sample, alive: false }], 0.5);
  for (const dt of [NaN, Infinity, -1, 0, 5]) competition.sample([sample], dt);
  competition.burn(0, driver, 2.45);
  const summary = competition.finish(4, [150, 0, 0], 0);
  assert.ok(summary);
  const red = summary.teams.find((team) => team.team === 0);
  assert.equal(red?.points, 50);
  assert.equal(red?.topSpeedKmh, 36);
  assert.equal(red?.distanceM, 5);
  assert.equal(red?.survivalS, 0.5);
  assert.equal(red?.longestBurnS, 2.45);
  assert.equal(summary.players.find((player) => player.id === driver.id)?.distanceM, 5);
  assert.equal(summary.players.find((player) => player.id === passenger.id)?.distanceM, 0);
  assert.equal(summary.players.find((player) => player.id === passenger.id)?.survivalS, 0.5);
  assert.equal(red?.accuracy, null);
});

test('session constructor standings accumulate once per completed round', () => {
  const competition = fixture();
  const first = competition.finish(10, [150, 0, 30], 1);
  assert.ok(first);
  assert.deepEqual(first.constructors, [
    { name: 'Rally', points: 33, wins: 0, rounds: 1 },
    { name: 'Muscle', points: 25, wins: 1, rounds: 1 },
  ]);
  assert.equal(competition.finish(99, [999, 999, 999], 0), first, 'finish is idempotent');
  competition.begin(2, teams, [150, 0, 30]);
  const second = competition.finish(10, [180, 20, 40], 0);
  assert.ok(second);
  assert.deepEqual(second.constructors, [
    { name: 'Rally', points: 73, wins: 1, rounds: 2 },
    { name: 'Muscle', points: 43, wins: 1, rounds: 2 },
  ]);
  competition.begin(1, teams, [0, 0, 0]);
  const reset = competition.finish(1, [0, 0, 0], 0);
  assert.equal(reset?.constructors[0]?.rounds, 1, 'a new session starts a new championship');
});

test('a replacement authority continues validated championship totals without copying unfinished counters', () => {
  const oldAuthority = fixture();
  oldAuthority.shot(0, driver);
  const first = oldAuthority.finish(10, [150, 0, 30], 1);
  const received = decodeRoundSummary(first);
  assert.ok(received);
  const replacement = createCompetition(received);
  replacement.begin(2, teams, [150, 0, 30]);
  replacement.shot(0, driver);
  const second = replacement.finish(10, [180, 20, 40], 0);
  assert.ok(second);
  assert.equal(
    second.teams.find((team) => team.team === 0)?.shots,
    1,
    'round facts count only the replacement round',
  );
  assert.deepEqual(second.constructors, [
    { name: 'Rally', points: 73, wins: 1, rounds: 2 },
    { name: 'Muscle', points: 43, wins: 1, rounds: 2 },
  ]);
  assert.equal(first?.constructors[0]?.points, 33, 'seeding does not mutate the received report');
  replacement.begin(1, teams, [0, 0, 0]);
  const freshMatch = replacement.finish(1, [0, 0, 0], 0);
  assert.equal(freshMatch?.constructors[0]?.rounds, 1);
});

test('accuracy counts the measured shots', () => {
  const competition = fixture();
  for (let shot = 0; shot < 10; shot++) competition.shot(0, driver);
  for (let hit = 0; hit < 5; hit++) competition.hit(0, driver);
  const result = competition.finish(10, [100, 0, 0], 0);
  assert.ok(result);
  assert.equal(result.teams[0]?.accuracy, 50);
});

test('room summary decoding rebuilds bounded fields and rejects corrupt or unrelated teams', () => {
  const competition = fixture();
  competition.shot(0, driver);
  competition.hit(0, driver);
  const summary = competition.finish(10, [100, 0, 0], 0);
  assert.ok(summary);
  assert.deepEqual(decodeRoundSummary({ ...summary, unwanted: 'ignored' }), summary);
  assert.equal(decodeRoundSummary({ ...summary, duration: Infinity }), null);
  assert.equal(decodeRoundSummary({ ...summary, teams: Array(9).fill(summary.teams[0]) }), null);
  assert.equal(decodeRoundSummary({ ...summary, players: [{ ...summary.players[0], team: 7 }] }), null);
  assert.equal(
    decodeRoundSummary({ ...summary, teams: summary.teams.map((row) => ({ ...row, name: 'x'.repeat(65) })) }),
    null,
  );
  assert.equal(
    decodeRoundSummary({ ...summary, teams: summary.teams.map((row) => ({ ...row, hits: 100 })) }),
    null,
  );
  assert.throws(() => competition.begin(3, [teams[0]!, teams[0]!], []), /Duplicate/);
});

test('the game declares no metrics: nothing about rounds, scores or players is collected', () => {
  const manifest: unknown = JSON.parse(readFileSync(new URL('../zirbel.json', import.meta.url), 'utf8'));
  assert.ok(manifest && typeof manifest === 'object');
  assert.ok(!('metrics' in manifest), 'zirbel.json defines no metrics');
  for (const file of ['../src/competition.ts', '../src/net/host.ts', '../src/flow.ts']) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\.metric\(|localStorage\.setItem\([^)]*record/, file);
  }
});
