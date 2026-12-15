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
var ORIGIN = "http://43.248.128.122:578";
var KEY = "mino";
var NAME = "MiNO";
var APP_KEY = "ak_c5b2dd1ce3b6764fb62af893120c7b43";
var PACKAGE = "com.yize.yzqns.cn";
var VERSION = "1.0.23";
var CERT_SHA256 = "9d3f7bad0e160dd63437a1d3267ae87c426700e376d505809e1055bba42c15e9";
var ROOT_PUBLIC_KEY = "fuo4aVfuy0aFpRTFiLPjzIMS3BM11t2IZ/JTitEkwk4=";
var UA = "okhttp/4.12.0";
var PAGE_SIZE = 20;
var AUTH_CODES = new Set([4600, 4601, 4602, 4603, 4604, 4605, 4606, 4609]);
var HEADERS = {
  "User-Agent": UA,
  "X-Version-Code": "23",
  "app-os": "android",
  "app-api-verify-sign": CERT_SHA256.toUpperCase(),
  "X-Device-Risk": "0",
  "Content-Type": "application/json; charset=utf-8"
};
var FILTERS = [
  ["class", "classes", "类型"],
  ["area", "areas", "地区"],
  ["lang", "langs", "语言"],
  ["year", "years", "年份"],
  ["sort", "sorts", "排序"]
];
var text = (value) => String(value ?? "").trim();
var positiveId = (value) => /^[1-9]\d*$/.test(text(value)) ? text(value) : "";
var pageNumber = (body) => Math.max(1, Number.parseInt(body.page ?? body.pg, 10) || 1);
var label = (value) => text(value).replace(/\$/g, "＄").replace(/#/g, "＃");
function failure(message, retryable = false) {
  return Object.assign(new Error("MiNO：" + message), { retryable });
}
function publicKey(raw) {
  const bytes = Buffer.from(raw, "base64");
  if (bytes.length !== 32) throw failure("验证公钥格式无效");
  return crypto.createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), bytes]), format: "der", type: "spki" });
}
function verifySigned(raw, keys, type) {
  const parts = text(raw).split(".");
  if (parts.length !== 2) throw failure("签名数据格式无效");
  const payload = Buffer.from(parts[0], "base64"), signature = Buffer.from(parts[1], "base64");
  if (signature.length !== 64 || !keys.some((key) => crypto.verify(null, payload, key, signature))) throw failure("签名校验失败");
  let value;
  try {
    value = JSON.parse(payload.toString("utf8"));
  } catch {
    throw failure("签名数据不是有效 JSON");
  }
  if (value.v !== 1 || value.typ !== type || value.app_key !== APP_KEY) throw failure("签名数据的应用绑定不符");
  return value;
}
function httpUrl(raw, base) {
  try {
    const url = new URL(raw, base);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}
function canonicalQuery(url) {
  const pairs = url.search.slice(1).split("&").map((part) => {
    const split = part.indexOf("=");
    return split < 0 ? [part, ""] : [part.slice(0, split), part.slice(split + 1)];
  });
  const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  return pairs.sort((a, b) => compare(a[0], b[0]) || compare(a[1], b[1])).map(([key, value]) => key ? key + "=" + value : "").join("&");
}
function mediaHeaders(...sources) {
  const result = { "User-Agent": UA };
  for (let source of sources) {
    if (typeof source === "string") {
      try {
        source = JSON.parse(source);
      } catch {
        continue;
      }
    }
    if (!source || typeof source !== "object" || Array.isArray(source)) continue;
    for (const [key, value] of Object.entries(source)) {
      if (!/^[!#$%&'*+.^_`|~0-9a-z-]+$/i.test(key) || typeof value !== "string" || /[\r\n]/.test(value)) continue;
      const old = Object.keys(result).find((name) => name.toLowerCase() === key.toLowerCase());
      if (old) delete result[old];
      result[key] = value;
    }
  }
  return result;
}
function playResult(url, header, parse) {
  if (new URL(url).hostname === "pcvideohwyun.titan.mgtv.com") {
    for (const key of Object.keys(header)) if (["referer", "user-agent"].includes(key.toLowerCase())) delete header[key];
    header["User-Agent"] = UA;
  }
  return { parse, url, header };
}
function buildFilters(data) {
  return FILTERS.flatMap(([key, property, name]) => {
    const values = (Array.isArray(data?.[property]) ? data[property] : []).map((value) => key === "sort" ? { n: text(value.label), v: text(value.value) } : { n: text(value), v: value === "全部" ? "" : text(value) });
    const unique = [...new Map(values.filter((value) => value.n).map((value) => [value.v, value])).values()];
    return unique.length ? [{ key, name, init: key === "sort" ? unique[0].v : "", value: unique }] : [];
  });
}
function video(item) {
  return Object.fromEntries([
    "vod_id",
    "vod_name",
    "vod_pic",
    "vod_remarks",
    "vod_content",
    "vod_year",
    "vod_area",
    "vod_lang",
    "vod_actor",
    "vod_director",
    "vod_class",
    "type_name"
  ].map((key) => [key, text(item?.[key])]));
}
function pageResult(data, page) {
  const pagination = data?.pagination || data || {};
  const list = (data?.videos || data?.hits || []).map(video).filter((item) => item.vod_id && item.vod_name);
  return {
    page: Number(pagination.page) || page,
    pagecount: Math.max(1, Number(pagination.total_pages) || 1),
    limit: Number(pagination.page_size || pagination.limit) || PAGE_SIZE,
    total: Number(pagination.total) || 0,
    list
  };
}
function episodes(line) {
  return text(line?.url).split("#").map((part, index) => {
    const split = part.indexOf("$");
    return { index, name: split >= 0 ? part.slice(0, split) : String(index + 1), token: split >= 0 ? part.slice(split + 1) : part };
  }).filter((item) => item.token);
}
function detailResult(info) {
  const groups = (Array.isArray(info?.vod_url_with_player) ? info.vod_url_with_player : []).flatMap((line) => {
    if (!text(line.code)) return [];
    const urls = episodes(line).map((episode) => {
      const id = Buffer.from(JSON.stringify({ v: 1, id: String(info.vod_id), line: text(line.code), ep: episode.index, name: episode.name })).toString("base64url");
      return label(episode.name) + "$mino:" + id;
    });
    return urls.length ? [{ name: label(line.name || line.code), urls }] : [];
  });
  return {
    ...video(info),
    vod_play_from: groups.map((group) => group.name).join("$$$"),
    vod_play_url: groups.map((group) => group.urls.join("#")).join("$$$")
  };
}
function playId(raw) {
  try {
    if (typeof raw !== "string" || !raw.startsWith("mino:") || raw.length > 16384) throw new Error();
    const value = JSON.parse(Buffer.from(raw.slice(5), "base64url").toString("utf8"));
    if (value.v !== 1 || !positiveId(value.id) || typeof value.line !== "string" || !value.line || !Number.isSafeInteger(value.ep) || value.ep < 0 || typeof value.name !== "string") throw new Error();
    return value;
  } catch {
    throw failure("播放 ID 无效，请重新打开详情");
  }
}
function createClient(http2, rootKey, now) {
  const root = publicKey(rootKey), deviceId = crypto.randomUUID();
  let session = null, pending = null;
  async function json(url, options = {}) {
    let response;
    try {
      response = await http2.request({
        url,
        timeout: 15e3,
        maxContentLength: 8 * 1024 * 1024,
        maxRedirects: 0,
        validateStatus: () => true,
        ...options
      });
    } catch {
      throw failure("网络请求失败");
    }
    if (response.status < 200 || response.status >= 300) throw failure("请求失败（HTTP " + response.status + "）", [401, 403].includes(response.status));
    let data = response.data;
    if (typeof data === "string") {
      try {
        data = JSON.parse(data);
      } catch {
      }
    }
    return data;
  }
  async function handshake() {
    const ecdh = crypto.createECDH("prime256v1");
    ecdh.generateKeys();
    const envelope = await json(ORIGIN + "/api/v1/security/init", { method: "POST", headers: HEADERS, data: JSON.stringify({
      platform: "android",
      version: VERSION,
      device_id: deviceId,
      client_pub: ecdh.getPublicKey().toString("base64"),
      so_version: 23
    }) });
    if (Number(envelope?.code) !== 1) throw failure("匿名会话初始化失败");
    const data = envelope.data, received = now(), serverTime = Number(data?.server_time);
    if (!data?.session_id || !Number.isFinite(serverTime) || !(Number(data.expires_in) > 0)) throw failure("会话响应无效");
    const cert = verifySigned(data.license_cert, [root], "backend_cert");
    const serverExpires = cert.not_after + 86400, wallExpires = cert.not_after + 345600;
    if (!Number.isSafeInteger(cert.not_after) || serverTime > serverExpires || Math.floor(received / 1e3) > wallExpires) throw failure("服务证书已超过有效宽限期或时间无效");
    if (!cert.domains?.includes(new URL(ORIGIN).hostname) || !cert.android?.some((app) => app.package === PACKAGE && text(app.cert_sha256).toLowerCase() === CERT_SHA256)) throw failure("服务证书的域名或应用绑定不符");
    if (!Array.isArray(cert.backend_pubkeys) || !cert.backend_pubkeys.length) throw failure("服务证书缺少票据验证公钥");
    let secret;
    try {
      secret = ecdh.computeSecret(Buffer.from(data.server_pub, "base64"));
    } catch {
      throw failure("会话公钥无效");
    }
    return {
      id: data.session_id,
      deviceId,
      offset: serverTime * 1e3 - received,
      expires: Math.min(
        received + Number(data.expires_in) * 1e3,
        received + (serverExpires - serverTime) * 1e3,
        wallExpires * 1e3
      ),
      signKey: Buffer.from(crypto.hkdfSync("sha256", secret, data.session_id, "bwv/apisec/ecdh-signkey/v1", 32)),
      bodyKey: Buffer.from(crypto.hkdfSync("sha256", secret, data.session_id, "bwv/apisec/ecdh-bodykey/v1", 32)),
      backendKeys: cert.backend_pubkeys.map(publicKey)
    };
  }
  async function ensureSession() {
    if (session && session.expires > now() + 3e4) return session;
    if (!pending) pending = handshake().then((value) => session = value).finally(() => {
      pending = null;
    });
    return pending;
  }
  async function call(path, params) {
    const url = new URL(path, ORIGIN);
    if (url.origin !== ORIGIN || !url.pathname.startsWith("/api/v1/")) throw failure("拒绝向外部地址发送会话签名");
    for (let attempt = 0; attempt < 2; attempt++) {
      const current = await ensureSession();
      try {
        const method = params ? "POST" : "GET", timestamp = String(Math.floor((now() + current.offset) / 1e3));
        const body = params ? JSON.stringify({ ...params, ver: VERSION, osType: 2, sysVer: "13", version_code: 23, device_id: deviceId, time: timestamp }) : "";
        const hash = crypto.createHash("sha256").update(body).digest("hex"), nonce = crypto.randomBytes(16).toString("hex");
        const canonical = [method, url.pathname, canonicalQuery(url), hash, timestamp, nonce, deviceId, current.id, VERSION].join("\n");
        const envelope = await json(url.href, { method, ...body ? { data: body } : {}, headers: {
          ...HEADERS,
          "X-Session-Id": current.id,
          "X-Timestamp": timestamp,
          "X-Nonce": nonce,
          "X-Sign": crypto.createHmac("sha256", current.signKey).update(canonical).digest("hex"),
          "X-Body-Sha256": hash,
          "X-App-Version": VERSION,
          "X-Device-Id": deviceId
        } });
        const code = Number(envelope?.code);
        if (code !== 1 && code !== 200) throw failure("接口返回错误（" + (Number.isFinite(code) ? code : "无效响应") + "）", AUTH_CODES.has(code));
        let data = code === 200 ? envelope : envelope.data;
        if (data?.enc) {
          try {
            const bytes = Buffer.from(data.payload, "base64");
            const decipher = crypto.createDecipheriv("aes-256-gcm", current.bodyKey, bytes.subarray(0, 12));
            decipher.setAuthTag(bytes.subarray(-16));
            data = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]).toString("utf8"));
          } catch {
            throw failure("响应解密校验失败");
          }
        }
        return { data, session: current };
      } catch (error) {
        if (!error.retryable || attempt) throw error;
        if (session === current) session = null;
      }
    }
  }
  return { init: ensureSession, call, json, now };
}
async function resolvePlay(client, rawId) {
  const id = playId(rawId);
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: detail } = await client.call("/api/v1/video/detail?id=" + id.id);
    const line = detail?.vod_info?.vod_url_with_player?.find((item) => text(item.code) === id.line);
    if (!line) throw failure("该线路已失效，请刷新详情");
    const items = episodes(line);
    let episode = items.find((item) => item.index === id.ep && item.name === id.name);
    if (!episode) {
      const matches = items.filter((item) => item.name === id.name);
      if (matches.length === 1) episode = matches[0];
    }
    if (!episode) throw failure("该剧集已变更，请刷新详情");
    let data = { ...line, url: episode.token };
    if (episode.token.startsWith("tk:")) {
      const result = await client.call("/api/v1/vod/ticket", { token: episode.token });
      const ticket = verifySigned(result.data?.ticket, result.session.backendKeys, "play_ticket");
      if (ticket.token !== episode.token || ticket.device_id !== result.session.deviceId || String(ticket.vod_id) !== id.id || ticket.ep !== episode.index || String(ticket.data?.vod_id) !== id.id || ticket.data?.ep_index !== episode.index) throw failure("播放票据的影片、剧集或设备绑定不符");
      const time = (client.now() + result.session.offset) / 1e3;
      if (!Number.isFinite(ticket.iat) || !Number.isFinite(ticket.exp) || ticket.iat > time + 60) throw failure("播放票据时间无效");
      if (ticket.exp <= time) {
        if (!attempt) continue;
        throw failure("播放票据已过期，请重试");
      }
      data = { ...line, ...ticket.data };
    }
    if (Number(data.parse_secret) === 1) throw failure("该线路需要尚未支持的加密解析");
    let url = httpUrl(data.url), header = mediaHeaders(data.header, data.headers);
    if (data.parse_api) {
      const parser = httpUrl(text(data.parse_api) + encodeURIComponent(data.url), ORIGIN);
      if (!parser) throw failure("解析入口无效");
      const internal = new URL(parser).origin === ORIGIN;
      const result = internal ? (await client.call(parser)).data : await client.json(parser, { headers: { "User-Agent": UA }, maxRedirects: 3 });
      if (typeof result === "string" && /<html|<!doctype/i.test(result)) return { parse: 1, url: parser, header: { "User-Agent": UA } };
      if (Number(result?.code) !== 200 || Number(result?.encryption) === 1 || !httpUrl(result?.url)) throw failure("该线路解析失败");
      url = httpUrl(result.url);
      header = mediaHeaders(header, result.header, result.headers);
      return playResult(url, header, 0);
    }
    if (!url) throw failure("该线路没有可用媒体地址");
    return playResult(url, header, /\.(?:m3u8|mp4|mkv|flv|mpd|ts)(?:[?#]|$)/i.test(url) ? 0 : 1);
  }
}
function createMinoSpider({ http: http2 = req_default, rootKey = ROOT_PUBLIC_KEY, now = () => Date.now() } = {}) {
  return {
    meta: { key: KEY, name: NAME, type: 3 },
    api: async (fastify) => {
      const client = createClient(http2, rootKey, now), filters = new Map();
      let metadata = null, metadataExpires = 0;
      async function getClasses() {
        if (metadata && metadataExpires > now()) return metadata;
        const { data } = await client.call("/api/v1/search/types");
        if (!Array.isArray(data)) throw failure("分类响应无效");
        metadata = data.filter((item) => positiveId(item.type_id) && text(item.type_name)).map((item) => ({ type_id: String(item.type_id), type_name: text(item.type_name) }));
        metadataExpires = now() + 3e5;
        return metadata;
      }
      async function getFilters(id) {
        const cached = filters.get(id);
        if (cached && cached.expires > now()) return cached.value;
        const value = buildFilters((await client.call("/api/v1/category/filters?type_id=" + id)).data);
        filters.set(id, { value, expires: now() + 3e5 });
        return value;
      }
      fastify.post("/init", async () => {
        await client.init();
        return {};
      });
      fastify.post("/home", async (request) => {
        const classes = await getClasses(), output = {}, pending = [];
        await Promise.all(classes.map(async (item) => {
          if (request.body?.deferFilters === true && !(filters.get(item.type_id)?.expires > now())) {
            output[item.type_id] = [{ key: "class", name: "类型", init: "", value: [{ n: "全部", v: "" }] }];
            pending.push(item.type_id);
          } else {
            try {
              output[item.type_id] = await getFilters(item.type_id);
            } catch {
            }
          }
        }));
        return { class: classes, filters: output, ...pending.length ? { filters_pending: pending } : {} };
      });
      fastify.post("/filters", async (request) => {
        const id = positiveId(request.body?.id ?? request.body?.tid);
        return { filters: id && (await getClasses()).some((item) => item.type_id === id) ? await getFilters(id) : [] };
      });
      fastify.post("/category", async (request) => {
        const body = request.body || {}, id = positiveId(body.id ?? body.tid), page = pageNumber(body);
        if (!id) return pageResult({}, page);
        const filter = body.filters || body.extend || {}, params = new URLSearchParams({ type_id: id, page: String(page), page_size: String(PAGE_SIZE) });
        for (const [key] of FILTERS) if (filter[key]) params.set(key, text(filter[key]));
        return pageResult((await client.call("/api/v1/category/videos?" + params)).data, page);
      });
      fastify.post("/search", async (request) => {
        const body = request.body || {}, page = pageNumber(body), keyword = text(body.wd ?? body.keyword);
        if (!keyword) return pageResult({}, page);
        const params = new URLSearchParams({ wd: keyword, page: String(page), page_size: String(PAGE_SIZE) });
        return pageResult((await client.call("/api/v1/search?" + params)).data, page);
      });
      fastify.post("/detail", async (request) => {
        const ids = [...new Set((Array.isArray(request.body?.id) ? request.body.id : [request.body?.id]).map(positiveId).filter(Boolean))];
        const list = await Promise.all(ids.map(async (id) => detailResult((await client.call("/api/v1/video/detail?id=" + id)).data?.vod_info)));
        return { list: list.filter((item) => item.vod_id && item.vod_name) };
      });
      fastify.post("/play", (request) => resolvePlay(client, request.body?.id));
    }
  };
}
var spider = createMinoSpider();
var mino_default = {
  meta: { key: KEY, name: NAME, type: 3 },
  api: spider.api
};
export {
  createMinoSpider,
  mino_default as default
};
