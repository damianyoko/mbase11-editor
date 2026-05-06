import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  encode,
  decode,
  NUM_PARAM_PAIRS,
  SYSEX_MESSAGE_LENGTH,
  SYSEX_BEGIN,
  SYSEX_END,
  JOMOX_MANUFACTURER_ID,
  COMMAND_PRESET_DUMP,
  PRODUCT_CODE_MBASE11,
} from '../js/codec.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const sampleState = () => ({
  slot: 5,
  paramValues: [
    255, 221, 123, 87, 154, 0, 1, 255, 5, 164, 177, 156, 96, 63, 56, 41, 41,
  ],
  trailingByte: 0,
});

test('encode produces correct length', () => {
  const bytes = encode(sampleState());
  assert.equal(bytes.length, SYSEX_MESSAGE_LENGTH);
  assert.equal(SYSEX_MESSAGE_LENGTH, 41);
});

test('encode produces valid header', () => {
  const bytes = encode(sampleState());
  assert.equal(bytes[0], SYSEX_BEGIN);
  assert.equal(bytes[1], JOMOX_MANUFACTURER_ID);
  assert.equal(bytes[2], COMMAND_PRESET_DUMP);
  assert.equal(bytes[3], PRODUCT_CODE_MBASE11);
  assert.equal(PRODUCT_CODE_MBASE11, 0x58);
});

test('encode produces valid footer', () => {
  const bytes = encode(sampleState());
  assert.equal(bytes[bytes.length - 1], SYSEX_END);
});

test('encode preserves slot number', () => {
  const bytes = encode({ ...sampleState(), slot: 42 });
  assert.equal(bytes[4], 42);
});

test('NUM_PARAM_PAIRS equals 17', () => {
  assert.equal(NUM_PARAM_PAIRS, 17);
});

test('round-trips arbitrary state', () => {
  const original = sampleState();
  const result = decode(encode(original));
  assert.equal(result.ok, true);
  assert.deepEqual(result.state, original);
});

test('round-trips minimum values (all zeros)', () => {
  const minState = {
    slot: 0,
    paramValues: new Array(NUM_PARAM_PAIRS).fill(0),
    trailingByte: 0,
  };
  const result = decode(encode(minState));
  assert.equal(result.ok, true);
  assert.deepEqual(result.state, minState);
});

test('round-trips maximum values', () => {
  const maxState = {
    slot: 109,
    paramValues: new Array(NUM_PARAM_PAIRS).fill(255),
    trailingByte: 127,
  };
  const result = decode(encode(maxState));
  assert.equal(result.ok, true);
  assert.deepEqual(result.state, maxState);
});

test('round-trips boundary values around bit-7 threshold', () => {
  const state = {
    slot: 0,
    paramValues: [
      127, 128, 129, 254, 0, 1, 126, 130, 200, 50, 75, 100, 125, 175, 225, 240, 255,
    ],
    trailingByte: 64,
  };
  const result = decode(encode(state));
  assert.equal(result.ok, true);
  assert.deepEqual(result.state, state);
});

test('encoded body bytes use only valid SysEx data range (0..127)', () => {
  const state = {
    slot: 109,
    paramValues: new Array(NUM_PARAM_PAIRS).fill(255),
    trailingByte: 127,
  };
  const bytes = encode(state);
  for (let i = 1; i < bytes.length - 1; i++) {
    assert.ok(
      bytes[i] >= 0 && bytes[i] <= 127,
      `byte ${i} out of range: ${bytes[i]}`
    );
  }
});

test('decode rejects wrong length', () => {
  const result = decode([SYSEX_BEGIN, SYSEX_END]);
  assert.equal(result.ok, false);
  assert.match(result.error, /41 bytes/);
});

test('decode rejects wrong manufacturer ID', () => {
  const bytes = encode(sampleState());
  bytes[1] = 0x32;
  const result = decode(bytes);
  assert.equal(result.ok, false);
  assert.match(result.error, /manufacturer/i);
});

test('decode rejects wrong command byte', () => {
  const bytes = encode(sampleState());
  bytes[2] = 0x7E;
  const result = decode(bytes);
  assert.equal(result.ok, false);
  assert.match(result.error, /command/i);
});

test('decode rejects wrong product code', () => {
  const bytes = encode(sampleState());
  bytes[3] = 0x57;
  const result = decode(bytes);
  assert.equal(result.ok, false);
  assert.match(result.error, /product/i);
});

test('decode rejects missing F0 header', () => {
  const bytes = encode(sampleState());
  bytes[0] = 0x00;
  const result = decode(bytes);
  assert.equal(result.ok, false);
  assert.match(result.error, /F0/i);
});

test('decode rejects missing F7 footer', () => {
  const bytes = encode(sampleState());
  bytes[bytes.length - 1] = 0x00;
  const result = decode(bytes);
  assert.equal(result.ok, false);
  assert.match(result.error, /F7/i);
});

test('decode handles array-like inputs', () => {
  const bytes = encode(sampleState());
  const arrayLike = { length: bytes.length };
  for (let i = 0; i < bytes.length; i++) arrayLike[i] = bytes[i];
  const result = decode(arrayLike);
  assert.equal(result.ok, true);
  assert.equal(result.state.paramValues[0], 255);
});

test('encode rejects out-of-range param values', () => {
  const s = sampleState();
  s.paramValues[0] = 256;
  assert.throws(() => encode(s), /0\.\.255/);
  s.paramValues[0] = -1;
  assert.throws(() => encode(s), /0\.\.255/);
});

test('encode rejects out-of-range slot', () => {
  assert.throws(() => encode({ ...sampleState(), slot: 128 }), /0\.\.127/);
  assert.throws(() => encode({ ...sampleState(), slot: -1 }), /0\.\.127/);
});

test('encode rejects out-of-range trailingByte', () => {
  assert.throws(() => encode({ ...sampleState(), trailingByte: 128 }), /0\.\.127/);
  assert.throws(() => encode({ ...sampleState(), trailingByte: -1 }), /0\.\.127/);
});

test('encode rejects wrong-length paramValues', () => {
  const s = sampleState();
  s.paramValues = [1, 2, 3];
  assert.throws(() => encode(s), new RegExp(`length ${NUM_PARAM_PAIRS}`));
});

test('encode rejects null/undefined state', () => {
  assert.throws(() => encode(null), /object/);
  assert.throws(() => encode(undefined), /object/);
});

// --- Fixture-based tests ----------------------------------------------------

test('decodes real captured fixture (first_capture.json)', () => {
  const path = join(__dirname, 'fixtures', 'first_capture.json');
  const fixture = JSON.parse(readFileSync(path, 'utf8'));
  const result = decode(fixture.bytes);
  assert.equal(result.ok, true, `decode failed: ${result.error}`);
  assert.equal(result.state.slot, 1);
  assert.equal(result.state.paramValues.length, NUM_PARAM_PAIRS);
});

test('round-trips real captured fixture exactly', () => {
  const path = join(__dirname, 'fixtures', 'first_capture.json');
  const fixture = JSON.parse(readFileSync(path, 'utf8'));
  const decoded = decode(fixture.bytes);
  assert.equal(decoded.ok, true);
  const re_encoded = encode(decoded.state);
  assert.deepEqual(re_encoded, fixture.bytes);
});
