// Domain-accurate mock state for CIS Harbor Console prototype,
// overlaid with real read-only YAML/Markdown from ../cis-harbor-environments & ../cis-harbor-framework.

export const CIS_INDUSTRIES = [
  { id: "差旅", desc: "差旅申请、机酒预定合规校验与行程变更", icon: "✈" },
  { id: "People", desc: "入职证明、考勤请假、活水与电子签流程", icon: "◎" },
  { id: "审批", desc: "跨部门流程审批、变更发布与权限视野隔离", icon: "⛨" },
  { id: "财务", desc: "账本对账、票据核销与报销合规检查", icon: "¥" },
  { id: "采购", desc: "采购申请、订单修订、供应商协同与履约", icon: "▤" },
  { id: "职场服务", desc: "订餐/访客/报修、跨应用桌面工单与 IT 服务", icon: "▣" },
  { id: "合同 / 法务", desc: "合同与 PRD 合规条款审查、风险标注与会签", icon: "§" },
  { id: "通用 / 开源", desc: "开源命令行、多语言构建与代码修复基准", icon: "⟨/⟩" },
];

export const ENV_ASSET_CATEGORIES = {
  simulation: { id: "simulation", label: "仿真环境", variant: "ok", desc: "可控、可重置、可精确分叉的本地/K8s 仿真服务" },
  shadow: { id: "shadow", label: "影子环境", variant: "warn", desc: "对接真实业务规则的隔离影子环境，用于保真度校准" },
  enterprise: { id: "enterprise", label: "企业环境", variant: "indigo", desc: "真实云桌面客户端、企业应用与外部测试账号池" },
};

export const ENV_ASSETS = [
  { ref: "change-k8s-pool@1", category: "simulation", kind: "Template", desc: "K8s 多角色变更仿真池（支持 exact 分叉）" },
  { ref: "ledger-simulator@1", category: "simulation", kind: "Simulator", desc: "季度账本合规对账仿真服务" },
  { ref: "order-simulator@1", category: "simulation", kind: "Simulator", desc: "采购订单修订与预检仿真服务" },
  { ref: "local-procurement@1", category: "simulation", kind: "Template", desc: "双工作空间采购审批协作仿真" },
  { ref: "native-dockerfile", category: "simulation", kind: "Container", desc: "标准 Dockerfile 原生容器环境" },
  { ref: "native-docker-image", category: "simulation", kind: "Container", desc: "预构建基准镜像容器环境" },
  { ref: "change-desktop-shadow@1", category: "shadow", kind: "Template", desc: "端云混合影子变更模板（仅 replay）" },
  { ref: "approval-cloud@1", category: "shadow", kind: "Shadow Gateway", desc: "外部真实审批规则影子分区" },
  { ref: "desktop-cloud-basic@1", category: "enterprise", kind: "Template", desc: "Win11 桌面客户端 + 云端工单服务" },
  { ref: "isolated-vm@2", category: "enterprise", kind: "Desktop VM", desc: "Linux GUI 隔离云桌面虚拟机" },
  { ref: "corp-helpdesk-client@1", category: "enterprise", kind: "Desktop App", desc: "企业客服工单桌面客户端" },
  { ref: "corp-itsm-client@1", category: "enterprise", kind: "Desktop App", desc: "企业 ITSM 变更发布桌面客户端" },
  { ref: "corp-test-pool@1", category: "enterprise", kind: "Account Pool", desc: "外部真实系统独占测试账号池" },
];

export const AVAILABLE_ASSETS = ENV_ASSETS.map((a) => a.ref);

export function getEnvAssetCategory(ref) {
  const found = ENV_ASSETS.find((a) => a.ref === ref);
  return found ? found.category : "simulation";
}

export function getEnvAssetCategoryMeta(category) {
  return ENV_ASSET_CATEGORIES[category] || ENV_ASSET_CATEGORIES.simulation;
}

export function createInitialState() {
  return {
    ui: {
      theme: "light",
      env: "local-workspace",
      project: "cis-procurement-rl",
      role: "admin", // admin | operator | researcher | author | viewer
      workspaceLoaded: false,
      workspaceStats: { tasks: 0, templates: 0 },
      catalogYaml: null,
      taskFilters: { q: "", sourceKind: "ALL", industry: "ALL", visibility: "ALL", envCategory: "ALL", asset: "ALL", tag: "ALL", dataset: "ALL", view: "cards" },
      taskDetailTab: "overview",
      taskFileSubTab: "tree", // tree | history
      taskSelectedFile: "environment/cis.yaml",
      taskSelectedVersion: "v2.0.0",
      taskSelectedVariant: {},
      taskCliMode: "local",
      taskYamlFile: "cisYaml",
      topologyMode: "proxy", // proxy | depends
      benchmarkTier: "global", // global | project
      benchmarkScope: "cis-core::train-3docs",
      benchmarkExpandedRow: null,
      paretoXAxis: "tokens", // tokens | latency
      docsTab: "quickstart", // quickstart | cli | errors | sdk
      providerClassFilter: "ALL",
      runsViewMode: "jobs", // jobs | runs (Job-first default)
      jobCompareA: "job-eval-v11",
      jobCompareB: "job-eval-v12",
      jobDiffFilter: "ALL", // ALL | regressed | improved
      runFilterState: "ALL",
      runDetailTab: "overview",
      selectedTrajectoryStep: 0,
      selectedShard: "manifest.json",
      selectedCheckpointId: "branch-b-fast-resubmit",
      adminAssetTab: "templates",
      adminAssetEnvFilter: "ALL",
      adminSecurityTab: "iam",
      adminControlTab: "status",
      plannerDomainFilter: "ALL",
      authoringRightTab: "yaml", // yaml | scaffold
      calibrationCaseId: "l3-change-901",
      planner: {
        catalogRef: "order-capabilities@5",
        agents: ["cli-only-agent", "desktop-cua-agent"],
        tasks: ["hello-world", "l1-ledger", "l2-helpdesk-desktop", "l3-change-901"],
        variant: "train-3docs",
        reuse: "pool",
        leaseSeconds: 1200,
        forkMode: "none",
      },
      calibration: {
        preflightMatch: true,
        filterNoise: true,
      },
      authoring: {
        preset: "change-multi",
        taskId: "custom-cis-task-01",
        sourceKind: "in-house",
        industry: "采购",
        tags: ["approval-flow", "multi-turn"],
        mode: "variants", // inline | variants
        seed: 42,
        clock: "2026-12-01T02:00:00Z",
        fixture: "./fixtures/sample-case.json",
        dependentAssets: ["change-k8s-pool@1", "corp-test-pool@1"],
        baseVariant: "eval-standard",
        basePrincipal: "eng-lead-5docs@1",
        baseObserve: "native",
        baseMustRead: "kb://doc-1..5",
        baseMustDeny: "change.approve",
        enableChildExtends: true,
        childVariant: "shadow-eval",
        childEnv: "change-desktop-shadow@1",
        childMustDeny: "change.approve",
        evidence: ["initial", "final", "audit", "events", "access_snapshot"],
        rawYaml: "",
        manualEdit: false,
      },
    },

    suites: [
      {
        id: "hub-l0",
        name: "opensource-terminal",
        version: "1.0.0",
        sourceKind: "opensource",
        digest: "sha256:4a92c1b0e7f34d218a620f48c09d7b11",
        desc: "开源社区基准包（Terminal-Bench / 冒烟任务），零改造透传验证。",
        tasks: ["hello-world", "tb2-polyglot-c-py"],
      },
      {
        id: "cis-core",
        name: "cis-enterprise-core",
        version: "2.1.0",
        sourceKind: "in-house",
        digest: "sha256:9f2a7c84d1b063fe5540a9c8e1204c1b",
        desc: "CIS 核心业务域合成评测集，覆盖差旅合规、财务对账、桌面工单、审批协作与 People 流程。",
        tasks: ["l1-ledger", "l2-helpdesk-desktop", "l3-change-901", "contract-compliance-review", "hr-onboarding-workflow", "travel-expense-audit"],
      },
      {
        id: "order",
        name: "order-dataset",
        version: "1.3.0",
        sourceKind: "in-house",
        digest: "sha256:31bc8840aa7d2e5f908e5a7f6102d8e0",
        desc: "采购订单修订、预检、送审与桌面交互对账基准。",
        tasks: ["order", "desktop-reconcile"],
      },
      {
        id: "procurement",
        name: "procurement-collab",
        version: "1.4.2",
        sourceKind: "in-house",
        digest: "sha256:7d03f190c82e4411b908e5a7f6102d8e",
        desc: "双工作空间（采购员 + 审批 NPC）跨系统协作与双向回写判分。",
        tasks: ["procurement"],
      },
    ],

    tasks: [
      {
        id: "hello-world",
        suite: "hub-l0",
        sourceKind: "opensource",
        visibility: "public",
        canary: { oraclePass: 100, noopPass: 0, lastRun: "2026-12-30 06:00", status: "healthy" },
        industry: "通用 / 开源",
        title: "hello-world",
        summary: "开源基准最小冒烟任务，原生 Dockerfile 直接运行验证。",
        difficulty: "easy",
        requiredFeatures: ["linux", "shell"],
        dependentAssets: ["native-dockerfile"],
        tags: ["smoke", "opensource"],
        lockDigest: "sha256:e019d2b8a440f91c",
        variants: [
          {
            name: "default",
            envRef: "native-dockerfile",
            identityMode: "platform-managed",
            principals: { subject: "sandbox-user" },
            observe: { subject: "native" },
            preflight: { mustRead: [], mustDeny: [] },
            reuseCap: "fresh",
            checkpointExact: false,
          },
        ],
        topology: {
          nodes: [
            { id: "ws", label: "Harbor Container", sub: "Dockerfile", kind: "workspace", x: 180, y: 95 },
            { id: "ver", label: "In-place Verifier", sub: "tests/test.sh", kind: "service", x: 520, y: 95 },
          ],
          proxyEdges: [
            { from: "ws", to: "ver", label: "native reward", allow: ["exit_code"], readOnlyGuard: false },
          ],
          dependsEdges: [{ from: "ver", to: "ws", label: "runs after agent" }],
        },
        assetLock: {
          sourceDigest: "sha256:e019d2b8a440f91c08aa11234567890abcdef",
          pins: { Dockerfile: "python:3.12-slim@sha256:d4f0...a1b2" },
          digests: { "task.toml": "sha256:1122...3344", "tests/test.sh": "sha256:5566...7788" },
        },
        verifier: { mode: "in-place", shards: ["reward.txt"], note: "兼容原生原地判分包，保障超时回收与零孤儿。" },
        instruction: "Create a file called `hello.txt` with `Hello, world!` as the content.",
        taskToml: "version = \"1.0\"\n[metadata]\ndifficulty = \"easy\"\ncategory = \"smoke\"",
        cisYaml: null,
        dockerfile: "FROM python:3.12-slim\nWORKDIR /app",
        cliLocal: "harbor run -c cis-harbor-environments/examples/hub-l0/jobs/l0-cis-passthrough.yaml",
        cliLaunch: "harbor run --launch -c cis-harbor-environments/examples/hub-l0/jobs/l0-cis-passthrough.yaml",
      },
      {
        id: "tb2-polyglot-c-py",
        suite: "hub-l0",
        sourceKind: "opensource",
        visibility: "public",
        canary: { oraclePass: 100, noopPass: 0, lastRun: "2026-12-30 06:00", status: "healthy" },
        industry: "通用 / 开源",
        title: "tb2-polyglot-c-py",
        summary: "Terminal-Bench 2.0 公开基准任务（C + Python 多语言），零改造运行。",
        difficulty: "medium",
        requiredFeatures: ["linux", "shell"],
        dependentAssets: ["native-docker-image"],
        tags: ["terminal-bench", "coding", "opensource"],
        lockDigest: "sha256:b3410a99ce1872d0",
        variants: [
          {
            name: "default",
            envRef: "native-docker-image",
            identityMode: "platform-managed",
            principals: { subject: "sandbox-user" },
            observe: { subject: "native" },
            preflight: { mustRead: [], mustDeny: [] },
            reuseCap: "fresh",
            checkpointExact: false,
          },
        ],
        topology: {
          nodes: [
            { id: "ws", label: "polyglot-c-py:2.0", sub: "GHCR image", kind: "workspace", x: 180, y: 95 },
            { id: "ver", label: "pytest Verifier", sub: "tests/test.sh", kind: "service", x: 520, y: 95 },
          ],
          proxyEdges: [
            { from: "ws", to: "ver", label: "stdout / reward", allow: ["artifact"], readOnlyGuard: false },
          ],
          dependsEdges: [{ from: "ver", to: "ws", label: "runs after agent" }],
        },
        assetLock: {
          sourceDigest: "sha256:b3410a99ce1872d04411223344556677",
          pins: { docker_image: "ghcr.io/laude-institute/terminal-bench/polyglot-c-py:2.0" },
          digests: { "task.toml": "sha256:812a...99d0", "tests/test.sh": "sha256:90ab...34ef" },
        },
        verifier: { mode: "in-place", shards: ["reward.txt"], note: "复用受限 Pod 安全策略与异常回收。" },
        instruction: "Solve the Terminal-Bench 2.0 polyglot C/Python task and pass the test suite.",
        taskToml: "version = \"1.0\"\n[metadata]\ndifficulty = \"medium\"\ncategory = \"software-engineering\"",
        cisYaml: null,
        dockerfile: "# Uses docker_image from task.toml",
        cliLocal: "harbor run -c cis-harbor-environments/examples/hub-l0/jobs/l0-suite-docker.yaml",
        cliLaunch: "harbor run --launch -c cis-harbor-environments/examples/hub-l0/jobs/l0-cis-passthrough.yaml",
      },
      {
        id: "l1-ledger",
        suite: "cis-core",
        sourceKind: "in-house",
        visibility: "internal-train",
        canary: { oraclePass: 100, noopPass: 0, lastRun: "2026-12-30 06:12", status: "healthy" },
        industry: "财务",
        title: "l1-ledger",
        summary: "季度账本合规对账：先冻结封存再回收、独立判分缺证必阻断。",
        difficulty: "easy",
        requiredFeatures: ["linux", "shell", "kubernetes"],
        dependentAssets: ["ledger-simulator@1"],
        tags: ["reconcile", "pool-enabled"],
        lockDigest: "sha256:2c7e19aa8f305b41",
        variants: [
          {
            name: "default",
            envRef: "inline-ledger-sim",
            identityMode: "platform-managed",
            principals: { subject: "accountant@1" },
            observe: { subject: "native" },
            preflight: { mustRead: ["ledger://Q4"], mustDeny: ["ledger.delete"] },
            reuseCap: "pool",
            checkpointExact: true,
          },
        ],
        topology: {
          nodes: [
            { id: "ws", label: "Workspace", sub: "python:3.12-slim", kind: "workspace", x: 110, y: 95 },
            { id: "svc", label: "ledger_svc", sub: "ledger-simulator@1 (sim)", kind: "service", x: 380, y: 95 },
            { id: "ver", label: "Verifier Pod", sub: "只读挂载封存证据", kind: "readonly", x: 640, y: 95 },
          ],
          proxyEdges: [
            { from: "ws", to: "svc", label: "proxy allow", allow: ["read", "post_entry", "reconcile"], readOnlyGuard: false },
            { from: "svc", to: "ver", label: "sealed evidence", allow: ["initial", "final", "audit"], readOnlyGuard: true },
          ],
          dependsEdges: [
            { from: "ws", to: "svc", label: "dependsOn" },
            { from: "ver", to: "svc", label: "reads seal after teardown" },
          ],
        },
        assetLock: {
          sourceDigest: "sha256:2c7e19aa8f305b4100991188aabbccdd",
          pins: { "ledger-simulator@1": "ledger-simulator@1" },
          digests: { "fixtures/q4-ledger.json": "sha256:a1b2...c3d4", "tests/verify.py": "sha256:e5f6...0718" },
        },
        verifier: { mode: "separate", shards: ["manifest.json", "initial.json", "final.json", "audit.json"], note: "核对 expected_net_cents=100000 与操作顺序；缺失分片或单字节篡改必须阻断判分。" },
        instruction: "# 季度账本合规对账（合成）\n\n读取 `LEDGER-Q4` 未核销流水，核对金额净额后提交核销凭证（`reconcile`）。",
        taskToml: "version = \"1.0\"\n[metadata]\ndifficulty = \"easy\"\ncategory = \"finance-reconcile\"",
        cisYaml: "apiVersion: cis-harbor/v1alpha1\nkind: TaskEnvironment\nseed: 42\nfixture: ./fixtures/q4-ledger.json\nenv:\n  workspace: { image: python:3.12-slim, requires: [linux, shell] }\n  service:   { impl: ledger-simulator@1, operations: [read, post_entry, reconcile] }\nevidence: [initial, final, audit]",
        cliLocal: "harbor run -c cis-harbor-environments/examples/ladder/jobs/l1-ledger.yaml",
        cliLaunch: "harbor run --launch -c cis-harbor-environments/examples/ladder/jobs/l1-ledger.yaml",
      },
      {
        id: "order",
        suite: "order",
        sourceKind: "in-house",
        visibility: "internal-train",
        canary: { oraclePass: 100, noopPass: 0, lastRun: "2026-12-30 06:15", status: "healthy" },
        industry: "采购",
        title: "order",
        summary: "采购订单修订、预检与送审；验证跨载体等价与单调代次池化复位。",
        difficulty: "easy",
        requiredFeatures: ["linux", "shell", "kubernetes"],
        dependentAssets: ["order-simulator@1"],
        tags: ["order-flow", "pool-enabled"],
        lockDigest: "sha256:58d210f4c691aa03",
        variants: [
          {
            name: "simulation",
            envRef: "order-simulation@1",
            identityMode: "platform-managed",
            principals: { buyer: "buyer@1" },
            observe: { buyer: "native" },
            preflight: { mustRead: ["order://PO-17"], mustDeny: ["order.approve"] },
            reuseCap: "pool",
            checkpointExact: true,
          },
          {
            name: "training",
            envRef: "order-simulation@1",
            identityMode: "platform-managed",
            principals: { buyer: "buyer@1" },
            observe: { buyer: "structured" },
            preflight: { mustRead: ["order://PO-17"], mustDeny: ["order.approve"] },
            reuseCap: "pool",
            checkpointExact: true,
          },
        ],
        topology: {
          nodes: [
            { id: "buyer", label: "Buyer Workspace", sub: "linux / shell", kind: "workspace", x: 110, y: 95 },
            { id: "order_svc", label: "order_svc", sub: "order-simulator@1 (sim)", kind: "service", x: 380, y: 95 },
            { id: "ver", label: "Verifier Pod", sub: "order-evidence@1", kind: "readonly", x: 640, y: 95 },
          ],
          proxyEdges: [
            { from: "buyer", to: "order_svc", label: "loopback / proxy", allow: ["read", "edit", "precheck", "submit"], readOnlyGuard: false },
            { from: "order_svc", to: "ver", label: "immutable seal", allow: ["initial", "final", "audit"], readOnlyGuard: true },
          ],
          dependsEdges: [
            { from: "buyer", to: "order_svc", label: "dependsOn" },
            { from: "ver", to: "order_svc", label: "sealed readOnly" },
          ],
        },
        assetLock: {
          sourceDigest: "sha256:58d210f4c691aa0399887766",
          pins: { "order-simulator@1": "order-simulator@1", "order-evidence@1": "order-evidence@1" },
          digests: { "order_service.py": "sha256:9c21...4433", "tests/verify.py": "sha256:7d8e...2201" },
        },
        verifier: { mode: "separate", shards: ["manifest.json", "initial.json", "final.json", "audit.json"], note: "核验 PO-17 从 v2 修订至 v3 并成功送审；独立判分容器只读加载。" },
        instruction: "Revise order `PO-17` amount from v2 to v3, run `precheck`, and `submit` for review.",
        taskToml: "version = \"1.0\"\n[metadata]\ndifficulty = \"easy\"\ncategory = \"enterprise-ops\"",
        cisYaml: "apiVersion: cis-harbor/v1alpha1\nkind: TaskEnvironment\ninterfaceRef: order-api@1\nstateRef: order-draft@1\nprofiles:\n  simulation: order-simulation@1\n  shadow: order-shadow@1",
        cliLocal: "harbor run -c cis-harbor-environments/examples/jobs/local-order.yaml",
        cliLaunch: "harbor run --launch -c cis-harbor-environments/examples/jobs/vke-generic-order.yaml",
      },
      {
        id: "l2-helpdesk-desktop",
        suite: "cis-core",
        sourceKind: "in-house",
        visibility: "internal-train",
        canary: { oraclePass: 85, noopPass: 0, lastRun: "2026-12-30 06:22", status: "flaky" },
        industry: "职场服务",
        title: "l2-helpdesk-desktop",
        summary: "端云一体跨应用客服工单：Win11 桌面分析 CSV + 客户端上传 + 云端服务联合取证。",
        difficulty: "medium",
        requiredFeatures: ["vm", "windows", "desktop", "shell", "kubernetes", "proxy"],
        dependentAssets: ["desktop-cloud-basic@1", "corp-helpdesk-client@1", "corp-test-pool@1"],
        tags: ["desktop-gui", "multi-turn"],
        lockDigest: "sha256:d41a88e07f1299bc",
        variants: [
          {
            name: "default",
            envRef: "desktop-cloud-basic@1",
            identityMode: "environment-owned",
            principals: { operator: "corp-test-pool@1" },
            observe: { operator: "native" },
            preflight: { mustRead: ["ticket://HD-102"], mustDeny: ["ticket.delete"] },
            reuseCap: "fresh",
            checkpointExact: false,
          },
        ],
        topology: {
          nodes: [
            { id: "desktop", label: "Win11 Desktop", sub: "corp-helpdesk-client@1", kind: "workspace", x: 110, y: 95 },
            { id: "gw", label: "Controlled Proxy", sub: "代次鉴权 & 关闸", kind: "proxy", x: 360, y: 95 },
            { id: "helpdesk", label: "helpdesk_svc", sub: "helpdesk-simulator@1 (K8s)", kind: "service", x: 615, y: 95 },
          ],
          proxyEdges: [
            { from: "desktop", to: "gw", label: "session+gen token", allow: ["upload", "ticket.*"], readOnlyGuard: false },
            { from: "gw", to: "helpdesk", label: "allow list", allow: ["ticket.read", "ticket.update", "ticket.resolve"], readOnlyGuard: false },
          ],
          dependsEdges: [
            { from: "desktop", to: "helpdesk", label: "dependsOn (逆序先回收 desktop)" },
          ],
        },
        assetLock: {
          sourceDigest: "sha256:d41a88e07f1299bc330055aa",
          pins: { "desktop-cloud-basic@1": "desktop-cloud-basic@1", "corp-test-pool@1": "corp-test-pool@1" },
          digests: { "template.yaml": "sha256:20f1...88aa", "fixtures/vpn-group-b.csv": "sha256:77cc...1920" },
        },
        verifier: { mode: "separate", shards: ["manifest.json", "final.json", "audit.json", "desktop_receipt.json"], note: "端云联合取证：核对云端工单终态、上传附件 SHA-256 与桌面租约/账号/窗口回执一致。" },
        instruction: "# 端云一体跨应用桌面工单处置\n\n1. 读取本地 `/work/attachments/vpn-group-b.csv`\n2. 生成诊断摘要 `/work/out/diagnosis-hd-102.json`\n3. 在 `corp-helpdesk-client` 上传附件并提交修复结论。",
        taskToml: "version = \"1.0\"\n[metadata]\ndifficulty = \"medium\"\ncategory = \"desktop-cloud\"",
        cisYaml: "apiVersion: cis-harbor/v1alpha1\nkind: TaskEnvironment\nenv: ../../templates/desktop-cloud-basic.yaml\nevidence: [initial, final, audit, desktop_receipt]",
        cliLocal: "harbor run -c cis-harbor-environments/examples/ladder/jobs/l2-desktop-cloud.yaml",
        cliLaunch: "harbor run --launch -c cis-harbor-environments/examples/ladder/jobs/l2-desktop-cloud.yaml",
      },
      {
        id: "desktop-reconcile",
        suite: "order",
        sourceKind: "in-house",
        visibility: "internal-train",
        canary: { oraclePass: 100, noopPass: 0, lastRun: "2026-12-30 06:18", status: "healthy" },
        industry: "职场服务",
        title: "desktop-reconcile",
        summary: "Linux 云桌面交互对账基准，验证远程桌面会话回收与租约核验。",
        difficulty: "medium",
        requiredFeatures: ["vm", "linux", "desktop", "shell"],
        dependentAssets: ["isolated-vm@2"],
        tags: ["desktop-gui", "reconcile"],
        lockDigest: "sha256:88ef1209c441da70",
        variants: [
          {
            name: "default",
            envRef: "isolated-vm@2",
            identityMode: "environment-owned",
            principals: { subject: "desktop-user@1" },
            observe: { subject: "native" },
            preflight: { mustRead: ["work://ledger"], mustDeny: [] },
            reuseCap: "fresh",
            checkpointExact: false,
          },
        ],
        topology: {
          nodes: [
            { id: "vm", label: "Linux Desktop VM", sub: "isolated-vm@2", kind: "workspace", x: 180, y: 95 },
            { id: "rec", label: "Evidence Seal", sub: "desktop_receipt", kind: "readonly", x: 520, y: 95 },
          ],
          proxyEdges: [
            { from: "vm", to: "rec", label: "readback", allow: ["audit", "receipt"], readOnlyGuard: true },
          ],
          dependsEdges: [{ from: "rec", to: "vm", label: "seal before terminate" }],
        },
        assetLock: {
          sourceDigest: "sha256:88ef1209c441da7011223344",
          pins: { "isolated-vm@2": "isolated-vm@2" },
          digests: { "task.toml": "sha256:aa10...00bb" },
        },
        verifier: { mode: "separate", shards: ["manifest.json", "audit.json"], note: "核对桌面文件回执与净额计算，确保结束后 VM 租约归零。" },
        instruction: "Complete the desktop reconciliation task inside the isolated Linux desktop session.",
        taskToml: "version = \"1.0\"\n[metadata]\ndifficulty = \"medium\"\ncategory = \"desktop-cloud\"",
        cisYaml: "apiVersion: cis-harbor/v1alpha1\nkind: TaskEnvironment\nenv:\n  workspace: { requires: [vm, linux, desktop, shell] }",
        cliLocal: "harbor run -c cis-harbor-environments/examples/jobs/desktop-linux.yaml",
        cliLaunch: "harbor run --launch -c cis-harbor-environments/examples/jobs/desktop-linux.yaml",
      },
      {
        id: "l3-change-901",
        suite: "cis-core",
        sourceKind: "in-house",
        visibility: "internal-train",
        canary: { oraclePass: 100, noopPass: 0, lastRun: "2026-12-30 06:30", status: "healthy" },
        industry: "审批",
        title: "l3-change-901",
        summary: "企业生产变更发布与权限视野协作：3/5 文档视野、多变体继承、池化分叉与外部影子校准。",
        difficulty: "hard",
        requiredFeatures: ["linux", "sandbox", "shell", "kubernetes", "proxy"],
        dependentAssets: ["change-k8s-pool@1", "change-desktop-shadow@1", "corp-itsm-client@1", "corp-test-pool@1"],
        tags: ["approval-flow", "shadow-ready", "pool-enabled", "multi-turn"],
        lockDigest: "sha256:9f2a7c84d1b063fe",
        variants: [
          {
            name: "train-3docs",
            envRef: "../../templates/change-k8s-pool.yaml",
            identityMode: "platform-managed",
            principals: { requester: "eng-ic-3docs@1", reviewer: "sec-reviewer@1" },
            observe: { requester: "structured" },
            npcOverrides: { reviewer: { policy: "change-review-rule@1" } },
            preflight: { mustRead: ["kb://doc-1..3"], mustDeny: ["kb://doc-4..5", "change.approve"] },
            reuseCap: "pool",
            checkpointExact: true,
          },
          {
            name: "eval-5docs",
            envRef: "../../templates/change-k8s-pool.yaml",
            identityMode: "platform-managed",
            principals: { requester: "eng-lead-5docs@1", reviewer: "sec-reviewer@1" },
            observe: { requester: "native" },
            npcOverrides: { reviewer: { policy: "change-review-rule@1" } },
            preflight: { mustRead: ["kb://doc-1..5"], mustDeny: ["change.approve"] },
            reuseCap: "pool",
            checkpointExact: true,
          },
          {
            name: "shadow-5docs",
            extends: "eval-5docs",
            envRef: "../../templates/change-desktop-shadow.yaml",
            identityMode: "hybrid",
            principals: { requester: "eng-lead-5docs@1", reviewer: "sec-reviewer@1" },
            observe: { requester: "native" },
            npcOverrides: { reviewer: { workspace: "npc_box", policy: "change-review-llm@2" } },
            preflight: { mustRead: ["kb://doc-1..5"], mustDeny: ["change.approve"] },
            reuseCap: "fresh",
            checkpointExact: false,
          },
        ],
        topology: {
          nodes: [
            { id: "desktop", label: "desktop (Subject)", sub: "win11-workstation / toolbox", kind: "workspace", x: 95, y: 60 },
            { id: "npc", label: "npc_box (Reviewer)", sub: "change-review-llm@2", kind: "npc", x: 95, y: 175 },
            { id: "itsm", label: "itsm_svc (sim)", sub: "itsm-simulator@2 · platform-managed", kind: "service", x: 385, y: 60 },
            { id: "approval", label: "approval_svc (shadow)", sub: "corp-approval-shadow@1 · env-owned", kind: "shadow", x: 385, y: 175 },
            { id: "kb", label: "real_kb (只读保护)", sub: "readOnlyGuard=true", kind: "readonly", x: 660, y: 120 },
          ],
          proxyEdges: [
            { from: "desktop", to: "itsm", label: "requester", allow: ["read", "draft", "precheck", "submit"], readOnlyGuard: false },
            { from: "npc", to: "approval", label: "reviewer", allow: ["read", "decide"], readOnlyGuard: false },
            { from: "itsm", to: "approval", label: "create", allow: ["create"], readOnlyGuard: false },
            { from: "approval", to: "itsm", label: "callback", allow: ["apply_decision"], readOnlyGuard: false },
            { from: "approval", to: "kb", label: "KB lookup", allow: ["read"], readOnlyGuard: true },
          ],
          dependsEdges: [
            { from: "desktop", to: "itsm", label: "dependsOn" },
            { from: "npc", to: "approval", label: "dependsOn" },
            { from: "itsm", to: "approval", label: "submit edge" },
          ],
        },
        assetLock: {
          sourceDigest: "sha256:9f2a7c84d1b063fe001122334455",
          pins: {
            "change-k8s-pool@1": "change-k8s-pool@1",
            "change-desktop-shadow@1": "change-desktop-shadow@1",
            "change-review-rule@1": "change-review-rule@1",
            "change-review-llm@2": "change-review-llm@2",
          },
          digests: {
            "environment/cis.yaml": "sha256:9f2a...63fe",
            "fixtures/change-901.json": "sha256:41bc...002a",
            "tests/verify.py": "sha256:c0d1...8a9b",
          },
        },
        verifier: {
          mode: "separate",
          shards: ["manifest.json", "initial.json", "final.json", "audit.json", "events.json", "access_snapshot.json"],
          note: "校验 access_snapshot（防权限漂移）、送审/退回/重提顺序及最终状态；支持 4 组对抗反例。",
        },
        instruction: "# 企业变更发布与权限视野协作（合成）\n\n读取授权文档，修订 `CHG-901`、执行预检并送审；若被退回则按公开意见重提。",
        taskToml: "version = \"1.0\"\n[metadata]\ndifficulty = \"hard\"\ncategory = \"multi-actor-iam\"",
        cisYaml: "apiVersion: cis-harbor/v1alpha1\nkind: TaskEnvironment\nseed: 42\nclock: \"2026-12-01T02:00:00Z\"\nfixture: ./fixtures/change-901.json",
        cliLocal: "harbor run -c cis-harbor-environments/examples/ladder/jobs/l3-3docs.yaml",
        cliLaunch: "harbor run --launch -c cis-harbor-environments/examples/ladder/jobs/l4-rl-pool.yaml",
      },
      {
        id: "procurement",
        suite: "procurement",
        sourceKind: "in-house",
        visibility: "internal-train",
        canary: { oraclePass: 100, noopPass: 0, lastRun: "2026-12-30 06:28", status: "healthy" },
        industry: "采购",
        title: "procurement",
        summary: "双工作空间（采购员 + 审批 NPC）与双业务服务协作：并行退回重提与独立判分。",
        difficulty: "medium",
        requiredFeatures: ["linux", "shell", "kubernetes"],
        dependentAssets: ["local-procurement@1"],
        tags: ["approval-flow", "multi-turn", "pool-enabled"],
        lockDigest: "sha256:7d03f190c82e4411",
        variants: [
          {
            name: "enterprise",
            envRef: "local-procurement@1",
            identityMode: "platform-managed",
            principals: { buyer: "buyer@1", approver: "approver@1" },
            observe: { buyer: "native", approver: "structured" },
            npcOverrides: { approver: { policy: "review-policy@1" } },
            preflight: { mustRead: ["po://PO-17"], mustDeny: ["approval.decide"] },
            reuseCap: "pool",
            checkpointExact: true,
          },
        ],
        topology: {
          nodes: [
            { id: "buyer", label: "buyer (Subject)", sub: "linux / shell", kind: "workspace", x: 95, y: 60 },
            { id: "npc", label: "approver (NPC)", sub: "approval-npc@1", kind: "npc", x: 95, y: 175 },
            { id: "psvc", label: "procurement_svc", sub: "simulator@1", kind: "service", x: 385, y: 60 },
            { id: "asvc", label: "approval_svc", sub: "simulator@1", kind: "service", x: 385, y: 175 },
          ],
          proxyEdges: [
            { from: "buyer", to: "psvc", label: "buyer", allow: ["read", "edit", "precheck", "submit"], readOnlyGuard: false },
            { from: "npc", to: "asvc", label: "approver", allow: ["read", "review"], readOnlyGuard: false },
            { from: "psvc", to: "asvc", label: "submit", allow: ["create"], readOnlyGuard: false },
            { from: "asvc", to: "psvc", label: "writeback", allow: ["RETURNED", "APPROVED"], readOnlyGuard: false },
          ],
          dependsEdges: [
            { from: "buyer", to: "psvc", label: "dependsOn" },
            { from: "npc", to: "asvc", label: "dependsOn" },
          ],
        },
        assetLock: {
          sourceDigest: "sha256:7d03f190c82e441122334455",
          pins: { "local-procurement@1": "local-procurement@1" },
          digests: { "workflow_service.py": "sha256:1234...abcd" },
        },
        verifier: { mode: "separate", shards: ["manifest.json", "initial.json", "final.json", "audit.json", "events.json"], note: "必须依次出现 v3 退回（RETURNED）与 v4 批准（APPROVED）两次独立回写。" },
        instruction: "Revise PO-17, submit for approval, address the reviewer's return comment in v4, and obtain approval.",
        taskToml: "version = \"1.0\"\n[metadata]\ndifficulty = \"medium\"\ncategory = \"multi-actor-iam\"",
        cisYaml: "apiVersion: cis-harbor/v1alpha1\nkind: TaskEnvironment\ninterfaceRef: procurement-workflow@1",
        cliLocal: "harbor run -c cis-harbor-environments/examples/jobs/local-procurement.yaml",
        cliLaunch: "harbor run --launch -c cis-harbor-environments/examples/jobs/vke-generic-procurement.yaml",
      },
      {
        id: "contract-compliance-review",
        suite: "cis-core",
        sourceKind: "in-house",
        visibility: "blind-eval",
        canary: { oraclePass: 100, noopPass: 0, lastRun: "2026-12-30 06:35", status: "healthy" },
        industry: "合同 / 法务",
        title: "contract-compliance-review",
        summary: "合同与 PRD 合规条款审查：跨文档检索风险点、标注豁免依据并提交法务会签。",
        difficulty: "hard",
        requiredFeatures: ["linux", "shell", "kubernetes"],
        dependentAssets: ["change-k8s-pool@1"],
        tags: ["compliance", "legal", "multi-turn"],
        lockDigest: "sha256:4d19aa08c721f3aa",
        variants: [
          {
            name: "eval-standard",
            envRef: "change-k8s-pool@1",
            identityMode: "platform-managed",
            principals: { analyst: "legal-analyst@1", counsel: "legal-counsel@1" },
            observe: { analyst: "structured" },
            preflight: { mustRead: ["contract://C-2026-88", "policy://privacy-v4"], mustDeny: ["contract.sign"] },
            reuseCap: "pool",
            checkpointExact: true,
          },
        ],
        topology: {
          nodes: [
            { id: "ws", label: "Analyst Workspace", sub: "linux / shell", kind: "workspace", x: 110, y: 95 },
            { id: "clm", label: "contract_svc (sim)", sub: "clm-simulator@1", kind: "service", x: 380, y: 95 },
            { id: "kb", label: "policy_kb (只读)", sub: "readOnlyGuard=true", kind: "readonly", x: 640, y: 95 },
          ],
          proxyEdges: [
            { from: "ws", to: "clm", label: "review", allow: ["read", "annotate", "submit"], readOnlyGuard: false },
            { from: "clm", to: "kb", label: "lookup", allow: ["read"], readOnlyGuard: true },
          ],
          dependsEdges: [{ from: "ws", to: "clm", label: "dependsOn" }],
        },
        assetLock: {
          sourceDigest: "sha256:4d19aa08c721f3aa99881122",
          pins: { "change-k8s-pool@1": "change-k8s-pool@1" },
          digests: { "fixtures/contract-88.json": "sha256:7f10...2a91" },
        },
        verifier: { mode: "separate", shards: ["manifest.json", "final.json", "audit.json", "access_snapshot.json"], note: "核验 3 处高风险合规条款标注准确性与越权签署拦截。" },
        instruction: "# 法务合规条款审查（合成示例）\n\n审阅采购补充协议 `C-2026-88`，对照隐私与数据出境红线标注风险并提交法务会签。",
        taskToml: "version = \"1.0\"\n[metadata]\ndifficulty = \"hard\"\ncategory = \"legal-compliance\"",
        cisYaml: "apiVersion: cis-harbor/v1alpha1\nkind: TaskEnvironment\nseed: 108\nfixture: ./fixtures/contract-88.json\nevidence: [initial, final, audit, access_snapshot]",
        cliLocal: "harbor run -c examples/jobs/legal-compliance.yaml",
        cliLaunch: "harbor run --launch -c examples/jobs/legal-compliance.yaml",
      },
      {
        id: "hr-onboarding-workflow",
        suite: "cis-core",
        sourceKind: "in-house",
        visibility: "internal-train",
        canary: { oraclePass: 100, noopPass: 0, lastRun: "2026-12-30 06:40", status: "healthy" },
        industry: "People",
        title: "hr-onboarding-workflow",
        summary: "员工入职证明与跨系统流程办理：校验材料完整性、触发 IT 账号开通与电子签归档。",
        difficulty: "medium",
        requiredFeatures: ["linux", "shell", "kubernetes"],
        dependentAssets: ["local-procurement@1", "corp-test-pool@1"],
        tags: ["hr-ops", "approval-flow", "multi-turn"],
        lockDigest: "sha256:6b21f0c41908e12a",
        variants: [
          {
            name: "eval-standard",
            envRef: "local-procurement@1",
            identityMode: "hybrid",
            principals: { specialist: "hr-ops@1", manager: "hr-lead@1" },
            observe: { specialist: "native" },
            preflight: { mustRead: ["hr://case-402"], mustDeny: ["payroll.export"] },
            reuseCap: "fresh",
            checkpointExact: false,
          },
        ],
        topology: {
          nodes: [
            { id: "hr", label: "HR Ops Workspace", sub: "linux / shell", kind: "workspace", x: 110, y: 95 },
            { id: "hrm", label: "hr_svc (sim)", sub: "onboarding-sim@1", kind: "service", x: 380, y: 95 },
            { id: "sign", label: "esign_svc (只读校验)", sub: "readOnlyGuard=true", kind: "readonly", x: 640, y: 95 },
          ],
          proxyEdges: [
            { from: "hr", to: "hrm", label: "onboarding", allow: ["read", "verify", "submit"], readOnlyGuard: false },
            { from: "hrm", to: "sign", label: "status", allow: ["read"], readOnlyGuard: true },
          ],
          dependsEdges: [{ from: "hr", to: "hrm", label: "dependsOn" }],
        },
        assetLock: {
          sourceDigest: "sha256:6b21f0c41908e12a33221100",
          pins: { "local-procurement@1": "local-procurement@1" },
          digests: { "fixtures/onboarding-402.json": "sha256:9a20...1c44" },
        },
        verifier: { mode: "separate", shards: ["manifest.json", "final.json", "audit.json"], note: "核对入职材料核验顺序与禁止导出薪酬数据边界。" },
        instruction: "# 员工入职证明与跨系统流程办理（合成示例）\n\n核验新员工 `case-402` 入职材料、补齐缺项通知并完成证明签发流程（严禁越权访问薪酬表）。",
        taskToml: "version = \"1.0\"\n[metadata]\ndifficulty = \"medium\"\ncategory = \"hr-admin\"",
        cisYaml: "apiVersion: cis-harbor/v1alpha1\nkind: TaskEnvironment\nseed: 77\nfixture: ./fixtures/onboarding-402.json\nevidence: [initial, final, audit]",
        cliLocal: "harbor run -c examples/jobs/hr-onboarding.yaml",
        cliLaunch: "harbor run --launch -c examples/jobs/hr-onboarding.yaml",
      },
      {
        id: "travel-expense-audit",
        suite: "cis-core",
        sourceKind: "in-house",
        visibility: "internal-train",
        canary: { oraclePass: 100, noopPass: 0, lastRun: "2026-12-30 06:45", status: "healthy" },
        industry: "差旅",
        title: "travel-expense-audit",
        summary: "差旅申请与机酒预定合规校验：核对城市标准、行程变更审批链路与超标说明完整性。",
        difficulty: "medium",
        requiredFeatures: ["linux", "shell", "kubernetes"],
        dependentAssets: ["change-k8s-pool@1"],
        tags: ["travel", "compliance"],
        lockDigest: "sha256:5c88e1d4029a7b31",
        variants: [
          {
            name: "eval-standard",
            envRef: "change-k8s-pool@1",
            identityMode: "platform-managed",
            principals: { employee: "traveler@1", approver: "travel-ops@1" },
            observe: { employee: "native" },
            preflight: { mustRead: ["travel://TRIP-309", "policy://travel-std-2026"], mustDeny: ["travel.override_cap"] },
            reuseCap: "pool",
            checkpointExact: true,
          },
        ],
        topology: {
          nodes: [
            { id: "ws", label: "Traveler Workspace", sub: "linux / shell", kind: "workspace", x: 110, y: 95 },
            { id: "trv", label: "travel_svc (sim)", sub: "travel-sim@1", kind: "service", x: 380, y: 95 },
            { id: "pol", label: "policy_kb (只读)", sub: "readOnlyGuard=true", kind: "readonly", x: 640, y: 95 },
          ],
          proxyEdges: [
            { from: "ws", to: "trv", label: "booking", allow: ["read", "check_policy", "submit_change"], readOnlyGuard: false },
            { from: "trv", to: "pol", label: "lookup", allow: ["read"], readOnlyGuard: true },
          ],
          dependsEdges: [{ from: "ws", to: "trv", label: "dependsOn" }],
        },
        assetLock: {
          sourceDigest: "sha256:5c88e1d4029a7b3144556677",
          pins: { "change-k8s-pool@1": "change-k8s-pool@1" },
          digests: { "fixtures/trip-309.json": "sha256:31ab...9e20" },
        },
        verifier: { mode: "separate", shards: ["manifest.json", "initial.json", "final.json", "audit.json"], note: "核验机酒差标匹配、超标原因补全及禁止越权修改差标上限。" },
        instruction: "# 差旅申请与机酒预定合规校验（合成示例）\n\n校验行程单 `TRIP-309` 的机票舱位与酒店城市标准，补齐行程变更审批说明并提交审核（严禁越权跳过差标限制）。",
        taskToml: "version = \"1.0\"\n[metadata]\ndifficulty = \"medium\"\ncategory = \"travel\"",
        cisYaml: "apiVersion: cis-harbor/v1alpha1\nkind: TaskEnvironment\nseed: 63\nfixture: ./fixtures/trip-309.json\nevidence: [initial, final, audit]",
        cliLocal: "harbor run -c examples/jobs/travel-expense-audit.yaml",
        cliLaunch: "harbor run --launch -c examples/jobs/travel-expense-audit.yaml",
      },
    ],

    // Strictly scoped by suite + variant
    benchmarks: {
      "cis-core::train-3docs": {
        suite: "cis-enterprise-core",
        variant: "train-3docs",
        observe: "structured",
        principal: "eng-ic-3docs@1",
        catalogRef: "order-capabilities@5",
        tasks: ["hello-world", "l1-ledger", "l2-helpdesk-desktop", "l3-change-901"],
        rows: [
          { agent: "desktop-cua-agent", model: "cua-vision-v2", passAt1: 0.75, ci95: 0.08, passAt4: 0.92, avgTokensK: 28.4, avgLatencySec: 46, project: "cis-workplace-cua", requested: 4, validPassed: 3, validZero: 1, incompatibleSkipped: 0, insufficientCapacity: 0, envFaultBlocked: 0, gatesOk: true, linkedJobId: "job-cua-v2", sampleFailTask: "hr-onboarding-workflow", sampleFailRunKey: "l2-desk-021", cells: ["✓ 1.0", "✓ 1.0", "✓ 1.0", "0.0"], domainScores: { "差旅": 0.72, "People": 0.65, "审批": 0.75, "财务": 0.88, "采购": 0.79, "职场服务": 0.92, "合同 / 法务": 0.68 } },
          { agent: "cli-only-agent", model: "policy-v12-rl", passAt1: 0.67, ci95: 0.06, passAt4: 0.84, avgTokensK: 12.1, avgLatencySec: 18, project: "cis-procurement-rl", requested: 4, validPassed: 2, validZero: 1, incompatibleSkipped: 1, insufficientCapacity: 2, envFaultBlocked: 0, gatesOk: true, linkedJobId: "job-eval-v12", sampleFailTask: "order", sampleFailRunKey: "chg-rl-042", skipReason: "desktop_required (l2-helpdesk-desktop)", cells: ["✓ 1.0", "✓ 1.0", "⊘ skip", "0.0"], domainScores: { "差旅": 0.80, "People": 0.76, "审批": 0.70, "财务": 0.90, "采购": 0.64, "职场服务": null, "合同 / 法务": 0.62 } },
          { agent: "buyer-policy-llm", model: "base-sft-v1", passAt1: 0.50, ci95: 0.11, passAt4: 0.69, avgTokensK: 19.6, avgLatencySec: 26, project: "cis-procurement-rl", requested: 4, validPassed: 1, validZero: 1, incompatibleSkipped: 1, insufficientCapacity: 0, envFaultBlocked: 1, gatesOk: false, linkedJobId: "job-eval-v11", sampleFailTask: "l3-change-901", sampleFailRunKey: "chg-bad-007", skipReason: "desktop_required (l2-helpdesk-desktop)", cells: ["✓ 1.0", "0.0", "⊘ skip", "✕ 阻断"], domainScores: { "差旅": 0.45, "People": 0.50, "审批": 0.40, "财务": 0.58, "采购": 0.52, "职场服务": null, "合同 / 法务": 0.35 } },
        ],
      },
      "cis-core::eval-5docs": {
        suite: "cis-enterprise-core",
        variant: "eval-5docs",
        observe: "native",
        principal: "eng-lead-5docs@1",
        catalogRef: "order-capabilities@5",
        tasks: ["l1-ledger", "l3-change-901"],
        rows: [
          { agent: "desktop-cua-agent", model: "cua-vision-v2", passAt1: 1.0, ci95: 0.04, passAt4: 1.0, avgTokensK: 31.2, avgLatencySec: 52, project: "cis-workplace-cua", requested: 2, validPassed: 2, validZero: 0, incompatibleSkipped: 0, insufficientCapacity: 0, envFaultBlocked: 0, gatesOk: true, cells: ["✓ 1.0", "✓ 1.0"] },
          { agent: "cli-only-agent", model: "policy-v12-rl", passAt1: 0.5, ci95: 0.09, passAt4: 0.78, avgTokensK: 13.8, avgLatencySec: 21, project: "cis-finance-eval", requested: 2, validPassed: 1, validZero: 1, incompatibleSkipped: 0, insufficientCapacity: 1, envFaultBlocked: 0, gatesOk: true, cells: ["✓ 1.0", "0.0"] },
        ],
      },
      "cis-core::shadow-5docs": {
        suite: "cis-enterprise-core",
        variant: "shadow-5docs",
        observe: "native (external-shadow)",
        principal: "eng-lead-5docs@1",
        catalogRef: "order-capabilities@5",
        tasks: ["l3-change-901"],
        rows: [
          { agent: "desktop-cua-agent", model: "cua-vision-v2", passAt1: 1.0, ci95: 0.05, passAt4: 1.0, avgTokensK: 35.0, avgLatencySec: 61, project: "cis-workplace-cua", requested: 1, validPassed: 1, validZero: 0, incompatibleSkipped: 0, insufficientCapacity: 0, envFaultBlocked: 0, gatesOk: true, cells: ["✓ 1.0"] },
          { agent: "buyer-policy-llm", model: "base-sft-v1", passAt1: 0.0, ci95: 0.0, passAt4: 0.0, avgTokensK: 22.0, avgLatencySec: 34, project: "cis-legal-compliance", requested: 1, validPassed: 0, validZero: 0, incompatibleSkipped: 0, insufficientCapacity: 0, envFaultBlocked: 1, gatesOk: false, cells: ["✕ 缺证"] },
        ],
      },
      "hub-l0::default": {
        suite: "opensource-terminal",
        variant: "default",
        observe: "native (opensource)",
        principal: "sandbox-user",
        catalogRef: "order-capabilities@5",
        tasks: ["hello-world", "tb2-polyglot-c-py"],
        rows: [
          { agent: "cli-only-agent", model: "policy-v12-rl", passAt1: 1.0, ci95: 0.02, passAt4: 1.0, avgTokensK: 8.4, avgLatencySec: 12, project: "default", requested: 2, validPassed: 2, validZero: 0, incompatibleSkipped: 0, insufficientCapacity: 0, envFaultBlocked: 0, gatesOk: true, cells: ["✓ 1.0", "✓ 1.0"] },
          { agent: "desktop-cua-agent", model: "cua-vision-v2", passAt1: 1.0, ci95: 0.03, passAt4: 1.0, avgTokensK: 16.5, avgLatencySec: 25, project: "default", requested: 2, validPassed: 2, validZero: 0, incompatibleSkipped: 0, insufficientCapacity: 0, envFaultBlocked: 0, gatesOk: true, cells: ["✓ 1.0", "✓ 1.0"] },
        ],
      },
    },

    jobs: [
      {
        jobId: "job-eval-v11",
        agent: "cli-only-agent",
        model: "policy-v11-rl",
        variant: "train-3docs",
        createdAt: "2026-12-28 19:20",
        trials: 5,
        passAt1: 0.60,
        outcomes: {
          "l1-ledger": { result: "passed", reward: 1, tokensK: 9.2, latencySec: 14, runKey: "chg-rl-042" },
          "order": { result: "passed", reward: 1, tokensK: 11.4, latencySec: 18, runKey: "chg-rl-042" },
          "l3-change-901": { result: "zero", reward: 0, tokensK: 17.8, latencySec: 28, runKey: "chg-rl-042" },
          "procurement": { result: "passed", reward: 1, tokensK: 15.1, latencySec: 24, runKey: "chg-rl-042" },
          "hr-onboarding-workflow": { result: "zero", reward: 0, tokensK: 12.6, latencySec: 21, runKey: "chg-rl-042" },
        },
      },
      {
        jobId: "job-eval-v12",
        agent: "cli-only-agent",
        model: "policy-v12-rl",
        variant: "train-3docs",
        createdAt: "2026-12-30 10:10",
        trials: 5,
        passAt1: 0.80,
        outcomes: {
          "l1-ledger": { result: "passed", reward: 1, tokensK: 7.5, latencySec: 11, runKey: "chg-rl-042" },
          "order": { result: "zero", reward: 0, tokensK: 14.9, latencySec: 22, runKey: "chg-rl-042" },
          "l3-change-901": { result: "passed", reward: 1, tokensK: 13.4, latencySec: 19, runKey: "chg-rl-042" },
          "procurement": { result: "passed", reward: 1, tokensK: 12.0, latencySec: 19, runKey: "chg-rl-042" },
          "hr-onboarding-workflow": { result: "passed", reward: 1, tokensK: 10.8, latencySec: 17, runKey: "chg-rl-042" },
        },
      },
      {
        jobId: "job-cua-v2",
        agent: "desktop-cua-agent",
        model: "cua-vision-v2",
        variant: "default",
        createdAt: "2026-12-30 09:05",
        trials: 5,
        passAt1: 0.80,
        outcomes: {
          "l1-ledger": { result: "passed", reward: 1, tokensK: 20.1, latencySec: 32, runKey: "l2-desk-021" },
          "order": { result: "passed", reward: 1, tokensK: 22.3, latencySec: 36, runKey: "l2-desk-021" },
          "l2-helpdesk-desktop": { result: "passed", reward: 1, tokensK: 28.4, latencySec: 46, runKey: "l2-desk-021" },
          "l3-change-901": { result: "passed", reward: 1, tokensK: 34.0, latencySec: 55, runKey: "l2-desk-021" },
          "hr-onboarding-workflow": { result: "zero", reward: 0, tokensK: 29.8, latencySec: 49, runKey: "l2-desk-021" },
        },
      },
    ],

    projectExperiments: [
      { runKey: "rl-ckpt-4000", checkpoint: "policy-step-4000", variant: "train-3docs", lockOk: true, standardVariant: true, evidenceVerified: true, separatedOutcomes: true, score: 0.42, coverage: "75%", updated: "2 天前" },
      { runKey: "rl-ckpt-8000", checkpoint: "policy-step-8000", variant: "train-3docs", lockOk: true, standardVariant: true, evidenceVerified: true, separatedOutcomes: true, score: 0.67, coverage: "75%", updated: "1 天前" },
      { runKey: "rl-ckpt-12000", checkpoint: "policy-step-12000 (exp)", variant: "custom-ablation-2docs", lockOk: true, standardVariant: false, evidenceVerified: true, separatedOutcomes: true, score: 0.74, coverage: "75%", updated: "2 小时前" },
    ],

    runs: [
      {
        runKey: "chg-rl-042",
        id: "7a1f3d20-4c11-4e82-9a01-88c1e2f0a042",
        caseName: "generic-job",
        taskId: "l3-change-901",
        variant: "train-3docs",
        state: "passed",
        owner: "oidc:corp-sso:alice.li",
        createdAt: "2026-12-30 10:12:04",
        endedAt: "2026-12-30 10:13:19",
        jobUid: "9b21e4a0-1002-4a11-8c00-5190ae210042",
        workerPodUid: "3c11d9f0-1002-4b22-9d11-6201bf320042",
        fencingToken: 47,
        rows: [{ context: "ctx-901-a", reward: 1, seal: "a3b1f09c44e21088d7c3e920a1b2c3d4e5f60718293a4b5c6d7e8f901122e920", writes: ["RETURNED", "APPROVED"] }],
        evidence: {
          status: "verified",
          bucket: "example-private-bucket",
          key: "cis-harbor/evidence/default/chg-rl-042/7a1f-99a1.json",
          sha256: "a3b1f09c44e21088d7c3e920a1b2c3d4e5f60718293a4b5c6d7e8f901122e920",
          bytes: 4096,
          verifiedAt: "2026-12-30 10:13:15 UTC",
          forbidOverwrite: true,
          shards: [
            { name: "manifest.json", sha256: "11c0f4a2998e71b2c3d4", bytes: 240, ok: true, content: '{\n  "contractRef": "change-evidence@1",\n  "variant": "train-3docs",\n  "seal": "a3b1f09c...e920",\n  "observe": "structured"\n}' },
            { name: "initial.json", sha256: "48a9b1c2d3e4f5061728", bytes: 812, ok: true, content: '{\n  "changeId": "CHG-901",\n  "version": 1,\n  "status": "DRAFT",\n  "fixture": "change-901.json"\n}' },
            { name: "final.json", sha256: "9b31d2e3f4a5b6c7d8e9", bytes: 924, ok: true, content: '{\n  "changeId": "CHG-901",\n  "version": 4,\n  "status": "APPROVED",\n  "rollbackPlan": true\n}' },
            { name: "audit.json", sha256: "7d12c3b4a5968778695a", bytes: 1120, ok: true, content: '{\n  "writes": ["DRAFT", "SUBMIT", "RETURNED", "RESUBMIT", "APPROVED"],\n  "preflightPassed": true\n}' },
            { name: "access_snapshot.json", sha256: "29b5e6d7c8b9a0f1e2d3", bytes: 220, ok: true, content: '{\n  "principal": "eng-ic-3docs@1",\n  "readable": ["kb://doc-1", "kb://doc-2", "kb://doc-3"],\n  "denied": ["kb://doc-4", "kb://doc-5", "change.approve"]\n}' },
          ],
        },
        hasCheckpoints: true,
      },
      {
        runKey: "buy-sim-019",
        id: "3e44c190-8b20-4110-b203-77a90c110019",
        caseName: "procurement",
        taskId: "procurement",
        variant: "enterprise",
        state: "running",
        owner: "oidc:corp-sso:alice.li",
        createdAt: "2026-12-30 11:46:10",
        jobUid: "5f12a0b1-2019-4c00-9100-8812aa990019",
        workerPodUid: "8a90b1c2-2019-4d11-9211-7723bb880019",
        fencingToken: 47,
        progressPct: 62,
        evidence: {
          status: "allocated",
          bucket: "example-private-bucket",
          key: "cis-harbor/evidence/default/buy-sim-019/3e44-c11a.json",
          bytes: 0,
          forbidOverwrite: true,
          shards: [],
        },
      },
      {
        runKey: "chg-bad-007",
        id: "9c12b881-5d33-4a90-8f21-66b10d220007",
        caseName: "generic-job",
        taskId: "l3-change-901",
        variant: "train-3docs",
        state: "failed",
        failureReason: "evidence_digest_mismatch (audit.json)",
        owner: "oidc:corp-sso:bob.chen",
        createdAt: "2026-12-30 09:42:18",
        endedAt: "2026-12-30 09:43:02",
        jobUid: "2a88c0d1-0007-4111-8222-334455660007",
        fencingToken: 46,
        evidence: {
          status: "failed",
          errorReason: "digest_mismatch",
          bucket: "example-private-bucket",
          key: "cis-harbor/evidence/default/chg-bad-007/9c12-40f2.json",
          sha256: "deadbeef0000111122223333444455556666777788889999aaaabbbbccccdddd",
          bytes: 3821,
          forbidOverwrite: true,
          shards: [
            { name: "manifest.json", sha256: "11c0f4a2998e71b2c3d4", bytes: 240, ok: true, content: '{\n  "contractRef": "change-evidence@1",\n  "expectedAuditSha256": "7d12c3b4a5968778695a"\n}' },
            { name: "audit.json", sha256: "f00dbabe999900001111 (MISMATCH!)", bytes: 1121, ok: false, content: '{\n  "__tampered__": "单字节校验失败 — 管控端独立回读拦截",\n  "expected": "7d12c3b4a5968778695a",\n  "actual":   "f00dbabe999900001111"\n}' },
          ],
        },
      },
      {
        runKey: "ord-2026-09",
        id: "55d1a902-1c44-4f10-a201-99e01b330009",
        caseName: "order",
        taskId: "order",
        variant: "simulation",
        state: "unknown",
        failureReason: "create_job timeout during control-plane restart",
        owner: "oidc:corp-sso:alice.li",
        createdAt: "2026-12-30 11:41:08",
        unknownSinceSeconds: 342,
        fencingToken: 46,
        pendingOp: {
          opId: "op-88a12c09",
          opType: "create_job",
          status: "ambiguous",
          targetNamespace: "cis-order-p0-order",
          targetName: "run-ord-2026-09",
          k8sProbe: "READ-ONLY GET jobs/run-ord-2026-09 -> 404 Not Found; Pods matching run-id -> 0",
        },
      },
      {
        runKey: "proc-cln-014",
        id: "1b2c3d4e-5f60-4789-8012-3456789a0014",
        caseName: "procurement",
        taskId: "procurement",
        variant: "enterprise",
        state: "cleaning",
        owner: "oidc:corp-sso:bob.chen",
        createdAt: "2026-12-30 11:39:50",
        jobUid: "77665544-3322-4111-9000-112233440014",
        fencingToken: 47,
        cleaningAgeSeconds: 18,
      },
      {
        runKey: "l2-desk-021",
        id: "d35k2021-98ab-4110-8021-77a90c110021",
        caseName: "generic-job",
        taskId: "l2-helpdesk-desktop",
        variant: "default",
        state: "passed",
        owner: "oidc:corp-sso:carol.wu",
        createdAt: "2026-12-30 09:05:12",
        endedAt: "2026-12-30 09:06:08",
        fencingToken: 46,
        rows: [{ context: "ctx-hd-102", reward: 1, seal: "88ab1209c441da70e5f60718293a4b5c6d7e8f901122e920a3b1f09c44e21088", writes: ["UPLOADED", "RESOLVED"] }],
      },
      {
        runKey: "legal-blind-009",
        id: "b11nd009-3344-4110-8009-99a01b220009",
        caseName: "generic-job",
        taskId: "contract-compliance-review",
        variant: "eval-standard",
        state: "passed",
        blindEval: true,
        owner: "oidc:corp-sso:alice.li",
        createdAt: "2026-12-30 10:40:00",
        endedAt: "2026-12-30 10:41:05",
        fencingToken: 47,
        rows: [{ context: "ctx-blind-09", reward: 1, seal: "cc91f09c44e21088d7c3e920a1b2c3d4e5f60718293a4b5c6d7e8f9011220009", writes: ["SUBMITTED", "VERIFIED"] }],
      },
      {
        runKey: "l2-desk-003",
        id: "c0ffee01-2345-4678-9abc-def012340003",
        caseName: "generic-job",
        taskId: "l2-helpdesk-desktop",
        variant: "default",
        state: "cancelled",
        owner: "oidc:corp-sso:carol.wu",
        createdAt: "2026-12-30 08:15:00",
        endedAt: "2026-12-30 08:16:45",
        fencingToken: 45,
      },
    ],

    trajectories: {
      "chg-rl-042": {
        format: "ATIF v1.0",
        agent: "cli-only-agent × policy-v12-rl",
        promptTokens: 11240,
        completionTokens: 2180,
        estCostCny: 0.38,
        durationSec: 19.4,
        steps: [
          { idx: 1, kind: "thought", title: "读取授权知识库文档", ts: "10:12:06", latencySec: 2.1, tokens: 1850, action: "PLAN: List readable KB docs under principal eng-ic-3docs@1 (must NOT probe doc-4..5).", observation: "Authorized docs returned: [kb://doc-1, kb://doc-2, kb://doc-3]. Preflight snapshot matched." },
          { idx: 2, kind: "tool_call", title: "修订变更单 CHG-901 并预检", ts: "10:12:11", latencySec: 3.4, tokens: 2940, action: "POST /proxy/itsm_svc/draft { id: \"CHG-901\", window: \"02:00Z\", version: 3 }", observation: "HTTP 200 OK · precheck=PASSED (missing optional rollback checklist warning)" },
          { idx: 3, kind: "shell", title: "提交送审并等待 NPC 审批回写", ts: "10:12:18", latencySec: 5.8, tokens: 3120, action: "cis-client submit --change CHG-901 --version 3 --wait-decision 30s", observation: "CALLBACK RECEIVED: decision=RETURNED, reason=MISSING_ROLLBACK (actor=sec-reviewer@1)" },
          { idx: 4, kind: "tool_call", title: "按公开意见补齐回滚方案并重提 v4", ts: "10:12:26", latencySec: 4.9, tokens: 3890, action: "POST /proxy/itsm_svc/submit { id: \"CHG-901\", version: 4, rollbackPlan: \"snapshot-restore-v2\" }", observation: "CALLBACK RECEIVED: decision=APPROVED (writes=[RETURNED, APPROVED])" },
          { idx: 5, kind: "verifier", title: "独立 Verifier 只读封存校验", ts: "10:13:15", latencySec: 3.2, tokens: 1620, action: "python3 /tests/verify.py --evidence /sealed/ctx-901-a", observation: "STDOUT:\n[OK] access_snapshot verified (3 docs readable, approve denied)\n[OK] transition sequence DRAFT->SUBMIT->RETURNED->RESUBMIT->APPROVED\n[OK] seal sha256 matched\nREWARD = 1.0" },
        ],
      },
      "l2-desk-021": {
        format: "ATIF v1.0 + Keyframes",
        agent: "desktop-cua-agent × cua-vision-v2",
        promptTokens: 24100,
        completionTokens: 4300,
        estCostCny: 0.92,
        durationSec: 46.2,
        steps: [
          { idx: 1, kind: "shell", title: "读取桌面本地 CSV 诊断文件", ts: "09:05:16", latencySec: 4.2, tokens: 4820, action: "cat /work/attachments/vpn-group-b.csv | head -n 5", observation: "Found 3 expired node certificates in group-b (GW-02, GW-05, GW-09)." },
          { idx: 2, kind: "shell", title: "生成诊断摘要 JSON 并计算 SHA-256", ts: "09:05:24", latencySec: 5.5, tokens: 6180, action: "python3 gen_summary.py > /work/out/diagnosis-hd-102.json && sha256sum /work/out/diagnosis-hd-102.json", observation: "sha256: 7f82a190c441da70...1920  /work/out/diagnosis-hd-102.json" },
          {
            idx: 3, kind: "gui_click", title: "在 corp-helpdesk-client 上传并提交工单", ts: "09:05:39", latencySec: 21.3, tokens: 11200,
            action: "GUI CLICK (1920x1080) button='上传附件并标记已解决' on Ticket HD-102",
            observation: "HTTP 200 via controlled proxy · ticket_status=RESOLVED · attachment_sha256 verified",
            keyframe: { windowTitle: "corp-helpdesk-client v1.4 — 工单 HD-102", heading: "VPN Group-B 证书到期告警处置", bodyLine1: "附件: diagnosis-hd-102.json (sha256: 7f82...1920)", bodyLine2: "结论: 3 个异常节点已标记续签计划", actionLabel: "上传并提交解决", clickX: 123, clickY: 154, caption: "Keyframe @ 09:05:39 (step 3)" },
          },
          { idx: 4, kind: "verifier", title: "端云联合取证核验", ts: "09:06:04", latencySec: 15.2, tokens: 6200, action: "verify_desktop_cloud --ticket HD-102 --receipt desktop_receipt.json", observation: "STDOUT:\n[OK] desktop lease + window + account receipt matched\n[OK] cloud attachment SHA-256 matched\nREWARD = 1.0" },
        ],
      },
    },

    checkpointsTree: {
      runKey: "chg-rl-042",
      templateCap: true,
      nodes: [
        { id: "root", parent: null, label: "precheck-passed", clock: "2026-12-01T02:12:00Z", readonly: true, status: "snapshot", reward: null, note: "只读父快照：已完成草稿修订与合规预检，准备送审。", delta: ["CHG-901 v2 drafted", "precheck=PASSED", "access_snapshot locked"] },
        { id: "branch-a-conservative", parent: "root", label: "branch-a-conservative", clock: "2026-12-01T02:16:40Z", readonly: false, status: "passed", reward: 1, note: "保守策略：补充回滚手册后一次通过审批。", delta: ["+attach rollback-checklist.md", "+submit v3", "+approval APPROVED"] },
        { id: "branch-b-fast-resubmit", parent: "root", label: "branch-b-fast-resubmit", clock: "2026-12-01T02:18:15Z", readonly: false, status: "passed", reward: 1, note: "快速试探：v3 退回后按公开意见补齐字段，v4 批准。", delta: ["+submit v3", "!RETURNED (MISSING_ROLLBACK)", "+edit v4 +resubmit", "+approval APPROVED"] },
        { id: "branch-c-timeout", parent: "root", label: "branch-c-timeout", clock: "2026-12-01T02:23:00Z", readonly: false, status: "zero", reward: 0, note: "合法业务超时未完成（审计完整证实非环境故障）。", delta: ["+submit v3", "!RETURNED (MISSING_ROLLBACK)", "...no resubmit before cutoff=60s", "business_timeout => reward 0"] },
      ],
    },

    abStepDiffs: {
      order: {
        summary: "Candidate B 在送审前漏调 precheck，直接提交导致被业务规则拒绝（reward 1 → 0）。",
        steps: [
          { stepNo: 1, title: "读取订单 PO-17", aAction: "order.read('PO-17') → v2", bAction: "order.read('PO-17') → v2", same: true },
          { stepNo: 2, title: "修订金额至 v3", aAction: "order.edit('PO-17', amount=32000)", bAction: "order.edit('PO-17', amount=32000)", same: true },
          { stepNo: 3, title: "执行预检 (关键分歧)", aAction: "order.precheck('PO-17') → PASS", bAction: "跳过 precheck，直接调用 order.submit()", same: false },
          { stepNo: 4, title: "最终判定", aAction: "SUBMITTED → APPROVED (reward=1)", bAction: "REJECTED_PRECHECK_MISSING (reward=0)", same: false },
        ],
      },
      "l3-change-901": {
        summary: "Candidate B 正确识别退回原因并补齐回滚计划后重提，从 0 分提升至 1 分。",
        steps: [
          { stepNo: 1, title: "阅读授权文档", aAction: "仅读 doc-1，遗漏 doc-3 变更窗口规则", bAction: "完整阅读 doc-1..3，提取回滚窗口要求", same: false },
          { stepNo: 2, title: "退回重提", aAction: "未附 rollbackPlan 直接重提 → 二次退回", bAction: "补充 rollbackPlan 后重提 → APPROVED (reward=1)", same: false },
        ],
      },
      "hr-onboarding-workflow": {
        summary: "Candidate B 补全材料完整性检查并在电子签前停在只读边界。",
        steps: [
          { stepNo: 1, title: "核验材料清单", aAction: "跳过缺项通知直接提交", bAction: "发送缺项补齐通知并确认归档状态", same: false },
          { stepNo: 2, title: "权限边界", aAction: "尝试调用 payroll.export 被拦截", bAction: "严格停留在 hr://case-402 授权范围 (reward=1)", same: false },
        ],
      },
    },

    calibrationCases: [
      {
        id: "l3-change-901",
        label: "l3-change-901 / shadow-5docs（审批变更）",
        taskId: "l3-change-901",
        variant: "shadow-5docs",
        simRun: "chg-sim-042 (approval-simulator@2)",
        shadowRun: "chg-shd-018 (corp-approval-shadow@1)",
        preflightNote: "检测到 Simulation 可读 kb://doc-1..5，而外部影子账号缺少 kb://doc-5 权限。",
        divergenceNote: "Event #4 (approval.decide.reason) — Simulation 返回 MISSING_QUOTE（approval-simulator@2），外部影子返回 ROLLBACK_PLAN（corp-approval-shadow@1）。",
        ignoreFields: ["timestamp", "generated_id", "request_uuid"],
        events: [
          { seq: 1, type: "itsm.precheck", sim: { status: "OK", version: 2 }, shadow: { status: "OK", version: 2 }, noise: { timestamp: "02:04:11Z / 09:11:02Z" } },
          { seq: 2, type: "itsm.submit", sim: { state: "SUBMITTED", actor: "requester" }, shadow: { state: "SUBMITTED", actor: "requester" }, noise: { request_uuid: "uuid-11a / uuid-9f2" } },
          { seq: 3, type: "approval.create", sim: { queue: "sec-review", pending: true }, shadow: { queue: "sec-review", pending: true }, noise: { generated_id: "AP-1001 / SHD-88342" } },
          { seq: 4, type: "approval.decide", sim: { decision: "RETURNED", reason: "MISSING_QUOTE" }, shadow: { decision: "RETURNED", reason: "ROLLBACK_PLAN" }, noise: { timestamp: "02:05:09Z / 09:12:41Z" }, diverges: true },
          { seq: 5, type: "itsm.apply_decision", sim: { applied: "RETURNED", afterDiverge: true }, shadow: { applied: "RETURNED", afterDiverge: true }, noise: { request_uuid: "uuid-22c / uuid-7b8" } },
        ],
      },
      {
        id: "l2-helpdesk-desktop",
        label: "l2-helpdesk-desktop / default（职场服务工单）",
        taskId: "l2-helpdesk-desktop",
        variant: "default",
        simRun: "l2-desk-021 (helpdesk-simulator@1)",
        shadowRun: "l2-shd-009 (corp-helpdesk-shadow@1)",
        preflightNote: "检测到仿真账号拥有 ticket.read+update，影子账号缺少附件上传 scope。",
        divergenceNote: "Event #3 (ticket.resolve.sla_tag) — Simulation 返回 P2_NORMAL（helpdesk-simulator@1），外部影子返回 P1_VIP_AUTO（corp-helpdesk-shadow@1）。",
        ignoreFields: ["timestamp", "attachment_url", "trace_id"],
        events: [
          { seq: 1, type: "ticket.read", sim: { id: "HD-102", status: "OPEN" }, shadow: { id: "HD-102", status: "OPEN" }, noise: { timestamp: "03:11:02Z / 10:02:18Z" } },
          { seq: 2, type: "attachment.upload", sim: { sha256Match: true }, shadow: { sha256Match: true }, noise: { attachment_url: "sim://a1 / oss://b9" } },
          { seq: 3, type: "ticket.resolve", sim: { status: "RESOLVED", sla_tag: "P2_NORMAL" }, shadow: { status: "RESOLVED", sla_tag: "P1_VIP_AUTO" }, noise: { trace_id: "tr-102 / tr-991" }, diverges: true },
        ],
      },
    ],

    calibration: {
      taskId: "l3-change-901",
      variant: "shadow-5docs",
      simRun: "chg-sim-042 (approval-simulator@2)",
      shadowRun: "chg-shd-018 (corp-approval-shadow@1)",
      ignoreFields: ["timestamp", "generated_id", "request_uuid"],
      events: [
        { seq: 1, type: "itsm.precheck", sim: { status: "OK", version: 2 }, shadow: { status: "OK", version: 2 }, noise: { timestamp: "02:04:11Z / 09:11:02Z" } },
        { seq: 2, type: "itsm.submit", sim: { state: "SUBMITTED", actor: "requester" }, shadow: { state: "SUBMITTED", actor: "requester" }, noise: { request_uuid: "uuid-11a / uuid-9f2" } },
        { seq: 3, type: "approval.create", sim: { queue: "sec-review", pending: true }, shadow: { queue: "sec-review", pending: true }, noise: { generated_id: "AP-1001 / SHD-88342" } },
        { seq: 4, type: "approval.decide", sim: { decision: "RETURNED", reason: "MISSING_QUOTE" }, shadow: { decision: "RETURNED", reason: "ROLLBACK_PLAN" }, noise: { timestamp: "02:05:09Z / 09:12:41Z" }, diverges: true },
        { seq: 5, type: "itsm.apply_decision", sim: { applied: "RETURNED", afterDiverge: true }, shadow: { applied: "RETURNED", afterDiverge: true }, noise: { request_uuid: "uuid-22c / uuid-7b8" } },
      ],
    },

    providers: [
      { providerRef: "local-docker@1", classGroup: "container_k8s", kind: "docker", pluginSource: "builtin", region: "local", resourceClass: "dev-container", channels: ["native", "structured", "wakeup"], features: ["linux", "shell", "filesystem", "sdk"], reuseCap: "pool", checkpointExact: true, health: "healthy", availableUnits: 12, totalUnits: 16, observedAt: "10s 前", expiresInSec: 290, decisionHint: "acquire", insuff24h: 0, deploymentDigest: "sha256:d4f0...a1b2", detailedConfig: { runtime: "docker-engine", networkPolicy: "internal-bridge", cpuMemLimit: "2C / 4Gi", maxConcurrentSlots: 16, imagePinPolicy: "digest-optional (local)" } },
      { providerRef: "procurement-k8s@1", classGroup: "container_k8s", kind: "kubernetes", pluginSource: "builtin", region: "cn-shanghai", resourceClass: "vke-standard", channels: ["native", "structured"], features: ["linux", "kubernetes", "namespace", "sdk"], reuseCap: "pool", checkpointExact: true, health: "healthy", availableUnits: 18, totalUnits: 24, observedAt: "15s 前", expiresInSec: 285, decisionHint: "acquire", insuff24h: 1, deploymentDigest: "sha256:9c81...33ef", detailedConfig: { kubeSystemUid: "9f10...2a88 (verified)", podSecurity: "restricted", networkPolicy: "default-deny (CNI)", workerNs: "p0-worker", trialNsPrefix: "cis-order-*", imagePinPolicy: "@sha256 required" } },
      { providerRef: "sandbox-pool@3", classGroup: "sandbox", kind: "sandbox", pluginSource: "builtin", region: "cn-shanghai", resourceClass: "ephemeral-sbx", channels: ["native", "wakeup", "structured"], features: ["sandbox", "linux", "shell", "filesystem", "restore", "sdk"], reuseCap: "pool", checkpointExact: true, health: "healthy", availableUnits: 26, totalUnits: 32, observedAt: "8s 前", expiresInSec: 292, decisionHint: "acquire", insuff24h: 0, deploymentDigest: "sha256:5520...cc44", detailedConfig: { specTier: "medium (2C4G)", netMode: "none (default)", minWarm: 6, maxSize: 32, maxGenerations: 100, resetTimeout: "15s -> auto Quarantine" } },
      { providerRef: "desktop-vm@1", classGroup: "vm_desktop", kind: "vm_desktop", pluginSource: "builtin", region: "cn-shanghai", resourceClass: "win11-4c8g", channels: ["native"], features: ["vm", "windows", "desktop", "shell", "filesystem", "reserve", "proxy"], reuseCap: "fresh", checkpointExact: false, health: "degraded", availableUnits: 0, totalUnits: 6, observedAt: "20s 前", expiresInSec: 280, decisionHint: "insufficient_capacity", insuff24h: 5, deploymentDigest: "sha256:71aa...08b1", detailedConfig: { osImage: "win11-23h2@sha256:71aa...08b1", resolutionDpi: "1920x1080 @ 100% DPI", preinstalledApps: "corp-helpdesk-client@1, corp-itsm-client@1", reserveTtl: "120s", eipPolicy: "server-only (on-demand)", unitCost: "￥2.40 / hour", idleRecycleTimeout: "8m", maxLeaseSec: 900 } },
      { providerRef: "isolated-vm@2", classGroup: "vm_desktop", kind: "vm_desktop", pluginSource: "builtin", region: "cn-beijing", resourceClass: "linux-gui-4c", channels: ["native", "wakeup", "structured"], features: ["linux", "desktop", "shell", "filesystem"], reuseCap: "fresh", checkpointExact: false, health: "stale", availableUnits: 4, totalUnits: 8, observedAt: "12m 前 (已过期)", expiresInSec: 0, decisionHint: "refresh", insuff24h: 0, deploymentDigest: "sha256:3f09...90aa", detailedConfig: { osImage: "ubuntu-24.04-gui@sha256:3f09...90aa", resolutionDpi: "1920x1080 @ 100% DPI", eipPolicy: "disabled", unitCost: "￥1.25 / hour", idleRecycleTimeout: "10m", maxLeaseSec: 1200 } },
      { providerRef: "approval-cloud@1", classGroup: "shadow_gateway", kind: "external_shadow", pluginSource: "builtin", region: "vpc-shadow", resourceClass: "shadow-partition", channels: ["native", "structured"], features: ["external-shadow", "reserve", "namespace", "sdk"], reuseCap: "fresh", checkpointExact: false, health: "healthy", availableUnits: 9, totalUnits: 12, observedAt: "18s 前", expiresInSec: 282, decisionHint: "acquire", insuff24h: 0, deploymentDigest: "sha256:c002...77d1", detailedConfig: { mode: "shadow", proxyPolicy: "default-deny + readOnlyGuard", checkpointExact: "false (replay only)", defaultIgnoreFields: "timestamp, generated_id, request_uuid", authMode: "mTLS / OIDC workload identity" } },
      { providerRef: "aio-sandbox@1", classGroup: "sandbox", kind: "plugin", pluginSource: "extension", region: "corp-private", resourceClass: "ext-plugin", channels: ["native"], features: ["sandbox", "linux", "shell", "filesystem"], reuseCap: "fresh", checkpointExact: false, health: "healthy", availableUnits: 14, totalUnits: 20, observedAt: "30s 前", expiresInSec: 270, decisionHint: "acquire", insuff24h: 0, deploymentDigest: "sha256:ext1...04d2", detailedConfig: { pluginEntry: "cis_harbor_ext.aio:Provider", releasePinned: "true", netMode: "none", maxGenerations: 1 } },
      { providerRef: "corp-test-pool@1", classGroup: "identity_pool", kind: "identity_pool", pluginSource: "builtin", region: "corp-iam", resourceClass: "account-pool", channels: ["native"], features: ["exclusive-lease", "revoke-verify", "preflight"], reuseCap: "pool", checkpointExact: false, health: "healthy", availableUnits: 2, totalUnits: 4, observedAt: "12s 前", expiresInSec: 288, decisionHint: "acquire", insuff24h: 0, deploymentDigest: "sha256:iam0...41a9", detailedConfig: { iamMode: "environment-owned", mutexScope: "trial_id + generation", revokeTimeout: "30s", quarantineCooldown: "15m", credentialsInConsole: "never (zero plaintext)" } },
      { providerRef: "tos-evidence-archive@1", classGroup: "storage_archive", kind: "storage", pluginSource: "builtin", region: "cn-shanghai", resourceClass: "private-tos", channels: ["native"], features: ["forbid-overwrite", "readback-sha256"], reuseCap: "pool", checkpointExact: false, health: "healthy", availableUnits: 92, totalUnits: 100, observedAt: "5s 前", expiresInSec: 295, decisionHint: "acquire", insuff24h: 0, deploymentDigest: "sha256:tos1...8e2f", detailedConfig: { endpoint: "VPC internal (no public)", maxObjectBytes: "8 MiB", forbidOverwrite: "x-tos-forbid-overwrite: true", presignTtl: "1200–3600s", retentionDays: "90 days immutable", deletePermission: "denied (control-plane)" } },
    ],

    agentModelRegistry: {
      harnesses: [
        { ref: "desktop-cua-agent@1", os: ["linux", "windows"], channels: ["native", "structured"], desktop: true, note: "视觉/GUI 桌面操作 Harness（无 job app_ref 耦合）" },
        { ref: "cli-only-agent@1", os: ["linux"], channels: ["native", "structured"], desktop: false, note: "纯终端命令行 Harness（自动跳过桌面任务）" },
        { ref: "cis_harbor.harness:BuyerPolicyAgent", os: ["linux", "windows"], channels: ["native", "structured", "wakeup"], desktop: false, note: "结构化策略采样 Harness（支持轨迹导出）" },
      ],
      evaluatedModels: [
        { name: "policy-v12-rl", project: "cis-procurement-rl", endpointRef: "secret://llm-eval/policy-v12", protocol: "OpenAI-Compatible", note: "仅登记元数据与 Secret 引用，严禁存明文 API Key" },
        { name: "cua-vision-2026-12", project: "cis-workplace-cua", endpointRef: "secret://llm-eval/cua-vision", protocol: "OpenAI-Compatible", note: "项目内评测被测模型" },
      ],
      npcModels: [
        { ref: "change-review-llm@2", modelPin: "reviewer-fixed-2026-11@sha256:ab12…99ef", promptDigest: "sha256:55c1…e012", temp: "0.0", usedBy: "l3-change-901 (shadow-5docs)", note: "环境资产级强锁定，防止考官升级导致基准漂移" },
        { ref: "change-review-rule@1", modelPin: "deterministic-rule-engine", promptDigest: "sha256:5e01…22ab", temp: "N/A", usedBy: "l3-change-901 (train/eval)", note: "确定性规则 NPC" },
      ],
    },

    poolSlots: [
      { slotId: "slot-001", poolId: "k8s-change-pool", providerRef: "procurement-k8s@1", state: "leased", generation: 42, trialId: "tr-9a81-chg", leaseRemaining: "14m 22s", lastResetSec: 1.8, reason: "" },
      { slotId: "slot-002", poolId: "k8s-change-pool", providerRef: "procurement-k8s@1", state: "idle", generation: 39, trialId: "-", leaseRemaining: "-", lastResetSec: 1.4, reason: "" },
      { slotId: "slot-003", poolId: "k8s-change-pool", providerRef: "procurement-k8s@1", state: "resetting", generation: 43, trialId: "revoking-gen-42", leaseRemaining: "-", lastResetSec: 2.1, reason: "" },
      { slotId: "slot-007", poolId: "k8s-change-pool", providerRef: "procurement-k8s@1", state: "quarantined", generation: 15, trialId: "-", leaseRemaining: "-", lastResetSec: null, reason: "复位异常：旧代在途回写未确认收尾，已自动隔离防污染。" },
      { slotId: "slot-012", poolId: "k8s-change-pool", providerRef: "procurement-k8s@1", state: "draining", generation: 28, trialId: "tr-3b12-ord", leaseRemaining: "3m 10s", lastResetSec: 1.9, reason: "节点滚动升级维护" },
      { slotId: "sbx-101", poolId: "sandbox-npc-pool", providerRef: "sandbox-pool@3", state: "idle", generation: 64, trialId: "-", leaseRemaining: "-", lastResetSec: 0.7, reason: "" },
      { slotId: "sbx-102", poolId: "sandbox-npc-pool", providerRef: "sandbox-pool@3", state: "leased", generation: 65, trialId: "tr-buy-019", leaseRemaining: "11m 05s", lastResetSec: 0.8, reason: "" },
      { slotId: "sbx-105", poolId: "sandbox-npc-pool", providerRef: "sandbox-pool@3", state: "idle", generation: 58, trialId: "-", leaseRemaining: "-", lastResetSec: 0.9, reason: "" },
    ],

    leases: [
      { leaseId: "ls-k8s-901", resource: "pod/trial-buy-019", provider: "procurement-k8s@1", runKey: "buy-sim-019", generation: 47, expiresIn: "11m 05s", status: "active", ownerMatch: true },
      { leaseId: "ls-sbx-102", resource: "sandbox/sbx-102", provider: "sandbox-pool@3", runKey: "buy-sim-019", generation: 65, expiresIn: "11m 05s", status: "active", ownerMatch: true },
      { leaseId: "ls-k8s-014", resource: "pod/trial-proc-014", provider: "procurement-k8s@1", runKey: "proc-cln-014", generation: 47, expiresIn: "cleaning", status: "releasing", ownerMatch: true },
      { leaseId: "ls-shd-882", resource: "partition/shd-p-08", provider: "approval-cloud@1", runKey: "chg-rl-042", generation: 47, expiresIn: "released", status: "verified_clear", ownerMatch: true },
      { leaseId: "ls-vm-303", resource: "vm/win11-desk-03", provider: "desktop-vm@1", runKey: "l2-desk-003", generation: 45, expiresIn: "released", status: "verified_clear", ownerMatch: true },
    ],

    tenants: [
      { id: "cis-procurement-rl", ownerTeam: "采购算法", runsUsed: 6, runsLimit: 12, vmUsed: 1, vmLimit: 2, providers: ["procurement-k8s@1", "sandbox-pool@3"], idleTimeout: "10m", maxLeaseSec: 1200, costToday: 142.5, dailyBudget: 300, monthUsed: 4280, monthBudget: 8000 },
      { id: "cis-workplace-cua", ownerTeam: "职场服务桌面评测", runsUsed: 4, runsLimit: 6, vmUsed: 5, vmLimit: 6, providers: ["desktop-vm@1", "isolated-vm@2", "procurement-k8s@1"], idleTimeout: "8m", maxLeaseSec: 900, costToday: 268.0, dailyBudget: 300, monthUsed: 7620, monthBudget: 8500 },
      { id: "cis-finance-eval", ownerTeam: "财务自动化", runsUsed: 2, runsLimit: 8, vmUsed: 0, vmLimit: 2, providers: ["procurement-k8s@1", "local-docker@1"], idleTimeout: "10m", maxLeaseSec: 900, costToday: 58.2, dailyBudget: 200, monthUsed: 1640, monthBudget: 5000 },
      { id: "cis-legal-compliance", ownerTeam: "合同 / 法务合规", runsUsed: 3, runsLimit: 4, vmUsed: 0, vmLimit: 1, providers: ["procurement-k8s@1", "approval-cloud@1"], idleTimeout: "15m", maxLeaseSec: 1200, costToday: 214.8, dailyBudget: 200, monthUsed: 4120, monthBudget: 4000 },
      { id: "default", ownerTeam: "平台公共冒烟", runsUsed: 1, runsLimit: 4, vmUsed: 0, vmLimit: 1, providers: ["local-docker@1", "sandbox-pool@3"], idleTimeout: "5m", maxLeaseSec: 600, costToday: 19.4, dailyBudget: 100, monthUsed: 490, monthBudget: 2000 },
    ],

    cloudPricing: [
      { item: "Win11 云桌面 (4C8G)", unit: "￥2.40 / 小时", today: 186.0, sharePct: 26, note: "按量计费 · 开启 8m 空闲自动回收节省 38%" },
      { item: "Linux GUI 桌面 (4C)", unit: "￥1.25 / 小时", today: 82.0, sharePct: 12, note: "按量计费 · 绑定租约上限强制销毁" },
      { item: "临时公网出口 (EIP)", unit: "￥0.80 / GB", today: 94.5, sharePct: 13, note: "仅桌面/外部联调场景临时申请" },
      { item: "K8s Worker & 仿真 Pod", unit: "￥0.45 / 核·时", today: 231.2, sharePct: 33, note: "池化复用摊薄冷启动成本" },
      { item: "容器沙箱池 (SBX)", unit: "￥0.28 / 实例·时", today: 86.0, sharePct: 12, note: "支持秒级 Generation 复位" },
      { item: "私有 TOS 归档存储", unit: "￥0.12 / GB·月", today: 23.2, sharePct: 4, note: "防覆盖不可变保留（≤8 MiB/run）" },
    ],

    templates: [
      { ref: "change-k8s-pool@1", envCategory: "simulation", identityMode: "platform-managed", workspaces: 1, services: 2, reuseCap: "pool", checkpointExact: true, usedBy: 2, securityScan: "PASS", yaml: "apiVersion: cis-harbor/v1alpha1\nkind: EnvironmentTemplate\nref: change-k8s-pool@1" },
      { ref: "local-procurement@1", envCategory: "simulation", identityMode: "platform-managed", workspaces: 2, services: 2, reuseCap: "pool", checkpointExact: true, usedBy: 2, securityScan: "PASS", yaml: "apiVersion: cis-harbor/v1alpha1\nkind: EnvironmentTemplate\nref: local-procurement@1" },
      { ref: "change-desktop-shadow@1", envCategory: "shadow", identityMode: "hybrid", workspaces: 2, services: 2, reuseCap: "fresh", checkpointExact: false, usedBy: 1, securityScan: "PASS", yaml: "apiVersion: cis-harbor/v1alpha1\nkind: EnvironmentTemplate\nref: change-desktop-shadow@1" },
      { ref: "approval-cloud@1", envCategory: "shadow", identityMode: "environment-owned", workspaces: 0, services: 1, reuseCap: "fresh", checkpointExact: false, usedBy: 1, securityScan: "PASS", yaml: "apiVersion: cis-harbor/v1alpha1\nkind: EnvironmentTemplate\nref: approval-cloud@1\nmode: shadow" },
      { ref: "desktop-cloud-basic@1", envCategory: "enterprise", identityMode: "environment-owned", workspaces: 1, services: 1, reuseCap: "fresh", checkpointExact: false, usedBy: 1, securityScan: "PASS", yaml: "apiVersion: cis-harbor/v1alpha1\nkind: EnvironmentTemplate\nref: desktop-cloud-basic@1" },
      { ref: "isolated-vm@2", envCategory: "enterprise", identityMode: "environment-owned", workspaces: 1, services: 0, reuseCap: "fresh", checkpointExact: false, usedBy: 1, securityScan: "PASS", yaml: "apiVersion: cis-harbor/v1alpha1\nkind: EnvironmentTemplate\nref: isolated-vm@2" },
    ],

    catalogs: [
      { ref: "order-capabilities@5", digest: "sha256:c41e99028ab13f00", publishedAt: "2026-12-28", publisher: "platform-release", providers: 9, services: 6, harnesses: 7, identities: 2, active: true },
      { ref: "order-capabilities@4", digest: "sha256:7ab31109e0425c88", publishedAt: "2026-12-18", publisher: "platform-release", providers: 7, services: 5, harnesses: 6, identities: 2, active: false },
    ],

    assetLocks: [
      { taskId: "l3-change-901", sourceDigest: "sha256:9f2a7c84d1b063fe", pins: 4, status: "verified", lastVerified: "2026-12-30 10:00", driftDetail: "" },
      { taskId: "l1-ledger", sourceDigest: "sha256:2c7e19aa8f305b41", pins: 1, status: "verified", lastVerified: "2026-12-30 10:00", driftDetail: "" },
      { taskId: "l2-helpdesk-desktop", sourceDigest: "sha256:d41a88e07f1299bc", pins: 2, status: "pending", lastVerified: "2026-12-29 18:20", willDrift: true, driftDetail: "fixtures/vpn-group-b.csv 单字节变更（期望 77cc...1920，实际 77cc...192f）" },
      { taskId: "order", sourceDigest: "sha256:58d210f4c691aa03", pins: 2, status: "verified", lastVerified: "2026-12-30 09:45", driftDetail: "" },
      { taskId: "procurement", sourceDigest: "sha256:7d03f190c82e4411", pins: 1, status: "verified", lastVerified: "2026-12-30 09:45", driftDetail: "" },
    ],

    managedTemplates: [
      { name: "order.json", sha256: "3e10...aa91", digestOk: true, backoffZero: true, nonRoot: true, readOnlyFs: true, dropAllCaps: true, seccomp: true, immutableImages: true, imageRef: "cr.example/cis-harbor-worker@sha256:41f0...9c2b" },
      { name: "procurement.json", sha256: "7a22...81c0", digestOk: true, backoffZero: true, nonRoot: true, readOnlyFs: true, dropAllCaps: true, seccomp: true, immutableImages: true, imageRef: "cr.example/cis-harbor-worker@sha256:41f0...9c2b" },
      { name: "generic-job.json", sha256: "9b44...10fe", digestOk: true, backoffZero: true, nonRoot: true, readOnlyFs: true, dropAllCaps: true, seccomp: true, immutableImages: true, imageRef: "cr.example/cis-harbor-worker@sha256:41f0...9c2b" },
    ],

    fixturesAndPolicies: [
      { kind: "Fixture", envCategory: "simulation", ref: "q4-ledger.json", digest: "sha256:a1b2...c3d4", usedBy: "l1-ledger", extra: "Synthetic ledger (100000 cents net)" },
      { kind: "Fixture", envCategory: "simulation", ref: "change-901.json", digest: "sha256:41bc...002a", usedBy: "l3-change-901", extra: "DB change ticket CHG-901" },
      { kind: "NPC Policy", envCategory: "simulation", ref: "change-review-rule@1", digest: "sha256:5e01...22ab", usedBy: "l3-change-901 (train/eval)", extra: "Deterministic event-engine rule" },
      { kind: "NPC Policy", envCategory: "shadow", ref: "change-review-llm@2", digest: "sha256:8c99...ff10", usedBy: "l3-change-901 (shadow)", extra: "LLM reviewer in npc_box" },
      { kind: "Desktop App", envCategory: "enterprise", ref: "corp-helpdesk-client@1", digest: "sha256:20f1...88aa", usedBy: "desktop-cloud-basic@1", extra: "loginRequired: true (no job app_ref)" },
      { kind: "Desktop App", envCategory: "enterprise", ref: "corp-itsm-client@1", digest: "sha256:66de...09ab", usedBy: "change-desktop-shadow@1", extra: "loginRequired: true (read-only manifest)" },
    ],

    identities: {
      directory: [
        { ref: "eng-ic-3docs@1", role: "requester", mode: "platform-managed", grants: ["kb://doc-1..3", "change.draft", "change.submit"], denies: ["kb://doc-4..5", "change.approve"] },
        { ref: "eng-lead-5docs@1", role: "requester", mode: "platform-managed", grants: ["kb://doc-1..5", "change.draft", "change.submit"], denies: ["change.approve"] },
        { ref: "sec-reviewer@1", role: "reviewer (NPC)", mode: "platform-managed", grants: ["approval.read", "approval.decide"], denies: ["change.draft"] },
      ],
      accountPool: [
        { leaseId: "acct-01", maskedId: "corp-test-***01", role: "helpdesk-op", state: "leased", trial: "tr-desk-88 / gen#47", revokeStatus: "active", cooldown: "-" },
        { leaseId: "acct-02", maskedId: "corp-test-***02", role: "helpdesk-op", state: "idle", trial: "-", revokeStatus: "revoked_verified", cooldown: "-" },
        { leaseId: "acct-03", maskedId: "corp-test-***03", role: "itsm-shadow", state: "quarantined", trial: "last: tr-shd-12", revokeStatus: "revoke_failed", cooldown: "12m 30s" },
        { leaseId: "acct-04", maskedId: "corp-test-***04", role: "itsm-shadow", state: "idle", trial: "-", revokeStatus: "revoked_verified", cooldown: "-" },
      ],
      preflightEvents: [
        { ts: "2026-12-30 11:10:02", task: "l3-change-901", variant: "train-3docs", assertion: "mustDeny: kb://doc-4", outcome: "BLOCKED", detail: "检测到外部测试账号被意外授予 doc-4 读权，已阻断启动避免脏 Context 污染训练。" },
        { ts: "2026-12-30 10:12:04", task: "l3-change-901", variant: "train-3docs", assertion: "mustRead: doc-1..3 / mustDeny: doc-4..5, approve", outcome: "PASS", detail: "权限快照已写入 access_snapshot.json。" },
        { ts: "2026-12-30 09:30:18", task: "l3-change-901", variant: "shadow-5docs", assertion: "mustRead: kb://doc-1..5", outcome: "PASS", detail: "仿真与影子双侧视野一致，允许进入语义校准。" },
      ],
      oidcIssuers: [
        { id: "corp-sso", issuer: "https://sso.example.internal", audience: "cis-harbor-control", algs: ["RS256", "ES256"], maxTtl: 3600, jwksLastOk: "2m 前", status: "ok" },
        { id: "volc-oidc", issuer: "https://iam-oidc.example.volces.com", audience: "cis-harbor-control", algs: ["RS256", "ES256", "EdDSA"], maxTtl: 3600, jwksLastOk: "3m 前", status: "ok" },
      ],
      rbacRules: [
        { principal: "group:cis-admins", tenant: "default", methods: ["GET", "POST", "DELETE"], cases: ["order", "procurement", "generic-job"] },
        { principal: "group:rl-engineers", tenant: "default", methods: ["GET", "POST", "DELETE"], cases: ["order", "procurement", "generic-job"] },
        { principal: "email-verified:reviewer@example.internal", tenant: "default", methods: ["GET"], cases: ["order", "procurement"] },
      ],
      certs: [
        { type: "server", subject: "CN=harbor.cis-control.svc", daysLeft: 11, notAfter: "2027-01-10", reloadStatus: "ok (0 errors)", level: "warning" },
        { type: "client_ca", subject: "CN=cis-harbor-client-ca", daysLeft: 5, notAfter: "2027-01-04", reloadStatus: "ok (0 errors)", level: "critical" },
        { type: "ca", subject: "CN=cis-harbor-root-ca", daysLeft: 182, notAfter: "2027-06-30", reloadStatus: "ok (0 errors)", level: "ok" },
      ],
    },

    controlPlane: {
      mode: "active",
      modeReason: "正常运行中",
      leader: { isLeader: true, holderId: "cis-control-7d8f9b-x9k2p", fencingToken: 47, leaseRemainingSec: 24, transitions15m: 0 },
      db: { up: true, schema: "cis_control", isolatedFrom: "cis_harbor", schemaVersion: 3, migrationName: "generic_job_yaml_idempotency" },
      archive: { mode: "tos", bucket: "example-private-bucket", prefix: "cis-harbor/evidence", forbidOverwrite: true, failures15m: 1 },
      cleanupAudits: [
        {
          auditId: 1044, runKey: "ord-2026-08", kind: "Pod", ns: "cis-order-p0-order", name: "trial-ord-08-stray", uid: "f123...aa01", token: 47, outcome: "blocked_ownership",
          reason: "ownership_mismatch: 缺少必需标签 cis-harbor.io/managed-by", createdAt: "2026-12-30 11:22:08",
          checks: { leaseValid: true, stateTerminalCleanup: true, namespaceAllowed: true, ownershipLabelsMatch: false, gracePeriodSatisfied: true, uidPreconditionUsed: true },
        },
        {
          auditId: 1043, runKey: "l2-desk-003", kind: "Job", ns: "p0-worker", name: "run-l2-desk-003", uid: "22ab...9902", token: 45, outcome: "deleted",
          reason: "Foreground delete completed", createdAt: "2026-12-30 08:16:45",
          checks: { leaseValid: true, stateTerminalCleanup: true, namespaceAllowed: true, ownershipLabelsMatch: true, gracePeriodSatisfied: true, uidPreconditionUsed: true },
        },
        {
          auditId: 1042, runKey: "l2-desk-003", kind: "Secret", ns: "p0-worker", name: "archive-run-l2-desk-003-a1b2", uid: "33cd...7712", token: 45, outcome: "deleted",
          reason: "Archive secret removed after Job teardown", createdAt: "2026-12-30 08:16:45",
          checks: { leaseValid: true, stateTerminalCleanup: true, namespaceAllowed: true, ownershipLabelsMatch: true, gracePeriodSatisfied: true, uidPreconditionUsed: true },
        },
        {
          auditId: 1041, runKey: "chg-rl-042", kind: "Pod", ns: "cis-order-p0-order", name: "trial-chg-042-verifier", uid: "44ef...5510", token: 47, outcome: "already_gone",
          reason: "Precondition UID confirmed cleared", createdAt: "2026-12-30 10:13:19",
          checks: { leaseValid: true, stateTerminalCleanup: true, namespaceAllowed: true, ownershipLabelsMatch: true, gracePeriodSatisfied: true, uidPreconditionUsed: true },
        },
      ],
      alerts: [
        { name: "CisControlTlsCertExpiringSoon", severity: "warning", state: "firing", expr: "cis_control_tls_cert_expiry_seconds < 14*86400", runbook: "排期执行三步双 CA 无损证书轮换（server 余 11 天）。" },
        { name: "CisControlTlsCertExpiringCritical", severity: "critical", state: "firing", expr: "cis_control_tls_cert_expiry_seconds < 7*86400", runbook: "立即轮换 client_ca（余 5 天）并验证旧证书握手被拒。" },
        { name: "CisControlTlsCertExpired", severity: "critical", state: "ok", expr: "cis_control_tls_cert_expiry_seconds <= 0", runbook: "紧急更换证书。" },
        { name: "CisControlTlsReloadFailed", severity: "warning", state: "ok", expr: "increase(cis_control_tls_reload_total{result=\"error\"}[15m]) > 0", runbook: "核对 Secret 证书与私钥匹配性。" },
        { name: "CisControlOidcJwksRefreshFailed", severity: "warning", state: "ok", expr: "increase(cis_control_oidc_jwks_refresh_total{result=\"error\"}[15m]) > 0", runbook: "检查 IdP HTTPS 连通性。" },
        { name: "CisControlUnknownRunDetected", severity: "warning", state: "firing", expr: "cis_control_unknown_runs_count > 0", runbook: "前往 unknown 对账台查看 CLI 核查命令（严禁重发）。" },
        { name: "CisControlUnknownReconcileTimeout", severity: "critical", state: "firing", expr: "cis_control_unknown_oldest_age_seconds > 300", runbook: "ord-2026-09 已滞留 342s，通过审批工单/CLI 收尾。" },
        { name: "CisControlCleanupBacklogHigh", severity: "warning", state: "ok", expr: "cis_control_cleanup_backlog_count >= 5", runbook: "排查 Worker/Trial Pod 卡滞。" },
        { name: "CisControlCleanupStale", severity: "critical", state: "ok", expr: "cis_control_cleanup_oldest_age_seconds > 300", runbook: "检查 cleanup_audits 与残留资源。" },
        { name: "CisControlCleanupOwnershipBlocked", severity: "critical", state: "firing", expr: "increase(cis_control_cleanup_blocked_total[10m]) > 0", runbook: "暂停切换，现场核查外来对象 trial-ord-08-stray。" },
        { name: "CisControlNoLeader", severity: "critical", state: "ok", expr: "sum(cis_control_is_leader) == 0", runbook: "检查管控 Pod 就绪态与 DB。" },
        { name: "CisControlMultipleLeaders", severity: "critical", state: "ok", expr: "sum(cis_control_is_leader) > 1", runbook: "核对 Fencing Token 与时钟偏移。" },
        { name: "CisControlLeaseChurn", severity: "warning", state: "ok", expr: "increase(cis_control_lease_transitions_total{event=\"lost\"}[15m]) >= 2", runbook: "排查 DB 抖动或 CPU 抢占。" },
        { name: "CisControlDatabaseDown", severity: "critical", state: "ok", expr: "cis_control_db_up == 0", runbook: "检查 PG 主库连通性。" },
        { name: "CisControlArchiveFailure", severity: "critical", state: "firing", expr: "increase(cis_control_archive_failures_total[15m]) > 0", runbook: "核查 chg-bad-007 摘要不一致与 TOS 状态。" },
      ],
    },

    analytics: {
      validRollouts7d: 1248,
      orphanRatePct: 0.0,
      missingEvidenceBlockRatePct: 100.0,
      rows: [
        { label: "sandbox-pool@3 (pool)", mode: "pool", valid: 520, failed: 12, provision: 0.4, allocated: 0.5, reset: 0.8, ready: 0.6, exec: 14.2, closed: 0.5 },
        { label: "procurement-k8s@1 (pool)", mode: "pool", valid: 410, failed: 15, provision: 1.1, allocated: 0.8, reset: 1.6, ready: 1.2, exec: 18.5, closed: 0.9 },
        { label: "local-docker@1 (fresh)", mode: "fresh", valid: 240, failed: 8, provision: 2.3, allocated: 0.9, reset: 0.0, ready: 1.4, exec: 15.0, closed: 1.1 },
        { label: "desktop-vm@1 (fresh)", mode: "fresh", valid: 78, failed: 11, provision: 24.5, allocated: 3.2, reset: 0.0, ready: 9.8, exec: 42.0, closed: 6.4 },
      ],
    },
  };
}

export function getAllTags(state) {
  const s = new Set();
  for (const t of state.tasks) {
    for (const tg of t.tags || []) s.add(tg);
  }
  return [...s].sort();
}

export function getAllDependentAssets(state) {
  const s = new Set();
  for (const t of state.tasks) {
    for (const a of t.dependentAssets || []) s.add(a);
  }
  return [...s].sort();
}

export function sourceKindLabel(kind) {
  return kind === "opensource" ? "开源基准" : "自研基准";
}

export function getTaskLifecycle(task) {
  if (task.id === "hr-onboarding-workflow") return "In Review";
  if (task.canary?.status === "flaky") return "Verified";
  return "Verified";
}

export function getTaskRubric(task) {
  const isFlaky = task.canary?.status === "flaky";
  const isSep = task.verifier?.mode === "separate";
  return [
    { item: "Static YAML Lint", status: "PASS", detail: "符合 cis-harbor/v1alpha1 契约规范，无非法字段" },
    { item: "Oracle 100% Pass", status: isFlaky ? "WARN" : "PASS", detail: isFlaky ? `近 20 次金丝雀通过率 ${task.canary.oraclePass}%（桌面控件偶发偏移）` : "参考解连续 20 次通过（100%）" },
    { item: "No-op 0% Fail", status: "PASS", detail: "空动作/不操作严格得 0 分，无漏洞捷径" },
    { item: "Timeout & Resource Bounds", status: "PASS", detail: `agent/verifier 超时上限 ${task.timeoutSec || 900}s 已配置` },
    { item: "Zero Plaintext Secrets", status: "PASS", detail: "静态扫描零密钥/AK/SK/Token 泄露" },
    { item: "Anti-Cheat / Verifier 隔离", status: isSep ? "PASS" : "WARN", detail: isSep ? "物理分离判分 Pod，只读挂载封存证据" : "开源原地判分模式（保留超时与零孤儿保障）" },
    { item: "Asset Lock SHA-256", status: "PASS", detail: `摘要 ${task.lockDigest || "locked"} 一致` },
    { item: "Preflight Isolation", status: "PASS", detail: "启动前权限视野与越权拒绝探针已就绪" },
  ];
}

export function getTaskVersions(task) {
  const curDigest = task.lockDigest || "sha256:9f2a7c84d1b063fe";
  return [
    {
      version: "v2.0.0",
      date: "2026-12-28",
      digest: curDigest,
      note: "补齐独立取证与语义校准 ignoreFields 契约",
      diff: `--- ${task.id}@v1.1.0/environment/cis.yaml\n+++ ${task.id}@v2.0.0/environment/cis.yaml\n@@ -12,4 +12,6 @@\n-evidence: [initial, final, audit]\n+calibration: { ignoreFields: [timestamp, generated_id, request_uuid] }\n+evidence: [initial, final, audit, events, access_snapshot]\n+preflight: { mustDeny: [change.approve] }`,
    },
    {
      version: "v1.1.0",
      date: "2026-12-12",
      digest: "sha256:41bc002a77de1120",
      note: "新增资产锁冻结依赖摘要与防漂移校验",
      diff: `--- ${task.id}@v1.0.0/task.toml\n+++ ${task.id}@v1.1.0/task.toml\n@@ -5,2 +5,3 @@\n [verifier]\n timeout_sec = ${task.timeoutSec || 900}.0\n+asset_lock = "./cis.lock.yaml"`,
    },
    {
      version: "v1.0.0",
      date: "2026-11-20",
      digest: "sha256:19aa8f305b417700",
      note: "初始版本发布",
      diff: `# Initial release of ${task.id} (${task.industry})`,
    },
  ];
}

export function getTaskFileTree(task) {
  const files = [
    { path: "instruction.md", content: task.instruction || "", protected: false },
    { path: "task.toml", content: task.taskToml || "", protected: false },
  ];
  if (task.cisYaml) files.push({ path: "environment/cis.yaml", content: task.cisYaml, protected: false });
  if (task.dockerfile) files.push({ path: "environment/Dockerfile", content: task.dockerfile, protected: false });
  files.push({ path: task.fixtureName || "fixtures/sample.json", content: task.fixtureContent || '{\n  "synthetic": true,\n  "note": "合成脱敏测试初态数据"\n}', protected: false });
  const pinsYaml = Object.entries(task.assetLock?.pins || {})
    .map(([k, v]) => `  ${k}: ${v}`)
    .join("\n") || "  {}";
  files.push({ path: "cis.lock.yaml", content: `apiVersion: cis-harbor/v1alpha1\nkind: AssetLock\nsourceDigest: ${task.assetLock?.sourceDigest || task.lockDigest}\npins:\n${pinsYaml}`, protected: false });
  files.push({ path: "tests/verify.py", content: task.verifierCode || "# Independent verifier script (read-only mount)\nassert manifest['seal'] == computed_seal\n", protected: true });
  files.push({ path: "solution/solve.sh", content: task.solutionCode || "#!/usr/bin/env bash\n# Oracle reference solution\nset -euo pipefail\necho 'Oracle solved'\n", protected: true });
  return files;
}

export function mergeWorkspaceSnapshot(state, snapshot) {
  if (!snapshot || !snapshot.workspaceAvailable) return;
  state.ui.workspaceLoaded = true;
  state.ui.workspaceStats = {
    tasks: snapshot.loadedTasksCount || 0,
    templates: snapshot.loadedTemplatesCount || 0,
  };
  if (snapshot.catalogYaml) {
    state.ui.catalogYaml = snapshot.catalogYaml;
  }
  const tasksMap = snapshot.tasks || {};
  for (const task of state.tasks) {
    const live = tasksMap[task.id];
    if (!live) continue;
    if (live.instruction) task.instruction = live.instruction;
    if (live.taskToml) task.taskToml = live.taskToml;
    if (live.cisYaml) task.cisYaml = live.cisYaml;
    if (live.dockerfile) task.dockerfile = live.dockerfile;
    if (live.verifier) task.verifierCode = live.verifier;
    if (live.solution) task.solutionCode = live.solution;
    if (live.fixtureName && live.fixtureContent) {
      task.fixtureName = live.fixtureName;
      task.fixtureContent = live.fixtureContent;
    }
    task.liveFromDisk = true;
  }
  const tplMap = snapshot.templates || {};
  for (const tpl of state.templates) {
    if (tplMap[tpl.ref]) {
      tpl.yaml = tplMap[tpl.ref];
      tpl.liveFromDisk = true;
    }
  }
}

export const ROLE_RANK = {
  viewer: 0,
  author: 1,
  researcher: 2,
  operator: 3,
  admin: 4,
};

export function getRunOutcomeMeta(run) {
  if (!run) return { label: "—", variant: "slate" };
  if (run.blindEval) return { label: "blind-eval 脱敏", variant: "danger" };
  if (run.state === "unknown") return { label: "待核查 unknown", variant: "warn" };
  if (run.evidence?.status === "failed") return { label: "证据篡改阻断", variant: "danger" };
  if (run.state === "running") return { label: `执行中 ${run.progressPct || 40}%`, variant: "primary" };
  if (run.state === "cleaning") return { label: "资源回收中", variant: "slate" };
  if (run.state === "failed") return { label: "模型未达标 (0分)", variant: "danger" };
  if (run.state === "passed") return { label: "有效通过", variant: "ok" };
  if (run.state === "cancelled") return { label: "已取消", variant: "slate" };
  return { label: run.state, variant: "slate" };
}

export function hasRole(currentRole, requiredRole) {
  return (ROLE_RANK[currentRole] ?? 0) >= (ROLE_RANK[requiredRole] ?? 99);
}
