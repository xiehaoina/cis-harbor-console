# CIS Harbor Console 产品需求与页面原型设计（CONSOLE_PRD）

> **状态**：待评审确认（确认后再进入 React + TypeScript + Vite 与 BFF 编码阶段）
> **对齐基线**：`../docs/PRODUCT.md` · `../docs/DESIGN.md` · `../docs/SECURITY.md` · `../docs/SPEC_LADDER.md` · `../docs/YAML_SPEC.md` · [DOMAIN_AND_WORKFLOWS.md](DOMAIN_AND_WORKFLOWS.md)

---

## 1. 产品定位与核心原则

**CIS Harbor Console** 是面向复杂企业级 Agent 评测与 RL 训练环境基础设施的统一 Web 门户，由两大模式组成：

1. **Hub 展现门户（CIS Harbor Hub）**：参考 Harbor Hub 的任务/基准注册中心体验，统一面向 **`开源基准`** 与 **`自研基准`**，按 **CIS 业务域（`差旅 / People / 审批 / 财务 / 采购 / 职场服务 / 合同 / 法务` + `通用 / 开源`）**、**环境资产分类（`仿真环境` / `影子环境` / `企业环境`）** 与 **用户自定义标签** 组织检索（**不向用户暴露平台内部 `L0–L5` 能力等级术语，且移除冗余 `Suite` 概念，统一为 `Datasets`**），并内置 **可视化 `cis.yaml` 编辑 + 实时 Lint 向导**、端云拓扑预览、四类终态分账榜单与语义校准。
2. **Admin 管理后台（CIS Harbor Admin Console · 严格只读治理）**：统一只读观测异构计算载体、池化槽位与单调代次、**多租户配额与云资源费用预算**、环境资产与锁定摘要、双模式 IAM 与账号池、P1 控制面健康与六重防误删审计；**所有变更操作均通过受控 CLI / 审批工单执行，后台仅生成命令模板与检查清单**。

### 1.1 五项产品刚性约束（继承自上位宪法）

| 约束 | 在 Console 中的具体体现 |
| :--- | :--- |
| **奖励信号零污染** | 榜单、统计图与 Run 详情强制将 `Incompatible Skipped`、`Insufficient Capacity`、`Env Fault / Missing Evidence` 与 `Valid Business Score` 四类终态物理分账，绝不把缺证/超时/缺额折算为 0 分。 |
| **零静默降级** | 预检、分叉与校准页在能力不满足（如对 `checkpoint=false` 桌面/影子模板请求 `exact` 分叉，或两侧 `preflight` 不一致）时显式红牌阻断并给出 `reason_code`。 |
| **绝不盲目重放写** | `unknown` 未决运行对账台**严禁提供“重新派发创建”按钮**，仅提供只读状态核查与确认无残留后的受控收尾。 |
| **零凭据与敏感泄露** | 前端与 BFF 响应绝不出现明文密码、AK/SK、DB DSN、TOS 预签名 URL、原始 JWT 或未授权的 `owner` 枚举信息。 |
| **云中立与独立可用** | 默认覆盖标准 Docker / K8s / 火山云桌面 / 沙箱 / 外部影子网关；企业私有 Provider 仅通过插件注册扩展，脱离内部 TCE 可 100% 独立使用。 |

### 1.2 明确不做（Non-Goals）

- 不替代上层训练/评测调度器做排队、抢占与全局并发策略。
- 不绕过 P1 Control Plane `8443` 鉴权、模板摘要、镜像 `@sha256` 或六重归属防误删门禁。
- 不在浏览器端提供任意 Python `import_path` 执行入口、SSH/Shell 直连宿主机或直接操作生产 Kubernetes `DELETE`。
- **2026-12-30 评审已拍板决策**：
  1. **不向用户暴露 `L0–L5` 能力等级**：能力等级属于平台内部工程定义，Hub 门户统一使用用户可理解的 **来源类型（`开源基准` / `自研基准`）**、**业务域（`差旅` / `People` / `审批` / `财务` / `采购` / `职场服务` / `合同 / 法务` + `通用 / 开源`）**、**环境资产分类（`仿真环境` / `影子环境` / `企业环境`）**、**依赖环境资产** 和 **标签（允许用户自定义增删）**；并**移除 `Suite` 概念**（统一收敛为 `Datasets`）。
  2. **Task 创作**：在 Console Hub 内置 **可视化 `cis.yaml` 编辑 + 实时 Lint 向导**（同步支持手写 YAML 与反例实时拦截）。
  3. **Admin 只读边界**：管理后台一律 **只读观测 + CLI/工单模板生成**，禁止从浏览器直接执行控制面/资源池/账号池写变更。
  4. **补充多租户与费用治理**：Admin 新增 **`Project 配额 & 费用治理`** 模块（并发配额、云桌面配额、允许 Provider 白名单、空闲自动回收阈值与日/月预算水位）。
  5. **三层协作模型（`Hub / Project / Platform Admin`）**：使用 **`Project`**（映射后端 `tenant`）承载团队私有草稿/实验/预算，避免与 `template.yaml` 中的 `workspaces:` 冲突；**Admin** 专指平台全局底座只读治理。
  6. **双层榜单 + 4 条硬准入**：**项目内实验榜**（自由记录 RL 中间 checkpoint/消融）与 **全局主榜（Cross-Project）**（必须满足：冻结版本 Lock + 标准 `variant` + `verified` 证据 + 四类终态分账）。
  7. **4 象限对象归属（资源 / 环境资产 / Agent / 模型）**：严格区分 **被测模型（Project 级元数据 + Secret 引用）** 与 **环境内 NPC 模型（Environment Asset 级强锁定版本与 Prompt 摘要）**。
  8. **6 大标准资源类精细配置**：容器与 K8s、轻量沙箱池（热池水位/最大代数）、云桌面 VM（分辨率 DPI/预装应用/EIP/回收成本）、仿真与影子网关（`readOnlyGuard`/`ignoreFields`）、身份与账号池、对象存储与归档（8 MiB/防覆盖/保留期）。
  9. **内置交互式使用手册 & 参数化 CLI 工作台（`#/hub/docs`）**：含按角色 5 分钟 Quickstart、自动注入当前 Env/Project 的 CLI（严守私钥不离机）、错误码自助排障与 SDK 示例。
  10. **延伸能力已确认（防泄露 + 健康巡检 + 嵌入联动）**：支持 **`public / internal-train / blind-eval`** 可见性（盲测隐藏 `instruction`/源码/原始事件）、**Oracle / No-op Canary 健康徽章**、以及 **`?embed=1` 只读嵌入 Deep Link** 对接上游 RL / AgentOps 平台。
  11. **对齐 Harbor Hub 核心体验补齐（P0 三项 + 榜单/对比）**：
      - **ATIF 轨迹回放器（`?tab=trajectory`）**：逐步回放 Thought / Tool Call / Shell / Observation / 桌面关键帧截图 / Verifier 日志、Token 与估算成本（`blind-eval` 严格遮蔽）。
      - **Task 完整文件树、版本历史 Diff 与 `harbor datasets pull`**：含上游开源同步状态与 `author+` 受保护目录（`tests/`、`solution/`）。
      - **Task 自动化质检 Rubric 与生命周期**：`Draft → In Review → Verified → Deprecated` 状态流与 8 项 Rubric 报告。
      - **榜单 `Agent Harness × Base Model` + `Pass@1 (±95% CI)` / `Pass@4` + 帕累托效率散点图**（Token/耗时双轴切换）。
      - **Job 批次视角与双 Job A/B 回归对比（`Improved / Regressed / Unchanged`）**：一键下钻到 `ATIF` 轨迹。

### 1.3 用户角色与 RBAC 矩阵

| 角色 | 说明 | Hub 门户 | Planner / 提交 Run | Provider 与资源池 | 资产与目录发布 | IAM 与证书中心 | 控制面与清理审计 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `viewer` | 只读访客/评审 | 浏览公开 | 仅 Dry-Run | 无 | 无 | 无 | 无 |
| `author` | 任务作者 | 浏览 + 自有草稿 | Dry-Run + 本人提交 | 只读容量摘要 | 模板/Lock 校验 | 查看脱敏目录 | 无 |
| `researcher` | 算法/评测工程师 | 完整浏览 + 榜单 + 校准 | Dry-Run + 提交/取消本人 Run | 只读容量摘要 | 只读目录/模板 | 查看本人视野日志 | 无 |
| `operator` | 平台运维 | 完整浏览 | 完整只读 + 取消 | 完整查看 + 隔离/排空/恢复 | 复验摘要与门禁 | 账号池撤权/冷却、查看证书 | 模式切换、`unknown` 对账、审计与告警 |
| `admin` | 平台管理员 | 完整权限 | 完整权限 | 完整权限 | 发布 `CapabilityCatalog` 新版 | 管理 OIDC/RBAC 策略审批流 | 完整权限 |

---

## 2. 全局信息架构（IA）与导航

顶部栏提供全局 **Hub 门户 ⇄ Admin 管理** 双模式切换器（无权限用户隐藏或置灰 Admin 入口）、环境选择器（如 `local-workspace` / `vke-staging` / `prod`）、全局搜索（`⌘K` 搜索 Task / Template / Run Key / Digest）、主题切换（浅色/深色）与当前登录用户身份徽章（OIDC 主体名，脱敏显示 `owner` 命名空间）。

```mermaid
flowchart TD
    ROOT["CIS Harbor Console"] --> HUB["Hub 展现门户"]
    ROOT --> ADMIN["Admin 管理后台"]

    HUB --> H1["概览导览（按 CIS 业务域探索）"]
    HUB --> H2["任务库 & 数据集"]
    H2 --> H2D["Task 详情（5 Tabs + 自定义标签）"]
    HUB --> H3["评测榜单（全局主榜 · 项目实验榜）"]
    HUB --> H7["新建 / 校验任务（cis.yaml 向导）"]
    HUB --> H4["运行记录与回放（轨迹 · 证据 · A/B 对比）"]
    H4 --> H4E["Evidence Inspector"]
    H4 --> H4C["Checkpoints 谱系树"]
    HUB --> H5["跑前预检与导出（BatchPlanner）"]
    HUB --> H6["环境一致性校验（仿真 ↔ 影子）"]
    HUB --> H8["使用指南 & CLI"]

    ADMIN --> A1["环境资源与配额（只读）"]
    A1 --> A1P["异构 Providers & 容量水位"]
    A1 --> A1S["资源池槽位 & Generation（CLI 模板）"]
    A1 --> A1L["跨云租约 & 孤儿巡检"]
    A1 --> A1T["租户配额 & 云费用治理"]

    ADMIN --> A2["环境资产管理（只读）"]
    A2 --> A2T["EnvironmentTemplate 资产库"]
    A2 --> A2C["CapabilityCatalog 能力目录"]
    A2 --> A2K["Asset Lock 漂移审计"]
    A2 --> A2M["P1 受管模板 & 镜像门禁"]
    A2 --> A2F["Fixtures / NPC 策略 / 桌面应用"]

    ADMIN --> A3["身份与安全中心（只读）"]
    A3 --> A3I["双模式 IAM & 账号池（CLI 模板）"]
    A3 --> A3PF["Preflight 权限漂移日志"]
    A3 --> A3O["OIDC / JWKS & RBAC 策略"]
    A3 --> A3TL["mTLS 证书到期 & 轮换向导"]

    ADMIN --> A4["P1 控制面运维（只读）"]
    A4 --> A4ST["健康态 / Leader / 模式 Runbook"]
    A4 --> A4U["unknown 未决运行只读对账台"]
    A4 --> A4CL["清理积压 & 六重防误删审计"]
    A4 --> A4MT["指标与 15 条告警规则"]

    ADMIN --> A5["RL 有效采样成本分析（只读）"]
```

---

## 3. 前台展现页面详细设计（CIS Harbor Hub）

### 3.1 Hub 首页与 L0–L5 能力阶梯导览（`/hub`）

**页面目标**：参考 Harbor Hub 首页清爽的开发者门户结构，让新用户 10 秒内理解 CIS Harbor 从 L0 原生兼容到 L5 端云校准的完整能力图谱。

```text
+---------------------------------------------------------------------------------+
| [CIS Harbor]  Hub | Admin*      [vke-staging v]   [⌘K Search tasks/runs...] [U] |
+---------------------------------------------------------------------------------+
| 面向复杂企业级 Agent 的评测与 RL 训练环境注册中心                                    |
| [浏览 Tasks]  [打开 BatchPlanner 预检]  [查看精选 Suites]                          |
+---------------------------------------------------------------------------------+
|  Tasks: 12     Datasets: 4     Active Providers: 8     7d Valid Rollouts: 1,248 |
|  Orphan Rate: 0.0%     Missing-Evidence Block Accuracy: 100%                    |
+---------------------------------------------------------------------------------+
| 能力阶梯（L0–L5）— 点击任意卡片按等级筛选任务                                         |
| [L0 Harbor Hub 原生透传] -> [L1 单环境独立取证] -> [L2 端云一体桌面+云服务]           |
| [L3 权限视野 & 多方 NPC] -> [L4 并发池化 & 自愈] -> [L5 检查点分叉 & 影子校准]        |
+---------------------------------------------------------------------------------+
| 精选 Suites                                                                     |
| +--------------------+ +--------------------+ +--------------------+ +--------+ |
| | hub-l0 (L0)        | | ladder (L1–L5)     | | order (L1/L4)      | | procure| |
| | hello-world        | | l1-ledger          | | 采购员+订单仿真     | | ment   | |
| | tb2-polyglot-c-py  | | l2-helpdesk-desktop| | Docker/K8s 等价    | | 双系统  | |
| | 0 行 cis.yaml 透传  | | l3-change-901      | |                    | | 协作   | |
| +--------------------+ +--------------------+ +--------------------+ +--------+ |
+---------------------------------------------------------------------------------+
```

- **核心指标卡**：`Tasks`、`Datasets/Suites`、`Active Providers`、`7d Valid Rollouts`、`Orphan Resource Rate`（绿色 0.0% 目标）、`Missing-Evidence Block Rate`（100% 阻断目标）。
- **交互**：点击任意 L0–L5 阶梯卡片跳转 `/hub/tasks?level=Lx`；点击 Suite 跳转 `/hub/tasks?suite=<name>`。
- **空态/异常态**：当控制面离线或处于 `local-workspace` 模式时，顶部显示柔和提示条（`只读本地工作区快照模式`），核心资产与阶梯卡片仍可正常浏览。

---

### 3.2 Tasks & Datasets 注册中心（`/hub/tasks`, `/hub/datasets`）

#### 3.2.1 列表页（参考 Harbor Hub Registry）

```text
+---------------------------------------------------------------------------------+
| Tasks & Datasets            [Tasks | Datasets]          [卡片视图 | 表格视图]     |
+---------------------+-----------------------------------------------------------+
| 筛选器               | [搜索名称/标签/Ref...]          排序: [等级 L0->L5 v]       |
| [x] 等级             | +-------------------------------------------------------+ |
|   L0  L1  L2         | | l3-change-901  [L3] [L4] [L5]   CIS 声明增强           | |
|   L3  L4  L5         | | 生产变更发布协作（3/5 文档视野 + 仿真/影子双模）          | |
| [ ] 来源类型          | | 载体: sandbox / linux / desktop / k8s / external-shadow| |
|   Harbor Hub L0 透传 | | 特性: [pool] [checkpoint:exact*] [preflight] [shadow] | |
|   CIS 声明增强        | | Variants: train-3docs · eval-5docs · shadow-5docs     | |
| [ ] 所需载体          | | Lock: sha256:9f2a...4c1  difficulty: hard             | |
|   linux / windows    | +-------------------------------------------------------+ |
|   desktop / sandbox  | | l2-helpdesk-desktop  [L2]  CIS 声明增强                | |
|   kubernetes / shadow| | 端云一体跨应用客服工单（Win11 客户端 + K8s 服务）        | |
| [ ] 能力标签          | | 特性: [fresh-only] [proxy] [accountPool]              | |
|   pool / checkpoint  | +-------------------------------------------------------+ |
|   shadow / multi-act | | hello-world  [L0]  Harbor Hub 原生透传                 | |
|                      | | 0 行 cis.yaml，直接委托 Docker/受限 K8s Pod 执行        | |
+---------------------+-----------------------------------------------------------+
```

- **筛选维度**：能力等级（`L0–L5`，支持多选）、来源类型（`l0_passthrough` / `cis_declared`）、领域分类（`category`）、所需载体（`linux / windows / desktop / kubernetes / sandbox / external-shadow`）、特性标签（`pool`、`checkpoint`、`shadow`、`multi-actor`、`proxy`、`accountPool`）、Suite 归属。
- **Datasets 页**：展示按 Suite / Benchmark 聚合的任务集合、固定版本号与摘要（Digest）、包含任务等级分布条、一键送入 `BatchPlanner`。

#### 3.2.2 任务详情页（`/hub/tasks/:taskId`）

顶部固定 Header 展示：任务名、L0–L5 徽章、`CIS 声明增强` / `L0 原生透传` 来源标签、`task.toml` 元信息（`difficulty`、`category`、`agent/verifier timeout_sec`、`expert_time_estimate_min`）、最新 `cis.lock.yaml` 摘要（可复制），以及快捷操作按钮：**[在 BatchPlanner 中预检]**、**[复制 CLI 命令]**。

共 **5 个 Tab**：

1. **`Overview & Instruction`**：渲染 `instruction.md`（Markdown 安全消毒渲染，禁止执行 HTML 脚本）；右侧卡片展示快速运行命令切换（本地 `harbor run -c ...` / 远端受管 `harbor run --launch -c ...` / `L0` 零 `cis.yaml` 透传模式）与一键复制。
2. **`Variants & Preflight`**：横向矩阵对比该 Task 下的全部 `variants`（如 `l3-change-901` 的 `train-3docs`、`eval-5docs`、`shadow-5docs`）：
   - 清晰标出单层 `extends` 继承关系（例如 `shadow-5docs` 继承 `eval-5docs`，高亮覆写的 `env` / `npc` 字段，并标记“禁止削弱父 `mustDeny`”校验通过徽章）。
   - 逐行展示：`env`（模板 Ref 或相对路径）、`principal`（Subject/NPC 身份引用）、`observe`（`native` / `structured` / `wakeup`）、`npc` 策略引用、`reuse` 上限、`checkpoint` 能力、`preflight.mustRead` 与 `preflight.mustDeny` 断言清单。
3. **`Topology & Proxy`**：基于 React Flow 自动渲染所选 `variant` 的端云拓扑图：
   - 节点按类型着色：`Workspace`（Desktop / Linux Sandbox）、`Service`（`simulation` / `shadow`）、`NPC`、`External ReadOnly`。
   - 有向边展示 `proxy` 路由规则的 `allow` 动作白名单（如 `[read, draft, precheck, submit]`）与 `readOnlyGuard: true` 防误写保险丝标签；支持切换“依赖顺序（`dependsOn`） / 逆序回收链路”高亮视图。
4. **`YAML & Asset Lock`**：左侧只读语法高亮切换查看 `environment/cis.yaml`、`task.toml`、`EnvironmentTemplate` YAML（L0 任务自动切换为 `Dockerfile` / `docker-compose.yaml`）；右侧展示 `cis.lock.yaml` 递归依赖树（`sourceDigest`、`pins`、`digests`）与逐节点 SHA-256 校验状态。
5. **`Results & Verifier`**：展示独立 Verifier 契约（`evidence` 分片要求，如 `[initial, final, audit, events, access_snapshot]`）、判分脚本摘要（默认折叠敏感标准答案细节，仅 `author/admin` 可展开 `solution/` 参考解状态）；按 `variant` 分组展示历史通过率与四类终态分布。

---

### 3.3 Benchmarks & 榜单（`/hub/benchmarks`）

**核心差异化设计**：彻底区别于传统只排“平均分”的榜单，将 **CIS Harbor 奖励信号零污染契约** 转化为直观可视化。

```text
+---------------------------------------------------------------------------------+
| Benchmarks & 榜单（四类终态严格分账）                                              |
| Suite: [ladder v]  Variant 作用域: [train-3docs · structured v]  Catalog: [v5 v] |
| ⚠ 严禁跨不同 observe 或 principal 视野混排总分；请切换 Variant 分账查看。             |
+---------------------------------------------------------------------------------+
| Agent                | Coverage | 合法得分 (均分) | Skipped | Cap.Short | Fault/缺证|
|----------------------+----------+----------------+---------+-----------+-----------|
| desktop-cua-agent    | 4/4 100% | 0.75 (3/4)     | 0       | 0         | 0         |
| cli-only-agent       | 3/4  75% | 0.67 (2/3)     | 1 (L2)  | 2*        | 0         |
| buyer-policy-llm     | 3/4  75% | 0.50 (1/2)     | 1 (L2)  | 0         | 1 (阻断)  |
+---------------------------------------------------------------------------------+
| 柱状堆积图：每条 Agent 柱体严格拆分为 4 段语义色                                     |
|  ■ 合法得分通过 (Emerald)  ■ 合法业务 0 分 (Slate)                                  |
|  ■ 静态不兼容跳过 (Blue-Gray)  ■ 容量缺额 (Amber)  ■ 环境故障/缺证阻断 (Rose)        |
+---------------------------------------------------------------------------------+
```

- **分账规则（UI 强约束）**：
  - `Valid Business Score` 分母**仅包含**独立 Verifier 基于已校验封存证据产出的合法终态。
  - `Incompatible Skipped`（如纯 CLI Agent 跳过 L2 桌面题）只影响 `Coverage`，悬停显示 `reason_code`。
  - `Insufficient Capacity` 显示黄色警示徽章 `*`，不影响 Coverage 与得分，标注“交由上层调度器重派”。
  - `Env Fault / Missing Evidence` 显示红色阻断徽章，附 `Evidence Inspector` 直链。
- **矩阵下钻**：支持展开 `Agent × Task × Variant` 单元格矩阵，点击任意单元格直达对应 Trial 列表。

---

### 3.4 Runs & 轨迹/证据中心（`/hub/runs`, `/hub/runs/:runKey`）

#### 3.4.1 Runs 列表与 9 态状态机详情

- **列表页**：筛选 `case`（`order / procurement / generic-job`）、`state`（9 态）、`owner`（默认仅展示本人，或 `operator/admin` 查看租户全量）、时间范围、`evidence.status`（`allocated / uploaded / verified / failed`）、是否异常（`unknown` / `blocked_ownership`）。
- **详情页**：
  - 顶部渲染 **9 态状态机进度条**：`queued → dispatching → running → cleaning / cancelling → passed / failed / cancelled`（若出现 `unknown`，以醒目琥珀/红色独立分支展示，严禁伪装成 `running`）。
  - 实时流更新：通过 BFF SSE 订阅 `/api/v1/runs/{runKey}/stream` 动态刷新状态与终态回执（`rows`: `context`, `reward`, `seal`, `writes`）。
  - 受控操作：仅在符合状态机条件时启用 **[取消 Run]** 按钮（对已处于 `dispatching`/`unknown` 且未确认 Job 存在的 Run 禁用取消并解释 `409` 防竞态原因）；终态不可回退。

#### 3.4.2 Evidence Inspector（可信证据核验器，Tab 或 `/hub/runs/:runKey/evidence`）

```text
+---------------------------------------------------------------------------------+
| Evidence Inspector · demo-buy-01 (procurement)         封存校验: [VERIFIED ✓]    |
+---------------------------------------------------------------------------------+
| 归档元数据（仅脱敏展示，无预签名 URL / AK/SK）                                      |
| Bucket: example-private-bucket | Object Key: cis-harbor/evidence/.../demo-01    |
| 外层 SHA-256: a3b1...e920 (匹配 ✓) | 体积: 4,096 B / 8 MiB 上限 | 防覆盖: true     |
| 管控端独立回读: verified_at 2026-12-28 22:10:04 UTC                               |
+---------------------------------------------------------------------------------+
| 分片清单（独立 Verifier 只读挂载）               | 分片内容只读视图 (JSON)            |
| [✓] manifest.json       sha256:11c0... (240 B) | {                               |
| [✓] initial.json        sha256:48a9... (812 B) |   "contractRef": "procurement-  |
| [✓] final.json          sha256:9b31... (924 B) |     evidence@1",                |
| [✓] audit.json          sha256:7d12... (1.1 KB)|   "seal": "a3b1...e920",        |
| [✓] events.json         sha256:e0f4... (790 B) |   "writes": ["RETURNED",        |
| [✓] access_snapshot.json sha256:29b5... (220 B)|              "APPROVED"]        |
+---------------------------------------------------------------------------------+
```

- **对抗/异常展示**：若任一分片缺失、单字节篡改导致 SHA-256 不匹配、`overwrite_conflict` 或 `readback_error`，顶部立即切换为红牌 **`BLOCKED — 严禁产出 0 分`**，并高亮损坏分片与对应错误码。

#### 3.4.3 L5A Checkpoints 检查点分叉谱系树（`/hub/runs/:runKey/checkpoints`）

- 左侧 React Flow 树状谱系：`Parent Checkpoint (readonly, precheck-passed, business_clock=T0)` → 多个子分支 `Branch A / Branch B / Branch C`（显示各自策略、分支业务时钟、终态与 Reward）。
- 右侧面板对比所选父子节点的增量业务事件差异与 `access_snapshot`。
- **能力分级门禁提示**：对于包含 `checkpoint: false` 组件（如真实桌面 VM 或外部影子服务）的模板，界面显式禁用 `exact` 分叉选项并标注“仅允许 `mode: replay` 显式完整重放”。

---

### 3.5 交互式 BatchPlanner 预检器与 Job YAML 生成器（`/hub/planner`）

**页面目标**：将 `cis_harbor.planning.BatchPlanner` 能力产品化，在零外部写入、零资源申请的前提下完成批量兼容校验并导出合法 `job.yaml`。

```text
+---------------------------------------------------------------------------------+
| BatchPlanner 兼容性预检器（Dry-Run · 零资源写入）                                   |
+------------------------------+--------------------------------------------------+
| 1. 输入配置                   | 2. 实时预检结果                                   |
| Catalog: [order-capabilities | Catalog Digest: sha256:c41e...9902              |
|           @5              v] | 计划子 Job 数: 2   总计 Planned Trials: 28        |
| Agents（多选）:               | ------------------------------------------------ |
|  [x] cli-only-agent          | Agent \ Task      | L0  | L1  | L2  | L3  | 覆盖 |
|  [x] desktop-cua-agent       | cli-only-agent    | ✓   | ✓   | ⊘   | ✓   | 75%  |
| Tasks（多选）:                | desktop-cua-agent | ✓   | ✓   | ✓   | ✓   | 100% |
|  [x] hello-world (L0)        | ------------------------------------------------ |
|  [x] l1-ledger (L1)          | 跳过明细：                                        |
|  [x] l2-helpdesk-desktop (L2)| • cli-only-agent × l2-helpdesk-desktop           |
|  [x] l3-change-901 (L3)      |   reason_code: desktop_required                  |
| 参数: Variant [train-3docs]  |   说明: 模板要求 desktop/windows，纯 CLI 不支持     |
| reuse: [pool v] (仅可向下收紧)| ------------------------------------------------ |
| leaseSeconds: [1200]         | 策略提示: 已自动向 retry.exclude_exceptions 注入   |
| forkFrom: [无 v]             | InsufficientCapacityError                        |
| [运行静态预检]                | [复制 job.yaml]  [下载 job.yaml]  [提交到控制面]   |
+------------------------------+--------------------------------------------------+
```

- **硬门禁拦截演示**：当用户尝试选 `reuse: pool` 搭配 `fresh` 模板、或选 `forkFrom.mode: exact` 搭配 `checkpoint: false` 模板、或对多工作空间传单数 `runtimeRef` 时，预检面板立即标红阻断导出/提交并定位冲突字段。
- **生成输出**：导出原生 Harbor 0.22.0 `job.yaml`（**绝不包含**远端集群 URL、mTLS 参数、`app_ref` 或明文凭据）。

---

### 3.6 L5 仿真 ↔ 外部影子语义校准工作台（`/hub/calibration`）

```text
+---------------------------------------------------------------------------------+
| L5 语义校准工作台                                Task: [l3-change-901 v]           |
| 左侧(Simulation): [run-sim-042 · eval-5docs v]  右侧(Shadow): [run-shd-018 v]   |
| [x] 过滤噪音字段: timestamp, generated_id, request_uuid            [重新比对]     |
+---------------------------------------------------------------------------------+
| Gate 1 · Preflight 视野前置门禁:  [PASS ✓] 两侧 mustRead(doc-1..5) / mustDeny 一致|
|          (注: 若两侧视野不一致，此处红牌阻断下方 Diff，防止无效校准)                  |
+---------------------------------------------------------------------------------+
| Gate 2 · 首个行为分歧定位:  Event #4 · approval.return_reason 不一致              |
|          Sim: approval-simulator@2   |  Shadow: corp-approval-shadow@1          |
+---------------------------------------------------------------------------------+
| #  | 事件类型           | Simulation (规范化)         | Shadow (规范化)            |
|----+--------------------+----------------------------+---------------------------|
| 1  | precheck           | OK (v2)                    | OK (v2)                   |
| 2  | submit             | submitted                  | submitted                 |
| 3  | approval.create    | pending [ignored: uuid]    | pending [ignored: uuid]   |
| 4! | approval.decide    | reason="MISSING_QUOTE"     | reason="ROLLBACK_PLAN" !  |
| 5  | apply_decision     | skipped_after_diverge      | skipped_after_diverge     |
+---------------------------------------------------------------------------------+
```

- **校准规则**：严格执行“同视野前置硬门禁” → 过滤 `calibration.ignoreFields` → 逐事件对齐比较；高亮**首个分歧事件序号、字段路径及双侧实现版本**；支持一键导出校准报告 JSON/Markdown。

---

## 4. 管理后台详细设计（CIS Harbor Admin Console）

### 4.1 环境资源管理（`/admin/providers`, `/admin/pools`, `/admin/leases`）

#### 4.1.1 异构 Provider 全景与动态容量水位（`/admin/providers`）

统一纳管 CIS Harbor 支持的全类算力与业务载体，每个 Provider 卡片/表格行展示：

| 字段 | 说明与示例 |
| :--- | :--- |
| **Provider Ref & 类型** | `local-docker@1`（Docker）、`procurement-k8s@1`（Kubernetes/VKE）、`desktop-vm@1` / `isolated-vm@2`（Linux/Windows 云桌面 VM）、`sandbox-pool@3`（容器沙箱；企业插件可扩展 `aio-sandbox@1` / `cocoon` / `vefaas`）、`approval-cloud@1`（外部影子网关） |
| **域与部署摘要** | `region` / `tenant` / `resource_class` / 集群或镜像部署 SHA-256 摘要（脱敏，无公网 IP 或凭据） |
| **静态能力声明** | `features`（`linux/windows/desktop/vm/sandbox/kubernetes/reserve/proxy/restore/sdk`）、`channels`（`native/structured/wakeup`）、`reuse` 上限（`fresh`/`pool`）、`checkpoint` 精确分叉支持 |
| **动态容量水位（`CapacityReport`）** | `available_units` / 进度条、`observed_at`、`expires_at` 倒计时（过期显示 `需刷新 (refresh)` 警示，绝不把过期快照伪装成可用容量；`0` 时标记 `insufficient_capacity`） |
| **健康与扩展标识** | `healthy / degraded / unreachable / stale`；区分“开源/公开核心内置”与“企业外部插件注册” |

- **交互**：支持按类型、OS、渠道、状态筛选；点击行打开侧边抽屉查看完整能力声明、关联 `EnvironmentTemplate` 与最近 24h `insufficient_capacity` 触发次数；支持手动触发只读容量探测刷新（`refresh`）。

#### 4.1.2 资源池槽位管理（`/admin/pools`）

```text
+---------------------------------------------------------------------------------+
| 资源池槽位管理（Pool Slots & Generation）             Pool: [k8s-change-pool v]   |
| 汇总: 总槽位 16 | Idle 6 | Leased 7 | Resetting 1 | Quarantined 1 | Draining 1    |
+---------------------------------------------------------------------------------+
| Slot ID     | 状态         | Gen  | 绑定 Trial / 租期      | 最近复位耗时 | 操作     |
|-------------+--------------+------+------------------------+--------------+----------|
| slot-001    | leased       | #42  | tr-9a81.. (余 14m22s)  | 1.8s         | [Drain]  |
| slot-002    | idle         | #39  | -                      | 1.4s         | [隔离]   |
| slot-007    | quarantined  | #15  | 复位异常: 旧代回写未清  | timeout      | [复核恢复]|
| slot-012    | draining     | #28  | tr-3b12.. (等待回收)    | 2.1s         | [查看]   |
+---------------------------------------------------------------------------------+
```

- **高危操作守卫（必须填写原因 + 二次确认 Modal）**：
  - `Quarantine`（隔离退役）：立刻从可分配池摘除，阻止新试次复用，防止脏状态回池。
  - `Drain`（排空）：不打断当前在途租约，结束后自动转入隔离/维护态。
  - `Restore`（复核恢复回池）：**强制前置检查**（确认无在途写入、旧代租约已撤销、基线已恢复、隔离探针通过），全部勾选通过后才允许执行。

#### 4.1.3 跨云租约与孤儿资源巡检（`/admin/leases`）

- 聚合 K8s Pod、云桌面 VM、容器沙箱会话与外部影子分区租约。
- 顶部常驻指标：**活跃租约数**、**即将到期（<5m）租约数**、**孤儿资源告警数（目标恒为 0）**、**`cleanup_pending` 补偿中数量**。
- 对孤儿资源只展示归属核验详情与关联 `run_id`，**不提供盲删按钮**（清理必须经控制面六重校验流程执行）。

---

### 4.2 环境资产管理（`/admin/assets/*`）

采用子导航 Tab 管理全部 5 类核心资产：

1. **`EnvironmentTemplate` 资产库（`templates`）**：
   - 展示 `ref`（如 `change-k8s-pool@1`、`change-desktop-shadow@1`、`desktop-cloud-basic@1`）、`identity.mode`（`platform-managed / environment-owned / hybrid`）、工作空间数、服务数、`reuse` 与 `checkpoint` 上限、引用它的 Task 数量。
   - 详情抽屉提供 React Flow Proxy 拓扑预览、YAML 只读视图与静态安全扫描结果（校验无明文凭据、无任意 `import_path`、无越权放宽）。
2. **`CapabilityCatalog` 能力目录（`catalogs`）**：
   - 列出历史不可变快照（`ref`、`sha256` Digest、发布时间、发布人、`providers/services/harnesses/identities` 计数）。
   - 支持**双版本矩阵 Diff**（直观看到某个 Provider 新增了 `structured` 渠道或下线了某个特性）。
   - `admin` 角色支持“上传/校验新快照 Draft”，后端强制通过 `specs/v1alpha1/catalog.schema.json` 校验后才允许发布（禁止原地修改已发布版本）。
3. **`Asset Lock` 与防漂移审计（`locks`）**：
   - 按 Task / Job 汇总 `cis.lock.yaml` 的 `sourceDigest`、锁定依赖数量与最近校验结果（`verified / drift_detected / unlocked`）。
   - 提供 **[一键复验摘要]**，单字节漂移立即标红并列出变更的文件/引用。
4. **P1 受管 Job 模板与镜像门禁（`managed-templates`）**：
   - 对应 `cis-harbor-control verify-templates` 与 `CONTRACT.md` §7.1：展示 `/etc/cis-control/templates` 下的 `order.json`、`procurement.json`、`generic-job.json` 及 `SHA256SUMS.json` 校验结果。
   - 逐项检查并亮灯：`backoffLimit == 0`、`restartPolicy == Never`、`runAsNonRoot`、`readOnlyRootFilesystem`、`capabilities.drop: ["ALL"]`、`seccompProfile: RuntimeDefault`、禁止 `hostNetwork/hostPath/privileged`、以及所有镜像与 `CIS_ORDER_IMAGE` 是否满足 `@sha256:<64-hex>` 与私仓白名单。
5. **Fixtures / NPC 策略 / 桌面应用清单（`fixtures`）**：
   - 管理合成初态 Fixture 文件摘要、规则/模型 NPC 策略版本（如 `change-review-rule@1`、`change-review-llm@2`）、以及桌面 `apps` 声明清单（如 `corp-itsm-client@1`、`corp-helpdesk-client@1`，标注 `loginRequired` 与只读元数据清单字段）。

---

### 4.3 身份、权限视野与安全中心（`/admin/identities/*`, `/admin/security/*`）

1. **双模式 IAM 管理（`/admin/identities`）**：
   - **`platform-managed` 视图**：展示声明式组织目录（`IdentityDirectory`，如 `corp-org-basic@1`）与逻辑主体 `ResourceGrants` 权限边界（对比 `eng-ic-3docs@1` 与 `eng-lead-5docs@1`）。
   - **`environment-owned` / `hybrid` 外部测试账号池（`accountPool`）**：
     - 展示池内账号槽位（**仅脱敏账号 ID / 角色标签，零明文密码与 Token**）、当前互斥租约（`trial_id + generation`）、会话撤权状态（`active / revoking / revoked_verified / revoke_failed`）、冷却隔离态（`quarantined`）。
     - `operator/admin` 可手动触发 **[强制撤权并核验失效]** 与 **[冷却期复核放行]**。
2. **Preflight 权限漂移拦截日志（`/admin/identities/preflight-events`）**：
   - 集中记录启动前 `preflight` 断言（`mustRead` 缺失或 `mustDeny` 意外放行）拦截的所有试次，帮助快速定位外部 IAM 权限变更漂移。
3. **OIDC / JWKS 与 RBAC 策略中心（`/admin/security/oidc`）**：
   - 展示 `issuers.json` 中的受信 IdP 列表（`issuer_id`、HTTPS `jwks_uri`、`audience`、`allowed_algs` 必须仅含 `RS256/ES256/EdDSA`、`max_token_ttl_seconds`、最近 JWKS 刷新时间与 `cis_control_oidc_jwks_refresh_total` 状态）。
   - 只读展示 `rbac.json` 授权矩阵（`subject/group/verified-email → tenant + allowed cases`），清晰标出“默认拒绝（Fail-Closed）”规则说明。
4. **mTLS 证书到期与轮换向导（`/admin/security/certs`）**：
   - 展示 `server`、`ca`、`client_ca` 证书的剩余有效天数、到期时间与最近热重载结果（`cis_control_tls_reload_total`）。
   - 视觉阈值严格对齐 `CONTRACT.md`：`< 14 天` 黄色预警（`CisControlTlsCertExpiringSoon`）、`< 7 天` 红色严重告警（`CisControlTlsCertExpiringCritical`）、`<= 0` 致命红牌（服务已自动拒绝握手）。
   - 内嵌三步无损轮换清单提示（`A. 双 CA 信任过渡 → B. 切换新叶子证书 → C. 摘除旧 CA 验证旧证被拒`）。

---

### 4.4 P1 控制面运维与安全审计中心（`/admin/control-plane/*`）

#### 4.4.1 健康状态、Leader 租约与模式控制（`/admin/control-plane`）

- 实时卡片：
  - **运行模式**：`active`（全功能）/ `drain`（拒新 POST 返 503，收尾存量）/ `read_only`（仅 GET 停调度）。切换模式需 `operator/admin` 二次确认并填写变更原因。
  - **单一调度权租约**：`is_leader`、`holder_id`、`fencing_token`（单调递增 Epoch）、`lease_remaining_seconds`、近 15m 切换次数。
  - **PostgreSQL 账本**：`cis_control_db_up`、Schema 版本（当前 v3：`generic_job_yaml_idempotency`）、与核心仓 `cis_harbor` Schema 物理隔离确认徽章。
  - **归档模式**：`disabled / tos / https_local`、Bucket/Prefix 脱敏信息、最近回读失败数。

#### 4.4.2 `unknown` 未决运行只读对账台（`/admin/control-plane/unknown-runs`）

```text
+---------------------------------------------------------------------------------+
| ⚠ unknown 未决运行只读对账台                    当前未决数: 1（已自动阻断新 POST）  |
| 安全铁律：严禁重发创建请求。仅允许只读核查 pending_operations 与 K8s 实际状态。     |
+---------------------------------------------------------------------------------+
| Run Key     | Case        | Unknown 持续 | pending_op 状态 | K8s 只读探测 | 操作   |
|-------------+-------------+--------------+-----------------+--------------+--------|
| ord-2026-09 | order       | 342s (>300s!)| create_job:     | Job 不存在   | [对账] |
|             |             |              | ambiguous       | 无匹配 Pod   |        |
+---------------------------------------------------------------------------------+
| [对账抽屉] 确认步骤:                                                              |
|  1. [✓] 已核查 pending_operations 无未决在途写入                                   |
|  2. [✓] 已通过 K8s 只读 API 确认无对应 Job / Worker / Trial Pod 残留               |
|  3. 备注原因: [__________________________]                                        |
|  [确认无残留并推进 cleaning(result=failed)]  (无“重新派发创建”按钮!)                |
+---------------------------------------------------------------------------------+
```

#### 4.4.3 终态清理积压与六重防误删审计（`/admin/control-plane/cleanup-audits`）

- 顶部展示 `cleanup_backlog_count`（`>=5` 预警）、`cleanup_oldest_age_seconds`（`>300s` 严重告警）及 `blocked_ownership` 计数。
- 审计表展示 `cis_control.cleanup_audits`：`audit_id`、`run_key`、`resource_kind / namespace / name / uid`、`fencing_token`、`outcome`（`deleted` / `already_gone` / `blocked_ownership` / `error`）、`reason`、`created_at`。
- 展开任意记录显示 **六重归属校验核对清单**：① 调度权有效 ② 账本态为 `cleaning/cancelling` ③ 命名空间白名单 + `kube-system` UID ④ 三必需归属标签全匹配（`pilot-id` / `cis-harbor.io/run-id` / `cis-harbor.io/managed-by`）⑤ 宽限期与顺序 ⑥ `preconditions.uid`。

#### 4.4.4 指标与告警规则面板（`/admin/control-plane/metrics`）

- 直接展示对接 `9090 /metrics` 聚合后的核心指标分组图表（运行状态分布、TLS/JWKS 健康、租约稳定度、归档与回读、API QPS & P99 延迟、Reconcile 耗时）与 `CONTRACT.md` §8.2 的 **15 条推荐告警规则**实时状态表（`firing / pending / ok` + 对应处置 Runbook 摘要）。

---

### 4.5 RL 效能与有效采样成本分析（`/admin/analytics/rollout-cost`）

对接 `cis_harbor/usage.py`（`AllocationUsage`、`GenerationUsage`、`DispatchUsage`）：

- **核心 KPI**：`Unit Effective Rollout Cost`（总环境耗时 ÷ 经核验的有效 Rollout 数，`seconds_per_rollout`）、`Pool 复用加速比`（`pool` vs `fresh` 的 `reset/ready` 耗时对比）、`失败/缺额代次占比`、`Orphan Rate`。
- **阶段耗时堆积图**：按 `Provider` 与 `reuse` 模式拆解 `provision_seconds`、`allocated`、`reset_seconds`、`ready_seconds` 与 `closed/elapsed_seconds`，直观定位瓶颈载体（如云桌面冷启动 vs K8s 沙箱池复位）。
- **数据口径说明**：严格标注“业务 0 分仍属于有效采样，缺证/崩溃/缺额代次计入总成本分母但不计入有效采样数”，防止虚高效率指标。

---

## 5. 其他建议能力汇总与分期落地路线图

### 5.1 高价值增值能力清单（含 6 项核心建议 + 2 项工程提效补充）

| 编号 | 能力名称 | 核心价值 | 对应页面/模块 | 优先级 |
| :---: | :--- | :--- | :--- | :---: |
| **C1** | 交互式 `BatchPlanner` 兼容性预检器 | 零成本预览 `Agent × Task` 覆盖率与跳过原因，一键生成合法 `job.yaml` | `/hub/planner` | **P1** |
| **C2** | L5 仿真 ↔ 外部影子语义校准 Diff 工作台 | 前置核验 `preflight` 视野一致性，过滤噪音字段，高亮首个行为分歧 | `/hub/calibration` | **P2** |
| **C3** | 可信证据核验器（Evidence Inspector） | 可视化 `manifest` 与分片 SHA-256、TOS 回读状态，直观区隔缺证阻断与业务 0 分 | `/hub/runs/:key/evidence` | **P1** |
| **C4** | 端云拓扑与 `proxy` 白名单可视化 | 自动将 YAML 渲染为 `Workspace ↔ Proxy ↔ Service` 拓扑，高亮 `readOnlyGuard` 与回收链 | Task 详情 Tab 3 / Template 抽屉 | **MVP** |
| **C5** | L5A 检查点分叉谱系树 | 展示父快照到多分支采样对比，强校验并提示 `checkpoint: false` 限制 | `/hub/runs/:key/checkpoints` | **P2** |
| **C6** | RL 有效采样成本与效能分析 | 量化单位有效 Rollout 成本与池化收益，精准归因阶段耗时瓶颈 | `/admin/analytics/rollout-cost` | **P2** |
| **C7** | Task Authoring 脚手架与静态 Lint（补充建议） | 面向出题人提供可视化表单向导生成 `cis.yaml` / `template.yaml`，实时校验 `YAML_SPEC` 与禁止明文凭据红线 | `/hub/tasks/lint`（可复用 Planner） | **P2** |
| **C8** | 受控告警通知与只读审计报告导出（补充建议） | 支持将 `unknown`、`blocked_ownership`、证书 <14 天、权限漂移告警推送至 Webhook / 飞书群，并一键导出合规审计 JSON/CSV | `/admin/control-plane/metrics` | **P2** |

### 5.2 分期落地路线图与验收标准（DoD）

| 阶段 | 交付范围 | 可程序化验收门禁（DoD） |
| :--- | :--- | :--- |
| **MVP（Milestone 1）** | 搭建 `web/`（React+TS+Vite）+ `bff/`（Workspace 本地直连模式）；落地 Hub 首页、Tasks/Datasets 注册中心、Task 5 Tabs（含 **C4 Proxy 拓扑图**）、Benchmarks 静态样例分账页、Admin 的 Providers/Assets（Templates/Catalogs/Locks/Managed Templates）只读管理。 | `pnpm build` 零 TS/Lint 错误；BFF 扫描真实 `../cis-harbor-environments` 全量 L0–L5 样例无报错；Playwright 覆盖导航、筛选、拓扑渲染与无凭据泄露断言。 |
| **P1（Milestone 2）** | 接入 P1 Control Plane `8443` / `9090` 与 PG 只读视图 + OIDC PKCE 登录；落地 **C1 BatchPlanner 预检器**、Runs 实时列表/SSE、**C3 Evidence Inspector**、Admin 的池化槽位操作、`unknown` 只读对账台、`cleanup_audits` 六重校验审计、证书/OIDC 中心与 15 条告警规则。 | 对接本地测试 PG + Fake K8s + `https_local` 归档桩；通过 RBAC 越权（403）、`unknown` 禁重放、篡改证据阻断、池化 `Quarantine/Restore` 二次确认 E2E 测试。 |
| **P2（Milestone 3）** | 落地 **C2 L5 语义校准 Diff 工作台**、**C5 L5A Checkpoints 谱系树**、**C6 RL 有效采样成本分析**、外部测试账号池撤权运维、以及可选 **C7 YAML Lint** / **C8 告警 Webhook**。 | 使用真实 `calibration` 与 `usage.py` 样例数据验证首个分歧高亮、`preflight` 不一致阻断、`seconds_per_rollout` 口径一致。 |
