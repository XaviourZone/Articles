# How a Quantum Computer Works: Explorable 3D Machine
**Author:** Yassin Xaviour

A full-screen, interactive 3D quantum computer. Pick a level, then zoom, rotate and **tap any component** to see its name, what it does, how it works, the science behind it, key numbers and a live mini animation. **Run a program** to watch the whole machine execute a Grover search, from compiling the code and generating pulses, through the fridge and the qubits, to readout, amplification and the answer.

## Two modes
| Mode | What you explore |
|---|---|
| **Basic** (opens first) | A 3D gallery of 12 animated concepts: bit vs qubit, superposition, measurement, entanglement, interference, quantum gates, exponential power, quantum search, decoherence, why so cold, error correction, and how a quantum computer runs. Each one has a real-life example. |
| **In-depth** | A large, continuously running superconducting quantum computer with 68 tappable parts. For each part you see how it works, a real-life example, why it is needed in a quantum computer, and the science, plus a live diagram. Includes a 49-qubit flip-chip processor and a step-by-step ▶ Run. |

## Controls
- Tap / click a part → info card with animation; **Next →** follows the signal path
- Drag to rotate, scroll or pinch to zoom, right-drag or two fingers to pan, double-click to refocus
- The taskbar at the bottom holds every control, and the mode switch is in the bottom-right corner
- **Inside the chip** dives into the processor; **X-ray** shows or hides the cans (in the 49-qubit chip it separates the flip-chip layers)
- **Labels** main / all / off · **All parts** searchable list · **Other types** gallery of quantum-computer technologies

## Under the hood
- Vanilla HTML/CSS/ES modules, no build step; [three.js r170](https://threejs.org) bundled in `lib/three/` (MIT)
- Every model is procedural (`js/machine.js`, `js/chip.js`, `js/basic.js`); all text lives in `js/info.js`
- Qubit states and Grover amplitudes come from an exact state-vector simulator (`js/qsim.js`)

## Run locally
```bash
python -m http.server 8000   # then open http://localhost:8000/
```
