# Threadfolio

Turn a ChatGPT conversation into a study handout, a searchable PDF, a standalone web page, or a book for your e-reader. Pick individual replies, choose a document theme, and download the result directly from your browser.

**[Download Threadfolio 1.2.0 for desktop Chromium browsers](https://raw.githubusercontent.com/hrithikisonfire-web/Threadfolio/main/downloads/Threadfolio-1.2.0.zip)** · [Installation](#install-in-your-browser) · [First export](#your-first-export) · [Developer guide](#for-developers) · [MIT license](LICENSE)

![Threadfolio’s export studio with the Tidal theme, a table and message controls](docs/images/03-export-studio.webp)

## Install in your browser

1. Download the ZIP above. On Windows, right-click it and choose **Extract All**. On macOS, double-click the ZIP. Keep the extracted folder somewhere permanent.
2. Open a new browser tab and enter the address for your browser from the table below.
3. Enable **Developer mode**, click **Load unpacked**, and select the extracted folder containing **manifest.json**. If you used GitHub’s **Code → Download ZIP**, choose the inner project folder that contains that file.
4. Check the extensions page for **Threadfolio — Chat Exporter**. Open the extensions menu in your toolbar and pin Threadfolio if you want one-click access.
5. Open or refresh an existing conversation on ChatGPT. Click **Export** in the lower-right corner of the conversation or click Threadfolio in the browser toolbar.

| Desktop browser | Address to enter | Installation controls |
| --- | --- | --- |
| Google Chrome | `chrome://extensions` | Turn on **Developer mode** at the top right, then **Load unpacked**. |
| Microsoft Edge | `edge://extensions` | Enable **Developer mode** on the extensions page, then choose **Load unpacked**. |
| Brave | `brave://extensions` | Enable **Developer mode**, then **Load unpacked**. |
| Vivaldi | `vivaldi://extensions` | Enable **Developer mode**, then **Load unpacked**. |

The package targets desktop Chromium 131 or later. Automated rendering and download checks run in Chromium. Edge, Brave and Vivaldi installation steps follow their Chromium extension workflow and await separate browser-by-browser testing. Firefox, Safari and mobile browsers do not have builds in this release.

![Chrome’s official example of the Developer mode switch and Load unpacked button](https://developer.chrome.com/static/docs/extensions/get-started/tutorial/hello-world/image/extensions-page-e0d64d89a6acf.png)

*Browser installation screenshot from Chrome for Developers. The extension pictured there is Google's tutorial example.* [Chrome illustrated instructions](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked) · [Microsoft Edge instructions](https://learn.microsoft.com/en-us/microsoft-edge/extensions-chromium/getting-started/extension-sideloading) · [Vivaldi extensions help](https://help.vivaldi.com/desktop/appearance-customization/extensions/)

**Updating an existing installation** — Close the studio, extract the new release into the same folder, open your browser's extensions page and click **Reload** on Threadfolio. Refresh the ChatGPT tab and reopen the studio.

## Your first export

### 1. Try a sample or open your conversation

The welcome screen offers **Sample conversation**. Try it to see how a file looks before opening your own chat. For a real conversation, open its ChatGPT tab and click **Export**. Click **Select** first if you want to choose messages on the page.

![Threadfolio welcome screen showing the Sample conversation button](docs/images/01-welcome.webp)

![Synthetic chat fixture displaying Threadfolio’s actual in-page Select and Export controls](docs/images/02-open-studio.webp)

### 2. Choose the messages to include

The **Messages** view shows one checkbox per message. Use **All**, **Prompts**, **Replies** or **None** for a starting selection. Shift-click two boxes to select or clear a range. Look at the selected count before downloading.

Type into **Find in messages** to narrow the list. Searching keeps your existing selection. Click **Select only matches** to replace it with the matching messages. Press **Escape** in the search field to return to the complete list. **Jump to section** navigates between speakers and headings in the visible document.

![Searching for “sheltered crevice” and selecting just the matching reply](docs/images/04-select-matches.webp)

### 3. Style and preview the document

Select PDF, PNG, HTML or EPUB to see the theme swatches. Choose **Light**, **Dark**, **Parchment**, **Blueprint**, **Sakura**, **Tidal**, **Midnight** or **Graphite**. The swatches change the page, heading typography, accents, tables and code panels. The studio controls keep a consistent appearance.

Under **Page layout**, set the font, text size, paper, orientation and margins. To reuse this combination, type a name in **Name this layout** and click **Save**. Later, choose it under **Saved layouts** and click **Apply**. Presets are stored in the current browser profile. Paper dimensions, page numbers and page breaks apply to PDF. E-reader applications can override colors and fonts.

Choose **Preview** to inspect the selected messages. Markdown, TXT, JSON and CSV show the actual text that will be exported. The word count and reading time summarize the current selection. Reading time is an estimate at 200 words per minute.

![The same conversation in Midnight with light text and a dark blue reading surface](docs/images/05-midnight.webp)

### 4. Download and open the file

Enter the filename and document title, then click **Download**. For a first test try PDF, open it and search for a sentence from the conversation. For HTML, open the downloaded file in a new browser tab. EPUB opens in an EPUB reader, with a navigation entry for each selected message.

![A standalone HTML download opened offline, with no Threadfolio controls](docs/images/06-offline-reader.webp)

| Format | What you get |
| --- | --- |
| PDF | Paginated document with searchable text and links. Optional contents, bookmarks, speaker icons and page numbers. Short examples stay together when possible. Long tables repeat column headers. **Print with browser** offers native vector printing. |
| HTML | Single offline file with embedded styling, supported images, MathML, syntax coloring and working links. No JavaScript is required to read it. |
| EPUB | Reflowable EPUB 3 with a navigation document, packaged media, MathML and metadata. A reading app controls pagination. |
| Markdown | Headings, code fences, tables, links, math, super/subscripts and research footnotes. Spanned table cells keep subsequent values in their proper columns. |
| TXT | Plain-text turns with readable code and mathematical indices. |
| JSON | Document metadata and one structured record per message, including text and Markdown. |
| CSV | One UTF-8 row per message. Spreadsheet formula-like values are escaped. |
| PNG | A visual export, split into a ZIP of numbered images for very tall chats. |

## Long chats, content options and privacy

- **Refresh** reads currently mounted messages. **Read full chat** scrolls the source conversation to collect older turns and then restores the position. Review the first and last messages in long exports. Chats that stream, switch branches, or conceal older content may need another read.
- Open a Canvas, research report, source list or visible thinking summary before exporting it. Use **Content** to include or exclude supported content. Restricted images fall back to a link or description when the browser cannot embed their pixels.
- **Alt + Shift + P** opens the studio with PDF selected. The browser's extension shortcuts page lets you reassign it if another app uses it.
- Conversation capture and file generation run on the device. Threadfolio reads the conversation shown in the source tab. Browser Sync can synchronize general preferences. Named layouts and optional attribution fields use local extension storage. Published HTML and EPUB files include precisely the selected content and enabled metadata. External links open their respective websites when clicked.
- The extension requests access to the two supported ChatGPT origins, storage, downloads, the active tab and script injection. The toolbar entry can use script injection to attach to a conversation already open at installation.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| “Manifest file is missing” | Extract the ZIP. Select the folder where you can see `manifest.json` alongside `studio.html`. |
| The studio shows only the welcome screen | Open Threadfolio from the ChatGPT conversation you want. A studio opened from the extensions settings has no source conversation. |
| The title appears but the body is empty | Return to the source tab, wait for messages, refresh the chat and reopen Threadfolio. In a connected empty studio, **Paste conversation text** lets you export a manual copy. |
| Older turns are missing | Choose **Read full chat**, allow the source tab to finish scrolling and check the selected count. |
| Download is disabled | Switch to **Messages** and select at least one visible message. Clearing the search shows all captured messages again. |
| A text export copies instead of downloading | Disable **Preferences → Copy text exports to clipboard**. |
| Theme looks different on an e-reader | Check the reader’s publisher styling and night-mode controls. HTML and PDF provide fixed document colors. |
| The updated code does not appear | Reload the extension, refresh the ChatGPT tab, close the old studio and reopen it. |

## For developers

**Run from source.** Clone the repository, then use **Load unpacked** on the repository root. There is no bundler, runtime dependency installation, API key, or server. Every runtime asset ships with the extension.

```sh
git clone https://github.com/hrithikisonfire-web/Threadfolio.git
cd Threadfolio
```

**Edit and reload.** Change a file, reload Threadfolio on the browser's extensions page, refresh the source chat and open a new studio. Inspect the studio tab for layout or exporter errors. Inspect the extension service worker on the extensions page for toolbar or command issues.

| Files | Responsibility |
| --- | --- |
| `manifest.json`, `background.js` | Installation, permissions, toolbar and keyboard entry points. |
| `reader.js`, `chat.js` | Capture the rendered conversation, identify speaker turns, manage in-page selection and read long chats. |
| `studio.html`, `studio.js`, `studio.css` | Selection, search, previews, settings, downloads and status. |
| `themes.js`, `profiles.js`, `report.css` | Document palettes, heading styles and saved layouts. |
| `export.js`, `image.js`, `pdf.js`, `publication.js` | Rich document rendering, serialization, raster output, pagination, HTML and EPUB packaging. |
| `settings.js`, `words.js`, `sample.js` | Defaults, existing interface translations and sample data. New search and preset controls have English and Hindi labels. |

**Build the installable ZIP.** Use Python 3.9+ with its standard library. The packager verifies referenced assets and ZIP integrity. Matching source files produce identical ZIP bytes in the same Python/zlib environment. On Windows, substitute `py -3` for `python` if needed.

```sh
python tools/package.py
```

Output is `dist/Threadfolio.zip`. To write a release artifact, use `python tools/package.py --output downloads/Threadfolio-1.2.0.zip`.

**Run tests.** The formatting tests use Node.js 20+ with no npm dependencies. The UI smoke test requires Python 3.9+ and Playwright. Run these commands from the repository root:

```sh
node tests/formatting.mjs
python -m pip install playwright
python -m playwright install chromium
python tests/studio_smoke.py
```

Use `--chromium /path/to/chromium` to choose an installed Chromium executable or `--screenshots path/to/output` to capture the tutorial screens. The test renders the production studio against synthetic content, supplies a local adapter for extension APIs, and opens the resulting files. It checks all eight formats, theme changes, saved layouts, message filtering, EPUB navigation and embedded images. Test a genuine unpacked installation separately when changing browser permissions, registration or background behavior.

**Adding a theme.** Add a palette entry in `themes.js` with page, ink, muted text, accent, soft fill and border colors. Set the title face and dark flag. Check headings, code, formulas and table contrast in the studio, then export a PDF and HTML file to compare their pages.

**Adding an export format.** Register its label, suffix and MIME type in `settings.js`, add its download and preview behavior in `studio.js`, and exercise it from a normal selection in the smoke test.

## License

Threadfolio is an independent project distributed under the [MIT License](LICENSE). The Chrome installation screenshot belongs to its credited documentation source. The other tutorial screenshots use synthetic conversation content.
