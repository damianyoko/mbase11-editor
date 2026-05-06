import JZZ from 'jzz';

const portName = process.argv[2];
const cc = parseInt(process.argv[3], 10);
const value = parseInt(process.argv[4], 10);
const channel = parseInt(process.argv[5] || '1', 10);

if (!portName || isNaN(cc) || isNaN(value)) {
  console.error('usage: node send-cc.js <portNameSubstring> <ccNum> <value> [channel=1]');
  process.exit(1);
}

const jzz = await JZZ();
const out = await jzz.openMidiOut(portName);
console.log(`Sending CC ${cc} = ${value} on ch ${channel} to "${out.name()}"`);
out.send([0xB0 + (channel - 1), cc, value]);
await new Promise(r => setTimeout(r, 50));
await jzz.close();
process.exit(0);
