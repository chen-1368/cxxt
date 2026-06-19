#!/usr/bin/env node
/**
 * 赤心巡天 起点中文网爬虫 - 总入口
 *
 * 用法:
 *   node scripts/crawl.mjs                       # 完整流程（推荐）
 *   node scripts/crawl.mjs --demo                # 生成演示数据
 *   node scripts/crawl.mjs --only=book           # 只跑某一步: book | catalog | chapters
 *   node scripts/crawl.mjs --end=5               # 章节只抓前 5 章
 *   node scripts/crawl.mjs --delay=1000          # 自定义章节间隔
 *   node scripts/crawl.mjs --force               # 强制重抓已有章节
 *
 * 拆分脚本（也可独立使用）:
 *   node scripts/crawl-book.mjs
 *   node scripts/crawl-catalog.mjs
 *   node scripts/crawl-chapters.mjs
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { DATA_DIR, BOOK_NAME, AUTHOR } from "./lib/config.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseArgs() {
  const args = {
    demo: false,
    only: null,        // "book" | "catalog" | "chapters" | null(=全部)
    start: 0,
    end: Infinity,
    delay: 800,
    force: false,
  };
  for (const a of process.argv.slice(2)) {
    const m = a.match(/^--(\w+)(?:=(.+))?$/);
    if (!m) continue;
    const [, k, v] = m;
    if (k === "demo") args.demo = true;
    else if (k === "only") args.only = v;
    else if (k === "start") args.start = parseInt(v);
    else if (k === "end") args.end = parseInt(v);
    else if (k === "delay") args.delay = parseInt(v);
    else if (k === "force") args.force = true;
  }
  return args;
}

/**
 * 运行拆分子脚本（保持进程同步，方便调试）。
 */
function runScript(scriptName, extraArgs = []) {
  const scriptPath = path.join(__dirname, scriptName);
  const r = spawnSync(process.execPath, [scriptPath, ...extraArgs], {
    stdio: "inherit",
  });
  if (r.status !== 0) {
    throw new Error(`${scriptName} 退出码 ${r.status}`);
  }
}

/**
 * 生成演示数据 (--demo)。完全离线，方便开发。
 */
function generateDemoData() {
  console.log(`\n🎭 生成演示数据...\n`);
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const sampleChapters = [
    { title: "第一章 青羊镇男", content: "青羊镇位于宋国西南..." },
    { title: "第二章 定远侯", content: "姜白石展开那封信..." },
    { title: "第三章 兽皮书", content: "官道上的行人不多..." },
    { title: "第四章 求仁得仁", content: "门叩了三下,许久才有人应答..." },
    { title: "第五章 苦觉", content: "姜望被安排在侯府东区..." },
  ];
  const fullContent = (i) => `这是演示章节 ${i + 1} 的占位内容。\n\n当你运行 \`node scripts/crawl.mjs\` (不带 --demo) 时，会被真实的起点免费章节替换。\n\n本站仅供学习交流使用，请支持正版阅读。`;

  const catalog = sampleChapters.map((c, i) => ({
    id: `demo_${i}`,
    title: c.title,
    url: `#demo`,
  }));

  fs.writeFileSync(
    path.join(DATA_DIR, "catalog.json"),
    JSON.stringify(catalog, null, 2) + "\n"
  );
  sampleChapters.forEach((c, i) => {
    const data = {
      index: i,
      title: c.title,
      content: c.content || fullContent(i),
      prev: i > 0 ? i - 1 : null,
      next: i < sampleChapters.length - 1 ? i + 1 : null,
    };
    fs.writeFileSync(
      path.join(DATA_DIR, `${String(i).padStart(5, "0")}.json`),
      JSON.stringify(data, null, 2) + "\n"
    );
  });
  fs.writeFileSync(
    path.join(DATA_DIR, "book.json"),
    JSON.stringify(
      {
        title: BOOK_NAME,
        author: AUTHOR,
        description:
          "上古时代,妖族绝迹。近古时代,龙族消失。神道大昌的时代已经如烟,飞剑绝巅的时代终究沉沦……天地至公如无情,我有赤心一颗,以巡天。",
        totalChapters: sampleChapters.length,
        source: "演示数据",
        crawlTime: new Date().toISOString(),
      },
      null,
      2,
    ) + "\n"
  );
  console.log(`✅ 演示数据已生成到 ${DATA_DIR}`);
}

async function main() {
  const args = parseArgs();

  if (args.demo) {
    generateDemoData();
    return;
  }

  console.log("🚀 赤心巡天 起点中文网爬虫\n");
  const steps = [
    { name: "book", script: "crawl-book.mjs" },
    { name: "catalog", script: "crawl-catalog.mjs" },
    { name: "chapters", script: "crawl-chapters.mjs" },
  ];
  const toRun = args.only
    ? steps.filter((s) => s.name === args.only)
    : steps;

  if (toRun.length === 0) {
    console.error(`❌ 未知 --only=${args.only}, 应为 book|catalog|chapters`);
    process.exit(1);
  }

  for (const step of toRun) {
    console.log(`\n──── ${step.name.toUpperCase()} ────`);
    const extra =
      step.name === "chapters"
        ? [
            `--start=${args.start}`,
            `--end=${isFinite(args.end) ? args.end : 999999}`,
            `--delay=${args.delay}`,
            ...(args.force ? ["--force"] : []),
          ]
        : [];
    runScript(step.script, extra);
  }

  console.log(`\n🎉 全部完成! 数据目录: ${DATA_DIR}`);
  console.log(`   启动前端: npm run dev`);
}

main().catch((err) => {
  console.error("❌ 失败:", err.message);
  process.exit(1);
});
