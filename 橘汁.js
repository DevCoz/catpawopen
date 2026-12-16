import crypto from "node:crypto";
import dns from "node:dns";
import { BlockList, isIP } from "node:net";
import { Readable } from "node:stream";
import axios from "axios";
var resolvePublicServerBaseUrl = (request, options = {}) => {
  const includePrefix = options.includePrefix !== false;
  const forwardedHost = String(request.headers?.["x-forwarded-host"] || "").split(",")[0].trim();
  const host = forwardedHost || String(request.headers?.host || "").split(",")[0].trim();
  const forwardedProto = String(request.headers?.["x-forwarded-proto"] || "").split(",")[0].trim();
  const proto = forwardedProto || String(request.protocol || "").trim() || (request.socket?.encrypted ? "https" : "http");
  const prefix = includePrefix ? String(request.server?.prefix || "").replace(/\/$/, "") : "";
  if (host) return `${proto}://${host}${prefix}`;
  const address = request.server?.address?.();
  if (address?.url) return `${String(address.url).replace(/\/$/, "")}${prefix}`;
  if (address?.port) return `http://127.0.0.1:${address.port}${prefix}`;
  return prefix || "";
};
import { APP_NAME, UA, createJuzhiClient, parseFields, first, stringField, numberField } from "@catpaw/juzhi-client";
var { init, getJson, postProto } = createJuzhiClient();
var PAGE_SIZE = 24;
var MEDIA_RE = /^(?:https?:)?\/\/.*\.(?:mp4|m3u8|flv|mkv|avi|ts|mov|mpd|m4a|wmv)(?:\?.*)?$/i;
function parseCover(data) {
  const fields = parseFields(data);
  return {
    path: stringField(fields, 1),
    thumbnail: stringField(fields, 2)
  };
}
function cleanText(value) {
  let text = String(value || "");
  for (let i = 0; i < 3; i += 1) {
    text = text.replace(/&amp;/g, "&").replace(/&#039;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  }
  return text.trim();
}
function parseDrama(data) {
  const fields = parseFields(data);
  const cover = first(fields, 2) ? parseCover(first(fields, 2)) : {};
  return {
    vod_id: String(numberField(fields, 3)),
    vod_name: cleanText(stringField(fields, 5)),
    vod_pic: cover.thumbnail || cover.path || "",
    vod_remarks: cleanText(stringField(fields, 13)),
    vod_area: cleanText(stringField(fields, 1)),
    vod_year: String(numberField(fields, 14) || ""),
    vod_actor: cleanText(stringField(fields, 12)),
    vod_director: cleanText(stringField(fields, 7)),
    vod_class: cleanText(stringField(fields, 15)),
    vod_content: cleanText(stringField(fields, 4))
  };
}
function parseDramaPage(data) {
  const fields = parseFields(data);
  return (fields.get(1) || []).map(parseDrama).filter((item) => item.vod_id && item.vod_name);
}
function parseVideo(data) {
  const fields = parseFields(data);
  return {
    id: String(numberField(fields, 1)),
    title: cleanText(stringField(fields, 3) || stringField(fields, 2)),
    path: stringField(fields, 4),
    source: stringField(fields, 9),
    sourceCn: cleanText(stringField(fields, 10))
  };
}
function parseDetail(data) {
  const fields = parseFields(data);
  const cover = first(fields, 2) ? parseCover(first(fields, 2)) : {};
  return {
    vod_id: String(numberField(fields, 4)),
    vod_name: cleanText(stringField(fields, 9)),
    vod_pic: cover.path || cover.thumbnail || "",
    type_name: cleanText(stringField(fields, 13)),
    vod_area: cleanText(stringField(fields, 1)),
    vod_year: String(numberField(fields, 18) || ""),
    vod_actor: cleanText(stringField(fields, 25)),
    vod_director: cleanText(stringField(fields, 12)),
    vod_remarks: cleanText(stringField(fields, 26)),
    vod_content: cleanText(stringField(fields, 6) || stringField(fields, 7)),
    videos: (fields.get(29) || []).map(parseVideo).filter((item) => item.path)
  };
}
function parsePlayUrl(data) {
  const fields = parseFields(data);
  const headers = {};
  for (const entry of fields.get(6) || []) {
    const entryFields = parseFields(entry);
    const key = stringField(entryFields, 1);
    if (key) headers[key] = stringField(entryFields, 2);
  }
  return {
    url: stringField(fields, 1),
    direct: numberField(fields, 5),
    headers,
    msg: stringField(fields, 9)
  };
}
function encodePlayId(video) {
  return Buffer.from(JSON.stringify({ vodPlayFrom: video.source, playUrl: video.path })).toString("base64url");
}
function decodePlayId(id) {
  try {
    return JSON.parse(Buffer.from(String(id || ""), "base64url").toString("utf8"));
  } catch (_) {
    return null;
  }
}
function buildFilters(data) {
  const values = { class: data?.movieClass, area: data?.area, lang: data?.lang, year: data?.year, extend_sort: data?.extendSort };
  return Object.entries(values).filter(([, value]) => typeof value === "string" && value.trim()).map(([key, value]) => ({
    key,
    name: "",
    init: "",
    value: [
      { n: "全部", v: "" },
      ...value.split(",").map((value2) => value2.trim()).filter(Boolean).map((value2) => ({ n: value2, v: value2 }))
    ]
  }));
}
async function home() {
  const categories = await getJson("/api/ex/v3/security/tag/list");
  if (!Array.isArray(categories)) throw new Error("橘汁分类数据格式无效");
  const classes = categories.filter((item) => Number(item?.state) === 1 && Number(item?.mode) === 1 && Number(item?.typeId) > 0 && cleanText(item?.name)).map((item) => ({ type_id: String(item.typeId), type_name: cleanText(item.name) }));
  const filters = {};
  await Promise.all(classes.map(async ({ type_id: typeId }) => {
    try {
      const data = await getJson(`/api/ex/v3/drama/typeExtend?cate=${encodeURIComponent(typeId)}`);
      const itemFilters = buildFilters(data);
      if (itemFilters.length > 0) filters[typeId] = itemFilters;
    } catch (error) {
      console.warn(`[juzhi] filters unavailable (${typeId}): ${error.message}`);
    }
  }));
  return {
    class: classes,
    filters
  };
}
async function category(inReq) {
  const body = inReq.body || {};
  const typeId = String(body.id || body.tid || "").trim();
  const page = Math.max(1, Number.parseInt(body.page || body.pg, 10) || 1);
  const extend = body.filters || body.extend || {};
  const params = {
    pagesize: String(PAGE_SIZE),
    typeId1: typeId,
    page: String(page),
    vodOrderBy: String(extend.extend_sort || ""),
    vodArea: String(extend.area || ""),
    vodLang: String(extend.lang || ""),
    vodClass: String(extend.class || ""),
    vodYear: String(extend.year || "")
  };
  const list = parseDramaPage(await postProto("/api/proto/v5/drama/category", params));
  return {
    page,
    pagecount: list.length >= PAGE_SIZE ? page + 1 : page,
    limit: PAGE_SIZE,
    total: list.length,
    list
  };
}
async function detail(inReq) {
  const id = String(inReq.body?.id || "").trim();
  if (!/^\d+$/.test(id)) return { list: [] };
  const vod = parseDetail(await postProto("/api/proto/v5/drama/getDetail", { id }));
  const groups = new Map();
  for (const video of vod.videos) {
    const from = (video.sourceCn || video.source || APP_NAME).replace(/[$#]/g, "_");
    if (!groups.has(from)) groups.set(from, []);
    const title = String(video.title || groups.get(from).length + 1).replace(/[$#]/g, "_");
    groups.get(from).push(`${title}$${encodePlayId(video)}`);
  }
  delete vod.videos;
  const score = (name) => name.includes("自建4K-3") ? 1003 : name.includes("自建4K-2") ? 1002 : /JD4K/i.test(name) ? 1001 : /4K|2160|UHD/i.test(name) ? 900 : /蓝光|超清/.test(name) ? 800 : 0;
  const order = [...groups.keys()].sort((a, b) => score(b) - score(a));
  vod.vod_play_from = order.join("$$$");
  vod.vod_play_url = order.map((name) => groups.get(name).join("#")).join("$$$");
  return { list: [vod] };
}
async function play(inReq) {
  const id = String(inReq.body?.id || "").trim();
  if (!id) return { parse: 0, jx: 0, url: "" };
  if (MEDIA_RE.test(id)) {
    return { parse: 0, jx: 0, url: id, header: { "User-Agent": UA } };
  }
  const payload = decodePlayId(id);
  if (!payload?.playUrl) {
    return /^https?:\/\//i.test(id) ? { parse: 1, jx: 1, url: id, header: { "User-Agent": UA } } : { parse: 0, url: "", msg: "无效播放 ID" };
  }
  if (MEDIA_RE.test(payload.playUrl)) {
    return { parse: 0, jx: 0, url: payload.playUrl, header: { "User-Agent": UA } };
  }
  const data = await postProto("/api/proto/v5/videoUsableUrl", payload);
  const parsed = parsePlayUrl(data);
  const url = parsed.url;
  if (!/^https?:\/\//i.test(url)) return { parse: 0, url: "", msg: "当前线路未返回播放地址" };
  return {
    parse: parsed.direct === 1 || MEDIA_RE.test(url) ? 0 : 1,
    jx: 0,
    url,
    playUrl: "",
    header: Object.keys(parsed.headers).length > 0 ? parsed.headers : { "User-Agent": UA },
    msg: parsed.msg || void 0
  };
}
async function search(inReq) {
  const keyword = String(inReq.body?.wd || inReq.body?.keyword || "").trim();
  const page = Math.max(1, Number.parseInt(inReq.body?.page || inReq.body?.pg, 10) || 1);
  if (!keyword) return { page, pagecount: page, list: [] };
  const params = {
    searchKeys: keyword,
    page: String(page),
    pagesize: String(PAGE_SIZE)
  };
  const list = parseDramaPage(await postProto("/api/proto/v5/drama/search", params));
  return {
    page,
    pagecount: list.length >= PAGE_SIZE ? page + 1 : page,
    limit: PAGE_SIZE,
    total: list.length,
    list
  };
}
var privateMediaAddresses = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4]
]) privateMediaAddresses.addSubnet(address, prefix);
for (const [address, prefix] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]]) {
  privateMediaAddresses.addSubnet(address, prefix, "ipv6");
}
var publicMediaIpv6 = new BlockList();
publicMediaIpv6.addSubnet("2000::", 3, "ipv6");
publicMediaIpv6.addSubnet("::ffff:0:0", 96, "ipv6");
function isPublicMediaAddress(address) {
  const family = isIP(address);
  if (!family || family === 6 && !publicMediaIpv6.check(address, "ipv6")) return false;
  return !privateMediaAddresses.check(address, family === 4 ? "ipv4" : "ipv6");
}
function blockedMediaAddress() {
  return Object.assign(new Error("橘汁媒体地址仅支持公网 HTTP(S)"), { statusCode: 403 });
}
function validateMediaUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw blockedMediaAddress();
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || /(?:^|\.)localhost\.?$/i.test(hostname) || isIP(hostname) && !isPublicMediaAddress(hostname)) {
    throw blockedMediaAddress();
  }
  return url;
}
var mediaDnsCache = new Map();
async function resolveFakeMediaDns(hostname) {
  const cached = mediaDnsCache.get(hostname);
  if (cached && cached.expires > Date.now()) return cached.addresses;
  const { data } = await axios.get("https://223.5.5.5/resolve", {
    params: { name: hostname, type: "A" },
    headers: { Accept: "application/dns-json" },
    proxy: false,
    maxRedirects: 0,
    timeout: 5e3,
    responseType: "json",
    maxContentLength: 64 * 1024
  });
  if (data?.Status !== 0 || data.TC || !Array.isArray(data.Answer)) throw blockedMediaAddress();
  const addresses = data.Answer.filter((record) => record.type === 1).map((record) => ({ address: record.data, family: 4 }));
  if (!addresses.length || addresses.some(({ address }) => isIP(address) !== 4 || !isPublicMediaAddress(address))) throw blockedMediaAddress();
  const ttl = Math.min(60, ...data.Answer.map((record) => Math.max(0, Number(record.TTL) || 0)));
  if (ttl > 0) {
    if (mediaDnsCache.size >= 128 && !mediaDnsCache.has(hostname)) mediaDnsCache.delete(mediaDnsCache.keys().next().value);
    mediaDnsCache.set(hostname, { addresses, expires: Date.now() + ttl * 1e3 });
  }
  return addresses;
}
function publicMediaLookup(hostname, options, callback) {
  const checked = (error, addresses) => {
    if (error) return callback(error);
    if (!addresses.length || addresses.some(({ address }) => !isPublicMediaAddress(address))) return callback(blockedMediaAddress());
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  };
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return checked(error);
    const fake = ({ address }) => /^198\.(?:18|19)\./.test(address);
    if (addresses.some(fake) && addresses.every((entry) => fake(entry) || isPublicMediaAddress(entry.address))) {
      return resolveFakeMediaDns(hostname).then((resolved) => checked(null, resolved), callback);
    }
    checked(null, addresses);
  });
}
function needsHlsProxy(url) {
  if (!/^https?:\/\//i.test(url) || !/\.m3u8(?:[?&#]|$)/i.test(url)) return false;
  try {
    return !/\.m3u8$/i.test(new URL(url).pathname);
  } catch {
    return false;
  }
}
function mediaSignature(context, url, kind) {
  return crypto.createHmac("sha256", context.secret).update(kind + "\0" + url).digest();
}
function mediaLink(context, session, value, kind) {
  const target = validateMediaUrl(value), url = target.href;
  const extension = kind === "hls" ? "m3u8" : kind === "key" ? "key" : kind === "map" ? "mp4" : /\.(ts|m4s|mp4|aac|mp3|vtt|webvtt)$/i.exec(target.pathname)?.[1] || "ts";
  return context.base + "/proxy/" + session + "/" + kind + "/index." + extension + "?url=" + Buffer.from(url).toString("base64url") + "&sig=" + mediaSignature(context, url, kind).toString("base64url");
}
function rewritePlaylist(content, baseUrl, link) {
  if (!String(content).trimStart().startsWith("#EXTM3U")) throw new Error("橘汁未返回 HLS 播放列表");
  let variant = false;
  const rewrite = (uri, kind) => {
    if (uri.startsWith("data:")) return uri;
    const url = new URL(uri, baseUrl).href;
    return link(url, kind);
  };
  return String(content).split(/\r?\n/).map((line) => {
    const value = line.trim();
    if (!value) return line;
    if (!value.startsWith("#")) {
      const result = rewrite(value, variant ? "hls" : "media");
      variant = false;
      return result;
    }
    if (value.startsWith("#EXT-X-STREAM-INF:")) variant = true;
    const kind = /^#EXT-X-(?:SESSION-)?KEY:/.test(value) ? "key" : /^#EXT-X-MAP:/.test(value) ? "map" : /^#EXT-X-(?:MEDIA|I-FRAME-STREAM-INF|RENDITION-REPORT):/.test(value) ? "hls" : "media";
    return line.replace(/URI="([^"]+)"/g, (_, uri) => 'URI="' + rewrite(uri, kind) + '"');
  }).join("\n");
}
function mediaType(bytes, kind) {
  if (kind === "key") return "application/octet-stream";
  const head = bytes.subarray(0, 512);
  if (head.subarray(0, 3).equals(Buffer.from([255, 216, 255])) || head.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) || /^(?:GIF8|RIFF....WEBP)/s.test(head.toString("latin1")) || /^<(?:!doctype|html|\?xml|svg)/i.test(head.toString("utf8").trimStart())) {
    throw new Error("橘汁媒体返回图片或网页");
  }
  if (head[0] === 71 && head[188] === 71) return "video/mp2t";
  if (/^(?:ftyp|styp|moof|moov|sidx)$/.test(head.subarray(4, 8).toString())) return "video/mp4";
  return "application/octet-stream";
}
async function proxyMedia(request, reply, sessions) {
  const { session, kind } = request.params;
  const context = sessions.get(session), url = Buffer.from(String(request.query.url || ""), "base64url").toString();
  if (!context || context.expires < Date.now()) return reply.code(410).send("播放地址已过期，请重新播放");
  const signature = Buffer.from(String(request.query.sig || ""), "base64url"), expected = mediaSignature(context, url, kind);
  if (!["hls", "media", "key", "map"].includes(kind) || signature.length !== expected.length || !crypto.timingSafeEqual(signature, expected)) {
    return reply.code(403).send("无效媒体签名");
  }
  context.expires = Date.now() + 6 * 36e5;
  const headers = { ...context.header };
  if (kind !== "hls" && request.headers.range) headers.Range = request.headers.range;
  try {
    validateMediaUrl(url);
    const options = {
      headers,
      timeout: 15e3,
      proxy: false,
      lookup: publicMediaLookup,
      maxRedirects: 5,
      beforeRedirect: (target) => {
        validateMediaUrl(target.href);
      }
    };
    if (kind === "hls") {
      const response2 = await axios.get(url, { ...options, responseType: "text", maxContentLength: 4 * 1024 * 1024 });
      const finalUrl = response2.request?.res?.responseUrl || url;
      const content = rewritePlaylist(response2.data, finalUrl, (uri, type) => mediaLink(context, session, uri, type));
      return reply.type("application/vnd.apple.mpegurl").header("Cache-Control", "no-store").send(content);
    }
    const response = await axios.get(url, { ...options, responseType: "stream" });
    const upstream = response.data, iterator = upstream[Symbol.asyncIterator]();
    try {
      const chunks = [];
      let length = 0;
      while (length < 512) {
        const part = await iterator.next();
        if (part.done) break;
        chunks.push(part.value);
        length += part.value.length;
      }
      const head = Buffer.concat(chunks);
      if (!head.length) throw new Error("空媒体响应");
      reply.code(response.status).type(mediaType(head, kind));
      for (const key of ["content-range", "accept-ranges"]) {
        if (response.headers[key]) reply.header(key, response.headers[key]);
      }
      return reply.send(Readable.from((async function* () {
        try {
          yield head;
          for (let part = await iterator.next(); !part.done; part = await iterator.next()) yield part.value;
        } catch {
          throw new Error("橘汁媒体传输中断");
        } finally {
          upstream.destroy();
        }
      })()));
    } catch (error) {
      upstream.destroy();
      throw error;
    }
  } catch (error) {
    error.response?.data?.destroy?.();
    return reply.code(502).send("橘汁媒体获取失败");
  }
}
var juzhi_default = {
  meta: {
    key: "juzhi",
    name: "橘汁",
    type: 3
  },
  api: async (fastify) => {
    const sessions = new Map();
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/play", async (request) => {
      const result = await play(request);
      if (result.parse !== 0 || !needsHlsProxy(result.url)) return result;
      const session = crypto.randomBytes(12).toString("hex");
      const context = { base: resolvePublicServerBaseUrl(request), header: result.header, secret: crypto.randomBytes(32), expires: Date.now() + 6 * 36e5 };
      const url = mediaLink(context, session, result.url, "hls");
      for (const [key, value] of sessions) if (value.expires < Date.now()) sessions.delete(key);
      if (sessions.size >= 64) sessions.delete(sessions.keys().next().value);
      sessions.set(session, context);
      return { ...result, url };
    });
    fastify.post("/search", search);
    fastify.get("/proxy/:session/:kind/:end", (request, reply) => proxyMedia(request, reply, sessions));
  }
};
export {
  juzhi_default as default
};
