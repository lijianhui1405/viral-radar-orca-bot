#!/usr/bin/env node
// Unified Orca Bot CLI for Viral Radar Studio (X-first workflow)
// Zero third-party dependencies (Node.js 22+ native).
// Supports Markdown (default, chat-friendly) and --json output.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore, resolveDataDir } from '../lib/store.mjs';
import { addUsdStrings, computeViralMetrics, formatCompact, mergeRadarSnapshot } from '../lib/scoring.mjs';
import { fetchFxTweet, fetchFxUser } from '../lib/fxtwitter.mjs';
import { evaluateXAccountHealth } from '../lib/account-health.mjs';
import {
  PLATFORM_CATALOG,
  checkGlasserCliBalance,
  estimateScanUsd,
  normalizeGlasserPayload,
  runGlasserCliEndpoint
} from '../lib/glasser-adapter.mjs';
import { syncXAlgorithmRepos } from '../lib/x-algo-monitor.mjs';
import { assignBestPlaybook } from '../lib/x-viral-playbook.mjs';
import {
  createXDraft,
  deleteXDraft,
  listXDrafts,
  publishXDraft,
  resolveXAuth
} from '../lib/x-publisher.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.join(__dirname, '..');

// Load local .env if present (without overriding existing process.env)
function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (k && !(k in process.env)) {
      process.env[k] = v;
    }
  }
}

loadDotEnv(path.join(REPO_ROOT, '.env'));

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok.startsWith('--')) {
      const key = tok.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      positionals.push(tok);
    }
  }
  return { positionals, flags };
}

function out(asJson, obj, markdownText) {
  if (asJson) {
    console.log(JSON.stringify(obj, null, 2));
  } else {
    console.log(markdownText);
  }
}

function printHelp() {
  console.log(`Viral Radar Orca Bot CLI (X-first)

用法：node scripts/bot-cli.mjs <命令> [子命令] [参数] [--json]

X 发布与草稿审核：
  x status                                       查看 X API 凭证、数据目录与待发草稿状态
  x draft create --text "正文" [--reply "一楼"]  创建待审核 X 草稿（支持主帖+一楼交付物）
                 [--quote <tweetId>] [--source <url>] [--playbook <id>] [--pipeline <id>]
  x draft list [--all]                           列出待审核草稿（--all 包含已发布记录）
  x draft delete <draftId>                       删除未发布草稿
  x publish <draftId> [--confirm] [--long]       不加 --confirm 仅预览校验；加 --confirm 正式发布

X 爆款雷达与算法监控：
  radar inspect <x-url>                          $0 免费深读 X 推文/长文并匹配 5 大二创打法
  radar scan [--x-only] [--due-only]             执行爆款巡检（受 maxUsdPerRun 预算熔断保护）
  xalgo sync                                     $0 同步 xai-org/x-algorithm 排序权重与 Diff
  account check <handle>                         $0 检查 X 账号粉丝/粉关比健康度

策略热维护：
  config show                                    查看当前关键词、监控平台与预算上限
  config keywords add <keyword>                  新增监控关键词
  config keywords remove <keyword>               移除监控关键词
`);
}

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  const asJson = Boolean(flags.json);
  const [group, action, arg1] = positionals;

  if (!group || group === 'help' || flags.help) {
    printHelp();
    return;
  }

  const dataDir = resolveDataDir(path.join(REPO_ROOT, 'data'));
  const store = createStore(dataDir);

  if (group === 'x') {
    if (action === 'status') {
      const auth = resolveXAuth(process.env);
      const pending = listXDrafts(store, { includePublished: false });
      const all = listXDrafts(store, { includePublished: true });
      const radar = store.readRadar();
      const info = {
        dataDir,
        xAuthReady: auth.ready,
        xAuthMode: auth.mode,
        pendingDrafts: pending.length,
        publishedDrafts: all.length - pending.length,
        keywords: radar.config.keywords || []
      };
      const md = [
        '### X Bot 运行状态',
        `- **数据目录**：\`${dataDir}\``,
        `- **X 发布凭证**：${auth.ready ? `已就绪（\`${auth.mode}\`）` : `未配置（缺少 \`${auth.missing.join(' / ')}\`）`}`,
        `- **草稿队列**：待审核 ${info.pendingDrafts} 条 · 已发布 ${info.publishedDrafts} 条`,
        `- **监控关键词**：${info.keywords.join('、') || '无'}`
      ].join('\n');
      return out(asJson, info, md);
    }

    if (action === 'draft') {
      const sub = arg1;
      if (sub === 'create') {
        const draft = createXDraft(store, {
          text: flags.text,
          replyText: flags.reply || '',
          quoteTweetId: flags.quote || '',
          sourceUrl: flags.source || '',
          playbook: flags.playbook || '',
          pipelineId: flags.pipeline || ''
        });
        const md = [
          `### 已创建 X 草稿 \`${draft.id}\`（待审核）`,
          `- **主帖**（加权 ${draft.weightedLength}/280）：`,
          `> ${draft.text.replace(/\n/g, '\n> ')}`,
          draft.replyText
            ? `- **一楼交付物**（加权 ${draft.replyWeightedLength}/280）：\n> ${draft.replyText.replace(/\n/g, '\n> ')}`
            : null,
          draft.quoteTweetId ? `- **引用推文 ID**：\`${draft.quoteTweetId}\`` : null,
          `\n确认发布请执行：\`npm run bot -- x publish ${draft.id} --confirm\``
        ].filter(Boolean).join('\n');
        return out(asJson, draft, md);
      }

      if (sub === 'list') {
        const items = listXDrafts(store, { includePublished: Boolean(flags.all) });
        const md = items.length
          ? [
              `### X 草稿列表（共 ${items.length} 条）`,
              ...items.map(d =>
                `- \`${d.id}\` [${d.status === 'published' ? '已发布' : '待审核'}] (${d.weightedLength}字${d.replyText ? '+一楼' : ''}) ${d.text.replace(/\s+/g, ' ').slice(0, 70)}${d.tweetUrl ? ` → ${d.tweetUrl}` : ''}`
              )
            ].join('\n')
          : '当前没有符合条件的 X 草稿。';
        return out(asJson, { items }, md);
      }

      if (sub === 'delete') {
        const id = positionals[3];
        if (!id) throw new Error('请指定要删除的草稿 ID，例如：x draft delete xd_001');
        const removed = deleteXDraft(store, id);
        return out(asJson, removed, `已删除未发布草稿 \`${removed.id}\`。`);
      }
      throw new Error(`未知子命令：x draft ${sub || ''}`);
    }

    if (action === 'publish') {
      const draftId = arg1;
      if (!draftId) throw new Error('请指定草稿 ID，例如：x publish xd_001 [--confirm]');
      const res = await publishXDraft(store, draftId, {
        confirm: Boolean(flags.confirm),
        allowLong: Boolean(flags.long)
      });
      if (res.dryRun) {
        const md = [
          `### [预览模式 / 未发布] 草稿 \`${res.draft.id}\``,
          `- **凭证状态**：${res.authReady ? `已就绪（${res.authMode}）` : '未配置 X API 凭证'}`,
          `- **主帖**（加权 ${res.mainWeightedLength}/${res.maxAllowedLength}）：\n> ${res.draft.text.replace(/\n/g, '\n> ')}`,
          res.draft.replyText
            ? `- **一楼回复**（加权 ${res.replyWeightedLength}/${res.maxAllowedLength}）：\n> ${res.draft.replyText.replace(/\n/g, '\n> ')}`
            : null,
          res.warnings.length ? `- **校验警告**：${res.warnings.join('；')}` : '- **校验结果**：通过',
          `\n确认正式发帖请加 \`--confirm\`：\`npm run bot -- x publish ${res.draft.id} --confirm\``
        ].filter(Boolean).join('\n');
        return out(asJson, res, md);
      }
      const md = [
        `### 已发布到 X（草稿 \`${res.draft.id}\`）`,
        `- **主帖链接**：${res.tweet.url}`,
        res.replyTweet ? `- **一楼回复链接**：${res.replyTweet.url}` : null
      ].filter(Boolean).join('\n');
      return out(asJson, res, md);
    }

    throw new Error(`未知命令：x ${action || ''}`);
  }

  if (group === 'radar') {
    if (action === 'inspect') {
      const targetUrl = arg1;
      if (!targetUrl) throw new Error('请提供 X 帖子链接，例如：radar inspect https://x.com/.../status/...');
      const item = await fetchFxTweet(targetUrl);
      const metrics = computeViralMetrics(item);
      const playbook = assignBestPlaybook(item);
      const result = { item, metrics, playbook };
      const md = [
        `### X 爆款深读（$0 FxTwitter）`,
        `- **作者**：${item.authorName} (${item.author} · ${formatCompact(item.authorFollowers)} 粉)`,
        `- **数据**：${formatCompact(item.views)} 浏览 · ${formatCompact(item.likes)} 赞 · ${formatCompact(item.bookmarks)} 收藏 · ${formatCompact(item.shares)} 转发`,
        `- **爆款评分**：${metrics.viralScore}（${metrics.tier}）`,
        `- **正文摘要**：${(item.title || item.text || '').slice(0, 160)}`,
        playbook ? `- **推荐二创打法**：**${playbook.name}** — ${playbook.reason || playbook.coreFormula || ''}` : null,
        `- **原链**：${item.url}`
      ].filter(Boolean).join('\n');
      return out(asJson, result, md);
    }

    if (action === 'scan') {
      const dueOnly = Boolean(flags['due-only']);
      const xOnly = Boolean(flags['x-only']);
      const radar = store.readRadar();
      const keywords = radar.config.keywords || [];
      const policyMap = radar.config.platformPolicy || {};
      const lastMap = radar.config.schedule?.platformLastRunAt || {};
      const basePlatforms = xOnly
        ? ['x', 'x_article']
        : (radar.config.platforms || ['x', 'x_article']).filter(p => PLATFORM_CATALOG[p]);

      const platforms = dueOnly
        ? basePlatforms.filter(pid => {
            const pollH = Math.max(1, Number(policyMap[pid]?.pollIntervalHours ?? PLATFORM_CATALOG[pid].lifecycle?.pollIntervalHours ?? 12));
            const lastMs = lastMap[pid] ? Date.parse(lastMap[pid]) : 0;
            return !lastMs || (Date.now() - lastMs) >= pollH * 3600000;
          })
        : basePlatforms;

      if (!platforms.length) {
        return out(asJson, { skipped: true, reason: 'no_due_platforms' }, '[SKIP] 当前没有到达独立巡检间隔的平台，已跳过。');
      }

      const estUsd = estimateScanUsd(platforms, keywords);
      const maxUsd = radar.config.schedule?.maxUsdPerRun || '1.00';
      if (Number(estUsd) > Number(maxUsd)) {
        throw new Error(`预估花费 $${estUsd} 超出安全上限 $${maxUsd}，已拦截`);
      }

      const cli = await checkGlasserCliBalance();
      if (!cli.cliReady) {
        throw new Error(`Glasser CLI 未就绪：${cli.error}`);
      }

      let taskId = null;
      let totalUsd = '0.00000';
      const incoming = [];
      const ranGlobal = new Set();

      for (const kw of keywords) {
        for (const pid of platforms) {
          const spec = PLATFORM_CATALOG[pid];
          if (spec.perKeyword === false) {
            if (ranGlobal.has(pid)) continue;
            ranGlobal.add(pid);
          }
          const policy = { ...(spec.lifecycle || {}), ...(policyMap[pid] || {}) };
          const input = spec.buildInput(kw, policy);
          const res = await runGlasserCliEndpoint({
            provider: spec.provider,
            endpoint: spec.endpoint,
            endpointVersion: spec.endpointVersion,
            input,
            taskId,
            useCase: `Orca Bot 巡检 ${spec.label}: ${kw}`
          });
          if (!taskId && res.taskId) taskId = res.taskId;
          if (res.costUsd) totalUsd = addUsdStrings(totalUsd, res.costUsd);
          if (res.ok && res.payload) {
            incoming.push(...normalizeGlasserPayload(pid, res.payload, { keyword: kw, policy }));
          }
        }
      }

      const { merged, newItems } = mergeRadarSnapshot(radar.items, incoming, radar.config.thresholds);
      const now = new Date().toISOString();
      radar.items = merged;
      radar.config.schedule.lastRunAt = now;
      radar.config.schedule.platformLastRunAt = radar.config.schedule.platformLastRunAt || {};
      for (const pid of platforms) radar.config.schedule.platformLastRunAt[pid] = now;
      radar.ledger.totalUsd = addUsdStrings(radar.ledger.totalUsd, totalUsd);
      radar.ledger.runCount = Number(radar.ledger.runCount || 0) + 1;
      store.writeRadar(radar);

      const top = newItems.slice(0, 8);
      const md = [
        `### 爆款巡检完成（平台：${platforms.join(', ')} · 花费 $${totalUsd} · 新增 ${newItems.length} 条）`,
        ...(top.length
          ? top.map((it, i) => `${i + 1}. **[${it.platform}]** (${it.viralScore}分 · ${formatCompact(it.likes)}赞/${formatCompact(it.views)}览) ${it.title.slice(0, 80)}\n   ${it.url}`)
          : ['- 本轮无新增达标爆款。'])
      ].join('\n');
      return out(asJson, { platforms, totalUsd, newCount: newItems.length, top }, md);
    }

    throw new Error(`未知命令：radar ${action || ''}`);
  }

  if (group === 'xalgo' && action === 'sync') {
    const prev = store.readXAlgo();
    const next = await syncXAlgorithmRepos(prev);
    store.writeXAlgo(next);
    const alerts = next.changeAlerts || [];
    const md = [
      `### X 公开算法同步完成（$0）`,
      `- **同步时间**：${next.lastSyncedAt}`,
      `- **解析排序参数**：${Object.keys(next.params || {}).length} 项`,
      `- **变更告警**：${alerts.length ? alerts.slice(0, 5).map(a => a.message || a.param).join('；') : '本次无权重变化'}`
    ].join('\n');
    return out(asJson, { lastSyncedAt: next.lastSyncedAt, paramCount: Object.keys(next.params || {}).length, alerts }, md);
  }

  if (group === 'account' && action === 'check') {
    const handle = arg1;
    if (!handle) throw new Error('请指定 X handle，例如：account check OpenAI');
    const user = await fetchFxUser(handle);
    const health = evaluateXAccountHealth({ user });
    const md = [
      `### X 账号健康体检：@${user.screenName}（$0 Layer 1）`,
      `- **粉丝 / 关注**：${formatCompact(user.followers)} / ${formatCompact(user.following)}`,
      `- **推文总数**：${formatCompact(user.tweets)}`,
      `- **健康评分**：${health.score} / 100（${health.level}）`,
      ...(health.warnings?.length ? [`- **提示**：${health.warnings.join('；')}`] : [])
    ].join('\n');
    return out(asJson, { user, health }, md);
  }

  if (group === 'config') {
    const radar = store.readRadar();
    if (action === 'show') {
      const cfg = {
        dataDir,
        keywords: radar.config.keywords,
        platforms: radar.config.platforms,
        maxUsdPerRun: radar.config.schedule?.maxUsdPerRun
      };
      const md = [
        '### 当前监控配置',
        `- **数据目录**：\`${dataDir}\``,
        `- **关键词**：${(cfg.keywords || []).join('、')}`,
        `- **启用平台**：${(cfg.platforms || []).join(', ')}`,
        `- **单次预算上限**：$${cfg.maxUsdPerRun || '1.00'}`
      ].join('\n');
      return out(asJson, cfg, md);
    }
    if (action === 'keywords') {
      const sub = positionals[2];
      const kw = positionals.slice(3).join(' ').trim();
      if (!kw) throw new Error('请提供关键词，例如：config keywords add "Seedance"');
      const list = new Set(radar.config.keywords || []);
      if (sub === 'add') list.add(kw);
      else if (sub === 'remove') list.delete(kw);
      else throw new Error('子命令仅支持 add 或 remove');
      radar.config.keywords = [...list];
      store.writeRadar(radar);
      return out(asJson, { keywords: radar.config.keywords }, `已更新关键词：${radar.config.keywords.join('、')}`);
    }
    throw new Error(`未知命令：config ${action || ''}`);
  }

  throw new Error(`未知命令组：${group}（运行 --help 查看帮助）`);
}

main().catch(err => {
  console.error(`[ERROR] ${err.message}`);
  process.exit(1);
});
