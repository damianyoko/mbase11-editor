import JZZ from 'jzz';
import { writeFileSync } from 'node:fs';
import { decode, SYSEX_BEGIN, SYSEX_END } from '../js/codec.js';

const portName = process.argv[2];
const outFile = process.argv[3];

if (!portName) {
  console.error('usage: node capture-syx.js <portNameSubstring> [output.json]');
  console.error('Then trigger the dump on the MBase 11:');
  console.error('  hold UP + Play -> press DOWN until display reads "dMP" -> click value knob');
  process.exit(1);
}

const jzz = await JZZ();
const inPort = await jzz.openMidiIn(portName);
console.log(`Listening on "${inPort.name()}". Trigger the dump on the MBase 11 now.`);
console.log('  (Hold UP + Play, then DOWN until "dMP", then click value knob.)');
console.log('Ctrl+C to abort.\n');

let buffer = [];
let collecting = false;

inPort.connect((msg) => {
  const bytes = Array.from(msg);
  for (const b of bytes) {
    if (b === SYSEX_BEGIN) {
      buffer = [b];
      collecting = true;
    } else if (collecting) {
      buffer.push(b);
      if (b === SYSEX_END) {
        collecting = false;
        handleSysex(buffer.slice());
        buffer = [];
      }
    }
  }
});

function handleSysex(bytes) {
  console.log(`\nReceived SysEx: ${bytes.length} bytes`);
  const hex = bytes.slice(0, 8).map(b => '0x' + b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  console.log(`First 8 bytes: ${hex} ...`);

  const result = decode(bytes);
  if (result.ok) {
    console.log('\nDecoded state:');
    console.log(JSON.stringify(result.state, null, 2));
  } else {
    console.log(`\nDecode failed: ${result.error}`);
  }

  if (outFile) {
    const fixture = {
      description: `Captured ${new Date().toISOString()}`,
      slot: bytes.length >= 5 ? bytes[4] : null,
      bytes,
      knownParams: {
        comment: "Read these off the MBase 11 display by stepping through each parameter with UP/DOWN. Leave null if not measured.",
        tune: null, pitch: null, decay: null, harmonics: null,
        pulse: null, noise: null, attack: null, eq: null,
        compression: null, gateTime: null, metalNoise: null, volume: null,
        lfoSync: null, lfoIntensity: null, lfoRate: null, lfoOneShot: null
      }
    };
    writeFileSync(outFile, JSON.stringify(fixture, null, 2));
    console.log(`\nSaved fixture to ${outFile}`);
  }

  process.exit(0);
}
