# Filter4K

Filter4K is a browser extension for [Zen](https://zen-browser.app/) (Firefox 142+) that improves the main video of a page in real time with the Anime4K High-end presets. Everything runs locally in WebGL 2: the extension has no server of its own, sends nothing about your viewing and collects no telemetry.

[Русская версия](README.ru.md)

## Features

- Four Anime4K High-end chains: **A**, **B**, **A+A** (default) and **B+B**.
- One global preset for all sites, plus a per-site exclusion list. Excluding a site also covers its subdomains.
- Attaches automatically to the main video and follows it when a site replaces the episode or the player.
- Stops processing in hidden tabs, releases the GPU context and resumes with the current settings when the tab returns.
- Keeps the original video when frames are unavailable (for example protected streams) and reports the known reason in the popup.
- Monochrome popup with a global switch, a site switch, the preset picker and the live status. The popup interface is currently in Russian.

## Requirements

- Zen based on Firefox 142 or newer.
- WebGL 2 with floating-point color buffers (`EXT_color_buffer_float`).
- Enough video memory for the selected preset. Heavier presets can lower FPS; the extension does not switch them automatically.

## Installation

Release builds of Zen only run Mozilla-signed extensions.

1. Get the signed XPI from the Releases page of this repository. On Windows you can also run `Filter4K-Setup.exe`, which verifies the bundled files and hands the XPI to Zen.
2. In Zen open `about:addons`, click the gear icon, choose *Install Add-on From File…* and pick the XPI.
3. Confirm the installation. Filter4K also attaches to already open tabs when they are activated; reload such a page if the popup suggests it.

The add-on ID `filter4k@local.invalid` is already registered on AMO, so a new signature must be produced from the add-on's own AMO developer account (unlisted distribution).

## Usage

Open Filter4K from the extensions menu. The upper switch is global, the lower one applies to the current site and its subdomains. Pick A, B, A+A or B+B.

The popup shows *Обработка* (processing) and the preset name after the first processed frame, *Ожидание видео* (waiting for video) while no player is selected, and *Оригинал · защищённое видео* (original, protected video) when content protection blocks access to frames.

For development, open `about:debugging#/runtime/this-firefox`, choose *Load Temporary Add-on…* and select `extension/manifest.json`. A temporary add-on disappears when Zen exits.

## Building

The extension ZIP and the Windows installer are built with:

```powershell
./installer/build.ps1
```

The script needs .NET Framework 4.8 (it uses `csc.exe`). The ZIP and `Filter4K-Setup.exe` are written to `.scratch/browser-filters/`.

## Testing

From the repository root:

```powershell
python tests/zen.py
```

FFmpeg must be in `PATH`. Set `ZEN` to the Zen executable if it is not found automatically. The test creates a temporary profile controlled through Marionette, opens a local video and the extension popup, compares frames of one shot, and checks video switching, the preview and disabling processing. Never point it at your main profile.

Set `MPV` to an mpv executable to compare every preset against a reference: the test compares the central area of one frame with mpv rendering without user configuration.

Checks on YouTube, Rutube, Kinopoisk, jut.su and jut-su.net still need to be done by hand: for each stream note the Zen version, whether processing actually happened or why the original was shown, and whether subtitles and fullscreen work.

## Limitations

- The main video is picked by visible area and player hints. In-stream ads, unusual previews, complex layouts, closed shadow trees and several videos playing at once can lead to a wrong pick.
- When frames are unavailable, including protected streams, the original video keeps playing.
- With native browser controls and subtitles the bottom part of the frame can stay original. While multi-line or positioned native subtitles are visible, the whole original frame is shown.
- Picture-in-Picture is not supported.
- Heavy presets can drop FPS and use a lot of video memory.

## Privacy

The extension requests `storage` (for its settings) and `<all_urls>` (to reach embedded players on any site). Frames and settings never leave the browser; the extension makes no external requests and has no telemetry. Its AMO data collection declaration is *none*.

## Repository layout

- `extension/` – the WebExtension: manifest, popup, playback pipeline, WebGL renderer and Anime4K shaders.
- `installer/` – the Windows installer (C#) and its build script.
- `tests/zen.py` – the end-to-end check against Zen.
- `docs/` – architecture notes and ADRs; `GLOSSARY.md` holds the domain terms.
- `.scratch/browser-filters/spec.md` – the feature specification.

## Credits

The nine shaders and their pass order come from [Anime4K](https://github.com/bloc97/Anime4K/tree/7684e9586f8dcc738af08a1cdceb024cc184f426) by bloc97, licensed under MIT. The attribution notices are kept in the shaders.

## License

MIT. See [LICENSE](LICENSE).
