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
var url = "https://hanxiaoquan.hanju.workers.dev";
var ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36";
var classes = [
  { type_id: "0", type_name: "韩剧" },
  { type_id: "1", type_name: "韩影" },
  { type_id: "2", type_name: "日韩综" },
  { type_id: "3", type_name: "日韩漫" },
  { type_id: "100", type_name: "热门" }
];
function trimTrailingSlash(value) {
  return String(value || "").replace(/\/+$/, "");
}
function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}
function safeUrl(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (text.startsWith("//")) return "https:" + text;
  if (/^https?:\/\//i.test(text)) return text;
  return trimTrailingSlash(url) + (text.startsWith("/") ? text : "/" + text);
}
function headers() {
  const baseUrl = trimTrailingSlash(url);
  return {
    "User-Agent": ua,
    Accept: "application/json, text/plain, */*",
    "Content-Type": "application/json",
    Origin: baseUrl,
    Referer: baseUrl + "/"
  };
}
async function requestApi(path, data, timeout = 3e4) {
  const resp = await req_default(trimTrailingSlash(url) + path, {
    method: "post",
    headers: headers(),
    data: data || {},
    timeout,
    responseType: "json"
  });
  return typeof resp.data === "string" ? JSON.parse(resp.data) : resp.data || {};
}
function buildListItem(item) {
  return {
    vod_id: String(item?.vod_id || ""),
    vod_name: normalizeText(item?.vod_name),
    vod_pic: safeUrl(item?.vod_pic),
    vod_remarks: normalizeText(item?.vod_remarks || item?.vod_class),
    vod_year: normalizeText(item?.vod_year),
    vod_director: normalizeText(item?.vod_director),
    vod_actor: normalizeText(item?.vod_actor),
    vod_content: normalizeText(item?.vod_content)
  };
}
function normalizeSearchKey(value) {
  return String(value || "").toLowerCase().replace(/\s+/g, "").replace(/[·•・\-—_:：,，.。'"“”‘’!?！？()（）\[\]【】]/g, "");
}
function searchTitle(value) {
  return normalizeText(value).replace(/^(.+?)\s*(?:\((?:19|20)\d{2}\)|（(?:19|20)\d{2}）)$/, "$1").trim();
}
function scoreSearchItem(item, keyword) {
  const query = normalizeSearchKey(searchTitle(keyword));
  const name = normalizeSearchKey(item?.vod_name);
  const remarks = normalizeSearchKey(item?.vod_remarks);
  const actor = normalizeSearchKey(item?.vod_actor);
  const director = normalizeSearchKey(item?.vod_director);
  const content = normalizeSearchKey(item?.vod_content);
  if (!query) return 0;
  if (name === query) return 1e4;
  if (name.startsWith(query)) return 8e3 - name.length;
  if (name.includes(query)) return 6e3 - name.indexOf(query);
  if (remarks.includes(query)) return 2500 - remarks.indexOf(query);
  if (actor.includes(query)) return 1800 - actor.indexOf(query);
  if (director.includes(query)) return 1500 - director.indexOf(query);
  if (content.includes(query)) return 500 - content.indexOf(query);
  return 0;
}
function collectSearchItems(raw, keyword, existedIds) {
  const list = [];
  const items = Array.isArray(raw) ? raw : [];
  for (const item of items) {
    const video = buildListItem(item);
    if (!video.vod_id || !video.vod_name || existedIds[video.vod_id]) continue;
    const score = scoreSearchItem(video, keyword);
    if (score <= 0) continue;
    existedIds[video.vod_id] = true;
    video._searchScore = score;
    list.push(video);
  }
  return list;
}
function buildDetail(vod) {
  const video = buildListItem(vod);
  video.type_name = normalizeText(vod?.vod_class);
  video.vod_area = normalizeText(vod?.vod_area) || "韩国";
  const episodes = Array.isArray(vod?.vod_play_url) ? vod.vod_play_url : [];
  const playUrls = episodes.map((episode, index) => {
    const name = normalizeText(episode?.t || episode?.name) || "第" + (index + 1) + "集";
    const playUrl = String(episode?.u || episode?.url || "").trim();
    return playUrl ? name + "$" + playUrl : "";
  }).filter(Boolean).join("#");
  video.vod_play_from = playUrls ? "默认线路" : "";
  video.vod_play_url = playUrls;
  return video;
}
function toPageCount(data, page, list) {
  const pageCount = Number(data?.pagecount || data?.pageCount || data?.totalPage || 0);
  if (Number.isFinite(pageCount) && pageCount > 0) return pageCount;
  return list.length > 0 ? page + 1 : page;
}
async function init(_inReq, _outResp) {
  return {};
}
async function home(_inReq, _outResp) {
  return { class: classes };
}
async function category(inReq, _outResp) {
  const categoryId = String(inReq.body?.id || "0");
  let page = Number.parseInt(inReq.body?.page || 1, 10);
  if (!page || page < 1) page = 1;
  const data = await requestApi("/api/list", { c_id: categoryId, page: String(page) });
  const list = (Array.isArray(data?.data) ? data.data : []).map(buildListItem).filter((item) => item.vod_id && item.vod_name);
  return {
    page,
    pagecount: toPageCount(data, page, list),
    total: data?.total || list.length,
    list
  };
}
async function detail(inReq, _outResp) {
  const ids = !Array.isArray(inReq.body?.id) ? [inReq.body?.id] : inReq.body.id;
  const videos = [];
  for (const id of ids) {
    const vodId = String(id || "").trim();
    if (!vodId) continue;
    const data = await requestApi("/api/detail", { b_id: vodId });
    if (data?.data) videos.push(buildDetail(data.data));
  }
  return { list: videos };
}
async function play(inReq, _outResp) {
  const playUrl = String(inReq.body?.id || "").trim();
  if (!playUrl) return { parse: 1, url: "" };
  return {
    parse: 0,
    url: playUrl,
    header: headers()
  };
}
async function search(inReq, _outResp) {
  const keyword = normalizeText(inReq.body?.wd);
  let page = Number.parseInt(inReq.body?.page || 1, 10);
  if (!page || page < 1) page = 1;
  if (!keyword) return { page, pagecount: page, list: [] };
  const apiKeyword = searchTitle(keyword);
  const existedIds = {};
  const list = [];
  const maxScanPage = page === 1 ? 5 : page;
  for (let currentPage = page; currentPage <= maxScanPage; currentPage++) {
    const data = await requestApi("/api/search", { keyword: apiKeyword, page: String(currentPage) }, 6e4);
    const pageList = collectSearchItems(data?.data, keyword, existedIds);
    list.push(...pageList);
    if (!Array.isArray(data?.data) || data.data.length < 20) break;
    if (page > 1) break;
  }
  list.sort((left, right) => {
    const diff = Number(right._searchScore || 0) - Number(left._searchScore || 0);
    if (diff !== 0) return diff;
    return left.vod_name.localeCompare(right.vod_name, "zh-CN");
  });
  list.forEach((item) => {
    delete item._searchScore;
  });
  return {
    page,
    pagecount: list.length > 0 ? page + 1 : page,
    list
  };
}
var hanxiaoquan_default = {
  meta: {
    key: "hanxiaoquan",
    name: "韩小圈",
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
  hanxiaoquan_default as default
};
