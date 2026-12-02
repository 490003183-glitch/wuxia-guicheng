# 全剧管理与 CLI

从程序目录执行 `node tools/continuity.cjs library help` 可查看所有命令及参数。公开版项目 ID 为 `WXGC_PUBLIC`。下列命令使用本地运行库。

```sh
node tools/continuity.cjs library list
node tools/continuity.cjs library events --id WXGC_PUBLIC --episode EP38 --limit 10
node tools/continuity.cjs library timeline --id WXGC_PUBLIC --episode EP39
node tools/continuity.cjs library search --id WXGC_PUBLIC --query 白塔核心
node tools/continuity.cjs library dialogue --id WXGC_PUBLIC --episode EP39
node tools/continuity.cjs library event-history --id WXGC_PUBLIC --event EP39_D03_F05
node tools/continuity.cjs library source --id WXGC_PUBLIC --episode EP39
node tools/continuity.cjs library screenplay --id WXGC_PUBLIC --episode EP39
```

`list` 提供当前修订号 `head`。演算可使用 `replay`，追踪单个角色或物品可使用 `trace`。独立备份可在服务关闭后复制 SQLite 文件。`library export` 生成当前项目的 JSON，可用于交换和比对。节点历史随 SQLite 文件保存。

使用 `apply` 提交一批操作或用 `restore-event` 恢复单个节点时，传入刚读取的 `--expected-head`。另一处写入后需重新加载并核对修改。保存会重算剧情状态，并在 `exports/剧本阅读件/` 生成阅读稿。数据库中显示的候选、作者确认和已处置问题各有独立含义。
