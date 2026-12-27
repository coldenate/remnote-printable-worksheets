# Printable Flashcard Worksheets

## [1.1.0](https://github.com/coldenate/remnote-printable-worksheets/releases/tag/v1.1.0) · 2026-12-27

Added a RemNote Guest screenshot, a quick start guide and direct links to support and version history. Included the MIT license in the plugin package.

Added multilingual text handling and clarified supported card types. Updated the icon, user guide and third-party acknowledgments. The test runner no longer requires a local IPC socket.

Malformed text and card records are counted as skipped. Cancelling during text conversion now stops font checks.

PDF rendering and canvas encoding no longer require the ES2024 `Promise.withResolvers` API.

Closing the window discards the preview and download even when the host takes time to dismiss it. Oversized layouts stop before rendering a preview.

Practice lines and selected options stay visible in forced-colors mode.

Repeated and invalid links now have a separate traversal limit. The preview flags ignored links and partial scans.
