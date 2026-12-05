# cell-ui

The family's shared views and components, Svelte 5, complementing [webmidi](https://github.com/yggi/webmidi): audio views first (scope, waveform, level meter, spectrum, waterfall, spectrograph, harmonograph, scalogram), then keys, rolls, the tuner and Cell studio's wheels.
[cell-universe](https://github.com/yggi/cell-universe) is its first consumer; Jambot and Cell studio follow.
The plan is the roadmap issue, [#15](https://github.com/yggi/cell-ui/issues/15); start reading at [docs/MEMORY.md](docs/MEMORY.md).

## Use

```json
"@yggi/cell-ui": "github:yggi/cell-ui#vX.Y.Z"
```

```ts
import { ... } from '@yggi/cell-ui/dsp'; // pure maths, no host
import { ... } from '@yggi/cell-ui/web'; // taps, the frame loop, canvas
import { ... } from '@yggi/cell-ui/widgets'; // the Svelte 5 views
```

It ships source (TypeScript and Svelte), compiled by the consumer's Vite; Svelte 5 is a peer dependency, and there are no runtime dependencies.

## Work on it

`npm install`, then `npm run demo` (every widget on test signals) and `npm run verify` (the gate before a push).
