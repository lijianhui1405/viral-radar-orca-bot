# 一人爆款工作台 · 自动爆款监控雷达 (`viral-radar-studio`)

> **零 Cookie · 不登录任何社媒主号 · 零 npm 外部依赖（Node.js 22+ 原生直跑）**
>
> 把「**多平台自动爆款监控（Glasser）→ 0 成本 X 深读与增速复查（FxTwitter）→ 5 阶段选题/深度测评/改写闭环 → 一键原片拆解复刻（popost）→ 创作者账号管理与透明双账本**」打通成一套轻量本地工作台。

![一人爆款工作台 2.0 全链路架构](docs/screenshots/card-01-architecture.png)

---

## 核心解决什么问题？

做 AI 与科技内容最耗命的从来不是写稿，而是三个断层：
1. **发现太慢**：每天靠人肉刷 X / TikTok / YouTube / Reddit / 抖音 / 小红书 / GitHub 找对标，刷到时全网早已抄烂；
2. **爬虫怕封号**：拿浏览器扩展或本地 Cookie 扫平台，极易触发主号限流或封禁；
3. **抓回一堆噪音**：全网统一按“近 7 天”或“最热”一刀切，要么混进几个月前的置顶旧帖，要么抓回刚发 5 分钟的 0 赞水帖。

**`viral-radar-studio` 的解法**：
- **全程零主号风控**：通过 **Glasser** 服务端按次付费数据接入层抓取公开平台数据，搭配 **FxTwitter** 免登录公共接口免费深读 X 推文与 X Articles，不碰你的任何账号 Cookie。
- **11 通道分平台生命周期控窗 + 独立巡检频率**：短生命周期平台高频紧抓（X 短帖 `48h` 每 4h 扫、Reddit `48h` 每 6h 扫），慢热/高价平台按日巡检（X 长文/TikTok/YT Shorts/抖音低粉 `7天`、IG Reels/B站 `newest`/小红书 `14天`护栏、GitHub Trending 日榜），配合最低起量底线自动降噪。
- **选题 → 深度测评 → 拆解复刻 → 改写成稿 → 已发布全链路**：内置结构化测评记录卡（开源仓库、真测亮点、踩坑排雷边界、一键生成 X 帖草稿框架），并直连本机 `popost` CLI 一键拉回 14 平台无水印原片与分镜。
- **创作者账号管理 & 透明双账本**：支持完整账号编辑、X 账号通过 FxTwitter **$0 免费同步最新粉丝/推文数**、按账号过滤排期看板，以及精确到微美元的 **Glasser USD 账本** + **popost 积分账本**。

---

## 界面预览

### 1. 自动爆款监控雷达（11 通道 + 时效/起量护栏 + FxTwitter 免费复查）
![自动爆款监控雷达](docs/screenshots/ui-01-radar-overview.png)

### 2. 选题 → 深度测评 → 拆解复刻全链路看板
![全链路看板](docs/screenshots/ui-03-pipeline-full-link.png)

### 3. 创作者账号管理 & Glasser / popost 双账本
![账号管理与双账本](docs/screenshots/ui-05-accounts-ledger.png)

---

## 11 通道默认生命周期与独立巡检策略

| 平台通道 | 抓取窗口 | 独立巡检间隔 | 起量底线 | 说明 |
| :--- | :---: | :---: | :---: | :--- |
| **X 短帖 (`x`)** | 48 小时 | 每 4 小时 | ≥35 赞 或 ≥3k 览 | 短帖衰减快，高频抓爬坡期并剔除旧置顶 |
| **X 长文 (`x_article`)** | 7 天 | 每 24 小时 | ≥30 赞 或 ≥2k 览 | 专抓含 `x.com/i/article` 的深度长文 |
| **Reddit** | 48 小时 | 每 6 小时 | ≥100 净赞 | 社区首页 24–48h 迅速沉底 |
| **Threads** | 3 天 | 每 12 小时 | ≥30 赞 | 过滤未起量低赞新帖 |
| **TikTok** | 7 天 | 每 12 小时 | ≥300 赞 或 ≥1w 播 | 覆盖第 2–3 天进大池爬坡期 |
| **YouTube Shorts** | 本周 | 每 24 小时 | ≥5k 观看 | 避免 `today` 窗口过窄漏抓慢热爆款 |
| **抖音低粉指数** | 7 天 | 每 24 小时 | ≥500 赞 | 自带官方低粉爆款标，兼容指数库约 2 天延迟 |
| **Instagram Reels** | 14 天护栏 | 每 24 小时 | ≥500 赞 或 ≥1.5w 播 | 后端时间戳硬护栏剔除数月前老 Reel |
| **B 站 (`bilibili`)** | 14 天新片 | 每 24 小时 | ≥100 藏 或 ≥5k 播 | 采用 `newest` 排序避开历史老课 |
| **小红书** | 14 天护栏 | 每 24 小时 | ≥200 赞 | 保持 `hot` 排序防水帖 + 14 天硬护栏 |
| **GitHub Trending** | 日榜 | 每 24 小时 | 今日 ≥30 星 | `perKeyword=false` 每轮仅扣 1 次 |

---

## 3 分钟快速启动

环境要求：**Node.js >= 22**（零第三方 npm 依赖，无需 `npm install`）。

```bash
git clone https://github.com/gnipbao/viral-radar-studio.git
cd viral-radar-studio
npm start
# 浏览器打开 http://127.0.0.1:4330
```

### 接入数据与拆解工具（均按需可选）

1. **Glasser 数据接入层（二选一，共用同一 Workspace 余额）**：
   - **MCP 驱动（推荐，适配 Antigravity / Claude Code / Codex / Cursor）**：接入 `https://api.glasser.ai/mcp`，跑完数据后调用 `POST /api/radar/ingest` 同步入库；
   - **本地 CLI + 后台定时巡检**：
     ```bash
     npm install -g @glasser-ai/cli@latest
     glasser login
     # 支持单独执行一次到期平台扫描（可配 macOS launchd / cron）
     npm run radar:once -- --due-only
     ```
2. **FxTwitter（免配置、$0 成本）**：开箱即用，用于免费深读 X 推文/长文摘要与同步 X 主号粉丝数据。
3. **popost CLI（可选，用于下游 14 平台无水印原片解析与分镜拆解）**：
   ```bash
   npm install -g popost && popost auth login
   ```

---

## 运行单元测试

```bash
npm test
```

## 目录结构

```text
viral-radar-studio/
├── server.mjs               # 本地 HTTP 服务、REST API 与分平台智能定时调度器
├── lib/
│   ├── store.mjs            # 原子 JSON 持久化（本地 data/ 自动忽略不入库）
│   ├── scoring.mjs          # 多平台黑马爆率评分、时效/起量护栏、增量去重与 CSV 导出
│   ├── glasser-adapter.mjs  # 11 通道 Glasser 零风控适配器、预算估算与响应归一化
│   ├── fxtwitter.mjs        # FxTwitter 免登录 X 推文/长文深读与账号资料同步
│   └── popost-adapter.mjs   # popost CLI 解析、分镜拆解与 Studio 启动封装
├── scripts/
│   └── radar-cron.mjs       # 命令行定时巡检脚本（支持 --due-only 只扫到期平台）
├── public/
│   ├── index.html           # 轻量单页前端（Google Editorial 极简风）
│   └── app.js               # 雷达控制、5 阶段全链路测评工作台与账号双账本交互
└── test/
    └── core.test.mjs        # Node 原生单元测试与端到端 HTTP 集成测试
```

## License

[MIT](LICENSE)
