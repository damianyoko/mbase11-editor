// Analyzes a captured SysEx dump produced after running send-mapping-test.js.
// Identifies which pair index in the dump corresponds to which named parameter
// by matching captured pair values against expected internal values.
//
// usage: node analyze-mapping.js <mapping_capture.json>

import { readFileSync } from 'node:fs';
import { decode } from '../js/codec.js';
import { TESTS } from './send-mapping-test.js';

const fixturePath = process.argv[2];
if (!fixturePath) {
  console.error('usage: node analyze-mapping.js <mapping_capture.json>');
  process.exit(1);
}

const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'));
const result = decode(fixture.bytes);
if (!result.ok) {
  console.error(`decode failed: ${result.error}`);
  process.exit(1);
}

const { paramValues, trailingByte, slot } = result.state;

console.log(`Slot: ${slot}`);
console.log(`Trailing byte: ${trailingByte}`);
console.log(`\nPair values in dump:`);
paramValues.forEach((v, i) => {
  console.log(`  [${String(i).padStart(2)}] ${String(v).padStart(3)}`);
});

// For each test, find the pair index whose value most closely matches the
// expected internal value. Continuous params: expected ≈ cc * 2 (±2 tolerance).
// Toggles: matched after continuous via process of elimination.
const claimed = new Set();
const mapping = [];

const continuousTests = TESTS.filter(t => !t.name.includes('toggle') && !t.name.match(/\(on|off\)/));
for (const t of continuousTests) {
  const expected = t.value * 2;
  let bestIdx = -1;
  let bestDiff = Infinity;
  for (let i = 0; i < paramValues.length; i++) {
    if (claimed.has(i)) continue;
    const diff = Math.abs(paramValues[i] - expected);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  if (bestIdx >= 0 && bestDiff <= 4) {
    claimed.add(bestIdx);
    mapping.push({ pairIndex: bestIdx, cc: t.cc, name: t.name, value: paramValues[bestIdx], expected, diff: bestDiff });
  } else {
    mapping.push({ pairIndex: null, cc: t.cc, name: t.name, value: null, expected, note: 'no good match' });
  }
}

// Toggles: by elimination. LFO Sync was sent OFF (0) — pair value should be 0.
// LFO One Shot was sent ON (64) — pair value should be a "toggle on" state.
const unclaimed = paramValues
  .map((v, i) => ({ i, v }))
  .filter(({ i }) => !claimed.has(i));

const lfoSyncTest = TESTS.find(t => t.cc === 120);
const lfoOneShotTest = TESTS.find(t => t.cc === 123);

const syncCandidate = unclaimed.find(({ v }) => v === 0);
if (syncCandidate) {
  claimed.add(syncCandidate.i);
  mapping.push({ pairIndex: syncCandidate.i, cc: 120, name: lfoSyncTest.name, value: 0, expected: 0, diff: 0 });
}

const remainingUnclaimed = unclaimed.filter(({ i }) => !claimed.has(i));
// LFO One Shot's "on" value: heuristic — pair with smallest non-zero unmapped value.
// (We don't know its internal representation, but we sent it last and it's a toggle.)
if (remainingUnclaimed.length >= 1) {
  // Pick the unclaimed pair whose value is LEAST likely to be a "natural" residual
  // value (i.e. probably 64 or some power-of-2-ish toggle representation).
  const oneShotCandidate = remainingUnclaimed[0]; // first remaining
  // We can't reliably auto-detect; flag it for manual confirmation
  mapping.push({
    pairIndex: oneShotCandidate.i,
    cc: 123,
    name: lfoOneShotTest.name,
    value: oneShotCandidate.v,
    expected: '?',
    note: 'best guess — confirm against device',
  });
  claimed.add(oneShotCandidate.i);
}

const stillUnclaimed = paramValues
  .map((v, i) => ({ i, v }))
  .filter(({ i }) => !claimed.has(i));

console.log('\n=== Inferred mapping (continuous + toggle-off identified by value) ===');
mapping
  .filter(m => m.pairIndex != null)
  .sort((a, b) => a.pairIndex - b.pairIndex)
  .forEach(m => {
    const exp = typeof m.expected === 'number' ? `expected ${m.expected}` : m.expected;
    console.log(
      `  pair[${String(m.pairIndex).padStart(2)}] = ${String(m.value).padStart(3)}  ->  CC ${m.cc} ${m.name}  (${exp}${m.diff != null ? `, diff ${m.diff}` : ''})${m.note ? ', ' + m.note : ''}`
    );
  });

if (stillUnclaimed.length > 0) {
  console.log(`\n=== Unclaimed pair(s) — likely globals not in CC table ===`);
  stillUnclaimed.forEach(({ i, v }) => {
    console.log(`  pair[${String(i).padStart(2)}] = ${v}`);
  });
}
console.log(`\n=== Trailing byte ===`);
console.log(`  ${trailingByte}  (likely another global; LFO Wave / X-Trig Level / checksum / etc.)`);

// Generate suggested PARAM_ORDER
console.log('\n=== Suggested PARAM_ORDER for codec.js ===');
const order = new Array(17).fill(null);
mapping
  .filter(m => m.pairIndex != null)
  .forEach(m => {
    const key = m.name.replace(/\s+\(.*\)/, '').replace(/\s+/g, '').replace(/^./, c => c.toLowerCase());
    order[m.pairIndex] = key;
  });
const orderJson = order.map((k, i) => k ?? `unknown${i}`);
console.log(JSON.stringify(orderJson, null, 2));
