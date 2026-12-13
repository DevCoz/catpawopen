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
var DEFAULT_URL = "https://ani.girigirilove.com";
function normalizeUrl(value) {
  let text = String(value || "").trim();
  if (!text) return DEFAULT_URL;
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`;
  try {
    const url = new URL(text);
    return ["http:", "https:"].includes(url.protocol) && url.hostname ? url.origin : DEFAULT_URL;
  } catch {
    return DEFAULT_URL;
  }
}
var getUrlCache = async (server) => {
  const obj = await server.db.getObjectDefault("/girigiri", {});
  return normalizeUrl(obj?.url || DEFAULT_URL);
};
var SITE = {
  name: "girigiri爱动漫",
  ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
  timeout: 15e3
};
var UA = SITE.ua;
var PAGE_LIMIT = 48;
function stripTags(html) {
  return String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
}
function absolutize(url, host) {
  const value = String(url || "").trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  try {
    return new URL(value, `${host}/`).href;
  } catch (_) {
    return "";
  }
}
function relocateSiteUrl(url, host) {
  const value = String(url || "").trim();
  if (!value) return "";
  try {
    const target = /^https?:\/\//i.test(value) ? new URL(value) : new URL(value, `${host}/`);
    return new URL(`${target.pathname}${target.search}${target.hash}`, `${host}/`).href;
  } catch (_) {
    return absolutize(value, host);
  }
}
function encodeMeta(obj) {
  try {
    return Buffer.from(JSON.stringify(obj || {}), "utf8").toString("base64");
  } catch (_) {
    return "";
  }
}
function decodeMeta(str) {
  try {
    return JSON.parse(Buffer.from(str || "", "base64").toString("utf8"));
  } catch (_) {
    return {};
  }
}
function dedupeByVodId(list) {
  const seen = new Set();
  const result = [];
  for (const item of list || []) {
    const key = item?.vod_id;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}
function decodePlayerUrl(encoded) {
  try {
    const first = Buffer.from(encoded || "", "base64").toString("utf8");
    return decodeURIComponent(first);
  } catch (_) {
    return encoded || "";
  }
}
async function requestText(host, url, options = {}) {
  const targetUrl = /^https?:\/\//i.test(url) ? url : absolutize(url, host);
  const resp = await req_default({
    url: targetUrl,
    method: options.method || "get",
    data: options.data,
    timeout: options.timeout || SITE.timeout,
    responseType: "text",
    transformResponse: [(data) => data],
    validateStatus: () => true,
    headers: {
      "User-Agent": UA,
      Referer: options.referer || host + "/",
      "Accept-Language": "zh-CN,zh;q=0.9",
      ...options.headers || {}
    }
  });
  if (resp.status < 200 || resp.status >= 300) throw new Error(`HTTP ${resp.status}`);
  return String(resp.data || "");
}
async function requestJson(host, url, options = {}) {
  const targetUrl = /^https?:\/\//i.test(url) ? url : absolutize(url, host);
  const resp = await req_default.get(targetUrl, {
    timeout: options.timeout || SITE.timeout,
    validateStatus: () => true,
    headers: {
      "User-Agent": UA,
      Referer: options.referer || host + "/",
      "Accept-Language": "zh-CN,zh;q=0.9",
      ...options.headers || {}
    }
  });
  if (resp.status < 200 || resp.status >= 300) throw new Error(`HTTP ${resp.status}`);
  return resp.data;
}
function extractCards(html, host) {
  const results = [];
  const blocks = html.match(/<div class="public-list-box public-pic-b">[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/g) || [];
  for (const block of blocks) {
    const href = (block.match(/class="public-list-exp"[^>]*href="([^"]+)"/) || [])[1] || "";
    const title = (block.match(/class="public-list-exp"[^>]*title="([^"]+)"/) || [])[1] || (block.match(/class="time-title[^"]*"[^>]*title="([^"]+)"/) || [])[1] || "";
    const pic = (block.match(/data-src="([^"]+)"/) || [])[1] || (block.match(/src="([^"]+)"/) || [])[1] || "";
    const remarks = (block.match(/<span class="public-list-prb[^>]*>([\s\S]*?)<\/span>/) || [])[1] || "";
    if (!href || !title) continue;
    results.push({
      vod_id: href,
      vod_name: stripTags(title),
      vod_pic: absolutize(pic, host),
      vod_remarks: stripTags(remarks)
    });
  }
  return results;
}
function parseHomeSlides(html, host) {
  const list = [];
  const reg = /<div class="slide-time-bj swiper-slide"><a href="([^"]+)">[\s\S]*?data-background="([^"]+)"[\s\S]*?<span>([^<]+)<\/span>[\s\S]*?<h3 class="slide-info-title hide">([^<]+)<\/h3>[\s\S]*?<div class="slide-info hide2">([\s\S]*?)<\/div>/g;
  let m;
  while ((m = reg.exec(html)) !== null) {
    list.push({
      vod_id: m[1],
      vod_name: stripTags(m[4]),
      vod_pic: absolutize(m[2], host),
      vod_remarks: stripTags(m[3]),
      vod_content: stripTags(m[5])
    });
  }
  return list;
}
function parseHomeSection(html, title, host) {
  const escapedTitle = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = html.match(new RegExp(`<h4 class="title-h cor4">${escapedTitle}</h4>[\\s\\S]*?<div class="flex wrap border-box public-r(?: hide-b-2)? diy-center1 mask2">([\\s\\S]*?)</div></div></div>`));
  if (!match) return [];
  return extractCards(match[1], host);
}
var CLASSES = [
  { type_id: "2", type_name: "日番" },
  { type_id: "3", type_name: "美番" },
  { type_id: "21", type_name: "劇場版" },
  { type_id: "20", type_name: "真人番劇" },
  { type_id: "24", type_name: "BD副音軌" },
  { type_id: "26", type_name: "演唱會&周邊活動&其他" }
];
var ALL = { n: "全部", v: "" };
var SORT_FILTER = { key: "by", name: "", init: "time", value: [{ n: "按最新", v: "time" }, { n: "按最热", v: "hits" }, { n: "按评分", v: "score" }] };
var MONTH_FILTER = { key: "month", name: "", init: "", value: [ALL, { n: "一月", v: "一月" }, { n: "四月", v: "四月" }, { n: "七月", v: "七月" }, { n: "十月", v: "十月" }] };
var YEAR_FILTER = { key: "year", name: "", init: "", value: (() => {
  const arr = [ALL];
  for (let y = 2026; y >= 2001; y--) arr.push({ n: String(y), v: String(y) });
  arr.push({ n: "2000至90年代", v: "2000至90年代" });
  return arr;
})() };
var FILTERS = {
  "2": [
    { key: "class", name: "", init: "", value: [ALL, ...["喜剧", "爱情", "恐怖", "动作", "科幻", "剧情", "战争", "奇幻", "冒险", "悬疑", "校园", "后宫", "热血", "运动", "职场", "百合", "乙女", "机甲", "日常", "魔法少女", "异世界", "爱抖露", "音乐", "萌"].map((n) => ({ n, v: n }))] },
    MONTH_FILTER,
    YEAR_FILTER,
    { key: "lang", name: "", init: "", value: [ALL, { n: "日语", v: "日语" }, { n: "国语", v: "国语" }] },
    { key: "version", name: "", init: "", value: [ALL, { n: "TV番", v: "TV番" }, { n: "泡面番", v: "泡面番" }, { n: "OVA", v: "OVA" }] },
    { key: "state", name: "", init: "", value: [ALL, { n: "小说改", v: "小说改" }, { n: "漫画改", v: "漫画改" }, { n: "游戏改", v: "游戏改" }, { n: "原创", v: "原创" }] },
    SORT_FILTER
  ],
  "3": [
    { key: "class", name: "", init: "", value: [ALL, ...["搞笑", "爱情", "恐怖", "动作", "科幻", "剧情", "战争", "奇幻", "冒险", "悬疑", "校园", "后宫", "热血", "运动"].map((n) => ({ n, v: n }))] },
    MONTH_FILTER,
    YEAR_FILTER,
    { key: "lang", name: "", init: "", value: [ALL, { n: "国语", v: "国语" }, { n: "英语", v: "英语" }] },
    SORT_FILTER
  ],
  "21": [
    { key: "class", name: "", init: "", value: [ALL, ...["喜剧", "爱情", "恐怖", "动作", "科幻", "剧情", "战争", "奇幻", "冒险", "悬疑", "校园", "后宫", "热血", "运动", "百合", "耽美", "机甲", "日常", "魔法少女", "异世界", "爱抖露", "音乐"].map((n) => ({ n, v: n }))] },
    MONTH_FILTER,
    YEAR_FILTER,
    { key: "lang", name: "", init: "", value: [ALL, { n: "日语", v: "日语" }, { n: "中文", v: "中文" }, { n: "英语", v: "英语" }] },
    SORT_FILTER
  ],
  "20": [
    { key: "class", name: "", init: "", value: [ALL, ...["喜剧", "爱情", "恐怖", "动作", "科幻", "剧情", "战争", "奇幻", "冒险", "悬疑", "校园", "后宫", "热血", "运动", "职场", "百合", "乙女", "机甲", "日常", "魔法少女", "异世界", "爱抖露", "音乐", "萌", "纪录片"].map((n) => ({ n, v: n }))] },
    MONTH_FILTER,
    YEAR_FILTER,
    { key: "lang", name: "", init: "", value: [ALL, { n: "日语", v: "日语" }, { n: "英语", v: "英语" }, { n: "泰语", v: "泰语" }] },
    SORT_FILTER
  ],
  "24": [
    { key: "class", name: "", init: "", value: [ALL, ...["喜剧", "爱情", "恐怖", "动作", "科幻", "剧情", "战争", "奇幻", "冒险", "悬疑", "校园", "后宫", "热血", "运动", "百合", "乙女", "机甲", "日常", "魔法少女", "异世界", "爱抖露", "音乐"].map((n) => ({ n, v: n }))] },
    MONTH_FILTER,
    YEAR_FILTER,
    SORT_FILTER
  ],
  "26": [
    { key: "class", name: "", init: "", value: [ALL, { n: "演唱会", v: "演唱会" }, { n: "周边活动", v: "周边活动" }, { n: "其他", v: "其他" }] },
    MONTH_FILTER,
    YEAR_FILTER,
    SORT_FILTER
  ]
};
function buildCategoryUrl(host, tid, page, extend = {}) {
  const id = tid || "2";
  const e = (v) => encodeURIComponent(v || "");
  const by = extend.by || "";
  const cls = extend.class || "";
  const month = extend.month || "";
  const year = extend.year || "";
  const version = extend.version || "";
  const state = extend.state || "";
  const lang = extend.lang || "";
  const pg = page > 1 ? String(page) : "";
  let path = `/show/${id}-${e(month)}-${e(by)}-${e(cls)}-${e(lang)}----${pg}-${e(state)}--${e(year)}/`;
  if (version) path += `version/${e(version)}/`;
  return host + path;
}
function buildPlayHeaders(host, referer, extra = {}) {
  return {
    "User-Agent": UA,
    Referer: referer || host + "/",
    Origin: host,
    ...extra
  };
}
async function init(_inReq, _outResp) {
  return {};
}
async function home(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  try {
    const homeHtml = await requestText(host, host + "/");
    const list = dedupeByVodId([
      ...parseHomeSlides(homeHtml, host),
      ...parseHomeSection(homeHtml, "最近大家在看", host),
      ...parseHomeSection(homeHtml, "或许你感兴趣？", host),
      ...parseHomeSection(homeHtml, "日番", host),
      ...parseHomeSection(homeHtml, "剧场版", host)
    ]).slice(0, 40);
    return { class: CLASSES, filters: FILTERS, list };
  } catch (error) {
    console.error("girigiri home failed:", error.message);
    return { class: CLASSES, filters: FILTERS, list: [] };
  }
}
async function category(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const tid = String(inReq.body?.id || inReq.body?.tid || "2");
  const page = Math.max(1, Number(inReq.body?.page || 1));
  const extend = { ...inReq.body?.filters || {} };
  const url = buildCategoryUrl(host, tid, page, extend);
  try {
    const html = await requestText(host, url);
    const list = extractCards(html, host);
    if (!list.length) {
      return { list: [], page, pagecount: page, limit: PAGE_LIMIT, total: 0 };
    }
    const nextPatterns = [
      `--------${page + 1}---/`,
      `-${page + 1}---/`
    ];
    const hasNext = nextPatterns.some((p) => html.includes(p));
    return {
      list,
      page,
      pagecount: hasNext ? page + 1 : page,
      limit: PAGE_LIMIT,
      total: page * PAGE_LIMIT + (hasNext ? PAGE_LIMIT : list.length)
    };
  } catch (error) {
    console.error("girigiri category failed:", error.message);
    return { list: [], page, pagecount: page, limit: PAGE_LIMIT, total: 0 };
  }
}
async function search(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const wd = String(inReq.body?.wd || "").trim();
  if (!wd) return { list: [] };
  try {
    const url = `${host}/index.php/ajax/suggest?mid=1&wd=${encodeURIComponent(wd)}`;
    const data = await requestJson(host, url, {
      headers: {
        "X-Requested-With": "XMLHttpRequest",
        Referer: `${host}/search/-------------/`
      }
    });
    return {
      list: (data?.list || []).map((item) => ({
        vod_id: `/GV${item.id}/`,
        vod_name: item.name || "",
        vod_pic: absolutize(item.pic || "", host),
        vod_remarks: ""
      }))
    };
  } catch (error) {
    console.error("girigiri search failed:", error.message);
    return { list: [] };
  }
}
async function detail(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const bodyId = inReq.body?.id;
  const ids = (Array.isArray(bodyId) ? bodyId : String(bodyId || "").split(",")).map((item) => String(item || "").trim()).filter(Boolean);
  const list = [];
  for (const rawId of ids) {
    const url = relocateSiteUrl(rawId, host);
    if (!url) continue;
    try {
      const html = await requestText(host, url);
      const title = stripTags((html.match(/<title>(.*?)<\//i) || [])[1] || "").replace(/_.*$/, "");
      const pic = absolutize((html.match(/<img[^>]+data-src="([^"]+\.webp)"/) || [])[1] || "", host);
      const content = stripTags((html.match(/<div id="height_limit" class="text cor3">([\s\S]*?)<\/div>/) || [])[1] || "");
      const remarks = stripTags((html.match(/<p>([^<]*?(?:更新|點|支持杜比)[^<]*?)<\/p>/) || [])[1] || "");
      const year = (html.match(/20\d{2}/) || [])[0] || "";
      const playTabs = [];
      const tabReg = /<a class="swiper-slide"[^>]*>[\s\S]*?&nbsp;([^<]+)<span class="badge">(\d+)<\/span><\/a>/g;
      let tabMatch;
      while ((tabMatch = tabReg.exec(html)) !== null) {
        playTabs.push({ name: stripTags(tabMatch[1]), count: Number(tabMatch[2] || 0) });
      }
      const anthologyMatch = html.match(/<div class="anthology wow[\s\S]*?<script>\$\("\.anthology-tab a"\)\.eq\(0\)/);
      const anthologyHtml = anthologyMatch ? anthologyMatch[0] : "";
      const playLists = [];
      const boxReg = /<div class="anthology-list-box[^>]*>([\s\S]*?)<\/div><\/div>/g;
      let boxMatch;
      while ((boxMatch = boxReg.exec(anthologyHtml)) !== null) {
        const episodes = [];
        const epReg = /href="([^"]*\/play[^\"]+)"[^>]*>([^<]+)<\/a>/g;
        let epMatch;
        while ((epMatch = epReg.exec(boxMatch[1])) !== null) {
          const epName = stripTags(epMatch[2]);
          const epPlayUrl = epMatch[1];
          if (!epPlayUrl.includes("/play")) continue;
          episodes.push({
            name: epName,
            playId: encodeMeta({ playUrl: epPlayUrl, epName, vodName: title, referer: url })
          });
        }
        if (episodes.length) playLists.push(episodes);
      }
      if (!playLists.length) {
        const episodes = [];
        const epReg = /href="([^"]*\/play[^\"]+)"[^>]*>([^<]+)<\/a>/g;
        let epMatch;
        while ((epMatch = epReg.exec(anthologyHtml || html)) !== null) {
          const epPlayUrl = epMatch[1];
          if (!epPlayUrl.includes("/play")) continue;
          const epName = stripTags(epMatch[2]);
          episodes.push({
            name: epName,
            playId: encodeMeta({ playUrl: epPlayUrl, epName, vodName: title, referer: url })
          });
        }
        if (episodes.length) playLists.push(episodes);
      }
      const playFrom = [];
      const playUrl = [];
      for (let i = 0; i < playLists.length; i += 1) {
        const lineName = playTabs[i]?.name || `线路${i + 1}`;
        const epUrls = playLists[i].map((ep) => `${ep.name}$${ep.playId}`);
        playFrom.push(lineName);
        playUrl.push(epUrls.join("#"));
      }
      list.push({
        vod_id: rawId,
        vod_name: title,
        vod_pic: pic,
        vod_remarks: remarks,
        vod_content: content,
        vod_director: "",
        vod_actor: "",
        vod_year: year,
        vod_play_from: playFrom.join("$$$"),
        vod_play_url: playUrl.join("$$$")
      });
    } catch (error) {
      console.error("girigiri detail failed:", rawId, error.message);
    }
  }
  return { list };
}
async function play(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const rawPlayId = String(inReq.body?.id || "").trim();
  const meta = decodeMeta(rawPlayId);
  const playPath = meta.playUrl || rawPlayId || "";
  const referer = relocateSiteUrl(meta.referer || "/", host);
  const url = relocateSiteUrl(playPath, host);
  try {
    const html = await requestText(host, url, {
      referer: referer || host + "/",
      headers: {
        Origin: host,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
      }
    });
    const playerMatch = html.match(/var\s+player_aaaa\s*=\s*(\{[\s\S]*?\})<\/script>/);
    if (!playerMatch) throw new Error("player_aaaa not found");
    const player = JSON.parse(playerMatch[1]);
    let playUrl = player.url || "";
    if (player.encrypt === 2) playUrl = decodePlayerUrl(playUrl);
    else if (player.encrypt === 1) playUrl = decodeURIComponent(playUrl);
    let finalUrl = playUrl;
    if (!/^https?:\/\//i.test(finalUrl)) finalUrl = absolutize(finalUrl, host);
    const videoOrigin = new URL(finalUrl).origin;
    const headerReferer = videoOrigin === host ? referer || host + "/" : videoOrigin + "/";
    return {
      parse: 0,
      url: finalUrl,
      header: buildPlayHeaders(host, headerReferer)
    };
  } catch (error) {
    console.error("girigiri play failed:", error.message);
    return {
      parse: 0,
      url,
      header: buildPlayHeaders(host, host + "/")
    };
  }
}
var girigiri_default = {
  meta: {
    key: "girigiri",
    name: "爱动漫",
    type: 3
  },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.post("/search", search);
  },
  check: getUrlCache
};
export {
  girigiri_default as default
};
