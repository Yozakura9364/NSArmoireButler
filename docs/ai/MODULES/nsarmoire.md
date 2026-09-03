---
summary: "NSArmoireButler 独立仓库的衣柜工作台、Helper、snapshot、catalog 和成长型武器边界。"
status: "active"
scope: "本仓库的 WPF/WebView2 Helper、web 工作台、静态 catalog、snapshot 契约和发布包。"
source_of_truth: "web/src、LocalHttpServer.cs、SnapshotService.cs、docs/api/nsarmoire.md。"
read_when: "修改衣柜工作台、Helper endpoint、snapshot、catalog、成长型武器进度或发布边界。"
update_when: "页面入口、数据契约、Helper 能力、目录生成或发布方式变化时。"
verify: "web npm test/typecheck/build、catalog checker、dotnet build 和 Helper 同源页面烟测。"
---

# NSArmoireButler 模块说明

## 当前边界

`NSArmoireButler` 是衣柜管家的独立项目，包含两部分：

- 根目录的 C# WPF/WebView2 Helper，负责读取游戏进程、提供本地 API 和托管打包后的网页。
- `web/` 下的 Vue 3 + Vite 工作台，负责 snapshot 导入、衣柜分析、图鉴、商城目录和成长型武器进度展示。

V2 (`NightingaleSilenceWebV2`) 只保留 `#/ffxiv/armoire` 公网教程和 Release 下载入口，不再包含完整工作台源码、运行目录、catalog、生成脚本或 Helper 代理。

正式本地入口由 Helper 同源托管：

```text
http://127.0.0.1:8015/#/?connect=1
```

`web/src/router/index.ts` 保留 `#/ffxiv/armoire` 作为兼容别名；它只服务于旧链接或迁移期书签，不改变独立项目的根路由。

## 当前能力

- 读取或导入背包、鞍囊、兵装库、雇员、投影台和收藏柜 snapshot。
- 按角色名和服务器保存本地角色快照；稳定角色 ID 仍是后续增强字段。
- 展示容器分布、收藏柜进度、投影台套装散件、同模型、染色风险、可交易物品和生产/采集复制品建议。
- 使用拆分后的静态 catalog 和 item chunk，避免空页面加载完整大型目录。
- Helper 仅监听 `127.0.0.1`，网页和 snapshot 默认在本地处理。
- Helper 每次启动后通过 `Yozakura9364/NSArmoireButler/releases/latest` 检查 GitHub 指向的最新正式 Release；仅在版本高于当前 Helper 时提示用户打开该仓库的 Release 页面。超时、离线、异常响应或非目标仓库地址均静默忽略，不阻塞本地工作台启动。

成长型武器进度当前采用独立数据口径：

- `items` 保存装备和外观拥有状态，成长素材保存到独立 `materials` 数组，不进入衣柜清理统计。
- `achievementProbe` 保存成就探测结果，用于判断已经完成的武器阶段。
- `materialScan` 保存背包、鞍囊、雇员等容器的扫描完整性；只有扫描足够完整时才输出确定的素材缺口。
- 已纳入 Zodiac、Anima、Eureka、Resistance/Bozja、Manderville、Phantom 幻境六条系列的纯分析契约和回归测试；真实成就读取、素材采集端和正式工作台 UI 仍按后续增量接入。

成就或容器读取不完整时，分析结果必须区分“缺少”和“未知”，不能把未读取的容器当作库存为零。

## 目录和脚本

运行时目录位于 `web/public/data/`，生成和校验脚本位于 `web/scripts/`。完整 `armoire-catalog.json` 是构建和校验输入，普通工作台按当前分区和 snapshot itemId 延迟加载拆分目录。

常用命令：

```powershell
cd web
npm test
npm run typecheck
npm run build
npm run check:armoire-store-catalog
```

完整发布从仓库根目录执行：

```powershell
.\scripts\package-release.ps1 -Version 0.5.2
```

脚本先构建 `web/`，再把结果嵌入 `public/web/`，随后发布 WPF Helper 并生成 `dist/NSArmoireButler-*.zip`。它不读取、不生成也不依赖 V2 的文件。

## 数据边界

稳定契约记录在 [`docs/api/nsarmoire.md`](../../api/nsarmoire.md)。核心 schema 为：

- `armoire.snapshot.v1`
- `armoire.catalog.v1`
- `armoire.growthWeaponCatalog.v1`

Helper API 主要包括 `/health`、`/processes`、`/process/select`、`/probe`、`/catalog`、`/snapshot`、`/snapshot/refresh`、`/retainer-cache/clear` 和 `/shutdown`。Helper 不提供任意 URL 打开接口，静态文件和 API 由同一 `127.0.0.1:8015` 服务提供。

## 验证要求

每次修改工作台逻辑或目录生成器，至少运行：

1. `cd web; npm test`
2. `cd web; npm run typecheck`
3. `cd web; npm run build`
4. `cd web; npm run check:armoire-store-catalog`
5. `dotnet build NSArmoireButler.csproj --no-restore`
6. `dotnet run --project tests/ReleaseUpdateChecker.Tests/ReleaseUpdateChecker.Tests.csproj`
7. 启动 Helper 后检查 `/health`、`/probe`、`/snapshot` 和根页面；桌面与移动视口各检查一次。

成长型武器变更还应覆盖：阶段成就已完成、成就探测不完整、素材扫描完整、素材扫描不完整和素材数量不足五种状态。

## 后续工作

1. 在外部采集端完成成就、背包/雇员素材扫描和 snapshot 输出（独立项目维护，不在本仓库展开）。
2. 将真实采集结果接入成长型武器进度工作台，并保持“完成 / 缺少 / 未知”三态。
3. 随游戏版本更新维护 FFXIV catalog、内存读取签名、商城目录和发布包。
4. 为 Helper 和 WebView2 同源启动保留版本化发布回归。
