# device/

The Max for Live device file lives here once built:

- `MBase11Editor.amxd` — the M4L MIDI Effect device

## Saving from Max

1. In Live, drop a Max MIDI Effect onto a MIDI track (Categories → Max for Live → Max MIDI Effect).
2. Click the Edit (pencil) button on the device to open the Max patcher editor.
3. **File → Save As...** → navigate to this folder → save as `MBase11Editor.amxd`.

After that, Live will re-load this file every time the device opens.

## Build instructions

See `../SPEC.md` for the full patcher build spec — UI layout, parameter inspector settings, `[v8]` wiring, MIDI I/O, status displays.
