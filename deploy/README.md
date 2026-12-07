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
| IAM Role | `studioerinn-ec2-role` + 政策 `StudioErinnEcrPull`、`CloudWatchAgentServerPolicy` |
| CloudWatch | Agent 收 `disk_used_percent`、`mem_used_percent`；警報 `studioerinn-disk-high`、`studioerinn-mem-high`、`studioerinn-cpu-high`（見第 6 節） |
| SNS | Topic `studioerinn-alerts`：警報觸發時寄 Email |

所有資源都加上標籤 `Project = studioerinn`，帳單可以只看這個專案的費用。

EC2 上有兩個帳號，分工不同：

| 帳號 | 用途 | 權限 |
|---|---|---|
| `ubuntu` | 安裝套件、Nginx、Certbot | 有 sudo |
| `deployer` | 部署與管理容器（`~/studioerinn`） | 只在 docker 群組，**沒有 sudo**；只能用 SSH 金鑰登入 |

## 設定範本

| 檔案 | 用途 |
|---|---|
| `compose.aws.yml` | 從 ECR 啟動一個容器，只綁 `127.0.0.1:3001` |
| `.env.aws.example` | 在 EC2 上另存成 `.env.aws`，填入 ECR 映像位址；權限設為 `600`，不進 Git |
| `iam/ec2-trust.json` | EC2 Role 的信任政策（誰可以扮演這個 Role：EC2） |
| `iam/ecr-pull-policy.json` | EC2 下載映像的權限；把 `YOUR_ACCOUNT_ID` 換成自己的帳號 ID |
| `iam/github-oidc-trust.json` | GitHub Actions Role 的信任政策：只有這個 repo 的 `aws-v*` tag 能扮演（見第 5 節） |
| `iam/ecr-push-policy.json` | GitHub Actions 推送映像的權限：只能推到 `studioerinn`，沒有刪除權限 |
| `nginx/studioerinn.conf` | 主機 Nginx 設定的**初始範本**；把 `YOUR_DOMAIN` 換成網域，再用 Certbot 加上 HTTPS |

程式不呼叫任何 AWS 服務，所以沒有課程的 `livefit-app-policy.json`（S3／SES），容器也不需要 AWS 金鑰。
也因為容器不需要 Role 的憑證，IMDSv2 的 hop limit 設為 1（課程是 2），容器內拿不到主機的臨時憑證。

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
- `docker push` 中途逾時可以直接用同一個 tag 重試：tag 要等整個 manifest 上傳完才會建立，失敗的那次不算用掉。
- 做完執行 `docker logout "$STUDIOERINN_REGISTRY"` 與 `aws logout --profile studioerinn`。

## 2. 傳送部署檔並啟動容器（對照課程 W10 任務四、五）

### 2-1. 傳送 deploy 資料夾

先在 EC2 的 **deployer** 視窗建立接收目錄（`scp` 不會自動建立外層資料夾，沒建會出現 `realpath ... No such file`）：

```sh
mkdir -p ~/studioerinn
```

再到 **Mac**，在專案根目錄確認清單後傳送：

```sh
ls -a deploy      # 只能有 .env.aws.example，不能有 .env.aws
scp -i "$HOME/路徑/studioerinn-deployer" -r ./deploy deployer@YOUR_ELASTIC_IP:/home/deployer/studioerinn/
```

私鑰路徑寫在引號內時要用 `$HOME`，`~` 在引號裡不會展開。

### 2-2. 建立環境檔（deployer，在 `~/studioerinn`）

```sh
cd ~/studioerinn
cp -n deploy/.env.aws.example deploy/.env.aws     # 已存在就不覆蓋
chmod 600 deploy/.env.aws
nano deploy/.env.aws                               # 只需改 STUDIOERINN_IMAGE

ls -l deploy/.env.aws                              # 應為 -rw-------
grep STUDIOERINN_IMAGE deploy/.env.aws
```

### 2-3. 登入 ECR、下載並啟動

```sh
STUDIOERINN_REGISTRY='YOUR_ACCOUNT_ID.dkr.ecr.ap-northeast-1.amazonaws.com'
aws ecr get-login-password --region ap-northeast-1 \
  | docker login --username AWS --password-stdin "$STUDIOERINN_REGISTRY"

docker compose --env-file deploy/.env.aws -f deploy/compose.aws.yml config --quiet   # 沒有輸出代表設定正確
docker compose --env-file deploy/.env.aws -f deploy/compose.aws.yml pull
docker compose --env-file deploy/.env.aws -f deploy/compose.aws.yml up -d
docker compose --env-file deploy/.env.aws -f deploy/compose.aws.yml ps      # 等到 (healthy)
curl --fail --silent --show-error http://127.0.0.1:3001/health

docker logout "$STUDIOERINN_REGISTRY"     # 映像已在本機，重啟不需要再登入
```

- EC2 上的 `aws` 指令沒有任何 Access Key，用的是 EC2 Role 的臨時憑證。可以用 `aws sts get-caller-identity` 確認 Arn 是 `assumed-role/studioerinn-ec2-role/...`
- `docker login` 出現 `WARNING! Your credentials are stored unencrypted` 是正常的，最後 `logout` 會清掉
- `ps` 的 PORTS 必須是 `127.0.0.1:3001->3001/tcp`，不能是 `0.0.0.0`

## 3. Nginx 與 HTTPS（以 `ubuntu` 身分，對照課程 W11 任務一～三）

網域使用課程的 nip.io：`studioerinn.<Elastic IP>.nip.io`（例如 `studioerinn.203.0.113.10.nip.io`），不用另外設定 DNS。

**順序很重要：先在主機內測試通過，最後才在 Security Group 開放 80、443。**

### 3-1. 安裝

```sh
sudo apt update
sudo apt install -y nginx certbot python3-certbot-nginx
sudo systemctl enable --now nginx
```

### 3-2. 寫入網站設定

從 deployer 已傳上來的範本產生設定（ubuntu 預設讀不到 deployer 的家目錄，所以 `sed` 也要加 `sudo`）。
`sh -C` 會拒絕覆蓋已存在的檔案，避免蓋掉 Certbot 加過的 HTTPS 設定。

```sh
STUDIOERINN_DOMAIN='studioerinn.<Elastic IP>.nip.io'
sudo sed "s/YOUR_DOMAIN/$STUDIOERINN_DOMAIN/g" /home/deployer/studioerinn/deploy/nginx/studioerinn.conf \
  | sudo sh -C -c 'cat > /etc/nginx/sites-available/studioerinn'
sudo grep -n -E 'server_name|YOUR_' /etc/nginx/sites-available/studioerinn   # 不能再有 YOUR_

sudo ln -sfn /etc/nginx/sites-available/studioerinn /etc/nginx/sites-enabled/studioerinn
sudo rm -f /etc/nginx/sites-enabled/default        # 只移除預設頁的連結，原檔仍保留
sudo nginx -t && sudo systemctl reload nginx
```

### 3-3. 在主機內測試，再開放連接埠

```sh
curl --fail --silent --show-error -H "Host: $STUDIOERINN_DOMAIN" http://127.0.0.1/health
curl -s -o /dev/null -w '%{http_code}\n' -H "Host: $STUDIOERINN_DOMAIN" http://127.0.0.1/api/no-such-route   # 應為 404
```

兩行都正確後，到 AWS Console 的 `studioerinn-web-sg` 新增 HTTP 80、HTTPS 443（來源 `0.0.0.0/0`）。
儲存後確認只有 SSH 22（My IP）、80、443 三條規則。

在 **Mac** 確認網域與連線：

```sh
nslookup studioerinn.<Elastic IP>.nip.io          # Address 應為 Elastic IP
curl --fail --silent --show-error http://studioerinn.<Elastic IP>.nip.io/health
```

### 3-4. 申請憑證並設定轉址（ubuntu）

```sh
sudo certbot --nginx -d "$STUDIOERINN_DOMAIN" --redirect   # 依提示填 Email、同意條款
sudo nginx -t
sudo certbot certificates                                   # 確認 Domains 與 Expiry Date（約 90 天）
```

失敗時先看錯誤訊息，**不要連續重試**（Let's Encrypt 對失敗次數有限制）。

### 3-5. 驗證轉址與 HTTPS（Mac）

```sh
curl -I http://studioerinn.<Elastic IP>.nip.io/health      # 301，Location 指向 https://...
curl --fail --silent --show-error https://studioerinn.<Elastic IP>.nip.io/health
```

不要加 `-k`，加了就不會檢查憑證。接著用瀏覽器實際轉檔（圖片、音訊、影片）並按「全部下載」，
上傳大小、轉檔逾時、下載限速這些 Nginx 設定只有實際操作才測得到。

### 3-6. 續期排程與演練（ubuntu）

```sh
sudo systemctl enable --now certbot.timer
systemctl list-timers --all certbot.timer     # NEXT 有下一次執行時間；LAST 為 - 是正常的
sudo certbot renew --dry-run                  # 最後出現 Congratulations, all simulated renewals succeeded
```

主機運作時排程會自動續期；演練只是確認能續期，不會延長現有憑證的效期。

## 4. 之後修改 Nginx 設定

⚠️ **Certbot 會直接修改 `/etc/nginx/sites-available/studioerinn`**：在原本的 server 區塊加上 443 與憑證路徑，
並另外新增一個 `listen 80` 的 server 區塊負責轉址。所以 HTTPS 設定完成後：

- **不要**再用 `nginx/studioerinn.conf` 整份覆蓋 EC2 上的設定，否則 HTTPS 會消失
- 直接在 EC2 上修改，並把同樣的修改寫回 repo 的 `nginx/studioerinn.conf`，讓範本與主機保持一致

```sh
# ubuntu：先備份（放在 sites-available 不會被載入，只有 sites-enabled 的連結會）
sudo cp -p /etc/nginx/sites-available/studioerinn /etc/nginx/sites-available/studioerinn.bak-YYYYMMDD
sudo nano /etc/nginx/sites-available/studioerinn
sudo nginx -t && sudo systemctl reload nginx      # 測試失敗就不會 reload，網站不受影響

# 改壞時還原
sudo cp -p /etc/nginx/sites-available/studioerinn.bak-YYYYMMDD /etc/nginx/sites-available/studioerinn
```

要放在 http 層級的設定（例如 `server_tokens off;`、`limit_req_zone`）寫在檔案最上方、任何 `server {` 之外，
才會同時套用到 Certbot 新增的轉址區塊。

## 5. 用 GitHub Actions 自動建置與推送

課程是在本機 build、push（第 1 步）。這裡把第 1 步交給 GitHub Actions：推送 `aws-v*` 的 git tag，就會自動測試、建置、推送到 ECR。
**部署到 EC2 仍然手動**（下方「更新版本」第 2 步），上線前由人確認。

```
git push origin aws-v3
   │
   ▼
GitHub Actions（.github/workflows/build-push.yml，Arm runner）
   ├─ test：npm test（跟正式環境同版本的 ffmpeg）
   └─ build-push：build linux/arm64 → 檢查平台 → 啟動容器打 /health → push 到 ECR
        │  OIDC：GitHub 簽發身分證明 → AWS 核對信任條件 → 臨時憑證（約 1 小時）
        ▼
ECR studioerinn:aws-v3
```

GitHub 上**不放任何 AWS Access Key**，改用 OIDC 取得臨時憑證。

### 5-1. AWS 端（只做一次）

1. IAM → Identity providers → 新增 OpenID Connect：
   - Provider URL：`https://token.actions.githubusercontent.com`
   - Audience：`sts.amazonaws.com`
2. IAM → Policies → 建立 `StudioErinnEcrPush`，內容用 `iam/ecr-push-policy.json`（換掉 `YOUR_ACCOUNT_ID`）。
3. IAM → Roles → 建立 `studioerinn-github-actions-role`：
   - 信任政策用 `iam/github-oidc-trust.json`
   - 只附加 `StudioErinnEcrPush`
4. 填信任政策時要換掉以下值：

| 範本中的值 | 換成 |
|---|---|
| `YOUR_ACCOUNT_ID` | 自己的 AWS 帳號 ID |
| `OWNER` / `REPO` | GitHub 帳號與 repo 名稱 |
| `OWNER_ID` / `REPO_ID` | 帳號與 repo 的數字 ID |

`OWNER_ID` 和 `REPO_ID` 在 Mac 上用以下指令查詢：

```sh
curl -s https://api.github.com/repos/OWNER/REPO | grep -E '"id"' | head -n 2
```

- 第一個 `id` 是 repo，第二個是 owner。
- 2026-07-15 之後建立的 repo，`sub` 會帶數字 ID。帳號或 repo 改名後，ID 不會變，別人也無法用同樣的名稱冒充。

### 5-2. GitHub 端（只做一次）

到 repo 的 Settings → Secrets and variables → Actions → **Variables** 新增一個變數：

- 名稱：`AWS_ROLE_ARN`
- 值：Role 的 ARN

Role ARN 不是密碼，所以放在 Variables，不放 Secrets。
Actions 的紀錄任何人都看得到，workflow 已設定 `mask-aws-account-id`，帳號 ID 會顯示成 `***`。

### 5-3. 發版（每次）

```sh
git switch dev && git pull          # 確認要發版的 commit 已經推上 GitHub
git tag aws-v3                      # 新的版號，用過的不能再用（ECR 是 Immutable）
git push origin aws-v3
```

1. 到 repo 的 **Actions** 分頁看執行結果。
2. 成功後，該次執行的 **Summary** 會列出：
   - tag
   - commit
   - digest
   - 平台
3. 照下方「更新版本」第 2 步部署到 EC2。

注意事項：

- 只有 `aws-v*` 開頭的 tag 會觸發。推送一般 commit 不會建置，也不會花到 Actions 的時間。
- 測試或健康檢查失敗時，不會推送到 ECR，這個版號也還沒被用掉。修好之後：
  1. `git tag -d aws-v3`
  2. `git push origin :refs/tags/aws-v3`
  3. 重新在新的 commit 打 tag 並推送
- 已經成功推送到 ECR 的版號不能再用，下一版請用 `aws-v4`。

## 6. CloudWatch 監控：硬碟、RAM、CPU 警報

課程 W12 只介紹 CloudWatch、沒有實作；這裡依講義的做法，**只收 2 個指標、建 3 個警報**，
落在 CloudWatch 永久免費額度內（10 個自訂指標、10 個警報；SNS Email 每月 1,000 封）。**不收 Logs**（Logs 是主要的費用來源）。

```
主機上的 CloudWatch Agent（每 60 秒）── EC2 Role 的臨時憑證 ──▶ CloudWatch 指標
   └─ Alarm 判斷 ──▶ SNS Topic studioerinn-alerts ──▶ Email
```

| 指標 | 看什麼 | 為什麼要看 |
|---|---|---|
| `disk_used_percent`（path `/`） | 根磁碟用了幾 % | 舊映像、上傳檔、log 會慢慢累積，滿了網站就掛 |
| `mem_used_percent` | RAM 用了幾 % | ffmpeg 轉檔最吃 RAM，不夠時會被 OOM 中止 |
| `CPUUtilization`（EC2 原生） | CPU 使用率 | 不用 Agent，EC2 本來就有 |

> EC2 原生的「磁碟 I/O」是讀寫速度，不是剩餘空間；空間使用率一定要靠 Agent。

### 6-1. EC2 Role 加上權限（Console，只做一次）

EC2 → Instances → `studioerinn-ec2` → Security → 點 IAM Role → Permissions → **Add permissions → Attach policies** →
勾選 `CloudWatchAgentServerPolicy`（**不是** `CloudWatchAgentAdminPolicy`）→ Add permissions。

確認 Role 上是 2 份政策：`StudioErinnEcrPull`、`CloudWatchAgentServerPolicy`。不需要重開 EC2。

IMDS 的 hop limit 維持 1 即可：Agent 裝在**主機**上，不在容器裡。

### 6-2. 安裝 Agent（ubuntu）

```sh
uname -m          # aarch64 → 下載 arm64 版本
df -h /           # 先記下目前的 Use%，之後跟 CloudWatch 對照
curl -fSLo /tmp/amazon-cloudwatch-agent.deb \
  https://amazoncloudwatch-agent.s3.amazonaws.com/ubuntu/arm64/latest/amazon-cloudwatch-agent.deb
sudo dpkg -i /tmp/amazon-cloudwatch-agent.deb
rm /tmp/amazon-cloudwatch-agent.deb
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a status   # stopped、not configured
```

### 6-3. 寫設定檔並啟動（ubuntu）

跟講義的差異：拿掉 `aggregation_dimensions`（會讓每個指標多送一份，2 個變 4 個），`append_dimensions` 只留 `InstanceId`（建警報時用來選這台主機）。

```sh
sudo tee /opt/aws/amazon-cloudwatch-agent/etc/cloudwatch-agent.json <<'JSON'
{
  "agent": {
    "metrics_collection_interval": 60,
    "run_as_user": "cwagent"
  },
  "metrics": {
    "append_dimensions": {
      "InstanceId": "${aws:InstanceId}"
    },
    "metrics_collected": {
      "disk": {
        "measurement": ["used_percent"],
        "resources": ["/"]
      },
      "mem": {
        "measurement": ["mem_used_percent"]
      }
    }
  }
}
JSON
```

- `<<'JSON'` 的**單引號**不能省：`${aws:InstanceId}` 要原封不動寫進檔案，由 Agent 自己換成主機 ID
- 結尾的 `JSON` 必須單獨一行；貼到一半被中斷（Ctrl+C）不會寫進半個檔案，重貼即可

```sh
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl \
  -a fetch-config -m ec2 -s \
  -c file:/opt/aws/amazon-cloudwatch-agent/etc/cloudwatch-agent.json
sudo systemctl enable amazon-cloudwatch-agent
sudo systemctl status amazon-cloudwatch-agent --no-pager    # active (running)；Memory 約 23MB
```

改設定檔後，再執行一次上面的 `fetch-config` 指令才會生效。

### 6-4. 確認資料送達（啟動後約 15 分鐘）

Agent 顯示 running ≠ 資料已送到 CloudWatch，要另外確認：

```sh
sudo grep -E "E!|W!" /opt/aws/amazon-cloudwatch-agent/logs/amazon-cloudwatch-agent.log   # 沒有輸出最好
```

Console：CloudWatch → Metrics → **Classic metrics** → Browse → Custom namespaces → **CWAgent**

- 總共應該只有 **2 列**：`disk_used_percent`、`mem_used_percent`
- `disk_used_percent` 的數值要跟 `df -h /` 的 Use% 一致
- 隔天到 Billing and Cost Management → **Free Tier** 確認 CloudWatch 用量遠低於 10（以小時比例累計，不會剛好是 2）

### 6-5. SNS 與警報（Console）

CloudWatch → Alarms → **Create alarm**，三個警報都用 Statistic **Average**、Period **5 minutes**、
Missing data **Treat missing data as missing**，通知都寄到 `studioerinn-alerts`（In alarm）：

| 警報 | 指標 | 條件 | Datapoints | 原因 |
|---|---|---|---|---|
| `studioerinn-disk-high` | CWAgent `disk_used_percent`（有 path 的那組） | >= 80 | 1 out of 1 | 不會自己降下來，一超過就要處理 |
| `studioerinn-mem-high` | CWAgent `mem_used_percent`（只有 InstanceId 的那組） | >= 90 | 3 out of 5 | 轉檔時短暫升高是正常的，持續偏高才通知 |
| `studioerinn-cpu-high` | EC2 → Per-Instance Metrics → `CPUUtilization` | >= 70 | 3 out of 5 | 同課程範例 |

- 第一個警報選 **Create new topic** 建立 `studioerinn-alerts` 並填 Email，**要按 Create topic**；之後兩個選 **Select an existing SNS topic**
- 選 CPU 指標時用 **Instance ID 搜尋**，避免選到同帳號的課程主機
- **EC2 action、Auto Scaling action 都不要加**（EC2 action 可能在警報時停機或重開）
- 建好後到信箱點 **Confirm subscription**；SNS → Topics → `studioerinn-alerts` → Subscriptions 要顯示 **Confirmed**

### 6-6. 測試通知（CloudShell）

```sh
aws cloudwatch set-alarm-state \
  --region ap-northeast-1 \
  --alarm-name studioerinn-disk-high \
  --state-value ALARM \
  --state-reason "手動測試：確認 SNS 通知能送達"
```

- 約 1 分鐘內收到 `ALARM: "studioerinn-disk-high" in Asia Pacific (Tokyo)`，代表通知路徑是通的
- 信中 Reason 是「手動測試」，**不代表**硬碟真的超過門檻；真實數值要看指標
- 約 5 分鐘後依真實數據自動回到 OK（回到 OK 不寄信）
- 信件進到垃圾信件匣時，把寄件者標記為「不是垃圾信」

停止收集（例如不再需要時）：`sudo systemctl disable --now amazon-cloudwatch-agent`；不用的警報到 Alarms 刪除。

## 更新版本

1. 建置並推送新版本的映像，兩種方式擇一：
   - 推送 git tag，由 GitHub Actions 自動建置（第 5 節）
   - 在 Mac 上手動 build 並 push（第 1 步）
2. EC2（deployer，在 `~/studioerinn`）：

```sh
nano deploy/.env.aws          # STUDIOERINN_IMAGE 改成新 tag
STUDIOERINN_REGISTRY='YOUR_ACCOUNT_ID.dkr.ecr.ap-northeast-1.amazonaws.com'
aws ecr get-login-password --region ap-northeast-1 \
  | docker login --username AWS --password-stdin "$STUDIOERINN_REGISTRY"
docker compose --env-file deploy/.env.aws -f deploy/compose.aws.yml pull
docker compose --env-file deploy/.env.aws -f deploy/compose.aws.yml up -d
docker compose --env-file deploy/.env.aws -f deploy/compose.aws.yml ps      # 確認 IMAGE 是新 tag、(healthy)
curl --fail --silent --show-error http://127.0.0.1:3001/health
docker logout "$STUDIOERINN_REGISTRY"
```

只執行 `restart` 不會套用新的映像或新的環境變數，一定要用 `up -d`。
要退回上一版，就把 tag 改回去，再執行 `up -d`（舊映像還在主機上時不需要重新 pull）。

## 常見問題

| 狀況 | 原因與處理 |
|---|---|
| `scp: realpath ... No such file` | EC2 上還沒建立目的資料夾，先在 deployer 執行 `mkdir -p ~/studioerinn` |
| SSH 卡住直到 timeout | 換了網路，目前的 IP 不在 Security Group 的 SSH 來源裡。到 `studioerinn-web-sg` 把 22 的來源改回 **My IP** |
| 影片轉 WebM 回 400 | 照設計擋下：WebM 只接受 60 秒以內的影片（`WEBM_MAX_DURATION_SEC`），較長的影片請轉 MP4 |
| 轉檔失敗，想知道原因 | deployer：`docker compose --env-file deploy/.env.aws -f deploy/compose.aws.yml logs --tail 80 app`；ubuntu：`sudo tail -n 20 /var/log/nginx/access.log`、`sudo tail -n 20 /var/log/nginx/error.log` |
| 懷疑容器記憶體不足 | `docker inspect --format 'OOMKilled={{.State.OOMKilled}} RestartCount={{.RestartCount}}' studioerinn-app-1` |
| access log 出現 `/graphql`、`/api/gql` 等奇怪請求 | 網路上的自動掃描器。申請憑證後網域會公開在 Certificate Transparency 日誌，很快就會被掃描；回 404 即可，不用處理 |
| 登入時提示 `New release ... available` | 不要在正式機直接執行 `do-release-upgrade`；大版本升級要另外規劃 |
| `cp: warning: behavior of -n is non-portable` | 新版 `cp` 的提醒，不影響結果 |
| 收到 `studioerinn-disk-high` 警報 | ubuntu：`df -h /`、`docker system df` 看是誰佔空間。最常見的是舊映像：deployer 執行 `docker image ls`，刪掉不再需要的舊 tag（**保留目前版本和上一版**以便退版）：`docker image rm <完整映像名稱:舊tag>`。不要用 `docker volume prune`，會刪到上傳與轉檔資料 |
| 收到 `studioerinn-mem-high` 警報 | 先看是否正在大量轉檔；再用上方 OOM 檢查指令確認容器有沒有被中止 |
| 警報一直是 Insufficient data | Agent 沒在送資料：ubuntu 執行 `sudo systemctl status amazon-cloudwatch-agent --no-pager` 和 log 檢查指令（第 6-4 節）；剛建好的 3 out of 5 警報要等 10～15 分鐘 |
| CloudWatch 的 CWAgent 指標超過 2 個 | 設定檔多收了指標或加了 `aggregation_dimensions`；對照第 6-3 節修正後重新 `fetch-config`，多出來的指標停止送資料後就不再計費 |
