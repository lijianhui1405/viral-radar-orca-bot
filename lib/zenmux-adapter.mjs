export const DEFAULT_ZENMUX_BASE_URL = process.env.ZENMUX_BASE_URL || 'https://zenmux.ai/api/v1';

export const ZENMUX_MODEL_PRESETS = [
  {
    group: '多模态 / AI Coding / Agent',
    color: 'blue',
    mode: 'chat',
    items: [
      { id: 'openai/gpt-6.3-astra', label: 'GPT-6.3 Astra', note: 'AI Coding / 原型开发' },
      { id: 'google/gemini-4-neon', label: 'Gemini 4 Neon', note: '多模态理解 / AI Coding' },
      { id: 'google/gemini-4-argon', label: 'Gemini 4 Argon', note: '复杂推理 / Agent' },
      { id: 'google/gemini-4-carbon', label: 'Gemini 4 Carbon', note: '高性价比多模态' },
      { id: 'anthropic/claude-sonnet-5.6', label: 'Claude Sonnet 5.6', note: '编程 / 长文精修' },
      { id: 'z-ai/glm-5.4', label: 'GLM-5.4', note: 'Vibe Coding / 中文 Agent' },
      { id: 'moonshotai/kimi-k3.1-pro', label: 'Kimi K3.1 Pro', note: '长文本 / Agent 编码' }
    ]
  },
  {
    group: '文本推理 / 内容脚本',
    color: 'purple',
    mode: 'chat',
    items: [
      { id: 'qwen/qwen4-max', label: 'Qwen4 Max', note: '复杂推理 / 爆款脚本' },
      { id: 'tencent/hy4', label: '腾讯 Hy4', note: '中文内容生成 / 助手' },
      { id: 'deepseek/deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', note: '极速低价推理' }
    ]
  },
  {
    group: '图像生成 / 封面与电商素材',
    color: 'green',
    mode: 'image',
    items: [
      { id: 'openai/gpt-image-2.6-sunburst', label: 'GPT Image 2.6 Sunburst', note: '精细生图 / 社媒封面' },
      { id: 'openai/gpt-image-2.6-flare', label: 'GPT Image 2.6 Flare', note: '高速创意视觉' },
      { id: 'minimax/minimax-h3-image', label: 'MiniMax H3 Image', note: '海报与插画生成' },
      { id: 'x-ai/grok-imagine-image-2.0', label: 'Grok Imagine 2.0', note: '高冲击视觉配图' }
    ]
  },
  {
    group: '视频生成 / 短片与宣传片',
    color: 'amber',
    mode: 'raw',
    items: [
      { id: 'minimax/minimax-h3', label: 'MiniMax H3', note: 'AI 短片 / 宣传视频' },
      { id: 'alibaba/wan3.0-video', label: 'Wan 3.0 Video', note: '广告短片 / 产品宣传' },
      { id: 'alibaba/happywan-prime', label: 'HappyWan Prime', note: '创意视频生成' }
    ]
  }
];

export function normalizeBaseUrl(raw) {
  const s = String(raw || DEFAULT_ZENMUX_BASE_URL).trim().replace(/\/+$/, '');
  return s || 'https://zenmux.ai/api/v1';
}

export function maskApiKey(key) {
  const s = String(key || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '••••••••';
  return `${s.slice(0, 6)}••••••${s.slice(-4)}`;
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 90000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {}
    return {
      ok: res.ok,
      httpStatus: res.status,
      latencyMs: Date.now() - started,
      headers: {
        provider: res.headers.get('x-zenmux-provider') || res.headers.get('x-provider') || '',
        requestId: res.headers.get('x-request-id') || ''
      },
      json,
      text
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: 0,
      latencyMs: Date.now() - started,
      headers: {},
      json: null,
      text: '',
      error: err.name === 'AbortError' ? `请求超时 (${Math.round(timeoutMs / 1000)}s)` : (err.message || '网络请求失败')
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchGatewayModels({ baseUrl, apiKey, timeoutMs = 20000 } = {}) {
  const base = normalizeBaseUrl(baseUrl);
  const endpoint = `${base}/models`;
  const headers = { Accept: 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const r = await fetchJsonWithTimeout(endpoint, { method: 'GET', headers }, timeoutMs);
  if (!r.ok) {
    return {
      ok: false,
      httpStatus: r.httpStatus,
      latencyMs: r.latencyMs,
      endpoint,
      error: r.json?.error?.message || r.error || `HTTP ${r.httpStatus}: ${r.text.slice(0, 240)}`
    };
  }
  const rawList = Array.isArray(r.json?.data) ? r.json.data : (Array.isArray(r.json) ? r.json : []);
  const models = rawList
    .map((m) => ({
      id: String(m.id || m.name || '').trim(),
      ownedBy: m.owned_by || m.provider || '',
      displayName: m.display_name || m.name || m.id || ''
    }))
    .filter((m) => m.id);

  return {
    ok: true,
    httpStatus: r.httpStatus,
    latencyMs: r.latencyMs,
    endpoint,
    count: models.length,
    models
  };
}

export async function runGatewayChat({
  baseUrl,
  apiKey,
  model,
  systemPrompt = '',
  prompt = '',
  temperature = 0.7,
  maxTokens = 2048,
  provider = '',
  extraBody = null,
  timeoutMs = 120000
} = {}) {
  const base = normalizeBaseUrl(baseUrl);
  const endpoint = `${base}/chat/completions`;
  if (!apiKey) {
    return { ok: false, httpStatus: 400, latencyMs: 0, endpoint, error: '请先填入聚合 API Key（或配置环境变量 ZENMUX_API_KEY）' };
  }
  if (!model) {
    return { ok: false, httpStatus: 400, latencyMs: 0, endpoint, error: '请先选择或输入模型 ID' };
  }
  if (!prompt) {
    return { ok: false, httpStatus: 400, latencyMs: 0, endpoint, error: '请输入测试 Prompt' };
  }

  const messages = [];
  if (String(systemPrompt).trim()) messages.push({ role: 'system', content: String(systemPrompt).trim() });
  messages.push({ role: 'user', content: String(prompt) });

  const body = {
    model: String(model).trim(),
    messages,
    temperature: Number.isFinite(Number(temperature)) ? Number(temperature) : 0.7,
    max_tokens: Number.isFinite(Number(maxTokens)) && Number(maxTokens) > 0 ? Number(maxTokens) : 1024
  };
  if (String(provider || '').trim()) {
    body.provider = { only: [String(provider).trim()] };
  }
  if (extraBody && typeof extraBody === 'object' && !Array.isArray(extraBody)) {
    Object.assign(body, extraBody);
  }

  const r = await fetchJsonWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(body)
    },
    timeoutMs
  );

  if (!r.ok) {
    return {
      ok: false,
      httpStatus: r.httpStatus,
      latencyMs: r.latencyMs,
      endpoint,
      model: body.model,
      error: r.json?.error?.message || r.error || `HTTP ${r.httpStatus}: ${r.text.slice(0, 400)}`,
      raw: r.json || r.text.slice(0, 1500)
    };
  }

  const choice = r.json?.choices?.[0];
  const msg = choice?.message || {};
  const content = typeof msg.content === 'string'
    ? msg.content
    : Array.isArray(msg.content)
      ? msg.content.map((p) => (typeof p === 'string' ? p : p?.text || JSON.stringify(p))).join('\n')
      : '';
  const reasoning = msg.reasoning_content || msg.reasoning || '';

  return {
    ok: true,
    httpStatus: r.httpStatus,
    latencyMs: r.latencyMs,
    endpoint,
    model: body.model,
    actualModel: r.json?.model || body.model,
    providerUsed: r.json?.provider || r.headers?.provider || provider || '',
    finishReason: choice?.finish_reason || '',
    content,
    reasoning,
    usage: r.json?.usage || null,
    costUsd: r.json?.usage?.cost ? String(r.json.usage.cost) : '',
    raw: r.json
  };
}

export async function runGatewayImage({
  baseUrl,
  apiKey,
  model,
  prompt = '',
  size = '1024x1024',
  provider = '',
  extraBody = null,
  timeoutMs = 120000
} = {}) {
  const base = normalizeBaseUrl(baseUrl);
  const endpoint = `${base}/images/generations`;
  if (!apiKey) {
    return { ok: false, httpStatus: 400, latencyMs: 0, endpoint, error: '请先填入聚合 API Key（或配置环境变量 ZENMUX_API_KEY）' };
  }
  if (!model || !prompt) {
    return { ok: false, httpStatus: 400, latencyMs: 0, endpoint, error: '请填写图像模型 ID 和生图 Prompt' };
  }

  const body = {
    model: String(model).trim(),
    prompt: String(prompt),
    n: 1,
    size: String(size || '1024x1024')
  };
  if (String(provider || '').trim()) {
    body.provider = { only: [String(provider).trim()] };
  }
  if (extraBody && typeof extraBody === 'object' && !Array.isArray(extraBody)) {
    Object.assign(body, extraBody);
  }

  const r = await fetchJsonWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(body)
    },
    timeoutMs
  );

  if (!r.ok) {
    return {
      ok: false,
      httpStatus: r.httpStatus,
      latencyMs: r.latencyMs,
      endpoint,
      model: body.model,
      error: r.json?.error?.message || r.error || `HTTP ${r.httpStatus}: ${r.text.slice(0, 400)}`,
      raw: r.json || r.text.slice(0, 1500)
    };
  }

  const dataArr = Array.isArray(r.json?.data) ? r.json.data : [];
  const images = dataArr.map((d) => ({
    url: d.url || (d.b64_json ? `data:image/png;base64,${d.b64_json}` : ''),
    revisedPrompt: d.revised_prompt || ''
  })).filter((x) => x.url);

  return {
    ok: true,
    httpStatus: r.httpStatus,
    latencyMs: r.latencyMs,
    endpoint,
    model: body.model,
    actualModel: r.json?.model || body.model,
    providerUsed: r.json?.provider || r.headers?.provider || provider || '',
    images,
    usage: r.json?.usage || null,
    raw: r.json
  };
}

export async function runGatewayRaw({
  baseUrl,
  apiKey,
  method = 'POST',
  endpointPath = '/chat/completions',
  payload = {},
  timeoutMs = 120000
} = {}) {
  const base = normalizeBaseUrl(baseUrl);
  const cleanPath = String(endpointPath || '/chat/completions').startsWith('/')
    ? String(endpointPath)
    : `/${endpointPath}`;
  const endpoint = `${base}${cleanPath}`;
  const upper = String(method || 'POST').toUpperCase();
  if (!['GET', 'POST'].includes(upper)) {
    return { ok: false, httpStatus: 400, latencyMs: 0, endpoint, error: '自定义端点测试仅支持 GET / POST' };
  }
  const headers = { Accept: 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const opts = { method: upper, headers };
  if (upper === 'POST') {
    headers['Content-Type'] = 'application/json';
    opts.body = typeof payload === 'string' ? payload : JSON.stringify(payload || {});
  }

  const r = await fetchJsonWithTimeout(endpoint, opts, timeoutMs);
  return {
    ok: r.ok,
    httpStatus: r.httpStatus,
    latencyMs: r.latencyMs,
    endpoint,
    providerUsed: r.json?.provider || r.headers?.provider || '',
    usage: r.json?.usage || null,
    error: r.ok ? '' : (r.json?.error?.message || r.error || `HTTP ${r.httpStatus}: ${r.text.slice(0, 400)}`),
    raw: r.json || r.text.slice(0, 4000)
  };
}
