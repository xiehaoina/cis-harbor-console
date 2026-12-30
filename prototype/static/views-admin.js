// CIS Harbor Admin Console — STRICTLY READ-ONLY governance & CLI/Runbook generator views.
// Zero browser-side mutations to production cluster/ledger/account pools; includes Tenant Quotas & Cloud Costs.

import {
  escapeHtml,
  renderBadge,
  renderDigest,
  renderRolloutCostBars,
  renderTopologySvg,
  stateBadgeVariant,
  openDrawer,
  openModal,
  showToast,
} from "./components.js";
import { hasRole, ENV_ASSET_CATEGORIES, getEnvAssetCategoryMeta } from "./data.js";

function renderForbidden(requiredRole, currentRole) {
  return `<div class="empty-state">
    <div class="big-icon">🔒</div>
    <h2>403 Forbidden · Fail-Closed RBAC 拦截</h2>
    <p>当前角色 <code>${escapeHtml(currentRole)}</code> 无权访问该管理模块（需要 <code>${escapeHtml(requiredRole)}+</code> 权限）。</p>
    <p class="small muted">提示：可在顶部栏切换角色体验不同 RBAC 视图边界。</p>
  </div>`;
}

function openCliRunbookModal(title, description, cliText, checklist = []) {
  const chkHtml = checklist.length
    ? `<div style="margin-bottom:12px"><div class="xs bold muted" style="margin-bottom:6px">执行前人工核对清单（只读指引）</div>${checklist
        .map((c) => `<div class="small" style="margin-bottom:4px">☐ ${escapeHtml(c)}</div>`)
        .join("")}</div>`
    : "";
  openModal(
    title,
    `<div class="callout callout-info"><span>🔒</span><div><strong>只读治理边界：</strong>Admin Console 不直接发起写操作，请复制以下命令在受控终端或审批工单中执行。</div></div>
     <p class="small text-secondary">${escapeHtml(description)}</p>
     ${chkHtml}
     <div class="code-panel-header"><span>cli / ticket snippet</span><span>只读复制</span></div>
     <pre class="code-block" style="white-space:pre-wrap;word-break:break-all">${escapeHtml(cliText)}</pre>`,
    `<button class="btn" id="m-close">关闭</button><button class="btn btn-primary" id="m-copy">复制命令 / 工单</button>`,
    (root, close) => {
      root.querySelector("#m-close").addEventListener("click", close);
      root.querySelector("#m-copy").addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(cliText);
          showToast("已复制 CLI 命令 / 工单模板", "ok");
        } catch {
          showToast("请手动选中上方命令复制", "info");
        }
        close();
      });
    }
  );
}

export function renderAdminOverviewPage(state, container, ctx) {
  if (!hasRole(state.ui.role, "author")) {
    container.innerHTML = renderForbidden("author", state.ui.role);
    return;
  }
  const firingAlerts = state.controlPlane.alerts.filter((a) => a.state === "firing");
  const badProviders = state.providers.filter((p) => p.health !== "healthy" || p.availableUnits === 0);
  const overBudgetTenants = state.tenants.filter((t) => t.monthUsed >= t.monthBudget);
  const unknownRuns = state.runs.filter((r) => r.state === "unknown");

  const triageItems = [
    ...overBudgetTenants.map((t) => ({
      sev: "P0",
      cat: "预算/配额",
      title: `项目 ${t.id} 已超月预算（￥${t.monthUsed} / ￥${t.monthBudget}）`,
      detail: `日消耗 ￥${t.costToday} / ￥${t.dailyBudget}，远程新 Run 提交将被提示限流。`,
      route: "#/admin/tenants",
      cli: `# 申请调高项目 ${t.id} 月预算或调整云桌面空闲回收阈值\n# helm upgrade cis-harbor-control --set tenants.${t.id}.monthBudget=${t.monthBudget + 2000}`,
    })),
    ...unknownRuns.map((r) => ({
      sev: "P0",
      cat: "控制面/对账",
      title: `运行 ${r.runKey} 处于 unknown 未决状态`,
      detail: `Fail-Closed 已阻断新单入队；严禁直接重派创建，请先执行只读对账。`,
      route: "#/admin/control-plane",
      cli: `cis-harbor-control reconcile-run --run-key ${r.runKey} --readonly\nkubectl get job,pod -n p0-worker -l cis-harbor.io/run-key=${r.runKey}`,
    })),
    ...badProviders.map((p) => ({
      sev: p.availableUnits === 0 ? "P0" : "P1",
      cat: "资源载体",
      title: `Provider ${p.providerRef} 状态 ${p.health}（可用 ${p.availableUnits}/${p.totalUnits}）`,
      detail: `观测：${p.observedAt} · 决策提示：${p.decisionHint}`,
      route: "#/admin/providers",
      cli: `cis-harbor-control inspect-provider ${p.providerRef}\ncis-harbor-control refresh-capacity --provider ${p.providerRef}`,
    })),
    ...firingAlerts.slice(0, 4).map((a) => ({
      sev: a.severity === "critical" ? "P0" : "P1",
      cat: "系统告警",
      title: a.name,
      detail: a.runbook,
      route: "#/admin/control-plane",
      cli: `# 告警核查表达式：${a.expr}\ncis-harbor-control check-certs\ncis-harbor-control status`,
    })),
  ];

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">平台值班总览（Admin Triage · 只读）</h1>
        <p class="page-subtitle">一屏聚合跨项目 P0/P1 急事（告警、异常资源、超预算项目、unknown 未决运行），每条直达处置 CLI 模板。</p>
      </div>
      <div class="header-actions">
        <button class="btn btn-sm" data-nav="#/admin/providers">查看全部资源</button>
        <button class="btn btn-sm btn-primary" data-nav="#/admin/control-plane">进入控制面审计</button>
      </div>
    </div>

    <div class="grid grid-4" style="margin-bottom:16px">
      <div class="kpi-card"><div class="kpi-label">触发中告警</div><div class="kpi-value ${firingAlerts.length ? "danger" : "ok"}">${firingAlerts.length}</div><div class="kpi-foot">含 critical / warning</div></div>
      <div class="kpi-card"><div class="kpi-label">异常 / 零余量载体</div><div class="kpi-value ${badProviders.length ? "warn" : "ok"}">${badProviders.length}</div><div class="kpi-foot">共 ${state.providers.length} 个 Provider</div></div>
      <div class="kpi-card"><div class="kpi-label">超预算 Project</div><div class="kpi-value ${overBudgetTenants.length ? "danger" : "ok"}">${overBudgetTenants.length}</div><div class="kpi-foot">共 ${state.tenants.length} 个项目</div></div>
      <div class="kpi-card"><div class="kpi-label">unknown 未决运行</div><div class="kpi-value ${unknownRuns.length ? "warn" : "ok"}">${unknownRuns.length}</div><div class="kpi-foot">严禁盲目重放创建</div></div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="card-header">
        <h3 class="card-title">今日待处理事项（按严重度排序 · ${triageItems.length} 项）</h3>
        ${renderBadge("只读观测 · CLI 处置", "indigo")}
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>级别</th><th>分类</th><th>问题摘要</th><th>处置建议</th><th>操作</th></tr></thead>
          <tbody>
            ${triageItems
              .map(
                (it, idx) => `<tr class="${it.sev === "P0" ? "row-danger" : "row-warn"}">
                  <td>${renderBadge(it.sev, it.sev === "P0" ? "danger" : "warn", true)}</td>
                  <td>${renderBadge(it.cat, "slate")}</td>
                  <td class="bold small">${escapeHtml(it.title)}</td>
                  <td class="xs text-secondary">${escapeHtml(it.detail)}</td>
                  <td style="white-space:nowrap">
                    <button type="button" class="btn btn-sm btn-primary" data-triage-cli="${idx}">查看处置 CLI</button>
                    <button type="button" class="btn btn-sm" data-nav="${it.route}">详情 →</button>
                  </td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h3 class="card-title">5 层领域实体健康快照</h3><span class="xs muted">对应 docs/DOMAIN_AND_WORKFLOWS.md</span></div>
      <div class="card-body">
        <div class="grid grid-5">
          <div class="kpi-card"><div class="kpi-label">L1 组织治理</div><div class="kpi-value" style="font-size:18px">${state.tenants.length} Projects</div><div class="kpi-foot">${overBudgetTenants.length} 超预算</div></div>
          <div class="kpi-card"><div class="kpi-label">L2 内容资产</div><div class="kpi-value" style="font-size:18px">${state.tasks.length} Tasks</div><div class="kpi-foot">${state.suites.length} Datasets · 8 域</div></div>
          <div class="kpi-card"><div class="kpi-label">L3 环境与对象</div><div class="kpi-value" style="font-size:18px">${state.templates.length} Templates</div><div class="kpi-foot">${state.agentModelRegistry.harnesses.length} Harness</div></div>
          <div class="kpi-card"><div class="kpi-label">L4 执行与证据</div><div class="kpi-value" style="font-size:18px">${state.jobs.length} Jobs / ${state.runs.length} Runs</div><div class="kpi-foot">${unknownRuns.length} unknown</div></div>
          <div class="kpi-card"><div class="kpi-label">L5 算力底座</div><div class="kpi-value" style="font-size:18px">${state.providers.length} Providers</div><div class="kpi-foot">${state.poolSlots.length} 槽位</div></div>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll("[data-triage-cli]").forEach((b) =>
    b.addEventListener("click", () => {
      const item = triageItems[Number(b.dataset.triageCli)];
      if (!item) return;
      openCliRunbookModal(
        `处置 CLI · ${item.title}`,
        item.detail,
        item.cli,
        ["确认当前连接的环境（Env）与集群命名空间正确", "核实是否影响在途评测任务", "执行后返回 Admin 值班总览确认指标恢复"]
      );
    })
  );
}

export function renderProvidersPage(state, container, ctx) {
  if (!hasRole(state.ui.role, "author")) {
    container.innerHTML = renderForbidden("author", state.ui.role);
    return;
  }
  const healthy = state.providers.filter((p) => p.health === "healthy").length;
  const stale = state.providers.filter((p) => p.health === "stale").length;
  const emptyCap = state.providers.filter((p) => p.availableUnits === 0).length;
  const classFilter = state.ui.providerClassFilter || "ALL";
  const classes = [
    { id: "ALL", label: `全部 (${state.providers.length})` },
    { id: "container_k8s", label: "容器与 K8s" },
    { id: "sandbox", label: "轻量沙箱池" },
    { id: "vm_desktop", label: "云桌面 VM" },
    { id: "shadow_gateway", label: "仿真与影子网关" },
    { id: "identity_pool", label: "身份与账号池" },
    { id: "storage_archive", label: "存储与归档" },
  ];
  const visibleProviders = state.providers.filter((p) => classFilter === "ALL" || p.classGroup === classFilter);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">6 大标准资源全景管理（只读）</h1>
        <p class="page-subtitle">统一细化纳管容器/K8s、轻量沙箱池、云桌面 VM、仿真与影子网关、身份账号池及对象存储归档。</p>
      </div>
    </div>

    <div class="grid grid-4" style="margin-bottom:16px">
      <div class="kpi-card"><div class="kpi-label">纳管资源实例总数</div><div class="kpi-value">${state.providers.length}</div><div class="kpi-foot">覆盖 6 大标准资源类</div></div>
      <div class="kpi-card"><div class="kpi-label">健康可用</div><div class="kpi-value ok">${healthy}</div><div class="kpi-foot">能力声明匹配</div></div>
      <div class="kpi-card"><div class="kpi-label">容量报告过期 (refresh)</div><div class="kpi-value ${stale ? "warn" : "ok"}">${stale}</div><div class="kpi-foot">过期绝不视作可用</div></div>
      <div class="kpi-card"><div class="kpi-label">容量归零 (Fail-Fast)</div><div class="kpi-value ${emptyCap ? "danger" : "ok"}">${emptyCap}</div><div class="kpi-foot">缺额立即拒单不排队</div></div>
    </div>

    <div class="tag-row" style="margin-bottom:12px">
      ${classes.map((c) => `<button type="button" class="btn btn-sm ${classFilter === c.id ? "btn-primary" : ""}" data-pclass="${c.id}">${escapeHtml(c.label)}</button>`).join("")}
    </div>

    <div class="card table-wrap">
      <table class="data-table">
        <thead>
          <tr><th>资源 Ref</th><th>类型 / 来源</th><th>区域</th><th>渠道 / 特性</th><th>Reuse / Fork</th><th>动态容量 (CapacityReport)</th><th>健康态</th><th>细化配置</th></tr>
        </thead>
        <tbody>
          ${visibleProviders
            .map((p) => {
              const pct = Math.round((p.availableUnits / Math.max(p.totalUnits, 1)) * 100);
              const meterCls = p.availableUnits === 0 ? "danger" : p.health === "stale" ? "warn" : "ok";
              return `<tr class="${p.health === "stale" ? "row-warn" : p.availableUnits === 0 ? "row-danger" : ""}">
                <td><strong class="font-mono">${escapeHtml(p.providerRef)}</strong><div class="xs muted font-mono">${escapeHtml(p.deploymentDigest)}</div></td>
                <td>${renderBadge(p.kind, "indigo", true)} ${p.pluginSource === "extension" ? renderBadge("外部插件", "slate") : ""}</td>
                <td class="font-mono xs">${escapeHtml(p.region)}<div class="muted">${escapeHtml(p.resourceClass)}</div></td>
                <td class="xs">
                  <div class="tag-row" style="margin-bottom:3px">${p.channels.map((c) => renderBadge(c, "primary", true)).join("")}</div>
                  <div class="muted font-mono">${p.features.slice(0, 4).join(", ")}${p.features.length > 4 ? "…" : ""}</div>
                </td>
                <td>
                  <div class="tag-row">
                    ${renderBadge(p.reuseCap, p.reuseCap === "pool" ? "indigo" : "slate", true)}
                    ${renderBadge(p.checkpointExact ? "exact ✓" : "fresh", p.checkpointExact ? "ok" : "warn", true)}
                  </div>
                </td>
                <td style="min-width:155px">
                  <div style="display:flex;justify-content:space-between" class="xs font-mono">
                    <strong>${p.availableUnits} / ${p.totalUnits}</strong>
                    <span class="muted">${escapeHtml(p.observedAt)}</span>
                  </div>
                  <div class="meter" style="margin:4px 0"><div class="meter-fill ${meterCls}" style="width:${pct}%"></div></div>
                  <div class="xs font-mono muted">decision: ${escapeHtml(p.decisionHint)}</div>
                </td>
                <td>${renderBadge(p.health, stateBadgeVariant(p.health), true)}</td>
                <td><button class="btn btn-sm" data-prov-detail="${p.providerRef}">详情</button></td>
              </tr>`;
            })
            .join("")}
        </tbody>
      </table>
    </div>
  `;

  container.querySelectorAll("[data-pclass]").forEach((btn) =>
    btn.addEventListener("click", () => {
      state.ui.providerClassFilter = btn.dataset.pclass;
      ctx.render();
    })
  );
  container.querySelectorAll("[data-prov-detail]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const p = state.providers.find((x) => x.providerRef === btn.dataset.provDetail);
      if (!p) return;
      const cfgRows = Object.entries(p.detailedConfig || {})
        .map(([k, v]) => `<tr><td class="font-mono xs muted">${escapeHtml(k)}</td><td class="font-mono xs bold">${escapeHtml(String(v))}</td></tr>`)
        .join("");
      openDrawer(
        `资源细化配置（只读）· ${p.providerRef}`,
        `<div class="field-group"><span class="muted small">静态能力 Features：</span><div class="tag-row" style="margin-top:6px">${p.features.map((f) => renderBadge(f, "info", true)).join("")}</div></div>
         <div class="field-group"><span class="muted small">细化资源参数（规格 / 隔离 / 成本守卫）：</span>
           <div class="card table-wrap" style="margin-top:6px"><table class="data-table"><tbody>${cfgRows || "<tr><td class='muted'>—</td></tr>"}</tbody></table></div>
         </div>
         <div class="field-group"><span class="muted small">部署摘要：</span><div style="margin-top:4px">${renderDigest(p.deploymentDigest)}</div></div>
         <div class="field-group"><span class="muted small">近 24h InsufficientCapacityError 次数：</span><strong class="font-mono">${p.insuff24h}</strong></div>
         <div class="code-panel-header"><span>只读容量探测 CLI</span></div>
         <pre class="code-block">harbor-env capacity --provider ${p.providerRef} --region ${p.region}</pre>`
      );
    })
  );
}

export function renderPoolsPage(state, container) {
  if (!hasRole(state.ui.role, "operator")) {
    container.innerHTML = renderForbidden("operator", state.ui.role);
    return;
  }
  const counts = state.poolSlots.reduce((acc, s) => ((acc[s.state] = (acc[s.state] || 0) + 1), acc), {});

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">资源池槽位与 Generation 管理（只读）</h1>
        <p class="page-subtitle">实时观测池化槽位代次与隔离态；隔离 / 排空 / 恢复仅提供受控 CLI 命令模板与检查清单。</p>
      </div>
    </div>

    <div class="grid grid-5" style="margin-bottom:16px">
      <div class="kpi-card"><div class="kpi-label">总槽位</div><div class="kpi-value">${state.poolSlots.length}</div></div>
      <div class="kpi-card"><div class="kpi-label">Idle</div><div class="kpi-value ok">${counts.idle || 0}</div></div>
      <div class="kpi-card"><div class="kpi-label">Leased</div><div class="kpi-value">${counts.leased || 0}</div></div>
      <div class="kpi-card"><div class="kpi-label">Quarantined</div><div class="kpi-value warn">${counts.quarantined || 0}</div></div>
      <div class="kpi-card"><div class="kpi-label">Draining</div><div class="kpi-value">${counts.draining || 0}</div></div>
    </div>

    <div class="card table-wrap">
      <table class="data-table">
        <thead>
          <tr><th>Slot ID</th><th>所属池 / Provider</th><th>状态</th><th>Generation</th><th>当前绑定 / 租期</th><th>最近复位耗时</th><th>原因 / 备注</th><th>运维命令</th></tr>
        </thead>
        <tbody>
          ${state.poolSlots
            .map(
              (s) => `<tr class="${s.state === "quarantined" ? "row-warn" : ""}">
                <td class="font-mono bold">${escapeHtml(s.slotId)}</td>
                <td class="xs font-mono">${escapeHtml(s.poolId)}<div class="muted">${escapeHtml(s.providerRef)}</div></td>
                <td>${renderBadge(s.state, stateBadgeVariant(s.state), true)}</td>
                <td class="font-mono bold">#${s.generation}</td>
                <td class="font-mono xs">${escapeHtml(s.trialId)}<div class="muted">${escapeHtml(s.leaseRemaining)}</div></td>
                <td class="font-mono xs">${s.lastResetSec !== null ? `${s.lastResetSec}s` : `<span style="color:var(--danger)">timeout</span>`}</td>
                <td class="xs text-secondary">${escapeHtml(s.reason || "—")}</td>
                <td>
                  ${s.state === "idle" ? `<button class="btn btn-sm" data-slot-cli="quarantine" data-slot-id="${s.slotId}">查看隔离 CLI</button>` : ""}
                  ${s.state === "leased" ? `<button class="btn btn-sm" data-slot-cli="drain" data-slot-id="${s.slotId}">查看排空 CLI</button>` : ""}
                  ${s.state === "quarantined" ? `<button class="btn btn-sm" data-slot-cli="restore" data-slot-id="${s.slotId}">查看恢复 CLI & 检查单</button>` : ""}
                </td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;

  container.querySelectorAll("[data-slot-cli]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const s = state.poolSlots.find((x) => x.slotId === btn.dataset.slotId);
      const op = btn.dataset.slotCli;
      if (!s) return;
      const cmd = `cis-harbor-pool slot ${op} --pool ${s.poolId} --slot ${s.slotId} --expected-gen ${s.generation} --reason "<审批工单号/原因>"`;
      const checks =
        op === "restore"
          ? [
              `旧代租约 (Gen #${s.generation}) 已全部撤销`,
              "确认无在途迟到写入",
              "业务初态基线已恢复并回读一致",
              "隔离探针校验通过",
            ]
          : [];
      openCliRunbookModal(`槽位 ${op} 命令模板 · ${s.slotId}`, `目标池：${s.poolId}（当前 Generation #${s.generation}）`, cmd, checks);
    })
  );
}

export function renderLeasesPage(state, container) {
  if (!hasRole(state.ui.role, "operator")) {
    container.innerHTML = renderForbidden("operator", state.ui.role);
    return;
  }
  const activeCount = state.leases.filter((l) => l.status === "active").length;
  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">跨云租约与孤儿资源巡检（只读）</h1>
        <p class="page-subtitle">只读对账视图：清理必须通过控制面六重归属校验流程，严禁盲删。</p>
      </div>
    </div>
    <div class="grid grid-4" style="margin-bottom:16px">
      <div class="kpi-card"><div class="kpi-label">活跃租约</div><div class="kpi-value">${activeCount}</div></div>
      <div class="kpi-card"><div class="kpi-label">回收中 (releasing)</div><div class="kpi-value warn">${state.leases.filter((l) => l.status === "releasing").length}</div></div>
      <div class="kpi-card"><div class="kpi-label">孤儿资源数</div><div class="kpi-value ok">0</div><div class="kpi-foot">目标恒为 0</div></div>
      <div class="kpi-card"><div class="kpi-label">归属校验一致率</div><div class="kpi-value ok">100%</div></div>
    </div>
    <div class="card table-wrap">
      <table class="data-table">
        <thead><tr><th>Lease ID</th><th>底层资源</th><th>Provider</th><th>关联 Run</th><th>Generation</th><th>状态 / 剩余租期</th><th>归属校验</th></tr></thead>
        <tbody>
          ${state.leases
            .map(
              (l) => `<tr>
                <td class="font-mono bold">${escapeHtml(l.leaseId)}</td>
                <td class="font-mono small">${escapeHtml(l.resource)}</td>
                <td class="font-mono xs">${escapeHtml(l.provider)}</td>
                <td><a href="#/hub/runs/${l.runKey}" class="font-mono">${escapeHtml(l.runKey)}</a></td>
                <td class="font-mono">#${l.generation}</td>
                <td>${renderBadge(l.status, stateBadgeVariant(l.status), true)} <span class="xs muted font-mono">${escapeHtml(l.expiresIn)}</span></td>
                <td>${l.ownerMatch ? renderBadge("匹配 ✓", "ok") : renderBadge("异常", "danger")}</td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

export function renderTenantsPage(state, container) {
  if (!hasRole(state.ui.role, "researcher")) {
    container.innerHTML = renderForbidden("researcher", state.ui.role);
    return;
  }
  const totalToday = state.tenants.reduce((s, t) => s + t.costToday, 0);
  const totalMonthUsed = state.tenants.reduce((s, t) => s + t.monthUsed, 0);
  const totalMonthBudget = state.tenants.reduce((s, t) => s + t.monthBudget, 0);
  const totalVmUsed = state.tenants.reduce((s, t) => s + t.vmUsed, 0);
  const totalVmLimit = state.tenants.reduce((s, t) => s + t.vmLimit, 0);
  const overBudget = state.tenants.filter((t) => t.monthUsed >= t.monthBudget).length;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Project 配额与云资源费用治理（只读）</h1>
        <p class="page-subtitle">跨 Project（对应后端 tenant）并发配额、允许 Provider 白名单、云桌面按量计费预算与空闲自动回收阈值监控。</p>
      </div>
    </div>

    <div class="grid grid-4" style="margin-bottom:16px">
      <div class="kpi-card"><div class="kpi-label">纳管租户数</div><div class="kpi-value">${state.tenants.length}</div><div class="kpi-foot">${overBudget ? `${overBudget} 个租户触达月预算上限` : "全部在预算内"}</div></div>
      <div class="kpi-card"><div class="kpi-label">今日估算总费用</div><div class="kpi-value">￥${totalToday.toFixed(1)}</div><div class="kpi-foot">含云桌面 / K8s / EIP / TOS</div></div>
      <div class="kpi-card"><div class="kpi-label">月度预算消耗水位</div><div class="kpi-value ${totalMonthUsed / totalMonthBudget > 0.8 ? "warn" : "ok"}">${Math.round((totalMonthUsed / totalMonthBudget) * 100)}%</div><div class="kpi-foot">￥${totalMonthUsed.toLocaleString()} / ￥${totalMonthBudget.toLocaleString()}</div></div>
      <div class="kpi-card"><div class="kpi-label">按量云桌面活跃数</div><div class="kpi-value ${totalVmUsed / totalVmLimit > 0.8 ? "warn" : ""}">${totalVmUsed} / ${totalVmLimit}</div><div class="kpi-foot">开启空闲自动回收策略</div></div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="card-header">
        <h3 class="card-title">租户并发配额、白名单与预算水位</h3>
        ${renderBadge("变更走 GitOps / Helm 工单", "slate")}
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Tenant / 团队</th><th>并发 Run 配额</th><th>云桌面 VM 配额</th><th>允许 Provider 白名单</th><th>空闲回收 / 最大租期</th><th>今日费用 / 日预算</th><th>月度预算水位</th><th>工单</th></tr>
          </thead>
          <tbody>
            ${state.tenants
              .map((t) => {
                const mPct = Math.round((t.monthUsed / t.monthBudget) * 100);
                const over = t.monthUsed >= t.monthBudget;
                const warn = !over && mPct >= 80;
                return `<tr class="${over ? "row-danger" : warn ? "row-warn" : ""}">
                  <td><strong class="font-mono">${escapeHtml(t.id)}</strong><div class="xs muted">${escapeHtml(t.ownerTeam)}</div></td>
                  <td style="min-width:110px">
                    <div class="xs font-mono"><strong>${t.runsUsed} / ${t.runsLimit}</strong></div>
                    <div class="meter" style="margin-top:4px"><div class="meter-fill ${t.runsUsed >= t.runsLimit ? "danger" : "ok"}" style="width:${Math.min(100, Math.round((t.runsUsed / t.runsLimit) * 100))}%"></div></div>
                  </td>
                  <td class="font-mono small">${t.vmUsed} / ${t.vmLimit}</td>
                  <td><div class="tag-row">${t.providers.map((p) => renderBadge(p, "indigo", true)).join("")}</div></td>
                  <td class="font-mono xs">idle: ${t.idleTimeout}<div class="muted">max: ${t.maxLeaseSec}s</div></td>
                  <td class="font-mono xs"><strong>￥${t.costToday.toFixed(1)}</strong> / ￥${t.dailyBudget}</td>
                  <td style="min-width:140px">
                    <div style="display:flex;justify-content:space-between" class="xs font-mono">
                      <span>${mPct}%</span>
                      ${over ? renderBadge("已触顶限流", "danger") : warn ? renderBadge("预警", "warn") : ""}
                    </div>
                    <div class="meter" style="margin-top:4px"><div class="meter-fill ${over ? "danger" : warn ? "warn" : "ok"}" style="width:${Math.min(100, mPct)}%"></div></div>
                  </td>
                  <td><button class="btn btn-sm" data-tenant-ticket="${t.id}">配额工单模板</button></td>
                </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h3 class="card-title">云资源按量计费拆解（今日估算）</h3></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>计费项</th><th>参考单价</th><th>今日估算</th><th>占比</th><th>成本治理说明</th></tr></thead>
          <tbody>
            ${state.cloudPricing
              .map(
                (c) => `<tr>
                  <td class="bold small">${escapeHtml(c.item)}</td>
                  <td class="font-mono xs">${escapeHtml(c.unit)}</td>
                  <td class="font-mono bold">￥${c.today.toFixed(1)}</td>
                  <td style="min-width:120px">
                    <div class="xs font-mono">${c.sharePct}%</div>
                    <div class="meter" style="margin-top:3px"><div class="meter-fill" style="width:${c.sharePct * 2.5}%"></div></div>
                  </td>
                  <td class="xs text-secondary">${escapeHtml(c.note)}</td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelectorAll("[data-tenant-ticket]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const t = state.tenants.find((x) => x.id === btn.dataset.tenantTicket);
      if (!t) return;
      const snippet = `# Tenant 配额/预算变更工单模板 (GitOps values)\ntenants:\n  ${t.id}:\n    maxConcurrentRuns: ${t.runsLimit}\n    maxDesktopVMs: ${t.vmLimit}\n    idleRecycleTimeout: ${t.idleTimeout}\n    monthlyBudgetCNY: ${t.monthBudget}\n    allowedProviders: [${t.providers.join(", ")}]`;
      openCliRunbookModal(`配额变更工单模板 · ${t.id}`, `归属团队：${t.ownerTeam}（通过 PR / 工单审批后生效）`, snippet);
    })
  );
}

export function renderAdminAssetsPage(state, container, ctx) {
  if (!hasRole(state.ui.role, "author")) {
    container.innerHTML = renderForbidden("author", state.ui.role);
    return;
  }
  const tab = state.ui.adminAssetTab || "templates";
  const envFilter = state.ui.adminAssetEnvFilter || "ALL";
  const simCount = state.templates.filter((t) => t.envCategory === "simulation").length;
  const shdCount = state.templates.filter((t) => t.envCategory === "shadow").length;
  const entCount = state.templates.filter((t) => t.envCategory === "enterprise").length;
  const filteredTemplates = state.templates.filter((t) => envFilter === "ALL" || t.envCategory === envFilter);
  const filteredFixtures = state.fixturesAndPolicies.filter((f) => envFilter === "ALL" || f.envCategory === envFilter);
  const catBadge = (cat) => {
    const m = getEnvAssetCategoryMeta(cat);
    return renderBadge(m.label, m.variant);
  };
  let bodyHtml = "";

  const envFilterBar = `<div class="tag-row" style="margin-bottom:12px">
    <button type="button" class="btn btn-sm ${envFilter === "ALL" ? "btn-primary" : ""}" data-aenv="ALL">全部 (${state.templates.length})</button>
    <button type="button" class="btn btn-sm ${envFilter === "simulation" ? "btn-primary" : ""}" data-aenv="simulation">仿真环境 (${simCount})</button>
    <button type="button" class="btn btn-sm ${envFilter === "shadow" ? "btn-primary" : ""}" data-aenv="shadow">影子环境 (${shdCount})</button>
    <button type="button" class="btn btn-sm ${envFilter === "enterprise" ? "btn-primary" : ""}" data-aenv="enterprise">企业环境 (${entCount})</button>
  </div>`;

  if (tab === "templates") {
    bodyHtml = `${envFilterBar}<div class="card table-wrap">
      <table class="data-table">
        <thead><tr><th>Template Ref</th><th>环境分类</th><th>身份模式</th><th>Workspaces / Services</th><th>Reuse / Checkpoint</th><th>引用 Task</th><th>安全扫描</th><th>查看</th></tr></thead>
        <tbody>
          ${filteredTemplates
            .map(
              (t) => `<tr>
                <td class="font-mono bold">${escapeHtml(t.ref)} ${t.liveFromDisk ? renderBadge("磁盘实时", "ok") : ""}</td>
                <td>${catBadge(t.envCategory)}</td>
                <td>${renderBadge(t.identityMode, t.identityMode === "hybrid" ? "warn" : "slate")}</td>
                <td class="font-mono small">${t.workspaces} WS · ${t.services} SVC</td>
                <td>${renderBadge(t.reuseCap, t.reuseCap === "pool" ? "indigo" : "slate", true)} ${renderBadge(t.checkpointExact ? "exact ✓" : "no-exact", t.checkpointExact ? "ok" : "warn", true)}</td>
                <td class="font-mono">${t.usedBy}</td>
                <td>${renderBadge(t.securityScan, "ok")}</td>
                <td><button class="btn btn-sm" data-tpl-view="${t.ref}">查看 YAML & 拓扑</button></td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>`;
  } else if (tab === "catalogs") {
    bodyHtml = `
      <div class="grid grid-2" style="margin-bottom:14px">
        ${state.catalogs
          .map(
            (c) => `<div class="card">
              <div class="card-header">
                <div style="display:flex;align-items:center;gap:8px"><h3 class="card-title font-mono">${escapeHtml(c.ref)}</h3>${c.active ? renderBadge("ACTIVE", "ok") : renderBadge("历史只读", "slate")}</div>
                ${renderDigest(c.digest)}
              </div>
              <div class="card-body small">
                <div class="muted">发布日期：${c.publishedAt} · 发布人：${c.publisher}</div>
                <div style="margin-top:8px" class="tag-row">
                  ${renderBadge(`Providers: ${c.providers}`, "indigo", true)}
                  ${renderBadge(`Services: ${c.services}`, "info", true)}
                  ${renderBadge(`Harnesses: ${c.harnesses}`, "primary", true)}
                  ${renderBadge(`Identities: ${c.identities}`, "slate", true)}
                </div>
              </div>
            </div>`
          )
          .join("")}
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">版本 Diff：order-capabilities@5 vs @4</h3>${renderBadge("只读不可原地修改", "slate")}</div>
        <div class="card-body">
          <div class="code-panel-header"><span>catalog diff (sample)</span><span>schema: catalog.schema.json ✓</span></div>
          <pre class="code-block">+ providers.desktop-vm@1: { features: [..., "proxy"] }
+ providers.gymhub-windows@1: { channels: ["native"], features: [vm, windows, desktop, proxy] }
+ services.docker-kube-procurement@2: { views: ["purchase-decisions@1", "purchase-decisions@2"] }
+ harnesses."cis_harbor.harness:BuyerPolicyAgent": { channels: [native, structured, wakeup] }</pre>
        </div>
      </div>`;
  } else if (tab === "locks") {
    bodyHtml = `<div class="card">
      <div class="card-header">
        <h3 class="card-title">Asset Lock（cis.lock.yaml）与防漂移审计（只读）</h3>
        <button class="btn btn-sm btn-primary" id="verify-all-locks">运行只读摘要复验</button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Task</th><th>sourceDigest</th><th>Pins</th><th>最近校验</th><th>状态</th><th>漂移详情</th></tr></thead>
          <tbody>
            ${state.assetLocks
              .map(
                (lk) => `<tr class="${lk.status === "drift_detected" ? "row-danger" : ""}">
                  <td class="font-mono bold">${escapeHtml(lk.taskId)}</td>
                  <td>${renderDigest(lk.sourceDigest)}</td>
                  <td class="font-mono">${lk.pins}</td>
                  <td class="font-mono xs muted">${escapeHtml(lk.lastVerified)}</td>
                  <td>${renderBadge(lk.status, stateBadgeVariant(lk.status), true)}</td>
                  <td class="xs">${lk.driftDetail ? `<span style="color:var(--danger)">${escapeHtml(lk.driftDetail)}</span>` : "—"}</td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>`;
  } else if (tab === "managed") {
    if (!hasRole(state.ui.role, "operator")) {
      bodyHtml = renderForbidden("operator", state.ui.role);
    } else {
      bodyHtml = `<div class="callout callout-ok"><span>✓</span><div>对应只读命令 <code>cis-harbor-control verify-templates</code>：强制校验 <code>SHA256SUMS.json</code>、镜像 <code>@sha256:&lt;64-hex&gt;</code> 与 Restricted SecurityContext。</div></div>
      <div class="card table-wrap">
        <table class="data-table">
          <thead><tr><th>受管模板</th><th>SHA256SUMS</th><th>backoff=0</th><th>nonRoot / RO-FS</th><th>drop ALL / seccomp</th><th>不可变 @sha256 镜像</th></tr></thead>
          <tbody>
            ${state.managedTemplates
              .map(
                (m) => `<tr>
                  <td class="font-mono bold">${escapeHtml(m.name)}</td>
                  <td>${renderBadge(`${m.sha256} ✓`, "ok", true)}</td>
                  <td>${renderBadge("PASS", "ok")}</td>
                  <td>${renderBadge("PASS", "ok")}</td>
                  <td>${renderBadge("PASS", "ok")}</td>
                  <td class="font-mono xs">${escapeHtml(m.imageRef)}</td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>`;
    }
  } else if (tab === "models") {
    const reg = state.agentModelRegistry;
    bodyHtml = `
      <div class="card" style="margin-bottom:16px">
        <div class="card-header"><h3 class="card-title">1. Agent / Harness 能力目录（供 BatchPlanner 预检，不托管任意业务代码）</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Harness Ref</th><th>OS 支持</th><th>观测渠道</th><th>桌面/GUI</th><th>说明</th></tr></thead>
            <tbody>
              ${reg.harnesses
                .map(
                  (h) => `<tr>
                    <td class="font-mono bold">${escapeHtml(h.ref)}</td>
                    <td class="font-mono xs">${h.os.join(", ")}</td>
                    <td>${h.channels.map((c) => renderBadge(c, "primary", true)).join(" ")}</td>
                    <td>${h.desktop ? renderBadge("支持 ✓", "ok") : renderBadge("仅 CLI", "slate")}</td>
                    <td class="xs text-secondary">${escapeHtml(h.note)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
      <div class="card" style="margin-bottom:16px">
        <div class="card-header"><h3 class="card-title">2. 被测模型（Project 级元数据 · 零明文 API Key）</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Model 名</th><th>所属 Project</th><th>Endpoint Secret 引用</th><th>协议</th><th>备注</th></tr></thead>
            <tbody>
              ${reg.evaluatedModels
                .map(
                  (m) => `<tr>
                    <td class="font-mono bold">${escapeHtml(m.name)}</td>
                    <td class="font-mono xs">${escapeHtml(m.project)}</td>
                    <td class="font-mono xs">${escapeHtml(m.endpointRef)}</td>
                    <td>${renderBadge(m.protocol, "slate")}</td>
                    <td class="xs text-secondary">${escapeHtml(m.note)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">3. 环境内锁定 NPC 模型（Environment Asset 级 · 防考官漂移）</h3>${renderBadge("强锁定模型与 Prompt 摘要", "warn")}</div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>NPC Ref</th><th>锁定模型版本</th><th>Prompt 摘要</th><th>Temp</th><th>引用方</th></tr></thead>
            <tbody>
              ${reg.npcModels
                .map(
                  (n) => `<tr>
                    <td class="font-mono bold">${escapeHtml(n.ref)}</td>
                    <td class="font-mono xs">${escapeHtml(n.modelPin)}</td>
                    <td>${renderDigest(n.promptDigest)}</td>
                    <td class="font-mono xs">${escapeHtml(n.temp)}</td>
                    <td class="font-mono xs">${escapeHtml(n.usedBy)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  } else if (tab === "fixtures") {
    bodyHtml = `${envFilterBar}<div class="card table-wrap">
      <table class="data-table">
        <thead><tr><th>资产类型</th><th>环境分类</th><th>Ref / 文件名</th><th>摘要</th><th>引用方</th><th>说明</th></tr></thead>
        <tbody>
          ${filteredFixtures
            .map(
              (f) => `<tr>
                <td>${renderBadge(f.kind, f.kind === "Desktop App" ? "indigo" : f.kind === "NPC Policy" ? "primary" : "slate")}</td>
                <td>${catBadge(f.envCategory)}</td>
                <td class="font-mono bold">${escapeHtml(f.ref)}</td>
                <td>${renderDigest(f.digest)}</td>
                <td class="font-mono xs">${escapeHtml(f.usedBy)}</td>
                <td class="xs text-secondary">${escapeHtml(f.extra)}</td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>`;
  }

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">环境资产管理（Assets & Registry · 只读）</h1>
        <p class="page-subtitle">按 <strong>仿真环境</strong> / <strong>影子环境</strong> / <strong>企业环境</strong> 统一分类治理模板、目录、摘要锁、受管门禁与 Agent/模型注册表。</p>
      </div>
    </div>
    <div class="grid grid-3" style="margin-bottom:16px">
      <div class="kpi-card"><div class="kpi-label">仿真环境资产</div><div class="kpi-value ok">${simCount}</div><div class="kpi-foot">${escapeHtml(ENV_ASSET_CATEGORIES.simulation.desc)}</div></div>
      <div class="kpi-card"><div class="kpi-label">影子环境资产</div><div class="kpi-value warn">${shdCount}</div><div class="kpi-foot">${escapeHtml(ENV_ASSET_CATEGORIES.shadow.desc)}</div></div>
      <div class="kpi-card"><div class="kpi-label">企业环境资产</div><div class="kpi-value">${entCount}</div><div class="kpi-foot">${escapeHtml(ENV_ASSET_CATEGORIES.enterprise.desc)}</div></div>
    </div>
    <div class="tabs">
      <button type="button" class="tab-btn ${tab === "templates" ? "active" : ""}" data-atab="templates">EnvironmentTemplates</button>
      <button type="button" class="tab-btn ${tab === "catalogs" ? "active" : ""}" data-atab="catalogs">CapabilityCatalogs</button>
      <button type="button" class="tab-btn ${tab === "locks" ? "active" : ""}" data-atab="locks">Asset Lock 漂移审计</button>
      <button type="button" class="tab-btn ${tab === "managed" ? "active" : ""}" data-atab="managed">P1 受管模板与镜像门禁</button>
      <button type="button" class="tab-btn ${tab === "models" ? "active" : ""}" data-atab="models">Agent / 模型注册表</button>
      <button type="button" class="tab-btn ${tab === "fixtures" ? "active" : ""}" data-atab="fixtures">Fixtures / NPC / 桌面应用</button>
    </div>
    ${bodyHtml}
  `;

  container.querySelectorAll("[data-atab]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.adminAssetTab = b.dataset.atab;
      ctx.render();
    })
  );
  container.querySelectorAll("[data-aenv]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.adminAssetEnvFilter = b.dataset.aenv;
      ctx.render();
    })
  );
  container.querySelectorAll("[data-tpl-view]").forEach((b) =>
    b.addEventListener("click", () => {
      const tpl = state.templates.find((x) => x.ref === b.dataset.tplView);
      const taskWithTopo = state.tasks.find((x) => x.id === "l3-change-901");
      openDrawer(
        `Template 只读详情 · ${tpl.ref}`,
        `<div class="field-group"><div class="small muted" style="margin-bottom:6px">YAML 声明</div><pre class="code-block" style="max-height:300px">${escapeHtml(tpl.yaml)}</pre></div>
         ${taskWithTopo ? `<div class="field-group"><div class="small muted" style="margin-bottom:6px">拓扑参考预览</div><div class="svg-canvas-wrap">${renderTopologySvg(taskWithTopo.topology, "proxy")}</div></div>` : ""}`
      );
    })
  );
  container.querySelector("#verify-all-locks")?.addEventListener("click", () => {
    let drifts = 0;
    state.assetLocks.forEach((lk) => {
      lk.lastVerified = "刚刚";
      if (lk.willDrift) {
        lk.status = "drift_detected";
        drifts++;
      } else {
        lk.status = "verified";
      }
    });
    showToast(drifts ? `只读复验发现 ${drifts} 处单字节漂移（l2-helpdesk-desktop），已标红警示` : "全部 Asset Lock 摘要复验通过", drifts ? "danger" : "ok");
    ctx.render();
  });
}

export function renderAdminSecurityPage(state, container, ctx) {
  if (!hasRole(state.ui.role, "operator")) {
    container.innerHTML = renderForbidden("operator", state.ui.role);
    return;
  }
  const tab = state.ui.adminSecurityTab || "iam";
  const idm = state.identities;
  let bodyHtml = "";

  if (tab === "iam") {
    bodyHtml = `
      <div class="card" style="margin-bottom:16px">
        <div class="card-header"><h3 class="card-title">platform-managed · 声明式组织目录（IdentityDirectory）</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Principal Ref</th><th>角色</th><th>模式</th><th>允许视野 (Grants)</th><th>明确禁止 (Denies)</th></tr></thead>
            <tbody>
              ${idm.directory
                .map(
                  (d) => `<tr>
                    <td class="font-mono bold">${escapeHtml(d.ref)}</td>
                    <td class="small">${escapeHtml(d.role)}</td>
                    <td>${renderBadge(d.mode, "slate", true)}</td>
                    <td class="font-mono xs" style="color:var(--ok)">${d.grants.join(", ")}</td>
                    <td class="font-mono xs" style="color:var(--danger)">${d.denies.join(", ")}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">environment-owned · 外部测试账号池（corp-test-pool@1 · 零明文密码 · 只读）</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>脱敏账号 ID</th><th>角色标签</th><th>状态</th><th>互斥租约</th><th>撤权校验态</th><th>冷却期</th><th>CLI 命令</th></tr></thead>
            <tbody>
              ${idm.accountPool
                .map(
                  (a) => `<tr class="${a.state === "quarantined" ? "row-warn" : ""}">
                    <td class="font-mono bold">${escapeHtml(a.maskedId)}</td>
                    <td class="font-mono xs">${escapeHtml(a.role)}</td>
                    <td>${renderBadge(a.state, stateBadgeVariant(a.state), true)}</td>
                    <td class="font-mono xs">${escapeHtml(a.trial)}</td>
                    <td>${renderBadge(a.revokeStatus, stateBadgeVariant(a.revokeStatus), true)}</td>
                    <td class="font-mono xs">${escapeHtml(a.cooldown)}</td>
                    <td>
                      ${a.state === "leased" ? `<button class="btn btn-sm" data-acct-cli="revoke" data-acct-id="${a.leaseId}">撤权核验 CLI</button>` : ""}
                      ${a.state === "quarantined" ? `<button class="btn btn-sm" data-acct-cli="release" data-acct-id="${a.leaseId}">解除冷却 CLI</button>` : ""}
                    </td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  } else if (tab === "preflight") {
    bodyHtml = `<div class="card table-wrap">
      <table class="data-table">
        <thead><tr><th>时间</th><th>Task / Variant</th><th>断言项</th><th>结果</th><th>说明</th></tr></thead>
        <tbody>
          ${idm.preflightEvents
            .map(
              (ev) => `<tr class="${ev.outcome === "BLOCKED" ? "row-danger" : ""}">
                <td class="font-mono xs muted">${escapeHtml(ev.ts)}</td>
                <td class="font-mono small">${escapeHtml(ev.task)} / ${escapeHtml(ev.variant)}</td>
                <td class="font-mono xs">${escapeHtml(ev.assertion)}</td>
                <td>${renderBadge(ev.outcome, stateBadgeVariant(ev.outcome), true)}</td>
                <td class="xs">${escapeHtml(ev.detail)}</td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>`;
  } else if (tab === "oidc") {
    bodyHtml = `
      <div class="card" style="margin-bottom:16px">
        <div class="card-header"><h3 class="card-title">OIDC / JWKS 受信 Issuers</h3>${renderBadge("仅限 RS256 / ES256 / EdDSA", "ok")}</div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Issuer ID</th><th>Issuer URL</th><th>Audience</th><th>算法白名单</th><th>Max TTL</th><th>JWKS 最近刷新</th></tr></thead>
            <tbody>
              ${idm.oidcIssuers
                .map(
                  (i) => `<tr>
                    <td class="font-mono bold">${escapeHtml(i.id)}</td>
                    <td class="font-mono xs">${escapeHtml(i.issuer)}</td>
                    <td class="font-mono xs">${escapeHtml(i.audience)}</td>
                    <td>${i.algs.map((a) => renderBadge(a, "primary", true)).join(" ")}</td>
                    <td class="font-mono xs">${i.maxTtl}s</td>
                    <td>${renderBadge(`${i.jwksLastOk} ✓`, "ok")}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">rbac.json 策略矩阵（默认拒绝 Fail-Closed）</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>主体 / 组 / 已验邮箱</th><th>Tenant</th><th>允许方法</th><th>允许 Cases</th></tr></thead>
            <tbody>
              ${idm.rbacRules
                .map(
                  (r) => `<tr>
                    <td class="font-mono small">${escapeHtml(r.principal)}</td>
                    <td class="font-mono xs">${escapeHtml(r.tenant)}</td>
                    <td>${r.methods.map((m) => renderBadge(m, "slate", true)).join(" ")}</td>
                    <td>${r.cases.map((c) => renderBadge(c, "indigo", true)).join(" ")}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  } else if (tab === "certs") {
    bodyHtml = `
      <div class="callout callout-info"><span>ℹ</span><div><strong>双 CA 三步无损轮换向导：</strong>① 双 CA 信任过渡（<code>old_ca + new_ca</code>） → ② 切换新叶子证书 → ③ 摘除旧 CA 并验证旧证握手被拒。阈值：<code>&lt;14天</code> warning / <code>&lt;7天</code> critical。</div></div>
      <div class="grid grid-3">
        ${idm.certs
          .map(
            (c) => `<div class="card" style="border-color:${c.level === "critical" ? "var(--danger-border)" : c.level === "warning" ? "var(--warn-border)" : "var(--border)"}">
              <div class="card-header">
                <h3 class="card-title font-mono">${escapeHtml(c.type)}</h3>
                ${renderBadge(c.level.toUpperCase(), stateBadgeVariant(c.level))}
              </div>
              <div class="card-body">
                <div class="kpi-value ${c.level === "critical" ? "danger" : c.level === "warning" ? "warn" : "ok"}">${c.daysLeft} 天</div>
                <div class="xs muted font-mono" style="margin-bottom:8px">notAfter: ${c.notAfter}</div>
                <div class="xs muted">${escapeHtml(c.subject)}</div>
                <div class="xs" style="margin-top:6px">热重载：${escapeHtml(c.reloadStatus)}</div>
              </div>
            </div>`
          )
          .join("")}
      </div>`;
  }

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">身份、权限视野与安全中心（只读）</h1>
        <p class="page-subtitle">双模式 IAM、外部测试账号池、Preflight 权限漂移日志、OIDC/JWKS & RBAC 与 mTLS 证书到期监控。</p>
      </div>
    </div>
    <div class="tabs">
      <button type="button" class="tab-btn ${tab === "iam" ? "active" : ""}" data-stab="iam">双模式 IAM & 账号池</button>
      <button type="button" class="tab-btn ${tab === "preflight" ? "active" : ""}" data-stab="preflight">Preflight 权限漂移日志</button>
      <button type="button" class="tab-btn ${tab === "oidc" ? "active" : ""}" data-stab="oidc">OIDC / JWKS & RBAC</button>
      <button type="button" class="tab-btn ${tab === "certs" ? "active" : ""}" data-stab="certs">mTLS 证书到期 & 轮换</button>
    </div>
    ${bodyHtml}
  `;

  container.querySelectorAll("[data-stab]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.adminSecurityTab = b.dataset.stab;
      ctx.render();
    })
  );
  container.querySelectorAll("[data-acct-cli]").forEach((b) =>
    b.addEventListener("click", () => {
      const a = idm.accountPool.find((x) => x.leaseId === b.dataset.acctId);
      const op = b.dataset.acctCli;
      if (!a) return;
      const cmd = `cis-harbor-identity account ${op} --pool corp-test-pool@1 --lease ${a.leaseId} --verify-invalidated`;
      openCliRunbookModal(`账号池 ${op} CLI 模板 · ${a.maskedId}`, `角色：${a.role}（零明文密码展示）`, cmd);
    })
  );
}

export function renderControlPlanePage(state, container, ctx) {
  if (!hasRole(state.ui.role, "operator")) {
    container.innerHTML = renderForbidden("operator", state.ui.role);
    return;
  }
  const cp = state.controlPlane;
  const tab = state.ui.adminControlTab || "status";
  const unknownRuns = state.runs.filter((r) => r.state === "unknown");
  const firingAlerts = cp.alerts.filter((a) => a.state === "firing");
  let bodyHtml = "";

  if (tab === "status") {
    bodyHtml = `
      <div class="grid grid-4" style="margin-bottom:16px">
        <div class="kpi-card">
          <div class="kpi-label">运行模式 (CIS_CONTROL_MODE)</div>
          <div class="kpi-value ${cp.mode === "active" ? "ok" : "warn"} font-mono">${cp.mode}</div>
          <div class="kpi-foot">${escapeHtml(cp.modeReason)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Leader & Fencing Token</div>
          <div class="kpi-value font-mono">#${cp.leader.fencingToken}</div>
          <div class="kpi-foot">余 ${cp.leader.leaseRemainingSec}s · 15m 切换 ${cp.leader.transitions15m}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">PostgreSQL 账本</div>
          <div class="kpi-value ok">v${cp.db.schemaVersion} ✓</div>
          <div class="kpi-foot">${cp.db.schema} 与 ${cp.db.isolatedFrom} 隔离</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">归档模式 / 15m 失败</div>
          <div class="kpi-value ${cp.archive.failures15m ? "danger" : "ok"}">${cp.archive.mode} (${cp.archive.failures15m})</div>
          <div class="kpi-foot">forbid-overwrite: ${cp.archive.forbidOverwrite}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">模式切换 Runbook（只读 CLI 模板生成）</h3></div>
        <div class="card-body" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          ${["active", "drain", "read_only"]
            .map((m) => `<button class="btn ${cp.mode === m ? "btn-primary" : ""}" data-cp-cli="${m}">生成切换 ${m} Helm 命令</button>`)
            .join("")}
          <span class="small muted">说明：生产切换经 Helm/GitOps 审批执行，Console 不持有控制面写权限。</span>
        </div>
      </div>`;
  } else if (tab === "unknown") {
    bodyHtml = `
      <div class="callout callout-warn"><span>⚠</span><div><strong>安全铁律：严禁重发创建请求。</strong>对 <code>unknown</code> 运行仅提供只读探测信息与人工收尾 CLI 命令模板。</div></div>
      ${
        !unknownRuns.length
          ? `<div class="empty-state"><div class="big-icon">✓</div><h3>当前无 unknown 未决运行</h3></div>`
          : `<div class="card table-wrap">
              <table class="data-table">
                <thead><tr><th>Run Key</th><th>Case</th><th>滞留时长</th><th>pending_operations</th><th>K8s 只读探测</th><th>只读指引</th></tr></thead>
                <tbody>
                  ${unknownRuns
                    .map(
                      (r) => `<tr class="row-warn">
                        <td class="font-mono bold" style="white-space:nowrap">${escapeHtml(r.runKey)}</td>
                        <td class="font-mono">${escapeHtml(r.caseName)}</td>
                        <td class="font-mono bold" style="color:var(--danger)">${r.unknownSinceSeconds}s (&gt;300s)</td>
                        <td class="font-mono xs">${escapeHtml(r.pendingOp?.opType)}: ${renderBadge(r.pendingOp?.status || "ambiguous", "warn", true)}</td>
                        <td class="font-mono xs muted">${escapeHtml(r.pendingOp?.k8sProbe)}</td>
                        <td><button class="btn btn-sm" data-reconcile-cli="${r.runKey}">查看对账 CLI & 检查单</button></td>
                      </tr>`
                    )
                    .join("")}
                </tbody>
              </table>
            </div>`
      }`;
  } else if (tab === "cleanup") {
    bodyHtml = `
      <div class="callout callout-danger"><span>🛡</span><div><strong>六重防误删保护已拦截 1 次清理（<code>blocked_ownership</code>）：</strong><code>trial-ord-08-stray</code> 缺少必需标签 <code>cis-harbor.io/managed-by</code>，已中止 DELETE 并留存审计证据。</div></div>
      <div class="grid" style="gap:12px">
        ${cp.cleanupAudits
          .map(
            (a) => `<div class="card" style="border-color:${a.outcome === "blocked_ownership" ? "var(--danger-border)" : "var(--border)"}">
              <div class="card-header">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <span class="font-mono bold">#${a.auditId}</span>
                  ${renderBadge(a.outcome, stateBadgeVariant(a.outcome), true)}
                  <span class="font-mono small">${escapeHtml(a.kind)}/${escapeHtml(a.ns)}/${escapeHtml(a.name)}</span>
                </div>
                <span class="font-mono xs muted">${escapeHtml(a.createdAt)} · token #${a.token}</span>
              </div>
              <div class="card-body compact">
                <div class="xs text-secondary" style="margin-bottom:8px">原因：${escapeHtml(a.reason)}</div>
                <div class="check-grid">
                  ${[
                    ["leaseValid", "1. 调度租约有效"],
                    ["stateTerminalCleanup", "2. 账本态为清理中"],
                    ["namespaceAllowed", "3. 命名空间白名单"],
                    ["ownershipLabelsMatch", "4. 三必需归属标签匹配"],
                    ["gracePeriodSatisfied", "5. 宽限期与顺序"],
                    ["uidPreconditionUsed", "6. preconditions.uid"],
                  ]
                    .map(([k, lbl]) => `<div class="check-item ${a.checks[k] ? "pass" : "fail"}">${a.checks[k] ? "✓" : "✕"} ${lbl}</div>`)
                    .join("")}
                </div>
              </div>
            </div>`
          )
          .join("")}
      </div>`;
  } else if (tab === "metrics") {
    bodyHtml = `
      <div class="card" style="margin-bottom:14px">
        <div class="card-header"><h3 class="card-title">15 条推荐告警规则（当前 firing: ${firingAlerts.length}）</h3>${renderBadge("GET 9090 /metrics (仅 BFF 内网采集)", "slate")}</div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>告警名称</th><th>级别</th><th>状态</th><th>PromQL</th><th>处置 Runbook</th></tr></thead>
            <tbody>
              ${cp.alerts
                .map(
                  (a) => `<tr class="${a.state === "firing" ? (a.severity === "critical" ? "row-danger" : "row-warn") : ""}">
                    <td class="font-mono bold small">${escapeHtml(a.name)}</td>
                    <td>${renderBadge(a.severity, a.severity === "critical" ? "danger" : "warn")}</td>
                    <td>${renderBadge(a.state, a.state === "firing" ? "danger" : "ok", true)}</td>
                    <td class="font-mono xs muted">${escapeHtml(a.expr)}</td>
                    <td class="xs">${escapeHtml(a.runbook)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">P1 控制面运维与安全审计中心（只读）</h1>
        <p class="page-subtitle">Leader 租约、模式切换 Runbook、unknown 未决运行只读对账、六重防误删审计与 15 条告警规则。</p>
      </div>
    </div>
    <div class="tabs">
      <button type="button" class="tab-btn ${tab === "status" ? "active" : ""}" data-ctab="status">状态 / Leader / 模式 Runbook</button>
      <button type="button" class="tab-btn ${tab === "unknown" ? "active" : ""}" data-ctab="unknown">unknown 只读对账台 (${unknownRuns.length})</button>
      <button type="button" class="tab-btn ${tab === "cleanup" ? "active" : ""}" data-ctab="cleanup">清理积压 & 六重防误删审计</button>
      <button type="button" class="tab-btn ${tab === "metrics" ? "active" : ""}" data-ctab="metrics">指标与 15 条告警规则</button>
    </div>
    ${bodyHtml}
  `;

  container.querySelectorAll("[data-ctab]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.adminControlTab = b.dataset.ctab;
      ctx.render();
    })
  );
  container.querySelectorAll("[data-cp-cli]").forEach((b) =>
    b.addEventListener("click", () => {
      const m = b.dataset.cpCli;
      const cmd = `helm upgrade cis-control helm/cis-harbor -n cis-control --reuse-values \\\n  --set-string controlPlane.mode=${m}`;
      openCliRunbookModal(`切换控制面模式为 ${m}`, "请经变更审批后在发布终端执行，观察 /readyz 与在途运行归零。", cmd, [
        "确认无未决 unknown 运行",
        "如切换为 drain/read_only，先通知评测任务发起方",
      ]);
    })
  );
  container.querySelectorAll("[data-reconcile-cli]").forEach((b) =>
    b.addEventListener("click", () => {
      const run = state.runs.find((r) => r.runKey === b.dataset.reconcileCli);
      if (!run) return;
      const cmd = `# 1. 只读复核 K8s 无残留\nkubectl get job,pod -n ${run.pendingOp?.targetNamespace} -l cis-harbor.io/run-id=${run.id}\n\n# 2. 确认无残留后经受控 CLI 推进 cleaning(result=failed)（绝不重发创建！）\ncis-harbor-control reconcile-unknown --run-key ${run.runKey} --confirm-no-residuals --reason "<审批工单号>"`;
      openCliRunbookModal(`unknown 只读对账命令 · ${run.runKey}`, "严禁重新 POST 创建请求；仅在核实零残留后执行受控收尾。", cmd, [
        "已核查 pending_operations 无未决在途写入",
        "已通过 K8s 只读 API 确认无对应 Job / Worker / Trial Pod 残留",
      ]);
    })
  );
}

export function renderAnalyticsPage(state, container) {
  if (!hasRole(state.ui.role, "researcher")) {
    container.innerHTML = renderForbidden("researcher", state.ui.role);
    return;
  }
  const an = state.analytics;
  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">RL 有效采样成本与效能分析（只读）</h1>
        <p class="page-subtitle">对接 cis_harbor/usage.py（AllocationUsage / DispatchUsage）：严格按“有效 rollout 数”分摊失败代次成本。</p>
      </div>
    </div>

    <div class="grid grid-4" style="margin-bottom:16px">
      <div class="kpi-card"><div class="kpi-label">7d 有效 Rollout 数</div><div class="kpi-value ok">${an.validRollouts7d.toLocaleString()}</div><div class="kpi-foot">业务 0 分仍属有效采样</div></div>
      <div class="kpi-card"><div class="kpi-label">池化复位均值 (K8s/SBX)</div><div class="kpi-value">1.2s</div><div class="kpi-foot">较 fresh 冷启动提速 3.4×</div></div>
      <div class="kpi-card"><div class="kpi-label">云桌面冷启动均值</div><div class="kpi-value warn">24.5s</div><div class="kpi-foot">fresh-only（成本瓶颈项）</div></div>
      <div class="kpi-card"><div class="kpi-label">Orphan Rate</div><div class="kpi-value ok">0.0%</div><div class="kpi-foot">全周期闭环清零</div></div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">各 Provider 阶段耗时拆解（秒）与单位有效 Rollout 成本</h3>
        <div class="legend-row">
          <span class="legend-item"><span class="legend-dot" style="background:#6366f1"></span>provision</span>
          <span class="legend-item"><span class="legend-dot" style="background:#0ea5e9"></span>allocated</span>
          <span class="legend-item"><span class="legend-dot" style="background:#f59e0b"></span>reset</span>
          <span class="legend-item"><span class="legend-dot" style="background:#10b981"></span>ready</span>
          <span class="legend-item"><span class="legend-dot" style="background:#94a3b8"></span>exec</span>
          <span class="legend-item"><span class="legend-dot" style="background:#475569"></span>closed</span>
        </div>
      </div>
      <div class="card-body">
        ${renderRolloutCostBars(an.rows)}
        <div class="callout callout-info" style="margin:12px 0 0">
          <span>ℹ</span>
          <div><strong>口径说明：</strong><code>seconds_per_rollout = sum(所有已提交代次环境生命周期耗时，含失败代次) ÷ 经核验有效 rollout 数</code>。缺证、崩溃或容量缺额代次计入总耗时分子但不计入有效采样分母，绝不虚高吞吐指标。</div>
        </div>
      </div>
    </div>
  `;
}
