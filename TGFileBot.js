import axios from "axios";
var hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
var DEFAULT_URL = "http://127.0.0.1:8080";
var getCache = async (server, key, defaultValue) => {
  const obj = await server.db.getObjectDefault(`/tgfilebot`, {});
  if (hasOwn(obj, key)) {
    return obj[key];
  }
  const config = server.config?.tgfilebot || {};
  if (hasOwn(config, key)) {
    return config[key];
  }
  return defaultValue;
};
var getUrlCache = (server) => getCache(server, "url", DEFAULT_URL);
var getPasswordCache = (server) => getCache(server, "password", "");
var DEFAULT_BASE_URL = "http://127.0.0.1:8080";
var DEFAULT_PIC = "";
var PAGE_LIMIT = 20;
var REPLY_LIMIT = 30;
async function init(_inReq, _outResp) {
  return {};
}
function trimTrailingSlash(value) {
  value = String(value || "").trim();
  while (value.endsWith("/")) value = value.slice(0, -1);
  return value;
}
function cleanName(name) {
  return String(name || "").replace(/\s+/g, " ").trim();
}
function cleanEpisodeName(name) {
  return cleanName(name).replace(/[$#]/g, " ");
}
function cleanMarkdownTitle(line) {
  return cleanName(line).replace(/^>+\s*/, "").replace(/^\*\*(.*?)\*\*$/, "$1").replace(/^__(.*?)__$/, "$1").replace(/^`(.*?)`$/, "$1").replace(/^\[(.*?)\]\([^)]*\)$/, "$1").replace(/^[-•]\s*/, "").replace(/^\*\s+/, "").trim();
}
function firstContentLine(text) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  for (const rawLine of lines) {
    const line = cleanName(rawLine);
    if (!line) continue;
    if (/^(主演|类型|制片国家|语言|上映日期|片长|又名|导演|编剧)\s*[:：]/.test(cleanMarkdownTitle(line))) continue;
    return line;
  }
  return "";
}
function normalizeDigits(value) {
  return String(value || "").replace(/[０-９]/g, (char) => String(char.charCodeAt(0) - 65296));
}
function chineseNumberToInt(value) {
  const text = String(value || "").replace(/两/g, "二");
  if (!text) return 0;
  if (/^\d+$/.test(text)) return Number(text);
  const digits = { 零: 0, "〇": 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  const units = { 十: 10, 百: 100, 千: 1e3, 万: 1e4 };
  let total = 0;
  let section = 0;
  let number = 0;
  for (const char of text) {
    if (digits[char] !== void 0) {
      number = digits[char];
      continue;
    }
    const unit = units[char];
    if (!unit) return 0;
    if (unit === 1e4) {
      section = (section + number) * unit;
      total += section;
      section = 0;
    } else {
      section += (number || 1) * unit;
    }
    number = 0;
  }
  return total + section + number;
}
function parseEpisodeRemarkFromName(name) {
  const source = cleanName(name).replace(/\.[a-z0-9]{2,5}$/i, "");
  let match = source.match(/(?:^|[^0-9０-９])(?:第\s*)?([0-9０-９]{1,4})\s*(?:集|話|话|回|期)(?:\D|$)/);
  if (match) return "第" + normalizeDigits(match[1]).replace(/^0+/, "") + "集";
  match = source.match(/^0*([1-9][0-9]{0,3})(?=[\s._\-【\[（(]|$)/);
  if (match) return "第" + match[1] + "集";
  return "";
}
function episodeNumberFromText(value) {
  const source = normalizeDigits(cleanName(value));
  let match = source.match(/第\s*([0-9]{1,4}|[零〇一二三四五六七八九十百千万两]{1,8})\s*(?:集|話|话|回|期)/);
  if (match) return chineseNumberToInt(match[1].replace(/^0+/, ""));
  match = source.match(/^0*([1-9][0-9]{0,3})(?=[\s._\-【\[（(]|$)/);
  if (match) return Number(match[1]);
  return 0;
}
function parseTaggedTitle(text, fileName) {
  const firstLine = cleanMarkdownTitle(firstContentLine(text));
  if (!firstLine) return { name: "", remark: "" };
  const bracket = firstLine.match(/^[【\[]\s*([^】\]]+?)\s*[】\]]/);
  if (bracket) {
    return {
      name: cleanName(bracket[1]),
      remark: parseEpisodeRemarkFromName(fileName)
    };
  }
  const content = firstLine.startsWith("#") ? firstLine.replace(/^#+\s*/, "").trim() : firstLine;
  if (!content) return { name: "", remark: "" };
  if (!firstLine.startsWith("#")) return { name: cleanName(content), remark: parseEpisodeRemarkFromName(fileName) };
  const match = content.match(/^(.*?)\s*(第\s*[0-9０-９零〇一二三四五六七八九十百千万两]+\s*(?:集|話|话|回|期))(?:\s|$)/);
  if (!match) return { name: cleanName(content), remark: parseEpisodeRemarkFromName(fileName) };
  return {
    name: cleanName(match[1]),
    remark: cleanName(match[2]).replace(/\s+/g, "")
  };
}
function toList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value[Symbol.iterator] === "function" && typeof value !== "string") {
    return [...value].filter((item) => item !== void 0 && item !== null);
  }
  if (typeof value.length === "number" && typeof value !== "string") {
    const list = [];
    for (let i = 0; i < value.length; i++) {
      if (value[i] !== void 0 && value[i] !== null) list.push(value[i]);
    }
    return list;
  }
  if (typeof value === "object") {
    return Object.keys(value).filter((key) => /^\d+$/.test(key)).sort((a, b) => Number(a) - Number(b)).map((key) => value[key]).filter((item) => item !== void 0 && item !== null);
  }
  return [];
}
function encodeToken(payload) {
  return encodeURIComponent(JSON.stringify(payload || {}));
}
function decodeToken(token) {
  if (!token) return {};
  return JSON.parse(decodeURIComponent(String(token)));
}
function formatFileSize(size) {
  size = Number(size || 0);
  if (!size || size < 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = size;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index++;
  }
  const digits = index === 0 ? 0 : value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits)} ${units[index]}`;
}
function formatDate(timestamp) {
  timestamp = Number(timestamp || 0);
  if (!timestamp) return "";
  const date = new Date(timestamp * 1e3);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${month}-${day} ${hour}:${minute}`;
}
function countKeywordHits(text, words) {
  let hits = 0;
  for (const word of words) {
    if (text.indexOf(word) >= 0) hits++;
  }
  return hits;
}
function isAdItem(item) {
  const text = String(item && item.text || "");
  const name = String(item && item.name || "");
  const source = (text + "\n" + name).toLowerCase();
  if (!source.trim()) return false;
  const strongWords = [
    "@duguan",
    "赌馆",
    "活动频道",
    "首存",
    "流水",
    "注册送",
    "新用户注册",
    "关闭vpn",
    "娱乐城",
    "娱乐平台",
    "赌场",
    "博彩",
    "百家乐",
    "六合彩",
    "送彩金",
    "彩金",
    "投注",
    "充值",
    "提款",
    "提现",
    "上分",
    "下分",
    "返水",
    "佣金",
    "盘口",
    "验资",
    "官方客服",
    "福利频道",
    "注册网址",
    "担保域名"
  ];
  const hits = countKeywordHits(source, strongWords);
  const actionHits = countKeywordHits(source, ["注册", "首存", "首充", "充值", "存款", "流水", "返水", "下注", "投注", "上分", "下分", "彩金", "送彩金", "佣金", "救援金", "提款", "提现", "出款", "领取"]);
  const sceneHits = countKeywordHits(source, ["活动频道", "平台", "信誉平台", "娱乐城", "娱乐平台", "赌场", "博彩", "百家乐", "六合彩", "视讯", "真人", "盘口", "狗庄", "pg集团", "pg娱乐城", "pg直营", "汇旺", "豪博娱乐", "验资", "vpn", "浏览器用4g网络"]);
  const contactHits = countKeywordHits(source, ["官方客服", "福利频道", "注册网址", "担保域名", "总群", "客服", "频道", "bot", "http://", "https://"]);
  const mentionCount = (source.match(/@[a-z0-9_]{4,}/g) || []).length;
  const domainCount = (source.match(/[a-z0-9][a-z0-9-]+\.(?:com|net|cc|top|vip|app)\b/g) || []).length;
  const hasManyRegisterLines = (source.match(/注册/g) || []).length >= 3;
  return hits >= 2 || actionHits > 0 && sceneHits > 0 || actionHits >= 2 && (contactHits > 0 || mentionCount >= 2 || domainCount > 0) || sceneHits >= 2 && (contactHits > 0 || mentionCount >= 2 || domainCount > 0) || hasManyRegisterLines;
}
async function getConfig(server) {
  const url = process.env.TGFILEBOT_URL || await getUrlCache(server);
  const password = process.env.TGFILEBOT_PASSWORD || process.env.TGFILEBOT_KEY || await getPasswordCache(server);
  return {
    url: trimTrailingSlash(url) || DEFAULT_BASE_URL,
    password: String(password || "").trim()
  };
}
async function buildApiUrl(server, pathname, params = {}) {
  const config = await getConfig(server);
  const url = new URL(pathname, config.url + "/");
  const query = { ...params };
  if (config.password) query.key = config.password;
  for (const [key, value] of Object.entries(query)) {
    if (value === void 0 || value === null || value === "") continue;
    url.searchParams.set(key, String(value));
  }
  return url.toString();
}
async function apiGet(server, pathname, params = {}, timeout = 3e4) {
  const url = await buildApiUrl(server, pathname, params);
  const response = await axios.get(url, {
    timeout,
    validateStatus: () => true
  });
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`TGFileBot ${pathname} HTTP ${response.status}`);
  }
  if (typeof response.data === "string") return JSON.parse(response.data);
  return response.data || {};
}
function searchKeywordVariants(keywords) {
  const normalized = cleanName(keywords);
  if (!normalized) return [];
  if (normalized.startsWith("#")) return [normalized];
  return [normalized, "#" + normalized];
}
function normalizeSearchText(value) {
  return cleanMarkdownTitle(value).replace(/^#+\s*/, "").replace(/[\s._\-:：,，.。!！?？、/\\|()[\]【】（）《》<>〈〉"'“”‘’·]/g, "").toLowerCase();
}
function escapeRegExp(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function hasExactHashtag(text, keywords) {
  const word = cleanName(keywords).replace(/^#+\s*/, "");
  if (!word) return false;
  return new RegExp("(^|\\s)#" + escapeRegExp(word) + "(?=\\s|$|#)").test(String(text || ""));
}
function vodPayload(video) {
  try {
    return decodeToken(video && video.vod_id);
  } catch (_) {
    return {};
  }
}
function searchScore(video, keywords) {
  const payload = vodPayload(video);
  const query = normalizeSearchText(cleanName(keywords).replace(/^#+\s*/, ""));
  if (!query) return 0;
  const title = normalizeSearchText(payload.name || video && video.vod_name || "");
  const firstLine = normalizeSearchText(firstContentLine(payload.text || ""));
  const text = normalizeSearchText(payload.text || "");
  if (title === query) return 100;
  if (firstLine === query) return 98;
  if (hasExactHashtag(payload.text || "", keywords)) return 95;
  if (title.startsWith(query)) return 80;
  if (firstLine.startsWith(query)) return 75;
  if (title.indexOf(query) >= 0) return 60;
  if (firstLine.indexOf(query) >= 0) return 50;
  if (text.indexOf(query) >= 0) return 10;
  return 0;
}
function sortSearchResults(list, keywords) {
  return list.map((video, index) => {
    const payload = vodPayload(video);
    return {
      video,
      index,
      score: searchScore(video, keywords),
      date: Number(payload.date || 0)
    };
  }).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.date !== a.date) return b.date - a.date;
    return a.index - b.index;
  }).map((item) => item.video);
}
function mergeVodList(target, source) {
  const seen = new Set(target.map((video) => {
    const payload = vodPayload(video);
    return `${payload.cid || ""}:${payload.mid || ""}`;
  }));
  for (const video of source) {
    const payload = vodPayload(video);
    const key = `${payload.cid || ""}:${payload.mid || ""}`;
    if (key !== ":" && seen.has(key)) continue;
    if (key !== ":") seen.add(key);
    target.push(video);
  }
  return target;
}
function buildVodFromItem(item, channelName = "") {
  const tagged = parseTaggedTitle(item?.text || item?.name, item?.name);
  const name = tagged.name || cleanName(item?.name) || `Telegram ${item?.mid || ""}`.trim();
  const remark = tagged.remark || cleanName(item?.remark);
  const payload = {
    cid: item?.cid,
    mid: item?.mid,
    reply_mid: item?.reply_mid || 0,
    name,
    remark,
    text: item?.text || "",
    size: item?.size || 0,
    date: item?.date || 0,
    channel: channelName || ""
  };
  return {
    vod_id: encodeToken(payload),
    vod_name: name,
    type_name: channelName || "",
    vod_pic: item?.pic || item?.cover || item?.thumb || DEFAULT_PIC,
    vod_remarks: payload.remark || "",
    topRightRemarks: formatFileSize(item?.size) || ""
  };
}
function appendItemsFromGroups(groups) {
  const list = [];
  for (const group of toList(groups)) {
    const channelName = group && group.channel ? group.channel : "";
    const items = toList(group && group.item);
    for (const item of items) {
      if (!item || isAdItem(item)) continue;
      list.push(buildVodFromItem(item, channelName));
    }
  }
  list.sort((a, b) => {
    try {
      return Number(decodeToken(b.vod_id).date || 0) - Number(decodeToken(a.vod_id).date || 0);
    } catch (_) {
      return 0;
    }
  });
  return list;
}
function shouldFetchReplies(payload) {
  if (!payload || !payload.cid) return false;
  if (payload.reply_mid) return true;
  const text = String(payload.text || "");
  if (!text.trim()) return false;
  return /(剧集选择|评论区|评论|留言|回复|comment=|t\.me\/[a-z0-9_]+\/\d+\?comment=|t\.me\/c\/\d+\/\d+\?comment=)/i.test(text);
}
function buildPlayItem(title, payload) {
  return `${cleanEpisodeName(title)}$${encodeToken(playPayload(payload))}`;
}
function playPayload(payload) {
  return {
    cid: payload?.cid,
    mid: payload?.mid,
    reply_mid: payload?.reply_mid || 0,
    name: payload?.name || "",
    remark: payload?.remark || "",
    size: payload?.size || 0,
    date: payload?.date || 0,
    channel: payload?.channel || ""
  };
}
function splitPlayItem(item) {
  const text = String(item || "");
  const index = text.indexOf("$");
  if (index < 0) return { title: text, token: "" };
  return {
    title: text.slice(0, index),
    token: text.slice(index + 1)
  };
}
function playItemEpisodeNumber(item) {
  const parts = splitPlayItem(item);
  try {
    const payload = decodeToken(parts.token);
    const remarkEpisode = episodeNumberFromText(payload.remark || "");
    if (remarkEpisode > 0) return remarkEpisode;
  } catch (_) {
  }
  return episodeNumberFromText(parts.title);
}
function sortPlayItemsByEpisode(playItems) {
  return playItems.map((item, index) => ({
    item,
    index,
    episode: playItemEpisodeNumber(item)
  })).sort((a, b) => {
    const aHasEpisode = a.episode > 0;
    const bHasEpisode = b.episode > 0;
    if (aHasEpisode && bHasEpisode && a.episode !== b.episode) return a.episode - b.episode;
    if (aHasEpisode !== bHasEpisode) return aHasEpisode ? -1 : 1;
    return a.index - b.index;
  }).map((entry) => entry.item);
}
function playTitleWithSize(title, size) {
  const base = cleanEpisodeName(title);
  const labelSize = formatFileSize(size);
  if (!labelSize || base.indexOf(labelSize) >= 0) return base;
  return `${base} ${labelSize}`;
}
function normalizeReplyGroups(json) {
  if (json && json.items) return toList(json.items);
  if (json && json.item) return [json];
  return toList(json);
}
function mergeReplyPlayItems(playItems, payload, replyGroups) {
  const seen = new Set();
  for (const playItem of playItems) {
    const token = String(playItem).split("$").slice(1).join("$");
    try {
      const item = decodeToken(token);
      seen.add(`${item.cid || ""}:${item.mid || ""}`);
    } catch (_) {
    }
  }
  for (const group of toList(replyGroups)) {
    const items = toList(group && group.item);
    for (const item of items) {
      if (!item || !item.cid || !item.mid || isAdItem(item)) continue;
      const key = `${item.cid}:${item.mid}`;
      if (seen.has(key)) continue;
      const tagged = parseTaggedTitle(item.text || payload.text || item.name, item.name);
      const replyName = tagged.name || payload.name;
      const replyRemark = tagged.remark || parseEpisodeRemarkFromName(item.name) || "";
      const replyPayload = {
        ...payload,
        cid: item.cid,
        mid: item.mid,
        reply_mid: item.reply_mid || 0,
        name: replyName,
        remark: replyRemark,
        size: item.size || 0,
        date: item.date || payload.date || 0,
        text: item.text || payload.text || ""
      };
      const labelBase = replyRemark || cleanName(item.name) || payload.remark || payload.name;
      seen.add(key);
      playItems.push(buildPlayItem(playTitleWithSize(labelBase, item.size), replyPayload));
    }
  }
  return playItems;
}
async function home(inReq, _outResp) {
  try {
    const json = await apiGet(inReq.server, "/channels", {}, 12e3);
    const classes = toList(json.channels).map((channel) => {
      const id = cleanName(channel && channel.id);
      if (!id) return null;
      return {
        type_id: id,
        type_name: cleanName(channel.name) || id
      };
    }).filter(Boolean);
    return { class: classes };
  } catch (error) {
    console.error("[tgfilebot] channels failed", error?.message || error);
    return { class: [] };
  }
}
async function category(inReq, _outResp) {
  const page = Math.max(Number.parseInt(inReq.body?.page || "1", 10) || 1, 1);
  const channel = cleanName(inReq.body?.id || "all") || "all";
  const json = await apiGet(inReq.server, "/latest", {
    channel,
    page,
    limit: PAGE_LIMIT
  });
  const list = appendItemsFromGroups(json.items);
  return {
    page,
    pagecount: json.more ? page + 1 : page,
    limit: PAGE_LIMIT,
    total: json.total || list.length,
    list
  };
}
async function detail(inReq, _outResp) {
  const ids = Array.isArray(inReq.body?.id) ? inReq.body.id : [inReq.body?.id];
  const videos = [];
  for (const id of ids.filter(Boolean)) {
    const payload = decodeToken(id);
    const token = encodeToken(payload);
    const name = cleanName(payload.name) || `Telegram ${payload.mid || ""}`.trim();
    const playItems = [buildPlayItem(playTitleWithSize(payload.remark || name, payload.size), payload)];
    try {
      const replyMid = payload.reply_mid || payload.mid;
      if (payload.cid && replyMid && shouldFetchReplies(payload)) {
        const json = await apiGet(inReq.server, "/replies", {
          cid: payload.cid,
          mid: replyMid,
          limit: REPLY_LIMIT
        }, 2e4);
        mergeReplyPlayItems(playItems, payload, normalizeReplyGroups(json));
      }
    } catch (error) {
      console.error("[tgfilebot] replies skipped", error?.message || error);
    }
    const content = [
      payload.remark ? `Remark: ${payload.remark}` : "",
      payload.channel ? `Channel: ${payload.channel}` : "",
      payload.cid ? `CID: ${payload.cid}` : "",
      payload.mid ? `MID: ${payload.mid}` : "",
      payload.size ? `Size: ${formatFileSize(payload.size)}` : "",
      payload.date ? `Date: ${formatDate(payload.date)}` : "",
      cleanName(payload.text || "")
    ].filter(Boolean).join("\n");
    videos.push({
      vod_id: token,
      vod_name: name,
      type_name: payload.channel || "",
      vod_pic: payload.pic || DEFAULT_PIC,
      vod_remarks: payload.remark || "",
      topRightRemarks: formatFileSize(payload.size) || "",
      vod_content: content,
      vod_play_from: "TGFileBot",
      vod_play_url: sortPlayItemsByEpisode(playItems).join("#")
    });
  }
  return { list: videos };
}
async function play(inReq, _outResp) {
  const payload = decodeToken(inReq.body?.id);
  if (!payload.cid || !payload.mid) {
    return { parse: 0, url: "" };
  }
  return {
    parse: 0,
    url: await buildApiUrl(inReq.server, "/stream", {
      cid: payload.cid,
      mid: payload.mid,
      cate: "user"
    })
  };
}
async function search(inReq, _outResp) {
  const keywords = cleanName(inReq.body?.wd || "");
  const page = Math.max(Number.parseInt(inReq.body?.page || "1", 10) || 1, 1);
  if (!keywords) {
    return { page, pagecount: page, list: [] };
  }
  let list = [];
  for (const keyword of searchKeywordVariants(keywords)) {
    try {
      const json = await apiGet(inReq.server, "/search", {
        keywords: keyword,
        page,
        limit: PAGE_LIMIT
      }, 2e4);
      list = mergeVodList(list, appendItemsFromGroups(json.items));
    } catch (error) {
      console.error("[tgfilebot] search variant failed", keyword, error?.message || error);
    }
  }
  list = sortSearchResults(list, keywords);
  return {
    page,
    pagecount: list.length >= PAGE_LIMIT ? page + 1 : page,
    limit: PAGE_LIMIT,
    total: list.length,
    list
  };
}
var tgfilebot_default = {
  meta: {
    key: "tgfilebot",
    name: "TGFileBot",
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
  tgfilebot_default as default
};
