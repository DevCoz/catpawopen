import { load } from "cheerio";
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
import { init as _init, detail as _detail, proxy, play } from "@catpaw/pan";
var defaultUrl = "https://pan1.me";
function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj || {}, key);
}
function normalizeUrl(value) {
  return String(value || "").trim().replace(/\/+$/, "") || defaultUrl;
}
var getCache = async (server, key, defaultValue) => {
  const obj = await server.db.getObjectDefault(`/123ypzysq`, {});
  if (hasOwn(obj, key)) return obj[key];
  const config = server.config?.["123ypzysq"] || {};
  if (hasOwn(config, key)) return config[key];
  return defaultValue;
};
var getUrlCache = async (server) => normalizeUrl(await getCache(server, "url", defaultUrl));
var getCookieCache = async (server) => String(await getCache(server, "cookie", "") || "").trim();
var getSettingCache = async (server) => ({
  url: await getUrlCache(server),
  cookie: await getCookieCache(server)
});
var DEFAULT_BASE_URL = "https://pan1.me";
var COOKIE_ENV_KEYS = ["CATPAW_123YPZYSQ_COOKIE", "PAN1_ME_COOKIE", "YPZYSQ_COOKIE"];
var USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
var PAN_URL_RE = /https?:\/\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]+/g;
var PAN_DOMAIN_RE = /(?:www\.)?(?:123684\.com|123865\.com|123912\.com|123pan\.com|123pan\.cn|123592\.com)/i;
var classes = [
  { type_id: "2", type_name: "电影" },
  { type_id: "48", type_name: "电视剧" },
  { type_id: "37", type_name: "动漫" },
  { type_id: "52", type_name: "综艺" },
  { type_id: "56", type_name: "4K原盘" }
];
var replyMessages = [
  "哈哈，不错哦！",
  "不错的帖子！",
  "非常棒！！！",
  "感谢分享,太棒了！",
  "这不正是我苦苦寻找的资源吗！",
  "好人一胎生十个！",
  "看完楼主的这个帖子以后，我的心久久不能平静，震撼啊！",
  "为什么会有如此好的帖子！",
  "虎躯一震，三分走人。",
  "港，是一种美德。",
  "流氓并不可怕，可怕的是流氓有文化。",
  "好人一胎生10086个"
];
function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}
async function getSiteSetting(inReq) {
  const setting = await getSettingCache(inReq.server).catch(() => ({ url: DEFAULT_BASE_URL, cookie: "" }));
  const baseUrl = String(setting.url || DEFAULT_BASE_URL).trim().replace(/\/+$/, "");
  const fromEnv = COOKIE_ENV_KEYS.map((key) => process.env[key]).find(Boolean);
  return {
    baseUrl: baseUrl || DEFAULT_BASE_URL,
    cookie: String(setting.cookie || fromEnv || "").trim()
  };
}
function buildHeaders(setting, ajax = false) {
  const headers = {
    "User-Agent": USER_AGENT,
    Referer: setting.baseUrl,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8"
  };
  if (ajax) {
    headers.Origin = setting.baseUrl;
    headers["X-Requested-With"] = "XMLHttpRequest";
    headers["Content-Type"] = "application/x-www-form-urlencoded";
  }
  if (setting.cookie) {
    headers.Cookie = setting.cookie;
  }
  return headers;
}
function resolveUrl(value, baseUrl = DEFAULT_BASE_URL) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  return new URL(raw, baseUrl).toString();
}
async function requestHtml(url, inReq, setting, options = {}) {
  const resp = await req_default.request({
    url: resolveUrl(url, setting.baseUrl),
    method: options.method || "GET",
    headers: buildHeaders(setting, options.ajax),
    data: options.data || void 0
  });
  return String(resp?.data || "");
}
function extractThreadId(value) {
  const text = String(value || "");
  return text.match(/thread-(\d+)/)?.[1] || text.match(/^\d+$/)?.[0] || "";
}
function parseThreadList(html) {
  const $ = load(html);
  const list = [];
  $("li.media.thread.tap").each((_, element) => {
    const item = $(element);
    const link = item.find('a[href*="thread-"]').first();
    const title = normalizeText(link.text());
    const tid = item.attr("data-tid") || extractThreadId(link.attr("href"));
    if (!title || !tid) return;
    const timeText = normalizeText(item.find(".date.text-grey").text());
    const qualityText = item.find("a.badge.badge-pill.badge-dark").map((__, badge) => normalizeText($(badge).text())).get().filter(Boolean).join(" / ");
    list.push({
      vod_id: tid,
      vod_name: title,
      vod_remarks: [qualityText, timeText].filter(Boolean).join(" · "),
      topRightRemarks: qualityText
    });
  });
  return { $, list };
}
function inferPageCount($, page, kind, idOrKeyword) {
  const escaped = String(idOrKeyword || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = kind === "search" ? new RegExp(`search-${escaped}-(\\d+)\\.htm`) : new RegExp(`forum-${escaped}-(\\d+)\\.htm`);
  let maxPage = Number.parseInt(page, 10) || 1;
  $("a[href]").each((_, a) => {
    const href = String($(a).attr("href") || "");
    const pageNo = Number.parseInt(href.match(pattern)?.[1] || "", 10);
    if (Number.isFinite(pageNo)) {
      maxPage = Math.max(maxPage, pageNo);
    }
  });
  return maxPage;
}
function getRandomReplyMessage() {
  return replyMessages[Math.floor(Math.random() * replyMessages.length)];
}
async function autoReplyThread(tid, inReq, setting) {
  if (!setting.cookie) return;
  try {
    const data = new URLSearchParams({
      doctype: "1",
      return_html: "1",
      quotepid: "0",
      message: getRandomReplyMessage()
    }).toString();
    await requestHtml(`/?post-create-${tid}-1.htm`, inReq, setting, { method: "POST", ajax: true, data });
    await new Promise((resolve) => setTimeout(resolve, 500));
  } catch (error) {
    console.warn("[123ypzysq] 自动回复失败:", error?.message || error);
  }
}
function extractCode(text) {
  return normalizeText(text).match(/(?:提取码|访问码|密码|code)[：:\s]*([A-Za-z0-9]{4})/i)?.[1] || "";
}
function cleanPanUrl(value) {
  return String(value || "").replace(/&amp;/g, "&").replace(/[)\]）】,，。；;\s]+$/g, "").trim();
}
function appendPwdQuery(url, code) {
  try {
    const parsed = new URL(url);
    if (!parsed.searchParams.has("pwd")) {
      parsed.searchParams.set("pwd", code);
    }
    return parsed.toString();
  } catch (_error) {
    const separator = url.includes("?") ? "&" : "?";
    return `${url}${separator}pwd=${encodeURIComponent(code)}`;
  }
}
function buildPanUrl(url, code) {
  const cleanUrl = cleanPanUrl(url);
  if (!PAN_DOMAIN_RE.test(cleanUrl)) return "";
  return code ? appendPwdQuery(cleanUrl, code) : cleanUrl;
}
function collectPanUrls($) {
  const scopes = $(".alert.alert-success").length ? $(".alert.alert-success") : $(".post, .message, body");
  const urls = new Set();
  scopes.each((_, scope) => {
    const scopeNode = $(scope);
    const scopeText = scopeNode.text();
    const scopeCode = extractCode(scopeText);
    scopeNode.find("a[href]").each((__, a) => {
      const href = $(a).attr("href");
      const code = extractCode($(a).parent().text()) || scopeCode;
      const url = buildPanUrl(href, code);
      if (url) urls.add(url);
    });
    for (const match of scopeNode.html()?.match(PAN_URL_RE) || []) {
      const url = buildPanUrl(match, scopeCode);
      if (url) urls.add(url);
    }
  });
  return [...urls];
}
function parseDetailFields($, tid, baseUrl) {
  const vod = {
    vod_id: tid,
    vod_name: normalizeText($(".movie-title").first().text()) || normalizeText($("h1, h2, .title").first().text()) || "123云盘资源",
    vod_pic: resolveUrl($(".movie-poster img").first().attr("src") || "", baseUrl),
    vod_content: normalizeText($(".plot-content").first().text())
  };
  $(".detail-label").each((_, elem) => {
    const label = normalizeText($(elem).text());
    const value = normalizeText($(elem).next().text());
    if (!value) return;
    if (label.includes("年份")) vod.vod_year = value;
    if (label.includes("类型")) vod.vod_type = value;
    if (label.includes("导演")) vod.vod_director = value;
    if (label.includes("主演")) vod.vod_actor = value;
  });
  return vod;
}
async function init(inReq, outResp) {
  await _init(inReq, outResp);
  return {};
}
async function home(_inReq, _outResp) {
  return { class: classes };
}
async function category(inReq, _outResp) {
  const id = String(inReq.body.id || classes[0].type_id);
  const page = Number.parseInt(inReq.body.page, 10) || 1;
  const setting = await getSiteSetting(inReq);
  const html = await requestHtml(`/?forum-${id}-${page}.htm`, inReq, setting);
  const { $, list } = parseThreadList(html);
  return {
    page,
    pagecount: inferPageCount($, page, "forum", id),
    limit: list.length,
    total: list.length,
    list
  };
}
async function detail(inReq, _outResp) {
  const ids = Array.isArray(inReq.body.id) ? inReq.body.id : [inReq.body.id];
  const videos = [];
  const setting = await getSiteSetting(inReq);
  for (const rawId of ids) {
    const tid = extractThreadId(rawId);
    if (!tid) continue;
    let html = await requestHtml(`/?thread-${tid}.htm`, inReq, setting);
    let $ = load(html);
    if ($(".alert.alert-warning").text().includes("请回复后再查看")) {
      await autoReplyThread(tid, inReq, setting);
      html = await requestHtml(`/?thread-${tid}.htm`, inReq, setting);
      $ = load(html);
    }
    const vod = parseDetailFields($, tid, setting.baseUrl);
    const panUrls = collectPanUrls($);
    const vodFromUrl = panUrls.length > 0 ? await _detail(panUrls, inReq) : null;
    if (vodFromUrl?.froms && vodFromUrl?.urls) {
      vod.vod_play_from = vodFromUrl.froms;
      vod.vod_play_url = vodFromUrl.urls;
      vod.vod_links = vodFromUrl.links;
    }
    if (!vod.vod_content && panUrls.length > 0) {
      vod.vod_content = `共发现${panUrls.length}个123网盘链接`;
    }
    videos.push(vod);
  }
  return { list: videos };
}
async function search(inReq, _outResp) {
  const wd = String(inReq.body.wd || "").trim();
  const page = Number.parseInt(inReq.body.page, 10) || 1;
  if (!wd) {
    return { page, pagecount: 1, list: [] };
  }
  const keyword = encodeURIComponent(wd);
  const setting = await getSiteSetting(inReq);
  const html = await requestHtml(`/?search-${keyword}-${page}.htm`, inReq, setting);
  const { $, list } = parseThreadList(html);
  return {
    page,
    pagecount: inferPageCount($, page, "search", keyword),
    limit: list.length,
    total: list.length,
    list
  };
}
async function test(inReq, outResp) {
  try {
    const prefix = inReq.server.prefix;
    const result = {};
    let resp = await inReq.server.inject().post(`${prefix}/home`);
    result.home = resp.json();
    if (result.home?.class?.length) {
      resp = await inReq.server.inject().post(`${prefix}/category`).payload({
        id: result.home.class[0].type_id,
        page: 1,
        filter: true,
        filters: {}
      });
      result.category = resp.json();
      const first = result.category?.list?.[0];
      if (first?.vod_id) {
        resp = await inReq.server.inject().post(`${prefix}/detail`).payload({ id: first.vod_id });
        result.detail = resp.json();
      }
    }
    resp = await inReq.server.inject().post(`${prefix}/search`).payload({ wd: "仙逆", page: 1 });
    result.search = resp.json();
    return result;
  } catch (error) {
    console.error(error);
    outResp.code(500);
    return { err: error.message, tip: "check debug console output" };
  }
}
var ypzysq_default = {
  meta: {
    key: "123ypzysq",
    name: "123社区",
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
    fastify.get("/test", test);
  }
};
export {
  ypzysq_default as default
};
