---
name: offroad-game-dev
description: Guides improving and extending a 3D browser off-road driving game in the style of "Over the Hill" (slow, relaxed 4x4 exploration). Use this skill whenever the user works on this game or any similar 3D driving or exploration game in Three.js, including car physics, vehicle handling, controls, terrain, world detail, view distance, sky and lighting, weather (rain, snow, wind), animals, particles, sound, or performance. Use it even if the user only says "the car feels bad", "the world looks flat", "add weather", or "make it more like Over the Hill".
---

# Off-road driving game development

The goal is a calm, tactile, beautiful 4x4 exploration game. It is not an arcade racer. A good result feels heavy, readable and alive: the player should enjoy slowly climbing a hill and looking at the view.

## How to work

1. **Read the existing code first.** Do not rewrite from scratch and do not swap libraries without asking. Improve in place.
2. **Audit before changing.** Write a short list of what is wrong and why (for example: no suspension, grip too high, steering snaps to full lock, fog too close, flat shading with one color). Show it to the user.
3. **One area at a time, in this order:** (1) vehicle physics and controls, (2) camera, sky, lighting and view distance, (3) terrain and world detail, (4) world reacting to the player, (5) weather, wind and animals, (6) audio, (7) performance pass.
4. **Keep the game running after every change.** Never leave it in a broken state between steps.
5. **Expose tunables.** Every physics and look value goes into a live debug panel (lil-gui, or a simple hand-made panel if there is no bundler). The user must be able to tune feel while driving.
6. **After each step report:** files changed, new tunable values, and three specific things to test. Then stop and wait for feedback.
7. **If a feature is too heavy, say so** and offer a cheaper version. Do not silently drop it.

## 1. Vehicle physics and controls

Most "the car feels bad" problems come from a fake car model (a point moving along a heading). Replace it with a rigid body and per-wheel forces.

**Chassis**
- Rigid body with realistic mass (start around 1500 kg), a low center of mass (lower than the geometric center), and sensible angular damping so it does not spin like a top.
- Use a physics engine with a raycast vehicle (Rapier's vehicle controller or cannon-es RaycastVehicle). If the project has no physics engine, ask before adding one.
- Fixed physics step (60 Hz), accumulator loop, and interpolated rendering. Variable timestep physics causes jitter and tunneling.

**Suspension (per wheel)**
- Raycast down from each wheel mount. Spring force = stiffness x compression, damping force = damping x compression velocity. Clamp travel.
- Starting point: rest length about 0.5 m, travel about 0.3 m, stiffness in the range that lets the car sink slightly under its own weight, damping near critical (about 0.6 to 0.8 of critical) so it does not bounce forever.
- Add anti-roll bars (transfer force between left and right wheels) to stop it rolling over too easily.

**Traction (per wheel)**
- Compute forward and lateral slip separately. Lateral friction should fight sideways sliding; forward force comes from the drivetrain and brakes.
- Friction depends on the surface under that wheel. Starting multipliers (tune them): tarmac or hard dirt 1.0, grass 0.7, gravel 0.6, sand 0.5, mud 0.35 with extra rolling resistance, snow 0.3, wet rock 0.45, shallow water 0.6 with strong drag.
- Include a friction circle, so full throttle reduces cornering grip.
- Tire presets (road, all-terrain, mud) scale these multipliers per surface.

**Drivetrain**
- Engine torque curve (low torque at idle, peak mid-range, falling at redline), a gearbox with several gears plus a low-range option for steep climbs, and RPM that follows wheel speed.
- 4WD, front or rear drive options, with a locked-differential toggle. Unequal wheel traction should matter on slopes.
- Throttle, brake and steering inputs are smoothed. Throttle ramps in over about 0.2 to 0.4 s.

**Steering and recovery**
- Max steering angle shrinks as speed rises. Input smoothing: a tap should not slam the wheel to full lock. Return to center smoothly.
- Handbrake locks the rear wheels.
- Slopes: gravity should pull the car downhill, engine braking should help on descents, and the car should be able to stall or lose traction when climbing too steeply.
- A "recover" button that flips the car upright at its current position with a short cooldown. Rollovers should be possible but forgiving.

**Feel targets**
- Slow, heavy and communicative. Visible body roll in corners, pitch on slopes, weight transfer under braking, and wheels that droop when the car crests a hill.
- Top speed in normal play should feel modest. If the user can fly across the map in a minute, the world will feel small.

**Controls**
- Keyboard, gamepad (analog sticks and triggers) and touch. Normalize them into one input state (steer -1..1, throttle 0..1, brake 0..1, handbrake, recover, camera).
- Never read raw key events inside physics. Read the normalized, smoothed state.

## 2. Camera, view distance, sky and lighting

- **Chase camera** with smooth follow (spring or critically damped), look-ahead along velocity, a slight lag when accelerating, and terrain collision so it never goes underground. Optional cockpit and free photo camera.
- **View distance:** set camera far plane high (several km) and use fog density to fade distant terrain into the sky color. Far mountains should be visible as soft, hazy silhouettes. Keep near plane reasonable (about 0.3 to 0.5) to avoid z-fighting.
- **Fog:** exponential fog tied to time of day and weather. Fog color should match the horizon color of the sky, otherwise there is a visible seam.
- **Sky:** gradient sky dome or atmospheric scattering shader, sun disc and glow, moon, stars at night, soft procedural clouds that move with the wind.
- **Light:** a directional sun with shadow map (use cascades or a shadow camera that follows the player), a hemisphere or ambient light that changes color through the day, warm low sun at dusk and dawn, cool moonlight at night, working headlights.
- **Image quality:** ACES tone mapping with sensible exposure, sRGB output, subtle vignette, and a per-biome color palette. Flat gray images usually mean missing contrast and missing color variation, not missing polygons.
- **Day/night cycle:** one time-of-day variable that drives sun position, light colors, fog, sky and stars. Expose it in the debug panel with a pause and scrub control.

## 3. Terrain and world detail

- **Terrain generation:** layered noise: large-scale shape, ridged noise for mountains, domain warping for natural valleys, and small bumps for micro-detail. Use a seed so the world is deterministic.
- **Chunk streaming** around the player with at least 2 to 3 LOD levels. Seams between LOD levels must be stitched or skirted. Collision uses a heightfield from the same height function so visuals and physics match exactly.
- **Ground look:** blend ground types (grass, dirt, sand, rock, snow, mud) by height, slope and a moisture or biome noise. Add color variation per vertex or a splat texture so no area looks uniformly flat. Steep slopes show rock.
- **Biomes:** forest, open plains, desert, rocky highlands, snowy peaks, river valleys. Each has its own palette, vegetation, ground friction mix and ambient sound.
- **Detail objects (all instanced):** several tree types, bushes, grass patches, rocks of varying size, logs, flowers, reeds near water, snow-covered pines at altitude. Use density maps by biome and slope, random rotation and scale, and per-instance color variation.
- **Points of interest:** cabins, ruins, a lighthouse, a bridge, lookouts, a hidden spot. Place them with the seed and make them visible from far away so the player always has something to drive toward.
- **Water:** rivers, ponds and lakes with a simple shader (gentle waves, depth-based color and transparency, shoreline foam). Shallow water is drivable and slows the car; deep water blocks or pushes back.
- **Scale:** the world should be big (several km across). Generate and unload chunks without frame drops: spread work across frames and use a worker thread for heavy generation if needed.

## 4. The world reacts to the player

- **Particles by surface:** dust on dry ground, mud spray, snow spray, water splashes with ripples, sparks or dust on rock scrapes. Particle rate depends on wheel speed and slip.
- **Tracks:** wheel marks in mud, sand and snow (a decal strip or a trail mesh that fades).
- **Vegetation response:** grass and small bushes bend away as the car passes; thin trees and fences can break or be pushed; big trees, rocks and buildings are solid. Do not make every plant a rigid obstacle.
- **Sound by surface:** each surface has its own tire sound; add water wading, gravel crunch, suspension creaks and impact thumps scaled by impact speed. Engine sound follows RPM and load.
- **Camera feedback:** subtle shake on rough terrain, and dirt or rain streaks only if they stay unobtrusive.

## 5. Weather, wind and animals

**Weather**
- A weather state machine with smooth blending between clear, cloudy, fog, rain, storm and snow. Drive everything from a few shared variables (cloudiness, precipitation, fog density, wetness, snow cover, wind) rather than separate if-statements everywhere.
- Rain: camera-attached particle streaks, ripples on water and ground, darker and glossier wet terrain, puddles in low areas, reduced traction, rain sound, lightning flashes and delayed thunder in storms.
- Snow: falling flakes, gradual snow cover on ground and trees, reduced traction, muffled sound.
- Weather must make sense for the location: snow in cold high areas, fog in valleys, storms rarely in deserts.

**Wind**
- One shared wind vector and strength. Read it in the grass and tree sway shaders, cloud movement, leaf, dust and snow particles, and the wind sound. Add gusts with a slow noise function so wind is not constant.

**Animals and life**
- Simple low-poly animals with a tiny state machine: idle, wander, alert, flee. Examples: deer and rabbits that run when the car gets close, birds that burst out of trees and fly in flocks, fish that jump in lakes, a fox or bear far from the road.
- Spawn by biome and time of day, in a ring around the player (spawn outside view, despawn far away) so the cost stays constant.
- Ambient life: birdsong by day, crickets and owls at night, insects and fireflies at dusk, falling leaves in forests, distant animal calls.
- Animals must never block the player in a frustrating way. Collisions should push them away or make them flee, with no damage and no gore.

## 6. Audio

- Web Audio API. Engine layers crossfaded by RPM and load, tire noise by surface and slip, wind by strength, water, rain and thunder.
- Start audio only after a user gesture. Add a master volume and mute option.
- Calm, minimal music or ambient pads at low volume. Never drown out engine and nature sounds.

## 7. Performance rules

- Target a stable 60 fps on a mid-range laptop. Always provide Low, Medium and High quality settings (shadow size, draw distance, vegetation density, particle counts, water quality).
- Use InstancedMesh, frustum culling, LOD, merged geometry where it makes sense, shared materials and no per-frame allocations (reuse vectors and matrices).
- Spread chunk generation across frames, cap particles, pool objects instead of creating and destroying them.
- Measure before optimizing: add an FPS and draw-call counter to the debug panel.

## Common mistakes to avoid

- Faking the car with a single point and a heading. It will never feel right.
- Visual terrain and collision terrain using different height functions, which makes the car float or sink.
- Variable timestep physics, causing jitter and tunneling.
- Fog color not matching the sky horizon.
- Every plant being a solid collider.
- Too much speed. Slow driving makes the world feel big.
- Adding many features at once and breaking the game. Make one change, test, then continue.
- Reproducing another game's assets. Use original names, models, art and audio.

## Checklist before saying a step is done

- The game runs with no console errors.
- The new values are in the debug panel.
- Driving still feels good on flat ground, a steep climb, a descent, mud, snow and water.
- Frame rate is acceptable on the Medium setting.
- You told the user what changed, what to tune, and three things to test.




Act as the art director and graphics engineer for my existing 3D browser off-road driving game (Three.js, relaxed exploration in the spirit of "Over the Hill"). Do NOT rewrite the game. Read the current code, then raise the visual quality as far as possible while keeping 60 fps on a mid-range laptop. Use original art only.

THE GOAL
When someone takes a screenshot at any random moment, it should look like a poster. Aim for a calm, warm, stylized, slightly dreamy low-poly look. Cohesion beats detail: a limited palette, soft light, strong atmosphere, and a clear sense of scale are worth more than extra polygons.

STEP 0: ART BIBLE (do this first and show me)
Write a short art bible before touching code:
- One-sentence mood (for example: "a quiet road trip through a warm, hazy, hand-painted landscape").
- A palette of 5 to 6 named hex colors per biome (forest, plains, desert, highlands, snow, coast) and per time of day (dawn, noon, golden hour, dusk, night). Use a consistent hue logic: warm highlights, cool shadows, desaturated distance.
- Shape language: simple faceted forms, few materials, no noisy textures.
- Rules: what is allowed (soft gradients, flat-shaded facets, subtle grain) and what is banned (pure black, pure white, saturated neon, mixed art styles).
Then check every change against the art bible.

LIGHT AND COLOR (the biggest win)
- Lighting is the hero. Use a warm key light (sun) and cool fill (sky hemisphere light). Shadows should be tinted blue or purple, never black.
- Golden hour as the default start time, with long soft shadows. Build the day/night cycle with hand-tuned color keyframes (sun color, sky top/horizon colors, fog color, ambient color) rather than physically exact values.
- ACES filmic tone mapping, correct sRGB output, and tuned exposure per time of day.
- Post-processing (EffectComposer, keep it cheap): very subtle bloom on the sun and headlights, vignette, a gentle color grade (lift shadows slightly toward teal or purple, highlights toward warm), and very light film grain. Optional SSAO or a fake ambient-occlusion tint in crevices on High quality only.
- Rim light on the car and animals so they separate from the background.

SKY, ATMOSPHERE AND DEPTH
- A custom gradient sky shader: deep top color, bright warm horizon band, a soft sun glow, stars fading in at night, and a moon with a halo.
- Soft stylized clouds (layered noise or billboard cards) that are lit from below at sunset.
- Height fog and distance fog with a color that matches the horizon. Make distant hills lighter, bluer and lower in contrast (atmospheric perspective) so that 3 to 5 distinct layers of hills are visible. This gives the strong sense of scale and depth.
- God rays or light shafts through trees at low sun angles (a cheap screen-space or billboard version).
- Dust motes and floating pollen drifting in the sunlight.

TERRAIN AND GROUND
- Replace uniform ground color with a smooth blend of ground types based on height, slope and moisture, plus low-frequency color noise so nothing looks flat. Add subtle faceting or flat shading for the stylized look.
- Paths and tire-worn dirt where the car drives, wet darker soil near water, lighter dry patches on ridges, rocky outcrops on steep slopes, snow caps with soft edges.
- Fine detail through scattered small elements (pebbles, grass tufts, flowers, fallen leaves), not texture noise.

VEGETATION AND PROPS
- Instanced trees with several silhouettes, per-instance color, scale and lean variation. Foliage as clustered, slightly translucent low-poly shapes with a vertex-shader sway driven by wind. Autumn, green and pine variants by biome.
- Grass with gradient color (darker base, brighter tips), wind waves rolling across the field, and bending when the car passes.
- Rocks with faceted shapes and moss or snow on top faces. Fences, cabins, a lighthouse, ruins, and signposts with warm glowing windows at dusk.
- Place props in believable clusters and with intentional composition: leading lines (roads, rivers) toward landmarks, framed viewpoints, and a hero feature visible from many places.

WATER
- A stylized water shader with depth-based color from turquoise (shallow) to deep blue, soft shoreline foam, gentle ripples, sky reflection, sparkle in sunlight, and ripples and splashes where the car enters.

THE CAR
- A charming, readable silhouette with a warm paint color, slightly chunky proportions, simple glass with reflection of the sky, headlights and taillights that glow at night, and visible dust or mud buildup that gradually accumulates.
- Suspension movement, wheel spin and body roll must be clearly visible. Add a soft blob shadow plus real shadows.

PARTICLES AND WEATHER VISUALS
- Dust trails lit by the sun, mud and snow spray, water splashes, falling leaves, fireflies at dusk, fog banks in valleys at dawn, rain with streaks and ripples, snow with soft flakes and accumulation, lightning flashes that briefly light the whole scene.
- Every weather state has its own color grade (cold and blue for snow, green-gray for storms, golden for clear dusk).

CAMERA
- Smooth, cinematic chase camera with gentle lag, speed-based FOV change (small), look-ahead, and a lower camera at sunset moments. Add a photo mode with free camera, depth of field, FOV, time-of-day and weather controls, and a clean screenshot (no UI).
- An optional slow "cinematic idle" camera orbit on the title screen.

UI AND TYPOGRAPHY
- Minimal HUD that matches the art bible: a thin compass strip, a small speed and gear readout, a map with a hand-drawn paper look. Use one clear, characterful font pair, generous spacing, soft translucent panels, and fade the HUD out when the car is idle or in photo mode.
- A beautiful title screen with the game's own scene in the background. Smooth, short transitions. No default browser-looking buttons.

AUDIO MOOD (supports the look)
- Warm, sparse ambient music and nature sounds whose mix changes with time of day and weather.

QUALITY AND PERFORMANCE
- Provide Low/Medium/High presets controlling shadow resolution, post-processing, vegetation density, draw distance, particle counts and water quality. The Low preset must still look good, just simpler.
- Use instancing, LOD, and no per-frame allocations. Report FPS and draw calls in the debug panel.

PROCESS
1. Deliver the art bible, then wait for my approval.
2. Work in this order: sky + light + fog + tone mapping and grading, terrain color, vegetation and props, water, car, particles and weather visuals, camera and photo mode, UI.
3. After each step, expose the new values in the debug panel (colors, fog density, bloom strength, grade, wind sway), and give me 3 spots and times of day to look at, so I can judge it.
4. If you can render screenshots, take them at golden hour, noon, dusk, night, rain and snow, and critique them yourself against the art bible before showing me. Fix anything that looks flat, noisy, oversaturated, or inconsistent.
5. Keep the game playable after every change.