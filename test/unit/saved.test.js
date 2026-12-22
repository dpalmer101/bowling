import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeBackup, readBackup } from '../../site/js/core/backup.js';
import { cleanSettings } from '../../site/js/core/settings.js';

const game = { id: 5, theme: 'classic', bumpers: false, frames: [...Array.from({ length: 9 }, () => [0]), [0, 0, 0]] };

test('a backup reads back the same', () => assert.deepEqual(readBackup(makeBackup([game])), [game]));

test('a backup drops damaged games and refuses other files', () => {
  assert.deepEqual(readBackup(makeBackup([game, null, { ...game, id: -1 }, { ...game, frames: [] }])), [game]);
  for (const text of ['', 'null', '[]', '{"format":"other"}', '{"format":"bowling-stats","version":2,"games":[]}']) assert.equal(readBackup(text), null, text);
});

test('settings keep what is valid and replace what is not', () => {
  const themes = ['classic', 'arcade'];
  const fresh = cleanSettings(null, themes);
  assert.deepEqual(fresh, { sound: true, buttons: false, timed: true, calm: null, theme: 'classic', players: [{ name: '', bumpers: false }] });
  const mixed = cleanSettings({ sound: false, timed: 'no', theme: 'nope', players: [{ name: 'x'.repeat(50), bumpers: 1 }, 3, ...Array(9).fill({})], extra: 1 }, themes);
  assert.deepEqual([mixed.sound, mixed.timed, mixed.theme, mixed.players.length, mixed.players[0].name.length, mixed.players[0].bumpers, 'extra' in mixed], [false, true, 'classic', 6, 12, false, false]);
});
