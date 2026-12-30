// CIS Harbor Hub views:
// - Overview (CIS vertical domain showcase, opensource vs in-house)
// - Tasks & Datasets (filtered by source, industry, suite, dependentAssets, custom tags — zero L0-L5 jargon)
// - Task Detail (5 tabs + live custom tag editing + clickable dependent environment assets)
// - Visual cis.yaml Authoring & Real-Time Lint Wizard (#/hub/authoring)
// - Benchmarks (4-outcome strict separation)
// - Runs, Evidence Inspector & Checkpoints Tree
// - BatchPlanner Dry-Run & Export (read-only CLI / job.yaml generator)
// - Simulation <-> Shadow Semantic Calibration

import {
  escapeHtml,
  renderBadge,
  renderDigest,
  renderSimpleMarkdown,
  renderTopologySvg,
  renderCheckpointTreeSvg,
  renderOutcomeStackedBar,
  renderParetoSvg,
  renderDesktopKeyframeSvg,
  stateBadgeVariant,
  openModal,
  openEnvironmentAssetDrawer,
  openEmbedShareModal,
  showToast,
} from "./components.js";
import {
  CIS_INDUSTRIES,
  ENV_ASSET_CATEGORIES,
  ENV_ASSETS,
  getEnvAssetCategory,
  getEnvAssetCategoryMeta,
  getAllTags,
  getAllDependentAssets,
  sourceKindLabel,
  getTaskLifecycle,
  getTaskRubric,
  getTaskVersions,
  getTaskFileTree,
  getRunOutcomeMeta,
  hasRole,
} from "./data.js";

function computePlannerResult(state) {
  const p = state.ui.planner;
  const agentDefs = {
    "cli-only-agent": { label: "cli-only-agent", os: ["linux"], desktop: false, channels: ["native", "structured"] },
    "desktop-cua-agent": { label: "desktop-cua-agent", os: ["linux", "windows"], desktop: true, channels: ["native", "structured"] },
    "buyer-policy-llm": { label: "buyer-policy-llm", os: ["linux"], desktop: false, channels: ["native", "structured", "wakeup"] },
  };
  const selectedTasks = p.tasks.map((id) => state.tasks.find((t) => t.id === id)).filter(Boolean);
  const selectedAgents = p.agents.map((id) => agentDefs[id]).filter(Boolean);

  const hardErrors = [];
  const matrix = [];
  const skipped = [];
  let plannedTrials = 0;

  for (const task of selectedTasks) {
    const v = task.variants.find((x) => x.name === p.variant) || task.variants[0];
    if (p.reuse === "pool" && v.reuseCap === "fresh") {
      hardErrors.push(`reuse=pool 被拒绝：任务 ${task.id} (${v.name}) 依赖资产上限为 fresh`);
    }
    if (p.forkMode === "exact" && !v.checkpointExact) {
      hardErrors.push(`forkFrom.mode=exact 被拒绝：任务 ${task.id} (${v.name}) 含不支持精确分叉的组件，仅允许 replay`);
    }
  }

  for (const agent of selectedAgents) {
    let okCount = 0;
    const cells = [];
    for (const task of selectedTasks) {
      const needsDesktop = task.requiredFeatures.includes("desktop");
      if (needsDesktop && !agent.desktop) {
        cells.push({ status: "skip", label: "⊘ skip", code: "desktop_required", task: task.id });
        skipped.push({
          agent: agent.label,
          task: task.id,
          code: "desktop_required",
          reason: `依赖桌面环境资产，${agent.label} 无桌面交互能力（零资源写入，不计 0 分）`,
        });
      } else {
        okCount++;
        plannedTrials += 4;
        cells.push({ status: "ok", label: "✓ pass", code: "", task: task.id });
      }
    }
    const ratio = selectedTasks.length ? Math.round((okCount / selectedTasks.length) * 100) : 0;
    matrix.push({ agent: agent.label, cells, okCount, total: selectedTasks.length, ratio });
  }

  const jobName = `batch-${p.variant.replace(/[^a-z0-9-]/gi, "-")}`;
  const jobYaml = `job_name: ${jobName}
n_attempts: 4
n_concurrent_trials: 4
retry:
  max_retries: 0
  exclude_exceptions:
    - InsufficientCapacityError

agents:
${selectedAgents.map((a) => `  - import_path: eval_agents:${a.label.replace(/-/g, "_")}\n    model_name: ${a.label}`).join("\n") || "  []"}

tasks:
${selectedTasks.map((t) => `  - path: tasks/${t.id}`).join("\n") || "  []"}

environment:
  import_path: cis_harbor:CisEnvironment
  force_build: false
  delete: true
  kwargs:
    cis:
      variant: ${p.variant}
      reuse: ${p.reuse}
      leaseSeconds: ${p.leaseSeconds}${p.forkMode !== "none" ? `\n      forkFrom: { checkpoint: precheck-passed, mode: ${p.forkMode} }` : ""}
      assetLock: ./cis.lock.yaml`;

  const launchCmd = `harbor run --launch -c ./${jobName}.yaml`;
  return { selectedTasks, selectedAgents, hardErrors, matrix, skipped, plannedTrials, jobYaml, launchCmd };
}

function generateCisYamlFromForm(a) {
  const assetPrimary = a.dependentAssets[0] || "change-k8s-pool@1";
  const evList = a.evidence.length ? `[${a.evidence.join(", ")}]` : "[]";
  if (a.mode === "inline") {
    return `apiVersion: cis-harbor/v1alpha1
kind: TaskEnvironment

seed: ${Number(a.seed) || 42}
fixture: ${a.fixture || "./fixtures/sample.json"}

env:
  workspace: { image: python:3.12-slim, requires: [linux, shell] }
  service:   { impl: ${assetPrimary}, operations: [read, edit, submit] }

evidence: ${evList}`;
  }
  const childBlock = a.enableChildExtends
    ? `
  ${a.childVariant || "shadow-eval"}:
    extends: ${a.baseVariant || "eval-standard"}
    env: ${a.childEnv || "change-desktop-shadow@1"}
    preflight: { mustDeny: [${a.childMustDeny || "change.approve"}] }
    npc: { reviewer: { workspace: npc_box, policy: change-review-llm@2 } }`
    : "";
  return `apiVersion: cis-harbor/v1alpha1
kind: TaskEnvironment

seed: ${Number(a.seed) || 42}
clock: "${a.clock || "2026-12-01T02:00:00Z"}"
fixture: ${a.fixture || "./fixtures/sample.json"}

actors:
  requester: { driver: subject, workspace: desktop }
  reviewer:  { driver: npc, execution: event-engine, policy: change-review-rule@1 }

variants:
  ${a.baseVariant || "eval-standard"}:
    env: ${assetPrimary}
    principal: { requester: ${a.basePrincipal || "eng-lead-5docs@1"}, reviewer: sec-reviewer@1 }
    observe:   { requester: ${a.baseObserve || "native"} }
    preflight: { mustRead: [${a.baseMustRead || "kb://doc-1..5"}], mustDeny: [${a.baseMustDeny || "change.approve"}] }${childBlock}

completion: { mode: condition, until: decision-applied, timeout: 60s }
evidence:   ${evList}`;
}

function lintCisYaml(yamlText) {
  const issues = [];
  const lines = yamlText.split(/\r?\n/);

  if (!/apiVersion:\s*cis-harbor\/v1alpha1/.test(yamlText)) {
    issues.push({ level: "error", rule: "SCHEMA_VERSION", msg: "缺少必填声明 apiVersion: cis-harbor/v1alpha1。" });
  }
  if (!/kind:\s*TaskEnvironment/.test(yamlText)) {
    issues.push({ level: "error", rule: "SCHEMA_KIND", msg: "缺少必填声明 kind: TaskEnvironment。" });
  }
  if (/(password|passwd|api_key|secret_key|access_key|bearer\s+|AKIA[0-9A-Z]{16}|BEGIN .*PRIVATE KEY|token\s*:\s*['"]?[A-Za-z0-9._-]{8,})/i.test(yamlText)) {
    issues.push({ level: "error", rule: "NO_PLAINTEXT_SECRET", msg: "检测到疑似明文凭据/密钥字段，违反安全红线（凭据严禁写入 Task YAML）。" });
  }
  if (/(n_concurrent_trials|n_attempts|mtls|https:\/\/[^\s]+\.(internal|com|net|svc))/i.test(yamlText)) {
    issues.push({ level: "error", rule: "FORBIDDEN_RUNTIME_PARAM", msg: "Task YAML 严禁包含远端集群域名、mTLS 参数或并发调度数（请交由 harbor-env 与 Job 管理）。" });
  }
  if (/(\.\.\/){3,}|\/etc\/|\/root\//.test(yamlText)) {
    issues.push({ level: "error", rule: "PATH_TRAVERSAL", msg: "检测到疑似越界相对路径（../../../）或系统敏感路径，已拦截。" });
  }
  if (/import_path\s*:/i.test(yamlText)) {
    issues.push({ level: "error", rule: "NO_ARBITRARY_IMPORT", msg: "Task YAML 严禁注入 Python import_path。" });
  }
  // Check extends weakening parent mustDeny
  const parentDenyMatch = yamlText.match(/preflight:\s*\{[^}]*mustDeny:\s*\[([^\]]*)\]/);
  const hasExtends = /extends:\s*([A-Za-z0-9_-]+)/.test(yamlText);
  if (hasExtends && parentDenyMatch) {
    const parentDenies = parentDenyMatch[1].split(",").map((s) => s.trim()).filter(Boolean);
    const allDenyMatches = [...yamlText.matchAll(/mustDeny:\s*\[([^\]]*)\]/g)];
    if (allDenyMatches.length >= 2) {
      const childDenies = allDenyMatches[1][1].split(",").map((s) => s.trim()).filter(Boolean);
      const dropped = parentDenies.filter((d) => !childDenies.includes(d));
      if (dropped.length > 0) {
        issues.push({
          level: "error",
          rule: "EXTENDS_WEAKENS_DENY",
          msg: `子变体削弱了父变体的 preflight.mustDeny 边界，缺失项：${dropped.join(", ")}。`,
        });
      }
    }
  }
  if (!/evidence:\s*\[/.test(yamlText) || /evidence:\s*\[\s*\]/.test(yamlText)) {
    issues.push({ level: "warn", rule: "EMPTY_EVIDENCE", msg: "未声明独立取证分片 evidence（推荐至少包含 [initial, final, audit]）。" });
  }
  if (lines.length < 4) {
    issues.push({ level: "warn", rule: "SHORT_DOC", msg: "YAML 内容过短，请检查必填字段。" });
  }
  return issues;
}

export function renderHubOverview(state, container, ctx) {
  const activeProviders = state.providers.filter((p) => p.health === "healthy").length;
  const unknownCount = state.runs.filter((r) => r.state === "unknown").length;
  const osCount = state.tasks.filter((t) => t.sourceKind === "opensource").length;
  const inhouseCount = state.tasks.filter((t) => t.sourceKind === "in-house").length;

  container.innerHTML = `
    <div class="hero-card">
      <div>
        <div class="tag-row" style="margin-bottom:8px">
          ${renderBadge("CIS Harbor Hub", "primary", true)}
          ${renderBadge(`opensource: ${osCount}`, "slate")}
          ${renderBadge(`in-house: ${inhouseCount}`, "indigo")}
          ${renderBadge("奖励信号零污染", "ok")}
        </div>
        <h1>面向复杂企业级 Agent 的评测与 RL 训练环境注册中心</h1>
        <p>统一管理开源基准与内部业务域自研基准，提供任务编写校验、跑前兼容预检、运行回放对比与环境一致性校验。</p>
      </div>
      <div class="header-actions">
        <button class="btn btn-primary" data-nav="#/hub/tasks">浏览任务库</button>
        <button class="btn" data-nav="#/hub/authoring">+ 新建 / 校验任务</button>
        <button class="btn" data-nav="#/hub/planner">跑前预检与导出</button>
      </div>
    </div>

    <div class="grid grid-6" style="margin-bottom:18px">
      <div class="kpi-card">
        <div class="kpi-label">全部 Tasks</div>
        <div class="kpi-value">${state.tasks.length}</div>
        <div class="kpi-foot">${osCount} 开源 · ${inhouseCount} 自研</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Datasets 数据集</div>
        <div class="kpi-value">${state.suites.length}</div>
        <div class="kpi-foot">含摘要锁与版本管理</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Healthy Providers</div>
        <div class="kpi-value ok">${activeProviders}/${state.providers.length}</div>
        <div class="kpi-foot">Docker / K8s / VM / Shadow</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">7d Valid Rollouts</div>
        <div class="kpi-value">${state.analytics.validRollouts7d.toLocaleString()}</div>
        <div class="kpi-foot">经独立回读核验</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Orphan Rate</div>
        <div class="kpi-value ok">${state.analytics.orphanRatePct.toFixed(1)}%</div>
        <div class="kpi-foot">取消/宕机后零孤儿</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">缺证阻断率 / Unknown</div>
        <div class="kpi-value ${unknownCount ? "warn" : "ok"}">${state.analytics.missingEvidenceBlockRatePct}% / ${unknownCount}</div>
        <div class="kpi-foot">${unknownCount ? "存在未决运行待对账" : "全部账本健康"}</div>
      </div>
    </div>

    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;flex-wrap:wrap;gap:8px">
      <h2 style="margin:0;font-size:16px">按 CIS 业务域探索</h2>
      <div style="display:flex;gap:8px">
        <button class="btn btn-sm" data-source-jump="opensource">开源基准 (${osCount})</button>
        <button class="btn btn-sm" data-source-jump="in-house">自研基准 (${inhouseCount})</button>
      </div>
    </div>
    <div class="grid grid-4" style="margin-bottom:22px">
      ${CIS_INDUSTRIES.map((ind) => {
        const count = state.tasks.filter((t) => t.industry === ind.id).length;
        return `<button type="button" class="ladder-card" data-industry-jump="${escapeHtml(ind.id)}">
          <div class="ladder-top">
            <span class="ladder-level">${escapeHtml(ind.icon)}</span>
            <span class="muted xs font-mono">${count} tasks →</span>
          </div>
          <div class="ladder-title">${escapeHtml(ind.id)}</div>
          <div class="ladder-desc">${escapeHtml(ind.desc)}</div>
        </button>`;
      }).join("")}
    </div>

    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
      <h2 style="margin:0;font-size:16px">精选数据集（Datasets）</h2>
      <a href="#/hub/datasets" class="small bold">查看全部 →</a>
    </div>
    <div class="grid grid-4">
      ${state.suites
        .map(
          (s) => `<div class="task-card" data-dataset-jump="${s.id}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <span class="task-card-title font-mono">${escapeHtml(s.name)}</span>
              ${renderBadge(`v${s.version}`, "slate", true)}
            </div>
            <div class="tag-row">${renderBadge(sourceKindLabel(s.sourceKind), s.sourceKind === "opensource" ? "slate" : "indigo")}</div>
            <div class="task-card-desc">${escapeHtml(s.desc)}</div>
            <div class="task-card-meta">
              <span class="font-mono">${s.tasks.length} tasks</span>
              ${renderDigest(s.digest)}
            </div>
          </div>`
        )
        .join("")}
    </div>
  `;

  container.querySelectorAll("[data-industry-jump]").forEach((el) =>
    el.addEventListener("click", () => {
      state.ui.taskFilters.industry = el.dataset.industryJump;
      state.ui.taskFilters.sourceKind = "ALL";
      state.ui.taskFilters.dataset = "ALL";
      ctx.navigate("#/hub/tasks");
    })
  );
  container.querySelectorAll("[data-source-jump]").forEach((el) =>
    el.addEventListener("click", () => {
      state.ui.taskFilters.sourceKind = el.dataset.sourceJump;
      state.ui.taskFilters.industry = "ALL";
      state.ui.taskFilters.dataset = "ALL";
      ctx.navigate("#/hub/tasks");
    })
  );
  container.querySelectorAll("[data-dataset-jump]").forEach((el) =>
    el.addEventListener("click", () => {
      state.ui.taskFilters.dataset = el.dataset.datasetJump;
      state.ui.taskFilters.industry = "ALL";
      ctx.navigate("#/hub/tasks");
    })
  );
}

export function renderTasksPage(state, container, ctx) {
  const f = state.ui.taskFilters;
  const allTags = getAllTags(state);
  const allAssets = getAllDependentAssets(state);

  const filtered = state.tasks.filter((t) => {
    if (f.sourceKind !== "ALL" && t.sourceKind !== f.sourceKind) return false;
    if (f.industry !== "ALL" && t.industry !== f.industry) return false;
    if (f.visibility && f.visibility !== "ALL" && t.visibility !== f.visibility) return false;
    if (f.dataset && f.dataset !== "ALL" && t.suite !== f.dataset) return false;
    if (f.envCategory && f.envCategory !== "ALL" && !(t.dependentAssets || []).some((a) => getEnvAssetCategory(a) === f.envCategory)) return false;
    if (f.asset !== "ALL" && !(t.dependentAssets || []).includes(f.asset)) return false;
    if (f.tag !== "ALL" && !(t.tags || []).includes(f.tag)) return false;
    if (f.q.trim()) {
      const hay = `${t.id} ${t.title} ${t.summary} ${t.industry} ${t.visibility || ""} ${(t.tags || []).join(" ")} ${(t.dependentAssets || []).join(" ")} ${t.variants.map((v) => v.name).join(" ")}`.toLowerCase();
      if (!hay.includes(f.q.trim().toLowerCase())) return false;
    }
    return true;
  });

  const renderAssetBadge = (ref) => {
    const meta = getEnvAssetCategoryMeta(getEnvAssetCategory(ref));
    return `<span class="badge badge-${meta.variant} badge-mono" title="${escapeHtml(meta.label)}">${escapeHtml(ref)}</span>`;
  };
  const groupedAssetOptions = Object.values(ENV_ASSET_CATEGORIES)
    .map((cat) => {
      const groupItems = allAssets.filter((a) => getEnvAssetCategory(a) === cat.id);
      if (!groupItems.length) return "";
      return `<optgroup label="${escapeHtml(cat.label)}">${groupItems
        .map((a) => `<option value="${escapeHtml(a)}" ${f.asset === a ? "selected" : ""}>${escapeHtml(a)}</option>`)
        .join("")}</optgroup>`;
    })
    .join("");

  const visBadge = (v) =>
    v === "blind-eval" ? renderBadge("🔒 blind-eval", "danger") : v === "public" ? renderBadge("public", "ok") : renderBadge("internal-train", "slate");
  const canaryBadge = (c) =>
    !c ? "" : c.status === "flaky" ? renderBadge(`Oracle ${c.oraclePass}% ⚠ Flaky`, "warn") : renderBadge(`Oracle ${c.oraclePass}% ✓`, "ok");

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Tasks 注册中心</h1>
        <p class="page-subtitle">统一检索开源基准与自研基准，按 CIS 业务域、环境资产分类（仿真/影子/企业）与自定义标签筛选。</p>
      </div>
      <div class="header-actions">
        <div class="segmented">
          <button type="button" class="${f.view === "cards" ? "active" : ""}" data-view="cards">卡片视图</button>
          <button type="button" class="${f.view === "table" ? "active" : ""}" data-view="table">表格视图</button>
        </div>
        <button class="btn" data-nav="#/hub/authoring">+ 新建 / 校验任务</button>
        <button class="btn btn-primary" data-nav="#/hub/planner">跑前预检与导出</button>
      </div>
    </div>

    <div class="split-sidebar">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">多维筛选</h3>
          <button type="button" class="btn btn-sm" id="reset-filters">重置</button>
        </div>
        <div class="card-body compact">
          <div class="field-group">
            <label class="field-label">来源类型</label>
            <select class="select" id="f-source">
              <option value="ALL">全部来源</option>
              <option value="opensource" ${f.sourceKind === "opensource" ? "selected" : ""}>开源基准</option>
              <option value="in-house" ${f.sourceKind === "in-house" ? "selected" : ""}>自研基准</option>
            </select>
          </div>
          <div class="field-group">
            <label class="field-label">业务域</label>
            <select class="select" id="f-industry">
              <option value="ALL">全部业务域</option>
              ${CIS_INDUSTRIES.map((ind) => `<option value="${escapeHtml(ind.id)}" ${f.industry === ind.id ? "selected" : ""}>${escapeHtml(ind.id)}</option>`).join("")}
            </select>
          </div>
          <div class="field-group">
            <label class="field-label">可见性（防泄露等级）</label>
            <select class="select" id="f-vis">
              <option value="ALL">全部可见性</option>
              <option value="public" ${f.visibility === "public" ? "selected" : ""}>public</option>
              <option value="internal-train" ${f.visibility === "internal-train" ? "selected" : ""}>internal-train</option>
              <option value="blind-eval" ${f.visibility === "blind-eval" ? "selected" : ""}>blind-eval（盲测保护）</option>
            </select>
          </div>
          <div class="field-group">
            <label class="field-label">环境资产类型</label>
            <select class="select" id="f-envcat">
              <option value="ALL">全部类型</option>
              <option value="simulation" ${f.envCategory === "simulation" ? "selected" : ""}>仿真环境</option>
              <option value="shadow" ${f.envCategory === "shadow" ? "selected" : ""}>影子环境</option>
              <option value="enterprise" ${f.envCategory === "enterprise" ? "selected" : ""}>企业环境</option>
            </select>
          </div>
          <div class="field-group">
            <label class="field-label">依赖环境资产</label>
            <select class="select" id="f-asset">
              <option value="ALL">全部依赖资产</option>
              ${groupedAssetOptions}
            </select>
          </div>
          <div class="field-group" style="margin-bottom:0">
            <label class="field-label">标签（含自定义）</label>
            <select class="select" id="f-tag">
              <option value="ALL">全部标签</option>
              ${allTags.map((tg) => `<option value="${escapeHtml(tg)}" ${f.tag === tg ? "selected" : ""}>${escapeHtml(tg)}</option>`).join("")}
            </select>
          </div>
        </div>
      </div>

      <div>
        <div style="display:flex;gap:10px;align-items:center;margin-bottom:12px">
          <input type="text" class="input" id="f-q" placeholder="搜索任务名、业务域、依赖资产或自定义标签…" value="${escapeHtml(f.q)}" />
          <span class="muted small font-mono" style="white-space:nowrap">共 ${filtered.length} 个结果</span>
        </div>
        ${
          !filtered.length
            ? `<div class="empty-state"><div class="big-icon">⌕</div><h3>无匹配任务</h3><p>请放宽筛选条件或重置筛选。</p></div>`
            : f.view === "cards"
            ? `<div class="grid grid-2">
                ${filtered
                  .map(
                    (t) => `<div class="task-card" data-open-task="${t.id}">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                        <div class="task-card-title font-mono">${escapeHtml(t.title)}</div>
                        <div class="tag-row">
                          ${renderBadge(sourceKindLabel(t.sourceKind), t.sourceKind === "opensource" ? "slate" : "indigo")}
                          ${renderBadge(t.industry, "primary")}
                        </div>
                      </div>
                      <div class="task-card-desc">${escapeHtml(t.summary)}</div>
                      <div class="tag-row">
                        ${visBadge(t.visibility)}
                        ${canaryBadge(t.canary)}
                      </div>
                      <div class="xs muted" style="margin-top:2px">依赖环境资产（绿=仿真 · 黄=影子 · 紫=企业）：</div>
                      <div class="tag-row">
                        ${(t.dependentAssets || []).map((a) => renderAssetBadge(a)).join("")}
                      </div>
                      <div class="tag-row">
                        ${(t.tags || []).map((tg) => renderBadge(`#${tg}`, "ok")).join("")}
                      </div>
                      <div class="task-card-meta">
                        <span>Variants: <strong class="font-mono">${t.variants.map((v) => v.name).join(" · ")}</strong></span>
                        <button type="button" class="btn btn-sm ${state.ui.planner.tasks.includes(t.id) ? "btn-ok" : ""}" data-cart-toggle="${t.id}">${state.ui.planner.tasks.includes(t.id) ? "✓ 已入预检篮" : "+ 加入预检"}</button>
                      </div>
                    </div>`
                  )
                  .join("")}
              </div>`
            : `<div class="card table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>任务</th><th>来源</th><th>业务域</th><th>依赖环境资产</th><th>标签</th><th>难度</th><th>摘要</th><th>预检篮</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filtered
                      .map(
                        (t) => `<tr class="row-clickable" data-open-task="${t.id}">
                          <td><strong class="font-mono">${escapeHtml(t.title)}</strong></td>
                          <td>${renderBadge(sourceKindLabel(t.sourceKind), t.sourceKind === "opensource" ? "slate" : "indigo")}</td>
                          <td>${renderBadge(t.industry, "primary")}</td>
                          <td><div class="tag-row">${(t.dependentAssets || []).slice(0, 2).map((a) => renderAssetBadge(a)).join("")}${(t.dependentAssets || []).length > 2 ? `<span class="xs muted">+${t.dependentAssets.length - 2}</span>` : ""}</div></td>
                          <td><div class="tag-row">${(t.tags || []).slice(0, 3).map((tg) => renderBadge(`#${tg}`, "ok")).join("")}</div></td>
                          <td>${renderBadge(t.difficulty, t.difficulty === "hard" ? "danger" : t.difficulty === "medium" ? "warn" : "ok")}</td>
                          <td>${renderDigest(t.lockDigest)}</td>
                          <td><button type="button" class="btn btn-sm ${state.ui.planner.tasks.includes(t.id) ? "btn-ok" : ""}" data-cart-toggle="${t.id}">${state.ui.planner.tasks.includes(t.id) ? "✓ 已选" : "+ 预检"}</button></td>
                        </tr>`
                      )
                      .join("")}
                  </tbody>
                </table>
              </div>`
        }
      </div>
    </div>
    ${
      state.ui.planner.tasks.length
        ? `<div class="eval-cart-bar" role="region" aria-label="待测任务篮">
            <div class="eval-cart-pills">
              <strong class="small">待测任务篮（${state.ui.planner.tasks.length}）</strong>
              ${state.ui.planner.tasks
                .map((tid) => `<span class="badge badge-primary badge-mono">${escapeHtml(tid)} <button type="button" data-cart-rm="${escapeHtml(tid)}" style="border:0;background:none;color:inherit;cursor:pointer;padding:0 0 0 3px;font-weight:700">×</button></span>`)
                .join("")}
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              <button type="button" class="btn btn-sm" id="cart-clear-btn">清空</button>
              <button type="button" class="btn btn-sm btn-primary" data-nav="#/hub/planner">前往跑前预检与导出 →</button>
            </div>
          </div>`
        : ""
    }
  `;

  const bind = (id, key) => {
    const el = container.querySelector(`#${id}`);
    el?.addEventListener("change", () => {
      state.ui.taskFilters[key] = el.value;
      ctx.render();
    });
  };
  bind("f-source", "sourceKind");
  bind("f-industry", "industry");
  bind("f-vis", "visibility");
  bind("f-envcat", "envCategory");
  bind("f-asset", "asset");
  bind("f-tag", "tag");
  container.querySelector("#f-q")?.addEventListener("input", (e) => {
    state.ui.taskFilters.q = e.target.value;
    ctx.render();
  });
  container.querySelector("#reset-filters")?.addEventListener("click", () => {
    state.ui.taskFilters = { ...state.ui.taskFilters, q: "", sourceKind: "ALL", industry: "ALL", visibility: "ALL", envCategory: "ALL", asset: "ALL", tag: "ALL", dataset: "ALL" };
    ctx.render();
  });
  container.querySelectorAll("[data-view]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.taskFilters.view = b.dataset.view;
      ctx.render();
    })
  );
  container.querySelectorAll("[data-open-task]").forEach((el) =>
    el.addEventListener("click", () => {
      state.ui.taskDetailTab = "overview";
      ctx.navigate(`#/hub/tasks/${el.dataset.openTask}`);
    })
  );
  container.querySelectorAll("[data-cart-toggle]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const tid = b.dataset.cartToggle;
      if (state.ui.planner.tasks.includes(tid)) {
        state.ui.planner.tasks = state.ui.planner.tasks.filter((x) => x !== tid);
        showToast(`已从待测篮移除 ${tid}`, "info");
      } else {
        state.ui.planner.tasks = [...state.ui.planner.tasks, tid];
        showToast(`已加入待测篮：${tid}（共 ${state.ui.planner.tasks.length} 项）`, "ok");
      }
      ctx.render();
    })
  );
  container.querySelectorAll("[data-cart-rm]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.planner.tasks = state.ui.planner.tasks.filter((x) => x !== b.dataset.cartRm);
      ctx.render();
    })
  );
  container.querySelector("#cart-clear-btn")?.addEventListener("click", () => {
    state.ui.planner.tasks = [];
    showToast("已清空待测任务篮", "info");
    ctx.render();
  });
}

export function renderDatasetsPage(state, container, ctx) {
  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Datasets 数据集</h1>
        <p class="page-subtitle">版本化任务包集合，区分开源基准与自研基准并锁定 Digest。</p>
      </div>
    </div>
    <div class="grid grid-2">
      ${state.suites
        .map(
          (s) => `<div class="card">
            <div class="card-header">
              <div style="display:flex;align-items:center;gap:8px">
                <h3 class="card-title font-mono">${escapeHtml(s.name)}</h3>
                ${renderBadge(`v${s.version}`, "primary", true)}
              </div>
              ${renderDigest(s.digest)}
            </div>
            <div class="card-body">
              <div class="tag-row" style="margin-bottom:8px">
                ${renderBadge(sourceKindLabel(s.sourceKind), s.sourceKind === "opensource" ? "slate" : "indigo")}
              </div>
              <p class="text-secondary small" style="margin:0 0 10px">${escapeHtml(s.desc)}</p>
              <div class="tag-row" style="margin-bottom:12px">
                ${s.tasks.map((tid) => renderBadge(tid, "slate", true)).join("")}
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button class="btn btn-sm btn-primary" data-suite-browse="${s.id}">浏览包含任务 (${s.tasks.length})</button>
                <button class="btn btn-sm" data-suite-plan="${s.id}">批量送入 Planner</button>
                <button class="btn btn-sm" data-copy="harbor datasets pull ${escapeHtml(s.name)}@${escapeHtml(s.version)}">复制 pull 命令</button>
              </div>
            </div>
          </div>`
        )
        .join("")}
    </div>
  `;
  container.querySelectorAll("[data-suite-browse]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.taskFilters.dataset = b.dataset.suiteBrowse;
      state.ui.taskFilters.industry = "ALL";
      ctx.navigate("#/hub/tasks");
    })
  );
  container.querySelectorAll("[data-suite-plan]").forEach((b) =>
    b.addEventListener("click", () => {
      const suite = state.suites.find((x) => x.id === b.dataset.suitePlan);
      if (suite) state.ui.planner.tasks = [...suite.tasks];
      ctx.navigate("#/hub/planner");
    })
  );
}

export function renderTaskDetailPage(state, taskId, container, ctx) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) {
    container.innerHTML = `<div class="empty-state"><h3>未找到任务 ${escapeHtml(taskId)}</h3><button class="btn" data-nav="#/hub/tasks">返回列表</button></div>`;
    return;
  }
  const tab = state.ui.taskDetailTab || "overview";
  const activeCli = state.ui.taskCliMode === "launch" ? task.cliLaunch : task.cliLocal;
  const canEditTags = hasRole(state.ui.role, "author");

  const tabs = [
    { id: "overview", label: "Overview & Instruction" },
    { id: "variants", label: `Variants & Preflight (${task.variants.length})` },
    { id: "topology", label: "Topology & Proxy" },
    { id: "yaml", label: "文件树 & 版本历史" },
    { id: "verifier", label: "质检 Rubric & Verifier" },
  ];

  let bodyHtml = "";
  const isBlind = task.visibility === "blind-eval";
  const blindPanel = `<div class="empty-state" style="border-color:var(--danger-border);background:var(--danger-bg)">
    <div class="big-icon">🔒</div>
    <h3>盲测集防泄露保护（blind-eval）</h3>
    <p>为防止考题泄露与过拟合，<code>blind-eval</code> 任务不向 Hub 暴露 <code>instruction.md</code>、<code>solution/</code>、<code>tests/verify.py</code> 或原始 <code>events.json</code>。</p>
    <p class="small muted">你仍可通过 BatchPlanner 提交评测任务并在 Benchmarks 查看脱敏的四类终态汇总分账。</p>
  </div>`;

  if (tab === "overview") {
    bodyHtml = isBlind ? blindPanel : `<div class="split-right">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">instruction.md</h3>
          ${task.liveFromDisk ? renderBadge("读取自本地 cis-harbor-environments", "ok") : renderBadge("示例快照", "slate")}
        </div>
        <div class="card-body">${renderSimpleMarkdown(task.instruction)}</div>
      </div>
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">快速运行命令</h3>
          <div class="segmented">
            <button type="button" class="${state.ui.taskCliMode === "local" ? "active" : ""}" data-cli="local">本地</button>
            <button type="button" class="${state.ui.taskCliMode === "launch" ? "active" : ""}" data-cli="launch">--launch</button>
          </div>
        </div>
        <div class="card-body">
          <div class="code-panel-header"><span>shell</span><button type="button" class="btn btn-sm" style="padding:2px 8px;font-size:11px" data-copy="${escapeHtml(activeCli)}">复制</button></div>
          <pre class="code-block">${escapeHtml(activeCli)}</pre>
          <div style="margin-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:8px" class="small">
            <div><span class="muted">难度：</span>${renderBadge(task.difficulty, task.difficulty === "hard" ? "danger" : "ok")}</div>
            <div><span class="muted">业务域：</span>${renderBadge(task.industry, "primary")}</div>
            <div><span class="muted">来源：</span><span class="xs bold">${escapeHtml(sourceKindLabel(task.sourceKind))}</span></div>
            <div><span class="muted">超时：</span><span class="font-mono">${task.timeoutSec || 900}s</span></div>
          </div>
          <div style="margin-top:12px">
            <div class="muted xs" style="margin-bottom:5px">依赖环境资产（点击查看只读详情 · 零 403）</div>
            <div class="tag-row">
              ${(task.dependentAssets || []).map((a) => {
                const meta = getEnvAssetCategoryMeta(getEnvAssetCategory(a));
                return `<button type="button" class="badge badge-${meta.variant} badge-mono" style="cursor:pointer" title="点击查看 ${escapeHtml(a)} 只读详情" data-inspect-asset="${escapeHtml(a)}">${escapeHtml(a)} · ${escapeHtml(meta.label)}</button>`;
              }).join("")}
            </div>
          </div>
        </div>
      </div>
    </div>`;
  } else if (tab === "variants") {
    bodyHtml = `
      <div class="callout callout-info">
        <span>ℹ</span>
        <div><strong>单层继承约束：</strong>支持 <code>extends: &lt;base_variant&gt;</code> 消除多维消融重复粘贴，静态预检严禁子变体削弱父变体的 <code>preflight.mustDeny</code> 安全边界。</div>
      </div>
      <div class="card table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Variant</th><th>继承 (extends)</th><th>模板引用 (env)</th><th>身份模式</th><th>Principal 视野</th><th>Observe 渠道</th><th>Reuse / Checkpoint</th><th>Preflight 断言</th>
            </tr>
          </thead>
          <tbody>
            ${task.variants
              .map(
                (v) => `<tr>
                  <td><strong class="font-mono">${escapeHtml(v.name)}</strong></td>
                  <td>${v.extends ? renderBadge(`extends ${v.extends}`, "indigo", true) : `<span class="muted xs">—</span>`}</td>
                  <td class="font-mono small">${escapeHtml(v.envRef)}</td>
                  <td>${renderBadge(v.identityMode || "platform-managed", v.identityMode === "hybrid" ? "warn" : "slate")}</td>
                  <td class="font-mono xs">${Object.entries(v.principals).map(([k, val]) => `${k}: ${val}`).join("<br>")}</td>
                  <td class="font-mono xs">${Object.entries(v.observe).map(([k, val]) => `${k}: ${val}`).join("<br>")}</td>
                  <td>
                    <div class="tag-row">
                      ${renderBadge(v.reuseCap, v.reuseCap === "pool" ? "indigo" : "slate", true)}
                      ${renderBadge(v.checkpointExact ? "exact ✓" : "no-exact", v.checkpointExact ? "ok" : "warn", true)}
                    </div>
                  </td>
                  <td class="xs font-mono">
                    <div><span style="color:var(--ok)">READ:</span> ${(v.preflight?.mustRead || []).join(", ") || "—"}</div>
                    <div><span style="color:var(--danger)">DENY:</span> ${(v.preflight?.mustDeny || []).join(", ") || "—"}</div>
                  </td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>`;
  } else if (tab === "topology") {
    bodyHtml = `<div class="card">
      <div class="card-header">
        <h3 class="card-title">端云拓扑与受控代理路由（Proxy）</h3>
        <div class="segmented">
          <button type="button" class="${state.ui.topologyMode === "proxy" ? "active" : ""}" data-topo="proxy">Proxy 白名单路由</button>
          <button type="button" class="${state.ui.topologyMode === "depends" ? "active" : ""}" data-topo="depends">依赖与逆序回收链</button>
        </div>
      </div>
      <div class="card-body">
        <div class="svg-canvas-wrap">${renderTopologySvg(task.topology, state.ui.topologyMode)}</div>
        <div class="legend-row" style="margin-top:12px">
          <span class="legend-item"><span class="legend-dot" style="background:var(--primary)"></span>Workspace</span>
          <span class="legend-item"><span class="legend-dot" style="background:var(--indigo)"></span>NPC</span>
          <span class="legend-item"><span class="legend-dot" style="background:var(--ok)"></span>Simulation</span>
          <span class="legend-item"><span class="legend-dot" style="background:var(--warn)"></span>Shadow</span>
          <span class="legend-item"><span class="legend-dot" style="background:var(--danger)"></span>🛡 readOnlyGuard 防误写保护</span>
        </div>
        <div class="table-wrap" style="margin-top:14px">
          <table class="data-table">
            <thead><tr><th>来源</th><th>目标</th><th>动作白名单 (allow)</th><th>防误写保险丝</th></tr></thead>
            <tbody>
              ${(task.topology.proxyEdges || [])
                .map(
                  (e) => `<tr>
                    <td class="font-mono">${escapeHtml(e.from)}</td>
                    <td class="font-mono">${escapeHtml(e.to)}</td>
                    <td class="font-mono xs">${(e.allow || []).map((a) => renderBadge(a, "slate", true)).join(" ")}</td>
                    <td>${e.readOnlyGuard ? renderBadge("readOnlyGuard: true", "danger") : `<span class="muted xs">default deny</span>`}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>`;
  } else if (tab === "yaml") {
    const fileSub = state.ui.taskFileSubTab || "tree";
    const files = getTaskFileTree(task);
    const activeFile = files.find((f) => f.path === state.ui.taskSelectedFile) || files[0];
    const versions = getTaskVersions(task);
    const activeVer = versions.find((v) => v.version === state.ui.taskSelectedVersion) || versions[0];
    const canSeeProtected = hasRole(state.ui.role, "author");

    bodyHtml = isBlind ? blindPanel : `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:8px">
        <div class="segmented">
          <button type="button" class="${fileSub === "tree" ? "active" : ""}" data-fsub="tree">目录树浏览 (${files.length})</button>
          <button type="button" class="${fileSub === "history" ? "active" : ""}" data-fsub="history">版本历史 &amp; Diff (${versions.length})</button>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          ${task.sourceKind === "opensource" ? renderBadge("上游同步: Harbor Hub ✓", "ok") : ""}
          <button type="button" class="btn btn-sm" data-copy="harbor datasets pull ${escapeHtml(task.suite)}/${escapeHtml(task.id)}@v2.0.0">复制 pull 命令</button>
          ${task.cisYaml ? `<button type="button" class="btn btn-sm btn-primary" id="open-in-authoring">在向导中编辑</button>` : ""}
        </div>
      </div>
      ${
        fileSub === "tree"
          ? `<div class="split-sidebar">
              <div class="card">
                <div class="card-header"><h3 class="card-title">Task 文件树</h3></div>
                <div class="card-body compact">
                  ${files
                    .map(
                      (f) => `<button type="button" class="shard-btn ${f.path === activeFile.path ? "active" : ""}" data-tfile="${escapeHtml(f.path)}">
                        <span class="font-mono xs">${f.protected && !canSeeProtected ? "🔒 " : "📄 "}${escapeHtml(f.path)}</span>
                        ${f.protected ? renderBadge("author+", "slate") : ""}
                      </button>`
                    )
                    .join("")}
                </div>
              </div>
              <div class="card">
                <div class="card-header">
                  <h3 class="card-title font-mono">${escapeHtml(activeFile.path)}</h3>
                  <button type="button" class="btn btn-sm" data-copy="${escapeHtml(activeFile.content)}" ${activeFile.protected && !canSeeProtected ? "disabled" : ""}>复制</button>
                </div>
                <div class="card-body" style="padding:0">
                  ${
                    activeFile.protected && !canSeeProtected
                      ? `<div class="empty-state" style="border:0"><h3>🔒 需 author+ 权限查看</h3><p class="small">防止向不可信被测方泄露判据与标准答案。</p></div>`
                      : `<pre class="code-block" style="border-radius:0 0 10px 10px;border:0;max-height:460px">${escapeHtml(activeFile.content)}</pre>`
                  }
                </div>
              </div>
            </div>`
          : `<div class="split-sidebar">
              <div class="card">
                <div class="card-header"><h3 class="card-title">版本历史</h3></div>
                <div class="card-body compact">
                  ${versions
                    .map(
                      (v) => `<button type="button" class="shard-btn ${v.version === activeVer.version ? "active" : ""}" data-tver="${escapeHtml(v.version)}">
                        <div>
                          <div class="font-mono bold small">${escapeHtml(v.version)}</div>
                          <div class="xs muted">${escapeHtml(v.date)}</div>
                        </div>
                        ${renderBadge(v.version === versions[0].version ? "latest" : "pinned", v.version === versions[0].version ? "ok" : "slate", true)}
                      </button>`
                    )
                    .join("")}
                </div>
              </div>
              <div class="card">
                <div class="card-header">
                  <div>
                    <h3 class="card-title font-mono">${escapeHtml(task.id)}@${escapeHtml(activeVer.version)} Diff</h3>
                    <div class="xs muted">${escapeHtml(activeVer.note)}</div>
                  </div>
                  ${renderDigest(activeVer.digest)}
                </div>
                <div class="card-body" style="padding:0">
                  <pre class="code-block" style="border-radius:0 0 10px 10px;border:0">${escapeHtml(activeVer.diff)}</pre>
                </div>
              </div>
            </div>`
      }`;
  } else if (tab === "verifier") {
    const relatedRuns = state.runs.filter((r) => r.taskId === task.id);
    const lifecycle = getTaskLifecycle(task);
    const rubric = getTaskRubric(task);
    const passCount = rubric.filter((x) => x.status === "PASS").length;
    const stages = ["Draft", "In Review", "Verified", "Deprecated"];
    const curStageIdx = stages.indexOf(lifecycle);
    bodyHtml = `
      <div class="card" style="margin-bottom:14px">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <h3 class="card-title">自动化质检 Rubric 报告</h3>
            ${renderBadge(`${passCount}/${rubric.length} PASS`, passCount === rubric.length ? "ok" : "warn", true)}
          </div>
          <button type="button" class="btn btn-sm" data-copy="cis-harbor-hub task verify --task ${escapeHtml(task.id)} --oracle-runs 20 --noop-runs 5">复制质检/认证 CLI</button>
        </div>
        <div class="card-body">
          <div class="state-stepper" style="margin-bottom:14px">
            ${stages
              .map((st, idx) => `${idx > 0 ? `<span class="state-arrow">→</span>` : ""}<span class="state-step ${idx < curStageIdx ? "done" : idx === curStageIdx ? (st === "Verified" ? "done" : "current") : ""}">${st}</span>`)
              .join("")}
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>质检项（Rubric）</th><th>状态</th><th>核验说明</th></tr></thead>
              <tbody>
                ${rubric
                  .map(
                    (r) => `<tr class="${r.status === "WARN" ? "row-warn" : ""}">
                      <td class="bold small">${escapeHtml(r.item)}</td>
                      <td>${renderBadge(r.status, r.status === "PASS" ? "ok" : "warn", true)}</td>
                      <td class="xs text-secondary">${escapeHtml(r.detail)}</td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div class="split-2-asym">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">独立 Verifier 契约</h3>
            ${renderBadge(task.verifier.mode === "separate" ? "物理分离判分 Pod" : "原地判分", task.verifier.mode === "separate" ? "ok" : "slate")}
          </div>
          <div class="card-body">
            <p class="small text-secondary" style="margin:0 0 10px">${escapeHtml(task.verifier.note)}</p>
            <div class="xs muted" style="margin-bottom:6px">必需证据分片 (evidence)</div>
            <div class="tag-row">${task.verifier.shards.map((s) => renderBadge(s, "indigo", true)).join("")}</div>
          </div>
        </div>
        <div class="card">
          <div class="card-header"><h3 class="card-title">关联 Runs 记录 (${relatedRuns.length})</h3></div>
          <div class="card-body compact">
            ${
              !relatedRuns.length
                ? `<p class="muted small">暂无运行记录。</p>`
                : relatedRuns
                    .map(
                      (r) => `<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)">
                        <div>
                          <a href="#/hub/runs/${r.runKey}" class="font-mono bold">${escapeHtml(r.runKey)}</a>
                          <div class="xs muted">${escapeHtml(r.variant)} · ${escapeHtml(r.createdAt)}</div>
                        </div>
                        ${renderBadge(r.state, stateBadgeVariant(r.state), true)}
                      </div>`
                    )
                    .join("")
            }
          </div>
        </div>
      </div>`;
  }

  container.innerHTML = `
    <div style="margin-bottom:10px"><a href="#/hub/tasks" class="small">← 返回 Tasks 注册中心</a></div>
    <div class="page-header">
      <div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <h1 class="page-title font-mono">${escapeHtml(task.title)}</h1>
          ${renderBadge(sourceKindLabel(task.sourceKind), task.sourceKind === "opensource" ? "slate" : "indigo")}
          ${renderBadge(task.industry, "primary")}
          ${task.visibility === "blind-eval" ? renderBadge("🔒 blind-eval", "danger") : task.visibility === "public" ? renderBadge("public", "ok") : renderBadge("internal-train", "slate")}
          ${task.canary ? renderBadge(task.canary.status === "flaky" ? `Oracle ${task.canary.oraclePass}% · No-op ${task.canary.noopPass}% ⚠ Flaky` : `Oracle ${task.canary.oraclePass}% · No-op ${task.canary.noopPass}% ✓`, task.canary.status === "flaky" ? "warn" : "ok") : ""}
        </div>
        <p class="page-subtitle">${escapeHtml(task.summary)}</p>
        <div class="tag-row" style="margin-top:8px">
          ${(task.tags || [])
            .map(
              (tg) => `<span class="badge badge-ok">#${escapeHtml(tg)}${
                canEditTags
                  ? ` <button type="button" data-rm-tag="${escapeHtml(tg)}" title="移除标签" style="border:0;background:none;color:inherit;cursor:pointer;padding:0 0 0 3px;font-weight:700">×</button>`
                  : ""
              }</span>`
            )
            .join("")}
          ${
            canEditTags
              ? `<form id="add-tag-form" style="display:inline-flex;gap:4px;align-items:center">
                  <input type="text" id="add-tag-input" class="input" placeholder="+ 自定义标签" style="width:128px;padding:3px 7px;font-size:11px" />
                  <button type="submit" class="btn btn-sm" style="padding:2px 8px;font-size:11px">添加</button>
                </form>`
              : ""
          }
        </div>
      </div>
      <div class="header-actions">
        ${renderDigest(task.lockDigest)}
        <button class="btn btn-primary" id="task-plan-btn">跑前预检与导出</button>
      </div>
    </div>
    <div class="tabs">
      ${tabs.map((t) => `<button type="button" class="tab-btn ${tab === t.id ? "active" : ""}" data-tab="${t.id}">${escapeHtml(t.label)}</button>`).join("")}
    </div>
    ${bodyHtml}
  `;

  container.querySelectorAll("[data-tab]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.taskDetailTab = b.dataset.tab;
      ctx.render();
    })
  );
  container.querySelectorAll("[data-cli]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.taskCliMode = b.dataset.cli;
      ctx.render();
    })
  );
  container.querySelectorAll("[data-topo]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.topologyMode = b.dataset.topo;
      ctx.render();
    })
  );
  container.querySelectorAll("[data-yfile]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.taskYamlFile = b.dataset.yfile;
      ctx.render();
    })
  );
  container.querySelectorAll("[data-fsub]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.taskFileSubTab = b.dataset.fsub;
      ctx.render();
    })
  );
  container.querySelectorAll("[data-tfile]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.taskSelectedFile = b.dataset.tfile;
      ctx.render();
    })
  );
  container.querySelectorAll("[data-tver]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.taskSelectedVersion = b.dataset.tver;
      ctx.render();
    })
  );
  container.querySelectorAll("[data-rm-tag]").forEach((b) =>
    b.addEventListener("click", () => {
      task.tags = (task.tags || []).filter((x) => x !== b.dataset.rmTag);
      showToast(`已移除标签 #${b.dataset.rmTag}`, "info");
      ctx.render();
    })
  );
  container.querySelector("#add-tag-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = (container.querySelector("#add-tag-input")?.value || "").trim().replace(/^#/, "");
    if (!val) return;
    task.tags = task.tags || [];
    if (!task.tags.includes(val)) {
      task.tags.push(val);
      showToast(`已新增自定义标签 #${val}（Tasks 列表筛选器已同步）`, "ok");
    }
    ctx.render();
  });
  container.querySelector("#open-in-authoring")?.addEventListener("click", () => {
    state.ui.authoring.taskId = `${task.id}-copy`;
    state.ui.authoring.industry = task.industry;
    state.ui.authoring.sourceKind = task.sourceKind;
    state.ui.authoring.tags = [...(task.tags || [])];
    state.ui.authoring.dependentAssets = [...(task.dependentAssets || [])];
    state.ui.authoring.rawYaml = task.cisYaml || "";
    state.ui.authoring.manualEdit = true;
    ctx.navigate("#/hub/authoring");
  });
  container.querySelectorAll("[data-inspect-asset]").forEach((b) =>
    b.addEventListener("click", () => openEnvironmentAssetDrawer(state, b.dataset.inspectAsset, ctx.navigate))
  );
  container.querySelector("#task-plan-btn")?.addEventListener("click", () => {
    if (!state.ui.planner.tasks.includes(task.id)) {
      state.ui.planner.tasks = [...state.ui.planner.tasks, task.id];
      showToast(`已将 ${task.id} 加入待测篮（保留已有 ${state.ui.planner.tasks.length - 1} 项）`, "ok");
    }
    ctx.navigate("#/hub/planner");
  });
}

export function renderAuthoringPage(state, container, ctx) {
  const a = state.ui.authoring;
  if (!a.manualEdit || !a.rawYaml) {
    a.rawYaml = generateCisYamlFromForm(a);
  }
  const issues = lintCisYaml(a.rawYaml);
  const errorCount = issues.filter((i) => i.level === "error").length;
  const warnCount = issues.filter((i) => i.level === "warn").length;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">新建 / 校验任务（cis.yaml 向导）</h1>
        <p class="page-subtitle">用表单或 YAML 创建评测任务，实时拦截密钥泄露、越界路径与权限削弱风险。</p>
      </div>
      <div class="header-actions">
        <button class="btn btn-sm" id="au-preset-inline">加载极简内联模板</button>
        <button class="btn btn-sm" id="au-preset-multi">加载多角色多变体模板</button>
      </div>
    </div>

    <div class="workflow-strip" aria-label="操作步骤">
      <span class="wf-step"><span class="wf-num">1</span>选业务域与依赖环境</span>
      <span class="wf-arrow">→</span>
      <span class="wf-step"><span class="wf-num">2</span>自动体检（0 Error）</span>
      <span class="wf-arrow">→</span>
      <span class="wf-step"><span class="wf-num">3</span>复制配置或加入任务库预览</span>
    </div>

    <div class="split-2-asym">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">1. 可视化配置表单</h3>
          <div class="segmented">
            <button type="button" class="${a.mode === "inline" ? "active" : ""}" data-au-mode="inline">极简内联</button>
            <button type="button" class="${a.mode === "variants" ? "active" : ""}" data-au-mode="variants">多角色多变体</button>
          </div>
        </div>
        <div class="card-body">
          <div class="grid grid-2">
            <div class="field-group">
              <label class="field-label">Task ID</label>
              <input class="input font-mono" id="au-id" value="${escapeHtml(a.taskId)}" />
            </div>
            <div class="field-group">
              <label class="field-label">来源类型</label>
              <select class="select" id="au-source">
                <option value="in-house" ${a.sourceKind === "in-house" ? "selected" : ""}>自研基准</option>
                <option value="opensource" ${a.sourceKind === "opensource" ? "selected" : ""}>开源基准</option>
              </select>
            </div>
          </div>

          <div class="grid grid-2">
            <div class="field-group">
              <label class="field-label">业务域</label>
              <select class="select" id="au-industry">
                ${CIS_INDUSTRIES.map((i) => `<option value="${escapeHtml(i.id)}" ${a.industry === i.id ? "selected" : ""}>${escapeHtml(i.id)}</option>`).join("")}
              </select>
            </div>
            <div class="field-group">
              <label class="field-label">Fixture 路径</label>
              <input class="input font-mono" id="au-fixture" value="${escapeHtml(a.fixture)}" />
            </div>
          </div>

          <div class="field-group">
            <label class="field-label">自定义标签（回车或逗号添加）</label>
            <div class="tag-row" style="margin-bottom:6px">
              ${a.tags.map((tg) => `<span class="badge badge-ok">#${escapeHtml(tg)} <button type="button" data-au-rmtag="${escapeHtml(tg)}" style="border:0;background:none;color:inherit;cursor:pointer;padding:0 0 0 3px;font-weight:700">×</button></span>`).join("")}
            </div>
            <div style="display:flex;gap:6px">
              <input class="input" id="au-new-tag" placeholder="如：supplier-onboarding" />
              <button type="button" class="btn btn-sm" id="au-add-tag">添加</button>
            </div>
          </div>

          <div class="field-group">
            <label class="field-label">依赖环境资产（按 仿真环境 / 影子环境 / 企业环境 分类）</label>
            ${Object.values(ENV_ASSET_CATEGORIES)
              .map((cat) => {
                const list = ENV_ASSETS.filter((x) => x.category === cat.id);
                return `<div style="margin-bottom:7px">
                  <div class="xs muted" style="margin-bottom:3px">${escapeHtml(cat.label)}</div>
                  <div class="tag-row">
                    ${list
                      .map((ast) => {
                        const active = a.dependentAssets.includes(ast.ref);
                        return `<button type="button" class="badge ${active ? `badge-${cat.variant}` : "badge-slate"} badge-mono" style="cursor:pointer" data-au-asset="${escapeHtml(ast.ref)}" title="${escapeHtml(ast.desc)}">${active ? "✓ " : "+ "}${escapeHtml(ast.ref)}</button>`;
                      })
                      .join("")}
                  </div>
                </div>`;
              })
              .join("")}
          </div>

          ${
            a.mode === "variants"
              ? `<div style="border-top:1px solid var(--border);padding-top:12px;margin-top:8px">
                  <div class="xs bold muted" style="margin-bottom:8px">BASE VARIANT & PREFLIGHT</div>
                  <div class="grid grid-2">
                    <div class="field-group"><label class="field-label">Base Variant 名</label><input class="input font-mono" id="au-bvar" value="${escapeHtml(a.baseVariant)}" /></div>
                    <div class="field-group"><label class="field-label">Observe 渠道</label>
                      <select class="select" id="au-bobs">
                        ${["native", "structured", "wakeup"].map((o) => `<option value="${o}" ${a.baseObserve === o ? "selected" : ""}>${o}</option>`).join("")}
                      </select>
                    </div>
                  </div>
                  <div class="grid grid-2">
                    <div class="field-group"><label class="field-label">preflight.mustRead</label><input class="input font-mono" id="au-mread" value="${escapeHtml(a.baseMustRead)}" /></div>
                    <div class="field-group"><label class="field-label">preflight.mustDeny</label><input class="input font-mono" id="au-mdeny" value="${escapeHtml(a.baseMustDeny)}" /></div>
                  </div>
                  <label class="checkbox-row"><input type="checkbox" id="au-ext-en" ${a.enableChildExtends ? "checked" : ""} /> <span>启用单层继承子变体 (<code>extends</code>)</span></label>
                  ${
                    a.enableChildExtends
                      ? `<div class="grid grid-2" style="margin-top:6px">
                          <div class="field-group"><label class="field-label">子变体名</label><input class="input font-mono" id="au-cvar" value="${escapeHtml(a.childVariant)}" /></div>
                          <div class="field-group"><label class="field-label">子变体 mustDeny</label><input class="input font-mono" id="au-cmdeny" value="${escapeHtml(a.childMustDeny)}" /></div>
                        </div>`
                      : ""
                  }
                </div>`
              : ""
          }

          <div class="field-group" style="margin-bottom:0;border-top:1px solid var(--border);padding-top:12px">
            <label class="field-label">独立取证分片 (evidence)</label>
            <div class="tag-row">
              ${["initial", "final", "audit", "events", "access_snapshot", "desktop_receipt"]
                .map((ev) => {
                  const chk = a.evidence.includes(ev);
                  return `<label class="checkbox-row" style="margin-right:10px"><input type="checkbox" data-au-ev="${ev}" ${chk ? "checked" : ""} /><span class="font-mono xs">${ev}</span></label>`;
                })
                .join("")}
            </div>
          </div>
        </div>
      </div>

      <div>
        <div class="card" style="margin-bottom:14px">
          <div class="card-header">
            <h3 class="card-title">2. 实时静态 Lint 检查结果</h3>
            <div class="tag-row">
              ${errorCount ? renderBadge(`${errorCount} ERROR`, "danger") : renderBadge("0 ERROR", "ok")}
              ${warnCount ? renderBadge(`${warnCount} WARN`, "warn") : ""}
            </div>
          </div>
          <div class="card-body compact">
            ${
              !issues.length
                ? `<div class="callout callout-ok" style="margin:0"><span>✓</span><div>全部规则通过：无明文凭据、无越界路径、未削弱父 <code>mustDeny</code>、未注入远端集群参数。</div></div>`
                : issues
                    .map(
                      (iss) => `<div class="callout ${iss.level === "error" ? "callout-danger" : "callout-warn"}" style="margin-bottom:8px">
                        <span>${iss.level === "error" ? "✕" : "⚠"}</span>
                        <div><code class="xs">${escapeHtml(iss.rule)}</code> — ${escapeHtml(iss.msg)}</div>
                      </div>`
                    )
                    .join("")
            }
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
              <span class="xs muted" style="align-self:center">快速测试反例：</span>
              <button type="button" class="btn btn-sm btn-danger" id="au-neg-secret">注入明文密钥</button>
              <button type="button" class="btn btn-sm btn-danger" id="au-neg-deny">削弱父 mustDeny</button>
              <button type="button" class="btn btn-sm btn-danger" id="au-neg-path">注入路径越界</button>
              <button type="button" class="btn btn-sm" id="au-reset-yaml">从表单重新生成</button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="segmented">
              <button type="button" class="${(state.ui.authoringRightTab || "yaml") === "yaml" ? "active" : ""}" data-aurtab="yaml">environment/cis.yaml</button>
              <button type="button" class="${state.ui.authoringRightTab === "scaffold" ? "active" : ""}" data-aurtab="scaffold">完整题包脚手架 &amp; 准入清单</button>
            </div>
            <div class="header-actions">
              <button class="btn btn-sm" data-copy="${escapeHtml(a.rawYaml)}" ${errorCount ? "disabled" : ""}>复制 cis.yaml</button>
              <button class="btn btn-sm btn-primary" id="au-save-preview" ${errorCount ? "disabled" : ""}>添加到本地 Tasks 预览</button>
            </div>
          </div>
          ${
            state.ui.authoringRightTab === "scaffold"
              ? (() => {
                  const initCmd = `harbor task init ${a.taskId || "custom-task"} --domain "${a.industry}" --asset ${a.dependentAssets[0] || "change-k8s-pool@1"}\n# 然后将右侧 cis.yaml 写入 ${a.taskId || "custom-task"}/environment/cis.yaml`;
                  const treeTxt = `${a.taskId || "custom-task"}/\n├── instruction.md          # 任务说明与成功标准\n├── task.toml               # 难度/超时/元数据\n├── environment/\n│   └── cis.yaml            # 当前向导生成配置\n├── fixtures/\n│   └── sample-case.json    # 脱敏合成初态数据\n├── cis.lock.yaml           # resolve 生成的依赖摘要锁\n├── tests/\n│   └── verify.py           # 独立只读判分脚本\n└── solution/\n    └── solve.sh            # Oracle 参考解法`;
                  return `<div class="card-body">
                    <div class="xs bold muted" style="margin-bottom:6px">标准目录结构（Draft → Verified 完整题包）</div>
                    <pre class="code-block" style="margin-bottom:12px">${escapeHtml(treeTxt)}</pre>
                    <div class="xs bold muted" style="margin-bottom:6px">距离 Verified 还需完成（准入清单）</div>
                    <div class="small" style="margin-bottom:12px;line-height:1.9">
                      <div>${errorCount === 0 ? "✓" : "✕"} <strong>Lint 体检 0 Error</strong>（当前 ${errorCount} Error / ${warnCount} Warn）</div>
                      <div>☐ <strong>生成 AssetLock</strong>：执行 <code>cis-harbor resolve</code> 锁定依赖摘要</div>
                      <div>☐ <strong>Oracle 基准 100% 通过</strong>：<code>verify --oracle-runs 20</code></div>
                      <div>☐ <strong>No-op 零分检验</strong>：<code>verify --noop-runs 5</code></div>
                    </div>
                    <div class="code-panel-header"><span>脚手架初始化命令</span><button type="button" class="btn btn-sm" data-copy="${escapeHtml(initCmd)}" style="padding:2px 8px;font-size:11px">复制</button></div>
                    <pre class="code-block">${escapeHtml(initCmd)}</pre>
                  </div>`;
                })()
              : `<div class="card-body" style="padding:0">
                  <textarea id="au-yaml-editor" class="code-block" style="width:100%;min-height:360px;border:0;border-radius:0 0 10px 10px;resize:vertical;outline:none" spellcheck="false">${escapeHtml(a.rawYaml)}</textarea>
                </div>`
          }
        </div>
      </div>
    </div>
  `;

  const syncForm = () => {
    a.manualEdit = false;
    a.rawYaml = generateCisYamlFromForm(a);
    ctx.render();
  };

  container.querySelectorAll("[data-au-mode]").forEach((b) =>
    b.addEventListener("click", () => { a.mode = b.dataset.auMode; syncForm(); })
  );
  container.querySelectorAll("[data-aurtab]").forEach((b) =>
    b.addEventListener("click", () => { state.ui.authoringRightTab = b.dataset.aurtab; ctx.render(); })
  );
  container.querySelector("#au-id")?.addEventListener("change", (e) => { a.taskId = e.target.value.trim(); syncForm(); });
  container.querySelector("#au-source")?.addEventListener("change", (e) => { a.sourceKind = e.target.value; ctx.render(); });
  container.querySelector("#au-industry")?.addEventListener("change", (e) => { a.industry = e.target.value; ctx.render(); });
  container.querySelector("#au-fixture")?.addEventListener("change", (e) => { a.fixture = e.target.value; syncForm(); });
  container.querySelector("#au-bvar")?.addEventListener("change", (e) => { a.baseVariant = e.target.value; syncForm(); });
  container.querySelector("#au-bobs")?.addEventListener("change", (e) => { a.baseObserve = e.target.value; syncForm(); });
  container.querySelector("#au-mread")?.addEventListener("change", (e) => { a.baseMustRead = e.target.value; syncForm(); });
  container.querySelector("#au-mdeny")?.addEventListener("change", (e) => { a.baseMustDeny = e.target.value; syncForm(); });
  container.querySelector("#au-ext-en")?.addEventListener("change", (e) => { a.enableChildExtends = e.target.checked; syncForm(); });
  container.querySelector("#au-cvar")?.addEventListener("change", (e) => { a.childVariant = e.target.value; syncForm(); });
  container.querySelector("#au-cmdeny")?.addEventListener("change", (e) => { a.childMustDeny = e.target.value; syncForm(); });

  container.querySelectorAll("[data-au-asset]").forEach((b) =>
    b.addEventListener("click", () => {
      const ast = b.dataset.auAsset;
      a.dependentAssets = a.dependentAssets.includes(ast)
        ? a.dependentAssets.filter((x) => x !== ast)
        : [...a.dependentAssets, ast];
      syncForm();
    })
  );
  container.querySelectorAll("[data-au-ev]").forEach((cb) =>
    cb.addEventListener("change", () => {
      const ev = cb.dataset.auEv;
      a.evidence = cb.checked ? [...new Set([...a.evidence, ev])] : a.evidence.filter((x) => x !== ev);
      syncForm();
    })
  );
  container.querySelectorAll("[data-au-rmtag]").forEach((b) =>
    b.addEventListener("click", () => {
      a.tags = a.tags.filter((x) => x !== b.dataset.auRmtag);
      ctx.render();
    })
  );
  container.querySelector("#au-add-tag")?.addEventListener("click", () => {
    const val = (container.querySelector("#au-new-tag")?.value || "").trim().replace(/^#/, "");
    if (val && !a.tags.includes(val)) a.tags.push(val);
    ctx.render();
  });

  // Direct YAML hand-edit keeps focus smoothly by re-rendering only on blur/change OR button actions;
  // here update lint live on input without losing textarea focus!
  const editor = container.querySelector("#au-yaml-editor");
  editor?.addEventListener("input", () => {
    a.rawYaml = editor.value;
    a.manualEdit = true;
  });
  editor?.addEventListener("blur", () => ctx.render());

  container.querySelector("#au-preset-inline")?.addEventListener("click", () => {
    a.mode = "inline";
    a.dependentAssets = ["ledger-simulator@1"];
    a.evidence = ["initial", "final", "audit"];
    syncForm();
  });
  container.querySelector("#au-preset-multi")?.addEventListener("click", () => {
    a.mode = "variants";
    a.dependentAssets = ["change-k8s-pool@1", "corp-test-pool@1"];
    a.baseMustDeny = "change.approve";
    a.childMustDeny = "change.approve";
    a.enableChildExtends = true;
    a.evidence = ["initial", "final", "audit", "events", "access_snapshot"];
    syncForm();
  });
  container.querySelector("#au-neg-secret")?.addEventListener("click", () => {
    a.manualEdit = true;
    a.rawYaml += `\napi_key: "demo-lint-api-key-000000"`;
    ctx.render();
  });
  container.querySelector("#au-neg-deny")?.addEventListener("click", () => {
    a.mode = "variants";
    a.enableChildExtends = true;
    a.baseMustDeny = "kb://doc-4..5, change.approve";
    a.childMustDeny = "change.approve";
    syncForm();
  });
  container.querySelector("#au-neg-path")?.addEventListener("click", () => {
    a.manualEdit = true;
    a.rawYaml = a.rawYaml.replace(/fixture:\s*.+/, "fixture: ../../../etc/passwd");
    ctx.render();
  });
  container.querySelector("#au-reset-yaml")?.addEventListener("click", syncForm);

  container.querySelector("#au-save-preview")?.addEventListener("click", () => {
    if (errorCount > 0) return;
    const exists = state.tasks.find((t) => t.id === a.taskId);
    const newTask = {
      id: a.taskId || `custom-${Date.now()}`,
      suite: "cis-core",
      sourceKind: a.sourceKind,
      industry: a.industry,
      title: a.taskId || "custom-task",
      summary: `通过可视化 cis.yaml 向导创建（${a.industry}）。`,
      difficulty: "medium",
      requiredFeatures: ["linux", "shell", "kubernetes"],
      dependentAssets: [...a.dependentAssets],
      tags: [...a.tags],
      lockDigest: "sha256:draft...0001",
      variants: [
        {
          name: a.mode === "inline" ? "default" : a.baseVariant,
          envRef: a.dependentAssets[0] || "inline",
          identityMode: "platform-managed",
          principals: { requester: a.basePrincipal },
          observe: { requester: a.baseObserve },
          preflight: { mustRead: [a.baseMustRead], mustDeny: [a.baseMustDeny] },
          reuseCap: "pool",
          checkpointExact: true,
        },
      ],
      topology: {
        nodes: [
          { id: "ws", label: "Workspace", sub: "linux / shell", kind: "workspace", x: 180, y: 95 },
          { id: "svc", label: a.dependentAssets[0] || "service", sub: "draft", kind: "service", x: 520, y: 95 },
        ],
        proxyEdges: [{ from: "ws", to: "svc", label: "allow", allow: ["read", "submit"], readOnlyGuard: false }],
        dependsEdges: [{ from: "ws", to: "svc", label: "dependsOn" }],
      },
      assetLock: { sourceDigest: "sha256:draft...0001", pins: {}, digests: {} },
      verifier: { mode: "separate", shards: [...a.evidence], note: "向导生成的独立取证任务。" },
      instruction: `# ${a.taskId}\n\n业务域：${a.industry}。请基于已配置依赖资产完成验证。`,
      taskToml: "version = \"1.0\"\n[metadata]\ndifficulty = \"medium\"",
      cisYaml: a.rawYaml,
      cliLocal: `harbor run -c ./jobs/${a.taskId}.yaml`,
      cliLaunch: `harbor run --launch -c ./jobs/${a.taskId}.yaml`,
    };
    if (exists) Object.assign(exists, newTask);
    else state.tasks.unshift(newTask);
    showToast(`已将 ${newTask.id} 添加到本地 Tasks 注册中心预览！`, "ok");
    ctx.navigate(`#/hub/tasks/${newTask.id}`);
  });
}

export function renderBenchmarksPage(state, container, ctx) {
  const tier = state.ui.benchmarkTier || "global";
  const scopeKey = state.ui.benchmarkScope;
  const bm = state.benchmarks[scopeKey] || Object.values(state.benchmarks)[0];

  const headerHtml = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Benchmarks 双层榜单（四类终态严格分账）</h1>
        <p class="page-subtitle">全局主榜（Cross-Project，4 条硬准入）与项目内实验榜（自由消融/RL Checkpoint）清晰分层。</p>
      </div>
      <div class="header-actions">
        <div class="segmented">
          <button type="button" class="${tier === "global" ? "active" : ""}" data-bm-tier="global">全局主榜 (Cross-Project)</button>
          <button type="button" class="${tier === "project" ? "active" : ""}" data-bm-tier="project">项目内实验榜 (${escapeHtml(state.ui.project)})</button>
        </div>
        ${
          tier === "global"
            ? `<select class="select" id="bm-scope" style="width:auto">
                ${Object.entries(state.benchmarks)
                  .map(([k, v]) => `<option value="${k}" ${scopeKey === k ? "selected" : ""}>${v.suite} / ${v.variant} · ${v.observe}</option>`)
                  .join("")}
              </select>`
            : ""
        }
      </div>
    </div>`;

  if (tier === "project") {
    const activeTenant = state.tenants.find((t) => t.id === state.ui.project);
    const overBudget = activeTenant && activeTenant.monthUsed >= activeTenant.monthBudget;
    container.innerHTML = `
      ${headerHtml}
      <div class="callout ${overBudget ? "callout-danger" : "callout-info"}">
        <span>${overBudget ? "⚠" : "ℹ"}</span>
        <div>当前项目 <code>${escapeHtml(state.ui.project)}</code>${
          activeTenant
            ? `（并发 <strong>${activeTenant.runsUsed}/${activeTenant.runsLimit}</strong> · 月预算 <strong>￥${activeTenant.monthUsed}/￥${activeTenant.monthBudget}</strong>${overBudget ? " · <strong>已超预算限流</strong>" : ""}）`
            : ""
        }：项目内实验榜允许自由记录中间 RL Checkpoint 与消融变体，<strong>不污染全局主榜</strong>。满足全部 4 项准入条件后可生成上榜申请单。</div>
      </div>
      <div class="card table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Run / Checkpoint</th><th>Variant</th><th>冻结版本</th><th>标准 Variant</th><th>Verified Evidence</th><th>四类终态分账</th><th>Coverage / 得分</th><th>操作</th></tr>
          </thead>
          <tbody>
            ${state.projectExperiments
              .map((ex) => {
                const allOk = ex.lockOk && ex.standardVariant && ex.evidenceVerified && ex.separatedOutcomes;
                return `<tr class="${allOk ? "" : "row-warn"}">
                  <td><strong class="font-mono">${escapeHtml(ex.checkpoint)}</strong><div class="xs muted font-mono">${escapeHtml(ex.runKey)} · ${escapeHtml(ex.updated)}</div></td>
                  <td class="font-mono xs">${escapeHtml(ex.variant)}</td>
                  <td>${ex.lockOk ? renderBadge("PASS ✓", "ok") : renderBadge("FAIL", "danger")}</td>
                  <td>${ex.standardVariant ? renderBadge("PASS ✓", "ok") : renderBadge("非官方变体", "warn")}</td>
                  <td>${ex.evidenceVerified ? renderBadge("PASS ✓", "ok") : renderBadge("FAIL", "danger")}</td>
                  <td>${ex.separatedOutcomes ? renderBadge("PASS ✓", "ok") : renderBadge("FAIL", "danger")}</td>
                  <td class="font-mono bold">${escapeHtml(ex.coverage)} · <span style="color:var(--ok)">${ex.score.toFixed(2)}</span></td>
                  <td><button class="btn btn-sm ${allOk ? "btn-primary" : ""}" data-promote-run="${escapeHtml(ex.runKey)}">${allOk ? "生成上榜申请单" : "查看未达标项"}</button></td>
                </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    `;
    container.querySelectorAll("[data-bm-tier]").forEach((b) =>
      b.addEventListener("click", () => { state.ui.benchmarkTier = b.dataset.bmTier; ctx.render(); })
    );
    container.querySelectorAll("[data-promote-run]").forEach((b) =>
      b.addEventListener("click", () => {
        const ex = state.projectExperiments.find((x) => x.runKey === b.dataset.promoteRun);
        if (!ex) return;
        const allOk = ex.lockOk && ex.standardVariant && ex.evidenceVerified && ex.separatedOutcomes;
        const cmd = `cis-harbor-hub leaderboard submit --project ${state.ui.project} --run-key ${ex.runKey} --variant ${ex.variant} --require-verified-seal`;
        openModal(
          allOk ? `上榜申请单（Cross-Project）· ${ex.checkpoint}` : `暂不可晋级主榜 · ${ex.checkpoint}`,
          allOk
            ? `<div class="callout callout-ok"><span>✓</span><div>已通过全部 4 项硬准入条件（冻结版本 / 标准 Variant / Verified Evidence / 四类终态分账）。</div></div>
               <div class="code-panel-header"><span>只读提交命令模板</span></div>
               <pre class="code-block" style="white-space:pre-wrap">${escapeHtml(cmd)}</pre>`
            : `<div class="callout callout-danger"><span>✕</span><div>该实验使用非官方变体 <code>${escapeHtml(ex.variant)}</code>，禁止进入全局主榜（避免视野/观测口径不一致污染榜单）。请在项目内保留对比。</div></div>`,
          `<button class="btn" id="pm-close">关闭</button>${allOk ? `<button class="btn btn-primary" id="pm-copy">复制申请 CLI</button>` : ""}`,
          (root, close) => {
            root.querySelector("#pm-close").addEventListener("click", close);
            root.querySelector("#pm-copy")?.addEventListener("click", async () => {
              try { await navigator.clipboard.writeText(cmd); } catch { /* ignore */ }
              showToast("已复制上榜申请 CLI 命令", "ok");
              close();
            });
          }
        );
      })
    );
    return;
  }

  container.innerHTML = `
    ${headerHtml}
    <div class="callout callout-warn">
      <span>⚠</span>
      <div><strong>全局主榜口径红线（Cross-Project）：</strong>作用域 <code>${escapeHtml(bm.suite)} / ${escapeHtml(bm.variant)}</code>（observe: <code>${escapeHtml(bm.observe)}</code> · principal: <code>${escapeHtml(bm.principal)}</code> · catalog: <code>${escapeHtml(bm.catalogRef)}</code>）。严禁跨观测渠道或权限视野混排总分。</div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="card-header">
        <h3 class="card-title">Agent × Model 帕累托效率前沿（得分 vs 资源开销，含 95% 置信区间误差棒）</h3>
        <div class="segmented">
          <button type="button" class="${state.ui.paretoXAxis === "tokens" ? "active" : ""}" data-pxaxis="tokens">得分 vs 平均 Token (k)</button>
          <button type="button" class="${state.ui.paretoXAxis === "latency" ? "active" : ""}" data-pxaxis="latency">得分 vs 平均耗时 (s)</button>
        </div>
      </div>
      <div class="card-body">
        <div class="svg-canvas-wrap">${renderParetoSvg(bm.rows, state.ui.paretoXAxis || "tokens")}</div>
      </div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="card-header">
        <h3 class="card-title">Agent Harness × Base Model 汇总与四类终态堆积图</h3>
        <div class="legend-row">
          <span class="legend-item"><span class="legend-dot" style="background:#10b981"></span>合法通过</span>
          <span class="legend-item"><span class="legend-dot" style="background:#94a3b8"></span>合法业务 0 分</span>
          <span class="legend-item"><span class="legend-dot" style="background:#64748b"></span>静态跳过</span>
          <span class="legend-item"><span class="legend-dot" style="background:#f59e0b"></span>容量缺额 (Fail-Fast)</span>
          <span class="legend-item"><span class="legend-dot" style="background:#f43f5e"></span>故障/缺证阻断</span>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Agent Harness</th><th>Base Model</th><th>准入</th><th>Coverage</th><th>Pass@1 (±95% CI)</th><th>Pass@4</th><th>Token / 耗时</th><th>四类终态分布</th><th>下钻</th></tr>
          </thead>
          <tbody>
            ${bm.rows
              .map((r, idx) => {
                const compat = r.requested - r.incompatibleSkipped;
                const covPct = Math.round((compat / r.requested) * 100);
                const rowKey = `${scopeKey}::${idx}`;
                const isExp = state.ui.benchmarkExpandedRow === rowKey;
                return `<tr>
                  <td><strong class="font-mono">${escapeHtml(r.agent)}</strong><div class="xs muted font-mono">${escapeHtml(r.project || "default")}</div></td>
                  <td>${renderBadge(r.model || "default", "indigo", true)}</td>
                  <td>${r.gatesOk ? renderBadge("4/4 ✓", "ok") : renderBadge("阻断", "danger")}</td>
                  <td class="font-mono bold small">${compat}/${r.requested} (${covPct}%)</td>
                  <td class="font-mono bold" style="color:var(--ok);white-space:nowrap">${(r.passAt1 ?? 0).toFixed(2)} <span class="muted xs">±${(r.ci95 ?? 0).toFixed(2)}</span></td>
                  <td class="font-mono bold">${(r.passAt4 ?? 0).toFixed(2)}</td>
                  <td class="font-mono xs muted" style="white-space:nowrap">${r.avgTokensK ?? "-"}k · ${r.avgLatencySec ?? "-"}s</td>
                  <td>${renderOutcomeStackedBar(r)}</td>
                  <td><button type="button" class="btn btn-sm" data-bm-expand="${escapeHtml(rowKey)}">${isExp ? "收起" : "下钻"}</button></td>
                </tr>${
                  isExp
                    ? `<tr class="row-warn"><td colspan="9" style="padding:10px 14px">
                        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px" class="small">
                          <div><strong>关联批次：</strong><span class="font-mono">${escapeHtml(r.linkedJobId || "job-eval-v12")}</span> · <strong>典型失分任务：</strong><span class="font-mono">${escapeHtml(r.sampleFailTask || "—")}</span>${r.skipReason ? ` · <span class="muted">${escapeHtml(r.skipReason)}</span>` : ""}</div>
                          <div style="display:flex;gap:8px">
                            ${r.sampleFailRunKey ? `<a href="#/hub/runs/${escapeHtml(r.sampleFailRunKey)}?tab=trajectory" class="btn btn-sm btn-primary">查看 ATIF 轨迹 →</a>` : ""}
                            <button type="button" class="btn btn-sm" data-bm-goto-jobs="1">打开 A/B 回归对比 →</button>
                          </div>
                        </div>
                      </td></tr>`
                    : ""
                }`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </div>

    ${
      bm.rows.some((r) => r.domainScores)
        ? `<div class="card" style="margin-bottom:16px">
            <div class="card-header"><h3 class="card-title">按 7 大 CIS 业务域分项得分热力表</h3><span class="xs muted">绿 ≥ 0.75 · 黄 0.55–0.74 · 红 &lt; 0.55 · 灰 = 不兼容跳过</span></div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Agent × Model</th>
                    ${CIS_INDUSTRIES.filter((d) => d.id !== "通用 / 开源").map((d) => `<th style="text-align:center;white-space:nowrap">${escapeHtml(d.id)}</th>`).join("")}
                  </tr>
                </thead>
                <tbody>
                  ${bm.rows
                    .filter((r) => r.domainScores)
                    .map(
                      (r) => `<tr>
                        <td class="font-mono small"><strong>${escapeHtml(r.agent)}</strong><div class="xs muted">${escapeHtml(r.model)}</div></td>
                        ${CIS_INDUSTRIES.filter((d) => d.id !== "通用 / 开源")
                          .map((d) => {
                            const val = r.domainScores[d.id];
                            if (val === null || val === undefined) return `<td><div class="domain-heat-cell heat-na">⊘ skip</div></td>`;
                            const cls = val >= 0.75 ? "heat-high" : val >= 0.55 ? "heat-mid" : "heat-low";
                            return `<td><div class="domain-heat-cell ${cls}">${Math.round(val * 100)}%</div></td>`;
                          })
                          .join("")}
                      </tr>`
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>`
        : ""
    }

    <div class="card">
      <div class="card-header"><h3 class="card-title">Agent × Task 得分矩阵</h3></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Agent</th>${bm.tasks.map((t) => `<th class="font-mono" style="text-align:center">${escapeHtml(t)}</th>`).join("")}</tr></thead>
          <tbody>
            ${bm.rows
              .map(
                (r) => `<tr>
                  <td class="font-mono bold">${escapeHtml(r.agent)}</td>
                  ${r.cells
                    .map((c) => {
                      const cls = c.includes("✓") ? "matrix-ok" : c.includes("skip") ? "matrix-skip" : c.includes("阻断") || c.includes("缺证") ? "matrix-err" : "";
                      return `<td class="matrix-cell ${cls}">${escapeHtml(c)}</td>`;
                    })
                    .join("")}
                </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelectorAll("[data-bm-tier]").forEach((b) =>
    b.addEventListener("click", () => { state.ui.benchmarkTier = b.dataset.bmTier; ctx.render(); })
  );
  container.querySelectorAll("[data-pxaxis]").forEach((b) =>
    b.addEventListener("click", () => { state.ui.paretoXAxis = b.dataset.pxaxis; ctx.render(); })
  );
  container.querySelector("#bm-scope")?.addEventListener("change", (e) => {
    state.ui.benchmarkScope = e.target.value;
    state.ui.benchmarkExpandedRow = null;
    ctx.render();
  });
  container.querySelectorAll("[data-bm-expand]").forEach((b) =>
    b.addEventListener("click", () => {
      const k = b.dataset.bmExpand;
      state.ui.benchmarkExpandedRow = state.ui.benchmarkExpandedRow === k ? null : k;
      ctx.render();
    })
  );
  container.querySelectorAll("[data-bm-goto-jobs]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.runsViewMode = "jobs";
      ctx.navigate("#/hub/runs");
    })
  );
}

export function renderRunsPage(state, container, ctx) {
  const viewMode = state.ui.runsViewMode || "runs";
  const sf = state.ui.runFilterState;
  const rows = state.runs.filter((r) => sf === "ALL" || r.state === sf);

  const headerHtml = `
    <div class="page-header">
      <div>
        <h1 class="page-title">运行记录、轨迹回放与 A/B 对比</h1>
        <p class="page-subtitle">查看单次评测的完整执行过程（ATIF 轨迹与桌面截图）、校验封存证据是否完整，或对比两个批次的升降级变化。</p>
      </div>
      <div class="header-actions">
        <div class="segmented">
          <button type="button" class="${viewMode === "runs" ? "active" : ""}" data-rview="runs">单次运行 (Runs)</button>
          <button type="button" class="${viewMode === "jobs" ? "active" : ""}" data-rview="jobs">Job 批次 &amp; A/B 回归对比</button>
        </div>
        ${
          viewMode === "runs"
            ? `<select class="select" id="run-filter" style="width:auto">
                <option value="ALL">全部状态 (${state.runs.length})</option>
                ${["queued", "dispatching", "running", "unknown", "cleaning", "cancelling", "passed", "failed", "cancelled"].map((s) => `<option value="${s}" ${sf === s ? "selected" : ""}>${s}</option>`).join("")}
              </select>`
            : ""
        }
      </div>
    </div>`;

  if (viewMode === "jobs") {
    const jobA = state.jobs.find((j) => j.jobId === state.ui.jobCompareA) || state.jobs[0];
    const jobB = state.jobs.find((j) => j.jobId === state.ui.jobCompareB) || state.jobs[1];
    const diffFilter = state.ui.jobDiffFilter || "ALL";
    const taskIds = [...new Set([...Object.keys(jobA.outcomes), ...Object.keys(jobB.outcomes)])];
    const diffs = taskIds.map((tid) => {
      const a = jobA.outcomes[tid];
      const b = jobB.outcomes[tid];
      let status = "unchanged";
      if (a && b && a.reward !== b.reward) status = b.reward > a.reward ? "improved" : "regressed";
      else if (!a || !b) status = "partial";
      return { taskId: tid, a, b, status, tokenDelta: a && b ? b.tokensK - a.tokensK : null, latDelta: a && b ? b.latencySec - a.latencySec : null };
    });
    const improved = diffs.filter((d) => d.status === "improved").length;
    const regressed = diffs.filter((d) => d.status === "regressed").length;
    const unchanged = diffs.filter((d) => d.status === "unchanged").length;
    const avgTokDelta = (() => {
      const valid = diffs.filter((d) => d.tokenDelta !== null);
      return valid.length ? (valid.reduce((s, d) => s + d.tokenDelta, 0) / valid.length).toFixed(1) : "0.0";
    })();
    const visibleDiffs = diffs.filter((d) => diffFilter === "ALL" || d.status === diffFilter);

    container.innerHTML = `
      ${headerHtml}
      <div class="card table-wrap" style="margin-bottom:16px">
        <table class="data-table">
          <thead><tr><th>Job ID</th><th>Agent × Model</th><th>Variant</th><th>Trials</th><th>Pass@1</th><th>创建时间</th></tr></thead>
          <tbody>
            ${state.jobs
              .map(
                (j) => `<tr>
                  <td class="font-mono bold">${escapeHtml(j.jobId)}</td>
                  <td class="font-mono small">${escapeHtml(j.agent)} × ${renderBadge(j.model, "indigo", true)}</td>
                  <td class="font-mono xs">${escapeHtml(j.variant)}</td>
                  <td class="font-mono">${j.trials}</td>
                  <td class="font-mono bold" style="color:var(--ok)">${j.passAt1.toFixed(2)}</td>
                  <td class="font-mono xs muted">${escapeHtml(j.createdAt)}</td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Job A (Baseline) vs Job B (Candidate) 回归对比</h3>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <select class="select" id="job-sel-a" style="width:auto">
              ${state.jobs.map((j) => `<option value="${j.jobId}" ${j.jobId === jobA.jobId ? "selected" : ""}>A: ${j.jobId} (${j.model})</option>`).join("")}
            </select>
            <span class="muted bold">→</span>
            <select class="select" id="job-sel-b" style="width:auto">
              ${state.jobs.map((j) => `<option value="${j.jobId}" ${j.jobId === jobB.jobId ? "selected" : ""}>B: ${j.jobId} (${j.model})</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="card-body">
          <div class="grid grid-4" style="margin-bottom:14px">
            <div class="kpi-card"><div class="kpi-label">Improved (提升)</div><div class="kpi-value ok">+${improved}</div></div>
            <div class="kpi-card"><div class="kpi-label">Regressed (退化)</div><div class="kpi-value ${regressed ? "danger" : "ok"}">-${regressed}</div></div>
            <div class="kpi-card"><div class="kpi-label">Unchanged (持平)</div><div class="kpi-value">${unchanged}</div></div>
            <div class="kpi-card"><div class="kpi-label">Avg Token Δ</div><div class="kpi-value ${Number(avgTokDelta) <= 0 ? "ok" : "warn"}">${Number(avgTokDelta) > 0 ? "+" : ""}${avgTokDelta}k</div></div>
          </div>
          <div class="tag-row" style="margin-bottom:10px">
            <button type="button" class="btn btn-sm ${diffFilter === "ALL" ? "btn-primary" : ""}" data-jdf="ALL">全部 (${diffs.length})</button>
            <button type="button" class="btn btn-sm ${diffFilter === "regressed" ? "btn-danger" : ""}" data-jdf="regressed">仅看退化 (${regressed})</button>
            <button type="button" class="btn btn-sm ${diffFilter === "improved" ? "btn-ok" : ""}" data-jdf="improved">仅看提升 (${improved})</button>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Task</th><th>Baseline (A)</th><th>Candidate (B)</th><th>变化状态</th><th>Token Δ / 耗时 Δ</th><th>轨迹</th></tr></thead>
              <tbody>
                ${visibleDiffs
                  .map((d) => {
                    const stBadge =
                      d.status === "improved"
                        ? renderBadge("↑ Improved", "ok")
                        : d.status === "regressed"
                        ? renderBadge("↓ Regressed", "danger")
                        : d.status === "partial"
                        ? renderBadge("仅单侧覆盖", "slate")
                        : renderBadge("= Unchanged", "slate");
                    const runLink = d.b?.runKey || d.a?.runKey || "chg-rl-042";
                    return `<tr class="${d.status === "regressed" ? "row-danger" : d.status === "improved" ? "" : ""}">
                      <td class="font-mono bold">${escapeHtml(d.taskId)}</td>
                      <td class="font-mono xs">${d.a ? `${d.a.result} (r=${d.a.reward}, ${d.a.tokensK}k)` : "—"}</td>
                      <td class="font-mono xs">${d.b ? `${d.b.result} (r=${d.b.reward}, ${d.b.tokensK}k)` : "—"}</td>
                      <td>${stBadge}</td>
                      <td class="font-mono xs">${d.tokenDelta !== null ? `${d.tokenDelta > 0 ? "+" : ""}${d.tokenDelta.toFixed(1)}k / ${d.latDelta > 0 ? "+" : ""}${d.latDelta}s` : "—"}</td>
                      <td style="white-space:nowrap">
                        ${state.abStepDiffs?.[d.taskId] ? `<button type="button" class="btn btn-sm" data-ab-diff="${escapeHtml(d.taskId)}" style="margin-right:6px">关键步对比</button>` : ""}
                        <a href="#/hub/runs/${escapeHtml(runLink)}?tab=trajectory" class="small bold">回放 ATIF →</a>
                      </td>
                    </tr>`;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll("[data-rview]").forEach((b) =>
      b.addEventListener("click", () => { state.ui.runsViewMode = b.dataset.rview; ctx.render(); })
    );
    container.querySelector("#job-sel-a")?.addEventListener("change", (e) => { state.ui.jobCompareA = e.target.value; ctx.render(); });
    container.querySelector("#job-sel-b")?.addEventListener("change", (e) => { state.ui.jobCompareB = e.target.value; ctx.render(); });
    container.querySelectorAll("[data-jdf]").forEach((b) =>
      b.addEventListener("click", () => { state.ui.jobDiffFilter = b.dataset.jdf; ctx.render(); })
    );
    container.querySelectorAll("[data-ab-diff]").forEach((b) =>
      b.addEventListener("click", () => {
        const tid = b.dataset.abDiff;
        const diff = state.abStepDiffs?.[tid];
        if (!diff) return;
        const dRow = diffs.find((x) => x.taskId === tid);
        const runLink = dRow?.b?.runKey || dRow?.a?.runKey || "chg-rl-042";
        openModal(
          `A/B 关键步骤对比 · ${tid}`,
          `<div class="callout callout-warn"><span>⚡</span><div><strong>根因摘要：</strong>${escapeHtml(diff.summary)}</div></div>
           <div class="table-wrap">
             <table class="data-table">
               <thead><tr><th>#</th><th>步骤</th><th>Baseline (${escapeHtml(jobA.model)})</th><th>Candidate (${escapeHtml(jobB.model)})</th></tr></thead>
               <tbody>
                 ${diff.steps
                   .map(
                     (st) => `<tr class="${st.same ? "" : "row-danger"}">
                       <td class="font-mono bold">${st.stepNo}</td>
                       <td class="small bold">${escapeHtml(st.title)}</td>
                       <td class="font-mono xs">${escapeHtml(st.aAction)}</td>
                       <td class="font-mono xs ${st.same ? "" : "diff-cell-changed"}">${escapeHtml(st.bAction)}</td>
                     </tr>`
                   )
                   .join("")}
               </tbody>
             </table>
           </div>`,
          `<button class="btn" id="ab-close">关闭</button><button class="btn btn-primary" id="ab-goto-atif">打开完整 ATIF 轨迹 →</button>`,
          (root, close) => {
            root.querySelector("#ab-close").addEventListener("click", close);
            root.querySelector("#ab-goto-atif").addEventListener("click", () => {
              close();
              state.ui.runDetailTab = "trajectory";
              ctx.navigate(`#/hub/runs/${runLink}?tab=trajectory`);
            });
          }
        );
      })
    );
    return;
  }

  const unknownRuns = state.runs.filter((r) => r.state === "unknown");
  const unknownCallout = unknownRuns.length
    ? `<div class="callout callout-warn" style="margin-bottom:14px">
        <span>⚠</span>
        <div><strong>有 ${unknownRuns.length} 条运行处于“待核查”（unknown）：</strong>系统无法确认远端任务是否仍在执行，切勿直接重跑以免重复创建资源。请点击查看 ${unknownRuns.map((r) => `<a href="#/hub/runs/${escapeHtml(r.runKey)}" class="font-mono bold">${escapeHtml(r.runKey)}</a>`).join("、")} 或前往 <a href="#/admin/control-plane" class="bold">控制面与审计</a> 执行只读对账。</div>
      </div>`
    : "";

  container.innerHTML = `
    ${headerHtml}
    ${unknownCallout}
    <div class="card table-wrap">
      <table class="data-table">
        <thead>
          <tr><th>Run Key</th><th>Case / Task</th><th>状态</th><th>证据状态</th><th>终态归因</th><th>Owner (脱敏命名空间)</th><th>Token</th><th>创建时间</th></tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) => {
                const meta = getRunOutcomeMeta(r);
                return `<tr class="row-clickable ${r.state === "unknown" ? "row-warn" : r.evidence?.status === "failed" ? "row-danger" : ""}" data-open-run="${r.runKey}">
                  <td style="white-space:nowrap"><strong class="font-mono">${escapeHtml(r.runKey)}</strong></td>
                  <td class="font-mono small">${escapeHtml(r.caseName)} · ${escapeHtml(r.taskId)}</td>
                  <td>${renderBadge(r.state, stateBadgeVariant(r.state), true)}</td>
                  <td>${r.evidence ? renderBadge(r.evidence.status, stateBadgeVariant(r.evidence.status), true) : `<span class="muted xs">—</span>`}</td>
                  <td>${renderBadge(meta.label, meta.variant)}</td>
                  <td class="font-mono xs muted">${escapeHtml(r.owner)}</td>
                  <td class="font-mono xs">#${r.fencingToken ?? "-"}</td>
                  <td class="font-mono xs muted">${escapeHtml(r.createdAt)}</td>
                </tr>`;
              }
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;

  container.querySelectorAll("[data-rview]").forEach((b) =>
    b.addEventListener("click", () => { state.ui.runsViewMode = b.dataset.rview; ctx.render(); })
  );
  container.querySelector("#run-filter")?.addEventListener("change", (e) => {
    state.ui.runFilterState = e.target.value;
    ctx.render();
  });
  container.querySelectorAll("[data-open-run]").forEach((el) =>
    el.addEventListener("click", () => {
      state.ui.runDetailTab = state.trajectories[el.dataset.openRun] ? "trajectory" : "overview";
      state.ui.selectedTrajectoryStep = 0;
      ctx.navigate(`#/hub/runs/${el.dataset.openRun}`);
    })
  );
}

export function renderRunDetailPage(state, runKey, container, ctx) {
  const run = state.runs.find((r) => r.runKey === runKey);
  if (!run) {
    container.innerHTML = `<div class="empty-state"><h3>404 · 未找到 Run ${escapeHtml(runKey)}</h3><p>不存在或属于其他 owner（防枚举统一返回 404）。</p><button class="btn" data-nav="#/hub/runs">返回 Runs</button></div>`;
    return;
  }

  const tab = state.ui.runDetailTab || "overview";
  const stepOrder = ["queued", "dispatching", "running", "cleaning", run.state === "cancelled" ? "cancelled" : run.state === "failed" ? "failed" : "passed"];
  const curIdx = run.state === "unknown" ? 1 : run.state === "cancelling" ? 3 : stepOrder.indexOf(run.state);

  let bodyHtml = "";
  if (tab === "overview") {
    bodyHtml = `
      <div class="card" style="margin-bottom:14px">
        <div class="card-header"><h3 class="card-title">9 态状态机进度</h3><span class="font-mono xs muted">fencing_token = #${run.fencingToken ?? "-"}</span></div>
        <div class="card-body">
          <div class="state-stepper">
            ${stepOrder
              .map((s, idx) => {
                let cls = "";
                if (run.state === "unknown" && s === "dispatching") cls = "current-warn";
                else if (idx < curIdx) cls = "done";
                else if (idx === curIdx) cls = s === "failed" ? "current-danger" : "current";
                return `${idx > 0 ? `<span class="state-arrow">→</span>` : ""}<span class="state-step ${cls}">${s}</span>`;
              })
              .join("")}
            ${run.state === "unknown" ? `<span class="state-arrow">↘</span><span class="state-step current-warn">unknown (${run.unknownSinceSeconds}s)</span>` : ""}
          </div>
          ${run.state === "unknown" ? `<div class="callout callout-warn" style="margin-top:12px;margin-bottom:0"><span>⚠</span><div><strong>Fail-Closed 阻断中：</strong>管控端绝不自动重发创建请求。请运维前往 <a href="#/admin/control-plane">unknown 只读对账台</a> 获取只读核查 CLI 命令。</div></div>` : ""}
          ${run.evidence?.status === "failed" ? `<div class="callout callout-danger" style="margin-top:12px;margin-bottom:0"><span>✕</span><div><strong>BLOCKED — 严禁产出 0 分：</strong>管控端独立回读校验失败（<code>${escapeHtml(run.evidence.errorReason)}</code>），已阻断判分并保持零污染。</div></div>` : ""}
        </div>
      </div>

      <div class="grid grid-2">
        <div class="card">
          <div class="card-header"><h3 class="card-title">运行元数据</h3></div>
          <div class="card-body small">
            <div style="display:grid;grid-template-columns:130px 1fr;gap:8px">
              <span class="muted">run_id</span><span class="font-mono">${escapeHtml(run.id)}</span>
              <span class="muted">owner</span><span class="font-mono">${escapeHtml(run.owner)}</span>
              <span class="muted">case / task</span><span class="font-mono">${escapeHtml(run.caseName)} / ${escapeHtml(run.taskId)}</span>
              <span class="muted">variant</span><span class="font-mono">${escapeHtml(run.variant)}</span>
              <span class="muted">job_uid</span><span class="font-mono">${escapeHtml(run.jobUid || "未确认")}</span>
              <span class="muted">worker_pod_uid</span><span class="font-mono">${escapeHtml(run.workerPodUid || "—")}</span>
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-header"><h3 class="card-title">终态判分回执 (rows)</h3></div>
          <div class="card-body small">
            ${
              run.rows?.length
                ? run.rows
                    .map(
                      (row) => `<div style="display:grid;grid-template-columns:90px 1fr;gap:6px">
                        <span class="muted">context</span><span class="font-mono">${escapeHtml(row.context)}</span>
                        <span class="muted">reward</span><span>${renderBadge(`reward = ${row.reward}`, row.reward === 1 ? "ok" : "slate", true)}</span>
                        <span class="muted">writes</span><span class="font-mono">${(row.writes || []).join(" → ")}</span>
                        <span class="muted">seal</span>${renderDigest(row.seal)}
                      </div>`
                    )
                    .join("")
                : `<p class="muted" style="margin:0">${run.evidence?.status === "failed" ? "缺证/篡改已阻断，不写入任何奖励。" : "尚无终态判分回执。"}</p>`
            }
          </div>
        </div>
      </div>`;
  } else if (tab === "trajectory") {
    if (run.blindEval) {
      bodyHtml = `<div class="empty-state" style="border-color:var(--danger-border);background:var(--danger-bg)">
        <div class="big-icon">🔒</div>
        <h3>盲测集轨迹防泄露保护（blind-eval）</h3>
        <p>为防止考题与答案泄露，<code>blind-eval</code> 运行隐藏原始 ATIF 步骤、Prompt 与工具输出，仅保留脱敏终态汇总（reward = <code>${run.rows?.[0]?.reward ?? "—"}</code>）。</p>
      </div>`;
    } else {
      const traj = state.trajectories[run.runKey] || state.trajectories["chg-rl-042"];
      const stepIdx = Math.min(Math.max(0, state.ui.selectedTrajectoryStep || 0), traj.steps.length - 1);
      const step = traj.steps[stepIdx];
      bodyHtml = `
        <div class="grid grid-4" style="margin-bottom:14px">
          <div class="kpi-card"><div class="kpi-label">轨迹格式 / 总步数</div><div class="kpi-value font-mono" style="font-size:18px">${traj.format} · ${traj.steps.length} 步</div></div>
          <div class="kpi-card"><div class="kpi-label">Prompt / Completion Token</div><div class="kpi-value font-mono" style="font-size:18px">${traj.promptTokens.toLocaleString()} / ${traj.completionTokens.toLocaleString()}</div></div>
          <div class="kpi-card"><div class="kpi-label">估算推理成本</div><div class="kpi-value font-mono" style="font-size:18px">￥${traj.estCostCny.toFixed(2)}</div></div>
          <div class="kpi-card"><div class="kpi-label">总耗时</div><div class="kpi-value font-mono" style="font-size:18px">${traj.durationSec}s</div></div>
        </div>
        <div class="split-sidebar">
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">交互时间线</h3>
              <button type="button" class="btn btn-sm" data-copy="harbor view export --run ${escapeHtml(run.runKey)} --format atif --out ./${escapeHtml(run.runKey)}.atif.json">导出 ATIF</button>
            </div>
            <div class="card-body compact">
              ${traj.steps
                .map(
                  (s, i) => `<button type="button" class="shard-btn ${i === stepIdx ? "active" : ""}" data-tstep="${i}">
                    <div>
                      <div class="bold small">#${s.idx} ${escapeHtml(s.title)}</div>
                      <div class="xs muted font-mono">${escapeHtml(s.kind)} · ${s.latencySec}s · ${s.tokens} tok</div>
                    </div>
                  </button>`
                )
                .join("")}
            </div>
          </div>
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Step #${step.idx} · ${escapeHtml(step.title)}</h3>
                <div class="xs muted font-mono">${escapeHtml(step.ts)} · ${escapeHtml(step.kind)} · ${step.latencySec}s · ${step.tokens} tokens</div>
              </div>
              <div style="display:flex;gap:6px">
                <button type="button" class="btn btn-sm" id="traj-prev" ${stepIdx === 0 ? "disabled" : ""}>← 上一步</button>
                <button type="button" class="btn btn-sm btn-primary" id="traj-next" ${stepIdx >= traj.steps.length - 1 ? "disabled" : ""}>下一步 →</button>
              </div>
            </div>
            <div class="card-body">
              ${step.keyframe ? `<div class="field-group"><div class="xs bold muted" style="margin-bottom:6px">桌面关键帧截图 (Keyframe)</div><div class="svg-canvas-wrap">${renderDesktopKeyframeSvg(step.keyframe)}</div></div>` : ""}
              <div class="field-group">
                <div class="code-panel-header"><span>Action / Tool Call / Command</span></div>
                <pre class="code-block">${escapeHtml(step.action)}</pre>
              </div>
              <div class="field-group" style="margin-bottom:0">
                <div class="code-panel-header"><span>Observation / stdout / Verifier Log</span></div>
                <pre class="code-block">${escapeHtml(step.observation)}</pre>
              </div>
            </div>
          </div>
        </div>`;
    }
  } else if (tab === "evidence") {
    const ev = run.evidence;
    if (!ev || !ev.shards?.length) {
      bodyHtml = `<div class="empty-state"><div class="big-icon">🛡</div><h3>暂无封存分片</h3><p>${ev ? `当前归档状态：${escapeHtml(ev.status)}（任务完成后由管控端独立回读校验）` : "该运行尚未分配对象存储归档。"}</p></div>`;
    } else {
      const selShard = ev.shards.find((s) => s.name === state.ui.selectedShard) || ev.shards[0];
      bodyHtml = `
        <div class="callout ${ev.status === "verified" ? "callout-ok" : "callout-danger"}">
          <span>${ev.status === "verified" ? "✓" : "✕"}</span>
          <div><strong>Evidence Inspector · ${ev.status === "verified" ? "VERIFIED（管控端独立回读通过）" : "BLOCKED — 篡改/缺证阻断，严禁产出 0 分"}</strong><br>
          <span class="xs font-mono">Bucket: ${escapeHtml(ev.bucket)} | Key: ${escapeHtml(ev.key)} | 防覆盖: ${ev.forbidOverwrite} | 体积: ${ev.bytes} B / 8 MiB</span><br>
          <span class="xs muted">安全保障：页面仅展示脱敏元数据，绝不返回 TOS 预签名 put/get URL 或 AK/SK。</span></div>
        </div>
        <div class="split-2-asym">
          <div class="card">
            <div class="card-header"><h3 class="card-title">证据分片清单 (${ev.shards.length})</h3></div>
            <div class="card-body compact">
              ${ev.shards
                .map(
                  (sh) => `<button type="button" class="shard-btn ${sh.name === selShard.name ? "active" : ""} ${!sh.ok ? "tampered" : ""}" data-shard="${escapeHtml(sh.name)}">
                    <div>
                      <div class="font-mono bold small">${sh.ok ? "✓" : "✕"} ${escapeHtml(sh.name)}</div>
                      <div class="font-mono xs muted">${escapeHtml(sh.sha256)}</div>
                    </div>
                    <span class="xs font-mono muted">${sh.bytes} B</span>
                  </button>`
                )
                .join("")}
            </div>
          </div>
          <div class="card">
            <div class="card-header"><h3 class="card-title font-mono">${escapeHtml(selShard.name)}</h3>${renderBadge(selShard.ok ? "SHA-256 匹配" : "摘要不匹配！", selShard.ok ? "ok" : "danger")}</div>
            <div class="card-body" style="padding:0">
              <pre class="code-block" style="border-radius:0 0 10px 10px;border:0">${escapeHtml(selShard.content)}</pre>
            </div>
          </div>
        </div>`;
    }
  } else if (tab === "checkpoints") {
    if (!run.hasCheckpoints) {
      bodyHtml = `<div class="callout callout-warn"><span>⚠</span><div><strong>检查点能力分级门禁：</strong>该运行对应模板包含不支持精确分叉的组件或尚未生成快照。平台禁止强开 <code>exact</code> 分叉，仅允许显式 <code>mode: replay</code> 完整重放。</div></div>`;
    } else {
      const tree = state.checkpointsTree;
      const selNode = tree.nodes.find((n) => n.id === state.ui.selectedCheckpointId) || tree.nodes[0];
      bodyHtml = `
        <div class="card" style="margin-bottom:14px">
          <div class="card-header"><h3 class="card-title">检查点精确分叉谱系树（点击节点对比）</h3>${renderBadge("checkpoint: exact ✓", "ok")}</div>
          <div class="card-body">
            <div class="svg-canvas-wrap">${renderCheckpointTreeSvg(tree, selNode.id)}</div>
          </div>
        </div>
        <div class="card">
          <div class="card-header"><h3 class="card-title font-mono">${escapeHtml(selNode.label)}</h3>${selNode.readonly ? renderBadge("只读父快照", "indigo") : renderBadge(`reward = ${selNode.reward}`, selNode.reward === 1 ? "ok" : "slate", true)}</div>
          <div class="card-body">
            <div class="small muted" style="margin-bottom:6px">业务时钟：<span class="font-mono">${escapeHtml(selNode.clock)}</span></div>
            <p class="small" style="margin:0 0 10px">${escapeHtml(selNode.note)}</p>
            <div class="code-panel-header"><span>增量业务事件 (delta)</span></div>
            <pre class="code-block">${escapeHtml(selNode.delta.join("\n"))}</pre>
          </div>
        </div>`;
    }
  }

  const cancelCli = `curl --request DELETE https://<control-plane>:8443/runs/${run.runKey}`;
  const deepLinkPath = `#/hub/runs/${run.runKey}?tab=${tab}`;
  const embedLinkPath = `#/hub/runs/${run.runKey}?tab=${tab}&embed=1`;
  const deepLinkFull = `${window.location.origin}/${deepLinkPath}`;
  container.innerHTML = `
    <div style="margin-bottom:10px"><a href="#/hub/runs" class="small">← 返回 Runs 列表</a></div>
    <div class="page-header">
      <div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <h1 class="page-title font-mono">${escapeHtml(run.runKey)}</h1>
          ${renderBadge(run.state, stateBadgeVariant(run.state), true)}
          ${run.evidence ? renderBadge(`evidence: ${run.evidence.status}`, stateBadgeVariant(run.evidence.status), true) : ""}
        </div>
        <p class="page-subtitle">${escapeHtml(run.caseName)} · ${escapeHtml(run.taskId)} (${escapeHtml(run.variant)})</p>
      </div>
      <div class="header-actions">
        <button class="btn btn-sm" id="run-share-embed-btn">复制嵌入代码</button>
        <button class="btn btn-sm" data-nav="${escapeHtml(embedLinkPath)}">预览嵌入模式</button>
        <button class="btn btn-sm" data-copy="${escapeHtml(cancelCli)}" title="Console 为只读模式，复制 CLI 执行取消">复制取消 CLI</button>
      </div>
    </div>
    <div class="tabs">
      <button type="button" class="tab-btn ${tab === "overview" ? "active" : ""}" data-rtab="overview">状态与回执</button>
      <button type="button" class="tab-btn ${tab === "trajectory" ? "active" : ""}" data-rtab="trajectory">ATIF 轨迹回放</button>
      <button type="button" class="tab-btn ${tab === "evidence" ? "active" : ""}" data-rtab="evidence">Evidence Inspector (证据核验)</button>
      <button type="button" class="tab-btn ${tab === "checkpoints" ? "active" : ""}" data-rtab="checkpoints">检查点分叉谱系树</button>
    </div>
    ${bodyHtml}
  `;

  container.querySelector("#run-share-embed-btn")?.addEventListener("click", () => openEmbedShareModal(embedLinkPath));

  container.querySelectorAll("[data-rtab]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.runDetailTab = b.dataset.rtab;
      ctx.render();
    })
  );
  container.querySelectorAll("[data-tstep]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.selectedTrajectoryStep = Number(b.dataset.tstep);
      ctx.render();
    })
  );
  container.querySelector("#traj-prev")?.addEventListener("click", () => {
    state.ui.selectedTrajectoryStep = Math.max(0, (state.ui.selectedTrajectoryStep || 0) - 1);
    ctx.render();
  });
  container.querySelector("#traj-next")?.addEventListener("click", () => {
    const traj = state.trajectories[run.runKey] || state.trajectories["chg-rl-042"];
    state.ui.selectedTrajectoryStep = Math.min(traj.steps.length - 1, (state.ui.selectedTrajectoryStep || 0) + 1);
    ctx.render();
  });
  container.querySelectorAll("[data-shard]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.selectedShard = b.dataset.shard;
      ctx.render();
    })
  );
  container.querySelectorAll(".ckpt-node").forEach((g) =>
    g.addEventListener("click", () => {
      state.ui.selectedCheckpointId = g.dataset.ckptId;
      ctx.render();
    })
  );
}

export function renderPlannerPage(state, container, ctx) {
  const p = state.ui.planner;
  const res = computePlannerResult(state);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">跑前预检与配置导出（BatchPlanner）</h1>
        <p class="page-subtitle">正式消耗算力前，先检查所选 Agent 能否运行目标任务，自动剔除不兼容项并生成可直接执行的 job.yaml 与 CLI 命令。</p>
      </div>
    </div>

    <div class="workflow-strip" aria-label="操作步骤">
      <span class="wf-step"><span class="wf-num">1</span>勾选 Agent 与目标任务</span>
      <span class="wf-arrow">→</span>
      <span class="wf-step"><span class="wf-num">2</span>看兼容矩阵（不兼容自动跳过，不计 0 分）</span>
      <span class="wf-arrow">→</span>
      <span class="wf-step"><span class="wf-num">3</span>复制 job.yaml / CLI 运行</span>
    </div>

    ${(() => {
      const t = state.tenants.find((x) => x.id === state.ui.project);
      if (!t) return "";
      const over = t.monthUsed >= t.monthBudget;
      const near = !over && t.monthUsed >= t.monthBudget * 0.85;
      return `<div class="callout ${over ? "callout-danger" : near ? "callout-warn" : "callout-info"}" style="margin-bottom:14px">
        <span>${over ? "✕" : near ? "⚠" : "ℹ"}</span>
        <div><strong>当前项目 <code>${escapeHtml(t.id)}</code> 配额与预算：</strong>并发 <strong>${t.runsUsed}/${t.runsLimit}</strong> · 云桌面 VM <strong>${t.vmUsed}/${t.vmLimit}</strong> · 月预算 <strong>￥${t.monthUsed} / ￥${t.monthBudget}</strong>${over ? " — <strong>已超月预算，远端提交将被限流阻断！</strong>" : near ? " — 接近预算上限，建议优先使用池化复用或缩短租约。" : ""}</div>
      </div>`;
    })()}

    <div class="split-2-asym">
      <div class="card">
        <div class="card-header"><h3 class="card-title">1. 配置输入</h3>${renderBadge("零外部写入", "ok")}</div>
        <div class="card-body">
          <div class="field-group">
            <label class="field-label">CapabilityCatalog 版本</label>
            <select class="select" id="pl-cat">
              ${state.catalogs.map((c) => `<option value="${c.ref}" ${p.catalogRef === c.ref ? "selected" : ""}>${c.ref} (${c.digest.slice(0, 14)}…)</option>`).join("")}
            </select>
          </div>
          <div class="field-group">
            <label class="field-label">Agents (可多选)</label>
            ${["cli-only-agent", "desktop-cua-agent", "buyer-policy-llm"]
              .map(
                (a) => `<label class="checkbox-row">
                  <input type="checkbox" data-pl-agent="${a}" ${p.agents.includes(a) ? "checked" : ""} />
                  <span class="font-mono small">${a}</span>
                  <span class="muted xs">${a === "desktop-cua-agent" ? "支持桌面/Windows" : "仅 CLI"}</span>
                </label>`
              )
              .join("")}
          </div>
          <div class="field-group">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
              <label class="field-label" style="margin:0">Tasks（共 ${state.tasks.length} 项 · 已选 ${p.tasks.length}）</label>
              <select class="select" id="pl-domain" style="width:auto;padding:2px 8px;font-size:11px">
                <option value="ALL">全部业务域</option>
                ${CIS_INDUSTRIES.map((d) => `<option value="${escapeHtml(d.id)}" ${(state.ui.plannerDomainFilter || "ALL") === d.id ? "selected" : ""}>${escapeHtml(d.id)}</option>`).join("")}
              </select>
            </div>
            <div style="max-height:240px;overflow:auto;border:1px solid var(--border);border-radius:8px;padding:6px 8px">
              ${state.tasks
                .filter((t) => (state.ui.plannerDomainFilter || "ALL") === "ALL" || t.industry === state.ui.plannerDomainFilter)
                .map(
                  (t) => `<label class="checkbox-row">
                    <input type="checkbox" data-pl-task="${t.id}" ${p.tasks.includes(t.id) ? "checked" : ""} />
                    <span class="font-mono small">${t.id}</span>
                    ${renderBadge(t.industry, "slate")}
                  </label>`
                )
                .join("")}
            </div>
          </div>
          <div class="grid grid-3">
            <div class="field-group" style="margin-bottom:0">
              <label class="field-label">Variant</label>
              <select class="select" id="pl-variant">
                ${["train-3docs", "eval-5docs", "shadow-5docs", "default"].map((v) => `<option value="${v}" ${p.variant === v ? "selected" : ""}>${v}</option>`).join("")}
              </select>
            </div>
            <div class="field-group" style="margin-bottom:0">
              <label class="field-label">Reuse</label>
              <select class="select" id="pl-reuse">
                <option value="pool" ${p.reuse === "pool" ? "selected" : ""}>pool</option>
                <option value="fresh" ${p.reuse === "fresh" ? "selected" : ""}>fresh (收紧)</option>
              </select>
            </div>
            <div class="field-group" style="margin-bottom:0">
              <label class="field-label">Fork Mode</label>
              <select class="select" id="pl-fork">
                <option value="none" ${p.forkMode === "none" ? "selected" : ""}>无</option>
                <option value="exact" ${p.forkMode === "exact" ? "selected" : ""}>exact</option>
                <option value="replay" ${p.forkMode === "replay" ? "selected" : ""}>replay</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div>
        ${
          res.hardErrors.length
            ? `<div class="callout callout-danger"><span>✕</span><div><strong>静态预检硬门禁阻断（${res.hardErrors.length} 项冲突）：</strong><ul style="margin:6px 0 0;padding-left:18px">${res.hardErrors.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul></div></div>`
            : `<div class="callout callout-ok"><span>✓</span><div><strong>预检通过：</strong>Planned Trials = <strong class="font-mono">${res.plannedTrials}</strong> · 跳过 = <strong class="font-mono">${res.skipped.length}</strong> · 零静默降级。</div></div>`
        }

        <div class="card" style="margin-bottom:14px">
          <div class="card-header"><h3 class="card-title">2. Agent × Task 兼容矩阵</h3></div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Agent</th>
                  ${res.selectedTasks.map((t) => `<th class="font-mono xs" style="text-align:center;padding:8px 6px;white-space:normal;max-width:96px;line-height:1.25">${escapeHtml(t.id)}</th>`).join("")}
                  <th style="text-align:right;padding:8px 10px">Cov.</th>
                </tr>
              </thead>
              <tbody>
                ${res.matrix
                  .map(
                    (row) => `<tr>
                      <td class="font-mono bold small">${escapeHtml(row.agent)}</td>
                      ${row.cells
                        .map((c) => `<td class="matrix-cell ${c.status === "ok" ? "matrix-ok" : "matrix-skip"}" title="${escapeHtml(c.code)}">${escapeHtml(c.label)}</td>`)
                        .join("")}
                      <td style="text-align:right" class="font-mono bold">${row.ratio}%</td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
          ${
            res.skipped.length
              ? `<div class="card-body compact" style="border-top:1px solid var(--border)">
                  <div class="xs bold muted" style="margin-bottom:6px">跳过明细（不计 0 分）</div>
                  ${res.skipped
                    .map((s) => `<div class="xs" style="margin-bottom:4px">• <span class="font-mono bold">${escapeHtml(s.agent)} × ${escapeHtml(s.task)}</span> — ${renderBadge(s.code, "slate", true)} ${escapeHtml(s.reason)}</div>`)
                    .join("")}
                </div>`
              : ""
          }
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">3. 导出原生 Harbor 0.22.0 job.yaml 与 CLI</h3>
            <div class="header-actions">
              <button class="btn btn-sm" data-copy="${escapeHtml(res.jobYaml)}" ${res.hardErrors.length ? "disabled" : ""}>复制 job.yaml</button>
              <button class="btn btn-sm btn-primary" data-copy="${escapeHtml(res.launchCmd)}" ${res.hardErrors.length ? "disabled" : ""}>复制 --launch 命令</button>
            </div>
          </div>
          <div class="card-body" style="padding:0">
            <pre class="code-block" style="border-radius:0 0 10px 10px;border:0;max-height:280px">${escapeHtml(res.jobYaml)}</pre>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelector("#pl-cat")?.addEventListener("change", (e) => { p.catalogRef = e.target.value; ctx.render(); });
  container.querySelector("#pl-domain")?.addEventListener("change", (e) => { state.ui.plannerDomainFilter = e.target.value; ctx.render(); });
  container.querySelector("#pl-variant")?.addEventListener("change", (e) => { p.variant = e.target.value; ctx.render(); });
  container.querySelector("#pl-reuse")?.addEventListener("change", (e) => { p.reuse = e.target.value; ctx.render(); });
  container.querySelector("#pl-fork")?.addEventListener("change", (e) => { p.forkMode = e.target.value; ctx.render(); });
  container.querySelectorAll("[data-pl-agent]").forEach((cb) =>
    cb.addEventListener("change", () => {
      const id = cb.dataset.plAgent;
      p.agents = cb.checked ? [...new Set([...p.agents, id])] : p.agents.filter((x) => x !== id);
      ctx.render();
    })
  );
  container.querySelectorAll("[data-pl-task]").forEach((cb) =>
    cb.addEventListener("change", () => {
      const id = cb.dataset.plTask;
      p.tasks = cb.checked ? [...new Set([...p.tasks, id])] : p.tasks.filter((x) => x !== id);
      ctx.render();
    })
  );
}

export function renderCalibrationPage(state, container, ctx) {
  const cases = state.calibrationCases || [state.calibration];
  const cal = cases.find((c) => c.id === state.ui.calibrationCaseId) || cases[0];
  const ui = state.ui.calibration;
  const divEv = cal.events.find((e) => e.diverges);
  const reportObj = {
    task: cal.taskId,
    variant: cal.variant,
    preflightGate: ui.preflightMatch ? "PASS" : "BLOCKED_PREFLIGHT_MISMATCH",
    ignoreFields: ui.filterNoise ? cal.ignoreFields : [],
    firstDivergence: ui.preflightMatch && divEv ? { seq: divEv.seq, type: divEv.type, sim: divEv.sim, shadow: divEv.shadow } : null,
  };
  const ticketText = `[仿真偏差修复工单] ${cal.taskId} (${cal.variant})\n- Sim: ${cal.simRun}\n- Shadow: ${cal.shadowRun}\n- 首个分歧: Event #${divEv?.seq ?? "-"} (${divEv?.type ?? "-"})\n- Sim 输出: ${JSON.stringify(divEv?.sim || {})}\n- Shadow 输出: ${JSON.stringify(divEv?.shadow || {})}\n- 建议动作: 更新仿真规则版本并重跑 calibrate`;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">环境一致性校验（仿真 ↔ 影子对比）</h1>
        <p class="page-subtitle">验证“仿真环境”的行为规则是否与“真实影子环境”一致：先确保两边权限视野相同，再自动定位首个出现偏差的步骤。</p>
      </div>
      <div class="header-actions">
        <button class="btn btn-sm" id="cal-share-embed-btn">复制嵌入代码</button>
        <button class="btn btn-sm" data-nav="#/hub/calibration?embed=1">预览嵌入模式</button>
        <button class="btn btn-sm" data-copy="${escapeHtml(JSON.stringify(reportObj, null, 2))}">导出报告 JSON</button>
        <button class="btn btn-sm btn-primary" data-copy="${escapeHtml(ticketText)}">生成仿真修复工单</button>
      </div>
    </div>

    <div class="workflow-strip" aria-label="操作步骤">
      <span class="wf-step"><span class="wf-num">1</span>校验两侧权限视野一致（否则红牌阻断）</span>
      <span class="wf-arrow">→</span>
      <span class="wf-step"><span class="wf-num">2</span>自动过滤时间戳等噪音</span>
      <span class="wf-arrow">→</span>
      <span class="wf-step"><span class="wf-num">3</span>高亮首个行为偏差步骤与对应版本</span>
    </div>

    <div class="card" style="margin-bottom:14px">
      <div class="card-body compact" style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap">
        <div class="small" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <select class="select" id="cal-case-sel" style="width:auto">
            ${cases.map((c) => `<option value="${escapeHtml(c.id || c.taskId)}" ${(c.id || c.taskId) === (cal.id || cal.taskId) ? "selected" : ""}>${escapeHtml(c.label || `${c.taskId} / ${c.variant}`)}</option>`).join("")}
          </select>
          <span><strong>Sim:</strong> <span class="font-mono">${escapeHtml(cal.simRun)}</span> vs <strong>Shadow:</strong> <span class="font-mono">${escapeHtml(cal.shadowRun)}</span></span>
        </div>
        <div style="display:flex;gap:16px;flex-wrap:wrap">
          <label class="checkbox-row"><input type="checkbox" id="cal-preflight" ${ui.preflightMatch ? "checked" : ""} /> <span>模拟两侧 Preflight 视野一致</span></label>
          <label class="checkbox-row"><input type="checkbox" id="cal-noise" ${ui.filterNoise ? "checked" : ""} /> <span>过滤噪音字段 (${cal.ignoreFields.join(", ")})</span></label>
        </div>
      </div>
    </div>

    ${
      !ui.preflightMatch
        ? `<div class="callout callout-danger">
            <span>✕</span>
            <div><strong>Gate 1 · Preflight 前置门禁红牌阻断（422 preflight_mismatch）：</strong><br>
            ${escapeHtml(cal.preflightNote || "检测到双侧权限视野不一致。")}已立即阻断下方 Diff，防止无效校准误归因！</div>
          </div>`
        : `<div class="callout callout-ok">
            <span>✓</span>
            <div><strong>Gate 1 · Preflight 视野一致：</strong>双侧均通过完全相同的 <code>mustRead / mustDeny</code> 断言，准许进入语义对齐。</div>
          </div>
          <div class="callout callout-warn">
            <span>⚠</span>
            <div><strong>Gate 2 · 首个行为分歧定位：</strong>${escapeHtml(cal.divergenceNote || `Event #${divEv?.seq ?? "-"} (${divEv?.type ?? "-"})`)}</div>
          </div>
          <div class="card table-wrap">
            <table class="data-table">
              <thead><tr><th>#</th><th>事件类型</th><th>Simulation（规范化）</th><th>Shadow（规范化）</th><th>噪音字段处理</th></tr></thead>
              <tbody>
                ${cal.events
                  .map(
                    (ev) => `<tr class="${ev.diverges ? "row-danger" : ""}">
                      <td class="font-mono bold" style="white-space:nowrap">${ev.seq}${ev.diverges ? " !" : ""}</td>
                      <td class="font-mono small">${escapeHtml(ev.type)}</td>
                      <td class="font-mono xs ${ev.diverges ? "diff-cell-changed" : ""}">${escapeHtml(JSON.stringify(ev.sim))}</td>
                      <td class="font-mono xs ${ev.diverges ? "diff-cell-changed" : ""}">${escapeHtml(JSON.stringify(ev.shadow))}</td>
                      <td class="xs">
                        ${
                          ui.filterNoise
                            ? `<span class="diff-ignored">ignored: ${escapeHtml(Object.keys(ev.noise).join(", "))}</span>`
                            : `<span class="font-mono muted">${escapeHtml(Object.entries(ev.noise).map(([k, v]) => `${k}=${v}`).join(" "))}</span>`
                        }
                      </td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>`
    }
  `;

  container.querySelector("#cal-case-sel")?.addEventListener("change", (e) => {
    state.ui.calibrationCaseId = e.target.value;
    ctx.render();
  });
  container.querySelector("#cal-share-embed-btn")?.addEventListener("click", () => openEmbedShareModal("#/hub/calibration?embed=1"));
  container.querySelector("#cal-preflight")?.addEventListener("change", (e) => {
    ui.preflightMatch = e.target.checked;
    ctx.render();
  });
  container.querySelector("#cal-noise")?.addEventListener("change", (e) => {
    ui.filterNoise = e.target.checked;
    ctx.render();
  });
}

export function renderDocsPage(state, container, ctx) {
  const tab = state.ui.docsTab || "quickstart";
  const env = state.ui.env;
  const project = state.ui.project;

  const cliSetup = `# 1. 安装核心包与 Harbor 0.22.0
python3.12 -m venv .venv && . .venv/bin/activate
uv pip install 'cis-harbor[harbor]'

# 2. 初始化环境（私钥永不离机：本机生成 CSR，权限 umask 077）
harbor-env add ${env} ./workstation-kit.zip --sha256 "<KIT_SHA256>"
harbor-env csr ${env}

# 3. 绑定当前 Project 并提交远端评测
export CIS_CONTROL_PROJECT=${project}
export CIS_CONTROL_TOKEN_CMD="cis-oidc-login --env ${env}"
harbor run --launch -c ./batch-${project}.yaml`;

  const opsCli = `# 平台运维只读校验与安全巡检（当前环境：${env}）
cis-harbor-control verify-templates
cis-harbor-control check-certs
kubectl get job,pod -n p0-worker -l cis-harbor.io/managed-by=cis-harbor-control`;

  const sdkCode = `from cis_harbor import BatchPlanner, CapabilityCatalog, dispatch_usage

# 1. 静态兼容预检（零外部写入）
planner = BatchPlanner.from_catalog(catalog, check_pair)
plan = planner.plan(job_config)
print(plan.catalog_digest, plan.planned_trials, plan.skipped)

# 2. 读取有效 Rollout 耗时成本（业务 0 分仍属有效采样）
usage = dispatch_usage(dispatch)
print("seconds/rollout:", usage.seconds_per_rollout(valid_trial_ids))`;

  let bodyHtml = "";
  if (tab === "quickstart") {
    bodyHtml = `<div class="grid grid-3">
      <div class="card">
        <div class="card-header"><h3 class="card-title">算法 / 评测工程师</h3>${renderBadge("5 min", "ok")}</div>
        <div class="card-body small">
          <ol style="margin:0;padding-left:18px;line-height:1.8">
            <li>在顶部选择目标 <strong>Env</strong> 与 <strong>Project</strong></li>
            <li>前往 <a href="#/hub/planner">跑前预检与导出</a> 勾选 Agents × Tasks 做 Dry-Run</li>
            <li>复制生成的 <code>job.yaml</code> 与 <code>--launch</code> 命令运行</li>
            <li>在 <a href="#/hub/runs">运行记录与回放</a> 回读核验封存证据</li>
          </ol>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">任务作者 (Author)</h3>${renderBadge("5 min", "primary")}</div>
        <div class="card-body small">
          <ol style="margin:0;padding-left:18px;line-height:1.8">
            <li>打开 <a href="#/hub/authoring">新建 / 校验任务</a></li>
            <li>选择来源、CIS 业务域、依赖环境资产与自定义标签</li>
            <li>通过全部安全 Lint 检查（零密钥/零越界/不削弱 <code>mustDeny</code>）</li>
            <li>运行 <code>resolve</code> 锁定 <code>cis.lock.yaml</code> 后提交 PR</li>
          </ol>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">平台运维 / SRE</h3>${renderBadge("只读治理", "indigo")}</div>
        <div class="card-body small">
          <ol style="margin:0;padding-left:18px;line-height:1.8">
            <li>在 <a href="#/admin/providers">6 类资源全景</a> 巡检容量与过期报告</li>
            <li>在 <a href="#/admin/tenants">Project 配额 & 费用</a> 关注超预算租户</li>
            <li>遇 <code>unknown</code> 或证书临期，在 <a href="#/admin/control-plane">控制面运维</a> 复制 CLI 模板执行</li>
            <li>通过双 CA 三步法完成无损证书轮换</li>
          </ol>
        </div>
      </div>
    </div>`;
  } else if (tab === "cli") {
    bodyHtml = `
      <div class="callout callout-info"><span>🔒</span><div>已自动带入当前上下文：<code>env=${escapeHtml(env)}</code> · <code>project=${escapeHtml(project)}</code>。私钥严格留存本地（<code>umask 077</code> + 本地 CSR），Console 绝不接触私钥或长期令牌。</div></div>
      <div class="card" style="margin-bottom:14px">
        <div class="card-header"><h3 class="card-title">安装、OIDC 登录与远程提交</h3><button class="btn btn-sm btn-primary" data-copy="${escapeHtml(cliSetup)}">复制全部</button></div>
        <div class="card-body" style="padding:0"><pre class="code-block" style="border-radius:0 0 10px 10px;border:0">${escapeHtml(cliSetup)}</pre></div>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">运维巡检 CLI 速查</h3><button class="btn btn-sm" data-copy="${escapeHtml(opsCli)}">复制</button></div>
        <div class="card-body" style="padding:0"><pre class="code-block" style="border-radius:0 0 10px 10px;border:0">${escapeHtml(opsCli)}</pre></div>
      </div>`;
  } else if (tab === "errors") {
    const errs = [
      { code: "401 Unauthorized", cause: "OIDC Bearer 缺失/过期、算法非白名单或 JWKS 不可达", fix: "重新运行 CIS_CONTROL_TOKEN_CMD 登录；排查 /admin/security OIDC 标签", link: "#/admin/security" },
      { code: "403 Forbidden", cause: "RBAC 策略未授权该角色或 case（默认拒绝 Fail-Closed）", fix: "核对 rbac.json 与 Project 归属", link: "#/admin/security" },
      { code: "409 unknown (Fail-Closed)", cause: "存在未决 unknown 运行（create_job 超时结果未知），阻断新 POST", fix: "前往 unknown 对账台获取只读 K8s 核查 CLI（严禁重发创建）", link: "#/admin/control-plane" },
      { code: "InsufficientCapacityError", cause: "动态容量缺额（不占槽位排队、不污染覆盖率）", fix: "巡检 6 类资源水位，交由上层调度器重派", link: "#/admin/providers" },
      { code: "422 preflight_mismatch", cause: "仿真与外部影子账号权限视野不一致", fix: "核对两侧 mustRead/mustDeny 快照后再执行语义校准", link: "#/hub/calibration" },
      { code: "evidence_digest_mismatch", cause: "TOS 回读 SHA-256 与清单不一致，已阻断判分（绝不产 0 分）", fix: "在 Evidence Inspector 定位异常分片", link: "#/hub/runs/chg-bad-007" },
    ];
    bodyHtml = `<div class="card table-wrap">
      <table class="data-table">
        <thead><tr><th>错误码 / 异常</th><th>根因说明</th><th>自助排查建议</th><th>直达</th></tr></thead>
        <tbody>
          ${errs
            .map(
              (e) => `<tr>
                <td class="font-mono bold" style="color:var(--danger);white-space:nowrap">${escapeHtml(e.code)}</td>
                <td class="small">${escapeHtml(e.cause)}</td>
                <td class="small text-secondary">${escapeHtml(e.fix)}</td>
                <td><a href="${e.link}" class="small bold">前往 →</a></td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>`;
  } else {
    bodyHtml = `<div class="card">
      <div class="card-header"><h3 class="card-title">Python SDK 最小接入示例</h3><button class="btn btn-sm btn-primary" data-copy="${escapeHtml(sdkCode)}">复制代码</button></div>
      <div class="card-body" style="padding:0"><pre class="code-block" style="border-radius:0 0 10px 10px;border:0">${escapeHtml(sdkCode)}</pre></div>
    </div>`;
  }

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">使用指南 &amp; CLI 命令工作台</h1>
        <p class="page-subtitle">按角色 5 分钟快速上手，命令已自动带入当前 Env 与 Project，可直接复制执行。</p>
      </div>
    </div>
    <div class="tabs">
      <button type="button" class="tab-btn ${tab === "quickstart" ? "active" : ""}" data-dtab="quickstart">5 分钟 Quickstart</button>
      <button type="button" class="tab-btn ${tab === "cli" ? "active" : ""}" data-dtab="cli">参数化 CLI 工作台</button>
      <button type="button" class="tab-btn ${tab === "errors" ? "active" : ""}" data-dtab="errors">错误码自助排障</button>
      <button type="button" class="tab-btn ${tab === "sdk" ? "active" : ""}" data-dtab="sdk">Python SDK & OpenAPI</button>
    </div>
    ${bodyHtml}
  `;

  container.querySelectorAll("[data-dtab]").forEach((b) =>
    b.addEventListener("click", () => {
      state.ui.docsTab = b.dataset.dtab;
      ctx.render();
    })
  );
}
