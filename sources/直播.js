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
import { YSP_PREFIX } from "@catpaw/ysp";
var DEFAULT_LIVE2VOD_SETTING = {
  sources: [
    { name: "YueChan", url: "https://raw.githubusercontent.com/YueChan/Live/refs/heads/main/GNTV.m3u", img: "" },
    { name: "范明明", url: "https://cdn.jsdelivr.net/gh/fanmingming/live@refs/heads/main/tv/m3u/ipv6.m3u", img: "" },
    { name: "哔哩", url: "https://sub.ottiptv.cc/bililive.m3u", img: "" },
    { name: "虎牙", url: "https://sub.ottiptv.cc/huyayqk.m3u", img: "" },
    { name: "斗鱼", url: "https://sub.ottiptv.cc/douyuyqk.m3u", img: "" },
    { name: "YY", url: "https://sub.ottiptv.cc/yylunbo.m3u", img: "" }
  ],
  showMode: "groups",
  def_pic: "https://ghproxy.net/https://raw.githubusercontent.com/hjdhnx/hipy-server/master/app/static/img/lives.jpg"
};
var getCache = async (server) => {
  const obj = await server.db.getObjectDefault(`/live2vod`, {});
  const config = server.config?.live2vod;
  const sources = Array.isArray(obj?.sources) ? obj.sources : Array.isArray(config?.sources) ? config.sources : DEFAULT_LIVE2VOD_SETTING.sources;
  return {
    sources: sources.map((source) => ({ ...source })),
    showMode: obj?.showMode || config?.showMode || DEFAULT_LIVE2VOD_SETTING.showMode,
    def_pic: obj?.def_pic || config?.def_pic || DEFAULT_LIVE2VOD_SETTING.def_pic
  };
};
import { buildYspPlaylist, YSP_PREFIX as YSP_PREFIX2, YSP_USER_AGENT } from "@catpaw/ysp";
var YSP_SOURCE = { name: "央视频", url: `${YSP_PREFIX2}/playlist.m3u` };
var states = new WeakMap();
function getState(server) {
  if (!states.has(server)) {
    states.set(server, {
      liveConfig: {},
      dataCache: {},
      filtersCache: {},
      fetchPromises: {},
      initialized: false,
      initPromise: null
    });
  }
  return states.get(server);
}
async function request(url) {
  const res = await req_default(url, {
    method: "get",
    headers: { "User-Agent": "okhttp/3.14.9" },
    timeout: 1e4
  });
  return res.data;
}
function parseM3u(m3u) {
  const lines = m3u.split("\n");
  const groups = {};
  const groupNames = [];
  let currentInfo = null;
  lines.forEach((line) => {
    line = line.trim();
    if (line.startsWith("#EXTINF:")) {
      const normalized = line.replace(/'/g, '"');
      let groupTitle = "未知频道";
      let logo = "";
      try {
        const gm = normalized.match(/group-title="(.*?)"/);
        if (gm) groupTitle = gm[1].trim();
      } catch (e) {
      }
      try {
        const lm = normalized.match(/tvg-logo="(.*?)"/);
        if (lm) logo = lm[1].trim();
      } catch (e) {
      }
      const channelName = line.split(",").slice(-1)[0].trim();
      currentInfo = { name: channelName, logo, group: groupTitle };
    } else if (line.startsWith("http") && currentInfo) {
      const group = currentInfo.group;
      if (!groups[group]) {
        groups[group] = [];
        groupNames.push(group);
      }
      groups[group].push({
        name: currentInfo.name,
        url: line,
        logo: currentInfo.logo
      });
      currentInfo = null;
    }
  });
  return { groups, groupNames };
}
function parseTxt(text) {
  const lines = text.split("\n");
  const groups = {};
  const groupNames = [];
  let currentGroup = "";
  lines.forEach((line) => {
    line = line.trim();
    if (!line) return;
    if (/,#/.test(line)) {
      currentGroup = line.split(",")[0].trim();
      if (!groups[currentGroup]) {
        groups[currentGroup] = [];
        groupNames.push(currentGroup);
      }
    } else if (line.includes(",") && currentGroup) {
      const parts = line.split(",");
      if (parts.length >= 2 && parts[1].trim().startsWith("http")) {
        groups[currentGroup].push({
          name: parts[0].trim(),
          url: parts[1].trim(),
          logo: ""
        });
      }
    }
  });
  return { groups, groupNames };
}
async function fetchAndParse(url, inReq) {
  const { dataCache, filtersCache, fetchPromises } = getState(inReq.server);
  const builtin = url === YSP_SOURCE.url;
  if (!builtin && dataCache[url]) return dataCache[url];
  if (!builtin && fetchPromises[url]) return fetchPromises[url];
  const pending = (async () => {
    const raw = builtin ? buildYspPlaylist(`${resolvePublicServerBaseUrl(inReq, { includePrefix: false })}${YSP_PREFIX2}`) : await request(url);
    let parsed;
    if (/#EXTM3U/.test(raw)) {
      parsed = parseM3u(raw);
    } else {
      parsed = parseTxt(raw);
    }
    for (const group of Object.keys(parsed.groups)) {
      const channels = parsed.groups[group];
      const merged = new Map();
      channels.forEach((ch) => {
        if (!merged.has(ch.name)) {
          merged.set(ch.name, { ...ch, urls: [ch.url] });
        } else {
          merged.get(ch.name).urls.push(ch.url);
          if (!merged.get(ch.name).logo && ch.logo) {
            merged.get(ch.name).logo = ch.logo;
          }
        }
      });
      parsed.groups[group] = Array.from(merged.values());
    }
    if (!builtin) dataCache[url] = parsed;
    filtersCache[url] = sourceFilters(parsed);
    return parsed;
  })();
  if (builtin) return pending;
  fetchPromises[url] = pending;
  try {
    return await pending;
  } finally {
    delete fetchPromises[url];
  }
}
function sourceFilters(parsed) {
  return [{ key: "group", name: "", init: "", value: [
    { n: "全部", v: "" },
    ...parsed.groupNames.map((name) => ({ n: name, v: name }))
  ] }];
}
async function loadConfig(inReq) {
  const config = await getCache(inReq.server);
  const state = getState(inReq.server);
  state.liveConfig = { ...config, sources: [YSP_SOURCE, ...config.sources.filter((source) => source.url !== YSP_SOURCE.url)] };
  state.dataCache = {};
  state.filtersCache = {};
  state.fetchPromises = {};
  const { liveConfig, filtersCache } = state;
  liveConfig.sources.forEach((source) => {
    filtersCache[source.url] = sourceFilters({ groupNames: [] });
    fetchAndParse(source.url, inReq).catch((e) => {
      console.error(`预加载直播源 ${source.name} 失败: ${e.message}`);
    });
  });
}
async function ensureInitialized(inReq, refresh = false) {
  const state = getState(inReq.server);
  if (refresh && state.initPromise) {
    await state.initPromise.catch(() => {
    });
  }
  if (!state.initPromise && (!state.initialized || refresh)) {
    state.initialized = false;
    state.initPromise = loadConfig(inReq).then(() => {
      state.initialized = true;
    }).finally(() => {
      state.initPromise = null;
    });
  }
  await state.initPromise;
}
async function init(inReq, _outResp) {
  await ensureInitialized(inReq, true);
  return {};
}
async function home(inReq, _outResp) {
  await ensureInitialized(inReq);
  const { liveConfig, filtersCache, dataCache, fetchPromises } = getState(inReq.server);
  const deferFilters = inReq.body?.deferFilters === true;
  await fetchAndParse(YSP_SOURCE.url, inReq);
  if (!deferFilters) await Promise.allSettled(Object.values(fetchPromises));
  const classes = liveConfig.sources.map((source) => ({
    type_id: source.url,
    type_name: source.name
  }));
  return {
    class: classes,
    filters: { ...filtersCache },
    ...deferFilters ? {
      filters_pending: liveConfig.sources.filter((source) => source.url !== YSP_SOURCE.url && !dataCache[source.url]).map((source) => source.url)
    } : {}
  };
}
async function filters(inReq, outResp) {
  await ensureInitialized(inReq);
  const id = inReq.body?.id;
  if (!getState(inReq.server).liveConfig.sources.some((source) => source.url === id)) {
    outResp.code(404);
    return { msg: "直播分类不存在" };
  }
  try {
    return { filters: sourceFilters(await fetchAndParse(id, inReq)) };
  } catch (e) {
    console.error(`获取直播分组失败: ${e.message}`);
    outResp.code(502);
    return { msg: "直播分组加载失败，请稍后重试" };
  }
}
async function category(inReq, _outResp) {
  await ensureInitialized(inReq);
  const { liveConfig } = getState(inReq.server);
  const tid = inReq.body.id;
  const pg = inReq.body.page || 1;
  const extend = inReq.body.filters || {};
  const groupFilter = extend.group || "";
  if (pg > 1) {
    return { page: pg, pagecount: 1, list: [] };
  }
  const source = liveConfig.sources.find((s) => s.url === tid);
  const sourcePic = source?.img || "";
  try {
    const parsed = await fetchAndParse(tid, inReq);
    const videos = [];
    const groupsToShow = groupFilter ? [groupFilter] : parsed.groupNames;
    for (const groupName of groupsToShow) {
      const channels = parsed.groups[groupName];
      if (!channels) continue;
      channels.forEach((ch) => {
        videos.push({
          vod_id: tid + "$" + groupName + "$" + ch.name,
          vod_name: ch.name,
          vod_pic: ch.logo || sourcePic || liveConfig.def_pic,
          vod_remarks: groupName
        });
      });
    }
    return {
      page: 1,
      pagecount: 1,
      total: videos.length,
      list: videos
    };
  } catch (e) {
    console.error(`获取分类页失败: ${e.message}`);
    return { page: 1, pagecount: 1, list: [] };
  }
}
async function detail(inReq, _outResp) {
  await ensureInitialized(inReq);
  const { liveConfig } = getState(inReq.server);
  const ids = !Array.isArray(inReq.body.id) ? [inReq.body.id] : inReq.body.id;
  const videos = [];
  for (const id of ids) {
    const parts = id.split("$");
    const sourceUrl = parts[0];
    const groupName = parts[1];
    const channelName = parts.slice(2).join("$");
    const source = liveConfig.sources.find((s) => s.url === sourceUrl);
    const sourcePic = source?.img || "";
    const sourceName = source?.name || "直播源";
    try {
      const parsed = await fetchAndParse(sourceUrl, inReq);
      const channels = parsed.groups[groupName];
      const channel = channels?.find((ch) => ch.name === channelName);
      if (!channel) {
        videos.push({
          vod_id: id,
          vod_name: channelName,
          vod_pic: sourcePic || liveConfig.def_pic,
          vod_content: "未找到频道",
          vod_play_from: sourceName,
          vod_play_url: ""
        });
        continue;
      }
      const urlList = channel.urls || [channel.url];
      const playList = urlList.map(
        (u, i) => `线路${i + 1}$${u}`
      );
      videos.push({
        vod_id: id,
        vod_name: channelName,
        type_name: groupName,
        vod_pic: channel.logo || sourcePic || liveConfig.def_pic,
        vod_content: `频道: ${channelName}
分组: ${groupName}
来源: ${sourceName}`,
        vod_play_from: sourceName,
        vod_play_url: playList.join("#"),
        vod_remarks: groupName
      });
    } catch (e) {
      console.error(`获取详情失败: ${e.message}`);
      videos.push({
        vod_id: id,
        vod_name: channelName,
        vod_pic: sourcePic || liveConfig.def_pic,
        vod_content: `获取失败: ${e.message}`,
        vod_play_from: sourceName,
        vod_play_url: ""
      });
    }
  }
  return { list: videos };
}
async function play(inReq, _outResp) {
  const yspBase = `${resolvePublicServerBaseUrl(inReq, { includePrefix: false })}${YSP_PREFIX2}/stream/`;
  return {
    parse: 0,
    url: inReq.body.id,
    ...String(inReq.body.id).startsWith(yspBase) ? { header: { "User-Agent": YSP_USER_AGENT } } : {}
  };
}
async function search(inReq, _outResp) {
  await ensureInitialized(inReq);
  const { liveConfig } = getState(inReq.server);
  const wd = inReq.body.wd;
  const keyword = String(wd ?? "").trim().toLowerCase();
  const videos = [];
  for (const source of liveConfig.sources) {
    try {
      const parsed = await fetchAndParse(source.url, inReq);
      const sourcePic = source.img || "";
      const builtin = source.url === YSP_SOURCE.url;
      const regex = builtin ? null : new RegExp(wd, "i");
      for (const groupName of parsed.groupNames) {
        const channels = parsed.groups[groupName];
        if (!channels) continue;
        channels.forEach((ch) => {
          const matches = builtin ? keyword && ch.name.toLowerCase().includes(keyword) : regex.test(ch.name);
          if (matches) {
            videos.push({
              vod_id: source.url + "$" + groupName + "$" + ch.name,
              vod_name: ch.name,
              vod_pic: ch.logo || sourcePic || liveConfig.def_pic,
              vod_remarks: `${source.name} · ${groupName}`
            });
          }
        });
      }
    } catch (e) {
      console.error(`搜索源 ${source.name} 失败: ${e.message}`);
    }
  }
  return {
    page: 1,
    pagecount: 1,
    total: videos.length,
    list: videos
  };
}
async function test(inReq, outResp) {
  try {
    const printErr = function(json) {
      if (json.statusCode && json.statusCode === 500) {
        console.error(json);
      }
    };
    const prefix = inReq.server.prefix;
    const dataResult = {};
    let resp = await inReq.server.inject().post(`${prefix}/init`);
    dataResult.init = resp.json();
    printErr(resp.json());
    resp = await inReq.server.inject().post(`${prefix}/home`);
    dataResult.home = resp.json();
    printErr(resp.json());
    if (dataResult.home.class && dataResult.home.class.length > 0) {
      resp = await inReq.server.inject().post(`${prefix}/category`).payload({
        id: dataResult.home.class[0].type_id,
        page: 1,
        filters: {}
      });
      dataResult.category = resp.json();
      printErr(resp.json());
      if (dataResult.category.list && dataResult.category.list.length > 0) {
        resp = await inReq.server.inject().post(`${prefix}/detail`).payload({
          id: dataResult.category.list[0].vod_id
        });
        dataResult.detail = resp.json();
        printErr(resp.json());
      }
    }
    resp = await inReq.server.inject().post(`${prefix}/search`).payload({
      wd: "CCTV",
      page: 1
    });
    dataResult.search = resp.json();
    printErr(resp.json());
    return dataResult;
  } catch (err) {
    console.error(err);
    outResp.code(500);
    return { err: err.message, tip: "check debug console output" };
  }
}
var live2vod_default = {
  meta: {
    key: "live2vod",
    name: "直播",
    type: 3
  },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/filters", filters);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.post("/search", search);
    fastify.get("/test", test);
  }
};
export {
  live2vod_default as default
};
