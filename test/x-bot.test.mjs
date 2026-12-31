import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createStore, resolveDataDir } from '../lib/store.mjs';
import {
  buildOAuth1Header,
  createXDraft,
  deleteXDraft,
  estimateXWeightedLength,
  listXDrafts,
  publishXDraft
} from '../lib/x-publisher.mjs';

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'viral-radar-xbot-'));
}

test('resolveDataDir respects VIRAL_RADAR_DATA_DIR and expands tilde', () => {
  const fallback = '/tmp/fallback';
  assert.equal(resolveDataDir(fallback, {}), fallback);
  assert.equal(
    resolveDataDir(fallback, { VIRAL_RADAR_DATA_DIR: '~/my-radar-data' }),
    path.join(os.homedir(), 'my-radar-data')
  );
});

test('estimateXWeightedLength counts CJK as 2, ASCII as 1, and URLs as 23', () => {
  assert.equal(estimateXWeightedLength('hello'), 5);
  assert.equal(estimateXWeightedLength('大唐'), 4);
  assert.equal(estimateXWeightedLength('看这里 https://github.com/gnipbao/viral-radar-studio'), 6 + 1 + 23);
});

test('buildOAuth1Header produces deterministic HMAC-SHA1 Authorization header', () => {
  const header = buildOAuth1Header({
    method: 'POST',
    url: 'https://api.x.com/2/tweets',
    apiKey: 'ck_test',
    apiSecret: 'cs_test',
    accessToken: 'at_test',
    accessTokenSecret: 'as_test',
    nonce: 'fixednonce123',
    timestamp: '1700000000'
  });
  assert.ok(header.startsWith('OAuth '));
  assert.ok(header.includes('oauth_consumer_key="ck_test"'));
  assert.ok(header.includes('oauth_token="at_test"'));
  assert.ok(header.includes('oauth_signature_method="HMAC-SHA1"'));
  assert.ok(header.includes('oauth_signature="'));
});

test('X draft workflow: dry-run preview, confirmed thread publish, pipeline sync, and duplicate guard', async () => {
  const dir = makeTempDir();
  const store = createStore(dir);

  // Seed a linked pipeline item
  const db = store.readDb();
  db.pipeline.push({ id: 'pipe-1', title: '测试选题', stage: '改写成稿' });
  store.writeDb(db);

  const draft = createXDraft(store, {
    text: '实测：把爆款雷达改成 Orca Bot 模式，效率提升明显。',
    replyText: '开源仓库与接入步骤放一楼：https://github.com/gnipbao/viral-radar-studio',
    pipelineId: 'pipe-1'
  });
  assert.equal(draft.id, 'xd_001');
  assert.equal(listXDrafts(store).length, 1);

  // 1. Dry-run must not call fetch
  let fetchCalled = 0;
  const preview = await publishXDraft(store, draft.id, {
    confirm: false,
    env: {},
    fetchImpl: async () => {
      fetchCalled++;
      throw new Error('should not be called');
    }
  });
  assert.equal(preview.dryRun, true);
  assert.equal(preview.warnings.length, 0);
  assert.equal(fetchCalled, 0);

  // 2. Confirmed publish chains main tweet + 1st-floor reply
  const sentPayloads = [];
  const fakeEnv = {
    X_API_KEY: 'k',
    X_API_SECRET: 's',
    X_ACCESS_TOKEN: 't',
    X_ACCESS_TOKEN_SECRET: 'ts'
  };
  let seqId = 100001;
  const fakeFetch = async (url, opts) => {
    assert.equal(url, 'https://api.x.com/2/tweets');
    assert.ok(opts.headers.Authorization.startsWith('OAuth '));
    const body = JSON.parse(opts.body);
    sentPayloads.push(body);
    const id = String(seqId++);
    return {
      ok: true,
      status: 201,
      text: async () => JSON.stringify({ data: { id, text: body.text } })
    };
  };

  const pub = await publishXDraft(store, draft.id, {
    confirm: true,
    env: fakeEnv,
    fetchImpl: fakeFetch
  });
  assert.equal(pub.dryRun, false);
  assert.equal(sentPayloads.length, 2);
  assert.equal(sentPayloads[1].reply.in_reply_to_tweet_id, '100001');
  assert.equal(pub.tweet.id, '100001');
  assert.equal(pub.replyTweet.id, '100002');

  // Linked pipeline item updated to 已发布
  const dbAfter = store.readDb();
  assert.equal(dbAfter.pipeline[0].stage, '已发布');
  assert.equal(dbAfter.pipeline[0].publishedUrl, 'https://x.com/i/web/status/100001');

  // 3. Duplicate publish and delete of published audit record must be rejected
  await assert.rejects(
    () => publishXDraft(store, draft.id, { confirm: true, env: fakeEnv, fetchImpl: fakeFetch }),
    /拦截重复发送/
  );
  assert.throws(() => deleteXDraft(store, draft.id), /禁止删除审计记录/);

  fs.rmSync(dir, { recursive: true, force: true });
});

test('bot-cli.mjs smoke test: status, draft create/list, dry-run publish, keywords config', () => {
  const dir = makeTempDir();
  const env = { ...process.env, VIRAL_RADAR_DATA_DIR: dir };
  const cli = path.resolve('scripts/bot-cli.mjs');

  const statusOut = JSON.parse(execFileSync('node', [cli, 'x', 'status', '--json'], { env, encoding: 'utf8' }));
  assert.equal(statusOut.dataDir, dir);

  const created = JSON.parse(execFileSync('node', [
    cli, 'x', 'draft', 'create',
    '--text', '第一条 Orca Bot 测试推文',
    '--reply', '一楼补充说明',
    '--json'
  ], { env, encoding: 'utf8' }));
  assert.equal(created.id, 'xd_001');

  const preview = JSON.parse(execFileSync('node', [
    cli, 'x', 'publish', 'xd_001', '--json'
  ], { env, encoding: 'utf8' }));
  assert.equal(preview.dryRun, true);

  const kwRes = JSON.parse(execFileSync('node', [
    cli, 'config', 'keywords', 'add', 'Seedance', '--json'
  ], { env, encoding: 'utf8' }));
  assert.ok(kwRes.keywords.includes('Seedance'));

  fs.rmSync(dir, { recursive: true, force: true });
});
