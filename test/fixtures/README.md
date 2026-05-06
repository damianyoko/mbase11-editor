# SysEx Fixtures

Real preset dumps captured from a hardware MBase 11. Used to verify that the codec's `PARAM_ORDER` matches the device's actual byte order, and to regression-test against ground truth.

## Capture procedure (Windows / MIDI-OX)

1. Connect MBase 11's MIDI Out → your MIDI interface's MIDI In.
2. Open MIDI-OX.
3. **Options → MIDI Devices**: enable your MIDI interface as input. Disable other inputs to keep the capture clean.
4. **View → SysEx...** to open the SysEx window.
5. **Sysex → Receive Manual Dump**.
6. On the MBase 11:
   - Hold UP + Play simultaneously to enter 2nd Function mode (display flashes).
   - Press DOWN until the display reads `dMP`.
   - Click the value knob to transmit. Display reads `rDY` when done.
7. In MIDI-OX, you should see 38 bytes captured. **File → Save As...** save with extension `.syx` somewhere temporary.
8. Repeat for 2–3 different presets. Aim for variety:
   - One factory ROM preset (e.g. `r00`)
   - One user preset you've heavily edited so values span the range (some near 0, some near 255)
   - One slot you can read display values from — step UP/DOWN through each parameter LED, write down the displayed 0–255 value for each. This gives ground-truth `knownParams` for verifying `PARAM_ORDER`.

## Fixture format

Convert each `.syx` file to a JSON fixture in this folder. Filename: `slot_<NN>_<descriptor>.json`.

Example `slot_00_default.json`:

```json
{
  "description": "Factory ROM preset 00, captured 2026-05-06",
  "slot": 0,
  "bytes": [240, 49, 127, 87, 0, 1, 0, 0, 64, 0, 80, 0, 0, 0, 64, 0, 32, 0, 64, 0, 0, 1, 127, 1, 0, 0, 64, 0, 0, 0, 0, 0, 0, 64, 0, 0, 0, 247],
  "knownParams": {
    "comment": "If you stepped through the preset on the device and read display values for each parameter, record them here. Used to verify PARAM_ORDER. Leave fields null if not measured.",
    "tune": null,
    "pitch": null,
    "decay": null,
    "harmonics": null,
    "pulse": null,
    "noise": null,
    "attack": null,
    "eq": null,
    "compression": null,
    "gateTime": null,
    "metalNoise": null,
    "volume": null,
    "lfoSync": null,
    "lfoIntensity": null,
    "lfoRate": null,
    "lfoOneShot": null
  }
}
```

`bytes`: the full 38-byte SysEx as decimal numbers 0–255. All bytes including F0 (240) and F7 (247).

`knownParams`: populated by reading display values off the MBase 11 itself for each parameter. The device's display shows the internal 0–255 value. Once at least one fixture has these populated, fixture-based tests will reveal whether `PARAM_ORDER` in `js/codec.js` is correct or needs reordering.

## Converting `.syx` to bytes array

A `.syx` file is just the raw SysEx bytes. To inspect it:

```bash
# Hex dump
xxd slot_00.syx

# Or in Node:
node -e "const fs=require('fs'); console.log([...fs.readFileSync('slot_00.syx')]);"
```

The Node one-liner prints the array form ready to paste into the JSON `bytes` field.
