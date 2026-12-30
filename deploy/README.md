# CIS Harbor Console 部署指南（VKE / TCE / 标准 Kubernetes）

本目录提供云中立、最小权限加固的容器镜像（`../Dockerfile`）与 Helm Chart（`helm/cis-harbor-console/`），对齐上游安全基线：

- **非 root 只读文件系统**：`UID/GID 65532`、`readOnlyRootFilesystem: true`、`drop: ["ALL"]`、`automountServiceAccountToken: false`、`seccompProfile: RuntimeDefault`
- **默认拒绝网络策略**：`NetworkPolicy` 仅放行批准的私网 CIDR 入站（`4173`）与 DNS 出站，按需放通 P1 Control Plane `8443`
- **标准探针与优雅下线**：`/healthz`（`startupProbe` / `livenessProbe`）、`/readyz`（`readinessProbe`）及 `SIGTERM` 优雅关闭

## 1. 构建并推送镜像（`linux/amd64`）

```sh
# 推送至火山云 CR（示例）
IMAGE_REPO="cr.example.volces.com/cis-harbor/cis-harbor-console"
IMAGE_TAG="$(git rev-parse --short HEAD)"

docker build --platform linux/amd64 -t "${IMAGE_REPO}:${IMAGE_TAG}" ..
docker push "${IMAGE_REPO}:${IMAGE_TAG}"

# 获取不可变摘要（推荐生产环境使用 digest 锁定）
IMAGE_DIGEST="$(docker inspect --format='{{index .RepoDigests 0}}' "${IMAGE_REPO}:${IMAGE_TAG}" | cut -d'@' -f2)"
echo "${IMAGE_DIGEST}"
```

若使用 GitHub Actions（`.github/workflows/console-ci.yml`），推送至 `main` 后会自动构建并推送至 GHCR（`ghcr.io/xiehaoina/cis-harbor-console:<sha>`），或在配置 `REGISTRY_URL` 等 Secret 后推送至企业私仓。

## 2. 渲染校验与 Helm 部署

```sh
# 1) 本地渲染校验（无集群依赖）
helm template cis-harbor-console ./helm/cis-harbor-console \
  -n cis-console \
  --set-string image.repository="${IMAGE_REPO}" \
  --set-string image.digest="${IMAGE_DIGEST}" \
  --set ingress.enabled=true \
  --set ingress.hosts[0].host="harbor-console.example.internal"

# 2) 部署 / 滚动升级到目标集群（VKE / TCE / 标准 K8s）
helm upgrade --install cis-harbor-console ./helm/cis-harbor-console \
  --namespace cis-console --create-namespace \
  --set-string image.repository="${IMAGE_REPO}" \
  --set-string image.digest="${IMAGE_DIGEST}" \
  --set ingress.enabled=true \
  --set ingress.className="nginx" \
  --set ingress.hosts[0].host="harbor-console.example.internal" \
  --set-string networkPolicy.controlPlaneNamespace="p0-control" \
  --wait --timeout 180s

# 3) 验收健康状态与端口转发
kubectl -n cis-console rollout status deploy/cis-harbor-console
kubectl -n cis-console port-forward svc/cis-harbor-console 4173:80
# 打开 http://127.0.0.1:4173/#/hub
```

## 3. 安全说明与回滚

- **不可变回滚**：`helm rollback cis-harbor-console <REVISION> -n cis-console`
- **零凭据镜像**：当前镜像仅托管静态 SPA 与只读原型服务，不含任何私钥、令牌或生产数据库连接串。
- **嵌入 iframe 控制**：默认 `X_FRAME_OPTIONS=SAMEORIGIN`，支持同源 `?embed=1` 嵌入；若需跨源嵌入，请在私网 Ingress 层以 CSP `frame-ancestors` 白名单替代。
