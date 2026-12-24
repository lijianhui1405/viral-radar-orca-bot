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
  ['radar', 'benchmarks', 'pipeline', 'accounts'].forEach(t => {
    $(`#tab-${t}`).classList.toggle('hidden', t !== tab);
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
  $('#pill-bm').textContent = db.benchmarks.length;
  $('#pill-tasks').textContent = db.pipeline.length;
  $('#pill-acc').textContent = db.accounts.length;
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
  $('#kpi-sched-sub').textContent = `X短帖4h · Reddit 6h · TikTok 12h · 长尾24h · 上限 $${sch.maxUsdPerRun || '0.05'}`;

  // Config deck
  $('#cfg-keywords').value = (radar.config.keywords || []).join(', ');
  $('#cfg-sched-on').checked = Boolean(sch.enabled);
  $('#cfg-max-usd').value = sch.maxUsdPerRun || '0.05';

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
  renderBenchmarks();
  renderKanban();
  renderAccountsAndLedgers();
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

        <div style="font-size:12px;color:var(--text-muted);line-height:1.5;">
          ${escapeHtml(a.note || '暂无备注')}
          ${a.syncedAt ? `<span style="margin-left:8px;color:var(--green);">· FxTwitter 同步于 ${new Date(a.syncedAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>` : ''}
        </div>

        <div class="acc-foot">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${isX ? `<button class="btn btn-sm btn-purple" onclick="syncXAccount('${a.id}', this)">⚡ FxTwitter 免费同步</button>` : ''}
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
    maxUsdPerRun: $('#cfg-max-usd').value.trim() || '0.05'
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
  const promptText = `用 Glasser 帮我做一轮无主号风控的海外爆款选题监控（单次总预算控制在 $0.02 以内）：
1. 搜索近 7 天海外平台关于 [${kws}] 的高互动内容：
   - X：anyapi /twitter.search（min_faves:100 -filter:replies）
   - TikTok：anyapi /tiktok.search_keyword（datePosted: 7, sortBy: most-liked）
   - YouTube Shorts：anyapi /youtube.search_shorts（uploadDate: this_week, sortBy: popular）
   - Instagram Reels：anyapi /instagram.reels_search
2. 对 X 命中的高热推文或 X Articles，用公开接口 https://api.fxtwitter.com/<user>/status/<id> 免费补全实时浏览、收藏和长文摘要；
3. 按「浏览流速 + 破圈倍率（浏览/粉丝）+ 48h 新鲜度」挑出 Top 5 最值得抢先二创的黑马选题，列出原链、作者粉丝、核心互动、开头 3 秒钩子拆解和本次精确花费；
4. 选中后直接用 popost link parse 拉回原片与分镜，推送到我的一人爆款工作台。`;
  openModal(`
    <h3 style="margin-bottom:10px;">可直接复制的「自动爆款监控雷达」Prompt</h3>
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
  toast(`已免费同步 @${r.fx.handle}：${r.fx.followers.toLocaleString()} 粉 · ${r.fx.tweets.toLocaleString()} 推文`);
  loadState();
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

loadState();
checkCliStatus();
