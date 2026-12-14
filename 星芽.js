import crypto from "node:crypto";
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
var API = "https://app.whjzjx.cn";
var LOGIN_API = "https://u.shytkjgs.com/user/v3/account/login";
var LOGIN_KEY = "B@ecf920Od8A4df7";
var UA = "okhttp/4.10.0";
var PAGE_SIZE = 24;
var authToken = "";
var loginPromise = null;
function md5(text2) {
  return crypto.createHash("md5").update(String(text2 ?? "")).digest("hex");
}
function encryptLoginPayload(text2) {
  const cipher = crypto.createCipheriv("aes-128-ecb", Buffer.from(LOGIN_KEY, "utf8"), null);
  return Buffer.concat([cipher.update(String(text2), "utf8"), cipher.final()]).toString("base64");
}
function headers(extra = {}) {
  const base = {
    "User-Agent": UA,
    platform: "1",
    version_name: "3.9.2",
    Referer: `${API}/`
  };
  if (authToken) base.Authorization = authToken;
  return { ...base, ...extra };
}
async function performLogin() {
  try {
    const now = Date.now();
    const payload = {
      first_install_time: now,
      last_update_time: now,
      install_first_open: true,
      package_name: "com.jz.xydj",
      device: md5(String(now)),
      timestamp: now
    };
    const encrypted = encryptLoginPayload(JSON.stringify(payload));
    const resp = await req_default.post(LOGIN_API, encrypted, {
      headers: headers({ "Content-Type": "application/json; charset=utf-8" }),
      transformRequest: [(data) => data]
    });
    authToken = String(resp.data?.data?.token || "");
  } catch (error) {
    console.error("XingYa init failed:", error.message || error);
  }
}
async function init(_inReq, _outResp) {
  await ensureLogin();
  return {};
}
async function ensureLogin() {
  if (authToken) return;
  if (!loginPromise) {
    const promise = performLogin().finally(() => {
      if (loginPromise === promise) loginPromise = null;
    });
    loginPromise = promise;
  }
  await loginPromise;
}
function text(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}
function asArray(value) {
  return Array.isArray(value) ? value : [];
}
function vodItem(item = {}) {
  return {
    vod_id: String(item.id ?? ""),
    vod_name: text(item.title),
    vod_pic: text(item.cover_url),
    vod_remarks: item.total ? `${item.total}集` : text(item.score_str)
  };
}
function buildFilters(data) {
  const filters = {};
  for (const item of asArray(data?.list)) {
    const typeId = String(item.id ?? "").trim();
    if (!typeId) continue;
    const group = [];
    const classValues = asArray(item.alg_class).map((entry) => {
      const name = text(entry.class_name);
      const value = String(entry.id ?? "").trim();
      return name === "全部" || value === "0" ? { n: "全部", v: "" } : { n: name, v: value };
    }).filter((entry) => entry.n);
    const rankValues = asArray(item.first_level_ranking).map((entry) => ({ n: text(entry.name), v: String(entry.id ?? "") })).filter((entry) => entry.n && entry.v);
    if (classValues.length) group.push({ key: "class", name: "", init: "", value: classValues });
    if (rankValues.length) group.push({ key: "rank", name: "", init: "1", value: rankValues });
    if (group.length) filters[typeId] = group;
  }
  return filters;
}
async function apiGet(path, options = {}) {
  await ensureLogin();
  const resp = await req_default.get(`${API}${path}`, {
    ...options,
    headers: { ...headers(), ...options.headers || {} }
  });
  return resp.data || {};
}
async function apiPost(path, data = {}) {
  await ensureLogin();
  const resp = await req_default.post(`${API}${path}`, data, { headers: headers() });
  return resp.data || {};
}
async function home(_inReq, _outResp) {
  try {
    const data = await apiGet("/cloud/v2/theater/classes");
    const body = data.data || {};
    const classes = asArray(body.list).filter((item) => !String(item.show_type || "").includes("Bookstore")).map((item) => ({ type_id: String(item.id ?? ""), type_name: text(item.class_name) })).filter((item) => item.type_id && item.type_name);
    return { class: classes, filters: buildFilters(body) };
  } catch (error) {
    console.error("XingYa home failed:", error.message || error);
    return { class: [], filters: {} };
  }
}
async function category(inReq, _outResp) {
  try {
    const typeId = String(inReq.body?.id || "");
    const page = Math.max(parseInt(inReq.body?.page || 1, 10) || 1, 1);
    const extend = inReq.body?.filters || inReq.body?.extend || {};
    let rawList = [];
    if (typeId === "9") {
      if (page > 1) return { page, pagecount: 1, limit: 0, total: 0, list: [] };
      const rank = extend.rank || "1";
      const data = await apiGet(`/cloud/v1/first_level_ranking/detail?id=${encodeURIComponent(rank)}`);
      rawList = asArray(data.data?.list);
    } else {
      const classId = extend.class || "0";
      const data = await apiGet("/cloud/v2/theater/home_page", {
        params: { theater_class_id: typeId, class2_ids: classId, type: 1, page_num: page, page_size: PAGE_SIZE }
      });
      rawList = asArray(data.data?.list).map((item) => item.theater || item);
    }
    const list = rawList.map(vodItem).filter((item) => item.vod_id && item.vod_name);
    return {
      page,
      pagecount: list.length >= PAGE_SIZE ? page + 1 : page,
      limit: typeId === "9" ? list.length : PAGE_SIZE,
      total: list.length,
      list
    };
  } catch (error) {
    console.error("XingYa category failed:", error.message || error);
    return { page: 1, pagecount: 1, limit: 0, total: 0, list: [] };
  }
}
async function detail(inReq, _outResp) {
  try {
    const rawId = Array.isArray(inReq.body?.id) ? inReq.body.id[0] : inReq.body?.id;
    const id = String(rawId || "");
    if (!id) return { list: [] };
    const data = await apiGet("/v2/theater_parent/detail", { params: { theater_parent_id: id } });
    const item = data.data || {};
    const vod = {
      vod_id: id,
      vod_name: text(item.title),
      vod_pic: text(item.cover_url),
      type_name: asArray(item.desc_tags).map(text).filter(Boolean).join(","),
      vod_content: text(item.introduction),
      vod_play_from: "",
      vod_play_url: ""
    };
    const line = asArray(item.theaters).map((episode, index) => {
      const name = episode.num || `第${index + 1}集`;
      const url = text(episode.son_video_url);
      return url ? `${name}$${url}` : "";
    }).filter(Boolean).join("#");
    if (line) {
      vod.vod_play_from = "星芽";
      vod.vod_play_url = line;
    }
    return { list: [vod] };
  } catch (error) {
    console.error("XingYa detail failed:", error.message || error);
    return { list: [] };
  }
}
async function play(inReq, _outResp) {
  const url = text(inReq.body?.id);
  return { url, header: headers(), parse: 0 };
}
async function search(inReq, _outResp) {
  try {
    const keyword = text(inReq.body?.wd);
    const page = Math.max(parseInt(inReq.body?.page || 1, 10) || 1, 1);
    if (!keyword) return { page, pagecount: 1, list: [] };
    const data = await apiPost("/v3/search", { text: keyword });
    const list = asArray(data.data?.theater?.search_data).map(vodItem).filter((item) => item.vod_id && item.vod_name);
    return { page, pagecount: 1, list };
  } catch (error) {
    console.error("XingYa search failed:", error.message || error);
    return { page: 1, pagecount: 1, list: [] };
  }
}
var xingya_default = {
  meta: {
    key: "xingya",
    name: "星芽",
    type: 3
  },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.post("/search", search);
  }
};
export {
  xingya_default as default
};
