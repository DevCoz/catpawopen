import axios from "axios";
import { init as _init, detail as _detail, proxy, play, getPanInfos } from "@catpaw/pan";
var getCache = async (server, key, defaultValue) => {
  const obj = await server.db.getObjectDefault(`/pansou`, {});
  return obj?.[key] || server.config.pansou?.[key] || defaultValue;
};
var getUrlCache = async (server) => {
  return getCache(server, "url", "https://so.111651.xyz");
};
var getChannelsCache = async (server) => {
  const value = await getCache(server, "channels", "");
  if (!value) return [];
  return value.split(",").map((s) => s.trim()).filter((s) => s);
};
var getPluginsCache = async (server) => {
  const value = await getCache(server, "plugins", "");
  if (!value) return [];
  return value.split(",").map((s) => s.trim()).filter((s) => s);
};
var getCloudTypesCache = async (server) => {
  const value = await getCache(server, "cloudTypes", "");
  if (!value) return [];
  return value.split(",").map((s) => s.trim()).filter((s) => s);
};
var vodNameCache = {};
var GROUP_ID_PREFIX = "pansou_group@@@";
var SEARCH_RESULT_CACHE_TTL_MS = 5 * 60 * 1e3;
var SEARCH_RESULT_CACHE_MAX_SIZE = 30;
var searchResultCache = new Map();
var PANSOU_CLOUD_TYPE_ALIASES = {
  ali: "aliyun",
  aliyun: "aliyun",
  alipan: "aliyun",
  a189: "tianyi",
  189: "tianyi",
  tianyi: "tianyi",
  yidong: "mobile",
  mobile: "mobile",
  a139: "mobile",
  cmcc: "mobile",
  "123": "123",
  pan123: "123",
  "123pan": "123",
  a115: "115",
  pan115: "115",
  thunder: "xunlei",
  guangyapan: "guangya"
};
var LOCAL_PAN_KEY_BY_CLOUD_TYPE = {
  aliyun: "ali",
  mobile: "yidong",
  "123": "123",
  "115": "115",
  guangya: "guangyapan"
};
function normalizePansouCloudType(value) {
  const raw = String(value || "").trim().toLowerCase();
  return PANSOU_CLOUD_TYPE_ALIASES[raw] || raw;
}
function normalizePansouCloudTypes(values) {
  return [...new Set((values || []).map(normalizePansouCloudType).filter(Boolean))];
}
function encodeGroupId(cloudType, keyword, searchToken = "") {
  const parts = [cloudType, keyword, searchToken].map((value) => encodeURIComponent(value || ""));
  return `${GROUP_ID_PREFIX}${parts.join("@@@")}`;
}
function decodeGroupId(value) {
  const id = String(value || "").trim();
  if (!id) return null;
  if (id.startsWith(GROUP_ID_PREFIX)) {
    const parts = id.slice(GROUP_ID_PREFIX.length).split("@@@");
    if (parts.length < 2) return null;
    return {
      cloudType: decodeURIComponent(parts[0] || ""),
      keyword: decodeURIComponent(parts[1] || ""),
      searchToken: decodeURIComponent(parts[2] || "")
    };
  }
  return null;
}
function getPanInfoByCloudType(cloudType) {
  const normalized = normalizePansouCloudType(cloudType);
  const localType = LOCAL_PAN_KEY_BY_CLOUD_TYPE[normalized] || normalized;
  return getPanInfos().find((pan) => pan.key === localType || normalizePansouCloudType(pan.key) === normalized);
}
function getItemUrl(item) {
  return String(item?.url || item?.URL || "").replace(/\s+/g, "");
}
function getDisplayPanInfo(cloudType, panInfo = null) {
  const normalized = normalizePansouCloudType(cloudType);
  const localPanInfo = panInfo || getPanInfoByCloudType(normalized);
  return {
    key: normalized,
    name: localPanInfo?.name || normalized,
    pic: localPanInfo?.pic || ""
  };
}
async function getPansouSearchContext(server) {
  return {
    apiUrl: await getUrlCache(server),
    channels: await getChannelsCache(server),
    plugins: await getPluginsCache(server),
    cloudTypes: await getCloudTypesCache(server)
  };
}
function buildPansouRequestBody(wd, context, targetCloudType = "") {
  const requestBody = { kw: wd };
  if (context.channels.length > 0) requestBody.channels = context.channels;
  if (context.plugins.length > 0) requestBody.plugins = context.plugins;
  if (targetCloudType) {
    requestBody.cloud_types = normalizePansouCloudTypes([targetCloudType]);
  } else if (context.cloudTypes.length > 0) {
    requestBody.cloud_types = normalizePansouCloudTypes(context.cloudTypes);
  }
  return requestBody;
}
function createSearchResultCacheKey() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}
function getCachedSearchResult(cacheKey) {
  const cached = searchResultCache.get(cacheKey);
  if (!cached) return null;
  if (cached.expiresAt <= Date.now()) {
    searchResultCache.delete(cacheKey);
    return null;
  }
  return cached.mergedByType;
}
function setCachedSearchResult(mergedByType) {
  if (!mergedByType || typeof mergedByType !== "object") return "";
  const cacheKey = createSearchResultCacheKey();
  searchResultCache.set(cacheKey, {
    mergedByType,
    expiresAt: Date.now() + SEARCH_RESULT_CACHE_TTL_MS
  });
  while (searchResultCache.size > SEARCH_RESULT_CACHE_MAX_SIZE) {
    const oldestKey = searchResultCache.keys().next().value;
    searchResultCache.delete(oldestKey);
  }
  return cacheKey;
}
function parseSource(source) {
  if (!source) return null;
  if (source.startsWith("tg:")) {
    return source.substring(3);
  } else if (source.startsWith("plugin:")) {
    return source.substring(7);
  }
  return source;
}
function cleanTitle(title) {
  if (!title) return "";
  return title.replace(/^(名称[：:])/, "").replace(/\s+/g, " ").trim();
}
function parseAPIResults(mergedByType, searchWord, targetCloudType = "") {
  const normalizedTarget = normalizePansouCloudType(targetCloudType);
  const messageMap = new Map();
  for (const [cloudType, items] of Object.entries(mergedByType)) {
    if (normalizedTarget && normalizePansouCloudType(cloudType) !== normalizedTarget) continue;
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      const cleanLink = getItemUrl(item);
      if (!cleanLink) continue;
      const panInfo = getPanInfos().find((pan) => pan.validator(cleanLink));
      if (!panInfo) continue;
      const displayPanInfo = getDisplayPanInfo(cloudType, panInfo);
      const hasRealImage = item.images && Array.isArray(item.images) && item.images.length > 0;
      const picUrl = hasRealImage ? item.images[0] : displayPanInfo.pic;
      const messageKey = hasRealImage ? picUrl : cleanLink;
      if (!messageMap.has(messageKey)) {
        messageMap.set(messageKey, {
          links: [],
          panInfos: [],
          sources: [],
          pic: picUrl,
          title: cleanTitle(item.note || searchWord)
        });
      }
      const entry = messageMap.get(messageKey);
      if (!entry.links.includes(cleanLink)) {
        entry.links.push(cleanLink);
        entry.panInfos.push(displayPanInfo);
        if (item.source) {
          const sourceInfo = parseSource(item.source);
          if (sourceInfo && !entry.sources.includes(sourceInfo)) {
            entry.sources.push(sourceInfo);
          }
        }
      }
    }
  }
  const videoList = [];
  for (const [, entry] of messageMap.entries()) {
    const panNames = [...new Set(entry.panInfos.map((p) => p.name))].join("/");
    const sourceStr = entry.sources.length > 0 ? `:${entry.sources[0]}` : "";
    videoList.push({
      vod_id: entry.links.join("|"),
      vod_name: entry.title,
      vod_pic: entry.pic,
      vod_remarks: `${panNames}${sourceStr}`
    });
  }
  return videoList;
}
function parseGroupedResults(mergedByType, searchWord, searchToken = "") {
  const groupMap = new Map();
  for (const [cloudType, items] of Object.entries(mergedByType || {})) {
    if (!Array.isArray(items)) continue;
    const requestCloudType = String(cloudType || "").trim();
    const groupCloudType = normalizePansouCloudType(requestCloudType);
    if (!groupCloudType) continue;
    const groupPanInfo = getPanInfoByCloudType(groupCloudType);
    if (!groupPanInfo) continue;
    const displayPanInfo = getDisplayPanInfo(groupCloudType, groupPanInfo);
    for (const item of items) {
      const cleanLink = getItemUrl(item);
      if (!cleanLink) continue;
      if (!groupMap.has(groupCloudType)) {
        groupMap.set(groupCloudType, {
          cloudType: groupCloudType,
          requestCloudType: requestCloudType || groupCloudType,
          name: displayPanInfo.name,
          pic: displayPanInfo.pic,
          links: new Set()
        });
      }
      groupMap.get(groupCloudType).links.add(cleanLink);
    }
  }
  return [...groupMap.values()].map((group) => {
    const vodId = encodeGroupId(group.requestCloudType, searchWord, searchToken);
    return {
      vod_id: vodId,
      vod_name: group.name || group.cloudType,
      vod_pic: group.pic || "",
      vod_remarks: `${group.links.size}条结果`,
      vod_tag: "folder",
      type_id: "pan_category",
      type_name: "网盘分类",
      panType: group.cloudType,
      cate: { id: vodId, name: group.name || group.cloudType }
    };
  });
}
async function requestPansouSearch(server, wd, targetCloudType = "", context = null) {
  context = context || await getPansouSearchContext(server);
  const requestBody = buildPansouRequestBody(wd, context, targetCloudType);
  return axios.post(`${context.apiUrl}/api/search`, requestBody);
}
function cacheVodNames(videoList) {
  videoList.forEach((v) => {
    if (v.vod_name && v.vod_id) {
      vodNameCache[v.vod_id] = v.vod_name;
    }
  });
}
async function init(inReq, _outResp) {
  await _init(inReq, _outResp);
  return {};
}
async function home(_inReq, _outResp) {
  return {
    class: []
  };
}
async function category(inReq, _outResp) {
  const group = decodeGroupId(inReq.body?.id || inReq.body?.type_id || inReq.body?.categoryId);
  if (group?.cloudType && group?.keyword) {
    return searchSpecificPan(inReq, group.keyword, group.cloudType, group.searchToken);
  }
  return {
    page: 1,
    pagecount: 1,
    list: []
  };
}
async function detail(inReq, _outResp) {
  const ids = !Array.isArray(inReq.body.id) ? [inReq.body.id] : inReq.body.id;
  const videos = [];
  for (const id of ids) {
    if (decodeGroupId(id)) continue;
    const links = id.includes("|") ? id.split("|") : [id];
    const vodFromUrl = await _detail(links, inReq);
    const vod = {};
    vod.vod_name = vodNameCache[id] || "";
    if (vodFromUrl) {
      vod.vod_play_from = vodFromUrl.froms;
      vod.vod_play_url = vodFromUrl.urls;
      vod.vod_links = vodFromUrl.links;
    }
    videos.push(vod);
  }
  return {
    list: videos
  };
}
async function searchSpecificPan(inReq, wd, cloudType, searchToken = "") {
  try {
    const keyword = String(wd || "").trim();
    const page = parseInt(inReq.body?.page || "1", 10) || 1;
    if (!keyword) {
      return {
        page,
        pagecount: 1,
        list: []
      };
    }
    if (page > 1) {
      return {
        page,
        pagecount: 1,
        list: []
      };
    }
    const context = await getPansouSearchContext(inReq.server);
    let mergedByType = searchToken ? getCachedSearchResult(searchToken) : null;
    if (!mergedByType) {
      const res = await requestPansouSearch(inReq.server, keyword, cloudType, context);
      mergedByType = res.data?.data?.merged_by_type;
    }
    if (mergedByType) {
      const videoList = parseAPIResults(mergedByType, keyword, cloudType);
      cacheVodNames(videoList);
      return {
        page: 1,
        pagecount: 1,
        list: videoList
      };
    }
  } catch (error) {
    console.error("PanSou category search error:", error);
  }
  return {
    page: 1,
    pagecount: 1,
    list: []
  };
}
async function search(inReq, _outResp) {
  try {
    const wd = String(inReq.body.wd || "").trim();
    const page = parseInt(inReq.body?.page || "1", 10) || 1;
    if (!wd) {
      return {
        page,
        pagecount: 1,
        list: []
      };
    }
    if (page > 1) {
      return {
        page,
        pagecount: 1,
        list: []
      };
    }
    const context = await getPansouSearchContext(inReq.server);
    const res = await requestPansouSearch(inReq.server, wd, "", context);
    if (res.data && res.data.data && res.data.data.merged_by_type) {
      const mergedByType = res.data.data.merged_by_type;
      const searchToken = setCachedSearchResult(mergedByType);
      const videoList = parseGroupedResults(mergedByType, wd, searchToken);
      return {
        page: 1,
        pagecount: 1,
        list: videoList
      };
    }
    return {
      page: 1,
      pagecount: 1,
      list: []
    };
  } catch (error) {
    console.error("PanSou search error:", error);
    return {
      page: 1,
      pagecount: 1,
      list: []
    };
  }
}
var pansou_default = {
  meta: {
    key: "pansou",
    name: "PanSou",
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
  }
};
export {
  pansou_default as default
};
