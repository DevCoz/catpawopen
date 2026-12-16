import { createHash } from "node:crypto";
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
import {
  init as panInit,
  detail as panDetail,
  getPanInfos,
  play as panPlay,
  proxy
} from "@catpaw/pan";
var defaultUrl = "https://wn4k.com";
function normalizeUrl(value) {
  return String(value || "").trim().replace(/\/+$/, "") || defaultUrl;
}
function normalizeText(value) {
  return String(value || "").trim();
}
var getSettingCache = async (server) => {
  const setting = await server.db.getObjectDefault("/woniu", {}) || {};
  return {
    url: normalizeUrl(setting.url),
    username: normalizeText(setting.username),
    password: String(setting.password || "")
  };
};
var getUrlCache = async (server) => (await getSettingCache(server)).url;
var DEFAULT_BASE_URL = "https://wn4k.com";
var USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";
var CATEGORY_PAGE_SIZE = 36;
var SEARCH_PAGE_SIZE = 24;
var PAN_GROUP_PAGE_SIZE = 30;
var RESOURCE_GROUP_CACHE_TTL_MS = 5 * 60 * 1e3;
var RESOURCE_GROUP_CACHE_MAX_SIZE = 30;
var VIDEO_ID_PREFIX = "woniu_video@@@";
var GROUP_ID_PREFIX = "woniu_group@@@";
var LINK_ID_PREFIX = "woniu_link@@@";
var classes = [
  { type_id: "1", type_name: "电影" },
  { type_id: "2", type_name: "连续剧" },
  { type_id: "3", type_name: "综艺" },
  { type_id: "4", type_name: "动漫" }
];
var sessionStates = new WeakMap();
var resourceGroupCache = new Map();
function normalizeText2(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}
function normalizeUrl2(value) {
  return String(value || "").trim().replace(/\/+$/, "") || DEFAULT_BASE_URL;
}
function resolveUrl(value, baseUrl = DEFAULT_BASE_URL) {
  try {
    return new URL(String(value || "/"), baseUrl).toString();
  } catch (_) {
    return "";
  }
}
function mergeSetCookies(cookieJar, setCookieHeaders) {
  const headers = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
  headers.filter(Boolean).forEach((header) => {
    const pair = String(header).split(";")[0]?.trim();
    const index = pair.indexOf("=");
    if (index <= 0) return;
    const key = pair.slice(0, index);
    const value = pair.slice(index + 1);
    if (value) cookieJar.set(key, value);
    else cookieJar.delete(key);
  });
}
function cookieHeader(cookieJar) {
  return [...cookieJar.entries()].map(([key, value]) => `${key}=${value}`).join("; ");
}
function buildHeaders(setting, referer = "", cookieJar = null) {
  const headers = {
    "User-Agent": USER_AGENT,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,application/json,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    Referer: referer || setting.baseUrl
  };
  const cookies = cookieJar ? cookieHeader(cookieJar) : "";
  if (cookies) headers.Cookie = cookies;
  return headers;
}
function sessionKey(setting) {
  return createHash("sha256").update(`${setting.baseUrl}
${setting.username}
${setting.password}`).digest("hex");
}
function getSessionState(server, key) {
  let state = sessionStates.get(server);
  if (!state || state.key !== key) {
    state = {
      key,
      cookieJar: new Map(),
      loginPromise: null,
      generation: 0
    };
    sessionStates.set(server, state);
  }
  return state;
}
async function getSiteSetting(server, requireCredentials = false) {
  const stored = await getSettingCache(server).catch(() => ({
    url: DEFAULT_BASE_URL,
    username: "",
    password: ""
  }));
  const setting = {
    baseUrl: normalizeUrl2(stored.url),
    username: normalizeText2(stored.username),
    password: String(stored.password || "")
  };
  setting.sessionKey = sessionKey(setting);
  if (requireCredentials && (!setting.username || !setting.password)) {
    throw new Error("请先在 Web 后台填写蜗牛账号和密码");
  }
  return setting;
}
function resourceGroupCacheKey(setting, videoId) {
  const id = String(videoId || "").trim();
  return setting?.sessionKey && id ? `${setting.sessionKey}
${id}` : "";
}
function getCachedResourceGroups(setting, videoId) {
  const key = resourceGroupCacheKey(setting, videoId);
  if (!key) return null;
  const cached = resourceGroupCache.get(key);
  if (!cached) return null;
  if (cached.expiresAt <= Date.now()) {
    resourceGroupCache.delete(key);
    return null;
  }
  resourceGroupCache.delete(key);
  resourceGroupCache.set(key, cached);
  return cached.groups;
}
function setCachedResourceGroups(setting, videoId, groups) {
  const key = resourceGroupCacheKey(setting, videoId);
  if (!key || !Array.isArray(groups)) return;
  resourceGroupCache.delete(key);
  resourceGroupCache.set(key, {
    groups,
    expiresAt: Date.now() + RESOURCE_GROUP_CACHE_TTL_MS
  });
  while (resourceGroupCache.size > RESOURCE_GROUP_CACHE_MAX_SIZE) {
    const oldestKey = resourceGroupCache.keys().next().value;
    resourceGroupCache.delete(oldestKey);
  }
}
function parseLoginResult(data) {
  if (data && typeof data === "object") return data;
  try {
    return JSON.parse(String(data || ""));
  } catch (_) {
    return {};
  }
}
async function performLogin(setting, state) {
  const loginCookies = new Map();
  const loginUrl = resolveUrl("/user/login/", setting.baseUrl);
  const loginPage = await req_default.get(loginUrl, {
    headers: buildHeaders(setting, setting.baseUrl)
  });
  mergeSetCookies(loginCookies, loginPage.headers?.["set-cookie"]);
  const $ = load(String(loginPage.data || ""));
  if ($('#verify, input[name="verify"]').length > 0) {
    throw new Error("蜗牛登录当前要求验证码，暂时无法自动登录");
  }
  const body = new URLSearchParams();
  $("#fm input[name]").each((_, input) => {
    const name = String($(input).attr("name") || "").trim();
    const type = String($(input).attr("type") || "").toLowerCase();
    if (!name || ["submit", "button", "file"].includes(type)) return;
    const value = String($(input).attr("value") || "");
    if (value) body.set(name, value);
  });
  body.set("user_name", setting.username);
  body.set("user_pwd", setting.password);
  const response = await req_default.post(resolveUrl("/user/login.html", setting.baseUrl), body.toString(), {
    headers: {
      ...buildHeaders(setting, loginUrl, loginCookies),
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Requested-With": "XMLHttpRequest"
    }
  });
  mergeSetCookies(loginCookies, response.headers?.["set-cookie"]);
  const result = parseLoginResult(response.data);
  if (Number(result.code) !== 1) {
    throw new Error(`蜗牛登录失败：${normalizeText2(result.msg) || "未知错误"}`);
  }
  state.cookieJar = loginCookies;
  state.generation += 1;
}
function hasUsableSession(state) {
  return Boolean(cookieHeader(state.cookieJar));
}
async function ensureLogin(server, observedSession = null) {
  const setting = await getSiteSetting(server, true);
  const state = getSessionState(server, setting.sessionKey);
  if (state.loginPromise) {
    await state.loginPromise;
  }
  if (observedSession && (observedSession.state !== state || observedSession.generation !== state.generation) && hasUsableSession(state)) {
    return { setting, state };
  }
  if (!observedSession && hasUsableSession(state)) return { setting, state };
  if (!state.loginPromise) {
    const currentLogin = performLogin(setting, state);
    state.loginPromise = currentLogin;
    currentLogin.finally(() => {
      if (state.loginPromise === currentLogin) state.loginPromise = null;
    }).catch(() => {
    });
  }
  await state.loginPromise;
  return { setting, state };
}
function isLoginHtml(html) {
  if (typeof html !== "string") return false;
  const $ = load(html);
  return $('[name="user_name"]').length > 0 && $('[name="user_pwd"]').length > 0;
}
function isLockedHtml(html) {
  if (typeof html !== "string") return false;
  const $ = load(html);
  return $(".pan-lock-box").length > 0 || $(".pan-link-item.is-locked").length > 0;
}
async function requestPublic(server, path) {
  const setting = await getSiteSetting(server);
  const response = await req_default.get(resolveUrl(path, setting.baseUrl), {
    headers: buildHeaders(setting)
  });
  return {
    html: String(response.data || ""),
    setting
  };
}
async function requestAuthenticated(server, path, retry = true) {
  const { setting, state } = await ensureLogin(server);
  const requestGeneration = state.generation;
  const requestCookies = new Map(state.cookieJar);
  let response;
  try {
    response = await req_default.get(resolveUrl(path, setting.baseUrl), {
      headers: buildHeaders(setting, setting.baseUrl, requestCookies)
    });
  } catch (error) {
    const status = Number(error?.response?.status || 0);
    if (retry && (status === 401 || status === 403)) {
      await ensureLogin(server, { state, generation: requestGeneration });
      return requestAuthenticated(server, path, false);
    }
    throw error;
  }
  if (state.generation === requestGeneration) {
    mergeSetCookies(state.cookieJar, response.headers?.["set-cookie"]);
  }
  const html = String(response.data || "");
  const responseUrl = String(response.request?.res?.responseUrl || "");
  const expired = responseUrl.includes("/user/login") || isLoginHtml(html) || isLockedHtml(html);
  if (expired && retry) {
    await ensureLogin(server, { state, generation: requestGeneration });
    return requestAuthenticated(server, path, false);
  }
  if (expired) throw new Error("蜗牛登录状态无效，网盘资源仍处于锁定状态");
  return {
    html,
    setting
  };
}
function extractVodId(value) {
  const text = String(value || "").trim();
  const matched = text.match(/\/voddetail\/(\d+)\/?/);
  if (matched) return matched[1];
  return /^\d+$/.test(text) ? text : "";
}
function encodePayload(prefix, payload) {
  return `${prefix}${Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")}`;
}
function decodePayload(prefix, value) {
  const id = String(value || "").trim();
  if (!id.startsWith(prefix)) return null;
  try {
    return JSON.parse(Buffer.from(id.slice(prefix.length), "base64url").toString("utf8"));
  } catch (_) {
    return null;
  }
}
function encodeVideoId(vod) {
  return encodePayload(VIDEO_ID_PREFIX, {
    id: String(vod?.vod_id || ""),
    name: normalizeText2(vod?.vod_name)
  });
}
function decodeVideoId(value) {
  const payload = decodePayload(VIDEO_ID_PREFIX, value);
  const id = extractVodId(payload?.id);
  return id ? { ...payload, id } : null;
}
function videoFolderItem(vod) {
  const vodId = encodeVideoId(vod);
  return {
    ...vod,
    vod_id: vodId,
    vod_tag: "folder",
    type_id: "woniu_pan_video",
    type_name: "网盘分组",
    cate: { id: vodId, name: vod.vod_name || "网盘分组" }
  };
}
function encodeGroupId(video, panKey) {
  return encodePayload(GROUP_ID_PREFIX, {
    id: String(video?.id || ""),
    name: normalizeText2(video?.name),
    panKey
  });
}
function decodeGroupId(value) {
  const payload = decodePayload(GROUP_ID_PREFIX, value);
  const id = extractVodId(payload?.id);
  const panKey = String(payload?.panKey || "").trim();
  return id && panKey ? { ...payload, id, panKey } : null;
}
function encodeLinkId(resource) {
  return encodePayload(LINK_ID_PREFIX, {
    url: resource?.url || "",
    title: normalizeText2(resource?.title),
    groupName: normalizeText2(resource?.groupName),
    panKey: resource?.panKey || ""
  });
}
function decodeLinkId(value) {
  return decodePayload(LINK_ID_PREFIX, value);
}
function parseMetaText(value) {
  const parts = normalizeText2(value).split(/\s*·\s*/).filter(Boolean);
  return {
    year: parts[0] || "",
    area: parts.length > 2 ? parts.slice(1, -1).join(" / ") : parts[1] || "",
    typeName: parts.length > 2 ? parts.at(-1) : ""
  };
}
function parseVideoList(html, baseUrl = DEFAULT_BASE_URL) {
  const $ = load(String(html || ""));
  return $(".video-card").map((_, card) => {
    const href = String($(card).attr("href") || "");
    const vodId = extractVodId(href);
    if (!vodId) return null;
    const meta = parseMetaText($(card).find(".video-meta").text());
    const score = normalizeText2($(card).find(".video-score").text());
    const episode = normalizeText2($(card).find(".video-episode").text());
    return {
      vod_id: vodId,
      vod_name: normalizeText2($(card).find(".video-title").text()) || normalizeText2($(card).attr("title")),
      vod_pic: resolveUrl($(card).find(".video-poster img").attr("src"), baseUrl),
      vod_remarks: episode || (score ? `评分 ${score}` : ""),
      vod_year: meta.year,
      vod_area: meta.area,
      type_name: meta.typeName,
      ...score ? { vod_score: score } : {}
    };
  }).get().filter(Boolean);
}
function pageNumberFromHref(href) {
  const text = String(href || "");
  const category2 = text.match(/\/vodtype\/\d+-(\d+)\/?/);
  if (category2) return Number(category2[1]);
  const search2 = text.match(/----------(\d+)---\/?/);
  if (search2) return Number(search2[1]);
  return 0;
}
function parsePageCount(html, currentPage) {
  const $ = load(String(html || ""));
  let pagecount = currentPage;
  $(".pagination a").each((_, link) => {
    const hrefPage = pageNumberFromHref($(link).attr("href"));
    const textPage = Number.parseInt(normalizeText2($(link).text()), 10) || 0;
    pagecount = Math.max(pagecount, hrefPage, textPage);
  });
  return pagecount;
}
function buildPageResult(html, baseUrl, page, fallbackLimit) {
  const list = parseVideoList(html, baseUrl).map(videoFolderItem);
  const pagecount = parsePageCount(html, page);
  const limit = fallbackLimit;
  const total = pagecount <= 1 ? list.length : Math.max(list.length, (pagecount - 1) * limit + (page === pagecount ? list.length : limit));
  return { page, pagecount, limit, total, list };
}
function categoryPath(typeId, page) {
  return page > 1 ? `/vodtype/${typeId}-${page}/` : `/vodtype/${typeId}/`;
}
function searchPath(keyword, page) {
  const encoded = encodeURIComponent(keyword);
  return page > 1 ? `/vodsearch/${encoded}----------${page}---/` : `/vodsearch/-------------/?wd=${encoded}`;
}
function isWebShareUrl(value) {
  return /^https?:\/\//i.test(String(value || "").trim());
}
function isMaskedShareValue(value) {
  return /\*{2,}|登录后可见|资源已锁定/i.test(String(value || ""));
}
function parseResources($) {
  const resources = [];
  const seen = new Set();
  $(".pan-group").each((_, group) => {
    const groupName = normalizeText2($(group).find(".pan-group-title").first().text()) || "网盘资源";
    $(group).find(".pan-link-item").each((__, item) => {
      if ($(item).is(".is-locked, .is-disabled") || $(item).attr("aria-disabled") === "true") return;
      const title = normalizeText2($(item).find(".pan-link-title").text()) || groupName;
      const meta = normalizeText2($(item).find(".pan-link-meta").text());
      const href = normalizeText2($(item).find("a.pan-link-btn").attr("href"));
      const url = isWebShareUrl(href) && !isMaskedShareValue(href) ? href : isWebShareUrl(meta) && !isMaskedShareValue(meta) ? meta : "";
      if (!url || seen.has(url)) return;
      seen.add(url);
      resources.push({ groupName, title, url });
    });
  });
  return resources;
}
function parseResourceDocument(html) {
  const $ = load(String(html || ""));
  return {
    resources: parseResources($),
    locked: isLockedHtml(String(html || ""))
  };
}
function ensurePanGlobals() {
  if (Array.isArray(globalThis.Pans)) return;
  globalThis.Pans = getPanInfos().map((pan) => ({
    key: pan.key,
    name: pan.name,
    pic: pan.pic,
    enable: true
  }));
}
function getPanInfoByUrl(url) {
  if (!isWebShareUrl(url)) return void 0;
  return getPanInfos().find((pan) => {
    try {
      return pan.validator(url);
    } catch (_) {
      return false;
    }
  });
}
function getPanInfoByKey(key) {
  return getPanInfos().find((pan) => pan.key === key) || { key, name: key || "网盘", pic: "" };
}
function collectGroupedResources(resources) {
  const groups = new Map();
  for (const resource of resources || []) {
    const panInfo = getPanInfoByUrl(resource.url);
    if (!panInfo?.key) continue;
    if (!groups.has(panInfo.key)) {
      groups.set(panInfo.key, { panInfo, resources: [] });
    }
    groups.get(panInfo.key).resources.push({
      ...resource,
      panKey: panInfo.key
    });
  }
  return [...groups.values()];
}
async function loadGroupedResources(inReq, videoId) {
  const currentSetting = await getSiteSetting(inReq.server);
  const cached = getCachedResourceGroups(currentSetting, videoId);
  if (cached) return cached;
  const path = `/voddetail/${videoId}/`;
  let page;
  let authenticatedError = null;
  try {
    page = await requestAuthenticated(inReq.server, path);
  } catch (error) {
    authenticatedError = error;
    page = await requestPublic(inReq.server, path);
  }
  const parsed = parseResourceDocument(page.html);
  if (parsed.locked) {
    if (authenticatedError) {
      console.warn("[woniu] 网盘资源加载失败:", normalizeText2(authenticatedError?.message || authenticatedError));
    }
    return [];
  }
  const groups = collectGroupedResources(parsed.resources);
  setCachedResourceGroups(page.setting, videoId, groups);
  return groups;
}
async function panGroupsForVideo(inReq, video) {
  const groups = await loadGroupedResources(inReq, video.id);
  return {
    page: 1,
    pagecount: 1,
    limit: PAN_GROUP_PAGE_SIZE,
    total: groups.length,
    list: groups.map(({ panInfo, resources }) => {
      const vodId = encodeGroupId(video, panInfo.key);
      return {
        vod_id: vodId,
        vod_name: panInfo.name || panInfo.key,
        vod_pic: panInfo.pic || "",
        vod_remarks: `${resources.length}条资源`,
        vod_tag: "folder",
        type_id: "woniu_pan_category",
        type_name: "网盘分组",
        panType: panInfo.key,
        cate: { id: vodId, name: panInfo.name || panInfo.key }
      };
    })
  };
}
async function panLinksForGroup(inReq, group) {
  const page = Math.max(1, Number.parseInt(inReq.body?.page, 10) || 1);
  const groups = await loadGroupedResources(inReq, group.id);
  const hit = groups.find(({ panInfo: panInfo2 }) => panInfo2.key === group.panKey);
  const resources = hit?.resources || [];
  const pagecount = Math.max(1, Math.ceil(resources.length / PAN_GROUP_PAGE_SIZE));
  const start = (page - 1) * PAN_GROUP_PAGE_SIZE;
  const pageResources = page <= pagecount ? resources.slice(start, start + PAN_GROUP_PAGE_SIZE) : [];
  const panInfo = hit?.panInfo || getPanInfoByKey(group.panKey);
  return {
    page,
    pagecount,
    limit: PAN_GROUP_PAGE_SIZE,
    total: resources.length,
    list: pageResources.map((resource, index) => {
      const title = resource.title || `${panInfo.name || "网盘"}资源${start + index + 1}`;
      return {
        vod_id: encodeLinkId({ ...resource, title, panKey: panInfo.key }),
        vod_name: title,
        vod_pic: panInfo.pic || "",
        vod_remarks: panInfo.name || "",
        type_name: resource.groupName || panInfo.name || ""
      };
    })
  };
}
async function attachPanResource(vod, resource, inReq, parsePanDetail = panDetail) {
  if (!resource?.url) return;
  vod.vod_links = [{
    name: resource.title || resource.groupName || resource.panKey || "网盘资源",
    url: resource.url
  }];
  ensurePanGlobals();
  try {
    const parsed = await parsePanDetail([resource.url], inReq);
    if (parsed?.froms && parsed?.urls) {
      vod.vod_play_from = parsed.froms;
      vod.vod_play_url = parsed.urls;
    }
  } catch (error) {
    console.warn("[woniu] 网盘解析失败:", String(error?.message || "unknown error"));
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
  const requestedId = String(inReq.body?.id || inReq.body?.type_id || inReq.body?.categoryId || classes[0].type_id);
  const video = decodeVideoId(requestedId);
  if (video?.id) return await panGroupsForVideo(inReq, video);
  const group = decodeGroupId(requestedId);
  if (group?.id && group?.panKey) return await panLinksForGroup(inReq, group);
  const typeId = classes.some((item) => item.type_id === requestedId) ? requestedId : classes[0].type_id;
  const page = Math.max(1, Number.parseInt(inReq.body?.page, 10) || 1);
  const { html, setting } = await requestPublic(inReq.server, categoryPath(typeId, page));
  return buildPageResult(html, setting.baseUrl, page, CATEGORY_PAGE_SIZE);
}
async function search(inReq, _outResp) {
  const keyword = normalizeText2(inReq.body?.wd);
  const page = Math.max(1, Number.parseInt(inReq.body?.page, 10) || 1);
  if (!keyword) return { page, pagecount: 1, limit: SEARCH_PAGE_SIZE, total: 0, list: [] };
  const { html, setting } = await requestPublic(inReq.server, searchPath(keyword, page));
  return buildPageResult(html, setting.baseUrl, page, SEARCH_PAGE_SIZE);
}
async function detail(inReq, _outResp) {
  const ids = Array.isArray(inReq.body?.id) ? inReq.body.id : [inReq.body?.id];
  const videos = [];
  for (const rawId of ids) {
    const resource = decodeLinkId(rawId);
    const panInfo = getPanInfoByUrl(resource?.url);
    if (!resource?.url || !panInfo?.key) continue;
    const vod = {
      vod_id: String(rawId || ""),
      vod_name: resource.title || resource.groupName || panInfo.name,
      vod_pic: panInfo.pic || "",
      vod_remarks: panInfo.name || "",
      type_name: resource.groupName || panInfo.name || ""
    };
    await attachPanResource(vod, { ...resource, panKey: panInfo.key }, inReq);
    videos.push(vod);
  }
  return { list: videos };
}
async function play(inReq, outResp) {
  return await panPlay(inReq, outResp);
}
var woniu_default = {
  meta: {
    key: "woniu",
    name: "蜗牛",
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
  attachPanResource,
  woniu_default as default,
  parseResourceDocument,
  parseVideoList
};
