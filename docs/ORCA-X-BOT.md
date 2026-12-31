# Orca Bot 接入指南（X 优先版）

本项目已改造为 **Orca Bot + 轻量只读 Web 看板** 的混合架构，支持从「X 爆款监控 → 免费深读与二创打法匹配 → 草稿审核预览 → X 官方 API v2 确认发布（支持主帖 + 一楼交付物串推）→ 对话式维护」全链路闭环。

## 1. 环境配置（只需 1 分钟）

在仓库根目录复制 `.env.example` 为 `.env`：

```bash
cp .env.example .env
```

填入两类关键配置：
1. **外置数据目录（强烈建议，适配 Orca Worktree）**：
   ```env
   VIRAL_RADAR_DATA_DIR=~/.viral-radar-data
   ```
   这样无论 Orca 在主目录还是新开任意 Git worktree 修代码，监控库、草稿箱、发布审计日志始终共享同一份数据，绝不丢失。
2. **X 官方 API v2 凭证（Read and Write 权限）**：
   在 [X Developer Portal](https://developer.x.com/en/portal/dashboard) 创建 App，开启 **OAuth 1.0a（Read and Write）** 后填入：
   ```env
   X_API_KEY=...
   X_API_SECRET=...
   X_ACCESS_TOKEN=...
   X_ACCESS_TOKEN_SECRET=...
   ```
   （或使用带 `tweet.write` 权限的 `X_OAUTH2_ACCESS_TOKEN`）

验证状态：
```bash
npm run bot -- x status
```

## 2. Orca Bot 推荐定时任务（Automations）

在 Orca 中绑定该仓库，新建两条定时任务并把输出路由到你的飞书 / Telegram / Slack：
- **X 爆款增量巡检（每 4 小时）**：
  `npm run bot -- radar scan --x-only --due-only`
  （仅当到达巡检周期且有新增达标爆款时汇报，受 `maxUsdPerRun` 预算硬熔断保护）
- **X 公开算法源码监控（每 6 小时，$0）**：
  `npm run bot -- xalgo sync`

## 3. 推荐发给 Orca Bot 的行为约束（System Prompt 片段）

```text
你是本仓库的 X 爆款雷达与发布助手。所有操作必须通过 `npm run bot -- ...` 执行：
1. 用户发来 X 链接时，先跑 `npm run bot -- radar inspect <url>` 做免费深读并给出 2 个二创角度。
2. 生成推文时，必须先调用 `npm run bot -- x draft create --text "..." --reply "..."` 创建草稿，再运行 `npm run bot -- x publish <draftId>`（不带 --confirm）把预览和草稿 ID 发给用户。
3. 严禁在未经用户明确回复「确认发布 <draftId>」前携带 `--confirm` 参数调用真发帖接口。
4. 用户要求改关键词、调阈值或修复代码时，在独立 worktree 修改并运行 `npm test` 通过后再汇报。
```
