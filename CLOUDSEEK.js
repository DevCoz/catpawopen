import { randomBytes } from "node:crypto";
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
import { detail as panDetail, init as panInit, play as panPlay, proxy } from "@catpaw/pan";
var DEFAULT_URL = "https://vidsite.cloudseekr.com";
function normalizeUrl(value) {
  let text2 = String(value || "").trim();
  if (!text2) return DEFAULT_URL;
  if (!/^https?:\/\//i.test(text2)) text2 = `https://${text2}`;
  try {
    const url = new URL(text2);
    return ["http:", "https:"].includes(url.protocol) && url.hostname ? url.origin : DEFAULT_URL;
  } catch {
    return DEFAULT_URL;
  }
}
var getUrlCache = async (server) => {
  const obj = await server.db.getObjectDefault("/cloudseekr", {});
  return normalizeUrl(obj?.url || DEFAULT_URL);
};
var PAGE_SIZE = 12;
var SEARCH_PAGE_SIZE = 10;
var FINGERPRINT = randomBytes(16).toString("hex");
var visitorHost = "";
var visitorPromise = null;
var visitorPromiseHost = "";
function text(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}
function asArray(value) {
  return Array.isArray(value) ? value : [];
}
function pageNumber(value) {
  return Math.max(Number.parseInt(value, 10) || 1, 1);
}
function categoryId(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}
async function postApi(path, data = {}, host) {
  const response = await req_default.post(`${host}${path}`, data, {
    headers: {
      Accept: "application/json, text/plain, */*",
      "Content-Type": "application/json",
      Referer: `${host}/vid/pc/`
    }
  });
  const body = response.data || {};
  if (body.code !== "000000") {
    throw new Error(text(body.message) || `CloudSeekr 接口返回 ${body.code || "未知错误"}`);
  }
  return body.data;
}
async function ensureVisitor(host) {
  if (visitorHost === host) return;
  if (!visitorPromise || visitorPromiseHost !== host) {
    visitorPromiseHost = host;
    const promise = postApi("/vidsite/vs/addAccessRecord", {
      fprint: FINGERPRINT,
      deviceType: 2
    }, host).then(() => {
      if (visitorPromise === promise) visitorHost = host;
    }).finally(() => {
      if (visitorPromise === promise) {
        visitorPromise = null;
        visitorPromiseHost = "";
      }
    });
    visitorPromise = promise;
  }
  await visitorPromise;
}
function filterValues(items) {
  return [
    { n: "全部", v: "0" },
    ...asArray(items).map((item) => ({ n: text(item.name), v: String(item.id ?? "") })).filter((item) => item.n && item.v)
  ];
}
function buildFilters(categoryData) {
  const groups = [
    { key: "time", items: categoryData?.timeCate },
    { key: "type", items: categoryData?.typeCate },
    { key: "region", items: categoryData?.regionCate }
  ];
  return groups.filter((group) => asArray(group.items).length > 0).map((group) => ({
    key: group.key,
    name: "",
    init: "0",
    value: filterValues(group.items)
  }));
}
function vodItem(item = {}) {
  return {
    vod_id: String(item.id ?? ""),
    vod_name: text(item.title),
    vod_pic: text(item.appCoverUrl || item.pcCoverUrl),
    vod_remarks: item.score == null ? "" : `${item.score}分`
  };
}
function pageResult(data, page, limit) {
  const list = asArray(data?.list).map(vodItem).filter((item) => item.vod_id && item.vod_name);
  return {
    page,
    pagecount: Math.max(Number(data?.pages) || 1, 1),
    limit: Number(data?.pageSize) || limit,
    total: Number(data?.total) || list.length,
    list
  };
}
async function init(inReq, outResp) {
  await panInit(inReq, outResp);
  try {
    await ensureVisitor(await getUrlCache(inReq.server));
  } catch (error) {
    console.warn("[cloudseekr][init]", error.message || error);
  }
  return {};
}
async function home(inReq, _outResp) {
  try {
    const host = await getUrlCache(inReq.server);
    await ensureVisitor(host);
    const columns = asArray(await postApi("/vidsite/vs/qryColumn", { fprint: FINGERPRINT }, host));
    const classes = columns.map((item) => ({ type_id: String(item.id ?? ""), type_name: text(item.name) })).filter((item) => item.type_id && item.type_name);
    const settled = await Promise.allSettled(
      classes.map((item) => postApi("/vidsite/vs/qryColumnCategory", { columnId: Number(item.type_id) }, host))
    );
    const filters = {};
    settled.forEach((result, index) => {
      if (result.status !== "fulfilled") return;
      const groups = buildFilters(result.value);
      if (groups.length) filters[classes[index].type_id] = groups;
    });
    return { class: classes, filters };
  } catch (error) {
    console.error("[cloudseekr][home]", error.message || error);
    return { class: [], filters: {} };
  }
}
async function category(inReq, _outResp) {
  const page = pageNumber(inReq.body?.page);
  try {
    const host = await getUrlCache(inReq.server);
    const filters = inReq.body?.filters || inReq.body?.extend || {};
    const data = await postApi("/vidsite/vs/qryPageColumnVideo", {
      columnId: categoryId(inReq.body?.id),
      cateIdList: [categoryId(filters.time), categoryId(filters.type), categoryId(filters.region)],
      pageIndex: page,
      pageSize: PAGE_SIZE
    }, host);
    return pageResult(data, page, PAGE_SIZE);
  } catch (error) {
    console.error("[cloudseekr][category]", error.message || error);
    return { page, pagecount: 1, limit: PAGE_SIZE, total: 0, list: [] };
  }
}
async function detail(inReq, _outResp) {
  try {
    const host = await getUrlCache(inReq.server);
    await ensureVisitor(host);
    const rawId = Array.isArray(inReq.body?.id) ? inReq.body.id[0] : inReq.body?.id;
    const id = categoryId(rawId);
    if (!id) return { list: [] };
    const data = await postApi("/vidsite/vs/qryVideoDetail", {
      videoId: id,
      fprint: FINGERPRINT
    }, host);
    if (!data) return { list: [] };
    const categories = asArray(data.cateNameList).map(text).filter(Boolean);
    const vod = {
      vod_id: String(data.id ?? id),
      vod_name: text(data.title),
      vod_pic: text(data.appCoverUrl || data.pcCoverUrl),
      vod_year: categories.find((item) => /^\d{4}$/.test(item)) || "",
      type_name: categories.join("/"),
      vod_actor: text(data.actor),
      vod_director: text(data.director),
      vod_remarks: data.score == null ? "" : `${data.score}分`,
      vod_content: text(data.remark)
    };
    const resourceUrl = text(data.resUrl);
    if (resourceUrl) {
      let parsed = null;
      try {
        parsed = await panDetail(resourceUrl, inReq);
      } catch (error) {
        console.warn("[cloudseekr][pan-detail]", error.message || error);
      }
      if (parsed?.froms && parsed?.urls) {
        vod.vod_play_from = parsed.froms;
        vod.vod_play_url = parsed.urls;
      }
      vod.vod_links = asArray(parsed?.links).length ? parsed.links : [{ name: "资源地址", url: resourceUrl }];
    }
    return { list: [vod] };
  } catch (error) {
    console.error("[cloudseekr][detail]", error.message || error);
    return { list: [] };
  }
}
async function play(inReq, outResp) {
  return await panPlay(inReq, outResp);
}
async function search(inReq, _outResp) {
  const page = pageNumber(inReq.body?.page);
  const keyword = text(inReq.body?.wd);
  if (!keyword) return { page, pagecount: 1, limit: SEARCH_PAGE_SIZE, total: 0, list: [] };
  try {
    const host = await getUrlCache(inReq.server);
    const data = await postApi("/vidsite/vs/qryPageColumnVideo", {
      columnId: 0,
      cateIdList: [0, 0, 0],
      pageIndex: page,
      pageSize: SEARCH_PAGE_SIZE,
      searchKey: keyword
    }, host);
    return pageResult(data, page, SEARCH_PAGE_SIZE);
  } catch (error) {
    console.error("[cloudseekr][search]", error.message || error);
    return { page, pagecount: 1, limit: SEARCH_PAGE_SIZE, total: 0, list: [] };
  }
}
var cloudseekr_default = {
  meta: {
    key: "cloudseekr",
    name: "CLOUDSEEK",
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
  cloudseekr_default as default
};
