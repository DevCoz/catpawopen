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
import { load as load2 } from "cheerio";
import { ua, init as panInit, detail as panDetail, proxy, play as panPlay } from "@catpaw/pan";
import { load } from "cheerio";
var DEFAULT_URL = "https://www.rrdynb.com";
var CAPTCHA_TTL_MS = 5 * 60 * 1e3;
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
var readSettings = (server) => server.db.getObjectDefault("/rrdyw", {});
var siteConfig = (obj) => ({
  url: normalizeUrl(obj?.url || DEFAULT_URL),
  cookie: String(obj?.cookie || "").trim()
});
var getSiteCache = async (server) => siteConfig(await readSettings(server));
var getUrlCache = async (server) => (await getSiteCache(server)).url;
var PAGE_SIZE = 10;
var DETAIL_PATH_RE = /\/(?:movie|dianshiju|zongyi|dongman)\/\d{4}\/\d{4}\/\d+\.html$/i;
var PAN_URL_RE = /https?:\/\/(?:pan\.quark\.cn|drive\.uc\.cn|www\.uc\.cn|pan\.baidu\.com|pan\.xunlei\.com|www\.aliyundrive\.com|www\.alipan\.com|115\.com|anxia\.com|www\.123pan\.com|www\.123865\.com|www\.123684\.com)[^\s\"'<>，。；、)）\]}】]+/gi;
var classes = [
  { type_id: "2", type_name: "电影" },
  { type_id: "6", type_name: "电视剧" },
  { type_id: "10", type_name: "老电影" },
  { type_id: "13", type_name: "动漫" }
];
var classIds = new Set(classes.map((item) => item.type_id));
var categoryPaths = {
  "2": "movie",
  "6": "dianshiju",
  "10": "zongyi",
  "13": "dongman"
};
function trim(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}
function normalizeHtml(value) {
  let html = String(value || "");
  const normalized = html.trim();
  if (normalized.startsWith('"') && normalized.endsWith('"')) {
    try {
      const parsed = JSON.parse(normalized);
      if (typeof parsed === "string") html = parsed;
    } catch (_) {
    }
  }
  return html;
}
function absUrl(value, base) {
  const url = trim(value);
  if (!url) return "";
  try {
    const parsed = new URL(url, base);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : "";
  } catch (_) {
    return "";
  }
}
function parseVodTitle(value) {
  const raw = trim(value).replace(/\s*免费电影下载\s*$/i, "");
  return trim(raw.match(/^《([^》]+)》/)?.[1] || raw);
}
function isDetailUrl(url, host) {
  try {
    const parsed = new URL(url, host);
    if (parsed.origin !== new URL(host).origin) return false;
    const isLegacyView = parsed.pathname.toLowerCase() === "/plus/view.php" && /^\d+$/.test(parsed.searchParams.get("aid") || "");
    return DETAIL_PATH_RE.test(parsed.pathname) || isLegacyView;
  } catch (_) {
    return false;
  }
}
function parseList(html, host) {
  const $ = load2(normalizeHtml(html));
  const list = [];
  const seen = new Set();
  $("#movielist > li, .list li.pure-g.shadow").each((_, element) => {
    const item = $(element);
    const anchor = item.find("h2 a[href], a[title][href]").first();
    const vodId = absUrl(anchor.attr("href"), host);
    if (!vodId || !isDetailUrl(vodId, host) || seen.has(vodId)) return;
    const titleNode = anchor.clone();
    titleNode.children().remove();
    const title = parseVodTitle(anchor.attr("title") || titleNode.text());
    if (!title) return;
    const image = item.find("img").first();
    seen.add(vodId);
    list.push({
      vod_id: vodId,
      vod_name: title,
      vod_pic: absUrl(image.attr("data-original") || image.attr("data-src") || image.attr("src"), host)
    });
  });
  return { $, list };
}
function parsePageInfo($, currentPage) {
  let pagecount = currentPage;
  let total = 0;
  $("a[href]").each((_, element) => {
    const href = $(element).attr("href") || "";
    const page = Number.parseInt(
      href.match(/[?&]PageNo=(\d+)/i)?.[1] || href.match(/list_\d+_(\d+)\.html/i)?.[1] || "",
      10
    );
    const resultCount = Number.parseInt(href.match(/[?&]TotalResult=(\d+)/i)?.[1] || "", 10);
    if (Number.isFinite(page)) pagecount = Math.max(pagecount, page);
    if (Number.isFinite(resultCount)) total = Math.max(total, resultCount);
  });
  return { pagecount, total };
}
function collectPanUrls(content) {
  const urls = new Set();
  const html = String(content || "").replace(/&amp;/g, "&");
  for (const match of html.match(PAN_URL_RE) || []) {
    urls.add(match.replace(/[.,;]+$/, ""));
  }
  return [...urls];
}
function panLinkName(url, index) {
  const host = new URL(url).hostname.toLowerCase();
  if (host.includes("quark")) return "夸克网盘";
  if (host.includes("baidu")) return "百度网盘";
  if (host.includes("xunlei")) return "迅雷云盘";
  if (host.includes("aliyundrive") || host.includes("alipan")) return "阿里云盘";
  if (host.includes("uc.cn")) return "UC网盘";
  if (host.includes("115.com")) return "115网盘";
  if (/123(?:pan|865|684)/.test(host)) return "123网盘";
  return `网盘链接${index + 1}`;
}
function categoryUrl(typeId, page, host) {
  const selectedTypeId = classIds.has(typeId) ? typeId : classes[0].type_id;
  const path = categoryPaths[selectedTypeId];
  const pathname = page > 1 ? `/${path}/list_${selectedTypeId}_${page}.html` : `/${path}/`;
  return new URL(pathname, host).toString();
}
async function request(url, cookie = "") {
  const referer = `${new URL(url).origin}/`;
  const response = await req_default.get(url, {
    headers: {
      "User-Agent": ua,
      "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
      Referer: referer,
      ...cookie ? { Cookie: cookie } : {}
    },
    maxRedirects: 5,
    validateStatus: () => true
  });
  const status = Number(response.status || 200);
  if (status >= 400) {
    throw new Error(`上游请求失败: HTTP ${status}`);
  }
  return { html: normalizeHtml(response.data) };
}
async function attachPanPlay(vod, panUrls, inReq) {
  if (!panUrls.length) return;
  vod.vod_links = panUrls.map((url, index) => ({ name: panLinkName(url, index), url }));
  if (!Array.isArray(globalThis.Pans) || globalThis.Pans.length === 0) return;
  try {
    const parsed = await panDetail(panUrls, inReq);
    if (!parsed?.froms || !parsed?.urls) return;
    vod.vod_play_from = parsed.froms;
    vod.vod_play_url = parsed.urls;
  } catch (error) {
    console.warn("[rrdyw][detail] 网盘解析失败:", error.message);
  }
}
async function init(inReq, outResp) {
  await panInit(inReq, outResp);
  return {};
}
async function home(_inReq, _outResp) {
  return { class: classes };
}
async function category(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const typeId = String(inReq.body.id || classes[0].type_id);
  const page = Math.max(Number.parseInt(inReq.body.page, 10) || 1, 1);
  try {
    const { html } = await request(categoryUrl(typeId, page, host));
    const { $, list } = parseList(html, host);
    const pageInfo = parsePageInfo($, page);
    return {
      page,
      pagecount: pageInfo.pagecount,
      limit: PAGE_SIZE,
      total: pageInfo.total || pageInfo.pagecount * PAGE_SIZE,
      list
    };
  } catch (error) {
    console.error("[rrdyw][category]", error.message);
    return { page, pagecount: 0, limit: PAGE_SIZE, total: 0, list: [] };
  }
}
async function detail(inReq, _outResp) {
  const { url: host, cookie } = await getSiteCache(inReq.server);
  const ids = Array.isArray(inReq.body.id) ? inReq.body.id : [inReq.body.id];
  const videos = [];
  for (const id of ids) {
    const detailUrl = absUrl(id, host);
    if (!detailUrl || !isDetailUrl(detailUrl, host)) continue;
    try {
      const { html } = await request(detailUrl, cookie);
      const $ = load2(html);
      const title = parseVodTitle($(".movie-des h1, h1").first().text() || $("title").text());
      const content = $(".movie-txt").first();
      const image = content.find("img[src], img[data-original]").first();
      const description = trim($('meta[name="description"]').attr("content"));
      const contentText = trim(content.text());
      const panUrls = collectPanUrls(content.html());
      const loginRequired = !panUrls.length && /这篇文档需要.*才能访问/.test(contentText);
      const vod = {
        vod_id: detailUrl,
        vod_name: title,
        vod_pic: absUrl(image.attr("data-original") || image.attr("src"), detailUrl),
        vod_content: loginRequired ? `${cookie ? "人人登录已失效或当前账号无权访问。" : "该影片需要登录人人电影网。"}请在 Web 管理的人人源设置中使用账号密码和验证码登录。` : description && !/\{dede:/i.test(description) ? description : contentText
      };
      await attachPanPlay(vod, panUrls, inReq);
      videos.push(vod);
    } catch (error) {
      console.error("[rrdyw][detail]", error.message);
    }
  }
  return { list: videos };
}
async function searchRecent(wd, page, host) {
  const urls = classes.map((category2) => categoryUrl(category2.type_id, page, host));
  const responses = await Promise.allSettled(urls.map((url) => request(url)));
  const keyword = wd.toLocaleLowerCase("zh-CN");
  const seen = new Set();
  const list = [];
  let hasMore = false;
  responses.forEach((result) => {
    if (result.status !== "fulfilled") return;
    const { $, list: currentList } = parseList(result.value.html, host);
    const pageInfo = parsePageInfo($, page);
    if (pageInfo.pagecount > page) hasMore = true;
    currentList.forEach((vod) => {
      if (seen.has(vod.vod_id)) return;
      if (!vod.vod_name.toLocaleLowerCase("zh-CN").includes(keyword)) return;
      seen.add(vod.vod_id);
      list.push(vod);
    });
  });
  return {
    page,
    pagecount: hasMore ? page + 1 : page,
    limit: PAGE_SIZE * classes.length,
    total: list.length,
    list
  };
}
async function search(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const wd = trim(inReq.body.wd);
  const page = Math.max(Number.parseInt(inReq.body.page, 10) || 1, 1);
  if (!wd) return { page, pagecount: 0, limit: PAGE_SIZE, total: 0, list: [] };
  return await searchRecent(wd, page, host);
}
async function play(inReq, outResp) {
  return await panPlay(inReq, outResp) || { parse: 0, url: "" };
}
var rrdyw_default = {
  meta: {
    key: "rrdyw",
    name: "人人",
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
  check: getUrlCache
};
export {
  rrdyw_default as default
};
