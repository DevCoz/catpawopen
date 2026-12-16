import crypto from "node:crypto";
import { Readable } from "node:stream";
import {
  VIDEO_API,
  DETAIL_API,
  localHttp,
  str,
  jsonBody,
  decryptSpadeUrl,
  createHongguoClient
} from "@catpaw/hongguo-client";
var { requestSearch, requestPlayerData } = createHongguoClient();
var SITE = "https://hongguoduanju.com";
var PAGE_SIZE = 24;
var SEG_SIZE = 1024 * 1024;
var CACHE_TTL = 3 * 60 * 1e3;
var pageCache = new Map();
var videoInfoCache = new Map();
var streamCache = new Map();
var segmentCache = new Map();
var CATEGORIES = [
  { type_id: "human", type_name: "真人剧", route: "real-drama" },
  { type_id: "comic", type_name: "漫剧", route: "comic-drama" },
  { type_id: "ai", type_name: "AI剧", route: "ai-drama" },
  { type_id: "rank_hot", type_name: "红果热播榜", rank: "hot-drama" },
  { type_id: "rank_human", type_name: "真人剧热播榜", rank: "hot-real-drama" },
  { type_id: "rank_comic", type_name: "漫剧热播榜", rank: "hot-comic-drama" },
  { type_id: "rank_ai", type_name: "AI剧热播榜", rank: "hot-ai-drama" }
];
function pageNumber(value) {
  return Math.max(1, Number.parseInt(value, 10) || 1);
}
function cleanUrl(value) {
  return str(value).replace(/\\\//g, "/").replace(/&amp;/g, "&");
}
function coverUrl(value) {
  const url = cleanUrl(value);
  const match = url.match(/^https?:\/\/p\d+-reading-sign\.fqnovelpic\.com(\/novel-pic\/[^~?#]+)~[^?#]*\.heic(?:[?#].*)?$/i);
  return match ? `https://p3-novel.byteimg.com${match[1]}~tplv-shrink:640:0.jpeg` : url;
}
async function cached(map, key, load, limit = 32) {
  const previous = map.get(key);
  if (previous && Date.now() - previous.time < CACHE_TTL) return previous.value;
  const entry = { time: Date.now(), value: Promise.resolve().then(load) };
  map.delete(key);
  map.set(key, entry);
  while (map.size > limit) map.delete(map.keys().next().value);
  try {
    return await entry.value;
  } catch (error) {
    if (map.get(key) === entry) map.delete(key);
    throw error;
  }
}
async function getText(url) {
  const response = await localHttp(url);
  if (response.status !== 200) throw new Error(`红果接口返回 HTTP ${response.status}`);
  return response.data;
}
function vodItem(item = {}) {
  const source = item?.video_data || item || {};
  const rawTags = source.tags || source.category_list || [];
  const tags = Array.isArray(rawTags) ? rawTags.map((tag) => tag?.name || tag).filter(Boolean) : [];
  const count = Number(source.episode_cnt || source.series_episode_info?.episode_cnt || 0);
  return {
    vod_id: str(source.series_id || source.seriesId || source.id),
    vod_name: str(source.series_name || source.series_title || source.title || source.seriesTitle),
    vod_pic: coverUrl(source.series_cover || source.cover || source.seriesCover),
    vod_remarks: str(source.episode_right_text) || (count ? `全${count}集` : ""),
    vod_content: str(source.series_intro || source.description || source.intro),
    type_name: tags.slice(0, 5).join("/")
  };
}
async function categoryData(route, page = 1, genre = "") {
  if (genre && !/^[a-z0-9-]+$/.test(genre)) throw new Error("无效的红果分类");
  const path = `/category/${route}${genre ? `/${genre}` : ""}`;
  const query = new URLSearchParams({ ...page > 1 ? { page: String(page) } : {}, __loader: "category_$", __ssrDirect: "true" });
  return cached(pageCache, path + query, async () => {
    const data = jsonBody(await getText(`${SITE}${path}?${query}`));
    if (!data?.isSuccess || !Array.isArray(data.recommendList)) throw new Error("红果分类数据不可用");
    return data;
  });
}
async function home() {
  const routes = [...new Set(CATEGORIES.map((item) => item.route).filter(Boolean))];
  const pages = await Promise.all(routes.map((route) => categoryData(route)));
  const filters = {};
  for (const item of CATEGORIES.filter((item2) => item2.route)) {
    const selectors = pages[routes.indexOf(item.route)].selectorList || [];
    const values = selectors.flatMap((row) => row.items || []).filter((row) => /^[a-z0-9-]+$/.test(row.selector_item_id) && row.show_name).map((row) => ({ n: row.show_name, v: row.selector_item_id }));
    filters[item.type_id] = values.length ? [{ key: "genre", name: "分类", init: "", value: [{ n: "全部", v: "" }, ...values] }] : [];
  }
  return { class: CATEGORIES.map(({ type_id, type_name }) => ({ type_id, type_name })), filters };
}
function pageResult(data, page, rows) {
  const list = rows.map(vodItem).filter((item) => item.vod_id && item.vod_name);
  const pagination = data.pagination || {};
  return {
    page: Number(pagination.pageNum || page),
    pagecount: Number(pagination.totalPages || (list.length ? page + 1 : page)),
    limit: Number(pagination.pageSize || PAGE_SIZE),
    total: Number(pagination.total ?? pagination.totalCount ?? list.length),
    list
  };
}
async function category(inReq) {
  const body = inReq.body || {};
  const config = CATEGORIES.find((item) => item.type_id === str(body.id)) || CATEGORIES[0];
  const page = pageNumber(body.page);
  if (config.rank) {
    const query = new URLSearchParams({ ...page > 1 ? { page: String(page) } : {}, __loader: `rank_${config.rank}/page`, __ssrDirect: "true" });
    const data2 = await cached(pageCache, config.rank + query, async () => {
      const text = await getText(`${SITE}/rank/${config.rank}?${query}`);
      return jsonBody(text) || parseJoinedJson(text);
    });
    const content = data2.content || data2;
    if (!Array.isArray(content.rankList)) throw new Error("红果榜单数据不可用");
    return pageResult(content, page, content.rankList);
  }
  const filters = body.filters || body.extend || {};
  const data = await categoryData(config.route, page, str(filters.genre));
  return pageResult(data, page, data.recommendList);
}
async function detail(inReq) {
  const raw = inReq.body?.id;
  const id = str(Array.isArray(raw) ? raw[0] : raw);
  if (!/^\d+$/.test(id)) return { list: [] };
  return cached(pageCache, `detail:${id}`, () => requestPlayerData(DETAIL_API, { series_id: id }, {}, inReq.server, "详情获取", (data) => {
    const series = data?.data?.video_data;
    if (!Array.isArray(series?.video_list)) throw new Error("剧集详情结构无效");
    const vids = [...new Set(series.video_list.filter((item) => /^\d+$/.test(str(item?.vid))).sort((a, b) => Number(a.vid_index || 0) - Number(b.vid_index || 0)).map((item) => str(item.vid)))];
    if (!vids.length) throw new Error("详情没有有效剧集");
    const vod = vodItem({ ...series, series_id: id, tags: jsonBody(series.category_schema) });
    vod.vod_actor = (Array.isArray(series.celebrities) ? series.celebrities : []).map((item) => str(item?.nickname)).filter(Boolean).join("/");
    vod.vod_play_from = "红果";
    vod.vod_play_url = vids.map((vid, index) => `第${index + 1}集$${vid}`).join("#");
    return { list: [vod] };
  }));
}
async function search(inReq) {
  const keyword = str(inReq.body?.wd);
  const page = pageNumber(inReq.body?.page);
  if (!keyword) return { page, pagecount: 1, list: [] };
  const keyPrefix = `search:${JSON.stringify(keyword)}:`;
  let start = 1, cachedEntry;
  for (const [key, entry] of pageCache) {
    if (!key.startsWith(keyPrefix) || Date.now() - entry.time >= CACHE_TTL) continue;
    const cachedPage = Number(key.slice(keyPrefix.length));
    if (cachedPage >= start && cachedPage <= page) {
      start = cachedPage;
      cachedEntry = entry;
    }
  }
  let cursor = { offset: 0 };
  for (let current = start; current <= page; current += 1) {
    const previous = cursor;
    const data = await (current === start && cachedEntry ? cachedEntry.value : cached(pageCache, `${keyPrefix}${current}`, async () => {
      const result = await searchPage(keyword, previous, inReq.server);
      for (const key of pageCache.keys()) {
        if (key.startsWith(keyPrefix) && Number(key.slice(keyPrefix.length)) > current) pageCache.delete(key);
      }
      return result;
    }));
    if (current === page) return { page, pagecount: data.hasMore ? page + 1 : page, list: data.list };
    if (!data.hasMore) return { page, pagecount: current, list: [] };
    cursor = data.cursor;
  }
}
async function searchPage(keyword, cursor, server) {
  const payload = jsonBody(await requestSearch(keyword, cursor, server));
  if (payload?.code !== void 0 && Number.isFinite(Number(payload.code)) && Number(payload.code) !== 0) {
    throw new Error(`红果搜索失败：业务码 ${Number(payload.code)}`);
  }
  const tab = Array.isArray(payload?.search_tabs) ? payload.search_tabs.find((item) => Number(item?.tab_type) === 11) : null;
  const hasMore = tab?.has_more === true || Number(tab?.has_more) === 1;
  if (!tab || !Array.isArray(tab.data) && !(tab.data === null && !hasMore)) throw new Error("红果搜索数据不可用");
  const cells = (tab.data || []).flatMap((cell) => {
    const nested = jsonBody(cell?.lynx_data)?.cell_data;
    return [cell, ...Array.isArray(nested) ? nested : []];
  });
  const list = [], seen = new Set();
  for (const cell of cells) for (const video of Array.isArray(cell?.video_data) ? cell.video_data : []) {
    if (!/^[1-9]\d*$/.test(str(video?.series_id))) continue;
    const vod = vodItem({
      ...video,
      title: video.title || cell.search_high_light?.title?.text || cell.cell_name,
      description: video.video_desc || video.sub_title || video.rec_text
    });
    if (!vod.vod_name || seen.has(vod.vod_id)) continue;
    seen.add(vod.vod_id);
    list.push(vod);
  }
  const next = Number(tab.next_offset);
  return { list, hasMore, cursor: {
    offset: Number.isSafeInteger(next) && next > cursor.offset ? next : cursor.offset + 100,
    search_id: str(tab.search_id),
    passback: str(tab.passback)
  } };
}
function qualityNumber(value) {
  const text = str(value);
  const width = { "1920": 1080, "1280": 720, "1024": 576, "960": 540, "854": 480, "640": 360 };
  return width[text] || Number(text.match(/(2160|1440|1080|720|576|540|480|360)/)?.[1] || 0);
}
function qualityLabel(value) {
  return qualityNumber(value) ? `${qualityNumber(value)}P` : str(value) || "自动";
}
async function fetchVideoInfo(vid, server) {
  return cached(videoInfoCache, vid, async () => {
    const model = modelForVideo(await requestVideoModel(vid, server), vid);
    const fallback = parseFallback(model.fallback_api);
    if (!/^https?:\/\//.test(fallback)) throw new Error("红果播放接口为空");
    const outer = jsonBody(await getText(fallback));
    const info = outer?.video_info?.data || {};
    const rows = qualityRows(info.video_list);
    if (!rows.length) throw new Error("红果没有可用清晰度");
    return { info, rows };
  }, 16);
}
async function resolveStream(vid, quality, server) {
  return cached(streamCache, `${vid}|${quality}`, async () => {
    const { info, rows } = await fetchVideoInfo(vid, server);
    const selected = rows.find((row) => row.key === quality) || rows[0];
    let url = cleanUrl(selected.item.main_url);
    const seed = Buffer.from(str(info.key_seed), "base64");
    if (seed.length) url = decryptSpadeUrl(url, seed);
    else if (!/^https?:\/\//.test(url)) url = Buffer.from(url, "base64").toString("utf8");
    if (!/^https?:\/\//.test(url)) throw new Error("红果播放地址无效");
    const key = selected.item.spade_a ? deriveContentKey(selected.item.spade_a) : null;
    if (key && key.length !== 16) throw new Error("红果媒体密钥无效");
    return { url, key };
  }, 16);
}
async function play(inReq) {
  const vid = str(inReq.body?.id);
  if (!/^\d+$/.test(vid)) throw new Error("红果剧集 ID 无效");
  const { rows } = await fetchVideoInfo(vid, inReq.server);
  const host = str(inReq.headers?.["x-forwarded-host"] || inReq.headers?.host).split(",")[0].trim();
  const protocol = str(inReq.headers?.["x-forwarded-proto"] || inReq.protocol).split(",")[0].trim() === "https" ? "https" : "http";
  const origin = host ? `${protocol}://${host}` : inReq.server.address().url;
  const base = `${origin}${inReq.server.prefix}`;
  const url = rows.flatMap((row) => [
    qualityLabel(row.quality),
    `${base}/proxy/${vid}/${encodeURIComponent(row.key)}/video.mp4`
  ]);
  return { parse: 0, url, extra: { nodanmu: true } };
}
async function remoteRange(stream, start, end) {
  const response = await localHttp(stream.url, {
    responseType: "arraybuffer",
    headers: { Referer: "https://novel.snssdk.com/", Range: `bytes=${start}-${end}` }
  });
  const match = headerValue(response.headers, "content-range").match(/^bytes (\d+)-(\d+)\/(\d+)$/);
  if (response.status !== 206 || !match) throw new Error(`红果 CDN 不支持 Range：HTTP ${response.status}`);
  const [, actualStart, actualEnd, size] = match.map(Number);
  const total = size;
  const data = Buffer.from(response.data);
  if (!Number.isSafeInteger(total) || total <= 0 || actualStart !== start || actualEnd !== Math.min(end, total - 1) || data.length !== actualEnd - start + 1) {
    throw new Error("红果 CDN Range 数据不完整");
  }
  return { data, total };
}
function prepareCencHeader(data, key) {
  const moov = findBox(data, "moov");
  if (!moov) throw new Error("红果 MP4 缺少 moov");
  const moovBody = data.subarray(moov.bodyStart, moov.offset + moov.size);
  const tracks = [];
  for (let cursor = 0; cursor < moovBody.length; ) {
    const track = findBox(moovBody, "trak", cursor);
    if (!track) break;
    const bytes = moovBody.subarray(track.offset, track.offset + track.size);
    const parsed = parseTrack(bytes, readBox(bytes, 0));
    if (parsed) tracks.push(parsed);
    else if (key && (findBox(bytes, "encv") || findBox(bytes, "enca"))) throw new Error("红果 MP4 缺少加密样本索引");
    cursor = track.offset + track.size;
  }
  const samples = key ? buildSamples(data, tracks) : [];
  if (key && !samples.length) throw new Error("红果 MP4 缺少加密样本索引");
  const header = Buffer.from(data.subarray(0, moov.offset + moov.size));
  for (const type of ["encv", "enca"]) {
    for (let cursor = 0; cursor < header.length; ) {
      const entry = findBox(header, type, cursor);
      if (!entry) break;
      const original = boxBody(header.subarray(entry.offset, entry.offset + entry.size), "frma");
      if (!original || original.length !== 4) throw new Error("红果 MP4 缺少原始编码格式");
      original.copy(header, entry.offset + 4);
      cursor = entry.offset + entry.size;
    }
  }
  replaceSinf(header);
  return { header, samples };
}
async function prepareHeader(stream) {
  if (!stream.preparing) {
    stream.preparing = (async () => {
      const first = await remoteRange(stream, 0, 256 * 1024 - 1);
      let head = first.data;
      if (head.length < 16 || head.toString("ascii", 4, 8) !== "ftyp") throw new Error("红果媒体不是 MP4");
      const ftypSize = head.readUInt32BE(0);
      if (ftypSize < 8 || ftypSize + 8 > head.length || head.toString("ascii", ftypSize + 4, ftypSize + 8) !== "moov") {
        throw new Error("红果 MP4 头部格式不支持");
      }
      const moovEnd = ftypSize + head.readUInt32BE(ftypSize);
      if (moovEnd <= ftypSize + 8 || moovEnd > first.total || moovEnd > 8 * SEG_SIZE) throw new Error("红果 MP4 索引过大或不完整");
      if (moovEnd > head.length) head = Buffer.concat([head, (await remoteRange(stream, head.length, moovEnd - 1)).data]);
      head = head.subarray(0, moovEnd);
      const prepared = stream.key ? prepareCencHeader(head, stream.key) : { header: head, samples: [] };
      return { total: first.total, ...prepared };
    })().catch((error) => {
      delete stream.preparing;
      throw error;
    });
  }
  return stream.preparing;
}
function parseRangeHeader(value, total) {
  if (!value) return null;
  const match = str(value).match(/^bytes=(\d*)-(\d*)$/i);
  if (!match || !match[1] && !match[2]) return "invalid";
  const start = match[1] ? Number(match[1]) : Math.max(0, total - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= total || start > end) return "invalid";
  return [start, end];
}
async function fetchSegment(vid, quality, stream, prepared, index) {
  return cached(segmentCache, `${vid}|${quality}|${index}`, async () => {
    const start = index * SEG_SIZE;
    const end = Math.min(start + SEG_SIZE, prepared.total);
    const chunks = [];
    let cursor = start;
    if (cursor < prepared.header.length) {
      cursor = Math.min(end, prepared.header.length);
      chunks.push(prepared.header.subarray(start, cursor));
    }
    if (cursor < end) {
      const response = await remoteRange(stream, cursor, end - 1);
      chunks.push(decryptPartial(response.data, cursor, stream.key, prepared));
    }
    return Buffer.concat(chunks);
  });
}
async function proxy(inReq, reply) {
  const { vid, quality } = inReq.params;
  if (!/^\d+$/.test(vid) || !/^video_\d+$/.test(quality)) return reply.code(400).send("无效的红果播放参数");
  const stream = await resolveStream(vid, quality, inReq.server);
  const prepared = await prepareHeader(stream);
  const range = parseRangeHeader(inReq.headers.range, prepared.total);
  if (range === "invalid") return reply.code(416).header("Content-Range", `bytes */${prepared.total}`).send();
  const [start, end] = range || [0, prepared.total - 1];
  reply.code(range ? 206 : 200).type("video/mp4").header("Accept-Ranges", "bytes").header("Cache-Control", "no-store").header("Content-Length", String(end - start + 1));
  if (range) reply.header("Content-Range", `bytes ${start}-${end}/${prepared.total}`);
  if (inReq.method === "HEAD") return reply.send();
  const firstIndex = Math.floor(start / SEG_SIZE);
  const first = await fetchSegment(vid, quality, stream, prepared, firstIndex);
  async function* chunks() {
    for (let index = firstIndex; index * SEG_SIZE <= end; index += 1) {
      const data = index === firstIndex ? first : await fetchSegment(vid, quality, stream, prepared, index);
      yield data.subarray(Math.max(0, start - index * SEG_SIZE), Math.min(data.length, end - index * SEG_SIZE + 1));
    }
  }
  return reply.send(Readable.from(chunks()));
}
function headerValue(headers, name) {
  const wanted = String(name).toLowerCase();
  const source = headers && typeof headers === "object" ? headers : {};
  for (const key of Object.keys(source)) if (String(key).toLowerCase() === wanted) {
    const value = source[key];
    return Array.isArray(value) ? String(value[0] || "") : String(value == null ? "" : value);
  }
  return "";
}
function parseJoinedJson(text) {
  const data = {};
  const raw = str(text);
  let start = -1, depth = 0, quoted = false, escaped = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') quoted = false;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === "{" || ch === "[") {
      if (depth === 0) start = i;
      depth += 1;
    } else if (ch === "}" || ch === "]") {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        const part = jsonBody(raw.slice(start, i + 1));
        if (part && typeof part === "object") Object.assign(data, part);
        start = -1;
      }
    }
  }
  return data;
}
async function requestVideoModel(vid, server) {
  return requestPlayerData(VIDEO_API, {}, {
    video_id: str(vid),
    content_type: 1004,
    biz_param: {
      detail_page_version: 0,
      device_level: 4,
      disable_digg_stat: false,
      disable_video_relate_book: false,
      from_video_id: "",
      need_all_video_definition: true,
      need_mp4_align: false,
      use_os_player: false,
      use_server_dns: true,
      use_server_dns_scene: "cold_start_stage",
      source: 4,
      video_platform: 3
    }
  }, server, "播放解析", (data) => {
    modelForVideo(data, vid);
    return data;
  });
}
function modelForVideo(data, vid) {
  const map = data?.data || {};
  const entry = Object.hasOwn(map, "video_model") ? map : map[str(vid)];
  if (!entry) throw new Error("video_model 没有对应视频");
  const model = typeof entry.video_model === "string" ? jsonBody(entry.video_model) : entry.video_model;
  if (!model || typeof model !== "object" || Array.isArray(model)) throw new Error("video_model 内容为空或无效");
  return model;
}
function parseFallback(value) {
  if (typeof value === "string") {
    const parsed = jsonBody(value);
    return parsed?.fallback_api || value;
  }
  if (Array.isArray(value)) return str(value[0]);
  return str(value?.fallback_api);
}
function qualityRows(videoList) {
  const rows = [];
  if (!videoList || typeof videoList !== "object") return rows;
  for (const [key, value] of Object.entries(videoList)) {
    const item = value && typeof value === "object" ? value : {};
    const quality = str(item.quality_desc || item.height || item.vheight || item.quality || key);
    if (item.main_url && /^video_\d+$/.test(key)) rows.push({ key, quality, item });
  }
  return rows.sort((a, b) => qualityNumber(b.quality || b.key) - qualityNumber(a.quality || a.key));
}
function deriveContentKey(value) {
  const raw = Buffer.from(str(value).replace(/-/g, "+").replace(/_/g, "/"), "base64");
  if (raw.length < 3) throw new Error("spade_a too short");
  let v8 = raw.length - (raw[0] ^ raw[1] ^ raw[2]) + 47;
  v8 = Math.min(v8, raw.length - 1);
  if (v8 < 33) throw new Error("spade_a key length invalid");
  const work = Buffer.from(raw.subarray(1, 1 + v8));
  let a = 85;
  let b = 246;
  for (let i = 0; i < v8; i += 1) {
    const old = work[i];
    const previous = i & 1 ? a : b;
    if (i & 1) a = old;
    else b = old;
    const pop = i.toString(2).split("1").length - 1;
    work[i] = -21 - pop + (previous ^ old) & 255;
  }
  return Buffer.from(work.subarray(1, 33).toString("ascii"), "hex");
}
function readBox(data, offset) {
  if (offset < 0 || offset + 8 > data.length) return null;
  let size = data.readUInt32BE(offset);
  const type = data.toString("ascii", offset + 4, offset + 8);
  let header = 8;
  if (size === 1) {
    if (offset + 16 > data.length) return null;
    const large = data.readBigUInt64BE(offset + 8);
    if (large > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    size = Number(large);
    header = 16;
  } else if (size === 0) size = data.length - offset;
  if (size < header || offset + size > data.length) return null;
  return { offset, size, type, header, bodyStart: offset + header };
}
function findBox(data, type, start = 0) {
  for (let offset = Math.max(0, start); offset + 8 <= data.length; offset += 1) {
    const box = readBox(data, offset);
    if (box?.type === type) return box;
  }
  return null;
}
function boxBody(data, type, start = 0) {
  const box = findBox(data, type, start);
  return box ? data.subarray(box.bodyStart, box.offset + box.size) : null;
}
function readU64(data, offset) {
  const value = data.readBigUInt64BE(offset);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("MP4 offset too large");
  return Number(value);
}
function parseTrack(moov, track) {
  const stbl = findBox(moov, "stbl", track.bodyStart);
  if (!stbl) return null;
  const stsz = boxBody(moov, "stsz", stbl.bodyStart);
  const stsc = boxBody(moov, "stsc", stbl.bodyStart);
  const chunkBox = findBox(moov, "stco", stbl.bodyStart) || findBox(moov, "co64", stbl.bodyStart);
  const saiz = boxBody(moov, "saiz", stbl.bodyStart);
  const saio = boxBody(moov, "saio", stbl.bodyStart);
  if (!stsz || !stsc || !chunkBox || !saiz || !saio || stsz.length < 12 || stsc.length < 8 || saiz.length < 9 || saio.length < 8) return null;
  const defaultSampleSize = stsz.readUInt32BE(4);
  const sampleCount = stsz.readUInt32BE(8);
  const sizes = [];
  if (sampleCount > 1e6) throw new Error("红果 MP4 样本索引过大");
  if (defaultSampleSize) for (let i = 0; i < sampleCount; i += 1) sizes.push(defaultSampleSize);
  else for (let i = 0; i < sampleCount && 12 + (i + 1) * 4 <= stsz.length; i += 1) sizes.push(stsz.readUInt32BE(12 + i * 4));
  if (sizes.length !== sampleCount) return null;
  const chunkCount = chunkBox.bodyStart + 8 <= chunkBox.offset + chunkBox.size ? moov.readUInt32BE(chunkBox.bodyStart + 4) : 0;
  const offsets = [];
  for (let i = 0; i < chunkCount; i += 1) {
    const at = chunkBox.bodyStart + 8 + i * (chunkBox.type === "co64" ? 8 : 4);
    if (at + (chunkBox.type === "co64" ? 8 : 4) > chunkBox.offset + chunkBox.size) return null;
    offsets.push(chunkBox.type === "co64" ? readU64(moov, at) : moov.readUInt32BE(at));
  }
  const entryCount = stsc.readUInt32BE(4);
  const entries = [];
  for (let i = 0; i < entryCount; i += 1) {
    const at = 8 + i * 12;
    if (at + 8 > stsc.length) return null;
    entries.push({ firstChunk: stsc.readUInt32BE(at), samplesPerChunk: stsc.readUInt32BE(at + 4) });
  }
  const samplesPerChunk = offsets.map((_value, index) => {
    let selected = 0;
    for (const entry of entries) if (entry.firstChunk <= index + 1) selected = entry.samplesPerChunk;
    return selected;
  });
  const auxDefault = saiz[4];
  const auxCount = saiz.readUInt32BE(5);
  const auxSizes = [];
  if (auxCount !== sampleCount || saiz.readUInt32BE(0) & 16777215 || saio.readUInt32BE(0) & 16777215) throw new Error("红果 MP4 辅助索引格式不支持");
  if (auxDefault) for (let i = 0; i < auxCount; i += 1) auxSizes.push(auxDefault);
  else for (let i = 0; i < auxCount && 9 + i < saiz.length; i += 1) auxSizes.push(saiz[9 + i]);
  if (auxSizes.length !== auxCount || auxSizes.some((size) => size !== 8)) throw new Error("红果 MP4 加密样本格式不支持");
  const saioVersion = saio.readUInt32BE(0) >>> 24;
  const offsetSize = saioVersion === 1 ? 8 : 4;
  const saioCount = saio.readUInt32BE(4);
  if (!saioCount || 8 + offsetSize > saio.length) return null;
  const auxOffset = offsetSize === 8 ? readU64(saio, 8) : saio.readUInt32BE(8);
  return { sizes, offsets, samplesPerChunk, auxOffset, auxSizes, sampleCount };
}
function buildSamples(data, tracks) {
  const samples = [];
  for (const track of tracks) {
    let sampleIndex = 0;
    let auxPos = 0;
    const auxTotal = track.auxSizes.reduce((sum, size) => sum + Math.max(size, 8), 0);
    if (track.auxOffset < 0 || track.auxOffset + auxTotal > data.length) throw new Error("MP4 auxiliary data out of range");
    const aux = data.subarray(track.auxOffset, track.auxOffset + auxTotal);
    for (let chunk = 0; chunk < track.offsets.length && sampleIndex < track.sampleCount; chunk += 1) {
      let offset = track.offsets[chunk];
      const count = track.samplesPerChunk[chunk] || 0;
      for (let index = 0; index < count && sampleIndex < track.sampleCount; index += 1) {
        const size = track.sizes[sampleIndex];
        const auxSize = Math.max(track.auxSizes[sampleIndex] || 8, 8);
        if (offset + size > Number.MAX_SAFE_INTEGER || auxPos + auxSize > aux.length) throw new Error("MP4 sample index out of range");
        const iv = Buffer.alloc(16);
        aux.copy(iv, 0, auxPos, auxPos + Math.min(8, auxSize));
        samples.push({ start: offset, end: offset + size, iv });
        offset += size;
        sampleIndex += 1;
        auxPos += auxSize;
      }
    }
    if (sampleIndex !== track.sampleCount) throw new Error("红果 MP4 样本索引不完整");
  }
  return samples.sort((a, b) => a.start - b.start);
}
function replaceSinf(data) {
  let offset = 0;
  while ((offset = data.indexOf(Buffer.from("sinf"), offset)) >= 0) {
    if (offset < 4) {
      offset += 4;
      continue;
    }
    const size = data.readUInt32BE(offset - 4);
    const end = offset - 4 + size;
    if (size >= 8 && size < 5e4 && end <= data.length) {
      data.write("free", offset, "ascii");
      data.fill(0, offset + 4, end);
      offset = end;
    } else offset += 4;
  }
}
function addCounter(iv, blocks) {
  const value = iv.readBigUInt64BE(0) << 64n | iv.readBigUInt64BE(8);
  const next = value + BigInt(blocks) & (1n << 128n) - 1n;
  const result = Buffer.alloc(16);
  result.writeBigUInt64BE(next >> 64n, 0);
  result.writeBigUInt64BE(next & (1n << 64n) - 1n, 8);
  return result;
}
function decryptPartial(data, start, key, prepared) {
  const output = Buffer.from(data);
  const end = start + output.length;
  if (start < prepared.header.length) prepared.header.copy(output, 0, start, Math.min(end, prepared.header.length));
  if (!key) return output;
  let index = 0;
  while (index < prepared.samples.length && prepared.samples[index].end <= start) index += 1;
  for (; index < prepared.samples.length; index += 1) {
    const sample = prepared.samples[index];
    if (sample.start >= end) break;
    const overlapStart = Math.max(start, sample.start);
    const overlapEnd = Math.min(end, sample.end);
    if (overlapStart >= overlapEnd) continue;
    const relative = overlapStart - sample.start;
    const block = Math.floor(relative / 16);
    const skip = relative % 16;
    const decipher = crypto.createDecipheriv("aes-128-ctr", key, addCounter(sample.iv, block));
    if (skip) decipher.update(Buffer.alloc(skip));
    const decrypted = Buffer.concat([decipher.update(output.subarray(overlapStart - start, overlapEnd - start)), decipher.final()]);
    decrypted.copy(output, overlapStart - start);
  }
  return output;
}
var hongguo_default = {
  meta: { key: "hongguo", name: "红果", type: 3 },
  api: async (fastify) => {
    fastify.post("/init", async () => ({}));
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/search", search);
    fastify.post("/play", play);
    fastify.head("/proxy/:vid/:quality/video.mp4", proxy);
    fastify.get("/proxy/:vid/:quality/video.mp4", proxy);
  }
};
export {
  decryptPartial,
  hongguo_default as default,
  parseRangeHeader,
  prepareCencHeader
};
