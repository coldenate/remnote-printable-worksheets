# Contributing to Printable Flashcard Worksheets

Use Node 22.15 and npm with the committed lockfile. Start at the repository root. Verify that `npm prefix` points to this directory. Run `npm ci --ignore-scripts`, then `npm run typecheck`, `npm test`, `npm run validate` and `npm run build`.

SDK 0.0.46 bundles its runtime validator. Only its TypeScript declarations import Zod. The npm override pins the patched package for GHSA-mrhx-c7xc-m3w5; the TypeScript path uses its v3 declarations. The override does not replace the bundled validator. Recheck both when updating the SDK.

Keep changes focused. Include a test that fails before a bug fix. Use the public SDK and the narrowest scope that works. Limit reads to selected notes or bounded batches. Avoid fetching the entire knowledge base. For UI changes, check keyboard navigation, light and dark mode and disabling the plugin in a disposable workspace.

Describe any storage, permission or migration changes and update the README and changelog. Use fictional content in examples. Keep credentials, builds, local paths and recordings out of the repository.
