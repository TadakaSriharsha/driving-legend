# Drive Legends 3D

An original, browser-based city driving game built with React, Vite, Three.js,
React Three Fiber, and Rapier. The city, vehicles, traffic, and interface are
generated in the project; no external game assets are required.

## Animated showcase

![Drive Legends animated city-driving preview](./assets/drive-loop.svg)

## Run locally

```bash
npm install
npm run dev
```

For a production build, run `npm run build` and serve the generated `dist/`
directory with a static web server.

## Play

- **W / Up:** accelerate
- **S / Down:** brake, then reverse
- **A / Left** and **D / Right:** steer
- **Space:** handbrake
- **Hold Shift while accelerating:** nitro boost (recharges when not in use)
- **Q / E:** downshift / upshift (Manual transmission setting)
- **H:** horn
- **C:** cycle chase, cockpit, hood, top-down, cinematic, and reverse cameras
- **R:** reset the car
- **Escape:** pause

Touch controls are shown in-game and include steering, handbrake, horn, brake,
accelerator, nitro, and manual gear shifts. Boost adds acceleration and top
speed, drains while active, and recharges automatically. Score points by
holding a controlled drift; longer drifts build a combo multiplier. The Drift
Trial is a 90-second event with a 1,500-point target. Enable Manual transmission
in Settings to shift gears yourself, or keep Automatic for assisted shifting.
Enable the optional on-screen steering wheel in Settings and drag it left or
right to steer. Steering is less sensitive at higher speeds, and wet roads
reduce tire grip.

Free Drive is unlimited. Parking, Traffic, Time Trial, Drift Trial, Highway,
and Career runs have timed objectives. Highway Drive asks you to cover 2.5 km
and hold at least 100 km/h for 15 seconds. The profile tracks daily challenges,
achievements, driving statistics, XP, and credits. Progress, cars, tuning,
customisation, and settings are stored in browser `localStorage`.
Contact with a traffic vehicle or traffic signal ends the current run; red-light
violations and impacts with buildings deduct score but do not end the run.

Coin Run is a new timed challenge: collect eight glowing street tokens to finish.
Each token awards 25 credits and 10 XP; collecting tokens also advances a daily
challenge and a lifetime achievement. Choose between Meridian, Sol Coast, and
Alpine City in Settings, along with
Day, Night, or Dynamic lighting, Clear, Cloudy, Rain, Thunderstorm, Snow, or Fog
weather, and graphics quality. Snow and wet weather reduce tire grip. Select a
camera angle from the in-game camera menu or press **C** to cycle through all
six views. Engine, wind, tire, reverse, horn, boost, rain, and thunder sounds
start after your first pointer interaction and can be disabled in Settings.
