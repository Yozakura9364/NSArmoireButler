# 成长型武器数据目录

本目录是成长型武器目录的**唯一事实源**所在,属于 `NSArmoireButler` 仓库。Web 与 WPF 使用本仓库生成产物;外部消费方保存经同步脚本复制并校验 hash/schema 的发布副本,不建立运行时跨仓库依赖。

## 文件

| 文件 | 说明 |
| --- | --- |
| `audit.json` | T1 系列审计产物:六个系列、阶段、成就 ID、成就描述中解析出的阶段武器物品 ID。 |
| `<series>.json` | 各系列源数据(待 T4/T8-12 生成,同一文件只能由一个会话声明)。 |
| `README.md` | 本文件。 |

## 生成与校验

审计由仓库内正式脚本生成,可从本地 CSV 或远程 datamining 源复现:

```bash
# 用本地 CSV 目录生成(推荐,避免大文件下载)
cd web
node scripts/build-armoire-growth-weapon-audit.mjs --source-dir <chs CSV 目录>

# 或从远程默认源拉取生成
node scripts/build-armoire-growth-weapon-audit.mjs

# 校验产物结构
node scripts/check-armoire-growth-weapon-audit.mjs
```

npm 快捷命令:`npm run build:armoire-growth-weapon-audit` / `npm run check:armoire-growth-weapon-audit`。

### 数据来源(两种口径)

产物 `audit.json` 的 `source` 块如实记录生成时的输入来源,checker 按口径校验:

- **本地模式**(`--source-dir`):`source.repository = "local"`,`source.files` 为每个 CSV 记录 SHA-256,`source` **不含** `revision`(不冒充固定 commit)。当前已提交的 `audit.json` 即此口径。
- **远程模式**(不带 `--source-dir`):URL 钉死在固定 commit,`source.repository = "InfSein/ffxiv-datamining-mixed"`、`source.revision = 1c60a8bd…`、`source.files` 为 CSV 文件名数组;不得混入按文件 sha256。

基础事实:仓库 `InfSein/ffxiv-datamining-mixed`,文件夹 `chs`,revision `1c60a8bd7f27683593066ccb4536f2531a4f2159`(committer 2026-07-28T07:27:29Z),游戏版本 `2026.07.16`。文件 `Achievement.csv`(成就 ID/名称/描述)、`Item.csv`(物品 ID/名称)。钉死的 revision 记录在 `web/scripts/lib/growth-weapon-series.mjs` 常量中;换源重跑时必须同步更新常量、README 和产物。

### 匹配规则

每个系列的阶段成就 ID 由人工核对确认(见下节 T1 结论);成就描述先移除引号任务名,再去掉「完成任务/获得/装备」前缀,按「和/与/、/及」切分;每个片段与 `Item.csv` 的 `Name` 精确匹配后记录 `itemId`。未匹配片段不猜测、不伪造 ID。

## T1 审计结论(2026-07-31)

### 系列范围

当前版本(国服 2026.07.16,对应 7.x)应覆盖**六个战斗职业成长武器系列**:

| 系列 ID | 国服名称 | 阶段数 | 成就类别 | 覆盖职业数 |
| --- | --- | --- | --- | --- |
| `zodiac` | 上古武器/黄道武器 | 6 | cat 62/63 | 10(骑士含盾、武僧、战士、龙骑、诗人、白魔、黑魔、召唤、学者、忍者) |
| `anima` | 魂武/元灵武器 | 6 | cat 64 | 13(含暗黑骑士、机工、占星) |
| `eureka` | 优雷卡 | 4 | cat 66 | 15(含武士、赤魔) |
| `resistance` | 义武/义军 | 4 | cat 68 | 17(含绝枪、舞者) |
| `manderville` | 曼德维尔 | 4 | cat 75 | 19(含钐镰客、贤者) |
| `phantom` | 幻境武器 | 4 | cat 81 | 21(含蝰蛇剑士、绘灵法师;骑士为剑+盾两件) |

### 当前版本新增系列审计

- 7.x 新增**战斗职业**成长武器系列:**Phantom 幻境武器**(成就类别 cat 81,成就 3638-3969),阶段为 `半影 → 本影 → 黯影 → 秘影`,每阶段 21 个职业成就(骑士含剑+盾两件),无汇总成就。
- 7.x 还新增**生产/采集职业工具型成长装备**:`宇宙工具 → 太空工具 → 超空间工具 → 群星工具`(成就类别 cat 82,成就 3691-3924)。
- 按计划开放问题 3 的推荐口径,**第一版只做战斗职业武器**;Phantom 幻境武器纳入本版,生产采集工具不纳入,避免与现有生产采集复制品逻辑混淆。审计结论记录于此。

### 证据类型

| 证据 | 说明 | 状态 |
| --- | --- | --- |
| 成就 | `achievementProbe` 读取已解锁成就 ID;后期成就解锁时前置阶段视为完成 | 自动(见 T3 WPF POC) |
| 阶段武器物品 | 当前持有武器只表示物品位置,不替代成就进度;输出 `itemIds` | 自动 |
| 素材 | 各阶段 `materials` 需求来自攻略/游戏数据,`materialScan` 决定缺口是否确定 | 自动(需目录数据) |
| 任务/区域状态 | 优雷卡区域剧情、博兹雅战线记录等**不能从物品栏可靠证明**,不伪装成背包素材 | 不可自动,标记未知 |
| 通货 | 商城通货、晶簇等需要确认可否从背包读取 | 待实机确认 |

### 待实机确认项

1. Zodiac 中间阶段(`魂灵/新星/镇魂/黄道武器/本我`)成就描述为「获得任意一把」,不指定具体物品;阶段武器 ID 需按 `无锋剑柯塔纳·魂灵`(7834)等后缀命名规则在 Item.csv 中补全(T4/T8 处理)。
2. Anima 任务成就 1394(元灵武器研究者)是否可作为全职业基准锚点,待确认。
3. Anima 素材需求已核对并填入 `sources/anima.json`(2026-08-03):需求量来自灰机wiki 元灵武器页,全部物品 ID 与阶段成就锚定装等(i210/230/240/260/270/275)经 `Item.csv` @1c60a8bd 逐项验证;水晶砂/硬灵性岩用量 36-60,按上限 60 计;材料需求全职业共享,已铺满 13 职业 78 阶段。其余系列(Zodiac/Eureka/Resistance/Manderville/Phantom)素材需求尚未核对,不填入伪造 ID。
4. Resistance/Bozja 的「任务记忆」类条件(如回忆阶段)需确认成就能否覆盖,否则按不可自动检测处理。
