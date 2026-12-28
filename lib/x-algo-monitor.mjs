// X Open-Source Core Algorithm Repository Monitor (Zero npm dependencies, $0 cost)
// Tracks xai-org/x-algorithm (live production For You Rust/Phoenix codebase)
// and twitter/the-algorithm (legacy reference baseline).
// Uses raw.githubusercontent.com (no 60/hr API cap) for live Rust param & README parsing,
// plus lightweight GitHub REST API calls for commit history, file diffs, and repo metadata.

export const WATCHED_X_ALGO_REPOS = [
  {
    id: 'x-algorithm',
    owner: 'xai-org',
    repo: 'x-algorithm',
    fullName: 'xai-org/x-algorithm',
    branch: 'main',
    role: 'primary',
    label: 'X For You 核心算法主仓 (Phoenix + Value Model)'
  },
  {
    id: 'the-algorithm',
    owner: 'twitter',
    repo: 'the-algorithm',
    fullName: 'twitter/the-algorithm',
    branch: 'main',
    role: 'legacy',
    label: '初代开源算法参照仓 (SimClusters / Heavy Ranker 历史基线)'
  }
];

export const TRACKED_PARAMS = [
  // Positive action weights
  { name: 'PostVideoWeight', group: 'positive', label: '视频触发转化 (PostVideo)', unit: 'weight', file: 'home-mixer/params/param.rs', note: '极低基线概率事件的高倍数权重，视频流高潜力内容重点加权' },
  { name: 'ShareViaCopyLinkWeight', group: 'positive', label: '复制链接站外分享', unit: 'weight', file: 'home-mixer/params/param.rs', note: '最高价值的普通创作者主动传播信号：值得被复制到微信群/飞书/同事的干货' },
  { name: 'BidirectionalFollowReplyWeightBoost', group: 'positive', label: '互关好友回复额外加成', unit: 'weight', file: 'home-mixer/params/param.rs', note: '叠加在基础回复权重之上（5.0 + 15.0 = 20.0），首小时互关圈深评极其值钱' },
  { name: 'QuoteWeight', group: 'positive', label: '引用转发 (Quote)', unit: 'weight', file: 'home-mixer/params/param.rs', note: '约等于点赞权重的 10 倍，反常识洞察/对比卡/开源首测极易诱发引用二创' },
  { name: 'ReplyWeight', group: 'positive', label: '评论回复 (Reply)', unit: 'weight', file: 'home-mixer/params/param.rs', note: '高权重讨论信号，开放式痛点提问与一楼交付结构可显著抬升回复概率' },
  { name: 'ShareViaDmWeight', group: 'positive', label: '私信转发 (DM Share)', unit: 'weight', file: 'home-mixer/params/param.rs', note: '实用工具/避坑指南/省钱攻略最易触发私信转发给朋友' },
  { name: 'FollowAuthorWeight', group: 'positive', label: '主页转化关注', unit: 'weight', file: 'home-mixer/params/param.rs', note: '爆帖带动关注转化直接回馈排序分，人设简介与主页漏斗至关重要' },
  { name: 'ShareWeight', group: 'positive', label: '站内通用分享', unit: 'weight', file: 'home-mixer/params/param.rs', note: '整体分享意愿预测，收藏/抄作业型帖子通常伴随高分享率' },
  { name: 'RetweetWeight', group: 'positive', label: '纯转推 (Repost)', unit: 'weight', file: 'home-mixer/params/param.rs', note: '基础扩散杠杆，但单独纯转推的权重远低于 Quote 与 CopyLink' },
  { name: 'FavoriteWeight', group: 'positive', label: '点赞 (Favorite)', unit: 'weight', file: 'home-mixer/params/param.rs', note: '已降至 1.0 以下，单靠情绪爽文骗赞很难冲出大流量池' },
  { name: 'ContClickDwellTimeWeight', group: 'dwell', label: '点进详情页停留 (每秒)', unit: 'per_sec', file: 'home-mixer/params/param.rs', note: '信息流划过停留的 51 倍！点进长文/长贴/评论区读 30 秒贡献巨大正分' },
  { name: 'ContDwellTimeWeight', group: 'dwell', label: '信息流停留时长 (每秒)', unit: 'per_sec', file: 'home-mixer/params/param.rs', note: '刷过信息流时的基础停留权重，需靠高清信息图/短演示先停住手指' },
  { name: 'ClickWeight', group: 'dwell', label: '点击展开详情', unit: 'weight', file: 'home-mixer/params/param.rs', note: '首屏悬念钩子 +「展开/一楼领命令」驱动点进详情页，进而解锁 ClickDwell' },
  { name: 'OpenLinkWeight', group: 'dwell', label: '打开链接权重', unit: 'weight', file: 'home-mixer/params/param.rs', note: '外链本身正权仅 0.2 且易导走停留时长，正文仍建议少放裸外链、外链放一楼' },
  { name: 'PhotoExpandWeight', group: 'dwell', label: '点开大图查看', unit: 'weight', file: 'home-mixer/params/param.rs', note: '对比架构图/参数速查卡诱导用户点开看细节并拉长停留' },
  { name: 'DwellWeight', group: 'dwell', label: '有效停留概率', unit: 'weight', file: 'home-mixer/params/param.rs', note: '配合 Phoenix 完读/停留预测模型，与 NotDwelled 形成正反拉锯' },
  { name: 'VideoContinuationWeight', group: 'dwell', label: '视频连续观看 (vm-ranker)', unit: 'per_sec', file: 'vm-ranker/params.rs', note: '原生视频播完后继续停留/连播带来的额外排序收益' },
  { name: 'ProfileVisitSecsWeight', group: 'dwell', label: '主页访问停留 (vm-ranker)', unit: 'per_sec', file: 'vm-ranker/params.rs', note: '读完帖子后点进你主页继续翻看的时间也会折算排序分' },

  // Negative feedback penalties
  { name: 'ReportWeight', group: 'negative', label: '举报负反馈 (Report)', unit: 'weight', file: 'home-mixer/params/param.rs', note: '最重负向系数（作用于预测概率），避免夸大谣言、违规引流与争议谩骂' },
  { name: 'NotInterestedWeight', group: 'negative', label: '不感兴趣 (Not Interested)', unit: 'weight', file: 'home-mixer/params/param.rs', note: '标题党/文不对题/跨赛道硬蹭最容易招致「不感兴趣」，并触发缓存重排' },
  { name: 'MuteAuthorWeight', group: 'negative', label: '屏蔽作者 (Mute)', unit: 'weight', file: 'home-mixer/params/param.rs', note: '高频灌水刷屏或情绪宣泄极易触发静音，导致长效粉丝触达衰减' },
  { name: 'BlockAuthorWeight', group: 'negative', label: '拉黑作者 (Block)', unit: 'weight', file: 'home-mixer/params/param.rs', note: '强负向社交信号，同时破坏相似兴趣人群的推荐分' },
  { name: 'NotDwelledWeight', group: 'negative', label: '秒划走惩罚 (NotDwelled)', unit: 'weight', file: 'home-mixer/params/param.rs', note: '首行无钩子、大段密字无呼吸感导致用户 1 秒划走会直接吃负分' },

  // Structural gates & cold-start parameters
  { name: 'ColdStartFollowerCap', group: 'gate', label: '冷启提权粉丝上限', unit: 'followers', file: 'home-mixer/params/param.rs', note: '低于该粉丝数的账号发新帖可进入 Thompson Sampling 冷启扶持插槽 (Slot 15-16)' },
  { name: 'ColdStartMaxPostAgeSecs', group: 'gate', label: '冷启黄金考核窗口', unit: 'seconds', file: 'home-mixer/params/param.rs', note: '发帖后前 2 小时（7200s）决定是否获得冷启提权，必须抢首小时互动质量' },
  { name: 'ColdStartImpressionThreshold', group: 'gate', label: '冷启低曝光判定线', unit: 'impressions', file: 'home-mixer/params/param.rs', note: '新帖低于 200 次曝光时触发冷启探索保护，测试真实互动率' },
  { name: 'EnableViewerColdStart', group: 'gate', label: '冷启扶持开关', unit: 'bool', file: 'home-mixer/params/param.rs', note: '当前生产环境是否开启面向中小创作者的冷启扶持机制' },
  { name: 'EnableColdStartThompsonSampling', group: 'gate', label: '冷启汤普森采样探索', unit: 'bool', file: 'home-mixer/params/param.rs', note: '用贝叶斯探索给高转化新帖动态放量，而非纯按粉丝量排序' },
  { name: 'SimclustersMaxCandidateAgeHours', group: 'gate', label: '公域候选最大时效', unit: 'hours', file: 'home-mixer/params/param.rs', note: '超过 48 小时的短帖会被 AgeFilter 踢出 For You 推荐池，热点必须快打' },
  { name: 'EnablePhoenixOonReplies', group: 'gate', label: '公域推荐回复开关', unit: 'bool', file: 'home-mixer/params/param.rs', note: '关闭状态下非关注者很难刷到你的纯回复帖，扩流必须靠原创主帖或 Quote' },
  { name: 'RescoreCachedPostsAfterDontLike', group: 'gate', label: '负反馈后即时重排缓存', unit: 'bool', file: 'home-mixer/params/param.rs', note: '2026-12-24 新增机制，用户点不感兴趣后重评候选池，减少低质同质帖连刷' },
  { name: 'MinVideoDurationMs', group: 'gate', label: '有效视频最小时长', unit: 'ms', file: 'home-mixer/params/param.rs', note: '低于 10 秒的极短视频不计入 VQV 质量播放资格，演示视频建议 15–45 秒' },
  { name: 'CompletionMinVideoDurationMs', group: 'gate', label: '完播计算最小时长', unit: 'ms', file: 'home-mixer/params/param.rs', note: '30 秒以上视频才进入完播率评估池' }
];

export const DEFAULT_X_ALGO_STATE = {
  autoSyncEnabled: true,
  pollIntervalHours: 6,
  lastSyncAt: null,
  lastSyncStatus: 'never',
  lastSyncError: '',
  repos: {
    'xai-org/x-algorithm': null,
    'twitter/the-algorithm': null
  },
  paramSyncTimestamp: null,
  params: {},
  configConstants: {},
  notableUpdates: [],
  commits: [],
  latestCommitFiles: [],
  changeAlerts: [],
  syncHistory: [],
  aiBriefs: []
};

export function parseRustParams(sourceText = '') {
  const out = {};
  const syncMatch = sourceText.match(/last sync\s+([0-9TZ:\-\.]+)/i);
  const paramSyncTimestamp = syncMatch ? syncMatch[1] : null;

  const regex = /param!\(\s*([A-Za-z0-9_]+)\s*,\s*([^,]+?)\s*,\s*"([^"]+)"\s*,\s*([\s\S]*?)\s*\)\s*;/g;
  let m;
  while ((m = regex.exec(sourceText)) !== null) {
    const [, name, rustType, fsKey, rawDefault] = m;
    const cleanType = rustType.trim();
    const cleanDefault = rawDefault.trim();
    let value = cleanDefault;
    if (cleanType === 'bool') {
      value = cleanDefault === 'true';
    } else if (/^(f32|f64|i32|i64|u32|u64|usize|isize)$/.test(cleanType)) {
      const n = Number(cleanDefault.replace(/_/g, ''));
      if (Number.isFinite(n)) value = n;
    } else if (cleanType === 'String' && cleanDefault.startsWith('"') && cleanDefault.endsWith('"')) {
      value = cleanDefault.slice(1, -1);
    }
    out[name] = {
      name,
      rustType: cleanType,
      featureSwitchKey: fsKey,
      value
    };
  }
  return { paramSyncTimestamp, params: out };
}

export function parseRustConfigConstants(sourceText = '') {
  const out = {};
  const ageMatch = sourceText.match(/pub const MAX_POST_AGE:\s*u64\s*=\s*([^;]+);/);
  if (ageMatch) {
    const expr = ageMatch[1].trim();
    const mult = expr.split('*').map(s => Number(s.trim().replace(/_/g, '')));
    if (mult.every(Number.isFinite)) {
      const secs = mult.reduce((a, b) => a * b, 1);
      out.maxPostAgeSecs = secs;
      out.maxPostAgeHours = Math.round(secs / 3600);
    }
  }
  const topKMatch = sourceText.match(/pub const TOP_K_CANDIDATES_TO_SELECT:\s*usize\s*=\s*([0-9_]+);/);
  if (topKMatch) out.topKCandidates = Number(topKMatch[1].replace(/_/g, ''));
  const resSizeMatch = sourceText.match(/pub const RESULT_SIZE:\s*usize\s*=\s*([0-9_]+);/);
  if (resSizeMatch) out.resultSize = Number(resSizeMatch[1].replace(/_/g, ''));
  return out;
}

export function parseReadmeNotableUpdates(readmeText = '') {
  const idx = readmeText.indexOf('## Notable Updates');
  if (idx === -1) return [];
  const rest = readmeText.slice(idx);
  const nextSection = rest.indexOf('\n## ', 18);
  const block = nextSection !== -1 ? rest.slice(0, nextSection) : rest.slice(0, 6000);
  const updates = [];
  const parts = block.split(/\n###\s+/).slice(1);
  for (const part of parts.slice(0, 8)) {
    const lines = part.split('\n');
    const dateLabel = (lines[0] || '').trim();
    const bullets = lines
      .slice(1)
      .map(l => l.trim())
      .filter(l => l.startsWith('- ') || l.startsWith('* '))
      .map(l => l.replace(/^[-*]\s+/, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*{1,3}/g, '').trim())
      .filter(Boolean);
    if (dateLabel && bullets.length) {
      updates.push({ date: dateLabel, items: bullets.slice(0, 4) });
    }
  }
  return updates;
}

export function classifyAlgoFilePath(filename = '') {
  const f = String(filename || '');
  if (f.startsWith('home-mixer/params/') || f.startsWith('vm-ranker/params')) return { area: 'weights', label: '排序权重参数', impact: 'high' };
  if (f.startsWith('xai-value-model/') || f.startsWith('vm-ranker/') || f.includes('scorers/')) return { area: 'scoring', label: '价值打分模型', impact: 'high' };
  if (f.startsWith('phoenix/')) return { area: 'phoenix', label: 'Phoenix 召回/精排', impact: 'high' };
  if (f.startsWith('home-mixer/filters/') || f.startsWith('visibility-filtering')) return { area: 'filtering', label: '可见性与过滤规则', impact: 'medium' };
  if (f.startsWith('home-mixer/query_hydrators/') || f.startsWith('home-mixer/candidate_')) return { area: 'pipeline', label: '特征与候选管线', impact: 'medium' };
  if (f.startsWith('grox/') || f.startsWith('abuse-enforcement') || f.startsWith('botmaker') || f.startsWith('user-cred')) return { area: 'safety', label: '反作弊与安全风控', impact: 'medium' };
  return { area: 'other', label: '其他模块', impact: 'low' };
}

export function diffAlgoSnapshots(prevState, nextState) {
  const alerts = [];
  const nowIso = nextState.lastSyncAt || new Date().toISOString();
  const prevSha = prevState?.commits?.[0]?.sha || null;
  const nextSha = nextState?.commits?.[0]?.sha || null;

  if (prevSha && nextSha && prevSha !== nextSha) {
    const highFiles = (nextState.latestCommitFiles || []).filter(f => f.impact === 'high');
    alerts.push({
      id: `commit-${nextSha.slice(0, 7)}`,
      at: nowIso,
      severity: highFiles.length ? 'high' : 'info',
      kind: 'commit',
      title: `核心算法仓新提交 ${nextSha.slice(0, 7)}`,
      detail: highFiles.length
        ? `涉及高影响文件 ${highFiles.length} 个（${highFiles.slice(0, 3).map(f => f.filename).join(', ')}）`
        : `主仓已更新至 ${nextSha.slice(0, 7)}（共改动 ${(nextState.latestCommitFiles || []).length} 个文件）`
    });
  }

  const prevParams = prevState?.params || {};
  const nextParams = nextState?.params || {};
  if (Object.keys(prevParams).length > 0) {
    for (const meta of TRACKED_PARAMS) {
      const oldVal = prevParams[meta.name]?.value;
      const newVal = nextParams[meta.name]?.value;
      if (oldVal !== undefined && newVal !== undefined && oldVal !== newVal) {
        alerts.push({
          id: `param-${meta.name}-${Date.now()}`,
          at: nowIso,
          severity: 'high',
          kind: 'weight_change',
          param: meta.name,
          title: `权重变更：${meta.label} (${meta.name})`,
          detail: `${oldVal} → ${newVal}（来源 ${meta.file}）`
        });
      }
    }
  }
  return alerts;
}

async function safeFetchJson(url, headers, fetchImpl, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { headers, signal: controller.signal });
    const rateRemaining = res.headers?.get ? res.headers.get('x-ratelimit-remaining') : null;
    if (!res.ok) {
      return { ok: false, status: res.status, rateRemaining, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    return { ok: true, status: res.status, rateRemaining, data };
  } catch (err) {
    return { ok: false, status: 0, error: err.message || 'network error' };
  } finally {
    clearTimeout(timer);
  }
}

async function safeFetchText(url, headers, fetchImpl, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { headers, signal: controller.signal });
    if (!res.ok) return { ok: false, status: res.status, text: '' };
    return { ok: true, status: res.status, text: await res.text() };
  } catch (err) {
    return { ok: false, status: 0, text: '', error: err.message || 'network error' };
  } finally {
    clearTimeout(timer);
  }
}

export async function syncXAlgorithmRepos({
  prevState = DEFAULT_X_ALGO_STATE,
  fetchImpl = fetch,
  githubToken = process.env.GITHUB_TOKEN || ''
} = {}) {
  const nowIso = new Date().toISOString();
  const apiHeaders = {
    'User-Agent': 'viral-radar-studio/1.0',
    Accept: 'application/vnd.github+json'
  };
  if (githubToken) apiHeaders.Authorization = `Bearer ${githubToken}`;
  const rawHeaders = { 'User-Agent': 'viral-radar-studio/1.0' };

  const rawBase = 'https://raw.githubusercontent.com/xai-org/x-algorithm/main';

  // Fetch raw files (0 API rate-limit cost) + primary/legacy GitHub API metadata in parallel
  const [
    paramRsRes,
    vmParamRsRes,
    configRsRes,
    readmeRes,
    primaryRepoRes,
    commitsRes,
    legacyRepoRes
  ] = await Promise.all([
    safeFetchText(`${rawBase}/home-mixer/params/param.rs`, rawHeaders, fetchImpl),
    safeFetchText(`${rawBase}/vm-ranker/params.rs`, rawHeaders, fetchImpl),
    safeFetchText(`${rawBase}/home-mixer/params/config.rs`, rawHeaders, fetchImpl),
    safeFetchText(`${rawBase}/README.md`, rawHeaders, fetchImpl),
    safeFetchJson('https://api.github.com/repos/xai-org/x-algorithm', apiHeaders, fetchImpl),
    safeFetchJson('https://api.github.com/repos/xai-org/x-algorithm/commits?per_page=8', apiHeaders, fetchImpl),
    safeFetchJson('https://api.github.com/repos/twitter/the-algorithm', apiHeaders, fetchImpl)
  ]);

  const parsedMain = paramRsRes.ok ? parseRustParams(paramRsRes.text) : { paramSyncTimestamp: null, params: {} };
  const parsedVm = vmParamRsRes.ok ? parseRustParams(vmParamRsRes.text) : { paramSyncTimestamp: null, params: {} };
  const mergedAllParams = { ...parsedVm.params, ...parsedMain.params };

  // Retain only tracked params cleanly (plus preserve any previous parsed values if raw fetch failed)
  const nextParams = { ...(prevState?.params || {}) };
  for (const meta of TRACKED_PARAMS) {
    if (mergedAllParams[meta.name]) {
      nextParams[meta.name] = {
        ...mergedAllParams[meta.name],
        group: meta.group,
        label: meta.label,
        unit: meta.unit,
        file: meta.file,
        note: meta.note
      };
    }
  }

  const configConstants = configRsRes.ok
    ? { ...(prevState?.configConstants || {}), ...parseRustConfigConstants(configRsRes.text) }
    : (prevState?.configConstants || {});

  const notableUpdates = readmeRes.ok
    ? parseReadmeNotableUpdates(readmeRes.text)
    : (prevState?.notableUpdates || []);

  const prevPrimary = prevState?.repos?.['xai-org/x-algorithm'] || null;
  const primaryRepo = primaryRepoRes.ok
    ? {
        fullName: primaryRepoRes.data.full_name || 'xai-org/x-algorithm',
        description: primaryRepoRes.data.description || 'Algorithm powering the For You feed on X',
        htmlUrl: primaryRepoRes.data.html_url || 'https://github.com/xai-org/x-algorithm',
        stars: Number(primaryRepoRes.data.stargazers_count || 0),
        forks: Number(primaryRepoRes.data.forks_count || 0),
        language: primaryRepoRes.data.language || 'Rust',
        defaultBranch: primaryRepoRes.data.default_branch || 'main',
        pushedAt: primaryRepoRes.data.pushed_at || null,
        updatedAt: primaryRepoRes.data.updated_at || null
      }
    : prevPrimary;

  const prevLegacy = prevState?.repos?.['twitter/the-algorithm'] || null;
  const legacyRepo = legacyRepoRes.ok
    ? {
        fullName: legacyRepoRes.data.full_name || 'twitter/the-algorithm',
        description: legacyRepoRes.data.description || 'Source code for the X Recommendation Algorithm (2023 baseline)',
        htmlUrl: legacyRepoRes.data.html_url || 'https://github.com/twitter/the-algorithm',
        stars: Number(legacyRepoRes.data.stargazers_count || 0),
        forks: Number(legacyRepoRes.data.forks_count || 0),
        language: legacyRepoRes.data.language || 'Scala',
        defaultBranch: legacyRepoRes.data.default_branch || 'main',
        pushedAt: legacyRepoRes.data.pushed_at || null,
        updatedAt: legacyRepoRes.data.updated_at || null
      }
    : prevLegacy;

  const commits = commitsRes.ok && Array.isArray(commitsRes.data)
    ? commitsRes.data.slice(0, 8).map(c => ({
        sha: c.sha,
        shortSha: String(c.sha || '').slice(0, 7),
        date: c.commit?.author?.date || c.commit?.committer?.date || null,
        author: c.commit?.author?.name || c.author?.login || 'xAI',
        message: String(c.commit?.message || '').split('\n')[0].slice(0, 120),
        htmlUrl: c.html_url || `https://github.com/xai-org/x-algorithm/commit/${c.sha}`
      }))
    : (prevState?.commits || []);

  // Only fetch detailed commit files if latest SHA changed or we have no file list yet
  const latestSha = commits[0]?.sha || null;
  const prevSha = prevState?.commits?.[0]?.sha || null;
  let latestCommitFiles = prevState?.latestCommitFiles || [];
  if (latestSha && (latestSha !== prevSha || latestCommitFiles.length === 0)) {
    const detailRes = await safeFetchJson(`https://api.github.com/repos/xai-org/x-algorithm/commits/${latestSha}`, apiHeaders, fetchImpl);
    if (detailRes.ok && Array.isArray(detailRes.data?.files)) {
      latestCommitFiles = detailRes.data.files.slice(0, 50).map(f => {
        const cls = classifyAlgoFilePath(f.filename);
        return {
          filename: f.filename,
          status: f.status || 'modified',
          additions: Number(f.additions || 0),
          deletions: Number(f.deletions || 0),
          area: cls.area,
          areaLabel: cls.label,
          impact: cls.impact
        };
      });
    }
  }

  const rawSucceeded = paramRsRes.ok || vmParamRsRes.ok || readmeRes.ok;
  const apiSucceeded = primaryRepoRes.ok || commitsRes.ok;
  const warnings = [];
  if (!apiSucceeded) warnings.push(`GitHub API 限流或暂不可达（${primaryRepoRes.error || commitsRes.error || 'fallback'}），已通过 raw.githubusercontent.com 实时解析源码权重`);
  if (!rawSucceeded) warnings.push('源码 raw 文件拉取失败，当前沿用上次缓存快照');

  const nextState = {
    ...DEFAULT_X_ALGO_STATE,
    ...prevState,
    lastSyncAt: nowIso,
    lastSyncStatus: rawSucceeded && apiSucceeded ? 'ok' : (rawSucceeded || apiSucceeded ? 'partial' : 'error'),
    lastSyncError: warnings.join('；'),
    rateLimitRemaining: primaryRepoRes.rateRemaining ?? commitsRes.rateRemaining ?? null,
    repos: {
      'xai-org/x-algorithm': primaryRepo,
      'twitter/the-algorithm': legacyRepo
    },
    paramSyncTimestamp: parsedMain.paramSyncTimestamp || parsedVm.paramSyncTimestamp || prevState?.paramSyncTimestamp || null,
    params: nextParams,
    configConstants,
    notableUpdates,
    commits,
    latestCommitFiles
  };

  const newAlerts = diffAlgoSnapshots(prevState, nextState);
  nextState.changeAlerts = [...newAlerts, ...(prevState?.changeAlerts || [])].slice(0, 30);
  nextState.syncHistory = [
    {
      at: nowIso,
      status: nextState.lastSyncStatus,
      latestSha: commits[0]?.shortSha || null,
      paramsParsed: Object.keys(nextParams).length,
      newAlerts: newAlerts.length
    },
    ...(prevState?.syncHistory || [])
  ].slice(0, 20);

  return {
    ok: rawSucceeded || apiSucceeded,
    state: nextState,
    newAlerts,
    warnings
  };
}
