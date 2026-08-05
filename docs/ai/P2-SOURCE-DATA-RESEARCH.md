# P2 投影台独有装备来源图谱：数据源与许可证预研

> 研究对象：`isGlamourous - cabinetItemIds`，即可幻化但不在收藏柜中的装备。
>
> 研究日期：2026-08-05。本文是 P2 预研结论，不引入运行时代码或外部数据文件。

## 结论先行

P2 不应直接打包 LuminaSupplemental 的原始数据。LuminaSupplemental 是 GPL-3.0，且其来源字段混合了 Tracky、Gubal、手工维护、Lodestone 与 xivapi datamining-patches；仅仅把数据文件复制到 NSArmoire 并标记"参考来源"不能消除 GPL 及上游数据许可问题。

推荐采用分层策略：

1. 先用项目已有的、可审计的官方/本地数据事实（Recipe、SpecialShop、GcScripShopItem 等）覆盖确定来源。
2. 将 Tracky/FFXIVGachaSpreadsheet 作为可选补充。其仓库代码许可证为 MIT，但外部采集数据仍须保留来源、更新时间和数据文件许可说明，不能把 MIT 代码许可证扩大解释为所有数据均可自由再分发。
3. Gubal/Teamcraft 只作为研究或运行时可替换的数据提供方；在取得 Gubal 数据本身的独立许可前，不把其原始数据复制进发布包。
4. 对无法由证据闭合的装备保留 `unknown`，不按物品名、地图名或"看起来像副本掉落"硬推来源。
5. 自建事实表和采集流程作为长期收敛方案，保存原始证据、采集时间、版本和人工复核状态。

这条路线能够规避"P2 依赖 GPL 数据"的发布风险，同时允许逐步提升数千件候选装备的覆盖率。

## P2 候选集合基线

当前 NSArmoire catalog 的测量结果：

| 集合 | 数量 |
|---|---:|
| catalog items | 30,429 |
| cabinet items | 3,844 |
| `isGlamourous` | 28,831 |
| P2 候选：`isGlamourous && !cabinetItemIds` | 25,029 |

这里的 25,029 是候选装备数量，不是"已知掉落数量"。同一装备可能有多个来源，来源图谱应允许一对多事实，并区分 `primary`、`secondary` 与 `unknown`。

## 方案 A：官方/项目现有数据优先

### 可覆盖的事实

优先检查项目已经使用或可合法取得的结构化来源：

- Recipe 及相关制作来源；
- `SpecialShop`、`GcScripShopItem` 等兑换/商店来源；
- Achievement、Quest 等游戏数据表中的直接关联；
- 项目自建并人工审核的商店目录与补丁事实。

这些来源适合表达"由表中关系直接证明"的来源，而不是推断式分类。生成结果必须保留来源表名、行/键、游戏版本或数据快照时间。

### 可行性与限制

可行性最高，接入成本最低，许可证边界也最清晰（前提是对具体上游数据包和分发方式完成确认）。限制是游戏数据表通常不能完整表达副本宝箱、深层迷宫袋子、野外容器、FATE 奖励、怪物掉落或手工整理的旧内容。因此它应作为第一层确定事实，而不是 P2 的唯一数据源。

当前项目使用的 `ffxiv-datamining-mixed` GitHub 元数据未声明许可证；不能把"不是 LuminaSupplemental"当成"已经可自由分发"。在发布前应完成许可确认，或要求用户本地提供 source-dir，并避免把未确认许可的原始表打入发布包。`xivapi/ffxiv-datamining-patches` 同样应按无 LICENSE 风险单独处理。

## 方案 B：Tracky / FFXIVGachaSpreadsheet

### 上游关系

LuminaSupplemental README 将以下来源映射到 Tracky：DungeonChest、FieldOpCoffer 等；Tracky 数据仓库为：

- [Infiziert90/FFXIVGachaSpreadsheet](https://github.com/Infiziert90/FFXIVGachaSpreadsheet)

该仓库 GitHub 元数据显示许可证为 MIT，README 说明其处理 Tracky 社区采集数据。数据 README 中与 P2 相关的集合包括：

- `ChestDropsV2.json`：副本、试炼、开放世界、藏宝图等宝箱奖励；
- `DeepDungeonSacks.json`：PotD/HoH/EO/PT 袋子；
- `FieldOpLockboxes.json`：Eureka/Bozja/Oizys/Auxesia；
- `FieldOpContainers.json`：Logograms/Fragments；
- `OccultTreasures.json`、`RandomCoffers.json`、`TripleTriadPacks.json` 等。

测量时 `website/static/data/LastUpdate.json` 为 `Tue, 04 Aug 2026 14:09:16 GMT`。生产接入不能把这个日期写死，应在 provenance 中记录实际下载时间与上游版本/提交。

### 交集基线

以下是各数据集的唯一 item ID 与当前 P2 候选集合的交集；覆盖率分母始终是 25,029 个 P2 候选，不代表该来源对所有掉落的召回率：

| Tracky 数据集 | 唯一 item ID | P2 命中 | P2 候选覆盖 |
|---|---:|---:|---:|
| `ChestDropsV2` | 6,996 | 5,214 | 20.83% |
| `FieldOpContainers` | 127 | 0 | 0.00% |
| `FieldOpLockboxes` | 404 | 135 | 0.54% |
| `OccultTreasures` | 270 | 112 | 0.45% |
| `RandomCoffers` | 203 | 2 | 0.01% |
| `DeepDungeonSacks` | 934 | 571 | 2.28% |
| `TripleTriadPacks` | 79 | 0 | 0.00% |
| 上述集合并集 | — | 5,849 | 23.37% |

`ChestDropsV2` 是当前测量中最有价值的单一补充，但它依赖玩家看到 Loot Roll 窗口才产生记录，天然存在未采集内容、新内容、非 Loot Roll 奖励和社区采集偏差。因此 23.37% 只能作为当前候选集合的交集基线，不能写成"Tracky 覆盖了 23.37% 的全部掉落"。

### 接入建议

不要复制 LuminaSupplemental 的生成结果；若采用 Tracky，应直接建立独立适配器，保存：`itemId`、来源类型、来源内容 ID、上游文件、上游提交/更新时间、抓取时间、许可证说明和证据 URL。Tracky 数据若没有足够清晰的再分发条款，应采用用户本地导入或构建时可选下载，而非默认随安装包分发。

## 方案 C：Gubal / Teamcraft

LuminaSupplemental README 将 Gubal 描述为 FFXIV Teamcraft 的 Allagan Reports 数据库，并将其用于 FateItem、MobDrop 等来源。可参考：

- [ffxiv-teamcraft/ffxiv-teamcraft](https://github.com/ffxiv-teamcraft/ffxiv-teamcraft)，仓库 GitHub 元数据显示代码许可证为 MIT；
- [Supamiu/gubal-library](https://github.com/Supamiu/gubal-library)，仓库为 MIT，但更新较旧（2020）。

关键边界：Teamcraft 仓库的 MIT 许可证覆盖仓库中符合许可证范围的代码，不自动覆盖 Gubal/Allagan Reports 数据，也不自动覆盖其上游采集内容。当前已查资料没有给出可直接据此打包 Gubal 原始数据的独立数据许可证，因此：

- 可将 Teamcraft/Gubal 作为研究参照、运行时可替换的外部提供方；
- 不将 Gubal 原始数据库复制进 NSArmoire 发布包；
- 若未来需要离线打包，先取得数据本身的明确许可并记录 NOTICE、版本和归属；
- 不通过 LuminaSupplemental 的 GPL 数据文件间接引入同一批事实。

覆盖率方面，本轮没有把 Gubal 数据下载并与 P2 集合做可复现交集，因此不虚构数字。应在许可闭合后，以实际版本执行同样的 item ID 交集测量。

## 方案 D：自建采集与事实表

自建方案的长期价值最高，尤其适用于官方表无法表达的宝箱、FATE、怪物掉落和社区采集来源。建议只记录来源事实，不复制第三方项目的代码或数据库：

```text
itemId
sourceType # dungeon_chest / fate / mob_drop / field_op / shop / quest / unknown
sourceContentId # 副本、FATE、怪物、宝箱或商店内容 ID
sourceName
evidenceUrl
evidenceKind # official_table / game_capture / manual_review / community_report
gamePatch
observedAt
collector
confidence # confirmed / reviewed / provisional
licenseBasis
```

采集应以游戏内可观察结果、公开页面或已获许可的接口为依据，避免使用或复制 GlamourLog 的 AGPL 实现。每条事实都要能回到证据；无法回溯的条目进入 `unknown` 或 `provisional`，不进入高置信度主图谱。

自建方案的主要成本是持续维护、重复来源去重、版本迁移和人工复核。它的优势是可控制 provenance 与发布许可，能够逐步替换掉许可证不清晰的外部数据。

## LuminaSupplemental 及相关许可证风险

已核对的 LuminaSupplemental 官方 README 与仓库元数据：

- [Critical-Impact/LuminaSupplemental](https://github.com/Critical-Impact/LuminaSupplemental)：GPL-3.0；
- README 明确列出来源混合：Tracky、Gubal、Lodestone、Manual、Square Enix Store、xivapi datamining-patches；
- Tracky 上游仓库代码为 MIT，但其社区采集数据仍需单独审查；
- Teamcraft 代码为 MIT，不等于 Gubal 数据为 MIT；
- `ffxiv-datamining-mixed` 与 `xivapi/ffxiv-datamining-patches` 当前 GitHub 元数据均未声明 LICENSE。

因此 P2 的合规红线如下：

1. 不把 LuminaSupplemental GPL 数据复制到 NSArmoire 的发布包、生成 JSON 或提交历史中。
2. 不复制 GlamourLog AGPL 代码；只可独立实现同类规则思想，并保留独立实现记录。
3. 所有外部来源在 manifest/provenance 中单独记录代码许可证、数据许可证、归属和版本，不做许可证传递的臆测。
4. 许可证未确认的数据默认不随包分发；可考虑用户本地导入、构建时下载或仅保留不可再分发的来源指针。

## 推荐实施路线

### P2.1：确定性第一层

从现有数据构建 `sourceType` 和 provenance，优先覆盖 Recipe、SpecialShop、GcScripShopItem、Achievement、Quest 等直接关系。加入 source evidence 的 schema 校验和 `unknown` 统计，不改变桌面端只读边界。

### P2.2：Tracky 可审计补充

以独立适配器读取 Tracky 允许使用的数据，先做构建时报告，不直接改变线上主数据。每次生成输出新增、消失、冲突和无来源条目；保留原始 URL、提交/更新时间、抓取时间与许可说明。只有完成再分发确认后，才考虑把结果打包。

### P2.3：自建事实表与人工复核

针对第一、二层都无法闭合的候选项建立事实队列，按副本、FATE、怪物、野外内容和旧版本内容分批复核。将人工复核结果与证据 URL 一起存储，允许一个 item 关联多个来源。

### P2.4：Gubal 评估门

只有在取得 Gubal 数据本身的独立许可证、归属要求和版本固定方式后，才评估离线集成；否则保持外部研究参考，不进入发布物。

## 验收标准

- 生成结果能够区分 `confirmed`、`reviewed`、`provisional`、`unknown`，而不是把所有未命中项归入某个猜测来源。
- 每条非 `unknown` 事实都有来源类型、内容 ID（若存在）、证据、版本/时间和许可证依据。
- 构建检查拒绝 LuminaSupplemental GPL 原始文件、未经许可的 Gubal 数据和许可证未知的发布输入。
- P2 报告同时给出候选分母、各数据源交集数量和测量日期，避免把交集基线误写成完整召回率。
- 桌面端继续只读：不写游戏进程、不模拟输入、不触发游戏 IPC 动作、不修改游戏 UI。
