#!/usr/bin/env node
/**
 * 批量抓取章节正文 -> public/data/NNNNN.json
 *
 * 用法:
 *   node scripts/crawl-chapters.mjs                  # 抓取 catalog.json 中所有章节
 *   node scripts/crawl-chapters.mjs --start=0 --end=5
 *   node scripts/crawl-chapters.mjs --delay=1000      # 自定义间隔(毫秒)
 *   node scripts/crawl-chapters.mjs --force          # 强制重抓(默认已存在则跳过)
 *   node scripts/crawl-chapters.mjs --concurrency=3  # 并发数
 */
import * as fs from "node:fs";
import {
  CHAPTER_URL,
  DATA_DIR,
  DEFAULT_DELAY_MS,
} from "./lib/config.mjs";
import { fetchPage, sleep } from "./lib/http.mjs";
import { parseChapter, isPaywalled } from "./lib/parser.mjs";

function parseArgs() {
  const args = {
    start: 0,
    end: Infinity,
    delay: DEFAULT_DELAY_MS,
    force: false,
    concurrency: 1,
  };
  for (const a of process.argv.slice(2)) {
    const m = a.match(/^--(\w+)(?:=(.+))?$/);
    if (!m) continue;
    const [, k, v] = m;
    if (k === "force") args.force = true;
    else if (k === "start") args.start = parseInt(v);
    else if (k === "end") args.end = parseInt(v);
    else if (k === "delay") args.delay = parseInt(v);
    else if (k === "concurrency") args.concurrency = Math.max(1, parseInt(v));
  }
  return args;
}

/**
 * 抓取一章并写盘。返回 { ok, skipped, paywalled, error }。
 */
async function crawlOne(index, chapter, { force, delay }) {
  const fileName = `${String(index).padStart(5, "0")}.json`;
  const outFile = `${DATA_DIR}/${fileName}`;

  if (!force && fs.existsSync(outFile)) {
    return { ok: true, skipped: true };
  }

  const url = CHAPTER_URL(chapter.id);
  const res = await fetchPage(url, {
    onRetry: (i, n, msg) =>
      console.log(`    [重试 ${i}/${n}] ${chapter.title}  (${msg})`),
  });
  if (!res.ok) {
    return { ok: false, error: res.error };
  }

  const { title, content } = parseChapter(res.html);
  if (isPaywalled(res.html, content)) {
    return { ok: false, paywalled: true, error: "VIP 章节，无法抓取" };
  }
  if (!content) {
    return { ok: false, error: "正文为空" };
  }

  const data = {
    index,
    title: title || chapter.title,
    content,
    prev: index > 0 ? index - 1 : null,
    next: null, // 后面统一回填
  };
  fs.writeFileSync(outFile, JSON.stringify(data, null, 2) + "\n", "utf-8");

  if (delay > 0) await sleep(delay);
  return { ok: true, skipped: false };
}

async function main() {
  const args = parseArgs();
  const catalogPath = `${DATA_DIR}/catalog.json`;
  if (!fs.existsSync(catalogPath)) {
    throw new Error(
      `未找到 ${catalogPath}，请先运行 crawl-catalog.mjs`
    );
  }
  const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf-8"));

  const end = Math.min(args.end, catalog.length);
  const slice = catalog.slice(args.start, end);
  console.log(
    `📖 开始抓取 [${args.start}, ${end}) 共 ${slice.length} 章  ` +
      `delay=${args.delay}ms concurrency=${args.concurrency} force=${args.force}`
  );

  fs.mkdirSync(DATA_DIR, { recursive: true });

  // 简单串行抓取（Qidian 反爬严格，串行更稳）
  let ok = 0,
    skip = 0,
    fail = 0,
    paywalled = 0;
  for (let i = 0; i < slice.length; i++) {
    const idx = args.start + i;
    const ch = slice[i];
    process.stdout.write(
      `  [${String(idx).padStart(5, "0")}] ${ch.title} ... `
    );
    const r = await crawlOne(idx, ch, args);
    if (r.skipped) {
      console.log("⏭  跳过 (已存在)");
      skip++;
    } else if (r.ok) {
      console.log("✅");
      ok++;
    } else if (r.paywalled) {
      console.log(`🔒 ${r.error}`);
      paywalled++;
    } else {
      console.log(`❌ ${r.error}`);
      fail++;
    }
  }

  // 回填 next：基于 catalog 中实际存在 NNNNN.json 的章节
  console.log("🔗 回填 prev/next 链接...");
  for (let i = 0; i < catalog.length; i++) {
    const file = `${DATA_DIR}/${String(i).padStart(5, "0")}.json`;
    if (!fs.existsSync(file)) continue;
    const data = JSON.parse(fs.readFileSync(file, "utf-8"));
    // 下一个存在的章节
    let next = null;
    for (let j = i + 1; j < catalog.length; j++) {
      if (fs.existsSync(`${DATA_DIR}/${String(j).padStart(5, "0")}.json`)) {
        next = j;
        break;
      }
    }
    if (data.next !== next) {
      data.next = next;
      fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n", "utf-8");
    }
  }

  console.log(
    `\n📊 汇总: 成功 ${ok} | 跳过 ${skip} | VIP ${paywalled} | 失败 ${fail}`
  );
}

main().catch((err) => {
  console.error("❌ crawl-chapters 失败:", err.message);
  process.exit(1);
});
