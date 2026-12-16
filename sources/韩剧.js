import { createHmac, timingSafeEqual } from "node:crypto";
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
import { createState, ensureSession, requestApi, resolveMedia } from "@catpaw/hanju-client";
var PLAY_PREFIX = "hanju:";
var text = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
var validId = (value) => typeof value === "string" && /^[\w-]{1,128}$/.test(value);
var pageNumber = (value) => {
  const page = Number.parseInt(value, 10);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
};
var encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
function listFrom(items) {
  const seen = new Set();
  return (Array.isArray(items) ? items : []).filter((item) => {
    if (!validId(item?.sid) || !text(item.name) || seen.has(item.sid)) return false;
    seen.add(item.sid);
    return true;
  }).map((item) => ({
    vod_id: item.sid,
    vod_name: text(item.name),
    vod_pic: text(item.image?.thumb || item.image?.poster),
    vod_remarks: text(item.detailMemo || item.conerMemo)
  }));
}
function pageResult(data, page) {
  if (!Array.isArray(data.seriesList)) throw new Error("韩剧未返回有效列表");
  return { page, pagecount: Number(data.more) === 1 ? page + 1 : page, list: listFrom(data.seriesList) };
}
async function home(state) {
  const data = await requestApi(state, "/api/series2/arrange/cate", { stype: 1 });
  const classes = [], filters = {};
  for (const group of data.groups || []) {
    if (group.stype == null || !text(group.name)) continue;
    const id = String(group.stype);
    classes.push({ type_id: id, type_name: text(group.name) });
    filters[id] = [["cates", "类型", group.cates, "-1"], ["sorts", "排序", data.sorts, "hot"], ["years", "年份", data.years, "-1"]].filter(([, , items]) => Array.isArray(items) && items.length).map(([key, name, items, initial]) => ({
      key,
      name,
      init: initial,
      value: items.filter((item) => item.value != null).map((item) => ({ n: text(item.name), v: String(item.value) }))
    }));
  }
  if (!classes.length) throw new Error("韩剧未返回分类");
  return { class: classes, filters, list: listFrom(data.seriesList) };
}
function qualitiesFrom(items) {
  const seen = new Set();
  return (Array.isArray(items) ? items : []).filter((item) => {
    if (!item || !Number.isInteger(item.value) || item.value < 0 || !Number.isInteger(item.vtype) || item.vtype < 0) return false;
    const key = item.value + ":" + item.vtype;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 16).map(({ value, vtype, name, resolution }) => ({ value, vtype, name: text(name), resolution: text(resolution) }));
}
async function detail(state, body) {
  const ids = Array.isArray(body?.id) ? body.id : [body?.id];
  const list = [];
  for (const id of ids) {
    if (!validId(id)) continue;
    const data = await requestApi(state, "/api/series2/detail/normal", { sid: id });
    const series = data.series;
    const video = listFrom([series])[0];
    if (!video) continue;
    const items = Array.isArray(data.playItems) ? data.playItems : [];
    const episodes = items.flatMap((item, index) => {
      const qualities = qualitiesFrom(item.qualities || series.scopeQualities);
      if (!validId(item.pid) || !qualities.length) return [];
      const label = (items.length === 1 ? text(item.title) || video.vod_name : "第" + (item.serialNo || index + 1) + "集").replace(/[$#]/g, " ");
      return [label + "$" + PLAY_PREFIX + encode({ pid: item.pid, qualities })];
    });
    list.push({
      ...video,
      vod_actor: text(series.crew).replace(/^主演\s*[:：]\s*/, ""),
      vod_content: text(load(String(series.intro || "")).text()),
      type_name: text(series.relatedCateInfo?.name),
      vod_play_from: episodes.length ? "韩剧" : "",
      vod_play_url: episodes.join("#")
    });
  }
  return { list };
}
function decode(value) {
  if (typeof value !== "string" || !/^[\w-]{1,8192}$/.test(value)) throw new Error("韩剧播放参数无效");
  try {
    const result = JSON.parse(Buffer.from(value, "base64url").toString());
    if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error();
    return result;
  } catch {
    throw new Error("韩剧播放参数无效");
  }
}
async function play(state, inReq) {
  const id = String(inReq.body?.id || "");
  if (!id.startsWith(PLAY_PREFIX)) throw new Error("韩剧播放 ID 无效");
  const payload = decode(id.slice(PLAY_PREFIX.length));
  const qualities = qualitiesFrom(payload.qualities);
  if (!validId(payload.pid) || !qualities.length) throw new Error("韩剧播放 ID 无效");
  const data = await requestApi(state, "/api/series2/episode/detail", { pid: payload.pid });
  const scid = data.playItem?.sources?.find((item) => validId(item.scid))?.scid;
  if (!scid) throw new Error("韩剧当前剧集没有可用片源");
  const base = resolvePublicServerBaseUrl(inReq);
  return { parse: 0, url: qualities.flatMap((quality) => [
    text(quality.name + " " + quality.resolution) || "默认",
    base + "/resolve/index.m3u8?data=" + encode({ pid: payload.pid, scid, value: quality.value, vtype: quality.vtype })
  ]) };
}
function mediaLink(state, inReq, media, kind) {
  const payload = encode(media);
  const signature = createHmac("sha256", state.mediaKey).update(kind + ":" + payload).digest("hex");
  const file = kind === "hls" ? "index.m3u8" : kind === "file" ? "video.mp4" : "segment.ts";
  return resolvePublicServerBaseUrl(inReq) + "/media/" + kind + "/" + signature + "/" + file + "?data=" + payload;
}
function rewritePlaylist(content, base, link) {
  if (!String(content).trimStart().startsWith("#EXTM3U")) throw new Error("韩剧未返回 HLS 播放列表");
  const parent = new URL(base);
  let variant = false;
  const rewrite = (uri, kind) => {
    if (uri.startsWith("data:")) return uri;
    const target = new URL(uri, parent);
    if (!["http:", "https:"].includes(target.protocol) || target.username || target.password) throw new Error("韩剧 HLS 地址无效");
    if (target.origin === parent.origin && !target.search) target.search = parent.search;
    return link(target.href, kind);
  };
  return String(content).split(/\r?\n/).map((line) => {
    const value = line.trim();
    if (!value) return line;
    if (!value.startsWith("#")) {
      const result = rewrite(value, variant ? "hls" : "segment");
      variant = false;
      return result;
    }
    if (value.startsWith("#EXT-X-STREAM-INF:")) variant = true;
    const kind = /^#EXT-X-(?:SESSION-)?KEY:/.test(value) ? "key" : /^#EXT-X-(?:MEDIA|I-FRAME-STREAM-INF|RENDITION-REPORT):/.test(value) ? "hls" : "file";
    return line.replace(/URI="([^"]+)"/g, (_, uri) => 'URI="' + rewrite(uri, kind) + '"');
  }).join("\n");
}
async function proxyMedia(state, inReq, outResp) {
  const { kind, signature } = inReq.params;
  const payload = String(inReq.query?.data || "");
  const expected = createHmac("sha256", state.mediaKey).update(kind + ":" + payload).digest();
  if (!["hls", "segment", "file", "key"].includes(kind) || !/^[a-f0-9]{64}$/.test(signature) || !timingSafeEqual(expected, Buffer.from(signature, "hex"))) return outResp.code(403).send("韩剧媒体地址无效或已过期");
  let upstream;
  try {
    const media = decode(payload);
    const response = await req_default.request({
      url: media.url,
      method: "GET",
      headers: { ...media.header, "Accept-Encoding": "identity", ...kind !== "hls" && inReq.headers.range ? { Range: inReq.headers.range } : {} },
      timeout: 15e3,
      maxRedirects: 3,
      validateStatus: () => true,
      responseType: kind === "hls" ? "text" : "stream",
      ...kind === "hls" ? { maxContentLength: 2 * 1024 * 1024, transformResponse: [(value) => value] } : { decompress: false }
    });
    upstream = kind === "hls" ? void 0 : response.data;
    if (response.status === 416) {
      upstream?.destroy();
      if (response.headers["content-range"]) outResp.header("Content-Range", response.headers["content-range"]);
      return outResp.code(416).send();
    }
    if (![200, 206].includes(response.status)) throw new Error();
    outResp.header("Cache-Control", "no-store");
    if (kind === "hls") {
      const base = response.request?.res?.responseUrl || media.url;
      const playlist = rewritePlaylist(response.data, base, (url, type) => mediaLink(state, inReq, { ...media, url }, type));
      return outResp.type("application/vnd.apple.mpegurl").send(playlist);
    }
    for (const key of ["content-type", "content-length", "content-range", "accept-ranges"]) {
      if (response.headers[key]) outResp.header(key, response.headers[key]);
    }
    outResp.raw.once("close", () => upstream.destroy());
    return outResp.code(response.status).send(upstream);
  } catch {
    upstream?.destroy();
    return outResp.code(502).send("韩剧媒体获取失败");
  }
}
var hanju_default = {
  meta: { key: "hanju", name: "韩剧", type: 3 },
  api: async (fastify) => {
    const state = createState();
    fastify.post("/init", async () => {
      await ensureSession(state);
      return {};
    });
    fastify.post("/home", () => home(state));
    fastify.post("/homeVod", async () => {
      const data = await requestApi(state, "/api/index/recommend_v5", { page: 1 });
      return { list: listFrom([...data.seriesList || [], ...(data.mediaBlocks || []).flatMap((item) => item.seriesList || [])]) };
    });
    fastify.post("/category", async (inReq) => {
      const body = inReq.body || {}, page = pageNumber(body.page), filter = body.filters || {};
      const data = await requestApi(state, "/api/series2/arrange/cate", {
        stype: body.id || 1,
        page,
        cid: filter.cates ?? "-1",
        sort: filter.sorts || "hot",
        year: filter.years ?? "-1"
      });
      return pageResult(data, page);
    });
    fastify.post("/search", async (inReq) => {
      const page = pageNumber(inReq.body?.page), keyword = text(inReq.body?.wd);
      if (!keyword) return { page, pagecount: page, list: [] };
      return pageResult(await requestApi(state, "/api/search/s5", { k: keyword, srefer: "search_input", type: 2, page }), page);
    });
    fastify.post("/detail", (inReq) => detail(state, inReq.body));
    fastify.post("/play", (inReq) => play(state, inReq));
    fastify.get("/resolve/index.m3u8", async (inReq, outResp) => {
      let payload;
      try {
        payload = decode(inReq.query?.data);
        if (!validId(payload.pid) || !validId(payload.scid) || !qualitiesFrom([payload]).length) throw new Error();
      } catch {
        return outResp.code(400).send("韩剧播放参数无效");
      }
      try {
        const media = await resolveMedia(state, payload);
        const path = new URL(media.url).pathname;
        const kind = path.includes("/video/") || /\.(?:mp4|mkv|webm)$/i.test(path) ? "file" : "hls";
        return outResp.header("Cache-Control", "no-store").redirect(mediaLink(state, inReq, media, kind));
      } catch {
        return outResp.code(502).send("韩剧播放解析失败，请重试");
      }
    });
    fastify.get("/media/:kind/:signature/:file", (inReq, outResp) => proxyMedia(state, inReq, outResp));
  }
};
export {
  hanju_default as default,
  rewritePlaylist
};
