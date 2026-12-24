import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from './lib/store.mjs';
import { addUsdStrings, computeViralMetrics, mergeRadarSnapshot, radarToCsv } from './lib/scoring.mjs';
import { fetchFxTweet, fetchFxUser } from './lib/fxtwitter.mjs';
import {
  PLATFORM_CATALOG,
  checkGlasserCliBalance,
  estimateMonthlyCadenceUsd,
  estimateScanUsd,
  normalizeGlasserPayload,
  runGlasserCliEndpoint
} from './lib/glasser-adapter.mjs';
import { createPopostAdapter } from './lib/popost-adapter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4330);
const DATA_DIR = path.join(__dirname, 'data');
const IMPORTS_DIR = path.join(DATA_DIR, 'imports');
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime'
};

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 12 * 1024 * 1024) reject(new Error('Body too large'));
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function serveFile(req, res, filePath) {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const stat = fs.statSync(resolved);
  const ext = path.extname(resolved).toLowerCase();
  const contentType = MIME[ext] || 'application/octet-stream';
  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': (end - start) + 1,
      'Content-Type': contentType
    });
    fs.createReadStream(resolved, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': stat.size,
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes'
    });
    fs.createReadStream(resolved).pipe(res);
  }
}

export function createApp({ dataDir = DATA_DIR, importsDir = IMPORTS_DIR, publicDir = PUBLIC_DIR, enableScheduler = true } = {}) {
  const store = createStore(dataDir);
  const popost = createPopostAdapter({ cwd: __dirname, importsDir });
  let scanInProgress = false;

  async function executeCliRadarScan({ keywords, platforms, sourceLabel = 'manual', useCasePrefix = '' } = {}) {
    if (scanInProgress) {
      return { ok: false, error: '当前已有一轮扫描正在执行，请稍候' };
    }
    scanInProgress = true;
    try {
      const radar = store.readRadar();
      const targetKws = (keywords?.length ? keywords : radar.config.keywords).filter(Boolean);
      const targetPlats = (platforms?.length ? platforms : radar.config.platforms).filter(p => PLATFORM_CATALOG[p]);

      if (!targetKws.length || !targetPlats.length) {
        return { ok: false, error: '请至少配置 1 个关键词和 1 个监控平台' };
      }

      const estUsd = estimateScanUsd(targetPlats, targetKws);
      const maxCap = radar.config.schedule?.maxUsdPerRun || '0.05';
      if (Number(estUsd) > Number(maxCap)) {
        return {
          ok: false,
          error: `本轮预估花费 $${estUsd} 超出安全预算上限 $${maxCap}（可在监控规则里调高上限或缩减关键词/平台数）`
        };
      }

      const cliStatus = await checkGlasserCliBalance();
      if (!cliStatus.cliReady) {
        return {
          ok: false,
          code: 'CLI_AUTH_REQUIRED',
          error: '本机 Glasser CLI 尚未登录。请在终端执行一次 glasser login（与反重力 MCP 共用余额），或直接通过反重力对话里的 Glasser MCP 触发扫描并同步入库。'
        };
      }

      const incoming = [];
      const runLogs = [];
      let totalRunUsd = '0.00000';
      let taskId = radar.ledger.lastTaskId || null;
      let taskUrl = radar.ledger.lastTaskUrl || null;

      const ranGlobal = new Set();
      const platformPolicy = radar.config.platformPolicy || {};
      const scannedPlatSet = new Set();
      for (const kw of targetKws) {
        for (const pid of targetPlats) {
          const spec = PLATFORM_CATALOG[pid];
          if (spec.perKeyword === false) {
            if (ranGlobal.has(pid)) continue;
            ranGlobal.add(pid);
          }
          const effectivePolicy = { ...(spec.lifecycle || {}), ...(platformPolicy[pid] || {}) };
          const input = spec.buildInput(kw, effectivePolicy);
          const res = await runGlasserCliEndpoint({
            provider: spec.provider,
            endpoint: spec.endpoint,
            endpointVersion: spec.endpointVersion,
            input,
            taskId,
            useCase: spec.perKeyword === false
              ? `${useCasePrefix}Monitor ${spec.label} hot projects`
              : `${useCasePrefix}Monitor viral ${spec.label} content for keyword: ${kw}`
          });
          if (res.taskId) taskId = res.taskId;
          if (res.taskUrl) taskUrl = res.taskUrl;
          scannedPlatSet.add(pid);

          if (res.ok) {
            totalRunUsd = addUsdStrings(totalRunUsd, res.chargeUsd);
            const normalized = normalizeGlasserPayload(pid, res.payload, {
              query: kw,
              providerLabel: spec.providerLabel,
              runUrl: res.runUrl,
              taskUrl: res.taskUrl,
              runId: res.runId
            });
            incoming.push(...normalized);
            runLogs.push({
              at: new Date().toISOString(),
              platform: pid,
              platformLabel: spec.label,
              provider: spec.providerLabel,
              endpoint: spec.endpoint,
              query: kw,
              status: res.status,
              itemCount: normalized.length,
              chargeUsd: res.chargeUsd,
              runId: res.runId,
              runUrl: res.runUrl,
              taskUrl: res.taskUrl,
              trigger: sourceLabel
            });
          } else {
            runLogs.push({
              at: new Date().toISOString(),
              platform: pid,
              platformLabel: spec.label,
              provider: spec.providerLabel,
              endpoint: spec.endpoint,
              query: kw,
              status: 'FAILED',
              error: res.error,
              itemCount: 0,
              chargeUsd: '0.00000',
              trigger: sourceLabel
            });
          }
        }
      }

      const nowIso = new Date().toISOString();
      const merged = mergeRadarSnapshot(radar.items, incoming, {
        nowIso,
        thresholds: radar.config.thresholds,
        platformPolicy: radar.config.platformPolicy || {},
        taskUrl
      });

      radar.items = merged.items;
      radar.runs.unshift({
        id: `scan-${Date.now()}`,
        at: nowIso,
        trigger: sourceLabel,
        keywords: targetKws,
        platforms: targetPlats,
        totalChargeUsd: totalRunUsd,
        stats: merged.stats,
        taskId,
        taskUrl,
        details: runLogs
      });
      radar.runs = radar.runs.slice(0, 40);

      radar.ledger.totalUsd = addUsdStrings(radar.ledger.totalUsd, totalRunUsd);
      radar.ledger.runCount += runLogs.filter(x => x.status !== 'FAILED').length;
      if (taskId) radar.ledger.lastTaskId = taskId;
      if (taskUrl) radar.ledger.lastTaskUrl = taskUrl;
      radar.ledger.entries.unshift(...runLogs);
      radar.ledger.entries = radar.ledger.entries.slice(0, 120);

      radar.config.schedule.lastRunAt = nowIso;
      radar.config.schedule.platformLastRunAt = radar.config.schedule.platformLastRunAt || {};
      for (const pid of scannedPlatSet) {
        radar.config.schedule.platformLastRunAt[pid] = nowIso;
      }
      if (radar.config.schedule.enabled) {
        const hrs = Math.max(1, Number(radar.config.schedule.intervalHours || 4));
        radar.config.schedule.nextRunAt = new Date(Date.now() + hrs * 3600000).toISOString();
      }

      store.writeRadar(radar);
      return { ok: true, totalChargeUsd: totalRunUsd, stats: merged.stats, runLogs, taskUrl };
    } finally {
      scanInProgress = false;
    }
  }

  function findDuePlatforms(radar, nowMs = Date.now()) {
    const plats = (radar.config?.platforms || []).filter(p => PLATFORM_CATALOG[p]);
    const policyMap = radar.config?.platformPolicy || {};
    const lastMap = radar.config?.schedule?.platformLastRunAt || {};
    const due = [];
    for (const pid of plats) {
      const spec = PLATFORM_CATALOG[pid];
      const pollH = Math.max(1, Number(policyMap[pid]?.pollIntervalHours ?? spec.lifecycle?.pollIntervalHours ?? 12));
      const lastIso = lastMap[pid];
      const lastMs = lastIso ? Date.parse(lastIso) : 0;
      if (!lastMs || (nowMs - lastMs) >= pollH * 3600000) {
        due.push(pid);
      }
    }
    return due;
  }

  let schedulerTimer = null;
  if (enableScheduler) {
    schedulerTimer = setInterval(async () => {
      try {
        const radar = store.readRadar();
        const sch = radar.config?.schedule;
        if (!sch?.enabled || scanInProgress) return;
        const duePlatforms = findDuePlatforms(radar, Date.now());
        if (duePlatforms.length > 0) {
          await executeCliRadarScan({ platforms: duePlatforms, sourceLabel: 'scheduled-adaptive', useCasePrefix: 'scheduled: ' });
        }
      } catch {}
    }, 60000);
    schedulerTimer.unref?.();
  }

  const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const pathname = decodeURIComponent(urlObj.pathname);

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      });
      return res.end();
    }

    try {
      // 1. Unified state
      if (pathname === '/api/state' && req.method === 'GET') {
        const db = store.readDb();
        const radar = store.readRadar();
        const studios = {};
        for (const [dir, info] of popost.studioProcesses.entries()) studios[dir] = info.url;
        const catalog = Object.fromEntries(
          Object.entries(PLATFORM_CATALOG).map(([k, v]) => [k, {
            id: v.id, label: v.label, region: v.region, providerLabel: v.providerLabel,
            endpoint: v.endpoint, estUsd: v.estUsd, perKeyword: v.perKeyword !== false,
            popostSupported: v.popostSupported, lifecycle: v.lifecycle, note: v.note
          }])
        );
        const monthlyAdaptiveUsd = estimateMonthlyCadenceUsd(
          radar.config?.platforms || [],
          radar.config?.keywords || [],
          radar.config?.platformPolicy || {}
        );
        return sendJson(res, 200, { ok: true, db, radar, studios, catalog, monthlyAdaptiveUsd, scanInProgress });
      }

      // 2. Glasser CLI status
      if (pathname === '/api/glasser/status' && req.method === 'GET') {
        const status = await checkGlasserCliBalance();
        return sendJson(res, 200, { ok: true, ...status });
      }

      // 3. Radar config update
      if (pathname === '/api/radar/config' && req.method === 'PATCH') {
        const body = await readBody(req);
        const radar = store.readRadar();
        if (Array.isArray(body.keywords)) {
          radar.config.keywords = body.keywords.map(s => String(s).trim()).filter(Boolean);
        }
        if (Array.isArray(body.platforms)) {
          radar.config.platforms = body.platforms.filter(p => PLATFORM_CATALOG[p]);
        }
        if (body.schedule && typeof body.schedule === 'object') {
          const prev = radar.config.schedule;
          const enabled = body.schedule.enabled !== undefined ? Boolean(body.schedule.enabled) : prev.enabled;
          const intervalHours = Math.max(1, Number(body.schedule.intervalHours ?? prev.intervalHours ?? 12));
          const maxUsdPerRun = String(body.schedule.maxUsdPerRun ?? prev.maxUsdPerRun ?? '0.05');
          radar.config.schedule = {
            ...prev,
            enabled,
            intervalHours,
            maxUsdPerRun,
            nextRunAt: enabled ? new Date(Date.now() + intervalHours * 3600000).toISOString() : null
          };
        }
        if (body.platformPolicy && typeof body.platformPolicy === 'object') {
          radar.config.platformPolicy = { ...(radar.config.platformPolicy || {}), ...body.platformPolicy };
        }
        if (body.thresholds && typeof body.thresholds === 'object') {
          radar.config.thresholds = { ...radar.config.thresholds, ...body.thresholds };
        }
        if (body.thresholds || body.platformPolicy || body.recompute) {
          const nowMs = Date.now();
          radar.items = radar.items.map(it => ({
            ...it,
            metrics: computeViralMetrics(it, radar.config.thresholds, nowMs, radar.config.platformPolicy || {})
          }));
        }
        store.writeRadar(radar);
        return sendJson(res, 200, { ok: true, config: radar.config });
      }

      // 4. Radar scan via local Glasser CLI
      if (pathname === '/api/radar/scan' && req.method === 'POST') {
        const body = await readBody(req);
        const result = await executeCliRadarScan({
          keywords: body.keywords,
          platforms: body.platforms,
          sourceLabel: 'manual'
        });
        return sendJson(res, result.ok ? 200 : 400, result);
      }

      // 5. Radar ingest (bridges Antigravity Glasser MCP runs or external runners straight into the studio)
      if (pathname === '/api/radar/ingest' && req.method === 'POST') {
        const body = await readBody(req);
        const radar = store.readRadar();
        const batches = Array.isArray(body.batches) ? body.batches : [body];
        const incoming = [];
        const runLogs = [];
        let totalChargeUsd = '0.00000';
        let lastTaskId = radar.ledger.lastTaskId;
        let lastTaskUrl = radar.ledger.lastTaskUrl;
        const nowIso = new Date().toISOString();

        for (const b of batches) {
          const pid = String(b.platform || '').toLowerCase();
          const spec = PLATFORM_CATALOG[pid];
          const charge = String(b.chargeUsd ?? b.charge_usd ?? '0.00000');
          totalChargeUsd = addUsdStrings(totalChargeUsd, charge);
          if (b.taskId || b.task_id) lastTaskId = b.taskId || b.task_id;
          if (b.taskUrl || b.task_url) lastTaskUrl = b.taskUrl || b.task_url;

          const items = Array.isArray(b.items)
            ? b.items
            : normalizeGlasserPayload(pid, b.rawPayload || b.payload, {
                query: b.query || '',
                providerLabel: b.providerLabel || spec?.providerLabel || 'Glasser',
                runUrl: b.runUrl || b.run_url || null,
                taskUrl: b.taskUrl || b.task_url || lastTaskUrl,
                runId: b.runId || b.run_id || null
              });
          incoming.push(...items);
          runLogs.push({
            at: nowIso,
            platform: pid,
            platformLabel: spec?.label || pid.toUpperCase(),
            provider: b.providerLabel || spec?.providerLabel || 'Glasser',
            endpoint: b.endpoint || spec?.endpoint || '',
            query: b.query || '',
            status: b.status || 'COMPLETED',
            itemCount: items.length,
            chargeUsd: charge,
            runId: b.runId || b.run_id || null,
            runUrl: b.runUrl || b.run_url || null,
            taskUrl: b.taskUrl || b.task_url || lastTaskUrl,
            trigger: b.trigger || 'mcp'
          });
        }

        const merged = mergeRadarSnapshot(radar.items, incoming, {
          nowIso,
          thresholds: radar.config.thresholds,
          platformPolicy: radar.config.platformPolicy || {},
          taskUrl: lastTaskUrl
        });
        radar.items = merged.items;
        radar.runs.unshift({
          id: `ingest-${Date.now()}`,
          at: nowIso,
          trigger: body.trigger || 'mcp',
          keywords: [...new Set(batches.map(b => b.query).filter(Boolean))],
          platforms: [...new Set(batches.map(b => b.platform).filter(Boolean))],
          totalChargeUsd,
          stats: merged.stats,
          taskId: lastTaskId,
          taskUrl: lastTaskUrl,
          details: runLogs
        });
        radar.runs = radar.runs.slice(0, 40);
        radar.ledger.totalUsd = addUsdStrings(radar.ledger.totalUsd, totalChargeUsd);
        radar.ledger.runCount += runLogs.length;
        radar.ledger.lastTaskId = lastTaskId;
        radar.ledger.lastTaskUrl = lastTaskUrl;
        radar.ledger.entries.unshift(...runLogs);
        radar.ledger.entries = radar.ledger.entries.slice(0, 120);
        radar.config.schedule.lastRunAt = nowIso;

        store.writeRadar(radar);
        return sendJson(res, 200, { ok: true, totalChargeUsd, stats: merged.stats, runLogs });
      }

      // 6. FxTwitter zero-cost X enrichment & velocity recheck
      if (pathname === '/api/radar/fxtwitter' && req.method === 'POST') {
        const body = await readBody(req);
        const urlOrId = (body.url || body.statusId || '').trim();
        if (!urlOrId) return sendJson(res, 400, { ok: false, error: '请提供 X 推文链接或 ID' });
        const fxItem = await fetchFxTweet(urlOrId);
        const radar = store.readRadar();
        const existing = radar.items.find(it => it.key === `x:${fxItem.externalId}`);
        const merged = mergeRadarSnapshot(radar.items, [{
          ...fxItem,
          query: existing?.query || body.query || 'FxTwitter 直查',
          providerLabel: existing?.providerLabel ? `${existing.providerLabel} + FxTwitter` : 'FxTwitter (免费)'
        }], {
          thresholds: radar.config.thresholds
        });
        radar.items = merged.items;
        store.writeRadar(radar);
        const updated = radar.items.find(it => it.key === `x:${fxItem.externalId}`);
        return sendJson(res, 200, { ok: true, item: updated, stats: merged.stats });
      }

      // 7. Promote radar item to 5-stage workflow (选题池 -> 深度测评 -> 拆解复刻 -> 改写成稿 -> 已发布)
      if (pathname === '/api/radar/to-pipeline' && req.method === 'POST') {
        const body = await readBody(req);
        const radar = store.readRadar();
        const it = radar.items.find(x => x.key === body.key);
        if (!it) return sendJson(res, 404, { ok: false, error: '未找到该雷达条目' });
        const db = store.readDb();
        const task = {
          id: `task-${Date.now()}`,
          title: body.title || `[${it.platform.toUpperCase()}爆款抢做] ${(it.articleTitle || it.title || '').slice(0, 48)}`,
          accountId: body.accountId || db.accounts[0]?.id || '',
          platform: body.targetPlatform || db.accounts[0]?.platform || 'X',
          type: it.platform === 'github' ? '开源项目实测' : (it.isArticle ? '海外长文二创' : '爆款测评与复刻'),
          status: '选题池',
          credits: 0,
          due: '优先抢发',
          sourceUrl: it.url,
          projectUrl: it.platform === 'github' ? it.url : '',
          radarKey: it.key,
          benchmarkId: '',
          evaluation: {
            verdict: '',
            highlights: '',
            pitfalls: '',
            score: ''
          },
          draftText: '',
          publishedUrl: '',
          createdAt: new Date().toISOString(),
          note: `来源 ${it.author} · 爆率分 ${it.metrics?.viralScore ?? '-'} · 浏览 ${it.views || 0} / 赞 ${it.likes || 0}`
        };
        db.pipeline.unshift(task);
        store.writeDb(db);
        return sendJson(res, 201, { ok: true, item: task });
      }

      // 7b. Promote popost benchmark to 5-stage workflow
      if (pathname === '/api/benchmarks/to-pipeline' && req.method === 'POST') {
        const body = await readBody(req);
        const db = store.readDb();
        const bm = db.benchmarks.find(b => b.id === body.benchmarkId);
        if (!bm) return sendJson(res, 404, { ok: false, error: '未找到该拆解对标' });
        const task = {
          id: `task-${Date.now()}`,
          title: body.title || `[拆解改写] ${bm.title.slice(0, 48)}`,
          accountId: body.accountId || db.accounts[0]?.id || '',
          platform: body.targetPlatform || db.accounts[0]?.platform || 'X',
          type: '爆款测评与改写',
          status: '拆解复刻',
          credits: (bm.parseCredits || 0) + (bm.describeCredits || 0),
          due: '本周优先',
          sourceUrl: bm.sourceUrl || '',
          projectUrl: body.projectUrl || '',
          radarKey: '',
          benchmarkId: bm.id,
          evaluation: {
            verdict: '',
            highlights: '',
            pitfalls: '',
            score: ''
          },
          draftText: '',
          publishedUrl: '',
          createdAt: new Date().toISOString(),
          note: `来自 popost 对标拆解（${bm.platform} · ${bm.account}）`
        };
        db.pipeline.unshift(task);
        store.writeDb(db);
        return sendJson(res, 201, { ok: true, item: task });
      }

      // 8. Export radar CSV
      if (pathname === '/api/radar/export.csv' && req.method === 'GET') {
        const radar = store.readRadar();
        const csv = radarToCsv(radar.items);
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="viral-radar-${new Date().toISOString().slice(0, 10)}.csv"`
        });
        return res.end(csv);
      }

      // 9. Remove single radar item
      if (pathname.startsWith('/api/radar/items/') && req.method === 'DELETE') {
        const key = decodeURIComponent(pathname.slice('/api/radar/items/'.length));
        const radar = store.readRadar();
        radar.items = radar.items.filter(it => it.key !== key);
        store.writeRadar(radar);
        return sendJson(res, 200, { ok: true });
      }

      // 10. Pipeline & Accounts CRUD
      if (pathname === '/api/accounts' && req.method === 'POST') {
        const body = await readBody(req);
        const db = store.readDb();
        const item = {
          id: `acc-${Date.now()}`,
          name: body.name || '新矩阵号',
          handle: String(body.handle || '').replace(/^@/, '').trim(),
          profileUrl: String(body.profileUrl || '').trim(),
          platform: body.platform || 'X',
          role: body.role || '垂直主号',
          followers: body.followers || '0',
          avgViews: body.avgViews || '待记录',
          niche: body.niche || 'AI 内容创作',
          cadence: body.cadence || '每周 3 更',
          status: body.status || '活跃运营',
          note: body.note || ''
        };
        db.accounts.push(item);
        store.writeDb(db);
        return sendJson(res, 201, { ok: true, account: item });
      }

      if (pathname.startsWith('/api/accounts/') && pathname.endsWith('/sync-x') && req.method === 'POST') {
        const id = pathname.slice('/api/accounts/'.length, -'/sync-x'.length);
        const db = store.readDb();
        const idx = db.accounts.findIndex(a => a.id === id);
        if (idx === -1) return sendJson(res, 404, { ok: false, error: '账号不存在' });
        const acc = db.accounts[idx];
        const target = acc.handle || acc.profileUrl;
        if (!target) return sendJson(res, 400, { ok: false, error: '请先在账号编辑里填写 X Handle（如 GeekCatX）或主页链接' });
        const fx = await fetchFxUser(target);
        db.accounts[idx] = {
          ...acc,
          handle: fx.handle,
          profileUrl: fx.profileUrl,
          followers: fx.followers.toLocaleString('en-US'),
          tweetsCount: fx.tweets,
          syncedAt: fx.syncedAt
        };
        store.writeDb(db);
        return sendJson(res, 200, { ok: true, account: db.accounts[idx], fx });
      }

      if (pathname.startsWith('/api/accounts/') && req.method === 'PATCH') {
        const id = pathname.split('/').pop();
        const body = await readBody(req);
        const db = store.readDb();
        const idx = db.accounts.findIndex(a => a.id === id);
        if (idx === -1) return sendJson(res, 404, { ok: false, error: '账号不存在' });
        const clean = { ...body };
        if (clean.handle !== undefined) clean.handle = String(clean.handle).replace(/^@/, '').trim();
        db.accounts[idx] = { ...db.accounts[idx], ...clean, id };
        store.writeDb(db);
        return sendJson(res, 200, { ok: true, account: db.accounts[idx] });
      }

      if (pathname.startsWith('/api/accounts/') && req.method === 'DELETE') {
        const id = pathname.split('/').pop();
        const db = store.readDb();
        db.accounts = db.accounts.filter(a => a.id !== id);
        store.writeDb(db);
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/pipeline' && req.method === 'POST') {
        const body = await readBody(req);
        const db = store.readDb();
        const item = {
          id: `task-${Date.now()}`,
          title: body.title || '未命名内容选题',
          accountId: body.accountId || db.accounts[0]?.id || '',
          platform: body.platform || 'X',
          type: body.type || '爆款测评与复刻',
          status: body.status || '选题池',
          credits: Number(body.credits || 0),
          due: body.due || '本周',
          sourceUrl: body.sourceUrl || '',
          projectUrl: body.projectUrl || '',
          benchmarkId: body.benchmarkId || '',
          evaluation: body.evaluation || { verdict: '', highlights: '', pitfalls: '', score: '' },
          draftText: body.draftText || '',
          publishedUrl: body.publishedUrl || '',
          createdAt: new Date().toISOString(),
          note: body.note || ''
        };
        db.pipeline.unshift(item);
        store.writeDb(db);
        return sendJson(res, 201, { ok: true, item });
      }

      if (pathname.startsWith('/api/pipeline/') && req.method === 'PATCH') {
        const id = pathname.split('/').pop();
        const body = await readBody(req);
        const db = store.readDb();
        const idx = db.pipeline.findIndex(t => t.id === id);
        if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Task not found' });
        const prev = db.pipeline[idx];
        db.pipeline[idx] = {
          ...prev,
          ...body,
          evaluation: body.evaluation ? { ...(prev.evaluation || {}), ...body.evaluation } : prev.evaluation,
          id
        };
        store.writeDb(db);
        return sendJson(res, 200, { ok: true, item: db.pipeline[idx] });
      }

      if (pathname.startsWith('/api/pipeline/') && req.method === 'DELETE') {
        const id = pathname.split('/').pop();
        const db = store.readDb();
        db.pipeline = db.pipeline.filter(t => t.id !== id);
        store.writeDb(db);
        return sendJson(res, 200, { ok: true });
      }

      // 11. popost live integration
      if (pathname === '/api/popost/account' && req.method === 'GET') {
        const r = await popost.getAccount();
        if (r.ok && r.parsed?.credits?.balance !== undefined) {
          const db = store.readDb();
          db.ledger.remainingCredits = r.parsed.credits.balance;
          store.writeDb(db);
        }
        return sendJson(res, r.ok ? 200 : 500, r.parsed || { ok: false, error: r.stderr || 'Failed to query popost account' });
      }

      if (pathname === '/api/popost/parse' && req.method === 'POST') {
        const body = await readBody(req);
        const targetUrl = (body.url || '').trim();
        if (!targetUrl) return sendJson(res, 400, { ok: false, error: '请输入社媒帖子链接' });
        const r = await popost.parseLink(targetUrl, 30);
        if (!r.ok || !r.parsed?.ok) {
          return sendJson(res, 500, { ok: false, error: r.parsed?.error || r.stderr || '链接解析失败' });
        }
        const p = r.parsed;
        const charged = p.task?.chargedCredits ?? 0;
        const relCover = p.images?.[0] ? `/media/imports/${path.relative(importsDir, p.images[0])}` : '';
        const relVideo = p.video ? `/media/imports/${path.relative(importsDir, p.video)}` : '';
        const db = store.readDb();
        const bm = {
          id: r.slug,
          title: p.post?.title || body.title || '未命名爆款对标',
          account: body.account || (p.post?.platform || '社媒对标'),
          platform: (p.post?.platform || 'social').toUpperCase(),
          sourceUrl: p.post?.sourceUrl || targetUrl,
          duration: p.post?.kind === 'video' ? '待拆解' : '图文帖子',
          resolution: p.post?.kind === 'video' ? '原片已下载' : `${p.post?.imageCount || 0} 张图`,
          shots: 0,
          music: '点击「深度拆解分镜」提取',
          sfxCount: 0,
          parseCredits: charged,
          describeCredits: 0,
          tags: [p.post?.platform || '社媒', p.post?.kind === 'video' ? '视频对标' : '图文对标'],
          formula: body.note || '由自动爆款监控雷达发现，经 popost link parse 自动落盘',
          referenceVideoUrl: relVideo,
          localVideoPath: p.video || '',
          localDir: r.outDir,
          coverUrl: relCover,
          shotHighlights: []
        };
        db.benchmarks.unshift(bm);
        if (charged > 0) {
          db.ledger.spentCredits += charged;
          db.ledger.remainingCredits = Math.max(0, db.ledger.remainingCredits - charged);
          db.ledger.items.unshift({
            date: new Date().toISOString().slice(0, 10),
            item: `解析对标：${bm.title.slice(0, 26)} (popost link parse)`,
            credits: charged
          });
        }
        store.writeDb(db);
        return sendJson(res, 200, { ok: true, benchmark: bm, chargedCredits: charged });
      }

      if (pathname === '/api/popost/describe' && req.method === 'POST') {
        const body = await readBody(req);
        const db = store.readDb();
        const bm = db.benchmarks.find(b => b.id === body.benchmarkId);
        if (!bm || !bm.localVideoPath || !fs.existsSync(bm.localVideoPath)) {
          return sendJson(res, 400, { ok: false, error: '该对标暂无本地视频文件可拆解' });
        }
        const r = await popost.describeVideo(bm.localVideoPath, bm.localDir, bm.title);
        if (!r.ok || !r.parsed?.ok) {
          return sendJson(res, 500, { ok: false, error: r.parsed?.error || r.stderr || '分镜拆解失败' });
        }
        const d = r.parsed;
        bm.shots = d.shotFiles || 0;
        bm.describeCredits = d.chargedCredits || 0;
        bm.music = d.soundReading?.music || '已分析';
        bm.sfxCount = d.soundReading?.effects?.length || 0;
        const highlights = [];
        for (let i = 1; i <= Math.min(d.shotFiles || 0, 6); i++) {
          const nn = String(i).padStart(2, '0');
          const imgP = path.join(r.refDir, 'shots', `${nn}-frames.jpg`);
          if (fs.existsSync(imgP)) {
            highlights.push({
              id: `s${nn}`,
              time: `Shot #${nn}`,
              stage: `分镜 #${nn}`,
              desc: 'popost 自动抽取关键帧接触表',
              thumb: `/media/imports/${path.relative(importsDir, imgP)}`
            });
          }
        }
        bm.shotHighlights = highlights;
        if (bm.describeCredits > 0) {
          db.ledger.spentCredits += bm.describeCredits;
          db.ledger.remainingCredits = Math.max(0, db.ledger.remainingCredits - bm.describeCredits);
          db.ledger.items.unshift({
            date: new Date().toISOString().slice(0, 10),
            item: `分镜拆解：${bm.title.slice(0, 24)} (popost video describe)`,
            credits: bm.describeCredits
          });
        }
        store.writeDb(db);
        return sendJson(res, 200, { ok: true, benchmark: bm });
      }

      if (pathname === '/api/popost/studio' && req.method === 'POST') {
        const body = await readBody(req);
        const info = await popost.launchStudio(body.projectDir);
        return sendJson(res, 200, { ok: true, ...info });
      }

      // 12. Static media & frontend
      if (pathname.startsWith('/media/imports/')) {
        const rel = pathname.slice('/media/imports/'.length);
        const target = path.resolve(importsDir, rel);
        if (!target.startsWith(path.resolve(importsDir))) { res.writeHead(403); return res.end('Forbidden'); }
        return serveFile(req, res, target);
      }

      const targetPath = pathname === '/' ? path.join(publicDir, 'index.html') : path.join(publicDir, pathname);
      const resolved = path.resolve(targetPath);
      if (!resolved.startsWith(path.resolve(publicDir))) { res.writeHead(403); return res.end('Forbidden'); }
      return serveFile(req, res, resolved);
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err.message || 'Internal error' });
    }
  });

  return { server, store, close: () => { if (schedulerTimer) clearInterval(schedulerTimer); server.close(); } };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { server } = createApp();
  server.listen(PORT, '127.0.0.1', () => {
    console.log(JSON.stringify({ ok: true, url: `http://127.0.0.1:${PORT}/`, dataDir: DATA_DIR }));
  });
}
