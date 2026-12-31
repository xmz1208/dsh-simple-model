<p align="center">
  <img src="docs/assets/readme/header.svg" alt="dsh-simple-model" width="760">
</p>

<p align="center">
  <a href="README.md">中文</a> | <strong>English</strong>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-simple-model"><img alt="npm" src="https://img.shields.io/npm/v/dsh-simple-model?style=flat-square&color=6c5ce7"></a>
  <a href="https://www.npmjs.com/package/dsh-simple-model"><img alt="npm downloads" src="https://img.shields.io/npm/dm/dsh-simple-model?style=flat-square&color=4b6fff"></a>
  <a href="https://github.com/xmz1208/dsh-simple-model/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/xmz1208/dsh-simple-model?style=flat-square&color=eab308"></a>
  <a href="LICENSE"><img alt="license" src="https://img.shields.io/badge/license-MIT-2f6f4f?style=flat-square"></a>
</p>

# dsh-simple-model

A DeepSeek Harness plugin for importing, downloading, configuring and running local **GGUF** models with **llama.cpp**.

- **Import model** entry in the composer model menu: drop a `.gguf` file into the box, or download one from the built-in browser;
- **dsh-simple-model** settings section: model management, automatic parameter selection, start console with live logs, and model downloads from **ModelScope** and **Hugging Face**;
- Only `.gguf` files runnable by llama.cpp are accepted or offered;
- Started models appear in the model selector and work as normal chat models (streaming text, reasoning content, tool calls);
- Bundled llama-server runtimes for Windows x64 (Vulkan), macOS arm64 (Metal), and Linux x64 (Vulkan);
- `llama-server` processes are stopped when the plugin unloads or Harness exits, and stale processes are cleaned on the next start.

## Compatibility

- Supports DeepSeek Harness **`0.3.0-alpha.1` and newer** (`engines.dsh: >=0.3.0-alpha.1`).
- Tested against every published DSH release after 0.3: `0.3.0-alpha.1`, `0.3.0-rc.1`–`rc.5`, `0.4.0-alpha.1`–`alpha.3`, `0.4.0-rc.1`–`rc.2`, and `0.4.1-alpha.1` — Host API, settings page, model start, model selector and import entry all pass. See [compatibility notes](docs/兼容性.md) (Chinese).
- Starting with DSH 0.4, the model menu opens the model list first when no model is selected; the “Import model” entry appears in the root menu after selecting a model. The import dropzone in Settings is always available.

## Promo video

<p align="center">
  <a href="docs/assets/dsh-simple-model-promo.mp4">
    <img src="docs/assets/readme/promo-poster.jpg" alt="dsh-simple-model 60-second promo video" width="820">
  </a>
</p>
<p align="center"><em>▶ Watch the 60-second promo: from hours of manual setup to import, start, chat</em></p>

<p align="center">
  <img src="docs/assets/readme/workflow.svg" alt="Workflow" width="820">
</p>

## Preview

<p align="center">
  <img src="docs/assets/readme/preview-models.svg" alt="Model management and start console" width="820">
</p>

<p align="center">
  <img src="docs/assets/readme/preview-download.svg" alt="Model downloads" width="820">
</p>

<p align="center">
  <img src="docs/assets/readme/preview-import.svg" alt="Import model pane in the model selector" width="820">
</p>

> Illustrations only; the actual UI follows the DSH theme and platform.

## Install, update, uninstall

Full platform notes are in [docs/安装与卸载.md](docs/安装与卸载.md) (Chinese).

### Plugin marketplace

Open **Plugins** in DSH, search for **`dsh-simple-model`**, install and enable it, then restart or hard-refresh the page.

### npx one-line installer

The package ships a small `dsh-simple-model` CLI that delegates to the official DSH CLI:

```console
npx --yes dsh-simple-model@latest install --profile desktop
npx --yes dsh-simple-model@latest install --profile web
npx --yes dsh-simple-model@latest uninstall --profile desktop
npx --yes dsh-simple-model@latest status --profile desktop
```

- `desktop` prefers the CLI bundled with the Windows / macOS desktop app;
- `web` needs `dsh` on `PATH`, or pass `--dsh-cli "<path to DSH CLI>"`;
- `--dry-run` prints the command without changing the profile;
- Windows desktop CLI default: `%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd`;
- macOS desktop CLI default: `/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh`.

### Official DSH CLI

```console
dsh plugin --profile web add dsh-simple-model
```

Windows desktop PowerShell:

```powershell
& "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop add dsh-simple-model
```

macOS desktop (default Applications location):

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add dsh-simple-model
```

### Update

```console
npx --yes dsh-simple-model@latest install --profile desktop
npx --yes dsh-simple-model@latest install --profile web
dsh plugin --profile web add dsh-simple-model@latest
```

Windows desktop PowerShell:

```powershell
& "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop add dsh-simple-model@latest
```

### Uninstall

```console
npx --yes dsh-simple-model@latest uninstall --profile desktop
npx --yes dsh-simple-model@latest uninstall --profile web
dsh plugin --profile web remove dsh-simple-model
```

Windows desktop PowerShell:

```powershell
& "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop remove dsh-simple-model
```

To also remove local models and state, delete `$DSH_HOME/simple-model` (default `~/.dsh/simple-model`).

### Local source install (development)

```console
git clone https://github.com/xmz1208/dsh-simple-model.git
cd dsh-simple-model
npm install
npm run check
dsh plugin --profile web add .
```

Windows desktop PowerShell:

```powershell
& "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop add (Get-Location).Path
```

Restart or hard-refresh after installing or updating.

## Auto parameters

## Auto parameters

| Flag | Auto strategy |
| --- | --- |
| `--n-gpu-layers` | Fill VRAM when a usable GPU is available; 0 on CPU-only or when no acceleration backend is reported |
| `--ctx-size` | Fit KV cache into available memory, choosing from 32768 down to 512 |
| `--flash-attn` | `on` with a usable GPU, `auto` on CPU |
| `--cache-type-k` / `--cache-type-v` | `q8_0` with GPU, `f16` on CPU |
| `--batch-size` / `--ubatch-size` | 2048 / 512 by default; 1024 / 256 for small-memory or large-model cases |
| `--parallel` | 1 |
| `--threads` | Physical core count (fallback to half the logical cores, capped at 32) |

Every flag can be overridden per model in **Model management → Parameters**; changes apply after restarting the model.

## Model downloads

- Switch provider between **ModelScope** and **Hugging Face**;
- Search and category filters (All / Code / Writing / Chat / Reasoning / Multimodal / Translation / Tool calling);
- Cards in 4 columns, at most 3 rows (12 cards) per page, with pagination;
- Detail page with README, metadata, quantisation choice, and a device-fit check before downloading;
  - when the device cannot run the selected model, the download is blocked with `当前设备配置跑不动这个模型`;
- Progress and speed display, cancel support, automatic import after download;
- Only `.gguf` files runnable by llama.cpp are listed; split GGUF shards are merged and `mmproj` files skipped.

## Data and directories

State lives in `$DSH_HOME/simple-model` (default `~/.dsh/simple-model`):

- `state.json`: imported models, parameter overrides, download jobs;
- `models/<id>/`: GGUF files;
- `runtime.json`: running process records for stale-process cleanup;
- `bin/`: optional manually placed `llama-server`.

## Known limitations

- Only GGUF models runnable by llama.cpp are supported;
- `mmproj` vision projectors are not loaded;
- Parameter changes need a model restart;
- Image / video generation models are not offered because llama.cpp cannot run them;
- macOS arm64 is implemented with the bundled Metal runtime but was not tested on macOS hardware in this release; Intel Macs require a manually provided `llama-server`.

## Development

```console
npm install
npm test
npm run check
npm pack --dry-run
```

See [docs/开发与验证.md](docs/开发与验证.md) and [docs/常见问题.md](docs/常见问题.md) (Chinese) for test details and FAQ.

## License

MIT. See [LICENSE](LICENSE).
