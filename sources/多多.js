import { load } from "cheerio";
import { ua, init, detail as panDetail, proxy, play } from "@catpaw/pan";
var defaultUrls = [
  "https://pan.yydsys.de",
  "https://yydsys.de5.net",
  "https://tv.214521.xyz",
  "https://tv.yydsys.cc"
];
var getCache = async (server) => {
  const obj = await server.db.getObjectDefault(`/duoduo`, {});
  return obj?.urls || server.config.duoduo?.urls || defaultUrls;
};
var IOS_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 13_2_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.0.3 Mobile/15E148 Safari/604.1";
import axios from "axios";
import _axios from "axios";
import https from "https";
import http from "http";
var DEFAULT_REQ_TIMEOUT_MS = Number.parseInt(process.env.CATPAW_REQ_TIMEOUT_MS || "20000", 10) || 2e4;
var req = _axios.create({
  timeout: DEFAULT_REQ_TIMEOUT_MS,
  httpsAgent: new https.Agent({ keepAlive: false, rejectUnauthorized: false, maxCachedSessions: 0 }),
  httpAgent: new http.Agent({ keepAlive: false }),
  proxy: false
});
var req_default = req;
var CORE_TAGS = [
  "美剧",
  "韩剧",
  "日剧",
  "台剧",
  "港剧",
  "港台剧",
  "国产剧",
  "大陆剧",
  "内地剧",
  "泰剧",
  "英剧",
  "美剧版",
  "英剧版",
  "日剧版",
  "韩剧版",
  "台剧版",
  "港剧版",
  "泰剧版",
  "影后",
  "影帝",
  "国剧",
  "微短剧",
  "短剧",
  "电影",
  "剧集",
  "综艺",
  "犯罪",
  "动漫",
  "动画",
  "纪录片",
  "短片",
  "连续剧",
  "系列剧",
  "网络剧",
  "电视剧"
];
var OTHER_TAGS = [
  "影片",
  "片子",
  "片花",
  "片段",
  "预告",
  "预告片",
  "花絮",
  "幕后",
  "访谈",
  "特别篇",
  "番外篇",
  "OVA",
  "OAD",
  "SP",
  "TV版",
  "剧场版",
  "电影版",
  "影版",
  "剧版",
  "国语版",
  "普通话版",
  "粤语版",
  "闽南语版",
  "客家语版",
  "吴语版",
  "川语版",
  "湘语版",
  "赣语版",
  "粤语配音版",
  "国语配音版",
  "普通话配音版",
  "方言版",
  "原版配音",
  "原音版",
  "台语版",
  "粤语中字版",
  "国语中字版",
  "普通话中字版",
  "粤语原声版",
  "国语原声版",
  "普通话原声版",
  "粤语内嵌字幕版",
  "国语内嵌字幕版",
  "普通话内嵌字幕版",
  "动画版",
  "真人版",
  "改编版",
  "重制版",
  "修复版",
  "加长版",
  "未删减版",
  "完整版",
  "导演剪辑版",
  "终极版",
  "特别版",
  "限定版",
  "收藏版",
  "豪华版",
  "典藏版",
  "高清版",
  "超清版",
  "标清版",
  "HD版",
  "UHD版",
  "4K版",
  "蓝光版",
  "DVD版",
  "BD版",
  "WEB版",
  "TVrip",
  "BDrip",
  "DVDrip",
  "HDrip",
  "WEB-DL",
  "HDTV",
  "DVDRip",
  "BRRip",
  "HDRip",
  "BluRay",
  "TS",
  "TC",
  "CAM",
  "抢先版",
  "枪版",
  "偷拍版",
  "泄露版",
  "抢先看",
  "正片",
  "正片片段",
  "正片精华",
  "花絮集锦",
  "幕后花絮",
  "制作特辑",
  "访谈录",
  "首映礼",
  "红毯秀",
  "路演",
  "发布会",
  "预告片合集",
  "预告片花絮",
  "片花预告",
  "精彩片段",
  "精彩集锦",
  "精选片段",
  "高能片段",
  "高光时刻",
  "剪辑版",
  "混剪",
  "MV",
  "主题曲",
  "插曲",
  "片尾曲",
  "配乐",
  "原声",
  "OST",
  "原声带",
  "原声大碟",
  "音乐集",
  "音乐会",
  "演唱",
  "Live",
  "Live版",
  "现场版",
  "现场录制",
  "舞台版",
  "舞台剧",
  "话剧",
  "歌剧",
  "舞剧",
  "戏曲",
  "京剧",
  "越剧",
  "粤剧",
  "评剧",
  "黄梅戏",
  "二人转",
  "相声",
  "小品",
  "综艺秀",
  "真人秀",
  "脱口秀",
  "访谈节目",
  "纪录片系列",
  "专题片",
  "科教片",
  "动画片",
  "动漫片",
  "动画短片",
  "动画电影",
  "动画系列",
  "动画剧集",
  "动画连续剧",
  "动画OVA",
  "动画OAD",
  "动画SP",
  "动画特典",
  "动画合集",
  "动画精选",
  "电影合集",
  "影片合集",
  "系列合集",
  "合集版",
  "套装版",
  "套装合集",
  "全集",
  "全系列",
  "全季",
  "第一季",
  "第二季",
  "第三季",
  "第四季",
  "第五季",
  "第六季",
  "第七季",
  "第八季",
  "第九季",
  "第十季",
  "更新中",
  "完结",
  "完结篇",
  "完结季",
  "最终季",
  "最终章",
  "终章",
  "终篇",
  "大结局",
  "大結局",
  "特别篇完结",
  "番外完结",
  "OVA完结",
  "OAD完结",
  "SP完结",
  "全剧终",
  "完结撒花",
  "完结纪念",
  "完结特辑",
  "完结访谈",
  "完结花絮",
  "完结合集",
  "完结篇合集",
  "完结纪念合集",
  "完结特辑合集",
  "完结访谈合集",
  "完结花絮合集",
  "完结纪念特辑",
  "完结纪念访谈",
  "完结纪念花絮",
  "完结纪念合集特辑",
  "完结纪念合集访谈",
  "完结纪念合集花絮",
  "完结纪念特辑访谈",
  "完结纪念特辑花絮",
  "完结纪念访谈花絮",
  "完结纪念合集特辑访谈花絮",
  "BD",
  "BDRIP",
  "WEB-DL",
  "HDRip",
  "DVDRip",
  "BDRip",
  "BRRip",
  "Rip",
  "BluRay",
  "IMAX",
  "CAM",
  "HD",
  "HDR",
  "UHD",
  "4K",
  "1080p",
  "720p",
  "2160p",
  "480p",
  "120fps",
  "60fps",
  "x264",
  "x265",
  "H264",
  "HEVC",
  "AAC",
  "dts",
  "ddp",
  "truehd",
  "10bit",
  "8bit",
  "5.1",
  "7.1",
  "国语",
  "粤语",
  "英语",
  "日语",
  "韩语",
  "泰语",
  "法语",
  "德语",
  "西班牙语",
  "俄语",
  "葡萄牙语",
  "意大利语",
  "臻彩",
  "中字",
  "简中",
  "繁中",
  "简繁中字",
  "中英双字",
  "内嵌",
  "内封",
  "杜比全景声",
  "杜比音效",
  "无水印",
  "完整版",
  "原声版",
  "解说版",
  "预告片",
  "未删减版",
  "加长版",
  "蓝光",
  "抢先版",
  "TC版",
  "抢先",
  "TC",
  "两季全",
  "全季",
  "全集",
  "DV",
  "压制",
  "HQ",
  "帧",
  "电影版",
  "豆瓣",
  "更新",
  "更新到",
  "推荐",
  "动作",
  "冒险",
  "爱情",
  "科幻",
  "悬疑",
  "惊悚",
  "恐怖",
  "喜剧",
  "悲剧",
  "剧情",
  "奇幻",
  "犯罪",
  "战争",
  "历史",
  "传记",
  "音乐",
  "歌舞",
  "家庭",
  "儿童",
  "体育",
  "灾难",
  "伦理",
  "短片",
  "微电影",
  "高清",
  "超清",
  "标清",
  "抢鲜看",
  "首播",
  "独播",
  "热播",
  "连载中",
  "最新",
  "经典",
  "热门",
  "获奖",
  "口碑",
  "好评",
  "高分",
  "豆瓣高分",
  "IMDb高分",
  "未分级",
  "限制级",
  "导演剪辑",
  "加长",
  "特别加长",
  "终极剪辑",
  "收藏",
  "豪华",
  "纪念",
  "限定",
  "重映",
  "修复",
  "数码修复",
  "重制",
  "蓝光修复",
  "重制高清",
  "高清重制",
  "重编",
  "重剪",
  "配音",
  "译制",
  "原声",
  "双语",
  "多语",
  "多声道",
  "环绕声",
  "全景声",
  "3D",
  "VR",
  "全景",
  "360度",
  "8K",
  "原画",
  "无损",
  "有损",
  "压缩",
  "未压缩",
  "高码率",
  "低码率",
  "重编码",
  "多字幕",
  "多音轨",
  "双音轨",
  "多版本",
  "合集",
  "套装",
  "系列",
  "完结版",
  "最终季",
  "最终章",
  "终章",
  "大结局",
  "特别篇",
  "番外篇",
  "OVA",
  "OAD",
  "SP",
  "剧场版",
  "电影版",
  "影版",
  "剧版",
  "动画版",
  "真人版",
  "改编版",
  "原创",
  "衍生",
  "番外",
  "续集",
  "前传",
  "后传",
  "重启",
  "翻拍",
  "重拍",
  "致敬",
  "纪念",
  "献礼",
  "贺岁",
  "暑期档",
  "国庆档",
  "贺岁档",
  "春节档",
  "情人节档",
  "中秋档",
  "档期",
  "上映",
  "定档",
  "首映",
  "公映",
  "上映时间",
  "上映日期",
  "票房",
  "票房冠军",
  "票房榜",
  "口碑榜",
  "评分榜",
  "排行榜",
  "榜单",
  "榜单第一",
  "热门榜",
  "热搜",
  "热议",
  "话题",
  "热议话题",
  "热门话题",
  "讨论度",
  "关注度",
  "热度",
  "热度榜",
  "热门推荐",
  "精选",
  "力荐",
  "强烈推荐",
  "必看",
  "不可错过",
  "经典之作",
  "神作",
  "佳作",
  "高分佳作",
  "高分神作",
  "烂片",
  "差评",
  "低分",
  "口碑爆棚",
  "口碑扑街",
  "口碑两极",
  "口碑分化",
  "争议",
  "热议不断",
  "备受关注",
  "万众期待",
  "期待已久",
  "万众瞩目",
  "年度最佳",
  "年度最差",
  "年度之作",
  "年度黑马",
  "年度惊喜",
  "年度失望",
  "压轴之作",
  "收官之作",
  "收官",
  "收官季",
  "收官战",
  "大结局前篇",
  "大结局后篇",
  "最终回",
  "最终话",
  "最终章前篇",
  "最终章后篇"
];
var ALL_TAGS = [...CORE_TAGS, ...OTHER_TAGS];
var ALL_TAGS_REGEX = new RegExp(ALL_TAGS.join("|"), "ig");
var CORE_TAGS_REGEX = new RegExp(CORE_TAGS.join("|"), "ig");
async function firstSuccessfulUrl(urls, headers, options = {}) {
  const urlList = (Array.isArray(urls) ? urls : [urls]).filter(Boolean).map((u) => String(u).trim()).filter((u) => u.length > 0);
  if (urlList.length === 0) {
    if (options?.sequential) throw new Error("未配置可用域名");
    return "";
  }
  const timeoutMs = Number(options?.timeoutMs) > 0 ? Number(options.timeoutMs) : 5e3;
  const methods = Array.isArray(options?.methods) && options.methods.length > 0 ? options.methods : ["HEAD", "GET"];
  const requestHeaders = {
    "User-Agent": IOS_UA,
    ...headers && typeof headers === "object" ? headers : {}
  };
  const tryUrl = async (url) => {
    if (options?.probe) return options.probe(url);
    let lastError;
    for (const method of methods) {
      try {
        const resp = await axios.request({
          url,
          method,
          headers: requestHeaders,
          proxy: false,
          timeout: timeoutMs,
          maxRedirects: 5,
          validateStatus: () => true
        });
        if (resp?.status >= 200 && resp.status < 400) return;
        lastError = new Error(`站点探测失败: HTTP ${resp?.status}`);
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  };
  if (options?.sequential) {
    let lastError;
    for (const url of urlList) {
      try {
        await tryUrl(url);
        return url;
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  }
  return await new Promise((resolve) => {
    let resolved = false;
    const done = (url) => {
      if (resolved) return;
      resolved = true;
      resolve(url);
    };
    const timer = setTimeout(() => done(urlList[0]), timeoutMs * methods.length + 200);
    urlList.forEach((url) => {
      tryUrl(url).then(() => {
        clearTimeout(timer);
        done(url);
      }, () => {
      });
    });
  });
}
function createSiteRequest(getUrls, headers, isValidPage) {
  const states = new WeakMap();
  return async (server, path) => {
    const target = new URL(path, "http://site.invalid");
    const configured = await getUrls(server);
    const urls = (Array.isArray(configured) ? configured : [configured]).filter((url) => typeof url === "string").map((url) => url.trim().replace(/\/+$/, ""));
    const key = JSON.stringify(urls);
    let state = states.get(server);
    if (!state || state.key !== key) {
      state = { key, url: "" };
      states.set(server, state);
    }
    let page;
    await firstSuccessfulUrl([...new Set([state.url, ...urls].filter(Boolean))], headers, {
      sequential: true,
      probe: async (origin) => {
        try {
          const pageUrl = new URL(origin + target.pathname + target.search).href;
          const resp = await req_default.get(pageUrl, {
            headers: { ...headers, Referer: `${origin}/` },
            timeout: 1e4,
            maxRedirects: 5
          });
          if (resp.status >= 400 || typeof resp.data !== "string" || !resp.data.trim()) {
            throw new Error(`站点页面请求失败: HTTP ${resp.status}`);
          }
          if (isValidPage && !isValidPage(resp.data)) throw new Error("站点返回无效页面");
          const resolved = new URL(resp.request?.res?.responseUrl || pageUrl);
          const prefix = resolved.pathname.endsWith(target.pathname) ? resolved.pathname.slice(0, -target.pathname.length) : "";
          const url = resolved.origin + prefix;
          state.url = url;
          page = { html: resp.data, url };
        } catch (error) {
          if (state.url === origin) state.url = "";
          throw error;
        }
      }
    });
    return page;
  };
}
var requestPage = createSiteRequest(getCache, { "User-Agent": ua });
function decodePackedHtml(raw) {
  if (typeof raw !== "string" || raw.length === 0) return raw;
  const marker = '"<!DOCTYPE html';
  const start = raw.indexOf(marker);
  if (start < 0) return raw;
  let endQuoteIdx = -1;
  let escaped = false;
  for (let i = start + 1; i < raw.length; i++) {
    const ch = raw[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      endQuoteIdx = i;
      break;
    }
  }
  if (endQuoteIdx < 0) return raw;
  const jsonStr = raw.slice(start, endQuoteIdx + 1);
  try {
    const decoded = JSON.parse(jsonStr);
    return typeof decoded === "string" && decoded.length > 0 ? decoded : raw;
  } catch {
    return raw;
  }
}
async function request(server, path) {
  const { html } = await requestPage(server, path);
  return decodePackedHtml(html);
}
function parsePagecount($, currentPage) {
  let pagecount = currentPage;
  $("#page a").each((_, a) => {
    const href = $(a).attr("href");
    const match = href && href.match(/\/page\/(\d+)\.html/i);
    if (!match) return;
    const num = parseInt(match[1], 10);
    if (!Number.isNaN(num)) pagecount = Math.max(pagecount, num);
  });
  return pagecount;
}
async function home(_inReq, _outResp) {
  const classes = [
    { type_id: "1", type_name: "电影" },
    { type_id: "2", type_name: "剧集" },
    { type_id: "4", type_name: "动漫" },
    { type_id: "5", type_name: "短剧" },
    { type_id: "3", type_name: "综艺" },
    { type_id: "20", type_name: "纪录" }
  ];
  const filterObj = {};
  filterObj["1"] = [
    {
      key: "class",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "喜剧", v: "喜剧" },
        { n: "爱情", v: "爱情" },
        { n: "恐怖", v: "恐怖" },
        { n: "动作", v: "动作" },
        { n: "科幻", v: "科幻" },
        { n: "剧情", v: "剧情" },
        { n: "战争", v: "战争" },
        { n: "警匪", v: "警匪" },
        { n: "犯罪", v: "犯罪" },
        { n: "动画", v: "动画" },
        { n: "奇幻", v: "奇幻" },
        { n: "武侠", v: "武侠" },
        { n: "冒险", v: "冒险" },
        { n: "枪战", v: "枪战" },
        { n: "悬疑", v: "悬疑" },
        { n: "惊悚", v: "惊悚" },
        { n: "经典", v: "经典" },
        { n: "青春", v: "青春" },
        { n: "文艺", v: "文艺" },
        { n: "微电影", v: "微电影" },
        { n: "古装", v: "古装" },
        { n: "历史", v: "历史" },
        { n: "运动", v: "运动" },
        { n: "农村", v: "农村" },
        { n: "儿童", v: "儿童" },
        { n: "网络电影", v: "网络电影" }
      ]
    },
    {
      key: "area",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "大陆", v: "大陆" },
        { n: "香港", v: "香港" },
        { n: "台湾", v: "台湾" },
        { n: "美国", v: "美国" },
        { n: "法国", v: "法国" },
        { n: "英国", v: "英国" },
        { n: "日本", v: "日本" },
        { n: "韩国", v: "韩国" },
        { n: "德国", v: "德国" },
        { n: "泰国", v: "泰国" },
        { n: "印度", v: "印度" },
        { n: "意大利", v: "意大利" },
        { n: "西班牙", v: "西班牙" },
        { n: "加拿大", v: "加拿大" },
        { n: "其他", v: "其他" }
      ]
    },
    {
      key: "year",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "2026", v: "2026" },
        { n: "2025", v: "2025" },
        { n: "2024", v: "2024" },
        { n: "2023", v: "2023" },
        { n: "2022", v: "2022" },
        { n: "2021", v: "2021" },
        { n: "2020", v: "2020" },
        { n: "2019", v: "2019" },
        { n: "2018", v: "2018" },
        { n: "2017", v: "2017" },
        { n: "2016", v: "2016" },
        { n: "2015", v: "2015" },
        { n: "2014", v: "2014" },
        { n: "2013", v: "2013" },
        { n: "2012", v: "2012" },
        { n: "2011", v: "2011" },
        { n: "2010", v: "2010" },
        { n: "2009", v: "2009" },
        { n: "2008", v: "2008" },
        { n: "2007", v: "2007" },
        { n: "2006", v: "2006" }
      ]
    },
    {
      key: "by",
      name: "",
      init: "time",
      value: [
        { n: "时间", v: "time" },
        { n: "人气", v: "hits" },
        { n: "评分", v: "score" }
      ]
    }
  ];
  filterObj["2"] = [
    {
      key: "class",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "古装", v: "古装" },
        { n: "战争", v: "战争" },
        { n: "青春偶像", v: "青春偶像" },
        { n: "喜剧", v: "喜剧" },
        { n: "家庭", v: "家庭" },
        { n: "犯罪", v: "犯罪" },
        { n: "动作", v: "动作" },
        { n: "奇幻", v: "奇幻" },
        { n: "剧情", v: "剧情" },
        { n: "历史", v: "历史" },
        { n: "经典", v: "经典" },
        { n: "乡村", v: "乡村" },
        { n: "情景", v: "情景" },
        { n: "商战", v: "商战" },
        { n: "网剧", v: "网剧" },
        { n: "其他", v: "其他" }
      ]
    },
    {
      key: "area",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "大陆", v: "大陆" },
        { n: "内地", v: "内地" },
        { n: "韩国", v: "韩国" },
        { n: "香港", v: "香港" },
        { n: "台湾", v: "台湾" },
        { n: "日本", v: "日本" },
        { n: "美国", v: "美国" },
        { n: "泰国", v: "泰国" },
        { n: "英国", v: "英国" },
        { n: "新加坡", v: "新加坡" },
        { n: "其他", v: "其他" }
      ]
    },
    {
      key: "year",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "2026", v: "2026" },
        { n: "2025", v: "2025" },
        { n: "2024", v: "2024" },
        { n: "2023", v: "2023" },
        { n: "2022", v: "2022" },
        { n: "2021", v: "2021" },
        { n: "2020", v: "2020" },
        { n: "2019", v: "2019" },
        { n: "2018", v: "2018" },
        { n: "2017", v: "2017" },
        { n: "2016", v: "2016" },
        { n: "2015", v: "2015" },
        { n: "2014", v: "2014" },
        { n: "2013", v: "2013" },
        { n: "2012", v: "2012" },
        { n: "2011", v: "2011" },
        { n: "2010", v: "2010" },
        { n: "2009", v: "2009" },
        { n: "2008", v: "2008" },
        { n: "2007", v: "2007" },
        { n: "2006", v: "2006" }
      ]
    },
    {
      key: "by",
      name: "",
      init: "time",
      value: [
        { n: "时间", v: "time" },
        { n: "人气", v: "hits" },
        { n: "评分", v: "score" }
      ]
    }
  ];
  filterObj["4"] = [
    {
      key: "class",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "情感", v: "情感" },
        { n: "科幻", v: "科幻" },
        { n: "热血", v: "热血" },
        { n: "推理", v: "推理" },
        { n: "搞笑", v: "搞笑" },
        { n: "冒险", v: "冒险" },
        { n: "萝莉", v: "萝莉" },
        { n: "校园", v: "校园" },
        { n: "动作", v: "动作" },
        { n: "机战", v: "机战" },
        { n: "运动", v: "运动" },
        { n: "战争", v: "战争" },
        { n: "少年", v: "少年" },
        { n: "少女", v: "少女" },
        { n: "社会", v: "社会" },
        { n: "原创", v: "原创" },
        { n: "亲子", v: "亲子" },
        { n: "益智", v: "益智" },
        { n: "励志", v: "励志" },
        { n: "其他", v: "其他" }
      ]
    },
    {
      key: "area",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "国产", v: "国产" },
        { n: "日本", v: "日本" },
        { n: "欧美", v: "欧美" },
        { n: "其他", v: "其他" }
      ]
    },
    {
      key: "year",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "2026", v: "2026" },
        { n: "2025", v: "2025" },
        { n: "2024", v: "2024" },
        { n: "2023", v: "2023" },
        { n: "2022", v: "2022" },
        { n: "2021", v: "2021" },
        { n: "2020", v: "2020" },
        { n: "2019", v: "2019" },
        { n: "2018", v: "2018" },
        { n: "2017", v: "2017" },
        { n: "2016", v: "2016" },
        { n: "2015", v: "2015" },
        { n: "2014", v: "2014" },
        { n: "2013", v: "2013" },
        { n: "2012", v: "2012" },
        { n: "2011", v: "2011" },
        { n: "2010", v: "2010" },
        { n: "2009", v: "2009" },
        { n: "2008", v: "2008" },
        { n: "2007", v: "2007" },
        { n: "2006", v: "2006" }
      ]
    },
    {
      key: "by",
      name: "",
      init: "time",
      value: [
        { n: "时间", v: "time" },
        { n: "人气", v: "hits" },
        { n: "评分", v: "score" }
      ]
    }
  ];
  filterObj["5"] = [
    {
      key: "year",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "2026", v: "2026" },
        { n: "2025", v: "2025" },
        { n: "2024", v: "2024" },
        { n: "2023", v: "2023" },
        { n: "2022", v: "2022" },
        { n: "2021", v: "2021" },
        { n: "2020", v: "2020" },
        { n: "2019", v: "2019" },
        { n: "2018", v: "2018" },
        { n: "2017", v: "2017" },
        { n: "2016", v: "2016" },
        { n: "2015", v: "2015" },
        { n: "2014", v: "2014" },
        { n: "2013", v: "2013" },
        { n: "2012", v: "2012" },
        { n: "2011", v: "2011" },
        { n: "2010", v: "2010" },
        { n: "2009", v: "2009" },
        { n: "2008", v: "2008" },
        { n: "2007", v: "2007" },
        { n: "2006", v: "2006" }
      ]
    },
    {
      key: "by",
      name: "",
      init: "time",
      value: [
        { n: "时间", v: "time" },
        { n: "人气", v: "hits" },
        { n: "评分", v: "score" }
      ]
    }
  ];
  filterObj["3"] = [
    {
      key: "class",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "选秀", v: "选秀" },
        { n: "情感", v: "情感" },
        { n: "访谈", v: "访谈" },
        { n: "播报", v: "播报" },
        { n: "旅游", v: "旅游" },
        { n: "音乐", v: "音乐" },
        { n: "美食", v: "美食" },
        { n: "纪实", v: "纪实" },
        { n: "曲艺", v: "曲艺" },
        { n: "生活", v: "生活" },
        { n: "游戏互动", v: "游戏互动" },
        { n: "财经", v: "财经" },
        { n: "求职", v: "求职" }
      ]
    },
    {
      key: "area",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "内地", v: "内地" },
        { n: "港台", v: "港台" },
        { n: "日韩", v: "日韩" },
        { n: "欧美", v: "欧美" }
      ]
    },
    {
      key: "year",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "2026", v: "2026" },
        { n: "2025", v: "2025" },
        { n: "2024", v: "2024" },
        { n: "2023", v: "2023" },
        { n: "2022", v: "2022" },
        { n: "2021", v: "2021" },
        { n: "2020", v: "2020" },
        { n: "2019", v: "2019" },
        { n: "2018", v: "2018" },
        { n: "2017", v: "2017" },
        { n: "2016", v: "2016" },
        { n: "2015", v: "2015" },
        { n: "2014", v: "2014" },
        { n: "2013", v: "2013" },
        { n: "2012", v: "2012" },
        { n: "2011", v: "2011" },
        { n: "2010", v: "2010" },
        { n: "2009", v: "2009" },
        { n: "2008", v: "2008" },
        { n: "2007", v: "2007" },
        { n: "2006", v: "2006" }
      ]
    },
    {
      key: "by",
      name: "",
      init: "time",
      value: [
        { n: "时间", v: "time" },
        { n: "人气", v: "hits" },
        { n: "评分", v: "score" }
      ]
    }
  ];
  filterObj["20"] = [
    {
      key: "by",
      name: "",
      init: "time",
      value: [
        { n: "时间", v: "time" },
        { n: "人气", v: "hits" },
        { n: "评分", v: "score" }
      ]
    }
  ];
  return {
    class: classes,
    filters: filterObj
  };
}
async function category(inReq, _outResp) {
  const tid = inReq.body.id;
  const pg = inReq.body.page;
  const extend = inReq.body.filters || {};
  let page = parseInt(pg, 10);
  if (!page || page < 1) page = 1;
  let reqUrl = "/index.php/vod/show";
  if (extend.area) {
    reqUrl += `/area/${extend.area}`;
  }
  const by = extend.by || extend.sort;
  if (by) {
    reqUrl += `/by/${by}`;
  }
  if (extend.class) {
    reqUrl += `/class/${extend.class}`;
  }
  reqUrl += `/id/${tid}/page/${page}`;
  if (extend.year) {
    reqUrl += `/year/${extend.year}`;
  }
  reqUrl += `.html`;
  const html = await request(inReq.server, reqUrl);
  const $ = load(html);
  const videos = $("#main .module-item").map((_, item) => {
    const href = $(item).find(".module-item-pic a").attr("href");
    const name = $(item).find(".module-item-pic img").attr("alt");
    const pic = $(item).find(".module-item-pic img").attr("data-src") || $(item).find(".module-item-pic img").attr("src");
    const remark = $(item).find(".module-item-text").text().trim();
    return {
      vod_id: href,
      vod_name: name,
      vod_pic: pic,
      vod_remarks: remark
    };
  }).get().filter((v) => v.vod_id && v.vod_name);
  const pagecount = parsePagecount($, page);
  return {
    page,
    pagecount,
    limit: 72,
    total: 72 * pagecount,
    list: videos
  };
}
async function detail(inReq, _outResp) {
  const ids = !Array.isArray(inReq.body.id) ? [inReq.body.id] : inReq.body.id;
  const videos = [];
  for (const id of ids) {
    try {
      const html = await request(inReq.server, id);
      const $ = load(html);
      const vod = {
        vod_id: id,
        vod_name: $(".page-title").first().text().trim(),
        vod_pic: $(".mobile-play .lazyload").first().attr("data-src") || $(".mobile-play img").first().attr("data-src") || $(".mobile-play img").first().attr("src"),
        vod_remarks: $('.video-info-itemtitle:contains("备注")').next(".video-info-item").first().text().trim() || ""
      };
      $(".video-info-itemtitle").each((_, item) => {
        const key = $(item).text();
        const value = $(item).next().find("a").map((_2, el) => $(el).text().trim()).get().filter(Boolean).join(", ");
        if (key.includes("剧情")) {
          vod.vod_content = $(item).next().find("p").text().trim();
        } else if (key.includes("导演")) {
          vod.vod_director = value.trim();
        } else if (key.includes("主演")) {
          vod.vod_actor = value.trim();
        }
      });
      const shareUrls = $(".module-row-info p").map((_, p) => $(p).text().trim()).get().filter(Boolean);
      const mainTypes = $(".video-info-aux a").map(
        (_, a) => String($(a).attr("href") || "").match(/\/vod\/type\/id\/(\d+)\.html(?:[?#]|$)/)?.[1]
      ).get();
      const isMovie = mainTypes.length === 1 && mainTypes[0] === "1";
      const vodFromUrl = await panDetail(shareUrls, inReq, {
        mediaType: isMovie ? "movie" : "unknown",
        title: vod.vod_name
      });
      if (vodFromUrl) {
        vod.vod_play_from = vodFromUrl.froms;
        vod.vod_play_url = vodFromUrl.urls;
        vod.vod_links = vodFromUrl.links;
      }
      videos.push(vod);
    } catch (e) {
      console.error("duoduo detail fetch failed", id, e);
    }
  }
  return {
    list: videos
  };
}
async function search(inReq, _outResp) {
  const pg = inReq.body.page;
  const wd = inReq.body.wd;
  let page = parseInt(pg, 10);
  if (!page || page < 1) page = 1;
  const wdEnc = encodeURIComponent(wd || "");
  const candidateUrls = [
    `/index.php/vod/search/page/${page}/wd/${wdEnc}.html`,
    `/index.php/vod/search/wd/${wdEnc}.html`,
    `/index.php/vod/search.html?wd=${wdEnc}&page=${page}`
  ];
  for (const reqUrl of candidateUrls) {
    try {
      const html = await request(inReq.server, reqUrl);
      const $ = load(html);
      const videos = $(".module-search-item").map((_, div) => {
        const serial = $(div).find(".video-serial");
        const img = $(div).find(".module-item-pic > img");
        return {
          vod_id: serial.attr("href"),
          vod_name: serial.attr("title"),
          vod_pic: img.attr("data-src") || img.attr("src"),
          vod_remarks: serial.text()
        };
      }).get().filter((v) => v.vod_id && v.vod_name);
      if (videos.length > 0) {
        return {
          page,
          pagecount: videos.length < 10 ? page : page + 1,
          list: videos
        };
      }
    } catch (e) {
    }
  }
  return {
    page,
    pagecount: page,
    list: []
  };
}
var duoduo_default = {
  meta: {
    key: "duoduo",
    name: "多多",
    type: 3
  },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.post("/search", search);
    fastify.get("/proxy/:site/:what/:flag/:shareId/:fileId/:end", proxy);
  },
  check: getCache
};
export {
  duoduo_default as default
};
