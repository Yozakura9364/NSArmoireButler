---
summary: "P3 时尚品鉴联动 Step 1 方案（已取消）：曾计划用 V2 题库 + NSArmoire 库存推荐 80/100 分搭配。2026-08-04 决定取消桌面端实现，推荐功能由独立游戏内插件项目实现。"
status: "cancelled"
scope: "NSArmoireButler web 工作台与 NightingaleSilenceWebV2 时尚品鉴公开数据切片。"
source_of_truth: "V2 public/data/fashion-check 切片、docs/ai/FASHION_CHECK_*、NSArmoire snapshot/catalog 契约。"
read_when: "重新评估桌面端品鉴功能、或需要方案中的题库数据/评分规则调研结论时。"
update_when: "不再更新；若桌面端品鉴功能重启，另起新文档并引用本文。"
verify: "对照 V2 public/data/fashion-check 实际文件与本仓库 web/src/lib/armoire 实现。"
---

> **已取消（2026-08-04）**：该场景已有游戏内插件形态的实现（独立项目维护，本文不展开）——周主题 + 实时库存的 80/100 分作业推荐 + 染色指南均已覆盖。桌面端再做一套评分/染色逻辑意义有限，且静态 exe 无法及时承载周更数据（运行时拉取可解但收益仍低）。时尚品鉴推荐功能不在桌面端实现。本文保留作为题库数据结构、评分规则和 V2 数据管道的调研存档，其中的数据流分析（OpsBot 采集器 → 公网 JSON 发布链）仍然有效。

# P3 时尚品鉴联动方案（Step 1 设计）

用 V2 已有的时尚品鉴题库 + NSArmoire 的完整库存，从用户**已有装备**推荐 80/100 分搭配。本文只做方案设计，不含实现代码；实施前请先确认文末「关键决策点」。

## 一、V2 侧现状：题库数据与评分规则

### 1.1 公开数据切片（可直接复用的资产)

V2 页面只读 4 个公开 JSON（`NightingaleSilenceWebV2/public/data/fashion-check/`，铁律见 `docs/ai/FASHION_CHECK_DATA_PIPELINE.md`）：

| 文件 | schema | 体积 | 内容 | 更新频率 |
|------|--------|------|------|----------|
| `current.json` | `fashion-check.public-current.v5` | 12K | 当周主题、挑战窗口、`slots[]`（本周主题部位 + 金牌物品）、`referenceShowcase`（人工核验的 80/100 作业 + 染色指南） | **每周人工维护**（周二新周开始，通常周五-周六确认发布） |
| `current-locales.json` | — | 12K | 当周物品/染剂/标签多语言名 | 随 current.json 生成 |
| `tag-database.json` | `fashion-check.tag-database.v1` | 1.2M | **主题库**：250 个主题分类（中/英/日/韩名）→ 440 个分类×槽位对 → 3393 件金牌物品（itemId/names/iconId/rarity），由官方 `FashionCheckThemeCategory.csv` + 社区证据生成 | 随游戏版本/新主题增量更新 |
| `sources.json` | — | 4K | 来源登记 | 低频 |

另有 `public/data/ffxiv/dye-catalog.json`（24K，129 个染剂的名称/颜色/shade）。

`current.json` 的 `slots[]` 结构（本周实际例子，第 444/429 期「风信子冒险者」）：

```ts
{
  slotId: 'head' | 'body' | 'hands' | 'legs' | ...,
  label: '头部',
  tag: '风信子',              // 主题标签名
  categoryId: 210,            // ↔ tag-database.json 的 categoryId
  gold: {
    points: 8,                // 防具槽 8 分、饰品槽 6 分
    items: [{ itemId, name, iconId, rarity }]   // 本周该槽位的金牌物品清单
  }
}
```

`referenceShowcase.dyes[]`（染色指南，人工核验）：`{ slotId, family: { id, name, color, points: 1 }, exact: { dyeId, name, color, points: 2 } }`。

### 1.2 评分规则（V2 口径，数据驱动而非公式）

- **金牌分值**：防具槽（武器/头/身/手/腿/脚）8 分，饰品槽（耳/颈/腕/戒指）6 分（`scripts/fashion-check/lib/scoring.mjs` 的 `goldPointsForSlot`）。
- **80 分**：穿满全部装备栏位不留空，通常 **2 件金牌**即可达到，不需要染色（`faq80RequirementsAnswer`）；或按当周人工作业「1 件金牌 + 2 处精确染色」（`goldWithDye`）。
- **100 分**：「四件金牌」（`allGold`）。
- **染色**：精确染剂 +2、同色系（family）+1；**只判定第一个染色槽**（`faqDualDyeAnswer`），第二槽不参与。
- 低贴合（一星/银牌）候选**不公开发布**，门禁见 `docs/ai/FASHION_CHECK_LOWER_TIER_PLAN.md`——联动只能基于金牌，不能假设存在银牌数据。

### 1.3 题库更新流程的约束

- 每周主题是**人工多源核验后发布**的（官方 CSV + 社区作业 + QQ 机器人 staging 人工确认），周二新周开始到确认发布之间 `current.json` 可能处于 `solutions: []`、`referenceShowcase.theme: ''` 的早周空窗态（本周文件实况即如此，但 `slots[]` 金牌清单和 `referenceShowcase.dyes` 已就位）。
- `globalIssue` 与 `cnIssue` 相差 15 期（国际服 444 = 国服 429）；`current.json` 承载的是**国服当周主题**（站点面向国服玩家）。实施时需在 UI 展示期号以便用户核对。

## 二、NSArmoire 侧可用数据

- **库存**：actionable snapshot（`filterArmoireSnapshotForActionableItems`，雇员市场/已装备不参与）。每件 `ArmoireOwnedItem` 有 `itemId / dyes[2] / glamourId / hq / quantity / container`——武器在兵装库，装备在背包/兵装库/鞍囊/雇员，均在读取范围内。
- **装备元数据**（`armoire-catalog.json` / item display chunks 的 `ArmoireCatalogItem`）：`equipSlotCategoryId`（装备槽位分类）、`dyeSlotCount`（可染色槽数）、`itemUiCategoryId`、`name/localizedNames/iconId`。
- **染剂目录**：`armoire-dye-catalog.json`（dyeId → name/color）。
- **匹配键结论**：题库的金牌物品就是 **itemId 清单**，与 snapshot/catalog 同一 ID 空间，**金牌匹配零映射成本**（与 P1 商城来源同特性）。只有"任意可染色装备 + 指定染剂"这类模糊条件需要 `equipSlotCategoryId → 品鉴槽位` 映射表（新增常量：1/2→weapon、3→head、4→body、5→hands、7→legs、8→feet、9→ears、10→neck、11→wrists、12→ring，腰带 6 不参与）。
- **快照缺口**：染剂物品（如「煤烟黑染剂」）不是外观装备，**不在 snapshot `items` 里**，无法判断用户是否持有染剂；只能判断装备当前染色状态（`dyes[0]`，注意投影覆盖 `glamourId>0` 时按现有口径视为未染色）。

## 三、推荐算法设计

纯函数模块（拟 `web/src/lib/armoire/fashionCheckRecommendation.ts`，风格贴 `cabinetSource.ts`/`diffSnapshots.ts`），输入 = actionable snapshot + armoire catalog + 时尚品鉴主题数据，输出 = 80 分方案 / 100 分方案 / 逐槽位金牌匹配明细 + 降级状态。

### 3.1 逐槽位金牌匹配（基础层）

对 `current.json` 的每个主题槽位：`slot.gold.items` 的 itemId 与 `buildOwnedIndex(snapshot).itemIds` 求交。输出每槽位：`{ slotId, tag, goldPoints, ownedGoldItems: ArmoireOwnedItem[]（含所在容器）, missingGoldItemIds }`。

复杂度：主题槽位通常 4 个，每槽金牌 ≤ 20 件，一次 Set 查找，零性能问题。

### 3.2 100 分方案：四件金牌

- 从拥有金牌的槽位中选 4 个，各取 1 件（**槽位间无交互，逐槽贪心即最优**，无需枚举组合；展示时每槽给前 N 件候选）。
- 拥有金牌的槽位 < 4 时**不能承诺 100 分**：输出已有金牌 + 缺口槽位清单（该槽位金牌物品的获取提示可接 P1 来源标签），明确标"差 N 件金牌"。
- 若当周主题槽位含饰品槽（6 分），「四件金牌=100」是 V2 现行口径的启发式标签而非精确公式，UI 文案统一写"按现行口径预计 100 分"，不包装成精确计算。

### 3.3 80 分方案：两条路径择优

1. **两件金牌**：拥有金牌的槽位 ≥ 2 即可组成，无需染色。这是最稳的保底路径。
2. **一件金牌 + 两处精确染色**（当周染色指南可用时）：对 `referenceShowcase.dyes[]` 的每个槽位：
   - 库存中该槽位已有装备 `dyes[0] === exact.dyeId` → 直接 +2（已满足）；
   - 否则从库存该槽位中选 `dyeSlotCount > 0` 的装备，提示"染 {exact.name}"；染剂是否持有快照不可知，文案降级为"需自备染剂"。
- 其余部位只需穿满任意装备（用户显然有装备，不展开推荐）。

### 3.4 降级规则（不出伪数据，与全站口径一致）

| 情况 | 行为 |
|------|------|
| 主题数据未加载/加载失败 | 面板显示"主题数据未加载"+ 重试，不推荐 |
| 主题数据过期（`challengeWindow.endsAt` 早于当前时间） | 显示数据截止日期 + 过期警告，推荐结果标注"基于过期主题" |
| 早周空窗（`solutions` 空、`referenceShowcase` 不完整） | 只输出金牌匹配层（3.1/3.2/3.3-1），染色路径显示"等待当周染色作业确认" |
| snapshot 为空 | 复用现有 `nsarmoireSnapshotEmpty` 提示 |
| catalog 缺失（装备名/染色槽数不可得） | 金牌匹配仍可按 itemId 输出，染色可染判定降级为未知 |

## 四、数据流方案

两个仓库同机（`H:/NightingaleSilenceWeb/`），主题数据全是 V2 已公开的切片，合规路径清晰：

```text
NightingaleSilenceWebV2/public/data/fashion-check/
  current.json / current-locales.json / tag-database.json
NightingaleSilenceWebV2/public/data/ffxiv/dye-catalog.json
        │  sync 脚本（构建期复制，同机零网络）
        ▼
NSArmoireButler/web/public/data/fashion-check/
        │  页面懒加载（贴现有 useArmoireCabinetSourceCatalog 模式）
        ▼
  时尚品鉴推荐面板（本地计算，无任何上传）
```

- **同步脚本**：`web/scripts/sync-fashion-check-data.mjs`，从 V2 仓库 `public/data/` 复制上述 4 个 JSON 到本仓库 `web/public/data/fashion-check/`，附 `--from-url` 选项可从公网 V2 拉取同一批公开文件（给不在本机的场景）。npm 命令 `sync:fashion-check`。
- **更新频率与维护成本**：`tag-database.json` 随版本低频更新；`current.json` **每周更新**，意味着每周需跑一次 sync——开发机上一行命令，成本与 V2 每周维护同步发生。
- **Release 包**：`scripts/package-release.ps1` 打包时带上打包时刻的主题数据；UI 展示 `globalIssue/cnIssue + challengeWindow`，过期按 3.4 降级提示。
- **维护责任不变**：题库的人工核验仍在 V2 侧按 `FASHION_CHECK_WEEKLY_MAINTENANCE.md` 执行，本仓库只消费公开产物，不引入任何私有 staging。

## 五、UI 落点

**查漏补缺分区新增「时尚品鉴」标签页**（`activeDetailTab` 增加 `fashionCheck`，与 store/cabinet/sets/storage/growthWeapons 并列，组件拟 `NSArmoireFashionCheckPanel.vue`）。理由：该分区职责即"查看收集进度、缺什么补什么"，时尚品鉴推荐本质是"用已有库存组合作业"，与收藏柜/商城页同属库存对照视图；标签页模式、懒加载接线（`useArmoireWorkspaceCatalogLoading` 加 loader）全部有现成范例（P1 来源目录同款）。

面板内容自上而下：

1. 当周主题卡：主题名、期号（国服/国际服）、挑战窗口、数据新鲜度提示。
2. 80/100 分推荐卡：各给一套具体搭配（图标 + 名称 + 所在容器 + 染色动作提示），100 分缺件时列出缺口金牌。
3. 逐槽位金牌对照：本周各主题槽位的金牌清单，已有的高亮 + 容器位置，未有的可挂 P1 来源标签（复用 `classifyArmoireCabinetItemSource` 的输出思路，商城金牌直接显示"商城可购"）。
4. 染色指南：当周 family/exact 染剂，标注库存中已满足的装备。

## 六、边界合规分析

- **红线（比较文档第五节）**：本方案全部能力为"只读盘点 + 分析建议"，推荐结果仅供用户自行进游戏穿戴/染色，无任何游戏内动作、无 IPC、无写操作，符合桌面端红线。
- **"V2 公网站不承载本地 API / 不读取 snapshot"**：方案选择**主题数据单向流入本地工作台**（形式 (b)），用户衣柜数据不出本地工作台；V2 公网页面零改动、不接触 snapshot，现有 `docs/api/nsarmoire.md` 安全边界不需要修订。
- **主题数据本身**：`public/data/fashion-check/` 本来就是 V2 的**公开已跟踪切片**（官方 CSV 派生 + 已审阅社区信息），复制到本仓库公开数据目录没有新增合规风险；`local-assets/fashion-check/`（私有原始参考）严格不碰。
- **运行时网络**：sync 脚本默认同机复制，零网络；`--from-url` 拉取的是公开静态 JSON，与页面加载图床图标同级。

## 七、关键决策点（需拍板，不擅自定）

1. **联动形式**：(a) V2 公网导入快照 / (b) 本地工作台内嵌主题数据 / 组合。
   - **推荐 (b)**：数据新鲜度问题可用每周一次 sync 覆盖；(a) 要求修订"公网 V2 不读取 snapshot"的既定安全边界，且在公网页面复刻一套库存分析逻辑，成本高收益低。组合可在 (b) 稳定后再评估。
2. **主题数据更新方式**：① 每周手动跑 `sync:fashion-check`（同机复制）；② Release 打包时自动 sync + 运行时过期提示；③ 工作台运行时从公网 V2 拉取公开 JSON。
   - **推荐 ①+②**：保持"本地工具零网络依赖"的产品形态；③ 作为可选开关留给后续（引入网络请求需要单独评估失败态）。若接受 helper 联网，③ 体验最好（用户永远拿到当周数据）。
3. **100 分口径**：按 V2 现行"四件金牌"启发式 + 文案注明，还是等 V2 有更精确公式后再做 100 分推荐（先只上 80 分保底 + 金牌对照）。
   - **推荐先做全量但注明口径**：金牌匹配层（3.1）是精确事实，80/100 分组是 V2 同款启发式，与 V2 页面口径天然一致；V2 口径升级时同步即可。
4. **缺口金牌的获取提示**：是否接入 P1 来源标签（商城可购/季节活动等）。注意 P1 来源分类目前只覆盖收藏柜物品，金牌物品大多不在收藏柜白名单内，需要把来源事实表扩展到金牌物品集合（构建脚本换 universe 即可，P1 总结已验证模式）。
   - **推荐纳入 Step 2 范围**，本周金牌里商城物品占比不低，"缺 → 去哪买"闭环价值直接。

## 八、风险与已发现的坑

1. **早周空窗**：周二到周五 `current.json` 的 80/100 作业和染色指南可能未确认（本周实况：`solutions: []`、showcase 主题为空但金牌/染剂已在）。算法按 3.4 降级为"只做金牌匹配"，不误报分数。
2. **评分无精确公式**：V2 自身也是数据驱动的启发式口径（2 金≈80、4 金=100、染色 +1/+2），且官方低贴合档位（一星/银牌）数据不公开——推荐结果必须标注口径，不能做成"精确算分器"。
3. **染剂持有不可知**：snapshot 不含染剂物品库存，"染 X 色"提示无法判断用户是否买得起/有存货，只能标"需自备染剂"；装备的当前染色以 `dyes[0]` 为准（第二槽不判定，`glamourId` 投影覆盖视为未染色，与现有 `getEffectiveOwnedItemDyes` 口径一致）。
4. **国服/国际服期号差 15 周**：`current.json` 主题是国服口径；若未来要支持国际服角色，需要第二份主题数据，当前不做。
5. **面部装饰（facewear）槽**：V2 FAQ 提到该槽位特殊，主题若出现需在槽位映射表补一行（当前映射表未含），实施时对照当季主题确认。
6. **标签体系对不上？** 不存在该问题：金牌匹配走 itemId 直通；主题标签名（如"风信子"）仅用于展示，`categoryId ↔ tag-database` 的关联在 V2 数据内已闭合，不需要 NSArmoire 理解标签语义。

## 九、Step 2+ 实施步骤草案（确认决策点后）

1. `sync-fashion-check-data.mjs` + `npm run sync:fashion-check`，复制 4 个 JSON 并做 schema 校验。
2. `web/src/lib/armoire/fashionCheckRecommendation.ts` 纯函数 + Vitest（金牌匹配、80/100 分组、染色路径、空窗/过期降级）。
3. `useArmoireFashionCheckData` composable + 标签页懒加载接线。
4. `NSArmoireFashionCheckPanel.vue` + locales，查漏补缺分区上线。
5. （可选）来源事实表扩展到金牌物品集合，缺口金牌显示获取途径。
