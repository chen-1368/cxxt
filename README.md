# 赤心巡天 · 在线阅读站

一个轻量级的单页应用 (SPA)，用于在线阅读情何以甚的仙侠小说《赤心巡天》。数据来源于 [起点中文网](https://www.qidian.com/book/1016530091/)，通过内置爬虫从公开页面自动抓取并落盘到前端静态资源。

> 本站仅用于个人学习与作品演示，请勿用于商业用途；阅读小说请支持作者，访问 [起点中文网](https://www.qidian.com/) 订阅正版。

## 功能

- 首页展示书名、作者、简介与全部章节目录
- 章节页阅读正文，支持上一章/下一章/目录导航
- 键盘 `←` / `→` 切章；支持字号调节
- 全部数据为静态 JSON，可托管到任意静态站点（GitHub Pages / Vercel / Netlify / Nginx）
- 配套爬虫脚本，可一键刷新真实数据

## 项目结构

```
cxxt/
├── public/data/                # 站点运行所需的全部数据 (静态资源)
│   ├── book.json               #   书名、作者、简介、章数、抓取时间
│   ├── catalog.json            #   章节列表 [{ id, title, url }, ...]
│   └── 00000.json ~ NNNNN.json #   章节正文 { index, title, content, prev, next }
├── scripts/                    # 爬虫脚本 (Node.js)
│   ├── lib/
│   │   ├── config.mjs          #   书籍 / 路径 / UA / 间隔 等配置
│   │   ├── http.mjs            #   基于 Firecrawl CLI 的抓取封装
│   │   └── parser.mjs          #   Markdown -> 结构化数据 (书/目录/章节)
│   ├── crawl-book.mjs          #   抓取 book.json
│   ├── crawl-catalog.mjs       #   抓取 catalog.json
│   ├── crawl-chapters.mjs      #   批量抓取 NNNNN.json
│   └── crawl.mjs               #   总入口 (支持 --only / --demo)
├── src/                        # React 前端源码
│   ├── pages/Home.jsx          #   首页：书信息 + 目录
│   ├── pages/Chapter.jsx       #   章节页：正文 + 前后导航
│   └── App.css                 #   样式
└── package.json
```

## 数据格式

所有数据通过 `fetch('/data/...')` 加载，没有后端依赖。

**`book.json`**

```json
{
  "title": "赤心巡天",
  "author": "情何以甚",
  "description": "天地至公如无情，我有赤心一颗、以巡天！",
  "totalChapters": 120,
  "source": "起点中文网 (qidian.com)",
  "crawlTime": "2026-06-19T04:47:12.389Z"
}
```

**`catalog.json`** — 数组，元素结构：

```json
{ "id": "497000549", "title": "第一章 他惊人的毅力并无观众", "url": "https://www.qidian.com/chapter/1016530091/497000549/" }
```

**`00000.json` ~ `NNNNN.json`** — 每章独立文件：

```json
{
  "index": 0,
  "title": "第一章 他惊人的毅力并无观众",
  "content": "小口喝酒……",
  "prev": null,
  "next": 1
}
```

`prev` / `next` 指向相邻章节的下标 (0-based)；边界为 `null`。

## 快速开始

```bash
# 1. 安装依赖
npm install

# 2. 启动开发服务器 (默认 http://localhost:5173)
npm run dev

# 3. 生产构建
npm run build && npm run preview
```

打开浏览器即可阅读。首次启动时，`public/data/` 内已包含通过爬虫抓取的真实数据（120 个免费章节）。

## 爬虫使用

爬虫用于刷新 `public/data/` 内的真实数据。仅支持**免费章节**（VIP 章节受付费墙保护）。

### 前置依赖

爬虫依赖 [Firecrawl CLI](https://firecrawl.dev/) 绕过起点中文网的 JS 反爬保护：

```bash
npm i -g firecrawl
# 或参见 https://docs.firecrawl.dev/cli 自行安装
```

验证安装：

```bash
firecrawl --version
```

### 常用命令

```bash
# 推荐：完整流程 (book -> catalog -> chapters)
npm run crawl

# 拆分子脚本（可单独运行）
npm run crawl:book                  # 只刷新 book.json
npm run crawl:catalog               # 只刷新 catalog.json
npm run crawl:chapters              # 只刷新章节正文

# 章节控制参数
npm run crawl:chapters -- --start=0 --end=10   # 只抓前 10 章
npm run crawl:chapters -- --delay=1500         # 每次请求间隔 1.5 秒
npm run crawl:chapters -- --force              # 强制重抓已有文件 (默认跳过)

# 只跑其中一步
npm run crawl -- --only=catalog

# 离线生成演示数据 (5 章占位内容)
npm run crawl:demo
```

直接 `node` 调用也行，参数一致：

```bash
node scripts/crawl.mjs --only=chapters --start=20 --end=40
```

### 反爬机制说明

起点中文网对未带 Cookie 的直接 `fetch` 会返回 202 状态码 + 一个内含 `probe.js` 的空壳 HTML，无法解析正文。本项目通过 **Firecrawl CLI** 在 Chrome-CDP 模式下渲染页面，绕过该限制。

> ⚠️ 仅在本地小规模抓取时使用，请勿高频/批量调用起点接口，避免给对方造成压力。`scripts/lib/config.mjs` 内置了请求间隔 (`DEFAULT_DELAY_MS = 800`) 与重试次数 (`DEFAULT_RETRIES = 3`)，请勿随意调小。

### 切换到其他书籍

修改 [`scripts/lib/config.mjs`](./scripts/lib/config.mjs)：

```js
export const BOOK_ID   = "1016530091"; // 起点书籍 ID
export const BOOK_NAME = "赤心巡天";
export const AUTHOR    = "情何以甚";
```

再依次运行 `npm run crawl:book` / `:catalog` / `:chapters` 即可。

## 开发说明

- 前端使用 **React 19 + Vite**，无后端
- 路由：`/` 首页，`/chapter/:index` 章节页
- 主题、字体、间距等通过 `src/App.css` 内的 CSS 变量集中管理
- 页面所有数据均为本地静态 JSON，可直接 `npm run build` 后部署到任意静态托管

## License

仅供学习使用，请勿用于商业目的。
