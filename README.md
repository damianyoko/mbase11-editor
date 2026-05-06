# MBase 11 Editor

A Max for Live device for editing the [Jomox MBase 11](https://www.jomox.de/) analog kick drum module directly from inside Ableton Live.

The MBase 11's two-button-and-a-knob interface is rough on a good day; this gives you 16 automatable knobs in a Live device instead.

## What you get

- **16 automatable parameters** — Tune, Pitch, Decay, Harmonics, Pulse, Noise, Attack, EQ, Compression, Gate Time, Metal Noise, Volume, LFO Sync, LFO Intensity, LFO Rate, LFO One Shot
- **Native Live automation** — every knob is a proper Live parameter, automatable in the timeline and clip envelopes
- **Auto-resync on load** — when you open a Live set, every parameter resends its stored value to the device
- **Play button** for quick auditioning without a clip

## Requirements

- Ableton Live 11 or 12, Suite (or Standard with the Max for Live add-on)
- A MIDI interface with a 5-pin DIN output (or USB-MIDI cable)
- The Jomox MBase 11 itself, set to receive on **MIDI channel 1** (Master Param `MidiCh`)

## Install

1. Download `MBase11Editor.amxd`
2. Drop it into your Ableton User Library at:
   `Documents/Ableton/User Library/Presets/MIDI Effects/Max MIDI Effect/`
3. In Live, open the User Library in the browser and find the device, or just drag the file directly onto a MIDI track

## Use

1. Drop the device onto a MIDI track
2. Set the track's **MIDI To** dropdown to your hardware MIDI port (the one connected to the MBase 11's MIDI In). Channel = `Ch. 1`.
3. Move a knob — the MBase 11 should respond immediately. Press Play to fire a kick.

### Audio on the same track (recommended)

The device only handles MIDI; audio from the MBase 11 still has to come back into Live somewhere. The simplest setup uses Ableton's built-in **External Instrument** device:

1. Drag an **External Instrument** device onto the same track, *after* the MBase 11 Editor
2. External Instrument's **MIDI To**: your hardware MIDI port, channel 1
3. External Instrument's **Audio From**: the audio interface input where the MBase 11's audio is plugged in
4. Change the track's own **MIDI To** to **`No Output`** (External Instrument now handles MIDI routing)

You'll get a single track that plays kicks from MIDI clips, lets you tweak the synth from the editor, and routes the MBase 11's audio onto the same track for mixing.

## Limitations (v0.1.0)

- **MIDI channel hardcoded to 1.** Set the MBase 11 to channel 1 to match.
- **No SysEx preset save/load.** Editing changes don't get written back to the device's preset slots — use the MBase 11's front panel to Store. Bidirectional SysEx is planned for a future release.
- **Real-time CC control is 7-bit (0–127).** The MBase 11's internal resolution is 8-bit, but only reachable via SysEx dumps. Knob ranges reflect what's actually controllable in real time.
- **CC re-send on freeze/unfreeze.** Live freezing the track triggers a re-send of all CCs. Harmless but worth knowing.

## Support

If this saved you time, **[buy me a coffee](https://buymeacoffee.com/damianyoko)** ☕

Bug reports and feature requests welcome via GitHub issues.

## License

MIT — see `LICENSE`.

© 2026 Damian Yoko / Cinacode

This is an unofficial third-party tool. Not affiliated with or endorsed by Jomox GmbH. "MBase 11" and "Jomox" are trademarks of Jomox GmbH.
