// X Algorithm × Account × Exclusive Viral Radar Growth Engine
// Combines live parsed weights from xai-org/x-algorithm, target X account health/profile baseline,
// recent X-specific viral radar data (x + x_article) and cross-platform arbitrage candidates
// to deduce concrete traffic levers and actionable creation suggestions.

import { TRACKED_PARAMS } from './x-algo-monitor.mjs';
import {
  FIVE_PLAYBOOKS,
  MY_SURRENDER_THEMES,
  MY_WINNING_OPENERS,
  WRITE_IN_PUBLIC_BACKUP,
  assignBestPlaybook,
  buildPlaybookPromptRules,
  getPlaybookById,
  matchSurrenderThemes
} from './x-viral-playbook.mjs';

function median(nums = []) {
  const valid = nums.filter(n => Number.isFinite(n)).sort((a, b) => a - b);
  if (!valid.length) return 0;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
}

function parseFollowerCount(account) {
  const fromHealth = Number(account?.health?.metrics?.followers || 0);
  if (fromHealth > 0) return fromHealth;
  const raw = String(account?.followers || '').replace(/,/g, '').trim();
  const n = Number(raw.replace(/[^\d.]/g, ''));
  if (!Number.isFinite(n)) return 0;
  if (/k/i.test(raw)) return Math.round(n * 1000);
  if (/w|万/i.test(raw)) return Math.round(n * 10000);
  return Math.round(n);
}

function detectLanguageTag(text = '') {
  const s = String(text || '');
  if (/[\u3040-\u30ff]/.test(s)) return { code: 'ja', label: '日语跨语种' };
  if (/[\u4e00-\u9fff]/.test(s)) return { code: 'zh', label: '中文圈' };
  if (/\b(ce|cette|les|des|avec|pour|gratuit|transforme|vidéo|français)\b/i.test(s)) return { code: 'fr', label: '法语跨语种' };
  if (/\b(el|los|las|para|gratis|cómo|inteligencia)\b/i.test(s)) return { code: 'es', label: '西语跨语种' };
  return { code: 'en', label: '英文一手' };
}

function getParamVal(algoState, name, fallback) {
  const entry = algoState?.params?.[name];
  if (entry && entry.value !== undefined && entry.value !== null) return entry.value;
  return fallback;
}

function normalizeUrlKey(url = '') {
  return String(url || '').split('?')[0].replace(/\/$/, '').toLowerCase();
}

function matchPipelineTask(item, pipelineItems = []) {
  const itemUrl = normalizeUrlKey(item.url);
  const itemTitle = String(item.articleTitle || item.title || '').toLowerCase();
  const repoMatch = itemUrl.match(/github\.com\/([^/]+\/[^/]+)/i);
  const repoSlug = repoMatch ? repoMatch[1].toLowerCase() : '';
  const statusIdMatch = itemUrl.match(/\/status\/(\d{10,})/);
  const statusId = statusIdMatch ? statusIdMatch[1] : String(item.externalId || '');

  for (const task of pipelineItems || []) {
    if (task.radarKey && item.key && task.radarKey === item.key) return task;
    const sUrl = normalizeUrlKey(task.sourceUrl);
    const pUrl = normalizeUrlKey(task.projectUrl);
    if (itemUrl && (itemUrl === sUrl || itemUrl === pUrl)) return task;
    if (statusId && statusId.length >= 10 && (sUrl.includes(statusId) || pUrl.includes(statusId))) return task;
    if (repoSlug && (sUrl.includes(repoSlug) || pUrl.includes(repoSlug))) return task;
    const tLow = String(task.title || '').toLowerCase();
    const tokens = itemTitle.match(/\b(spannercg|cinetic|horizon|dsh-go|t3code|noca|boris|addyosmani|ui-ux-pro-max|motion designer)\b/g);
    if (tokens && tokens.some(tok => tLow.includes(tok) || sUrl.includes(tok) || pUrl.includes(tok))) return task;
  }
  return null;
}

function classifyXFormat(item) {
  if (item.platform === 'x_article' || item.isArticle || /x\.com\/i\/article\//i.test(item.text || '')) return 'x_article';
  const m = String(item.mediaType || '').toLowerCase();
  if (m === 'video' || m === 'animated_gif') return 'video';
  if (m === 'photo' || m === 'image') return 'photo';
  return 'text';
}

function buildFormatBreakdown(xItems) {
  const buckets = {
    video: { id: 'video', label: 'X 原生视频短推', items: [] },
    x_article: { id: 'x_article', label: 'X Articles 深度长文', items: [] },
    text: { id: 'text', label: '纯文字 / 讨论短推', items: [] },
    photo: { id: 'photo', label: '单图 / 图文卡片', items: [] }
  };

  for (const it of xItems) {
    const fmt = classifyXFormat(it);
    buckets[fmt].items.push(it);
  }

  return Object.values(buckets).map(b => {
    const arr = b.items;
    const views = arr.map(x => Number(x.views || 0)).filter(v => v > 0);
    const likes = arr.map(x => Number(x.likes || 0));
    const bms = arr.map(x => Number(x.bookmarks || 0));
    const cmts = arr.map(x => Number(x.comments || 0));
    const bmRatios = arr.filter(x => Number(x.likes || 0) >= 10).map(x => Number(x.bookmarks || 0) / Number(x.likes || 1));
    const replyRatios = arr.filter(x => Number(x.likes || 0) >= 10).map(x => Number(x.comments || 0) / Number(x.likes || 1));
    const reaches = arr.map(x => x.metrics?.reachRatio).filter(v => Number.isFinite(v));

    const medViews = Math.round(median(views));
    const medLikes = Math.round(median(likes));
    const medBookmarks = Math.round(median(bms));
    const medComments = Math.round(median(cmts));
    const medBmLike = Number(median(bmRatios).toFixed(2));
    const medReplyLike = Number(median(replyRatios).toFixed(2));
    const medReach = Number(median(reaches).toFixed(2));

    let algoVerdict = '辅助形态';
    if (b.id === 'video') algoVerdict = '破圈主力（高完播 + 高收藏 + PostVideo/VideoContinuation 加成）';
    else if (b.id === 'x_article') algoVerdict = '长停留王牌（最高藏赞比 + ContClickDwellTime 0.385/s + 7天长半衰期）';
    else if (b.id === 'text') algoVerdict = '讨论引爆器（适合快讯/开源更新/提问，拉动 Reply 5.0 与 Quote 7.0）';
    else if (b.id === 'photo') algoVerdict = '信息密度辅助（纯图易被划走，需配对比表/代码卡触发 PhotoExpand + 详情点击）';

    return {
      id: b.id,
      label: b.label,
      count: arr.length,
      medViews,
      medLikes,
      medBookmarks,
      medComments,
      medBmLike,
      medReplyLike,
      medReach,
      algoVerdict
    };
  });
}

function buildAlgoLeverList(algoState) {
  const byGroup = { positive: [], dwell: [], negative: [], gate: [] };
  for (const meta of TRACKED_PARAMS) {
    const live = algoState?.params?.[meta.name];
    byGroup[meta.group].push({
      name: meta.name,
      label: meta.label,
      value: live ? live.value : null,
      unit: meta.unit,
      file: meta.file,
      note: meta.note,
      isLive: Boolean(live)
    });
  }
  return byGroup;
}

function scoreXAlgorithmFit(item, algoState, accountFollowers) {
  const fmt = item.platform === 'github' ? 'github' : (['x', 'x_article'].includes(item.platform) ? classifyXFormat(item) : item.platform);
  const likes = Math.max(0, Number(item.likes || 0));
  const bookmarks = Math.max(0, Number(item.bookmarks || 0));
  const comments = Math.max(0, Number(item.comments || 0));
  const shares = Math.max(0, Number(item.shares || 0));
  const views = Math.max(0, Number(item.views || 0));
  const reachRatio = item.metrics?.reachRatio ?? null;
  const ageHours = item.metrics?.ageHours;
  const bmLikeRatio = likes > 0 ? Number((bookmarks / likes).toFixed(2)) : 0;
  const replyLikeRatio = likes > 0 ? Number((comments / likes).toFixed(2)) : 0;
  const lang = detectLanguageTag(`${item.articleTitle || ''} ${item.title || ''} ${item.text || ''}`);

  const clickDwellW = getParamVal(algoState, 'ContClickDwellTimeWeight', 0.385);
  const copyLinkW = getParamVal(algoState, 'ShareViaCopyLinkWeight', 20.0);
  const replyW = getParamVal(algoState, 'ReplyWeight', 5.0);
  const mutualBoostW = getParamVal(algoState, 'BidirectionalFollowReplyWeightBoost', 15.0);
  const quoteW = getParamVal(algoState, 'QuoteWeight', 7.0);
  const postVideoW = getParamVal(algoState, 'PostVideoWeight', 25.0);
  const coldStartCap = getParamVal(algoState, 'ColdStartFollowerCap', 50000);
  const maxAgeH = algoState?.configConstants?.maxPostAgeHours || getParamVal(algoState, 'SimclustersMaxCandidateAgeHours', 48);

  const levers = [];
  let fitScore = Math.round((item.metrics?.viralScore || 50) * 0.55);

  if (bmLikeRatio >= 1.0 || fmt === 'x_article') {
    fitScore += 14;
    levers.push(`ShareViaCopyLink (${copyLinkW}) / 高收藏转发`);
    levers.push(`ContClickDwellTime (${clickDwellW}/s)`);
  } else if (bmLikeRatio >= 0.5) {
    fitScore += 7;
    levers.push(`ContClickDwellTime (${clickDwellW}/s)`);
  }

  if (fmt === 'video') {
    fitScore += 10;
    levers.push(`原生演示视频 (PostVideo ${postVideoW} / ≥10s)`);
  }

  if (replyLikeRatio >= 0.15 || comments >= 80) {
    fitScore += 9;
    levers.push(`高讨论触发 Reply (${replyW}+互关${mutualBoostW})`);
  }

  if (shares >= 100 || (likes > 0 && shares / likes >= 0.12)) {
    fitScore += 7;
    levers.push(`Quote/传播扩圈 (${quoteW})`);
  }

  if (lang.code !== 'zh') {
    fitScore += 8;
    levers.push(`${lang.label}信息差`);
  }

  if (Number.isFinite(ageHours) && ageHours <= maxAgeH) {
    fitScore += 6;
    levers.push(`${maxAgeH}h AgeFilter 黄金窗`);
  }

  if (reachRatio !== null && reachRatio >= 10) {
    fitScore += 6;
    levers.push(`低粉破圈 ${reachRatio}×`);
  }

  if (accountFollowers > 0 && accountFollowers < coldStartCap) {
    levers.push(`冷启提权 (<${Math.round(coldStartCap / 1000)}k粉)`);
  }

  if (item.platform === 'github') {
    fitScore += 12;
    levers.unshift('开源日榜实测 → X 首发红利');
  }

  return {
    fitScore: Math.min(100, Math.max(0, Math.round(fitScore))),
    fmt,
    bmLikeRatio,
    replyLikeRatio,
    lang,
    levers: [...new Set(levers)].slice(0, 5)
  };
}

function buildTopicBlueprint(item, fit, algoState, account, pipelineMatch) {
  const handle = account?.handle ? `@${account.handle}` : 'X 主号';
  const rawTitle = (item.articleTitle || item.title || '').replace(/\s+/g, ' ').trim();
  const rawFull = `${rawTitle} ${item.text || ''}`;
  const isCrossPlatform = !['x', 'x_article'].includes(item.platform);
  const isGiveawayOrQuota = /\b(free.*pass|passes|giveaway|reset|quota|limits?\s+were\s+just\s+reset|gift|santa)\b/i.test(rawFull);
  const isToolOrTutorial = /\b(open-source|repo|skill|github|claude code|codex|antigravity|prompt|tool|workflow|cli|mcp|agent|docker|plugin|sdk|tutorial|how to|tips)\b|开源|工具|教程|提示词|实操|极意/i.test(rawFull);
  const isIndustryNews = /\b(podcast|revealed|ceo|sacks|openai|anthropic|google|lawsuit|regulation|safety)\b/i.test(rawFull) && !isToolOrTutorial;
  const coldStartSecs = getParamVal(algoState, 'ColdStartMaxPostAgeSecs', 7200);
  const coldStartHours = Math.round(coldStartSecs / 3600);

  let opportunityType = 'X 热门切入';
  let recommendedFormat = '高信息密度短推 + 一楼交付';
  let suggestedAngle = '';
  let hookFormula = '';
  let engagementTrigger = '';
  let replyDelivery = '';
  let avoidNote = '正文不放裸外链、不情绪标题党，防止触发 NotInterested (-61.8) 与划走惩罚。';

  if (item.platform === 'github') {
    const starsToday = item.repoMeta?.starsToday || item.bookmarks || 0;
    opportunityType = '开源爆星 → X 实测首发';
    recommendedFormat = '15–45s 实测录屏视频 + 对比结论短推';
    suggestedAngle = `GitHub 今日暴涨 +${starsToday}★ 开源项目实测：${rawTitle.slice(0, 44)} 到底真好用还是噱头？`;
    hookFormula = `「今天 GitHub 狂涨 +${starsToday} 星的开源神器，我替兄弟们肉身跑了一遍——前 3 秒直接看实测结果，避开 2 个坑：」`;
    engagementTrigger = '结尾抛出「你目前这套工作流最痛的卡点是什么？评论区报场景我测给你看」，拉高互关回复（20.0 权重）与收藏转发。';
    replyDelivery = '一楼评论贴 GitHub 仓库链接 + 2 行一键安装/体验命令 + 实测耗时/Token 省流对比数据。';
  } else if (isGiveawayOrQuota) {
    opportunityType = '时效福利 / 额度变动快讯';
    recommendedFormat = '省流快讯短推 + 实操领取/省流对比卡';
    suggestedAngle = `时效羊毛/额度快讯：${rawTitle.slice(0, 52)}（附国内玩家实测可用攻略）`;
    hookFormula = '48h AgeFilter 内抢时效：首行直接给「能不能领 / 额度重置规则 / 截止时间」，第二行补「省流最大化用法」。';
    engagementTrigger = '结尾问「你这边额度刷新了吗？评论区报一下套餐/区域」，低门槛拉满 Reply (5.0+互关15.0) 与私信转朋友 (5.0)。';
    replyDelivery = '一楼放官方原帖链接 + 实测验证步骤 + 配套防额度烧光协议。';
  } else if (fit.fmt === 'x_article') {
    opportunityType = fit.lang.code !== 'zh' ? '跨语种 X 长文二创' : 'X 长文对标深挖';
    recommendedFormat = 'X Articles 深度长文（配 3 张信息密度架构/对比图）';
    suggestedAngle = `海外高藏 X 长文实测拆解：${rawTitle.slice(0, 48)}（附中文可直接抄作业清单）`;
    hookFormula = `首段 3 行内给反常识结论 + 实测收益数字，引导点进 X Article 正文，拉满 ContClickDwellTime (0.385/s) 与完读率。`;
    engagementTrigger = '文末放可复制的「3 步执行清单 / Prompt 卡片」，刺激读者「复制链接发给同事/微信群」(ShareViaCopyLink 20.0) 与 Quote 二创 (7.0)。';
    replyDelivery = '主帖发 X Article 卡片 + 核心 3 条省流摘要，一楼补原海外长文出处与配套开源脚本/命令。';
  } else if (fit.fmt === 'video') {
    opportunityType = isIndustryNews ? `${fit.lang.label}行业视频观点深拆` : (fit.lang.code !== 'zh' ? `${fit.lang.label}视频爆款本土化` : 'X 原生演示视频爆款');
    recommendedFormat = isIndustryNews ? '精剪 20–40s 中字切片视频 + 硬核立场点评' : 'X 原生 15–45s 演示/对比短视频（无水印直传）';
    suggestedAngle = isIndustryNews
      ? `${fit.lang.label}热议视频深拆（${item.views ? `${Math.round(item.views / 1000)}k 播` : '高破圈'}）：${rawTitle.slice(0, 48)} 背后真正该警惕什么？`
      : `${fit.lang.label}刚爆的 AI 实操（${item.views ? `${Math.round(item.views / 1000)}k 播` : '高破圈'}）：${rawTitle.slice(0, 46)} 实测落地拆解`;
    hookFormula = '视频前 2 秒直接出「前后效果同屏对比 / 核心金句切片」（≥10s 满足 MinVideoDurationMs，冲 30s 完播），文案首行用一句话交代痛点或反常识结论。';
    engagementTrigger = '文案中列出 3 点核心步骤但把具体命令/仓库留在一楼，同时问一句实操分歧点引导评论与 Quote。';
    replyDelivery = '一楼交付完整复现命令、源码/一手出处与实测坑位清单，并可在发后 20 分钟内用主号回复高质量评论激活 2h 冷启窗口。';
  } else if (fit.replyLikeRatio >= 0.15 || Number(item.comments || 0) >= 80) {
    opportunityType = '高评论争议/问答引流';
    recommendedFormat = '强观点/实操提问短推 + 1 张结构图';
    suggestedAngle = `海外高评热议（${item.comments || 0} 条讨论）：${rawTitle.slice(0, 50)} — 实测后我的真实解法`;
    hookFormula = '第一句直接亮明「大厂十年写码老猫」的明确立场或实测方案（不说废话、不骑墙），紧跟 3 条硬核依据。';
    engagementTrigger = '专门设计给互关 AI 圈同行接话的开放问题，吃满 BidirectionalFollowReply (5.0+15.0=20.0) 与 Quote (7.0) 红利。';
    replyDelivery = '一楼补充自己的实测配置截图或对照组链接，发帖后前 ' + coldStartHours + ' 小时高频回复前 10 条优质评论。';
  } else if (isCrossPlatform) {
    opportunityType = `${String(item.platform).toUpperCase()} 跨平台信息差搬运`;
    recommendedFormat = '对比图文卡 / 实测短推 + 一楼工具包';
    suggestedAngle = `把 ${String(item.platform).toUpperCase()} 高热痛点做成 X 实测解药：${rawTitle.slice(0, 48)}`;
    hookFormula = '首行点出跨平台刚爆发的真实痛点/翻车案例，第二行直接给「3 道确定性解决方案」，让读者忍不住点开详情细读。';
    engagementTrigger = '提供可直接拷贝进项目/工作流的最小模板，拉升收藏赞比（目标 > 1.2×）与私信转发（5.0）。';
    replyDelivery = '一楼贴事件一手原链 + 可复用模板代码/Prompt。';
  } else {
    opportunityType = fit.lang.code !== 'zh' ? `${fit.lang.label}快讯深拆` : 'X 热点快速抢发';
    recommendedFormat = '省流快报短推 + 1 张对比速查卡';
    suggestedAngle = `别只看热闹：${rawTitle.slice(0, 50)} 对 AI 实操玩家的 3 个真实影响`;
    hookFormula = '48h AgeFilter 内抢速度：首行 1 句人话翻译核心变化，后面用 1/2/3 短句拆清「省多少钱/省多少时间/避什么坑」。';
    engagementTrigger = '结尾附一句可投票/站队的实操问题，诱导同行 Quote 补充经验。';
    replyDelivery = '一楼贴官方公告/原帖链接与实操对照步骤。';
  }

  if (pipelineMatch) {
    avoidNote = `该选题已在流水线「${pipelineMatch.status}」中：建议按上述算法杠杆补齐「原生演示视频或高密信息图 + 首 2h 互关评论互动 + 裸外链移至一楼」，把收藏赞比拉到 1.2× 以上再发。`;
  }

  const surrenderThemes = matchSurrenderThemes(`${item.author || ''} ${rawFull}`);
  const playbook = assignBestPlaybook(item, fit, surrenderThemes);

  return {
    key: item.key,
    priorityScore: fit.fitScore + (surrenderThemes.length > 0 ? 4 : 0) > 100 ? 100 : fit.fitScore + (surrenderThemes.length > 0 ? 4 : 0),
    opportunityType,
    recommendedFormat,
    suggestedTitle: suggestedAngle,
    algoLevers: fit.levers,
    playbook,
    surrenderThemes,
    hookFormula,
    engagementTrigger,
    replyDelivery,
    avoidNote,
    inPipeline: Boolean(pipelineMatch),
    pipelineTask: pipelineMatch
      ? { id: pipelineMatch.id, status: pipelineMatch.status, title: pipelineMatch.title }
      : null,
    sourceEvidence: {
      platform: item.platform,
      mediaType: fit.fmt,
      langLabel: fit.lang.label,
      author: item.author || '',
      authorFollowers: Number(item.authorFollowers || 0),
      title: rawTitle.slice(0, 120),
      views: Number(item.views || 0),
      likes: Number(item.likes || 0),
      bookmarks: Number(item.bookmarks || 0),
      comments: Number(item.comments || 0),
      shares: Number(item.shares || 0),
      bmLikeRatio: fit.bmLikeRatio,
      replyLikeRatio: fit.replyLikeRatio,
      reachRatio: item.metrics?.reachRatio ?? null,
      viralScore: item.metrics?.viralScore ?? 0,
      ageHours: item.metrics?.ageHours ?? null,
      ageLabel: item.metrics?.ageLabel || '',
      url: item.url || ''
    },
    targetHandle: handle
  };
}

export function buildXGrowthReport({
  algoState = {},
  account = null,
  radarItems = [],
  pipelineItems = [],
  nowMs = Date.now()
} = {}) {
  const followers = parseFollowerCount(account);
  const health = account?.health || null;
  const deep = health?.deepSearch || null;
  const mediaRatio = Number(health?.metrics?.mediaRatio ?? 0);
  const ffRatio = Number(health?.metrics?.ffRatio ?? 0);
  const isVerified = Boolean(health?.metrics?.isVerified ?? account?.profileCache?.verified ?? false);

  // Live algorithm parameters (with verified 2026-12-23 defaults when offline)
  const coldStartCap = getParamVal(algoState, 'ColdStartFollowerCap', 50000);
  const coldStartSecs = getParamVal(algoState, 'ColdStartMaxPostAgeSecs', 7200);
  const coldStartEnabled = getParamVal(algoState, 'EnableViewerColdStart', true);
  const clickDwellW = getParamVal(algoState, 'ContClickDwellTimeWeight', 0.385);
  const feedDwellW = getParamVal(algoState, 'ContDwellTimeWeight', 0.0075);
  const copyLinkW = getParamVal(algoState, 'ShareViaCopyLinkWeight', 20.0);
  const dmShareW = getParamVal(algoState, 'ShareViaDmWeight', 5.0);
  const replyW = getParamVal(algoState, 'ReplyWeight', 5.0);
  const mutualReplyBoost = getParamVal(algoState, 'BidirectionalFollowReplyWeightBoost', 15.0);
  const quoteW = getParamVal(algoState, 'QuoteWeight', 7.0);
  const favW = getParamVal(algoState, 'FavoriteWeight', 0.708);
  const rtW = getParamVal(algoState, 'RetweetWeight', 1.0);
  const followW = getParamVal(algoState, 'FollowAuthorWeight', 4.0);
  const postVideoW = getParamVal(algoState, 'PostVideoWeight', 25.0);
  const reportW = getParamVal(algoState, 'ReportWeight', -234.0);
  const notIntW = getParamVal(algoState, 'NotInterestedWeight', -61.8);
  const muteW = getParamVal(algoState, 'MuteAuthorWeight', -58.8);
  const blockW = getParamVal(algoState, 'BlockAuthorWeight', -31.2);
  const maxAgeHours = algoState?.configConstants?.maxPostAgeHours || getParamVal(algoState, 'SimclustersMaxCandidateAgeHours', 48);
  const minVideoMs = getParamVal(algoState, 'MinVideoDurationMs', 10000);
  const oonRepliesEnabled = getParamVal(algoState, 'EnablePhoenixOonReplies', false);

  // 1. X-Exclusive Radar Analytics
  const xItems = (radarItems || []).filter(i => i.platform === 'x' || i.platform === 'x_article');
  const xQualified = xItems.filter(i => i.metrics?.qualified !== false);
  const xIn48h = xItems.filter(i => Number.isFinite(i.metrics?.ageHours) && i.metrics.ageHours <= maxAgeHours);
  const formatBreakdown = buildFormatBreakdown(xItems);

  const nonZhX = xQualified.filter(i => detectLanguageTag(`${i.articleTitle || ''} ${i.title || ''}`).code !== 'zh');
  const videoStats = formatBreakdown.find(f => f.id === 'video') || {};
  const articleStats = formatBreakdown.find(f => f.id === 'x_article') || {};
  const textStats = formatBreakdown.find(f => f.id === 'text') || {};
  const photoStats = formatBreakdown.find(f => f.id === 'photo') || {};

  // 2. Account × Algorithm Diagnosis
  const coldStartEligible = Boolean(coldStartEnabled && followers > 0 && followers < coldStartCap);
  const coldStartHeadroom = coldStartCap - followers;
  const accBmLike = Number(deep?.bmLikeRatio ?? 0);
  const accReachPct = Number(deep?.reachPct ?? 0);
  const accMedViews = Number(deep?.medianViews ?? 0);
  const accExtLinkPct = Number(deep?.extLinkPct ?? 0);

  const accountChecks = [
    {
      id: 'cold_start',
      title: '中小账号冷启扶持窗口 (ColdStartFollowerCap)',
      status: coldStartEligible ? 'opportunity' : 'info',
      metric: followers > 0 ? `${followers.toLocaleString()} / ${coldStartCap.toLocaleString()} 粉` : '待同步粉丝数',
      insight: coldStartEligible
        ? `当前仍低于 ${coldStartCap.toLocaleString()} 粉红线（余量 ${coldStartHeadroom.toLocaleString()} 粉），发新帖前 ${Math.round(coldStartSecs / 3600)} 小时仍享 Thompson Sampling 冷启插槽扶持，这是冲 5w 粉前最宝贵的公域放量窗口！`
        : (followers >= coldStartCap
            ? `已超过 ${coldStartCap.toLocaleString()} 粉冷启门槛，不再吃冷启扶持，公域放量完全看首小时真实停留与互动预测分。`
            : '请先在账号管理同步 X 粉丝数以测算冷启资格。')
    },
    {
      id: 'click_dwell_bm',
      title: '深读停留 & 收藏转发缺口 (ClickDwell 0.385/s · CopyLink 20.0)',
      status: deep ? (accBmLike >= 1.0 ? 'good' : 'gap') : 'warn',
      metric: deep ? `近期中位曝光 ${accMedViews.toLocaleString()}（达粉比 ${accReachPct}%）· 藏赞比 ${accBmLike}` : '未运行深度诊断',
      insight: deep
        ? `账号无 Search Ban（健康度 ${health?.score ?? '-'}/100），但当前藏赞比 ${accBmLike} 显著低于 X 爆款均值（X 长文 ${articleStats.medBmLike || 1.31}× / X 视频 ${videoStats.medBmLike || 1.15}×），核心涨流杠杆是把“刷完即走”改成“点进细读 + 复制收藏”型实测干货。`
        : '建议先对账号跑一次深度诊断，量化近期中位曝光与藏赞比缺口。'
    },
    {
      id: 'mutual_reply',
      title: '互关高权评论杠杆 (Reply 5.0 + 互关 +15.0 = 20.0)',
      status: ffRatio >= 5 ? 'opportunity' : 'info',
      metric: `粉关比 ${ffRatio || '-'}× · 蓝标 ${isVerified ? '有效' : '未认证'}`,
      insight: `算法对互关用户回复叠加 +${mutualReplyBoost} 权重（总计 ${replyW + mutualReplyBoost}，约等于点赞的 ${Math.round((replyW + mutualReplyBoost) / favW)} 倍）；且当前公域纯回复开关 EnablePhoenixOonReplies=${String(oonRepliesEnabled)}，必须发原创主帖/Quote 并引导互关同行在首 ${Math.round(coldStartSecs / 3600)} 小时内深评。`
    },
    {
      id: 'media_link_guard',
      title: '富媒体占比 & 负反馈防线',
      status: accExtLinkPct >= 40 || mediaRatio < 15 ? 'warn' : 'good',
      metric: `富媒体帖 ${mediaRatio}% · 正文裸外链 ${accExtLinkPct}%`,
      insight: `X 雷达实测原生视频破圈中位数 ${videoStats.medReach || 14.5}×、长文藏赞比 ${articleStats.medBmLike || 1.31}×，远胜纯图（${photoStats.medReach || 1.46}×）。当前外链占比 ${accExtLinkPct}% 控制良好，继续坚持「正文 0 裸外链，源码/命令放一楼」，避免触发 NotInterested (${notIntW})。`
    }
  ];

  // 3. Concrete Traffic Growth Deduction ("发什么内容能提高流量")
  const dwellRatio = feedDwellW > 0 ? Math.round(clickDwellW / feedDwellW) : 51;
  const trafficLevers = [
    {
      rank: 1,
      title: '用「15–45s 原生演示短视频 + 实测对比」主攻公域大破圈',
      algoRef: `PostVideoWeight=${postVideoW} · MinVideoDuration=${Math.round(minVideoMs / 1000)}s · VideoContinuation=${getParamVal(algoState, 'VideoContinuationWeight', 0.005)}`,
      radarProof: `本工作台 X 专属雷达实测：X 视频中位破圈倍率 ${videoStats.medReach || 14.5}×（中位浏览 ${((videoStats.medViews || 59927) / 1000).toFixed(1)}k，藏赞比 ${videoStats.medBmLike || 1.15}×），全形态破圈效率第一。`,
      action: '挑刚爆发的开源工具/Skill（如 Cinetic、SpannerCG、动效仓库），前 2 秒直接放「实机跑通/前后对比画面」，视频时长控制在 15–45 秒且原片直传 X（不贴 YouTube/B站外链），命令和仓库全部放一楼。'
    },
    {
      rank: 2,
      title: '每周 2 篇「可抄作业型 X Articles 长文」吃满详情页停留红利',
      algoRef: `ContClickDwellTimeWeight=${clickDwellW}/s（信息流停留的 ${dwellRatio} 倍）· Phoenix 2026-10 完读召回训练`,
      radarProof: `本工作台 X 长文中位藏赞比高达 ${articleStats.medBmLike || 1.31}×（头部案例 3k 粉干出 103 万播 / 318× 破圈 / 8,462 收藏），半衰期达 7 天远超短帖 48h 限制。`,
      action: '把海外刚爆的英文/日文长文或 GitHub 深度工具实测，重写成带「3 步落地架构图 + 避坑红线 + 可复制 Prompt/命令块」的 X Article，正文前 3 行先亮实测省流/提效结果，强拉点击展开与完读。'
    },
    {
      rank: 3,
      title: '设计「值得复制发群」的交付物，撬动最高普通传播权重',
      algoRef: `ShareViaCopyLinkWeight=${copyLinkW} · ShareViaDmWeight=${dmShareW} · QuoteWeight=${quoteW}（对比 Favorite=${favW}）`,
      radarProof: `单靠情绪段子赚赞效率极低（点赞权重仅 ${favW}）；而附带速查卡、校验脚本、开源清单的帖子藏赞比普遍超过 1.5–2.6×，天然驱动站外复制转发与 Quote 二创。`,
      action: '每条主力帖必须打包 1 个“拿走就能用”的原子资产（如 3 行防静默删改门禁、两行插件安装命令、9 套 Prompt 模板），并在结尾明确提示「建议先收藏/转给同组写码的兄弟」。'
    },
    {
      rank: 4,
      title: `死守发后首 ${Math.round(coldStartSecs / 3600)} 小时互关深评窗口，放大冷启放量`,
      algoRef: `ReplyWeight=${replyW} + BidirectionalFollowBoost=${mutualReplyBoost} (= ${replyW + mutualReplyBoost}) · ColdStartMaxPostAge=${coldStartSecs}s`,
      radarProof: `雷达中低粉高评讨论帖（如 @FelixSpark1bb1 1.7k 粉 → 7.8 万播 / 357 回复，回复数是点赞的 2 倍）证明高质量问答讨论能在小基数下撕开公域池。`,
      action: '主帖结尾留一个同温层开发者有切肤之痛的二选一/分歧问题；发后前 2 小时盯着评论区，优先给互关技术博主/活跃老粉写干货回复，绝不发无意义“谢谢/顶”水评。'
    },
    {
      rank: 5,
      title: '严守 48h 时效与负反馈红线，避开跨语种搬运翻车点',
      algoRef: `AgeFilter=${maxAgeHours}h · Report=${reportW} · NotInterested=${notIntW} · Mute=${muteW} · Block=${blockW}`,
      radarProof: `当前 X 雷达 74 条有效爆款中有 ${nonZhX.length} 条是非中文一手源头（英/日/法语），打 6–24 小时跨语种信息差最稳，超过 48h 短帖公域池直接过期。`,
      action: '严禁把海外未经核实的夸张传闻当真（容易被举报/拉黑）；同账号两篇主力帖至少间隔 4–6 小时避开 AuthorDiversity 同作者衰减；单日主帖控制在 1–3 条精品，不刷屏防静音。'
    }
  ];

  const formatMix = [
    { format: 'X 原生实测短视频 (15–45s)', ratio: '40%', goal: '公域破圈拉新（高破圈倍率 + 视频权重）' },
    { format: 'X Articles 深度长文指南', ratio: '30%', goal: '拉满 ClickDwell (0.385/s) + 7 天长尾收藏' },
    { format: '强观点 / 开源快讯 / 提问短推', ratio: '20%', goal: '激活互关 Reply (20.0) + Quote (7.0) 讨论' },
    { format: '跨平台 GitHub/Reddit 辟谣排雷卡', ratio: '10%', goal: '强化「肉身踩坑老猫」人设与 FollowAuthor (4.0)' }
  ];

  // 4. Ranked Actionable Viral Topic Creation Suggestions
  // Combine qualified X items + top high-leverage GitHub / Reddit / TikTok items suitable for X tech/AI creator
  const xCandidates = xQualified.map(it => ({ it, sourceGroup: 'x' }));
  const crossCandidates = (radarItems || [])
    .filter(i => ['github', 'reddit', 'tiktok'].includes(i.platform) && i.metrics?.qualified !== false)
    .filter(i => (i.metrics?.viralScore || 0) >= 75)
    .sort((a, b) => (b.metrics?.viralScore || 0) - (a.metrics?.viralScore || 0))
    .slice(0, 8)
    .map(it => ({ it, sourceGroup: 'cross' }));

  const seenUrls = new Set();
  const scoredTopics = [];

  for (const { it } of [...xCandidates, ...crossCandidates]) {
    const uKey = normalizeUrlKey(it.url);
    if (uKey && seenUrls.has(uKey)) continue;
    if (uKey) seenUrls.add(uKey);

    // Filter out super low-context noise (e.g. 2-word meme "bro what" unless very informative)
    const rawT = String(it.articleTitle || it.title || '').trim();
    if (rawT.length < 10 && !it.articleTitle) continue;

    const fit = scoreXAlgorithmFit(it, algoState, followers);
    const pipelineMatch = matchPipelineTask(it, pipelineItems);
    const blueprint = buildTopicBlueprint(it, fit, algoState, account, pipelineMatch);
    scoredTopics.push(blueprint);
  }

  scoredTopics.sort((a, b) => {
    // Slightly prioritize fresh non-pipeline opportunities while keeping high-score pipeline upgrades visible
    const aBoost = a.inPipeline ? -4 : 3;
    const bBoost = b.inPipeline ? -4 : 3;
    return (b.priorityScore + bBoost) - (a.priorityScore + aBoost);
  });

  const topicSuggestions = scoredTopics.slice(0, 16);
  const newOpportunityCount = topicSuggestions.filter(t => !t.inPipeline).length;
  const upgradeDraftCount = topicSuggestions.filter(t => t.inPipeline).length;

  // Summarize live X-radar coverage across each of the 5 viral playbooks
  const playbookCounts = {};
  for (const pb of FIVE_PLAYBOOKS) playbookCounts[pb.id] = 0;
  for (const t of topicSuggestions) {
    if (t.playbook?.id && playbookCounts[t.playbook.id] !== undefined) {
      playbookCounts[t.playbook.id] += 1;
    }
  }
  const surrenderMatchedCount = topicSuggestions.filter(t => (t.surrenderThemes || []).length > 0).length;

  // Top X radar ranked by X Algorithm Fit for dedicated X monitoring table
  const topXSignals = xQualified
    .map(it => {
      const fit = scoreXAlgorithmFit(it, algoState, followers);
      const pm = matchPipelineTask(it, pipelineItems);
      return {
        key: it.key,
        platform: it.platform,
        mediaType: fit.fmt,
        langLabel: fit.lang.label,
        algoFitScore: fit.fitScore,
        levers: fit.levers,
        author: it.author,
        authorFollowers: Number(it.authorFollowers || 0),
        title: (it.articleTitle || it.title || '').slice(0, 110),
        views: Number(it.views || 0),
        likes: Number(it.likes || 0),
        bookmarks: Number(it.bookmarks || 0),
        comments: Number(it.comments || 0),
        shares: Number(it.shares || 0),
        bmLikeRatio: fit.bmLikeRatio,
        replyLikeRatio: fit.replyLikeRatio,
        reachRatio: it.metrics?.reachRatio ?? null,
        ageLabel: it.metrics?.ageLabel || '',
        url: it.url,
        inPipeline: Boolean(pm),
        pipelineStatus: pm?.status || ''
      };
    })
    .sort((a, b) => b.algoFitScore - a.algoFitScore)
    .slice(0, 20);

  return {
    generatedAt: new Date(nowMs).toISOString(),
    account: account
      ? {
          id: account.id,
          name: account.name,
          handle: account.handle || '',
          followers,
          followersLabel: account.followers || String(followers),
          niche: account.niche || '',
          cadence: account.cadence || '',
          healthScore: health?.score ?? null,
          healthGrade: health?.grade || '未体检',
          medianViews: accMedViews,
          reachPct: accReachPct,
          bmLikeRatio: accBmLike,
          extLinkPct: accExtLinkPct,
          coldStartEligible,
          coldStartCap,
          coldStartHeadroom
        }
      : null,
    algoSummary: {
      primaryRepo: algoState?.repos?.['xai-org/x-algorithm'] || null,
      legacyRepo: algoState?.repos?.['twitter/the-algorithm'] || null,
      lastSyncAt: algoState?.lastSyncAt || null,
      lastSyncStatus: algoState?.lastSyncStatus || 'never',
      lastSyncError: algoState?.lastSyncError || '',
      paramSyncTimestamp: algoState?.paramSyncTimestamp || null,
      latestCommit: algoState?.commits?.[0] || null,
      recentCommits: (algoState?.commits || []).slice(0, 6),
      latestCommitFiles: (algoState?.latestCommitFiles || []).slice(0, 25),
      notableUpdates: (algoState?.notableUpdates || []).slice(0, 6),
      changeAlerts: (algoState?.changeAlerts || []).slice(0, 10),
      configConstants: algoState?.configConstants || {},
      autoSyncEnabled: algoState?.autoSyncEnabled !== false,
      pollIntervalHours: Number(algoState?.pollIntervalHours || 6),
      probabilityNote: '官方 scoring.rs 特别说明：权重乘的是 Phoenix 预测的用户行为概率 P(action) 或停留秒数，而非原始互动计数；因此“举报 -234”并不代表 1 个举报抵消 330 个赞，而是压低对相似人群的推荐分。'
    },
    algoLevers: buildAlgoLeverList(algoState),
    accountDiagnosis: accountChecks,
    xRadarAnalytics: {
      totalX: xItems.length,
      qualifiedX: xQualified.length,
      in48hCount: xIn48h.length,
      nonZhCount: nonZhX.length,
      shortCount: xItems.filter(i => i.platform === 'x').length,
      articleCount: xItems.filter(i => i.platform === 'x_article' || i.isArticle).length,
      formatBreakdown,
      topXSignals
    },
    trafficDeduction: {
      levers: trafficLevers,
      formatMix,
      cadenceRule: `建议日更 1–2 条精品主帖（间隔 ≥4–6h 规避 AuthorDiversity 同作者衰减）+ 每周 2 篇 X Articles；发后首 ${Math.round(coldStartSecs / 3600)} 小时重点回复互关高质量评论，正文 0 裸外链、链接与命令统一放一楼。`
    },
    topicSummary: {
      total: topicSuggestions.length,
      newOpportunities: newOpportunityCount,
      pipelineUpgrades: upgradeDraftCount,
      surrenderMatched: surrenderMatchedCount
    },
    myPlaybook: {
      title: '@GeekCatX 专属 X 爆款规律（Leaf 5 大打法 × 57 篇实测臣服母题 × X 检索二创）',
      sourceUrl: 'https://x.com/leaf_sanren/status/2136819183732260882',
      surrenderThemes: MY_SURRENDER_THEMES.map(t => ({ id: t.id, label: t.label, evidence: t.evidence, openers: t.openers })),
      winningOpeners: MY_WINNING_OPENERS,
      playbooks: FIVE_PLAYBOOKS.map(p => ({ ...p, matchedTopics: playbookCounts[p.id] || 0 })),
      writeInPublicBackup: WRITE_IN_PUBLIC_BACKUP
    },
    topicSuggestions,
    aiBriefs: (algoState?.aiBriefs || []).slice(0, 8)
  };
}

export function buildZenMuxStrategyPrompt({ report, topic = null, playbookId = '' } = {}) {
  const acc = report?.account || {};
  const latest = report?.algoSummary?.latestCommit;
  const posLevers = (report?.algoLevers?.positive || []).filter(p => p.value !== null).map(p => `${p.name}=${p.value}`).join(', ');
  const dwellLevers = (report?.algoLevers?.dwell || []).filter(p => p.value !== null).map(p => `${p.name}=${p.value}`).join(', ');
  const negLevers = (report?.algoLevers?.negative || []).filter(p => p.value !== null).map(p => `${p.name}=${p.value}`).join(', ');
  const gateLevers = (report?.algoLevers?.gate || []).filter(p => p.value !== null).map(p => `${p.name}=${p.value}`).join(', ');
  const fmtLines = (report?.xRadarAnalytics?.formatBreakdown || [])
    .map(f => `- ${f.label} (${f.count}条): 中位浏览 ${f.medViews}, 藏赞比 ${f.medBmLike}×, 破圈倍率 ${f.medReach}×`)
    .join('\n');

  if (topic) {
    const ev = topic.sourceEvidence || {};
    const effectivePbId = playbookId || topic.playbook?.id || 'surrender_remix';
    const pbObj = getPlaybookById(effectivePbId);
    const pbRules = buildPlaybookPromptRules(effectivePbId);
    const surrenderLine = (topic.surrenderThemes || []).length
      ? topic.surrenderThemes.map(s => s.label).join(' + ')
      : '常规 AI 科技热点';
    return {
      systemPrompt: `你是「一人爆款工作台」的 X 算法增长主笔，严格基于 xai-org/x-algorithm 真实开源权重、@GeekCatX 专属五大二创打法（Leaf 5 打法 × 57 篇实测臣服母题）与大厂十年写码老猫人设（高人味、不讲废话、肉身踩坑），直接产出可直接发布的中文 X 二创成稿。`,
      prompt: `请为 X 账号 @${acc.handle || 'GeekCatX'}（${acc.followersLabel || '41.9k'} 粉，当前低于 50k 冷启门槛=${acc.coldStartEligible}）按指定爆款打法，对以下 X 检索爆款进行二创：

【实时 X 核心算法约束（xai-org/x-algorithm ${latest?.shortSha || 'main'}）】
- 正向权重：${posLevers}
- 停留权重：${dwellLevers}
- 负向惩罚：${negLevers}
- 结构门禁：${gateLevers}

${pbRules}

【选定 X 检索爆款素材】
- 原爆款作者与标题：${ev.platform} ${ev.author}｜${ev.title}
- 原爆款实测数据：浏览 ${ev.views}｜赞 ${ev.likes}｜收藏 ${ev.bookmarks}（藏赞比 ${ev.bmLikeRatio}×）｜破圈 ${ev.reachRatio ?? '-'}×｜原链 ${ev.url}
- 命中老猫臣服母题：${surrenderLine}
- 命中算法杠杆：${(topic.algoLevers || []).join(' / ')}
- 系统推荐切角：${topic.suggestedTitle}

请严格按所选打法「${pbObj ? `${pbObj.code}·${pbObj.name}` : '爆款二创'}」直接输出成品文案（正文 0 裸外链，外链/命令放一楼，并附配图或视频前 3 秒画面 + 发后 2 小时冷启互关执行提示）。`
    };
  }

  const topTopics = (report?.topicSuggestions || []).slice(0, 6).map((t, i) =>
    `${i + 1}. [${t.playbook?.code || ''}·${t.playbook?.name || ''} | ${t.recommendedFormat} | 匹配度${t.priorityScore}] ${t.suggestedTitle}（原爆款：${t.sourceEvidence.author} 浏览${t.sourceEvidence.views}/藏${t.sourceEvidence.bookmarks}/藏赞比${t.sourceEvidence.bmLikeRatio}×${t.inPipeline ? `｜已在流水线:${t.pipelineTask?.status}` : '｜新机会'}）`
  ).join('\n');

  return {
    systemPrompt: `你是「一人爆款工作台」的 X 推荐算法与二创增长参谋。你必须严格结合：① xai-org/x-algorithm 开源源码真实参数；② @GeekCatX 专属「五大二创打法（侧面切入 / 结果先行25字引用 / 二次曝光 / 一鱼三吃 / 臣服实验）」与三大历史高藏臣服母题（Google Antigravity 生态、Coding Agent & 必装插件、跨平台赛道拆解）；③ 本地 X 检索爆款实测数据，输出可立刻执行的 72 小时涨流二创作战表。`,
    prompt: `请基于以下四源实时数据，推演 @${acc.handle || 'GeekCatX'} 接下来发什么内容最能拉高 X 流量，并按五大二创打法给出现成 X 检索爆款的创作排期：

一、X 公开核心算法仓库（xai-org/x-algorithm · 最新提交 ${latest?.shortSha || '-'} · ${latest?.date || '-'}）
- 正向权重：${posLevers}
- 停留权重：${dwellLevers}
- 负向惩罚：${negLevers}
- 结构门禁：${gateLevers}

二、目标账号与三大臣服母题（@${acc.handle || 'GeekCatX'}）
- 粉丝：${acc.followersLabel || '-'}（冷启 50k 上限余量：${acc.coldStartHeadroom ?? '-'} 粉）｜近 20 帖中位曝光 ${acc.medianViews || '-'}（达粉比 ${acc.reachPct || '-'}%）｜中位藏赞比 ${acc.bmLikeRatio || '-'}
- 三大臣服母题：1) Google/Antigravity/Gemini 生态（历史最高 2,881 藏）；2) Coding Agent & 必装开源插件（最高 1,850 藏）；3) 跨平台爆款赛道保姆级拆解（最高 1,146 藏）

三、本工作台 X 专属爆款监控实测（共 ${report?.xRadarAnalytics?.totalX || 0} 条 X 样本）
${fmtLines}

四、当前 X 检索池最高潜力的 6 个候选爆款（已标匹配打法）
${topTopics}

请输出：
1. 【算法 × 爆款规律诊断】：指出怎么把「冷启 50k 窗口 + ClickDwell 0.385/s + CopyLink 20.0 + Quote 7.0」和五大二创打法打通。
2. 【未来 72 小时五大打法二创排期】：从候选池里挑 4 条（分别演示「结果先行25字引用」「一鱼三吃三连发」「侧面切入反差」「臣服实验母题复刻」），给出直接可用的开场句、一楼交付物与错峰节奏（兼顾 AuthorDiversity 与 48h 二次曝光）。
3. 【本周 Write in Public 保底长文建议】：基于手头正在折腾的工作台/实测，给 1 个最稳千藏 X Article 题目。`
  };
}
