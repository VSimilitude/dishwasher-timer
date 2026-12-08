// Tests for the pure logic in index.html (the block between BEGIN LOGIC / END LOGIC).
// Run: node test.mjs   — fixed to America/New_York so the DST cases are real.
process.env.TZ = 'America/New_York';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const code = html.split('// ===== BEGIN LOGIC')[1].split('// ===== END LOGIC')[0].replace(/^[^\n]*\n/, '');
const { compute, overrideFromTimes, normalizeSettings, DEFAULTS } =
  new Function(code + '\nreturn {compute, overrideFromTimes, normalizeSettings, DEFAULTS};')();

const MIN = 60e3, H = 60 * MIN;
const at = s => new Date(s).getTime();               // local time, e.g. '2026-12-08T21:30'
const hhmm = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const day = t => new Date(t).toDateString().slice(0, 3);
const D = DEFAULTS;

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log('  ok   ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
function eq(a, b, what) { if (a !== b) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }
function expect(r, o) {
  if ('state' in o) eq(r.state, o.state, 'state');
  if ('n' in o) eq(r.primary && r.primary.n, o.n, 'primary.n');
  if ('finish' in o) eq(`${day(r.primary.finish)} ${hhmm(r.primary.finish)}`, o.finish, 'primary.finish');
  if ('target' in o) eq(`${day(r.target.latest)} ${hhmm(r.target.earliest)}-${hhmm(r.target.latest)}`, o.target, 'target');
  if ('validFor' in o) eq(r.validFor, o.validFor, 'validFor');
  if ('spare' in o) eq(r.spare, o.spare, 'spare');
  if ('early' in o) eq(r.early, o.early, 'early');
  if ('altN' in o) eq(r.alt ? r.alt.n : null, o.altN, 'alt.n');
  if ('altWait' in o) eq(r.alt && r.alt.wait, o.altWait, 'alt.wait');
  if ('skipped' in o) eq(r.skipped ? hhmm(r.skipped.startNowFinish) : null, o.skipped, 'skipped.startNowFinish');
  if ('override' in o) eq(!!r.target.override, o.override, 'target.override');
  if ('expired' in o) eq(r.overrideExpired, o.expired, 'overrideExpired');
}
const run = (iso, o, s = D, ov = null) => expect(compute(typeof iso === 'number' ? iso : at(iso), s, ov), o);

console.log('Sanity examples (Tue 2026-12-08, defaults)');
check('Tue 21:30 -> GOOD 8 h, finishes Wed 7:20, good for 20 min', () =>
  run('2026-12-08T21:30', { state: 'GOOD', n: 8, finish: 'Wed 07:20', target: 'Wed 07:00-07:50', validFor: 20 * MIN, altN: null }));
check('Tue 21:55 -> BUFFER 8 h (7:45, 5 min spare), alt 7 h wait 15:00', () =>
  run('2026-12-08T21:55', { state: 'BUFFER', n: 8, finish: 'Wed 07:45', spare: 5 * MIN, altN: 7, altWait: 15 * MIN }));
check('Tue 22:05 -> WAIT 7 h (6:55), wait 5:00', () =>
  run('2026-12-08T22:05', { state: 'WAIT', n: 7, finish: 'Wed 06:55', early: 5 * MIN, altN: 7, altWait: 5 * MIN }));
check('Fri 21:30 -> Saturday 6:30-7:15, WAIT 7 h (6:20), wait 10:00', () =>
  run('2026-12-11T21:30', { state: 'WAIT', n: 7, finish: 'Sat 06:20', target: 'Sat 06:30-07:15', altWait: 10 * MIN }));
check('Tue 6:30 -> today missed (start now ends 8:20), Wed, 12 h, wait 10:40:00', () =>
  run('2026-12-08T06:30', { state: 'WAIT', n: 12, finish: 'Tue 20:20', target: 'Wed 07:00-07:50', skipped: '08:20', altWait: 10 * H + 40 * MIN }));

console.log('Boundaries (Tue night -> Wed 7:00-7:50, buffered 7:40)');
check('1 s before earliest -> WAIT 8 h, wait 0:01', () =>
  run(at('2026-12-08T21:10') - 1000, { state: 'WAIT', n: 8, altWait: 1000 }));
check('finish exactly at earliest -> GOOD 8 h, good for 40 min', () =>
  run('2026-12-08T21:10', { state: 'GOOD', n: 8, finish: 'Wed 07:00', validFor: 40 * MIN }));
check('finish exactly at buffered latest -> still GOOD, 0 left', () =>
  run('2026-12-08T21:50', { state: 'GOOD', n: 8, finish: 'Wed 07:40', validFor: 0 }));
check('1 s past buffered latest -> BUFFER', () =>
  run(at('2026-12-08T21:50') + 1000, { state: 'BUFFER', n: 8, spare: 10 * MIN - 1000, altN: 7 }));
check('finish exactly at latest -> BUFFER, 0 spare', () =>
  run('2026-12-08T22:00', { state: 'BUFFER', n: 8, finish: 'Wed 07:50', spare: 0, altN: 7, altWait: 10 * MIN }));
check('1 s past latest -> WAIT 7 h', () =>
  run(at('2026-12-08T22:00') + 1000, { state: 'WAIT', n: 7, altWait: 10 * MIN - 1000 }));

console.log('Same-day and weekend windows');
check('Tue 5:05 -> today, WAIT start now (6:55), wait 5:00', () =>
  run('2026-12-08T05:05', { state: 'WAIT', n: 0, finish: 'Tue 06:55', target: 'Tue 07:00-07:50', altWait: 5 * MIN, skipped: null }));
check('Tue 5:00 -> today, BUFFER 1 h (7:50), alt start now in 10:00', () =>
  run('2026-12-08T05:00', { state: 'BUFFER', n: 1, spare: 0, altN: 0, altWait: 10 * MIN }));
check('Tue 5:20 -> GOOD start now', () =>
  run('2026-12-08T05:20', { state: 'GOOD', n: 0, finish: 'Tue 07:10' }));
check('Tue 7:10 (inside window) -> today reported missed, target Wed', () =>
  run('2026-12-08T07:10', { target: 'Wed 07:00-07:50', skipped: '09:00' }));
check('Tue 8:00 (window over) -> no missed note', () =>
  run('2026-12-08T08:00', { target: 'Wed 07:00-07:50', skipped: null }));
check('Fri 22:30 -> Sat, 7 h would be 7:20 (too late) -> WAIT 6 h', () =>
  run('2026-12-11T22:30', { state: 'WAIT', n: 6, finish: 'Sat 06:20', altWait: 10 * MIN }));
check('Fri 21:50 -> Sat GOOD 7 h (6:40)', () =>
  run('2026-12-11T21:50', { state: 'GOOD', n: 7, finish: 'Sat 06:40', validFor: 25 * MIN }));
check('Sat 4:50 -> Sat window today, GOOD start now', () =>
  run('2026-12-12T04:50', { state: 'GOOD', n: 0, target: 'Sat 06:30-07:15' }));
check('Sat 21:30 -> Sun 8:00-8:50, GOOD 9 h (8:20)', () =>
  run('2026-12-12T21:30', { state: 'GOOD', n: 9, finish: 'Sun 08:20', target: 'Sun 08:00-08:50' }));
check('Sat 21:00 -> Sun, BUFFER 10 h (8:50, 0 spare), alt 9 h wait 10:00', () =>
  run('2026-12-12T21:00', { state: 'BUFFER', n: 10, spare: 0, altN: 9, altWait: 10 * MIN }));
check('Sun 21:30 -> Mon 7:00-7:50, GOOD 8 h', () =>
  run('2026-12-13T21:30', { state: 'GOOD', n: 8, finish: 'Mon 07:20', target: 'Mon 07:00-07:50' }));
check('Sat 7:30 (Sat window over) -> Sun window, 12 h long wait', () =>
  run('2026-12-12T07:30', { state: 'WAIT', n: 12, target: 'Sun 08:00-08:50', skipped: null }));

console.log('Max delay too short');
check('maxDelay 4, Tue 21:30 -> WAIT 4 h (3:20), wait 3:40:00', () =>
  run('2026-12-08T21:30', { state: 'WAIT', n: 4, finish: 'Wed 03:20', altWait: 3 * H + 40 * MIN }, { ...D, maxDelay: 4 }));
check('maxDelay 0, Tue 21:30 -> WAIT start now, long wait', () =>
  run('2026-12-08T21:30', { state: 'WAIT', n: 0, altWait: 7 * H + 40 * MIN }, { ...D, maxDelay: 0 }));

console.log('Custom settings');
check('run 2:00, buffer 0, Tue 21:20 -> GOOD 8 h finishing 7:20, good for 30 min', () =>
  run('2026-12-08T21:20', { state: 'GOOD', n: 8, validFor: 30 * MIN }, { ...D, runMin: 120, bufferMin: 0 }));
check('garbage settings fall back to defaults', () => {
  const s = normalizeSettings({ runMin: 'x', maxDelay: 99, bufferMin: '', windows: { weekday: { start: '25:00', end: 'nope' } } });
  eq(JSON.stringify(s), JSON.stringify(normalizeSettings(null)), 'settings');
});
check('edited Mon-Fri window is used', () =>
  run('2026-12-08T21:30', { state: 'GOOD', n: 8, target: 'Wed 07:15-07:45' },
    { ...D, windows: { ...D.windows, weekday: { start: '07:15', end: '07:45' } } }));

console.log('Override');
check('overrideFromTimes: later today, earliest defaults to -50 min', () => {
  const o = overrideFromTimes(at('2026-12-08T12:00'), '19:30');
  eq(`${day(o.earliest)} ${hhmm(o.earliest)}-${hhmm(o.latest)}`, 'Tue 18:40-19:30', 'window');
});
check('overrideFromTimes: time already passed today -> tomorrow', () => {
  const o = overrideFromTimes(at('2026-12-08T20:00'), '19:50');
  eq(`${day(o.latest)} ${hhmm(o.earliest)}-${hhmm(o.latest)}`, 'Wed 19:00-19:50', 'window');
});
check('overrideFromTimes: just after midnight, earliest the evening before', () => {
  const o = overrideFromTimes(at('2026-12-08T20:00'), '00:30');
  eq(`${day(o.earliest)} ${hhmm(o.earliest)} / ${day(o.latest)} ${hhmm(o.latest)}`, 'Tue 23:40 / Wed 00:30', 'window');
});
check('overrideFromTimes: explicit earliest kept', () => {
  const o = overrideFromTimes(at('2026-12-08T20:00'), '09:00', '08:00');
  eq(`${day(o.latest)} ${hhmm(o.earliest)}-${hhmm(o.latest)}`, 'Wed 08:00-09:00', 'window');
});
check('override replaces the default window -> GOOD 5 h at 18:50', () => {
  const now = at('2026-12-08T12:00');
  expect(compute(now, D, overrideFromTimes(now, '19:30')), { state: 'GOOD', n: 5, finish: 'Tue 18:50', override: true, target: 'Tue 18:40-19:30' });
});
check('override next morning 9:00 from Tue 21:30 -> GOOD 9 h (8:20)', () => {
  const now = at('2026-12-08T21:30');
  expect(compute(now, D, overrideFromTimes(now, '09:00')), { state: 'GOOD', n: 9, finish: 'Wed 08:20', override: true });
});
check('override that cannot be met -> MISSED', () => {
  const now = at('2026-12-08T19:00');
  expect(compute(now, D, overrideFromTimes(now, '19:50')), { state: 'MISSED', skipped: '20:50', override: true });
});
check('override exactly at its latest end -> still active (MISSED), not expired', () => {
  const ov = overrideFromTimes(at('2026-12-08T12:00'), '19:30');
  expect(compute(ov.latest, D, ov), { state: 'MISSED', expired: false, override: true });
});
check('override 1 s past its latest end -> expired, default window used', () => {
  const ov = overrideFromTimes(at('2026-12-08T12:00'), '19:30');
  expect(compute(ov.latest + 1000, D, ov), { expired: true, override: false, target: 'Wed 07:00-07:50' });
});
check('stale override from days ago -> expired', () => {
  const ov = overrideFromTimes(at('2026-12-01T12:00'), '19:30');
  expect(compute(at('2026-12-08T21:30'), D, ov), { expired: true, state: 'GOOD', n: 8 });
});

console.log('DST (America/New_York)');
check('spring forward: Sat 2026-03-07 21:30 EST -> Sun 8:00 EDT, GOOD 8 h at 8:20 (one hour less elapsed)', () =>
  run('2026-03-07T21:30', { state: 'GOOD', n: 8, finish: 'Sun 08:20', target: 'Sun 08:00-08:50' }));
check('spring forward: Sat 12:00 -> WAIT 12 h, real wait 5:10:00', () =>
  run('2026-03-07T12:00', { state: 'WAIT', n: 12, altWait: 5 * H + 10 * MIN }));
check('fall back: Sat 2026-10-31 21:30 EDT -> Sun 8:00 EST, GOOD 10 h at 8:20', () =>
  run('2026-10-31T21:30', { state: 'GOOD', n: 10, finish: 'Sun 08:20', target: 'Sun 08:00-08:50' }));
check('fall back: window is 50 real minutes wide', () => {
  const r = compute(at('2026-10-31T21:30'), D, null);
  eq(r.target.latest - r.target.earliest, 50 * MIN, 'width');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
