# CIS Harbor Console 核心操作 Use Cases（v2 · 已按评审反馈迭代）

> 对应实时原型：`http://127.0.0.1:4173/#/hub`（`python3 prototype/serve.py`）。本版本已完整落实评审确认的 **5 项核心变更**：
> 1. 对用户彻底隐藏 `L0–L5` 内部能力等级；
> 2. 来源拆分为 **`开源基准`** / **`自研基准`**，并**移除 `Suite` 概念**（统一收敛为 `Datasets`）；
> 3. 新增 **CIS 业务域**（差旅、People、审批、财务、采购、职场服务、合同 / 法务 + 通用 / 开源）；
> 4. `能力标签` 改为 **用户可自定义标签**（详情页与向导均可增删并同步到筛选器）；
> 5. **环境资产按 `仿真环境` / `影子环境` / `企业环境` 三类区分**，同时新增 **可视化 `cis.yaml` 编辑 + Lint 向导**、**Admin 全只读 + CLI/工单模板**、**Project 配额 & 费用治理**。

---

## 一、任务作者（Author）场景

### UC-1：按来源 / CIS 业务域 / 依赖环境资产筛选任务，并自定义标签
- **路径**：`#/hub` → 点击 **合同 / 法务** 或 **采购** 业务域卡片 → 进入 `#/hub/tasks` → 用 `来源类型`（`开源基准` / `自研基准`）、`业务域`、`依赖环境资产`、`标签` 筛选。
- **自定义标签体验**：打开任意任务（如 `l3-change-901`）→ 在顶部输入自定义标签（如 `q1-priority`）点 **[添加]** → 返回 Tasks 列表，左侧 **`标签（含自定义）`** 下拉中立刻出现 `#q1-priority`。

### UC-2：新建 / 校验任务（`cis.yaml` 向导，含反例拦截）
- **路径**：`#/hub/authoring`（或任务详情 `YAML` Tab 点 **[在向导中编辑]**）。
- **体验步骤**：
  1. 切换 `极简内联` / `多角色多变体`，勾选依赖环境资产与取证分片，添加自定义标签。
  2. 依次点击 3 个反例按钮：**[注入明文密钥]**、**[削弱父 mustDeny]**、**[注入路径越界]** → 立即触发红牌 Lint 报错并禁用复制与添加预览。
  3. 点 **[从表单重新生成]** 恢复全绿 → 点 **[添加到本地 Tasks 预览]**，直接跳转到新创建任务详情页！

---

## 二、算法 / 评测工程师（Researcher）场景

### UC-3：跑前预检与配置导出（BatchPlanner，只读）
- **路径**：`#/hub/planner`。
- **体验步骤**：查看 `cli-only-agent` 自动跳过桌面任务（75% 覆盖率，不计 0 分）；试着选 `reuse=pool` / `fork=exact` 触发硬门禁阻断；收紧后一键复制 `job.yaml` 或 `harbor run --launch` 命令（无直接写操作）。

### UC-4：评测榜单分账 + 运行记录与回放（含篡改阻断）
- **路径**：`#/hub/benchmarks` 切换作用域观察分账堆积柱图；打开 `#/hub/runs/chg-bad-007` 查看 `audit.json` **`BLOCKED — 严禁产出 0 分`**；打开 `#/hub/runs/chg-rl-042` 浏览 `VERIFIED ✓` 分片与检查点分叉谱系树。

### UC-5：环境一致性校验（仿真 ↔ 影子对比）
- **路径**：`#/hub/calibration`。取消勾选 `模拟两侧 Preflight 视野一致` → 触发 **`422 preflight_mismatch`** 阻断；恢复后高亮 **Event #4** 分歧。

---

## 三、平台运维管理员（Operator / Admin · 严格只读治理）

### UC-6：异构 Provider 与资源池槽位只读观测 + CLI 命令模板
- **路径**：切到 **Admin 管理后台** → `#/admin/providers` 与 `#/admin/pools`。
- **体验步骤**：顶部横幅提示 **`Admin 只读观测与治理模式`**。点击 `slot-007` 的 **[查看恢复 CLI & 检查单]**，弹窗提供 4 项人工核对清单与带 `--expected-gen` 的受控 CLI 命令供复制到终端/工单执行（页面绝不直写生产状态）。

### UC-7：租户配额与云资源费用治理（新增模块）
- **路径**：`#/admin/tenants`。
- **体验步骤**：查看 5 个 CIS 租户的并发 Run 配额、云桌面 VM 配额、允许 Provider 白名单、空闲自动回收阈值（`idleTimeout`）、日/月预算水位（`cis-legal-compliance` 已触顶标红限流，`cis-workplace-cua` 预警琥珀色）及云资源按量计费拆解；点击 **[配额工单模板]** 复制 GitOps Helm values snippet。

### UC-8：P1 控制面只读对账、六重防误删审计与 RBAC 拦截
- **路径**：`#/admin/control-plane`（切换 Runbook 生成、查看 `ord-2026-09` 只读对账 CLI 与 6 重检查 `#1044 blocked_ownership`）、`#/admin/security`（账号池撤权/放行 CLI、证书临期预警）；切右上角角色为 `viewer` 体验 `403 Forbidden` 拦截。

---

## 四、新增架构与延伸能力体验路径

### UC-9：盲测集防泄露保护（`blind-eval`）& Canary 金丝雀健康徽章
- **路径**：`#/hub/tasks` → 左侧筛选 **`可见性`** 选 `blind-eval` → 打开 `contract-compliance-review` → 观察 `Overview & Instruction` 与 `YAML & Asset Lock` 自动触发 **`🔒 盲测集防泄露保护`** 隐藏题面与判据源码。
- 同时在列表中查看 `l2-helpdesk-desktop` 的 **`Oracle 85% ⚠ Flaky`** 健康警示徽章。

### UC-10：双层榜单（Cross-Project 全局主榜 vs 项目内实验榜）与上榜准入校验
- **路径**：`#/hub/benchmarks` → 切换 **`项目内实验榜`** → 对 `policy-step-8000` 点 **[生成上榜申请单]**（4/4 通过，输出 CLI 模板）；对 `policy-step-12000 (exp)` 点 **[查看未达标项]**（非官方变体被明确阻断上主榜）。

### UC-11：使用指南 & CLI 工作台 + 嵌入 Deep Link
- **路径**：点击顶部 **`📖 文档 & CLI`**（`#/hub/docs`），切换顶部 **Env** 或 **Project** 下拉，观察 `参数化 CLI 工作台` 中的命令实时联动更新。
- 打开 `#/hub/runs/chg-rl-042` 切到 `Evidence Inspector` → 点击 **[预览嵌入模式]**（`?tab=evidence&embed=1`），体验供上游 RL / AgentOps 平台直接跳转的纯净只读嵌入视图。

### UC-12：6 大标准资源细化配置 & Agent/模型注册表
- **路径**：`#/admin/providers` 逐个点击 6 类资源筛选项并打开 **[详情]** 抽屉（对比 Win11 云桌面 DPI/空闲回收、沙箱池热池水位/最大代数、TOS 防覆盖与保留期）；前往 `#/admin/assets` → **`Agent / 模型注册表`** Tab 对比“被测模型 Secret 引用”与“环境内强锁定 NPC 模型”。

### UC-13：ATIF 轨迹回放（含桌面关键帧与盲测保护）
- **路径**：`#/hub/runs/chg-rl-042?tab=trajectory` 逐步回放 5 步 Thought / Tool Call / Shell / Verifier 日志；打开 `#/hub/runs/l2-desk-021?tab=trajectory` 查看第 3 步 **桌面关键帧截图**；打开 `#/hub/runs/legal-blind-009?tab=trajectory` 确认 **`blind-eval`** 严密遮蔽原始轨迹。

### UC-14：Task 完整文件树、版本 Diff 与自动化质检 Rubric 报告
- **路径**：`#/hub/tasks/l3-change-901` → 切到 `文件树 & 版本历史`（切换目录树浏览与 `v2.0.0 / v1.1.0 / v1.0.0` Diff，复制 `harbor datasets pull`）；切到 `质检 Rubric & Verifier`（查看 8/8 质检项与生命周期）；打开 `l2-helpdesk-desktop` 确认 `Oracle 100% Pass` 显示 `WARN`（85% Flaky）。

### UC-15：榜单 `Agent × Model` 帕累托效率图 & 双 Job A/B 回归对比
- **路径**：`#/hub/benchmarks` 切换 **`得分 vs 平均 Token (k)`** / **`得分 vs 平均耗时 (s)`** 观察帕累托前沿与 95% CI 误差棒；前往 `#/hub/runs` 切到 **`Job 批次 & A/B 回归对比`**，对比 `job-eval-v11` vs `job-eval-v12`，点击 `仅看退化` 筛选出 `order` 并一键跳往 ATIF 轨迹回放。
