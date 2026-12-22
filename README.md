# HaloFluxCodex

一张会跟着音乐跳动的 Windows 桌面壁纸。打开它就能看到旋转的光环。想看本机 Codex 正在做什么，可以再启动随附的 Python 采集器。

**基于 HALOFLUX 修改的非官方版本，仅限非商业用途。**

Original work: HALOFLUX by Ryder191 (RYDER CODE / Ms MAIKEBAIs CAT)

Source: https://github.com/Ryder191/haloflux

[在 Steam 创意工坊订阅](https://steamcommunity.com/sharedfiles/filedetails/?id=3861093844) · [下载发布包](https://github.com/Meteora1015/HaloFluxCodex/releases/latest) · [采集器安装](#collector) · [数据与隐私](#privacy) · [English](#english)

![4K 壁纸全景，图中使用模拟数据](docs/desktop.jpg)

*上图和下方工具明细使用模拟数据。实际数值来自本机。*

## 只想用壁纸

**工坊订阅**　在 [Steam 创意工坊](https://steamcommunity.com/sharedfiles/filedetails/?id=3861093844) 点击「订阅」，下载完成后在 Wallpaper Engine 中选用这张壁纸。想看本机数据的用户可直接跳到[采集器安装](#collector)。

**离线安装**　从[发布页](https://github.com/Meteora1015/HaloFluxCodex/releases/latest)下载并解压 `HaloFluxCodex-Wallpaper.zip`。在 Wallpaper Engine 中选择「打开壁纸」→「打开离线壁纸」，选择解压目录的 `index.html`。也可以将整个目录作为一个独立项目放到 `wallpaper_engine/projects/myprojects/` 下，确保 `project.json` 在项目目录第一层。

无需登录任何服务。没有采集器时，动画与音乐照常运行，数据栏显示离线。可以在壁纸属性中关闭「显示界面面板」。

| 想做什么 | 在哪里调 |
| --- | --- |
| 调整 4K 屏幕上的字号 | 壁纸属性 → 界面缩放，范围 100% 到 250%。小屏会限制实际比例 |
| 调整渲染频率 | 右上角 CONSOLE → 渲染频率。想降低 GPU 占用可试半帧 |
| 让亮线跟着鼓点移动 | 音频响应 → 单独亮线跟拍。亮线晚了可试 −20 ms，早了可试 +20 ms |
| 保存自己的运镜、光束与联动设置 | CONSOLE → 保存为默认 |
| 看工具占用 | 点击右下「上下文分析」，再点「工具明细」 |

壁纸窗口获得键盘焦点时，按 **C** 打开控制台，**M** 切换背景音乐，**T** 切换明暗主题。系统音频响应依赖 Wallpaper Engine 的音频输入。

<a id="collector"></a>
## 启用本机监控

下载 `HaloFluxCodex-Source.zip` 并解压到可写目录，或克隆本仓库。采集器只在 Windows 上运行，测试环境为 64 位 Python 3.12。准备好 Python 和 `py` 启动器后，在包含 `collector` 的目录打开 PowerShell。

首次安装需要联网下载 Python 依赖和公开分词词表。先检查源码，再运行以下命令。

```powershell
py -3.12 -I -m venv .venv
.\.venv\Scripts\python.exe -I -m pip install --only-binary=:all: -r collector\requirements.txt
.\.venv\Scripts\python.exe -I -B collector\prepare.py
.\.venv\Scripts\python.exe -I -B collector\test_context.py
```

每次启动只需运行下面这条命令。保持窗口打开，按 **Ctrl+C** 停止。采集器不会安装系统服务或设置开机自启。

```powershell
.\.venv\Scripts\python.exe -I -B collector\monitor.py
```

- 打开 [本机状态页](http://127.0.0.1:8791/api/health)，等到 `ok` 为 `true`。壁纸会自动重连。端口冲突时在启动命令末尾追加 `--port 8792`，并在壁纸属性里更改「本机采集端口」。
- 只看硬件数据时无需安装 Codex。没有本地日志时，用量与工具明细会留空或为零。若只有上下文明细缺失，请检查是否有新请求，或重跑 `prepare.py` 验证词表。
- 卸载时先停止采集器，再删除解压的目录和其中的虚拟环境。无需更改 Codex 本身。

## 怎样读这些数字

![工具明细示例，模拟数据](docs/context.png)

「词元流」按最近一分钟的输出量变化。顶部的速率是这段时间的平均值。终端时间轴显示最近六条操作的类型、状态和耗时。活跃会话由本机进程和会话事件推算，日志延迟会影响显示。

「上下文分析」取今天最近一次有用量记录的请求。分母是整个上下文窗口。输入总量取自日志，分类使用本地 `o200k_base` 词表估算。工具明细已经计入上方分类。同一轮生成的内容可能在下一次请求才计入输入。图片、隐藏指令、压缩和截断都会影响估计，无法对应的部分显示为「未归因」。这些数字不适合作为计费依据。

<a id="privacy"></a>
## 数据与隐私

采集器读取 `CODEX_HOME`（默认 `~/.codex`）下的 `sessions` 和 `archived_sessions` 日志，在内存中分析可见文本。它也读取 Windows 性能计数器、进程信息和 Codex 直接启动的终端命令行，以生成允许列表内的操作标签。它不需要 API 密钥。

采集器只监听 `127.0.0.1`。接口提供模型名称、用量、时间、命令标签、退出码、工具分类及硬件统计。接口不返回原始对话、完整命令、文件路径、会话 ID 或工具结果。壁纸会向同一回环地址报告分辨率、帧数和连接等运行状态。安装完成后，采集和展示无需外网。

**回环接口没有身份验证。** 本机其他进程、其他用户和某些具有空来源的网页也可能读取统计。请仅在可信电脑上运行，避免端口转发，录屏或共享桌面前检查显示内容。关闭壁纸不会自动停止独立运行的采集器。

<a id="english"></a>
## English

HaloFluxCodex is an unofficial, noncommercial modification of [HALOFLUX by Ryder191](https://github.com/Ryder191/haloflux) for Wallpaper Engine on Windows. The controls are in Chinese. The screenshots use simulated data.

1. [Subscribe on Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=3861093844) or extract the wallpaper ZIP and open `index.html` as an offline wallpaper. The halo, music and audio response work without the collector. The top-right controls adjust scale, frame rate, beat timing and volume.
2. For live metrics, extract the **Source** ZIP. With 64-bit Python 3.12 installed, run the [PowerShell commands above](#collector) from the directory containing `collector`. Setup downloads dependencies and verifies the tokenizer vocabulary. Launch `monitor.py` and leave it running. Press **Ctrl+C** to stop it.
3. The collector reads local Codex logs, process information, shell command lines and Windows counters. The local API serves model names, timing, allowlisted labels and aggregate statistics. Context shares are estimates for the latest recorded request. No API key is required. The unauthenticated loopback endpoint can be read by other local processes and some null-origin pages. Only run it on a trusted computer.

## 署名与许可 · Credits

Source: HALOFLUX by Ryder191 - https://github.com/Ryder191/haloflux

**修改版设计与维护 · Maintainer**　[Meteora1015](https://github.com/Meteora1015)

**AI 开发协助 · AI-assisted development**　[OpenAI Codex](https://github.com/codex)

Codex 协助开发本机采集器、上下文分析和音频响应功能，并参与渲染优化与测试。

Codex assisted with the local collector, context analysis, audio reactivity, rendering optimizations and testing.

基于 [HALOFLUX 源码版本](https://github.com/Ryder191/haloflux/tree/6faf97614b1f5c5fc425c27b75f4a0278c8bce2c) 修改。新增本机监控、上下文估算、终端时间轴、节拍响应、缩放和渲染优化。修改版与原作者、OpenAI 及 Wallpaper Engine 均无官方关联。

Required Notice: Copyright (c) 2026 Ryder191 (RYDER CODE / Ms MAIKEBAIs CAT) - https://github.com/Ryder191/haloflux

Required Notice: Noncommercial use only. Any commercial use is strictly prohibited. No commercial licenses are offered.

请保留 [LICENSE](LICENSE) 和 [NOTICE.txt](NOTICE.txt)，并按原作要求在转载页面直接标明作者和来源。禁止商业用途、付费发布、广告、打赏和赞助。音乐 *Synthwave 421k* 由 The Cynic Project / cynicmusic 以 CC0 发布。单独安装的 Python 依赖及词表适用其各自条款。
