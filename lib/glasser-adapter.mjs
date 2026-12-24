import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import { addUsdStrings } from './scoring.mjs';

// Verified zero-cookie Glasser endpoints (inspected against live catalog).
// Each platform carries its own lifecycle window, minimum takeoff floor, and independent poll cadence
// so short-lived platforms (X short posts, Reddit) scan tighter & faster while slower platforms don't waste calls.
export const PLATFORM_CATALOG = {
  x: {
    id: 'x',
    label: 'X 短帖 (48h)',
    region: 'overseas',
    provider: 'anyapi',
    providerLabel: 'AnyAPI',
    endpoint: '/twitter.search',
    endpointVersion: 1,
    estUsd: '0.00049',
    perKeyword: true,
    popostSupported: true,
    lifecycle: {
      windowDays: 2,
      maxAgeHours: 48,
      pollIntervalHours: 4,
      minLikes: 35,
      minViews: 3000,
      reason: 'X 短帖生命周期约 2 天，每 4h 扫近 48h，防漏起量且踢掉旧置顶'
    },
    note: '专抓近 48 小时起量短帖（min_faves:35），搭配 FxTwitter 0 成本复查流速',
    buildInput: (keyword, opts = {}) => {
      const days = Number(opts.windowDays ?? opts.days ?? 2);
      const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
      const minFaves = Number(opts.minLikes ?? opts.minFaves ?? 35);
      const q = /\s/.test(keyword) ? `"${keyword}"` : keyword;
      return {
        query: `${q} min_faves:${minFaves} -filter:replies since:${since}`,
        queryType: 'Top',
        limit: 20
      };
    }
  },
  x_article: {
    id: 'x_article',
    label: 'X 长文 (7天)',
    region: 'overseas',
    provider: 'anyapi',
    providerLabel: 'AnyAPI',
    endpoint: '/twitter.search',
    endpointVersion: 1,
    estUsd: '0.00049',
    perKeyword: true,
    popostSupported: true,
    lifecycle: {
      windowDays: 7,
      maxAgeHours: 168,
      pollIntervalHours: 24,
      minLikes: 30,
      minViews: 2000,
      reason: 'X Articles 长文半衰期约 3–7 天，每日 1 次抓近 7 天深度长文'
    },
    note: '专抓近 7 天 X 长文（含 x.com/i/article），可用 FxTwitter 免费拉标题与摘要',
    buildInput: (keyword, opts = {}) => {
      const days = Number(opts.windowDays ?? opts.days ?? 7);
      const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
      const minFaves = Number(opts.minLikes ?? opts.minFaves ?? 30);
      const q = /\s/.test(keyword) ? `"${keyword}"` : keyword;
      return {
        query: `${q} "x.com/i/article" min_faves:${minFaves} -filter:replies since:${since}`,
        queryType: 'Top',
        limit: 20
      };
    }
  },
  tiktok: {
    id: 'tiktok',
    label: 'TikTok (7天)',
    region: 'overseas',
    provider: 'anyapi',
    providerLabel: 'AnyAPI',
    endpoint: '/tiktok.search_keyword',
    endpointVersion: 1,
    estUsd: '0.00060',
    perKeyword: true,
    popostSupported: true,
    lifecycle: {
      windowDays: 7,
      maxAgeHours: 168,
      pollIntervalHours: 12,
      minLikes: 300,
      minViews: 10000,
      reason: 'TikTok 常在第 2–3 天进大流量池起爆，用 7 天窗避免 24h 少抓，每 12h 巡检'
    },
    note: '返回播放/赞/藏/粉丝/时长/原链，datePosted=7 覆盖赛马爬坡期',
    buildInput: (keyword, opts = {}) => {
      const days = Number(opts.windowDays ?? opts.datePosted ?? 7);
      const datePosted = days <= 1 ? 1 : days <= 7 ? 7 : 30;
      return {
        query: keyword,
        sortBy: opts.sortBy || 'most-liked',
        datePosted
      };
    }
  },
  youtube: {
    id: 'youtube',
    label: 'YouTube Shorts (7天)',
    region: 'overseas',
    provider: 'anyapi',
    providerLabel: 'AnyAPI',
    endpoint: '/youtube.search_shorts',
    endpointVersion: 1,
    estUsd: '0.00120',
    perKeyword: true,
    popostSupported: true,
    lifecycle: {
      windowDays: 7,
      maxAgeHours: 168,
      pollIntervalHours: 24,
      minLikes: 0,
      minViews: 5000,
      reason: 'Shorts 脉冲推流偏慢热（24–72h 起量），锁 this_week 每日巡检 1 次'
    },
    note: '锁 this_week + popular 排序，避免 today 窗口过窄漏掉慢热爆款',
    buildInput: (keyword, opts = {}) => {
      const days = Number(opts.windowDays ?? 7);
      const uploadDate = opts.uploadDate || (days <= 1 ? 'today' : days <= 7 ? 'this_week' : 'this_month');
      return {
        query: keyword,
        sortBy: 'popular',
        uploadDate
      };
    }
  },
  instagram: {
    id: 'instagram',
    label: 'Instagram Reels (14天)',
    region: 'overseas',
    provider: 'anyapi',
    providerLabel: 'AnyAPI',
    endpoint: '/instagram.reels_search',
    endpointVersion: 1,
    estUsd: '0.00188',
    perKeyword: true,
    popostSupported: true,
    lifecycle: {
      windowDays: 14,
      maxAgeHours: 336,
      pollIntervalHours: 24,
      minLikes: 500,
      minViews: 15000,
      reason: 'Reels 检索接口偏相关性且易混入老帖，靠后端 14 天硬时效护栏过滤旧爆款'
    },
    note: '抓热门 Reels（含播放/赞/藏），自动剔除超过 14 天的历史老帖',
    buildInput: (keyword) => ({
      query: keyword
    })
  },
  reddit: {
    id: 'reddit',
    label: 'Reddit (48h)',
    region: 'overseas',
    provider: 'anyapi',
    providerLabel: 'AnyAPI',
    endpoint: '/reddit.search',
    endpointVersion: 1,
    estUsd: '0.00034',
    perKeyword: true,
    popostSupported: true,
    lifecycle: {
      windowDays: 2,
      maxAgeHours: 48,
      pollIntervalHours: 6,
      minLikes: 100,
      minViews: 0,
      reason: 'Reddit 首页热度衰减极快（12–48h），缩至 day/48h 窗口每 6h 扫一次'
    },
    note: '挖近 24–48 小时海外高热讨论与用户痛点（top + day）',
    buildInput: (keyword, opts = {}) => {
      const days = Number(opts.windowDays ?? 2);
      const timeframe = days <= 2 ? 'day' : days <= 7 ? 'week' : 'month';
      return {
        query: keyword,
        sort: 'top',
        timeframe
      };
    }
  },
  threads: {
    id: 'threads',
    label: 'Threads (3天)',
    region: 'overseas',
    provider: 'anyapi',
    providerLabel: 'AnyAPI',
    endpoint: '/threads.search',
    endpointVersion: 1,
    estUsd: '0.00120',
    perKeyword: true,
    popostSupported: true,
    lifecycle: {
      windowDays: 3,
      maxAgeHours: 72,
      pollIntervalHours: 12,
      minLikes: 30,
      minViews: 0,
      reason: 'Threads 贴近短内容流（1–3 天半衰期），抓近 3 天并设 30 赞起量门槛'
    },
    note: '按 startDate 抓近 3 天海外 Threads 公开热帖，过滤低赞水帖',
    buildInput: (keyword, opts = {}) => {
      const days = Number(opts.windowDays ?? opts.days ?? 3);
      const startDate = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
      return { query: keyword, startDate };
    }
  },
  bilibili: {
    id: 'bilibili',
    label: 'B 站 (14天新片)',
    region: 'domestic',
    provider: 'anyapi',
    providerLabel: 'AnyAPI',
    endpoint: '/bilibili.search',
    endpointVersion: 1,
    estUsd: '0.00094',
    perKeyword: true,
    popostSupported: true,
    lifecycle: {
      windowDays: 14,
      maxAgeHours: 336,
      pollIntervalHours: 24,
      minLikes: 100,
      minViews: 5000,
      reason: '改用 newest 排序 + 14 天护栏，彻底避开 most-saved 抓出几年前的老课'
    },
    note: '按最新发布检索并配合 14 天与 5k 播放护栏挑出近期新黑马，支持 popost 解析',
    buildInput: (keyword, opts = {}) => ({
      query: keyword,
      sort: opts.sort || 'newest',
      duration: opts.duration || 'any'
    })
  },
  github: {
    id: 'github',
    label: 'GitHub Trending (日榜)',
    region: 'overseas',
    provider: 'anyapi',
    providerLabel: 'AnyAPI',
    endpoint: '/github.trending_repositories',
    endpointVersion: 1,
    estUsd: '0.00120',
    perKeyword: false,
    popostSupported: false,
    lifecycle: {
      windowDays: 1,
      maxAgeHours: 24,
      pollIntervalHours: 24,
      minLikes: 50,
      minViews: 0,
      reason: 'GitHub 日榜每日刷新，固定每日 1 次（不按关键词重复扣费）'
    },
    note: '监控今日飙升开源项目（今日涨星、总星数、语言与简介），每日仅调 1 次',
    buildInput: (_keyword, opts = {}) => ({
      since: opts.since || 'daily'
    })
  },
  douyin: {
    id: 'douyin',
    label: '抖音低粉爆款 (7天)',
    region: 'domestic',
    provider: 'tikhub',
    providerLabel: 'TikHub',
    endpoint: '/api/v1/douyin/index/fetch_item_query',
    endpointVersion: 6,
    estUsd: '0.00100',
    perKeyword: true,
    popostSupported: true,
    lifecycle: {
      windowDays: 7,
      maxAgeHours: 192,
      pollIntervalHours: 24,
      minLikes: 500,
      minViews: 0,
      reason: '抖音指数库有约 2 天入库延迟，必须用 7 天窗避免 3 天窗漏抓，每日 1 次最稳'
    },
    note: '自带官方低粉爆款/高完播/高涨粉标签，7 天窗兼容 2 天延迟',
    buildInput: (keyword, opts = {}) => {
      const days = Number(opts.windowDays ?? 7);
      const date_type = days <= 3 ? 3 : days <= 7 ? 7 : 30;
      return {
        query: keyword,
        date_type,
        label_type: 1
      };
    }
  },
  xiaohongshu: {
    id: 'xiaohongshu',
    label: '小红书 (14天热帖)',
    region: 'domestic',
    provider: 'anyapi',
    providerLabel: 'AnyAPI',
    endpoint: '/rednote.search',
    endpointVersion: 9,
    estUsd: '0.01000',
    perKeyword: true,
    popostSupported: true,
    lifecycle: {
      windowDays: 14,
      maxAgeHours: 336,
      pollIntervalHours: 24,
      minLikes: 200,
      minViews: 0,
      reason: '小红书爆尾慢热（3–14 天），保持 hot 排序防抓 0 赞水帖 + 14 天护栏踢掉老帖'
    },
    note: 'hot 排序保质量 + 14 天时效护栏，返回带 xsecToken 直链兼容 popost',
    buildInput: (keyword) => ({
      query: keyword,
      sort: 'hot'
    })
  }
};

export function estimateScanUsd(platforms = [], keywords = []) {
  const kwCount = Math.max(1, keywords.length);
  let total = '0.00000';
  for (const pid of platforms) {
    const spec = PLATFORM_CATALOG[pid];
    if (!spec) continue;
    const calls = spec.perKeyword === false ? 1 : kwCount;
    for (let i = 0; i < calls; i++) {
      total = addUsdStrings(total, spec.estUsd);
    }
  }
  return total;
}

export function estimateMonthlyCadenceUsd(platforms = [], keywords = [], platformPolicy = {}) {
  const kwCount = Math.max(1, keywords.length);
  let monthlyTotal = '0.00000';
  for (const pid of platforms) {
    const spec = PLATFORM_CATALOG[pid];
    if (!spec) continue;
    const policy = { ...(spec.lifecycle || {}), ...(platformPolicy?.[pid] || {}) };
    const intervalHours = Math.max(1, Number(policy.pollIntervalHours || 24));
    const runsPerMonth = Math.max(1, Math.round((30 * 24) / intervalHours));
    const callsPerRun = spec.perKeyword === false ? 1 : kwCount;
    const totalCalls = runsPerMonth * callsPerRun;
    for (let i = 0; i < totalCalls; i++) {
      monthlyTotal = addUsdStrings(monthlyTotal, spec.estUsd);
    }
  }
  return monthlyTotal;
}

function unwrapProviderData(rawPayload) {
  if (!rawPayload) return null;
  if (rawPayload.output?.output?.data) return rawPayload.output.output.data;
  if (rawPayload.output?.data) return rawPayload.output.data;
  if (rawPayload.provider_response && typeof rawPayload.provider_response === 'object' && (rawPayload.provider_response.data || rawPayload.provider_response.output)) {
    return unwrapProviderData(rawPayload.provider_response);
  }
  if (rawPayload.data?.output?.data) return rawPayload.data.output.data;
  if (rawPayload.data) return rawPayload.data;
  return rawPayload;
}

function toIsoFromUnix(sec) {
  const n = Number(sec);
  if (!Number.isFinite(n) || n <= 0) return null;
  const ms = n > 1e12 ? n : n * 1000;
  return new Date(ms).toISOString();
}

export function normalizeGlasserPayload(platform, rawPayload, meta = {}) {
  const p = String(platform || '').toLowerCase();
  const data = unwrapProviderData(rawPayload);
  if (!data) return [];

  const common = {
    query: meta.query || '',
    providerLabel: meta.providerLabel || PLATFORM_CATALOG[p]?.providerLabel || 'Glasser',
    sourceRunUrl: meta.runUrl || rawPayload?.run_url || null,
    sourceTaskUrl: meta.taskUrl || rawPayload?.task_url || null,
    sourceRunId: meta.runId || rawPayload?.id || rawPayload?.run_id || null
  };

  if (p === 'x' || p === 'x_article') {
    const list = data.items || data.tweets || data.posts || (Array.isArray(data) ? data : []);
    return list.filter(it => it && (it.url || it.id)).map(it => {
      const media = Array.isArray(it.media) ? it.media : [];
      const firstMedia = media[0];
      const text = it.text || '';
      const hasArticleLink = p === 'x_article' || /x\.com\/i\/article\//i.test(text);
      return {
        ...common,
        platform: hasArticleLink ? 'x_article' : 'x',
        externalId: String(it.id || ''),
        url: it.url || `https://x.com/${it.authorUsername || 'i'}/status/${it.id}`,
        author: it.authorUsername ? `@${it.authorUsername}` : (it.author || ''),
        authorName: it.authorName || it.authorUsername || '',
        authorFollowers: Number(it.authorFollowers || 0),
        title: text.split('\n')[0].slice(0, 120),
        text,
        isArticle: hasArticleLink,
        views: Number(it.viewCount ?? it.views ?? 0),
        likes: Number(it.likeCount ?? it.likes ?? 0),
        comments: Number(it.replyCount ?? it.replies ?? 0),
        shares: Number(it.retweetCount ?? it.reposts ?? 0) + Number(it.quoteCount ?? 0),
        bookmarks: Number(it.bookmarkCount ?? it.bookmarks ?? 0),
        createdAt: it.createdUtc ? toIsoFromUnix(it.createdUtc) : (it.created || null),
        coverUrl: firstMedia?.url || '',
        mediaType: firstMedia?.type || (hasArticleLink ? 'article' : 'text')
      };
    });
  }

  if (p === 'tiktok') {
    const list = data.videos || data.items || (Array.isArray(data) ? data : []);
    return list.filter(it => it && (it.url || it.id)).map(it => ({
      ...common,
      platform: 'tiktok',
      externalId: String(it.id || ''),
      url: it.url || '',
      author: it.author ? `@${String(it.author).replace(/^@/, '')}` : '',
      authorName: it.authorName || it.author || '',
      authorFollowers: Number(it.authorFollowers || 0),
      title: (it.caption || '').split('\n')[0].slice(0, 120) || 'TikTok Video',
      text: it.caption || '',
      views: Number(it.views || 0),
      likes: Number(it.likes || 0),
      comments: Number(it.comments || 0),
      shares: Number(it.shares || 0),
      bookmarks: Number(it.saves || 0),
      durationSeconds: Number(it.durationSeconds || 0),
      soundTitle: it.soundTitle || null,
      createdAt: it.createdUtc ? toIsoFromUnix(it.createdUtc) : null,
      coverUrl: it.image || '',
      hashtags: Array.isArray(it.hashtags) ? it.hashtags.slice(0, 6) : []
    }));
  }

  if (p === 'youtube') {
    const list = data.shorts || data.videos || data.items || (Array.isArray(data) ? data : []);
    return list.filter(it => it && (it.url || it.id)).map(it => ({
      ...common,
      platform: 'youtube',
      externalId: String(it.id || ''),
      url: it.url || `https://www.youtube.com/shorts/${it.id}`,
      author: it.channelName || it.channel || it.author || 'YouTube Creator',
      authorName: it.channelName || it.channel || it.author || 'YouTube Creator',
      authorFollowers: Number(it.channelSubscribers || 0),
      title: it.title || 'YouTube Short',
      text: it.description || it.title || '',
      views: it.viewsAvailable === false ? 0 : Number(it.views || 0),
      likes: Number(it.likes || 0),
      comments: Number(it.comments || 0),
      shares: 0,
      bookmarks: 0,
      createdAt: it.publishedAt || (it.createdUtc ? toIsoFromUnix(it.createdUtc) : null),
      coverUrl: it.thumbnail || (it.id ? `https://i.ytimg.com/vi/${it.id}/hqdefault.jpg` : '')
    }));
  }

  if (p === 'instagram') {
    const list = data.reels || data.posts || data.items || (Array.isArray(data) ? data : []);
    return list.filter(it => it && (it.url || it.shortcode || it.id)).map(it => ({
      ...common,
      platform: 'instagram',
      externalId: String(it.shortcode || it.id || ''),
      url: it.url || (it.shortcode ? `https://www.instagram.com/reel/${it.shortcode}/` : ''),
      author: it.username ? `@${it.username}` : '',
      authorName: it.displayName || it.username || '',
      authorFollowers: Number(it.authorFollowers || 0),
      title: (it.caption || '').split('\n')[0].slice(0, 120) || 'Instagram Reel',
      text: it.caption || '',
      views: Number(it.views || 0),
      likes: Number(it.likes || 0),
      comments: Number(it.comments || 0),
      shares: Number(it.reshares || it.reposts || 0),
      bookmarks: Number(it.saves || 0),
      durationSeconds: Number(it.durationSeconds || 0),
      soundTitle: it.soundTitle || null,
      createdAt: it.createdUtc ? toIsoFromUnix(it.createdUtc) : null,
      coverUrl: it.thumbnail || '',
      hashtags: Array.isArray(it.hashtags) ? it.hashtags.slice(0, 6) : []
    }));
  }

  if (p === 'reddit') {
    const list = data.posts || data.items || (Array.isArray(data) ? data : []);
    return list.filter(it => it && (it.permalink || it.url || it.id)).map(it => {
      const threadUrl = it.permalink
        ? (it.permalink.startsWith('http') ? it.permalink : `https://www.reddit.com${it.permalink}`)
        : it.url;
      return {
        ...common,
        platform: 'reddit',
        externalId: String(it.id || ''),
        url: threadUrl,
        author: it.subreddit ? `r/${it.subreddit} · u/${it.author || ''}` : `u/${it.author || ''}`,
        authorName: it.author || '',
        authorFollowers: 0,
        title: it.title || 'Reddit Post',
        text: (it.selftext || it.title || '').slice(0, 400),
        views: 0,
        likes: Number(it.score || 0),
        comments: Number(it.numComments || 0),
        shares: 0,
        bookmarks: 0,
        createdAt: it.createdUtc ? toIsoFromUnix(it.createdUtc) : null,
        coverUrl: ''
      };
    });
  }

  if (p === 'threads') {
    const list = data.posts || data.items || (Array.isArray(data) ? data : []);
    return list.filter(it => it && (it.url || it.id)).map(it => ({
      ...common,
      platform: 'threads',
      externalId: String(it.id || it.code || ''),
      url: it.url || '',
      author: it.username ? `@${it.username}` : (it.author || ''),
      authorName: it.fullName || it.displayName || it.username || '',
      authorFollowers: Number(it.authorFollowers || 0),
      title: (it.text || '').split('\n')[0].slice(0, 120) || 'Threads Post',
      text: it.text || '',
      views: Number(it.views || 0),
      likes: Number(it.likeCount ?? it.likes ?? 0),
      comments: Number(it.replyCount ?? it.replies ?? it.comments ?? 0),
      shares: Number(it.repostCount ?? it.reposts ?? it.shares ?? 0) + Number(it.quoteCount || 0),
      bookmarks: 0,
      createdAt: it.createdUtc ? toIsoFromUnix(it.createdUtc) : null,
      coverUrl: it.image || ''
    }));
  }

  if (p === 'bilibili') {
    const list = data.videos || data.items || (Array.isArray(data) ? data : []);
    return list.filter(it => it && (it.url || it.id)).map(it => ({
      ...common,
      platform: 'bilibili',
      externalId: String(it.id || it.bvid || ''),
      url: it.url || (it.id ? `https://www.bilibili.com/video/${it.id}` : ''),
      author: it.authorName || 'B站 UP 主',
      authorName: it.authorName || 'B站 UP 主',
      authorFollowers: 0,
      title: (it.title || 'B站视频').slice(0, 120),
      text: it.description || it.title || '',
      views: Number(it.views || 0),
      likes: Number(it.likes ?? it.saves ?? 0),
      comments: Number(it.comments || 0) + Number(it.danmaku || 0),
      shares: 0,
      bookmarks: Number(it.saves || 0),
      durationSeconds: Number(it.durationSeconds || 0),
      createdAt: it.createdUtc ? toIsoFromUnix(it.createdUtc) : null,
      coverUrl: it.image || '',
      hashtags: Array.isArray(it.tags) ? it.tags.slice(0, 6) : []
    }));
  }

  if (p === 'github') {
    const list = data.repos || data.items || (Array.isArray(data) ? data : []);
    const since = data.since || 'daily';
    return list.filter(it => it && (it.url || it.fullName)).map(it => ({
      ...common,
      platform: 'github',
      query: common.query || `Trending (${since})`,
      externalId: String(it.fullName || it.url),
      url: it.url || `https://github.com/${it.fullName}`,
      author: it.owner || (it.fullName ? it.fullName.split('/')[0] : 'GitHub'),
      authorName: it.owner || '',
      authorFollowers: 0,
      title: `${it.fullName}${it.language ? ` [${it.language}]` : ''}`,
      text: it.description || '',
      views: 0,
      likes: Number(it.stars || 0),
      comments: 0,
      shares: Number(it.forks || 0),
      bookmarks: Number(it.starsToday || 0),
      repoMeta: {
        rank: Number(it.rank || 0),
        language: it.language || '',
        stars: Number(it.stars || 0),
        forks: Number(it.forks || 0),
        starsToday: Number(it.starsToday || 0),
        since
      },
      createdAt: new Date().toISOString(),
      coverUrl: ''
    }));
  }

  if (p === 'douyin') {
    const list = Array.isArray(data.data)
      ? data.data
      : (data.data?.itemList || data.itemList || data.data?.items || data.items || (Array.isArray(data) ? data : []));
    const parseDouyinTime = (val) => {
      if (!val) return null;
      if (typeof val === 'number' || /^\d+$/.test(String(val))) return toIsoFromUnix(val);
      const s = String(val).trim();
      const isoLike = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s) ? s.replace(' ', 'T') + '+08:00' : s;
      const t = Date.parse(isoLike);
      return Number.isFinite(t) ? new Date(t).toISOString() : null;
    };
    return list.filter(it => it && (it.itemId || it.aweme_id || it.url)).map(it => ({
      ...common,
      platform: 'douyin',
      externalId: String(it.itemId || it.aweme_id || ''),
      url: it.url || (it.itemId ? `https://www.douyin.com/video/${it.itemId}` : ''),
      author: it.nickname || it.nickName || it.author?.nickname || '',
      authorName: it.nickname || it.nickName || it.author?.nickname || '',
      authorFollowers: Number(it.fans || it.author?.follower_count || 0),
      title: (it.title || it.desc || '').slice(0, 120) || '抖音视频',
      text: it.title || it.desc || '',
      views: 0,
      likes: Number(it.likes || it.statistics?.digg_count || 0),
      comments: Number(it.comments || it.statistics?.comment_count || 0),
      shares: Number(it.shares || it.statistics?.share_count || 0),
      bookmarks: Number(it.collects || it.statistics?.collect_count || 0),
      durationSeconds: Number(it.duration || 0),
      createdAt: parseDouyinTime(it.createTime),
      coverUrl: it.thumbnail || it.cover || '',
      nativeLabels: {
        isLowFansButHot: Boolean(Number(it.isLowFansButHot)),
        isHighLikeRate: Boolean(Number(it.isHighLikeRate)),
        isHighPlayOverRate: Boolean(Number(it.isHighPlayOverRate)),
        isHighFansRiseRate: Boolean(Number(it.isHighFansRiseRate))
      }
    }));
  }

  if (p === 'xiaohongshu') {
    const list = data.notes || data.items || (Array.isArray(data) ? data : []);
    return list.filter(it => it && (it.noteId || it.id || it.url)).map(it => {
      const nid = it.noteId || it.id || '';
      const token = it.xsecToken || it.xsec_token || '';
      const noteUrl = it.url || (nid && token ? `https://www.xiaohongshu.com/explore/${nid}?xsec_token=${token}` : '');
      return {
        ...common,
        platform: 'xiaohongshu',
        externalId: String(nid),
        url: noteUrl,
        author: it.authorNickname || it.author?.name || it.user?.nickname || it.authorName || '',
        authorName: it.authorNickname || it.author?.name || it.user?.nickname || it.authorName || '',
        authorFollowers: Number(it.author?.followers || 0),
        title: (it.title || it.description || it.desc || '').slice(0, 120) || '小红书笔记',
        text: it.description || it.desc || it.title || '',
        views: 0,
        likes: Number(it.likeCount ?? it.likes ?? it.likedCount ?? 0),
        comments: Number(it.commentCount ?? it.comments ?? 0),
        shares: Number(it.shareCount ?? it.shares ?? 0),
        bookmarks: Number(it.collectCount ?? it.collects ?? it.collectedCount ?? 0),
        createdAt: it.createdUtc ? toIsoFromUnix(it.createdUtc) : null,
        coverUrl: it.image || it.cover || ''
      };
    });
  }

  return [];
}

function execGlasser(args, timeoutMs = 60000) {
  return new Promise((resolve) => {
    execFile('glasser', args, { env: process.env, timeout: timeoutMs, maxBuffer: 15 * 1024 * 1024 }, (err, stdout, stderr) => {
      const rawOut = (stdout || '').trim();
      const rawErr = (stderr || '').trim();
      let parsed = null;
      for (const txt of [rawOut, rawErr]) {
        const idx = txt.indexOf('{');
        if (idx !== -1) {
          try { parsed = JSON.parse(txt.slice(idx)); break; } catch {}
        }
      }
      resolve({
        ok: !err && !(parsed && parsed.error),
        code: err?.code ?? 0,
        parsed,
        stdout: rawOut,
        stderr: rawErr
      });
    });
  });
}

export async function checkGlasserCliBalance() {
  const r = await execGlasser(['balance', '--json'], 15000);
  if (r.ok && r.parsed) {
    return {
      cliReady: true,
      availableUsd: r.parsed.available_usd ?? r.parsed.balance_usd ?? '0.00',
      balanceUsd: r.parsed.balance_usd ?? '0.00',
      heldUsd: r.parsed.held_usd ?? '0.00'
    };
  }
  return {
    cliReady: false,
    availableUsd: null,
    error: r.parsed?.error?.message || r.stderr || 'Glasser CLI 未登录（可运行 glasser login 或通过 Antigravity MCP 直接推送数据）'
  };
}

export async function runGlasserCliEndpoint({ provider, endpoint, endpointVersion, input, taskId, useCase }) {
  let effectiveTaskId = taskId;
  let taskUrl = null;

  if (!effectiveTaskId) {
    const s = await execGlasser([
      'search', endpoint.replace(/^\//, ''),
      '--use-case', useCase || 'Automated viral radar scan',
      '--limit', '1',
      '--json'
    ], 30000);
    if (s.ok && s.parsed?.task_id) {
      effectiveTaskId = s.parsed.task_id;
      taskUrl = s.parsed.task_url || null;
    }
  }

  const idemKey = crypto.randomUUID();
  const args = [
    'run',
    '-p', provider,
    '-e', endpoint,
    '-i', JSON.stringify(input),
    '--idempotency-key', idemKey,
    '--wait',
    '--json'
  ];
  if (endpointVersion) args.push('--endpoint-version', String(endpointVersion));
  if (effectiveTaskId) args.push('--task', effectiveTaskId);

  const r = await execGlasser(args, 75000);
  if (!r.ok || !r.parsed) {
    return {
      ok: false,
      error: r.parsed?.error?.message || r.stderr || 'Glasser CLI 执行失败',
      taskId: effectiveTaskId,
      taskUrl
    };
  }

  const d = r.parsed;
  const chargeUsd = String(d.request_charge?.charge_usd ?? d.request_charge?.amount_usd ?? d.charge_usd ?? d.billing?.charge_usd ?? '0.00000');
  return {
    ok: true,
    status: d.status || 'COMPLETED',
    runId: d.id || d.run_id || null,
    runUrl: d.run_url || null,
    taskId: d.task_id || effectiveTaskId,
    taskUrl: d.task_url || taskUrl,
    chargeUsd,
    payload: d
  };
}
