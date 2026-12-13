# Engine Doctor

[![CI](https://github.com/aayushbhardwaj2506/engine-doctor/actions/workflows/ci.yml/badge.svg)](https://github.com/aayushbhardwaj2506/engine-doctor/actions/workflows/ci.yml)

**Hear the fault. See the repair.**

**[▶ Try the live demo](https://aayushbhardwaj2506.github.io/engine-doctor/)**. The live microphone and camera work there, because the site is served over HTTPS.

Engine Doctor diagnoses jet engine faults from sound alone, then walks the technician through the repair on an augmented-reality style engine overlay. It runs entirely in the browser, with no server, no installs and no internet needed after the page loads, so it suits remote airbases and flight lines.

![Engine Doctor screenshot](docs/screenshot.jpg)

## Why

Maintenance is one of the biggest causes of aircraft sitting on the ground. Many engine faults change the *sound* of the engine long before they cause a failure. A technician with a phone can record a few seconds of engine noise and get an immediate pointer to where to look, instead of starting a slow inspection from scratch.

## Features

- **Listen.** Record 4 seconds from the microphone, upload a clip (WAV, MP3, any sample rate), or play one of six built-in simulated engines.
- **Spectrum view.** A live FFT spectrum with the shaft speed (1×), its 2× harmonic and the fan blade-pass tone marked automatically.
- **Diagnosis.** Scores six conditions and shows the confidence for each:

  | Condition | What you hear | Acoustic signature |
  |---|---|---|
  | Healthy | Steady roar, clean fan whine | Clean tones, no sidebands, no impacts |
  | Fan imbalance | Deep throb that rises with speed | Very strong 1× shaft tone |
  | Shaft misalignment | Harsh, gravelly hum | 2× and 3× harmonics louder than 1× |
  | Main bearing wear | Fine rattle, like gravel in a tin | Impulsive ringing at a non-shaft rate (high band kurtosis) |
  | Compressor blade damage | Wobbling whine, scraping tick | Sidebands at blade-pass ± shaft speed |
  | Combustion instability | Low, pulsing rumble | Broad low-frequency energy, loudness flutter |

- **Repair (AR).** A cutaway turbofan diagram highlights the exact part for each repair step. It can be laid over the **live camera** or a **photo** of the real engine, then dragged and resized to line up.
- **Step-by-step guides.** 5–6 steps per fault, each with tools, cautions, a checklist and a progress bar.

## How it works

```
 audio ─► mono, ≤ 8 s ─► Hann-windowed FFT (8192) ─► averaged power spectrum
                                   │
         ┌─────────────────────────┼──────────────────────────┐
   shaft speed f1           blade-pass tone            time-domain features
 (harmonic search,        (most prominent tone       • 2.5–9 kHz band kurtosis
   30–300 Hz)               600 Hz – 5 kHz)          • 25 ms loudness flutter
         └───────────── features ─► logistic scores per fault ─► normalised confidence
```

All signal processing (FFT, band filter, feature extraction) is written from scratch in [`src/core.js`](src/core.js) with no dependencies. The same file also synthesises the demo engine sounds: a shaft at ~95 Hz with a 22-blade fan, plus a physical model of each fault (for example, bearing defect impacts at 3.71× shaft speed exciting a 4.8 kHz resonance).

## Run it

Open `index.html` in a browser. That's it.

The microphone and camera need a secure origin, so for those, serve the folder locally:

```bash
npm start          # serves on http://localhost:8080
```

Other commands:

```bash
npm test           # 9 tests: every fault at 16 / 22.05 / 44.1 / 48 kHz
npm run build      # dist/engine-doctor.html: a single self-contained file
```

## Project structure

```
index.html            UI: Listen panel, spectrum, diagnosis, AR repair guide
src/core.js           Sound synthesis + FFT + feature extraction + scoring (browser & Node)
test/core.test.js     Node test runner suite
scripts/build.js      Inlines core.js into one portable HTML file
.github/workflows/    CI: runs tests and the build on every push
```

## Limitations

- The demo sounds are **simulated**. The detector is rule-based signal processing tuned on these simulations, not a model trained on real engine recordings, so treat a result on a real recording as a pointer for inspection, not a verdict.
- The AR overlay is aligned by hand, with no automatic tracking.
- Repair steps are general, for training and demonstration. **Always follow the approved maintenance manual for the aircraft type.**

## Roadmap

- [ ] Train a CNN on log-mel spectrograms using real machine-sound data (e.g. the MIMII dataset) and real engine run-up recordings
- [ ] Track the shaft speed over time to handle engines that are spooling up or down
- [ ] Markerless AR with WebXR / ARCore and a 3D engine model
- [ ] Offline Android app (PWA or Capacitor) and a history of each engine's readings for trend alerts

## License

[MIT](LICENSE)
