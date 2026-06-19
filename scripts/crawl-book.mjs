#!/usr/bin/env node
/**
 * 抓取书籍元信息 -> public/data/book.json
 *
 * 用法:
 *   node scripts/crawl-book.mjs
 */
import * as fs from "node:fs";
import {
  BOOK_NAME,
  AUTHOR,
  DATA_DIR,
  BOOK_URL,
} from "./lib/config.mjs";
import { fetchPage } from "./lib/http.mjs";
import { parseBookInfo, parseFreeChapters } from "./lib/parser.mjs";

async function main() {
  console.log(`📘 抓取书籍主页: ${BOOK_URL}`);
  const res = await fetchPage(BOOK_URL, {
    onRetry: (i, n, msg) =>
      console.log(`  [重试 ${i}/${n}] ${msg}`),
  });
  if (!res.ok) {
    throw new Error(`抓取失败: ${res.error}`);
  }

  const info = parseBookInfo(res.html);
  // 用主页面中的免费章节数作为 totalChapters（仅含免费）
  const freeChapters = parseFreeChapters(res.html);

  const book = {
    title: info.title || BOOK_NAME,
    author: info.author || AUTHOR,
    description: info.description,
    totalChapters: freeChapters.length,
    source: "起点中文网 (qidian.com)",
    crawlTime: new Date().toISOString(),
  };

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const outFile = `${DATA_DIR}/book.json`;
  fs.writeFileSync(outFile, JSON.stringify(book, null, 2) + "\n", "utf-8");

  console.log(`✅ 已写入 ${outFile}`);
  console.log(`   标题: ${book.title}`);
  console.log(`   作者: ${book.author}`);
  console.log(`   简介: ${book.description.slice(0, 60)}...`);
  console.log(`   免费章节数: ${book.totalChapters}`);
}

main().catch((err) => {
  console.error("❌ crawl-book 失败:", err.message);
  process.exit(1);
});
