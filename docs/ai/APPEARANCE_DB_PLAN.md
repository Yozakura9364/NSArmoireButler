# 统一外观数据库（AppearanceDB）共建计划

> 状态：草案 v0.1（2026-08-06）
> 范围：NSArmoire + 人偶兵装使用说明书（ff14android 灰机站点）+ V2 项目 三方共用的外观数据库
> 目标：一次抓取、三方消费；自动抓取 + 手动校正共存，校正永不丢失

## 一、背景与动机

三个项目各自维护数据，重复劳动且口径不一：
- **NSArmoire**（衣柜管家）：已有 `armoire-catalog.json`（30,429 物品，含槽位/模型/五语言/收藏柜/套装），但缺 dyeCount/patch/source/rarity/level 等元数据
- **人偶兵装使用说明书**（灰机 wiki）：需要标准套装页字段（名称/多语言/来源/版本/部件/染色/图标/专题），目前 Item.csv 等数据尚未导入
- **V2 项目**：fashion-check / glamour / plate 等页面消费外观数据切片

三者数据源高度重合（Item.csv / Cabinet.csv / MirageStoreSetItem.csv / 来源图谱），决定共建统一外观数据库。

## 二、核心设计原则

### 2.1 三层数据 + 覆盖优先级

```
L0 手动校正层（manual_overrides 表）  ← 最高优先级，自动抓取永不覆盖
L1 自动抓取层（items/sets/... 主表）  ← 脚本重跑覆盖自己，不碰 L0
L2 原始快照层（CSV/上游数据存档）     ← 追溯来源
```

### 2.2 读取合并规则

任何查询/导出时：`最终值 = overrides(手动值) 覆盖 L1 自动值`。
- 手动校正写入 `manual_overrides` 表（item_id + 字段 + 值 + 时间 + 原因）
- 自动抓取重跑只写 L1 主表，**绝不写入/删除 overrides**
- 数据源更新与手动值冲突时：**标记"待确认"**，不自动覆盖，由用户决定

### 2.3 扩展空间

- 新增字段：主表加列 + overrides 同步支持该字段
- 新增校正类型：overrides 表加 type 维度（词条/翻译/来源/版本/染色...）
- 新增消费端：导出器按需生成 JSON/wikitext 切片，不影响核心库

## 三、数据分层（按可靠性）

| 层 | 数据源 | 内容 | 状态 |
|---|---|---|---|
| L1a | Item.csv（ffxiv-datamining-mixed）| 物品基础：槽位/模型/染色/等级/稀有度/图标/五语言 | NSArmoire 已抓大部分，缺 dyeCount/level/rarity |
| L1b | Cabinet.csv / MirageStoreSetItem.csv | 收藏柜白名单 / 投影台套装 | NSArmoire 已导入 |
| L2 | xivapi datamining-patches | 版本（patch）归属 | P2 预研确认可用 |
| L3 | Recipe / SpecialShop / GcScripShopItem | 制作/兑换来源（确定性） | P2.1 未动工 |
| L3b | Tracky（审计后）/ 自建事实表 | 副本/掉落/未知来源 | P2.2-2.3 未动工 |
| L0 | 手动校正 | 用户词条/来源修正 | 待建 |

## 四、核心 Schema 草案

```text
items            (item_id PK, name, localized_names, icon_id, slot_category, ui_category,
                  main_model, sub_model, dye_count, level, rarity, is_glamourous, patch)
sets             (set_id PK, container_item_id, set_name, items JSON)
cabinet          (item_id PK, category, category_name)
sources          (item_id, source_type, source_content_id, source_name, evidence_url,
                  evidence_kind, game_patch, confidence, license_basis)
patches          (item_id, patch, added_at)
manual_overrides (item_id, field, value, override_type, reason, created_at, updated_at)
```

五语言：`localized_names` 存 JSON（zh-CN/zh-TW/en/ja/ko），页面 canonical 名 + 别名/重定向另表维护。

## 五、三端消费方式

| 消费端 | 方式 |
|---|---|
| NSArmoire | catalog 生成逻辑改为读库导出（保留现有 JSON 契约） |
| 人偶兵装 wiki | 导出 wikitext/Lua（稳定 ID → 页面模板），五语言字段 |
| V2 | 导出 JSON 切片（fashion-check/glamour/plate 需要子集） |

## 六、实施步骤（排期草案）

1. **P0 设计定稿**：本文档 + schema.sql 确认（需用户确认）
2. **P1 数据管道**：L1a 补全（dyeCount/level/rarity 进 catalog 构建脚本）+ L1b 对齐
3. **P2 overrides 机制**：manual_overrides 表 + 合并读取逻辑 + 冲突标记
4. **P3 来源图谱**：按 P2 预研分层（Recipe/SpecialShop → Tracky 审计 → 自建）
5. **P4 消费端接入**：NSArmoire catalog 切库 → 人偶兵装导出器 → V2 切片
6. **P5 校正工具**：DB Browser 维护流程 + 冲突确认 UI

## 七、关键决策点（待用户确认）

1. **仓库位置**：独立仓库 `NightingaleAppearanceDB`？还是放 NSArmoireButler 内？
2. **L1 数据源许可证**：ffxiv-datamining-mixed 未声明 LICENSE——构建时本地源 or 分发时确认（沿用 P2 结论：未确认不随包分发）
3. **优先顺序**：先补 L1a 元数据，还是先建 overrides 机制？
4. **人偶兵装侧**：DATABASE_MODEL.md（v0.3 草案）与本库 schema 的合并方式

## 八、风险

- 数据源许可证不明确（datamining-mixed）：构建时本地处理，不随包分发
- 多项目联动改动面大：按层逐步推进，每层独立验证
- 手动校正与自动抓取冲突：overrides 机制兜底，冲突标记而非覆盖
