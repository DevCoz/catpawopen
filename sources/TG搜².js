import { init as _init, detail as _detail, proxy, play, getPanInfos } from "@catpaw/pan";
var hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
var DEFAULT_TGSOU_SETTING = {
  count: "",
  url: "",
  channelUsername: "",
  pic: true,
  channelNameMap: {}
};
var getCache = async (server, key, defaultValue) => {
  const obj = await server.db.getObjectDefault(`/tgsou`, {});
  if (hasOwn(obj, key)) {
    return obj[key];
  }
  const config = server.config?.tgsou || {};
  if (hasOwn(config, key)) {
    return config[key];
  }
  return defaultValue;
};
var normalizeChannelNameMap = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const normalized = {};
  for (const [key, name] of Object.entries(value)) {
    if (typeof name === "string" && name.trim() !== "") {
      normalized[key] = name;
    }
  }
  return normalized;
};
var getUrlCache = (server) => {
  return getCache(server, "url", DEFAULT_TGSOU_SETTING.url);
};
var getCountCache = (server) => getCache(server, "count", DEFAULT_TGSOU_SETTING.count);
var getChannelUsernameCache = (server) => {
  return getCache(server, "channelUsername", DEFAULT_TGSOU_SETTING.channelUsername);
};
var getPicCache = (server) => getCache(server, "pic", DEFAULT_TGSOU_SETTING.pic);
var getChannelNameMapCache = async (server) => {
  return normalizeChannelNameMap(await getCache(
    server,
    "channelNameMap",
    DEFAULT_TGSOU_SETTING.channelNameMap
  ));
};
import axios from "axios";
var vodNameCache = {};
async function init(inReq, _outResp) {
  await _init(inReq, _outResp);
  return {};
}
async function home(_inReq, _outResp) {
  return {
    class: []
  };
}
var getDisplayName = (channelUsername, nameMap) => {
  if (!nameMap || typeof nameMap !== "object") {
    return channelUsername;
  }
  return nameMap[channelUsername] || channelUsername;
};
function replaceTitle(text) {
  if (!text) return text;
  text = text.replace(/https?:\/\/[^\s]+/gi, "");
  text = text.split(/名称[：|:]/)?.[1] || text;
  text = text.split("\n")?.[0] || text;
  text = text.trim();
  text = text.replace(/^[^\u4e00-\u9fa5A-Za-z0-9\(\[\{（【《「『〔〖〈﹝［]+/, "").trim();
  text = text.replace(/^(电视剧|动漫|电影|综艺|纪录片|动画)[\s|｜]+/, "").trim();
  const startsWithBracket = /^[\(\[\{（【《「『〔〖〈﹝［]/.test(text);
  if (startsWithBracket) {
    text = text.replace(/^[\(\[\{（【《「『〔〖〈﹝［][^\)\]\}）】》」』〕〗〉﹞］]*[\)\]\}）】》」』〕〗〉﹞］]/, "").trim();
    text = text.replace(/[\(\[\{（【《「『〔〖〈﹝［].*$/, "").trim();
  } else {
    text = text.replace(/[\(\[\{（【《「『〔〖〈﹝［].*$/, "").trim();
  }
  text = text.replace(/((?:更新至|全|第|共)\s*(?:第)?\s*\d+\s*集)|((?:更新至|全|第|共)\s*(?:第)?\s*[一二三四五六七八九十百千万亿]+\s*集)|(\d+\s*集\s*全)|([一二三四五六七八九十百千万亿]+\s*集\s*全)|((?:更至|更)\s*(?:EP)?\s*\d+)|((?:更新\s*)?EP\d+集)|(更新\d+集)|(S\d+\s*E\d+(?:已更新)?)/g, "").trim();
  text = text.replace(/\s*\d+\s*\+\s*\d+\s*帧\s*/g, "").replace(/\s*4[Kk]\s*(DV|HDR10|SDR10|臻彩|杜比)?\s*(高码率|50帧|10bit)?\s*/g, "").replace(/\s*\d+[pP]\s*/g, "").replace(/\s*(杜比视界|杜比音效|WEB-60fpsMAX|WEB-|DV|HDR10|HDR|SDR|臻彩|杜比|高码率|中码率|50帧|25帧|60帧|10bit|10BIT|纯净版|完结|全景声|超高码率|EDR|标码|Vivid|三维菁彩声|txb|源码|剧版|无台标|ATVP|IQ|Friday|多国字幕|双语|简中|日语|无损|特别版|软字幕|补链接|MAX|中码|音效|高码|台配|国语|环绕声|蓝光原盘|臻享超高清|首播|点映|Viu|10B|硬字幕)\s*/g, "").replace(/\s*内封[^\s]*\s*/g, "").replace(/\s*——\s*/g, " ").replace(/\s*\d{4}年?\s*/g, "").replace(/\s*大小\s*\d+\.?\d*\s*[KMGT]B\s*/g, "").replace(/\d+\.?\d*\s*[KMGT]B/g, "").replace(/\s*已?更新\s*/g, "").replace(/\s*\+\s*/g, " ").replace(/\s+/g, " ").trim();
  text = text.split(/，|,/)?.[0];
  return text?.trim();
}
async function category(inReq, _outResp) {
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
async function search(inReq, _outResp) {
  const url = await getUrlCache(inReq.server);
  const count = await getCountCache(inReq.server);
  const channelUsername = await getChannelUsernameCache(inReq.server);
  const pic = await getPicCache(inReq.server);
  const channelNameMap = await getChannelNameMapCache(inReq.server);
  const wd = inReq.body.wd;
  const limit = Number(count);
  const limitNum = Number.isFinite(limit) ? Math.floor(limit) : 0;
  const useLimit = limitNum > 0;
  const searchUrl = new URL(url);
  searchUrl.searchParams.set("pic", String(pic));
  if (useLimit) {
    searchUrl.searchParams.set("count", String(limitNum));
  }
  searchUrl.searchParams.set("channelUsername", channelUsername);
  searchUrl.searchParams.set("keyword", wd || "");
  const res = await axios.get(searchUrl.toString());
  const messageMap = new Map();
  for (let item of res.data.results) {
    let [group, vodListStr] = item.split("$$$");
    if (!vodListStr) continue;
    const vodList = vodListStr.split("##");
    for (let p = 0; p < vodList.length && (!useLimit || p <= limitNum); p++) {
      const [linkInfo, title] = vodList[p].split("$$");
      const [link, imgId] = linkInfo.split("@");
      const panInfo = getPanInfos().find((pan) => pan.validator(link));
      if (panInfo) {
        const cleanTitle = replaceTitle(title) || wd;
        const hasRealImage = !!imgId;
        const picUrl = hasRealImage ? /^https?:\/\//i.test(imgId) ? imgId : `${url}/down?id=${imgId}&channelUsername=${group}` : panInfo.pic;
        const messageKey = hasRealImage ? picUrl : link;
        if (!messageMap.has(messageKey)) {
          messageMap.set(messageKey, {
            links: [],
            panInfos: [],
            pic: picUrl,
            group,
            title: cleanTitle
          });
        }
        const entry = messageMap.get(messageKey);
        const cleanLink = link?.replace(/\s+/g, "");
        if (!entry.links.includes(cleanLink)) {
          entry.links.push(cleanLink);
          entry.panInfos.push(panInfo);
        }
      }
    }
  }
  const rs = [];
  for (const [key, entry] of messageMap.entries()) {
    const panNames = [...new Set(entry.panInfos.map((p) => p.name))].join("/");
    rs.push({
      vod_id: entry.links.join("|"),
      vod_name: entry.title,
      vod_pic: entry.pic,
      vod_remarks: `${panNames}:${getDisplayName(entry.group, channelNameMap)}`
    });
    if (entry.title && entry.links.length) {
      vodNameCache[entry.links.join("|")] = entry.title;
    }
  }
  return {
    page: 1,
    pagecount: 1,
    list: rs
  };
}
var tgsou_default = {
  meta: {
    key: "tgsou",
    name: "TG搜²",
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
  tgsou_default as default
};
