// Shared safe HTML helpers, SVG topology/tree diagrams, charts, modals, drawer, toast & ⌘K palette.
import { ENV_ASSETS, ENV_ASSET_CATEGORIES, hasRole } from "./data.js";

export function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderBadge(text, variant = "slate", mono = false) {
  const cls = `badge badge-${variant}${mono ? " badge-mono" : ""}`;
  return `<span class="${cls}">${escapeHtml(text)}</span>`;
}

export function stateBadgeVariant(state) {
  switch (state) {
    case "passed":
    case "verified":
    case "healthy":
    case "ok":
    case "idle":
    case "deleted":
    case "revoked_verified":
    case "PASS":
      return "ok";
    case "failed":
    case "blocked_ownership":
    case "drift_detected":
    case "missing_evidence":
    case "critical":
    case "firing":
    case "revoke_failed":
    case "BLOCKED":
      return "danger";
    case "unknown":
    case "quarantined":
    case "warning":
    case "stale":
    case "degraded":
    case "insufficient_capacity":
    case "pending":
    case "ambiguous":
      return "warn";
    case "running":
    case "dispatching":
    case "resetting":
    case "leased":
    case "active":
    case "cleaning":
    case "releasing":
      return "info";
    default:
      return "slate";
  }
}

export function renderDigest(digest) {
  if (!digest) return `<span class="muted xs">—</span>`;
  const short = digest.length > 24 ? `${digest.slice(0, 14)}…${digest.slice(-6)}` : digest;
  return `<span class="digest-pill" title="${escapeHtml(digest)}">
    <span>${escapeHtml(short)}</span>
    <button type="button" data-copy="${escapeHtml(digest)}" title="复制完整摘要">⧉</button>
  </span>`;
}

export function renderSimpleMarkdown(md) {
  if (!md) return `<p class="muted">暂无说明。</p>`;
  const lines = String(md).split(/\r?\n/);
  const out = [];
  let inList = null;

  const closeList = () => {
    if (inList) {
      out.push(`</${inList}>`);
      inList = null;
    }
  };
  const inline = (s) =>
    escapeHtml(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      closeList();
      continue;
    }
    if (line.startsWith("### ")) {
      closeList();
      out.push(`<h3>${inline(line.slice(4))}</h3>`);
    } else if (line.startsWith("## ")) {
      closeList();
      out.push(`<h2>${inline(line.slice(3))}</h2>`);
    } else if (line.startsWith("# ")) {
      closeList();
      out.push(`<h1>${inline(line.slice(2))}</h1>`);
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      if (inList !== "ul") {
        closeList();
        out.push("<ul>");
        inList = "ul";
      }
      out.push(`<li>${inline(line.slice(2))}</li>`);
    } else if (/^\d+\.\s+/.test(line)) {
      if (inList !== "ol") {
        closeList();
        out.push("<ol>");
        inList = "ol";
      }
      out.push(`<li>${inline(line.replace(/^\d+\.\s+/, ""))}</li>`);
    } else {
      closeList();
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  closeList();
  return `<div class="md-view">${out.join("")}</div>`;
}

export function renderTopologySvg(topology, mode = "proxy") {
  if (!topology || !topology.nodes?.length) {
    return `<div class="muted small">无拓扑信息</div>`;
  }
  const nodeW = 196;
  const halfW = nodeW / 2;
  const scaleX = 1.09;
  const width = 860;
  const maxY = Math.max(...topology.nodes.map((n) => n.y));
  const height = Math.max(210, maxY + 95);
  const byId = Object.fromEntries(
    topology.nodes.map((n) => [n.id, { ...n, cx: Math.round(n.x * scaleX + 18), cy: n.y }])
  );

  const kindStyle = {
    workspace: { fill: "var(--primary-soft)", stroke: "var(--primary)", tag: "WORKSPACE" },
    npc: { fill: "var(--indigo-bg)", stroke: "var(--indigo)", tag: "NPC" },
    proxy: { fill: "var(--info-bg)", stroke: "var(--info)", tag: "PROXY" },
    service: { fill: "var(--ok-bg)", stroke: "var(--ok)", tag: "SIMULATION" },
    shadow: { fill: "var(--warn-bg)", stroke: "var(--warn)", tag: "SHADOW" },
    readonly: { fill: "var(--slate-bg)", stroke: "var(--slate)", tag: "READ-ONLY" },
  };

  const edges = mode === "depends" ? (topology.dependsEdges || []) : (topology.proxyEdges || []);
  const markerId = mode === "depends" ? "arrow-dep" : "arrow-proxy";

  const edgeSvg = edges
    .map((e, i) => {
      const a = byId[e.from];
      const b = byId[e.to];
      if (!a || !b) return "";
      let sx = a.cx + halfW, sy = a.cy, ex = b.cx - halfW, ey = b.cy;
      if (Math.abs(a.cx - b.cx) < 24) {
        sx = a.cx;
        ex = b.cx;
        sy = a.cy < b.cy ? a.cy + 34 : a.cy - 34;
        ey = a.cy < b.cy ? b.cy - 34 : b.cy + 34;
      } else if (a.cx > b.cx) {
        sx = a.cx - halfW;
        ex = b.cx + halfW;
      }
      const mx = (sx + ex) / 2;
      const my = (sy + ey) / 2 - (e.label === "callback" ? -16 : 10);
      const stroke = e.readOnlyGuard ? "var(--danger)" : mode === "depends" ? "var(--indigo)" : "var(--primary)";
      const dash = mode === "depends" || e.readOnlyGuard ? 'stroke-dasharray="5,4"' : "";
      const rawLabel =
        mode === "depends"
          ? e.label || "dependsOn"
          : `${e.readOnlyGuard ? "🛡 " : ""}${(e.allow || []).slice(0, 2).join(", ")}${(e.allow || []).length > 2 ? "…" : ""}`;
      const pillW = Math.max(88, Math.min(188, rawLabel.length * 6.8 + 16));

      return `<g>
        <line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${stroke}" stroke-width="2" ${dash} marker-end="url(#${markerId}-${i % 2})" />
        <rect x="${mx - pillW / 2}" y="${my - 10}" width="${pillW}" height="19" rx="5" fill="var(--surface)" stroke="${stroke}" stroke-opacity="0.45" />
        <text x="${mx}" y="${my + 3}" text-anchor="middle" font-size="9.5" font-family="ui-monospace, monospace" fill="var(--text-secondary)">${escapeHtml(rawLabel)}</text>
      </g>`;
    })
    .join("");

  const nodeSvg = Object.values(byId)
    .map((n) => {
      const st = kindStyle[n.kind] || kindStyle.service;
      const subText = n.sub && n.sub.length > 31 ? `${n.sub.slice(0, 30)}…` : n.sub || "";
      return `<g transform="translate(${n.cx - halfW}, ${n.cy - 32})">
        <rect width="${nodeW}" height="64" rx="10" fill="${st.fill}" stroke="${st.stroke}" stroke-width="1.8" />
        <text x="11" y="16" font-size="9" font-weight="700" font-family="ui-monospace, monospace" fill="${st.stroke}">${st.tag}</text>
        <text x="11" y="34" font-size="12" font-weight="700" fill="var(--text)">${escapeHtml(n.label)}</text>
        <text x="11" y="50" font-size="9.5" font-family="ui-monospace, monospace" fill="var(--text-secondary)"><title>${escapeHtml(n.sub)}</title>${escapeHtml(subText)}</text>
      </g>`;
    })
    .join("");

  return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="End-to-cloud topology diagram">
    <defs>
      <marker id="${markerId}-0" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="${mode === "depends" ? "var(--indigo)" : "var(--primary)"}" />
      </marker>
      <marker id="${markerId}-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="${mode === "depends" ? "var(--indigo)" : "var(--primary)"}" />
      </marker>
    </defs>
    ${edgeSvg}
    ${nodeSvg}
  </svg>`;
}

export function renderCheckpointTreeSvg(tree, selectedId) {
  const root = tree.nodes.find((n) => !n.parent);
  const children = tree.nodes.filter((n) => n.parent === root?.id);
  const width = 660;
  const height = 240;
  const rx = 120, ry = 120;

  const childPositions = children.map((c, idx) => ({
    node: c,
    x: 470,
    y: 50 + idx * 72,
  }));

  const edges = childPositions
    .map(
      (cp) => `<path d="M ${rx + 90} ${ry} C 290 ${ry}, 290 ${cp.y}, ${cp.x - 105} ${cp.y}"
        fill="none" stroke="var(--primary)" stroke-width="2" stroke-opacity="0.65" />`
    )
    .join("");

  const renderNode = (n, x, y, w = 180) => {
    const isSel = n.id === selectedId;
    const stroke = n.readonly
      ? "var(--indigo)"
      : n.status === "passed"
      ? "var(--ok)"
      : n.status === "zero"
      ? "var(--slate)"
      : "var(--primary)";
    const fill = n.readonly
      ? "var(--indigo-bg)"
      : n.status === "passed"
      ? "var(--ok-bg)"
      : "var(--surface)";
    const rewardLabel = n.reward === null ? "READONLY SNAPSHOT" : `reward = ${n.reward}`;
    return `<g transform="translate(${x - w / 2}, ${y - 28})" class="ckpt-node" data-ckpt-id="${escapeHtml(n.id)}" style="cursor:pointer">
      <rect width="${w}" height="56" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="${isSel ? 3 : 1.6}" />
      <text x="12" y="21" font-size="11.5" font-weight="700" font-family="ui-monospace, monospace" fill="var(--text)">${escapeHtml(n.label)}</text>
      <text x="12" y="38" font-size="10" font-family="ui-monospace, monospace" fill="${stroke}">${escapeHtml(rewardLabel)} · ${escapeHtml(n.clock.slice(11, 19))}</text>
    </g>`;
  };

  return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Checkpoint fork lineage tree">
    ${edges}
    ${root ? renderNode(root, rx, ry, 180) : ""}
    ${childPositions.map((cp) => renderNode(cp.node, cp.x, cp.y, 210)).join("")}
  </svg>`;
}

export function renderOutcomeStackedBar(row) {
  const total = row.validPassed + row.validZero + row.incompatibleSkipped + row.insufficientCapacity + row.envFaultBlocked || 1;
  const pct = (v) => `${((v / total) * 100).toFixed(1)}%`;
  return `<div class="stacked-bar" title="通过 ${row.validPassed} / 业务0分 ${row.validZero} / 跳过 ${row.incompatibleSkipped} / 容量缺额 ${row.insufficientCapacity} / 故障缺证 ${row.envFaultBlocked}">
    <div class="stacked-seg seg-passed" style="width:${pct(row.validPassed)}"></div>
    <div class="stacked-seg seg-zero" style="width:${pct(row.validZero)}"></div>
    <div class="stacked-seg seg-skipped" style="width:${pct(row.incompatibleSkipped)}"></div>
    <div class="stacked-seg seg-cap" style="width:${pct(row.insufficientCapacity)}"></div>
    <div class="stacked-seg seg-fault" style="width:${pct(row.envFaultBlocked)}"></div>
  </div>`;
}

export function renderRolloutCostBars(rows) {
  const maxTotal = Math.max(...rows.map((r) => r.provision + r.allocated + r.reset + r.ready + r.exec + r.closed), 1);
  return rows
    .map((r) => {
      const total = r.provision + r.allocated + r.reset + r.ready + r.exec + r.closed;
      const w = (v) => `${((v / maxTotal) * 100).toFixed(1)}%`;
      const unitCost = (((total * (r.valid + r.failed)) / Math.max(r.valid, 1))).toFixed(1);
      return `<div style="margin-bottom:14px">
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px;gap:8px;flex-wrap:wrap">
          <div>
            <strong class="font-mono small">${escapeHtml(r.label)}</strong>
            ${renderBadge(r.mode, r.mode === "pool" ? "indigo" : "slate")}
          </div>
          <div class="small font-mono muted">
            单次均值 <strong>${total.toFixed(1)}s</strong> · 有效 Rollout 成本 <strong style="color:var(--primary)">${unitCost}s/rollout</strong>
          </div>
        </div>
        <div class="stacked-bar" style="height:22px">
          <div class="stacked-seg" style="width:${w(r.provision)};background:#6366f1" title="provision: ${r.provision}s"></div>
          <div class="stacked-seg" style="width:${w(r.allocated)};background:#0ea5e9" title="allocated: ${r.allocated}s"></div>
          <div class="stacked-seg" style="width:${w(r.reset)};background:#f59e0b" title="reset: ${r.reset}s"></div>
          <div class="stacked-seg" style="width:${w(r.ready)};background:#10b981" title="ready: ${r.ready}s"></div>
          <div class="stacked-seg" style="width:${w(r.exec)};background:#94a3b8" title="exec: ${r.exec}s"></div>
          <div class="stacked-seg" style="width:${w(r.closed)};background:#475569" title="closed: ${r.closed}s"></div>
        </div>
      </div>`;
    })
    .join("");
}

export function renderParetoSvg(rows, xAxis = "tokens") {
  const width = 660;
  const height = 250;
  const padL = 56, padR = 28, padT = 22, padB = 42;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const pts = rows
    .filter((r) => typeof r.passAt1 === "number")
    .map((r) => ({
      label: `${r.agent.replace(/-agent$/, "")} × ${(r.model || "model").split("-")[0]}`,
      fullLabel: `${r.agent} × ${r.model || "default"}`,
      xVal: xAxis === "latency" ? (r.avgLatencySec || 20) : (r.avgTokensK || 12),
      yVal: r.passAt1,
      ci: r.ci95 || 0.05,
      color: r.gatesOk === false ? "var(--danger)" : r.project === "cis-workplace-cua" ? "var(--indigo)" : "var(--primary)",
    }));

  if (!pts.length) return `<div class="muted small">暂无可绘制数据点</div>`;
  const minX = Math.max(0, Math.min(...pts.map((p) => p.xVal)) * 0.7);
  const maxX = Math.max(...pts.map((p) => p.xVal)) * 1.18 || 100;
  const xPos = (v) => padL + ((v - minX) / Math.max(maxX - minX, 1)) * plotW;
  const yPos = (v) => padT + (1 - Math.max(0, Math.min(1, v))) * plotH;

  // Compute Pareto frontier (lower x, higher y)
  const sorted = [...pts].sort((a, b) => a.xVal - b.xVal);
  const frontier = [];
  let bestY = -1;
  for (const p of sorted) {
    if (p.yVal > bestY) {
      frontier.push(p);
      bestY = p.yVal;
    }
  }
  const frontierPath =
    frontier.length > 1
      ? `<path d="${frontier.map((p, i) => `${i === 0 ? "M" : "L"} ${xPos(p.xVal).toFixed(1)} ${yPos(p.yVal).toFixed(1)}`).join(" ")}" fill="none" stroke="var(--ok)" stroke-width="2" stroke-dasharray="5,4" />`
      : "";

  const gridY = [0, 0.25, 0.5, 0.75, 1.0]
    .map((v) => {
      const y = yPos(v);
      return `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="var(--border)" stroke-width="1" />
              <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10" font-family="ui-monospace, monospace" fill="var(--text-muted)">${v.toFixed(2)}</text>`;
    })
    .join("");

  const ticksX = 4;
  const gridX = Array.from({ length: ticksX + 1 }, (_, i) => {
    const val = minX + ((maxX - minX) * i) / ticksX;
    const x = xPos(val);
    return `<line x1="${x}" y1="${padT}" x2="${x}" y2="${height - padB}" stroke="var(--border)" stroke-width="0.7" stroke-dasharray="2,3" />
            <text x="${x}" y="${height - padB + 16}" text-anchor="middle" font-size="10" font-family="ui-monospace, monospace" fill="var(--text-muted)">${xAxis === "latency" ? `${val.toFixed(0)}s` : `${val.toFixed(0)}k`}</text>`;
  }).join("");

  const dots = pts
    .map((p) => {
      const x = xPos(p.xVal);
      const y = yPos(p.yVal);
      const yTop = yPos(Math.min(1, p.yVal + p.ci));
      const yBot = yPos(Math.max(0, p.yVal - p.ci));
      const anchor = x > width - 170 ? "end" : "start";
      const dx = anchor === "end" ? -10 : 10;
      return `<g>
        <line x1="${x}" y1="${yTop}" x2="${x}" y2="${yBot}" stroke="${p.color}" stroke-width="1.5" stroke-opacity="0.55" />
        <line x1="${x - 4}" y1="${yTop}" x2="${x + 4}" y2="${yTop}" stroke="${p.color}" stroke-width="1.5" stroke-opacity="0.55" />
        <line x1="${x - 4}" y1="${yBot}" x2="${x + 4}" y2="${yBot}" stroke="${p.color}" stroke-width="1.5" stroke-opacity="0.55" />
        <circle cx="${x}" cy="${y}" r="6" fill="${p.color}" stroke="var(--surface)" stroke-width="2"><title>${escapeHtml(p.fullLabel)}: Pass@1=${p.yVal.toFixed(2)} ±${p.ci.toFixed(2)}</title></circle>
        <text x="${x + dx}" y="${y + 4}" text-anchor="${anchor}" font-size="10" font-weight="600" font-family="ui-monospace, monospace" fill="var(--text)">${escapeHtml(p.label)}</text>
      </g>`;
    })
    .join("");

  return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Pareto frontier scatter plot">
    ${gridY}
    ${gridX}
    <line x1="${padL}" y1="${height - padB}" x2="${width - padR}" y2="${height - padB}" stroke="var(--border-strong)" stroke-width="1.2" />
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${height - padB}" stroke="var(--border-strong)" stroke-width="1.2" />
    ${frontierPath}
    ${dots}
    <text x="${(padL + width - padR) / 2}" y="${height - 8}" text-anchor="middle" font-size="11" fill="var(--text-secondary)">${xAxis === "latency" ? "平均单次耗时 (s) — 越靠左越快" : "平均消耗 Token (k) — 越靠左越省"}</text>
    <text x="15" y="${(padT + height - padB) / 2}" text-anchor="middle" font-size="11" fill="var(--text-secondary)" transform="rotate(-90 15 ${(padT + height - padB) / 2})">Pass@1 合法得分</text>
  </svg>`;
}

export function renderDesktopKeyframeSvg(frame) {
  if (!frame) return "";
  return `<svg viewBox="0 0 560 220" width="560" height="220" role="img" aria-label="Desktop keyframe capture">
    <rect x="0" y="0" width="560" height="220" rx="8" fill="#1e293b" />
    <rect x="28" y="20" width="504" height="170" rx="8" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.2" />
    <rect x="28" y="20" width="504" height="28" rx="8" fill="#e2e8f0" />
    <circle cx="46" cy="34" r="4" fill="#ef4444" /><circle cx="60" cy="34" r="4" fill="#f59e0b" /><circle cx="74" cy="34" r="4" fill="#10b981" />
    <text x="94" y="38" font-size="11" font-weight="600" font-family="ui-monospace, monospace" fill="#334155">${escapeHtml(frame.windowTitle)}</text>
    <text x="48" y="76" font-size="12" font-weight="700" fill="#0f172a">${escapeHtml(frame.heading)}</text>
    <text x="48" y="98" font-size="10.5" font-family="ui-monospace, monospace" fill="#475569">${escapeHtml(frame.bodyLine1)}</text>
    <text x="48" y="116" font-size="10.5" font-family="ui-monospace, monospace" fill="#475569">${escapeHtml(frame.bodyLine2)}</text>
    <rect x="48" y="138" width="150" height="32" rx="6" fill="#2563eb" />
    <text x="123" y="158" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff">${escapeHtml(frame.actionLabel)}</text>
    <circle cx="${frame.clickX || 123}" cy="${frame.clickY || 154}" r="14" fill="none" stroke="#f43f5e" stroke-width="2.5" stroke-dasharray="4,2" />
    <circle cx="${frame.clickX || 123}" cy="${frame.clickY || 154}" r="3.5" fill="#f43f5e" />
    <text x="48" y="206" font-size="9.5" font-family="ui-monospace, monospace" fill="#94a3b8">${escapeHtml(frame.caption)} · 1920x1080@100%DPI</text>
  </svg>`;
}

export function showToast(message, variant = "info") {
  const root = document.getElementById("toast-root");
  if (!root) return;
  const el = document.createElement("div");
  el.className = `toast ${variant}`;
  const icon = variant === "ok" ? "✓" : variant === "danger" ? "✕" : variant === "warn" ? "⚠" : "ℹ";
  el.innerHTML = `<span style="font-weight:700">${icon}</span><span>${escapeHtml(message)}</span>`;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

export function openDrawer(title, bodyHtml, onMount) {
  const root = document.getElementById("drawer-root");
  root.classList.remove("hidden");
  root.innerHTML = `<div class="overlay-backdrop" id="drawer-backdrop">
    <div class="drawer-panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="overlay-head">
        <h3>${escapeHtml(title)}</h3>
        <button type="button" class="icon-btn" id="drawer-close" aria-label="关闭">×</button>
      </div>
      <div class="overlay-body">${bodyHtml}</div>
    </div>
  </div>`;
  const close = () => {
    root.classList.add("hidden");
    root.innerHTML = "";
  };
  root.querySelector("#drawer-close").addEventListener("click", close);
  root.querySelector("#drawer-backdrop").addEventListener("click", (e) => {
    if (e.target.id === "drawer-backdrop") close();
  });
  if (onMount) onMount(root, close);
}

export function openModal(title, bodyHtml, footerHtml, onMount) {
  const root = document.getElementById("modal-root");
  root.classList.remove("hidden");
  root.innerHTML = `<div class="overlay-backdrop center" id="modal-backdrop">
    <div class="modal-panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="overlay-head">
        <h3>${escapeHtml(title)}</h3>
        <button type="button" class="icon-btn" id="modal-close" aria-label="关闭">×</button>
      </div>
      <div class="overlay-body">${bodyHtml}</div>
      <div class="overlay-foot">${footerHtml}</div>
    </div>
  </div>`;
  const close = () => {
    root.classList.add("hidden");
    root.innerHTML = "";
  };
  root.querySelector("#modal-close").addEventListener("click", close);
  root.querySelector("#modal-backdrop").addEventListener("click", (e) => {
    if (e.target.id === "modal-backdrop") close();
  });
  if (onMount) onMount(root, close);
}

export function openCommandPalette(state, navigate) {
  const root = document.getElementById("cmdk-root");
  const items = [
    ...state.tasks.map((t) => ({ label: t.title, sub: `Task · ${t.sourceKind === "opensource" ? "开源基准" : "自研基准"} · ${t.industry}`, route: `#/hub/tasks/${t.id}` })),
    ...state.runs.map((r) => ({ label: r.runKey, sub: `Run · ${r.state} · ${r.caseName}`, route: `#/hub/runs/${r.runKey}` })),
    ...state.providers.map((p) => ({ label: p.providerRef, sub: `Provider · ${p.kind} · ${p.health}`, route: `#/admin/providers` })),
    ...state.templates.map((t) => ({ label: t.ref, sub: `Template · ${t.identityMode}`, route: `#/admin/assets` })),
    { label: "新建 / 校验任务（cis.yaml 向导）", sub: "项目工作台 · 可视化编写并自动体检", route: "#/hub/authoring" },
    { label: "跑前预检与导出（BatchPlanner）", sub: "项目工作台 · 查 Agent 兼容性并生成运行配置", route: "#/hub/planner" },
    { label: "运行记录与回放（Runs & A/B 对比）", sub: "项目工作台 · 轨迹回放、证据核验与批次对比", route: "#/hub/runs" },
    { label: "环境一致性校验（仿真 ↔ 影子）", sub: "项目工作台 · 对比仿真与影子并定位偏差步骤", route: "#/hub/calibration" },
    { label: "使用指南 & CLI 工作台", sub: "帮助与命令行 · 快速上手、命令生成与错误排查", route: "#/hub/docs" },
    { label: "运维值班总览（Admin Overview）", sub: "Admin · P0/P1 待办聚合与只读处置 CLI", route: "#/admin/overview" },
    { label: "Agent / 模型注册表", sub: "Admin · Harness / 被测模型 / 锁定 NPC", route: "#/admin/assets" },
    { label: "Project 配额与费用治理", sub: "Admin · 并发/桌面配额/预算水位", route: "#/admin/tenants" },
    { label: "unknown 未决运行只读对账台", sub: "Admin · 只读核查 & CLI 收尾命令", route: "#/admin/control-plane" },
    { label: "RL 有效采样成本分析", sub: "Admin · Usage 耗时拆解", route: "#/admin/analytics" },
  ];

  root.classList.remove("hidden");
  root.innerHTML = `<div class="overlay-backdrop center" id="cmdk-backdrop">
    <div class="cmdk-panel" role="dialog" aria-modal="true" aria-label="全局搜索">
      <input type="text" class="cmdk-input" id="cmdk-input" placeholder="输入 Task / Run / Provider / Template / 页面名称…" autofocus />
      <div class="cmdk-list" id="cmdk-list"></div>
    </div>
  </div>`;

  const close = () => {
    root.classList.add("hidden");
    root.innerHTML = "";
  };
  const renderList = (q = "") => {
    const kw = q.trim().toLowerCase();
    const matched = items.filter((it) => !kw || `${it.label} ${it.sub}`.toLowerCase().includes(kw)).slice(0, 14);
    const list = root.querySelector("#cmdk-list");
    if (!matched.length) {
      list.innerHTML = `<div class="muted small" style="padding:18px;text-align:center">未找到匹配项</div>`;
      return;
    }
    list.innerHTML = matched
      .map(
        (it) => `<button type="button" class="cmdk-item" data-route="${escapeHtml(it.route)}">
          <span class="bold">${escapeHtml(it.label)}</span>
          <span class="muted xs font-mono">${escapeHtml(it.sub)}</span>
        </button>`
      )
      .join("");
    list.querySelectorAll(".cmdk-item").forEach((btn) =>
      btn.addEventListener("click", () => {
        close();
        navigate(btn.dataset.route);
      })
    );
  };
  renderList("");
  const input = root.querySelector("#cmdk-input");
  input.addEventListener("input", () => renderList(input.value));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
  root.querySelector("#cmdk-backdrop").addEventListener("click", (e) => {
    if (e.target.id === "cmdk-backdrop") close();
  });
  setTimeout(() => input.focus(), 10);
}

// Shared zero-403 read-only EnvironmentAsset inspector drawer (callable from Hub & Admin).
export function openEnvironmentAssetDrawer(state, assetRef, navigate) {
  const asset = ENV_ASSETS.find((a) => a.ref === assetRef);
  const catMeta = ENV_ASSET_CATEGORIES[asset?.category] || ENV_ASSET_CATEGORIES.simulation;
  const tpl = (state.templates || []).find((t) => t.ref === assetRef);
  const prov = (state.providers || []).find((p) => p.providerRef === assetRef);
  const deps = (state.tasks || []).filter((t) => (t.dependentAssets || []).includes(assetRef));
  const canOpenAdmin = hasRole(state.ui.role, "author");

  const cliCmd = tpl
    ? `cis-harbor-control inspect-template ${assetRef}`
    : prov
    ? `cis-harbor-control inspect-provider ${assetRef}`
    : `cis-harbor-control inspect-asset ${assetRef}`;

  const bodyHtml = `
    <div class="callout callout-info" style="margin-bottom:12px">
      <span>ℹ</span>
      <div>统一只读资产视图（<strong>零 403 阻断</strong>）：展示脱敏元信息与关联任务，绝不暴露私钥或账号密码。</div>
    </div>
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <span class="font-mono bold" style="font-size:15px">${escapeHtml(assetRef)}</span>
      ${renderBadge(catMeta.label, catMeta.variant)}
      ${asset?.kind ? renderBadge(asset.kind, "slate") : ""}
      ${prov ? renderBadge(prov.health, stateBadgeVariant(prov.health)) : ""}
    </div>
    <p class="small text-secondary" style="margin:0 0 14px">${escapeHtml(asset?.desc || "环境依赖资产（无详细描述）。")}</p>
    <div class="grid grid-2" style="margin-bottom:14px">
      <div class="kpi-card"><div class="kpi-label">复用上限 (reuseCap)</div><div class="kpi-value" style="font-size:16px">${escapeHtml(tpl?.reuseCap || prov?.reuseCap || "fresh")}</div></div>
      <div class="kpi-card"><div class="kpi-label">精确分叉 (checkpoint)</div><div class="kpi-value" style="font-size:16px">${(tpl?.checkpointExact || prov?.checkpointExact) ? "exact ✓" : "replay-only"}</div></div>
    </div>
    ${
      prov
        ? `<div class="card" style="margin-bottom:14px"><div class="card-header"><h3 class="card-title">实时容量摘要</h3></div><div class="card-body compact small">可用槽位：<strong class="font-mono">${prov.availableUnits}/${prov.totalUnits}</strong> · 观测时间：${escapeHtml(prov.observedAt)}</div></div>`
        : ""
    }
    <div class="card" style="margin-bottom:14px">
      <div class="card-header"><h3 class="card-title">依赖此资产的任务 (${deps.length})</h3></div>
      <div class="card-body compact">
        ${
          deps.length
            ? `<div class="tag-row">${deps.map((t) => `<button type="button" class="badge badge-primary badge-mono" style="cursor:pointer" data-asset-goto-task="${escapeHtml(t.id)}">${escapeHtml(t.id)}</button>`).join("")}</div>`
            : `<span class="xs muted">暂无任务引用</span>`
        }
      </div>
    </div>
    <div class="code-panel-header"><span>只读核查 CLI</span><button type="button" class="btn btn-sm" id="asset-copy-cli" style="padding:2px 8px;font-size:11px">复制</button></div>
    <pre class="code-block" style="margin-bottom:14px">${escapeHtml(cliCmd)}</pre>
    ${
      canOpenAdmin
        ? `<button type="button" class="btn btn-primary" id="asset-goto-admin" style="width:100%">前往 Admin 完整资产视图 →</button>`
        : `<div class="xs muted">当前角色（<code>${escapeHtml(state.ui.role)}</code>）可安全查看只读摘要；如需编辑模板或查看底层 Provider 配置，请联系 <code>author+</code> 角色。</div>`
    }
  `;

  openDrawer(`环境资产详情 · ${assetRef}`, bodyHtml, (root, close) => {
    root.querySelector("#asset-copy-cli")?.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(cliCmd); } catch { /* ignore */ }
      showToast("已复制资产核查 CLI", "ok");
    });
    root.querySelector("#asset-goto-admin")?.addEventListener("click", () => {
      close();
      navigate("#/admin/assets");
    });
    root.querySelectorAll("[data-asset-goto-task]").forEach((b) =>
      b.addEventListener("click", () => {
        close();
        navigate(`#/hub/tasks/${b.dataset.assetGotoTask}`);
      })
    );
  });
}

export function openEmbedShareModal(hashPath) {
  const fullUrl = `${window.location.origin}/${hashPath}`;
  const iframeSnippet = `<iframe src="${fullUrl}" width="100%" height="640" style="border:1px solid #e2e8f0;border-radius:10px" loading="lazy"></iframe>`;
  openModal(
    "分享只读嵌入视图（Deep Link / iframe）",
    `<p class="small text-secondary" style="margin-top:0">供上游 RL 训练平台、AgentOps 或飞书告警卡片直接嵌入展示，自动隐藏顶栏与侧栏。</p>
     <div class="field-group">
       <label class="field-label">只读 Deep Link URL</label>
       <pre class="code-block" style="white-space:pre-wrap;word-break:break-all">${escapeHtml(fullUrl)}</pre>
     </div>
     <div class="field-group" style="margin-bottom:0">
       <label class="field-label">iframe 嵌入代码</label>
       <pre class="code-block" style="white-space:pre-wrap;word-break:break-all">${escapeHtml(iframeSnippet)}</pre>
     </div>`,
    `<button class="btn" id="em-close">关闭</button><button class="btn" id="em-copy-url">复制链接</button><button class="btn btn-primary" id="em-copy-iframe">复制 iframe 代码</button>`,
    (root, close) => {
      root.querySelector("#em-close").addEventListener("click", close);
      root.querySelector("#em-copy-url").addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(fullUrl); } catch { /* ignore */ }
        showToast("已复制嵌入 Deep Link", "ok");
      });
      root.querySelector("#em-copy-iframe").addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(iframeSnippet); } catch { /* ignore */ }
        showToast("已复制 iframe 嵌入代码", "ok");
        close();
      });
    }
  );
}
