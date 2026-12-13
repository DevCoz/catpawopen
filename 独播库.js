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
var DEFAULT_URL = "https://www.dbku.tv";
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
  const obj = await server.db.getObjectDefault("/dbku", {});
  return normalizeUrl(obj?.url || DEFAULT_URL);
};
var ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
var timeout = 2e4;
var classes = [
  { type_id: "1", type_name: "电影" },
  { type_id: "2", type_name: "连续剧" },
  { type_id: "3", type_name: "综艺" },
  { type_id: "4", type_name: "动漫" }
];
var filterKeyMap = {
  类型: "tid",
  剧情: "class",
  地区: "area",
  年份: "year",
  语言: "lang",
  字母: "letter",
  排序: "by"
};
var filterPartIndex = {
  area: 1,
  by: 2,
  class: 3,
  lang: 4,
  letter: 5,
  year: 11
};
var filterCache = { host: "", expireAt: 0, value: null };
function normalizeText(value = "") {
  return String(value || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
}
function absUrl(value = "", host) {
  const text = String(value || "").trim().replace(/^["']|["']$/g, "");
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return text;
  if (text.startsWith("//")) return "https:" + text;
  if (text.startsWith("/")) return host + text;
  return host + "/" + text.replace(/^\.\//, "");
}
function relocateSiteUrl(value = "", host) {
  const text = String(value || "").trim();
  if (!text) return "";
  try {
    const target = /^https?:\/\//i.test(text) ? new URL(text) : new URL(text, `${host}/`);
    return new URL(`${target.pathname}${target.search}${target.hash}`, `${host}/`).href;
  } catch (_) {
    return absUrl(text, host);
  }
}
function requestHeaders(host, referer) {
  return {
    "User-Agent": ua,
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    Referer: referer || host + "/"
  };
}
async function requestText(host, reqUrl, options = {}) {
  const targetUrl = /^https?:\/\//i.test(reqUrl) ? reqUrl : absUrl(reqUrl, host);
  const resp = await req_default(targetUrl, {
    method: options.method || "get",
    headers: { ...requestHeaders(host, options.referer), ...options.headers || {} },
    data: options.data,
    timeout: options.timeout || timeout,
    responseType: "text",
    transformResponse: [(data) => data]
  });
  return String(resp.data || "");
}
function decodePlayerUrl(playerData) {
  const rawUrl = String(playerData?.url || "").trim();
  const encrypt = String(playerData?.encrypt || "").trim();
  if (!rawUrl) return "";
  if (encrypt === "1") {
    try {
      return decodeURIComponent(rawUrl);
    } catch (_) {
      return rawUrl;
    }
  }
  if (encrypt === "2") {
    try {
      return decodeURIComponent(Buffer.from(rawUrl, "base64").toString("utf8"));
    } catch (_) {
      try {
        return Buffer.from(rawUrl, "base64").toString("utf8");
      } catch (_2) {
        return rawUrl;
      }
    }
  }
  return rawUrl;
}
function extractPlayerData(html) {
  const match = String(html || "").match(/var\s+player_data\s*=\s*(\{[\s\S]*?\})\s*<\/script>/i) || String(html || "").match(/player_data\s*=\s*(\{[\s\S]*?\})\s*;/i);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch (_) {
    return null;
  }
}
function isDirectMediaUrl(value) {
  return /^https?:\/\//i.test(value) && /(?:\.m3u8|\.mp4|\.flv|\.m4v|\.m4s)(?:[?#]|$)/i.test(value);
}
function buildVodShowUrl(host, tid, page = 1, extend = {}) {
  const parts = new Array(12).fill("");
  parts[0] = String(extend.tid || tid || "1").trim();
  parts[1] = String(extend.area || "").trim();
  parts[2] = String(extend.by || extend.sort || "").trim();
  parts[3] = String(extend.class || "").trim();
  parts[4] = String(extend.lang || "").trim();
  parts[5] = String(extend.letter || "").trim();
  parts[8] = String(page || 1).trim();
  parts[11] = String(extend.year || "").trim();
  const encoded = parts.map((item) => encodeURIComponent(item)).join("-");
  return `${host}/vodshow/${encoded}.html`;
}
function getValueFromVodShowHref(href, key) {
  const match = String(href || "").match(/\/vodshow\/([^/?#]+)\.html/i);
  if (!match) return "";
  const parts = decodeURIComponent(match[1]).split("-");
  if (key === "tid") return parts[0] || "";
  const index = filterPartIndex[key];
  return index === void 0 ? "" : parts[index] || "";
}
function parseFilterList($) {
  const filterObj = {};
  $(".myui-screen__list").each((_, element) => {
    const title = normalizeText($(element).find("li:first a").text());
    const key = filterKeyMap[title];
    if (!key) return;
    const values = [];
    $(element).find("li a").slice(1).each((index, link) => {
      const name = normalizeText($(link).text());
      if (!name) return;
      const href = $(link).attr("href") || "";
      const value = index === 0 ? "" : getValueFromVodShowHref(href, key);
      values.push({ n: name, v: value });
    });
    if (values.length > 1) {
      filterObj[key] = {
        key,
        name: "",
        init: key === "by" ? "" : "",
        value: values
      };
    }
  });
  return Object.values(filterObj);
}
async function getFilters(host) {
  if (filterCache.host !== host) {
    filterCache = { host, expireAt: 0, value: null };
  }
  if (filterCache.value && filterCache.expireAt > Date.now()) return filterCache.value;
  const result = {};
  await Promise.all(classes.map(async (item) => {
    try {
      const html = await requestText(host, `${host}/vodshow/${item.type_id}-----------.html`);
      const $ = load(html);
      const filters = parseFilterList($);
      if (filters.length) result[item.type_id] = filters;
    } catch (error) {
      console.error(`dbku filter fetch failed ${item.type_id}:`, error.message);
    }
  }));
  filterCache = { host, expireAt: Date.now() + 6 * 60 * 60 * 1e3, value: result };
  return result;
}
function extractCards($, root, host) {
  const scope = root && root.length ? root : $.root();
  const videos = [];
  const seen = new Set();
  scope.find(".myui-vodlist__box").each((_, element) => {
    const box = $(element);
    const link = box.find('a.myui-vodlist__thumb[href*="/voddetail/"]').first();
    const href = link.attr("href") || "";
    const vod_id = href.match(/\/voddetail\/\d+\.html/i) ? href : "";
    const vod_name = normalizeText(link.attr("title") || box.find(".title a").first().text());
    if (!vod_id || !vod_name || seen.has(vod_id)) return;
    seen.add(vod_id);
    videos.push({
      vod_id,
      vod_name,
      vod_pic: absUrl(link.attr("data-original") || link.find("img").attr("data-original") || link.find("img").attr("src") || "", host),
      vod_remarks: normalizeText(link.find(".pic-text").text())
    });
  });
  if (videos.length) return videos;
  scope.find(".myui-vodlist__media li").each((_, element) => {
    const item = $(element);
    const link = item.find('a[href*="/voddetail/"]').first();
    const href = link.attr("href") || "";
    const vod_id = href.match(/\/voddetail\/\d+\.html/i) ? href : "";
    const vod_name = normalizeText(link.attr("title") || item.find(".title a").first().text());
    if (!vod_id || !vod_name || seen.has(vod_id)) return;
    seen.add(vod_id);
    videos.push({
      vod_id,
      vod_name,
      vod_pic: absUrl(item.find("[data-original]").first().attr("data-original") || item.find("img").first().attr("src") || "", host),
      vod_remarks: normalizeText(item.find(".pic-text, .pic-tag").first().text())
    });
  });
  return videos;
}
function pickDetailData($, label) {
  const target = $(".myui-content__detail p.data").filter((_, element) => normalizeText($(element).text()).includes(`${label}：`)).first();
  if (!target.length) return "";
  const clone = target.clone();
  clone.find(".text-muted, .split-line").remove();
  return normalizeText(clone.text().replace(new RegExp(`^${label}[：:]?`), ""));
}
function parsePlaySources($, host) {
  const froms = [];
  const urls = [];
  $('.tab-content [id^="playlist"]').each((index, element) => {
    const episodes = [];
    $(element).find('a[href*="/vodplay/"]').each((_, link) => {
      const name = normalizeText($(link).text());
      const href = $(link).attr("href") || "";
      if (!name || !href) return;
      episodes.push(`${name}$${absUrl(href, host)}`);
    });
    if (!episodes.length) return;
    froms.push(index === 0 ? "独播库" : `独播库${index + 1}`);
    urls.push(episodes.join("#"));
  });
  if (!urls.length) {
    const episodes = [];
    $('a[href*="/vodplay/"]').each((_, link) => {
      const name = normalizeText($(link).text());
      const href = $(link).attr("href") || "";
      if (!name || !href || !/第|正片|HD|全集|期|集/i.test(name)) return;
      episodes.push(`${name}$${absUrl(href, host)}`);
    });
    if (episodes.length) {
      froms.push("独播库");
      urls.push([...new Set(episodes)].join("#"));
    }
  }
  return { playFrom: froms.join("$$$"), playUrl: urls.join("$$$") };
}
async function init(_inReq, _outResp) {
  return {};
}
async function home(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  return {
    class: classes,
    filters: await getFilters(host)
  };
}
async function category(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const tid = String(inReq.body?.id || "1").trim();
  let page = Number.parseInt(inReq.body?.page || 1, 10);
  if (!page || page < 1) page = 1;
  const extend = inReq.body?.filters || {};
  const reqUrl = buildVodShowUrl(host, tid, page, extend);
  const html = await requestText(host, reqUrl);
  const $ = load(html);
  const videos = extractCards($, $("#content-container").first(), host);
  const pageText = normalizeText($(".myui-page").first().text());
  const pageCount = Number.parseInt(pageText.match(/\d+\s*\/\s*(\d+)/)?.[1] || "", 10);
  const hasMore = $(".myui-page a").filter((_, a) => normalizeText($(a).text()) === "下一页").length > 0;
  return {
    page,
    pagecount: pageCount || (hasMore ? page + 1 : page),
    limit: 48,
    total: (pageCount || (hasMore ? page + 1 : page)) * 48,
    list: videos
  };
}
async function detail(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const ids = !Array.isArray(inReq.body?.id) ? [inReq.body?.id] : inReq.body.id;
  const videos = [];
  for (const id of ids) {
    const detailUrl = relocateSiteUrl(id, host);
    if (!detailUrl) continue;
    const html = await requestText(host, detailUrl);
    const $ = load(html);
    const play2 = parsePlaySources($, host);
    videos.push({
      vod_id: String(id || ""),
      vod_name: normalizeText($(".myui-content__detail h1.title").first().text() || $("title").text().replace(/线上看[\s\S]*$/i, "")),
      vod_pic: absUrl($(".myui-content__thumb img").first().attr("data-original") || $("meta[property='og:image']").attr("content") || "", host),
      type_name: pickDetailData($, "分类"),
      vod_year: pickDetailData($, "年份"),
      vod_area: pickDetailData($, "地区"),
      vod_remarks: normalizeText($('.myui-content__detail .data:contains("更新") .text-red').first().text()),
      vod_actor: pickDetailData($, "主演"),
      vod_director: pickDetailData($, "导演"),
      vod_content: normalizeText($("#desc .data p").first().text() || $("#desc .sketch").first().text()),
      vod_play_from: play2.playFrom,
      vod_play_url: play2.playUrl
    });
  }
  return { list: videos };
}
async function play(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const playId = String(inReq.body?.id || "").trim();
  if (!playId) return { parse: 1, url: "" };
  const pageUrl = relocateSiteUrl(playId, host);
  try {
    const html = await requestText(host, pageUrl, { referer: pageUrl });
    const playerData = extractPlayerData(html);
    const rawUrl = decodePlayerUrl(playerData);
    if (isDirectMediaUrl(rawUrl)) {
      return {
        parse: 0,
        url: rawUrl,
        header: requestHeaders(host, pageUrl)
      };
    }
    return {
      parse: 1,
      url: rawUrl || pageUrl,
      header: requestHeaders(host, pageUrl)
    };
  } catch (error) {
    console.error("dbku play failed:", error.message);
    return { parse: 1, url: pageUrl, header: requestHeaders(host, pageUrl) };
  }
}
async function search(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const wd = normalizeText(inReq.body?.wd || "");
  let page = Number.parseInt(inReq.body?.page || 1, 10);
  if (!page || page < 1) page = 1;
  if (!wd) return { page, pagecount: page, list: [] };
  const reqUrl = `${host}/vodsearch/-------------.html?wd=${encodeURIComponent(wd)}&page=${page}`;
  const html = await requestText(host, reqUrl);
  const $ = load(html);
  const videos = extractCards($, $("#content-container").first(), host);
  const pageText = normalizeText($(".myui-page").first().text());
  const pageCount = Number.parseInt(pageText.match(/\d+\s*\/\s*(\d+)/)?.[1] || "", 10);
  const hasMore = $(".myui-page a").filter((_, a) => normalizeText($(a).text()) === "下一页").length > 0;
  return {
    page,
    pagecount: pageCount || (hasMore ? page + 1 : page),
    list: videos
  };
}
var dbku_default = {
  meta: {
    key: "dbku",
    name: "独播库",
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
  dbku_default as default
};
