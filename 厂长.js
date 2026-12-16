import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Readable } from "node:stream";
import { Agent as HttpsAgent } from "node:https";
import { load } from "cheerio";
import { CookieJar } from "tough-cookie";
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
var resolvePublicServerBaseUrl = (request2, options = {}) => {
  const includePrefix = options.includePrefix !== false;
  const forwardedHost = String(request2.headers?.["x-forwarded-host"] || "").split(",")[0].trim();
  const host = forwardedHost || String(request2.headers?.host || "").split(",")[0].trim();
  const forwardedProto = String(request2.headers?.["x-forwarded-proto"] || "").split(",")[0].trim();
  const proto = forwardedProto || String(request2.protocol || "").trim() || (request2.socket?.encrypted ? "https" : "http");
  const prefix = includePrefix ? String(request2.server?.prefix || "").replace(/\/$/, "") : "";
  if (host) return `${proto}://${host}${prefix}`;
  const address = request2.server?.address?.();
  if (address?.url) return `${String(address.url).replace(/\/$/, "")}${prefix}`;
  if (address?.port) return `http://127.0.0.1:${address.port}${prefix}`;
  return prefix || "";
};
import { detail as panDetail, init as panInit, play as panPlay, proxy as panProxy } from "@catpaw/pan";
var DEFAULT_URL = "https://czzy.top";
function normalizeUrl(value) {
  let text2 = String(value || "").trim();
  if (!text2) return DEFAULT_URL;
  if (!/^https?:\/\//i.test(text2)) {
    if (/^[a-z][a-z\d+.-]*:(?!\d)/i.test(text2)) return DEFAULT_URL;
    text2 = `https://${text2}`;
  }
  try {
    const url = new URL(text2);
    return ["http:", "https:"].includes(url.protocol) && url.hostname && !url.username && !url.password ? url.origin : DEFAULT_URL;
  } catch {
    return DEFAULT_URL;
  }
}
var getUrlCache = async (server) => {
  const setting = await server?.db?.getObjectDefault?.("/czzy", {});
  return normalizeUrl(setting?.url);
};
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36 Edg/148.0.0.0";
var siteHttpsAgent = new HttpsAgent({
  ...req_default.defaults.httpsAgent.options,
  ciphers: [
    "TLS_AES_256_GCM_SHA384",
    "TLS_CHACHA20_POLY1305_SHA256",
    "TLS_AES_128_GCM_SHA256",
    "ECDHE-RSA-AES256-GCM-SHA384",
    "ECDHE-RSA-AES128-GCM-SHA256",
    "ECDHE-ECDSA-AES256-GCM-SHA384",
    "ECDHE-ECDSA-AES128-GCM-SHA256"
  ].join(":")
});
var PAGE_LIMIT = 25;
var SEARCH_LIMIT = 20;
var PLAY_PREFIX = "czzy:";
var text = (value) => String(value || "").replace(/\s+/g, " ").trim();
var pageNumber = (value) => {
  const page = Number.parseInt(value, 10);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
};
function httpUrl(value, base = DEFAULT_URL) {
  if (!text(value)) return "";
  try {
    const url = new URL(text(value), base);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}
function solveChallenge(input) {
  if (!Array.isArray(input) || !input.length || input.length > 1024 || input.some((value2) => !Number.isInteger(value2) || value2 < -2147483648 || value2 > 4294967295)) {
    throw new Error("厂长验证数据格式不受支持");
  }
  const values = input.map((value2) => BigInt.asIntN(32, BigInt(value2)));
  const length = BigInt(values.length);
  const sum = values.reduce((total, value2) => total + value2, 0n);
  let value = 6n ** ((6n + length + sum) % 6n + 6n);
  if (value < 6666n) value *= length;
  if (value > 66666666n) value /= length;
  values.forEach((item, index) => {
    value = BigInt.asUintN(64, value + item ** 3n);
    value = BigInt.asUintN(64, value ^ BigInt(index) ^ item + BigInt(index));
  });
  const result = [];
  while (value > 0n) {
    result.unshift(Number(value & 63n));
    value >>= 6n;
  }
  return result;
}
async function request(state, target, { referer = state.site + "/", data, verifying = false } = {}) {
  let url = httpUrl(target, state.site);
  if (!url) throw new Error("厂长请求地址无效");
  const version = state.version;
  for (let redirects = 0; redirects <= 3; redirects++) {
    const cookie = state.jar.getCookieStringSync(url);
    let response;
    try {
      response = await req_default.request({
        url,
        method: data === void 0 ? "GET" : "POST",
        ...url.startsWith("https:") && new URL(url).origin === state.site ? { httpsAgent: siteHttpsAgent } : {},
        headers: {
          "User-Agent": UA,
          "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
          Referer: referer,
          ...cookie ? { Cookie: cookie } : {},
          ...data === void 0 ? {} : { "Content-Type": "application/json" }
        },
        ...data === void 0 ? {} : { data: JSON.stringify(data) },
        timeout: 15e3,
        maxContentLength: 4 * 1024 * 1024,
        maxRedirects: 0,
        responseType: "text",
        transformResponse: [(value) => value],
        validateStatus: () => true
      });
    } catch {
      throw new Error("厂长网络请求失败或超时");
    }
    if (new URL(url).origin !== state.site || version === state.version && (!state.verification || verifying)) {
      const cookies = response.headers?.["set-cookie"] || [];
      for (const item of Array.isArray(cookies) ? cookies : [cookies]) {
        state.jar.setCookieSync(item, url, { ignoreError: true });
      }
    }
    if (data === void 0 && [301, 302, 303, 307, 308].includes(response.status)) {
      url = httpUrl(response.headers?.location, url);
      if (!url) throw new Error("厂长重定向地址无效");
      continue;
    }
    return { ...response, url };
  }
  throw new Error("厂长重定向次数过多");
}
function challengeId(response) {
  return String(response.data || "").match(/SafeLineChallenge\(\s*["']([\w-]{1,256})["']/)?.[1] || "";
}
async function challengeApi(state, action, body) {
  const response = await request(state, `${state.site}/.safeline/challenge/v2/api/${action}`, { data: body, verifying: true });
  let result;
  try {
    result = typeof response.data === "string" ? JSON.parse(response.data) : response.data;
  } catch {
    throw new Error("厂长验证接口未返回有效数据");
  }
  if (response.status !== 200 || result?.code !== 200 || !result.data) {
    throw new Error("厂长验证接口拒绝请求");
  }
  return result.data;
}
async function verify(state, challenge, version) {
  if (version !== state.version) return;
  if (!state.verification) {
    state.verification = (async () => {
      const cookies = challenge.headers?.["set-cookie"] || [];
      for (const cookie of Array.isArray(cookies) ? cookies : [cookies]) {
        state.jar.setCookieSync(cookie, challenge.url, { ignoreError: true });
      }
      state.jar.setCookieSync("sl-challenge-jwt=; Path=/; Max-Age=0", state.site);
      const issue = await challengeApi(state, "issue", { client_id: challengeId(challenge), level: 1 });
      if (typeof issue.issue_id !== "string" || !issue.issue_id) throw new Error("厂长验证缺少任务标识");
      const result = await challengeApi(state, "verify", {
        issue_id: issue.issue_id,
        result: solveChallenge(issue.data),
        serials: [],
        client: {
          userAgent: UA,
          platform: "Win32",
          language: "zh-CN,en,zh",
          vendor: "Google Inc.",
          screen: [1920, 1080],
          visitorId: state.visitorId,
          score: 0,
          target: []
        }
      });
      if (result.verified !== true || typeof result.jwt !== "string" || !/^[\w.-]{1,16384}$/.test(result.jwt)) {
        throw new Error("厂长站点验证未通过");
      }
      state.jar.setCookieSync(`sl-challenge-jwt=${result.jwt}; Path=/${state.site.startsWith("https:") ? "; Secure" : ""}`, state.site);
      state.version++;
    })().finally(() => {
      state.verification = null;
    });
  }
  await state.verification;
}
async function fetchPage(state, target, referer) {
  if (state.verification) await state.verification;
  const version = state.version;
  let response = await request(state, target, { referer });
  const clientId = challengeId(response);
  if (clientId && new URL(response.url).origin === state.site) {
    await verify(state, response, version);
    response = await request(state, target, { referer });
  }
  if (response.status === 468 || challengeId(response)) throw new Error("厂长站点验证仍未通过");
  if (response.status === 403) throw new Error("厂长站点拒绝当前网络访问（HTTP 403）");
  if (response.status !== 200) throw new Error(`厂长请求失败（HTTP ${response.status}）`);
  return { html: String(response.data || ""), url: response.url };
}
function rememberSearch(state, $) {
  const url = httpUrl($("form.w-search-form[action]").first().attr("action"), state.site);
  if (url && new URL(url).origin === state.site) state.searchUrl = url;
}
function movieId(value) {
  return String(value || "").match(/^\d+$/)?.[0] || httpUrl(value).match(/\/movie\/(\d+)\.html(?:[?#]|$)/)?.[1] || "";
}
function parseCards($, elements, base) {
  const seen = new Set();
  const list = [];
  elements.each((_, element) => {
    const item = $(element);
    const link = item.find('h3.dytit a, a[href*="/movie/"]').first();
    const id = movieId(link.attr("href"));
    const img = item.find("img").first();
    const name = text(img.attr("alt") || link.attr("title") || link.text());
    if (!id || !name || seen.has(id)) return;
    seen.add(id);
    list.push({
      vod_id: id,
      vod_name: name,
      vod_pic: httpUrl(img.attr("data-original") || img.attr("src"), base),
      vod_remarks: text(item.find(".jidi span").text() || item.find(".hdinfo span").text())
    });
  });
  return list;
}
function pagedResult($, list, page, limit = PAGE_LIMIT) {
  let pagecount = page;
  $(".pagenavi_txt a[href]").each((_, element) => {
    const url = httpUrl($(element).attr("href"));
    const match = url.match(/\/page\/(\d+)(?:[/?#]|$)/) || url.match(/[?&](?:page|paged|p)=(\d+)/);
    if (match) pagecount = Math.max(pagecount, pageNumber(match[1]));
  });
  return { page, pagecount, limit, total: pagecount === page ? (page - 1) * limit + list.length : pagecount * limit, list };
}
async function home(state) {
  const { html, url } = await fetchPage(state, state.site + "/");
  const $ = load(html);
  rememberSearch(state, $);
  const classes = new Map();
  $("ul.navlist.hidden-md-and-down > li > a[href]").each((_, element) => {
    const href = httpUrl($(element).attr("href"), url);
    if (!href || new URL(href).origin !== state.site) return;
    const id = new URL(href).pathname.match(/^\/([\w-]+)\/?$/)?.[1];
    const name = text($(element).text());
    if (id && name) classes.set(id, { type_id: id, type_name: name });
  });
  if (!classes.size) throw new Error("厂长首页未返回有效分类");
  return {
    class: [...classes.values()],
    filters: {},
    list: parseCards($, $(".mi_btcon").slice(1).find(".bt_img.mi_ne_kd ul li"), url)
  };
}
async function category(state, inReq) {
  const id = String(inReq.body?.id || "zuixindianying");
  if (!/^[\w-]+$/.test(id)) throw new Error("厂长分类 ID 无效");
  const page = pageNumber(inReq.body?.page);
  const { html, url } = await fetchPage(state, `${state.site}/${id}${page > 1 ? `/page/${page}` : ""}`);
  const $ = load(html);
  rememberSearch(state, $);
  return pagedResult($, parseCards($, $(".bt_img.mi_ne_kd.mrb > ul > li"), url), page);
}
async function search(state, inReq) {
  const wd = text(inReq.body?.wd);
  const page = pageNumber(inReq.body?.page);
  if (!wd) return { page, pagecount: page, limit: SEARCH_LIMIT, total: 0, list: [] };
  if (!state.searchUrl) await home(state);
  if (!state.searchUrl) throw new Error("厂长搜索入口未找到");
  let target = new URL(state.searchUrl);
  if (page > 1) {
    if (!state.searchPages.has(wd)) await search(state, { ...inReq, body: { wd, page: 1 } });
    if (!state.searchPages.get(wd)) return { page, pagecount: 1, limit: SEARCH_LIMIT, total: 0, list: [] };
    target = new URL(state.searchPages.get(wd));
    target.searchParams.set("p", String(page));
  }
  target.searchParams.set("q", wd);
  const { html, url } = await fetchPage(state, target.href);
  const $ = load(html);
  rememberSearch(state, $);
  const next = $(".pagenavi_txt a[href]").map((_, element) => httpUrl($(element).attr("href"), url)).get().find((href) => href && new URL(href).origin === state.site && /^\d+$/.test(new URL(href).searchParams.get("p") || ""));
  state.searchPages.set(wd, next || "");
  if (state.searchPages.size > 20) state.searchPages.delete(state.searchPages.keys().next().value);
  return pagedResult($, parseCards($, $(".bt_img.mi_ne_kd.search_list > ul > li"), url), page, SEARCH_LIMIT);
}
function parseDetailPage(html, id, base = DEFAULT_URL) {
  const $ = load(html);
  const origin = new URL(base).origin;
  const metadata = {};
  $("ul.moviedteail_list > li").each((_, element) => {
    const item = $(element);
    const match = text(item.text()).match(/^([^：:]+)[：:]\s*(.*)$/);
    if (match) metadata[match[1]] = item.find("a").map((__, anchor) => text($(anchor).text())).get().filter(Boolean).join(" / ") || match[2];
  });
  const episodes = new Map();
  $(".paly_list_btn > a[href]").each((_, element) => {
    const url = httpUrl($(element).attr("href"), base);
    if (!url || new URL(url).origin !== origin || !/^\/v_play\/.+\.html$/.test(new URL(url).pathname)) return;
    const name = text($(element).text()).replace(/[$#]/g, " ").trim() || `第${episodes.size + 1}集`;
    const payload = Buffer.from(JSON.stringify({ kind: "page", url })).toString("base64url");
    episodes.set(url, `${name}$${PLAY_PREFIX}${payload}`);
  });
  const img = $(".dyimg.fl img").first();
  const panResources = [...new Set($(".ypbt_down_list > ul > li a[href]").map((_, element) => httpUrl($(element).attr("href"), base)).get().filter(Boolean))];
  return {
    vod: {
      vod_id: String(id),
      vod_name: text($(".moviedteail_tt h1").first().text()),
      vod_pic: httpUrl(img.attr("data-original") || img.attr("src"), base),
      type_name: metadata["类型"] || "",
      vod_area: metadata["地区"] || "",
      vod_year: metadata["年份"] || "",
      vod_lang: metadata["语言"] || "",
      vod_actor: metadata["主演"] || "",
      vod_director: metadata["导演"] || "",
      vod_remarks: metadata["更新"] || metadata["状态"] || "",
      vod_content: text($(".yp_context").text()),
      vod_play_from: episodes.size ? "厂长" : "",
      vod_play_url: [...episodes.values()].join("#")
    },
    panResources
  };
}
async function mergePlaySources(parsed, inReq, resolvePanDetail = panDetail) {
  const vod = { ...parsed.vod, vod_links: [] };
  if (!parsed.panResources.length) return vod;
  try {
    const pan = await resolvePanDetail(parsed.panResources, inReq);
    if (pan?.froms && pan?.urls) {
      vod.vod_play_from = [vod.vod_play_from, pan.froms].filter(Boolean).join("$$$");
      vod.vod_play_url = [vod.vod_play_url, pan.urls].filter(Boolean).join("$$$");
    }
    vod.vod_links = pan?.links || [];
  } catch {
    inReq.server?.log?.warn("厂长网盘线路获取失败，保留直连线路");
  }
  return vod;
}
async function detail(state, inReq) {
  const ids = Array.isArray(inReq.body?.id) ? inReq.body.id : [inReq.body?.id];
  const list = [];
  for (const rawId of ids) {
    const id = movieId(rawId);
    if (!id) throw new Error("厂长详情 ID 无效");
    const { html, url } = await fetchPage(state, `${state.site}/movie/${id}.html`);
    const parsed = parseDetailPage(html, id, url);
    if (!parsed.vod.vod_name) throw new Error("厂长详情页未返回影片信息");
    list.push(await mergePlaySources(parsed, inReq));
  }
  return { list };
}
function isMediaUrl(url) {
  if (!url) return false;
  const target = new URL(url);
  const mediaExtension = /\.(?:mp4|m3u8|mkv|flv|ts)$/i;
  return mediaExtension.test(target.pathname) || !/\.[^/]+$/.test(target.pathname) && mediaExtension.test(target.searchParams.get("name") || "");
}
function parsePlayerUrl(html, base) {
  const $ = load(html);
  const script = $("#player + script").text();
  const match = script.match(/\bmysvg\s*=\s*(["'])((?:\\.|(?!\1)[^\\])*)\1/);
  if (!match) return "";
  const value = match[2].replace(
    /\\u([\da-f]{4})|\\x([\da-f]{2})|\\([\\/'"])/gi,
    (_, unicode, hex, literal) => literal || String.fromCharCode(Number.parseInt(unicode || hex, 16))
  );
  if (value.includes("\\")) return "";
  const url = httpUrl(value, base);
  return isMediaUrl(url) ? url : "";
}
function rewritePlaylist(content, base, link) {
  if (!String(content).trimStart().startsWith("#EXTM3U")) throw new Error("厂长未返回 HLS 播放列表");
  let variant = false, encrypted = false;
  const rewrite = (value, kind) => {
    if (value.startsWith("data:")) return value;
    const url = httpUrl(value, base);
    if (!url) throw new Error("厂长 HLS 地址无效");
    return link(url, kind);
  };
  return String(content).split(/\r?\n/).map((line) => {
    const value = line.trim();
    if (!value) return line;
    if (!value.startsWith("#")) {
      const result = rewrite(value, variant ? "hls" : encrypted ? "encrypted" : "segment");
      variant = false;
      return result;
    }
    if (value.startsWith("#EXT-X-STREAM-INF:")) variant = true;
    if (value.startsWith("#EXT-X-KEY:")) encrypted = !/(?:^|,)METHOD=NONE(?:,|$)/.test(value.slice(11));
    const kind = /^#EXT-X-(?:SESSION-)?KEY:/.test(value) ? "key" : /^#EXT-X-MAP:/.test(value) ? encrypted ? "encrypted" : "map" : /^#EXT-X-(?:MEDIA|I-FRAME-STREAM-INF|RENDITION-REPORT):/.test(value) ? "hls" : "segment";
    return line.replace(/URI="([^"]+)"/g, (_, uri) => `URI="${rewrite(uri, kind)}"`);
  }).join("\n");
}
function mediaPrefix(bytes, kind) {
  if (/^\s*<(?:!doctype|html|head|body|\?xml|svg)/i.test(bytes.subarray(0, 128).toString())) throw new Error("厂长媒体返回网页");
  if (kind === "key") {
    if (bytes.length !== 16) throw new Error("厂长 HLS 密钥长度无效");
    return { offset: 0, type: "application/octet-stream" };
  }
  const png = bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"));
  for (let offset = 0; offset <= (png ? Math.min(4096, bytes.length - 5 * 188) : 0); offset++) {
    if ([0, 1, 2, 3, 4].every((index) => bytes[offset + index * 188] === 71 && (bytes[offset + index * 188 + 3] >> 4 & 3) !== 0)) return { offset, type: "video/mp2t" };
  }
  if (png || bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])) || /^(?:GIF8|RIFF....WEBP)/s.test(bytes.subarray(0, 16).toString("latin1"))) throw new Error("厂长媒体返回图片");
  if (/^(?:ftyp|styp|moof|moov|sidx)$/.test(bytes.subarray(4, 8).toString())) return { offset: 0, type: "video/mp4" };
  if (kind === "encrypted" && bytes.length) return { offset: 0, type: "application/octet-stream" };
  throw new Error("厂长媒体数据无效");
}
function mediaLink(state, inReq, url, kind) {
  const payload = Buffer.from(url).toString("base64url");
  const signature = createHmac("sha256", state.mediaKey).update(kind + ":" + payload).digest("hex");
  const file = kind === "hls" ? "index.m3u8" : kind === "segment" ? "segment.ts" : "segment.bin";
  return `${resolvePublicServerBaseUrl(inReq)}/media/${kind}/${signature}/${file}?url=${payload}`;
}
function playResult(state, inReq, url) {
  const target = new URL(url);
  if (/\.m3u8$/i.test(target.pathname) || /\.m3u8$/i.test(target.searchParams.get("name") || "")) {
    return { parse: 0, url: mediaLink(state, inReq, url, "hls") };
  }
  return { parse: 0, url, header: { "User-Agent": UA } };
}
async function proxyMedia(state, inReq, outResp) {
  const { kind, signature } = inReq.params;
  const payload = String(inReq.query.url || "");
  const expected = createHmac("sha256", state.mediaKey).update(kind + ":" + payload).digest();
  if (!["hls", "segment", "map", "key", "encrypted"].includes(kind) || !/^[\w-]{1,16384}$/.test(payload) || !/^[a-f0-9]{64}$/.test(signature) || !timingSafeEqual(expected, Buffer.from(signature, "hex"))) {
    return outResp.code(403).send("厂长媒体地址无效或已过期");
  }
  const url = httpUrl(Buffer.from(payload, "base64url").toString());
  if (!url) return outResp.code(400).send("厂长媒体地址无效");
  let upstream;
  try {
    const response = await req_default.request({
      url,
      method: "GET",
      headers: { "User-Agent": UA, "Accept-Encoding": "identity" },
      timeout: 15e3,
      maxRedirects: 3,
      responseType: kind === "hls" ? "text" : "stream",
      ...kind === "hls" ? { maxContentLength: 2 * 1024 * 1024 } : { decompress: false },
      validateStatus: () => true
    });
    if (response.status !== 200) {
      response.data?.destroy?.();
      throw new Error("厂长媒体请求失败");
    }
    if (kind === "hls") {
      const base = response.request?.res?.responseUrl || url;
      const playlist = rewritePlaylist(response.data, base, (uri, type2) => mediaLink(state, inReq, uri, type2));
      return outResp.type("application/vnd.apple.mpegurl").header("Cache-Control", "no-store").send(playlist);
    }
    upstream = response.data;
    const iterator = upstream[Symbol.asyncIterator]();
    const chunks = [];
    let length = 0;
    while (length < 5 * 188 + 4096) {
      const part = await iterator.next();
      if (part.done) break;
      chunks.push(part.value);
      length += part.value.length;
    }
    const head = Buffer.concat(chunks);
    const { offset, type } = mediaPrefix(head, kind);
    const total = Number(response.headers["content-length"]) - offset;
    let start = 0, end = Infinity;
    const range = inReq.headers.range;
    if (Number.isSafeInteger(total) && total > 0) {
      end = total - 1;
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!match || !match[1] && !match[2]) {
          upstream.destroy();
          return outResp.code(416).header("Content-Range", `bytes */${total}`).send();
        }
        start = match[1] ? Number(match[1]) : Math.max(0, total - Number(match[2]));
        if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end) {
          upstream.destroy();
          return outResp.code(416).header("Content-Range", `bytes */${total}`).send();
        }
        outResp.code(206).header("Content-Range", `bytes ${start}-${end}/${total}`);
      }
      outResp.header("Content-Length", String(end - start + 1)).header("Accept-Ranges", "bytes");
    }
    outResp.type(type).header("Cache-Control", "no-store");
    return outResp.send(Readable.from((async function* () {
      let skip = start, remaining = end - start + 1;
      try {
        let chunk = head.subarray(offset);
        while (true) {
          const skipped = Math.min(skip, chunk.length);
          skip -= skipped;
          chunk = chunk.subarray(skipped, skipped + Math.min(remaining, chunk.length - skipped));
          if (chunk.length) {
            remaining -= chunk.length;
            yield chunk;
          }
          if (remaining <= 0) break;
          const part = await iterator.next();
          if (part.done) break;
          chunk = part.value;
        }
      } catch {
        throw new Error("厂长媒体传输中断");
      } finally {
        upstream.destroy();
      }
    })()));
  } catch {
    upstream?.destroy();
    return outResp.code(502).send("厂长媒体获取失败");
  }
}
async function play(state, inReq, outResp) {
  const id = String(inReq.body?.id || "");
  if (!id.startsWith(PLAY_PREFIX) && inReq.body?.flag !== "厂长") return panPlay(inReq, outResp);
  let page;
  try {
    if (!/^czzy:[\w-]{1,8192}$/.test(id)) throw new Error();
    const payload = JSON.parse(Buffer.from(id.slice(PLAY_PREFIX.length), "base64url").toString());
    const target = new URL(httpUrl(payload.url, state.site));
    if (payload.kind !== "page" || !/^\/v_play\/.+\.html$/.test(target.pathname)) throw new Error();
    page = new URL(target.pathname + target.search + target.hash, state.site).href;
  } catch {
    throw new Error("厂长播放 ID 无效");
  }
  const { html } = await fetchPage(state, page);
  const iframe = httpUrl(load(html)(".videoplay > .viframe").attr("src"), page);
  if (isMediaUrl(iframe)) return playResult(state, inReq, iframe);
  if (iframe) {
    try {
      const player = await fetchPage(state, iframe, page);
      const url2 = parsePlayerUrl(player.html, player.url);
      if (url2) return playResult(state, inReq, url2);
    } catch {
    }
  }
  const url = iframe || page;
  const cookie = state.jar.getCookieStringSync(url);
  return { parse: 1, url, header: { "User-Agent": UA, Referer: page, ...cookie ? { Cookie: cookie } : {} } };
}
var czzy_default = {
  meta: { key: "czzy", name: "厂长", type: 3 },
  api: async (fastify) => {
    const media = { mediaKey: randomBytes(32) };
    let state;
    const getState = async (inReq) => {
      const site = await getUrlCache(inReq.server);
      if (!state || state.site !== site) {
        state = {
          site,
          jar: new CookieJar(),
          visitorId: randomBytes(16).toString("hex"),
          version: 0,
          verification: null,
          searchUrl: "",
          searchPages: new Map(),
          mediaKey: media.mediaKey
        };
        state.jar.setCookieSync(`sl-challenge-server=local; Path=/${site.startsWith("https:") ? "; Secure" : ""}`, site);
      }
      return state;
    };
    fastify.post("/init", panInit);
    fastify.post("/home", async (inReq) => home(await getState(inReq)));
    fastify.post("/homeVod", async (inReq) => ({ list: (await home(await getState(inReq))).list }));
    fastify.post("/category", async (inReq) => category(await getState(inReq), inReq));
    fastify.post("/search", async (inReq) => search(await getState(inReq), inReq));
    fastify.post("/detail", async (inReq) => detail(await getState(inReq), inReq));
    fastify.post("/play", async (inReq, outResp) => play(await getState(inReq), inReq, outResp));
    fastify.get("/media/:kind/:signature/:file", (inReq, outResp) => proxyMedia(media, inReq, outResp));
    fastify.get("/proxy/:site/:what/:flag/:shareId/:fileId/:end", panProxy);
  },
  check: getUrlCache
};
export {
  czzy_default as default,
  mediaPrefix,
  mergePlaySources,
  parseDetailPage,
  parsePlayerUrl,
  rewritePlaylist,
  solveChallenge
};
