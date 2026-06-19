/**
 * HTTP 工具：使用 firecrawl CLI 作为抓取引擎
 *
 * 为什么不直接 fetch？
 *   起点中文网部署了 probe.js JS 反爬挑战（HTTP 202 返回空壳 HTML），
 *   需要真实浏览器执行 JS 才能拿到内容。firecrawl 已通过 chrome-cdp
 *   解决了这个问题。
 *
 * 工作流程：
 *   firecrawl scrape <url> --only-main-content -o <tmpfile> -> 读 tmpfile -> 删除
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { spawnSync } from "node:child_process";
import {
  DEFAULT_RETRIES,
  DEFAULT_TIMEOUT_MS,
} from "./config.mjs";

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 检测 firecrawl CLI 是否可用，并返回其可执行路径。
 * Windows 上 spawnSync 不能直接找 firecrawl，需要明确 .cmd 后缀。
 */
let _firecrawlPath = null;
export function checkFirecrawl() {
  if (_firecrawlPath !== null) return _firecrawlPath;
  // 1) 直接尝试 (依赖 PATH)
  let r = spawnSync("firecrawl", ["--version"], { stdio: "pipe", shell: true });
  if (r.status === 0) {
    _firecrawlPath = process.platform === "win32" ? "firecrawl.cmd" : "firecrawl";
    return _firecrawlPath;
  }
  // 2) 在常见 npm 路径中找
  const fs = _nodeFs();
  for (const dir of (process.env.PATH || "").split(";")) {
    if (!dir) continue;
    for (const name of ["firecrawl.cmd", "firecrawl"]) {
      try {
        if (fs.existsSync(`${dir}\\${name}`) || fs.existsSync(`${dir}/${name}`)) {
          _firecrawlPath = `${dir}\\${name}`;
          return _firecrawlPath;
        }
      } catch {}
    }
  }
  // 3) 兜底：Node 全局路径
  const fallback =
    process.platform === "win32"
      ? `${process.env.APPDATA || ""}\\npm\\firecrawl.cmd`
      : "/usr/local/bin/firecrawl";
  try {
    if (fs.existsSync(fallback)) {
      _firecrawlPath = fallback;
      return _firecrawlPath;
    }
  } catch {}
  console.error("⚠️  未检测到 firecrawl CLI，请先安装: npm i -g firecrawl-mcp-cli");
  _firecrawlPath = false;
  return false;
}

// 懒加载 fs
function _nodeFs() {
  return require("node:fs");
}

/**
 * 抓取 URL，调用 firecrawl scrape，返回 { ok, html, status }。
 *
 * @param {string} url
 * @param {object} opts
 * @param {number} opts.retries
 * @param {number} opts.timeout  // firecrawl 任务超时（毫秒）
 * @param {boolean} opts.onlyMainContent  // 是否只取正文（去掉导航/页脚等）
 * @param {function} opts.onRetry
 */
export async function fetchPage(
  url,
  {
    retries = DEFAULT_RETRIES,
    timeout = 90_000,
    onlyMainContent = true,
    onRetry,
  } = {},
) {
  if (!checkFirecrawl()) {
    return { ok: false, error: "firecrawl CLI not found" };
  }

  const tmpFile = path.join(
    os.tmpdir(),
    `qd-${Date.now()}-${Math.random().toString(36).slice(2)}.md`,
  );

  // 找到 firecrawl 完整路径（兼容 Windows PATH 限制）
  const fcPath = checkFirecrawl();
  if (!fcPath) return { ok: false, error: "firecrawl CLI not found" };

  for (let i = 0; i < retries; i++) {
    try {
      const args = ["scrape", url, "-o", tmpFile];
      if (onlyMainContent) args.push("--only-main-content");

      const r = spawnSync(fcPath, args, {
        stdio: "pipe",
        timeout,
        encoding: "utf-8",
        shell: process.platform === "win32", // Windows 下需要 shell 解析
      });

      if (r.error) throw r.error;
      if (r.status !== 0) {
        const errOut = (r.stderr || "") + (r.stdout || "");
        const idMatch = errOut.match(/Scrape ID:\s*([\w-]+)/);
        throw new Error(
          `firecrawl exit ${r.status}: ${errOut.slice(0, 200)}` +
            (idMatch ? ` (id=${idMatch[1]})` : ""),
        );
      }
      if (!fs.existsSync(tmpFile)) {
        throw new Error("firecrawl 未生成输出文件");
      }

      const html = fs.readFileSync(tmpFile, "utf-8");
      return { ok: true, html, status: 200 };
    } catch (err) {
      if (onRetry) onRetry(i + 1, retries, err.message);
      if (i < retries - 1) {
        await sleep(2000 * (i + 1));
      } else {
        return { ok: false, error: err.message };
      }
    } finally {
      try { fs.unlinkSync(tmpFile); } catch {}
    }
  }
  return { ok: false, error: "exhausted retries" };
}
