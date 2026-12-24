// Zero-Risk, Zero-Auth FxTwitter Client (api.fxtwitter.com)
// Used to enrich X posts & X Articles with fresh metrics (views, likes, bookmarks,
// article title/preview, author followers, media) and re-check velocity at $0 cost.

export function parseXStatusUrl(input) {
  const str = String(input || '').trim();
  const m = str.match(/(?:x\.com|twitter\.com|fxtwitter\.com|vxtwitter\.com)\/([A-Za-z0-9_]+)\/status\/(\d+)/i);
  if (m) return { screenName: m[1], statusId: m[2] };
  const idOnly = str.match(/^(\d{15,22})$/);
  if (idOnly) return { screenName: 'i', statusId: idOnly[1] };
  return null;
}

export async function fetchFxTweet(urlOrId, fetchImpl = fetch) {
  const parsed = parseXStatusUrl(urlOrId);
  if (!parsed) {
    throw new Error('请输入有效的 X / Twitter 帖子链接（例如 https://x.com/user/status/123...）');
  }
  const apiUrl = `https://api.fxtwitter.com/${encodeURIComponent(parsed.screenName)}/status/${parsed.statusId}`;
  const res = await fetchImpl(apiUrl, {
    headers: {
      'User-Agent': 'ViralRadarStudio/1.0 (+https://github.com/gnipbao)',
      'Accept': 'application/json'
    },
    signal: AbortSignal.timeout(15000)
  });

  if (!res.ok) {
    throw new Error(`FxTwitter 返回 HTTP ${res.status}`);
  }
  const data = await res.json();
  if (data?.code !== 200 || !data?.tweet) {
    throw new Error(data?.message || 'FxTwitter 未返回推文数据');
  }

  const t = data.tweet;
  const author = t.author || {};
  const article = t.article || null;
  const mediaAll = t.media?.all || [];
  const firstPhoto = mediaAll.find(m => m.type === 'photo' || m.type === 'video');
  const coverUrl = article?.cover_media?.media_info?.original_img_url
    || firstPhoto?.thumbnail_url
    || firstPhoto?.url
    || '';

  return {
    platform: 'x',
    externalId: String(t.id || parsed.statusId),
    url: t.url || `https://x.com/${author.screen_name || parsed.screenName}/status/${parsed.statusId}`,
    author: author.screen_name ? `@${author.screen_name}` : `@${parsed.screenName}`,
    authorName: author.name || author.screen_name || parsed.screenName,
    authorFollowers: Number(author.followers || 0),
    title: article?.title || (t.text || '').split('\n')[0].slice(0, 120),
    text: article?.preview_text || t.text || '',
    isArticle: Boolean(article),
    articleTitle: article?.title || null,
    articlePreview: article?.preview_text || null,
    views: Number(t.views || 0),
    likes: Number(t.likes || 0),
    comments: Number(t.replies || 0),
    shares: Number(t.retweets || 0),
    bookmarks: Number(t.bookmarks || 0),
    createdAt: t.created_at ? new Date(t.created_at).toISOString() : null,
    coverUrl,
    mediaCount: mediaAll.length,
    fxEnriched: {
      fetchedAt: new Date().toISOString(),
      source: 'api.fxtwitter.com',
      costUsd: '0.00',
      isArticle: Boolean(article),
      lang: t.lang || null
    }
  };
}

export async function fetchFxUser(handleOrUrl, fetchImpl = fetch) {
  const raw = String(handleOrUrl || '').trim();
  const m = raw.match(/(?:x\.com|twitter\.com)\/([A-Za-z0-9_]+)/i);
  const handle = (m ? m[1] : raw.replace(/^@/, '')).trim();
  if (!handle || !/^[A-Za-z0-9_]{1,30}$/.test(handle)) {
    throw new Error('请输入有效的 X 用户名（例如 GeekCatX）或主页链接');
  }
  const apiUrl = `https://api.fxtwitter.com/${encodeURIComponent(handle)}`;
  const res = await fetchImpl(apiUrl, {
    headers: {
      'User-Agent': 'ViralRadarStudio/1.0',
      'Accept': 'application/json'
    },
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error(`FxTwitter 返回 HTTP ${res.status}`);
  const data = await res.json();
  if (data?.code !== 200 || !data?.user) {
    throw new Error(data?.message || '未获取到 X 账号资料');
  }
  const u = data.user;
  return {
    handle: u.screen_name || handle,
    name: u.name || handle,
    profileUrl: u.url || `https://x.com/${u.screen_name || handle}`,
    followers: Number(u.followers || 0),
    following: Number(u.following || 0),
    tweets: Number(u.tweets || 0),
    description: u.description || '',
    syncedAt: new Date().toISOString()
  };
}
