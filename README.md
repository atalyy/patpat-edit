# PatPat Edit

**Kara Production · Windows desktop video editor · v0.1.0-alpha**

![Electron](https://img.shields.io/badge/Electron-desktop-47848f?logo=electron)
![React](https://img.shields.io/badge/React-interface-61dafb?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-frontend-3178c6?logo=typescript)
![Python](https://img.shields.io/badge/Python-engine-3776ab?logo=python)
![FFmpeg](https://img.shields.io/badge/FFmpeg-rendering-007808?logo=ffmpeg)
![MIT](https://img.shields.io/badge/License-MIT-8257E8)

[Türkçe](#türkçe) · [English](#english) · [Windows installer](https://github.com/atalyy/patpat-edit/releases/tag/v0.1.0-alpha)

![PatPat Edit with the vertical preview, caption and waveform tracks, and a pending AI plan](docs/screenshots/editor.png)

## Türkçe

PatPat Edit, Türkçe ve İngilizce komutlarla yerel video düzenleme için geliştirilmiş bir Windows uygulamasıdır. V0.1’de klipleri kesebilir, bölebilir, birleştirebilir, sessiz aralıkları temizleyebilir, konuşmayı altyazıya dönüştürebilir ve filigransız MP4 dışa aktarabilirsin.

### Kurulum ve kullanım

1. [Releases](https://github.com/atalyy/patpat-edit/releases) sayfasından Windows x64 kurulum dosyasını indir ve çalıştır. Kurulum masaüstü ve Başlat menüsü kısayolları oluşturur. Alpha kurulum paketi imzasızdır.
2. **Ayarlar** bölümünde Python, FFmpeg ve FFprobe durumunu kontrol et. Eksikse **Temel araçları kur** seçeneğini kullan. Otomatik altyazı için **Altyazı motorunu ve modeli kur** seçeneğini çalıştır. İlk kurulumda WinGet, PyPI ve model deposuna internet erişimi gerekir.
3. Bir video içe aktar veya dosyayı pencereye bırak. Zaman cetvelinden imleci konumlandır, makasla böl veya klip aralığını saniye cinsinden ayarla. Klipleri sürükleyerek yeniden sırala. Video, kaynak ses ve altyazı ayrı satırlarda görünür.
4. PatPat AI’a **“İlk 5 saniyeyi sil”**, **“Videoyu 30 saniyeye indir”**, **“Sessizlikleri temizle ve dikey formata dönüştür”** veya **“Türkçe altyazı ekle”** yaz. Önerilen planı ve süre değişimini incele, sonra uygula. İşlemi geri alabilir veya yeniden uygulayabilirsin.
5. **Altyazı** panelinde tanınan kelimeleri düzelt ve SRT veya VTT kaydet. **Önizleme** panelindeki film simgesi, kadraj ve gömülü altyazılarla düşük çözünürlüklü bir MP4 üretir. **Dışa aktar** penceresinde profil, kadraj, çözünürlük, kare hızı ve kaliteyi seç.
6. **Ctrl+S** ile projeyi `.patpat` olarak kaydet. Son otomatik kayıt **Son çalışmayı kurtar** üzerinden açılır. Proje dosyası yerel medyanın konumunu kaydeder. Medyayı aynı konumda tut.

## English

PatPat Edit is a Windows desktop editor for local video workflows guided by Turkish or English commands. V0.1 supports trimming, splitting, reordering, silence removal, speech captions and watermark-free MP4 export.

### Install and use

1. Download the Windows x64 installer from [Releases](https://github.com/atalyy/patpat-edit/releases). Setup creates Start menu and desktop shortcuts. This alpha installer is unsigned.
2. Open **Settings** to check Python, FFmpeg and FFprobe. Use **Install core tools** for missing components. For automatic captions, select **Install caption engine and model**. Initial setup requires internet access to WinGet, PyPI and the model repository.
3. Import or drop a video. Use the ruler to set the playhead. Split with the scissors or set the clip’s in/out points in seconds. Drag clips to reorder them. Video, source audio and captions appear on separate rows.
4. Try **“Delete the first 5 seconds”**, **“Trim the video to 30 seconds”**, **“Remove silence and convert to vertical”**, or **“Add English captions”**. Review the edit plan and duration, then apply. Undo and redo use the top toolbar.
5. Correct recognized words under **Captions** and save SRT or VTT. The film button in **Preview** renders a reduced-size MP4 with the actual frame and burned captions. **Export** includes social presets, framing, resolution, frame rate and quality.
6. Save a `.patpat` project with **Ctrl+S**. **Recover last session** opens the latest autosave. The project refers to the original files on disk, so keep the source files at their recorded locations.

<details>
<summary>Home and export screenshots / Ana ekran ve dışa aktarma görüntüleri</summary>

![Home screen](docs/screenshots/home.png)

![MP4 export settings](docs/screenshots/export.png)

</details>

## Development / Geliştirme

Prerequisites / Gereksinimler

- Windows 10/11 x64, Node.js 22 or later, Git, and Python 3.12 for the optional captions environment.
- FFmpeg and FFprobe on PATH or installed via WinGet package `Gyan.FFmpeg`. The FFmpeg build must include `libx264`, the `subtitles`/libass filter and the `scale` filter’s `reset_sar` option. FFmpeg 9.1 was used for validation.
- Faster-Whisper 1.2.1 and its multilingual `tiny` model are installed separately by the caption setup button.

~~~powershell
npm ci
node node_modules/electron/install.js
npm run build
npm start
npm run dist
~~~

`npm run dist` builds the Windows NSIS installer in `release/`. For an offline editor session, leave the viewing and rendering tools installed and download the optional Whisper model before disconnecting.

~~~powershell
.\tests\make-fixture.ps1
# Optional with an installed Turkish Windows voice: .\tests\make-turkish.ps1
$env:PATPAT_TEST_MODELS = Join-Path $env:APPDATA 'patpat-edit/models'
.\.venv\Scripts\python.exe tests/test_engine.py
node tests/test_desktop.mjs --screenshots
~~~

Create the optional development environment with `py -3.12 -m venv .venv` followed by `.\.venv\Scripts\python.exe -m pip install faster-whisper==1.2.1`. If the app installed captions in its private runtime, you can run the engine tests with `$env:APPDATA\patpat-edit\whisper\Scripts\python.exe` instead. Omit `PATPAT_TEST_MODELS` when testing core editing only. The fixture uses an original procedural landscape and Windows speech synthesis. The test media, local project paths and model cache are excluded from the repository.

## Architecture / Mimari

- **React, TypeScript, Vite, Zustand** render the editor and keep undo/redo snapshots. Editing operations are stored as source intervals. Audio and subtitle rows follow the associated video clips.
- **Electron** mediates file dialogs, sandboxed preload calls, local streaming, background tasks, atomic project saves and recovery. File contents remain local. The renderer receives scoped media URLs.
- **Python, FFmpeg, FFprobe** probe sources, detect silence, render normalized clips and verify H.264/AAC output. The assistant produces typed operations. Rendering validates the timeline and constructs FFmpeg argument arrays.
- **Faster-Whisper** runs locally on CPU. Word timings are stored in source time and projected onto the edited timeline at export.

[Architecture and reference review](docs/ARCHITECTURE.md) · [Validation](docs/VALIDATION.md) · [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md) · [Third-party notices](docs/THIRD_PARTY.md) · [MIT license](LICENSE)
