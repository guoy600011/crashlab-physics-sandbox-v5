# CrashLab — best-physics-sandbox-game-20261129-0300

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/guoy600011/crashlab-physics-sandbox-v5/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/guoy600011/crashlab-physics-sandbox-v5/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

CrashLab is a 2D physics sandbox that runs on its own small rigid-body engine — boxes and circles with density-based mass, a sequential-impulse solver (2 substeps × 7 iterations per fixed 1/60 s step), distance springs with anchor offsets, driven wheel motors and radial explosions. No libraries; the game folder is plain static files that run offline.

Five scenes are one click away in the toolbar. A wrecking tower: a steel ball on a cable crane above a five-storey wood tower — drag the ball back and let go, or drop a bomb on it. A bridge the little car drives across by itself, on a three-plank deck bolted together over three piers. A domino run started by a ball rolling down a steel ramp. A six-row pyramid with seven balls resting on a plank held up by two stone posts — erase a post and the sky falls in. And an empty yard. The tools: move parts with a pointer spring, drop crates, planks, balls and wheels, join bodies with springs, detonate bombs, erase anything.

## Run it

```sh
node serve.ts   # then open http://localhost:8080 to play
node main.ts    # hands the game in: copies game/ + screenshots/ to /output and writes dossier.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=t0stft27&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
