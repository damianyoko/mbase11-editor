import JZZ from 'jzz';

const jzz = await JZZ();
const info = jzz.info();

console.log('=== MIDI Inputs ===');
if (!info.inputs.length) {
  console.log('(none)');
} else {
  info.inputs.forEach((p, i) => console.log(`  [${i}] ${p.name}`));
}

console.log('\n=== MIDI Outputs ===');
if (!info.outputs.length) {
  console.log('(none)');
} else {
  info.outputs.forEach((p, i) => console.log(`  [${i}] ${p.name}`));
}

await jzz.close();
process.exit(0);
