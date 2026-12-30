# CIS Harbor Console 部署指南（火山云私仓 CR + VKE / TCE）

本目录提供云中立、最小权限加固的容器镜像（`../Dockerfile`）与 Helm Chart（`helm/cis-harbor-console/`），默认镜像仓对齐上海火山云私有 CR（`cis-harbor-cn-shanghai.cr.volces.com/harbor/cis-harbor-console`）：

- **非 root 只读文件系统**：`UID/GID 65532`、`readOnlyRootFilesystem: true`、`drop: ["ALL"]`、`automountServiceAccountToken: false`、`seccompProfile: RuntimeDefault`
- **默认拒绝网络策略**：`NetworkPolicy` 仅放行批准的私网 CIDR 入站（`4173`）与 DNS 出站，按需放通 P1 Control Plane `8443`
- **标准探针与优雅下线**：`/healthz`（`startupProbe` / `livenessProbe`）、`/readyz`（`readinessProbe`）及 `SIGTERM` 优雅关闭

## 1. 首次准备：在火山云 CR 创建私有镜像仓库

```sh
# 与现有 cis-harbor / harbor 命名空间保持一致，创建 Private 仓库
ve cr CreateRepository --body '{
  "Registry": "cis-harbor",
  "Namespace": "harbor",
  "Name": "cis-harbor-console",
  "AccessLevel": "Private"
}'
```

## 2. 方式 A：GitHub Actions 自动构建并推送至火山云 CR

流水线文件：`.github/workflows/console-ci.yml`。在 GitHub 仓库 **Settings → Secrets and variables → Actions** 配置：

| 类型 | 名称 | 说明 |
| :--- | :--- | :--- |
| Secret（必填） | `VOLC_CR_USERNAME` | 火山云 CR 登录用户名 / 临时凭证账号 |
| Secret（必填） | `VOLC_CR_PASSWORD` | 火山云 CR 登录密码 / 令牌 |
| Variable（可选） | `VOLC_CR_DOMAIN` | 默认 `cis-harbor-cn-shanghai.cr.volces.com` |
| Variable（可选） | `VOLC_CR_NAMESPACE` | 默认 `harbor` |
| Variable（可选） | `VOLC_CR_REPO` | 默认 `cis-harbor-console` |

配置完成后，推送 `main` 或手动触发 `workflow_dispatch`，Actions 会自动：
1. 运行脱敏检查、单元测试与 Helm/YAML 校验；
2. 构建 `linux/amd64` 镜像并执行 `/healthz` + `/readyz` 容器冒烟；
3. 推送 `:${SHORT_SHA}` 与 `:latest` 到火山云私仓，并在 Run Summary 输出不可变 `sha256` Digest 与 `helm upgrade --install` 命令。

> 未配置 `VOLC_CR_USERNAME` / `VOLC_CR_PASSWORD` 时，构建与冒烟仍会通过，并跳过推送（不会红灯报错）。

## 3. 方式 B：手动构建并推送 `linux/amd64` 镜像

```sh
CR_DOMAIN="cis-harbor-cn-shanghai.cr.volces.com"
IMAGE_REPO="${CR_DOMAIN}/harbor/cis-harbor-console"
IMAGE_TAG="$(git rev-parse --short HEAD)"

docker login "${CR_DOMAIN}"
docker build --platform linux/amd64 -t "${IMAGE_REPO}:${IMAGE_TAG}" ..
docker push "${IMAGE_REPO}:${IMAGE_TAG}"

# 获取不可变摘要（推荐生产环境使用 digest 锁定）
IMAGE_DIGEST="$(docker inspect --format='{{index .RepoDigests 0}}' "${IMAGE_REPO}:${IMAGE_TAG}" | cut -d'@' -f2)"
echo "${IMAGE_DIGEST}"
```

## 4. 创建私仓拉取 Secret 并执行 Helm 部署

```sh
# 1) 创建命名空间与私仓拉取凭证（首次执行）
kubectl create namespace cis-console --dry-run=client -o yaml | kubectl apply -f -
kubectl -n cis-console create secret docker-registry volc-cr-pull-secret \
  --docker-server="${CR_DOMAIN}" \
  --docker-username="<VOLC_CR_USERNAME>" \
  --docker-password="<VOLC_CR_PASSWORD>"

# 2) 本地渲染校验（无集群依赖）
helm template cis-harbor-console ./helm/cis-harbor-console \
  -n cis-console \
  --set-string image.repository="${IMAGE_REPO}" \
  --set-string image.digest="${IMAGE_DIGEST}" \
  --set 'imagePullSecrets[0].name=volc-cr-pull-secret' \
  --set ingress.enabled=true \
  --set ingress.hosts[0].host="harbor-console.example.internal"

# 3) 部署 / 滚动升级到目标集群（VKE / TCE / 标准 K8s）
helm upgrade --install cis-harbor-console ./helm/cis-harbor-console \
  --namespace cis-console --create-namespace \
  --set-string image.repository="${IMAGE_REPO}" \
  --set-string image.digest="${IMAGE_DIGEST}" \
  --set 'imagePullSecrets[0].name=volc-cr-pull-secret' \
  --set ingress.enabled=true \
  --set ingress.className="nginx" \
  --set ingress.hosts[0].host="harbor-console.example.internal" \
  --set-string networkPolicy.controlPlaneNamespace="p0-control" \
  --wait --timeout 180s

# 4) 验收健康状态与端口转发
kubectl -n cis-console rollout status deploy/cis-harbor-console
kubectl -n cis-console port-forward svc/cis-harbor-console 4173:80
# 打开 http://127.0.0.1:4173/#/hub
```

## 5. 安全说明与回滚

- **不可变回滚**：`helm rollback cis-harbor-console <REVISION> -n cis-console`
- **零凭据镜像**：当前镜像仅托管静态 SPA 与只读原型服务，不含任何私钥、令牌或生产数据库连接串。
- **嵌入 iframe 控制**：默认 `X_FRAME_OPTIONS=SAMEORIGIN`，支持同源 `?embed=1` 嵌入；若需跨源嵌入，请在私网 Ingress 层以 CSP `frame-ancestors` 白名单替代。
