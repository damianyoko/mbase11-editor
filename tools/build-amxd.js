// Generates the M4L MBase11Editor.amxd device file directly.
//
// v1 design: pure Max objects, no [v8]. Each live.dial / live.toggle is
// wired straight to its own [pack 0 <ccnum>] -> shared [ctlout 1]. Toggles
// pass through [* 64] to translate UI 0/1 to CC 0/64. Play button fires
// [pak 36 100] -> [noteout 1] with a [delay 100] -> [pak 36 0] for note-off.
// Live's parameter restoration on device load fires every dial once, which
// covers the "send-all on load" need without any explicit button.

import { writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_PATH = join(__dirname, '..', 'device', 'MBase11Editor.amxd');

let nextIdCounter = 1;
function newId() { return `obj-${nextIdCounter++}`; }

function makeBox(props) {
  return { box: { id: newId(), ...props } };
}

function patchline(srcId, srcOutlet, dstId, dstInlet) {
  return { patchline: { destination: [dstId, dstInlet], source: [srcId, srcOutlet] } };
}

function liveDial(name, longName, shortName, x, y, presX, presY, def, max = 127) {
  return makeBox({
    maxclass: 'live.dial',
    varname: name,
    patching_rect: [x, y, 40, 48],
    presentation: 1,
    presentation_rect: [presX, presY, 40, 48],
    parameter_enable: 1,
    saved_attribute_attributes: {
      valueof: {
        parameter_longname: longName,
        parameter_shortname: shortName,
        parameter_initial_enable: 1,
        parameter_initial: [def],
        parameter_mmax: max,
        parameter_mmin: 0,
        parameter_type: 0,
        parameter_unitstyle: 0,
      },
    },
    numinlets: 1,
    numoutlets: 2,
    outlettype: ['', 'float'],
  });
}

function liveToggle(name, longName, shortName, x, y, presX, presY, def = 0) {
  return makeBox({
    maxclass: 'live.toggle',
    varname: name,
    patching_rect: [x, y, 24, 24],
    presentation: 1,
    presentation_rect: [presX, presY, 24, 24],
    parameter_enable: 1,
    saved_attribute_attributes: {
      valueof: {
        parameter_longname: longName,
        parameter_shortname: shortName,
        parameter_initial_enable: 1,
        parameter_initial: [def],
        parameter_type: 0,
      },
    },
    numinlets: 1,
    numoutlets: 1,
    outlettype: [''],
  });
}

function newobj(text, x, y, w, h, numinlets, numoutlets, outlettypes = []) {
  return makeBox({
    maxclass: 'newobj',
    text,
    patching_rect: [x, y, w, h],
    numinlets,
    numoutlets,
    ...(outlettypes.length ? { outlettype: outlettypes } : {}),
  });
}

function liveButton(name, x, y, presX, presY) {
  return makeBox({
    maxclass: 'live.text',
    varname: name,
    patching_rect: [x, y, 70, 20],
    presentation: 1,
    presentation_rect: [presX, presY, 60, 18],
    text: name.replace(/_/g, ' '),
    parameter_enable: 0,
    numinlets: 1,
    numoutlets: 1,
    outlettype: [''],
  });
}

function liveComment(text, x, y, w, h, presX, presY, presW, presH) {
  return makeBox({
    maxclass: 'live.comment',
    text,
    patching_rect: [x, y, w, h],
    presentation: 1,
    presentation_rect: [presX, presY, presW, presH],
    fontsize: 9,
    numinlets: 1,
    numoutlets: 0,
  });
}

const params = [
  { name: 'tune',         long: 'Tune',          short: 'Tune',   cc: 100, def: 64,  toggle: false },
  { name: 'pitch',        long: 'Pitch',         short: 'Pitch',  cc: 101, def: 64,  toggle: false },
  { name: 'decay',        long: 'Decay',         short: 'Decay',  cc: 102, def: 80,  toggle: false },
  { name: 'harmonics',    long: 'Harmonics',     short: 'Harm',   cc: 103, def: 0,   toggle: false },
  { name: 'pulse',        long: 'Pulse',         short: 'Pulse',  cc: 104, def: 64,  toggle: false },
  { name: 'noise',        long: 'Noise',         short: 'Noise',  cc: 105, def: 32,  toggle: false },
  { name: 'attack',       long: 'Attack',        short: 'Attk',   cc: 106, def: 64,  toggle: false },
  { name: 'eq',           long: 'EQ',            short: 'EQ',     cc: 107, def: 0,   toggle: false },
  { name: 'compression',  long: 'Compression',   short: 'Comp',   cc: 113, def: 0,   toggle: false },
  { name: 'gateTime',     long: 'Gate Time',     short: 'Gate',   cc: 114, def: 64,  toggle: false },
  { name: 'metalNoise',   long: 'Metal Noise',   short: 'MetN',   cc: 115, def: 0,   toggle: false },
  { name: 'volume',       long: 'Volume',        short: 'Vol',    cc: 117, def: 127, toggle: false },
  { name: 'lfoSync',      long: 'LFO Sync',      short: 'Sync',   cc: 120, def: 0,   toggle: true  },
  { name: 'lfoIntensity', long: 'LFO Intensity', short: 'LFOInt', cc: 121, def: 0,   toggle: false },
  { name: 'lfoRate',      long: 'LFO Rate',      short: 'LFORt',  cc: 122, def: 64,  toggle: false },
  { name: 'lfoOneShot',   long: 'LFO One Shot',  short: 'OneSh',  cc: 123, def: 0,   toggle: true  },
];

const boxes = [];
const lines = [];

// MIDI in/out passthrough — required so MIDI from clips on the track
// continues to flow through the device chain. CC and note messages are
// constructed as raw 3-byte lists with [pak] and sent straight into
// [midiout], which feeds Live's track-level MIDI Out (the route gated by
// the track's "MIDI To" dropdown). Channel hardcoded to 1 for v1.
const midiin = newobj('midiin', 20, 20, 40, 20, 1, 1, ['int']);
const midiout = newobj('midiout', 20, 620, 47, 20, 1, 0);
boxes.push(midiin, midiout);
lines.push(patchline(midiin.box.id, 0, midiout.box.id, 0));

const CC_STATUS = 0xB0; // 176 = control change, channel 1

// Patching-view header (not in presentation; just for dev convenience).
boxes.push(makeBox({
  maxclass: 'comment',
  text: 'MBase 11 Editor',
  patching_rect: [100, 20, 200, 20],
  fontsize: 14,
  numinlets: 1,
  numoutlets: 0,
}));

// Layout: 4×4 grid in patcher view, 8×2 grid in presentation.
const colW = 90;
const rowH = 110;
const startX = 20;
const startY = 60;

const presColW = 50;
const presStartX = 10;
const presRow0LabelY = 6;
const presRow0CtrlY = 22;
const presRow1LabelY = 78;
const presRow1CtrlY = 94;

for (let i = 0; i < params.length; i++) {
  const col = i % 4;
  const row = Math.floor(i / 4);
  const x = startX + col * colW;
  const y = startY + row * rowH;
  const p = params[i];

  const presCol = i % 8;
  const presRow = Math.floor(i / 8);
  const presX = presStartX + presCol * presColW;
  const presLabelY = presRow === 0 ? presRow0LabelY : presRow1LabelY;
  const presCtrlY = presRow === 0 ? presRow0CtrlY : presRow1CtrlY;
  const presCtrlX = p.toggle ? presX + 8 : presX;

  const labelBox = liveComment(p.short, x, y, colW - 10, 16, presX, presLabelY, 44, 14);
  const ctrlBox = p.toggle
    ? liveToggle(p.name, p.long, p.short, x, y + 22, presCtrlX, presCtrlY + 12, p.def)
    : liveDial(p.name, p.long, p.short, x, y + 18, presX, presCtrlY, p.def);

  // Wire control -> [pak <status> <cc> 0] -> [midiout]. The dial value drives
  // pak's THIRD inlet (the data2 / value position); pak auto-outputs the list
  // [status, cc, value] which [midiout] interprets as 3 raw MIDI bytes.
  // Toggles multiply by 64 first (UI 0/1 -> CC 0/64).
  const pakBox = newobj(`pak ${CC_STATUS} ${p.cc} 0`, x, y + 78, colW - 10, 22, 3, 1, ['']);
  boxes.push(labelBox, ctrlBox, pakBox);

  if (p.toggle) {
    const mulBox = newobj('* 64', x, y + 56, 40, 22, 2, 1, ['int']);
    boxes.push(mulBox);
    lines.push(patchline(ctrlBox.box.id, 0, mulBox.box.id, 0));
    lines.push(patchline(mulBox.box.id, 0, pakBox.box.id, 2)); // -> data2 inlet
  } else {
    lines.push(patchline(ctrlBox.box.id, 0, pakBox.box.id, 2)); // -> data2 inlet
  }
  lines.push(patchline(pakBox.box.id, 0, midiout.box.id, 0));
}

// Play button: bang -> [pak 144 36 100] (Note On, ch 1) -> [midiout].
// Parallel chain: bang -> [delay 100] -> [pak 128 36 0] (Note Off) -> [midiout].
// pak auto-outputs on any inlet (bang triggers output without changing values).
const playBtn = liveButton('play', 20, 510, presStartX, 150);
const pakNoteOn = newobj('pak 144 36 100', 20, 540, 100, 22, 3, 1, ['']);
const delayOff = newobj('delay 100', 130, 540, 60, 22, 2, 1, ['bang']);
const pakNoteOff = newobj('pak 128 36 0', 130, 568, 100, 22, 3, 1, ['']);
boxes.push(playBtn, pakNoteOn, delayOff, pakNoteOff);
lines.push(patchline(playBtn.box.id, 0, pakNoteOn.box.id, 0));
lines.push(patchline(pakNoteOn.box.id, 0, midiout.box.id, 0));
lines.push(patchline(playBtn.box.id, 0, delayOff.box.id, 0));
lines.push(patchline(delayOff.box.id, 0, pakNoteOff.box.id, 0));
lines.push(patchline(pakNoteOff.box.id, 0, midiout.box.id, 0));

const patcher = {
  fileversion: 1,
  appversion: { major: 9, minor: 0, revision: 8, architecture: 'x64', modernui: 1 },
  classnamespace: 'box',
  rect: [100, 100, 420, 640],
  openrect: [0, 0, 420, 180],
  openinpresentation: 1,
  default_fontsize: 10,
  default_fontname: 'Arial Bold',
  gridsize: [8, 8],
  boxanimatetime: 500,
  dependency_cache: [],
  latency: 0,
  is_mpe: 0,
  external_mpe_tuning_enabled: 0,
  minimum_live_version: '',
  minimum_max_version: '',
  platform_compatibility: 0,
  project: {
    version: 1,
    creationdate: 3590052786,
    modificationdate: Math.floor(Date.now() / 1000) - 2082844800,
    viewrect: [0, 0, 300, 500],
    autoorganize: 1,
    hideprojectwindow: 1,
    showdependencies: 1,
    autolocalize: 0,
    contents: { patchers: {} },
    layout: {},
    searchpath: {},
    detailsvisible: 0,
    amxdtype: 1835887981,
    readonly: 0,
    devpathtype: 0,
    devpath: '.',
    sortmode: 0,
    viewmode: 0,
    includepackages: 0,
  },
  autosave: 0,
  saved_attribute_attributes: { default_plcolor: { expression: '' } },
  oscreceiveudpport: 0,
  boxes,
  lines,
};

const patcherJson = { patcher };
let json = JSON.stringify(patcherJson, null, '\t');
json = json.replace(/\n/g, '\r\n');
json += '\r\n';
const jsonBytes = Buffer.from(json + '\0', 'utf8');

const header = Buffer.alloc(0x20);
header.write('ampf', 0, 'ascii');
header.writeUInt32LE(4, 4);
header.write('mmmm', 8, 'ascii');
header.write('meta', 0x0c, 'ascii');
header.writeUInt32LE(4, 0x10);
header.writeUInt32LE(0, 0x14);
header.write('ptch', 0x18, 'ascii');
header.writeUInt32LE(jsonBytes.length, 0x1c);

const out = Buffer.concat([header, jsonBytes]);

if (existsSync(OUT_PATH)) {
  copyFileSync(OUT_PATH, OUT_PATH + '.bak');
  console.log(`Backed up existing .amxd -> ${OUT_PATH}.bak`);
}
writeFileSync(OUT_PATH, out);
console.log(`Wrote ${out.length} bytes to ${OUT_PATH}`);
console.log(`Patcher contains ${boxes.length} boxes and ${lines.length} lines (no [v8])`);
