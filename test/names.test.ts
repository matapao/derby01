// Nobody chooses a name, and nothing names a player: a player is what their screen's seat is called, counted from
// its member's number in the space (P3), with a letter for that screen's second player and on (P3b). The tags over
// the cars and the kill feed use the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localName, playerName, playerTag, seatLabel } from '../src/net/protocol.ts';

test("a screen's first player has the seat's name, the others a letter after it", () => {
  assert.equal(playerName('P3', 0), 'P3');
  assert.equal(playerName('P3', 1), 'P3b');
  assert.equal(playerName('P3', 2), 'P3c');
  assert.equal(playerName('', 1), '', 'no seat: no name');
});

test('a seat is called after its member number, as every screen calls it', () => {
  for (const seat of [1, 3, 19, 21, 100, 253]) {
    assert.equal(seatLabel(seat), `P${seat}`, String(seat));
    assert.equal(playerTag(seatLabel(seat), 0), `P${seat}`, 'the short form is the same');
  }
  for (const seat of [0, -1, 1.5, 254, 255, Number.NaN])
    assert.equal(seatLabel(seat), '', 'no member: no name');
});

test('the short form is the name: a player is only ever counted', () => {
  for (const [seat, i] of [
    [3, 0],
    [3, 1],
    [12, 3],
  ] as const)
    assert.equal(playerTag(seatLabel(seat), i), playerName(seatLabel(seat), i));
});

test('offline, the players on a screen are counted in the order they sit', () => {
  assert.deepEqual([0, 1, 2, 3].map(localName), ['P1', 'P2', 'P3', 'P4']);
  assert.equal(playerTag(localName(1), 0), 'P2');
});
