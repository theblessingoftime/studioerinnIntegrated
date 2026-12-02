# AWS 部署（EC2 + ECR + Nginx + Certbot）

以六角學院雲端架構課程 W9～W11 的流程為基礎（參考 `aws-livefit-final/deploy`），改成 StudioErinn 的設定。
本機開發仍使用根目錄的 `docker-compose.yml`；這個資料夾只放 EC2 上需要的設定範本。

## 架構

```
使用者 ──80/443──▶ EC2 主機 Nginx ──127.0.0.1:3001──▶ StudioErinn 容器
                     （Certbot HTTPS）                   （映像檔來自 ECR）

Mac（M 系列）── docker buildx --platform linux/arm64 ──▶ ECR（studioerinn:aws-v1）
EC2 ── IAM Role（只能讀 studioerinn repository）──▶ 從 ECR 下載映像
```

| AWS 資源 | 名稱 |
|---|---|
| VPC／子網路 | `studioerinn-vpc`（10.1.0.0/16）／`studioerinn-public-1a`、`studioerinn-private-1c` |
| Security Group | `studioerinn-web-sg`：80、443 對外；22 只開自己的 IP；**3001 不開** |
| EC2 | `studioerinn-ec2`：t4g.small、Ubuntu 24.04 Arm、20GiB gp3、IMDSv2（hop limit 1） |
| Elastic IP | `studioerinn-eip` |
| ECR | `studioerinn`（Private、tag Immutable） |
| IAM Role | `studioerinn-ec2-role` + 政策 `StudioErinnEcrPull` |

所有資源都加上標籤 `Project = studioerinn`，帳單可以只看這個專案的費用。

## 設定範本

| 檔案 | 用途 |
|---|---|
| `compose.aws.yml` | 從 ECR 啟動一個容器，只綁 `127.0.0.1:3001` |
| `.env.aws.example` | 另存成 `.env.aws`，填入 ECR 映像位址；權限設為 `600`，不進 Git |
| `iam/ec2-trust.json` | EC2 Role 的信任政策（誰可以扮演這個 Role：EC2） |
| `iam/ecr-pull-policy.json` | EC2 下載映像的權限；把 `YOUR_ACCOUNT_ID` 換成自己的帳號 ID |
| `nginx/studioerinn.conf` | 主機 Nginx 設定；把 `YOUR_DOMAIN` 換成網域，再用 Certbot 加上 HTTPS |

程式不呼叫任何 AWS 服務，所以沒有課程的 `livefit-app-policy.json`（S3／SES），容器也不需要 AWS 金鑰。

## 1. 建置並推送映像（在 Mac，專案根目錄）

```sh
aws login --profile studioerinn
aws sts get-caller-identity --profile studioerinn

STUDIOERINN_REGISTRY=YOUR_ACCOUNT_ID.dkr.ecr.ap-northeast-1.amazonaws.com
STUDIOERINN_IMAGE=${STUDIOERINN_REGISTRY}/studioerinn:aws-v1

aws ecr get-login-password --region ap-northeast-1 --profile studioerinn \
  | docker login --username AWS --password-stdin "$STUDIOERINN_REGISTRY"
docker buildx build --platform linux/arm64 --provenance=false --load -t "$STUDIOERINN_IMAGE" .
docker image inspect "$STUDIOERINN_IMAGE" --format '{{.Os}}/{{.Architecture}}'   # 應為 linux/arm64
docker push "$STUDIOERINN_IMAGE"
```

- 每次更新都用**新的 tag**（`aws-v2`、`aws-v3`…）。repository 設為 Immutable，重複使用舊 tag 會被拒絕。
- 做完執行 `docker logout "$STUDIOERINN_REGISTRY"` 與 `aws logout --profile studioerinn`。

## 2. 在 EC2 啟動（以 `deployer` 身分，在 `~/studioerinn`）

```sh
cp -n deploy/.env.aws.example deploy/.env.aws
chmod 600 deploy/.env.aws
nano deploy/.env.aws          # 填入 STUDIOERINN_IMAGE

docker compose --env-file deploy/.env.aws -f deploy/compose.aws.yml config --quiet
aws ecr get-login-password --region ap-northeast-1 \
  | docker login --username AWS --password-stdin YOUR_ACCOUNT_ID.dkr.ecr.ap-northeast-1.amazonaws.com
docker compose --env-file deploy/.env.aws -f deploy/compose.aws.yml pull
docker compose --env-file deploy/.env.aws -f deploy/compose.aws.yml up -d
docker compose --env-file deploy/.env.aws -f deploy/compose.aws.yml ps      # 等到 healthy
curl --fail --silent --show-error http://127.0.0.1:3001/health
```

## 3. Nginx 與 HTTPS（以 `ubuntu` 身分）

網域使用課程的 nip.io：`studioerinn.<Elastic IP>.nip.io`（例如 `studioerinn.203.0.113.10.nip.io`），不用另外設定 DNS。

```sh
sudo cp ~/studioerinn.conf /etc/nginx/sites-available/studioerinn
sudo sed -i "s/YOUR_DOMAIN/studioerinn.<Elastic IP>.nip.io/" /etc/nginx/sites-available/studioerinn
sudo ln -s /etc/nginx/sites-available/studioerinn /etc/nginx/sites-enabled/studioerinn
sudo nginx -t && sudo systemctl reload nginx

sudo certbot --nginx -d "studioerinn.<Elastic IP>.nip.io" --redirect
sudo certbot renew --dry-run
```

## 更新版本

1. Mac：用新的 tag build 並 push（第 1 步）
2. EC2：把 `deploy/.env.aws` 的 `STUDIOERINN_IMAGE` 改成新 tag，再執行 `pull` 與 `up -d`

只執行 `restart` 不會套用新的映像或新的環境變數，一定要用 `up -d`。
要退回上一版，就把 tag 改回去，再執行 `up -d`。
