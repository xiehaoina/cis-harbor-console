# CIS Harbor Console 领域实体模型与全量 Workflow 蓝图

> **定位**：本文档将 CIS Harbor 上位架构宪法（`../docs/DESIGN.md` 中的五大正交原语）下沉到 Console 控制台的 **5 层 18 实体模型**，并按统一方法论（**触发场景 → 涉及实体 → 平台操作路径 → 原始断点反思 → 落地优化方案**）梳理 **12 条端到端 Workflow**。

---

## 一、5 层正交领域实体模型（18 个核心实体）

基于上游五大原语（`Template & Task → Asset Lock → EnvironmentPlan → EnvironmentInstance → EnvironmentCheckpoint`），Console 将前后台全部对象收敛为 **5 个正交分层、18 个一等公民实体**：

```mermaid
erDiagram
    PROJECT ||--|| QUOTA_POLICY : "binds"
    PROJECT ||--o{ PRINCIPAL_ROLE : "grants"
    PROJECT ||--o{ EVALUATED_MODEL : "registers"
    PROJECT ||--o{ JOB : "owns"
    BUSINESS_DOMAIN ||--o{ TASK : "classifies"
    DATASET ||--o{ TASK : "bundles"
    TASK ||--o{ VARIANT : "defines"
    TASK ||--o{ ASSET_LOCK : "freezes"
    VARIANT }o--o{ ENVIRONMENT_ASSET : "depends_on"
    ENVIRONMENT_ASSET }o--o{ PINNED_NPC_MODEL : "pins"
    ENVIRONMENT_ASSET }o--o{ RESOURCE_PROVIDER : "runs_on"
    JOB ||--o{ RUN_TRIAL : "contains"
    EXECUTION_PLAN ||--o{ JOB : "exports"
    AGENT_HARNESS ||--o{ JOB : "executes"
    EVALUATED_MODEL ||--o{ JOB : "evaluated_in"
    TASK ||--o{ RUN_TRIAL : "instantiates"
    RUN_TRIAL ||--o| TRAJECTORY_ATIF : "records"
    RUN_TRIAL ||--o| EVIDENCE_BUNDLE : "seals"
    RUN_TRIAL ||--o{ CHECKPOINT : "branches"
    RESOURCE_PROVIDER ||--o{ POOL_SLOT_LEASE : "allocates"
    POOL_SLOT_LEASE ||--o{ RUN_TRIAL : "backs"
    CONTROL_PLANE_AUDIT ||--o{ RUN_TRIAL : "reconciles"
```

### 实体分层、归属与不变量矩阵

| 层级 | 实体（英文标识） | 中文定义 | 作用域 / 归属 | 核心不变量 | 主要承载页面 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **L1 组织与治理** | `Project` | 团队协作空间（映射后端 `tenant`） | 平台创建 | 不与 `template.yaml` 中 `workspaces:` 冲突；跨项目资源隔离 | 顶栏切换 / `#/admin/tenants` |
| **L1 组织与治理** | `PrincipalRole` | OIDC 主体与角色（`viewer`~`admin`） | 平台 IAM | `owner` 仅由服务端令牌投影，绝不信任前端自报 | 顶栏 / `#/admin/security` |
| **L1 组织与治理** | `QuotaPolicy` | 并发/云桌面配额、白名单与日/月预算 | Project 级 | 超预算强制红牌提示限流，自动绑定空闲回收阈值 | `#/admin/tenants` / `#/hub/planner` |
| **L2 内容资产** | `BusinessDomain` | 业务域（7 大 CIS 域 + `通用 / 开源`） | 全局只读字典 | 差旅 / People / 审批 / 财务 / 采购 / 职场服务 / 合同·法务 / 通用·开源 | `#/hub` / `#/hub/tasks` / `#/hub/benchmarks` |
| **L2 内容资产** | `Task` | 评测任务定义（含 `visibility`/`rubric`/`canary`） | 全局共享 / Project 草稿 | 隐藏内部 `L0–L5`；`blind-eval` 严密遮蔽题面与轨迹 | `#/hub/tasks` / `#/hub/authoring` |
| **L2 内容资产** | `Variant` | 实验档位（支持单层 `extends`） | Task 内 | 子变体绝不能削弱父变体的 `preflight.mustDeny` 边界 | Task 详情 / `#/hub/authoring` |
| **L2 内容资产** | `Dataset` | 版本化任务包（取代 `Suite`） | 全局版本化 | 锁定 SHA-256 Digest，支持 `harbor datasets pull` | `#/hub/datasets` |
| **L3 环境与对象** | `EnvironmentAsset` | 依赖环境资产（仿真 / 影子 / 企业） | 全局注册 | 统一只读抽屉查看详情，普通角色点击零 `403` | `#/admin/assets` / 只读抽屉 |
| **L3 环境与对象** | `AssetLock` | 递归冻结的依赖摘要快照 | Task / Job 级 | 复测绝不解析浮动版本；严禁写入临时凭据或实例地址 | Task 详情 `文件树` |
| **L3 环境与对象** | `AgentHarness` | Agent 执行框架能力声明 | 全局目录 | 声明支持 OS/桌面/观测渠道，供 `BatchPlanner` 静态预检 | `#/admin/assets` / `#/hub/planner` |
| **L3 环境与对象** | `EvaluatedModel` / `PinnedNpcModel` | 被测模型（Secret 引用）vs 锁定 NPC 模型 | Project / Asset | 严格物理拆分：被测模型可自由切换，NPC 模型强锁版本与 Prompt 摘要 | `#/admin/assets` |
| **L4 计划与证据** | `EvalCart / ExecutionPlan` | 待测任务篮与 `BatchPlanner` 预检方案 | 会话 / Project | 静态预检零外部写入；不兼容组合自动跳过不计 0 分 | `#/hub/tasks` 悬浮篮 / `#/hub/planner` |
| **L4 计划与证据** | `Job` | 评测/训练批次（A/B 对比一等容器） | Project 级 | 聚合多任务 `outcomes`，作为运行记录页默认主视角 | `#/hub/runs`（默认 Jobs） |
| **L4 计划与证据** | `Run / Trial` | 单次执行实例与状态机 | Project 级 | 单调 `FencingToken` 防脑裂；四类终态物理分账 | `#/hub/runs/:runKey` |
| **L4 计划与证据** | `Trajectory / EvidenceBundle / Checkpoint` | ATIF 轨迹、不可变证据包、业务检查点 | Run 级 | 证据封存先于资源回收且独立回读；父检查点只读 | Run 详情各 Tab |
| **L5 算力与控制面** | `ResourceProvider` | 6 大标准载体（K8s/沙箱/VM/影子/账号/存储） | 平台全局 | 容量过期或为 0 立即 Fail-Fast，不占 Worker 排队 | `#/admin/providers` |
| **L5 算力与控制面** | `PoolSlot & Lease` | 热池槽位、租约与单调 `Generation` | 平台全局 | 复位任一步异常即 Quarantine，绝不回池 | `#/admin/pools` / `#/admin/leases` |
| **L5 算力与控制面** | `ControlPlaneAudit` | `unknown` 对账、6 重防误删审计、证书与告警 | 平台全局 | 只读观测 + 受控 CLI/工单模板，严禁浏览器直写 | `#/admin/overview` / `#/admin/control-plane` |

---

## 二、实体优化关键抽象裁决

1. **把 `Job` 提升为一等公民默认视图**：用户发起评测与对比 regressions 的基本单元是 `Job` 批次而非零散 `Run Key`。`#/hub/runs` 默认呈现 Job 批次与 A/B 回归 Diff，再按需下钻到单次 Run。
2. **把 `EnvironmentAsset` 抽离为跨模式只读抽屉**：过去 Hub `任务详情` 点击依赖资产直接跳转 `#/admin/assets`，造成上下文丢失和普通角色撞 `403`；抽象出统一只读 `openEnvironmentAssetDrawer` 后，`viewer/researcher` 亦可安全查看资产分类、复用上限、关联任务与健康度。
3. **把 `EvalCart`（待测任务篮）显式连接 `Task` 与 `ExecutionPlan`**：`tasks` 选择与 `planner` 预检共用同一状态实体 `state.ui.planner.tasks`，形成无断点流水线。
4. **严格拆分 `EvaluatedModel` 与 `PinnedNpcModel`**：杜绝把被测模型 API Key 混入环境模板，也避免 NPC 模型漂移污染历史榜单可比性。
5. **把 `OutcomeBucket` 显性化为人类可读的归因元数据**：在列表、榜单与轨迹里明确区分 `有效通过`、`模型未达标 (0 分)`、`不兼容跳过`、`容量不足`、`证据篡改阻断`、`待核查 (unknown)`。
6. **Admin 增加统一聚合实体视图 `AdminOverview`（值班总览）**：将分散在告警、异常 Provider、超预算 Project、`unknown` 对账 4 处的 P0/P1 待办聚合成一屏处置清单。

---

## 三、全量 12 条端到端 Workflow 梳理与反思优化

按统一方法论梳理：**触发场景 → 涉及实体 → 平台操作路径 → 原始断点反思 → 落地优化方案**。

### WF-1：新手接入与环境体检（Onboarding & CLI）
- **触发场景**：新加入算法/出题/运维同学第一次配置本地工作区。
- **涉及实体**：`Project`、`PrincipalRole`、`ResourceProvider`。
- **操作路径**：顶栏选 `Env` + `Project` → `#/hub/docs` 按角色看 5 分钟 Quickstart → 切「参数化 CLI 工作台」复制带上下文命令。
- **原始断点反思**：旧版侧栏把文档塞在业务工具里，名称含糊且顶栏有割裂 emoji。
- **落地优化**：侧栏独立「帮助与命令行」分组、统一线性 SVG 图标、标题改为「使用指南 & CLI」。

### WF-2：挑题入篮 → 跑前预检 → 导出执行（Eval Cart → Plan → Launch）
- **触发场景**：算法同学按业务域选一组题，在烧算力前验证 Agent 兼容性并导出配置。
- **涉及实体**：`BusinessDomain`、`Task`、`EvalCart`、`AgentHarness`、`QuotaPolicy`、`ExecutionPlan`。
- **操作路径**：`#/hub` 选业务域 → `#/hub/tasks` 点击 `+ 加入预检` 收集多个任务 → 底部悬浮栏点「前往跑前预检与导出 →」→ `#/hub/planner` 看兼容矩阵与项目预算水位 → 复制 `job.yaml` / CLI。
- **原始断点反思**：旧版 `tasks` 不能批量勾选、单题详情会覆盖已有选题、`planner` 写死仅显示前 8 题（漏掉 `差旅` 等 3 题），且看不到当前 Project 是否超预算。
- **落地优化**：新增全局悬浮 `EvalCart` 篮子；`planner` 展示全部 11 题并支持按业务域筛选；接入当前 `Project` 配额/预算预警条（如切到 `cis-legal-compliance` 直接红牌警示）。

### WF-3：出题 → 安全体检 → 完整脚手架 → 质检发布
- **触发场景**：任务作者创建新业务题并推动达到可评测标准。
- **涉及实体**：`Task`、`Variant`、`EnvironmentAsset`、`AssetLock`、`Rubric`。
- **操作路径**：`#/hub/authoring` 表单/YAML 编写 → 实时 Lint 0 Error → 切到「完整题包脚手架 & 准入清单」查看目录树、`instruction.md` 预览与 `harbor task init` → 任务详情 `质检 Rubric` 复制 Oracle/No-op verify CLI。
- **原始断点反思**：旧版只产出孤立的 `cis.yaml`，新手不知道完整目录结构及距离 `Verified` 还差哪些项。
- **落地优化**：右栏新增 `完整题包脚手架 & 准入清单` Tab，补齐目录树、`instruction.md` 预览、`harbor task init` 与 4 项准入核对清单。

### WF-4：批次验收 → A/B 回归对比 → 关键步轨迹排障 → 证据核验
- **触发场景**：新模型/Prompt 上线后，对比两个批次的变化并快速定位退化原因。
- **涉及实体**：`Job`、`Run / Trial`、`Trajectory (ATIF)`、`EvidenceBundle`、`OutcomeBucket`。
- **操作路径**：`#/hub/runs` 默认进入 **Job 批次 & A/B 回归对比** → 筛选 `仅看退化` → 点 **`关键步对比`** 弹窗并排看 Baseline A 与 Candidate B 的首个分歧步骤 → 一键下钻完整 ATIF 轨迹与 Evidence Inspector。
- **原始断点反思**：旧版默认进入零散的单次 Run 列表，A/B 对比藏在二级开关里，且看到退化后无法快速对比 A vs B 到底哪一步走岔了。
- **落地优化**：默认切换为 `jobs` 视角；新增 A/B `关键步对比` 弹窗；单次 Run 表新增可读的「终态归因」列。

### WF-5：榜单分域洞察 → 失败轨迹下钻 → 冲刺全局主榜
- **触发场景**：业务方想看某模型在 7 大 CIS 业务域各得几分，算法想把项目内好 Checkpoint 推上全局主榜。
- **涉及实体**：`BusinessDomain`、`BenchmarkRow`、`Job`、`Run / Trial`、`EvaluatedModel`。
- **操作路径**：`#/hub/benchmarks` 查看主榜与 **7 大 CIS 业务域分项得分热力表** → 点击行末「下钻」展开关联 Job 与典型失败 Run，一键跳 ATIF 轨迹 → 切「项目内实验榜」校验 4 条硬准入并生成上榜申请单。
- **原始断点反思**：旧版榜单只有单一总分，既看不出短板业务域，也无法下钻到失败轨迹；切换顶栏 `Project` 时项目实验榜无上下文反馈。
- **落地优化**：新增 7 大业务域分项热力矩阵、行级下钻面板，以及实验榜对当前 `Project` 上下文与预算状态的联动展示。

### WF-6：仿真 ↔ 影子保真度校准与偏差闭环
- **触发场景**：环境/算法研发验证仿真服务规则是否与真实企业影子一致。
- **涉及实体**：`EnvironmentAsset`（`simulation` vs `shadow`）、`Run / Trial`、`CalibrationCase`。
- **操作路径**：`#/hub/calibration` 从下拉框选择待校准任务/Run 配对 → Gate 1 校验两侧 Preflight 权限一致 → 开启噪音过滤定位首个行为偏差步骤 → 点 **`生成仿真修复工单`** 复制缺陷单或分享 `?embed=1`。
- **原始断点反思**：旧版写死单组对比、无配对切换、定位出偏差后没有后续收尾动作。
- **落地优化**：改为多组可切换 `calibrationCases`（新增 `l2-helpdesk-desktop` 对比），并补充「生成仿真修复工单」与「复制嵌入代码」。

### WF-7：盲测集（`blind-eval`）防泄露发布与脱敏评测
- **触发场景**：业务团队发布防过拟合考题集，只允许模型跑测并看脱敏汇总分。
- **涉及实体**：`Task`（`visibility=blind-eval`）、`Run / Trial`、`Trajectory`、`EvidenceBundle`。
- **操作路径**：`#/hub/tasks` 筛选 `blind-eval` → 详情页自动隐藏 `instruction.md` / `cis.yaml` / `verify.py` → 仍可加入 `EvalCart` 跑测 → Run 详情严格遮蔽原始轨迹与日志。
- **原始断点反思**：需在全部下钻路径中保持一致的防泄露口径，不能出现绕过遮蔽。
- **落地优化**：在任务详情、文件树、ATIF 轨迹与单次 Run 列表归因标签中统一落实 `🔒 blind-eval` 保护。

### WF-8：Canary 定时巡检 → Flaky 任务告警 → 隔离/修复闭环
- **触发场景**：定时 Oracle / No-op 巡检发现某题不稳定（如 `l2-helpdesk-desktop` Oracle 85%）。
- **涉及实体**：`Task`（`canary`）、`Rubric`、`EnvironmentAsset`。
- **操作路径**：Tasks 列表看到 `Oracle 85% ⚠ Flaky` 徽章 → 打开任务详情切 `质检 Rubric & Verifier` 查看 `WARN` 项 → 点击依赖资产抽屉检查桌面 VM/客户端状态 → 复制 verify CLI 复现。
- **原始断点反思**：普通角色点击依赖资产会跳去 Admin 撞 `403`。
- **落地优化**：改为只读 `openEnvironmentAssetDrawer` 抽屉就地诊断，零 `403` 阻断。

### WF-9：RL 训练检查点分叉（`Checkpoint Fork`）与有效采样提效
- **触发场景**：RL 训练希望从 `precheck-passed` 稳定边界分叉多个分支采样，降低冷启动浪费。
- **涉及实体**：`Checkpoint`、`PoolSlot & Lease`、`EnvironmentAsset`（`checkpointExact`）、`ExecutionPlan`。
- **操作路径**：`#/hub/planner` 选择 `forkMode=exact` 触发静态能力校验（对不支持组件红牌阻断）→ 运行后在 `#/hub/runs/chg-rl-042` 浏览检查点分叉谱系树 → 在 `#/admin/analytics` 核对有效采样耗时。
- **原始断点反思**：需防止在 `fresh/no-exact` 资产上静默降级。
- **落地优化**：`BatchPlanner` 硬门禁阻断 + 检查点谱系可视化 + 资产抽屉明确标示 `exact ✓ / replay-only`。

### WF-10：平台值班总览 → 异常资源 / 超预算 / 告警只读处置
- **触发场景**：运维每天打开 Admin 第一眼想知道“现在最急要处理什么”。
- **涉及实体**：`ControlPlaneAudit`、`ResourceProvider`、`QuotaPolicy`、`Run / Trial`。
- **操作路径**：点击 `Admin 管理后台` 默认落地 **`#/admin/overview`（值班总览）** → 一屏看 4 大严重度 KPI 与按 P0/P1 排序的待处理表 → 点 **`查看处置 CLI`** 复制受控终端命令或 **`前往详情 →`**。
- **原始断点反思**：旧版直接落到 `providers`，运维要分别点开 4 个菜单才能拼出当天急事全貌。
- **落地优化**：新增 `#/admin/overview` 值班总览作为 Admin 默认首页，并接入全局 5 层实体健康快照。

### WF-11：`unknown` 未决运行只读对账与六重防误删审计
- **触发场景**：网络闪断或主备切换导致创建请求结果未知（如 `ord-2026-09`）。
- **涉及实体**：`Run / Trial`（`unknown`）、`PoolSlot & Lease`、`ControlPlaneAudit`。
- **操作路径**：顶部告警横幅 / Hub 运行页警示条 / Admin 值班总览均可一键直达 → 严禁“重新派发创建”按钮 → 复制只读对账 CLI 核查真实状态并校验 6 重防误删审计（如 `#1044 blocked_ownership`）。
- **原始断点反思**：`unknown` 提示过去只写技术词，业务用户容易误以为可以点重跑。
- **落地优化**：Hub 运行记录页新增大白话黄色提示条明确告诫“切勿直接重跑”，提供只读核查入口。

### WF-12：上游 RL / AgentOps 平台嵌入式联动（`?embed=1` Deep Link）
- **触发场景**：上游训练平台或飞书告警卡片需要直接内嵌证据核验或校准对比视图。
- **涉及实体**：`EvidenceBundle`、`Trajectory (ATIF)`、`CalibrationCase`。
- **操作路径**：在 Run 详情或校准页点击 **`复制嵌入代码`** → 一键复制纯净只读 URL（`?embed=1`）或 `<iframe>` 片段 → 目标平台内嵌渲染时自动隐藏顶栏/侧栏并保留「在完整 Console 打开 →」。
- **原始断点反思**：旧版只能点「预览嵌入模式」，上游研发无法一键拿到链接或 `iframe` 代码。
- **落地优化**：新增 `openEmbedShareModal`，同时提供 Deep Link URL 与 `<iframe>` 嵌入代码一键复制。
