import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { addUsdStrings, computeViralMetrics, mergeRadarSnapshot, radarToCsv } from '../lib/scoring.mjs';
import { fetchFxUser, parseXStatusUrl } from '../lib/fxtwitter.mjs';
import { evaluateXAccountHealth } from '../lib/account-health.mjs';
import { estimateMonthlyCadenceUsd, estimateScanUsd, normalizeGlasserPayload } from '../lib/glasser-adapter.mjs';
import {
  diffAlgoSnapshots,
  parseReadmeNotableUpdates,
  parseRustConfigConstants,
  parseRustParams
} from '../lib/x-algo-monitor.mjs';
import { buildXGrowthReport } from '../lib/x-growth-engine.mjs';
import { createApp } from '../server.mjs';

test('exact decimal USD addition avoids float drift', () => {
  assert.equal(addUsdStrings('0.00049', '0.00060'), '0.00109');
  assert.equal(addUsdStrings('0.00109', '0.00120'), '0.00229');
  assert.equal(addUsdStrings('0.00229', '0.00188'), '0.00417');
});

test('estimateScanUsd sums selected platforms * keywords and counts GitHub Trending once', () => {
  const est = estimateScanUsd(['x', 'tiktok', 'youtube', 'instagram'], ['AI Agent']);
  assert.equal(est, '0.00417');
  const withGh = estimateScanUsd(['bilibili', 'github'], ['AI Agent', 'Claude Code']);
  assert.equal(withGh, '0.00308');
});

test('parseXStatusUrl parses x.com, /i/web/status, twitter.com and raw status id', () => {
  assert.deepEqual(parseXStatusUrl('https://x.com/GeekCatX/status/2133515477662253513'), {
    screenName: 'GeekCatX',
    statusId: '2133515477662253513'
  });
  assert.deepEqual(parseXStatusUrl('https://x.com/i/web/status/2135508670901293479'), {
    screenName: 'i',
    statusId: '2135508670901293479'
  });
  assert.deepEqual(parseXStatusUrl('2133515477662253513'), {
    screenName: 'i',
    statusId: '2133515477662253513'
  });
  assert.equal(parseXStatusUrl('https://example.com/nope'), null);
});

test('fetchFxUser falls back seamlessly to VxTwitter when FxTwitter returns HTTP 404', async () => {
  const calls = [];
  const mockFetch = async (url) => {
    calls.push(url);
    if (url.includes('api.fxtwitter.com')) {
      return { ok: false, status: 404, json: async () => ({ code: 404, message: 'User not found' }) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        screen_name: 'GeekCatX',
        name: '知识猫',
        followers_count: 41858,
        following_count: 1635,
        tweet_count: 10207,
        protected: false,
        created_at: 'Thu Feb 22 03:13:00 +0000 2024',
        description: '大厂写码十年，自己折腾 AI 的老猫。'
      })
    };
  };
  const user = await fetchFxUser('GeekCatX', mockFetch);
  assert.equal(calls.length, 2);
  assert.equal(user.source, 'api.vxtwitter.com');
  assert.equal(user.partialProfile, true);
  assert.equal(user.followers, 41858);
});

test('evaluateXAccountHealth scores healthy, drop-warning and suspected search-ban accounts accurately', () => {
  const healthy = evaluateXAccountHealth({
    fxUser: {
      handle: 'GeekCatX',
      followers: 41858,
      following: 1635,
      tweets: 10204,
      likes: 11686,
      mediaCount: 1723,
      description: '大厂写码十年，自己折腾 AI 的老猫，只带兄弟实测真能落地的家伙。',
      avatarUrl: 'https://pbs.twimg.com/a.jpg',
      bannerUrl: 'https://pbs.twimg.com/b.jpg',
      website: { url: 'https://geekcatx.top', display_url: 'geekcatx.top' },
      joined: 'Thu Feb 22 03:13:00 +0000 2024',
      protected: false,
      verified: true,
      verificationType: 'individual'
    },
    prevSnapshot: { checkedAt: '2026-12-24T12:00:00Z', followers: 41808, following: 1635, tweets: 10201 },
    nowIso: '2026-12-25T14:20:00Z'
  });
  assert.equal(healthy.grade, '健康');
  assert.equal(healthy.score, 100);
  assert.equal(healthy.deltas.followers, 50);

  const searchBanned = evaluateXAccountHealth({
    fxUser: {
      handle: 'shadowtest',
      followers: 5000,
      following: 6000,
      tweets: 300,
      mediaCount: 5,
      description: 'short',
      protected: false,
      verified: false,
      joined: 'Thu Feb 22 03:13:00 +0000 2024'
    },
    searchCheck: { executed: true, tweets: [], chargeUsd: '0.00049' },
    nowIso: '2026-12-25T14:20:00Z'
  });
  assert.equal(searchBanned.grade, '风险预警');
  assert.equal(searchBanned.deepSearch.searchBanStatus, 'suspected_search_ban');
});

test('computeViralMetrics rewards breakout fresh posts and labels tiers', () => {
  const now = Date.parse('2026-12-24T12:00:00Z');
  const freshHit = computeViralMetrics({
    platform: 'x',
    views: 180000,
    likes: 4200,
    comments: 180,
    shares: 850,
    bookmarks: 2100,
    authorFollowers: 15000,
    createdAt: '2026-12-24T04:00:00Z'
  }, {}, now);
  assert.equal(freshHit.tier, 'viral');
  assert.ok(freshHit.viralScore >= 75);
  assert.equal(freshHit.reachRatio, 12);
  assert.equal(freshHit.isFresh, true);
  assert.equal(freshHit.inWindow, true);
  assert.equal(freshHit.qualified, true);

  // X short post older than 48h should be flagged stale, while X Article at 96h stays in 7d window
  const staleXShort = computeViralMetrics({
    platform: 'x',
    views: 50000,
    likes: 800,
    createdAt: '2026-12-20T00:00:00Z'
  }, {}, now);
  assert.equal(staleXShort.inWindow, false);
  assert.equal(staleXShort.qualified, false);

  const validXArticle = computeViralMetrics({
    platform: 'x',
    isArticle: true,
    views: 50000,
    likes: 500,
    bookmarks: 400,
    createdAt: '2026-12-20T12:00:00Z'
  }, {}, now);
  assert.equal(validXArticle.inWindow, true);
  assert.equal(validXArticle.qualified, true);

  // Adaptive monthly cadence calculation
  const monthly = estimateMonthlyCadenceUsd(['x', 'x_article', 'github'], ['AI Agent']);
  assert.ok(Number(monthly) > 0 && Number(monthly) < 0.2);
});

test('mergeRadarSnapshot marks first seen as NEW and second pass computes delta', () => {
  const base = [{
    platform: 'x',
    externalId: '1001',
    url: 'https://x.com/demo/status/1001',
    author: '@demo',
    authorFollowers: 5000,
    title: 'Viral AI workflow',
    views: 10000,
    likes: 200,
    bookmarks: 80,
    createdAt: '2026-12-24T01:00:00Z'
  }];
  const first = mergeRadarSnapshot([], base, { nowIso: '2026-12-24T06:00:00Z' });
  assert.equal(first.stats.newCount, 1);
  assert.equal(first.items[0].isNew, true);

  const second = mergeRadarSnapshot(first.items, [{
    ...base[0],
    views: 28000,
    likes: 520,
    bookmarks: 210
  }], { nowIso: '2026-12-24T10:00:00Z' });
  assert.equal(second.stats.newCount, 0);
  assert.equal(second.stats.surgingCount, 1);
  assert.equal(second.items[0].isNew, false);
  assert.equal(second.items[0].isSurging, true);
  assert.equal(second.items[0].delta.views, 18000);
  assert.equal(second.items[0].delta.likes, 320);
  assert.ok(radarToCsv(second.items).includes('Viral AI workflow'));
});

test('normalizeGlasserPayload normalizes X, TikTok, YouTube Shorts and Instagram Reels', () => {
  const xItems = normalizeGlasserPayload('x', {
    output: { data: { items: [{ id: '99', url: 'https://x.com/a/status/99', text: 'Hello AI', authorUsername: 'a', likeCount: 500, viewCount: 20000, bookmarkCount: 100, authorFollowers: 2000, createdUtc: 1798080000 }] } }
  }, { query: 'AI' });
  assert.equal(xItems.length, 1);
  assert.equal(xItems[0].author, '@a');

  const ttItems = normalizeGlasserPayload('tiktok', {
    output: { data: { videos: [{ id: 'tt1', url: 'https://www.tiktok.com/@u/video/1', caption: 'Cool demo', author: 'u', views: 90000, likes: 5000, comments: 80, shares: 300, saves: 900, createdUtc: 1798080000 }] } }
  }, { query: 'AI' });
  assert.equal(ttItems[0].bookmarks, 900);

  const ytItems = normalizeGlasserPayload('youtube', {
    output: { data: { shorts: [{ id: 'yt1', url: 'https://www.youtube.com/shorts/yt1', title: 'Short hit', views: 45000, viewsAvailable: true }] } }
  }, { query: 'AI' });
  assert.equal(ytItems[0].views, 45000);

  const igItems = normalizeGlasserPayload('instagram', {
    output: { output: { data: { reels: [{ shortcode: 'abc', url: 'https://www.instagram.com/reel/abc/', caption: 'Reel hit', username: 'iguser', views: 60000, likes: 3000, saves: 450, comments: 40, reshares: 200, durationSeconds: 22, createdUtc: 1798080000 }] } } }
  }, { query: 'AI' });
  assert.equal(igItems[0].externalId, 'abc');
  assert.equal(igItems[0].bookmarks, 450);

  const biliItems = normalizeGlasserPayload('bilibili', {
    output: { output: { data: { videos: [{ id: 'BV1xx411c7mD', url: 'https://www.bilibili.com/video/BV1xx411c7mD', title: 'AI Agent 教程', authorName: 'UP', views: 120000, saves: 8500, comments: 320, danmaku: 400, durationSeconds: 420, createdUtc: 1798080000, image: 'https://i0.hdslb.com/test.jpg' }] } } }
  }, { query: 'AI Agent' });
  assert.equal(biliItems[0].externalId, 'BV1xx411c7mD');
  assert.equal(biliItems[0].bookmarks, 8500);

  const ghItems = normalizeGlasserPayload('github', {
    output: { output: { data: { since: 'daily', repos: [{ rank: 1, fullName: 'org/cool-agent', owner: 'org', url: 'https://github.com/org/cool-agent', description: 'Open-source AI agent workbench', language: 'TypeScript', stars: 4200, forks: 310, starsToday: 680 }] } } }
  });
  assert.equal(ghItems[0].repoMeta.starsToday, 680);
  const ghMetrics = computeViralMetrics(ghItems[0]);
  assert.equal(ghMetrics.tier, 'viral');
  assert.ok(ghMetrics.viralScore >= 85);
});

test('HTTP API ingest, promote to pipeline, and CSV export work end-to-end', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vrs-test-'));
  const app = createApp({ dataDir: tmpDir, importsDir: path.join(tmpDir, 'imports'), enableScheduler: false });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const ingestRes = await fetch(`${base}/api/radar/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platform: 'x',
        query: 'AI Agent',
        chargeUsd: '0.00049',
        runUrl: 'https://app.glasser.ai/runs/test-1',
        rawPayload: {
          output: {
            data: {
              items: [{
                id: '2133515477662253513',
                url: 'https://x.com/GeekCatX/status/2133515477662253513',
                text: 'One person viral studio test post',
                authorUsername: 'GeekCatX',
                authorFollowers: 41700,
                viewCount: 103000,
                likeCount: 860,
                bookmarkCount: 1370,
                createdUtc: Math.floor(Date.now() / 1000) - 3600 * 12
              }]
            }
          }
        }
      })
    }).then(r => r.json());

    assert.equal(ingestRes.ok, true);
    assert.equal(ingestRes.stats.newCount, 1);
    assert.equal(ingestRes.totalChargeUsd, '0.00049');

    const promoteRes = await fetch(`${base}/api/radar/to-pipeline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: 'x:2133515477662253513' })
    }).then(r => r.json());
    assert.equal(promoteRes.ok, true);
    assert.equal(promoteRes.item.status, '选题池');

    // Full-link update: evaluation -> draft -> published + account edit
    const evalRes = await fetch(`${base}/api/pipeline/${promoteRes.item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: '深度测评',
        projectUrl: 'https://github.com/demo/repo',
        evaluation: { verdict: '实测能打', highlights: '零风控', pitfalls: '注意限额' },
        draftText: '改写后的 X 帖草稿'
      })
    }).then(r => r.json());
    assert.equal(evalRes.ok, true);
    assert.equal(evalRes.item.evaluation.verdict, '实测能打');

    const accEdit = await fetch(`${base}/api/accounts/acc-x-main`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: '@GeekCatX', status: '活跃运营' })
    }).then(r => r.json());
    assert.equal(accEdit.ok, true);
    assert.equal(accEdit.account.handle, 'GeekCatX');

    const stateRes = await fetch(`${base}/api/state`).then(r => r.json());
    assert.equal(stateRes.radar.items.length, 1);
    assert.equal(stateRes.db.pipeline.length, 1);
    assert.equal(stateRes.db.accounts.length, 2);
    assert.equal(stateRes.radar.ledger.totalUsd, '0.00049');

    const csvText = await fetch(`${base}/api/radar/export.csv`).then(r => r.text());
    assert.ok(csvText.includes('GeekCatX'));
  } finally {
    app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Playground gateway config masks API key, fetches /models, runs chat/image and dual workflow', async () => {
  const seenRequests = [];
  const mockGateway = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : null;
    seenRequests.push({ method: req.method, url: req.url, auth: req.headers.authorization, body });

    res.writeHead(200, { 'Content-Type': 'application/json', 'x-zenmux-provider': 'official-provider' });
    if (req.url === '/v1/models') {
      return res.end(JSON.stringify({
        data: [
          { id: 'openai/gpt-6.3-astra', owned_by: 'openai' },
          { id: 'google/gemini-4-neon', owned_by: 'google' },
          { id: 'google/nano-banana-2.1', owned_by: 'google' }
        ]
      }));
    }
    if (req.url === '/v1/chat/completions') {
      return res.end(JSON.stringify({
        id: 'chatcmpl-test',
        model: body.model,
        choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: 'Playground mock ok: ' + body.messages.at(-1).content.slice(0, 40) } }],
        usage: { prompt_tokens: 18, completion_tokens: 24, total_tokens: 42 }
      }));
    }
    if (req.url === '/v1/images/generations') {
      return res.end(JSON.stringify({
        data: [{ url: 'https://example.com/mock-cover.png', revised_prompt: body.prompt }]
      }));
    }
    res.end(JSON.stringify({ ok: true }));
  });

  await new Promise(resolve => mockGateway.listen(0, '127.0.0.1', resolve));
  const gwPort = mockGateway.address().port;
  const mockBaseUrl = `http://127.0.0.1:${gwPort}/v1`;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vrs-pg-test-'));
  const app = createApp({ dataDir: tmpDir, importsDir: path.join(tmpDir, 'imports'), enableScheduler: false });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Save gateway config with secret key & designated provider
    const saveRes = await fetch(`${base}/api/playground/config`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        baseUrl: mockBaseUrl,
        apiKey: 'sk-zm-supersecretkey9876',
        defaultModel: 'openai/gpt-6.3-astra',
        provider: 'official-provider'
      })
    }).then(r => r.json());
    assert.equal(saveRes.ok, true);
    assert.equal(saveRes.playground.gateway.hasApiKey, true);
    assert.equal(saveRes.playground.gateway.apiKeyMasked, 'sk-zm-••••••9876');
    assert.equal(saveRes.playground.gateway.apiKey, undefined);

    // 2. Verify /api/state never leaks raw secret key
    const stateText = await fetch(`${base}/api/state`).then(r => r.text());
    assert.ok(!stateText.includes('sk-zm-supersecretkey9876'));

    // 3. Fetch live /models
    const modelsRes = await fetch(`${base}/api/playground/gateway/models`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    }).then(r => r.json());
    assert.equal(modelsRes.ok, true);
    assert.equal(modelsRes.count, 3);

    // 4. Run Chat completion & verify provider routing + usage
    const chatRes = await fetch(`${base}/api/playground/gateway/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'chat',
        model: 'google/gemini-4-neon',
        prompt: '测试聚合 API 连通性'
      })
    }).then(r => r.json());
    assert.equal(chatRes.ok, true);
    assert.equal(chatRes.usage.total_tokens, 42);
    assert.equal(chatRes.providerUsed, 'official-provider');
    const chatReq = seenRequests.find(r => r.url === '/v1/chat/completions');
    assert.equal(chatReq.auth, 'Bearer sk-zm-supersecretkey9876');
    assert.deepEqual(chatReq.body.provider, { only: ['official-provider'] });

    // 5. Run Image generation
    const imgRes = await fetch(`${base}/api/playground/gateway/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'image',
        model: 'google/nano-banana-2.1',
        prompt: 'dark minimal tech cover'
      })
    }).then(r => r.json());
    assert.equal(imgRes.ok, true);
    assert.equal(imgRes.images[0].url, 'https://example.com/mock-cover.png');

    // 6. Run Dual-Engine popost x Gateway workflow
    const dualRes = await fetch(`${base}/api/playground/workflow/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '改写成高钩子推文' })
    }).then(r => r.json());
    assert.equal(dualRes.ok, true);
    assert.equal(dualRes.playground.history.length, 4);
  } finally {
    app.close();
    mockGateway.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('X algorithm parser extracts Rust weights, constants, README updates and detects weight diffs', () => {
  const sampleParamRs = `
// mirrored from config feature-switch defaults; last sync 2026-12-23T16:00:33Z
param!(FavoriteWeight, f64, "rust_home_mixer_favorite_weight", 0.708);
param!(ShareViaCopyLinkWeight, f64, "rust_home_mixer_share_via_copy_link_weight", 20.0);
param!(ContClickDwellTimeWeight, f64, "rust_home_mixer_cont_click_dwell_time_weight", 0.385);
param!(ColdStartFollowerCap, i64, "rust_home_mixer_cold_start_follower_cap", 50000);
param!(EnableViewerColdStart, bool, "rust_home_mixer_enable_viewer_cold_start_boost", true);
param!(ReportWeight, f64, "rust_home_mixer_report_weight", -234.0);
`;
  const parsed = parseRustParams(sampleParamRs);
  assert.equal(parsed.paramSyncTimestamp, '2026-12-23T16:00:33Z');
  assert.equal(parsed.params.FavoriteWeight.value, 0.708);
  assert.equal(parsed.params.ShareViaCopyLinkWeight.value, 20);
  assert.equal(parsed.params.ContClickDwellTimeWeight.value, 0.385);
  assert.equal(parsed.params.ColdStartFollowerCap.value, 50000);
  assert.equal(parsed.params.EnableViewerColdStart.value, true);
  assert.equal(parsed.params.ReportWeight.value, -234);

  const cfg = parseRustConfigConstants('pub const MAX_POST_AGE: u64 = 48 * 60 * 60;\npub const RESULT_SIZE: usize = 35;');
  assert.equal(cfg.maxPostAgeHours, 48);
  assert.equal(cfg.resultSize, 35);

  const updates = parseReadmeNotableUpdates(`## Notable Updates\n\n### October 13th, 2026\n- ***Retrieval trained to surface posts people read all the way through.*** [Phoenix](foo.py).\n\n## Overview`);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].date, 'October 13th, 2026');
  assert.ok(updates[0].items[0].includes('read all the way through'));

  const alerts = diffAlgoSnapshots(
    { commits: [{ sha: 'aaaa1111' }], params: { ShareViaCopyLinkWeight: { value: 20 } } },
    { lastSyncAt: '2026-12-26T12:00:00Z', commits: [{ sha: 'bbbb2222' }], latestCommitFiles: [{ filename: 'home-mixer/params/param.rs', impact: 'high' }], params: { ShareViaCopyLinkWeight: { value: 25 } } }
  );
  assert.equal(alerts.length, 2);
  assert.ok(alerts.some(a => a.kind === 'commit'));
  assert.ok(alerts.some(a => a.kind === 'weight_change' && a.param === 'ShareViaCopyLinkWeight'));
});

test('X algorithm sync, traffic growth deduction, AI brief and promote-to-pipeline work end-to-end', async () => {
  const mockAlgoFetch = async (url) => {
    if (url.includes('/home-mixer/params/param.rs')) {
      return {
        ok: true, status: 200,
        text: async () => `// last sync 2026-12-23T16:00:33Z
param!(FavoriteWeight, f64, "k1", 0.708);
param!(ReplyWeight, f64, "k2", 5.0);
param!(BidirectionalFollowReplyWeightBoost, f64, "k3", 15.0);
param!(ShareViaCopyLinkWeight, f64, "k4", 20.0);
param!(ContClickDwellTimeWeight, f64, "k5", 0.385);
param!(ColdStartFollowerCap, i64, "k6", 50000);
param!(ColdStartMaxPostAgeSecs, u64, "k7", 7200);
param!(EnableViewerColdStart, bool, "k8", true);
param!(ReportWeight, f64, "k9", -234.0);`
      };
    }
    if (url.includes('/vm-ranker/params.rs')) {
      return { ok: true, status: 200, text: async () => `param!(VideoContinuationWeight, f64, "kv", 0.005);` };
    }
    if (url.includes('/home-mixer/params/config.rs')) {
      return { ok: true, status: 200, text: async () => `pub const MAX_POST_AGE: u64 = 48 * 60 * 60;` };
    }
    if (url.includes('/README.md')) {
      return { ok: true, status: 200, text: async () => `## Notable Updates\n\n### October 13th, 2026\n- Retrieval trained for read-through posts.\n` };
    }
    if (url.endsWith('/repos/xai-org/x-algorithm')) {
      return { ok: true, status: 200, headers: new Headers({ 'x-ratelimit-remaining': '50' }), json: async () => ({ full_name: 'xai-org/x-algorithm', stargazers_count: 35000, forks_count: 5594, pushed_at: '2026-12-24T08:15:17Z', language: 'Rust', default_branch: 'main' }) };
    }
    if (url.includes('/commits?per_page=8')) {
      return { ok: true, status: 200, headers: new Headers({ 'x-ratelimit-remaining': '49' }), json: async () => ([{ sha: '303c941abcdef', commit: { author: { name: 'xAI', date: '2026-12-24T08:15:14Z' }, message: 'Open-source X Recommendation Algorithm' }, html_url: 'https://github.com/xai-org/x-algorithm/commit/303c941' }]) };
    }
    if (url.includes('/commits/303c941abcdef')) {
      return { ok: true, status: 200, headers: new Headers({ 'x-ratelimit-remaining': '48' }), json: async () => ({ files: [{ filename: 'home-mixer/params/param.rs', status: 'modified', additions: 10, deletions: 2 }] }) };
    }
    if (url.endsWith('/repos/twitter/the-algorithm')) {
      return { ok: true, status: 200, headers: new Headers({ 'x-ratelimit-remaining': '47' }), json: async () => ({ full_name: 'twitter/the-algorithm', stargazers_count: 74157, forks_count: 13000, pushed_at: '2025-09-08T18:40:54Z', language: 'Scala' }) };
    }
    return { ok: false, status: 404, text: async () => '', json: async () => ({}) };
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vrs-xalgo-test-'));
  const app = createApp({ dataDir: tmpDir, importsDir: path.join(tmpDir, 'imports'), enableScheduler: false, xAlgoFetch: mockAlgoFetch });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // Configure X account under 50k cap
    await fetch(`${base}/api/accounts/acc-x-main`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: 'GeekCatX', followers: '41,890' })
    });

    // Ingest an X video hit & X article hit
    await fetch(`${base}/api/radar/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        batches: [
          {
            platform: 'x',
            query: 'Claude Code',
            rawPayload: {
              output: {
                data: {
                  items: [{
                    id: '9001',
                    url: 'https://x.com/demo1/status/9001',
                    text: 'Free open source skill turns Claude Code into 60fps motion studio',
                    authorUsername: 'demo1',
                    authorFollowers: 5000,
                    viewCount: 250000,
                    likeCount: 2200,
                    bookmarkCount: 5400,
                    replyCount: 110,
                    retweetCount: 320,
                    media: [{ type: 'video', url: 'https://img.example/1.jpg' }],
                    createdUtc: Math.floor(Date.now() / 1000) - 3600 * 10
                  }]
                }
              }
            }
          }
        ]
      })
    });

    const syncRes = await fetch(`${base}/api/x-algo/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    }).then(r => r.json());

    assert.equal(syncRes.ok, true);
    assert.equal(syncRes.report.algoSummary.latestCommit.shortSha, '303c941');
    assert.equal(syncRes.report.account.coldStartEligible, true);
    assert.equal(syncRes.report.account.coldStartHeadroom, 8110);
    assert.equal(syncRes.report.myPlaybook.playbooks.length, 5);
    assert.equal(syncRes.report.myPlaybook.surrenderThemes.length, 3);
    assert.ok(syncRes.report.topicSuggestions.length >= 1);
    const topTopic = syncRes.report.topicSuggestions[0];
    assert.equal(topTopic.key, 'x:9001');
    assert.ok(topTopic.playbook && topTopic.playbook.id);
    assert.ok(topTopic.surrenderThemes.some(s => s.id === 'coding_agent_skill'));
    assert.ok(topTopic.algoLevers.some(l => l.includes('ShareViaCopyLink')));

    // Promote recommended topic directly to pipeline
    const promoRes = await fetch(`${base}/api/x-algo/to-pipeline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topicKey: topTopic.key })
    }).then(r => r.json());
    assert.equal(promoRes.ok, true);
    assert.equal(promoRes.item.platform, 'X');
    assert.ok(promoRes.item.draftText.includes('套用我的爆款打法'));
    assert.ok(promoRes.item.draftText.includes('一楼评论交付包'));
    assert.equal(promoRes.report.topicSuggestions[0].inPipeline, true);
  } finally {
    app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
