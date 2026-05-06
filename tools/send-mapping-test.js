// Sends all 16 CCs with distinctive values so a subsequent SysEx dump reveals
// which pair index in the dump corresponds to which named parameter.
//
// Workflow:
//   1. On device, navigate to a User Preset slot you don't mind overwriting (e.g. Pr0)
//   2. Run this script: node send-mapping-test.js "2- SSL 12 MIDI"
//   3. On device: navigate to "Store" (left-column LED at the bottom),
//      then click the value knob to save the modified live state to the slot
//   4. Run capture-syx.js with output to ../test/fixtures/mapping_capture.json
//   5. On device: UP+PLAY -> DOWN x2 to "dMP" -> click value knob to transmit dump
//   6. Run analyze-mapping.js to infer PARAM_ORDER from the captured dump

import { fileURLToPath } from 'node:url';

// Distinctive CC values chosen so each continuous param lands at a unique
// internal value after the 7-bit -> 8-bit mapping (~ value*2). Toggles use
// 0 (off) and 64 (on) since their internal representations are unknown.
export const TESTS = [
  { cc: 100, value:  3, name: 'Tune' },
  { cc: 101, value:  7, name: 'Pitch' },
  { cc: 102, value: 11, name: 'Decay' },
  { cc: 103, value: 15, name: 'Harmonics' },
  { cc: 104, value: 19, name: 'Pulse' },
  { cc: 105, value: 23, name: 'Noise' },
  { cc: 106, value: 27, name: 'Attack' },
  { cc: 107, value: 31, name: 'EQ' },
  { cc: 113, value: 35, name: 'Compression' },
  { cc: 114, value: 39, name: 'GateTime' },
  { cc: 115, value: 43, name: 'MetalNoise' },
  { cc: 117, value: 47, name: 'Volume' },
  { cc: 120, value:  0, name: 'LFOSync (off)' },     // toggle
  { cc: 121, value: 51, name: 'LFOIntensity' },
  { cc: 122, value: 55, name: 'LFORate' },
  { cc: 123, value: 64, name: 'LFOOneShot (on)' },   // toggle
];

async function main() {
  const portName = process.argv[2];
  const channel = parseInt(process.argv[3] || '1', 10);
  if (!portName) {
    console.error('usage: node send-mapping-test.js <portName> [channel=1]');
    process.exit(1);
  }
  const { default: JZZ } = await import('jzz');
  const jzz = await JZZ();
  const out = await jzz.openMidiOut(portName);
  console.log(`Sending mapping-test CCs to "${out.name()}" on ch ${channel}\n`);
  for (const t of TESTS) {
    out.send([0xB0 + (channel - 1), t.cc, t.value]);
    console.log(`  CC ${t.cc} = ${t.value.toString().padStart(3)}  (${t.name})`);
    await new Promise(r => setTimeout(r, 40));
  }
  console.log('\nAll 16 CCs sent.');
  await jzz.close();
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  main().then(() => process.exit(0)).catch(err => { console.error(err); process.exit(1); });
}
