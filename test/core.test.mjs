import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { addUsdStrings, computeViralMetrics, mergeRadarSnapshot, radarToCsv } from '../lib/scoring.mjs';
import { parseXStatusUrl } from '../lib/fxtwitter.mjs';
import { estimateMonthlyCadenceUsd, estimateScanUsd, normalizeGlasserPayload } from '../lib/glasser-adapter.mjs';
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

test('parseXStatusUrl parses x.com, twitter.com and raw status id', () => {
  assert.deepEqual(parseXStatusUrl('https://x.com/GeekCatX/status/2133515477662253513'), {
    screenName: 'GeekCatX',
    statusId: '2133515477662253513'
  });
  assert.deepEqual(parseXStatusUrl('2133515477662253513'), {
    screenName: 'i',
    statusId: '2133515477662253513'
  });
  assert.equal(parseXStatusUrl('https://example.com/nope'), null);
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
