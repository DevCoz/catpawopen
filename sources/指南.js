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
import { load } from "cheerio";
import { ua, init, detail as panDetail, proxy, play } from "@catpaw/pan";
var defaultUrl = "https://4kzn.cc";
function normalizeUrl(value) {
  const text = String(value || "").trim();
  if (!text) return defaultUrl;
  try {
    const url = new URL(text.includes("://") ? text : `https://${text}`);
    return ["http:", "https:"].includes(url.protocol) && url.hostname ? url.origin : defaultUrl;
  } catch {
    return defaultUrl;
  }
}
var getUrlCache = async (server) => {
  const obj = await server.db.getObjectDefault("/4kzn", {});
  return normalizeUrl(obj?.url || server.config["4kzn"]?.url || defaultUrl);
};
var BASE_HEADERS = {
  "User-Agent": ua,
  "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8"
};
function getHeaders(host) {
  return {
    ...BASE_HEADERS,
    Referer: `${host}/`
  };
}
var BY_FILTER = {
  key: "by",
  name: "",
  init: "date",
  value: [
    { n: "发布", v: "date" },
    { n: "更新", v: "modified" },
    { n: "浏览", v: "views" },
    { n: "点赞", v: "like" }
  ]
};
var CLASS_LIST = [
  { type_id: "books/zuixin", type_name: "影视" },
  { type_id: "books/top250", type_name: "TOP250" },
  { type_id: "books/juji", type_name: "剧集" },
  { type_id: "books/dianying", type_name: "电影" },
  { type_id: "books/xiliehj", type_name: "系列合集" },
  { type_id: "books/manwei", type_name: "漫威电影系列合集" },
  { type_id: "books/mztkn", type_name: "名侦探柯南剧场版合集" },
  { type_id: "books/hanniba", type_name: "汉尼拔合集" }
];
var FILTERS = {};
for (const c of CLASS_LIST) {
  FILTERS[c.type_id] = [BY_FILTER];
}
FILTERS["books/juji"] = [
  {
    key: "class",
    name: "",
    init: "",
    value: [
      { n: "全部", v: "" },
      { n: "剧情", v: "juq" },
      { n: "惊悚", v: "jings" },
      { n: "犯罪", v: "fanzuii" },
      { n: "动作", v: "jjdongzuo" },
      { n: "历史", v: "jjlishi" },
      { n: "战争", v: "jjzhanzheng" },
      { n: "冒险", v: "jjmaoxian" },
      { n: "古装", v: "古装" },
      { n: "爱情", v: "爱情" },
      { n: "喜剧", v: "喜剧" },
      { n: "最新", v: "zuixin-juji" },
      { n: "科幻", v: "科幻" },
      { n: "悬疑", v: "悬疑" },
      { n: "奇幻", v: "奇幻" },
      { n: "家庭", v: "家庭" },
      { n: "恐怖", v: "恐怖" },
      { n: "西部", v: "西部" },
      { n: "动画", v: "动画" }
    ]
  },
  BY_FILTER
];
FILTERS["books/dianying"] = [
  {
    key: "class",
    name: "",
    init: "",
    value: [
      { n: "全部", v: "" },
      { n: "喜剧", v: "xiju" },
      { n: "爱情", v: "aiqing" },
      { n: "剧情", v: "juqing" },
      { n: "悬疑", v: "xuanyi" },
      { n: "传记", v: "zhuanji" },
      { n: "动作", v: "dongzuo" },
      { n: "科幻", v: "kehuan" },
      { n: "犯罪", v: "fanzui" },
      { n: "奇幻", v: "qihuan" },
      { n: "冒险", v: "maoxian" },
      { n: "家庭", v: "jiating" },
      { n: "运动", v: "yundong" },
      { n: "歌舞", v: "gewu" },
      { n: "战争", v: "zhanzheng" },
      { n: "惊悚", v: "jingsong" },
      { n: "西部", v: "xibu" },
      { n: "动画", v: "donghua" },
      { n: "灾难", v: "zainan" },
      { n: "恐怖", v: "kongbu" },
      { n: "历史", v: "lishi" },
      { n: "音乐", v: "yinyue" },
      { n: "同性", v: "tongxing" },
      { n: "纪录片", v: "jilupian" },
      { n: "古装", v: "guzhuang" },
      { n: "儿童", v: "ertong" },
      { n: "武侠", v: "武侠" }
    ]
  },
  BY_FILTER
];
async function request(reqUrl, host) {
  const resp = await req_default.get(reqUrl, { headers: getHeaders(host) });
  return resp.data;
}
function absUrl(url, host) {
  const value = String(url || "").trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("//")) return `https:${value}`;
  if (value.startsWith("/")) return `${host}${value}`;
  return `${host}/${value.replace(/^\/+/, "")}`;
}
function cleanText(text) {
  return String(text || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
}
function extractItems(html, host) {
  const $ = load(html);
  const list = [];
  const seen = new Set();
  $("article.posts-item").each((_, el) => {
    const a = $(el).find('a.item-image, h3.item-title a, a[target="_blank"]').first();
    const href = absUrl(a.attr("href") || "", host);
    const title = cleanText(
      $(el).find(".item-title a").first().text() || a.text() || $(el).attr("data-title") || ""
    );
    if (!href || !title || seen.has(href)) return;
    seen.add(href);
    const img = absUrl(
      $(el).find("img").first().attr("data-src") || $(el).find("img").first().attr("src") || "",
      host
    );
    const desc = cleanText(
      $(el).find(".line1.text-muted.text-xs, .book-info, .item-desc, .sub-title").first().text()
    );
    list.push({
      vod_id: href,
      vod_name: title,
      vod_pic: img,
      vod_remarks: desc
    });
  });
  return list;
}
function extractPager(html) {
  const pagecountMatch = html.match(/\/books\/[^"']+\/page\/(\d+)/g);
  const pages = pagecountMatch ? pagecountMatch.map((s) => Number((s.match(/(\d+)$/) || [0, 1])[1] || 1)) : [];
  const maxPage = pages.length ? Math.max(...pages) : 1;
  const hasNext = /class="next-page[^>]*>\s*<a[^>]*href="[^"]+\/page\/\d+"/i.test(html);
  return { pagecount: Math.max(maxPage, hasNext ? maxPage + 1 : 1) };
}
async function home(_inReq, _outResp) {
  return { class: CLASS_LIST, filters: FILTERS };
}
async function category(inReq, _outResp) {
  try {
    const host = await getUrlCache(inReq.server);
    const tid = String(inReq.body.id || "books/zuixin").replace(/^\/+/, "");
    const pg = inReq.body.page;
    const extend = inReq.body.filters || {};
    let page = parseInt(pg, 10);
    if (!page || page < 1) page = 1;
    let path = tid;
    if (extend.class) {
      path = `books/${encodeURIComponent(extend.class)}`;
    }
    let url = page > 1 ? `${host}/${path}/page/${page}` : `${host}/${path}`;
    if (extend.by) {
      url += `?orderby=${extend.by}`;
    }
    const html = await request(url, host);
    const list = extractItems(html, host);
    const { pagecount } = extractPager(html);
    return { page, pagecount, limit: 72, total: pagecount * Math.max(list.length, 1), list };
  } catch (e) {
    console.error("[4kzn][category]", e.message);
    return { page: 1, pagecount: 0, limit: 72, total: 0, list: [] };
  }
}
async function detail(inReq, _outResp) {
  try {
    const host = await getUrlCache(inReq.server);
    const id = String(inReq.body.id || "").trim();
    if (!id) return { list: [] };
    const detailUrl = /^https?:\/\//i.test(id) ? id : absUrl(id, host);
    const html = await request(detailUrl, host);
    const $ = load(html);
    const title = cleanText($("h1, h2, .book-title").first().text()) || cleanText($("meta[property='og:title']").attr("content") || "");
    const pic = absUrl(
      $('.book-cover img, meta[property="og:image"]').first().attr("data-src") || $('.book-cover img, meta[property="og:image"]').first().attr("content") || $(".book-cover img").first().attr("src") || "",
      host
    );
    const desc = cleanText(
      $("meta[name='description']").attr("content") || $(".panel-body.single").text()
    );
    const shareLinks = [];
    const seenLinks = new Set();
    const linkSelector = [
      ".site-go a[target='_blank']",
      "a[target='_blank'][href*='pan.quark.cn']",
      "a[href*='quark.cn']",
      "a[href*='uc.cn']",
      "a[href*='aliyundrive.com']",
      "a[href*='115.com']"
    ].join(", ");
    $(linkSelector).each((_, el) => {
      const href = absUrl($(el).attr("href") || "", host);
      if (!href || seenLinks.has(href)) return;
      seenLinks.add(href);
      shareLinks.push(href);
    });
    if (!shareLinks.length) {
      const fallbackLink = $(
        "a.external[href*='pan.quark.cn'], a[href*='pan.quark.cn'], a[href*='quark.cn']"
      ).first();
      const href = absUrl(fallbackLink.attr("href") || "", host);
      if (href) shareLinks.push(href);
    }
    const vod = {
      vod_id: detailUrl,
      vod_name: title,
      vod_pic: pic,
      vod_content: desc
    };
    if (shareLinks.length) {
      const vodFromUrl = await panDetail(shareLinks, inReq);
      if (vodFromUrl?.froms && vodFromUrl?.urls) {
        vod.vod_play_from = vodFromUrl.froms;
        vod.vod_play_url = vodFromUrl.urls;
        vod.vod_links = vodFromUrl.links;
      }
    }
    return { list: [vod] };
  } catch (e) {
    console.error("[4kzn][detail]", e.message);
    return { list: [] };
  }
}
async function search(inReq, _outResp) {
  try {
    const host = await getUrlCache(inReq.server);
    const wd = inReq.body.wd;
    const pg = inReq.body.page;
    let page = parseInt(pg, 10);
    if (!page || page < 1) page = 1;
    if (!wd) return { page, pagecount: 0, limit: 72, total: 0, list: [] };
    const url = `${host}/?s=${encodeURIComponent(wd)}`;
    const html = await request(url, host);
    let list = extractItems(html, host);
    if (!list.length) {
      const $ = load(html);
      list = [];
      $("a[href*='/book/'], a[href*='/sites/']").each((_, el) => {
        const a = $(el);
        const href = absUrl(a.attr("href") || "", host);
        const title = cleanText(a.text());
        if (!href || !title) return;
        if (!title.includes(wd)) return;
        list.push({ vod_id: href, vod_name: title, vod_pic: "", vod_remarks: "" });
      });
    }
    return { page, pagecount: 1, limit: 72, total: list.length, list };
  } catch (e) {
    console.error("[4kzn][search]", e.message);
    return { page: 1, pagecount: 0, limit: 72, total: 0, list: [] };
  }
}
var kzn_default = {
  meta: {
    key: "4kzn",
    name: "指南",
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
  }
};
export {
  kzn_default as default
};
