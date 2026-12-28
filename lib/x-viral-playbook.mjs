// Personalized X Viral Playbook for @GeekCatX
// Synthesizes @leaf_sanren's 5-Playbook traffic-recovery framework (Write from Public)
// + @GeekCatX's 57-article historical bookmark dataset (Surrender Themes & Winning Hooks)
// + live xai-org/x-algorithm ranking levers + X-exclusive viral radar remixing.

export const MY_SURRENDER_THEMES = [
  {
    id: 'google_eco',
    label: 'Google / Antigravity / Gemini 全家桶',
    evidence: '历史 Top 10 长文占 6 篇，最高单篇 2,881 藏（必装 10 插件）/ 2,835 藏（AI Pro 手册）/ 1,793 藏（NotebookLM）',
    keywords: /\b(google|antigravity|gemini|notebooklm|nano\s*banana|spannercg|google\s*cloud|google\s*ai|deepmind)\b|反重力|谷歌/i,
    openers: [
      '新手使用 Google Antigravity 第一天，必装的 N 个开源插件/Skill（附安装命令）',
      '别再把 Google Antigravity 当普通编辑器了：保姆级实战手册（附全套命令与提示词）',
      '榨干 Google AI Pro / Antigravity 额度的硬核落地玩法（实测省流指南）'
    ]
  },
  {
    id: 'coding_agent_skill',
    label: 'Coding Agent & Skill 工程化 / 一人工作台',
    evidence: 'Codex 入门 1,850 藏、一人爆款工作台 1,027 藏、写作 Skill 991 藏、Jev 裁判 568 藏',
    keywords: /\b(codex|claude\s*code|skill|mcp|agent|remotion|hyperframes|popost|cli|open[- ]?source|repo|repos|github|workflow|dsh|t3code|cinetic|horizon|motion\s*design)\b|工作台|开源|插件|提示词|编程/i,
    openers: [
      '别再手搓提示词了：这个开源 Skill 直接把 Claude Code / Codex 变成「XXX 工作室」',
      'Antigravity + Codex + 开源工具，从零搭建「XXX 一人工作台」保姆级教程',
      '大厂写码十年实测：用 N 个开源仓库把 AI Agent 改造成真正能出活的生产线'
    ]
  },
  {
    id: 'cross_platform_track',
    label: '跨平台爆款赛道保姆级拆解（涨粉/AI视频/变现）',
    evidence: '抖音 200W AI 美女涨粉 1,146 藏、小红书虚拟资料 930 藏、AI 短剧 13 步 795 藏、白模涨粉 760 藏',
    keywords: /\b(followers|views|growth|grades|prompt|prompts|video|short|drama|3d|tiktok|youtube|douyin|rednote|tutorial|course|monetize|kids?)\b|涨粉|爆款|赛道|拆解|保姆级|短剧|科普|小红书|抖音|流量/i,
    openers: [
      '[具体数字结果] 拆解：这个低粉爆款是怎么靠 AI 跑通的（附可直接抄作业的 N 步流程）',
      '一个人、一台电脑：把海外百万播爆款逆向拆成 N 步可复用流水线（附全套提示词）'
    ]
  }
];

export const MY_WINNING_OPENERS = [
  '新手使用 [工具] 第一天，必装的 N 个开源插件/Skill（附一键安装命令）',
  '别再把 [热词/工具] 当 [旧认知] 了：我肉身实测出的 N 个硬核玩法',
  '[数字结果，如 15 分钟 / 砍半额度 / 650×破圈]，照着这套实测流程你也可以',
  '一个人、一台电脑：[工具 A] + [工具 B] 搭出 [具体成果]（附全套提示词与账单）'
];

export const FIVE_PLAYBOOKS = [
  {
    id: 'side_angle',
    code: '打法 1',
    name: '侧面切入',
    tagline: '越热的人/工具，越绕开正面教程写反差与幕后',
    algoFit: '反常识破同质化 → 降 NotInterested (-61.8) + 拉高 Quote (7.0) 与 Reply (5.0+互关15)',
    coreRule: '全网都在吹某个热门人物/工具多强时，列出大家都在写的主流角度然后绕开，专挖“反差细节、吐槽真相、播客结尾闲聊、底层小彩蛋”。',
    steps: [
      '从 X 检索池找本周高频刷屏的人/工具（如 Antigravity、Codex、Claude Code、热门大佬）；',
      '把“怎么装/多好用”等正面卷烂的角度划掉，专找老外吐槽、意外反差或幕后彩蛋切入；',
      '用老猫「好用的吹爆、难用的狂喷」口吻写出真性情反差，引用或致谢原切片出处。'
    ],
    idealFor: '高频刷屏产品/大V 的吐槽贴、彩蛋视频、播客花絮、非技术圈名人入局 AI。'
  },
  {
    id: 'result_first_quote',
    code: '打法 2',
    name: '结果先行引用',
    tagline: '25–45 字极短 Quote 爆款长文，开口亮数字结果 + 你也可以',
    algoFit: '吃满 QuoteWeight (7.0) + 强诱 Click (0.274) 与 ShareViaCopyLink (20.0)',
    coreRule: '引用 X 检索出的高藏/高破圈爆款长文，正文不讲过程，第 1 行只放原文真实数字结果，第 2 行告诉读者“你也可以/照做就行”，配证明结果图。',
    steps: [
      '从 X 检索池选收藏高或破圈 ≥20× 的长文/合集，只挑“人人够得着”的结果（涨粉/省一半 Token/15 分钟见效，优先于遥远的赚大钱）；',
      '正文压到 25–45 字：第一行真实数字结果 + 第二行「照着这套流程/清单，你也可以」；',
      '配一张结果证明图（封面拼接/效果对比/数据截图），具体细节全留给原长文或一楼。'
    ],
    idealFor: 'X Articles 爆款长文、高藏 Prompt/仓库合集、具体数字惊人的低粉破圈案例。'
  },
  {
    id: 'second_exposure',
    code: '打法 3',
    name: '二次曝光',
    tagline: '已验证爆题首波沉了？48h 内换高峰自转或补「后续反转/实测结局」',
    algoFit: '卡准 AgeFilter (48h) 与 ColdStart 7200s 窗口，零成本二次撞池',
    coreRule: '只要选题在海外/别人那儿已验证大爆，自己认真改写却没起量，大概率只是发时粉丝不在线；换在线高峰 Repost 一次，或补“后续结局/官方回应/实测反转”重写。',
    steps: [
      '只救值得救的题：原帖已验证大爆（如 10w+ 播）且自己投入了真实改写/实测；',
      '发后 4–12h 沉了的帖，在工作日 16:00–22:00（北京时间）手动自己 Repost 一次（仅推 1 次）；',
      '对前 24–48h 海外大爆事件，不重复搬运，专补“后续结局 / 官方回应 / 国内实测辟谣”再吃一波。'
    ],
    idealFor: '突发热点/额度重置/争议翻车事件（有后续反转或实测补刀），以及首波遇冷的精品自测帖。'
  },
  {
    id: 'one_fish_three_eats',
    code: '打法 4',
    name: '一鱼三吃',
    tagline: '一套实测素材拆成「成品 → 过程 → 账单/坑点」三连发，后两条 Quote 首条',
    algoFit: '三波触发 Quote (7.0) + 分别收割围观/学习/省钱三类人，隔 2–4h 规避同作者衰减',
    coreRule: '猜不准哪一条会爆，就把一套花精力测完的开源项目/工作流/视频素材拆成 3 条不同受众的帖子上三次场（往往第 3 条账单/踩坑帖最爆）。',
    steps: [
      '第 1 条发「成品/震撼效果」（15–45s 原生视频或实测结果图），给想直接拿走看热闹的人；',
      '隔 2–4 小时 Quote 第 1 条发「5 步复现过程/怎么骂 AI 调通的」，给想照学的人；',
      '再隔 4–6 小时或次日 Quote 第 1 条单挑 1 个硬核细节讲透：「真实花费账单 / Token 对比 / 踩过的 2 个坑」。'
    ],
    idealFor: '开源仓库实测、AI 动效/视频 Skill（如 Cinetic / 15 个动效仓库）、自建工作台升级。'
  },
  {
    id: 'surrender_remix',
    code: '打法 5',
    name: '臣服实验',
    tagline: '靠什么涨粉就接着写什么，零复刻羞耻复用你的冠军母题与句式',
    algoFit: '精准命中既有粉丝兴趣向量 → 首小时互关 Reply (20.0) 与 FollowAuthor (4.0) 最高',
    coreRule: '你 57 篇长文已证明：Google/Antigravity 生态、Coding Agent/必装插件、跨平台赛道拆解就是你的三大流量密码；X 雷达一刷到同类小爆款立刻套用爆款句式冲。',
    steps: [
      '紧盯 X 检索中命中三大臣服母题（Antigravity/Gemini、Codex/Claude Code/Skill、跨平台涨粉拆解）的海外新帖；',
      '直接复用历史高藏开头句式（「新手第一天必装 N 个…」「别再把…当…了」「榨干…硬核手册」），绝不复刻羞耻；',
      '每次比上次多交 1 个新东西：新功能实测、新安装命令、新省钱门槛或新踩的坑。'
    ],
    idealFor: '所有命中 Google/Antigravity、Codex/Claude Code/Skill、或跨平台 AI 涨粉拆解的 X 爆款。'
  }
];

export const WRITE_IN_PUBLIC_BACKUP = {
  title: '低迷期保底长文三问（Write in Public）',
  note: '短推连续遇冷或没撞上热题时，用 X Articles（ContClickDwellTime 0.385/s + 7 天半衰期）写手头正在折腾的真事保底。三个问题答得上来今晚就能发：',
  questions: [
    '最近 3 天，我手头真正正在折腾/搭建什么？（例：给爆款工作台接上 xai-org/x-algorithm 源码监控）',
    '有没有推友/群友/私信刚好问过我这个问题？（例：X 流量低迷怎么救、怎么用 AI 监控爆款二创）',
    '有没有一个真实结果可以直接截图证明？（例：后台数据曲线、源码权重表、实测账单与对比图）'
  ]
};

export function matchSurrenderThemes(text = '') {
  const s = String(text || '');
  return MY_SURRENDER_THEMES
    .filter(t => t.keywords.test(s))
    .map(t => ({ id: t.id, label: t.label, evidence: t.evidence, sampleOpener: t.openers[0] }));
}

export function getPlaybookById(id) {
  return FIVE_PLAYBOOKS.find(p => p.id === id) || null;
}

export function assignBestPlaybook(item, fit, surrenderHits = []) {
  const rawTitle = (item.articleTitle || item.title || '').replace(/\s+/g, ' ').trim();
  const rawFull = `${rawTitle} ${item.text || ''}`;
  const isSideAngle = /\b(vibe\s*coded|caught myself|effects\s+to|podcast|revealed|serena|funny|bro\s+what|slop|fuck\s+ai)\b|吐槽|彩蛋|洞洞鞋|悲報/i.test(rawFull);
  const isGiveawayOrUpdate = /\b(reset|quota|free.*pass|limits?\s+were|holiday\s+surprise|silently|deleted|turns\s+out|watch\s+openai)\b|重置|额度|辟谣|后续|反转/i.test(rawFull);
  const isRichToolOrWorkflow = item.platform === 'github' || /\b(repos?|skill|open-source|studio|workflow|claude\s*code|codex|motion\s*design|spannercg|cinetic|horizon|agentic\s*mail)\b|开源|工作台|流水线/i.test(rawFull);
  const isHighResultArticle = fit.fmt === 'x_article' || (fit.bmLikeRatio >= 1.5 && (item.bookmarks || 0) >= 1000);
  const hitsGoogleOrAgent = surrenderHits.some(h => h.id === 'google_eco' || h.id === 'coding_agent_skill');

  let chosenId = 'surrender_remix';
  let whyFit = '';
  let remixBlueprint = '';

  if (isSideAngle && (item.views || 0) >= 50000) {
    chosenId = 'side_angle';
    whyFit = '热点工具/人物正面教程已卷烂，原帖靠“反差吐槽/趣闻细节”实现高破圈，最适合打法 1 侧面切入。';
    remixBlueprint = `避开正面夸功能，直接切反差角：先引老外原槽点/名场面（${item.author || '原帖'} ${Math.round((item.views || 0) / 1000)}k 播），再补你「大厂十年写码老猫」扒开实测后的 2 个真香细节 + 1 个硬槽点。`;
  } else if (isHighResultArticle && (fit.bmLikeRatio >= 1.5 || (item.metrics?.reachRatio || 0) >= 20)) {
    chosenId = 'result_first_quote';
    whyFit = `高收藏爆款长文/合集（藏赞比 ${fit.bmLikeRatio}×，破圈 ${item.metrics?.reachRatio ?? '-'}×），极适合打法 2 用 25–45 字结果先行 Quote 借势撬流。`;
    remixBlueprint = `直接 Quote 原帖（不剧透步骤）：第 1 行写原文真实数字结果（如「${Math.round((item.views || 0) / 1000)}k 人围观 / ${item.bookmarks || 0} 人收藏的实测结果」）；第 2 行写「照着下面这套清单/思路，你也可以」+ 配一张结果证明图；想深挖再隔天补中文长文。`;
  } else if (isGiveawayOrUpdate) {
    chosenId = 'second_exposure';
    whyFit = '时效强、带后续进展或反转的热点，适合打法 3 在 48h 黄金窗内补“实测后续/国内可用验证/辟谣反转”，首波若沉在 16:00–22:00 自转一次。';
    remixBlueprint = '不干巴巴搬新闻：首行先报最新进展/国内实测能不能用，补上「别人没写的后续结局或省流配套」，发后 4–12h 若首波遇冷于晚间高峰手动 Repost 一次。';
  } else if (isRichToolOrWorkflow && (fit.fmt === 'video' || item.platform === 'github')) {
    chosenId = 'one_fish_three_eats';
    whyFit = '开源项目/演示型工具同时具备“成品效果 + 复现过程 + 省流账单/踩坑”三层信息，一套素材最适合打法 4 一鱼三吃。';
    remixBlueprint = '拆成 3 条连环发：① 发 20–40s 实机跑通成品效果（命令放一楼）；② 隔 2–4h Quote 首条发「5 步落地过程」；③ 隔 4–6h 或次日 Quote 首条单讲「真实 Token/算力账单与踩过的 2 个坑」。';
  } else if (hitsGoogleOrAgent || surrenderHits.length > 0) {
    chosenId = 'surrender_remix';
    whyFit = `直接命中你的历史高藏「臣服母题」（${surrenderHits.map(h => h.label).join(' + ')}），粉丝心智最稳，直接复用你的冠军句式出击。`;
    remixBlueprint = `零复刻羞耻，套用你的历史高藏开头（如「${surrenderHits[0]?.sampleOpener || MY_WINNING_OPENERS[0]}」），把原帖核心干货本土化并多加 1 个你实测出来的新坑/新命令。`;
  } else {
    chosenId = 'one_fish_three_eats';
    whyFit = '适合用实测成果 + 过程拆解 + 避坑清单多角度上场，提高命中公域大池概率。';
    remixBlueprint = '主帖先晒实测结果图/短视频，一楼放复现链接与命令，起量后 Quote 追发一条「踩坑与对比账单」。';
  }

  const pb = getPlaybookById(chosenId) || FIVE_PLAYBOOKS[4];
  return {
    id: pb.id,
    code: pb.code,
    name: pb.name,
    tagline: pb.tagline,
    algoFit: pb.algoFit,
    whyFit,
    remixBlueprint
  };
}

export function buildPlaybookPromptRules(playbookId) {
  const pb = getPlaybookById(playbookId);
  if (!pb) return '';
  if (pb.id === 'side_angle') {
    return `【强制套用爆款打法：打法 1｜侧面切入】
- 避开正面写“工具多强/基础教程”，专抓反差、吐槽、幕后细节或意外真相；
- 语气带「大厂十年写码老猫」的真性情与反差感，结尾抛开放式吐槽/站队提问拉高互关回复（20.0 权重）；
- 务必致谢/标注原爆款或切片出处（放一楼避免正文裸外链）。`;
  }
  if (pb.id === 'result_first_quote') {
    return `【强制套用爆款打法：打法 2｜结果先行引用（25–45 字极短 Quote）】
- 输出 3 版不同切角的极短 Quote 文案（每版严格控制在 25–50 字以内，不要写长篇大论！）；
- 结构死磕 3 点：① 第一行开口就是原文真实数字结果（优先选涨粉/省时间/省额度等“人人够得着”的结果）；② 第二行直接说「照着下面这套教程/清单，你也可以」；③ 明确建议配哪一张结果证明图；
- 绝不剧透具体做法，逼用户点开原爆款或一楼，吃满 QuoteWeight (7.0) 与 ClickWeight！`;
  }
  if (pb.id === 'second_exposure') {
    return `【强制套用爆款打法：打法 3｜二次曝光 & 后续补刀】
- 针对这个已验证大爆的话题，不要重复第一波搬运口径，必须补上「后续结局 / 官方最新回应 / 国内实测验证与反转」；
- 给出：① 48h 黄金窗内的新版主推文；② 若首波发后 4–12h 流量遇冷，在工作日 16:00–22:00（北京时间）执行自转 Repost 时的检查清单与补刀一楼评论。`;
  }
  if (pb.id === 'one_fish_three_eats') {
    return `【强制套用爆款打法：打法 4｜一鱼三吃（一套素材拆 3 条连环发）】
- 必须一次性输出完整 3 条帖子（分别照顾看热闹、想学过程、怕踩坑算账三类人），并标明错峰节奏（隔 2–4h 规避 AuthorDiversity 同作者衰减）：
  - 【第 1 条·发成品】：15–45s 原生效果视频/震撼结果图 + 极简钩子（命令/源码放一楼）；
  - 【第 2 条·Quote 第 1 条发过程】：5 步拆解是怎么跑通/怎么提示 AI 调教出来的；
  - 【第 3 条·Quote 第 1 条讲透 1 个硬核细节】：真实 Token/算力账单、模型选型对比、或肉身踩过的 2 个硬坑（往往这条最容易爆！）。`;
  }
  return `【强制套用爆款打法：打法 5｜臣服实验（复用 @GeekCatX 冠军母题与句式）】
- 绝不复刻羞耻，直接套用 @GeekCatX 历史 1,000–2,881 藏验证过的爆款句式（「新手第一天必装 N 个…」「别再把…当…了」「榨干…硬核落地手册」「一个人一台电脑拆出 N 步流水线」）；
- 紧密绑定三大臣服母题（Google/Antigravity 生态、Coding Agent/Skill、跨平台爆款赛道拆解）；
- 比原帖多交付至少 1 个新东西（新安装命令 / 防踩坑红线 / 实测省流数据）放在一楼。`;
}
