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
import { parseExpressionAt } from "acorn";
import { init, detail as panDetail, play, proxy, getPanInfos } from "@catpaw/pan";
var BASE_URL = "https://www.jjsou.com";
var SEARCH_URL = "https://duanjutv.top/api/other/web_search";
var ID_PREFIX = "jjsou:";
var SEARCH_TIMEOUT_MS = 15e3;
var LOCAL_SEARCH_TIMEOUT_MS = 5e3;
var LOCAL_PAGINATION_TTL_MS = 5 * 60 * 1e3;
var MAX_LOCAL_SEARCHES = 30;
var localPaginationCache = new Map();
var MAX_RESULTS_PER_PAN = 20;
var MAX_STREAM_BYTES = 1024 * 1024;
var PANS = [
  { type: 0, key: "quark", name: "夸克", host: "pan.quark.cn" },
  { type: 2, key: "baidu", name: "百度", host: "pan.baidu.com" },
  { type: 3, key: "uc", name: "UC", host: "drive.uc.cn" }
];
var HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36",
  Referer: `${BASE_URL}/`
};
var NON_VIDEO_TITLE = /\.(?:mp3|flac|wav|epub|pdf|mobi|azw3)(?:\b|$)|[【\[](?:音乐|小说|电子书|有声书|教材|题库|游戏|FLAC|MP3)[】\]]/i;
function shareUrl(value, pan) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === pan.host && !url.port && !url.username && !url.password && /^\/s\/[^/]+/.test(url.pathname) ? url.href : "";
  } catch (_) {
    return "";
  }
}
function resourceItem(item, pan) {
  const title = typeof item?.title === "string" ? item.title.replace(/\s+/g, " ").trim() : "";
  let url = typeof item?.url === "string" ? item.url.trim() : "";
  if (!title || title.length > 1e3 || !url || url.length > 4096) return null;
  if (NON_VIDEO_TITLE.test(title)) return null;
  if (!shareUrl(url, pan) && !/^[A-Za-z0-9+/]+={0,2}$/.test(url)) return null;
  if (pan.key === "baidu" && item.code && shareUrl(url, pan)) {
    const share = new URL(url);
    if (!share.searchParams.has("pwd")) share.searchParams.set("pwd", String(item.code));
    url = share.href;
  }
  return { kind: "share", type: pan.type, title, url };
}
function encodeId(resource) {
  return ID_PREFIX + Buffer.from(JSON.stringify(resource), "utf8").toString("base64url");
}
function decodeId(id) {
  if (typeof id !== "string" || !id.startsWith(ID_PREFIX) || id.length > 16384) return null;
  try {
    const value = JSON.parse(Buffer.from(id.slice(ID_PREFIX.length), "base64url").toString("utf8"));
    const pan = PANS.find((item) => item.type === value?.type);
    return pan && value.kind === "share" ? resourceItem(value, pan) : null;
  } catch (_) {
    return null;
  }
}
function toVod(resource) {
  const pan = PANS.find((item) => item.type === resource.type);
  return {
    vod_id: encodeId(resource),
    vod_name: resource.title,
    vod_pic: getPanInfos().find((item) => item.key === pan.key)?.pic || "",
    vod_remarks: pan.name
  };
}
async function readLocalPage(keyword, page, pans, timeoutMs) {
  const suffix = page > 1 ? `-${page}` : "";
  const response = await req_default.get(`${BASE_URL}/s/${encodeURIComponent(keyword)}${suffix}.html`, {
    headers: HEADERS,
    timeout: timeoutMs,
    signal: AbortSignal.timeout(timeoutMs),
    maxContentLength: 2 * MAX_STREAM_BYTES
  });
  const html = String(response.data || "");
  const match = /\bvar\s+jsonData\s*=\s*/.exec(html);
  if (!match) return null;
  const literal = parseExpressionAt(html, match.index + match[0].length, { ecmaVersion: "latest" });
  if (literal.type !== "Literal" || typeof literal.value !== "string") return null;
  const items = JSON.parse(literal.value.replace(/[\x00-\x1F\x7F]/g, ""));
  if (!Array.isArray(items)) return null;
  const resources = new Map();
  for (const item of items) {
    const pan = pans.find((pan2) => shareUrl(item?.url, pan2));
    const resource = pan && resourceItem(item, pan);
    if (resource && !resources.has(resource.url)) resources.set(resource.url, resource);
  }
  const total = Number(html.match(/:total\s*=\s*["'](\d+)["']/)?.[1]) || items.length;
  const limit = Number(html.match(/:default-page-size\s*=\s*["'](\d+)["']/)?.[1]) || 10;
  return { page, pagecount: Math.max(1, Math.ceil(total / limit)), total, list: [...resources.values()].map(toVod) };
}
async function searchLocal(keyword, page, pans, deadline) {
  const key = JSON.stringify([keyword, pans.map((pan) => pan.key)]);
  let state = localPaginationCache.get(key);
  if (!state || state.expiresAt <= Date.now()) {
    state = { starts: new Map([[1, 1]]), lastPage: null, total: 0, expiresAt: Date.now() + LOCAL_PAGINATION_TTL_MS };
    localPaginationCache.delete(key);
    localPaginationCache.set(key, state);
    if (localPaginationCache.size > MAX_LOCAL_SEARCHES) localPaginationCache.delete(localPaginationCache.keys().next().value);
  }
  const empty = () => ({ page, pagecount: Math.max(1, state.lastPage || 1), total: state.total, list: [] });
  if (state.lastPage !== null && page > state.lastPage) return empty();
  let visiblePage = 1;
  for (const knownPage of state.starts.keys()) {
    if (knownPage <= page && knownPage > visiblePage) visiblePage = knownPage;
  }
  let upstreamPage = state.starts.get(visiblePage);
  for (; ; ) {
    const timeoutMs = Math.min(LOCAL_SEARCH_TIMEOUT_MS, deadline - Date.now());
    if (timeoutMs <= 0) throw Object.assign(new Error("本地搜索超时"), { code: "ETIMEDOUT" });
    const local = await readLocalPage(keyword, upstreamPage, pans, timeoutMs);
    if (!local) return null;
    state.total = local.total;
    const last = upstreamPage >= local.pagecount;
    if (last) state.lastPage = visiblePage - (local.list.length ? 0 : 1);
    if (local.list.length) {
      state.starts.set(visiblePage, upstreamPage);
      state.starts.set(visiblePage + 1, upstreamPage + 1);
      if (visiblePage === page) {
        return { ...local, page, pagecount: state.lastPage ?? page + local.pagecount - upstreamPage };
      }
      visiblePage++;
    }
    if (last) return empty();
    upstreamPage++;
  }
}
async function searchPan(keyword, pan, timeoutMs) {
  const items = new Map();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let stream;
  const addEvent = (block) => {
    const data = block.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).replace(/^ /, "")).join("\n");
    if (data.trim() === "[DONE]") return true;
    try {
      const resource = resourceItem(JSON.parse(data), pan);
      if (resource) items.set(resource.url, resource);
    } catch (_) {
    }
    return items.size >= MAX_RESULTS_PER_PAN;
  };
  try {
    const response = await req_default.get(SEARCH_URL, {
      params: { title: keyword, is_type: pan.type },
      headers: { ...HEADERS, Accept: "text/event-stream" },
      responseType: "stream",
      timeout: timeoutMs,
      signal: controller.signal
    });
    stream = response.data;
    stream.setEncoding("utf8");
    let buffer = "";
    let bytes = 0;
    for await (const chunk of stream) {
      bytes += Buffer.byteLength(chunk);
      if (bytes > MAX_STREAM_BYTES) break;
      buffer += chunk;
      let boundary;
      while (boundary = /\r?\n\r?\n/.exec(buffer)) {
        const block = buffer.slice(0, boundary.index);
        buffer = buffer.slice(boundary.index + boundary[0].length);
        if (addEvent(block)) return [...items.values()];
      }
    }
    if (buffer) addEvent(buffer);
  } catch (error) {
    if (!controller.signal.aborted) {
      console.warn("[jjsou][search]", pan.key, error.response?.status || error.code || "upstream_error");
    }
  } finally {
    clearTimeout(timer);
    stream?.destroy();
    controller.abort();
  }
  return [...items.values()];
}
async function home() {
  return { class: [], filters: {} };
}
async function category() {
  return { page: 1, pagecount: 1, list: [] };
}
async function search(inReq) {
  const started = Date.now();
  const page = Math.max(1, Number.parseInt(inReq.body?.page, 10) || 1);
  const keyword = String(inReq.body?.wd || "").trim();
  if (!keyword) return { page, pagecount: 1, list: [] };
  const pans = PANS.filter((pan) => !globalThis.getPanEnabled || globalThis.getPanEnabled(pan.key));
  if (!pans.length) return { page, pagecount: 1, list: [] };
  try {
    const local = await searchLocal(keyword, page, pans, started + SEARCH_TIMEOUT_MS);
    if (local && (local.list.length || page > 1)) return local;
  } catch (error) {
    console.warn("[jjsou][local-search]", error.response?.status || error.code || "upstream_error");
  }
  if (page > 1) return { page, pagecount: 1, list: [] };
  const remainingMs = Math.max(1, SEARCH_TIMEOUT_MS - (Date.now() - started));
  const results = await Promise.all(pans.map((pan) => searchPan(keyword, pan, remainingMs)));
  const list = results.flat().map(toVod);
  return { page: 1, pagecount: 1, total: list.length, list };
}
async function resolveShare(resource, pan) {
  const direct = shareUrl(resource.url, pan);
  if (direct) return direct;
  const response = await req_default.post(`${BASE_URL}/api/other/save_url`, {
    url: encodeURIComponent(resource.url),
    title: resource.title
  }, { headers: HEADERS, timeout: 15e3 });
  const url = shareUrl(response.data?.data?.url, pan);
  if (Number(response.data?.code) !== 200 || !url) throw new Error("分享链接暂不可用，请稍后重试");
  return url;
}
async function detail(inReq) {
  const ids = Array.isArray(inReq.body?.id) ? inReq.body.id : [inReq.body?.id];
  const list = [];
  for (const id of ids) {
    const resource = decodeId(id);
    if (!resource) continue;
    const pan = PANS.find((item) => item.type === resource.type);
    const vod = { ...toVod(resource), vod_play_from: "", vod_play_url: "" };
    try {
      const url = await resolveShare(resource, pan);
      vod.vod_links = [{ name: pan.name, url }];
      const parsed = await panDetail(url, inReq);
      if (parsed?.froms && parsed?.urls) {
        vod.vod_play_from = parsed.froms;
        vod.vod_play_url = parsed.urls;
        vod.vod_links = parsed.links?.length ? parsed.links : vod.vod_links;
      } else {
        vod.vod_content = "未找到可播放视频，请检查分享是否有效及对应网盘配置。";
      }
    } catch (error) {
      console.warn("[jjsou][detail]", pan.key, error.response?.status || error.code || "upstream_error");
      vod.vod_content = "资源解析失败，请稍后重试并检查对应网盘配置。";
    }
    list.push(vod);
  }
  return { list };
}
var jjsou_default = {
  meta: { key: "jjsou", name: "JJ搜", type: 3 },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/search", search);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.get("/proxy/:site/:what/:flag/:shareId/:fileId/:end", proxy);
  },
  check: async () => BASE_URL
};
export {
  jjsou_default as default
};
