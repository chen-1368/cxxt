/**
 * 赤心巡天 小说爬取脚本
 * 
 * 用法:
 *   node scripts/crawl.mjs                     # 使用默认源爬取全部章节
 *   node scripts/crawl.mjs --source=biqu33     # 使用笔趣阁源
 *   node scripts/crawl.mjs --end=50            # 只爬前50章
 *   node scripts/crawl.mjs --start=50 --end=100 # 爬第50~99章
 *   node scripts/crawl.mjs --demo              # 生成演示数据 (用于预览网站)
 * 
 * 参数:
 *   --start=0         起始章节索引 (从0开始)
 *   --end=N           结束章节索引 (不含)
 *   --delay=500       请求间隔毫秒数
 *   --source=69shuba  数据源: 69shuba | biqu33
 *   --demo            生成演示数据模式
 */

import * as cheerio from "cheerio";
import * as fs from "node:fs";
import * as path from "node:path";

// ===== 配置 =====
const DATA_DIR = path.resolve("public/data");

// ===== 数据源定义 =====
const SOURCES = {
  "69shuba": {
    name: "69书吧",
    bookId: "51265",
    catalogUrl: "https://www.69shuba.com/book/51265.htm",
    parseCatalog(html) {
      const $ = cheerio.load(html);
      const chapters = [];
      const selectors = [
        ".catalog a", "#catalog a", ".mulu a", ".listmain a",
        ".panel-chapterlist a", "dd a[href*='/txt/']", "li a[href*='/txt/']",
      ];
      let links = $([]);
      for (const sel of selectors) {
        links = $(sel);
        if (links.length > 0) break;
      }
      links.each((_, el) => {
        const $el = $(el);
        const href = $el.attr("href") || "";
        const title = $el.text().trim();
        const match = href.match(/\/txt\/\d+\/(\d+)/);
        if (match && title) {
          chapters.push({
            id: match[1],
            title,
            url: href.startsWith("http") ? href : `https://www.69shuba.com${href}`,
          });
        }
      });
      return chapters;
    },
    parseChapter(html) {
      const $ = cheerio.load(html);
      const selectors = [
        ".txtnav", ".content", "#content", ".readcontent",
        ".booktxt", "#booktxt", ".chapter-content",
      ];
      let content = "";
      for (const sel of selectors) {
        const el = $(sel);
        if (el.length > 0) {
          el.find("script, .ad, .ads, ins, iframe").remove();
          content = cleanHtml(el.html() || "");
          if (content.length > 100) break;
        }
      }
      const title = $("h1").first().text().trim() ||
        $("title").first().text().trim().split("-")[0].trim();
      return { title, content };
    },
  },

  "biqu33": {
    name: "笔趣阁",
    bookId: "22f074b4",
    catalogUrl: "https://www.biqu33.cc/book/22f074b4/",
    parseCatalog(html) {
      const $ = cheerio.load(html);
      const chapters = [];
      const seen = new Set();
      $("a").each((_, el) => {
        const $el = $(el);
        const href = $el.attr("href") || "";
        const title = $el.text().trim();
        const match = href.match(/\/book\/22f074b4\/(\d+)\/?/);
        if (match && title && !seen.has(match[1])) {
          seen.add(match[1]);
          chapters.push({
            id: match[1],
            title,
            url: href.startsWith("http") ? href : `https://www.biqu33.cc${href}`,
          });
        }
      });
      // biqu33 首页只显示最新章节, 需要尝试获取完整目录
      // 通常会有一个 /all/ 或类似的全部章节页面
      return chapters;
    },
    parseChapter(html) {
      const $ = cheerio.load(html);
      const selectors = [
        "#mainboxs", ".content", "#content", ".chapter-content",
        ".readcontent", ".booktxt", "article", ".txt",
      ];
      let content = "";
      for (const sel of selectors) {
        const el = $(sel);
        if (el.length > 0) {
          el.find("script, .ad, .ads, ins, iframe, #header, #footer, .widget-list, style, nav").remove();
          content = cleanHtml(el.html() || "");
          if (content.length > 100) break;
        }
      }
      const h1 = $("h1").first().text().trim();
      const title = h1.replace(/^赤心巡天\s*/, "").trim() ||
        $("title").first().text().trim().split("-")[0].trim();
      return { title, content };
    },
  },
};

// ===== 工具函数 =====
function cleanHtml(html) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?p[^>]*>/gi, "\n")
    .replace(/<\/?div[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#\d+;/g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join("\n");
}

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
  "Accept-Encoding": "identity",
  Connection: "keep-alive",
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchPage(url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      const res = await fetch(url, {
        headers: HEADERS,
        signal: controller.signal,
        redirect: "follow",
      });
      clearTimeout(timeout);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buffer = await res.arrayBuffer();
      return decodeBuffer(buffer);
    } catch (err) {
      if (err.name === "AbortError") {
        console.error(`  [超时] ${url}`);
      } else {
        console.error(`  [重试 ${i + 1}/${retries}] ${url} - ${err.message}`);
      }
      if (i < retries - 1) await sleep(2000 * (i + 1));
      else throw err;
    }
  }
}

function decodeBuffer(buffer) {
  const buf = Buffer.from(buffer);
  const utf8 = buf.toString("utf-8");
  const replacementCount = (utf8.match(/\uFFFD/g) || []).length;
  if (replacementCount < 10) return utf8;
  try {
    return new TextDecoder("gbk").decode(buf);
  } catch {
    return utf8;
  }
}

// ===== 参数解析 =====
function parseArgs() {
  const args = {};
  for (const arg of process.argv.slice(2)) {
    const match = arg.match(/^--(\w+)(?:=(.+))?$/);
    if (match) args[match[1]] = match[2] ?? "true";
  }
  return {
    start: parseInt(args.start ?? "0"),
    end: args.end ? parseInt(args.end) : Infinity,
    delay: parseInt(args.delay ?? "500"),
    source: args.source ?? "69shuba",
    demo: args.demo === "true",
  };
}

// ===== 演示数据生成 =====
function generateDemoData() {
  console.log(`\n🎭 生成演示数据...\n`);
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const sampleChapters = [
    {
      title: "第一章 青羊镇男",
      content: `青羊镇位于宋国西南,群山环抱之中,镇子不大,却也有数百户人家。镇东头的姜家小院里,一个少年正蹲在院中,借着微弱的晨光,翻看着手中一本泛黄的兽皮书。

少年名叫姜望,今年不过十五六岁,身材瘦削,面容清秀,一双眼睛却格外明亮,像是山间清泉一般透彻。

他自幼便在这青羊镇长大,父亲姜白石是镇上的私塾先生,母亲早亡,由父亲一手带大。姜白石虽只是个小小镇上的教书先生,但学问却是不凡,尤其对古籍颇有研究。

"望儿,今日怎的起得这般早？"一个中年文士从屋内走出,正是姜白石。他虽年近四十,但因为常年读书,身上自有一股书卷气。

姜望抬起头,笑道："爹,这兽皮书上的字,我似乎认得几个了。"

姜白石闻言,神色微微一变,走近几步,低声道："你说什么？"

"这里,这里,还有这里。"姜望指着兽皮书上的几处古怪符号,"这些符号,和爹以前教我的古篆有些相似,但又不完全一样……"

姜白石沉默良久,终于长叹一声："果然是有缘之人。望儿,你且随我来,有些事情,是时候告诉你了。"

父子二人进了书房,姜白石从柜中取出一只陈旧的木匣,打开来,里面是一块玉佩和一封泛黄的信件。

"这块玉佩,是你母亲留给你的。而那封信……"姜白石顿了顿,"是你外公留下的。你外公当年,可不是普通人。"

姜望静静地听着,心中却已翻涌如潮。他隐隐觉得,自己平静的小镇生活,或许即将发生翻天覆地的变化。

窗外,朝阳初升,金色的光芒穿过薄薄的晨雾,洒在少年年轻的面庞上。

他不知道的是,这个普通的清晨,将是他命运转折的开始。

天地至公如无情,我有赤心一颗,以巡天。`,
    },
    {
      title: "第二章 定远侯",
      content: `姜白石展开那封信,泛黄的纸页上,字迹苍劲有力,却隐隐透出一股急迫之意。

"白石吾婿：见信如晤。吾之一生,牵涉太深,不便细说。唯有一事,关乎望儿前程。此子天赋异禀,非寻常人可比。待他年满十五,可持此信与玉佩,前往定远侯府。定远侯姜氏,乃吾之本家,当会收留。切记,切记！"

姜望读完信,心中百感交集。他从不知道,自己的外公竟与定远侯府有所关联。

定远侯姜氏,那可是宋国数一数二的世家大族。据说定远侯一脉,祖上曾出过修仙之人,家族底蕴深厚,远非寻常权贵可比。

"爹,外公他……到底是什么人？"姜望忍不住问道。

姜白石面露苦涩之色："你外公名叫姜太虚,当年也是名动一时的人物。只是后来发生了一些事,他选择隐姓埋名,将你母亲托付给了我。"

"修仙之人？"

"你外公确实修过仙。"姜白石点了点头,"但这世上的修仙路,远比你想象的凶险。你外公一生坎坷,最终选择了归隐。他不希望你母亲也走上这条路,所以才将她嫁给了我这个普通书生。"

姜望默然。他从小就觉得自己与旁人不同,似乎能感知到一些常人感知不到的东西。比如山间流动的那股说不清道不明的气,比如夜空中偶尔闪过的异样光芒。

"可是现在,你既然已经能辨认兽皮书上的文字,说明你的天赋已经开始觉醒。"姜白石正色道,"继续留在青羊镇,对你而言已不合适。"

"爹的意思是……"

"去定远侯府。"姜白石语气坚定,"你外公既然留下这封信,必然有他的深意。而且……"他犹豫了一下,"那兽皮书上的东西,也只有在那里才能找到答案。"

姜望握紧了手中的兽皮书。这本泛黄的古书,是他幼时从父亲的书房中偶然发现的。书上的文字古怪至极,但不知为何,他总能从中感受到一种莫名的亲切。

"爹,我什么时候出发？"

"三日后。"姜白石从袖中取出一个荷包,"这是为父多年攒下的积蓄,虽然不多,但也够你路上的盘缠了。路上务必小心,莫要招惹是非。"

姜望接过荷包,眼眶微红。他知道,父亲这一辈子,最珍贵的就是他了。

"爹放心,孩儿一定不负所望。"

三日后,天刚蒙蒙亮,姜望便背上行囊,拜别了父亲,踏上了前往定远侯府的路途。

青羊镇外,是一条蜿蜒的官道,通往东北方向的宋国都城。道路两旁,是大片的农田和零星的村庄,一切看起来都是那么平和安详。

但姜望心中清楚,他即将踏入的,是一个完全陌生的世界。`,
    },
    {
      title: "第三章 兽皮书",
      content: `官道上的行人不多,偶尔有商队赶着马车经过,扬起一片尘土。

姜望走了大半日,已经离开了青羊镇的地界。他虽年少,但自幼跟着父亲读书习字之余,也常在山间奔跑,体力倒是不错。

行到午后,他在路边一棵大树下歇息,取出干粮和水壶,慢慢吃着。忽然,他感到怀中的兽皮书微微发热。

"嗯？"姜望取出兽皮书,翻开来看。只见书页上的那些古怪符号,竟然隐隐发出淡淡的荧光。

他吃了一惊,连忙四下张望,确认没有人注意到他,这才小心翼翼地继续观察。

荧光只持续了短短几息,便消失不见。但在那一瞬间,姜望的脑海中,似乎多了些什么。

那是一种说不清道不明的感觉,就好像有什么东西在他的意识深处苏醒了。他能感觉到空气中流动的那种"气"变得更加清晰了,甚至能隐约分辨出不同方向的气息差异。

"这就是……修行？"姜望喃喃道。

他想起父亲说过的话——这个世上,确实存在着修行者。他们能够感知天地之间的灵气,通过特定的方法吸纳炼化,从而获得远超常人的力量。

在宋国,修行者虽然不算罕见,但也绝非随处可见。大多数修行者都隶属于各大宗门或世家,普通人很难接触到他们。

而定远侯姜氏,据说就是宋国少数拥有修行传承的家族之一。

姜望收起兽皮书,继续赶路。他的步伐比之前更快了,心中对未知的渴望也越发强烈。

一路上,他又翻看了几次兽皮书,发现那些发过光的符号,他竟然已经能够认出来了。那些文字记载的,似乎是一种修行功法,名叫"赤心诀"。

但功法的具体内容,他还需要更多的时间去领悟。

三日后,姜望终于来到了宋国的一座大城——望江城。

望江城依山傍水,是宋国西南的重要城池。城中商铺林立,行人如织,比青羊镇繁华了不知多少倍。

姜望第一次来到如此大的城市,不免有些眼花缭乱。但他牢记父亲的嘱咐,不敢多事,径直打听定远侯府的位置。

"定远侯府？你问这个做什么？"一个茶馆老板上下打量了他一番,"那可是侯爷的府邸,岂是你这样的小子能去的地方？"

姜望取出玉佩,道："我有侯府的信物,是去投亲的。"

茶馆老板看到玉佩,神色顿时变了："这……你等等,我让人带你去。"

不多时,一个伙计便领着姜望,穿过大半个城区,来到了一座气势恢宏的府邸前。

府门两侧,站着两名身着铠甲的护卫,面容冷峻,目光如电。门上匾额,写着"定远侯府"四个大字,笔力遒劲,一看便知出自大家手笔。

姜望深吸一口气,上前叩门。`,
    },
    {
      title: "第四章 求仁得仁",
      content: `门叩了三下,许久才有人应答。

一个小厮从侧门探出头来,上下打量姜望一番,语气不善："哪里来的乡下小子,侯府大门也是你能随便敲的？"

姜望不卑不亢,取出玉佩和信件："在下姜望,从青羊镇来。这是我外公留下的信物,特来投奔侯府。"

小厮接过玉佩看了看,脸上露出狐疑之色,但也不敢擅自做主,便道："你且等着,我去通报。"

约莫等了半个时辰,侧门再次打开,一个管事模样的中年人走了出来。他接过玉佩和信件仔细端详了一番,目光在姜望身上停留了片刻。

"你说你是姜太虚的外孙？"

"正是。"

管事沉吟片刻："太虚公的名号,府中确实有记载。不过此事关系重大,我需要禀报侯爷。你且随我进来,在偏厅等候。"

姜望随管事进了侯府。定远侯府占地极广,亭台楼阁,假山流水,远比姜望想象中的还要壮观。一路走来,仆从如云,甲士林立,处处透着一股肃穆之气。

在偏厅等了约莫一个时辰,才有人来请他去正堂。

正堂之上,端坐着一个中年男子,面如冠玉,气度不凡。他身着一袭青色长袍,腰间悬着一枚碧绿色的玉佩,隐隐散发着灵气波动。

"你便是姜望？"中年男子目光如炬,一眼便将姜望看了个通透。

"晚辈姜望,见过侯爷。"姜望躬身行礼。

定远侯姜伯远凝视他良久,忽然伸手一拂,一道无形之力将姜望托起。

"不必多礼。"姜伯远微微一笑,"你外公太虚公,是我姜氏前辈,论辈分你还要叫我一声族叔。你既然持信物而来,侯府自然不会亏待于你。"

他顿了顿,又道："不过,我观你身上灵气波动微弱,似乎刚刚开始修行？"

"晚辈只是近日才有所感应,尚未真正踏入修行之路。"

"嗯。"姜伯远点了点头,从案上取过一枚玉简,"这是侯府的入门功法,你先拿去修炼。三日后,我安排人考校你的资质,再决定你入哪一房修行。"

姜望接过玉简,心中既是感激又是忐忑。他知道,自己终于踏上了这条路,但前方等待他的,究竟是坦途还是荆棘,尚不可知。

"多谢侯爷。"

"去吧,管事会安排你的住处。"姜伯远挥了挥手。

待姜望退下后,姜伯远的面色却沉了下来。他取出那封姜太虚留下的信件,反复看了几遍,目光幽深。

"赤心诀……"他低声呢喃,"太虚公果然没有死心。"`,
    },
    {
      title: "第五章 苦觉",
      content: `姜望被安排在侯府东区的一间小院中,与几个同样新入门的弟子为邻。

这些小院虽不算豪华,但收拾得干干净净,比他在青羊镇的姜家小院好了不知多少。每个小院中还配有一名杂役,负责日常起居。

"姜公子,这是您的院子。有什么需要尽管吩咐。"管事将他领到院中便告辞了。

姜望放下行囊,取出玉简,开始研究定远侯府的入门功法。

玉简中记载的,是一门名为"苦觉功"的基础修行法门。所谓苦觉,即以苦为师,通过磨砺自身来激发潜能,感悟天地灵气。

这功法的核心理念,倒是与姜望的性格颇为契合。他自幼丧母,在小镇长大,虽不算大苦大难,但也比世家子弟多了一份坚韧。

按照功法所述,修行的第一步是"感应"——感知天地间的灵气存在。姜望已经能做到这一步,他在青羊镇时便能隐约感知到山间流动的"气"。

第二步是"引气"——将灵气引入体内,沿特定经脉运转。这一步,便是真正的修行起步,也是最为关键的一步。

姜望盘膝而坐,按照功法引导,尝试将体外的灵气引入体内。

起初,一切似乎都很顺利。他能清晰地感知到周围灵气的流动,那些灵气如丝如缕,在空气中飘荡。

但当他尝试引导灵气进入经脉时,却遇到了阻碍。那些灵气似乎被一层无形的屏障阻挡,怎么也进不来。

他反复尝试了数十次,每一次都以失败告终。额头上已经渗出了细密的汗珠,精神也消耗了不少。

"难道我的资质就这么差？"姜望心中不免有些沮丧。

就在这时,他想起了那本兽皮书。取出翻开,那些已经能辨认的文字中,恰好有一段关于引气的描述。

与苦觉功不同,赤心诀中的引气之法,不走经脉,而是直接从心窍入手。所谓"心为万物之主,赤心通达,则天地灵气自来"。

姜望犹豫了一下,决定尝试赤心诀的方法。

他闭上眼睛,不再刻意引导灵气,而是将全部注意力集中在自己的心口处。他想象着自己的心是一团火,温暖而明亮。

渐渐地,他感到心口处有一股温热升起,那热量沿着一种他从未感知过的路径扩散开来,不是经脉,而是一种更为玄妙的通道。

灵气自然而然地涌入体内,如同百川归海,没有任何阻碍。

"成了！"姜望心中大喜,但不敢分心,继续按照赤心诀的引导修炼。

不知过了多久,当他睁开眼睛时,窗外的天色已经暗了下来。而他体内的灵气,虽然微薄,却已经形成了一个稳定的循环。

他,终于踏入了修行的门槛。`,
    },
  ];

  const catalog = sampleChapters.map((ch, i) => ({
    id: `demo_${i}`,
    title: ch.title,
    url: `#demo`,
  }));

  fs.writeFileSync(
    path.join(DATA_DIR, "catalog.json"),
    JSON.stringify(catalog, null, 2)
  );

  sampleChapters.forEach((ch, i) => {
    const data = {
      index: i,
      title: ch.title,
      content: ch.content,
      prev: i > 0 ? i - 1 : null,
      next: i < sampleChapters.length - 1 ? i + 1 : null,
    };
    fs.writeFileSync(
      path.join(DATA_DIR, `${String(i).padStart(5, "0")}.json`),
      JSON.stringify(data, null, 2)
    );
  });

  const bookInfo = {
    title: "赤心巡天",
    author: "情何以甚",
    description:
      "上古时代,妖族绝迹。近古时代,龙族消失。神道大昌的时代已经如烟,飞剑绝巅的时代终究沉沦……这个世界发生了什么？当青羊镇的小小少年走向天下,他要追寻的,是心中那个关于侠与义的梦。山河千里写伏尸,乾坤百年描恶虎。天地至公如无情,我有赤心一颗,以巡天。",
    totalChapters: sampleChapters.length,
    source: "演示数据",
    crawlTime: new Date().toISOString(),
  };

  fs.writeFileSync(
    path.join(DATA_DIR, "book.json"),
    JSON.stringify(bookInfo, null, 2)
  );

  console.log(`✅ 已生成 ${sampleChapters.length} 章演示数据`);
  console.log(`📁 数据保存在: ${DATA_DIR}`);
  console.log(`\n💡 提示: 运行 npm run dev 启动网站预览\n`);
}

// ===== 主逻辑 =====
async function main() {
  const config = parseArgs();

  // 演示模式
  if (config.demo) {
    generateDemoData();
    return;
  }

  const source = SOURCES[config.source];
  if (!source) {
    console.error(`\n❌ 未知数据源: ${config.source}`);
    console.error(`可用数据源: ${Object.keys(SOURCES).join(", ")}\n`);
    process.exit(1);
  }

  console.log(`\n${"═".repeat(50)}`);
  console.log(`  📖 赤心巡天 - 小说爬取工具`);
  console.log(`  📦 数据源: ${source.name}`);
  console.log(`  📁 输出目录: ${DATA_DIR}`);
  console.log(`${"═".repeat(50)}\n`);

  fs.mkdirSync(DATA_DIR, { recursive: true });

  // 1. 获取或加载目录
  const catalogPath = path.join(DATA_DIR, "catalog.json");
  let chapters = [];

  if (fs.existsSync(catalogPath)) {
    const existing = JSON.parse(fs.readFileSync(catalogPath, "utf-8"));
    console.log(`📋 已存在目录文件, 共 ${existing.length} 章`);
    console.log(`   如需重新获取, 请删除 catalog.json\n`);
    chapters = existing;
  } else {
    console.log(`🔄 正在获取章节目录...`);
    console.log(`   URL: ${source.catalogUrl}\n`);
    try {
      const html = await fetchPage(source.catalogUrl);
      chapters = source.parseCatalog(html);

      if (chapters.length === 0) {
        console.error("❌ 未获取到任何章节。可能原因:");
        console.error("   1. 网站需要代理访问");
        console.error("   2. 网站结构已变更");
        console.error("   3. 网站有反爬限制\n");
        console.error("💡 建议:");
        console.error("   - 尝试其他数据源: --source=biqu33");
        console.error("   - 使用演示数据预览: --demo");
        process.exit(1);
      }

      console.log(`✅ 获取到 ${chapters.length} 个章节\n`);
      fs.writeFileSync(catalogPath, JSON.stringify(chapters, null, 2), "utf-8");
    } catch (err) {
      console.error(`\n❌ 获取目录失败: ${err.message}`);
      console.error(`\n💡 建议:`);
      console.error(`   - 检查网络连接`);
      console.error(`   - 尝试其他数据源: --source=biqu33`);
      console.error(`   - 使用演示数据: node scripts/crawl.mjs --demo\n`);
      process.exit(1);
    }
  }

  // 2. 下载章节
  const startIdx = Math.max(0, config.start);
  const endIdx = Math.min(chapters.length, config.end);
  const total = endIdx - startIdx;

  console.log(`📥 下载范围: 第 ${startIdx + 1} ~ ${endIdx} 章 (共 ${total} 章)`);
  console.log(`⏱️  请求间隔: ${config.delay}ms\n`);

  let success = 0, skipped = 0, failed = 0;

  for (let i = startIdx; i < endIdx; i++) {
    const chapter = chapters[i];
    const chapterFile = `${String(i).padStart(5, "0")}.json`;
    const chapterPath = path.join(DATA_DIR, chapterFile);

    if (fs.existsSync(chapterPath)) {
      skipped++;
      continue;
    }

    const progress = `[${i - startIdx + 1}/${total}]`;
    process.stdout.write(`${progress} ${chapter.title} ... `);

    try {
      const html = await fetchPage(chapter.url);
      const { title, content } = source.parseChapter(html);

      if (!content || content.length < 50) {
        throw new Error("内容过短, 可能解析失败");
      }

      const chapterData = {
        index: i,
        title: title || chapter.title,
        content,
        prev: i > 0 ? i - 1 : null,
        next: i < chapters.length - 1 ? i + 1 : null,
      };

      fs.writeFileSync(chapterPath, JSON.stringify(chapterData, null, 2), "utf-8");
      console.log(`✅ ${content.length} 字`);
      success++;
    } catch (err) {
      console.log(`❌ ${err.message}`);
      failed++;
    }

    await sleep(config.delay);
  }

  // 3. 保存书籍信息
  const bookInfo = {
    title: "赤心巡天",
    author: "情何以甚",
    description:
      "上古时代,妖族绝迹。近古时代,龙族消失。神道大昌的时代已经如烟,飞剑绝巅的时代终究沉沦……这个世界发生了什么？当青羊镇的小小少年走向天下,他要追寻的,是心中那个关于侠与义的梦。",
    totalChapters: chapters.length,
    source: source.name,
    crawlTime: new Date().toISOString(),
  };
  fs.writeFileSync(
    path.join(DATA_DIR, "book.json"),
    JSON.stringify(bookInfo, null, 2),
    "utf-8"
  );

  // 4. 统计
  console.log(`\n${"═".repeat(50)}`);
  console.log(`  📊 下载完成`);
  console.log(`  ✅ 成功: ${success}`);
  console.log(`  ⏭️  跳过: ${skipped}`);
  console.log(`  ❌ 失败: ${failed}`);
  console.log(`  📁 总计: ${chapters.length} 章`);
  console.log(`${"═".repeat(50)}\n`);

  if (failed > 0) {
    console.log(`💡 失败的章节可重新运行脚本补全 (已下载的会自动跳过)\n`);
  }
}

main().catch(console.error);
