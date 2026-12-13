import CryptoJS from "crypto-js";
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
var DEFAULT_URL = "https://m.vv3nwjk.com";
function normalizeUrl(value) {
  let text2 = String(value || "").trim();
  if (!text2) return DEFAULT_URL;
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(text2)) text2 = `https://${text2}`;
  try {
    const url = new URL(text2);
    return ["http:", "https:"].includes(url.protocol) && url.hostname ? url.origin : DEFAULT_URL;
  } catch {
    return DEFAULT_URL;
  }
}
var getUrlCache = async (server) => {
  const obj = await server.db.getObjectDefault("/jinpai", {});
  return normalizeUrl(obj?.url || DEFAULT_URL);
};
var MOBILE_UA = "Mozilla/5.0 (Linux; Android 11; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/90.0.4430.91 Mobile Safari/537.36";
var APP_KEY = "cb808529bae6b6be45ecfab29a4889bc";
var CLASS_NAME_MAP = {
  typeList: ["type", ""],
  plotList: ["class", ""],
  districtList: ["area", ""],
  languageList: ["lang", ""],
  yearList: ["year", ""],
  serialList: ["by", ""]
};
var SORT_VALUES = [
  { n: "时间", v: "2" },
  { n: "人气", v: "3" },
  { n: "评分", v: "4" }
];
function text(value) {
  return String(value == null ? "" : value).trim();
}
function stripHtml(value) {
  return text(value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}
function objToForm(obj = {}) {
  return Object.entries(obj).filter(([, v]) => v !== void 0 && v !== null && v !== "").map(([k, v]) => `${k}=${v}`).join("&");
}
function getSignedHeaders(baseUrl, obj = {}) {
  const t = String(Date.now());
  const signObj = { ...obj, key: APP_KEY, t };
  const sign = CryptoJS.SHA1(CryptoJS.MD5(objToForm(signObj)).toString()).toString();
  return {
    "User-Agent": MOBILE_UA,
    Referer: `${baseUrl}/`,
    t,
    sign
  };
}
async function fetchJson(inReq, path, params = {}) {
  const baseUrl = await getUrlCache(inReq.server);
  const qs = objToForm(params);
  const url = `${baseUrl}${path}${qs ? `?${qs}` : ""}`;
  const resp = await req_default.get(url, {
    headers: getSignedHeaders(baseUrl, params),
    timeout: 2e4,
    validateStatus: () => true
  });
  if (resp.status < 200 || resp.status >= 400) {
    throw new Error(`HTTP ${resp.status} @ ${url}`);
  }
  const data = typeof resp.data === "string" ? JSON.parse(resp.data || "{}") : resp.data || {};
  if (Number(data.code) && Number(data.code) !== 200) {
    throw new Error(data.msg || `API code=${data.code}`);
  }
  return data;
}
function mapVod(v = {}) {
  const pubdate = text(v.vodPubdate || "");
  const year = pubdate ? pubdate.split("-")[0] : "";
  return {
    vod_id: text(v.vodId),
    vod_name: text(v.vodName),
    vod_pic: text(v.vodPic),
    vod_remarks: [text(v.vodRemarks), text(v.vodDoubanScore)].filter(Boolean).join("_"),
    vod_year: year,
    type_id: text(v.typeId),
    type_name: text(v.typeName)
  };
}
function buildPlayId({ vodId = "", nid = "", episodeName = "", sourceName = "", title = "" } = {}) {
  return encodeURIComponent(JSON.stringify({
    vodId: text(vodId),
    nid: text(nid),
    episodeName: text(episodeName),
    sourceName: text(sourceName),
    title: text(title)
  }));
}
function parsePlayId(value = "") {
  const raw = text(value);
  if (!raw) return null;
  const candidates = [raw];
  try {
    const decoded = decodeURIComponent(raw);
    if (decoded && decoded !== raw) candidates.unshift(decoded);
  } catch (_) {
  }
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object") {
        return {
          vodId: text(parsed.vodId),
          nid: text(parsed.nid),
          episodeName: text(parsed.episodeName),
          sourceName: text(parsed.sourceName),
          title: text(parsed.title)
        };
      }
    } catch (_) {
    }
  }
  const legacy = raw.match(/^(.*?)@(.*)$/);
  if (legacy) {
    return {
      vodId: text(legacy[1]),
      nid: text(legacy[2]),
      episodeName: "",
      sourceName: "金牌线路",
      title: ""
    };
  }
  return null;
}
function pickEpisodeNumber(...values) {
  for (const value of values) {
    if (Number.isFinite(value) && value > 0) return value;
    const raw = text(value);
    if (!raw) continue;
    const direct = Number(raw);
    if (Number.isFinite(direct) && direct > 0) return direct;
    const match = raw.match(/^(?:第\s*)?(\d+)\s*(?:集|话|期)?(?:[\s.、:_-].*)?$/);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  return null;
}
function formatEpisodeName(name = "", episodeNumber = null) {
  const rawName = text(name);
  const prefixed = rawName.match(/^(?:第\s*(\d+)\s*(?:集|话|期)\s*|(\d+)\s*[.、:_-]\s*)(.*)$/);
  const prefixedNumber = prefixed ? Number(prefixed[1] || prefixed[2]) : null;
  const finalNumber = Number.isFinite(episodeNumber) && episodeNumber > 0 ? episodeNumber : prefixedNumber;
  const episodeName = prefixed ? text(prefixed[3]) : rawName;
  if (!finalNumber) return episodeName || "正片";
  if (!episodeName) return `第${finalNumber}集`;
  return `第${finalNumber}集 ${episodeName}`;
}
function buildPageResult(page, pageSize, list) {
  return {
    page,
    pagecount: page + (list.length >= pageSize ? 1 : 0),
    limit: pageSize,
    total: (page - 1) * pageSize + list.length + (list.length >= pageSize ? 1 : 0),
    list
  };
}
function isTextQualityName(value = "") {
  const label = text(value);
  if (!label) return false;
  if (/^\d{3,4}\s*p?$/i.test(label)) return false;
  return /[a-z\u4e00-\u9fa5]/i.test(label);
}
function qualityNameFromResolution(value = "") {
  const match = text(value).match(/(\d{3,4})\s*p?/i);
  if (!match) return "";
  const resolution = Number.parseInt(match[1], 10);
  if (!Number.isFinite(resolution)) return "";
  if (resolution >= 4320) return "8K";
  if (resolution >= 2160) return "4K";
  if (resolution >= 1080) return "超清";
  if (resolution >= 720) return "高清";
  if (resolution >= 480) return "标清";
  if (resolution >= 360) return "流畅";
  return "";
}
function pickPlaybackQualityName(item = {}) {
  const candidates = [item.name, item.title, item.resolution].map(text).filter(Boolean);
  const textName = candidates.find(isTextQualityName);
  if (textName) return textName;
  const numericName = candidates.find((value) => /^\d{3,4}\s*p?$/i.test(value));
  return qualityNameFromResolution(numericName) || numericName || "播放";
}
function buildPlaybackUrlEntry(item = {}) {
  const url = text(item.url || item.playUrl || item.m3u8);
  if (!url) return null;
  const qualityLabel = [item.name, item.resolution, item.title].map(text).filter(Boolean).join(" ");
  const name = pickPlaybackQualityName(item);
  return {
    name,
    qualityLabel,
    url,
    headers: { "User-Agent": MOBILE_UA },
    priority: getQualityScore({ ...item, name, qualityLabel }) || 1
  };
}
function getQualityScore(item = {}) {
  const label = text(`${item.qualityLabel || ""} ${item.name || ""}`).toLowerCase();
  if (!label) return 0;
  if (/(?:原画|原盤|原盘)/i.test(label)) return 1e4;
  if (/(?:8k|4320)/i.test(label)) return 4320;
  if (/(?:4k|2160)/i.test(label)) return 2160;
  const numberMatch = label.match(/(\d{3,4})\s*p?/i);
  if (numberMatch) {
    const score = Number.parseInt(numberMatch[1], 10);
    if (Number.isFinite(score)) return score;
  }
  if (/(?:蓝光|藍光|超清)/i.test(label)) return 1080;
  if (/(?:高清)/i.test(label)) return 720;
  if (/(?:标清|標清)/i.test(label)) return 480;
  if (/(?:流畅|流暢)/i.test(label)) return 360;
  return 0;
}
function sortPlaybackUrlsByQuality(urls = []) {
  return urls.map((item, index) => ({ item, index, score: getQualityScore(item) })).sort((a, b) => b.score - a.score || a.index - b.index).map(({ item }) => item);
}
async function buildFilters(inReq) {
  const classes = [];
  const filters = {};
  const typeRes = await fetchJson(inReq, "/api/mw-movie/anonymous/get/filer/type");
  const typeList = Array.isArray(typeRes.data) ? typeRes.data : [];
  for (const item of typeList) {
    const typeId = text(item.typeId);
    const typeName = text(item.typeName);
    if (!typeId || !typeName) continue;
    classes.push({ type_id: typeId, type_name: typeName });
  }
  const filterRes = await fetchJson(inReq, "/api/mw-movie/anonymous/v1/get/filer/list");
  const filterData = filterRes.data || {};
  for (const cls of classes) {
    const tid = cls.type_id;
    filters[tid] = [];
    for (const [rawKey, [key, name]] of Object.entries(CLASS_NAME_MAP)) {
      const values = rawKey === "serialList" ? [...SORT_VALUES] : [{ n: "全部", v: "" }];
      if (rawKey !== "serialList") {
        const items = filterData?.[tid]?.[rawKey] || [];
        for (const it of items) {
          const itemName = text(it.itemText);
          if (!itemName) continue;
          values.push({
            n: itemName,
            v: rawKey === "typeList" ? text(it.itemValue) : itemName
          });
        }
      }
      if (values.length > 1) {
        filters[tid].push({ key, name, init: rawKey === "serialList" ? "2" : "", value: values });
      }
    }
  }
  return { classes, filters };
}
async function init(_inReq, _outResp) {
  return {};
}
async function home(inReq, _outResp) {
  try {
    const { classes, filters } = await buildFilters(inReq);
    return { class: classes, filters };
  } catch (error) {
    console.error("jinpai home failed:", error.message);
    return { class: [], filters: {} };
  }
}
async function category(inReq, _outResp) {
  const tid = text(inReq.body?.id || "1");
  const page = Math.max(1, Number.parseInt(inReq.body?.page || 1, 10));
  const f = inReq.body?.filters || {};
  const pageSize = 30;
  try {
    const params = {
      area: f.area || "",
      lang: f.lang || "",
      pageNum: String(page),
      pageSize: String(pageSize),
      sort: f.by || "2",
      sortBy: "1",
      type: f.type || "",
      type1: tid,
      v_class: f.class || "",
      year: f.year || ""
    };
    const res = await fetchJson(inReq, "/api/mw-movie/anonymous/video/list", params);
    const list = (res?.data?.list || []).map(mapVod).filter((v) => v.vod_id && v.vod_name);
    return buildPageResult(page, pageSize, list);
  } catch (error) {
    console.error("jinpai category failed:", error.message);
    return { page, pagecount: page, limit: pageSize, total: 0, list: [] };
  }
}
async function detail(inReq, _outResp) {
  const ids = !Array.isArray(inReq.body?.id) ? [inReq.body?.id] : inReq.body.id;
  const videos = [];
  for (const rawId of ids) {
    const id = text(rawId);
    if (!id) continue;
    try {
      const res = await fetchJson(inReq, "/api/mw-movie/anonymous/video/detail", { id });
      const vodData = res.data || {};
      if (!Object.keys(vodData).length) continue;
      const vodId = text(vodData.vodId || id);
      const sourceName = text(vodData.sourceName || "金牌线路");
      const rawEpisodes = Array.isArray(vodData.episodeList) ? vodData.episodeList : [];
      const episodes = rawEpisodes.map((item, index) => {
        const nid = text(item.nid || item.episodeId || item.id);
        if (!nid) return "";
        const episodeNumber = pickEpisodeNumber(item.episodeNumber, item.name, index + 1);
        const episodeName = formatEpisodeName(item.name || `第${episodeNumber || index + 1}集`, episodeNumber);
        const playId = buildPlayId({
          vodId,
          nid,
          episodeName,
          sourceName,
          title: vodData.vodName
        });
        return `${episodeName}$${playId}`;
      }).filter(Boolean);
      videos.push({
        vod_id: vodId,
        vod_name: text(vodData.vodName),
        vod_pic: text(vodData.vodPic),
        type_name: text(vodData.vodClass || vodData.typeName),
        vod_remarks: text(vodData.vodRemarks),
        vod_year: text(vodData.vodYear || text(vodData.vodPubdate).slice(0, 4)),
        vod_area: text(vodData.vodArea),
        vod_lang: text(vodData.vodLang),
        vod_director: text(vodData.vodDirector),
        vod_actor: text(vodData.vodActor),
        vod_content: stripHtml(vodData.vodContent || vodData.content || ""),
        vod_play_from: episodes.length ? sourceName : "",
        vod_play_url: episodes.join("#")
      });
    } catch (error) {
      console.error("jinpai detail failed:", id, error.message);
    }
  }
  return { list: videos };
}
async function play(inReq, _outResp) {
  const rawPlayId = text(inReq.body?.id);
  const playMeta = parsePlayId(rawPlayId);
  if (!playMeta?.vodId || !playMeta?.nid) {
    return { parse: 0, url: "", header: {} };
  }
  try {
    const params = { clientType: "3", id: playMeta.vodId, nid: playMeta.nid };
    const res = await fetchJson(inReq, "/api/mw-movie/anonymous/v2/video/episode/url", params);
    const data = res?.data || {};
    const rawList = Array.isArray(data.list) ? data.list : [];
    const urls = sortPlaybackUrlsByQuality(rawList.map(buildPlaybackUrlEntry).filter(Boolean));
    const header = { "User-Agent": MOBILE_UA };
    if (!urls.length) {
      const single = buildPlaybackUrlEntry(data);
      if (single) urls.push(single);
    }
    if (!urls.length) return { parse: 0, url: "", data: "", urls: [], header };
    return {
      parse: 0,
      url: urls[0].url,
      data: urls[0].url,
      urls,
      header
    };
  } catch (error) {
    console.error("jinpai play failed:", error.message);
    return { parse: 0, url: "", header: { "User-Agent": MOBILE_UA } };
  }
}
async function search(inReq, _outResp) {
  const keyword = text(inReq.body?.wd);
  const page = Math.max(1, Number.parseInt(inReq.body?.page || 1, 10));
  const pageSize = 30;
  if (!keyword) return { page, pagecount: page, limit: pageSize, total: 0, list: [] };
  try {
    const params = { keyword, pageNum: String(page), pageSize: String(pageSize) };
    const res = await fetchJson(inReq, "/api/mw-movie/anonymous/video/searchByWordPageable", params);
    const list = (res?.data?.list || []).map(mapVod).filter((v) => v.vod_id && v.vod_name);
    return buildPageResult(page, pageSize, list);
  } catch (error) {
    console.error("jinpai search failed:", error.message);
    return { page, pagecount: page, limit: pageSize, total: 0, list: [] };
  }
}
var jinpai_default = {
  meta: {
    key: "jinpai",
    name: "金牌",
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
  jinpai_default as default
};
