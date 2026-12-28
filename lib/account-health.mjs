// X (Twitter) Account Health Check Engine (Zero-Cookie, Zero-Risk)
// Layer 1 ($0 Free): Live FxTwitter public profile inspection + historical snapshot delta tracking.
// Layer 2 (Optional ~$0.00049 via Glasser): Search Ban / Reach Ratio / Link-Penalty diagnostics via `from:<handle>`.

function daysBetween(dateStr, nowMs) {
  if (!dateStr) return null;
  const t = Date.parse(dateStr);
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((nowMs - t) / 86400000));
}

function median(nums = []) {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function evaluateXAccountHealth({
  fxUser,
  prevSnapshot = null,
  searchCheck = null,
  nowIso = new Date().toISOString()
} = {}) {
  const nowMs = Date.parse(nowIso) || Date.now();
  const followers = Number(fxUser?.followers || 0);
  const following = Number(fxUser?.following || 0);
  const tweets = Number(fxUser?.tweets || 0);
  const likes = Number(fxUser?.likes || 0);
  const mediaCount = Number(fxUser?.mediaCount || 0);
  const isProtected = Boolean(fxUser?.protected);
  const isVerified = Boolean(fxUser?.verified);
  const accountAgeDays = daysBetween(fxUser?.joined, nowMs);

  const ffRatio = following > 0 ? Number((followers / following).toFixed(2)) : (followers > 0 ? followers : 0);
  const mediaRatio = tweets > 0 ? Number(((mediaCount / tweets) * 100).toFixed(1)) : 0;

  const deltas = prevSnapshot ? {
    sinceAt: prevSnapshot.checkedAt || null,
    followers: followers - Number(prevSnapshot.followers || 0),
    following: following - Number(prevSnapshot.following || 0),
    tweets: tweets - Number(prevSnapshot.tweets || 0)
  } : null;

  const checks = [];
  const recommendations = [];
  let score = 0;

  // 1. Public visibility & lock status (20 pts)
  if (!isProtected) {
    score += 20;
    checks.push({
      id: 'visibility',
      label: '公开可访问状态',
      status: 'pass',
      score: 20,
      maxScore: 20,
      detail: '账号公开可见，未处于锁推/冻结状态'
    });
  } else {
    checks.push({
      id: 'visibility',
      label: '公开可访问状态',
      status: 'risk',
      score: 0,
      maxScore: 20,
      detail: '账号处于受保护(锁推)状态，算法公域推荐与搜索完全失效'
    });
    recommendations.push('关闭账号“保护你的帖子”锁推设置，否则所有公域曝光与长文传播都会归零。');
  }

  // 2. X Premium / Blue verification (20 pts)
  if (isVerified) {
    score += 20;
    checks.push({
      id: 'verification',
      label: '蓝标认证与长文权重',
      status: 'pass',
      score: 20,
      maxScore: 20,
      detail: `已认证 (${fxUser?.verificationType || 'verified'})，具备 X Articles 长文与推荐加权资格`
    });
  } else {
    score += 6;
    checks.push({
      id: 'verification',
      label: '蓝标认证与长文权重',
      status: 'warn',
      score: 6,
      maxScore: 20,
      detail: '未检测到蓝标认证，无法发 X Articles 且公域权重偏低'
    });
    recommendations.push('如主攻中文科技长文与创作者分成，建议保持 X Premium 认证以解锁 Articles 与算法加权。');
  }

  // 3. Follower/Following ratio & abnormal drop guard (20 pts)
  const abnormalDrop = deltas && deltas.followers <= -100;
  let ffPts = 20;
  let ffStatus = 'pass';
  let ffDetail = `粉关比 ${ffRatio}×（${followers.toLocaleString()} 粉 / ${following.toLocaleString()} 关注），结构极健康`;
  if (ffRatio < 1 && followers > 200) {
    ffPts = 8;
    ffStatus = 'warn';
    ffDetail = `粉关比仅 ${ffRatio}×（关注数大于粉丝数），易被判定为低质量互关号`;
    recommendations.push('控制主动关注频率，清理僵尸/非垂直关注，将粉关比拉回 2× 以上。');
  } else if (ffRatio < 2 && followers > 200) {
    ffPts = 14;
    ffStatus = 'warn';
    ffDetail = `粉关比 ${ffRatio}×，处于成长区间，建议继续保持内容自然吸粉`;
  }
  if (abnormalDrop) {
    ffPts = Math.max(4, ffPts - 6);
    ffStatus = 'risk';
    ffDetail += `；⚠️ 较上次体检净掉粉 ${deltas.followers}`;
    recommendations.push(`检测到净掉粉 ${deltas.followers}，请排查近期是否触发争议话题、高频发外链或平台集中清理僵尸粉。`);
  }
  score += ffPts;
  checks.push({
    id: 'ff_ratio',
    label: '粉关结构与增粉波动',
    status: ffStatus,
    score: ffPts,
    maxScore: 20,
    detail: ffDetail
  });

  // 4. Profile conversion funnel completeness (15 pts)
  const hasAvatar = Boolean(fxUser?.avatarUrl);
  const hasBanner = Boolean(fxUser?.bannerUrl);
  const hasBio = String(fxUser?.description || '').trim().length >= 20;
  const hasWebsite = Boolean(fxUser?.website?.url || fxUser?.website?.display_url);
  const missing = [];
  if (!hasAvatar) missing.push('头像');
  if (!hasBanner) missing.push('顶部 Banner');
  if (!hasBio) missing.push('完整人设简介');
  if (!hasWebsite) missing.push('独立站/引流外链');
  const funnelPts = (hasAvatar ? 4 : 0) + (hasBanner ? 4 : 0) + (hasBio ? 4 : 0) + (hasWebsite ? 3 : 0);
  score += funnelPts;
  checks.push({
    id: 'profile_funnel',
    label: '主页转化漏斗完整度',
    status: missing.length === 0 ? 'pass' : 'warn',
    score: funnelPts,
    maxScore: 15,
    detail: missing.length === 0
      ? `头像 / Banner / 人设简介 / 外链(${fxUser?.website?.display_url || '已配'}) 全部齐全`
      : `缺少：${missing.join('、')}`
  });
  if (missing.length > 0) {
    recommendations.push(`补齐主页转化元素（${missing.join('、')}），爆文引流进主页时可显著提升关注转化率。`);
  }

  // 5. Account maturity & media richness (15 pts)
  let matPts = 0;
  if (accountAgeDays !== null) {
    matPts += accountAgeDays >= 180 ? 8 : (accountAgeDays >= 60 ? 5 : 2);
  } else {
    matPts += 5;
  }
  matPts += mediaRatio >= 10 ? 7 : (mediaRatio >= 3 ? 5 : 2);
  score += matPts;
  const ageYears = accountAgeDays !== null ? (accountAgeDays / 365).toFixed(1) : '?';
  checks.push({
    id: 'maturity_media',
    label: '账号成熟度与富媒体沉淀',
    status: matPts >= 12 ? 'pass' : 'warn',
    score: matPts,
    maxScore: 15,
    detail: `账号龄约 ${ageYears} 年（${accountAgeDays ?? '?'} 天） · 富媒体帖 ${mediaCount.toLocaleString()} 条（占总推文 ${mediaRatio}%）`
  });
  if (mediaRatio < 10) {
    recommendations.push('提高带高清图/对比卡片/短视频的原创帖比例，X 推荐流对高停留富媒体帖明显加权。');
  }

  // 6. Activity & Optional Deep Search-Ban Check (10 pts)
  let deepSearch = null;
  if (searchCheck && searchCheck.executed) {
    const foundTweets = Array.isArray(searchCheck.tweets) ? searchCheck.tweets : [];
    const foundCount = foundTweets.length;
    const viewsArr = foundTweets.map(t => Number(t.views || t.viewCount || 0)).filter(v => v > 0);
    const likesArr = foundTweets.map(t => Number(t.likes || t.likeCount || 0));
    const bmArr = foundTweets.map(t => Number(t.bookmarks || t.bookmarkCount || 0));
    const medViews = Math.round(median(viewsArr));
    const medLikes = Math.round(median(likesArr));
    const medBm = Math.round(median(bmArr));
    const reachPct = followers > 0 && medViews > 0 ? Number(((medViews / followers) * 100).toFixed(2)) : 0;
    const bmLikeRatio = medLikes > 0 ? Number((medBm / medLikes).toFixed(2)) : 0;
    const extLinkCount = foundTweets.filter(t => /https?:\/\/(?!x\.com|twitter\.com|t\.co)/i.test(t.text || '')).length;
    const extLinkPct = foundCount > 0 ? Math.round((extLinkCount / foundCount) * 100) : 0;

    let searchBanStatus = 'ok';
    let deepPts = 10;
    let deepStatus = 'pass';
    let deepDetail = `from:@${fxUser?.handle} 正常索引 ${foundCount} 条近期公开帖 · 中位曝光 ${medViews.toLocaleString()}（达粉比 ${reachPct}%） · 收藏赞比 ${bmLikeRatio}`;

    if (tweets > 5 && foundCount === 0) {
      searchBanStatus = 'suspected_search_ban';
      deepPts = 0;
      deepStatus = 'risk';
      deepDetail = `⚠️ 账号共有 ${tweets} 条推文，但 from:@${fxUser?.handle} 搜索返回 0 条，疑似触发 Search Ban（搜索屏蔽）！`;
      recommendations.push('高危：检测到搜索不可见，建议立刻停发 48–72 小时、停止刷回复/带外链，并检查近期是否触碰自动化或敏感词红线。');
    } else if (followers >= 1000 && medViews > 0 && reachPct < 2) {
      searchBanStatus = 'low_reach_warning';
      deepPts = 5;
      deepStatus = 'warn';
      deepDetail += '；⚠️ 近期中位曝光低于粉丝数的 2%，存在轻度降权或选题偏冷信号';
      recommendations.push('近期中位曝光/粉丝比低于 2%，建议正文避免直接贴裸外链（外链放一楼评论区）并减少低质转发，优先发 1–2 篇高收藏干货贴拉回权重。');
    }

    if (extLinkPct >= 50) {
      recommendations.push(`近期 ${extLinkPct}% 的帖子正文含外部链接，X 算法对正文外链降权明显，建议外链统一放一楼评论区。`);
    }

    score += deepPts;
    checks.push({
      id: 'deep_search_ban',
      label: '搜索可见性 & 限流诊断 (Glasser)',
      status: deepStatus,
      score: deepPts,
      maxScore: 10,
      detail: deepDetail
    });
    deepSearch = {
      checkedAt: nowIso,
      searchBanStatus,
      indexedCount: foundCount,
      medianViews: medViews,
      medianLikes: medLikes,
      medianBookmarks: medBm,
      reachPct,
      bmLikeRatio,
      extLinkPct,
      chargeUsd: searchCheck.chargeUsd || '0.00',
      runUrl: searchCheck.runUrl || ''
    };
  } else {
    const actPts = tweets >= 50 ? 10 : (tweets >= 10 ? 7 : 4);
    score += actPts;
    checks.push({
      id: 'activity_base',
      label: '内容活跃度（基础免费体检）',
      status: actPts >= 8 ? 'pass' : 'warn',
      score: actPts,
      maxScore: 10,
      detail: `累计发布 ${tweets.toLocaleString()} 帖${deltas ? `（较上次 ${deltas.tweets >= 0 ? '+' : ''}${deltas.tweets} 帖 / ${deltas.followers >= 0 ? '+' : ''}${deltas.followers} 粉）` : ''}；如需检测 Search Ban / 限流曝光比，可点「深度搜索可见性检测」`
    });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const hasRisk = checks.some(c => c.status === 'risk');
  const grade = (hasRisk || score < 65) ? '风险预警' : (score >= 85 ? '健康' : '需关注');
  const statusColor = grade === '健康' ? 'green' : (grade === '需关注' ? 'amber' : 'red');

  if (recommendations.length === 0) {
    recommendations.push('账号基础指标全部绿灯：继续保持「正文少裸外链 + 高收藏图文/长文 + 发后首小时回复互动」即可稳步扩权。');
  }

  return {
    checkedAt: nowIso,
    mode: deepSearch ? 'deep' : 'free',
    costUsd: deepSearch ? (deepSearch.chargeUsd || '0.00') : '0.00',
    score,
    grade,
    statusColor,
    summary: `${grade} (${score}/100) · ${followers.toLocaleString()} 粉 · 粉关比 ${ffRatio}× · ${isVerified ? '蓝标有效' : '未认证'}`,
    metrics: {
      followers,
      following,
      tweets,
      likes,
      mediaCount,
      ffRatio,
      mediaRatio,
      accountAgeDays,
      isProtected,
      isVerified,
      verificationType: fxUser?.verificationType || null
    },
    deltas,
    checks,
    deepSearch,
    recommendations
  };
}
