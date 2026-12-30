# CIS Harbor Console

CIS Harbor 的前端展现门户（**Hub**）与平台管理后台（**Admin Console**）独立仓库（与 `cis-harbor-framework`、`cis-harbor-environments`、`cis-harbor-deploy`、`cis-harbor-bytedance` 平级）。

> **当前阶段**：设计评审阶段（PRD + 页面原型说明 + 技术设计与 API 契约）。按评审确认结果，**待文档确认后再启动 `web/` 与 `bff/` 编码实现**。

## 定位与架构原则

- **定位与评审已拍板原则**：
  - 云中立、脱离内部 TCE 可 100% 独立运行；企业私有 Provider 仅通过外部插件注册挂载。
  - **Hub 展现面向用户**：三层边界（`Hub / Project / Platform Admin`），使用 **`开源基准` / `自研基准`**、**CIS 业务域（`差旅 / People / 审批 / 财务 / 采购 / 职场服务 / 合同 / 法务` + `通用 / 开源`）**、**`仿真环境` / `影子环境` / `企业环境`** 资产分类与自定义标签（不暴露 `L0–L5` 内部等级，移除 `Suite` 统一为 `Datasets`）；内置可视化 `cis.yaml` 编辑 + Lint 向导、**ATIF 轨迹回放器（含桌面关键帧）**、**Task 文件树/版本 Diff/质检 Rubric 报告**、双层榜单（**`Agent×Model` + `Pass@k` CI + 帕累托前沿图**）、**Job A/B 回归对比**、**`blind-eval` 防泄露**、**Oracle/No-op Canary 健康徽章**、**内置文档 & 参数化 CLI 工作台**与 **`?embed=1` 嵌入视图**。
  - **Admin 管理后台严格只读**：纳管 **6 大标准资源类**、**Agent / 被测模型 / 锁定 NPC 模型注册表**与 **Project 配额及云费用治理**；所有变更统一通过受控 CLI / 审批工单执行。

## 交互式 Mock 原型体验（无需安装 Node.js）

在进入正式 `React + TypeScript + Vite` 工程编码前，可先启动零依赖本地原型体验完整 **Hub 展现门户 + Admin 管理后台** 交互（自动只读加载平级 `../cis-harbor-environments` 的真实题包与模板）：

```sh
python3 prototype/serve.py
# 打开 http://127.0.0.1:4173/#/hub
```

配套操作路径与待探讨问题见 **[USE_CASES.md](docs/USE_CASES.md)**。

## 文档导航

1. **[产品需求与页面原型设计（CONSOLE_PRD.md）](docs/CONSOLE_PRD.md)**
   - 角色权限矩阵与双模式信息架构（Hub 展现门户 / Admin 管理后台）
   - 前台展现页（参考 Harbor Hub：L0–L5 阶梯、Tasks/Datasets 注册中心、四类终态分账榜单、Runs/证据/检查点、BatchPlanner 预检器、L5 语义校准 Diff）
   - 管理后台（异构 Provider 与资源池、环境资产与门禁、双模式 IAM 与账号池、P1 控制面运维与六重清理审计、RL 有效采样成本分析）
   - 其他高价值能力建议与分期落地路线图（MVP / P1 / P2）
2. **[技术设计与 API 契约（TECHNICAL_DESIGN.md）](docs/TECHNICAL_DESIGN.md)**
   - 总体架构（`React + TypeScript + Vite` 前端 + `Python 3.12` BFF）
   - 零信任安全边界（OIDC PKCE + HttpOnly Cookie、PG 只读角色、`8443` 透传鉴权）
   - 完整 REST / SSE API 契约与核心 TypeScript DTO
   - 与现有 P1 Control Plane 的最小增量对接说明与验证门禁
3. **[核心操作 Use Cases 与探讨议题（USE_CASES.md）](docs/USE_CASES.md)**
   - 按任务作者 / 算法评测工程师 / 平台运维管理员拆解核心操作链路与待探讨完善点
4. **[领域实体模型与全量 Workflow 蓝图（DOMAIN_AND_WORKFLOWS.md）](docs/DOMAIN_AND_WORKFLOWS.md)**
   - 5 层 18 实体正交模型（含 ER 图与不变量矩阵）及 12 条端到端 Workflow 的断点反思与落地优化

## 目录结构

```text
cis-harbor-console/
├── README.md
├── Dockerfile                  # 非 root (65532) python:3.12-slim 容器镜像
├── .github/workflows/          # GitHub Actions CI/CD（脱敏、单测、构建、推送）
├── prototype/                  # 零依赖交互式原型（serve.py + static/ ES-Module SPA）
├── tests/                      # 零依赖 stdlib 单元/冒烟测试
├── docs/
│   ├── CONSOLE_PRD.md          # 产品需求、信息架构与页面原型说明
│   ├── TECHNICAL_DESIGN.md     # 架构、技术选型、安全边界与 BFF API 契约
│   ├── USE_CASES.md            # 核心操作 Use Cases 与验收路径
│   └── DOMAIN_AND_WORKFLOWS.md # 5 层 18 实体模型与 12 条端到端 Workflow
├── deploy/
│   ├── README.md               # VKE / TCE 容器构建与 Helm 部署指南
│   └── helm/cis-harbor-console # 云中立、最小权限加固 Helm Chart
├── web/                        # [后续演进] React 19 + TypeScript + Vite 6 前端工程
├── bff/                        # [后续演进] Python 3.12 BFF（Workspace / PG RO / P1 代理）
└── contracts/                  # [后续演进] OpenAPI 3.1 与生成的前端 TS 类型定义
```

## 容器化构建与 VKE / TCE Helm 部署

- 容器镜像：[Dockerfile](Dockerfile)（非 root `65532:65532`、`BIND_HOST=0.0.0.0`、内建 `/healthz` 与 `/readyz` 探针）
- Helm Chart：[deploy/helm/cis-harbor-console/](deploy/helm/cis-harbor-console/)（含 Deployment、Service、Ingress、NetworkPolicy、PDB）
- 部署步骤与示例：[deploy/README.md](deploy/README.md)

```sh
python3 -m unittest discover -s tests -v
docker build --platform linux/amd64 -t cis-harbor-console:dev .
helm template cis-harbor-console deploy/helm/cis-harbor-console -n cis-console
```

## 本地前置依赖（进入正式 React/BFF 编码阶段后）

- **前端（`web/`）**：Node.js 20 LTS（当前开发机尚未安装，编码前需安装或使用 CI 容器构建）+ `pnpm` 9+（或 `npm` 10+）
- **后端（`bff/`）**：Python 3.12（本机已通过 `uv` 就绪）
- **本地联调模式**：规划支持 `Workspace-Backed Local Dev Mode`，直接扫描平级 `../cis-harbor-environments` 与 `../cis-harbor-framework` 的真实题包、模板、能力目录与 `usage`/`planning` 数据结构，无需真实 VKE / RDS 即可启动完整交互验收。

## 关联上位宪法文档（同级工作区）

- `../docs/PRODUCT.md`
- `../docs/DESIGN.md`
- `../docs/SECURITY.md`
- `../docs/SPEC_LADDER.md`
- `../docs/YAML_SPEC.md`
- `../cis-harbor-deploy/control-plane/CONTRACT.md`
