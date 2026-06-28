# ⚡ YASHI RPS — Premium Rock Paper Scissors

A visually stunning, feature-rich Rock Paper Scissors game built with **vanilla HTML, CSS, and JavaScript** — no frameworks, no dependencies, runs instantly in any browser.

---

## 🚀 How to Run

1. Clone or download this repository.
2. Open `index.html` in any modern browser (Chrome, Edge, Firefox, Safari).
3. No build step, no server required — just open and play!

---

## 🎮 Features

### Core Gameplay
- **Single-player vs AI** — Beat the computer across configurable match lengths.
- **Smart AI** — Three difficulty modes:
  - **Easy** — Pure random moves.
  - **Normal** — Blends random with light pattern detection.
  - **Hard** — Weighted Markov-chain prediction that tracks your last 10 moves.
- **Match modes** — Best of 3, Best of 5, Best of 10, or ∞ Infinite.

### Visuals
- **Glassmorphic dark theme** with neon cyan, magenta, purple, and amber accents.
- **Ambient animated orbs** in the background.
- **Canvas particle explosions** on every win/loss round.
- **Smooth micro-animations** — score pop, card hover, arena choice transitions, shimmer line.
- Fully **responsive** from 320px mobile up to desktop.

### Audio (Web Audio API)
All sounds are synthesized in real-time — no audio files required:
- 🎵 **Win** — Ascending chime sequence.
- 🔔 **Lose** — Descending sawtooth tones.
- 🎶 **Draw** — Neutral ping.
- 🏆 **Match Win** — Full victory fanfare.
- 💀 **Match Loss** — Descending drone.
- Click/hover micro-feedback.

### Persistence
- **LocalStorage** saves settings and all-time stats across sessions.
- All-time wins, losses, draws, and best streak tracked.

### Accessibility
- Semantic HTML5 with ARIA roles, labels, and live regions.
- Full **keyboard support**: Press `R`, `P`, or `S` to play without a mouse.
- Focus-visible ring for keyboard navigation.

---

## 📁 File Structure

```
Rock Paper Scissors/
├── index.html    ← Game structure and modals
├── style.css     ← Premium dark-theme stylesheet
├── app.js        ← Game engine, AI, audio, particles
└── README.md     ← This file
```

---

## 🧠 AI Algorithm

The AI (on Normal/Hard difficulty) maintains a **sliding window of your last 10 moves**, builds a weighted frequency map, and applies a recency bias (more recent moves count more). It then picks the move that counters your most likely next pick. On Hard mode, 70% of decisions use this prediction; on Normal, 30%.

---

## ⌨️ Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `R` | Choose Rock |
| `P` | Choose Paper |
| `S` | Choose Scissors |
| `Esc` | Close open modals |

---

*Built with ❤️ by Yashi — powered by pure browser APIs.*
