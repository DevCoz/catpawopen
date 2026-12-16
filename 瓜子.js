import { createAppClient } from "@catpaw/guazi-client";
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
var SITE = "https://gz360.tv";
var API = "https://haiwaiapi.1fc8ab0.com/Pc";
var PAGE_SIZE = 20;
var appPlayHeaders = { "User-Agent": "Lavf/57.83.100" };
var playHeaders = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Referer: `${SITE}/`
};
async function apiRequest(path, payload = {}) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let response;
    try {
      response = await req_default.post(`${API}${path}`, payload, {
        headers: { ...playHeaders, Origin: SITE, "Content-Type": "application/json" },
        timeout: 15e3,
        validateStatus: () => true
      });
    } catch {
      if (attempt === 0) continue;
      throw new Error(`瓜子网页接口连接失败：${path}`);
    }
    if (response.status >= 500 && attempt === 0) continue;
    if (response.status !== 200) {
      throw new Error(`瓜子网页接口 HTTP ${response.status}：${path}`);
    }
    const result = response.data;
    if (Number(result?.code) !== 200 || !result.data || typeof result.data !== "object") {
      throw new Error(`瓜子网页接口返回无效数据：${path}`);
    }
    return result.data;
  }
}
function text(value) {
  return String(value ?? "").trim();
}
function pageNumber(value) {
  const page = Number.parseInt(value, 10);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}
function extractVodId(value) {
  const parts = text(value).split("/");
  return parts.length <= 2 && /^[1-9][0-9]*$/.test(parts[0]) ? parts[0] : "";
}
function mediaUrl(value) {
  try {
    const url = new URL(text(value));
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}
function remarks(item) {
  const supplied = text(item.vod_remarks || item.new_continue);
  if (supplied) return supplied;
  const count = text(item.vod_continu);
  if (count && !/^[0-9]+$/.test(count)) return count;
  const type = text(item.t_id || item.cid || item.d_type);
  if (type === "1") return "电影";
  if (text(item.vod_title)) return text(item.vod_title);
  if (!Number(count)) return "";
  const unit = type === "3" ? "期" : "集";
  return item.is_end === true ? `全${count}${unit}` : `更新至${count}${unit}`;
}
function toVideoItem(item) {
  return {
    vod_id: text(item.vod_id),
    vod_name: text(item.vod_name),
    vod_pic: text(item.vod_pic || item.pic),
    vod_remarks: remarks(item)
  };
}
function filterGroup(key, entries) {
  const values = [];
  for (const entry of Object.values(entries || {})) {
    if (entry?.value == null || !text(entry.name)) continue;
    const value = text(entry.value);
    const v = value === "0" ? "" : value;
    if (!values.some((item) => item.v === v)) {
      values.push({ n: v === "" ? "全部" : text(entry.name), v });
    }
  }
  if (key !== "sort" && !values.some((item) => item.v === "")) values.unshift({ n: "全部", v: "" });
  return values.length > 1 ? { key, name: "", init: key === "sort" ? values[0].v : "", value: values } : null;
}
async function init() {
  return {};
}
async function home() {
  const data = await apiRequest("/Search/GetCondition");
  if (!Array.isArray(data.column)) throw new Error("瓜子网页分类数据无效");
  const classes = [];
  const filters = {};
  for (const column of data.column) {
    const id = text(column.value);
    if (!/^[0-9]+$/.test(id) || id === "0" || id === "75" || !text(column.name)) continue;
    classes.push({ type_id: id, type_name: text(column.name) });
    filters[id] = [
      filterGroup("class", column.class),
      filterGroup("area", data.area),
      filterGroup("year", data.year),
      filterGroup("sort", data.sort)
    ].filter(Boolean);
  }
  return { class: classes, filters };
}
function emptyPage(page = 1) {
  return { page, pagecount: 0, limit: PAGE_SIZE, total: 0, list: [] };
}
async function getList(tid, page, filters = {}, keywords = "") {
  const requestedSort = text(filters.sort);
  const sort = requestedSort === "d_hits" ? "d_score" : requestedSort;
  const data = await apiRequest("/Search/GetConditionList", {
    tid,
    class: text(filters.class) || "0",
    area: text(filters.area) || "0",
    year: text(filters.year) || "0",
    sort: ["d_id", "d_addtime", "d_score"].includes(sort) ? sort : "d_id",
    keywords,
    page,
    pageSize: PAGE_SIZE
  });
  if (!Array.isArray(data.list)) throw new Error("瓜子网页列表数据无效");
  const total = Math.max(0, Number(data.total) || 0);
  const limit = Number(data.pageSize) > 0 ? Number(data.pageSize) : PAGE_SIZE;
  return {
    page: pageNumber(data.page || page),
    pagecount: Math.ceil(total / limit),
    limit,
    total,
    list: data.list.filter((item) => item?.vod_id).map(toVideoItem)
  };
}
async function category(inReq) {
  const body = inReq.body || {};
  const id = text(body.id);
  const page = pageNumber(body.page);
  if (!/^[1-9][0-9]*$/.test(id) || id === "75") return emptyPage(page);
  return getList(id, page, body.filters || {});
}
async function search(inReq) {
  const body = inReq.body || {};
  const keyword = text(body.wd);
  const page = pageNumber(body.page);
  return keyword ? getList("0", page, {}, keyword) : emptyPage(page);
}
async function getEpisodes(vodId) {
  const data = await apiRequest("/Resource/GetOnePlayList", { vod_id: vodId, page: 1, pageSize: 0 });
  if (!Array.isArray(data.urls)) throw new Error("瓜子网页剧集数据无效");
  return data.urls.filter((item) => item && ![true, 1, "1"].includes(item.isApp) && /^[1-9][0-9]*$/.test(text(item.vurl_id)) && mediaUrl(item.url));
}
function encodePlayId(vodId, vurlId) {
  return `gz:${Buffer.from(JSON.stringify({ vodId, vurlId: text(vurlId) })).toString("base64url")}`;
}
function decodePlayId(value) {
  let result;
  if (value.startsWith("gz:")) {
    try {
      result = JSON.parse(Buffer.from(value.slice(3), "base64url").toString("utf8"));
    } catch {
      return null;
    }
  } else {
    const params = new URLSearchParams(value.split("||")[0]);
    result = { vodId: params.get("vod_d_id") || params.get("vod_id"), vurlId: params.get("vurl_id") };
  }
  return result && /^[1-9][0-9]*$/.test(text(result.vodId)) && /^[1-9][0-9]*$/.test(text(result.vurlId)) ? { vodId: text(result.vodId), vurlId: text(result.vurlId) } : null;
}
function getResolutionScore(value) {
  const resolution = text(value).toLowerCase();
  if (resolution === "8k") return 4320;
  if (resolution === "4k") return 2160;
  return Number.parseInt(resolution, 10) || { 超清: 1080, 高清: 720, 标清: 480 }[resolution] || 0;
}
function appPlayParams(value, vodId, vurlId) {
  const params = new URLSearchParams(text(value));
  if ((params.get("vod_d_id") || params.get("vod_id")) !== vodId || params.get("vurl_id") !== vurlId) return null;
  const domain = params.get("domain_type");
  const resolution = params.get("resolution");
  if (!/^[0-9]+$/.test(domain || "") || !/^[a-z0-9]{1,8}$/i.test(resolution || "") || !getResolutionScore(resolution)) return null;
  return { vod_d_id: vodId, vurl_id: vurlId, domain_type: domain, resolution, type: "play" };
}
function episodeName(value) {
  return text(value).replaceAll("$", "＄").replaceAll("#", "＃");
}
async function appLines(app, vodId) {
  const data = await app.request("/Resource/Vod/showOne", { d_id: vodId });
  if (!Array.isArray(data.vurl_clouds)) throw new Error("瓜子APP线路数据无效");
  const clouds = [...new Map(data.vurl_clouds.filter((c) => /^[1-9][0-9]*$/.test(text(c?.id))).map((c) => [text(c.id), c])).values()];
  const results = await Promise.allSettled(clouds.map(async (cloud) => {
    const data2 = await app.request("/Resource/Vurl/show", { vod_d_id: vodId, vurl_cloud_id: text(cloud.id) });
    if (!Array.isArray(data2.list)) throw new Error("瓜子APP剧集数据无效");
    const seen = new Set();
    const episodes = [];
    for (const episode of data2.list) {
      const vurlId = text(episode?.id);
      if (!/^[1-9][0-9]*$/.test(vurlId) || seen.has(vurlId) || ["0", 0, false].includes(episode.pay_playable)) continue;
      const choices = Object.values(episode.play || {}).map((item) => appPlayParams(item?.param, vodId, vurlId)).filter(Boolean).sort((a, b) => getResolutionScore(b.resolution) - getResolutionScore(a.resolution));
      if (!choices.length) continue;
      seen.add(vurlId);
      const id = "gza:" + Buffer.from(JSON.stringify({ vodId, vurlId, params: choices[0] })).toString("base64url");
      episodes.push(episodeName(episode.title || episodes.length + 1) + "$" + id);
    }
    return { name: "瓜子APP", urls: episodes.join("#") };
  }));
  const lines = results.filter((r) => r.status === "fulfilled").map((r) => r.value).filter((r) => r.urls);
  if (!lines.length && results.some((r) => r.status === "rejected")) throw results.find((r) => r.status === "rejected").reason;
  return lines;
}
async function detail(inReq, app) {
  const value = inReq.body?.id;
  const ids = Array.isArray(value) ? value : [value];
  const list = [];
  for (const rawId of ids) {
    const vodId = extractVodId(rawId);
    if (!vodId) continue;
    const [info, web, mobile] = await Promise.allSettled([
      apiRequest("/Resource/GetVodInfo", { vod_id: vodId }),
      getEpisodes(vodId),
      appLines(app, vodId)
    ]);
    if (info.status === "rejected") throw info.reason;
    const vod = info.value.vodInfo;
    if (!vod?.vod_id) continue;
    const lines = mobile.status === "fulfilled" ? mobile.value : [];
    if (mobile.status === "rejected") inReq.server?.log?.warn("瓜子APP线路暂不可用");
    if (web.status === "rejected" && !lines.length) throw web.reason;
    const episodes = web.status === "fulfilled" ? web.value : [];
    const seen = new Set();
    const playList = [];
    for (const episode of episodes) {
      const id = text(episode.vurl_id);
      if (seen.has(id)) continue;
      seen.add(id);
      const name = text(episode.name || episode.title || playList.length + 1).replaceAll("$", "＄").replaceAll("#", "＃");
      playList.push(`${name}$${encodePlayId(vodId, id)}`);
    }
    if (playList.length) lines.push({ name: "瓜子网页", urls: playList.join("#") });
    list.push({
      ...toVideoItem(vod),
      vod_id: text(rawId),
      vod_year: text(vod.vod_year).slice(0, 4),
      vod_area: text(vod.vod_area),
      vod_actor: text(vod.vod_actor),
      vod_director: text(vod.vod_director || vod.vod_directed),
      vod_content: text(vod.vod_use_content || vod.vod_content),
      vod_play_from: lines.map((line) => line.name).join("$$$"),
      vod_play_url: lines.map((line) => line.urls).join("$$$")
    });
  }
  return { list };
}
async function play(inReq, app) {
  const rawId = text(inReq.body?.id);
  if (rawId.startsWith("gza:")) {
    let params;
    try {
      const id2 = JSON.parse(Buffer.from(rawId.slice(4), "base64url").toString("utf8"));
      if (/^[1-9][0-9]*$/.test(id2.vodId) && /^[1-9][0-9]*$/.test(id2.vurlId)) {
        params = appPlayParams(new URLSearchParams(id2.params), text(id2.vodId), text(id2.vurlId));
      }
    } catch {
    }
    if (!params) return { parse: 0, url: "", header: appPlayHeaders };
    const data = await app.request("/Resource/VurlDetail/showOne", params);
    if (data.vurl_id != null && text(data.vurl_id) !== params.vurl_id) throw new Error("瓜子APP返回了其他剧集");
    const url = mediaUrl(data.url || data.play_url || data.m3u8_url);
    if (!url) throw new Error("瓜子APP未返回可播放地址");
    return { parse: 0, url, header: appPlayHeaders };
  }
  const directUrl = mediaUrl(rawId);
  if (directUrl) return { parse: 0, url: directUrl, header: playHeaders };
  const id = decodePlayId(rawId);
  if (!id) return { parse: 0, url: "", header: playHeaders };
  const matches = (await getEpisodes(id.vodId)).filter((episode) => text(episode.vurl_id) === id.vurlId).sort((a, b) => getResolutionScore(b.resolution) - getResolutionScore(a.resolution));
  return { parse: 0, url: mediaUrl(matches[0]?.url), header: playHeaders };
}
var guazi_default = {
  meta: {
    key: "guazi",
    name: "瓜子",
    type: 3
  },
  api: async (fastify) => {
    const app = createAppClient(fastify);
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/detail", (inReq) => detail(inReq, app));
    fastify.post("/play", (inReq) => play(inReq, app));
    fastify.post("/search", search);
  }
};
export {
  guazi_default as default
};
