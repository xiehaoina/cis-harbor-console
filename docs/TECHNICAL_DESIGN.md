# CIS Harbor Console 技术设计与 API 契约（TECHNICAL_DESIGN）

> **状态**：待评审确认（与 [CONSOLE_PRD.md](CONSOLE_PRD.md) 配套）
> **技术栈**：`React 19 + TypeScript + Vite 6`（`web/`） + `Python 3.12`（`bff/`）
> **安全基线**：`../docs/SECURITY.md` · `../cis-harbor-deploy/control-plane/CONTRACT.md`

---

## 1. 总体技术架构与仓库结构

采用 **Browser SPA + 薄 BFF（Backend for Frontend）** 架构，确保前端绝不直连 PostgreSQL、`9090` 内部运维端口、云端对象存储或私有插件服务。

```mermaid
flowchart LR
    U["Browser SPA (React 19 + TS + Vite)"] -- "HTTPS + HttpOnly Cookie | REST / SSE" --> BFF["Console BFF (Python 3.12 · FastAPI/ASGI)"]

    BFF -- "OIDC Bearer 透传 | /runs/{key}" --> CP8443["P1 Control Plane :8443 (业务鉴权与状态机)"]
    BFF -- "仅集群内只读采集 (脱敏聚合)" --> CP9090["P1 Control Plane :9090 (/healthz /readyz /metrics)"]
    BFF -- "独立只读 DB 角色 (仅 SELECT)" --> PG[("PostgreSQL (cis_control & cis_harbor)")]
    BFF -- "只读扫描 / Git / OCI" --> REG["Asset Registry (Templates / Catalogs / Locks)"]
    BFF -- "进程内/只读插件接口" --> CORE["cis-harbor-framework (Planner / Calibration / Usage)"]
    BFF -. "可插拔外部插件注册 (零私有硬编码)" .-> PROV["Provider Adapters (Docker / K8s / VM / Shadow)"]
```

### 1.1 仓库目录规划

```text
cis-harbor-console/
├── README.md
├── docs/
│   ├── CONSOLE_PRD.md
│   └── TECHNICAL_DESIGN.md
├── contracts/
│   ├── openapi.yaml                # BFF 唯一接口契约（CI 强校验）
│   └── generated/api.ts            # 由 openapi-typescript 自动生成的前端类型
├── web/                            # React 19 + TypeScript + Vite 6 前端工程
│   ├── package.json
│   ├── vite.config.ts
│   ├── tsconfig.json
│   ├── index.html
│   └── src/
│       ├── app/                    # Router、QueryClient、Theme、AuthProvider
│       ├── components/             # 通用 UI（StatusBadge、DigestCopy、DataTable、ConfirmDialog）
│       ├── features/
│       │   ├── hub/                # Overview / Tasks / Datasets / Benchmarks
│       │   ├── planner/            # BatchPlanner 预检与 Job YAML 导出
│       │   ├── runs/               # Runs 列表/详情/SSE、Evidence Inspector、Checkpoints 树
│       │   ├── calibration/        # L5 仿真↔影子语义 Diff 工作台
│       │   ├── admin-resources/    # Providers、Pool Slots、Leases
│       │   ├── admin-assets/       # Templates、Catalogs、Locks、Managed Templates、Fixtures
│       │   ├── admin-security/     # IAM/AccountPools、Preflight Logs、OIDC/RBAC、Certs
│       │   ├── admin-control/      # Health/Mode、Unknown Reconcile、Cleanup Audits、Metrics
│       │   └── admin-analytics/    # RL Rollout Cost 分析
│       ├── lib/                    # API client、SSE wrapper、RBAC guards、formatters
│       └── mocks/                  # 离线单测与 Storybook 用 Fixture
├── bff/                            # Python 3.12 BFF 服务
│   ├── pyproject.toml
│   ├── src/cis_harbor_console_bff/
│   │   ├── main.py                 # ASGI app、中间件、CORS/CSRF、Cookie 会话
│   │   ├── config.py               # 模式切换（local_workspace | live）与环境变量校验
│   │   ├── auth/                   # OIDC Auth Code + PKCE、会话存储、RBAC 检查
│   │   ├── sources/                # workspace_scanner / pg_readonly / control_plane_client
│   │   ├── services/               # hub / planner / runs / evidence / calibration / admin / analytics
│   │   ├── providers/              # Provider Registry 插件接口（内置公开类型，企业扩展外挂）
│   │   └── routers/                # /api/v1/* 路由模块
│   └── tests/                      # 契约测试、RBAC 对抗测试、脱敏检查测试
└── deploy/helm/                    # 云中立 Helm Chart（非 root、只读根文件系统、NetworkPolicy）
```

### 1.2 公私解耦原则

- `cis-harbor-console` **严禁** `import cis_harbor_bytedance` 或硬编码内部域名。
- BFF 暴露标准 `ProviderInventoryAdapter` Python Protocol；开源/公开部署默认加载 Docker、Kubernetes/VKE、Volcengine Desktop、通用 Sandbox Pool 与 External Shadow 适配器；企业部署通过 entry-point 注入内部 Cocoon / AIO 适配器。

---

## 2. 前端技术选型与本地运行模式

### 2.1 核心依赖清单（`web/`）

| 类别 | 选型 | 理由 |
| :--- | :--- | :--- |
| 构建与核心 | **React 19** + **TypeScript 5.x** + **Vite 6** | 启动快、类型严格、与 `openapi-typescript` 无缝协作 |
| UI 与样式 | **Tailwind CSS v4** + **shadcn/ui**（Radix Primitives） | 高信息密度开发者平台美学、无障碍键盘交互（`⌘K`）、易维护明暗双主题 |
| 路由与状态 | **React Router v7** + **TanStack Query v5** + **Zustand** | URL 驱动筛选条件可分享、服务端缓存/失效清晰、仅用 Zustand 管 UI 局部状态 |
| 表格与可视化 | **TanStack Table v8** + **ECharts 5**（或 Recharts） | 支持千行槽位/审计虚拟滚动与分拣；四类终态堆积柱图、容量水位与阶段耗时拆解 |
| 拓扑与谱系图 | **React Flow (`@xyflow/react`)** | 端云 `Workspace ↔ Proxy ↔ Service` 拓扑图与 L5A 检查点分叉谱系树 |
| 代码与 Diff | **CodeMirror 6** + `@codemirror/merge` | 只读 YAML/JSON/Instruction 高亮、L5 语义等价并排 Diff（体量远小于 Monaco） |
| 测试 | **Vitest** + **Testing Library** + **Playwright** | 单元、组件、契约与端到端对抗测试 |

### 2.2 视觉设计系统方向（参考 Harbor Hub）

- **布局风格**：清爽、克制、高信息密度的开发者工具风格；支持浅色（默认，参考 Harbor Hub）与深色主题。
- **排版**：UI 正文使用 `Inter` / 系统无衬线体，所有 `SHA-256`、`UUID`、`run_key`、`ref@version`、YAML 与耗时数值使用 `JetBrains Mono` 等宽字体 + `tabular-nums` 对齐。
- **语义化状态色（全局统一，严禁混用）**：
  - `passed` / `verified` / `healthy` / `ok`：Emerald（绿色）
  - `failed` / `blocked_ownership` / `drift_detected` / `missing_evidence` / `critical`：Rose（红色）
  - `insufficient_capacity` / `unknown` / `quarantined` / `warning` / `stale`：Amber（琥珀色）
  - `incompatible_skipped` / `draining` / `cancelled` / `fresh-only`：Slate / Blue-Gray（中性灰蓝）
  - `running` / `dispatching` / `resetting` / `pool`：Sky / Indigo（科技蓝）

### 2.3 前置环境与 Workspace-Backed 本地联调模式

- **环境前提**：当前开发机已具备 Python 3.12（`uv`），**尚未安装 Node.js**。进入编码阶段前需安装 **Node.js 20 LTS** + **pnpm 9+**（或在 CI/Docker 构建镜像中编译 `web/dist` 并由 BFF 静态托管）。
- **Workspace-Backed Local Dev Mode**（`CIS_CONSOLE_MODE=local_workspace`）：
  - BFF 直接只读扫描平级 `../cis-harbor-environments`（真实 `hub-l0`、`ladder`、`tasks`、`templates`、`jobs`）与 `../cis-harbor-framework`（`tests/fixtures/observation-capabilities.yaml`、`specs/v1alpha1/*.schema.json`、`BatchPlanner`、`AssetLock`）。
  - Provider 容量、Pool 槽位、`unknown` 运行、`cleanup_audits` 与 `9090` 指标使用脱敏示例适配器提供逼真交互，并显著标识 **`本地工作区只读/模拟模式`** 横幅，无需真实 VKE / RDS 即可验收全部页面与交互。

---

## 3. 安全架构与零信任边界

严格对齐 `../docs/SECURITY.md`：

1. **OIDC Authorization Code + PKCE（BFF 托管令牌）**：
   - 浏览器**绝不**接触 `access_token`、`id_token` 或 `refresh_token`（禁止写入 `localStorage` / `sessionStorage`）。
   - BFF 完成授权码兑换后仅向浏览器下发 `HttpOnly; Secure; SameSite=Lax` 会话 Cookie；所有非 `GET` 写操作强制校验 CSRF Token + `Origin` / `Referer` 同源。
   - **开发模式例外严格隔离**：仅当显式设置 `CIS_CONSOLE_MODE=local_workspace` 且监听 `127.0.0.1` 时才允许启用免登录本地演示会话，生产启动若检测到关闭认证则 Fail-Fast 拒绝启动。
2. **双层 RBAC 与 P1 鉴权透传**：
   - BFF 第一层校验页面/路由级角色权限（`viewer / author / researcher / operator / admin`）。
   - 所有对 P1 Control Plane `8443` 的写请求与本人 Run 查询，均由 BFF 从服务端会话取出当前用户的短期 OIDC `Bearer` Token 透传给 `8443`，由 P1 `rbac.json` 执行第二层强制鉴权与 `owner = oidc:<issuer_id>:<sub>` 隔离。
   - BFF **绝不信任**请求体或请求头中前端自报的 `owner`、`user`、`tenant` 字段。
3. **PostgreSQL 最小权限物理隔离**：
   - BFF 仅使用独立只读账号（例如 `cis_console_ro`），仅授予对 `cis_control` 与 `cis_harbor` 只读视图/表的 `SELECT` 权限，强制 `default_transaction_read_only = on` 与 `statement_timeout = 5000ms`；无任何 `INSERT / UPDATE / DELETE / DDL` 权限。
4. **敏感信息脱敏白名单（DTO 投影）**：
   - 严禁向浏览器返回：DB DSN、TOS AK/SK/STS、预签名 `put_url` / `get_url`、外部测试账号密码、`Authorization` 请求头、`client.key` 内容。
   - `evidence` 接口仅返回脱敏 `bucket`、`object_key`、大小、SHA-256 与校验态；分片 JSON 查看通过 BFF 受限只读代理并经过大小上限与敏感键掩码过滤。
5. **内容安全策略（CSP）与 XSS 防护**：
   - `instruction.md` 与 YAML/JSON 内容使用严格消毒渲染（`rehype-sanitize`），禁止内联脚本；响应头强制设置 `Content-Security-Policy`、`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`。

---

## 4. 完整 BFF API 契约（`/api/v1`）

### 4.1 通用约定

- **基础前缀**：`/api/v1`（OpenAPI 3.1 文档由 `contracts/openapi.yaml` 维护）。
- **响应包络**：
  - 单资源：`{ "data": T, "meta": { "mode": "live" | "local_workspace", "requestId": "..." } }`
  - 列表分页：`{ "data": T[], "page": { "cursor": string | null, "limit": number, "total": number }, "meta": ... }`
- **错误结构（对齐 P1 `400/401/403/404/409/503/507`）**：
  `{ "error": { "code": string, "message": string, "details"?: Record<string, unknown> }, "meta": { "requestId": string } }`
- **写操作幂等与审计**：所有非 `GET` 写操作接受 `Idempotency-Key` 请求头；高危管理动作必填 `reason` 字段（写入审计日志）。

### 4.2 核心 TypeScript DTO 类型定义

```ts
export type SourceKind = "opensource" | "in-house";
export type ConsoleRole = "viewer" | "author" | "researcher" | "operator" | "admin";
export type RunState =
  | "queued"
  | "dispatching"
  | "running"
  | "unknown"
  | "cleaning"
  | "cancelling"
  | "passed"
  | "failed"
  | "cancelled";
export type EvidenceStatus = "allocated" | "uploaded" | "verified" | "failed";
export type OutcomeBucket =
  | "valid_passed"
  | "valid_zero"
  | "incompatible_skipped"
  | "insufficient_capacity"
  | "env_fault_or_missing_evidence";

export interface VariantSummary {
  name: string;
  extends?: string;
  envRef: string;
  identityMode?: "platform-managed" | "environment-owned" | "hybrid";
  principals: Record<string, string>;
  observe: Record<string, "native" | "structured" | "wakeup">;
  npcOverrides?: Record<string, { workspace?: string; policy?: string }>;
  preflight?: { mustRead: string[]; mustDeny: string[] };
  reuseCap: "fresh" | "pool";
  checkpointExact: boolean;
}

export type EnvAssetCategory = "simulation" | "shadow" | "enterprise"; // 仿真环境 | 影子环境 | 企业环境

export interface TaskSummary {
  id: string;
  datasetId: string;
  sourceKind: SourceKind;          // 开源基准 | 自研基准
  industry: string;                // CIS 业务域：差旅 / People / 审批 / 财务 / 采购 / 职场服务 / 合同 / 法务 / 通用 / 开源
  visibility: "public" | "internal-train" | "blind-eval";
  title: string;
  difficulty: string;
  dependentAssets: string[];       // 依赖环境资产（按 仿真环境/影子环境/企业环境 分类）
  tags: string[];                  // 用户可自定义标签
  variants: string[];
  lockDigest?: string;
}

export interface TenantQuotaDTO {
  id: string;
  ownerTeam: string;
  runsUsed: number;
  runsLimit: number;
  vmUsed: number;
  vmLimit: number;
  providers: string[];
  idleTimeout: string;
  maxLeaseSec: number;
  costToday: number;
  dailyBudget: number;
  monthUsed: number;
  monthBudget: number;
}

export interface ProviderSummary {
  providerRef: string;
  kind: "docker" | "kubernetes" | "vm_desktop" | "sandbox" | "external_shadow" | "plugin";
  pluginSource: "builtin" | "extension";
  region?: string;
  resourceClass?: string;
  channels: Array<"native" | "structured" | "wakeup">;
  features: string[];
  reuseCap: "fresh" | "pool";
  checkpointExact: boolean;
  health: "healthy" | "degraded" | "unreachable" | "stale";
  capacity?: {
    availableUnits: number;
    observedAt: string;
    expiresAt: string;
    decisionHint: "acquire" | "insufficient_capacity" | "refresh";
  };
  deploymentDigest?: string;
}

export interface PoolSlotSummary {
  slotId: string;
  poolId: string;
  providerRef: string;
  state: "idle" | "leased" | "resetting" | "quarantined" | "draining";
  generation: number;
  trialId?: string;
  leaseExpiresAt?: string;
  lastResetSeconds?: number;
  quarantineReason?: string;
}

export interface RunRecordDTO {
  runKey: string;
  id: string;
  caseName: string;
  state: RunState;
  owner: string; // 仅脱敏或仅返回本人 / admin 全量
  createdAt: number;
  endedAt?: number;
  jobUid?: string;
  workerPodUid?: string;
  fencingToken?: number;
  rows?: Array<{ context: string; reward: number; seal: string; writes?: string[] }>;
  evidence?: {
    status: EvidenceStatus;
    bucket: string;
    key: string;
    sha256?: string;
    bytes?: number;
    verifiedAt?: number;
  };
}

export interface CleanupAuditDTO {
  auditId: number;
  runKey: string;
  resourceKind: string;
  resourceNamespace: string;
  resourceName: string;
  resourceUid: string;
  fencingToken: number;
  outcome: "deleted" | "already_gone" | "blocked_ownership" | "error";
  reason?: string;
  createdAt: string;
  checks: {
    leaseValid: boolean;
    stateTerminalCleanup: boolean;
    namespaceAllowed: boolean;
    ownershipLabelsMatch: boolean;
    gracePeriodSatisfied: boolean;
    uidPreconditionUsed: boolean;
  };
}
```

### 4.3 端点总表

#### A. Auth & Session
| Method & Path | 权限 | 说明 |
| :--- | :--- | :--- |
| `GET /api/v1/auth/me` | 公开/已登录 | 返回当前用户脱敏身份、`owner` 命名空间、`roles` 与允许 `cases` |
| `GET /api/v1/auth/login` | 公开 | 发起 OIDC Authorization Code + PKCE 跳转（生成 `state`、`nonce`、`code_challenge`） |
| `GET /api/v1/auth/callback` | 公开 | 兑换令牌、写入服务端 Session、下发 `HttpOnly` Cookie |
| `POST /api/v1/auth/logout` | 已登录 | 销毁服务端会话并清除 Cookie |

#### B. Hub Registry（展现门户）
| Method & Path | 权限 | 说明 |
| :--- | :--- | :--- |
| `GET /api/v1/hub/overview` | `viewer+` | 全局统计卡、L0–L5 阶梯计数与精选 Suites |
| `GET /api/v1/hub/tasks` | `viewer+` | 支持 `sourceKind`（`开源基准`/`自研基准`）、`industry`（CIS 业务域）、`visibility`、`envCategory`（`simulation`/`shadow`/`enterprise`）、`asset`（依赖环境资产）、`tag`（含自定义标签）、`q`、`cursor` 筛选（已移除 `suite`） |
| `POST /api/v1/hub/tasks/{taskId}/tags` | `author+` | 新增/删除任务自定义标签 |
| `POST /api/v1/authoring/lint` | `author+` | 实时校验 `cis.yaml`（明文凭据、越界路径、远端参数、`extends` 削弱父 `mustDeny`、任意 `import_path`） |
| `GET /api/v1/hub/tasks/{taskId}` | `viewer+` | 任务详情、渲染后的 `instruction`、`variants`、拓扑图边/节点、`yaml`、`lock`、`verifier` |
| `GET /api/v1/hub/datasets` | `viewer+` | Suites / Datasets 列表、版本 Digest 与等级分布 |
| `GET /api/v1/hub/leaderboards` | `viewer+` | 按 `suite` + `variant` + `catalogRef` 分账输出四类终态（拒绝跨视野混排） |

#### C. Interactive BatchPlanner（预检器）
| Method & Path | 权限 | 说明 |
| :--- | :--- | :--- |
| `POST /api/v1/planner/dry-run` | `viewer+` | 入参 `{catalogRef, agents, tasks, variant, reuse, leaseSeconds, forkFrom}`；调用真实 `BatchPlanner` 逻辑返回逐对矩阵、`skipped`、`coverage`、`plannedTrials`、`warnings`（零资源写入） |
| `POST /api/v1/planner/export-job` | `author+` | 校验通过后导出原生 Harbor 0.22.0 `job.yaml` 文本与 SHA-256（拒绝含凭据或非法 `reuse`/`forkFrom`） |

#### D. Runs, Evidence & Checkpoints
| Method & Path | 权限 | 说明 |
| :--- | :--- | :--- |
| `GET /api/v1/runs` | `researcher+` | 列表查询（普通用户强制限定本人 `owner`；`operator/admin` 支持查租户全量），支持 `state`/`case`/`evidenceStatus` 筛选 |
| `GET /api/v1/runs/{runKey}` | `researcher+` | 透传或聚合单条 Run 状态（跨 `owner` 一律返 `404`） |
| `POST /api/v1/runs/{runKey}` | `author+` / `researcher+` | 透传 P1 `8443 POST /runs/{key}`（支持预设 `case` 或开启 M2 后的 `generic-job`） |
| `DELETE /api/v1/runs/{runKey}` | `author+` / `researcher+` | 透传 P1 `8443 DELETE /runs/{key}`（竞态态返回 `409`） |
| `GET /api/v1/runs/{runKey}/stream` | `researcher+` | **SSE** 实时推送状态变迁、终态 `rows` 与 `evidence` 校验进度（心跳 15s） |
| `GET /api/v1/runs/{runKey}/evidence` | `researcher+` | 脱敏证据元信息、分片 SHA-256 列表及只读分片预览（`?shard=audit.json`，受大小限制与掩码过滤） |
| `GET /api/v1/runs/{runKey}/checkpoints` | `researcher+` | L5A 父快照与子分支谱系节点/边列表、业务时钟与能力分级提示 |

#### E. L5 Calibration（语义校准）
| Method & Path | 权限 | 说明 |
| :--- | :--- | :--- |
| `POST /api/v1/calibration/compare` | `researcher+` | 入参 `{simulationRunKey, shadowRunKey, ignoreFields}`；先核验 `preflight` 一致性（不一致返回 `422 preflight_mismatch` 阻断），再输出逐事件 Diff 与首个分歧点 |

#### F. Admin — Providers, Pools & Leases
| Method & Path | 权限 | 说明 |
| :--- | :--- | :--- |
> **2026-12-30 只读治理决议**：Admin 后台全部保持 **严格只读**，原规划的 `quarantine / drain / restore / revoke / mode / reconcile` 等写端点全部改为只读观测 + 生成受控 CLI 命令 / GitOps 工单模板（BFF 无需持有任何控制面或资源池写权限）。

| `GET /api/v1/admin/tenants/quotas` | `researcher+` | 跨 `Project`（tenant）并发配额、云桌面 VM 配额、允许 Provider 白名单、空闲回收阈值与日/月预算水位（只读） |
| `GET /api/v1/admin/tenants/costs` | `researcher+` | 按量计费资源单价与今日成本估算拆解（只读） |
| `GET /api/v1/admin/providers` | `operator+`（摘要 `author+`） | **6 大标准资源类**（容器与 K8s、轻量沙箱池、云桌面 VM、仿真与影子网关、身份账号池、存储归档）静态能力、细化配置与插件来源（只读） |
| `GET /api/v1/admin/assets/models-registry` | `author+` | Harness 能力目录、被测模型 Endpoint 引用（零明文 Key）、环境内锁定 NPC 模型版本与 Prompt 摘要（只读） |
| `GET /api/v1/hub/benchmarks?tier=global\|project` | `viewer+` | 双层榜单：全局主榜（Cross-Project，含 4 项准入校验状态）与项目内实验榜 |
| `GET /api/v1/hub/docs/cli-context?env=...&project=...` | `viewer+` | 返回注入当前 Env/Project 的脱敏 CLI 命令模板与错误码排障索引 |
| `GET /api/v1/hub/tasks/{taskId}`（防泄露脱敏） | `viewer+` | 对 `visibility == "blind-eval"` 任务自动在服务端剥离 `instruction`、`solution/`、`tests/` 与原始事件详情（绝不在前端隐藏） |
| `GET /api/v1/runs/{runKey}/trajectory` | `researcher+` | 返回标准 **ATIF v1.0** 逐步交互轨迹、Token/耗时/成本与桌面关键帧引用（`blind-eval` 自动脱敏阻断） |
| `GET /api/v1/hub/tasks/{taskId}/files` | `viewer+` | 返回任务完整目录树及只读文件内容（`tests/` 与 `solution/` 限 `author+`，`blind-eval` 全拦截） |
| `GET /api/v1/hub/tasks/{taskId}/rubric` | `viewer+` | 返回生命周期状态（`Draft/In Review/Verified/Deprecated`）与自动化质检 Rubric 报告 |
| `GET /api/v1/jobs` | `researcher+` | Job 批次列表（`Agent × Model`、Trials 数、`Pass@1` 与四类终态聚合） |
| `GET /api/v1/jobs/compare?a=...&b=...` | `researcher+` | 双 Job A/B 回归对比（`Improved / Regressed / Unchanged`、Token/耗时 Δ 与轨迹深链） |
| `GET /api/v1/admin/pools` | `operator+` | 资源池汇总列表（只读；变更仅输出 CLI 模板） |
| `GET /api/v1/admin/pools/{poolId}/slots` | `operator+` | 槽位列表（状态、`generation`、租约、复位耗时，只读） |
| `GET /api/v1/admin/leases` | `operator+` | 跨云租约对账与孤儿检测清单（只读） |

#### G. Admin — Assets（环境资产）
| Method & Path | 权限 | 说明 |
| :--- | :--- | :--- |
| `GET /api/v1/admin/assets/templates` | `author+` | `EnvironmentTemplate` 资产库列表与拓扑/安全扫描结果 |
| `GET /api/v1/admin/assets/catalogs` | `author+` | 版本化 `CapabilityCatalog` 列表；支持 `?diff=v1,v2` 对比 |
| `POST /api/v1/admin/assets/catalogs/validate` | `admin` | 按 `catalog.schema.json` 校验新版本草稿 |
| `POST /api/v1/admin/assets/locks/verify` | `author+` | 复验指定 Task/Job 的 `cis.lock.yaml` 递归 SHA-256 摘要 |
| `GET /api/v1/admin/assets/managed-templates` | `operator+` | P1 受管模板 `SHA256SUMS.json` 与镜像 `@sha256` 门禁状态 |
| `GET /api/v1/admin/assets/fixtures` | `author+` | Fixtures 摘要与引用清单 |
| `GET /api/v1/admin/assets/npc-policies` | `author+` | NPC 策略与桌面 `apps` 清单 |

#### H. Admin — Identities & Security
| Method & Path | 权限 | 说明 |
| :--- | :--- | :--- |
| `GET /api/v1/admin/identities/directories` | `operator+` | `platform-managed` 组织目录与 `ResourceGrants` 列表 |
| `GET /api/v1/admin/identities/account-pools` | `operator+` | `environment-owned` 外部测试账号池脱敏槽位与撤权/冷却态 |
| `POST /api/v1/admin/identities/leases/{leaseId}/revoke` | `operator+` | 手动触发全端撤权并核验旧会话失效（必填 `reason`） |
| `GET /api/v1/admin/identities/preflight-events` | `researcher+` | 启动前 `preflight` 权限漂移拦截日志 |
| `GET /api/v1/admin/security/oidc` | `operator+` | OIDC Issuers（脱敏）、JWKS 刷新态与 `rbac.json` 策略视图 |
| `GET /api/v1/admin/security/certs` | `operator+` | mTLS 证书有效期、热重载计数与轮换向导状态 |

#### I. Admin — Control Plane & Observability
| Method & Path | 权限 | 说明 |
| :--- | :--- | :--- |
| `GET /api/v1/admin/control-plane/status` | `operator+` | 健康态、运行模式、Leader 租约、`fencing_token`、PG Schema 版本 |
| `POST /api/v1/admin/control-plane/mode` | `operator+` / `admin` | 切换 `active / drain / read_only`（必填 `reason`；见第 5 节增量说明） |
| `GET /api/v1/admin/control-plane/unknown-runs` | `operator+` | 列出 `unknown` 运行与 `pending_operations` 明细 |
| `POST /api/v1/admin/control-plane/unknown-runs/{runKey}/reconcile` | `operator+` | 仅支持“只读探测确认无残留 → 推进 `cleaning(result=failed)`”，**永不重发创建** |
| `GET /api/v1/admin/control-plane/cleanup-audits` | `operator+` | 分页查询 `cleanup_audits` 及六重防误删逐项检查结果 |
| `GET /api/v1/admin/control-plane/metrics` | `operator+` | 聚合解析 `9090 /metrics` 全部指标与 15 条告警规则实时状态 |

#### J. Admin — Analytics
| Method & Path | 权限 | 说明 |
| :--- | :--- | :--- |
| `GET /api/v1/admin/analytics/rollout-cost` | `operator+` / `researcher+` | 聚合 `cis_harbor/usage.py` 数据，按 Provider / `fresh vs pool` 返回各阶段耗时与 `seconds_per_rollout` |

---

## 5. 与现有 P1 Control Plane 的最小增量对接说明

为遵循“不破坏现有 `8443` 严格兼容契约”的原则，明确区分 **零改动直接可用** 与 **后续增量可选接口**：

| 能力 | 对接方式 | 是否需改 P1 Control Plane |
| :--- | :--- | :---: |
| 提交 / 查单 / 取消 Run | 直接透传现有 `8443` `POST/GET/DELETE /runs/{key}`（携带用户 OIDC Token） | 否 |
| Run 列表、筛选、`unknown` 列表、`pending_operations`、`cleanup_audits`、`evidence_records` | BFF 通过独立只读 PostgreSQL 角色查询 `cis_control` Schema | 否（仅新增只读 DB 角色与授权 SQL） |
| 探针、Leader 租约、证书到期、OIDC JWKS、21+ 项指标 | BFF 在集群内抓取 `9090` `/healthz`、`/readyz`、`/metrics` 并脱敏聚合 | 否 |
| Tasks / Templates / Catalogs / Locks / BatchPlanner | 直接扫描资产仓或 OCI/Git 只读源，复用 `cis-harbor-framework` Python 包 | 否 |
| 托管模式动态切换（`active/drain/read_only`） | MVP 期通过 Helm/ConfigMap 变更或运维工单执行；Live 期可选在 `control-plane` 增加受独立管理员角色保护的内部控制端点或 `control_metadata` 期望态字段 | 是（P1 阶段小增量） |
| `unknown` 人工对账收尾 & Pool 槽位/账号池写操作 | 需在控制面/资源管理器新增带 `fencing_token` 与审计日志的受控管理端点（BFF 绝不直写 DB） | 是（P1/P2 阶段小增量） |

---

## 6. 测试与验证门禁（进入编码后执行）

1. **契约一致性门禁**：CI 校验 `contracts/openapi.yaml` 合法，并自动比对 `contracts/generated/api.ts` 无未提交漂移。
2. **BFF 单元测试与安全对抗测试（`pytest`）**：
   - 验证跨 `owner` 查询返 `404`、低权限角色访问 `/api/v1/admin/*` 返 `403`。
   - 验证 `POST /api/v1/runs/{key}` 忽略请求体自报 `owner` 字段。
   - 验证所有 API 响应 JSON 与错误堆栈不含 `dsn`、`put_url`、`get_url`、`access_key`、`secret_key`、`Bearer `、`PRIVATE KEY`。
   - 验证 `POST /api/v1/calibration/compare` 在两侧 `preflight` 不一致时返回 `422` 阻断。
   - 验证 `local_workspace` 模式扫描 `../cis-harbor-environments` 全量真实 YAML 无解析异常。
3. **前端单元测试（`vitest`）**：验证 4 类终态分账计算、9 态状态机操作禁用逻辑、`BatchPlanner` 硬门禁提示与 `unknown` 对账台无重放按钮断言。
4. **端到端测试（`Playwright`）**：
   - 正向链路：Hub 首页 → 筛选 `L3` → Task 详情切换 5 个 Tab（含 Proxy 拓扑）→ BatchPlanner 预检导出 `job.yaml` → Evidence Inspector 查看脱敏证据 → Admin 查看 Providers / Pool Slots / Managed Templates / Metrics。
   - 负向链路：确认 DOM 与网络抓包零敏感凭据；确认 `viewer` 角色无法访问 `/admin/*`；确认篡改证据状态显示 `BLOCKED` 而非 `0 分`。
