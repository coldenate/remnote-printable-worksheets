![White printer with a worksheet emerging from the tray](public/logo.svg)

# Printable Flashcard Worksheets

Print a branch of RemNote flashcards as a **study sheet** with answers below dividers or a **practice test** with room to write. Choose US Letter or A4. The PDF is generated locally, including when the cards use more than one language.

![Layout illustration: the Montréal river question has the St. Lawrence River below a divider on the study sheet, and three blank writing lines on the practice test.](public/workflow.svg)

## Get started

Use desktop RemNote with a modern browser engine that supports `Intl.Segmenter`, canvas, local fonts and sandboxed downloads. This project does not assume a marketplace listing. If your host supports local ZIP installation, select the built **PluginZip.zip** in plugin settings, not a source ZIP. For development, serve the contents of **dist/** from a loopback static server with CORS enabled. In **Settings → Plugins → Build**, add its root URL as a local development plugin.

1. Make a basic card with **Which river flows through Montréal?** on the front and **The St. Lawrence River.** on the back. Enable forward practice. Select the card or its outline heading.
2. Run **Printable Flashcard Worksheets** from the command menu. A text selection uses the entire Rem. With no selection, the command uses the focused Rem, then the active document. **Cancel** discards a scan.
3. Check the question count. Expand **skipped** to see what was left out. Choose **Study sheet → US Letter → Download PDF** for the answer sheet.
4. In the same preview, choose **Practice test → A4** and download again. The answer is replaced by writing lines. Print each file at actual size on matching paper.

### Which cards work?

**Not all card types.** The command accepts enabled, complete, basic text cards on ordinary or concept Rem. It uses actual active card directions, not arrows inferred from the text.

| Practice direction | Study sheet | Practice test |
| --- | --- | --- |
| Forward only | Front, then back | Front only |
| Reverse only | Back, then front | Back only |
| Two-way | Both directions | One prompt: **Forward · front** (default) or **Reverse · back** |

The two-way choice applies across the test. Download twice for separate directions. It does not change your cards. Practice files omit solutions before layout, including image generation and metadata. A prompt can still reveal another answer if you wrote overlapping cards.

- **Skipped:** missing or empty sides, malformed text or card data, plain headings, absent or disabled cards, incomplete two-way pairs, clozes, media, image occlusion, multiple choice, multiline cards and their items, descriptors, slots, portals, embedded references and complex inline content. Superscript, subscript, strikethrough and card hints are not printed. Simple emphasis and inline code become plain text.
- **Order and limits:** ordinary children are read depth first, once per ID. References and portals are not followed. The scan stops at 500 distinct Rem or 200 directed questions, before choosing the layout. A separate limit of 5,000 outline entries bounds work on repeated or invalid links. A two-way pair normally consumes two slots, so a capped practice test may contain fewer prompts. Warnings flag invalid links and partial scans. Only visited Rem can count as skipped.
- **Pagination:** long sides continue in numbered boxes. Hard line breaks remain; horizontal whitespace is normalized. Choose smaller branches above 250,000 UTF-16 units, 250 pages or 40 MB of encoded text images.

### Languages and print quality

Text is normalized to NFC. Paragraphs covered by bundled **Lato** stay selectable in the PDF, including common accented Latin, Greek and Cyrillic. For example, decomposed `e` plus an acute accent normally becomes `é`.

A paragraph needing extra marks or other scripts uses the browser’s local shaping and bidirectional layout. **The whole paragraph then prints as high-resolution images, not searchable text.** These lines can include Chinese, Japanese, Korean, Arabic, Hebrew, Devanagari and Thai where matching desktop fonts are available. Language-specific letterforms depend on the local fonts. Lines wrap at word boundaries when possible and split long tokens only between grapheme clusters. Text outside the Basic Multilingual Plane, including many emoji and rare Han characters, is not supported. Neither are explicit bidirectional controls, join controls, variation selectors, isolated combining marks or arbitrary rich formatting. This is not universal Unicode coverage.

If either side has an unsupported character, the whole card is skipped with a code such as `U+6F22`. Check local font support for that character and reopen the command. When canvas or font loading is unavailable, only the embedded-font path is available. Preview text uses the host’s fonts; inspect the saved PDF for shaping and line breaks before printing a class set.

## Privacy, troubleshooting and removal

The sandbox requests **All:Read** because selected roots may span branches and focus moves into the popup. It reads only the chosen outline within the limits above. No note writes, storage, analytics, font downloads, remote rendering or file uploads. System font files are not copied into the PDF.

- **No printable cards?** Select a parent with enabled basic cards and inspect the skipped reasons. A focused plain note alone has no questions.
- **No file?** Wait for the page count, then activate **Download PDF** directly. Check sandbox download permissions. If the layout is too large or a line cannot be shaped safely, try a smaller selection.
- **Reset or remove:** press Escape or **Close** to discard the preview and settings. If the window stays open with a close error, press **Close** again. Disable or remove the plugin in plugin settings. Downloaded PDFs remain on disk until you delete them.

## Build and check

Use Node.js 22.13 or newer, npm and Git from this standalone repository root. The SDK validator uses the Git top level.

```sh
npm ci
npm run typecheck
npm test
npm run validate
npm run build
```

The build produces `dist/` and `PluginZip.zip`. For a multilingual visual check, run `npm run test:browser`, open the printed local HTML file with CJK and Arabic fonts installed, and wait for the tab title **Passed**. Save the six synthetic PDFs into an empty directory. With Poppler installed, run `node tests/inspect.mjs <directory>` to check text and metadata and render PNGs. Inspect the images for joined Arabic, mark placement, mixed-script order, wrapping and page edges. This fixture exercises the renderer, not RemNote installation.

## Licenses

Copyright © 2026 coldenate. This plugin is available under the [MIT License](LICENSE.txt).

Lato Regular is distributed under the SIL Open Font License 1.1 (`assets/OFL.txt`). See `assets/NOTICES.txt` and `assets/Apache-2.0.txt` in source, or `OFL.txt` and `THIRD-PARTY.txt` in the installation package, for font and dependency notices.
