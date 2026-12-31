// Zero-dependency Official X API v2 Publisher (Node.js 22+ native crypto & fetch)
// Supports OAuth 1.0a User Context (API Key/Secret + Access Token/Secret)
// and OAuth 2.0 User Access Token (Bearer).
// Enforces draft -> preview (dry-run) -> explicit --confirm publish workflow
// with duplicate-post protection and automatic 1st-floor reply chaining (Thread).

import crypto from 'node:crypto';

const X_TWEETS_ENDPOINT = 'https://api.x.com/2/tweets';

export function percentEncode(str) {
  return encodeURIComponent(String(str))
    .replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

export function estimateXWeightedLength(text = '') {
  const s = String(text || '');
  // X counts every URL as 23 weighted chars
  const withoutUrls = s.replace(/https?:\/\/\S+/gi, () => 'x'.repeat(23));
  let weight = 0;
  for (const ch of withoutUrls) {
    const code = ch.codePointAt(0);
    // CJK, fullwidth, emoji count as 2; standard Latin/ASCII count as 1
    weight += code > 0x10ff ? 2 : 1;
  }
  return weight;
}

export function buildOAuth1Header({
  method,
  url,
  apiKey,
  apiSecret,
  accessToken,
  accessTokenSecret,
  nonce = crypto.randomBytes(16).toString('hex'),
  timestamp = String(Math.floor(Date.now() / 1000))
}) {
  const parsed = new URL(url);
  const baseUrl = `${parsed.origin}${parsed.pathname}`;

  const oauthParams = {
    oauth_consumer_key: apiKey,
    oauth_nonce: nonce,
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: timestamp,
    oauth_token: accessToken,
    oauth_version: '1.0'
  };

  const allParams = [];
  for (const [k, v] of parsed.searchParams.entries()) {
    allParams.push([percentEncode(k), percentEncode(v)]);
  }
  for (const [k, v] of Object.entries(oauthParams)) {
    allParams.push([percentEncode(k), percentEncode(v)]);
  }
  allParams.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));

  const paramString = allParams.map(([k, v]) => `${k}=${v}`).join('&');
  const signatureBase = [
    method.toUpperCase(),
    percentEncode(baseUrl),
    percentEncode(paramString)
  ].join('&');

  const signingKey = `${percentEncode(apiSecret)}&${percentEncode(accessTokenSecret)}`;
  const signature = crypto.createHmac('sha1', signingKey).update(signatureBase).digest('base64');

  const headerParams = { ...oauthParams, oauth_signature: signature };
  const headerStr = Object.keys(headerParams)
    .sort()
    .map(k => `${percentEncode(k)}="${percentEncode(headerParams[k])}"`)
    .join(', ');

  return `OAuth ${headerStr}`;
}

export function resolveXAuth(env = process.env) {
  const oauth2Token = String(env.X_OAUTH2_ACCESS_TOKEN || '').trim();
  const apiKey = String(env.X_API_KEY || env.TWITTER_API_KEY || '').trim();
  const apiSecret = String(env.X_API_SECRET || env.TWITTER_API_SECRET || '').trim();
  const accessToken = String(env.X_ACCESS_TOKEN || env.TWITTER_ACCESS_TOKEN || '').trim();
  const accessTokenSecret = String(env.X_ACCESS_TOKEN_SECRET || env.TWITTER_ACCESS_TOKEN_SECRET || '').trim();

  if (apiKey && apiSecret && accessToken && accessTokenSecret) {
    return {
      ready: true,
      mode: 'oauth1a',
      apiKey,
      apiSecret,
      accessToken,
      accessTokenSecret
    };
  }
  if (oauth2Token) {
    return {
      ready: true,
      mode: 'oauth2',
      oauth2Token
    };
  }
  return {
    ready: false,
    mode: 'none',
    missing: ['X_API_KEY', 'X_API_SECRET', 'X_ACCESS_TOKEN', 'X_ACCESS_TOKEN_SECRET']
  };
}

export async function postSingleTweet(payload, { auth, fetchImpl = fetch } = {}) {
  if (!auth?.ready) {
    throw new Error('未配置 X API 凭证：请设置 X_API_KEY / X_API_SECRET / X_ACCESS_TOKEN / X_ACCESS_TOKEN_SECRET（或 X_OAUTH2_ACCESS_TOKEN）');
  }
  const authorization = auth.mode === 'oauth1a'
    ? buildOAuth1Header({
        method: 'POST',
        url: X_TWEETS_ENDPOINT,
        apiKey: auth.apiKey,
        apiSecret: auth.apiSecret,
        accessToken: auth.accessToken,
        accessTokenSecret: auth.accessTokenSecret
      })
    : `Bearer ${auth.oauth2Token}`;

  const res = await fetchImpl(X_TWEETS_ENDPOINT, {
    method: 'POST',
    headers: {
      'Authorization': authorization,
      'Content-Type': 'application/json',
      'User-Agent': 'ViralRadarBot/1.0'
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000)
  });

  const rawText = await res.text();
  let json = null;
  try {
    json = JSON.parse(rawText);
  } catch {
    json = { raw: rawText };
  }

  if (!res.ok) {
    const detail = json?.detail || json?.title || json?.errors?.[0]?.message || rawText.slice(0, 240);
    throw new Error(`X API 发布失败 (HTTP ${res.status}): ${detail}`);
  }
  const tweetId = json?.data?.id;
  if (!tweetId) {
    throw new Error(`X API 未返回推文 ID: ${rawText.slice(0, 240)}`);
  }
  return {
    id: String(tweetId),
    text: json.data.text || payload.text,
    url: `https://x.com/i/web/status/${tweetId}`
  };
}

export function createXDraft(store, {
  text,
  replyText = '',
  quoteTweetId = '',
  sourceUrl = '',
  playbook = '',
  pipelineId = ''
}) {
  const cleanText = String(text || '').trim();
  const cleanReply = String(replyText || '').trim();
  if (!cleanText) {
    throw new Error('推文正文不能为空');
  }
  const state = store.readXDrafts();
  const seq = Number(state.seq || 0) + 1;
  const id = `xd_${String(seq).padStart(3, '0')}`;
  const now = new Date().toISOString();

  const draft = {
    id,
    status: 'pending',
    text: cleanText,
    weightedLength: estimateXWeightedLength(cleanText),
    replyText: cleanReply,
    replyWeightedLength: cleanReply ? estimateXWeightedLength(cleanReply) : 0,
    quoteTweetId: String(quoteTweetId || '').trim(),
    sourceUrl: String(sourceUrl || '').trim(),
    playbook: String(playbook || '').trim(),
    pipelineId: String(pipelineId || '').trim(),
    createdAt: now,
    updatedAt: now,
    publishedAt: null,
    tweetId: null,
    tweetUrl: null,
    replyTweetId: null,
    replyTweetUrl: null
  };

  state.seq = seq;
  state.items.unshift(draft);
  store.writeXDrafts(state);
  return draft;
}

export function listXDrafts(store, { includePublished = false } = {}) {
  const state = store.readXDrafts();
  return includePublished ? state.items : state.items.filter(d => d.status !== 'published');
}

export function deleteXDraft(store, draftId) {
  const state = store.readXDrafts();
  const idx = state.items.findIndex(d => d.id === draftId);
  if (idx === -1) throw new Error(`未找到草稿 ${draftId}`);
  if (state.items[idx].status === 'published') {
    throw new Error(`草稿 ${draftId} 已发布，禁止删除审计记录`);
  }
  const [removed] = state.items.splice(idx, 1);
  store.writeXDrafts(state);
  return removed;
}

export async function publishXDraft(store, draftId, {
  confirm = false,
  allowLong = false,
  env = process.env,
  fetchImpl = fetch
} = {}) {
  const state = store.readXDrafts();
  const draft = state.items.find(d => d.id === draftId);
  if (!draft) {
    throw new Error(`未找到草稿 ${draftId}`);
  }
  if (draft.status === 'published') {
    throw new Error(`草稿 ${draftId} 已于 ${draft.publishedAt} 发布（${draft.tweetUrl}），已拦截重复发送`);
  }

  const maxLen = allowLong ? 25000 : 280;
  const mainLen = estimateXWeightedLength(draft.text);
  const replyLen = draft.replyText ? estimateXWeightedLength(draft.replyText) : 0;
  const warnings = [];
  if (mainLen > maxLen) {
    warnings.push(`主帖加权长度 ${mainLen} 超出上限 ${maxLen}${allowLong ? '' : '（如为 X Premium 长帖账号，可加 --long）'}`);
  }
  if (replyLen > maxLen) {
    warnings.push(`一楼回复加权长度 ${replyLen} 超出上限 ${maxLen}`);
  }

  const auth = resolveXAuth(env);

  if (!confirm) {
    return {
      dryRun: true,
      draft,
      authReady: auth.ready,
      authMode: auth.mode,
      mainWeightedLength: mainLen,
      replyWeightedLength: replyLen,
      maxAllowedLength: maxLen,
      warnings
    };
  }

  if (warnings.length) {
    throw new Error(`发布校验未通过：${warnings.join('；')}`);
  }
  if (!auth.ready) {
    throw new Error(`未配置 X API 凭证（缺少 ${auth.missing.join(', ')}）`);
  }

  const mainPayload = { text: draft.text };
  if (draft.quoteTweetId) {
    mainPayload.quote_tweet_id = draft.quoteTweetId;
  }
  const mainRes = await postSingleTweet(mainPayload, { auth, fetchImpl });

  let replyRes = null;
  if (draft.replyText) {
    replyRes = await postSingleTweet({
      text: draft.replyText,
      reply: { in_reply_to_tweet_id: mainRes.id }
    }, { auth, fetchImpl });
  }

  const now = new Date().toISOString();
  draft.status = 'published';
  draft.publishedAt = now;
  draft.updatedAt = now;
  draft.tweetId = mainRes.id;
  draft.tweetUrl = mainRes.url;
  draft.replyTweetId = replyRes?.id || null;
  draft.replyTweetUrl = replyRes?.url || null;
  store.writeXDrafts(state);

  // Sync linked pipeline item stage to published if present
  if (draft.pipelineId) {
    const db = store.readDb();
    const task = (db.pipeline || []).find(t => t.id === draft.pipelineId);
    if (task) {
      task.stage = '已发布';
      task.publishedUrl = mainRes.url;
      task.updatedAt = now;
      store.writeDb(db);
    }
  }

  return {
    dryRun: false,
    draft,
    tweet: mainRes,
    replyTweet: replyRes
  };
}
