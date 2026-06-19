#!/usr/bin/env node
/**
 * 抓取免费章节目录 -> public/data/catalog.json
 *
 * 用法:
 *   node scripts/crawl-catalog.mjs
 *   node scripts/crawl-catalog.mjs --pretty
 */
import * as fs from "node:fs";
import {
  BOOK_URL,
  DATA_DIR,
} from "./lib/config.mjs";
import { fetchPage } from "./lib/http.mjs";
import { parseFreeChapters } from "./lib/parser.mjs";

function parseArgs() {
  const args = { pretty: false };
  for (const a of process.argv.slice(2)) {
    if (a === "--pretty") args.pretty = true;
  }
  return args;
}

async function main() {
  const { pretty } = parseArgs();

  console.log(`📚 抓取章节目录: ${BOOK_URL}`);
  const res = await fetchPage(BOOK_URL, {
    onRetry: (i, n, msg) =>
      console.log(`  [重试 ${i}/${n}] ${msg}`),
  });
  if (!res.ok) {
    throw new Error(`抓取失败: ${res.error}`);
  }

  const chapters = parseFreeChapters(res.html);
  if (chapters.length === 0) {
    throw new Error("未解析到任何免费章节，请检查页面结构或反爬");
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const outFile = `${DATA_DIR}/catalog.json`;
  const text = (pretty ? 2 : 0) ? JSON.stringify(chapters, null, 2) : JSON.stringify(chapters);
  fs.writeFileSync(outFile, text + "\n", "utf-8");

  console.log(`✅ 已写入 ${outFile}`);
  console.log(`   共 ${chapters.length} 章免费内容`);
  if (chapters[0]) {
    console.log(`   首章: ${chapters[0].title}  (id=${chapters[0].id})`);
  }
  if (chapters.at(-1)) {
    console.log(`   末章: ${chapters.at(-1).title}  (id=${chapters.at(-1).id})`);
  }
}

main().catch((err) => {
  console.error("❌ crawl-catalog 失败:", err.message);
  process.exit(1);
});
