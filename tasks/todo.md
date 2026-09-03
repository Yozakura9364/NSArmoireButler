# 成长型武器进度任务清单

## 阶段 0：范围与可行性

- [x] T1 审计全部成长武器系列、阶段和证据来源
- [ ] T2 冻结 snapshot/catalog 契约并建立跨端 fixtures
- [ ] T3 验证 WPF 外部成就读取 POC
- [ ] Checkpoint A：用户确认范围、全毕业口径和 WPF 路线

## 阶段 1：单条武器线闭环

- [x] T4 建立目录生成器、checker 和 Anima 单职业样例(2026-08-03 补齐骑士全阶段材料,ID 经 Item.csv 验证)
- [ ] T5 Web 加载、分析并展示样例进度(面板已建,待 Playwright 桌面/移动端验证)
- [ ] T6 dalamud 端 完成样例采集、分析、UI 和导出
- [ ] T7 WPF Helper 完成样例采集、API 和 WebView 展示(2026-08-03 探针已改 catalog 驱动、/snapshot 输出 materials、hash 覆盖素材/成就;待实机验证)
- [ ] Checkpoint B：三端对同一角色/fixture 结论一致

## 阶段 2：补全目录

- [x] T8 Zodiac 全职业目录(2026-08-03 完成 10 职业 60 阶段;物品 ID 后缀派生,中间阶段共享成就不挂逐线;仅魂晶材料,其余待回填)
- [x] T9 Anima 全职业目录(2026-08-03 完成 13 职业 78 阶段,成就 ID 连续自洽,材料全职业共享;实机样本验证待 Checkpoint B)
- [x] T10 Eureka 全职业目录(2026-08-03 完成 15 职业 60 阶段;区域水晶材料累计口径;图鉴/区域进度标未知)
- [x] T11 Resistance/Bozja 全职业目录(2026-08-03 完成 17 职业 68 阶段;记忆晶块等材料全核实)
- [x] T12 Manderville 与当前版本系列目录(2026-08-03 完成 Manderville 19 职业 + Phantom 21 职业;Phantom 材料经 SpecialShop 核实:四阶段月亮矿石×3,半魂晶/消幻晶为一次性)

## 阶段 3：正式体验

- [ ] T13 目标选择和共享素材分配算法
- [ ] T14 Web 正式 UI、筛选、完整性引导和响应式验证
- [ ] T15 dalamud 端 雇员素材缓存、正式 UI 和导出回读
- [ ] T16 WPF 成就/素材探针、角色隔离和故障降级

## 阶段 4：发布

- [ ] T17 跨端契约与真实样本一致性回归
- [ ] T18 NSArmoireButler/dalamud 端 打包、文档和分阶段发布

## 每阶段固定检查

- [ ] 更新 Agent session 日志并声明目标文件
- [ ] 不修改 V2 业务代码，除非只更新下载说明或版本
- [ ] TypeScript 测试、类型检查和生产构建通过
- [ ] 对应 C# 项目构建通过
- [ ] partial/unavailable 不显示确定素材缺口
- [ ] `git diff --check` 和 scoped diff 审计通过
- [ ] 用户确认 checkpoint 后再进入下一阶段
