# Ghost Lab — Physics Playground

A browser-based interactive fluid and soft-body sandbox with a dark, Linear-inspired studio interface. The simulation runs locally in Canvas 2D using ES modules; the fluid solver uses Float32Array buffers and a fixed 1/60 s timestep. The frontend has no additional runtime dependency beyond the repository's existing React and icon packages.

## Explore

- **Fluid emitter:** click or drag in the viewport to inject dye and momentum.
- **Force stir:** push the velocity field and nudge nearby soft-body nodes.
- **Soft bodies:** spawn pressurized jelly circles, spring-lattice blocks, and cloth curtains from the tool list.
- **Physics controls:** tune gravity, viscosity, stiffness, and simulation time scale; pause, resume, or advance a frame.
- **Debug overlays:** show the velocity vector field and soft-body constraint nodes.
- **Presets:** Fluid study, Wind tunnel, Lava lamp, and Dam break.
- **Live telemetry:** monitor frame rate, step time, constraint count, and grid cells.

Keyboard shortcuts: `Space` toggles pause, `E` selects the fluid emitter, `S` selects force stir, `B` selects the soft-body tool, and `R` resets to Fluid study.

## Run locally

Requirements: Node.js 22+ and pnpm 11.25.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

## Verify

```sh
pnpm test
pnpm build
```

The existing FastAPI authentication service and Android wrapper remain in the repository, but the new physics playground frontend does not require authentication or a backend server.
