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
import { init, detail as panDetail, play, proxy, getPanInfos } from "@catpaw/pan";
var DEFAULT_URL = "https://www.miniyingshi.com";
function normalizeUrl(value) {
  const raw = String(value || "").trim() || DEFAULT_URL;
  let url;
  try {
    url = new URL(raw.includes("://") ? raw : "https://" + raw);
  } catch {
  }
  if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw Object.assign(new Error("请输入有效的迷你影视域名"), { statusCode: 400 });
  }
  return url.origin;
}
var getSettingCache = async (server) => {
  const setting = await server.db.getObjectDefault("/miniyingshi", {}) || {};
  return { url: normalizeUrl(setting.url), username: String(setting.username || "").trim(), password: String(setting.password || "") };
};
var getUrlCache = async (server) => (await getSettingCache(server)).url;
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
var CLASSES = [{ type_id: "1", type_name: "电影" }, { type_id: "2", type_name: "剧集" }, { type_id: "4", type_name: "综艺" }, { type_id: "3", type_name: "动漫" }];
var PROVIDERS = { 1: "xunlei", 2: "baidu", 3: "quark", 4: "ali", 5: "uc", 6: "123", 7: "115", 8: "tianyi", 9: "guangyapan" };
var SORTS = [["updated", "最近更新"], ["added", "最新收录"], ["released", "上映时间"], ["hot", "热度"], ["doubanScore", "豆瓣评分"], ["netdisk", "网盘最多"]];
var PREFIX = "miniyingshi:";
var GROUP_SIZE = 30;
var sessions = new WeakMap();
var text = (value) => String(value ?? "").trim();
var pageOf = (value) => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : 1;
var validId = (value) => typeof value === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(value);
var emptyPage = (page) => ({ page, pagecount: 1, list: [] });
var fail = (message) => new Error("迷你影视：" + message);
var encode = (value) => PREFIX + Buffer.from(JSON.stringify(value)).toString("base64url");
function decode(value) {
  if (typeof value !== "string" || !value.startsWith(PREFIX) || value.length > 16384) return null;
  try {
    const result = JSON.parse(Buffer.from(value.slice(PREFIX.length), "base64url").toString());
    return result && validId(result.id) && ["video", "group", "resource"].includes(result.kind) ? result : null;
  } catch {
    return null;
  }
}
function checked(response) {
  const code = response.data?.code;
  if (response.status === 401 || code === -2) throw fail("登录已失效，请检查站源设置中的邮箱和密码");
  if (code === 82008) throw fail("邮箱或密码错误");
  if (response.status === 429 || [82010, 83502, 89e3, 89001, 89006].includes(code)) throw fail("访问次数受限，请稍后重试");
  if (response.status !== 200 || code !== 0 || response.data?.data == null) {
    throw fail("接口请求失败（" + (Number.isFinite(code) ? code : "HTTP " + response.status) + "）");
  }
  return response.data.data;
}
function createSession(setting) {
  const cookies = new Map(), cache = new Map();
  let gatePending, authPending, loggedIn = false, authVersion = 0;
  const cookieHeader = (path) => [...cookies.values()].filter((cookie) => cookie.expires > Date.now() && (!cookie.secure || setting.url.startsWith("https:")) && (path === cookie.path || path.startsWith(cookie.path) && (cookie.path.endsWith("/") || path[cookie.path.length] === "/"))).sort((a, b) => b.path.length - a.path.length).map((cookie) => cookie.name + "=" + cookie.value).join("; ");
  async function send(path, body) {
    const url = new URL(setting.url + "/api" + path);
    let response;
    try {
      response = await req_default.request({
        url: url.href,
        method: body === void 0 ? "GET" : "POST",
        data: body,
        headers: {
          "User-Agent": UA,
          Accept: "application/json",
          Origin: setting.url,
          Referer: setting.url + "/",
          "Content-Type": "application/json",
          Cookie: cookieHeader(url.pathname)
        },
        timeout: 15e3,
        maxRedirects: 0,
        maxContentLength: 4 * 1024 * 1024,
        validateStatus: () => true
      });
    } catch {
      throw fail("网络请求失败，请稍后重试");
    }
    const rawCookies = response.headers?.["set-cookie"];
    for (const raw of Array.isArray(rawCookies) ? rawCookies : rawCookies ? [rawCookies] : []) {
      const parts = raw.split(";").map(text), at = parts[0].indexOf("=");
      if (at < 1) continue;
      const attrs = Object.fromEntries(parts.slice(1).map((part) => {
        const i = part.indexOf("=");
        return [part.slice(0, i < 0 ? void 0 : i).toLowerCase(), i < 0 ? true : part.slice(i + 1)];
      }));
      const domain = String(attrs.domain || url.hostname).replace(/^\./, "").toLowerCase();
      if (url.hostname !== domain && !url.hostname.endsWith("." + domain)) continue;
      const name = parts[0].slice(0, at), value = parts[0].slice(at + 1);
      const cookiePath = String(attrs.path || "").startsWith("/") ? attrs.path : url.pathname.slice(0, url.pathname.lastIndexOf("/")) || "/";
      const age = Number(attrs["max-age"]), expiry = Date.parse(attrs.expires);
      const expires = attrs["max-age"] != null && Number.isFinite(age) ? Date.now() + age * 1e3 : Number.isFinite(expiry) ? expiry : Infinity;
      const key = name + "\n" + cookiePath;
      if (!value || expires <= Date.now()) cookies.delete(key);
      else cookies.set(key, { name, value, path: cookiePath, expires, secure: !!attrs.secure });
    }
    if (typeof response.data === "string") {
      try {
        response.data = JSON.parse(response.data);
      } catch {
        response.data = null;
      }
    }
    return response;
  }
  async function request(path, body) {
    let response = await send(path, body);
    if (response.status === 403 && response.headers?.["x-mys-gate"] === "required") {
      gatePending ??= send("/gate", {}).then((result) => {
        if (result.status !== 200 || result.data?.code !== 0) throw fail("站点访问验证失败");
      }).finally(() => {
        gatePending = void 0;
      });
      await gatePending;
      response = await send(path, body);
    }
    return response;
  }
  async function authenticate(renew = false) {
    if (!renew && loggedIn) return;
    if (authPending) return authPending;
    authPending = (async () => {
      if (renew && cookieHeader("/api/auth/refresh").includes("mys_rt=")) {
        const refreshed = await request("/auth/refresh", {});
        if (refreshed.status === 200 && refreshed.data?.code === 0) {
          loggedIn = true;
          authVersion++;
          return;
        }
        if (refreshed.status !== 401 && ![-2, 82007, 82011, 82012].includes(refreshed.data?.code)) checked(refreshed);
      }
      loggedIn = false;
      if (!setting.username || !setting.password) throw fail("请在站源设置中填写登录邮箱和密码");
      checked(await request("/auth/login", { email: setting.username, password: setting.password }));
      loggedIn = true;
      authVersion++;
    })();
    try {
      await authPending;
    } finally {
      authPending = void 0;
    }
  }
  async function api(path, auth = false) {
    if (auth) await authenticate();
    const version = authVersion;
    let response = await request(path);
    if (response.status === 401 || response.data?.code === -2) {
      if (version === authVersion) await authenticate(true);
      response = await request(path);
    }
    return checked(response);
  }
  async function cached(path) {
    const existing = cache.get(path);
    if (existing?.expires > Date.now()) return existing.promise;
    const entry = { expires: Date.now() + 5 * 60 * 1e3 };
    entry.promise = api(path).catch((error) => {
      if (cache.get(path) === entry) cache.delete(path);
      throw error;
    });
    cache.set(path, entry);
    while (cache.size > 40) cache.delete(cache.keys().next().value);
    return entry.promise;
  }
  return { api, cached };
}
async function session(server) {
  const setting = await getSettingCache(server), key = JSON.stringify(setting);
  let current = sessions.get(server);
  if (current?.key !== key) {
    current = { key, ...createSession(setting) };
    sessions.set(server, current);
  }
  return current;
}
function videoItem(item) {
  const name = text(item.seriesLabel || item.title) + (!item.seriesLabel && item.mediaType !== 1 && Number(item.seasonNumber) > 0 ? " 第" + item.seasonNumber + "季" : "");
  const id = encode({ kind: "video", id: item.id, name, pic: text(item.posterThumbURL) });
  return {
    vod_id: id,
    vod_name: name,
    vod_pic: text(item.posterThumbURL),
    vod_remarks: [item.year, Number(item.netdiskShareCount) > 0 ? "网盘 " + item.netdiskShareCount + " 条" : "暂无网盘"].filter(Boolean).join(" / "),
    vod_tag: "folder",
    type_id: "pan_video",
    type_name: "网盘分组",
    cate: { id, name }
  };
}
function listing(data, page) {
  const pagination = data.pagination || {}, size = Number(pagination.size) || 42;
  const total = Number.isFinite(pagination.total) ? pagination.total : void 0;
  const pagecount = total !== void 0 ? Math.max(1, Math.ceil(total / size)) : page + (pagination.hasMore ? 1 : 0);
  return {
    page,
    pagecount: Math.min(50, pagecount),
    limit: size,
    ...total !== void 0 ? { total } : {},
    list: (Array.isArray(data.list) ? data.list : []).filter((item) => validId(item?.id)).map(videoItem)
  };
}
async function home(inReq) {
  const current = await session(inReq.server), tags = await current.cached("/tags");
  const values = (rows) => [{ n: "全部", v: "" }, ...(rows || []).filter((row) => validId(row.id)).map((row) => ({ n: row.name, v: row.id }))];
  const currentYear = (new Date()).getFullYear();
  const years = Array.from({ length: Math.max(1, currentYear - 2019) }, (_, index) => String(currentYear - index));
  const filters = Object.fromEntries(CLASSES.map((item) => [item.type_id, [
    { key: "genre", name: "", value: values(tags.genres?.filter((tag) => tag.mediaTypeMask & 1 << Number(item.type_id) - 1)) },
    { key: "region", name: "", value: values(tags.regions) },
    { key: "year", name: "", value: [{ n: "全部", v: "" }, ...years.map((year) => ({ n: year, v: year })), ...["2010s", "2000s", "1990s", "1980s"].map((year) => ({ n: year.slice(0, 4) + "年代", v: year })), { n: "更早", v: "earlier" }] },
    { key: "language", name: "", value: values(tags.languages) },
    { key: "sort", name: "", init: "updated", value: SORTS.map(([v, n]) => ({ n, v })) },
    { key: "resource", name: "", init: "1", value: [{ n: "有资源", v: "1" }, { n: "全部", v: "0" }] }
  ]]));
  return { class: CLASSES.map((item) => ({ ...item })), filters };
}
async function groups(current, video) {
  const data = await current.cached("/titles/" + video.id + "/netdisk-shares"), grouped = new Map();
  for (const item of Array.isArray(data.list) ? data.list : []) {
    const panKey = PROVIDERS[item.provider];
    if (!panKey || !validId(item.id) || globalThis.getPanEnabled && !globalThis.getPanEnabled(panKey)) continue;
    if (!grouped.has(panKey)) grouped.set(panKey, new Map());
    grouped.get(panKey).set(item.id, item);
  }
  const pans = getPanInfos(), order = Array.isArray(globalThis.Pans) ? globalThis.Pans.map((pan) => pan.key) : pans.map((pan) => pan.key);
  return [...grouped].map(([key, items]) => ({ pan: pans.find((pan) => pan.key === key), items: [...items.values()] })).filter((group) => group.pan).sort((a, b) => (order.includes(a.pan.key) ? order.indexOf(a.pan.key) : 999) - (order.includes(b.pan.key) ? order.indexOf(b.pan.key) : 999));
}
async function category(inReq) {
  const body = inReq.body || {}, page = pageOf(body.page), route = decode(body.id);
  if (route && ["video", "group"].includes(route.kind)) {
    if (route.kind === "video" && page > 1) return emptyPage(page);
    const all = await groups(await session(inReq.server), route);
    if (route.kind === "video") return { page: 1, pagecount: 1, list: all.map(({ pan, items: items2 }) => {
      const id = encode({ ...route, kind: "group", panKey: pan.key });
      return {
        vod_id: id,
        vod_name: pan.name,
        vod_pic: pan.pic,
        vod_remarks: items2.length + "条资源",
        vod_tag: "folder",
        type_id: "pan_category",
        type_name: "网盘分组",
        panType: pan.key,
        cate: { id, name: pan.name }
      };
    }) };
    const hit = all.find((group) => group.pan.key === route.panKey), items = hit?.items || [];
    return {
      page,
      pagecount: Math.max(1, Math.ceil(items.length / GROUP_SIZE)),
      limit: GROUP_SIZE,
      total: items.length,
      list: items.slice((page - 1) * GROUP_SIZE, page * GROUP_SIZE).map((item) => ({
        vod_id: encode({ kind: "resource", id: item.id, titleId: route.id, panKey: route.panKey, name: text(item.title) || route.name, pic: route.pic }),
        vod_name: text(item.title) || route.name,
        vod_pic: route.pic || hit.pan.pic,
        vod_remarks: hit.pan.name
      }))
    };
  }
  if (!CLASSES.some((item) => item.type_id === String(body.id)) || page > 50) return emptyPage(page);
  const f = body.filters || {}, query = new URLSearchParams({ mediaType: String(body.id), page: String(page), sort: SORTS.some(([key]) => key === f.sort) ? f.sort : "updated" });
  for (const [key, upstream] of [["genre", "genres"], ["region", "regions"], ["language", "languages"]]) if (validId(f[key])) query.set(upstream, f[key]);
  const year = text(f.year);
  if (/^\d{4}$/.test(year)) {
    query.set("yearFrom", year);
    query.set("yearTo", year);
  } else if (/^\d{4}s$/.test(year)) {
    query.set("yearFrom", year.slice(0, 4));
    query.set("yearTo", String(Number(year.slice(0, 4)) + 9));
  } else if (year === "earlier") query.set("yearTo", "1979");
  if (f.resource !== "0") query.set("hasResource", "true");
  return listing(await (await session(inReq.server)).api("/titles?" + query), page);
}
async function search(inReq) {
  const page = pageOf(inReq.body?.page), wd = text(inReq.body?.wd);
  if (!wd || page > 50) return emptyPage(page);
  return listing(await (await session(inReq.server)).api("/search/titles?" + new URLSearchParams({ q: wd, page: String(page) })), page);
}
async function detail(inReq) {
  const ids = Array.isArray(inReq.body?.id) ? inReq.body.id : [inReq.body?.id], list = [];
  for (const id of ids) {
    const resource = decode(id), pan = getPanInfos().find((pan2) => pan2.key === resource?.panKey);
    if (resource?.kind !== "resource" || !pan) continue;
    const credential = await (await session(inReq.server)).api("/netdisk-shares/" + resource.id + "/credential", true);
    let url;
    try {
      url = new URL(credential.shareURL);
    } catch {
      throw fail("分享链接无效");
    }
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || !pan.validator(url.href)) throw fail("分享链接与网盘类型不匹配");
    const code = text(credential.accessCode);
    if (code && ["baidu", "123", "115", "xunlei"].includes(pan.key)) url.searchParams.set(pan.key === "115" ? "password" : "pwd", code);
    const shareUrl = url.href + (code && pan.key === "tianyi" ? " 访问码:" + code : "");
    const parsed = await panDetail([shareUrl], inReq);
    list.push({
      vod_id: id,
      vod_name: text(resource.name),
      vod_pic: text(resource.pic) || pan.pic,
      vod_play_from: parsed.froms,
      vod_play_url: parsed.urls,
      vod_links: parsed.links
    });
  }
  return { list };
}
var miniyingshi_default = {
  meta: { key: "miniyingshi", name: "迷你影视", type: 3 },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/search", search);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.get("/proxy/:site/:what/:flag/:shareId/:fileId/:end", proxy);
  },
  check: getUrlCache
};
export {
  miniyingshi_default as default
};
