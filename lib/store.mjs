import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_DB = {
  studio: {
    name: '一人爆款工作台 · Viral Radar Studio',
    owner: 'Creator Workspace',
    engine: 'Glasser + FxTwitter + popost',
    port: 4330
  },
  accounts: [
    {
      id: 'acc-x-main',
      name: 'X 主号',
      handle: '',
      profileUrl: '',
      platform: 'X',
      role: '海外一手源头主号',
      followers: '待同步',
      avgViews: '待记录',
      niche: 'AI Agent / 开源实测 / 深度长文',
      cadence: '每周 2–3 篇长文',
      status: '活跃运营',
      note: '可填入 X Handle 后点击 FxTwitter 一键免费同步最新粉丝与推文数'
    },
    {
      id: 'acc-xhs-main',
      name: '小红书主号',
      handle: '',
      profileUrl: '',
      platform: '小红书',
      role: '国内图文/短视频主号',
      followers: '待填写',
      avgViews: '待记录',
      niche: 'AI 工作流落地 / 爆款效率拆解',
      cadence: '每周 3 更',
      status: '活跃运营',
      note: '承接海外爆款与开源工具的本土化测评与图文二创'
    }
  ],
  benchmarks: [],
  pipeline: [],
  ledger: {
    remainingCredits: 0,
    spentCredits: 0,
    items: []
  }
};

export const DEFAULT_RADAR = {
  config: {
    keywords: ['AI Agent', 'Claude Code', 'AI video'],
    platforms: ['x', 'tiktok', 'youtube', 'instagram'],
    optionalPlatforms: ['reddit', 'threads', 'douyin', 'xiaohongshu'],
    watchHandles: {
      x: ['AnthropicAI', 'OpenAI', 'GoogleDeepMind'],
      douyin: []
    },
    schedule: {
      enabled: false,
      mode: 'adaptive',
      intervalHours: 12,
      maxUsdPerRun: '0.05',
      lastRunAt: null,
      nextRunAt: null,
      platformLastRunAt: {}
    },
    platformPolicy: {},
    thresholds: {
      viralScore: 70,
      trendingScore: 45,
      freshHours: 48
    }
  },
  items: [],
  runs: [],
  ledger: {
    totalUsd: '0.00000',
    runCount: 0,
    lastTaskId: null,
    lastTaskUrl: null,
    entries: []
  }
};

export function createStore(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'db.json');
  const radarPath = path.join(dataDir, 'radar.json');

  function ensureFile(filePath, defaults) {
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(defaults, null, 2), 'utf8');
    }
  }

  function atomicWrite(filePath, data) {
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  }

  ensureFile(dbPath, DEFAULT_DB);
  ensureFile(radarPath, DEFAULT_RADAR);

  return {
    dbPath,
    radarPath,
    readDb() {
      ensureFile(dbPath, DEFAULT_DB);
      return JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    },
    writeDb(data) {
      atomicWrite(dbPath, data);
    },
    readRadar() {
      ensureFile(radarPath, DEFAULT_RADAR);
      return JSON.parse(fs.readFileSync(radarPath, 'utf8'));
    },
    writeRadar(data) {
      atomicWrite(radarPath, data);
    }
  };
}
