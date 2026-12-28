import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export function createPopostAdapter({ profile = process.env.POPOST_PROFILE || 'antigravity', cwd, importsDir }) {
  fs.mkdirSync(importsDir, { recursive: true });
  const studioProcesses = new Map();

  function runPopost(args, timeoutMs = 180000) {
    return new Promise((resolve) => {
      const env = { ...process.env, NODE_USE_ENV_PROXY: '1' };
      execFile('popost', ['--profile', profile, ...args], { cwd, env, timeout: timeoutMs, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
        const text = (stdout || '').trim();
        let parsed = null;
        const idx = text.indexOf('{');
        if (idx !== -1) {
          try { parsed = JSON.parse(text.slice(idx)); } catch {}
        }
        resolve({
          ok: !err && (!parsed || parsed.ok !== false),
          code: err?.code ?? 0,
          parsed,
          stdout: text,
          stderr: (stderr || '').trim()
        });
      });
    });
  }

  return {
    studioProcesses,
    async getAccount() {
      return runPopost(['account'], 15000);
    },
    async listPlatforms() {
      return runPopost(['link', 'platforms'], 15000);
    },
    async doctor() {
      return runPopost(['video', 'doctor'], 20000);
    },
    async quoteLink() {
      return runPopost(['link', 'quote'], 15000);
    },
    async parseLink(targetUrl, maxCredits = 30) {
      const slug = `bm-${Date.now()}`;
      const outDir = path.join(importsDir, slug);
      const r = await runPopost(['link', 'parse', targetUrl, '--confirm', '--max-credits', String(maxCredits), '--out', outDir], 240000);
      return { ...r, slug, outDir };
    },
    async describeVideo(localVideoPath, localDir, title) {
      const refDir = path.join(localDir, 'ref');
      const projDir = path.join(localDir, 'project');
      await runPopost(['usage', '--dir', projDir, '--title', `拆解：${String(title || '').slice(0, 20)}`], 20000);
      const q = await runPopost(['video', 'describe', localVideoPath, '--out', refDir, '--project', projDir], 60000);
      const maxCreds = Math.max(15, (q.parsed?.confirm?.credits || 15) + 5);
      const r = await runPopost(['video', 'describe', localVideoPath, '--out', refDir, '--project', projDir, '--confirm', '--max-credits', String(maxCreds)], 300000);
      return { ...r, refDir, projDir };
    },
    async launchStudio(projectDir) {
      if (!projectDir || !fs.existsSync(path.join(projectDir, 'video.json'))) {
        throw new Error('找不到有效的 Popost 视频工程目录');
      }
      if (studioProcesses.has(projectDir)) {
        return { url: studioProcesses.get(projectDir).url, reused: true };
      }
      const refVideo = path.join(path.dirname(projectDir), 'reference.mp4');
      const args = ['--profile', profile, 'video', 'preview', projectDir, '--edit'];
      if (fs.existsSync(refVideo)) args.push('--reference', refVideo);
      const child = spawn('popost', args, {
        cwd: path.dirname(projectDir),
        env: { ...process.env, NODE_USE_ENV_PROXY: '1' }
      });
      const url = await new Promise((resolve, reject) => {
        let buf = '';
        const timer = setTimeout(() => reject(new Error('Studio 启动超时')), 15000);
        child.stdout.on('data', chunk => {
          buf += chunk.toString();
          const m = buf.match(/"url"\s*:\s*"(http:\/\/[^"]+)"/);
          if (m) {
            clearTimeout(timer);
            resolve(m[1]);
          }
        });
        child.on('exit', code => {
          studioProcesses.delete(projectDir);
          clearTimeout(timer);
          reject(new Error(`Studio 进程退出 (${code})`));
        });
      });
      studioProcesses.set(projectDir, { url, pid: child.pid });
      return { url, reused: false };
    }
  };
}
