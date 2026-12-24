// Multi-Platform Viral Radar Scoring & Delta Engine
// Adapted from x-spy's velocity / breakout-multiplier / hit-rate model
// and generalized across X, TikTok, YouTube Shorts, Instagram Reels, Reddit, Threads, Douyin & Xiaohongshu.

const HISTORICAL_CAP_HOURS = 72;

export function addUsdStrings(a, b) {
  const toMicro = (v) => {
    const s = String(v ?? '0').trim().replace(/^\$/, '');
    if (!s || !/^-?\d+(\.\d+)?$/.test(s)) return 0n;
    const neg = s.startsWith('-');
    const [whole, frac = ''] = (neg ? s.slice(1) : s).split('.');
    const padded = (frac + '000000').slice(0, 6);
    const val = BigInt(whole) * 1000000n + BigInt(padded);
    return neg ? -val : val;
  };
  const sum = toMicro(a) + toMicro(b);
  const neg = sum < 0n;
  const abs = neg ? -sum : sum;
  const whole = abs / 1000000n;
  const frac = String(abs % 1000000n).padStart(6, '0').replace(/0$/, '');
  return `${neg ? '-' : ''}${whole}.${frac}`;
}

export function multiplyUsdString(usdStr, count) {
  let acc = '0.00000';
  for (let i = 0; i < count; i++) acc = addUsdStrings(acc, usdStr);
  return acc;
}

export function formatCompact(n) {
  const v = Number(n) || 0;
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(Math.round(v));
}

export function formatAge(ageHours) {
  if (!Number.isFinite(ageHours) || ageHours < 0) return '时间未知';
  if (ageHours < 1) return `${Math.max(1, Math.round(ageHours * 60))}分钟前`;
  if (ageHours < 24) return `${ageHours.toFixed(1)}小时前`;
  const days = ageHours / 24;
  if (days < 30) return `${days.toFixed(1)}天前`;
  return `${Math.round(days)}天前`;
}

// Default platform lifecycle windows (hours) & minimum takeoff engagement floors
// Prevents months-old pinned posts or zero-engagement fresh noise from polluting the radar.
export const DEFAULT_LIFECYCLE_LIMITS = {
  x: { maxAgeHours: 48, minLikes: 35, minViews: 3000 },
  x_article: { maxAgeHours: 168, minLikes: 30, minViews: 2000 },
  reddit: { maxAgeHours: 48, minLikes: 100, minViews: 0 },
  threads: { maxAgeHours: 72, minLikes: 30, minViews: 0 },
  tiktok: { maxAgeHours: 168, minLikes: 300, minViews: 10000 },
  youtube: { maxAgeHours: 168, minLikes: 0, minViews: 5000 },
  douyin: { maxAgeHours: 192, minLikes: 500, minViews: 0 },
  instagram: { maxAgeHours: 336, minLikes: 500, minViews: 15000 },
  bilibili: { maxAgeHours: 336, minLikes: 100, minViews: 5000 },
  xiaohongshu: { maxAgeHours: 336, minLikes: 200, minViews: 0 },
  github: { maxAgeHours: 24, minLikes: 50, minViews: 0 }
};

export function evaluateLifecycleGate(item, metrics, platformPolicy = {}) {
  const rawPlat = String(item.platform || '').toLowerCase();
  const effectivePlat = (rawPlat === 'x' && item.isArticle) ? 'x_article' : rawPlat;
  const defaults = DEFAULT_LIFECYCLE_LIMITS[effectivePlat] || { maxAgeHours: 168, minLikes: 20, minViews: 0 };
  const override = platformPolicy?.[effectivePlat] || platformPolicy?.[rawPlat] || {};
  const maxAgeHours = Number(override.maxAgeHours ?? (override.windowDays ? Number(override.windowDays) * 24 : defaults.maxAgeHours));
  const minLikes = Number(override.minLikes ?? defaults.minLikes);
  const minViews = Number(override.minViews ?? defaults.minViews);

  const ageHours = metrics?.ageHours;
  const isStale = effectivePlat !== 'github' && Number.isFinite(ageHours) && ageHours > maxAgeHours;

  const likes = Math.max(0, Number(item.likes) || 0);
  const views = Math.max(0, Number(item.views) || 0);
  const starsToday = Math.max(0, Number(item.repoMeta?.starsToday ?? 0));
  const meetsTakeoff = effectivePlat === 'github'
    ? (starsToday >= 30 || likes >= minLikes)
    : (
        (minLikes > 0 && likes >= minLikes) ||
        (minViews > 0 && views >= minViews) ||
        (minLikes === 0 && minViews === 0)
      );

  return {
    effectivePlat,
    maxAgeHours,
    inWindow: !isStale,
    isStale,
    meetsTakeoff,
    qualified: !isStale && meetsTakeoff
  };
}

export function computeViralMetrics(item, thresholds = {}, nowMs = Date.now(), platformPolicy = {}) {
  const views = Math.max(0, Number(item.views) || 0);
  const likes = Math.max(0, Number(item.likes) || 0);
  const comments = Math.max(0, Number(item.comments) || 0);
  const shares = Math.max(0, Number(item.shares) || 0);
  const bookmarks = Math.max(0, Number(item.bookmarks) || 0);
  const followers = Math.max(0, Number(item.authorFollowers) || 0);
  const platform = String(item.platform || '').toLowerCase();

  // Dedicated scoring for GitHub Trending repositories (driven by starsToday velocity + rank + stars)
  if (platform === 'github') {
    const starsToday = Math.max(0, Number(item.repoMeta?.starsToday ?? item.bookmarks ?? 0));
    const stars = Math.max(0, Number(item.repoMeta?.stars ?? item.likes ?? 0));
    const rank = Math.max(0, Number(item.repoMeta?.rank || 0));
    const surgePart = Math.min(starsToday / 600, 1);
    const rankPart = rank > 0 ? Math.max(0, 1 - (rank - 1) / 25) : 0.4;
    const starPart = Math.min(Math.log10(Math.max(stars, 10)) / 5, 1);
    const viralScore = Math.min(100, Math.max(0, Math.round(surgePart * 58 + rankPart * 24 + starPart * 18)));
    const viralThr = thresholds.viralScore ?? 70;
    const trendingThr = thresholds.trendingScore ?? 45;
    const tier = viralScore >= viralThr || starsToday >= 400 ? 'viral' : (viralScore >= trendingThr || starsToday >= 120 ? 'trending' : 'normal');
    const tierMeta = tier === 'viral'
      ? { icon: '🔥', label: '爆款黑马' }
      : tier === 'trending'
        ? { icon: '🚀', label: '正在起量' }
        : { icon: '🌱', label: '持续观察' };
    const baseMetrics = {
      viralScore,
      tier,
      tierIcon: tierMeta.icon,
      tierLabel: tierMeta.label,
      ageHours: 0,
      ageLabel: `Trending #${rank || '-'}`,
      isFresh: true,
      isRecent7d: true,
      viewsPerHour: 0,
      likesPerHour: Math.round(starsToday / 24),
      reachRatio: null,
      engagementRate: 0,
      shareBookmarkRatio: 0
    };
    const gate = evaluateLifecycleGate(item, baseMetrics, platformPolicy);
    return { ...baseMetrics, ...gate };
  }

  let createdMs = NaN;
  if (item.createdAt) {
    const t = Date.parse(item.createdAt);
    if (Number.isFinite(t) && t > 1136073600000) createdMs = t;
  } else if (Number.isFinite(Number(item.createdUtc)) && Number(item.createdUtc) > 1e9) {
    const raw = Number(item.createdUtc);
    createdMs = raw > 1e12 ? raw : raw * 1000;
  }

  const hasValidTime = Number.isFinite(createdMs);
  const elapsedMs = hasValidTime ? Math.max(0, nowMs - createdMs) : NaN;
  const ageHours = hasValidTime ? Math.max(elapsedMs / 3600000, 0.25) : NaN;
  const effectiveHours = hasValidTime ? Math.min(ageHours, HISTORICAL_CAP_HOURS) : 24;

  const totalEngagements = likes + comments * 2 + shares * 3 + bookmarks * 2.5;
  const viewsPerHour = views > 0 ? views / effectiveHours : 0;
  const likesPerHour = likes > 0 ? likes / effectiveHours : 0;

  // Breakout multiplier: views/followers when views exist, else (likes*12)/followers
  const reachRatio = followers > 0
    ? (views > 0 ? views / followers : likes > 0 ? (likes * 12) / followers : null)
    : null;

  const engagementRate = views > 0 ? (likes + comments + shares + bookmarks) / views : 0;
  const shareBookmarkRatio = likes > 0 ? (shares + bookmarks) / likes : 0;

  // Platform-calibrated velocity reference points
  const velCeiling = platform === 'tiktok' || platform === 'youtube' || platform === 'instagram'
    ? 25000
    : platform === 'x'
      ? 15000
      : 8000;
  const likeVelCeiling = platform === 'reddit' ? 120 : 600;

  const velPart = views > 0
    ? Math.min(viewsPerHour / velCeiling, 1)
    : Math.min(likesPerHour / likeVelCeiling, 1);
  const engPart = views > 0
    ? Math.min(engagementRate / 0.08, 1)
    : Math.min(Math.log10(Math.max(totalEngagements, 1)) / 4.2, 1);
  const viralityPart = Math.min(shareBookmarkRatio / 0.35, 1);

  let baseScore = 0;
  if (reachRatio !== null) {
    const reachPart = Math.min(reachRatio / 8, 1);
    baseScore = velPart * 35 + reachPart * 25 + engPart * 20 + viralityPart * 12;
  } else if (views > 0 && likes === 0) {
    // Platforms like YouTube Shorts search may omit likes/timestamp; score via log-views so this-week hits rank fairly
    const logViewPart = Math.min(Math.max(0, Math.log10(views) - 2.5) / 3.5, 1);
    baseScore = logViewPart * 68;
  } else {
    baseScore = velPart * 46 + engPart * 28 + viralityPart * 18;
  }

  // Freshness boost for early breakouts (<48h / <7d) & recency decay for stale posts (>14d)
  // so creators always see fresh rising waves at the top instead of months-old evergreen hits.
  const freshHours = thresholds.freshHours ?? 48;
  const isFresh = hasValidTime && ageHours <= freshHours;
  const isRecent7d = !hasValidTime || ageHours <= 168;
  let freshnessBonus = 0;
  if (hasValidTime && ageHours <= 24 && (likes >= 50 || views >= 5000)) {
    freshnessBonus = 14;
  } else if (hasValidTime && ageHours <= freshHours && (likes >= 100 || views >= 10000)) {
    freshnessBonus = 10;
  } else if (hasValidTime && ageHours <= 168 && (likes >= 150 || views >= 15000)) {
    freshnessBonus = 5;
  }

  // Platform-aware recency decay: short-lifecycle platforms (X short, Reddit, Threads) decay steeply after their window
  const rawPlat = (platform === 'x' && item.isArticle) ? 'x_article' : platform;
  const platMaxH = Number(
    platformPolicy?.[rawPlat]?.maxAgeHours ??
    (platformPolicy?.[rawPlat]?.windowDays ? Number(platformPolicy[rawPlat].windowDays) * 24 : null) ??
    DEFAULT_LIFECYCLE_LIMITS[rawPlat]?.maxAgeHours ??
    168
  );

  let recencyFactor = 1;
  if (hasValidTime && ageHours > platMaxH * 3) {
    recencyFactor = 0.55;
  } else if (hasValidTime && ageHours > platMaxH) {
    recencyFactor = 0.72;
  }

  // Platform native hit-label boost (e.g. Douyin isLowFansButHot / isHighFansRiseRate)
  const hitBonus = item.nativeLabels?.isLowFansButHot ? 10 : 0;

  const viralScore = Math.min(100, Math.max(0, Math.round((baseScore + freshnessBonus + hitBonus) * recencyFactor)));
  const viralThr = thresholds.viralScore ?? 70;
  const trendingThr = thresholds.trendingScore ?? 45;

  let tier = 'normal';
  if (viralScore >= viralThr || (reachRatio !== null && reachRatio >= 6 && likes >= 200 && (!hasValidTime || ageHours <= platMaxH))) {
    tier = 'viral';
  } else if (viralScore >= trendingThr || (reachRatio !== null && reachRatio >= 2.5 && likes >= 80 && (!hasValidTime || ageHours <= platMaxH))) {
    tier = 'trending';
  }

  const tierMeta = tier === 'viral'
    ? { icon: '🔥', label: '爆款黑马' }
    : tier === 'trending'
      ? { icon: '🚀', label: '正在起量' }
      : { icon: '🌱', label: '持续观察' };

  const baseMetrics = {
    viralScore,
    tier,
    tierIcon: tierMeta.icon,
    tierLabel: tierMeta.label,
    ageHours: hasValidTime ? Number(ageHours.toFixed(2)) : null,
    ageLabel: hasValidTime ? formatAge(ageHours) : '本周检索',
    isFresh,
    isRecent7d,
    viewsPerHour: Math.round(viewsPerHour),
    likesPerHour: Math.round(likesPerHour),
    reachRatio: reachRatio !== null ? Number(reachRatio.toFixed(2)) : null,
    engagementRate: Number((engagementRate * 100).toFixed(2)),
    shareBookmarkRatio: Number((shareBookmarkRatio * 100).toFixed(1))
  };
  const gate = evaluateLifecycleGate(item, baseMetrics, platformPolicy);
  return { ...baseMetrics, ...gate };
}

export function buildCanonicalKey(item) {
  const plat = String(item.platform || 'unknown').toLowerCase();
  if (item.externalId) return `${plat}:${item.externalId}`;
  const cleanUrl = String(item.url || '').split('?')[0].replace(/\/$/, '').toLowerCase();
  return `${plat}:${cleanUrl}`;
}

export function mergeRadarSnapshot(existingItems, incomingItems, meta = {}) {
  const nowIso = meta.nowIso || new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const thresholds = meta.thresholds || {};
  const map = new Map();
  const scannedPlats = new Set((incomingItems || []).map(x => String(x.platform || '').toLowerCase()).filter(Boolean));

  for (const prev of existingItems || []) {
    const key = prev.key || buildCanonicalKey(prev);
    const prevPlat = String(prev.platform || '').toLowerCase();
    const keepNew = scannedPlats.size > 0 && !scannedPlats.has(prevPlat) ? Boolean(prev.isNew) : false;
    map.set(key, { ...prev, key, isNew: keepNew });
  }

  let newCount = 0;
  let updatedCount = 0;
  let surgingCount = 0;

  for (const raw of incomingItems || []) {
    const key = buildCanonicalKey(raw);
    const metrics = computeViralMetrics(raw, thresholds, nowMs, meta.platformPolicy || {});
    const prev = map.get(key);

    if (!prev) {
      newCount += 1;
      map.set(key, {
        ...raw,
        key,
        firstSeenAt: nowIso,
        lastSeenAt: nowIso,
        seenCount: 1,
        isNew: true,
        isSurging: false,
        delta: null,
        metrics,
        sourceRunUrl: raw.sourceRunUrl || meta.runUrl || null,
        sourceTaskUrl: raw.sourceTaskUrl || meta.taskUrl || null
      });
    } else {
      updatedCount += 1;
      const prevMs = Date.parse(prev.lastSeenAt || prev.firstSeenAt || nowIso);
      const elapsedH = Math.max((nowMs - prevMs) / 3600000, 0.05);
      const dViews = Math.max(0, (Number(raw.views) || 0) - (Number(prev.views) || 0));
      const dLikes = Math.max(0, (Number(raw.likes) || 0) - (Number(prev.likes) || 0));
      const dComments = Math.max(0, (Number(raw.comments) || 0) - (Number(prev.comments) || 0));
      const dBookmarks = Math.max(0, (Number(raw.bookmarks) || 0) - (Number(prev.bookmarks) || 0));
      const dShares = Math.max(0, (Number(raw.shares) || 0) - (Number(prev.shares) || 0));
      const isSurging = dViews >= 5000 || dLikes >= 100 || dBookmarks >= 50;
      if (isSurging) surgingCount += 1;

      map.set(key, {
        ...prev,
        ...raw,
        // Preserve previously enriched FxTwitter fields if incoming didn't carry them
        fxEnriched: raw.fxEnriched || prev.fxEnriched || null,
        articleTitle: raw.articleTitle || prev.articleTitle || null,
        articlePreview: raw.articlePreview || prev.articlePreview || null,
        key,
        firstSeenAt: prev.firstSeenAt || nowIso,
        lastSeenAt: nowIso,
        seenCount: (prev.seenCount || 1) + 1,
        isNew: false,
        isSurging,
        delta: {
          views: dViews,
          likes: dLikes,
          comments: dComments,
          bookmarks: dBookmarks,
          shares: dShares,
          elapsedHours: Number(elapsedH.toFixed(2)),
          viewsPerHour: Math.round(dViews / elapsedH)
        },
        metrics,
        sourceRunUrl: raw.sourceRunUrl || meta.runUrl || prev.sourceRunUrl || null,
        sourceTaskUrl: raw.sourceTaskUrl || meta.taskUrl || prev.sourceTaskUrl || null
      });
    }
  }

  const merged = Array.from(map.values()).sort((a, b) => {
    const scoreDiff = (b.metrics?.viralScore || 0) - (a.metrics?.viralScore || 0);
    if (scoreDiff !== 0) return scoreDiff;
    return (b.views || 0) - (a.views || 0);
  });

  return {
    items: merged,
    stats: {
      total: merged.length,
      incoming: (incomingItems || []).length,
      newCount,
      updatedCount,
      surgingCount
    }
  };
}

export function radarToCsv(items) {
  const headers = [
    'platform', 'tier', 'viral_score', 'is_new', 'query', 'author', 'author_followers',
    'title_or_text', 'views', 'likes', 'comments', 'shares', 'bookmarks',
    'reach_multiplier', 'age', 'url', 'source_run_url'
  ];
  const esc = (v) => {
    const s = String(v ?? '').replace(/\r?\n/g, ' ');
    return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(',')];
  for (const it of items) {
    lines.push([
      it.platform,
      it.metrics?.tierLabel || '',
      it.metrics?.viralScore ?? '',
      it.isNew ? 'NEW' : '',
      it.query || '',
      it.author || '',
      it.authorFollowers || 0,
      (it.title || it.text || '').slice(0, 140),
      it.views || 0,
      it.likes || 0,
      it.comments || 0,
      it.shares || 0,
      it.bookmarks || 0,
      it.metrics?.reachRatio ?? '',
      it.metrics?.ageLabel || '',
      it.url || '',
      it.sourceRunUrl || ''
    ].map(esc).join(','));
  }
  return '\uFEFF' + lines.join('\n');
}
