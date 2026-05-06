# Development

Notes for hacking on the device. Users only need `README.md`.

## Project layout

```
device/
  MBase11Editor.amxd      — the shipping device file (binary)
js/
  codec.js                — SysEx encode/decode for the 41-byte preset dump
                            format. Reference for v2 SysEx work; not used at
                            runtime in v0.1.0.
test/
  codec.test.js           — Node built-in test runner round-trips
  fixtures/               — real SysEx dumps captured from hardware
tools/
  build-amxd.js           — generates MBase11Editor.amxd from scratch
  list-ports.js           — enumerate MIDI ports visible to Node (uses jzz)
  send-note.js            — fire a Note On to a hardware port
  send-cc.js              — send a single CC value
  send-mapping-test.js    — send 16 distinctive CCs for SysEx mapping work
  capture-syx.js          — listen for a SysEx dump and save as a fixture
  analyze-mapping.js      — diff captured fixtures to identify pair indices
package.json              — Node test wiring; "type": "module"
```

## Generating the .amxd

The .amxd is produced by `tools/build-amxd.js` which constructs the patcher
JSON from scratch, embeds it in the .amxd chunked container, and writes the
file. There is no patcher to edit in Max — change the source then regenerate.

```
cd tools
node build-amxd.js
```

The patcher uses pure Max objects (no `[v8]` / JS at runtime). Each
`live.dial` / `live.toggle` is wired through `[pak <status> <cc> 0]` →
`[midiout]`, where the dial value is fed to pak's third inlet (the data2 /
value position) and pak auto-outputs the 3-byte raw MIDI message. Toggles
are routed through `[* 64]` first to translate UI 0/1 into CC 0/64.

### .amxd container format

Empirically derived (Max 9 / Live 12):

```
0x00  'ampf'           magic
0x04  uint32(=4)       version
0x08  'mmmm'           section marker
0x0c  'meta'           chunk type
0x10  uint32(=4)       meta chunk size
0x14  4 bytes          meta data (zeros)
0x18  'ptch'           chunk type
0x1c  uint32(=N)       patcher chunk size
0x20  ... N bytes      patcher JSON, terminated with \r\n + null byte
```

The patcher JSON itself is a standard Max `.maxpat` document with the
M4L-specific `project.amxdtype` field (`1835887981` = "midm" = MIDI Effect).

### Hard-won gotchas (don't repeat)

- **`maxclass` for text-instantiated objects MUST be `"newobj"`.** Setting
  `maxclass: "v8"` (or `"ctlout"`, `"prepend"`, etc.) makes Max silently drop
  every patchcord that touches the object. The maxclass is the box category;
  the object name lives in `text`.
- **`[ctlout]` bypasses Live's track routing.** Use `[midiout]` (raw bytes
  via `[pak]`) so MIDI flows through the track's "MIDI To" dropdown.
- **`[midiformat]` does not understand `"control"` or `"ctl"`.** Skipping it
  entirely and constructing raw bytes with `[pak]` is more reliable.
- **Live track's MIDI To must be set to a hardware port** (e.g.
  `2- SSL 12 MIDI`), not a virtual V-MIDI port. Default is `No Output` =
  silent failure where Live shows MIDI activity but nothing reaches the
  device.

## Running tests

Node 20+ required.

```
npm test
```

Tests cover the SysEx codec only. State / runtime logic is currently in the
.amxd, not in JS — there's no separate state.js to test in v0.1.0.

## Capturing SysEx fixtures

Connect MBase 11's MIDI Out to your interface's MIDI In, then:

```
cd tools
node capture-syx.js "<hardware port name>" ../test/fixtures/<filename>.json
```

Trigger the dump on the device: hold UP + Play to enter 2nd Function mode,
press DOWN until display reads `dMP`, click the value knob.

## SysEx wire format (41 bytes — empirically verified)

```
F0 31 7F 58 <slot> <d0> <d1> ... ×17 ... <trailing> F7
```

Differences from the published manual:

| Field         | Manual | Reality |
|---------------|--------|---------|
| Product code  | 0x57   | **0x58** |
| Total length  | 38     | **41** |
| Param pairs   | 16     | **17** |

The 16 CC parameters in the manual map to 13 of the 17 pair indices (see
`PARAM_ORDER` in `js/codec.js`). The 3 unidentified CCs (Gate Time, LFO
Sync, LFO One Shot) are not stored in the per-preset dump — likely globals
or live-only. The 4 unaccounted pair slots + the trailing byte hold values
not in the CC table (probably some combination of LFO Wave, X-Trig Level,
Pitch Mode, Split Mode, and an internal save counter — pair[1] increments
by 12 on each Store).

## Why no `[v8]`

The first attempt routed everything through a `[v8 ../js/main.js]` object
holding the param state and CC dispatch logic. It failed:

- Top-level `function param() {}` declarations weren't visible to Max's
  message dispatch (project's `package.json` declares `"type": "module"`,
  which seems to make `[v8]` treat .js files as ESM where module-scoped
  names don't reach globalThis)
- Top-level `outlets = 3` was rejected the same way; v8 had outlet count 1
- `globalThis.foo = foo` workarounds didn't resolve it

Pure Max routing is simpler and removes the dependency on JS scope rules.
The `js/codec.js` reference is preserved for v2 SysEx work where JS will
genuinely earn its keep.
