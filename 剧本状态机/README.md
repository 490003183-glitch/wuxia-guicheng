# 雾峡轨城 · 剧本状态机

在时间线上选一集和一场，可以切换剧情、逐字对白和观众线索，查看某个事件前后人物的位置、持物、知情范围，以及判断的依据。点击节点可以查看历史版本。候选规划和待核对白沿用各自的登记状态。

## 启动工作台

解压整个文件夹，安装 Python 3.9 或更新版本（SQLite 须支持 FTS5 的 trigram 分词器），以及位于 PATH 上的 Node.js。发行包已带编译好的工作台，已在 Python 3.9.6 和 Node.js 24.22.3 下验证。

在解压后的“剧本状态机”文件夹打开终端并运行下面的命令。macOS 可双击完整包里的“启动本地保存服务.command”。从 Git 仓库直接取得源码时，可以先执行 `chmod +x 启动本地保存服务.command`，或使用下面的 Python 命令。

```sh
python3 -B server.py --port 8765
```

在浏览器打开 <http://127.0.0.1:8765/>。Windows 上若使用 Python Launcher，可将上述命令中的 `python3` 换为 `py -3`。如果 8765 已被占用，换用其他端口并相应修改浏览器地址。关闭服务可在终端按 Ctrl+C。

工作台启动时会读取 `saved/global-library.sqlite`。修改后在工作台保存，再次打开会读到新状态。仅供离线翻阅时，可直接打开 `index.html`，看到发行当日的快照。快照在 `samples/公开全剧.json`。

## 公开全剧状态

2026-12-08 版包含 43 个分集条目、147 场、1,426 个当前事件、550 个对象、36 条规则及 3,661 条节点版本。EP41–43 和第二季序集保留候选规划状态。每个节点最多保留五版，节点历史入口可以查看及恢复版本。

118 份公开来源中保留了上版的 96 份。EP39 和 EP40 的当前来源含按公开范围整理的顺读正文。EP39 已撤下饭铺母子段，结尾停在步小蛮赶回医疗室的路上。EP40《算我》采用作者亲改 D13，共 33 段、343 秒。

事件链接指向重新编排的公开摘要或对白，能与已发布正文逐行核对的摘录另列在来源中。各版原稿使用的行号不同。全文索引和状态演算结果已根据本版重建。在工作台查看当前来源即可顺读 EP39 和 EP40 的本次版本。

## 命令行与源码

```sh
node tools/continuity.cjs library list
node tools/continuity.cjs library timeline --id WXGC_PUBLIC --episode EP39
node tools/continuity.cjs library dialogue --id WXGC_PUBLIC --episode EP39 --query 仓里
```

更多读写命令见[全剧管理与 CLI](docs/全剧管理与CLI.md)。界面与连续性计算源码在 `src/v2/`，数据库、检索和命令行实现在 `tools/`。重新构建可运行 `npm ci`、`npm run build`。类型检查用 `npm run check`，时间线及撤下事件的测试用 `npm test`。

查看、检索、演算和编辑可在本机完成。选择联网模型进行对话时，程序会把问题和选中的剧情证据发给该服务。OpenAI 可读取使用者的 `OPENAI_API_KEY`。自建 Qwen 服务通过 `STORY_QWEN_BASE` 指定兼容的 HTTPS 接口，并用 `UF_API_KEY` 配置密钥；私有证书机构可通过 `STORY_QWEN_CA` 指定证书文件。

## 许可

mtgh 的应用源码和工具适用 [LICENSE-TOOLS](LICENSE-TOOLS)。剧情、示例数据与本文档适用 [CC BY-NC-SA 4.0](LICENSE)。第三方组件各自的许可见 [licenses](licenses/) 及 `build/app.js.LEGAL.txt`。
