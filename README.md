# Stillridge https://stillridge.rahulsingh936805.workers.dev/

A slow-paced 4×4 exploration game. Drive across a seeded 8.192 × 8.192 km landscape, discover landmarks, and keep a field journal. Progress stays in the current browser.

## Run locally

```sh
npm ci
npm run dev
```

Open the URL Vite prints. Use `npm run build` for a production build and `npm run preview` to serve it locally. Sound starts when you click the speaker icon.

## Controls

| Action | Keyboard |
| --- | --- |
| Drive and steer | WASD or arrow keys |
| Handbrake | Space |
| Low range | Shift |
| Recover upright | R |
| Chase or cockpit | C |
| Field map | M |
| Photo mode | P |
| Free camera | F |
| Headlights | L |
| Toggle HUD | H |
| Live physics tuning | G |

With a gamepad, use the triggers to drive, the left stick to steer, A/Cross for the handbrake, Y/Triangle to recover, X/Square to change view, and the left shoulder button for low range. Phones have on-screen steering, throttle, reverse, and handbrake controls. Drag up or down on the game view to look vertically in chase or cockpit view. Drag sideways in chase view to orbit the vehicle. In free or photo mode, drag to look around and use Q and E to change altitude with a keyboard.

## Trail challenges

Open **Trails** or press **T** to stage at Juniper Traverse, Slate Yard, or Ember Climb. Follow the amber flags in order. Slate Yard stages the truck in low range. There is no timer, and your current gate and completed trails are saved in the browser.

## Phase checks

Start Vite using the command above for each phase.

| Phase | Built | What to try |
| --- | --- | --- |
| 1 | Seeded heightfields, streamed chunks, and three terrain LODs | Press F and fly across several chunk boundaries. Switch back to the truck and drive over the same terrain. |
| 2 | Four-wheel raycast suspension, surface grip, automatic gearing, and recovery | Climb the same slope in high and low range. Press G to adjust spring stiffness and compare how the vehicle settles. |
| 3 | Biomes, instanced vegetation, shallow water, and surface particles | Drive into water and watch for spray and speed loss. Approach a tree slowly to check trunk collision. |
| 4 | Four rigs, garage tuning, fog of war, landmarks, and local saves | Change rigs and tires, place a map pin, and reload. Visit Juniper Lookout to add it to the journal. |
| 5 | Day/night lighting, camp, procedural audio, photo mode, and touch controls | Park and switch to night at camp. Toggle audio and headlights. Use Photo to capture a PNG. Open G to monitor FPS, triangles, and draw calls. |

The simulation steps at 60 Hz and interpolates the chassis and wheels for display. Rendering speed depends on the browser and hardware. The game runs in single-player mode.
