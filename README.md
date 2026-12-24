# Lead Tape Therapy

Works out how to customize a tennis racquet to reach chosen specs, using real strips of lead tape
instead of idealized point weights. Enter the racquet's current specs and the target, and it tells
you what to cut and where to stick it, allowing for the curve of the hoop.

It is a static site: no backend, accounts or stored data.

## Install

You need [Node.js](https://nodejs.org) 24 or later.

```sh
npm install
npx playwright install chromium   # only needed for the end-to-end test
```

## Run locally

```sh
npm run dev
```

Then open the address it prints, normally http://localhost:5173.

To build the static site into `build/` and serve that instead:

```sh
npm run build
npm run preview
```

## Test

```sh
npm test            # everything
npm run test:unit   # calculations only, re-run as files change
npm run test:e2e    # one pass through the built site in a browser
npm run check       # types and accessibility warnings
```

## How it calculates

The formulas, the 10 cm swingweight axis and their reference are described at the top of
[`src/lib/specs-calculator.ts`](src/lib/specs-calculator.ts). Values that still need checking against
real tape and frames, such as the weight of the tape, are in
[`src/lib/assumptions.ts`](src/lib/assumptions.ts). [`CONTEXT.md`](CONTEXT.md) defines the terms.
