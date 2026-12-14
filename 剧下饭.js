import crypto from "node:crypto";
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
var HOSTS = [
  "http://manian.juxiafan.com",
  "http://195.225.24.128:6213",
  "http://jugaoqing.com",
  "http://jumianfei.com",
  "http://juyongjiu.com",
  "http://kuailezhuiju2.com",
  "http://zhuiju666.com",
  "http://194.147.100.155:7744"
];
var SIGN_KEY = "kZ6fT8oF6oM8eX6lF7eH2rJ3pW7gW0kC";
var UA = "okhttp/4.12.0";
var LIVE_TYPE = "22023";
var text = (value) => String(value ?? "");
var label = (value) => text(value).replace(/[$#]/g, "_").trim();
var pageNumber = (value) => Math.max(1, Number.parseInt(value, 10) || 1);
var httpUrl = (value) => /^https?:\/\//i.test(text(value));
var mediaUrl = (value) => /\.(?:m3u8|mp4|mkv|flv|mpd)(?:[?#]|$)/i.test(text(value));
var quotePlus = (value) => encodeURIComponent(text(value)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`).replace(/%20/g, "+");
function signedBody(params, form = false, timestamp = Math.floor(Date.now() / 1e3)) {
  const values = { ...params, timestamp: String(timestamp) };
  const entries = Object.keys(values).sort().map((key) => [key, values[key]]);
  const plain = entries.map(([key, value]) => `${key}=${form ? quotePlus(value) : text(value)}`).join("&");
  const cipher = crypto.createCipheriv("aes-256-ecb", Buffer.from(SIGN_KEY), null);
  const signature = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]).toString("base64");
  return form ? `${plain}&datasign=${quotePlus(signature)}` : { ...Object.fromEntries(entries), datasign: signature };
}
function listResult(data, page, sort = false) {
  const list = (Array.isArray(data?.list) ? data.list : []).filter((v) => v?.id).map((v) => ({
    vod_id: text(v.id),
    vod_name: text(v.name),
    vod_pic: text(v.videoPic),
    vod_remarks: text(v.remarks)
  }));
  if (sort) list.sort((a, b) => Number(b.vod_id) - Number(a.vod_id));
  return {
    page,
    pagecount: Math.max(page, Number(data?.totalPage) || 1),
    limit: Number(data?.limit) || 40,
    total: Number(data?.totalCount) || list.length,
    list
  };
}
function buildDetail(data, id) {
  const names = new Map(), groups = [];
  for (const source of data.playerSource || []) {
    const name = label(source.sourceName || "剧下饭");
    const count = (names.get(name) || 0) + 1;
    names.set(name, count);
    const episodes = (source.episodes || []).map((ep, index) => {
      if (!ep?.playerCode) return null;
      const payload = { code: text(ep.playerCode), source: text(source.sourceCode), parseUrl: text(source.parseUrl) };
      return `${label(ep.episodeName) || `第${index + 1}集`}$${Buffer.from(JSON.stringify(payload)).toString("base64url")}`;
    }).filter(Boolean);
    if (episodes.length) groups.push({ name: count > 1 ? `${name}${count}` : name, episodes });
  }
  return {
    vod_id: text(data.id || id),
    vod_name: text(data.name),
    vod_pic: text(data.videoPic),
    vod_actor: text(data.actor),
    vod_director: text(data.director),
    vod_remarks: text(data.remarks),
    vod_content: text(data.content),
    vod_year: text(data.year),
    vod_area: text(data.area),
    vod_play_from: groups.map((g) => g.name).join("$$$"),
    vod_play_url: groups.map((g) => g.episodes.join("#")).join("$$$")
  };
}
var juxiafan_default = {
  meta: { key: "juxiafan", name: "剧下饭", type: 3 },
  api: async (fastify) => {
    let host = HOSTS[0];
    const request = async (path, params, form = false, method = "post") => {
      const body = params === void 0 ? void 0 : signedBody(params, form);
      const options = { headers: {
        "User-Agent": UA,
        "Content-Type": params === void 0 ? false : form ? "application/x-www-form-urlencoded" : "application/json;charset=UTF-8"
      }, timeout: 4e3 };
      for (const candidate of [host, ...HOSTS.filter((value) => value !== host)]) {
        try {
          const response = method === "get" ? await req_default.get(candidate + path, options) : await req_default.post(candidate + path, body, options);
          const data = typeof response.data === "string" ? JSON.parse(response.data) : response.data;
          if (!data || data.code === void 0) continue;
          if (Number(data.code) !== 200) throw Object.assign(new Error("剧下饭上游拒绝请求"), { business: true });
          host = candidate;
          return data.data;
        } catch (error) {
          if (error.business) throw error;
        }
      }
      throw new Error("剧下饭上游暂不可用");
    };
    fastify.post("/init", async () => ({}));
    fastify.post("/home", async () => {
      const data = await request("/api/v1/video/classifies");
      const classes = (Array.isArray(data) ? data : []).filter((v) => v?.id && v.name).map((v) => ({ type_id: text(v.id), type_name: text(v.name) })).sort((a, b) => Number(a.type_id) - Number(b.type_id));
      if (!classes.some((v) => v.type_id === LIVE_TYPE)) classes.push({ type_id: LIVE_TYPE, type_name: "直播" });
      return { class: classes, filters: {}, list: [] };
    });
    fastify.post("/category", async (inReq) => {
      const body = inReq.body || {}, page = pageNumber(body.page), id = text(body.id);
      if (!/^\d+$/.test(id)) return listResult({}, page);
      if (id === LIVE_TYPE) {
        const data = await request("/api/v1/video/liveVideo", void 0, false, "get");
        const result2 = listResult(data, 1);
        return { ...result2, pagecount: 1, limit: result2.list.length, total: result2.list.length };
      }
      const params = { typeId: Number(id), pageNum: page };
      const result = listResult(await request("/api/v1/video/index", params), page);
      if (result.list.length >= 10) return result;
      return listResult(await request("/api/v1/video/search", { ...params, keyword: "" }), page, true);
    });
    fastify.post("/search", async (inReq) => {
      const body = inReq.body || {}, page = pageNumber(body.page);
      let keyword = text(body.wd).trim().replace(/^["']+|["']+$/g, "");
      try {
        keyword = decodeURIComponent(keyword);
      } catch {
      }
      keyword = keyword.replace(/\\u([\da-f]{4})/gi, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
      if (!keyword) return listResult({}, page);
      return listResult(await request("/api/v1/video/search", { keyword, pageNum: page }), page, true);
    });
    fastify.post("/detail", async (inReq) => {
      const id = text(inReq.body?.id);
      if (!/^\d+$/.test(id)) return { list: [] };
      const data = await request("/api/v1/video/videoDetails", { id }, true);
      return { list: data?.id ? [buildDetail(data, id)] : [] };
    });
    fastify.post("/play", async (inReq) => {
      const id = text(inReq.body?.id), header = { "User-Agent": UA };
      if (httpUrl(id)) return { parse: mediaUrl(id) ? 0 : 1, url: id, header };
      let payload;
      try {
        payload = JSON.parse(Buffer.from(id, "base64url").toString());
      } catch {
        return { parse: 0, url: "", msg: "无效播放 ID" };
      }
      if (!payload?.code) return { parse: 0, url: "", msg: "缺少播放 ID" };
      const code = text(payload.code);
      if (payload.source === "huya") header.Referer = "https://www.huya.com/";
      if (httpUrl(payload.parseUrl)) {
        try {
          const { data } = await req_default.get(payload.parseUrl + code, { headers: header, timeout: 1e4 });
          const parsed = typeof data === "string" ? JSON.parse(data) : data;
          if (httpUrl(parsed?.url)) return { parse: 0, url: parsed.url, header: { ...header, ...parsed.header || parsed.headers || {} } };
        } catch {
        }
      }
      if (payload.source && !httpUrl(code)) {
        try {
          const data = await request("/api/v1/player/analysisUrl", { from: text(payload.source), code }, true);
          const url = typeof data === "string" ? data : data?.url;
          if (httpUrl(url)) return { parse: 0, url, header: { ...header, ...data?.header || data?.headers || {} } };
        } catch {
        }
      }
      if (httpUrl(code)) return { parse: mediaUrl(code) ? 0 : 1, url: code, header };
      return { parse: 0, url: "", msg: "当前线路解析失败，请选择其他线路" };
    });
  }
};
export {
  buildDetail,
  juxiafan_default as default,
  signedBody
};
