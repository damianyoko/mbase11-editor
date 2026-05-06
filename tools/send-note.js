import JZZ from 'jzz';

const portName = process.argv[2];
const note = parseInt(process.argv[3] || '36', 10);
const velocity = parseInt(process.argv[4] || '100', 10);
const channel = parseInt(process.argv[5] || '1', 10);

if (!portName) {
  console.error('usage: node send-note.js <portNameSubstring> [note=36] [velocity=100] [channel=1]');
  process.exit(1);
}

const jzz = await JZZ();
const out = await jzz.openMidiOut(portName);
console.log(`Sending Note On (${note}, vel ${velocity}, ch ${channel}) to "${out.name()}"`);
out.send([0x90 + (channel - 1), note, velocity]);
await new Promise(r => setTimeout(r, 250));
out.send([0x80 + (channel - 1), note, 0]);
console.log('Note Off sent.');
await jzz.close();
process.exit(0);
