# WiggleFrame

A camera-first movie maker for kids and families. Take individual frames, play them back, and save a movie or an editable project. Frames stay in the browser unless you choose to download them.

## Run locally

Use Node 24 or later.

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. Camera access requires localhost or HTTPS. A plain HTTP LAN URL opened on a phone will not work.

```sh
npm run check
npx playwright install chromium
npm run test:e2e
```

`npm run check` includes the production build and the 100 KiB gzip startup budget. The browser tests exercise that production build. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` if you need to use a local Chromium-compatible executable.

Use **Save Project File** to back up a movie or transfer it to another device. The browser shelf is local to this site and browser profile; clearing site data can remove it. MP4 encoding depends on browser support. If it fails on mobile, open the project on a desktop browser with H.264 encoding support.

See [product scope](docs/product.md), [architecture](docs/architecture.md), and [release checks](docs/release.md). [Open WiggleFrame](https://tristanstcyr.github.io/stop-motion/) to try the live build.
