// Main SPA bootstrap, hash router (with query/embed deep-link support), reactive state, and global bindings.

import { createInitialState, mergeWorkspaceSnapshot, hasRole } from "./data.js";
import { openCommandPalette, showToast } from "./components.js";
import {
  renderHubOverview,
  renderTasksPage,
  renderDatasetsPage,
  renderTaskDetailPage,
  renderBenchmarksPage,
  renderRunsPage,
  renderRunDetailPage,
  renderPlannerPage,
  renderCalibrationPage,
  renderAuthoringPage,
  renderDocsPage,
} from "./views-hub.js";
import {
  renderAdminOverviewPage,
  renderProvidersPage,
  renderPoolsPage,
  renderLeasesPage,
  renderTenantsPage,
  renderAdminAssetsPage,
  renderAdminSecurityPage,
  renderControlPlanePage,
  renderAnalyticsPage,
} from "./views-admin.js";

let state = createInitialState();
let workspaceSnapshotCache = null;
let lastRoutePath = "";

function parseRoute() {
  const rawHash = window.location.hash || "#/hub";
  const clean = rawHash.replace(/^#/, "");
  const [pathPart, queryPart] = clean.split("?");
  const params = new URLSearchParams(queryPart || "");
  const parts = (pathPart || "/hub").split("/").filter(Boolean);
  if (!parts.length) return { mode: "hub", path: "/hub", parts: ["hub"], params, embed: params.get("embed") === "1" };
  const mode = parts[0] === "admin" ? "admin" : "hub";
  return { mode, path: "/" + parts.join("/"), parts, params, embed: params.get("embed") === "1" };
}

function navigate(route) {
  if (window.location.hash === route) {
    render();
  } else {
    window.location.hash = route;
  }
}

function renderBanners(route) {
  const el = document.getElementById("banner-stack");
  const embedBar = document.getElementById("embed-bar");
  const topbar = document.querySelector(".topbar");
  const sidebar = document.getElementById("sidebar");

  if (route.embed) {
    topbar?.classList.add("hidden");
    sidebar?.classList.add("hidden");
    el.innerHTML = "";
    embedBar.classList.remove("hidden");
    const fullUrl = window.location.hash.replace(/([?&])embed=1(&|$)/, (_, p1, p2) => (p2 ? p1 : "")).replace(/\?$/, "");
    embedBar.innerHTML = `
      <span>🔗 <strong>CIS Harbor · Embedded Read-Only View</strong>（来自上游训练/AgentOps 平台 Deep Link）· project: <code>${state.ui.project}</code></span>
      <button type="button" class="link-btn" id="exit-embed-btn">在完整 Console 打开 →</button>
    `;
    embedBar.querySelector("#exit-embed-btn")?.addEventListener("click", () => navigate(fullUrl || "#/hub"));
    return;
  }

  topbar?.classList.remove("hidden");
  sidebar?.classList.remove("hidden");
  embedBar?.classList.add("hidden");

  const banners = [];
  const unknownRuns = state.runs.filter((r) => r.state === "unknown");

  if (route.mode === "admin") {
    banners.push(
      `<div class="banner banner-info">
        <span>🔒 <strong>Platform Admin 只读观测与治理模式</strong> · 跨 Project 全局底座视图；所有变更统一通过受控 CLI / GitOps 工单执行。</span>
        <span class="font-mono xs">env: ${state.ui.env} · role: ${state.ui.role}</span>
      </div>`
    );
  } else {
    banners.push(
      `<div class="banner banner-info">
        <span>🧪 <strong>交互式原型</strong> · ${
          state.ui.workspaceLoaded
            ? `已只读加载本地工作区 <strong>${state.ui.workspaceStats.tasks}</strong> 个 Task 与 <strong>${state.ui.workspaceStats.templates}</strong> 个 Template。`
            : "离线模拟模式"
        }</span>
        <span class="font-mono xs">env: ${state.ui.env} · project: ${state.ui.project} · role: ${state.ui.role}</span>
      </div>`
    );
  }

  if (unknownRuns.length > 0) {
    banners.push(
      `<div class="banner banner-warn">
        <span>⚠ 存在 <strong>${unknownRuns.length}</strong> 个 <code>unknown</code> 未决运行（${unknownRuns.map((r) => r.runKey).join(", ")}）— Fail-Closed 已阻断新 Run 入队。</span>
        <button type="button" class="link-btn" id="banner-goto-unknown">查看只读对账台 →</button>
      </div>`
    );
  }

  el.innerHTML = banners.join("");
  el.querySelector("#banner-goto-unknown")?.addEventListener("click", () => {
    state.ui.adminControlTab = "unknown";
    navigate("#/admin/control-plane");
  });
}

const NAV_ICONS = {
  compass: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,
  grid: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>`,
  layers: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>`,
  fileEdit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  checkSquare: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="m9 12 2 2 4-4"/></svg>`,
  playCircle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/></svg>`,
  gitCompare: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><path d="M11 18H8a2 2 0 0 1-2-2V9"/></svg>`,
  bookOpen: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`,
  cpu: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/></svg>`,
  server: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  wallet: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>`,
  boxes: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  sliders: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>`,
  barChart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:11px;height:11px"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
};

function renderSidebar(route) {
  const el = document.getElementById("sidebar");
  const unknownCount = state.runs.filter((r) => r.state === "unknown").length;
  const firingCount = state.controlPlane.alerts.filter((a) => a.state === "firing").length;
  const staleProvCount = state.providers.filter((p) => p.health === "stale" || p.availableUnits === 0).length;
  const overBudgetCount = state.tenants.filter((t) => t.monthUsed >= t.monthBudget).length;

  const hubNav = [
    {
      title: "公共广场 · Hub",
      items: [
        { route: "#/hub", icon: "compass", label: "概览导览", desc: "按 CIS 业务域快速探索", match: (r) => r.path === "/hub" },
        { route: "#/hub/tasks", icon: "grid", label: "任务库", desc: "检索开源与自研评测任务", pill: `${state.tasks.length}`, match: (r) => r.path.startsWith("/hub/tasks") },
        { route: "#/hub/datasets", icon: "layers", label: "数据集", desc: "版本化任务包与拉取命令", pill: `${state.suites.length}`, match: (r) => r.path === "/hub/datasets" },
        { route: "#/hub/benchmarks", icon: "trophy", label: "评测榜单", desc: "全局主榜 · 项目实验榜", match: (r) => r.path === "/hub/benchmarks" },
      ],
    },
    {
      title: "项目工作台",
      groupPill: state.ui.project,
      items: [
        { route: "#/hub/authoring", icon: "fileEdit", label: "新建 / 校验任务", desc: "可视化编写 cis.yaml 并自动体检", match: (r) => r.path === "/hub/authoring" },
        { route: "#/hub/planner", icon: "checkSquare", label: "跑前预检与导出", desc: "查 Agent 兼容性，生成运行配置", match: (r) => r.path === "/hub/planner" },
        {
          route: "#/hub/runs",
          icon: "playCircle",
          label: "运行记录与回放",
          desc: "轨迹回放 · 证据核验 · A/B 对比",
          pill: unknownCount ? `${unknownCount} 待核查` : `${state.runs.length}`,
          pillCls: unknownCount ? "warn" : "",
          pillTitle: unknownCount ? `有 ${unknownCount} 条运行处于状态未决（unknown），请先核查勿盲目重跑` : "",
          match: (r) => r.path.startsWith("/hub/runs"),
        },
        { route: "#/hub/calibration", icon: "gitCompare", label: "环境一致性校验", desc: "对比仿真与影子，定位偏差步骤", match: (r) => r.path === "/hub/calibration" },
      ],
    },
    {
      title: "帮助与命令行",
      items: [
        { route: "#/hub/docs", icon: "bookOpen", label: "使用指南 & CLI", desc: "快速上手 · 命令生成 · 错误排查", match: (r) => r.path === "/hub/docs" },
      ],
    },
  ];

  const adminNav = [
    {
      title: "值班与全局治理",
      items: [
        { route: "#/admin/overview", icon: "compass", label: "值班总览", desc: "P0/P1 急事聚合与一键处置", pill: (firingCount + staleProvCount + overBudgetCount + unknownCount) ? `${firingCount + staleProvCount + overBudgetCount + unknownCount} 待关注` : "全部健康", pillCls: (firingCount + staleProvCount + overBudgetCount + unknownCount) ? "warn" : "ok", minRole: "author", match: (r) => r.path === "/admin" || r.path === "/admin/overview" },
      ],
    },
    {
      title: "资源与预算（只读）",
      items: [
        { route: "#/admin/providers", icon: "cpu", label: "资源全景", desc: "6 类载体健康与可用容量", pill: staleProvCount ? `${staleProvCount} 异常` : "", pillCls: "warn", minRole: "author", match: (r) => r.path === "/admin/providers" },
        { route: "#/admin/pools", icon: "server", label: "资源池槽位", desc: "热池状态、代数与隔离恢复 CLI", minRole: "operator", match: (r) => r.path === "/admin/pools" },
        { route: "#/admin/leases", icon: "clock", label: "租约与孤儿巡检", desc: "跨云租约到期与残留回收", pill: "0 孤儿", pillCls: "ok", minRole: "operator", match: (r) => r.path === "/admin/leases" },
        { route: "#/admin/tenants", icon: "wallet", label: "项目配额与费用", desc: "并发/桌面配额与预算水位", pill: overBudgetCount ? `${overBudgetCount} 超预算` : "", pillCls: overBudgetCount ? "danger" : "", minRole: "researcher", match: (r) => r.path === "/admin/tenants" },
      ],
    },
    {
      title: "资产、权限与控制面",
      items: [
        { route: "#/admin/assets", icon: "boxes", label: "资产 / Agent / 模型", desc: "模板摘要、被测与 NPC 模型", minRole: "author", match: (r) => r.path === "/admin/assets" },
        { route: "#/admin/security", icon: "shield", label: "身份、账号与证书", desc: "双模式 IAM、测试号池与轮换", minRole: "operator", match: (r) => r.path === "/admin/security" },
        { route: "#/admin/control-plane", icon: "sliders", label: "控制面与审计", desc: "运行状态、防误删与告警", pill: firingCount ? `${firingCount} 告警` : "", pillCls: firingCount ? "danger" : "ok", minRole: "operator", match: (r) => r.path === "/admin/control-plane" },
        { route: "#/admin/analytics", icon: "barChart", label: "采样成本分析", desc: "RL 有效采样耗时与损耗拆解", minRole: "researcher", match: (r) => r.path === "/admin/analytics" },
      ],
    },
  ];

  const groups = route.mode === "admin" ? adminNav : hubNav;
  el.innerHTML =
    groups
      .map(
        (g) => `<div>
          <div class="nav-group-header">
            <span class="nav-group-title">${g.title}</span>
            ${g.groupPill ? `<span class="nav-group-pill" title="当前项目：${g.groupPill}">${g.groupPill}</span>` : ""}
          </div>
          <div class="nav-list">
            ${g.items
              .map((it) => {
                const locked = it.minRole && !hasRole(state.ui.role, it.minRole);
                const active = it.match(route);
                const pillHtml = locked
                  ? `<span class="nav-pill" title="当前角色无访问权限">${NAV_ICONS.lock}</span>`
                  : it.pill
                  ? `<span class="nav-pill ${it.pillCls || ""}" ${it.pillTitle ? `title="${it.pillTitle}"` : ""}>${it.pill}</span>`
                  : "";
                return `<a href="${it.route}" class="nav-item ${active ? "active" : ""} ${locked ? "locked" : ""}" title="${it.label} — ${it.desc}">
                  <span class="nav-icon">${NAV_ICONS[it.icon] || ""}</span>
                  <span class="nav-text">
                    <span class="nav-title-row">
                      <span class="nav-label">${it.label}</span>
                      ${pillHtml}
                    </span>
                    <span class="nav-desc">${it.desc}</span>
                  </span>
                </a>`;
              })
              .join("")}
          </div>
        </div>`
      )
      .join("") +
    `<div class="sidebar-footer">
      <div class="bold" style="margin-bottom:2px">空间说明</div>
      <div><strong>公共广场</strong> 共享 · <strong>项目工作台</strong> 按项目隔离 · <strong>Admin</strong> 全局只读。</div>
    </div>`;
}

function updateTopbar(route) {
  document.getElementById("mode-hub-btn")?.classList.toggle("active", route.mode === "hub");
  document.getElementById("mode-admin-btn")?.classList.toggle("active", route.mode === "admin");
  const envDot = document.getElementById("env-dot");
  if (envDot) {
    envDot.className = "env-dot" + (state.ui.env === "vke-staging" ? " staging" : state.ui.env === "prod-readonly" ? " prod" : "");
  }
  const roleSel = document.getElementById("role-selector");
  if (roleSel && roleSel.value !== state.ui.role) roleSel.value = state.ui.role;
  const envSel = document.getElementById("env-selector");
  if (envSel && envSel.value !== state.ui.env) envSel.value = state.ui.env;
  const projSel = document.getElementById("project-selector");
  if (projSel && projSel.value !== state.ui.project) projSel.value = state.ui.project;
  document.documentElement.setAttribute("data-theme", state.ui.theme);
}

function bindGlobalContentActions(container) {
  container.querySelectorAll("[data-nav]").forEach((el) =>
    el.addEventListener("click", (e) => {
      e.preventDefault();
      navigate(el.dataset.nav);
    })
  );
  container.querySelectorAll("[data-copy]").forEach((el) =>
    el.addEventListener("click", async (e) => {
      e.stopPropagation();
      const text = el.dataset.copy || "";
      try {
        await navigator.clipboard.writeText(text);
        showToast("已复制到剪贴板", "ok");
      } catch {
        showToast("已准备复制内容（当前上下文不支持 Clipboard API）", "info");
      }
    })
  );
}

function render() {
  const route = parseRoute();
  const pathChanged = route.path !== lastRoutePath;
  lastRoutePath = route.path;
  // Apply optional deep-link tab param on Runs
  if (route.params.get("tab") && route.parts[0] === "hub" && route.parts[1] === "runs") {
    state.ui.runDetailTab = route.params.get("tab");
  }
  updateTopbar(route);
  renderBanners(route);
  if (!route.embed) renderSidebar(route);

  const main = document.getElementById("main-view");
  const ctx = { navigate, render };

  if (route.path === "/hub") {
    renderHubOverview(state, main, ctx);
  } else if (route.path === "/hub/tasks") {
    renderTasksPage(state, main, ctx);
  } else if (route.parts[0] === "hub" && route.parts[1] === "tasks" && route.parts[2]) {
    renderTaskDetailPage(state, route.parts[2], main, ctx);
  } else if (route.path === "/hub/datasets") {
    renderDatasetsPage(state, main, ctx);
  } else if (route.path === "/hub/benchmarks") {
    renderBenchmarksPage(state, main, ctx);
  } else if (route.path === "/hub/authoring") {
    renderAuthoringPage(state, main, ctx);
  } else if (route.path === "/hub/runs") {
    renderRunsPage(state, main, ctx);
  } else if (route.parts[0] === "hub" && route.parts[1] === "runs" && route.parts[2]) {
    renderRunDetailPage(state, route.parts[2], main, ctx);
  } else if (route.path === "/hub/planner") {
    renderPlannerPage(state, main, ctx);
  } else if (route.path === "/hub/calibration") {
    renderCalibrationPage(state, main, ctx);
  } else if (route.path === "/hub/docs") {
    renderDocsPage(state, main, ctx);
  } else if (route.path === "/admin" || route.path === "/admin/overview") {
    renderAdminOverviewPage(state, main, ctx);
  } else if (route.path === "/admin/providers") {
    renderProvidersPage(state, main, ctx);
  } else if (route.path === "/admin/pools") {
    renderPoolsPage(state, main, ctx);
  } else if (route.path === "/admin/leases") {
    renderLeasesPage(state, main, ctx);
  } else if (route.path === "/admin/tenants") {
    renderTenantsPage(state, main, ctx);
  } else if (route.path === "/admin/assets") {
    renderAdminAssetsPage(state, main, ctx);
  } else if (route.path === "/admin/security") {
    renderAdminSecurityPage(state, main, ctx);
  } else if (route.path === "/admin/control-plane") {
    renderControlPlanePage(state, main, ctx);
  } else if (route.path === "/admin/analytics") {
    renderAnalyticsPage(state, main, ctx);
  } else {
    renderHubOverview(state, main, ctx);
  }

  bindGlobalContentActions(main);
  if (pathChanged) window.scrollTo({ top: 0, behavior: "instant" });
}

async function init() {
  try {
    const savedTheme = localStorage.getItem("cis_console_theme");
    if (savedTheme === "dark" || savedTheme === "light") state.ui.theme = savedTheme;
  } catch {
    // ignore storage restrictions
  }

  document.getElementById("mode-hub-btn")?.addEventListener("click", () => navigate("#/hub"));
  document.getElementById("mode-admin-btn")?.addEventListener("click", () => navigate("#/admin/overview"));
  document.getElementById("docs-nav-btn")?.addEventListener("click", () => navigate("#/hub/docs"));
  document.getElementById("env-selector")?.addEventListener("change", (e) => {
    state.ui.env = e.target.value;
    showToast(`已切换环境：${state.ui.env}（Docs CLI 工作台已同步）`, "info");
    render();
  });
  document.getElementById("project-selector")?.addEventListener("change", (e) => {
    state.ui.project = e.target.value;
    showToast(`已切换 Project：${state.ui.project}`, "info");
    render();
  });
  document.getElementById("role-selector")?.addEventListener("change", (e) => {
    state.ui.role = e.target.value;
    showToast(`已切换体验角色：${state.ui.role}`, "info");
    render();
  });
  document.getElementById("theme-toggle")?.addEventListener("click", () => {
    state.ui.theme = state.ui.theme === "light" ? "dark" : "light";
    try {
      localStorage.setItem("cis_console_theme", state.ui.theme);
    } catch {
      // ignore
    }
    render();
  });
  document.getElementById("reset-demo-btn")?.addEventListener("click", () => {
    const keepTheme = state.ui.theme;
    state = createInitialState();
    state.ui.theme = keepTheme;
    if (workspaceSnapshotCache) mergeWorkspaceSnapshot(state, workspaceSnapshotCache);
    showToast("已重置全部模拟操作状态", "ok");
    render();
  });
  document.getElementById("cmdk-trigger")?.addEventListener("click", () => openCommandPalette(state, navigate));
  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openCommandPalette(state, navigate);
    }
  });
  window.addEventListener("hashchange", render);

  render();

  try {
    const resp = await fetch("/api/v1/workspace-snapshot");
    if (resp.ok) {
      workspaceSnapshotCache = await resp.json();
      mergeWorkspaceSnapshot(state, workspaceSnapshotCache);
      render();
    }
  } catch {
    // offline fallback stays active
  }

  setInterval(() => {
    let changed = false;
    const running = state.runs.find((r) => r.state === "running");
    if (running && (running.progressPct || 0) < 96) {
      running.progressPct = Math.min(96, (running.progressPct || 40) + 2);
      changed = true;
    }
    const unk = state.runs.find((r) => r.state === "unknown");
    if (unk && typeof unk.unknownSinceSeconds === "number") {
      unk.unknownSinceSeconds += 3;
    }
    if (changed && window.location.hash.startsWith("#/hub/runs")) {
      render();
    }
  }, 3000);
}

init();
