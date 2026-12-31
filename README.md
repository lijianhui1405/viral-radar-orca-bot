# 一人爆款工作台 · Orca Bot X 自动发布版 (`viral-radar-orca-bot`)

> 基于 [gnipbao/viral-radar-studio](https://github.com/gnipbao/viral-radar-studio) 改造的 **Orca Bot + X 官方 API v2 发布闭环版本**（纯 Node.js 22+ 零外部依赖）。
>
> **新增能力**（详见 [docs/ORCA-X-BOT.md](docs/ORCA-X-BOT.md)）：
> - **统一 Orca Bot CLI**（`npm run bot -- ...`）：支持 X 增量巡检、`$0` FxTwitter 深读与二创打法匹配、X 算法源码同步、账号体检与对话式关键词热维护；
> - **X 官方 API v2 发布模块**（`lib/x-publisher.mjs`）：原生 OAuth 1.0a / OAuth 2.0，强制走「草稿创建 → Dry-Run 预览 → `--confirm` 确认发布」三段护栏，支持**主帖 + 一楼交付物自动串推**与防重发审计；
> - **外置数据目录**（`VIRAL_RADAR_DATA_DIR`）：适配 Orca 多 Git worktree 并发维护，运行态数据不随分支切换丢失。

---

## 原项目核心架构（`viral-radar-studio` 2.1）

> **零 Cookie · 不登录任何社媒主号 · 零 npm 外部依赖（Node.js 22+ 原生直跑）**
>
> 把「**多平台自动爆款监控（Glasser）→ `$0` 免费 X 深读与增速复查（FxTwitter）→ X 公开算法源码监控与对标博主追踪 → 5 阶段选题/深度测评/改写闭环 → 一键原片逐镜拆解复刻（popost）→ 创作者账号健康体检与透明双账本**」打通成一套轻量本地工作台。

![一人爆款工作台：从自动爆款监控到测评复刻全链路架构](docs/screenshots/card-01-architecture.png)

---

## 核心解决什么问题？

做 AI 与科技内容最耗命的从来不是写稿，而是四个断层：
1. **发现太慢**：每天靠人肉刷 X / TikTok / YouTube / Reddit / 抖音 / 小红书 / GitHub 找对标，刷到时全网早已抄烂；
2. **爬虫怕封号**：拿浏览器扩展或本地 Cookie 扫平台，极易触发主号限流或封禁；
3. **抓回一堆噪音**：全网统一按“近 7 天”或“最热”一刀切，要么混进几个月前的置顶旧帖，要么抓回刚发 5 分钟的 0 赞水帖；
4. **不懂算法与盲目搬运**：拿到爆款不知道哪种内容形态在 X 上最吃推荐，直接洗稿既没差异化又容易触碰原创红线。

**`viral-radar-studio` 的解法**：
- **全程零主号风控（Glasser + FxTwitter）**：通过 **[Glasser](https://link.glasser.ai/GeekCatX1228)** 服务端按次付费数据接入层抓取公开平台数据（**通过专属链接注册即可领取 `$1` 免费 credits**，免各平台月度订阅、支持多关键词自由扩容），搭配 **FxTwitter / VxTwitter** 免登录公共接口免费深读 X 推文与 X Articles，不碰任何个人账号 Cookie。
- **11 通道分平台生命周期控窗 + 独立巡检频率**：短生命周期平台高频紧抓（X 短帖 `48h` 每 4h 扫、Reddit `48h` 每 6h 扫），慢热/长尾平台按日巡检（X 长文/TikTok/YT Shorts/抖音低粉 `7天`、IG Reels/B站 `newest`/小红书 `14天`护栏、GitHub Trending 日榜），配合最低起量底线自动降噪。
- **2.1 升级｜X 公开核心算法实时监控 × 爆款对标博主监控 × 拆解能力进化**：
  - **`$0` 直连监控 `xai-org/x-algorithm`**：每 6 小时自动同步官方 Rust 生产参数（`param.rs` / `vm-ranker` / `config.rs`）与提交 Diff，实时解析 33 项排序权重（如 `PostVideo 25.0`、`ShareViaCopyLink 20.0`、`Reply+互关 20.0`、`ContClickDwellTime 0.385/s`、`ColdStartFollowerCap 50,000`），反推可执行的内容形态产出配比；
  - **爆款对标博主监控 & X 双层健康体检**：维护对标博主监控池并汇总 X 专属 Top 20 适配分榜；Layer 1 用 FxTwitter/VxTwitter 免费查粉丝波动与粉关比，Layer 2 按需调用 Glasser `from:@handle` 深度排查 Search Ban；
  - **双层拆解引擎**：下游直连本机 `popost` CLI 一键解析 14 平台无水印原片并触发 `popost video describe` 逐镜深度拆解；同时内置 **5 大算法二创打法**（侧面切入 / 结果先行引用 / 二次曝光 / 一鱼三吃 / 臣服实验）自动输出钩子公式与一楼交付物；
  - **5 阶段全链路看板 & 轻量本地 Playground**：支持 `选题池 → 深度测评 → 拆解复刻 → 改写成稿 → 已发布` 全流程管理，并内置极简 OpenAI 兼容聚合 API Playground 方便顺手联调 Prompt。

---

## 界面预览

### 1. 自动爆款监控雷达（11 通道 + 时效/起量护栏 + FxTwitter 免费复查）
![自动爆款监控雷达](docs/screenshots/ui-01-radar-overview.png)

### 2. 工作台 2.1：X 公开算法源码监控 × 对标博主 × 5 大二创打法拆解
![工作台 2.1 闭环升级图谱](docs/screenshots/card-05-x-algo-to-output.png)

![X 核心算法源码监控与流量推演面板](docs/screenshots/ui-06-x-algo-monitor.png)

### 3. 选题 → 深度测评 → 拆解复刻全链路看板
![全链路看板](docs/screenshots/ui-03-pipeline-full-link.png)

### 4. 创作者账号管理 & Glasser / popost 双账本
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

1. **Glasser 数据接入层（推荐先注册领取免费额度，MCP 与 CLI 共用同一 Workspace 余额）**：
   - 👉 **通过专属链接注册领取 `$1` 免费 credits**：https://link.glasser.ai/GeekCatX1228
   - **MCP 驱动（推荐，适配 Antigravity / Claude Code / Codex / Cursor）**：接入 `https://api.glasser.ai/mcp`，跑完数据后调用 `POST /api/radar/ingest` 同步入库；
   - **本地 CLI + 后台定时巡检**：
     ```bash
     npm install -g @glasser-ai/cli@latest
     glasser login
     # 只扫描到达各自独立巡检间隔的平台（可配 macOS launchd / cron）
     npm run radar:once -- --due-only
     ```
2. **FxTwitter & X 开源算法仓（免配置、`$0` 成本）**：开箱即用，用于免费深读 X 推文/长文摘要、同步 X 主号粉丝与健康体检，以及每 6 小时同步 `xai-org/x-algorithm`。
3. **popost CLI（可选，用于下游 14 平台无水印原片解析与逐镜分镜拆解）**：
   ```bash
   npm install -g popost && popost auth login
   ```
4. **本地 Playground 聚合 API（可选）**：可在工作台配置 OpenAI 兼容聚合 API（环境变量见 `.env.example`，私钥仅存本地已忽略的 `data/` 中，绝不入库）。

---

## 懒人直用：不装工作台也能跑的爆款监控 Prompt

先通过专属链接注册 Glasser 领取 `$1` 免费 credits（https://link.glasser.ai/GeekCatX1228 ）并接入你的 Agent，把 `[AI Agent]` 换成你的核心赛道关键词直接发给 Agent：

```text
用 Glasser 帮我做一轮无主号风控的跨平台爆款选题监控（覆盖我的核心赛道关键词，可按需多拆 2–3 个细分词全量检索）：
1. 按各平台生命周期窗口抓取关于 [AI Agent] 的近期真实高互动内容：
   - X 短帖（近 48 小时）：anyapi /twitter.search（query 包含 min_faves:35 -filter:replies since:2天前）
   - X 长文（近 7 天）：anyapi /twitter.search（query 包含 "x.com/i/article" min_faves:30 -filter:replies since:7天前）
   - TikTok（近 7 天）：anyapi /tiktok.search_keyword（datePosted: 7, sortBy: most-liked）
   - Reddit（近 48 小时）：anyapi /reddit.search（sort: top, timeframe: day）
   - GitHub 日榜：anyapi /github.trending_repositories（since: daily）
   - 抖音低粉爆款（近 7 天）：tikhub /api/v1/douyin/index/fetch_item_query（date_type: 7, label_type: 1）
2. 剔除超窗老帖和未起量水帖；对 X 命中的 Top 3 帖子，用公开免登录接口 https://api.fxtwitter.com/<user>/status/<id> 补全实时浏览、收藏与 X Articles 摘要；
3. 按「浏览/点赞流速 + 破圈倍率（浏览/粉丝）+ 发布新鲜度」挑出 Top 5 最值得立刻抢先测评或二创的选题，输出：原帖链接、作者粉丝、核心数据、开头 3 秒钩子拆解、以及本次官方 Run 溯源记录。
```

---

## 运行单元测试

```bash
npm test
```

## 目录结构

```text
viral-radar-studio/
├── server.mjs                 # 本地 HTTP 服务、REST API 与分平台智能定时调度器
├── lib/
│   ├── store.mjs              # 原子 JSON 持久化（本地 data/ 自动忽略不入库）
│   ├── scoring.mjs            # 多平台黑马爆率评分、时效/起量护栏、增量去重与 CSV 导出
│   ├── glasser-adapter.mjs    # 11 通道 Glasser 零风控适配器、预算估算与响应归一化
│   ├── fxtwitter.mjs          # FxTwitter / VxTwitter 免登录 X 推文/长文深读与账号同步
│   ├── account-health.mjs     # X 主号双层零风控健康体检（FxTwitter + Glasser Search Ban）
│   ├── x-algo-monitor.mjs     # xai-org/x-algorithm Rust 生产权重实时监控与 Diff 预警
│   ├── x-growth-engine.mjs    # 基于公开算法权重 × 粉丝位势的内容配比与涨粉推演引擎
│   ├── x-viral-playbook.mjs   # 爆款规律库 × 5 大算法二创打法自动匹配拆解引擎
│   ├── popost-adapter.mjs     # popost CLI 解析、逐镜分镜拆解与 Studio 启动封装
│   └── zenmux-adapter.mjs     # 轻量本地 Playground OpenAI 兼容聚合网关适配（可选）
├── scripts/
│   └── radar-cron.mjs         # 命令行定时巡检脚本（支持 --due-only 只扫到期平台）
├── docs/
│   ├── MY-X-VIRAL-PLAYBOOK.md # X 爆款母题规律与 5 大二创打法参考手册
│   └── screenshots/           # 工作台架构图与界面实拍截图
├── public/
│   ├── index.html             # 轻量单页前端（Google Editorial 极简风）
│   └── app.js                 # 雷达控制、X 算法监控、5 阶段全链路看板与账号双账本交互
└── test/
    └── core.test.mjs          # Node 原生单元测试与端到端 HTTP 集成测试（12 项）
```

## License

[MIT](LICENSE)
