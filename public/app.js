const STAGES = ['选题池', '深度测评', '拆解复刻', '改写成稿', '已发布'];
const PLATFORM_COLORS = {
  x: '#111111',
  x_article: '#1d4ed8',
  tiktok: '#00a884',
  youtube: '#e52d27',
  instagram: '#d62976',
  reddit: '#ff4500',
  threads: '#222222',
  bilibili: '#fb7299',
  github: '#24292f',
  douyin: '#161823',
  xiaohongshu: '#ff2442'
};

let APP = null;
let filterTier = 'qualified';
let filterPlat = 'all';
let pipelineAccFilter = 'all';
let sortBy = 'score';
let selectedPlatforms = new Set();
let pgMode = 'chat';
let xAlgoAccountId = '';
let xAlgoSubTab = 'weights';
let xAlgoTopicFilter = 'all';
let xAlgoPlaybookFilter = 'all';
let xAlgoBriefIdx = 0;

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtCompact(n) {
  const v = Number(n) || 0;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(Math.round(v));
}

function toast(msg, ms = 3000) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), ms);
}

function openModal(html) {
  $('#modal-box').innerHTML = html;
  $('#modal-bg').classList.add('open');
}

function closeModal() {
  $('#modal-bg').classList.remove('open');
}
window.closeModal = closeModal;

$('#modal-bg').addEventListener('click', (e) => {
  if (e.target.id === 'modal-bg') closeModal();
});

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts
  });
  return res.json();
}

// Nav tabs
function switchTab(tab) {
  $$('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  ['radar', 'xstrategy', 'benchmarks', 'pipeline', 'accounts', 'playground'].forEach(t => {
    const el = $(`#tab-${t}`);
    if (el) el.classList.toggle('hidden', t !== tab);
  });
}
window.switchTab = switchTab;

$$('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

function calcEstUsd() {
  if (!APP?.catalog) return '0.0000';
  const kws = ($('#cfg-keywords').value || '').split(/[,，\n]/).map(s => s.trim()).filter(Boolean);
  const kwCount = Math.max(1, kws.length);
  let micro = 0;
  for (const pid of selectedPlatforms) {
    const spec = APP.catalog[pid];
    if (!spec) continue;
    const mult = spec.perKeyword === false ? 1 : kwCount;
    micro += Math.round(Number(spec.estUsd) * 1e6) * mult;
  }
  return (micro / 1e6).toFixed(4);
}

function getEffectivePolicy(pid) {
  const def = APP?.catalog?.[pid]?.lifecycle || { windowDays: 7, maxAgeHours: 168, pollIntervalHours: 24, minLikes: 50, minViews: 0 };
  const ov = APP?.radar?.config?.platformPolicy?.[pid] || {};
  return { ...def, ...ov };
}

function calcAdaptiveMonthlyUsd() {
  if (!APP?.catalog) return '0.00';
  const kws = ($('#cfg-keywords').value || '').split(/[,，\n]/).map(s => s.trim()).filter(Boolean);
  const kwCount = Math.max(1, kws.length);
  let micro = 0;
  for (const pid of selectedPlatforms) {
    const spec = APP.catalog[pid];
    if (!spec) continue;
    const pol = getEffectivePolicy(pid);
    const runsPerMonth = Math.max(1, Math.round((30 * 24) / Math.max(1, Number(pol.pollIntervalHours || 24))));
    const callsPerRun = spec.perKeyword === false ? 1 : kwCount;
    micro += Math.round(Number(spec.estUsd) * 1e6) * callsPerRun * runsPerMonth;
  }
  return (micro / 1e6).toFixed(2);
}

function updateCostPreview() {
  const est = calcEstUsd();
  $('#btn-est-usd').textContent = `$${est}`;
  const monthly = calcAdaptiveMonthlyUsd();
  $('#kpi-radar-monthly').textContent = `按分平台自适应频率（X 每4h / Reddit 每6h / 慢热平台每日），月均约 $${monthly}`;
}

async function loadState() {
  const r = await api('/api/state');
  if (!r.ok) return toast('加载工作台状态失败');
  APP = r;
  selectedPlatforms = new Set(r.radar.config.platforms || ['x', 'tiktok', 'youtube', 'instagram']);
  renderAll();
}

async function checkCliStatus() {
  const r = await api('/api/glasser/status');
  const badge = $('#cli-status-badge');
  if (r.cliReady) {
    badge.className = 'badge green';
    badge.textContent = `CLI 直连就绪 · 余额 $${r.availableUsd}`;
  } else {
    badge.className = 'badge amber';
    badge.textContent = 'MCP 推送模式（运行 glasser login 可启用网页直扫）';
  }
}

function renderAll() {
  const { db, radar, catalog } = APP;
  const items = radar.items || [];
  const newItems = items.filter(i => i.isNew);
  const viralItems = items.filter(i => i.metrics?.tier === 'viral');
  const trendingItems = items.filter(i => i.metrics?.tier === 'trending');

  // Sidebar
  $('#pill-radar').textContent = items.length;
  if ($('#pill-xalgo')) {
    const xaTopics = APP.xAlgoReport?.topicSummary?.newOpportunities;
    const xaAlerts = APP.xAlgoReport?.algoSummary?.changeAlerts?.length || 0;
    $('#pill-xalgo').textContent = xaAlerts > 0 ? `${xaAlerts}异动` : (xaTopics !== undefined ? `${xaTopics}选题` : '—');
  }
  $('#pill-bm').textContent = db.benchmarks.length;
  $('#pill-tasks').textContent = db.pipeline.length;
  $('#pill-acc').textContent = db.accounts.length;
  const pgHist = db.playground?.history || [];
  const pgGw = db.playground?.gateway || {};
  if ($('#pill-pg')) $('#pill-pg').textContent = pgHist.length;
  if ($('#sb-gateway-status')) {
    $('#sb-gateway-status').textContent = pgGw.hasApiKey
      ? `ZenMux · 已就绪 (${pgGw.apiKeyMasked || '已配置'})`
      : 'ZenMux · 待填 Key';
    $('#sb-gateway-status').style.color = pgGw.hasApiKey ? 'var(--green)' : 'var(--blue)';
  }
  $('#sb-glasser-usd').textContent = `$${radar.ledger.totalUsd || '0.00000'}`;
  $('#sb-popost-credits').textContent = db.ledger.remainingCredits ? db.ledger.remainingCredits.toLocaleString() : '点击同步';
  $('#sb-owner').textContent = `${db.studio?.owner || 'Creator'} · Viral Radar`;
  if (radar.ledger.lastTaskUrl) {
    const lnk = $('#sb-task-link');
    lnk.href = radar.ledger.lastTaskUrl;
    lnk.classList.remove('hidden');
  }

  // KPIs
  $('#kpi-radar-total').textContent = `${items.length} 条`;
  $('#kpi-radar-new').textContent = radar.config.schedule.lastRunAt
    ? `本次新增 ${newItems.length} 条 · 最近巡检 ${new Date(radar.config.schedule.lastRunAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}`
    : '等待首次巡检';
  $('#kpi-radar-hot').textContent = `${viralItems.length} / ${trendingItems.length}`;
  $('#kpi-radar-cost').textContent = `$${radar.ledger.totalUsd || '0.00000'}`;

  const sch = radar.config.schedule || {};
  $('#kpi-sched-status').textContent = sch.enabled ? '分平台智能巡检 · 运行中' : '分平台智能巡检 · 待开启';
  $('#kpi-sched-status').style.color = sch.enabled ? 'var(--green)' : 'var(--text)';
  $('#kpi-sched-sub').textContent = `X短帖4h · Reddit 6h · TikTok 12h · 长尾24h · 上限 $${sch.maxUsdPerRun || '1.00'}`;

  // Config deck
  $('#cfg-keywords').value = (radar.config.keywords || []).join(', ');
  $('#cfg-sched-on').checked = Boolean(sch.enabled);
  $('#cfg-max-usd').value = sch.maxUsdPerRun || '1.00';

  $('#cfg-platforms').innerHTML = Object.values(catalog).map(p => {
    const on = selectedPlatforms.has(p.id);
    const pol = getEffectivePolicy(p.id);
    return `
      <button type="button" class="plat-toggle ${on ? 'on' : ''}" data-pid="${p.id}" title="${escapeHtml((p.lifecycle?.reason || p.note) + ' | 每' + pol.pollIntervalHours + 'h巡检')}">
        <span>${escapeHtml(p.label)}</span>
        <span class="price">$${p.estUsd} · ${pol.pollIntervalHours}h</span>
      </button>
    `;
  }).join('');
  $$('.plat-toggle').forEach(btn => {
    btn.onclick = () => {
      const pid = btn.dataset.pid;
      if (selectedPlatforms.has(pid)) selectedPlatforms.delete(pid);
      else selectedPlatforms.add(pid);
      btn.classList.toggle('on', selectedPlatforms.has(pid));
      updateCostPreview();
    };
  });
  updateCostPreview();

  // Platform filter chips (sorted cleanly with per-platform item counts)
  const platCounts = {};
  for (const it of items) platCounts[it.platform] = (platCounts[it.platform] || 0) + 1;
  const activePlats = Object.keys(catalog).filter(p => platCounts[p] > 0);
  for (const p of Object.keys(platCounts)) {
    if (!activePlats.includes(p)) activePlats.push(p);
  }
  $('#filter-plat-group').innerHTML = [
    `<button type="button" class="filter-pill ${filterPlat === 'all' ? 'active' : ''}" data-plat="all">全部平台 (${items.length})</button>`,
    ...activePlats.map(p => `<button type="button" class="filter-pill ${filterPlat === p ? 'active' : ''}" data-plat="${p}">${escapeHtml(catalog[p]?.label || p.toUpperCase())} (${platCounts[p]})</button>`)
  ].join('');

  renderRadarFeed();
  renderXStrategy();
  renderBenchmarks();
  renderKanban();
  renderAccountsAndLedgers();
  renderPlayground();
}

function applyTierFilter(list) {
  if (filterTier === 'qualified') return list.filter(i => i.metrics?.qualified !== false);
  if (filterTier === 'in_window') return list.filter(i => i.metrics?.inWindow !== false);
  if (filterTier === 'new') return list.filter(i => i.isNew);
  if (filterTier === 'viral') return list.filter(i => i.metrics?.tier === 'viral' && i.metrics?.inWindow !== false);
  if (filterTier === 'hot') return list.filter(i => (i.metrics?.tier === 'viral' || i.metrics?.tier === 'trending') && i.metrics?.inWindow !== false);
  return list;
}

function renderRadarFeed() {
  const { radar, catalog } = APP;
  const tierScoped = applyTierFilter((radar.items || []).slice());

  // Recompute platform pill counts dynamically for the active tier filter so user never clicks into an unexpected 0
  const platCounts = {};
  for (const it of tierScoped) platCounts[it.platform] = (platCounts[it.platform] || 0) + 1;
  const allPlatsWithAny = Object.keys(catalog).filter(p => (radar.items || []).some(i => i.platform === p));
  $('#filter-plat-group').innerHTML = [
    `<button type="button" class="filter-pill ${filterPlat === 'all' ? 'active' : ''}" data-plat="all">全部平台 (${tierScoped.length})</button>`,
    ...allPlatsWithAny.map(p => `<button type="button" class="filter-pill ${filterPlat === p ? 'active' : ''}" data-plat="${p}">${escapeHtml(catalog[p]?.label || p.toUpperCase())} (${platCounts[p] || 0})</button>`)
  ].join('');

  let items = filterPlat === 'all' ? tierScoped : tierScoped.filter(i => i.platform === filterPlat);

  items.sort((a, b) => {
    if (sortBy === 'views') return (b.views || 0) - (a.views || 0);
    if (sortBy === 'likes') return (b.likes || 0) - (a.likes || 0);
    if (sortBy === 'reach') return (b.metrics?.reachRatio || 0) - (a.metrics?.reachRatio || 0);
    if (sortBy === 'newest') return (Date.parse(b.createdAt || 0) || 0) - (Date.parse(a.createdAt || 0) || 0);
    return (b.metrics?.viralScore || 0) - (a.metrics?.viralScore || 0) || (b.views || 0) - (a.views || 0);
  });

  // Update pill active state & result counter
  $$('#filter-tier-group .filter-pill').forEach(b => b.classList.toggle('active', b.dataset.tier === filterTier));
  $$('#filter-plat-group .filter-pill').forEach(b => b.classList.toggle('active', b.dataset.plat === filterPlat));
  const platLabel = filterPlat === 'all' ? '全部平台' : (catalog[filterPlat]?.label || filterPlat.toUpperCase());
  const countBadge = $('#filter-count-badge');
  if (countBadge) countBadge.textContent = `${platLabel} · 显示 ${items.length} 条`;

  const feed = $('#radar-feed');
  if (!items.length) {
    feed.innerHTML = `<div class="empty-state">当前筛选条件下暂无雷达数据。点击右上角「立即全网巡检」或通过 Antigravity Glasser MCP 跑一轮真实数据即可实时显示。</div>`;
    return;
  }

  feed.innerHTML = items.map(it => {
    const m = it.metrics || {};
    const tierCls = m.tier === 'viral' ? 'red' : m.tier === 'trending' ? 'amber' : 'green';
    const pColor = PLATFORM_COLORS[it.platform] || '#1a73e8';
    const platName = catalog[it.platform]?.label || it.platform.toUpperCase();
    const keyEnc = encodeURIComponent(it.key);

    return `
      <div class="radar-card tier-${m.tier || 'normal'}">
        <div class="rc-top">
          <div class="rc-badges">
            <span class="badge" style="background:${pColor};color:#fff;border-color:${pColor};">${escapeHtml(platName)}</span>
            <span class="badge ${tierCls}">${m.tierIcon || '🌱'} ${m.tierLabel || '观察'} · ${m.viralScore ?? 0}分</span>
            ${it.isNew ? '<span class="badge green">NEW 新冒头</span>' : ''}
            ${it.isSurging ? '<span class="badge red">↑ 增速飙升</span>' : ''}
            ${m.isStale ? '<span class="badge">超窗老帖</span>' : ''}
            ${m.meetsTakeoff === false ? '<span class="badge">未达起量线</span>' : ''}
            ${it.isArticle ? '<span class="badge blue">X 长文</span>' : ''}
            ${it.nativeLabels?.isLowFansButHot ? '<span class="badge purple">低粉爆款</span>' : ''}
            ${it.fxEnriched ? '<span class="badge purple">FxTwitter 已精读</span>' : ''}
          </div>
          <span class="badge">${escapeHtml(m.ageLabel || '近期')}</span>
        </div>

        <div class="rc-author">
          <strong>${escapeHtml(it.author || it.authorName || '匿名作者')}</strong>
          ${it.authorFollowers ? `<span>${fmtCompact(it.authorFollowers)} 粉</span>` : ''}
          ${it.query ? `<span class="badge">#${escapeHtml(it.query)}</span>` : ''}
          ${it.durationSeconds ? `<span>${Math.round(it.durationSeconds)}s</span>` : ''}
        </div>

        <div class="rc-title">${escapeHtml(it.articleTitle || it.title || '(无标题)')}</div>
        ${it.articlePreview
          ? `<div class="rc-article-box"><strong>X Article 摘要：</strong>${escapeHtml(it.articlePreview.slice(0, 180))}…</div>`
          : (it.text && it.text !== it.title ? `<div class="rc-text">${escapeHtml(it.text)}</div>` : '')}

        <div class="rc-metrics">
          ${it.platform === 'github' ? `
            <span><b>⭐ Stars</b>${fmtCompact(it.repoMeta?.stars ?? it.likes)}</span>
            <span><b>📈 近期涨星</b>+${fmtCompact(it.repoMeta?.starsToday ?? it.bookmarks)}</span>
            <span><b>🍴 Forks</b>${fmtCompact(it.repoMeta?.forks ?? it.shares)}</span>
            ${it.repoMeta?.language ? `<span><b>语言</b>${escapeHtml(it.repoMeta.language)}</span>` : ''}
          ` : `
            ${it.views > 0 ? `<span><b>浏览</b>${fmtCompact(it.views)}</span>` : ''}
            <span><b>赞</b>${fmtCompact(it.likes)}</span>
            ${it.comments > 0 ? `<span><b>评</b>${fmtCompact(it.comments)}</span>` : ''}
            ${it.shares > 0 ? `<span><b>转</b>${fmtCompact(it.shares)}</span>` : ''}
            ${it.bookmarks > 0 ? `<span><b>藏</b>${fmtCompact(it.bookmarks)}</span>` : ''}
            ${m.reachRatio != null ? `<span><b>破圈</b>${m.reachRatio}×</span>` : ''}
            ${m.viewsPerHour > 0 ? `<span><b>流速</b>${fmtCompact(m.viewsPerHour)}/h</span>` : ''}
          `}
        </div>

        ${it.delta && (it.delta.views > 0 || it.delta.likes > 0 || it.delta.bookmarks > 0) ? `
          <div class="rc-delta">
            较上次巡检 (${it.delta.elapsedHours}h):
            ${it.delta.views > 0 ? `+${fmtCompact(it.delta.views)} 览` : ''}
            ${it.delta.likes > 0 ? `+${fmtCompact(it.delta.likes)} 赞` : ''}
            ${it.delta.bookmarks > 0 ? `+${fmtCompact(it.delta.bookmarks)} 藏` : ''}
          </div>
        ` : ''}

        <div class="rc-actions">
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <a class="btn btn-sm" href="${escapeHtml(it.url)}" target="_blank">原帖 ↗</a>
            ${it.sourceRunUrl ? `<a class="btn btn-sm" href="${escapeHtml(it.sourceRunUrl)}" target="_blank">溯源 ↗</a>` : ''}
            ${it.platform === 'x' ? `<button class="btn btn-sm btn-purple" onclick="enrichViaFx('${escapeHtml(it.url)}', this)">⚡ FxTwitter 复查</button>` : ''}
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button class="btn btn-sm btn-green" onclick="promoteToPipeline('${keyEnc}')">📌 入选题池</button>
            ${catalog[it.platform]?.popostSupported !== false ? `<button class="btn btn-sm btn-primary" onclick="sendToPopost('${keyEnc}', this)">🎬 popost 拆解</button>` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function renderBenchmarks() {
  const list = $('#benchmarks-list');
  const bms = APP.db.benchmarks || [];
  if (!bms.length) {
    list.innerHTML = `<div class="empty-state">暂未解析爆款对标。可在「爆款监控雷达」里挑中黑马爆款点「🎬 popost 拆解」，或直接在上方粘贴链接入库。</div>`;
    return;
  }
  list.innerHTML = bms.map(bm => `
    <div class="card">
      <div class="card-head">
        <div>
          <span class="badge blue">${escapeHtml(bm.platform)}</span>
          <strong style="margin-left:6px;">${escapeHtml(bm.title)}</strong>
          <div class="card-sub" style="margin-top:4px;">${escapeHtml(bm.formula)}</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${bm.localVideoPath && bm.shots === 0 ? `<button class="btn btn-sm btn-primary" onclick="describeBenchmark('${bm.id}', this)">深度拆解分镜</button>` : ''}
          <button class="btn btn-sm btn-green" onclick="promoteBenchmarkToPipeline('${bm.id}')">📝 转入测评与改写链路</button>
          <a class="btn btn-sm" href="${escapeHtml(bm.sourceUrl)}" target="_blank">原帖 ↗</a>
        </div>
      </div>
      <div class="bm-layout">
        <div>
          ${bm.referenceVideoUrl
            ? `<video controls preload="metadata" src="${bm.referenceVideoUrl}" ${bm.coverUrl ? `poster="${bm.coverUrl}"` : ''}></video>`
            : bm.coverUrl
              ? `<img src="${bm.coverUrl}" style="width:100%;border-radius:8px;border:1px solid var(--border);" />`
              : `<div style="padding:26px;background:var(--bg-subtle);border-radius:8px;text-align:center;color:var(--text-muted);">已入库文本/图文对标</div>`}
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
            <span class="badge">${escapeHtml(bm.resolution)}</span>
            <span class="badge">镜头 ${bm.shots || '待拆'}</span>
            <span class="badge green">解析 ${bm.parseCredits} + 拆解 ${bm.describeCredits} 积分</span>
          </div>
        </div>
        <div class="shot-grid">
          ${(bm.shotHighlights || []).map(s => `
            <div class="shot-item">
              <img src="${s.thumb}" loading="lazy" />
              <div class="shot-body"><strong>${escapeHtml(s.stage)}</strong><div style="color:var(--text-muted);">${escapeHtml(s.desc)}</div></div>
            </div>
          `).join('') || '<div style="grid-column:1/-1;color:var(--text-muted);font-size:12.5px;padding:18px;background:var(--bg-subtle);border-radius:8px;">视频类对标可点击「深度拆解分镜」抽取逐镜关键帧与音轨结构。</div>'}
        </div>
      </div>
    </div>
  `).join('');
}

function normalizeStage(s) {
  if (STAGES.includes(s)) return s;
  if (s === '拆解中' || s === '生成中') return '拆解复刻';
  if (s === '质检待发') return '改写成稿';
  return '选题池';
}

function renderKanban() {
  const accounts = APP.db.accounts || [];
  const accMap = Object.fromEntries(accounts.map(a => [a.id, a.name]));

  // Populate account filter select
  const sel = $('#pipeline-acc-filter');
  if (sel) {
    sel.innerHTML = [
      `<option value="all">全部账号 · ${(APP.db.pipeline || []).length} 条选题</option>`,
      ...accounts.map(a => {
        const cnt = (APP.db.pipeline || []).filter(t => t.accountId === a.id).length;
        return `<option value="${a.id}">${escapeHtml(a.name)} · ${cnt} 条</option>`;
      })
    ].join('');
    sel.value = pipelineAccFilter;
  }

  const allTasks = (APP.db.pipeline || []).map(t => ({ ...t, _stage: normalizeStage(t.status) }));
  const scoped = pipelineAccFilter === 'all' ? allTasks : allTasks.filter(t => t.accountId === pipelineAccFilter);

  // Funnel summary bar
  const qualRadar = (APP.radar.items || []).filter(i => i.metrics?.qualified !== false).length;
  const funnelSteps = [
    { lbl: '① 雷达有效黑马', num: qualRadar, color: 'var(--blue)' },
    ...STAGES.map((st, idx) => ({
      lbl: `${['②', '③', '④', '⑤', '⑥'][idx]} ${st}`,
      num: scoped.filter(t => t._stage === st).length,
      color: st === '已发布' ? 'var(--green)' : st === '深度测评' ? 'var(--purple)' : 'var(--text)'
    }))
  ];
  $('#pipeline-funnel').innerHTML = funnelSteps.map(f => `
    <div class="funnel-step">
      <span class="funnel-step-lbl">${f.lbl}</span>
      <span class="funnel-step-num" style="color:${f.color};">${f.num}</span>
    </div>
  `).join('');

  const board = $('#kanban-board');
  board.innerHTML = STAGES.map((stage, si) => {
    const cards = scoped.filter(t => t._stage === stage);
    const nextStage = STAGES[(si + 1) % STAGES.length];
    const badgeCls = stage === '已发布' ? 'green' : stage === '深度测评' ? 'purple' : stage === '拆解复刻' ? 'amber' : 'blue';
    return `
      <div class="kanban-col">
        <div class="kanban-col-head"><span>${stage}</span><span class="badge ${badgeCls}">${cards.length}</span></div>
        ${cards.map(t => {
          const ev = t.evaluation || {};
          const hasEval = Boolean(ev.verdict || ev.highlights || ev.pitfalls);
          const hasDraft = Boolean((t.draftText || '').trim());
          return `
            <div class="task-card">
              <div class="task-title">${escapeHtml(t.title)}</div>
              <div class="task-meta">
                <span class="badge">${escapeHtml(t.platform)}</span>
                <span class="badge blue">${escapeHtml(t.type)}</span>
                ${hasEval ? '<span class="badge purple">已测评</span>' : ''}
                ${t.benchmarkId ? '<span class="badge amber">已挂 popost</span>' : ''}
                ${hasDraft ? '<span class="badge green">已成稿</span>' : ''}
              </div>
              ${ev.verdict ? `<div class="task-eval-chip"><strong>实测结论：</strong>${escapeHtml(ev.verdict.slice(0, 72))}</div>` : ''}
              ${t.note ? `<div class="task-note">${escapeHtml(t.note)}</div>` : ''}
              <div class="task-actions">
                <span style="font-size:11px;color:var(--text-muted);">${escapeHtml(accMap[t.accountId] || '未指定账号')}</span>
                <div style="display:flex;gap:4px;flex-wrap:wrap;">
                  <button class="btn btn-sm btn-purple" onclick="openTaskWorkbench('${t.id}')">📝 测评/改写</button>
                  <button class="btn btn-sm" onclick="advanceTask('${t.id}','${nextStage}')">→ ${nextStage}</button>
                  <button class="btn btn-sm btn-danger" onclick="deleteTask('${t.id}')">×</button>
                </div>
              </div>
            </div>
          `;
        }).join('') || '<div style="font-size:12px;color:#9aa0a6;padding:8px 2px;">暂无条目</div>'}
      </div>
    `;
  }).join('');
}

function renderAccountsAndLedgers() {
  const tasks = APP.db.pipeline || [];
  $('#accounts-grid').innerHTML = (APP.db.accounts || []).map(a => {
    const owned = tasks.filter(t => t.accountId === a.id);
    const activeCount = owned.filter(t => normalizeStage(t.status) !== '已发布').length;
    const pubCount = owned.filter(t => normalizeStage(t.status) === '已发布').length;
    const isX = String(a.platform || '').toUpperCase() === 'X' || /x\.com|twitter\.com/i.test(a.profileUrl || '');
    const stCls = a.status === '活跃运营' ? 'green' : a.status === '筹备中' ? 'amber' : '';
    const h = a.health || null;
    const healthHtml = isX ? (h ? `
      <div class="health-box h-${escapeHtml(h.statusColor || 'green')}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="badge ${escapeHtml(h.statusColor || 'green')}">🩺 ${escapeHtml(h.grade)} ${h.score}/100</span>
            <span class="mono" style="font-size:11.5px;color:var(--text);">粉关比 ${h.metrics?.ffRatio ?? '-'}× · ${h.metrics?.isVerified ? '蓝标有效' : '未认证'}</span>
            ${h.deltas ? `<span class="mono" style="font-size:11px;color:${h.deltas.followers >= 0 ? 'var(--green)' : 'var(--red)'};">(${h.deltas.followers >= 0 ? '+' : ''}${h.deltas.followers}粉 / ${h.deltas.tweets >= 0 ? '+' : ''}${h.deltas.tweets}帖)</span>` : ''}
          </div>
          <span style="font-size:11px;color:var(--text-muted);">${h.mode === 'deep' ? '深度 Search Ban 检测' : '免费体检 $0'} · ${new Date(h.checkedAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        <div class="health-chips">
          ${(h.checks || []).map(c => `<span class="h-chip ${escapeHtml(c.status)}" title="${escapeHtml(c.detail)}">${c.status === 'pass' ? '✓' : (c.status === 'warn' ? '!' : '✕')} ${escapeHtml(c.label)}</span>`).join('')}
        </div>
      </div>
    ` : `
      <div class="health-box">
        <div style="font-size:12px;color:var(--text-muted);">🩺 尚未做 X 账号健康体检：支持 <strong>$0 免费零风控体检</strong>（公开状态/蓝标/粉关比/主页漏斗/掉粉趋势）及可选 <strong>Glasser 深度 Search Ban 检测</strong>。</div>
      </div>
    `) : '';
    return `
      <div class="acc-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span class="badge blue">${escapeHtml(a.platform)}</span>
              <strong style="font-size:15.5px;">${escapeHtml(a.name)}</strong>
              <span class="badge ${stCls}">${escapeHtml(a.status || '活跃运营')}</span>
            </div>
            <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">
              ${a.handle ? `<span class="mono">@${escapeHtml(a.handle)}</span> · ` : ''}
              ${escapeHtml(a.role || '创作者主号')} · ${escapeHtml(a.niche || '')}
            </div>
          </div>
          ${a.profileUrl ? `<a class="btn btn-sm" href="${escapeHtml(a.profileUrl)}" target="_blank">主页 ↗</a>` : ''}
        </div>

        <div class="acc-stats">
          <div><div class="acc-stat-lbl">粉丝规模</div><div class="acc-stat-val">${escapeHtml(a.followers || '—')}</div></div>
          <div><div class="acc-stat-lbl">篇均阅读</div><div class="acc-stat-val">${escapeHtml(a.avgViews || '—')}</div></div>
          <div><div class="acc-stat-lbl">更新频率</div><div class="acc-stat-val">${escapeHtml(a.cadence || '—')}</div></div>
          <div><div class="acc-stat-lbl">进行中 / 已发</div><div class="acc-stat-val" style="color:var(--blue);">${activeCount} / ${pubCount}</div></div>
        </div>

        ${healthHtml}

        <div style="font-size:12px;color:var(--text-muted);line-height:1.5;">
          ${escapeHtml(a.note || '暂无备注')}
          ${a.syncedAt ? `<span style="margin-left:8px;color:var(--green);">· FxTwitter 同步于 ${new Date(a.syncedAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>` : ''}
        </div>

        <div class="acc-foot">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${isX ? `<button class="btn btn-sm btn-purple" onclick="runAccountHealthCheck('${a.id}', 'free', this)">🩺 免费健康体检 ($0)</button>` : ''}
            ${isX ? `<button class="btn btn-sm btn-primary" onclick="openXStrategyForAccount('${a.id}')">📡 算法涨流推演</button>` : ''}
            ${isX && h ? `<button class="btn btn-sm" onclick="openAccountHealthModal('${a.id}')">📊 体检报告</button>` : ''}
            <button class="btn btn-sm btn-green" onclick="filterPipelineByAccount('${a.id}')">📋 查看名下选题 (${owned.length})</button>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-sm" onclick="openAccountModal('${a.id}')">✏️ 编辑</button>
            <button class="btn btn-sm btn-danger" onclick="deleteAccount('${a.id}')">删除</button>
          </div>
        </div>
      </div>
    `;
  }).join('') || '<div class="empty-state">暂无运营账号，点击右上角「+ 新增运营账号」建立你的创作者矩阵。</div>';

  const gLedger = APP.radar.ledger;
  $('#ledger-glasser-total').textContent = `$${gLedger.totalUsd || '0.00000'}`;
  $('#glasser-ledger-body').innerHTML = (gLedger.entries || []).slice(0, 30).map(e => `
    <tr>
      <td class="mono" style="color:var(--text-muted);white-space:nowrap;">${new Date(e.at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
      <td><strong>${escapeHtml(e.platformLabel || e.platform)}</strong> · ${escapeHtml(e.query || '-')}</td>
      <td class="mono">${e.itemCount}</td>
      <td>${e.runUrl ? `<a href="${escapeHtml(e.runUrl)}" target="_blank" style="color:var(--blue);">Run ↗</a>` : '-'}</td>
      <td class="num" style="color:var(--green);">$${escapeHtml(e.chargeUsd)}</td>
    </tr>
  `).join('') || '<tr><td colspan="5" style="color:var(--text-muted);text-align:center;">暂无 Glasser 消费记录</td></tr>';

  const pLedger = APP.db.ledger;
  $('#ledger-popost-total').textContent = `已耗 ${pLedger.spentCredits} / 余 ${pLedger.remainingCredits}`;
  $('#popost-ledger-body').innerHTML = (pLedger.items || []).map(it => `
    <tr>
      <td class="mono" style="color:var(--text-muted);white-space:nowrap;">${escapeHtml(it.date)}</td>
      <td>${escapeHtml(it.item)}</td>
      <td class="num">${it.credits}</td>
    </tr>
  `).join('') || '<tr><td colspan="3" style="color:var(--text-muted);text-align:center;">暂无 popost 积分消耗</td></tr>';
}

// Actions
$('#filter-tier-group').addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-pill');
  if (!btn) return;
  filterTier = btn.dataset.tier;
  renderRadarFeed();
});
$('#filter-plat-group').addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-pill');
  if (!btn) return;
  filterPlat = btn.dataset.plat;
  renderRadarFeed();
});
$('#sort-select').onchange = (e) => { sortBy = e.target.value; renderRadarFeed(); };
$('#cfg-keywords').oninput = updateCostPreview;

$('#btn-lifecycle-modal').onclick = () => {
  const rows = Object.values(APP.catalog).map(p => {
    const pol = getEffectivePolicy(p.id);
    return `
      <tr>
        <td><strong>${escapeHtml(p.label)}</strong><div style="font-size:11px;color:var(--text-muted);">${escapeHtml(p.lifecycle?.reason || p.note)}</div></td>
        <td><input type="number" min="1" max="30" class="text-input mono pol-win" data-pid="${p.id}" value="${pol.windowDays}" style="width:62px;padding:4px 6px;" /></td>
        <td><input type="number" min="1" max="168" class="text-input mono pol-poll" data-pid="${p.id}" value="${pol.pollIntervalHours}" style="width:62px;padding:4px 6px;" /></td>
        <td><input type="number" min="0" class="text-input mono pol-likes" data-pid="${p.id}" value="${pol.minLikes}" style="width:68px;padding:4px 6px;" /></td>
      </tr>
    `;
  }).join('');
  openModal(`
    <h3 style="margin-bottom:6px;">分平台生命周期窗口 & 独立巡检频率</h3>
    <p style="font-size:12px;color:var(--text-muted);margin-bottom:12px;">短生命周期平台（如 X 短帖 48h / Reddit 48h）高频紧抓；慢热或高价平台（抖音/B站/小红书/GitHub）按日抓取并加起量护栏，防误抓水帖、防漏抓起量黑马。</p>
    <table class="ledger-table">
      <thead><tr><th>平台与策略说明</th><th>抓几天</th><th>巡检(h)</th><th>起量赞线</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn btn-primary" id="save-policy-now">保存并重算有效窗口</button>
    </div>
  `);
  $('#save-policy-now').onclick = async () => {
    const platformPolicy = {};
    $$('.pol-win').forEach(el => {
      const pid = el.dataset.pid;
      const win = Math.max(1, Number(el.value || 7));
      const poll = Math.max(1, Number(document.querySelector(`.pol-poll[data-pid="${pid}"]`)?.value || 24));
      const minLikes = Math.max(0, Number(document.querySelector(`.pol-likes[data-pid="${pid}"]`)?.value || 0));
      platformPolicy[pid] = { windowDays: win, maxAgeHours: win * 24, pollIntervalHours: poll, minLikes };
    });
    const r = await api('/api/radar/config', { method: 'PATCH', body: JSON.stringify({ platformPolicy }) });
    if (!r.ok) return toast(`保存失败：${r.error}`);
    closeModal();
    toast('已更新分平台窗口与频率，并重算有效列表');
    loadState();
  };
};

$('#btn-save-cfg').onclick = async () => {
  const keywords = $('#cfg-keywords').value.split(/[,，\n]/).map(s => s.trim()).filter(Boolean);
  const platforms = Array.from(selectedPlatforms);
  const schedule = {
    enabled: $('#cfg-sched-on').checked,
    mode: 'adaptive',
    maxUsdPerRun: $('#cfg-max-usd').value.trim() || '1.00'
  };
  const r = await api('/api/radar/config', { method: 'PATCH', body: JSON.stringify({ keywords, platforms, schedule }) });
  if (!r.ok) return toast(`保存失败：${r.error}`);
  toast('监控规则与定时配置已保存');
  loadState();
};

$('#btn-run-scan').onclick = async () => {
  const btn = $('#btn-run-scan');
  btn.disabled = true;
  btn.textContent = '全网扫描中…';
  const r = await api('/api/radar/scan', { method: 'POST', body: JSON.stringify({}) });
  btn.disabled = false;
  if (!r.ok) {
    toast(r.error || '扫描失败', 5000);
    loadState();
    return;
  }
  toast(`扫描完成！新增 ${r.stats.newCount} 条，实付 $${r.totalChargeUsd}`, 4000);
  loadState();
};

window.enrichViaFx = async (url, btn) => {
  if (btn) { btn.disabled = true; btn.textContent = '复查中…'; }
  const r = await api('/api/radar/fxtwitter', { method: 'POST', body: JSON.stringify({ url }) });
  if (btn) { btn.disabled = false; btn.textContent = '⚡ FxTwitter 复查'; }
  if (!r.ok) return toast(`FxTwitter 获取失败：${r.error}`, 4000);
  const it = r.item;
  toast(`FxTwitter 0 成本精读完成：浏览 ${fmtCompact(it.views)} · 赞 ${fmtCompact(it.likes)} · 藏 ${fmtCompact(it.bookmarks)}`, 4000);
  loadState();
};

$('#btn-fx-fetch').onclick = async () => {
  const url = $('#fx-url-input').value.trim();
  if (!url) return toast('请先粘贴一条 X 帖子或长文链接');
  await window.enrichViaFx(url, $('#btn-fx-fetch'));
  $('#btn-fx-fetch').textContent = '免费深读';
  $('#fx-url-input').value = '';
};

window.promoteToPipeline = async (keyEnc) => {
  const key = decodeURIComponent(keyEnc);
  const r = await api('/api/radar/to-pipeline', { method: 'POST', body: JSON.stringify({ key }) });
  if (!r.ok) return toast(`加入失败：${r.error}`);
  toast('已转入「内容排期看板 → 选题池」');
  loadState();
};

window.sendToPopost = async (keyEnc, btn) => {
  const key = decodeURIComponent(keyEnc);
  const it = APP.radar.items.find(x => x.key === key);
  if (!it) return;
  btn.disabled = true;
  btn.textContent = 'popost 解析中…';
  toast('正在调用本机 popost link parse 解析对标素材…', 4000);
  const r = await api('/api/popost/parse', {
    method: 'POST',
    body: JSON.stringify({ url: it.url, title: it.articleTitle || it.title, account: it.author, note: `雷达发现 (${it.platform.toUpperCase()} · 爆率 ${it.metrics?.viralScore}分)` })
  });
  btn.disabled = false;
  btn.textContent = '🎬 popost 拆解';
  if (!r.ok) return toast(`解析失败：${r.error}`, 4500);
  toast(`已入库「爆款对标与拆解」，实扣 ${r.chargedCredits} 积分`, 4000);
  loadState();
};

$('#btn-parse-link').onclick = async () => {
  const url = $('#parse-url').value.trim();
  const note = $('#parse-note').value.trim();
  if (!url) return toast('请先粘贴链接');
  const btn = $('#btn-parse-link');
  btn.disabled = true;
  btn.textContent = 'popost 解析中…';
  const r = await api('/api/popost/parse', { method: 'POST', body: JSON.stringify({ url, note }) });
  btn.disabled = false;
  btn.textContent = '一键 popost 解析 (~6 积分)';
  if (!r.ok) return toast(`解析失败：${r.error}`, 4500);
  $('#parse-url').value = '';
  $('#parse-note').value = '';
  toast(`入库成功！实扣 ${r.chargedCredits} 积分`);
  loadState();
};

window.describeBenchmark = async (benchmarkId, btn) => {
  btn.disabled = true; btn.textContent = '拆解中…';
  const r = await api('/api/popost/describe', { method: 'POST', body: JSON.stringify({ benchmarkId }) });
  if (!r.ok) { btn.disabled = false; btn.textContent = '深度拆解分镜'; return toast(`拆解失败：${r.error}`); }
  toast(`拆解完成：${r.benchmark.shots} 镜，实扣 ${r.benchmark.describeCredits} 积分`);
  loadState();
};

window.advanceTask = async (id, nextStatus) => {
  await api(`/api/pipeline/${id}`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) });
  toast(`已推进至「${nextStatus}」`);
  loadState();
};
window.deleteTask = async (id) => { await api(`/api/pipeline/${id}`, { method: 'DELETE' }); loadState(); };
window.deleteAccount = async (id) => { await api(`/api/accounts/${id}`, { method: 'DELETE' }); loadState(); };

$('#btn-sync-popost').onclick = async () => {
  const r = await api('/api/popost/account');
  if (r.ok && r.credits) { toast(`popost 实时余额：${r.credits.balance} 积分`); loadState(); }
  else toast(`同步失败：${r.error || '请检查 popost 登录'}`);
};

$('#btn-copy-radar-prompt').onclick = () => {
  const kws = (APP?.radar?.config?.keywords || ['AI Agent']).join(' / ');
  const promptText = `用 Glasser 帮我做一轮无主号风控的跨平台爆款选题监控（覆盖我的核心赛道关键词，可按需多拆 2–3 个细分词全量检索）：
1. 按各平台生命周期窗口抓取关于 [${kws}] 的近期真实高互动内容：
   - X 短帖（近 48 小时）：anyapi /twitter.search（query 包含 min_faves:35 -filter:replies since:2天前）
   - X 长文（近 7 天）：anyapi /twitter.search（query 包含 "x.com/i/article" min_faves:30 -filter:replies since:7天前）
   - TikTok（近 7 天）：anyapi /tiktok.search_keyword（datePosted: 7, sortBy: most-liked）
   - Reddit（近 48 小时）：anyapi /reddit.search（sort: top, timeframe: day）
   - GitHub 日榜：anyapi /github.trending_repositories（since: daily）
   - 抖音低粉爆款（近 7 天）：tikhub /api/v1/douyin/index/fetch_item_query（date_type: 7, label_type: 1）
2. 剔除超窗老帖和未起量水帖；对 X 命中的 Top 3 帖子，用公开免登录接口 https://api.fxtwitter.com/<user>/status/<id> 免费补全实时浏览、收藏与 X Articles 摘要；
3. 按「浏览/点赞流速 + 破圈倍率（浏览/粉丝）+ 发布新鲜度」挑出 Top 5 最值得立刻抢先测评或二创的选题，输出：原帖链接、作者粉丝、核心数据、开头 3 秒钩子拆解、以及本次官方 Run 溯源记录；
4. 选中后直接用 popost link parse 拉回原片与分镜，推送到我的一人爆款工作台。`;
  openModal(`
    <h3 style="margin-bottom:8px;">可直接复制的「自动爆款监控雷达」Prompt</h3>
    <p style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">
      还未接入 Glasser？可先通过专属链接注册领取 $1 免费 credits：
      <a href="https://link.glasser.ai/GeekCatX1228" target="_blank" rel="noopener" style="color:var(--blue);font-weight:600;">https://link.glasser.ai/GeekCatX1228 ↗</a>
    </p>
    <pre class="prompt-box">${escapeHtml(promptText)}</pre>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
      <button class="btn" onclick="closeModal()">关闭</button>
      <button class="btn btn-primary" id="copy-radar-now">一键复制</button>
    </div>
  `);
  $('#copy-radar-now').onclick = () => {
    navigator.clipboard.writeText(promptText).then(() => { toast('已复制到剪贴板'); closeModal(); });
  };
};

$('#btn-new-task').onclick = () => {
  const opts = (APP.db.accounts || []).map(a => `<option value="${a.id}">${escapeHtml(a.name)}</option>`).join('');
  openModal(`
    <h3 style="margin-bottom:12px;">+ 新建内容选题</h3>
    <div class="form-row"><label>选题标题</label><input id="f-title" placeholder="例如：海外爆款 AI Agent 工作流抢先拆解" /></div>
    <div class="form-row"><label>归属账号</label><select id="f-acc">${opts}</select></div>
    <div class="form-row"><label>目标平台</label><input id="f-plat" value="X / 小红书" /></div>
    <div class="form-row"><label>备注 / 原链</label><textarea id="f-note" rows="2"></textarea></div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn btn-primary" id="submit-task">保存</button>
    </div>
  `);
  $('#submit-task').onclick = async () => {
    await api('/api/pipeline', { method: 'POST', body: JSON.stringify({ title: $('#f-title').value, accountId: $('#f-acc').value, platform: $('#f-plat').value, note: $('#f-note').value }) });
    closeModal(); toast('已加入选题池'); loadState();
  };
};

window.promoteBenchmarkToPipeline = async (benchmarkId) => {
  const r = await api('/api/benchmarks/to-pipeline', { method: 'POST', body: JSON.stringify({ benchmarkId }) });
  if (!r.ok) return toast(`转入失败：${r.error}`);
  toast('已转入「选题→测评→复刻链路」');
  await loadState();
  switchTab('pipeline');
  openTaskWorkbench(r.item.id);
};

window.filterPipelineByAccount = (accId) => {
  pipelineAccFilter = accId;
  switchTab('pipeline');
  renderKanban();
};

window.syncXAccount = async (id, btn) => {
  btn.disabled = true;
  btn.textContent = '同步中…';
  const r = await api(`/api/accounts/${id}/sync-x`, { method: 'POST' });
  btn.disabled = false;
  btn.textContent = '⚡ FxTwitter 免费同步';
  if (!r.ok) return toast(`同步失败：${r.error}`, 4000);
  toast(`已免费同步 @${r.fx.handle}：${r.fx.followers.toLocaleString()} 粉 · 健康分 ${r.health?.score ?? '-'}/100`);
  loadState();
};

window.runAccountHealthCheck = async (id, mode = 'free', btn = null) => {
  const orig = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = mode === 'deep' ? '深度检测中…' : '体检中…'; }
  const r = await api(`/api/accounts/${id}/health-check`, { method: 'POST', body: JSON.stringify({ mode }) });
  if (btn) { btn.disabled = false; btn.textContent = orig; }
  if (!r.ok) {
    if (r.needsCliLogin) {
      openModal(`
        <h3 style="margin-bottom:8px;">🔑 解锁浏览器内「深度 Search Ban 检测」</h3>
        <p style="font-size:12.5px;color:var(--text-muted);line-height:1.6;margin-bottom:12px;">${escapeHtml(r.error)}</p>
        <div style="margin-bottom:12px;">
          <div style="font-size:12px;font-weight:700;margin-bottom:4px;">方式 1：终端运行一次登录，永久解锁页面一键深检（与 MCP 共用余额）</div>
          <pre class="prompt-box" style="padding:9px 11px;">${escapeHtml(r.cliCommand || 'glasser login')}</pre>
        </div>
        <div style="margin-bottom:12px;">
          <div style="font-size:12px;font-weight:700;margin-bottom:4px;">方式 2：不登录终端，直接复制发给反重力（Antigravity MCP）立刻执行</div>
          <pre class="prompt-box" style="padding:9px 11px;">${escapeHtml(r.mcpPrompt || '')}</pre>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button class="btn" onclick="closeModal()">关闭</button>
          <button class="btn btn-primary" id="copy-deep-mcp">📋 复制给反重力执行</button>
        </div>
      `);
      $('#copy-deep-mcp').onclick = () => {
        navigator.clipboard.writeText(r.mcpPrompt || '').then(() => { toast('已复制深度体检指令'); closeModal(); });
      };
      return;
    }
    return toast(`健康检测失败：${r.error}`, 4500);
  }
  toast(`@${r.fx.handle} 体检完成：${r.health.grade} (${r.health.score}/100) · ${r.fx.followers.toLocaleString()} 粉`, 4000);
  await loadState();
  if (mode === 'deep') openAccountHealthModal(id);
};

window.openAccountHealthModal = (id) => {
  const acc = (APP.db.accounts || []).find(a => a.id === id);
  if (!acc || !acc.health) return toast('请先点击「免费健康体检」生成报告');
  const h = acc.health;
  const hist = acc.healthHistory || [];
  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
      <h3>🩺 X 主账号健康体检报告 · @${escapeHtml(acc.handle || acc.name)}</h3>
      <span class="badge ${escapeHtml(h.statusColor || 'green')}">${escapeHtml(h.grade)} · ${h.score}/100</span>
    </div>
    <p style="font-size:12px;color:var(--text-muted);margin-bottom:12px;">零 Cookie / 零主号登录风险体检（数据来自公开接口 FxTwitter 与可选 Glasser 服务端检索）。最近体检：${new Date(h.checkedAt).toLocaleString('zh-CN')} · 花费 $${escapeHtml(h.costUsd || '0.00')}</p>
    <table class="ledger-table" style="margin-bottom:14px;">
      <thead><tr><th>检测维度</th><th>状态</th><th>得分</th><th>实测结论</th></tr></thead>
      <tbody>
        ${(h.checks || []).map(c => `
          <tr>
            <td><strong>${escapeHtml(c.label)}</strong></td>
            <td><span class="badge ${c.status === 'pass' ? 'green' : (c.status === 'warn' ? 'amber' : 'red')}">${c.status === 'pass' ? '正常' : (c.status === 'warn' ? '关注' : '风险')}</span></td>
            <td class="mono">${c.score}/${c.maxScore}</td>
            <td style="font-size:12px;color:var(--text-muted);">${escapeHtml(c.detail)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    <div style="margin-bottom:14px;">
      <div style="font-size:12.5px;font-weight:700;margin-bottom:6px;">💡 运营与防限流建议</div>
      <ul style="padding-left:18px;font-size:12.5px;color:var(--text);line-height:1.6;">
        ${(h.recommendations || []).map(rec => `<li>${escapeHtml(rec)}</li>`).join('')}
      </ul>
    </div>
    ${hist.length > 1 ? `
      <div style="margin-bottom:14px;">
        <div style="font-size:12.5px;font-weight:700;margin-bottom:6px;">📈 近期体检趋势（近 ${Math.min(hist.length, 6)} 次）</div>
        <table class="ledger-table">
          <thead><tr><th>时间</th><th>模式</th><th>健康分</th><th>粉丝数</th><th>总推文</th></tr></thead>
          <tbody>
            ${hist.slice(0, 6).map(x => `
              <tr>
                <td class="mono" style="font-size:11.5px;">${new Date(x.checkedAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                <td>${x.mode === 'deep' ? '深度 Search Ban' : '免费 $0'}</td>
                <td class="mono"><strong>${x.score}</strong> (${escapeHtml(x.grade)})</td>
                <td class="mono">${Number(x.followers || 0).toLocaleString()}</td>
                <td class="mono">${Number(x.tweets || 0).toLocaleString()}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    ` : ''}
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:12px;">
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn btn-sm btn-purple" onclick="runAccountHealthCheck('${acc.id}', 'free', this)">🔄 刷新免费体检 ($0)</button>
        <button class="btn btn-sm btn-primary" onclick="runAccountHealthCheck('${acc.id}', 'deep', this)">🔍 深度 Search Ban 检测 (~$0.00049)</button>
      </div>
      <button class="btn" onclick="closeModal()">关闭</button>
    </div>
  `);
};

window.openTaskWorkbench = (id) => {
  const t = (APP.db.pipeline || []).find(x => x.id === id);
  if (!t) return;
  const ev = t.evaluation || {};
  const accOpts = (APP.db.accounts || []).map(a => `<option value="${a.id}" ${a.id === t.accountId ? 'selected' : ''}>${escapeHtml(a.name)}</option>`).join('');
  const stOpts = STAGES.map(s => `<option value="${s}" ${normalizeStage(t.status) === s ? 'selected' : ''}>${s}</option>`).join('');

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;">
      <h3>📝 选题 → 测评 → 复刻改写工作台</h3>
      <span class="badge blue">${escapeHtml(normalizeStage(t.status))}</span>
    </div>
    <div class="form-row"><label>选题标题</label><input id="tw-title" value="${escapeHtml(t.title)}" /></div>
    <div class="form-grid-2">
      <div class="form-row"><label>归属发布账号</label><select id="tw-acc">${accOpts}</select></div>
      <div class="form-row"><label>当前阶段</label><select id="tw-stage">${stOpts}</select></div>
    </div>
    <div class="form-grid-2">
      <div class="form-row"><label>原爆款帖链接</label><input id="tw-src" value="${escapeHtml(t.sourceUrl || '')}" placeholder="https://..." /></div>
      <div class="form-row"><label>关联开源仓库 / 工具链接</label><input id="tw-proj" value="${escapeHtml(t.projectUrl || '')}" placeholder="https://github.com/..." /></div>
    </div>
    <div class="form-row"><label>实测核心结论（一句话定调）</label><input id="tw-verdict" value="${escapeHtml(ev.verdict || '')}" placeholder="例如：核心隔离免费好用，但无限画布属 Pro 扩展，适合小号试水" /></div>
    <div class="form-grid-2">
      <div class="form-row"><label>真测亮点（原帖漏讲的硬核点）</label><textarea id="tw-high" rows="3" placeholder="例如：自带 127.0.0.1 本地 MCP 服务、内置 sing-box 代理池…">${escapeHtml(ev.highlights || '')}</textarea></div>
      <div class="form-row"><label>踩坑与排雷边界（帮读者避坑）</label><textarea id="tw-pit" rows="3" placeholder="例如：Pro 模块边界、隔离小号风控底线…">${escapeHtml(ev.pitfalls || '')}</textarea></div>
    </div>
    <div class="form-row">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
        <label style="margin:0;">改写 / X 帖成稿草稿</label>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-sm btn-purple" id="tw-gen-tpl">⚡ 按实测笔记生成 X 帖骨架</button>
          <button type="button" class="btn btn-sm" id="tw-copy-draft">📋 复制草稿</button>
        </div>
      </div>
      <textarea id="tw-draft" rows="6" style="font-family:var(--sans);line-height:1.55;" placeholder="直接在这里改写成可发布的 X 帖子或长文钩子…">${escapeHtml(t.draftText || '')}</textarea>
    </div>
    <div class="form-grid-2">
      <div class="form-row"><label>已发布链接（发布后回填）</label><input id="tw-pub" value="${escapeHtml(t.publishedUrl || '')}" placeholder="https://x.com/..." /></div>
      <div class="form-row"><label>备注</label><input id="tw-note" value="${escapeHtml(t.note || '')}" /></div>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px;flex-wrap:wrap;">
      <div>
        ${t.sourceUrl ? `<button type="button" class="btn btn-sm btn-green" id="tw-send-popost">🎬 送原链进 popost 解析拆解</button>` : ''}
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn" onclick="closeModal()">关闭</button>
        <button class="btn btn-primary" id="tw-save">保存进度</button>
      </div>
    </div>
  `);

  $('#tw-gen-tpl').onclick = () => {
    const verdict = $('#tw-verdict').value.trim() || '亲自肉身测完，值不值得冲直接说结论';
    const high = $('#tw-high').value.trim() || '1. 核心省时间亮点\n2. 隐藏硬核能力';
    const pit = $('#tw-pit').value.trim() || '提前排雷：注意免费/付费边界与小号隔离测试';
    const proj = $('#tw-proj').value.trim();
    $('#tw-draft').value = `${$('#tw-title').value.trim()}\n\n${verdict}\n\n实测下来最能打的亮点：\n${high}\n\n顺手替大家排个雷：\n${pit}\n\n${proj ? `项目地址与上手步骤放一楼 👇\n${proj}` : '完整实测地址放一楼 👇'}`;
    toast('已生成 X 实测帖骨架，可继续微调');
  };

  $('#tw-copy-draft').onclick = () => {
    const txt = $('#tw-draft').value.trim();
    if (!txt) return toast('草稿为空');
    navigator.clipboard.writeText(txt).then(() => toast('已复制成稿到剪贴板'));
  };

  const popBtn = $('#tw-send-popost');
  if (popBtn) {
    popBtn.onclick = async () => {
      popBtn.disabled = true; popBtn.textContent = 'popost 解析中…';
      const r = await api('/api/popost/parse', {
        method: 'POST',
        body: JSON.stringify({ url: $('#tw-src').value.trim(), title: $('#tw-title').value.trim(), note: '来自全链路测评工作台' })
      });
      popBtn.disabled = false; popBtn.textContent = '🎬 送原链进 popost 解析拆解';
      if (!r.ok) return toast(`解析失败：${r.error}`, 4000);
      await api(`/api/pipeline/${id}`, { method: 'PATCH', body: JSON.stringify({ benchmarkId: r.benchmark.id, status: '拆解复刻' }) });
      toast(`已解析入库并关联！实扣 ${r.chargedCredits} 积分`);
      closeModal();
      loadState();
    };
  }

  $('#tw-save').onclick = async () => {
    const accId = $('#tw-acc').value;
    const accObj = (APP.db.accounts || []).find(a => a.id === accId);
    const r = await api(`/api/pipeline/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: $('#tw-title').value.trim(),
        accountId: accId,
        platform: accObj?.platform || t.platform,
        status: $('#tw-stage').value,
        sourceUrl: $('#tw-src').value.trim(),
        projectUrl: $('#tw-proj').value.trim(),
        evaluation: {
          verdict: $('#tw-verdict').value.trim(),
          highlights: $('#tw-high').value.trim(),
          pitfalls: $('#tw-pit').value.trim()
        },
        draftText: $('#tw-draft').value,
        publishedUrl: $('#tw-pub').value.trim(),
        note: $('#tw-note').value.trim()
      })
    });
    if (!r.ok) return toast(`保存失败：${r.error}`);
    closeModal();
    toast('全链路测评与成稿已保存');
    loadState();
  };
};

window.openAccountModal = (accId = null) => {
  const existing = accId ? (APP.db.accounts || []).find(a => a.id === accId) : null;
  const platList = ['X', '小红书', '抖音', 'B站', 'YouTube', 'TikTok'];
  const statusList = ['活跃运营', '筹备中', '暂停'];
  openModal(`
    <h3 style="margin-bottom:12px;">${existing ? '✏️ 编辑运营账号' : '+ 新增运营账号'}</h3>
    <div class="form-grid-2">
      <div class="form-row"><label>账号名称</label><input id="a-name" value="${escapeHtml(existing?.name || '')}" placeholder="例如：X 主号（@GeekCatX）" /></div>
      <div class="form-row"><label>平台</label><select id="a-plat">${platList.map(p => `<option ${existing?.platform === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
    </div>
    <div class="form-grid-2">
      <div class="form-row"><label>Handle / 账号 ID（X 填用户名可免费同步粉丝）</label><input id="a-handle" value="${escapeHtml(existing?.handle || '')}" placeholder="例如：GeekCatX" /></div>
      <div class="form-row"><label>主页链接</label><input id="a-url" value="${escapeHtml(existing?.profileUrl || '')}" placeholder="https://x.com/..." /></div>
    </div>
    <div class="form-grid-2">
      <div class="form-row"><label>账号定位</label><input id="a-role" value="${escapeHtml(existing?.role || '垂直主号')}" /></div>
      <div class="form-row"><label>运营状态</label><select id="a-status">${statusList.map(s => `<option ${existing?.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    </div>
    <div class="form-grid-2">
      <div class="form-row"><label>当前粉丝</label><input id="a-fol" value="${escapeHtml(existing?.followers || '待同步')}" /></div>
      <div class="form-row"><label>篇均阅读</label><input id="a-views" value="${escapeHtml(existing?.avgViews || '待记录')}" /></div>
    </div>
    <div class="form-grid-2">
      <div class="form-row"><label>核心赛道</label><input id="a-niche" value="${escapeHtml(existing?.niche || '')}" placeholder="AI Agent / 开源工具实测" /></div>
      <div class="form-row"><label>更新节奏</label><input id="a-cad" value="${escapeHtml(existing?.cadence || '每周 3 更')}" /></div>
    </div>
    <div class="form-row"><label>运营备注</label><textarea id="a-note" rows="2">${escapeHtml(existing?.note || '')}</textarea></div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn btn-primary" id="submit-acc">${existing ? '保存修改' : '确认新增'}</button>
    </div>
  `);
  $('#submit-acc').onclick = async () => {
    const payload = {
      name: $('#a-name').value.trim(),
      platform: $('#a-plat').value,
      handle: $('#a-handle').value.trim(),
      profileUrl: $('#a-url').value.trim(),
      role: $('#a-role').value.trim(),
      status: $('#a-status').value,
      followers: $('#a-fol').value.trim(),
      avgViews: $('#a-views').value.trim(),
      niche: $('#a-niche').value.trim(),
      cadence: $('#a-cad').value.trim(),
      note: $('#a-note').value.trim()
    };
    const url = existing ? `/api/accounts/${existing.id}` : '/api/accounts';
    const method = existing ? 'PATCH' : 'POST';
    const r = await api(url, { method, body: JSON.stringify(payload) });
    if (!r.ok) return toast(`保存失败：${r.error}`);
    closeModal();
    toast(existing ? '账号信息已更新' : '已新增运营账号');
    loadState();
  };
};

$('#pipeline-acc-filter').onchange = (e) => { pipelineAccFilter = e.target.value; renderKanban(); };

$('#btn-new-acc').onclick = () => openAccountModal(null);

// ===== PLAYGROUND (ZENMUX AGGREGATOR API + POPOST CLI) =====
function setPgMode(mode) {
  pgMode = mode;
  $$('#pg-mode-tabs .pg-mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  $('#pg-chat-params').classList.toggle('hidden', mode === 'raw');
  $('#pg-raw-params').classList.toggle('hidden', mode !== 'raw');
  $('#pg-temp-wrap').classList.toggle('hidden', mode !== 'chat');
  $('#pg-maxtok-wrap').classList.toggle('hidden', mode !== 'chat');
  $('#pg-img-size-wrap').classList.toggle('hidden', mode !== 'image');
  $('#pg-sys-wrap').classList.toggle('hidden', mode !== 'chat');
  $('#pg-prompt-label').textContent = mode === 'raw'
    ? '请求 JSON Body（GET 模式可留空；测试视频/Responses 端点可直接改这里）'
    : (mode === 'image' ? '图像生成 Prompt' : '测试 Prompt');
  if (mode === 'raw' && !$('#pg-prompt').value.trim().startsWith('{')) {
    const m = $('#pg-model').value.trim() || 'minimax/h3';
    $('#pg-prompt').value = JSON.stringify({
      model: m,
      messages: [{ role: 'user', content: 'Hello from One-Person Viral Workbench Playground!' }]
    }, null, 2);
  }
}

function renderPlayground() {
  if (!APP?.db?.playground) return;
  const pg = APP.db.playground;
  const gw = pg.gateway || {};
  const hist = pg.history || [];
  const presets = APP.zenmuxPresets || [];

  $('#pg-kpi-gw').textContent = gw.name || 'ZenMux 聚合 API';
  $('#pg-kpi-url').textContent = gw.baseUrl || 'https://zenmux.ai/api/v1';
  $('#pg-kpi-key').textContent = gw.hasApiKey
    ? `已连接 · ${gw.apiKeyMasked}`
    : '待填入 Key';
  $('#pg-kpi-key').style.color = gw.hasApiKey ? 'var(--green)' : 'var(--amber)';
  $('#pg-kpi-models').textContent = gw.lastModelsCount > 0
    ? `已同步实时 /models：${gw.lastModelsCount} 个模型可用`
    : '填 Key 或配 ZENMUX_API_KEY，一键拉取 200+ 模型';

  const popCred = APP.db.ledger?.remainingCredits;
  $('#pg-kpi-popost').textContent = popCred ? `可用 ${popCred.toLocaleString()} 积分` : '本机 CLI 已接入';
  $('#pg-kpi-popost-sub').textContent = `已入库 ${APP.db.benchmarks?.length || 0} 条对标 · 支持 14 平台解析拆解`;

  const avgMs = hist.length
    ? Math.round(hist.reduce((s, h) => s + (Number(h.latencyMs) || 0), 0) / hist.length)
    : 0;
  $('#pg-kpi-runs').textContent = `${hist.length} 次测试${avgMs ? ` · 均耗时 ${avgMs}ms` : ''}`;
  $('#pg-gw-badge').textContent = gw.hasApiKey ? `已接入 (${gw.keySource})` : '等待填入 Key';
  $('#pg-gw-badge').className = `badge ${gw.hasApiKey ? 'green' : 'blue'}`;

  if (!$('#pg-base-url').dataset.dirty) $('#pg-base-url').value = gw.baseUrl || 'https://zenmux.ai/api/v1';
  if (!$('#pg-provider').dataset.dirty) $('#pg-provider').value = gw.provider || '';
  if (!$('#pg-model').dataset.dirty && gw.defaultModel) $('#pg-model').value = gw.defaultModel;

  // Populate datalist from cached live models + presets
  const dl = $('#pg-models-datalist');
  if (dl) {
    const seen = new Set();
    const opts = [];
    for (const m of (gw.cachedModels || [])) {
      if (!seen.has(m.id)) { seen.add(m.id); opts.push(`<option value="${escapeHtml(m.id)}">${escapeHtml(m.displayName || m.id)}</option>`); }
    }
    for (const grp of presets) {
      for (const it of grp.items) {
        if (!seen.has(it.id)) { seen.add(it.id); opts.push(`<option value="${escapeHtml(it.id)}">${escapeHtml(it.label)} · ${escapeHtml(it.note)}</option>`); }
      }
    }
    dl.innerHTML = opts.join('');
  }

  // Preset quick chips
  const pBox = $('#pg-presets-box');
  if (pBox) {
    pBox.innerHTML = presets.flatMap(grp => grp.items.map(it => {
      const cls = grp.color === 'purple' ? 'c-purple' : grp.color === 'green' ? 'c-green' : grp.color === 'amber' ? 'c-amber' : '';
      return `<button type="button" class="pg-chip ${cls}" data-mid="${escapeHtml(it.id)}" data-pmode="${grp.mode}" title="${escapeHtml(grp.group + ' · ' + it.note)}">${escapeHtml(it.label)}</button>`;
    })).join('');
    $$('#pg-presets-box .pg-chip').forEach(ch => {
      ch.onclick = () => {
        $('#pg-model').value = ch.dataset.mid;
        $('#pg-model').dataset.dirty = '1';
        const pm = ch.dataset.pmode;
        if (pm === 'image') setPgMode('image');
        else if (pm === 'chat') setPgMode('chat');
        toast(`已切换模型：${ch.dataset.mid}`);
      };
    });
  }

  // Benchmark selector for popost <-> gateway bridge
  const bmSel = $('#pg-bm-select');
  if (bmSel) {
    const bms = APP.db.benchmarks || [];
    bmSel.innerHTML = bms.length
      ? bms.map(b => `<option value="${escapeHtml(b.id)}">[${escapeHtml(b.platform)}] ${escapeHtml(b.title.slice(0, 44))}</option>`).join('')
      : '<option value="">暂无已解析对标（可先在上方用 popost 解析一条）</option>';
  }

  // History table
  $('#pg-history-count').textContent = `${hist.length} 条记录`;
  const tbody = $('#pg-history-body');
  if (tbody) {
    tbody.innerHTML = hist.length
      ? hist.map(h => {
          const engBadge = h.engine === 'popost'
            ? '<span class="badge green">popost</span>'
            : (h.engine === 'dual'
                ? '<span class="badge purple">双引擎联调</span>'
                : '<span class="badge blue">ZenMux API</span>');
          const stBadge = h.ok
            ? `<span class="badge green">${h.httpStatus ? `HTTP ${h.httpStatus}` : 'OK'}</span>`
            : `<span class="badge red">${h.httpStatus ? `HTTP ${h.httpStatus}` : 'ERR'}</span>`;
          const metricStr = `${h.latencyMs || 0}ms${h.tokens ? ` / ${h.tokens} tok` : ''}${h.costUsd ? ` / $${h.costUsd}` : ''}`;
          return `
            <tr>
              <td class="mono" style="font-size:11.5px;">${new Date(h.at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</td>
              <td>${engBadge}</td>
              <td class="mono" style="font-size:11.5px;">${escapeHtml(h.target || h.action)}${h.provider ? `<div style="color:var(--text-muted);font-size:10.5px;">provider: ${escapeHtml(h.provider)}</div>` : ''}</td>
              <td>${stBadge}</td>
              <td class="mono" style="font-size:11.5px;">${escapeHtml(metricStr)}</td>
              <td style="font-size:12px;color:var(--text-muted);max-width:380px;word-break:break-word;">${escapeHtml(h.summary || '')}</td>
            </tr>
          `;
        }).join('')
      : '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:18px;">暂无联调日志，点击上方按钮跑一次聚合 API 或 popost 测试即可记录。</td></tr>';
  }
}

$('#pg-base-url').oninput = () => { $('#pg-base-url').dataset.dirty = '1'; };
$('#pg-provider').oninput = () => { $('#pg-provider').dataset.dirty = '1'; };
$('#pg-model').oninput = () => { $('#pg-model').dataset.dirty = '1'; };

$$('#pg-mode-tabs .pg-mode-btn').forEach(btn => {
  btn.onclick = () => setPgMode(btn.dataset.mode);
});

$$('[data-tpl]').forEach(btn => {
  btn.onclick = () => {
    const t = btn.dataset.tpl;
    if (t === 'coding') {
      setPgMode('chat');
      $('#pg-prompt').value = '帮我写一个极简 Node.js 22 零依赖函数，通过 ZenMux OpenAI 兼容接口调用模型并打印首字延迟与 token 用量。';
    } else if (t === 'script') {
      setPgMode('chat');
      $('#pg-prompt').value = '帮我把「用 GPT-6.3 Astra 做产品 Demo，再用返还 Credits 切 MiniMax H3 / Wan 3.0 出宣传片」写成 1 条 150 字以内、高人味的 X 短推文。';
    } else if (t === 'image') {
      setPgMode('image');
      $('#pg-model').value = 'google/nano-banana-2.1';
      $('#pg-prompt').value = 'Minimalist dark obsidian editorial tech cover showing a sleek glowing glass gateway connecting code terminal, image canvas and cinema film reel, gold and cyan rim lighting, clean composition, no text.';
    }
  };
});

$('#btn-pg-save-cfg').onclick = async () => {
  const payload = {
    baseUrl: $('#pg-base-url').value.trim(),
    defaultModel: $('#pg-model').value.trim(),
    provider: $('#pg-provider').value.trim()
  };
  const keyVal = $('#pg-api-key').value.trim();
  if (keyVal) payload.apiKey = keyVal;
  const r = await api('/api/playground/config', { method: 'PATCH', body: JSON.stringify(payload) });
  if (!r.ok) return toast(`保存失败：${r.error || '未知错误'}`);
  $('#pg-api-key').value = '';
  delete $('#pg-base-url').dataset.dirty;
  delete $('#pg-provider').dataset.dirty;
  delete $('#pg-model').dataset.dirty;
  APP.db.playground = r.playground;
  renderPlayground();
  toast('聚合 API 网关配置已保存（API Key 已脱敏存储）');
};

$('#btn-pg-fetch-models').onclick = async () => {
  const btn = $('#btn-pg-fetch-models');
  btn.disabled = true; btn.textContent = '拉取 /models 中…';
  const r = await api('/api/playground/gateway/models', {
    method: 'POST',
    body: JSON.stringify({
      baseUrl: $('#pg-base-url').value.trim(),
      apiKey: $('#pg-api-key').value.trim()
    })
  });
  btn.disabled = false; btn.textContent = '🔄 拉取实时 /models';
  if (r.playground) { APP.db.playground = r.playground; renderPlayground(); }
  if (!r.ok) {
    $('#pg-gw-res-meta').textContent = `HTTP ${r.httpStatus || 0} · ${r.latencyMs || 0}ms`;
    $('#pg-gw-res-body').textContent = `拉取 /models 失败：${r.error}`;
    return toast(`拉取失败：${r.error}`, 4000);
  }
  $('#pg-gw-res-title').textContent = `实时模型列表 (${r.count} 个)`;
  $('#pg-gw-res-meta').textContent = `HTTP ${r.httpStatus} · ${r.latencyMs}ms · ${r.endpoint}`;
  $('#pg-gw-res-body').textContent = (r.models || []).slice(0, 60).map(m => m.id).join('\n') + (r.count > 60 ? `\n… 共 ${r.count} 个模型（已注入输入框自动补全）` : '');
  toast(`成功同步 ${r.count} 个实时模型！`);
};

$('#btn-pg-run-gw').onclick = async () => {
  const btn = $('#btn-pg-run-gw');
  btn.disabled = true; btn.textContent = '调用中…';
  const payload = {
    mode: pgMode,
    baseUrl: $('#pg-base-url').value.trim(),
    apiKey: $('#pg-api-key').value.trim(),
    model: $('#pg-model').value.trim(),
    provider: $('#pg-provider').value.trim(),
    systemPrompt: $('#pg-system').value,
    prompt: $('#pg-prompt').value,
    temperature: Number($('#pg-temp').value),
    maxTokens: Number($('#pg-max-tokens').value),
    size: $('#pg-img-size').value
  };
  if (pgMode === 'raw') {
    payload.method = $('#pg-raw-method').value;
    payload.endpointPath = $('#pg-raw-path').value.trim();
    const rawTxt = $('#pg-prompt').value.trim();
    if (payload.method === 'POST' && rawTxt) {
      try { payload.payload = JSON.parse(rawTxt); }
      catch (e) {
        btn.disabled = false; btn.textContent = '▶ 发送到聚合 API 测试';
        return toast(`JSON 格式错误：${e.message}`, 4000);
      }
    }
  }
  const r = await api('/api/playground/gateway/run', { method: 'POST', body: JSON.stringify(payload) });
  btn.disabled = false; btn.textContent = '▶ 发送到聚合 API 测试';
  if (r.playground) { APP.db.playground = r.playground; renderPlayground(); }

  const tokStr = r.usage?.total_tokens ? ` · ${r.usage.total_tokens} tokens` : '';
  const costStr = (r.costUsd || r.usage?.cost) ? ` · $${r.costUsd || r.usage.cost}` : '';
  const provStr = r.providerUsed ? ` · provider: ${r.providerUsed}` : '';
  $('#pg-gw-res-title').textContent = r.ok ? `✅ 调用成功 (${r.actualModel || r.model || pgMode})` : `❌ 调用失败`;
  $('#pg-gw-res-meta').textContent = `HTTP ${r.httpStatus || 0} · ${r.latencyMs || 0}ms${tokStr}${costStr}${provStr}`;

  if (!r.ok) {
    $('#pg-gw-res-body').textContent = `${r.error || '请求失败'}\n\n${r.raw ? (typeof r.raw === 'string' ? r.raw : JSON.stringify(r.raw, null, 2)) : ''}`;
    return toast(`调用失败：${r.error}`, 4000);
  }
  if (r.images?.length) {
    $('#pg-gw-res-body').innerHTML = `
      <div>已生成 ${r.images.length} 张图像：</div>
      <div class="pg-img-wrap">${r.images.map(im => `<a href="${escapeHtml(im.url)}" target="_blank"><img src="${escapeHtml(im.url)}" /></a>`).join('')}</div>
    `;
  } else if (r.content) {
    $('#pg-gw-res-body').textContent = (r.reasoning ? `[Reasoning]\n${r.reasoning}\n\n[Output]\n` : '') + r.content;
  } else {
    $('#pg-gw-res-body').textContent = JSON.stringify(r.raw, null, 2);
  }
  toast(`聚合 API 调用成功 (${r.latencyMs}ms)`);
};

$$('[data-pop-act]').forEach(btn => {
  btn.onclick = async () => {
    const act = btn.dataset.popAct;
    const orig = btn.textContent;
    btn.disabled = true; btn.textContent = '执行中…';
    const r = await api('/api/playground/popost/run', { method: 'POST', body: JSON.stringify({ action: act }) });
    btn.disabled = false; btn.textContent = orig;
    if (r.playground) { APP.db.playground = r.playground; renderPlayground(); }
    $('#pg-pop-meta').textContent = `${act} · ${r.ok ? 'OK' : 'ERR'} · ${r.latencyMs || 0}ms`;
    $('#pg-pop-console').textContent = `$ popost ${act}\n` + (r.parsed ? JSON.stringify(r.parsed, null, 2) : (r.stdout || r.stderr || r.error || '(empty)'));
    if (act === 'account' && r.ok) loadState();
    toast(r.ok ? `popost ${act} 执行成功 (${r.latencyMs}ms)` : `popost ${act} 执行失败`, 3500);
  };
});

$('#btn-pg-pop-parse').onclick = async () => {
  const url = $('#pg-pop-url').value.trim();
  if (!url) return toast('请先粘贴社媒链接');
  const btn = $('#btn-pg-pop-parse');
  btn.disabled = true; btn.textContent = '解析中…';
  const r = await api('/api/playground/popost/run', { method: 'POST', body: JSON.stringify({ action: 'parse_link', url }) });
  btn.disabled = false; btn.textContent = '解析实测';
  $('#pg-pop-meta').textContent = `parse_link · ${r.ok ? 'OK' : 'ERR'} · ${r.latencyMs || 0}ms`;
  $('#pg-pop-console').textContent = `$ popost link parse "${url}"\n` + (r.parsed ? JSON.stringify(r.parsed, null, 2) : (r.stderr || r.error || '失败'));
  if (r.ok) {
    $('#pg-pop-url').value = '';
    toast(`解析成功并入库：${r.benchmark?.title?.slice(0, 24) || ''}`);
    loadState();
  } else {
    if (r.playground) { APP.db.playground = r.playground; renderPlayground(); }
    toast(`解析失败：${r.error || '未知错误'}`, 4000);
  }
};

$('#btn-pg-inject-bm').onclick = () => {
  const id = $('#pg-bm-select').value;
  const bm = (APP.db.benchmarks || []).find(b => b.id === id);
  if (!bm) return toast('当前没有可注入的对标');
  setPgMode('chat');
  $('#pg-prompt').value = `基于我刚用 popost 解析入库的对标素材：\n- 标题：${bm.title}\n- 平台/账号：${bm.platform} / ${bm.account}\n- 规格：${bm.resolution}（${bm.formula}）\n- 原链：${bm.sourceUrl}\n\n请帮我：1) 拆出前 3 秒爆款钩子；2) 改写成 1 条高人味 X 原创测评推文；3) 给出用 Nano Banana 2.1 + MiniMax H3 复刻的视觉提示词思路。`;
  toast('已把 popost 对标素材注入左侧聚合 API Prompt');
};

async function runDualWorkflow() {
  const bmId = $('#pg-bm-select').value;
  const btn = $('#btn-pg-dual-run');
  const btn2 = $('#btn-pg-dual-run-side');
  btn.disabled = true; btn2.disabled = true;
  btn.textContent = '双引擎联调中…';
  const r = await api('/api/playground/workflow/run', {
    method: 'POST',
    body: JSON.stringify({
      benchmarkId: bmId,
      baseUrl: $('#pg-base-url').value.trim(),
      apiKey: $('#pg-api-key').value.trim(),
      model: $('#pg-model').value.trim(),
      provider: $('#pg-provider').value.trim(),
      prompt: $('#pg-prompt').value.trim()
    })
  });
  btn.disabled = false; btn2.disabled = false;
  btn.textContent = '🔗 popost × 聚合 API 联合测试';
  if (r.playground) { APP.db.playground = r.playground; renderPlayground(); }
  const tokStr = r.usage?.total_tokens ? ` · ${r.usage.total_tokens} tokens` : '';
  $('#pg-gw-res-title').textContent = r.ok
    ? `✅ 双引擎联调成功 (${r.benchmarkUsed?.platform || 'Topic'} → ${r.actualModel || r.model})`
    : '❌ 双引擎联调失败';
  $('#pg-gw-res-meta').textContent = `HTTP ${r.httpStatus || 0} · ${r.latencyMs || 0}ms${tokStr}`;
  $('#pg-gw-res-body').textContent = r.ok ? (r.content || JSON.stringify(r.raw, null, 2)) : (r.error || '联调失败');
  toast(r.ok ? `popost × 聚合 API 联调成功 (${r.latencyMs}ms)` : `联调失败：${r.error}`, 4000);
}
$('#btn-pg-dual-run').onclick = runDualWorkflow;
$('#btn-pg-dual-run-side').onclick = runDualWorkflow;

$('#btn-pg-clear-history').onclick = async () => {
  const r = await api('/api/playground/history', { method: 'DELETE' });
  if (r.ok) {
    APP.db.playground = r.playground;
    renderPlayground();
    toast('已清空 Playground 测试日志');
  }
};

// ===== X ALGORITHM MONITOR & TRAFFIC GROWTH ADVISOR =====
function fmtParamVal(p) {
  if (p.value === null || p.value === undefined) return '待同步';
  if (typeof p.value === 'boolean') return p.value ? '开启 (true)' : '关闭 (false)';
  if (p.unit === 'per_sec') return `${p.value} /秒`;
  if (p.unit === 'seconds') return `${p.value}s (${Math.round(p.value / 3600)}h)`;
  if (p.unit === 'hours') return `${p.value}h`;
  if (p.unit === 'ms') return `${Math.round(p.value / 1000)}s`;
  if (p.unit === 'followers') return `${Number(p.value).toLocaleString()} 粉`;
  return String(p.value);
}

function renderXAlgoSubTab(rep) {
  const box = $('#xalgo-subtab-body');
  if (!box || !rep) return;
  const levers = rep.algoLevers || {};
  const sum = rep.algoSummary || {};

  if (xAlgoSubTab === 'weights') {
    const pos = levers.positive || [];
    const dwell = levers.dwell || [];
    const maxPos = Math.max(1, ...pos.map(p => Math.abs(Number(p.value) || 0)));
    const maxDwell = Math.max(0.4, ...dwell.map(p => Math.abs(Number(p.value) || 0)));
    const renderRow = (p, maxV, cls) => {
      const pct = p.value !== null ? Math.min(100, Math.max(4, Math.round((Math.abs(Number(p.value) || 0) / maxV) * 100))) : 0;
      return `
        <div class="algo-weight-row">
          <div class="algo-weight-top">
            <div>
              <strong style="font-size:12.5px;">${escapeHtml(p.label)}</strong>
              <span class="mono" style="font-size:11px;color:var(--text-muted);margin-left:5px;">${escapeHtml(p.name)}</span>
            </div>
            <span class="badge ${cls === 'dwell' ? 'purple' : 'blue'} mono">${escapeHtml(fmtParamVal(p))}</span>
          </div>
          <div class="algo-bar-track"><div class="algo-bar-fill ${cls}" style="width:${pct}%"></div></div>
          <div style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(p.note)}</div>
        </div>
      `;
    };
    box.innerHTML = `
      <div class="algo-weight-list">
        <div style="font-size:11.5px;font-weight:700;color:var(--blue);margin-top:2px;">正向互动与传播权重</div>
        ${pos.map(p => renderRow(p, maxPos, '')).join('')}
        <div style="font-size:11.5px;font-weight:700;color:var(--purple);margin-top:6px;">停留时长 & 详情点击权重</div>
        ${dwell.map(p => renderRow(p, maxDwell, 'dwell')).join('')}
      </div>
    `;
  } else if (xAlgoSubTab === 'guards') {
    const neg = levers.negative || [];
    const gates = levers.gate || [];
    const maxNeg = Math.max(1, ...neg.map(p => Math.abs(Number(p.value) || 0)));
    box.innerHTML = `
      <div class="algo-weight-list">
        <div style="font-size:11.5px;font-weight:700;color:var(--red);">负反馈惩罚系数（作用于预测概率）</div>
        ${neg.map(p => {
          const pct = p.value !== null ? Math.min(100, Math.max(5, Math.round((Math.abs(Number(p.value) || 0) / maxNeg) * 100))) : 0;
          return `
            <div class="algo-weight-row">
              <div class="algo-weight-top">
                <div><strong style="font-size:12.5px;">${escapeHtml(p.label)}</strong> <span class="mono" style="font-size:11px;color:var(--text-muted);">${escapeHtml(p.name)}</span></div>
                <span class="badge red mono">${escapeHtml(fmtParamVal(p))}</span>
              </div>
              <div class="algo-bar-track"><div class="algo-bar-fill neg" style="width:${pct}%"></div></div>
              <div style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(p.note)}</div>
            </div>
          `;
        }).join('')}
        <div style="font-size:11.5px;font-weight:700;color:var(--green);margin-top:6px;">结构门禁、冷启红线与时效过滤</div>
        ${gates.map(p => `
          <div class="algo-weight-row">
            <div class="algo-weight-top">
              <div><strong style="font-size:12.5px;">${escapeHtml(p.label)}</strong> <span class="mono" style="font-size:11px;color:var(--text-muted);">${escapeHtml(p.name)}</span></div>
              <span class="badge green mono">${escapeHtml(fmtParamVal(p))}</span>
            </div>
            <div style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(p.note)}</div>
          </div>
        `).join('')}
      </div>
    `;
  } else if (xAlgoSubTab === 'commits') {
    const commits = sum.recentCommits || [];
    const files = sum.latestCommitFiles || [];
    box.innerHTML = `
      <div class="algo-weight-list">
        <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);">最近提交（xai-org/x-algorithm · main）</div>
        ${commits.length ? commits.map(c => `
          <div class="algo-commit-item">
            <div>
              <a href="${escapeHtml(c.htmlUrl)}" target="_blank" class="mono" style="color:var(--blue);font-weight:700;text-decoration:none;">${escapeHtml(c.shortSha)}</a>
              <span style="margin-left:6px;font-weight:600;">${escapeHtml(c.message)}</span>
              <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">${escapeHtml(c.author)} · ${c.date ? new Date(c.date).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-'}</div>
            </div>
            <a href="${escapeHtml(c.htmlUrl)}" target="_blank" class="btn btn-sm">Diff ↗</a>
          </div>
        `).join('') : '<div class="empty-state">尚未同步提交记录，请点击右上角「🔄 同步 X 算法仓」。</div>'}
        ${files.length ? `
          <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);margin-top:6px;">最新一次提交关键文件变更 (${files.length} 个)</div>
          ${files.slice(0, 18).map(f => `
            <div class="algo-commit-item" style="padding:6px 9px;">
              <div style="word-break:break-all;">
                <span class="badge ${f.impact === 'high' ? 'red' : (f.impact === 'medium' ? 'amber' : '')}" style="margin-right:5px;">${escapeHtml(f.areaLabel)}</span>
                <span class="mono" style="font-size:11.5px;">${escapeHtml(f.filename)}</span>
              </div>
              <span class="mono" style="font-size:11px;color:var(--green);white-space:nowrap;">+${f.additions}/-${f.deletions}</span>
            </div>
          `).join('')}
        ` : ''}
      </div>
    `;
  } else {
    const updates = sum.notableUpdates || [];
    box.innerHTML = `
      <div class="algo-weight-list">
        ${updates.length ? updates.map(u => `
          <div class="algo-weight-row">
            <strong style="font-size:12.5px;color:var(--blue);">${escapeHtml(u.date)}</strong>
            ${(u.items || []).map(line => `<div style="font-size:12px;color:var(--text);line-height:1.5;">• ${escapeHtml(line)}</div>`).join('')}
          </div>
        `).join('') : '<div class="empty-state">同步仓库后将自动提取官方 README Notable Updates。</div>'}
      </div>
    `;
  }
}

function renderXStrategy() {
  const rep = APP?.xAlgoReport;
  if (!rep || !$('#tab-xstrategy')) return;

  // Populate X account switcher
  const accSel = $('#xalgo-acc-select');
  const allAccs = APP.db?.accounts || [];
  const xAccs = allAccs.filter(a => String(a.platform || '').toUpperCase() === 'X' || /x\.com|twitter\.com/i.test(a.profileUrl || ''));
  const selPool = xAccs.length ? xAccs : allAccs;
  const activeAccId = rep.account?.id || selPool[0]?.id || '';
  xAlgoAccountId = activeAccId;
  if (accSel) {
    accSel.innerHTML = selPool.map(a => `<option value="${escapeHtml(a.id)}" ${a.id === activeAccId ? 'selected' : ''}>${escapeHtml(a.name)}${a.handle ? ` (@${escapeHtml(a.handle)})` : ''}</option>`).join('');
  }

  // Sidebar badge update
  if ($('#pill-xalgo')) {
    const alertCnt = rep.algoSummary?.changeAlerts?.length || 0;
    $('#pill-xalgo').textContent = alertCnt > 0 ? `${alertCnt}异动` : `${rep.topicSummary?.newOpportunities ?? 0}选题`;
  }

  // KPIs
  const sum = rep.algoSummary || {};
  const pRepo = sum.primaryRepo;
  const latest = sum.latestCommit;
  $('#xalgo-kpi-repo').textContent = latest?.shortSha
    ? `main @ ${latest.shortSha}`
    : (sum.lastSyncAt ? '已同步参数' : '点击同步 ($0)');
  $('#xalgo-kpi-repo-sub').textContent = pRepo
    ? `★ ${pRepo.stars.toLocaleString()} · 推送于 ${pRepo.pushedAt ? new Date(pRepo.pushedAt).toLocaleDateString('zh-CN') : '-'} · 参数镜像 ${sum.paramSyncTimestamp ? sum.paramSyncTimestamp.slice(0, 10) : '-'}`
    : (sum.lastSyncAt ? `最近同步 ${new Date(sum.lastSyncAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}` : '监控 xai-org/x-algorithm 与 twitter/the-algorithm');

  const acc = rep.account;
  $('#xalgo-kpi-acc').textContent = acc
    ? `@${acc.handle || acc.name} · ${acc.followersLabel}`
    : '请添加 X 账号';
  $('#xalgo-kpi-acc-sub').textContent = acc
    ? (acc.coldStartEligible
        ? `🟢 低于 ${(acc.coldStartCap / 1000).toFixed(0)}k 冷启红线（余 ${acc.coldStartHeadroom.toLocaleString()} 粉）· 藏赞比 ${acc.bmLikeRatio || '-'}`
        : `达粉比 ${acc.reachPct || '-'}% · 藏赞比 ${acc.bmLikeRatio || '-'} · 健康 ${acc.healthScore ?? '-'}/100`)
    : '在账号管理中配置 X Handle';

  const xr = rep.xRadarAnalytics || {};
  const fmtList = xr.formatBreakdown || [];
  const vidFmt = fmtList.find(f => f.id === 'video');
  const artFmt = fmtList.find(f => f.id === 'x_article');
  $('#xalgo-kpi-radar').textContent = `${xr.totalX || 0} 条 (${xr.shortCount || 0}短 / ${xr.articleCount || 0}长)`;
  $('#xalgo-kpi-radar-sub').textContent = `有效窗口 ${xr.qualifiedX || 0} 条 · 视频破圈 ${vidFmt?.medReach || 0}× · 长文藏赞 ${artFmt?.medBmLike || 0}×`;

  const ts = rep.topicSummary || {};
  $('#xalgo-kpi-topics').textContent = `${ts.total || 0} 个创作方案`;
  $('#xalgo-kpi-topics-sub').textContent = `🆕 未入库新机会 ${ts.newOpportunities || 0} 条 · 🔧 流水线草稿优化 ${ts.pipelineUpgrades || 0} 条`;

  // Alerts banner
  const alertBox = $('#xalgo-alerts-box');
  const alerts = sum.changeAlerts || [];
  if (alerts.length || sum.lastSyncError) {
    alertBox.classList.remove('hidden');
    alertBox.innerHTML = `
      <div class="card" style="background:linear-gradient(90deg,#fffbeb 0%,#fff 100%);border-color:#fde68a;padding:12px 15px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
          <strong style="font-size:13px;color:var(--amber);">🔔 X 算法仓变动与同步提示</strong>
          ${sum.lastSyncAt ? `<span class="mono" style="font-size:11px;color:var(--text-muted);">同步于 ${new Date(sum.lastSyncAt).toLocaleString('zh-CN')}</span>` : ''}
        </div>
        ${alerts.slice(0, 4).map(a => `<div style="font-size:12.5px;margin-top:3px;"><span class="badge ${a.severity === 'high' ? 'red' : 'blue'}" style="margin-right:6px;">${a.kind === 'weight_change' ? '权重变动' : '新提交'}</span><strong>${escapeHtml(a.title)}</strong> — ${escapeHtml(a.detail)}</div>`).join('')}
        ${sum.lastSyncError ? `<div style="font-size:12px;color:var(--amber);margin-top:4px;">⚠️ ${escapeHtml(sum.lastSyncError)}</div>` : ''}
      </div>
    `;
  } else {
    alertBox.classList.add('hidden');
  }

  // Left: Repos & Weights
  $('#xalgo-auto-sync').checked = Boolean(sum.autoSyncEnabled);
  $('#xalgo-sync-meta').textContent = sum.lastSyncAt
    ? `上次同步：${new Date(sum.lastSyncAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })} · param.rs 镜像同步 ${sum.paramSyncTimestamp || '实时解析'}`
    : '直连 GitHub 解析 Rust 生产参数（$0 免费，支持自动追踪权重改动）';

  const lRepo = sum.legacyRepo;
  $('#xalgo-repos-box').innerHTML = `
    <div class="algo-repo-box primary">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <a href="https://github.com/xai-org/x-algorithm" target="_blank" class="mono" style="font-weight:800;font-size:12.5px;color:var(--blue);text-decoration:none;">xai-org/x-algorithm ↗</a>
        <span class="badge blue">主仓 · Rust</span>
      </div>
      <div style="font-size:11.5px;color:var(--text-muted);">${pRepo ? `★ ${pRepo.stars.toLocaleString()} · Forks ${pRepo.forks.toLocaleString()} · 推送 ${pRepo.pushedAt ? new Date(pRepo.pushedAt).toLocaleDateString('zh-CN') : '-'}` : '点击同步拉取最新 For You Phoenix 算法源码'}</div>
    </div>
    <div class="algo-repo-box">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <a href="https://github.com/twitter/the-algorithm" target="_blank" class="mono" style="font-weight:700;font-size:12.5px;color:var(--text);text-decoration:none;">twitter/the-algorithm ↗</a>
        <span class="badge">初代参照</span>
      </div>
      <div style="font-size:11.5px;color:var(--text-muted);">${lRepo ? `★ ${lRepo.stars.toLocaleString()} · 归档参照推送 ${lRepo.pushedAt ? new Date(lRepo.pushedAt).toLocaleDateString('zh-CN') : '-'}` : '2023 初代开源基线（SimClusters / Heavy Ranker）'}</div>
    </div>
  `;

  $$('#xalgo-subtabs .algo-subtab').forEach(b => b.classList.toggle('active', b.dataset.sub === xAlgoSubTab));
  renderXAlgoSubTab(rep);
  $('#xalgo-prob-note').textContent = `ℹ️ ${sum.probabilityNote || ''}`;

  // Right: Account Diagnosis + X Format Table + Growth Levers
  const csBadge = $('#xalgo-coldstart-badge');
  if (acc?.coldStartEligible) {
    csBadge.className = 'badge green';
    csBadge.textContent = `🟢 冷启扶持生效中 (<${Math.round(acc.coldStartCap / 1000)}k粉)`;
  } else {
    csBadge.className = 'badge blue';
    csBadge.textContent = acc ? `${acc.followersLabel} · 常规排序池` : '未绑定 X 账号';
  }

  $('#xalgo-diag-grid').innerHTML = (rep.accountDiagnosis || []).map(d => `
    <div class="diag-card st-${escapeHtml(d.status)}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <strong style="font-size:12px;">${escapeHtml(d.title)}</strong>
      </div>
      <div class="mono" style="font-size:12px;font-weight:700;color:var(--blue);">${escapeHtml(d.metric)}</div>
      <div style="font-size:11.5px;color:var(--text-muted);line-height:1.45;">${escapeHtml(d.insight)}</div>
    </div>
  `).join('');

  $('#xalgo-format-tbody').innerHTML = fmtList.map(f => `
    <tr>
      <td><strong>${escapeHtml(f.label)}</strong><div style="font-size:11px;color:var(--text-muted);">${escapeHtml(f.algoVerdict)}</div></td>
      <td class="num">${f.count}</td>
      <td class="num">${fmtCompact(f.medViews)}</td>
      <td class="num" style="color:${f.medBmLike >= 1 ? 'var(--green)' : 'var(--text)'};">${f.medBmLike}×</td>
      <td class="num" style="color:${f.medReach >= 10 ? 'var(--red)' : 'var(--blue)'};">${f.medReach}×</td>
    </tr>
  `).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">暂无 X 专属雷达样本，请点右上角「仅扫 X 爆款」</td></tr>';

  const td = rep.trafficDeduction || {};
  $('#xalgo-mix-grid').innerHTML = (td.formatMix || []).map(m => `
    <div class="mix-pill">
      <div style="font-family:var(--mono);font-size:15px;font-weight:800;color:var(--blue);">${escapeHtml(m.ratio)}</div>
      <div style="font-weight:700;font-size:11.5px;margin-top:2px;">${escapeHtml(m.format)}</div>
      <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">${escapeHtml(m.goal)}</div>
    </div>
  `).join('');

  $('#xalgo-levers-list').innerHTML = (td.levers || []).map(l => `
    <div class="lever-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
        <strong style="font-size:13px;">${l.rank}. ${escapeHtml(l.title)}</strong>
        <span class="badge blue mono" style="font-size:10.5px;">${escapeHtml(l.algoRef)}</span>
      </div>
      <div style="font-size:12px;color:var(--green);margin-top:4px;">📈 雷达实证：${escapeHtml(l.radarProof)}</div>
      <div style="font-size:12px;color:var(--text-muted);margin-top:3px;line-height:1.5;">🛠 执行动作：${escapeHtml(l.action)}</div>
    </div>
  `).join('');
  $('#xalgo-cadence-rule').textContent = `⏱ 黄金节奏与防降权规则：${td.cadenceRule || ''}`;

  // ZenMux AI Briefs section
  const briefs = rep.aiBriefs || [];
  const briefSel = $('#xalgo-brief-select');
  if (briefs.length) {
    if (xAlgoBriefIdx >= briefs.length) xAlgoBriefIdx = 0;
    briefSel.classList.remove('hidden');
    briefSel.innerHTML = briefs.map((b, idx) => `<option value="${idx}" ${idx === xAlgoBriefIdx ? 'selected' : ''}>${b.kind === 'topic_draft' ? '✍️ 成稿' : '🧠 策略'} · ${escapeHtml(b.topicTitle.slice(0, 26))} (${new Date(b.at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })})</option>`).join('');
    const curB = briefs[xAlgoBriefIdx];
    $('#xalgo-ai-meta').textContent = `模型 ${curB.model} · 算法提交 ${curB.algoSha || 'main'} · 耗时 ${curB.latencyMs || 0}ms${curB.tokens ? ` · ${curB.tokens} tokens` : ''} · 生成于 ${new Date(curB.at).toLocaleString('zh-CN')}`;
    $('#xalgo-ai-body').textContent = curB.content || '';
  } else {
    briefSel.classList.add('hidden');
  }

  // My Personalized X Viral Playbook Panel (Surrender Themes + 5 Playbooks + Winning Openers)
  const myPb = rep.myPlaybook || {};
  const sThemesEl = $('#xalgo-surrender-themes');
  if (sThemesEl) {
    sThemesEl.innerHTML = (myPb.surrenderThemes || []).map((t, idx) => `
      <div class="pb-theme-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <span class="badge blue">臣服母题 T${idx + 1}</span>
          <strong style="font-size:12.5px;">${escapeHtml(t.label)}</strong>
        </div>
        <div style="font-size:11.5px;color:var(--text-muted);margin-top:4px;line-height:1.45;">${escapeHtml(t.evidence)}</div>
      </div>
    `).join('');
  }
  const pbGridEl = $('#xalgo-playbooks-grid');
  if (pbGridEl) {
    pbGridEl.innerHTML = (myPb.playbooks || []).map(p => `
      <div class="pb-card ${xAlgoPlaybookFilter === p.id ? 'active' : ''}" data-pbid="${escapeHtml(p.id)}" title="${escapeHtml(p.coreRule)}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:5px;">
          <span class="badge ${xAlgoPlaybookFilter === p.id ? 'blue' : 'purple'}">${escapeHtml(p.code)}</span>
          <span class="mono" style="font-size:11px;color:var(--green);font-weight:700;">${p.matchedTopics || 0} 题</span>
        </div>
        <strong style="font-size:13px;">${escapeHtml(p.name)}</strong>
        <div style="font-size:11.5px;color:var(--text-muted);line-height:1.4;">${escapeHtml(p.tagline)}</div>
        <div style="font-size:10.5px;color:var(--blue);margin-top:auto;">⚡ ${escapeHtml(p.algoFit.split('→')[0].trim())}</div>
      </div>
    `).join('');
    $$('#xalgo-playbooks-grid .pb-card').forEach(card => {
      card.onclick = () => {
        const pid = card.dataset.pbid;
        xAlgoPlaybookFilter = xAlgoPlaybookFilter === pid ? 'all' : pid;
        renderXStrategy();
      };
    });
  }
  const openersEl = $('#xalgo-winning-openers');
  if (openersEl) {
    openersEl.innerHTML = (myPb.winningOpeners || []).map((op, i) => `
      <button type="button" class="pb-opener-chip" data-op-idx="${i}">📋 ${escapeHtml(op)}</button>
    `).join('');
    $$('#xalgo-winning-openers .pb-opener-chip').forEach(btn => {
      btn.onclick = () => {
        const txt = (myPb.winningOpeners || [])[Number(btn.dataset.opIdx)] || '';
        navigator.clipboard?.writeText(txt);
        toast('已复制冠军开头句式，可直接套用到二创！');
      };
    });
  }

  // Creation Suggestions Cards
  $$('#xalgo-topic-filters .filter-pill').forEach(p => p.classList.toggle('active', p.dataset.tf === xAlgoTopicFilter));
  let topics = (rep.topicSuggestions || []).slice();
  if (xAlgoPlaybookFilter !== 'all') topics = topics.filter(t => t.playbook?.id === xAlgoPlaybookFilter);
  if (xAlgoTopicFilter === 'surrender') topics = topics.filter(t => (t.surrenderThemes || []).length > 0);
  else if (xAlgoTopicFilter === 'new') topics = topics.filter(t => !t.inPipeline);
  else if (xAlgoTopicFilter === 'upgrade') topics = topics.filter(t => t.inPipeline);
  else if (xAlgoTopicFilter === 'video') topics = topics.filter(t => t.recommendedFormat.includes('视频') || t.sourceEvidence?.platform === 'github' || t.sourceEvidence?.mediaType === 'video');
  else if (xAlgoTopicFilter === 'article') topics = topics.filter(t => t.recommendedFormat.includes('长文') || t.sourceEvidence?.mediaType === 'x_article');

  const pbSelectOpts = (selectedId) => (myPb.playbooks || []).map(p =>
    `<option value="${escapeHtml(p.id)}" ${p.id === selectedId ? 'selected' : ''}>${escapeHtml(p.code)}·${escapeHtml(p.name)}</option>`
  ).join('');

  $('#xalgo-topics-grid').innerHTML = topics.length ? topics.map((t, idx) => {
    const ev = t.sourceEvidence || {};
    const pb = t.playbook || {};
    const sHits = t.surrenderThemes || [];
    const selId = `xpb-sel-${idx}`;
    return `
      <div class="topic-card ${t.inPipeline ? 'is-upgrade' : 'is-new'}">
        <div class="rc-top">
          <div class="rc-badges">
            <span class="badge ${t.priorityScore >= 85 ? 'red' : 'blue'} mono">算法适配 ${t.priorityScore}分</span>
            ${pb.code ? `<span class="badge purple">🔥 ${escapeHtml(pb.code)}·${escapeHtml(pb.name)}</span>` : ''}
            ${sHits.length ? `<span class="badge green">🎯 臣服母题: ${escapeHtml(sHits[0].label.split(' ')[0])}</span>` : ''}
            <span class="badge">${escapeHtml(t.recommendedFormat)}</span>
            ${t.inPipeline
              ? `<span class="badge amber">已在流水线: ${escapeHtml(t.pipelineTask?.status || '')}</span>`
              : '<span class="badge green">🆕 新机会</span>'}
          </div>
          <span style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(ev.ageLabel || '')}</span>
        </div>

        <div class="rc-title">${escapeHtml(t.suggestedTitle)}</div>

        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          ${(t.algoLevers || []).map(lv => `<span class="badge blue" style="font-size:11px;">⚡ ${escapeHtml(lv)}</span>`).join('')}
        </div>

        <div class="topic-bp">
          ${pb.remixBlueprint ? `<div style="color:#174ea6;"><b>🔥 ${escapeHtml(pb.code)}二创切法：</b>${escapeHtml(pb.remixBlueprint)}</div>` : ''}
          <div><b>🎣 首屏钩子：</b>${escapeHtml(t.hookFormula)}</div>
          <div><b>💬 互动与传播：</b>${escapeHtml(t.engagementTrigger)}</div>
          <div><b>📦 一楼交付：</b>${escapeHtml(t.replyDelivery)}</div>
          <div style="color:${t.inPipeline ? 'var(--amber)' : 'var(--text-muted)'};"><b>🛡 ${t.inPipeline ? '已有草稿升级建议' : '算法避坑'}：</b>${escapeHtml(t.avoidNote)}</div>
        </div>

        <div class="rc-metrics">
          <span><b>来源</b>${escapeHtml(String(ev.platform || '').toUpperCase())} · ${escapeHtml(ev.author || '-')}</span>
          ${ev.views ? `<span><b>览</b>${fmtCompact(ev.views)}</span>` : ''}
          <span><b>赞/星</b>${fmtCompact(ev.likes)}</span>
          ${ev.bookmarks ? `<span><b>藏/今星</b>${fmtCompact(ev.bookmarks)}</span>` : ''}
          ${ev.bmLikeRatio ? `<span><b>藏赞比</b>${ev.bmLikeRatio}×</span>` : ''}
          ${ev.reachRatio ? `<span style="color:var(--red);font-weight:700;"><b>破圈</b>${ev.reachRatio}×</span>` : ''}
        </div>

        <div class="rc-actions">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <select class="select-input" id="${selId}" style="width:auto;padding:4px 7px;font-size:11.5px;">${pbSelectOpts(pb.id)}</select>
            <button type="button" class="btn btn-sm btn-purple" onclick="generateXTopicAiDraft('${encodeURIComponent(t.key)}', this, '${selId}')">✨ 按打法 AI 二创</button>
            <button type="button" class="btn btn-sm btn-primary" onclick="promoteXTopicToPipeline('${encodeURIComponent(t.key)}', this)">${t.inPipeline ? '📥 再建优化任务' : '📥 入选题池'}</button>
          </div>
          <div style="display:flex;gap:6px;">
            ${t.inPipeline ? `<button type="button" class="btn btn-sm" onclick="switchTab('pipeline')">看流水线</button>` : ''}
            ${ev.url ? `<a class="btn btn-sm" href="${escapeHtml(ev.url)}" target="_blank">原爆款 ↗</a>` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('') : '<div class="empty-state">当前打法/筛选条件下暂无匹配选题，点击「显示全部打法」或切换筛选即可查看。</div>';

  // Top 20 X-exclusive monitoring table
  const xTop = xr.topXSignals || [];
  $('#xalgo-xlist-badge').textContent = `${xTop.length} / ${xr.totalX || 0} 条`;
  $('#xalgo-xlist-tbody').innerHTML = xTop.length ? xTop.map(x => `
    <tr>
      <td class="num"><span class="badge ${x.algoFitScore >= 80 ? 'red' : 'blue'} mono">${x.algoFitScore}分</span></td>
      <td>
        <span class="badge ${x.mediaType === 'x_article' ? 'blue' : (x.mediaType === 'video' ? 'green' : '')}">${escapeHtml(x.mediaType)}</span>
        <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">${escapeHtml(x.langLabel)} · ${escapeHtml(x.ageLabel)}</div>
      </td>
      <td>
        <div style="font-weight:700;font-size:12.5px;line-height:1.4;">${escapeHtml(x.title)}</div>
        <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">
          ${escapeHtml(x.author)}${x.authorFollowers ? ` (${fmtCompact(x.authorFollowers)}粉)` : ''}
          ${x.inPipeline ? `<span class="badge amber" style="margin-left:5px;">流水线: ${escapeHtml(x.pipelineStatus)}</span>` : ''}
        </div>
      </td>
      <td class="num">${fmtCompact(x.views)} / ${fmtCompact(x.likes)} / ${fmtCompact(x.bookmarks)}</td>
      <td class="num">
        <span style="color:${x.bmLikeRatio >= 1 ? 'var(--green)' : 'var(--text)'};">${x.bmLikeRatio}×</span>
        <div style="font-size:11px;color:${(x.reachRatio || 0) >= 10 ? 'var(--red)' : 'var(--text-muted)'};">${x.reachRatio ? `${x.reachRatio}×破圈` : '-'}</div>
      </td>
      <td>
        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm btn-purple" onclick="enrichViaFx('${escapeHtml(x.url)}', this)">⚡ 复查</button>
          <a class="btn btn-sm" href="${escapeHtml(x.url)}" target="_blank">原帖 ↗</a>
        </div>
      </td>
    </tr>
  `).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:18px;">暂无 X 监控数据</td></tr>';
}

window.openXStrategyForAccount = async (accId) => {
  xAlgoAccountId = accId;
  switchTab('xstrategy');
  const r = await api(`/api/x-algo/report?accountId=${encodeURIComponent(accId)}`);
  if (r.ok && r.report) {
    APP.xAlgoReport = r.report;
    renderXStrategy();
  }
};

$('#xalgo-acc-select')?.addEventListener('change', async (e) => {
  xAlgoAccountId = e.target.value;
  const r = await api(`/api/x-algo/report?accountId=${encodeURIComponent(xAlgoAccountId)}`);
  if (r.ok && r.report) {
    APP.xAlgoReport = r.report;
    renderXStrategy();
  }
});

$('#xalgo-subtabs')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.algo-subtab');
  if (!btn) return;
  xAlgoSubTab = btn.dataset.sub;
  $$('#xalgo-subtabs .algo-subtab').forEach(b => b.classList.toggle('active', b.dataset.sub === xAlgoSubTab));
  renderXAlgoSubTab(APP?.xAlgoReport);
});

$('#xalgo-topic-filters')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-pill');
  if (!btn) return;
  xAlgoTopicFilter = btn.dataset.tf;
  renderXStrategy();
});

$('#btn-xalgo-clear-pb')?.addEventListener('click', () => {
  xAlgoPlaybookFilter = 'all';
  xAlgoTopicFilter = 'all';
  renderXStrategy();
});

$('#xalgo-brief-select')?.addEventListener('change', (e) => {
  xAlgoBriefIdx = Number(e.target.value) || 0;
  renderXStrategy();
});

$('#xalgo-auto-sync')?.addEventListener('change', async (e) => {
  const r = await api('/api/x-algo/config', {
    method: 'PATCH',
    body: JSON.stringify({ autoSyncEnabled: e.target.checked, accountId: xAlgoAccountId })
  });
  if (r.ok && r.report) {
    APP.xAlgoReport = r.report;
    toast(e.target.checked ? '已开启 X 算法仓每 6 小时 $0 自动同步' : '已暂停 X 算法仓自动同步');
  }
});

$('#btn-xalgo-sync')?.addEventListener('click', async () => {
  const btn = $('#btn-xalgo-sync');
  btn.disabled = true; btn.textContent = '同步源码权重中…';
  const r = await api('/api/x-algo/sync', {
    method: 'POST',
    body: JSON.stringify({ accountId: xAlgoAccountId })
  });
  btn.disabled = false; btn.textContent = '🔄 同步 X 算法仓 ($0)';
  if (r.report) {
    APP.xAlgoReport = r.report;
    renderXStrategy();
  }
  if (!r.ok) return toast(`同步部分受限：${(r.warnings || []).join('；') || r.error || '请稍后重试'}`, 4500);
  const cnt = Object.keys(r.report?.algoLevers?.positive || []).length + Object.keys(r.report?.algoLevers?.dwell || []).length;
  const alertMsg = r.newAlerts?.length ? `，发现 ${r.newAlerts.length} 项新变动！` : '，权重参数已是最新';
  toast(`已同步 xai-org/x-algorithm (${r.report?.algoSummary?.latestCommit?.shortSha || 'main'})${alertMsg}`, 4000);
});

$('#btn-xalgo-scan-x')?.addEventListener('click', async () => {
  const btn = $('#btn-xalgo-scan-x');
  btn.disabled = true; btn.textContent = '扫描 X 爆款中…';
  const r = await api('/api/x-algo/scan-x', {
    method: 'POST',
    body: JSON.stringify({ accountId: xAlgoAccountId })
  });
  btn.disabled = false; btn.textContent = '⚡ 仅扫 X 爆款 (x+长文)';
  if (r.needsCliLogin && r.mcpPrompt) {
    openModal(`
      <h3 style="margin-bottom:8px;">X 专属爆款扫描（MCP 模式）</h3>
      <p style="font-size:12.5px;color:var(--text-muted);margin-bottom:10px;">${escapeHtml(r.error)}</p>
      <pre class="prompt-box">${escapeHtml(r.mcpPrompt)}</pre>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn" onclick="closeModal()">关闭</button>
        <button class="btn btn-primary" onclick="navigator.clipboard.writeText(${JSON.stringify(r.mcpPrompt)});toast('已复制 X 专属扫描指令')">复制 MCP 指令</button>
      </div>
    `);
    return;
  }
  if (!r.ok) return toast(`X 扫描失败：${r.error || '未知错误'}`, 4000);
  toast(`X 专属扫描完成！新增 ${r.stats?.newCount || 0} 条，花 $${r.totalChargeUsd || '0'}`);
  loadState();
});

async function runXAlgoWeeklyBrief(triggerBtn) {
  const orig = triggerBtn.textContent;
  triggerBtn.disabled = true;
  triggerBtn.textContent = 'ZenMux 推演中…';
  const r = await api('/api/x-algo/ai-brief', {
    method: 'POST',
    body: JSON.stringify({ accountId: xAlgoAccountId })
  });
  triggerBtn.disabled = false;
  triggerBtn.textContent = orig;
  if (!r.ok) return toast(`AI 推演失败：${r.error || '请检查 Playground 中的 ZenMux Key'}`, 4500);
  if (r.report) {
    APP.xAlgoReport = r.report;
    xAlgoBriefIdx = 0;
    renderXStrategy();
  }
  toast(`AI 涨流推演已生成 (${r.actualModel} · ${r.latencyMs}ms)`);
}

$('#btn-xalgo-ai-brief')?.addEventListener('click', (e) => runXAlgoWeeklyBrief(e.currentTarget));
$('#btn-xalgo-run-brief-inline')?.addEventListener('click', (e) => runXAlgoWeeklyBrief(e.currentTarget));

$('#btn-xalgo-copy-brief')?.addEventListener('click', () => {
  const txt = $('#xalgo-ai-body')?.textContent || '';
  if (!txt) return;
  navigator.clipboard?.writeText(txt);
  toast('已复制 AI 涨流推演内容');
});

window.promoteXTopicToPipeline = async (topicKeyEnc, btn) => {
  const topicKey = decodeURIComponent(topicKeyEnc);
  if (btn) { btn.disabled = true; btn.textContent = '写入中…'; }
  const r = await api('/api/x-algo/to-pipeline', {
    method: 'POST',
    body: JSON.stringify({ topicKey, accountId: xAlgoAccountId })
  });
  if (btn) { btn.disabled = false; btn.textContent = '📥 已入选题池'; }
  if (!r.ok) return toast(`加入选题池失败：${r.error || '未知错误'}`);
  toast(`已带算法纲要加入选题池：${r.item?.title?.slice(0, 26) || ''}`);
  loadState();
};

window.generateXTopicAiDraft = async (topicKeyEnc, btn, selId = '') => {
  const topicKey = decodeURIComponent(topicKeyEnc);
  const playbookId = selId ? ($(`#${selId}`)?.value || '') : '';
  const orig = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'AI 二创中…'; }
  const r = await api('/api/x-algo/ai-brief', {
    method: 'POST',
    body: JSON.stringify({ topicKey, playbookId, accountId: xAlgoAccountId })
  });
  if (btn) { btn.disabled = false; btn.textContent = orig; }
  if (!r.ok) return toast(`AI 成稿失败：${r.error || '请先在 Playground 配置 ZenMux Key'}`, 4500);
  if (r.report) {
    APP.xAlgoReport = r.report;
    xAlgoBriefIdx = 0;
    renderXStrategy();
  }
  const b = r.brief || {};
  openModal(`
    <h3 style="margin-bottom:6px;">✨ 算法定制 X 成稿 · ${escapeHtml(b.topicTitle || '')}</h3>
    <p style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">模型 ${escapeHtml(b.model || '')} · 对齐 x-algorithm (${escapeHtml(b.algoSha || 'main')}) · ${b.latencyMs || 0}ms${b.tokens ? ` · ${b.tokens} tokens` : ''}</p>
    <pre class="prompt-box" style="max-height:420px;font-family:var(--sans);font-size:13px;">${escapeHtml(b.content || '')}</pre>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;flex-wrap:wrap;">
      <button class="btn" onclick="closeModal()">关闭</button>
      <button class="btn" id="btn-modal-copy-xdraft">复制成稿</button>
      <button class="btn btn-primary" id="btn-modal-save-xdraft">📥 直接存为「改写成稿」</button>
    </div>
  `);
  $('#btn-modal-copy-xdraft').onclick = () => {
    navigator.clipboard?.writeText(b.content || '');
    toast('已复制完整算法成稿');
  };
  $('#btn-modal-save-xdraft').onclick = async () => {
    const saveRes = await api('/api/x-algo/to-pipeline', {
      method: 'POST',
      body: JSON.stringify({
        topicKey,
        accountId: xAlgoAccountId,
        status: '改写成稿',
        draftText: b.content || ''
      })
    });
    if (!saveRes.ok) return toast(`保存失败：${saveRes.error}`);
    closeModal();
    toast('已保存到「选题→测评→复刻链路」的改写成稿列！');
    loadState();
  };
};

loadState();
checkCliStatus();
