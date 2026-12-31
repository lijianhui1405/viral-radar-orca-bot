#!/usr/bin/env node
// Standalone scheduled viral radar runner (can be invoked by cron, launchd, or Antigravity automations).
// Reads config from data/radar.json, runs zero-cookie Glasser endpoints within budget cap,
// diffs against yesterday's snapshot, and prints a concise Chinese digest of NEW viral candidates.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore, resolveDataDir } from '../lib/store.mjs';
import { addUsdStrings, formatCompact, mergeRadarSnapshot } from '../lib/scoring.mjs';
import {
  PLATFORM_CATALOG,
  checkGlasserCliBalance,
  estimateScanUsd,
  normalizeGlasserPayload,
  runGlasserCliEndpoint
} from '../lib/glasser-adapter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const store = createStore(resolveDataDir(path.join(__dirname, '..', 'data')));

async function main() {
  const dueOnly = process.argv.includes('--due-only');
  const radar = store.readRadar();
  const keywords = radar.config.keywords || [];
  const policyMap = radar.config.platformPolicy || {};
  const lastMap = radar.config.schedule?.platformLastRunAt || {};
  const allPlatforms = (radar.config.platforms || []).filter(p => PLATFORM_CATALOG[p]);
  const platforms = dueOnly
    ? allPlatforms.filter(pid => {
        const pollH = Math.max(1, Number(policyMap[pid]?.pollIntervalHours ?? PLATFORM_CATALOG[pid].lifecycle?.pollIntervalHours ?? 12));
        const lastMs = lastMap[pid] ? Date.parse(lastMap[pid]) : 0;
        return !lastMs || (Date.now() - lastMs) >= pollH * 3600000;
      })
    : allPlatforms;

  if (!platforms.length) {
    console.log('[SKIP] 当前没有到达独立巡检间隔的平台，跳过本次调用以节省费用。');
    process.exit(0);
  }

  const estUsd = estimateScanUsd(platforms, keywords);
  const maxUsd = radar.config.schedule?.maxUsdPerRun || '1.00';

  if (Number(estUsd) > Number(maxUsd)) {
    console.error(`[ABORT] 预估花费 $${estUsd} 超出安全上限 $${maxUsd}`);
    process.exit(1);
  }

  const cli = await checkGlasserCliBalance();
  if (!cli.cliReady) {
    console.error(`[AUTH] ${cli.error}`);
    process.exit(2);
  }

  let taskId = null;
  let taskUrl = null;
  let totalUsd = '0.00000';
  const incoming = [];
  const runLogs = [];

  const ranGlobal = new Set();
  for (const kw of keywords) {
    for (const pid of platforms) {
      const spec = PLATFORM_CATALOG[pid];
      if (spec.perKeyword === false) {
        if (ranGlobal.has(pid)) continue;
        ranGlobal.add(pid);
      }
      const policy = { ...(spec.lifecycle || {}), ...(policyMap[pid] || {}) };
      const res = await runGlasserCliEndpoint({
        provider: spec.provider,
        endpoint: spec.endpoint,
        endpointVersion: spec.endpointVersion,
        input: spec.buildInput(kw, policy),
        taskId,
        useCase: spec.perKeyword === false
          ? `scheduled: Monitor ${spec.label} hot projects`
          : `scheduled: Monitor viral ${spec.label} topics for keyword "${kw}"`
      });
      if (res.taskId) taskId = res.taskId;
      if (res.taskUrl) taskUrl = res.taskUrl;
      if (res.ok) {
        totalUsd = addUsdStrings(totalUsd, res.chargeUsd);
        const items = normalizeGlasserPayload(pid, res.payload, {
          query: kw,
          providerLabel: spec.providerLabel,
          runUrl: res.runUrl,
          taskUrl: res.taskUrl,
          runId: res.runId
        });
        incoming.push(...items);
        runLogs.push({
          at: new Date().toISOString(),
          platform: pid,
          platformLabel: spec.label,
          provider: spec.providerLabel,
          endpoint: spec.endpoint,
          query: kw,
          status: res.status,
          itemCount: items.length,
          chargeUsd: res.chargeUsd,
          runId: res.runId,
          runUrl: res.runUrl,
          taskUrl: res.taskUrl,
          trigger: 'cron'
        });
      }
    }
  }

  const nowIso = new Date().toISOString();
  const merged = mergeRadarSnapshot(radar.items, incoming, {
    nowIso,
    thresholds: radar.config.thresholds,
    platformPolicy: policyMap,
    taskUrl
  });

  radar.items = merged.items;
  radar.ledger.totalUsd = addUsdStrings(radar.ledger.totalUsd, totalUsd);
  radar.ledger.runCount += runLogs.length;
  radar.ledger.lastTaskId = taskId || radar.ledger.lastTaskId;
  radar.ledger.lastTaskUrl = taskUrl || radar.ledger.lastTaskUrl;
  radar.ledger.entries.unshift(...runLogs);
  radar.config.schedule.lastRunAt = nowIso;
  radar.config.schedule.platformLastRunAt = radar.config.schedule.platformLastRunAt || {};
  for (const pid of platforms) radar.config.schedule.platformLastRunAt[pid] = nowIso;
  store.writeRadar(radar);

  const topNew = merged.items.filter(x => x.isNew).slice(0, 8);
  console.log(`\n=== 自动爆款监控雷达 · 定时巡检完成 ===`);
  console.log(`本次扫描：${platforms.join(', ')} × [${keywords.join(', ')}]`);
  console.log(`新增条目：${merged.stats.newCount} 条 | 更新条目：${merged.stats.updatedCount} 条 | 实付：$${totalUsd}`);
  if (taskUrl) console.log(`Glasser Task 溯源：${taskUrl}`);
  console.log('\n--- 今日优先抢做 Top 新增 ---');
  for (const it of topNew) {
    console.log(`${it.metrics.tierIcon} [${it.platform.toUpperCase()} · ${it.metrics.viralScore}分] ${it.title}`);
    console.log(`   作者：${it.author} | 浏览：${formatCompact(it.views)} | 赞：${formatCompact(it.likes)} | ${it.metrics.ageLabel}`);
    console.log(`   链接：${it.url}`);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
