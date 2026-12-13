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
var jianpianConfig = {
  host: "https://api.ztcgi.com",
  headers: {
    "User-Agent": "Mozilla/5.0 (Linux; Android 9; V2196A Build/PQ3A.190705.08211809; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/91.0.4472.114 Mobile Safari/537.36;webank/h5face;webank/1.0;netType:NETWORK_WIFI;appVersion:416;packageName:com.jp3.xg3",
    "Referer": "https://api.ztcgi.com",
    "Accept": "application/json"
  },
  imgHost: "https://img.ztfgh.com"
};
function getClasses() {
  return [
    { type_id: "1", type_name: "电影" },
    { type_id: "2", type_name: "电视剧" },
    { type_id: "3", type_name: "动漫" },
    { type_id: "4", type_name: "综艺" }
  ];
}
function normalizeImage(path) {
  const imagePath = String(path || "").trim();
  if (!imagePath) return "";
  if (/^https?:\/\//i.test(imagePath)) return imagePath;
  if (imagePath.startsWith("//")) return `https:${imagePath}`;
  return `${jianpianConfig.imgHost}${imagePath.startsWith("/") ? imagePath : `/${imagePath}`}`;
}
async function init(_inReq, _outResp) {
  return {};
}
async function home(_inReq, _outResp) {
  return {
    class: getClasses()
  };
}
async function category(inReq, _outResp) {
  const tid = inReq.body.id;
  const pg = inReq.body.page;
  let page = pg || 1;
  if (page == 0) page = 1;
  try {
    const url = `${jianpianConfig.host}/api/crumb/list?fcate_pid=${tid}&category_id=&area=&year=&type=&sort=&page=${page}`;
    const response = await req_default.get(url, { headers: jianpianConfig.headers });
    const jsonData = response.data;
    const items = Array.isArray(jsonData.data) ? jsonData.data : [];
    const videos = items.map((item) => ({
      vod_id: String(item.id),
      vod_name: item.title || "",
      vod_pic: normalizeImage(item.path || ""),
      vod_remarks: item.mask || ""
    })).filter((v) => v.vod_id && v.vod_name);
    const pageNum = parseInt(page, 10) || 1;
    const hasMore = videos.length > 0;
    const pagecount = hasMore ? pageNum + 1 : pageNum;
    const pageSize = Number(jsonData?.per_page || 0) || videos.length || 20;
    const rawTotal = Number(jsonData?.total || 0);
    const estimatedTotal = (pageNum - 1) * pageSize + videos.length + (hasMore ? 1 : 0);
    return {
      page: pageNum,
      pagecount,
      limit: pageSize,
      total: rawTotal > 0 ? rawTotal : estimatedTotal,
      list: videos
    };
  } catch (error) {
    return { list: [], page: parseInt(page, 10) || 1, pagecount: 1, limit: 20, total: 0 };
  }
}
async function detail(inReq, _outResp) {
  const ids = !Array.isArray(inReq.body.id) ? [inReq.body.id] : inReq.body.id;
  const videos = [];
  for (const id of ids) {
    try {
      const url = `${jianpianConfig.host}/api/video/detailv2?id=${id}`;
      const response = await req_default.get(url, { headers: jianpianConfig.headers });
      const res = response.data.data;
      const vod = {
        vod_id: String(res.id || id),
        vod_name: res.title || "",
        vod_pic: normalizeImage(res.thumbnail || res.path || res.tvimg || ""),
        type_name: (res.types || []).map((t) => t.name).join("/") || "",
        vod_year: res.year || "",
        vod_area: res.area || "",
        vod_remarks: res.mask || "",
        vod_actor: (res.actors || []).map((a) => a.name).join("/") || "",
        vod_director: (res.directors || []).map((d) => d.name).join("/") || "",
        vod_content: res.description || "",
        vod_play_from: "",
        vod_play_url: ""
      };
      const sourceBlocks = Array.isArray(res.source_list_source) ? res.source_list_source : [];
      const playFromList = [];
      const playUrlList = [];
      sourceBlocks.forEach((source, sourceIndex) => {
        const fromName = source.name || source.source_name || `线路${sourceIndex + 1}`;
        if (fromName === "常规线路") return;
        const sourceList = Array.isArray(source.source_list) ? source.source_list : [];
        const episodes = [];
        sourceList.forEach((item, itemIndex) => {
          const epName = item.source_name || item.name || `第${itemIndex + 1}集`;
          const epUrl = item.url || item.play_url || "";
          if (epUrl) {
            episodes.push(`${epName}$${epUrl}`);
          }
        });
        if (episodes.length > 0) {
          playFromList.push(fromName);
          playUrlList.push(episodes.join("#"));
        }
      });
      vod.vod_play_from = playFromList.join("$$$");
      vod.vod_play_url = playUrlList.join("$$$");
      videos.push(vod);
    } catch (error) {
    }
  }
  return { list: videos };
}
async function play(inReq, _outResp) {
  const id = inReq.body.id;
  const playUrl = id.startsWith("//") ? `https:${id}` : id;
  if (playUrl.includes(".m3u8") || playUrl.includes(".mp4")) {
    return {
      parse: 0,
      url: playUrl,
      header: jianpianConfig.headers
    };
  }
  return {
    parse: 1,
    url: playUrl
  };
}
async function search(inReq, _outResp) {
  const pg = inReq.body.page;
  const wd = inReq.body.wd;
  let page = pg || 1;
  if (page == 0) page = 1;
  try {
    const url = `${jianpianConfig.host}/api/v2/search/videoV2?key=${encodeURIComponent(wd)}&category_id=88&page=${page}&pageSize=20`;
    const response = await req_default.get(url, { headers: jianpianConfig.headers });
    const jsonData = response.data;
    const items = Array.isArray(jsonData.data) ? jsonData.data : [];
    const videos = items.map((item) => ({
      vod_id: String(item.id),
      vod_name: item.title || "",
      vod_pic: normalizeImage(item.thumbnail || item.path || ""),
      vod_remarks: item.mask || ""
    })).filter((v) => v.vod_id && v.vod_name);
    const total = jsonData.total || 0;
    return {
      page: parseInt(page),
      pagecount: videos.length > 0 ? parseInt(page) + 1 : parseInt(page),
      total,
      list: videos
    };
  } catch (error) {
    return { list: [], page: parseInt(page), pagecount: 1 };
  }
}
async function test(inReq, outResp) {
  try {
    const prefix = inReq.server.prefix;
    const dataResult = {};
    let resp = await inReq.server.inject().post(`${prefix}/init`);
    dataResult.init = resp.json();
    resp = await inReq.server.inject().post(`${prefix}/home`);
    dataResult.home = resp.json();
    if (dataResult.home.class.length > 0) {
      resp = await inReq.server.inject().post(`${prefix}/category`).payload({
        id: dataResult.home.class[0].type_id,
        page: 1
      });
      dataResult.category = resp.json();
      if (dataResult.category.list.length > 0) {
        resp = await inReq.server.inject().post(`${prefix}/detail`).payload({
          id: dataResult.category.list[0].vod_id
        });
        dataResult.detail = resp.json();
        if (dataResult.detail.list && dataResult.detail.list.length > 0) {
          dataResult.play = [];
          for (const vod of dataResult.detail.list) {
            const flags = vod.vod_play_from.split("$$$");
            const ids = vod.vod_play_url.split("$$$");
            for (let j = 0; j < flags.length; j++) {
              const flag = flags[j];
              const urls = ids[j].split("#");
              for (let i = 0; i < urls.length && i < 2; i++) {
                resp = await inReq.server.inject().post(`${prefix}/play`).payload({
                  flag,
                  id: urls[i].split("$")[1]
                });
                dataResult.play.push(resp.json());
              }
            }
          }
        }
      }
    }
    resp = await inReq.server.inject().post(`${prefix}/search`).payload({
      wd: "爱",
      page: 1
    });
    dataResult.search = resp.json();
    return dataResult;
  } catch (err) {
    outResp.code(500);
    return { err: err.message, tip: "check debug console output" };
  }
}
var jianpian_default = {
  meta: {
    key: "jianpian",
    name: "荐片",
    type: 3
  },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.post("/search", search);
    fastify.get("/test", test);
  }
};
export {
  jianpian_default as default
};
