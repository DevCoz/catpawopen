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
var DEFAULT_URL = "https://www.cycani.org";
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
function normalizeSetting(value) {
  return {
    url: normalizeUrl(value?.url),
    username: String(value?.username || "").trim(),
    password: String(value?.password || "")
  };
}
var getSettingCache = async (server) => normalizeSetting(
  await server.db.getObjectDefault("/ciyuancheng", {})
);
var getUrlCache = async (server) => (await getSettingCache(server)).url;
var UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36";
var PAGE_LIMIT = 24;
var SECTION_LIMIT = 100;
var sessions = new WeakMap();
function normalizeText(value) {
  return String(value || "").replace(/&nbsp;/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}
function positiveInt(value, fallback = 1) {
  const number = Number.parseInt(value, 10);
  return Number.isSafeInteger(number) && number > 0 ? number : fallback;
}
function absoluteUrl(value, host) {
  if (!value) return "";
  try {
    const url = new URL(String(value), host);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}
async function api(host, path, { query, body, token } = {}) {
  const url = new URL("/api" + path, host);
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== void 0 && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  const options = {
    headers: {
      "User-Agent": UA,
      Accept: "application/json",
      Referer: host + "/",
      "x-app-name": "cyc_web",
      "x-app-version": "cycweb",
      "x-time-zone": "Asia/Shanghai",
      ...token ? { Authorization: token } : {}
    },
    timeout: 15e3,
    maxContentLength: 3 * 1024 * 1024,
    maxRedirects: token || body ? 0 : 5,
    validateStatus: () => true
  };
  let response;
  try {
    response = body === void 0 ? await req_default.get(url.href, options) : await req_default.post(url.href, body, options);
  } catch {
    throw new Error("次元城请求失败，请检查网络或域名");
  }
  let payload = response.data;
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch {
      throw new Error("次元城接口未返回有效 JSON");
    }
  }
  if (!payload || typeof payload !== "object" || !Object.hasOwn(payload, "code")) {
    throw new Error("次元城接口未返回有效 JSON");
  }
  const code = Number(payload.code);
  if (response.status < 200 || response.status >= 300 || code !== 0) {
    const authFailed = response.status === 401 || [401, 1001, 1002].includes(code);
    throw Object.assign(new Error(authFailed ? "次元城登录已失效" : "次元城接口请求失败（HTTP " + response.status + "，code " + code + "）"), {
      authFailed
    });
  }
  return payload.data;
}
function toVod(item, host) {
  const id = String(item?.video_id ?? item?.id ?? "");
  const name = normalizeText(item?.title);
  if (!/^\d+$/.test(id) || !name) return null;
  return {
    vod_id: id,
    vod_name: name,
    vod_pic: absoluteUrl(item.cover_url, host),
    vod_remarks: normalizeText(item.remarks)
  };
}
function pageResult(data, host, requestedPage) {
  const list = (Array.isArray(data?.list) ? data.list : []).map((item) => toVod(item, host)).filter(Boolean);
  const page = positiveInt(data?.pager?.page, requestedPage);
  const limit = positiveInt(data?.pager?.page_size, PAGE_LIMIT);
  const count = Number(data?.pager?.total);
  const total = Number.isFinite(count) && count >= 0 ? count : list.length;
  return { page, pagecount: Math.max(1, Math.ceil(total / limit)), limit, total, list };
}
function zoneFilters(zone) {
  const filters = [];
  for (const [key, field, name] of [
    ["tag", "categories", "题材"],
    ["area", "areas", "地区"],
    ["language", "languages", "语言"],
    ["year", "years", "年份"]
  ]) {
    const values = Array.isArray(zone.filters?.[field]) ? zone.filters[field] : [];
    const options = [...new Set(values.map(normalizeText))].filter((value) => value && value !== "分类资源不代表全部资源" && value !== "全部");
    if (options.length) filters.push({ key, name, init: "", value: [{ n: "全部", v: "" }, ...options.map((value) => ({ n: value, v: value }))] });
  }
  filters.push({ key: "order_by", name: "排序", init: "update_time", value: [
    { n: "更新时间", v: "update_time" },
    { n: "热度", v: "hits" },
    { n: "评分", v: "score" }
  ] });
  return filters;
}
async function recommendations(host) {
  const data = await api(host, "/index/recommend");
  const seen = new Set();
  return (Array.isArray(data?.list) ? data.list : []).flatMap((group) => group?.videos || []).map((item) => toVod(item, host)).filter((item) => {
    if (!item || seen.has(item.vod_id)) return false;
    seen.add(item.vod_id);
    return true;
  }).slice(0, PAGE_LIMIT);
}
async function home(inReq) {
  const host = await getUrlCache(inReq.server);
  const [data, list] = await Promise.all([
    api(host, "/video-zones"),
    recommendations(host).catch(() => [])
  ]);
  const classes = [];
  const filters = {};
  for (const zone of Array.isArray(data?.list) ? data.list : []) {
    if (!zone?.id || !zone.name) continue;
    const id = String(zone.id);
    classes.push({ type_id: id, type_name: normalizeText(zone.name) });
    filters[id] = zoneFilters(zone);
  }
  return { class: classes, filters, list };
}
async function homeVod(inReq) {
  return { list: await recommendations(await getUrlCache(inReq.server)) };
}
async function category(inReq) {
  const host = await getUrlCache(inReq.server);
  const body = inReq.body || {};
  const id = String(body.id || "1");
  const page = positiveInt(body.page);
  const filters = body.filters || body.extend || body.ext || {};
  const order = filters.order_by || filters.by || filters.sort || "update_time";
  const data = await api(host, "/videos", { query: {
    page,
    page_size: PAGE_LIMIT,
    zone_id: { 20: "1", 21: "2" }[id] || id,
    tag: filters.tag || filters.class,
    year: filters.year,
    area: filters.area,
    language: filters.language,
    order_by: order === "time" ? "update_time" : order
  } });
  return pageResult(data, host, page);
}
async function search(inReq) {
  const page = positiveInt(inReq.body?.page);
  const keyword = String(inReq.body?.wd || "").trim();
  if (!keyword) return { page, pagecount: 1, limit: PAGE_LIMIT, total: 0, list: [] };
  const host = await getUrlCache(inReq.server);
  const data = await api(host, "/videos/search", { query: { q: keyword, page, page_size: PAGE_LIMIT } });
  return pageResult(data, host, page);
}
function playLabel(value) {
  return normalizeText(value).replace(/[$#]/g, " ").trim();
}
async function sections(host, videoId, code) {
  const episodes = [];
  const seen = new Set();
  for (let page = 1; ; page++) {
    const data = await api(host, "/videos/" + videoId + "/sections", { query: { player_code: code, page, page_size: SECTION_LIMIT } });
    const rows = Array.isArray(data?.list) ? data.list : [];
    let added = 0;
    for (const item of rows) {
      const id = String(item?.id || "");
      if (!/^\d+$/.test(id) || seen.has(id)) continue;
      seen.add(id);
      added++;
      episodes.push((playLabel(item.title) || "第" + (episodes.length + 1) + "集") + "$section:" + id);
    }
    const limit = positiveInt(data?.pager?.page_size, SECTION_LIMIT);
    const total = Number(data?.pager?.total);
    if (!added || (Number.isFinite(total) ? page * limit >= total : rows.length < limit)) break;
  }
  return episodes;
}
async function detail(inReq) {
  const host = await getUrlCache(inReq.server);
  const ids = Array.isArray(inReq.body?.id) ? inReq.body.id : [inReq.body?.id];
  const list = [];
  for (const raw of ids.filter(Boolean)) {
    let id = String(raw).trim();
    try {
      id = String(JSON.parse(id)?.id || id);
    } catch {
    }
    if (!/^\d+$/.test(id)) continue;
    const data = await api(host, "/videos/" + id);
    const vod = toVod(data, host);
    if (!vod) continue;
    const sources = Array.isArray(data.play_from) ? data.play_from : [];
    const lines = await Promise.all(sources.filter((item) => item?.code).map(async (item, index) => ({
      name: playLabel(item.title) || "CYC_" + (index + 1),
      episodes: await sections(host, id, item.code)
    })));
    const available = lines.filter((line) => line.episodes.length);
    const textList = (value) => Array.isArray(value) ? value.map(normalizeText).filter(Boolean).join(",") : normalizeText(value);
    list.push({
      ...vod,
      vod_year: String(data.year || ""),
      vod_area: normalizeText(data.area),
      type_name: textList(data.categories),
      vod_actor: textList(data.actor),
      vod_director: textList(data.director),
      vod_content: normalizeText(data.description),
      vod_play_from: available.map((line) => line.name).join("$$$"),
      vod_play_url: available.map((line) => line.episodes.join("#")).join("$$$")
    });
  }
  return { list };
}
async function sessionFor(server) {
  const setting = await getSettingCache(server);
  let state = sessions.get(server);
  if (!state || ["url", "username", "password"].some((key) => state.setting[key] !== setting[key])) {
    state = { setting, token: "", loginPromise: null };
    sessions.set(server, state);
  }
  return state;
}
async function login(state) {
  if (state.token) return state.token;
  const { url, username, password } = state.setting;
  if (!username || !password) throw new Error("次元城播放需要登录，请在站源设置中填写账号和密码");
  if (!state.loginPromise) {
    state.loginPromise = (async () => {
      let data;
      try {
        data = await api(url, "/auth/login", { body: { username, password } });
      } catch {
        throw new Error("次元城登录失败，请检查账号、密码或网络");
      }
      if (typeof data?.token !== "string" || !data.token.trim()) throw new Error("次元城登录未返回有效令牌");
      state.token = data.token.trim();
      return state.token;
    })().finally(() => {
      state.loginPromise = null;
    });
  }
  return state.loginPromise;
}
async function play(inReq) {
  const match = String(inReq.body?.id || "").match(/^section:([1-9]\d*)$/);
  if (!match) throw new Error("次元城播放信息已更新，请刷新详情后重试");
  const state = await sessionFor(inReq.server);
  const token = await login(state);
  const path = "/v2/sections/" + match[1] + "/play-url";
  let data;
  try {
    data = await api(state.setting.url, path, { token });
  } catch (error) {
    if (!error.authFailed) throw error;
    if (state.token === token) state.token = "";
    data = await api(state.setting.url, path, { token: await login(state) });
  }
  const url = String(data?.url || "").trim();
  if (!/^https?:\/\//i.test(url) || !absoluteUrl(url, state.setting.url)) throw new Error("次元城未返回有效播放地址");
  return { parse: 0, jx: 0, url, header: { "User-Agent": UA, Referer: state.setting.url + "/" } };
}
var ciyuancheng_default = {
  meta: { key: "ciyuancheng", name: "次元城", type: 3 },
  api: async (fastify) => {
    fastify.post("/init", async () => ({}));
    fastify.post("/home", home);
    fastify.post("/homeVod", homeVod);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.post("/search", search);
  },
  check: getUrlCache
};
export {
  ciyuancheng_default as default
};
