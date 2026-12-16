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
var PC_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/95.0.4638.54 Safari/537.36";
import { init, detail as panDetail, play, proxy, getPanInfos } from "@catpaw/pan";
var BASE_URL = "https://quanpan.xyz";
var HEADERS = { "User-Agent": PC_UA, Referer: `${BASE_URL}/`, Accept: "application/json" };
var PAGE_SIZE = 30;
var CACHE_TTL_MS = 5 * 60 * 1e3;
var searchCache = new Map();
var PAN_NAMES = {
  quark: "夸克网盘",
  baidu: "百度网盘",
  xunlei: "迅雷网盘",
  uc: "UC网盘",
  yidong: "移动云盘",
  guangyapan: "光鸭云盘",
  ali: "阿里云盘",
  tianyi: "天翼云盘",
  "115": "115网盘",
  "123": "123网盘"
};
var token = "";
var tokenExpiresAt = 0;
var tokenPromise = null;
async function send(path, options = {}) {
  try {
    return await req_default.request({
      url: `${BASE_URL}${path}`,
      timeout: 3e4,
      validateStatus: () => true,
      ...options,
      headers: { ...HEADERS, ...options.headers }
    });
  } catch (_) {
    throw new Error("全盘搜网络请求失败，请稍后重试");
  }
}
function unwrap(response) {
  const json = response.data;
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`全盘搜接口返回 HTTP ${response.status}`);
  }
  if (!json || typeof json !== "object" || Array.isArray(json) || json.code !== void 0 && json.code !== 0 && json.code !== 200) {
    throw new Error("全盘搜接口返回异常");
  }
  return json.data && typeof json.data === "object" ? json.data : json;
}
async function ensureToken(rejectedToken = "") {
  if (token && token !== rejectedToken && Date.now() < tokenExpiresAt) return token;
  if (tokenPromise) return tokenPromise;
  tokenPromise = (async () => {
    const data = unwrap(await send("/api/auth/token"));
    if (typeof data.token !== "string" || !data.token) throw new Error("全盘搜匿名认证失败");
    const ttl = Number(data.ttl_ms) > 0 ? Number(data.ttl_ms) : 9e5;
    token = data.token;
    tokenExpiresAt = Date.now() + ttl - Math.min(18e4, ttl / 5);
    return token;
  })();
  try {
    return await tokenPromise;
  } finally {
    tokenPromise = null;
  }
}
async function api(path, options = {}) {
  let currentToken = await ensureToken();
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await send(path, { ...options, headers: { "X-QP-K": currentToken } });
    if (attempt === 0 && (response.status === 403 || response.data?.code === 403)) {
      currentToken = await ensureToken(currentToken);
      continue;
    }
    return unwrap(response);
  }
}
async function getResults(keyword) {
  const now = Date.now();
  for (const [key, entry2] of searchCache) {
    if (!entry2.promise && entry2.expiresAt <= now) searchCache.delete(key);
  }
  const cached = searchCache.get(keyword);
  if (cached) return cached.promise || cached.records;
  const entry = { promise: null, records: [], expiresAt: 0 };
  entry.promise = (async () => {
    const results = await Promise.allSettled([
      api("/api/resources", { params: { kw: keyword } }).then((data) => {
        if (!Array.isArray(data.list)) throw new Error("全盘搜收录结果格式异常");
        return data.list;
      }),
      api("/api/search", { method: "POST", data: { kw: keyword, res: "merge", src: "all" } }).then((data) => {
        if (!data.merged_by_type || typeof data.merged_by_type !== "object") {
          throw new Error("全盘搜聚合结果格式异常");
        }
        return Object.values(data.merged_by_type).filter(Array.isArray).flat();
      })
    ]);
    const failure = results.find((result) => result.status === "rejected");
    entry.records = results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
    if (failure && !entry.records.length) throw failure.reason;
    entry.expiresAt = Date.now() + (failure ? 3e4 : CACHE_TTL_MS);
    return entry.records;
  })();
  searchCache.set(keyword, entry);
  while (searchCache.size > 30) searchCache.delete(searchCache.keys().next().value);
  try {
    return await entry.promise;
  } catch (error) {
    if (searchCache.get(keyword) === entry) searchCache.delete(keyword);
    throw error;
  } finally {
    entry.promise = null;
  }
}
function encodeId(kind, data) {
  return `quanpansou_${kind}:` + Buffer.from(JSON.stringify(data), "utf8").toString("base64url");
}
function decodeId(kind, id) {
  const prefix = `quanpansou_${kind}:`;
  if (typeof id !== "string" || !id.startsWith(prefix)) return null;
  try {
    const data = JSON.parse(Buffer.from(id.slice(prefix.length), "base64url").toString("utf8"));
    return data && typeof data === "object" && !Array.isArray(data) ? data : null;
  } catch (_) {
    return null;
  }
}
function cleanText(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}
function normalizeItem(item, keyword = "") {
  try {
    const url = new URL(cleanText(item?.url));
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return null;
    url.protocol = "https:";
    const pan = getPanInfos().find((info) => info.validator(`${url.origin}${url.pathname}`));
    if (!pan) return null;
    const password = url.searchParams.get("pwd") || url.searchParams.get("password") || cleanText(item.password);
    const passwordKey = pan.key === "115" ? "password" : "pwd";
    if (password && ["baidu", "123", "115", "xunlei"].includes(pan.key)) {
      url.searchParams.set(passwordKey, password);
    }
    return {
      url: url.href,
      panKey: pan.key,
      password,
      title: cleanText(item.title || item.note || keyword).replace(/^名称[：:]\s*/, ""),
      time: cleanText(item.time || item.datetime)
    };
  } catch (_) {
    return null;
  }
}
function groupResults(records, keyword) {
  const groups = new Map();
  for (const record of records) {
    const item = normalizeItem(record, keyword);
    if (!item) continue;
    const identity = new URL(item.url);
    identity.searchParams.delete("pwd");
    identity.searchParams.delete("password");
    identity.searchParams.sort();
    if (!groups.has(item.panKey)) groups.set(item.panKey, new Map());
    const group = groups.get(item.panKey);
    const previous = group.get(identity.href);
    if (!previous || !previous.password && item.password) group.set(identity.href, item);
  }
  return groups;
}
function displayPan(key) {
  const pan = getPanInfos().find((info) => info.key === key);
  return { name: pan?.name && pan.name !== key ? pan.name : PAN_NAMES[key] || key, pic: pan?.pic || "" };
}
function pageNumber(body) {
  return Math.max(1, Number.parseInt(body?.page, 10) || 1);
}
function pageResult(page, items, limit = PAGE_SIZE) {
  return {
    page,
    pagecount: Math.max(1, Math.ceil(items.length / limit)),
    limit,
    total: items.length,
    list: items.slice((page - 1) * limit, page * limit)
  };
}
function videoItem(item) {
  const pan = displayPan(item.panKey);
  const date = /^\d{4}-\d{2}-\d{2}/.exec(item.time)?.[0];
  return {
    vod_id: encodeId("resource", item),
    vod_name: item.title || pan.name,
    vod_pic: pan.pic,
    vod_remarks: [pan.name, date && !date.startsWith("0001") ? date : "", item.password ? `码:${item.password}` : ""].filter(Boolean).join(" / "),
    type_name: pan.name
  };
}
async function home() {
  return { class: [], filters: {} };
}
async function search(inReq) {
  const keyword = cleanText(inReq.body?.wd);
  const page = pageNumber(inReq.body);
  if (!keyword || page > 1) return pageResult(page, []);
  const groups = groupResults(await getResults(keyword), keyword);
  const list = getPanInfos().filter((pan) => groups.has(pan.key)).map((pan) => {
    const { name, pic } = displayPan(pan.key);
    const id = encodeId("group", { keyword, panKey: pan.key });
    return {
      vod_id: id,
      vod_name: name,
      vod_pic: pic,
      vod_remarks: `${groups.get(pan.key).size}条结果`,
      vod_tag: "folder",
      type_id: "pan_category",
      type_name: "网盘分类",
      panType: pan.key,
      cate: { id, name }
    };
  });
  return pageResult(page, list);
}
async function category(inReq) {
  const body = inReq.body || {};
  const page = pageNumber(body);
  const group = decodeId("group", body.id || body.type_id || body.categoryId);
  const keyword = cleanText(group?.keyword);
  if (!keyword || !getPanInfos().some((pan) => pan.key === group?.panKey)) return pageResult(page, []);
  const groups = groupResults(await getResults(keyword), keyword);
  const items = [...groups.get(group.panKey)?.values() || []];
  const result = pageResult(page, items);
  result.list = result.list.map(videoItem);
  return result;
}
async function detail(inReq) {
  const ids = Array.isArray(inReq.body?.id) ? inReq.body.id : [inReq.body?.id];
  const list = [];
  for (const id of ids) {
    const payload = decodeId("resource", id);
    const item = payload && normalizeItem(payload);
    if (!item || item.panKey !== payload.panKey) continue;
    const url = item.panKey === "tianyi" && item.password ? `${item.url} 访问码:${item.password}` : item.url;
    const result = await panDetail([url], inReq);
    list.push({
      ...videoItem(item),
      vod_id: id,
      vod_play_from: result.froms,
      vod_play_url: result.urls,
      vod_links: result.links
    });
  }
  return { list };
}
var quanpansou_default = {
  meta: { key: "quanpansou", name: "全盘搜", type: 3 },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/search", search);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.get("/proxy/:site/:what/:flag/:shareId/:fileId/:end", proxy);
  }
};
export {
  quanpansou_default as default
};
