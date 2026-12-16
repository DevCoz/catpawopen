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
import { init as _init, detail as panDetail, proxy, play as panPlay, getPanInfos } from "@catpaw/pan";
var defaultUrl = "https://www.xn--rhqp87dfoiv9a830g.com";
function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj || {}, key);
}
function normalizeUrl(value) {
  return String(value || "").trim().replace(/\/+$/, "") || defaultUrl;
}
var getCache = async (server, key, defaultValue) => {
  const obj = await server.db.getObjectDefault("/guanying", {});
  if (hasOwn(obj, key)) return obj[key];
  const config = server.config?.guanying || {};
  if (hasOwn(config, key)) return config[key];
  return defaultValue;
};
var getUrlCache = async (server) => normalizeUrl(await getCache(server, "url", defaultUrl));
var getCookieCache = async (server) => String(await getCache(server, "cookie", "") || "").trim();
var getSettingCache = async (server) => ({
  url: await getUrlCache(server),
  cookie: await getCookieCache(server)
});
var DEFAULT_BASE_URL = "https://www.xn--rhqp87dfoiv9a830g.com";
var IMG_BASE_URL = "https://s.tutu.pm/img";
var USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
var COOKIE_ENV_KEYS = ["CATPAW_GUANYING_COOKIE", "GUANYING_COOKIE"];
var PAN_BATCH_PARSE_LIMIT = 12;
var PAN_GROUP_PAGE_SIZE = 30;
var PAGE_SIZE = 48;
var POW_CACHE_TTL_MS = 24e4;
var RESOURCE_GROUP_CACHE_TTL_MS = 5 * 60 * 1e3;
var RESOURCE_GROUP_CACHE_MAX_SIZE = 30;
var VIDEO_ID_PREFIX = "guanying_video@@@";
var GROUP_ID_PREFIX = "guanying_group@@@";
var LINK_ID_PREFIX = "guanying_link@@@";
var powCookieCache = new Map();
var resourceGroupCache = new Map();
var classes = [
  { type_id: "mv", type_name: "电影" },
  { type_id: "tv", type_name: "剧集" },
  { type_id: "ac", type_name: "动漫" }
];
var tagDict = [
  "美国",
  "大陆",
  "日本",
  "剧情",
  "科幻",
  "动作",
  "喜剧",
  "爱情",
  "冒险",
  "犯罪",
  "悬疑",
  "儿童",
  "歌舞",
  "音乐",
  "奇幻",
  "动画",
  "恐怖",
  "惊悚",
  "丧尸",
  "战争",
  "传记",
  "纪录",
  "西部",
  "灾难",
  "古装",
  "武侠",
  "家庭",
  "短片",
  "校园",
  "文艺",
  "运动",
  "青春",
  "同性",
  "励志",
  "人性",
  "美食",
  "女性",
  "治愈",
  "历史",
  "真人秀",
  "脱口秀",
  "萌系",
  "日常",
  "热血",
  "机战",
  "游戏",
  "情色",
  "搞笑",
  "恋爱",
  "后宫",
  "百合",
  "基腐",
  "致郁",
  "异世界",
  "泡面",
  "战斗",
  "加拿大",
  "香港",
  "台湾",
  "韩国",
  "印度",
  "德国",
  "法国",
  "英国",
  "意大利",
  "巴西",
  "泰国",
  "澳大利亚",
  "荷兰",
  "西班牙",
  "墨西哥"
];
var movieStatus = ["预告", "高清", "标清", "低清", "抢先版"];
function normalizeText(value) {
  return String(value || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}
function normalizeCookie(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const appAuth = raw.match(/^app_auth\s+([^;\s]+)$/i);
  if (appAuth) return `app_auth=${appAuth[1]}`;
  return raw.includes("=") ? raw : `app_auth=${raw}`;
}
function stripBrowserVerificationCookies(cookie) {
  return String(cookie || "").split(";").map((part) => part.trim()).filter((part) => {
    const key = part.split("=", 1)[0]?.toLowerCase();
    return part && key !== "browser_pow" && key !== "browser_verified";
  }).join("; ");
}
function getPowCacheKey(setting) {
  return `${setting.baseUrl}|${stripBrowserVerificationCookies(setting.cookie)}`;
}
function resourceGroupCacheKey(setting, resource) {
  const dir = String(resource?.dir || "").trim();
  const id = String(resource?.id || "").trim();
  return dir && id ? `${getPowCacheKey(setting)}
${dir}
${id}` : "";
}
function getCachedResourceGroups(setting, resource) {
  const key = resourceGroupCacheKey(setting, resource);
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
function setCachedResourceGroups(setting, resource, groups) {
  const key = resourceGroupCacheKey(setting, resource);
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
function applyCachedPowCookie(setting) {
  const cached = powCookieCache.get(getPowCacheKey(setting));
  if (!cached || cached.expires <= Date.now()) return;
  setting.cookie = mergeCookies(setting.cookie, String(cached.cookie || "").split(";"));
}
async function getSiteSetting(inReq) {
  const setting = await getSettingCache(inReq.server).catch(() => ({ url: DEFAULT_BASE_URL, cookie: "" }));
  const fromEnv = COOKIE_ENV_KEYS.map((key) => process.env[key]).find(Boolean);
  const baseUrl = String(setting.url || DEFAULT_BASE_URL).trim().replace(/\/+$/, "") || DEFAULT_BASE_URL;
  const siteSetting = {
    baseUrl,
    cookie: normalizeCookie(setting.cookie || fromEnv || "")
  };
  applyCachedPowCookie(siteSetting);
  return siteSetting;
}
function buildHeaders(setting, referer = "") {
  const headers = {
    "User-Agent": USER_AGENT,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,application/json,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    Referer: referer || setting.baseUrl
  };
  if (setting.cookie) headers.Cookie = setting.cookie;
  return headers;
}
function mergeCookies(current, setCookieHeaders = []) {
  const cookies = new Map();
  String(current || "").split(";").forEach((part) => {
    const item = part.trim();
    const eq = item.indexOf("=");
    if (eq <= 0) return;
    cookies.set(item.slice(0, eq), item.slice(eq + 1));
  });
  const headers = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
  headers.forEach((header) => {
    const pair = String(header || "").split(";")[0]?.trim();
    const eq = pair.indexOf("=");
    if (eq <= 0) return;
    const key = pair.slice(0, eq);
    const value = pair.slice(eq + 1);
    if (!value) cookies.delete(key);
    else cookies.set(key, value);
  });
  return [...cookies.entries()].map(([key, value]) => `${key}=${value}`).join("; ");
}
function resolveUrl(value, baseUrl = DEFAULT_BASE_URL) {
  return new URL(String(value || "/"), baseUrl).toString();
}
function isPowHtml(data) {
  if (typeof data !== "string") return false;
  return data.includes("浏览器安全验证") || data.includes("powSolve-") || data.includes("pow.worker-");
}
function solvePowChallenge(challenge) {
  const bigN = BigInt(`0x${challenge.N}`);
  let y = BigInt(`0x${challenge.x}`);
  const steps = Number.parseInt(challenge.t, 10) || 0;
  for (let i = 0; i < steps; i++) {
    y = y * y % bigN;
  }
  return y.toString(16);
}
async function solvePow(setting, setCookieHeaders) {
  setting.cookie = mergeCookies(setting.cookie, setCookieHeaders);
  const cacheKey = getPowCacheKey(setting);
  const challengeResp = await req_default.get(resolveUrl("/res/pow", setting.baseUrl), {
    headers: buildHeaders(setting)
  });
  setting.cookie = mergeCookies(setting.cookie, challengeResp?.headers?.["set-cookie"]);
  const challenge = challengeResp?.data || {};
  if (!challenge.N || !challenge.x || !challenge.t) {
    throw new Error(challenge.error || "浏览器验证挑战获取失败");
  }
  const start = Date.now();
  const y = solvePowChallenge(challenge);
  const remain = 3e3 - (Date.now() - start);
  if (remain > 0) await new Promise((resolve) => setTimeout(resolve, remain));
  const verifyResp = await req_default.post(resolveUrl("/res/pow", setting.baseUrl), new URLSearchParams({ y }).toString(), {
    headers: {
      ...buildHeaders(setting),
      "Content-Type": "application/x-www-form-urlencoded"
    }
  });
  setting.cookie = mergeCookies(setting.cookie, verifyResp?.headers?.["set-cookie"]);
  if (!verifyResp?.data?.success) {
    throw new Error(verifyResp?.data?.error || "浏览器验证失败");
  }
  powCookieCache.set(cacheKey, {
    cookie: setting.cookie,
    expires: Date.now() + POW_CACHE_TTL_MS
  });
}
async function requestData(url, setting, options = {}, retried = false) {
  const resp = await req_default.request({
    url: resolveUrl(url, setting.baseUrl),
    method: options.method || "GET",
    headers: buildHeaders(setting, options.referer),
    data: options.data,
    validateStatus: (status) => status >= 200 && status < 500
  });
  if (!retried && isPowHtml(resp?.data)) {
    await solvePow(setting, resp?.headers?.["set-cookie"]);
    return requestData(url, setting, options, true);
  }
  return resp?.data;
}
async function requestHtml(url, setting, options = {}) {
  const data = await requestData(url, setting, options);
  return typeof data === "string" ? data : JSON.stringify(data || "");
}
async function requestJson(url, setting, options = {}) {
  const data = await requestData(url, setting, options);
  if (typeof data === "string") {
    const text = data.trim();
    if (!text || text.startsWith("<")) throw new Error("未登录或 Cookie 已失效");
    return JSON.parse(text);
  }
  return data || {};
}
function parseJsonLiteral(raw, start) {
  let index = start;
  while (/\s/.test(raw[index] || "")) index++;
  const open = raw[index];
  const close = open === "{" ? "}" : open === "[" ? "]" : "";
  if (!close) return "";
  const stack = [];
  let inString = false;
  let escape = false;
  for (let i = index; i < raw.length; i++) {
    const ch = raw[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === "\\") {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{" || ch === "[") {
      stack.push(ch);
      continue;
    }
    if (ch === "}" || ch === "]") {
      const expected = stack[stack.length - 1] === "{" ? "}" : "]";
      if (ch !== expected) return "";
      stack.pop();
      if (stack.length === 0) return raw.slice(index, i + 1);
    }
  }
  return "";
}
function parseEmbeddedJson(html, key) {
  const token = `_obj.${key}=`;
  const start = String(html || "").indexOf(token);
  if (start < 0) return null;
  const literal = parseJsonLiteral(html, start + token.length);
  if (!literal) return null;
  return JSON.parse(literal);
}
function parseVodId(rawId) {
  const text = String(rawId || "").trim();
  const pathMatch = text.match(/(?:^|\/)(mv|tv|ac)\/([A-Za-z0-9]+)(?:$|[?#])/);
  if (pathMatch) return { dir: pathMatch[1], id: pathMatch[2] };
  const scoped = text.match(/^(mv|tv|ac)[:_/|-]([A-Za-z0-9]+)$/);
  if (scoped) return { dir: scoped[1], id: scoped[2] };
  return { dir: "mv", id: text.replace(/[^A-Za-z0-9]/g, "") };
}
function imageUrl(dir, id, size = 256) {
  return `${IMG_BASE_URL}/${dir}/${id}/${size}.webp`;
}
function getTypeName(dir) {
  return classes.find((item) => item.type_id === dir)?.type_name || "";
}
function decodeTags(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.map((value, index) => index === 0 ? value : tagDict[value] || value).filter((value) => value !== void 0 && value !== null && value !== "" && value !== 0).map((value) => String(value));
}
function formatStatus(value, dir) {
  if (value === void 0 || value === null || value === "") return "";
  if (Number.isNaN(Number(value))) return String(value);
  const num = Number(value);
  if (dir === "mv" || num === 0) return movieStatus[num] || String(value);
  return num < 1 ? `更至${Math.abs(num)}集` : `${num}集全`;
}
function buildCountRemark(inlist, index) {
  const counts = [
    inlist?.b?.[index] ? `磁${inlist.b[index]}` : "",
    inlist?.w?.[index] ? `盘${inlist.w[index]}` : "",
    inlist?.z?.[index] ? `播${inlist.z[index]}` : ""
  ].filter(Boolean);
  return counts.join(" ");
}
function formatInfoRemark(tags) {
  return tags.filter(Boolean).join(" / ");
}
function inlistToVodList(inlist) {
  if (!inlist?.i || !Array.isArray(inlist.i)) return [];
  return inlist.i.map((id, index) => {
    const dir = Array.isArray(inlist.ty) ? ["mv", "tv", "ac"][Number(inlist.ty[index]) - 1] || "mv" : inlist.ty || "mv";
    const tags = decodeTags(inlist.a?.[index]);
    const status = formatStatus(inlist.g?.[index], dir);
    const quality = Array.isArray(inlist.q?.[index]) ? inlist.q[index].join(" ") : "";
    const countRemark = buildCountRemark(inlist, index);
    const infoRemark = formatInfoRemark(tags);
    const fallbackRemark = [quality, status, countRemark].filter(Boolean).join(" · ");
    const vodRemarks = dir === "mv" ? infoRemark : status;
    return {
      vod_id: `${dir}/${id}`,
      vod_name: normalizeText(inlist.t?.[index]),
      vod_pic: imageUrl(dir, id),
      vod_year: tags[0] || "",
      vod_remarks: vodRemarks || infoRemark || fallbackRemark,
      vod_tag: tags.slice(1).join("/"),
      topRightRemarks: quality || countRemark || status
    };
  }).filter((item) => item.vod_id && item.vod_name);
}
function searchToVodList(searchData) {
  const list = searchData?.l || {};
  if (!Array.isArray(list.i)) return [];
  return list.i.map((id, index) => {
    const dir = list.d?.[index] || "mv";
    const title = normalizeText(list.title?.[index]);
    const year = list.year?.[index] || "";
    const score = list.pf?.db?.s?.[index] || list.pf?.im?.s?.[index] || "";
    return {
      vod_id: `${dir}/${id}`,
      vod_name: title,
      vod_pic: imageUrl(dir, id),
      vod_year: year,
      vod_remarks: [getTypeName(dir), year, score ? `评分 ${score}` : ""].filter(Boolean).join(" · "),
      vod_content: normalizeText(list.info?.[index])
    };
  }).filter((item) => item.vod_id && item.vod_name);
}
function encodePayload(prefix, payload) {
  return `${prefix}${Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")}`;
}
function decodePayload(prefix, value) {
  const text = String(value || "").trim();
  if (!text.startsWith(prefix)) return null;
  try {
    return JSON.parse(Buffer.from(text.slice(prefix.length), "base64url").toString("utf8"));
  } catch (_error) {
    return null;
  }
}
function normalizeResourceKey(payload) {
  const dir = String(payload?.dir || "").trim();
  const id = String(payload?.id || "").trim();
  return classes.some((item) => item.type_id === dir) && /^[A-Za-z0-9]+$/.test(id) ? { dir, id } : null;
}
function encodeVideoId(vod) {
  const parsed = parseVodId(vod?.vod_id);
  return encodePayload(VIDEO_ID_PREFIX, {
    dir: vod?.dir || parsed.dir,
    id: vod?.id || parsed.id,
    name: vod?.vod_name || vod?.name || "",
    pic: vod?.vod_pic || vod?.pic || "",
    remarks: vod?.vod_remarks || vod?.remarks || "",
    year: vod?.vod_year || vod?.year || "",
    tag: vod?.vod_tag || vod?.tag || ""
  });
}
function decodeVideoId(value) {
  const payload = decodePayload(VIDEO_ID_PREFIX, value);
  const resourceKey = normalizeResourceKey(payload);
  return resourceKey ? { ...payload, ...resourceKey } : null;
}
function videoFolderItem(vod) {
  const vodId = encodeVideoId(vod);
  return {
    ...vod,
    vod_id: vodId,
    vod_tag: "folder",
    type_id: "guanying_pan_video",
    type_name: "网盘分组",
    cate: { id: vodId, name: vod.vod_name || "网盘分组" }
  };
}
function encodeGroupId(video, panKey) {
  return encodePayload(GROUP_ID_PREFIX, {
    dir: video?.dir || "mv",
    id: video?.id || "",
    name: video?.name || video?.vod_name || "",
    panKey
  });
}
function decodeGroupId(value) {
  const payload = decodePayload(GROUP_ID_PREFIX, value);
  const resourceKey = normalizeResourceKey(payload);
  const panKey = String(payload?.panKey || "").trim();
  return resourceKey && panKey ? { ...payload, ...resourceKey, panKey } : null;
}
function encodeLinkId(link) {
  return encodePayload(LINK_ID_PREFIX, {
    url: link?.url || "",
    title: link?.title || "",
    type: link?.type || ""
  });
}
function decodeLinkId(value) {
  return decodePayload(LINK_ID_PREFIX, value);
}
function cleanPanUrl(value) {
  return String(value || "").replace(/&amp;/g, "&").replace(/[)\]）】,，。；;\s]+$/g, "").trim();
}
function pickPanTitle(item, panlist, index) {
  const fromObject = ["title", "name", "t", "n", "text", "desc", "info", "remark", "remarks"].map((key) => normalizeText(item?.[key])).find(Boolean);
  if (fromObject) return fromObject;
  const titleKeys = ["title", "name", "t", "n", "text", "desc", "info", "remark", "remarks", "source"];
  for (const key of titleKeys) {
    const values = panlist?.[key];
    if (!Array.isArray(values)) continue;
    const title = normalizeText(values[index]);
    if (title && !/^https?:\/\//i.test(title)) return title;
  }
  return "";
}
function collectPanLinks(panlist) {
  const seen = new Set();
  const links = [];
  const pushLink = (urlValue, index, item = null) => {
    const url = cleanPanUrl(urlValue);
    if (!/^https?:\/\//i.test(url) || seen.has(url)) return;
    seen.add(url);
    links.push({
      url,
      title: pickPanTitle(item, panlist, index)
    });
  };
  const rawItems = Array.isArray(panlist?.list) ? panlist.list : [];
  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i] || {};
    pushLink(item.url || item.u || item.link || item.share_url || item.shareUrl, i, item);
  }
  const rawUrls = Array.isArray(panlist?.url) ? panlist.url : [];
  for (let i = 0; i < rawUrls.length; i++) {
    pushLink(rawUrls[i], i);
  }
  return links;
}
function getPanInfoByKey(key) {
  const text = String(key || "").trim();
  return getPanInfos().find((pan) => pan.key === text) || { key: text, name: text || "网盘", pic: "" };
}
function getPanInfoByUrl(url) {
  return getPanInfos().find((pan) => {
    try {
      return pan.validator(url);
    } catch (_error) {
      return false;
    }
  });
}
function collectGroupedPanLinks(panLinks) {
  const groups = new Map();
  panLinks.forEach((link, index) => {
    const url = typeof link === "string" ? link : link?.url;
    const panInfo = getPanInfoByUrl(url);
    if (!panInfo?.key) return;
    if (!groups.has(panInfo.key)) {
      groups.set(panInfo.key, { panInfo, links: [] });
    }
    const number = index + 1;
    groups.get(panInfo.key).links.push({
      url,
      type: panInfo.key,
      title: normalizeText(link?.title) || `链接${number}`
    });
  });
  return [...groups.values()];
}
async function parsePanUrls(panLinks, inReq) {
  const urls = panLinks.map((link) => typeof link === "string" ? link : link?.url).filter((url) => getPanInfoByUrl(url));
  if (urls.length === 0) return null;
  return await panDetail(urls.slice(0, PAN_BATCH_PARSE_LIMIT), inReq).catch((error) => {
    console.warn("[guanying] 网盘解析失败:", error?.message || error);
    return null;
  });
}
function applyPanDetail(vod, parsed) {
  if (parsed?.froms && parsed?.urls) {
    vod.vod_play_from = parsed.froms;
    vod.vod_play_url = parsed.urls;
  }
  if (Array.isArray(parsed?.links) && parsed.links.length) vod.vod_links = parsed.links;
}
async function loadResource(dir, id, setting) {
  const resource = await requestJson(`/res/downurl/${dir}/${id}`, setting, { referer: `${setting.baseUrl}/${dir}/${id}` });
  if (resource?.code && resource.code !== 200) {
    throw new Error(normalizeText(resource.msg) || `资源接口返回 ${resource.code}`);
  }
  return resource;
}
async function loadGroupedResources(inReq, resourceKey) {
  const setting = await getSiteSetting(inReq);
  const cached = getCachedResourceGroups(setting, resourceKey);
  if (cached) return cached;
  const resource = await loadResource(resourceKey.dir, resourceKey.id, setting);
  const groups = collectGroupedPanLinks(collectPanLinks(resource.panlist));
  setCachedResourceGroups(setting, resourceKey, groups);
  return groups;
}
async function panGroupsForVideo(inReq, video) {
  const groups = await loadGroupedResources(inReq, video);
  return {
    page: 1,
    pagecount: 1,
    limit: PAN_GROUP_PAGE_SIZE,
    total: groups.length,
    list: groups.map(({ panInfo, links }) => {
      const vodId = encodeGroupId(video, panInfo.key);
      return {
        vod_id: vodId,
        vod_name: panInfo.name || panInfo.key,
        vod_pic: panInfo.pic || "",
        vod_remarks: `${links.length}条资源`,
        vod_tag: "folder",
        type_id: "guanying_pan_category",
        type_name: "网盘分组",
        panType: panInfo.key,
        cate: { id: vodId, name: panInfo.name || panInfo.key }
      };
    })
  };
}
async function panLinksForGroup(inReq, group) {
  const page = Number.parseInt(inReq.body.page, 10) || 1;
  const groups = await loadGroupedResources(inReq, group);
  const hit = groups.find(({ panInfo: panInfo2 }) => panInfo2.key === group.panKey);
  const links = hit?.links || [];
  const pagecount = Math.max(1, Math.ceil(links.length / PAN_GROUP_PAGE_SIZE));
  const start = (page - 1) * PAN_GROUP_PAGE_SIZE;
  const pageLinks = page <= pagecount ? links.slice(start, start + PAN_GROUP_PAGE_SIZE) : [];
  const panInfo = hit?.panInfo || getPanInfoByKey(group.panKey);
  return {
    page,
    pagecount,
    limit: PAN_GROUP_PAGE_SIZE,
    total: links.length,
    list: pageLinks.map((link, index) => {
      const number = start + index + 1;
      const title = link.title || `${panInfo.name || "网盘"} 链接${number}`;
      return {
        vod_id: encodeLinkId({ ...link, title }),
        vod_name: title,
        vod_pic: panInfo.pic || "",
        vod_remarks: panInfo.name || "",
        type_name: panInfo.name || ""
      };
    })
  };
}
async function init(inReq, outResp) {
  await _init(inReq, outResp);
  return {};
}
async function home(_inReq, _outResp) {
  return { class: classes };
}
async function category(inReq, _outResp) {
  const routeId = String(inReq.body?.id || inReq.body?.type_id || inReq.body?.categoryId || "");
  const video = decodeVideoId(routeId);
  if (video?.dir && video?.id) return await panGroupsForVideo(inReq, video);
  const group = decodeGroupId(routeId);
  if (group?.dir && group?.id && group?.panKey) return await panLinksForGroup(inReq, group);
  const id = String(inReq.body.id || classes[0].type_id);
  const dir = classes.some((item) => item.type_id === id) ? id : classes[0].type_id;
  const page = Number.parseInt(inReq.body.page, 10) || 1;
  const setting = await getSiteSetting(inReq);
  const query = new URLSearchParams();
  if (page > 1) query.set("page", String(page));
  const html = await requestHtml(`/${dir}${query.size ? `?${query.toString()}` : ""}`, setting);
  const inlist = parseEmbeddedJson(html, "inlist");
  const pageInfo = parseEmbeddedJson(html, "page") || {};
  const list = inlistToVodList(inlist).map(videoFolderItem);
  return {
    page,
    pagecount: Number(pageInfo.pages) || page,
    limit: PAGE_SIZE,
    total: list.length,
    list
  };
}
async function detail(inReq, _outResp) {
  const ids = Array.isArray(inReq.body.id) ? inReq.body.id : [inReq.body.id];
  const videos = [];
  for (const rawId of ids) {
    const link = decodeLinkId(rawId);
    if (!link?.url) continue;
    const panInfo = getPanInfoByKey(link.type);
    const vod = {
      vod_id: String(rawId || ""),
      vod_name: normalizeText(link.title) || panInfo.name || "网盘资源",
      vod_pic: panInfo.pic || "",
      vod_remarks: panInfo.name || "",
      type_name: panInfo.name || ""
    };
    applyPanDetail(vod, await parsePanUrls([link.url], inReq));
    videos.push(vod);
  }
  return { list: videos };
}
async function play(inReq, outResp) {
  return await panPlay(inReq, outResp);
}
async function search(inReq, _outResp) {
  const wd = String(inReq.body.wd || "").trim();
  const page = Number.parseInt(inReq.body.page, 10) || 1;
  if (!wd) return { page, pagecount: 1, limit: PAGE_SIZE, total: 0, list: [] };
  const setting = await getSiteSetting(inReq);
  const query = new URLSearchParams({
    q: wd,
    type: "",
    mode: "1"
  });
  if (page > 1) query.set("page", String(page));
  const html = await requestHtml(`/search?${query.toString()}`, setting);
  const searchData = parseEmbeddedJson(html, "search");
  const pageInfo = parseEmbeddedJson(html, "page") || {};
  const list = searchToVodList(searchData).map(videoFolderItem);
  return {
    page,
    pagecount: Number(pageInfo.pages) || 1,
    limit: PAGE_SIZE,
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
      const video = result.category?.list?.[0];
      if (video?.vod_id) {
        resp = await inReq.server.inject().post(`${prefix}/category`).payload({
          id: video.vod_id,
          page: 1
        });
        result.groups = resp.json();
        const group = result.groups?.list?.[0];
        if (group?.vod_id) {
          resp = await inReq.server.inject().post(`${prefix}/category`).payload({
            id: group.vod_id,
            page: 1
          });
          result.links = resp.json();
          const link = result.links?.list?.[0];
          if (link?.vod_id) {
            resp = await inReq.server.inject().post(`${prefix}/detail`).payload({ id: link.vod_id });
            result.detail = resp.json();
          }
        }
      }
    }
    resp = await inReq.server.inject().post(`${prefix}/search`).payload({ wd: "痴迷", page: 1 });
    result.search = resp.json();
    return result;
  } catch (error) {
    console.error(error);
    outResp.code(500);
    return { err: error.message, tip: "check debug console output" };
  }
}
var guanying_default = {
  meta: {
    key: "guanying",
    name: "观影",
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
  guanying_default as default
};
