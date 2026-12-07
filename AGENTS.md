# Stop Motion

- Read [product scope](docs/product.md) and [architecture](docs/architecture.md) before making changes.
- Keep project rules independent of Lit and browser APIs. Keep photos on device and never add a production backend by default.
- Keep the first-load budget at 100 KiB gzip; report editor and encoder chunks separately.
- Run `npm run check` and `npm run test:e2e`. For camera, storage, or export changes use the [device checklist](docs/release.md).
- Commit to main directly for this initial project. The GitHub Actions checks run on pushes; do not open a PR or enable GitHub Pages unless requested.
