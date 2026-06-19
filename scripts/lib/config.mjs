/**
 * 全局配置：起点中文网 (qidian.com) 爬取参数
 */
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ===== 目标书籍 =====
export const BOOK_ID = "1016530091";
export const BOOK_NAME = "赤心巡天";
export const AUTHOR = "情何以甚";

export const BOOK_URL = `https://www.qidian.com/book/${BOOK_ID}/`;
export const CHAPTER_URL = (chapterId) =>
  `https://www.qidian.com/chapter/${BOOK_ID}/${chapterId}/`;

// ===== 数据输出目录 =====
export const DATA_DIR = path.resolve(__dirname, "..", "..", "public", "data");

// ===== 网络请求头（需要伪装浏览器，否则 403） =====
export const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
  "Accept-Encoding": "identity",
  Connection: "keep-alive",
  Referer: "https://www.qidian.com/",
};

// ===== 默认抓取行为 =====
export const DEFAULT_DELAY_MS = 800;     // 单章请求间隔
export const DEFAULT_RETRIES = 3;        // 失败重试次数
export const DEFAULT_TIMEOUT_MS = 20000; // 单次请求超时
