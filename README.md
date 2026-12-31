<p align="center">
  <img src="docs/assets/readme/header.svg" alt="dsh-simple-model" width="760">
</p>

<p align="center">
  <strong>中文</strong> | <a href="README.en.md">English</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-simple-model"><img alt="npm" src="https://img.shields.io/npm/v/dsh-simple-model?style=flat-square&color=6c5ce7"></a>
  <a href="https://www.npmjs.com/package/dsh-simple-model"><img alt="npm downloads" src="https://img.shields.io/npm/dm/dsh-simple-model?style=flat-square&color=4b6fff"></a>
  <a href="https://github.com/xmz1208/dsh-simple-model/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/xmz1208/dsh-simple-model?style=flat-square&color=eab308"></a>
  <a href="LICENSE"><img alt="license" src="https://img.shields.io/badge/license-MIT-2f6f4f?style=flat-square"></a>
</p>

# dsh-simple-model

DeepSeek Harness（DSH）本地模型插件：在对话框右下角的模型选择里直接 **导入模型**，在设置里管理、下载并用 **llama.cpp** 运行本地 **GGUF** 模型。

- 只接受 llama.cpp 可运行的 **`.gguf`** 模型；其他后缀会明确提示不支持；
- 启动时按 CPU 物理核数、内存、可用显存和 GGUF 元数据自动计算 `--n-gpu-layers`、`--ctx-size`、`--flash-attn`、`--cache-type-k/v`、`--batch-size`、`--ubatch-size`、`--parallel`、`--threads`；
- 启动后弹出真实 **启动命令行** 窗口：显示执行命令和实时日志，正常显示“已启动”，失败显示“启动失败”和失败原因；
- 已启动的模型自动出现在右下角模型选择器里，选中后即可正常对话（流式输出、思考内容、工具调用）；
- 模型下载页支持 **ModelScope** 与 **Hugging Face** 搜索、分类筛选、每页 12 个卡片、详情、量化选择，点击下载前先检查设备能否跑得动；
- 插件卸载 / Harness 关闭时自动关闭由本插件启动的 `llama-server`，异常退出后下次启动也会清理残留进程。

## 兼容性

- 支持 DeepSeek Harness **`0.3.0-alpha.1` 及以上**（`engines.dsh: >=0.3.0-alpha.1`）。
- 已逐版本实测 npm 上 0.3 之后的全部 12 个版本：`0.3.0-alpha.1`、`0.3.0-rc.1`–`rc.5`、`0.4.0-alpha.1`–`alpha.3`、`0.4.0-rc.1`–`rc.2`、`0.4.1-alpha.1`；测试覆盖 Host API、设置页、模型启动、模型选择器与导入入口，详见 [兼容性](docs/兼容性.md)。
- DSH 0.4 起，未选择模型时模型菜单会先打开模型列表；选择模型后，菜单根页会出现“导入模型”。设置页顶部的导入入口始终可用。

## 宣传片

<p align="center">
  <a href="docs/assets/dsh-simple-model-promo.mp4">
    <img src="docs/assets/readme/promo-poster.jpg" alt="dsh-simple-model 60 秒宣传片" width="820">
  </a>
</p>
<p align="center"><em>▶ 点击观看 60 秒宣传片：以前折腾半天 → 现在导入、启动、对话三步搞定</em></p>

<p align="center">
  <img src="docs/assets/readme/workflow.svg" alt="从 GGUF 模型到本地对话的完整流程" width="820">
</p>
<p align="center"><em>从选择 GGUF 模型到本地对话的完整流程</em></p>

## 界面预览

<p align="center">
  <img src="docs/assets/readme/preview-models.svg" alt="模型管理与启动命令行" width="820">
</p>
<p align="center"><em>设置 → dsh-simple-model → 模型管理：自动参数、启动命令行、实时日志与“已启动 / 启动失败”</em></p>

<p align="center">
  <img src="docs/assets/readme/preview-download.svg" alt="模型下载页面" width="820">
</p>
<p align="center"><em>模型下载：ModelScope / Hugging Face、搜索与分类、4 列卡片、下载任务与自动导入</em></p>

<p align="center">
  <img src="docs/assets/readme/preview-import.svg" alt="模型选择器中的导入模型入口" width="820">
</p>
<p align="center"><em>模型选择菜单里的“导入模型”：拖入 .gguf 方框，上传完成后自动导入</em></p>

> 以上图片为界面示意图，用于说明布局与实际功能入口；真实界面跟随 DSH 主题与平台略有差异。

## 特性

### 导入模型

- 对话框右下角模型选择菜单 → **导入模型** → 把 `.gguf` 文件拖进方框，或点击选择文件；
- 也可以在 **设置 → dsh-simple-model → 模型管理** 顶部拖拽或点击添加；
- 上传显示进度；上传后自动解析 GGUF 元数据（架构、层数、上下文、量化、注意力头数等）；
- 非 `.gguf` 后缀、空文件、无效 GGUF、磁盘空间不足都会返回明确原因并清理残留；
- 支持从 ModelScope / Hugging Face 下载后自动导入，支持分片 GGUF。

### 启动模型

- 每个模型右侧有 **启动 / 关闭 / 日志 / 参数 / 删除**；
- 点击启动会打开“启动命令行”窗口：显示执行的 `llama-server` 命令与实时日志；
- 加载成功显示 **已启动**；加载失败或超时显示 **启动失败**，并在下方展示失败原因；
- 手动关闭窗口不会停止模型；模型启动成功后即可在模型选择器中选择并对话；
- 点击 **关闭** 停止 `llama-server`；
- 没有可用 Vulkan / Metal 后端时，插件会探测 `llama-server --list-devices`，自动退回 CPU 预算和 CPU 参数。

### 自动参数

| 参数 | 自动策略 |
| --- | --- |
| `--n-gpu-layers` | 有可用独显 / 统一内存时按显存尽量多放层；CPU 或后端不可用时为 0 |
| `--ctx-size` | 结合模型上下文长度与可用内存估算 KV Cache，在 32768 → 512 档位中取能放下的最大值 |
| `--flash-attn` | 可用 GPU 时 `on`，纯 CPU 时 `auto` |
| `--cache-type-k` / `--cache-type-v` | GPU 时 `q8_0`，纯 CPU 时 `f16` |
| `--batch-size` / `--ubatch-size` | 默认 2048 / 512；内存较小或模型较大时降为 1024 / 256 |
| `--parallel` | 默认 1 |
| `--threads` | 默认物理核心数（未知时取逻辑核心数一半，最多 32） |

在 **模型管理 → 参数** 中可以逐项覆盖（留空 = 自动），保存后重新启动模型生效：

- `--n-gpu-layers`：`-1` ~ `9999` 的整数；
- `--ctx-size`：`128` ~ `1048576` 的整数；
- `--flash-attn`：`auto` / `on` / `off`；
- `--cache-type-k` / `--cache-type-v`：`f16` / `bf16` / `q8_0` / `q4_0` / `q4_1` / `iq4_nl` / `q5_0` / `q5_1`；
- `--batch-size` / `--ubatch-size`：`1` ~ `65536`；
- `--parallel`：`1` ~ `64`；
- `--threads`：`1` ~ `512`。

### 模型下载

- 右上角切换提供商：**ModelScope** / **Hugging Face**；
- 顶部搜索框 + 分类按钮（全部 / 代码 / 写文章 / 对话 / 推理 / 多模态 / 翻译 / 工具调用）；分类后推荐与搜索都只在该分类内；
- 卡片一行 4 个、每页最多 3 行（12 个），支持分页；卡片包含头像、名称、简介；
- 点击卡片进入详情：模型介绍、作者、下载 / 点赞、许可、任务、标签、量化版本选择；
- 点击“下载并导入”前会检查设备配置：跑不动时提示 **当前设备配置跑不动这个模型**，不会开始下载；
- 下载显示进度与速度，可取消；完成后自动解析并导入；
- 只提供 llama.cpp 可运行的 `.gguf` 文件；自动跳过 `mmproj` 投影文件；支持分片 GGUF；
- 仓库提供多个量化版本时优先推荐能跑得动的 `Q4_K_M`（其次 `Q4_K_S`、`Q5_K_M` 等）；
- 生图 / 生视频模型无法由 llama.cpp 运行，因此不在下载分类中。

## 安装、更新、卸载

完整命令与各平台说明见 [安装与卸载](docs/安装与卸载.md)。

### 插件市场（推荐桌面端）

打开 DSH 左侧 **插件（Plugins）** 页面，搜索 **`dsh-simple-model`**，安装后启用并重启应用或硬刷新页面。

若市场访问 npm 官方源不稳定，可以在自定义源中使用可用镜像（例如华为云 `https://mirrors.huaweicloud.com/repository/npm/`）；镜像同步可能有延迟，若安装到旧版本请改用官方 npm 源。

### npm 一键安装（npx）

包自带 `dsh-simple-model` 命令，委托官方 DSH CLI 安装 / 卸载：

```console
npx --yes dsh-simple-model@latest install --profile desktop
npx --yes dsh-simple-model@latest install --profile web
npx --yes dsh-simple-model@latest uninstall --profile desktop
npx --yes dsh-simple-model@latest status --profile desktop
```

- `desktop` 会优先查找 Windows / macOS 桌面应用自带的 CLI；
- `web` 需要系统 PATH 中有可用的 `dsh` CLI，或加 `--dsh-cli "<DSH CLI 路径>"` 指定；
- 加 `--dry-run` 只打印将执行的命令，不实际修改 profile；
- Windows 桌面端 CLI 默认位置：`%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd`；
- macOS 桌面端 CLI 默认位置：`/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh`；
- 如果 DSH 安装在其它位置，用 `--dsh-cli` 指定，或直接使用下面的官方命令。

### 官方 CLI 命令

Web profile（`dsh` 在 PATH 中）：

```console
dsh plugin --profile web add dsh-simple-model
```

Windows 桌面端 PowerShell：

```powershell
& "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop add dsh-simple-model
```

macOS 桌面端（如安装在默认 Applications 目录）：

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add dsh-simple-model
```

安装或更新后需要重启 DSH，或至少硬刷新页面。

### 更新

```console
npx --yes dsh-simple-model@latest install --profile desktop
npx --yes dsh-simple-model@latest install --profile web
# 或官方 CLI
dsh plugin --profile web add dsh-simple-model@latest
```

Windows 桌面端：

```powershell
& "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop add dsh-simple-model@latest
```

### 卸载

```console
npx --yes dsh-simple-model@latest uninstall --profile desktop
npx --yes dsh-simple-model@latest uninstall --profile web
# 或官方 CLI
dsh plugin --profile web remove dsh-simple-model
```

Windows 桌面端：

```powershell
& "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop remove dsh-simple-model
```

如需一并删除本地模型与状态数据，删除 `$DSH_HOME/simple-model`（默认 `~/.dsh/simple-model`）。

### 本地源码安装（开发）

```console
git clone https://github.com/xmz1208/dsh-simple-model.git
cd dsh-simple-model
npm install
npm run check
dsh plugin --profile web add .
```

Windows 桌面端 PowerShell：

```powershell
git clone https://github.com/xmz1208/dsh-simple-model.git
cd dsh-simple-model
npm install
& "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop add (Get-Location).Path
```

本地源码更新后重新执行 `npm install` 并重启应用；发布前可用 `npm pack --dry-run` 检查打包文件。

## 使用指南

## 使用指南

### 第一步：导入或下载模型

1. 进入 **设置 → dsh-simple-model → 模型管理**，把 `.gguf` 拖入顶部方框；或
2. 到 **模型下载** 页选择提供商、搜索或分类，打开详情后点击“下载并导入”；模型会自动出现在模型管理里。

### 第二步：启动模型

1. 在模型卡片右侧点击 **启动**；
2. 等待“启动命令行”窗口显示 **已启动**；如果显示 **启动失败**，下方会展示失败原因；
3. 手动关闭窗口，回到对话框，右下角模型选择器里会出现该模型（分组 **dsh-simple-model**）；
4. 选择后即可正常对话。不想用时回到模型管理点击 **关闭**。

也可以从对话框模型选择菜单里的 **导入模型** 直接拖入 `.gguf`，上传完成后到设置里启动。

## 支持的平台与 llama.cpp 运行时

插件通过 npm 可选依赖携带对应平台的 `llama-server`：

| 平台 | 可选依赖 | 说明 |
| --- | --- | --- |
| Windows x64 | `@cherrystudio/llama-server-win32-x64` | llama.cpp b12892 Vulkan 构建；无可用 Vulkan 时自动回退 CPU |
| macOS arm64（Apple Silicon） | `@cherrystudio/llama-server-darwin-arm64` | llama.cpp b12892 Metal 构建 |
| Linux x64 | `@cherrystudio/llama-server-linux-x64` | llama.cpp b12892 Vulkan 构建 |

引擎查找顺序：

1. `LLAMA_SERVER_PATH` / `DSH_SIMPLE_MODEL_LLAMA` / `SIMPLE_MODEL_LLAMA_SERVER` 环境变量；
2. 随插件安装的 `@cherrystudio/llama-server-*` 平台包；
3. `~/.dsh/simple-model/bin/llama-server`（Windows 为 `llama-server.exe`）；
4. 系统 `PATH` 中的 `llama-server`。

> Intel Mac（darwin-x64）没有对应的预编译 npm 包，可手动把 `llama-server` 放到 `~/.dsh/simple-model/bin/`、加入 `PATH` 或设置环境变量。

## 数据与目录

所有插件数据保存在 `$DSH_HOME/simple-model`（默认 `~/.dsh/simple-model`）：

- `state.json`：已导入模型、参数覆盖、下载任务记录；
- `models/<id>/`：上传或下载的 GGUF 文件；
- `runtime.json`：运行中进程记录，用于异常退出后的清理；
- `bin/`：可选手动放置的 `llama-server`。

模型请求只发往本机 `127.0.0.1` 上由插件启动的 `llama-server`。插件联网只用于模型搜索、详情、README 和文件下载（ModelScope / Hugging Face）。

Hugging Face 上需要登录或授权的模型，可设置环境变量 `HF_TOKEN` 或 `HUGGING_FACE_HUB_TOKEN`；ModelScope 支持公开模型。

## 已知限制

- 仅支持 `.gguf` 及 llama.cpp 可运行的 GGUF 模型，不支持 safetensors、ONNX、PyTorch 等格式；
- 不加载视觉投影文件 `mmproj`，带视觉的 GGUF 模型按纯文本使用；
- 修改参数后需要重新启动模型；
- 下载页不提供生图 / 生视频模型（llama.cpp 无法运行）；
- GPU offload 依赖平台后端（Windows/Linux 为 Vulkan，macOS 为 Metal）；后端不可用时自动回退 CPU；
- macOS 真机未在当前 Windows 开发机上验证；代码使用跨平台 API 并携带 darwin-arm64 运行时包。

## 开发与验证

```console
npm install
npm test           # Host 单元测试 + HTTP 路由集成测试（19 项）
npm run check      # 语法检查 + 测试
npm pack --dry-run # 检查发布文件清单
```

- 已在 Windows x64 真机完成：ModelScope 下载真实 GGUF → 自动导入 → 启动 `llama-server` → 通过插件 Adapter 实际对话 → 关闭，并确认 `llm/models-updated` 通知模型选择器刷新；
- 客户端已通过 SSR 与 jsdom 交互测试：总览渲染、参数编辑、启动命令行、停止、下载分页、开始下载、设备跑不动拦截、分类切换、导入模型菜单入口；
- 项目结构：`index.js` Host 入口、`client.js` 浏览器端 closure-factory 模块、`bin/` 安装 CLI、`lib/` 后端模块、`locale/` 插件元数据、`test/` Node 内置测试。

详细说明见 [开发与验证](docs/开发与验证.md) 与 [常见问题](docs/常见问题.md)。

## 文档

- [安装与卸载](docs/安装与卸载.md)
- [常见问题](docs/常见问题.md)
- [开发与验证](docs/开发与验证.md)

## 许可证

当前源码以 **MIT** 许可分发，见 [LICENSE](LICENSE)。

## 维护者

<table>
  <tbody>
    <tr>
      <td align="center" width="150"><a href="https://github.com/xmz1208"><img src="https://github.com/xmz1208.png?size=160" width="96" height="96" alt="xmz1208"></a><br><a href="https://github.com/xmz1208"><b>xmz1208</b></a></td>
    </tr>
  </tbody>
</table>
