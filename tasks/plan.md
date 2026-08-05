# 实施计划：成长型武器进度

## 概述

目标是在两个本地产品中提供一致的成长型武器进度能力。两端是**同一产品的两种启动载体**（exe 端 / dalamud 端），共享同一套数据契约、fixtures 与分析口径，不是双端协同的两个项目：

- `NSArmoireButler`：WPF/WebView2 Helper 负责读取数据，独立 Vue 工作台负责分析和展示（exe 端）。
- `dalamud 端（独立仓库）`：dalamud 端 插件负责游戏内读取、原生 ImGui 展示和 snapshot 导出。
- `NightingaleSilenceWebV2`：继续只保留下载/教程页，不放回成长武器逻辑、目录或 Helper 代理。

最终用户应能看到每个系列、职业和阶段的完成状态，当前持有的阶段武器，已经收集的可扫描素材，以及在数据完整时距离所选目标还缺多少素材。成就或容器未完整读取时必须显示“未知”，不能显示伪缺口。

## 当前状态

| 项目 | 已有能力 | 主要缺口 |
| --- | --- | --- |
| NSArmoire Web | `materials`、`achievementProbe`、`materialScan` 契约；纯分析函数；35 个测试 | 没有真实目录、目录加载器、正式 UI；当前聚合逻辑还没有目标选择和素材分配规则 |
| NSArmoire WPF Helper | 背包、兵装库、鞍囊、雇员缓存、投影台、收藏柜 snapshot | C# snapshot 尚无成长武器字段；没有成就读取、素材筛选和完整性判断 |
| dalamud 端 | 成就探测服务、素材读取骨架、snapshot 扩展模型、目录加载器 | snapshot 默认 schema 已修正为 `armoire.snapshot.v1`；系列目录源数据尚未生成（T1 审计产物 `audit.json` 已就绪，待 T4 建立正式 catalog）；雇员素材未计入；没有成长武器分析和 UI |
| V2 | 下载/教程页 | 无需增加业务能力 |

## 产品口径

1. “完成阶段”优先由成就证明。已完成后即使旧武器已丢弃，也不能倒退为未完成。
2. 当前持有武器只表示物品位置，不替代阶段完成证据。
3. 成长素材只进入 `materials`，不进入衣柜清理、重复装备和容器分布的 `items`。
4. 只有 `achievementProbe.status === ready` 且目标所需容器扫描完整时，才能计算确定的 `missingQuantity`。
5. “全毕业”默认指用户勾选范围内的全部职业武器达到最终阶段；必须允许按系列、职业和单条武器线缩小目标。
6. 通货、任务状态、区域等级等不能从物品栏可靠证明的要求，要单独标为不可自动检测或使用专用探针，不伪装成背包素材。
7. 系列范围已完成重新审计：T1 审计确定覆盖 **Zodiac、Anima、Eureka、Resistance/Bozja、Manderville、Phantom 幻境** 六个战斗职业成长武器系列；生产采集的“宇宙工具”系列按口径不纳入第一版（详见 `web/data/growth-weapons/README.md` 与 `audit.json`）。

## 架构决定

- snapshot 继续使用 `armoire.snapshot.v1`，通过可选字段做向后兼容扩展，不创建并行 v2。
- 成长武器目录使用 `armoire.growthWeaponCatalog.v1`，每个系列维护独立源文件，再由生成器合并，避免多人编辑同一个大 JSON。
- 目录唯一事实源放在 `NSArmoireButler/web/data/growth-weapons/`。Web 和 WPF 使用本仓库生成产物；dalamud 端 仓库保存经过同步脚本复制并校验 hash/schema 的发布副本，不建立运行时跨仓库依赖。
- Web 使用独立的 `armoire-growth-weapon-catalog.json` 按需加载，不把完整成长目录强塞回普通衣柜首屏依赖。
- TypeScript、WPF C#、dalamud 端 C# 使用同一组 JSON fixtures 做契约测试，防止三端字段含义漂移。
- WPF 外部进程成就读取是最高风险项，先做 POC。若真实客户端无法稳定得到 `ready`，必须停止并让用户选择回退方案，不能把 `unavailable` 当作完成。

## 依赖关系

```text
系列/阶段资料审计
    -> snapshot 与 catalog 契约冻结
        -> WPF 成就读取 POC
        -> 单职业 Anima 纵向样例目录
            -> Web 样例闭环
            -> dalamud 端 样例闭环
            -> WPF 样例闭环
                -> 各系列目录并行补全
                    -> 全目标聚合与正式 UI
                        -> 跨端回归、打包和发布
```

## 阶段 0：冻结范围与高风险验证

### Task 1：审计系列、阶段和可探测证据

**说明：** 对照用户提供的 FF14.org、NGA 资料、游戏数据表和真实客户端，列出每个系列、职业、阶段、成就、阶段物品、背包素材、通货及不可自动检测条件。

**验收标准：**

- [x] 明确当前版本应覆盖的全部系列，不再默认只有现有四类。
- [x] 每个阶段标注完成证据类型：成就、物品、通货、任务/区域状态或人工确认。
- [x] 对资料冲突记录来源和待实机确认项，不把社区资料直接当成最终事实。

**验证：** 文档抽查至少覆盖 Zodiac、Anima、Eureka、Resistance/Bozja、Manderville、Phantom 幻境和当前版本系列。

**依赖：** 无。

**可能涉及文件：** `docs/ARMOIRE_PLAN.md`、`docs/api/nsarmoire.md`、`web/data/growth-weapons/README.md`。

**规模：** M。

### Task 2：冻结跨端 snapshot/catalog 契约

**说明：** 修正 dalamud 端 schema 名，定义阶段证据、素材要求、不可扫描要求和雇员覆盖信息的可选字段，补三端共享 fixtures。

**验收标准：**

- [ ] 三端都接受旧 snapshot，并统一输出 `armoire.snapshot.v1`。
- [ ] `ready / partial / unavailable` 的判定条件有明确表格和测试。
- [ ] 雇员覆盖能区分“没有雇员”和“有雇员但尚未逐个扫描”。

**验证：** TypeScript 与两个 C# 项目反序列化同一组合法、旧版、partial 和非法 fixtures。

**依赖：** Task 1。

**可能涉及文件：** `web/src/lib/armoire/types.ts`、`web/src/lib/armoire/normalizeSnapshot.ts`、`Models.cs`、`dalamud 端 SnapshotModels.cs`、`tests/fixtures/`。

**规模：** M。

### Task 3：WPF 成就外部读取 POC

**说明：** 在真实国服客户端验证外部 Helper 能否稳定定位成就状态，并把加载状态、命中数和失败原因放入 `/probe`，暂不接正式 UI。

**验收标准：**

- [ ] 已完成和未完成的代表性成就各能正确区分。
- [ ] 成就列表未加载、签名失效和游戏版本不支持时返回明确状态。
- [ ] 不读取、不记录与目标成就无关的完整隐私数据。

**验证：** 两个真实角色/样本交叉验证，并保存不含角色隐私的测试结论。

**依赖：** Task 2。

**可能涉及文件：** `AchievementMemoryReader.cs`、`SnapshotService.cs`、`Models.cs`、`docs/api/nsarmoire.md`。

**规模：** M。

### Checkpoint A：可行性门槛

- [ ] 用户确认最终系列范围和“全毕业”口径。
- [ ] WPF 成就读取可行，或用户明确批准替代方案。
- [ ] schema 和错误语义冻结后再进入 UI 开发。

## 阶段 1：单条武器线纵向闭环

### Task 4：建立目录生成器和 Anima 单职业样例

**说明：** 先用 Anima 的一个职业建立完整的源数据、生成器、checker 和本地化名称，验证成就与素材两类证据都能工作。

**验收标准：**

- [ ] 源数据与生成产物分离，生成结果稳定可复现。
- [ ] checker 拒绝重复 order、空阶段、无效 itemId、无效 achievementId 和负数量。
- [ ] 产物包含来源说明、生成时间、游戏版本和内容 hash。

**验证：** 连续生成两次字节一致；Web 与 dalamud 端 loader 均能读取。

**依赖：** Task 2。

**可能涉及文件：** `web/data/growth-weapons/anima.json`、`web/scripts/build-armoire-growth-weapon-catalog.mjs`、`web/scripts/check-armoire-growth-weapon-catalog.mjs`、`web/public/data/armoire-growth-weapon-catalog.json`。

**规模：** M。

### Task 5：Web 样例分析与工作台 UI

**说明：** 按需加载成长目录，在“查漏补缺”中增加成长型武器视图，先完整展示单职业 Anima 的阶段、当前武器、素材和未知原因。

**验收标准：**

- [ ] UI 明确区分已完成、下一阶段、锁定、未知和当前持有。
- [ ] partial 扫描不显示确定缺口，并指出尚未读取的容器/雇员。
- [ ] 390px 移动端和桌面端无横向溢出，且不影响现有衣柜首屏加载。

**验证：** Vitest 覆盖五种状态；Playwright 检查桌面/移动端、控制台和网络请求。

**依赖：** Task 4。

**可能涉及文件：** `web/src/pages/armoire/components/NSArmoireGrowthWeaponPanel.vue`、`web/src/pages/armoire/composables/useArmoireGrowthWeaponCatalog.ts`、`web/src/lib/armoire/growthWeaponProgress.ts`、本地化文件、测试。

**规模：** M。

### Task 6：dalamud 端 样例端到端

**说明：** 使用真实目录、成就探测和物品栏扫描生成兼容 snapshot，并在插件中增加最小原生进度视图。

**验收标准：**

- [ ] 导出的 snapshot 能被 NSArmoire Web 无损导入。
- [ ] 背包、鞍囊、兵装库素材计数正确；雇员未扫描时状态为 partial。
- [ ] ImGui 视图与 Web 对同一样本给出相同阶段和缺口结论。

**验证：** `dotnet build`、共享 fixture 契约测试、游戏内 `/amb` 实测和导出回读。

**依赖：** Task 4、Task 5。

**可能涉及文件：** `AchievementProbeService.cs`、`InventorySnapshotService.cs`、`SnapshotBuilder.cs`、`ArmoireAnalysisService.cs`、`MainWindow.cs`。

**规模：** M。

### Task 7：WPF Helper 样例端到端

**说明：** WPF Helper 从同一目录读取目标 ID，收集背包和已缓存雇员素材，输出成长字段，并由内嵌 WebView 展示样例进度。

**验收标准：**

- [ ] `/snapshot` 输出与 Web 契约一致的 `materials`、`achievementProbe`、`materialScan`。
- [ ] `/probe` 可解释成就和素材扫描为何是 ready/partial/unavailable。
- [ ] snapshot 内容 hash 在素材、成就或雇员缓存变化时更新。

**验证：** Helper API 成功/失败分支、WebView2 实测、与 dalamud 端 同角色 snapshot 对比。

**依赖：** Task 3、Task 4、Task 5。

**可能涉及文件：** `GrowthWeaponCatalogLookup.cs`、`AchievementMemoryReader.cs`、`SnapshotService.cs`、`Models.cs`、`LocalHttpServer.cs`。

**规模：** M。

### Checkpoint B：单条武器线闭环

- [ ] Web、WPF、dalamud 端 对同一角色和样例目录结论一致。
- [ ] 未加载成就、未打开雇员、素材不足和已完成阶段均有真实样本。
- [ ] 用户确认信息密度和交互后再扩展全部系列。

## 阶段 2：补全目录

系列源文件彼此独立，Task 8-12 在契约冻结后可以并行，但同一文件只能由一个会话声明。

### Task 8：Zodiac 全职业目录

验收：阶段顺序、成就、武器物品、Atma/书/魂晶等要求均有来源；无法自动判断的书本/任务状态不伪装成物品缺口。

### Task 9：Anima 全职业目录

验收：所有职业线和共享素材完整；重复材料跨阶段聚合有测试；样例职业扩展到全部职业不改变契约。

### Task 10：Eureka 全职业目录

验收：区域武器阶段、晶簇/水晶等素材和不可从背包证明的区域进度被正确分开。

### Task 11：Resistance/Bozja 全职业目录

验收：补上现有四系列枚举遗漏；任务记忆、材料和最终阶段证据有明确来源及未知口径。

### Task 12：Manderville 与当前版本系列目录

验收：Manderville 全职业完成；重新审计当前版本新增成长武器，存在则以独立系列接入，不存在则记录审计结论。

**共同验证：** 每个系列独立 checker、至少一个已毕业和一个进行中样本、全目录 ID 去重与游戏版本核对。

**共同依赖：** Checkpoint B。

**共同可能涉及文件：** `web/data/growth-weapons/<series>.json`、系列 fixture、来源记录。

**共同规模：** 每项 M。

## 阶段 3：全毕业聚合与正式体验

### Task 13：目标选择和素材分配算法

**说明：** 支持全部职业、选定系列、选定职业三种目标；共享库存只扣减一次，并说明“总需求”与“当前库存”的关系。

**验收标准：**

- [ ] 完成线不再计入剩余需求。
- [ ] 未知进度线不并入确定缺口总数。
- [ ] 多条武器线共享材料时聚合结果稳定且有测试。

**验证：** 组合测试覆盖全毕业、单系列、单职业、partial 成就和 partial 素材。

**依赖：** Task 8-12。

**规模：** M。

### Task 14：完善 Web 正式 UI

**说明：** 增加系列筛选、职业筛选、总览、阶段详情、素材缺口和读取完整性引导，保持工作台信息密度。

**验收标准：**

- [ ] 用户能从总览定位到具体职业、阶段和缺少素材。
- [ ] 未知状态显示需要打开的成就页、容器或雇员，不显示误导性的 0。
- [ ] 所有固定文案本地化，键盘操作和移动端可用。

**验证：** Web 测试、类型检查、构建、桌面/移动浏览器完整路径。

**依赖：** Task 13。

**规模：** M。

### Task 15：完善 dalamud 端 原生 UI 与采集完整性

**说明：** 插件提供与 Web 同口径的总览和读取状态，补雇员素材缓存、刷新提示和 snapshot 导出。

**验收标准：**

- [ ] 逐个打开雇员后素材缓存累积，并能判断何时达到 ready。
- [ ] 不把雇员市场或已装备页错误计入可用素材。
- [ ] 插件 UI 与导出 snapshot 使用同一分析结果，不维护两套逻辑口径。

**验证：** 多雇员实机样本、重登/切角色、清缓存和导出回读。

**依赖：** Task 13。

**规模：** M。

### Task 16：完善 WPF 采集和故障恢复

**说明：** 将成就和素材读取纳入健康状态、探针、内容 hash、角色切换和版本失效提示。

**验收标准：**

- [ ] 切角色不会沿用上一角色的成就或素材缓存。
- [ ] 游戏更新导致签名失效时保持现有衣柜能力，并把成长进度降级为 unavailable。
- [ ] Helper 不上传角色、成就或库存数据。

**验证：** 双角色、重启 Helper、游戏未启动、签名失败和 WebView 刷新测试。

**依赖：** Task 13。

**规模：** M。

## 阶段 4：发布收口

### Task 17：跨端一致性回归

**说明：** 使用共享 fixtures 和真实角色脱敏样本，对 Web、WPF Helper 与 dalamud 端 的阶段状态、素材计数和未知原因做一致性回归。

**验收标准：**

- [ ] 同一 fixture 在 Web、WPF snapshot 和 dalamud 端 中输出一致。
- [ ] 旧 snapshot 仍可导入，旧衣柜功能无回归。
- [ ] 完整目录 checker、Web 测试/构建、两个 C# 构建全部通过。

**验证：** 运行三端测试矩阵，并记录每个真实样本的预期与实际摘要。

**依赖：** Task 13-16。

**可能涉及文件：** `tests/fixtures/growth-weapons/`、Web 契约测试、WPF 测试、dalamud 端 测试。

**规模：** M。

### Task 18：打包、文档和分阶段发布

**说明：** 固定目录 hash、应用版本和 Web 构建的对应关系，先本地试用，再分别发布 Helper 与 dalamud 端 包。

**验收标准：**

- [ ] NSArmoireButler zip 内含匹配版本的 Web 与成长目录。
- [ ] dalamud 端 发布包内目录 hash 与事实源一致。
- [ ] V2 只在需要时更新下载说明或版本，不引入业务代码。
- [ ] 发布说明明确实验性读取、隐私边界、已知未知状态和回滚方式。

**验证：** 解压两个发布包，离线检查目录和版本；启动实际应用完成一次成就/素材烟测。

**依赖：** Task 17。

**可能涉及文件：** `scripts/package-release.ps1`、dalamud 端 发布脚本、`README.md`、`docs/api/nsarmoire.md`。

**规模：** M。

## 并行建议

- Task 8-12 可按系列并行，前提是每个系列使用独立源文件。
- Web UI、dalamud 端 UI、WPF 采集不能在契约冻结前并行自由扩字段。
- 跨端 fixtures 和 checker 应由一个会话统一维护，避免三端各自解释 schema。

## 风险与缓解

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| WPF 无法稳定外部读取成就 | 高 | Task 3 提前验证；失败时停止并由用户决定仅支持导入/dalamud 端 或接受实验签名维护 |
| 社区攻略与当前国服版本不一致 | 高 | 游戏数据和实机优先，目录记录版本和来源，checker 不替代人工核对 |
| 成就不能覆盖每个中间阶段 | 高 | 允许物品/任务/人工证据类型；不把无证据阶段标为完成 |
| 雇员未逐个打开导致伪缺口 | 高 | 明确 retainer coverage；partial 时 `missingQuantity = null` |
| 共享素材聚合重复扣减 | 中 | Task 13 独立分配算法和组合测试 |
| 新版本新增阶段或系列 | 中 | 系列独立源文件、版本字段、生成器和发布前审计 |
| 两个仓库目录副本漂移 | 中 | 内容 hash、显式同步脚本和构建 checker |
| UI 信息量过大 | 中 | 先总览后详情，系列/职业筛选，真实桌面和移动端验证 |

## 开放问题

1. “全毕业”是否默认包含 Resistance/Bozja 和当前版本成长武器，还是只按用户最初提供的四系列？推荐包含所有已确认存在的战斗职业成长武器，并允许筛选。
2. WPF 成就读取若无法稳定实现，是否接受“WPF 展示并分析 dalamud 端 导出的 snapshot”作为降级方案？该决定必须等 Task 3 结果后确认。
3. 是否统计生产/采集职业工具型成长装备？推荐第一版只做战斗职业武器，避免与现有生产采集复制品逻辑混淆。
4. 多语言目录第一版是否只要求简中 UI 和游戏名称，还是同时生成日/英/韩名称？推荐目录保存 ID，显示名沿用现有客户端数据本地化管线。

## 完成定义

- 用户能在 NSArmoireButler 和 dalamud 端 中看到同口径的阶段进度和素材状态。
- 所有确定缺口都有完整的成就和容器扫描证据；未知状态不会被显示成缺少。
- 两个采集端输出兼容的 `armoire.snapshot.v1`。
- 全系列目录有可复现生成器、checker、来源记录和版本信息。
- Web、WPF、dalamud 端 的自动测试、真实客户端验证和发布包烟测全部通过。
- V2 仍只有下载/教程职责。
