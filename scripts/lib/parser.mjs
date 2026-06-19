/**
 * 起点中文网 页面解析器 (基于 firecrawl 返回的 markdown)
 */
import { BOOK_ID, BOOK_NAME, AUTHOR } from "./config.mjs";

// =================================================================
// 1. 书籍主页 -> { title, author, description }
// =================================================================
export function parseBookInfo(md) {
  // 书名：第一个 H1 # 赤心巡天
  const titleMatch = md.match(/^#\s*(赤心巡天[^\n]*)/m);
  const title = titleMatch ? titleMatch[1].trim() : BOOK_NAME;

  // 作者：形如 "作者:情何以甚..." 或 "作者: 情何以甚"
  const authorMatch = md.match(/作者[:：]\s*([^\s\n更新]+)/);
  const author = authorMatch ? authorMatch[1].trim() : AUTHOR;

  // 简介：## 作品简介 之后到下一个 ## 之前 (H4+ 不算大段)
  const descMatch = md.match(
    /##\s*作品简介\s*\n+([\s\S]*?)(?=\n##\s|\n###\s|\Z)/,
  );
  // console.log(descMatch);
  let description = descMatch ? descMatch[1].trim() : "";
  // 在第一个"####"标题(通常是"月票推荐票")、作者感言、打赏等噪音处截断
  const noiseMarkers = [
    "#### 月票推荐票",
    "#### 月票",
    "#### 打赏",
    "#### 推荐票",
    "#### 作品荣誉",
    "#### 公告",
    "#### 读者群",
    "#### 书友群",
    "#### 充值",
    "#### 上架感言",
    "#### 完本感言",
  ];
  for (const m of noiseMarkers) {
    const idx = description.indexOf(m);
    if (idx > 0) description = description.slice(0, idx);
  }
  // 清理：去掉 (括号注)、[链接](url)、#### 等噪音
  description = description
    .replace(/^\(.*?\)\s*/m, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "")
    .replace(/^#{1,6}\s.*$/gm, "")
    .replace(/\s+/g, " ")
    .replace(/&nbsp;/g, " ")
    .trim();
  // 保留段落感
  description = description.replace(/\s*…\s*/g, "……");

  return { title, author, description };
}

// =================================================================
// 2. 书籍主页 -> 免费章节列表 [{id, title, url}]
// =================================================================
export function parseFreeChapters(md) {
  const chapters = [];
  const seen = new Set();

  // 切分所有 ##/### 段：用 split 切出标题，然后取每段 body
  const headingRe = /^(#{2,3})\s+([^\n]+)$/gm;
  const headings = [];
  let hm;
  while ((hm = headingRe.exec(md)) !== null) {
    headings.push({ level: hm[1], title: hm[2].trim(), index: hm.index });
  }

  for (let i = 0; i < headings.length; i++) {
    const h = headings[i];
    const volTitle = h.title;
    // body = 当前标题末尾到下一个标题开始
    const start =
      md.indexOf("\n", h.index + h.level.length + 1) + 1; // 跳到标题下一行
    const end = i + 1 < headings.length ? headings[i + 1].index : md.length;
    const volBody = md.slice(start, end);

    // 跳过 VIP 卷
    if (volTitle.includes("VIP")) continue;
    // 跳过明显不是卷的标题（书名、作者、简介、书单等）
    if (
      /^(赤心巡天|情何以甚|作者|作品简介|分类频道|全部分类|作品荣誉|上架感言|完本感言)/.test(
        volTitle,
      )
    )
      continue;
    // 卷标题必须包含"章" (例: "明月在天·共119章 免费")
    if (!/章/.test(volTitle)) continue;

    // 章节链接：形如 [标题](https://www.qidian.com/chapter/{bookId}/{id}/[ "..."])
    // 允许链接后带可选的 markdown title 属性
    const chRegex = new RegExp(
      `\\[([^\\]]+)\\]\\(https?://(?:www\\.)?qidian\\.com/chapter/${BOOK_ID}/(\\d+)/?(?:\\s+"[^"]*")?\\)`,
      "g",
    );
    let m;
    while ((m = chRegex.exec(volBody)) !== null) {
      let title = m[1].trim();
      // 去除书名前缀 (firecrawl 有时会加)
      title = title.replace(/^赤心巡天\s*/, "").trim();
      const id = m[2];
      if (seen.has(id)) continue;
      seen.add(id);
      chapters.push({
        id,
        title: title || `chapter_${id}`,
        url: `https://www.qidian.com/chapter/${BOOK_ID}/${id}/`,
      });
    }
  }

  // 按章节 ID 升序
  chapters.sort((a, b) => Number(a.id) - Number(b.id));
  return chapters;
}

// =================================================================
// 3. 章节页 -> { title, content }
// =================================================================
export function parseChapter(md) {
  // 标题：第一个形如 "# 第N章 xxx" 或 "# 序章 xxx"
  const titleMatch = md.match(
    /^#\s+(第[一二三四五六七八九十百千零〇\d]+章[^\n]*|序章[^\n]*|序\s*[^\n]*|番外[^\n]*|作品相关[^\n]*|感言[^\n]*)/m,
  );
  let title = titleMatch ? titleMatch[1].trim() : "";

  // 兜底：取第二个 # 标题（第一个通常是 "赤心巡天"）
  if (!title) {
    const allH1 = [...md.matchAll(/^#\s+([^\n]+)/gm)];
    if (allH1.length >= 2) {
      title = allH1[1][1].trim();
    } else if (allH1.length === 1) {
      title = allH1[0][1].trim();
    }
  }
  title = title.replace(/^赤心巡天\s*/, "").trim();
  // 去除 firecrawl 偶发的尾随 ID 数字 (如 "第一章 xxx999")
  title = title.replace(/\d{2,4}$/, "").trim();

  // 正文：找到章节标题行之后，到下一个 # 或 ## 之前
  let content = "";
  if (titleMatch) {
    const idx = md.indexOf(titleMatch[0]);
    // 跳过标题行 + 元数据行 ([赤心巡天] xxx 字 yyyy)
    let after = md.slice(idx + titleMatch[0].length);
    const lines = after.split("\n");
    let i = 0;
    while (i < lines.length && lines[i].trim() === "") i++;
    // 跳过元数据
    if (
      i < lines.length &&
      /字/.test(lines[i]) &&
      /(\d{4}[-\/年]\d{1,2})/.test(lines[i])
    ) {
      i++;
    }
    // console.log(lines);
    // 收集正文直到下一个 # 标题或链接密集段
    const bodyLines = [];
    for (; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line === "") {
        bodyLines.push("");
        continue;
      }
      if (/^#{1,6}\s/.test(line)) break;
      // 任何包含作者说 / 上一章 / 目录 / 打赏 等的行都视为噪音结束
      if (
        /(作家说|作家的话|上一章|下一章|本章已读完|^目录$|打 赏|打赏|扫码下载|更新安排|上起点中文网支持|读者群|书友群|我的书架|客户端|意见反馈|新设备和新账号|目录已完结|批量订阅|^(上一章|下一章|目录)$|本章完)/.test(
          line,
        )
      )
        break;
      // 跳过纯 markdown 链接 (单链接行)
      if (/^\[[^\]]+\]\([^)]+\)$/.test(line)) continue;
      // 跳过导航/版权/打赏/作者说/推荐等 (行首)
      if (
        /^(举报|反馈|首页|手机阅读|本作品|讨论热烈|@[^\s]|加入书架|订阅|投推荐票|月票|设置|帮助|返回|关于|合作|联系|©|版权|起点读书|起点中文网)/.test(
          line,
        )
      )
        continue;
      // 跳过纯图片/链接
      if (/^!\[.*\]\(.*\)$/.test(line)) continue;
      // 跳过纯段评数 (单数字或 "42" 一行)
      if (/^\d{1,4}$/.test(line)) continue;
      bodyLines.push(line);
    }
    content = bodyLines.join("\n");
  }

  // 兜底：取整页去掉导航
  if (!content || content.length < 50) {
    const fallback = md
      .split("\n")
      .filter(
        (l) =>
          l.trim() &&
          !/^(举报|反馈|本作品|讨论热烈|@[^\s]|上一章|下一章)/.test(l.trim()) &&
          !/^!\[.*\]\(.*\)$/.test(l.trim()) &&
          !/^\d{1,4}$/.test(l.trim()),
      )
      .join("\n");
    content = fallback;
  }

  return { title, content: cleanText(content) };
}

// =================================================================
// 4. 判断是否被付费墙拦截
// =================================================================
export function isPaywalled(md, content) {
  if (!content || content.length < 80) return true;
  const markers = [
    "订阅本卷",
    "立即订阅",
    "试读已结束",
    "购买本章",
    "自动订阅",
    "本章为VIP章节",
    "请登录后查看",
  ];
  return markers.some((m) => md.includes(m));
}

// =================================================================
// 工具
// =================================================================
function cleanText(text) {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/&nbsp;/g, " ")
    .replace(/\(本章完\)|（本章完）/g, "")
    // 去掉段评数（句末/段末附加的数字，如 "开脉丹！245"、"力量束缚...13"）
    .replace(/([\u4e00-\u9fff！？。…‘”]+)\d{1,4}(?=\n|$)/g, "$1")
    .replace(/([\u4e00-\u9fff！？。…‘”]+)\d{1,4}$/gm, "$1")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
