// Zero-Risk, Zero-Auth FxTwitter Client (api.fxtwitter.com)
// Used to enrich X posts & X Articles with fresh metrics (views, likes, bookmarks,
// article title/preview, author followers, media) and re-check velocity at $0 cost.

export function parseXStatusUrl(input) {
  const str = String(input || '').trim();
  const webM = str.match(/(?:x\.com|twitter\.com)\/i\/web\/status\/(\d+)/i);
  if (webM) return { screenName: 'i', statusId: webM[1] };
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
  const headers = {
    'User-Agent': 'ViralRadarStudio/1.0',
    'Accept': 'application/json'
  };

  // Primary: FxTwitter (richest profile metadata: verified, banner, website, media_count)
  let primaryErr = '';
  try {
    const fxUrl = `https://api.fxtwitter.com/${encodeURIComponent(handle)}`;
    const res = await fetchImpl(fxUrl, { headers, signal: AbortSignal.timeout(12000) });
    if (res.ok) {
      const data = await res.json();
      if (data?.code === 200 && data?.user) {
        const u = data.user;
        return {
          id: u.id ? String(u.id) : '',
          handle: u.screen_name || handle,
          name: u.name || handle,
          profileUrl: u.url || `https://x.com/${u.screen_name || handle}`,
          followers: Number(u.followers || 0),
          following: Number(u.following || 0),
          tweets: Number(u.tweets || 0),
          likes: Number(u.likes || 0),
          mediaCount: Number(u.media_count || 0),
          description: u.description || '',
          location: u.location || '',
          avatarUrl: u.avatar_url || '',
          bannerUrl: u.banner_url || '',
          joined: u.joined || null,
          protected: Boolean(u.protected),
          website: u.website || null,
          verified: Boolean(u.verification?.verified),
          verificationType: u.verification?.type || null,
          source: 'api.fxtwitter.com',
          partialProfile: false,
          syncedAt: new Date().toISOString()
        };
      }
      primaryErr = data?.message || 'FxTwitter 未返回用户数据';
    } else {
      primaryErr = `FxTwitter HTTP ${res.status}`;
    }
  } catch (e) {
    primaryErr = e.message || 'FxTwitter 请求异常';
  }

  // Fallback: VxTwitter (free zero-cookie mirror when FxTwitter edge nodes blip 404/5xx)
  try {
    const vxUrl = `https://api.vxtwitter.com/${encodeURIComponent(handle)}`;
    const res = await fetchImpl(vxUrl, { headers, signal: AbortSignal.timeout(12000) });
    if (res.ok) {
      const u = await res.json();
      if (u && (u.screen_name || u.followers_count !== undefined)) {
        return {
          id: u.id ? String(u.id) : '',
          handle: u.screen_name || handle,
          name: u.name || handle,
          profileUrl: `https://x.com/${u.screen_name || handle}`,
          followers: Number(u.followers_count || 0),
          following: Number(u.following_count || 0),
          tweets: Number(u.tweet_count || 0),
          likes: undefined,
          mediaCount: undefined,
          description: u.description || '',
          location: u.location || '',
          avatarUrl: u.profile_image_url || '',
          bannerUrl: undefined,
          joined: u.created_at || null,
          protected: Boolean(u.protected),
          website: undefined,
          verified: undefined,
          verificationType: undefined,
          source: 'api.vxtwitter.com',
          partialProfile: true,
          fallbackReason: primaryErr,
          syncedAt: new Date().toISOString()
        };
      }
    }
    throw new Error(`主源(${primaryErr}) 与备源 VxTwitter(HTTP ${res.status}) 均暂不可用`);
  } catch (e) {
    throw new Error(e.message?.includes('主源') ? e.message : `主源(${primaryErr}) 失败，备源 VxTwitter 异常：${e.message}`);
  }
}
