# dsh-simple-model

DeepSeek Harness（DSH）本地模型插件：导入、下载、配置并用 **llama.cpp** 运行本地 **GGUF** 模型。

安装后：

- 对话框右下角的模型选择菜单里会多出“**导入模型**”入口；
- 设置里会多出“**Simple Model**”分栏：模型管理、模型下载、支持作者；
- 启动后的模型会自动出现在模型选择器里，选中即可正常对话（支持流式输出、思考内容和工具调用）。

> 仅支持 llama.cpp 能运行的 `.gguf` 模型。其他后缀会被明确提示不支持；模型下载页也只提供 GGUF 模型。

## 功能

### 1. 导入模型

- 在模型选择菜单点击“导入模型”，把 `.gguf` 文件拖进方框，或点击选择文件。
- 也可以在 **设置 → Simple Model → 模型管理** 中拖拽或点击添加。
- 上传过程显示进度；文件写入 `~/.dsh/simple-model/models` 后自动解析 GGUF 元数据（架构、层数、上下文长度、量化类型等）。
- 非 `.gguf` 后缀会提示“不支持的文件格式：xxx。llama.cpp 仅支持 .gguf 模型。”
- 模型文件不是有效 GGUF、磁盘空间不足、上传中断等情况都会返回明确原因并清理残留文件。

### 2. 启动模型与命令行窗口

- 每个模型右侧有“**启动 / 关闭 / 日志 / 参数 / 删除**”。
- 点击启动后会弹出“**启动命令行**”窗口，显示实际执行的 `llama-server` 命令和实时日志：
  - 加载成功：显示“**已启动**”；
  - 加载失败或超时：显示“**启动失败**”，并在下方展示失败原因；
  - 点击“关闭”手动关闭窗口后，启动好的模型会出现在对话框右下角的模型选择器里。
- 模型运行中点击“关闭”会停止 `llama-server`。
- 插件卸载、Harness 关闭或进程退出时会自动结束由本插件启动的 `llama-server`；异常退出后下次启动插件也会清理遗留进程。

### 3. 自动参数

启动时会根据机器配置（CPU 物理核数、内存、可用显卡显存）和模型信息（层数、上下文长度、注意力头数、文件大小等）自动计算以下参数：

| 参数 | 自动策略 |
| --- | --- |
| `--n-gpu-layers` | 有可用独显/统一内存时按显存尽量多放层；纯 CPU 为 0；显存放不下时按层估算部分 offload |
| `--ctx-size` | 从模型上下文长度出发，按可用内存估算 KV Cache 后取 32768 → 512 档位中能放下的最大值 |
| `--flash-attn` | 使用 GPU 时为 `on`，纯 CPU 时为 `auto` |
| `--cache-type-k` / `--cache-type-v` | GPU 时 `q8_0`，纯 CPU 时 `f16` |
| `--batch-size` / `--ubatch-size` | 默认 2048 / 512；内存较小或模型较大时降为 1024 / 256 |
| `--parallel` | 默认 1 |
| `--threads` | 默认物理核心数（未知时取逻辑核心数一半，最多 32） |

在 **模型管理 → 参数** 中可以逐项覆盖这些参数（留空即自动）。支持的值：

- `--n-gpu-layers`：整数，`-1` 到 `9999`；
- `--ctx-size`：整数，`128` 到 `1048576`；
- `--flash-attn`：`auto` / `on` / `off`；
- `--cache-type-k` / `--cache-type-v`：`f16` / `bf16` / `q8_0` / `q4_0` / `q4_1` / `iq4_nl` / `q5_0` / `q5_1`；
- `--batch-size` / `--ubatch-size`：整数，`1` 到 `65536`；
- `--parallel`：整数，`1` 到 `64`；
- `--threads`：整数，`1` 到 `512`。

保存后需要重新启动模型才会生效；修改后界面会提示。

### 4. 模型下载

- 右上角切换提供商：**ModelScope** 或 **Hugging Face**；
- 顶部搜索框搜索模型，下面的分类按钮（全部 / 代码 / 写文章 / 对话 / 推理 / 多模态 / 翻译 / 工具调用）会只显示对应分类的模型，搜索也会在该分类内进行；
- 卡片一行 4 个、每页最多 3 行（12 个），支持分页；卡片包含模型头像、名称和简介；
- 点击卡片进入详情页：模型介绍、作者、下载/点赞、许可、任务、标签、量化版本选择；
- 点击“下载并导入”前会检查设备配置（内存 / 显存是否放得下），如果跑不动会提示：**当前设备配置跑不动这个模型**，不会开始下载；
- 下载过程显示进度、速度，可取消；下载完成后自动解析并导入到模型管理；
- 只列出由 llama.cpp 可运行的 `.gguf` 文件，自动跳过 `mmproj` 等非主模型文件，支持分片 GGUF（`-00001-of-00002.gguf` 等）；
- 模型仓库提供多个量化版本时，优先推荐能跑得动的 `Q4_K_M`（其次 `Q4_K_S`、`Q5_K_M` 等）。

说明：像“生图 / 生视频”这类模型无法由 llama.cpp 运行，因此不在本插件的下载分类中，以保证所有下载和导入的模型都能用 llama.cpp 启动。

### 5. 支持作者

- **微信**：点击弹出微信收款码；
- **支付宝**：点击弹出支付宝收款码；
- **GitHub 仓库**：在新标签页打开 https://github.com/xmz1208/dsh-simple-model 。

收款码与仓库地址也在 `lib/constants.js` 中集中配置。

## 安装

发布到 npm 后：

```bash
dsh plugin --profile <profile> add dsh-simple-model
```

或在 DSH 的 **插件（Plugins）** 页面选择安装插件。安装完成后重启或硬刷新页面，设置中会出现 **Simple Model**，模型选择菜单会出现 **导入模型**。

从本地目录安装：

```bash
npm install
dsh plugin --profile desktop add <本目录绝对路径>
```

## llama.cpp 运行时

插件通过 npm 可选依赖自动携带对应平台的 `llama-server`：

| 平台 | 可选依赖 | 说明 |
| --- | --- | --- |
| Windows x64 | `@cherrystudio/llama-server-win32-x64` | llama.cpp b12892 Vulkan 构建；无可用 Vulkan 时自动回退 CPU |
| macOS arm64（Apple Silicon） | `@cherrystudio/llama-server-darwin-arm64` | llama.cpp b12892 Metal 构建 |
| Linux x64 | `@cherrystudio/llama-server-linux-x64` | llama.cpp b12892 Vulkan 构建 |

引擎查找顺序：

1. 插件设置里的 `llamaPath`（环境变量 `LLAMA_SERVER_PATH` / `DSH_SIMPLE_MODEL_LLAMA` / `SIMPLE_MODEL_LLAMA_SERVER` 也可以）；
2. 随插件安装的 `@cherrystudio/llama-server-*` 平台包；
3. 插件数据目录的 `bin/llama-server`（Windows 为 `bin/llama-server.exe`）；
4. 系统 `PATH` 中的 `llama-server`。

> Intel Mac（darwin-x64）目前没有对应的预编译 npm 包，可手动安装 `llama-server` 到 PATH，或放到 `~/.dsh/simple-model/bin/llama-server`，或设置 `LLAMA_SERVER_PATH`。

## 数据与目录

所有插件数据保存在 `$DSH_HOME/simple-model`（默认 `~/.dsh/simple-model`）：

- `state.json`：已导入模型、参数覆盖、下载任务记录；
- `models/<id>/`：上传或下载的 GGUF 文件；
- `runtime.json`：运行中进程记录，用于异常退出后的清理；
- `bin/`：可选手动放置的 `llama-server`。

模型请求只发往本机 `127.0.0.1` 上由插件启动的 `llama-server`。插件联网只用于模型搜索、详情、README 和文件下载（ModelScope / Hugging Face）；支持作者页的收款码与 GitHub 链接为外部链接。

Hugging Face 上需要登录或授权的模型，可设置环境变量 `HF_TOKEN`（或 `HUGGING_FACE_HUB_TOKEN`）；ModelScope 支持公开模型。

## 已知限制

- 仅支持 `.gguf` 及 llama.cpp 可运行的 GGUF 模型；不支持 safetensors、ONNX、PyTorch 等格式；
- 不加载视觉投影文件 `mmproj`，带视觉的 GGUF 模型按纯文本使用；
- 修改参数后需要重新启动模型；
- 下载页不提供生图 / 生视频模型（llama.cpp 无法运行）；
- GPU offload 依赖平台后端（Windows/Linux 为 Vulkan，macOS 为 Metal）；后端不可用时 llama.cpp 自动回退 CPU，启动日志中会有对应提示；
- macOS 真机未在当前 Windows 开发机上验证；代码使用跨平台 API 和对应的 darwin-arm64 运行时包。

## 开发与验证

```bash
npm install
npm test           # Host 单元测试 + HTTP 路由集成测试
npm run check      # 语法检查 + 测试
npm pack --dry-run # 检查发布文件清单
```

目录结构：

```text
index.js             Host 入口
client.js            浏览器端 closure-factory 模块
cordis.patch.yml     Bundle patch
lib/                 后端模块（GGUF、自动参数、llama-server、adapter、下载、路由）
locale/              插件元数据与导航文案（en / zh）
test/                Node 内置测试
icon.svg             插件图标
```

## 支持作者

- GitHub：https://github.com/xmz1208/dsh-simple-model
- 微信收款码：https://cdn.tuchuang.cloud/image/212939757871627.jpg
- 支付宝收款码：https://cdn.tuchuang.cloud/image/595520886255364.jpg

## License

MIT
