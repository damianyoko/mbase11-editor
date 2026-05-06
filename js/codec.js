// SysEx codec for the Jomox MBase 11 preset dump format.
//
// Environment-agnostic: works in Node and Max [v8]. Operates on plain arrays
// of numbers. No Buffer, no Uint8Array, no Node-only APIs.
//
// Wire format empirically verified against real hardware (2026-05-06):
//   F0 31 7F 58 <slot> <d0> <d1> ... ×17 ... <trailing> F7   (41 bytes total)
//
// Discrepancies vs. the Jomox MBase 11 manual (section 5.3):
//   - Manual says product code is 0x57 → ACTUAL: 0x58
//   - Manual says 16-byte (16-pair) preset → ACTUAL: 17 pairs + 1 trailing byte
// The extra pair and trailing byte hold parameters that are not documented in
// the CC table (5.1) — likely globals such as X-Trig Level / LFO Wave / etc.
// Names for the 17 pairs and trailing byte are TBD pending ground-truth
// readings off the device's display. Until then the codec exposes raw
// paramValues[0..16] + trailingByte and does not impose names.

export const SYSEX_BEGIN = 0xF0;
export const SYSEX_END = 0xF7;
export const JOMOX_MANUFACTURER_ID = 0x31;
export const COMMAND_PRESET_DUMP = 0x7F;
export const PRODUCT_CODE_MBASE11 = 0x58;

export const NUM_PARAM_PAIRS = 17;

// Pair index -> parameter name. Empirically verified against real hardware
// (2026-05-06) by sending distinctive CC values and capturing dumps.
//
// 13 of 16 CC params landed cleanly with internal mapping `value = cc * 2`.
// The 3 missing CCs (GateTime CC114, LFOSync CC120, LFOOneShot CC123) were
// not observed at any pair index — the device almost certainly does not
// store them in per-preset dumps. They still respond to live CCs fine.
//
// Pair[0], [1], [7], [16] and trailingByte hold values not mapped to any CC:
// likely some combination of LFO Wave, Pitch Mode, Split Mode, X-Trig Level,
// X-Trig On/Off, and an internal counter. Confirmed unchanged across test
// runs except [1] which incremented by 12 on each Store (likely save-count).
export const PARAM_ORDER = Object.freeze([
  'unknown0',      // [ 0] not from CC table
  'unknown1',      // [ 1] increments on Store, possibly a counter
  'metalNoise',    // [ 2] CC 115
  'compression',   // [ 3] CC 113
  'volume',        // [ 4] CC 117
  'lfoIntensity',  // [ 5] CC 121
  'lfoRate',       // [ 6] CC 122
  'unknown7',      // [ 7] not from CC table (possibly GateTime, unverified)
  'eq',            // [ 8] CC 107
  'attack',        // [ 9] CC 106
  'noise',         // [10] CC 105
  'pulse',         // [11] CC 104
  'harmonics',     // [12] CC 103
  'decay',         // [13] CC 102
  'pitch',         // [14] CC 101
  'tune',          // [15] CC 100
  'unknown16',     // [16] not from CC table
]);

// CC number -> parameter name. Used by the M4L plugin to emit CC for a given
// param change. All 16 CCs present, regardless of whether they appear in
// preset dumps.
export const CC_TO_PARAM = Object.freeze({
  100: 'tune',
  101: 'pitch',
  102: 'decay',
  103: 'harmonics',
  104: 'pulse',
  105: 'noise',
  106: 'attack',
  107: 'eq',
  113: 'compression',
  114: 'gateTime',
  115: 'metalNoise',
  117: 'volume',
  120: 'lfoSync',
  121: 'lfoIntensity',
  122: 'lfoRate',
  123: 'lfoOneShot',
});

export const PARAM_TO_CC = Object.freeze(
  Object.fromEntries(Object.entries(CC_TO_PARAM).map(([cc, name]) => [name, Number(cc)]))
);

export const SYSEX_MESSAGE_LENGTH =
  1 /* F0 */ + 4 /* manuf+cmd+prod+slot */ + NUM_PARAM_PAIRS * 2 + 1 /* trailing */ + 1 /* F7 */;
// = 41

export function encode(state) {
  if (state === null || typeof state !== 'object') {
    throw new Error('encode: state must be an object');
  }
  const { slot, paramValues, trailingByte } = state;
  if (!Number.isInteger(slot) || slot < 0 || slot > 127) {
    throw new Error(`encode: slot must be integer 0..127, got ${slot}`);
  }
  if (!Array.isArray(paramValues) || paramValues.length !== NUM_PARAM_PAIRS) {
    throw new Error(`encode: paramValues must be array of length ${NUM_PARAM_PAIRS}`);
  }
  if (!Number.isInteger(trailingByte) || trailingByte < 0 || trailingByte > 127) {
    throw new Error(`encode: trailingByte must be integer 0..127, got ${trailingByte}`);
  }
  for (let i = 0; i < paramValues.length; i++) {
    const v = paramValues[i];
    if (!Number.isInteger(v) || v < 0 || v > 255) {
      throw new Error(`encode: paramValues[${i}] must be integer 0..255, got ${v}`);
    }
  }
  const out = [
    SYSEX_BEGIN,
    JOMOX_MANUFACTURER_ID,
    COMMAND_PRESET_DUMP,
    PRODUCT_CODE_MBASE11,
    slot,
  ];
  for (const v of paramValues) {
    const d0 = (v >> 7) & 0x01;
    const d1 = v & 0x7F;
    out.push(d0, d1);
  }
  out.push(trailingByte);
  out.push(SYSEX_END);
  return out;
}

export function decode(bytes) {
  if (bytes == null || typeof bytes.length !== 'number') {
    return { ok: false, error: 'bytes must be array-like with a length' };
  }
  const arr = [];
  for (let i = 0; i < bytes.length; i++) arr.push(bytes[i]);

  if (arr.length !== SYSEX_MESSAGE_LENGTH) {
    return {
      ok: false,
      error: `expected ${SYSEX_MESSAGE_LENGTH} bytes, got ${arr.length}`,
    };
  }
  if (arr[0] !== SYSEX_BEGIN) {
    return { ok: false, error: 'missing F0 header' };
  }
  if (arr[1] !== JOMOX_MANUFACTURER_ID) {
    return {
      ok: false,
      error: `wrong manufacturer ID: 0x${arr[1].toString(16).toUpperCase()}`,
    };
  }
  if (arr[2] !== COMMAND_PRESET_DUMP) {
    return {
      ok: false,
      error: `wrong command byte: 0x${arr[2].toString(16).toUpperCase()}`,
    };
  }
  if (arr[3] !== PRODUCT_CODE_MBASE11) {
    return {
      ok: false,
      error: `wrong product code: 0x${arr[3].toString(16).toUpperCase()} (expected 0x58)`,
    };
  }
  if (arr[arr.length - 1] !== SYSEX_END) {
    return { ok: false, error: 'missing F7 footer' };
  }

  const slot = arr[4];
  const paramValues = [];
  for (let i = 0; i < NUM_PARAM_PAIRS; i++) {
    const d0 = arr[5 + i * 2] & 0x01;
    const d1 = arr[5 + i * 2 + 1] & 0x7F;
    paramValues.push((d0 << 7) | d1);
  }
  const trailingByte = arr[5 + NUM_PARAM_PAIRS * 2];
  return { ok: true, state: { slot, paramValues, trailingByte } };
}
