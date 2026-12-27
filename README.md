# Printable Flashcard Worksheets

[![Install from the RemNote marketplace](https://raw.githubusercontent.com/coldenate/remnote-printable-worksheets/main/.github/badges/remnote.svg)](https://www.remnote.com/plugins/remnote-printable-worksheets) [![GitHub release v1.1.0](https://raw.githubusercontent.com/coldenate/remnote-printable-worksheets/main/.github/badges/v1.1.0.svg)](https://github.com/coldenate/remnote-printable-worksheets/releases/tag/v1.1.0)

Turn a branch of basic text cards into a PDF. Choose **Study sheet** to review questions with their answers or **Practice test** to leave space for handwriting. Both layouts support US Letter and A4.

[Install from the RemNote marketplace](https://www.remnote.com/plugins/remnote-printable-worksheets) or search for **Printable Flashcard Worksheets** in **Settings → Plugins**.

![Study sheet in RemNote Guest showing four questions on US Letter paper. Wind appears beneath the question about surface currents.](public/screenshot.png)

## Make a worksheet

1. In RemNote on desktop or web, select cards or their parent heading. Run **Printable Flashcard Worksheets** from the command menu. A text selection includes the entire Rem. With nothing selected, the plugin uses the focused Rem, then the active document.
2. Check the question count and expand **skipped** to see exclusions. Use **Cancel** to stop a scan.
3. Choose your layout and paper size. Wait for the page count, then select **Download PDF**. Change layouts and download again if you want both files.
4. Open the saved PDF to check page breaks and fonts. Print at actual size on matching paper.

**Before sharing a practice test**, check the prompts. The plugin leaves solutions out of the layout, images and metadata, but one question can still give away another answer.

## Which cards will print?

The plugin uses enabled, complete basic text cards on ordinary or concept Rem. Practice direction comes from the active cards.

| Direction | Study sheet | Practice test |
| --- | --- | --- |
| Forward only | Front, then back | Front only |
| Reverse only | Back, then front | Back only |
| Two-way | Both directions | Choose **Forward · front** or **Reverse · back** |

The two-way choice applies to the whole test. Download once per direction for two tests. Neither choice changes your cards.

- **Skipped content** includes empty or malformed sides, plain headings, disabled cards, incomplete pairs, clozes, media, image occlusion, multiple choice, multiline cards and their items, descriptors, slots, portals, embedded references and complex formatting. Simple emphasis and inline code become plain text. Hints, superscript, subscript and strikethrough are omitted.
- **Large selections** stop at 500 distinct Rem, 200 directed questions or 5,000 outline entries. A two-way pair normally uses two question slots before layout. The scan follows ordinary children once per ID and skips references and portals. Only visited Rem can count as skipped. If the preview reports a partial scan, split the branch and try again.
- **Long answers** continue in numbered boxes. Hard line breaks remain and horizontal whitespace is normalized. Use smaller sections if you reach 250 pages, 250,000 UTF-16 units or 40 MB of encoded text images.

## Languages and accessibility

Paragraphs supported by the bundled Lato font remain selectable, including common accented Latin, Greek and Cyrillic. When a paragraph needs additional fonts or shaping, the browser renders **the whole paragraph as high-resolution images**. This can support Japanese, Chinese, Korean, Arabic, Hebrew, Devanagari and Thai where matching fonts are available.

Image paragraphs are not searchable or selectable. The PDF does not guarantee screen-reader reading order. Share a text alternative with readers who need one.

If either side contains an unsupported character, the plugin skips the card and reports a code such as `U+6F22`. Check installed fonts and reopen the command. Many emoji, rare Han characters, join controls, variation selectors, explicit bidirectional controls and isolated combining marks are unsupported. Use a current browser with `Intl.Segmenter`, canvas, local fonts and downloads enabled.

## Privacy and removal

The sandbox requests **All · Read** because selected branches can span documents and focus moves to the preview. It reads only the selected outline within the limits above. The plugin generates PDFs on your device, never edits notes, stores no card data and sends nothing to an external service. It neither downloads fonts nor copies system font files into the PDF.

Press Escape or **Close** to discard the preview and options. If closing fails, choose **Close** again. Disable or remove the plugin under **Settings → Plugins**. Downloaded files stay on your device until you delete them.

## Support and license

[Report an issue](https://github.com/coldenate/remnote-printable-worksheets/issues) · [Version history](https://github.com/coldenate/remnote-printable-worksheets/blob/main/CHANGELOG.md)

Copyright © 2026 coldenate. This plugin is available under the [MIT License](LICENSE.txt).

Lato Regular is distributed under the SIL Open Font License 1.1 (`assets/OFL.txt`). See `assets/NOTICES.txt` and `assets/Apache-2.0.txt` in source, or `OFL.txt` and `THIRD-PARTY.txt` in the installation package, for font and dependency notices.
