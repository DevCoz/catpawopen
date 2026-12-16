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
import {
  ua,
  init as panInit,
  detail as panDetail,
  getPanInfos,
  proxy,
  play as panPlay
} from "@catpaw/pan";
import { getShareData as getQuarkShareData } from "@catpaw/quark";
var DEFAULT_URL = "https://pomo.mom";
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
  const obj = await server.db.getObjectDefault("/pomo", {});
  return normalizeUrl(obj?.url || DEFAULT_URL);
};
var PAGE_SIZE = 16;
var HTTP_URL_RE = /https?:\/\/[^\s\\"'<>，。；、)）\]}】]+/gi;
var classes = [
  { type_id: "all", type_name: "全部" },
  { type_id: "huayurm", type_name: "华语热门" },
  { type_id: "jiating", type_name: "家庭影院" },
  { type_id: "donghuadadiany", type_name: "动画电影" },
  { type_id: "lengmenjiapian", type_name: "冷门佳片" },
  { type_id: "paihangbang", type_name: "TOP250" },
  { type_id: "bluray", type_name: "蓝光原盘" },
  { type_id: "dianshiju", type_name: "剧集" }
];
var classPaths = new Map([
  ["all", ""],
  ["huayurm", "/huayurm"],
  ["jiating", "/jiating"],
  ["donghuadadiany", "/donghuadadiany"],
  ["lengmenjiapian", "/lengmenjiapian"],
  ["paihangbang", "/paihangbang"],
  ["bluray", "/sort/12"],
  ["dianshiju", "/dianshiju"]
]);
var panFallbackNames = {
  quark: "夸克网盘",
  uc: "UC网盘",
  ali: "阿里云盘",
  baidu: "百度网盘",
  xunlei: "迅雷云盘",
  tianyi: "天翼云盘",
  yidong: "移动云盘",
  123: "123网盘",
  115: "115网盘",
  guangyapan: "光鸭网盘"
};
function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}
function absUrl(value, base) {
  const text = normalizeText(value);
  if (!text) return "";
  try {
    const url = new URL(text, base);
    return ["http:", "https:"].includes(url.protocol) ? url.toString() : "";
  } catch (_) {
    return "";
  }
}
function extractVodId(value, host) {
  const text = normalizeText(value);
  if (/^\d+$/.test(text)) return text;
  try {
    const url = new URL(text, host);
    if (url.origin !== new URL(host).origin) return "";
    return url.pathname.match(/^\/(\d+)(?:\.html)?\/?$/i)?.[1] || "";
  } catch (_) {
    return "";
  }
}
function parseList(html, host) {
  const $ = load(String(html || ""));
  const list = [];
  const seen = new Set();
  $("a.block.h-full.flex.flex-col[href]").each((_, element) => {
    const item = $(element);
    const vodId = extractVodId(item.attr("href"), host);
    const vodName = normalizeText(item.find("h3").first().text());
    if (!vodId || !vodName || seen.has(vodId)) return;
    const remarks = item.find(".tag-container .tag").map((__, tag) => normalizeText($(tag).text())).get().filter(Boolean).join(" · ");
    seen.add(vodId);
    list.push({
      vod_id: vodId,
      vod_name: vodName,
      vod_pic: absUrl(item.find("img").first().attr("src"), host),
      vod_remarks: remarks
    });
  });
  return { $, list };
}
function parsePageCount($, currentPage, host) {
  let pagecount = currentPage;
  $("a[href]").each((_, element) => {
    const href = $(element).attr("href");
    if (!href) return;
    try {
      const url = new URL(href, host);
      if (url.origin !== new URL(host).origin) return;
      const page = Number.parseInt(
        url.searchParams.get("page") || url.pathname.match(/\/page\/(\d+)\/?$/)?.[1] || "",
        10
      );
      if (Number.isFinite(page)) pagecount = Math.max(pagecount, page);
    } catch (_2) {
    }
  });
  return pagecount;
}
function categoryUrl(typeId, page, host) {
  const basePath = classPaths.get(typeId) ?? classPaths.get(classes[0].type_id);
  const path = page > 1 ? `${basePath.replace(/\/+$/, "")}/page/${page}` : basePath || "/";
  return new URL(path, host).toString();
}
function searchUrl(keyword, page, host) {
  const url = new URL("/", host);
  url.searchParams.set("keyword", keyword);
  if (page > 1) url.searchParams.set("page", String(page));
  return url.toString();
}
async function request(url) {
  const referer = `${new URL(url).origin}/`;
  const response = await req_default.get(url, {
    headers: {
      "User-Agent": ua,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
      Referer: referer
    },
    maxRedirects: 5,
    validateStatus: () => true
  });
  const status = Number(response.status || 200);
  if (status >= 400) throw new Error(`上游请求失败: HTTP ${status}`);
  return String(response.data || "");
}
function panDisplayName(panInfo) {
  const configured = globalThis.Pans?.find((pan) => pan.key === panInfo.key)?.name;
  return normalizeText(configured || panFallbackNames[panInfo.key] || panInfo.name || "网盘");
}
function preferSpecificQuarkFolders(links) {
  const parsedLinks = links.map((link) => ({
    link,
    shareData: getQuarkShareData(link.url)
  }));
  const sharesWithSpecificFolder = new Set(
    parsedLinks.filter(({ shareData }) => shareData && shareData.folderId !== "0").map(({ shareData }) => shareData.shareId)
  );
  return parsedLinks.filter(({ shareData }) => !shareData || shareData.folderId !== "0" || !sharesWithSpecificFolder.has(shareData.shareId)).map(({ link }) => link);
}
function collectPanLinks(html) {
  const content = String(html || "").replace(/\\\//g, "/").replace(/\\u0026/gi, "&").replace(/&amp;/gi, "&");
  const panInfos = getPanInfos();
  const seen = new Set();
  const links = [];
  for (const rawUrl of content.match(HTTP_URL_RE) || []) {
    const url = rawUrl.replace(/[\\.,;]+$/, "");
    const panInfo = panInfos.find((pan) => {
      try {
        return pan.validator(url);
      } catch (_) {
        return false;
      }
    });
    if (!panInfo || seen.has(url)) continue;
    seen.add(url);
    links.push({ url, name: panDisplayName(panInfo) });
  }
  return preferSpecificQuarkFolders(links);
}
function parseMeta($) {
  const meta = new Map();
  $(".x-dbjs-meta .meta-row").each((_, element) => {
    const row = $(element);
    const label = normalizeText(row.find("span").first().text()).replace(/[：:]$/, "");
    const valueNode = row.clone();
    valueNode.find("span").first().remove();
    const value = normalizeText(valueNode.text());
    if (label) meta.set(label, value);
  });
  return meta;
}
async function attachPanPlay(vod, panLinks, inReq) {
  vod.vod_links = panLinks.map((link) => ({ name: link.name, url: link.url }));
  if (!Array.isArray(globalThis.Pans) || globalThis.Pans.length === 0) return;
  try {
    const parsed = await panDetail(panLinks.map((link) => link.url), inReq);
    if (parsed?.froms && parsed?.urls) {
      vod.vod_play_from = parsed.froms;
      vod.vod_play_url = parsed.urls;
    }
  } catch (error) {
    console.warn("[pomo][detail] 网盘解析失败:", error.message);
  }
}
function pageResult(html, page, host) {
  const { $, list } = parseList(html, host);
  const pagecount = parsePageCount($, page, host);
  return {
    page,
    pagecount,
    limit: PAGE_SIZE,
    total: pagecount <= 1 ? list.length : pagecount * PAGE_SIZE,
    list
  };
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
  const typeId = String(inReq.body?.id || classes[0].type_id);
  const page = Math.max(Number.parseInt(inReq.body?.page, 10) || 1, 1);
  try {
    return pageResult(await request(categoryUrl(typeId, page, host)), page, host);
  } catch (error) {
    console.error("[pomo][category]", error.message);
    return { page, pagecount: 0, limit: PAGE_SIZE, total: 0, list: [] };
  }
}
async function detail(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const ids = Array.isArray(inReq.body?.id) ? inReq.body.id : [inReq.body?.id];
  const videos = [];
  for (const rawId of ids) {
    const id = extractVodId(rawId, host);
    if (!id) continue;
    try {
      const detailUrl = new URL(`/${id}`, host).toString();
      const html = await request(detailUrl);
      const panLinks = collectPanLinks(html);
      if (!panLinks.length) continue;
      const $ = load(html);
      const meta = parseMeta($);
      const title = normalizeText($(".x-dbjs-title").first().text()) || id;
      const time = meta.get("时间") || "";
      const content = normalizeText($(".x-dbjs-desc-block p").first().text());
      const vod = {
        vod_id: id,
        vod_name: title,
        vod_pic: absUrl($(".x-dbjs-poster img").first().attr("src"), detailUrl),
        vod_year: time.match(/(?:19|20)\d{2}/)?.[0] || title.match(/(?:19|20)\d{2}/)?.[0] || "",
        vod_area: meta.get("国家") || "",
        vod_lang: meta.get("语言") || "",
        type_name: meta.get("类型") || "",
        vod_director: meta.get("导演") || "",
        vod_actor: meta.get("演员阵容") || "",
        vod_remarks: normalizeText($(".rating-badge").first().text()),
        vod_content: [content, `网盘资源：${panLinks.length} 条`].filter(Boolean).join("\n")
      };
      await attachPanPlay(vod, panLinks, inReq);
      videos.push(vod);
    } catch (error) {
      console.error("[pomo][detail]", error.message);
    }
  }
  return { list: videos };
}
async function search(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const keyword = normalizeText(inReq.body?.wd);
  const page = Math.max(Number.parseInt(inReq.body?.page, 10) || 1, 1);
  if (!keyword) return { page, pagecount: 0, limit: PAGE_SIZE, total: 0, list: [] };
  try {
    return pageResult(await request(searchUrl(keyword, page, host)), page, host);
  } catch (error) {
    console.error("[pomo][search]", error.message);
    return { page, pagecount: 0, limit: PAGE_SIZE, total: 0, list: [] };
  }
}
async function play(inReq, outResp) {
  return await panPlay(inReq, outResp) || { parse: 0, url: "" };
}
var pomo_default = {
  meta: {
    key: "pomo",
    name: "Pomo",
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
  pomo_default as default
};
