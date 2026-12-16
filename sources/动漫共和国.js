import {
  constants,
  createCipheriv,
  createDecipheriv,
  createHash,
  createPrivateKey,
  privateDecrypt,
  randomBytes,
  randomInt
} from "node:crypto";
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
var HOST = "http://bkbfdm.cenmo.fun";
var LIMIT = 24;
var PROTOCOL = { "authKey": "ziISjqkXPsGUMRNGyWigxDGtJbfTdcGv", "authIv": "WonrnVkxeIxDcFbv", "responseKey": "LS0tLS1CRUdJTiBSU0EgUFJJVkFURSBLRVktLS0tLQpNSUlFb1FJQkFBS0NBUUVBdmJIZ1RDN0M1RGNwc2M3R1BEWnRENVo5cVFYb2hPYjVkRHZ5dDJBeGtGbk1ORlNzClRGcnZzdy81amtCUUVOb3hGbEhKTnVEL204c2l0TldUOGVDR0V0dE9xd0lqcWhUZkxMMDhhU2VRZUh3T3RqMWgKNHp0NE9hR3Breko1VlMyTVI0d0JiQWJzZDkraW1XR0J2aGQ0dG54a0VwU3ZNZEZtOEZ1MG9rV0xVc3MyODZHcwpwc1hQUTVUMHUrd3lFekw3Y2ZlOXFmRTJUbHNBalppQVZheVZpQ2o0bnVWRDBpVEVRWXVIT2lxK09mUDFiNElzCjUzcnZ5UkZBeU43Z3ZmdHhNOU9NYWlveHFkV0l5MWNHUU9iQnJGNnNKV2JZVytOUmt6enBlNHo1RkppeW5QK0wKck9RejM2dTVtRFN4NkxTcll3VXVvSlBSOWo4V2J3RXJ5cko1SFFJREFRQUJBb0lCQUJHeVlIeDYrRStXSGR1cQpzSys1WEI5U0tOTDE3Q1ZKN3dlNjkvL0hoNWd4NkcwUllTbVdhanBJU1QzT0hpb1VVUFFHR1VGM2FDRStxRFE2Cm9KeTJGNHYyemJZQ2N4VlE4U2taVm1Ody8zZGVDM2xRN0tyb1IyVUpBZXJya0lvenY1eUZJVFRVeUlhK1pFcnUKMzgyK0h0TFhjL2FQekhCWFdzVWRxUkppYm9jQXFPYUlSUDg5VHFQand0amhvbDBibGFBWnVCbG5KQVhUNHRWOAppditaeURabkJKRnpkUU5BNXk4NnBVakFVc3FoVnM5NUpVSENseXZTaGFBNHl5OUpJV3RWS3NzK1dMK1dBLzdSCm5ndTR3MmF5NW4wcXlUbHpoVjJoMlYxNGVjbjVDNjJvVVpNK1lseEQ5RDZvRmFidUN4clZVVUxaMzJ4WkM1RFQKTXNZd3dua0NnWUVBd3FRSGV3b1EwK0syM3BxY2gvV2xKaXFSZE5tUFdpMXk0WEkxSGNuTTZpQ2xBUlQ3YmlxTwpzR2pIcG1HS3NFNkI0N29lWEpleEVmVHVPWTA1OWFRRC95VGRoZktTZkRWd2pRUjVBQjlXeUlKeWNtOXl5TVUzCjcyOWRTbVhvVzZTbkVMZnNEVVB0c0xSVzZFOHJKOWx2OTVZQ1BPQ0QvcDVweHBoVzdxbXVSQk1DZ1lFQStYNnoKUUo5ZnZNWFlCckhVZ3VTY2lvS2grL215OGtlWmRia0VacVRMMUprS0ZOUXhGRzU2UWJ0ZzlRMm1oWXdrTmxxSQpDeVVBcmI1Sy94UXZIaTVOZ01jVjdQNEk3YnQxcW0yZFFVZmg2UEMyMVBkTmV5LzRaRnBXdnE4UXdkaXJvM1RjCmwweStWb0hvV1plUzNSYm0wMnN1MGtHUVJrL2JyZzNSc3JxSkZBOENnWUFTRjhWS1BxbEp5TzFPeS9oNCt2Q2IKRjZIbHhzTjRrbmozVS9KMERtb3A2VmJ0UHRJUWI0eE1BYkZ0V2V2V2I3WExRV1hKSGFDc0ZxUitYUTVpTXhqYwpBc1ZFeWtPcm9Cd1NQN1F2dXJvS2NYWEtCV29hRjVzWGVyYWxUOHZGbVF5ZWxUb3dFWHhxekppM2g0UnZjOXJnCm5PVWdXNDVwZ0xnOGFiVExBcUxjV1FLQmdRQzRpWWhZTWdtRC9Pb04rWlp2d2x3dTd2U1ZCVm5nYmlrSnMvR1gKWWlrSmRMREtPekNhSmlUelhYOFhnaU03QUM4QXJQR1hIS1ZsM1N4bmd5eGVyR3pTNVc1SVBwV29FVkcwM3lMRApXRUcySStWM20vdUpOREFMT2U2VFY3V1RTNG1ZZXlWMkcyTmxaT3pRNTVYUFJkTXhhVVBXYkh3a0pZa2RNa2Q2ClpSSmk3UUovUnRZZUZVYW5nU053Z09lUjZPMG0vQXNjRFRkVVZJZGlZeVhmSjg3OVR3QVpzK3Y4bXRxQU0wbjcKb1phVTVkSFhMRWVlSElZL2pDSWZNVlJ6WXJhUkdVVy9NS0xLQTNXUk9YNS9kczFKT2VBdktoS3ZPK0gzNTZ1YQorbFQzMDZhL0QxVGpjUXhlRXl1MkpVRkJpS0NKWWJvazkvK2FnaW8wSHZoa3BDQWtudz09Ci0tLS0tRU5EIFJTQSBQUklWQVRFIEtFWS0tLS0tCg==" };
var responseKey;
var channelCache;
var fail = (message) => new Error("动漫共和国：" + message);
var md5 = (text) => createHash("md5").update(text).digest("hex");
var nonce = (length) => randomBytes(length).toString("hex").slice(0, length);
var positiveInt = (value, fallback = 1) => {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : fallback;
};
var label = (value) => String(value ?? "").replace(/[$#]/g, " ").trim();
var httpUrl = (value) => {
  try {
    const url = new URL(String(value));
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
};
function aesEncrypt(text, key, iv) {
  const cipher = createCipheriv(`aes-${Buffer.byteLength(key) * 8}-cbc`, Buffer.from(key), Buffer.from(iv));
  return Buffer.concat([cipher.update(text, "utf8"), cipher.final()]).toString("base64");
}
function aesDecrypt(text, key, iv) {
  const decipher = createDecipheriv(`aes-${Buffer.byteLength(key) * 8}-cbc`, Buffer.from(key), Buffer.from(iv));
  return Buffer.concat([decipher.update(Buffer.from(text, "base64")), decipher.final()]).toString("utf8");
}
function decodeApiResponse(data, key) {
  if (data && typeof data === "object" && !Buffer.isBuffer(data)) return data;
  const text = String(data ?? "").trim();
  try {
    return JSON.parse(text);
  } catch {
  }
  try {
    const parts = text.split(".");
    if (parts.length !== 2 || parts.some((part) => !/^[A-Za-z0-9+/]+={0,2}$/.test(part))) throw fail("无效密文");
    const rsaKey = key || (responseKey ||= createPrivateKey(Buffer.from(PROTOCOL.responseKey, "base64")));
    const block = privateDecrypt({ key: rsaKey, padding: constants.RSA_NO_PADDING }, Buffer.from(parts[0], "base64"));
    const end = block.indexOf(0, 2);
    if (block[0] !== 0 || block[1] !== 2 || end < 10 || block.length - end - 1 !== 16) throw fail("无效密文");
    const aesKey = block.subarray(end + 1);
    return JSON.parse(aesDecrypt(parts[1], aesKey, Buffer.from(aesKey).reverse()));
  } catch {
    throw fail("接口响应解密失败，请检查源版本");
  }
}
async function api(route, params = {}) {
  const url = new URL(route, HOST);
  for (const [key, value] of Object.entries(params)) {
    if (value !== void 0 && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  const ts = String(Date.now());
  const identity = Buffer.from(`0.1.0-${ts}-3-1.0.0-win32`).toString("base64");
  let response;
  try {
    response = await req_default.get(url.href, {
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "x-version": "2024-09-24",
        appid: "4150439554430627",
        system: "3",
        requrl: HOST,
        ts,
        authentication: aesEncrypt(identity, PROTOCOL.authKey, PROTOCOL.authIv)
      },
      timeout: 15e3,
      maxContentLength: 4 * 1024 * 1024,
      maxRedirects: 0,
      responseType: "text",
      validateStatus: () => true
    });
  } catch {
    throw fail("接口请求失败，请检查网络");
  }
  if (response.status !== 200) throw fail(`接口返回 HTTP ${response.status}`);
  const payload = decodeApiResponse(response.data);
  if (Number(payload?.code) !== 2e4) {
    throw fail(`接口请求未成功（code ${Number(payload?.code) || 0}）`);
  }
  return payload.data;
}
function vod(item) {
  if (!item?.id || !item.name) return null;
  return {
    vod_id: String(item.id),
    vod_name: String(item.name),
    vod_pic: httpUrl(item.pic),
    vod_remarks: String(item.continu || "")
  };
}
function pageResult(data, page, limit) {
  const list = (Array.isArray(data?.items) ? data.items : []).map(vod).filter(Boolean);
  const total = Math.max(0, Number(data?.total) || 0);
  return { page, pagecount: Math.max(1, Math.ceil(total / limit)), limit, total, list };
}
async function channels() {
  if (channelCache?.expires > Date.now()) return channelCache.value;
  const value = await api("/pc/channel", { "top-level": true });
  if (!Array.isArray(value)) throw fail("分类数据格式异常");
  channelCache = { value, expires: Date.now() + 30 * 60 * 1e3 };
  return value;
}
async function home() {
  const data = await channels();
  const filters = {};
  for (const item of data) {
    filters[String(item.id)] = [["type", "types", "类型"], ["area", "areas", "地区"], ["year", "years", "年份"]].flatMap(([key, field, name]) => {
      const values = [...new Set((Array.isArray(item[field]) ? item[field] : []).map((value) => String(value).trim()).filter(Boolean))];
      return values.length ? [{ key, name, init: "", value: [{ n: "全部", v: "" }, ...values.map((value) => ({ n: value, v: value }))] }] : [];
    });
    filters[String(item.id)].push({
      key: "sort",
      name: "排序",
      init: "default",
      value: [
        { n: "综合排序", v: "default" },
        { n: "最新上线", v: "addtime" },
        { n: "热度最高", v: "hits" },
        { n: "最好评", v: "gold" },
        { n: "最多播放", v: "weight" }
      ]
    });
  }
  return { class: data.map((item) => ({ type_id: String(item.id), type_name: item.name })), filters };
}
async function category(request) {
  const body = request.body || {};
  const filters = body.filters || body.extend || body.ext || {};
  const page = positiveInt(body.page);
  return pageResult(await api("/pc/video/list", {
    channel: body.id || "20",
    page,
    limit: LIMIT,
    type: filters.type || filters.class,
    area: filters.area,
    year: filters.year,
    sort: filters.sort || "default"
  }), page, LIMIT);
}
async function search(request) {
  const body = request.body || {};
  const keyword = String(body.wd || "").trim();
  const page = positiveInt(body.page);
  if (!keyword) return pageResult({}, page, LIMIT);
  return pageResult(await api("/pc/video/search", { key: keyword, page, limit: LIMIT }), page, LIMIT);
}
async function detail(request) {
  const ids = Array.isArray(request.body?.id) ? request.body.id : [request.body?.id];
  const list = [];
  for (const rawId of ids) {
    const id = String(rawId || "");
    if (!/^\d+$/.test(id)) continue;
    const data = await api("/pc/video/detail", { id });
    const item = vod(data);
    if (!item) continue;
    const names = [];
    const urls = [];
    for (const line of Array.isArray(data.parts) ? data.parts : []) {
      if (!line.play || !Array.isArray(line.part)) continue;
      const episodes = line.part.filter((part) => typeof part === "string" && part.trim()).map((part) => {
        const payload = Buffer.from(JSON.stringify({ id, play: line.play, part })).toString("base64url");
        return label(part) + "$dmghg:" + payload;
      });
      if (!episodes.length) continue;
      names.push(label(line.play_zh || line.play));
      urls.push(episodes.join("#"));
    }
    list.push({
      ...item,
      vod_year: String(data.year || ""),
      vod_area: String(data.area || ""),
      type_name: String(data.type || ""),
      vod_actor: String(data.actor || ""),
      vod_director: String(data.director || ""),
      vod_content: String(data.content || ""),
      vod_play_from: names.join("$$$"),
      vod_play_url: urls.join("$$$")
    });
  }
  return { list };
}
function luaString(text, name) {
  const match = text.match(new RegExp("\\b" + name + '\\s*=\\s*"([^"\\r\\n]*)"'));
  if (!match) throw fail("播放规则缺少参数 " + name);
  return match[1];
}
function luaBlock(text, name) {
  const match = text.match(new RegExp("\\b" + name + "\\s*=\\s*\\{([\\s\\S]*?)\\}"));
  if (!match) throw fail("播放规则缺少配置 " + name);
  return match[1];
}
function luaNumber(text, name, fallback) {
  const match = text.match(new RegExp("\\b" + name + "\\s*=\\s*(\\d+)"));
  return match ? positiveInt(match[1], fallback) : fallback;
}
function luaStrings(text, name) {
  return [...luaBlock(text, name).matchAll(/"([^"\r\n]*)"/g)].map((match) => match[1]);
}
function rewriteMediaUrl(value, script) {
  const url = new URL(value);
  if (url.hostname.includes("anixx.r2")) throw fail("上游返回提示视频，当前线路不可用");
  const rules = script.match(/\bURL_REWRITE_RULES\s*=\s*\{([\s\S]*?)\n\s*\}/)?.[1] || "";
  for (const match of rules.matchAll(/\{\s*"([^"\r\n]+)"\s*,\s*"([^"\r\n]+)"\s*\}/g)) {
    if (url.hostname === match[1].replace(/%/g, "")) url.hostname = match[2];
  }
  for (const [pattern, field] of [
    [/^hwmov6\.a\.yximgs\.com$/, "RANDOM_DOMAINS"],
    [/^v[123]-ad\.video\.yximgs\.com$/, "YXIMGS_AD_VIDEO_DOMAINS"],
    [/^sns-video-default\.xhscdn\.com$/, "SNS_VIDEO_DOMAINS"]
  ]) {
    if (pattern.test(url.hostname)) {
      const candidates = luaStrings(script, field);
      if (candidates.length) url.hostname = candidates[0];
    }
  }
  return url.href;
}
async function resolvePlayback(entry) {
  const script = String(entry.parse || "");
  const source = String(entry.url || "").trim();
  if (!source) throw fail("该线路未提供播放地址，可能需要登录或会员");
  if (Number(entry.ps) === 0 && httpUrl(source)) {
    return [{ name: label(entry.resolution) || "默认", url: source, headers: entry.lua_header || {} }];
  }
  if (!script.includes("wrap_md5_id") || !script.includes("build_api_client_headers") || !/^(?:new-)?[a-f0-9]{32}$/i.test(source)) {
    throw fail("尚不支持此线路的播放解析规则");
  }
  const key = luaString(script, "MD5_AES_KEY");
  const iv = luaString(script, "MD5_AES_IV");
  if (Buffer.byteLength(key) !== 16 || Buffer.byteLength(iv) !== 16) throw fail("播放规则的 AES 参数无效");
  const signConfig = luaBlock(script, "API_AUTH_CONFIG");
  const headerConfig = luaBlock(script, "API_HEADER_AUTH");
  const path = "/" + luaString(signConfig, "PATH").replace(/^\/+|\/+$/g, "");
  const randomPrefix = String(randomInt(1e4)).padStart(4, "0");
  const reversed = source.replace(/^new-/, "").toLowerCase().split("").reverse().join("");
  const guard = md5([randomPrefix, reversed, key, iv].join(":")).slice(0, 2);
  const mediaId = aesEncrypt(randomPrefix + "-" + reversed.slice(0, 16) + guard + reversed.slice(16), key, iv);
  const now = Math.floor(Date.now() / 1e3);
  const expire = now + luaNumber(signConfig, "EXPIRE", 600);
  const rand = nonce(16);
  const signature = md5([path, expire, rand, "0", luaString(signConfig, "KEY")].join("-"));
  const sign = "sign=" + [expire, rand, "0", signature].join("-");
  const clientHeader = (secret, bindings, ttl) => {
    const random = nonce(20);
    const expiry = ttl ? now + ttl : 0;
    const fields = [path, mediaId, sign, ...expiry ? [expiry] : [], ...bindings, random, secret];
    return "v1:" + (expiry ? expiry + ":" : "") + random + ":" + md5(fields.join("|"));
  };
  const auth = clientHeader(luaString(headerConfig, "KEY"), [], luaNumber(headerConfig, "EXPIRE", 600));
  const proof = clientHeader(luaString(headerConfig, "EXTRA_KEY"), [auth]);
  const check = clientHeader(luaString(headerConfig, "CHECK_KEY"), [auth, proof]);
  const url = httpUrl(luaString(script, "API_ENDPOINT") + encodeURIComponent(mediaId) + "&" + sign);
  if (!url) throw fail("播放解析地址无效");
  let response;
  try {
    response = await req_default.get(url, {
      headers: {
        Accept: "*/*",
        [luaString(headerConfig, "HEADER")]: auth,
        [luaString(headerConfig, "EXTRA_HEADER")]: proof,
        [luaString(headerConfig, "PROBE_HEADER")]: luaString(headerConfig, "PROBE_KEY"),
        [luaString(headerConfig, "CHECK_HEADER")]: check
      },
      timeout: 15e3,
      maxContentLength: 1024 * 1024,
      maxRedirects: 0,
      validateStatus: () => true
    });
  } catch {
    throw fail("播放解析请求失败，请稍后重试");
  }
  let payload = response.data;
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch {
      throw fail("播放解析响应格式异常");
    }
  }
  if (response.status !== 200 || Number(payload?.code) !== 0 || !Array.isArray(payload.data?.playAddr)) {
    throw fail("上游未返回可播放的媒体地址");
  }
  const decodeField = (value) => {
    try {
      return aesDecrypt(value, iv, key) || value;
    } catch {
      return value;
    }
  };
  const results = [];
  let lastError;
  for (const item of payload.data.playAddr) {
    try {
      if (typeof item?.m3u8FileDomain !== "string" || typeof item.addr !== "string") throw fail("媒体地址字段缺失");
      const raw = decodeField(item.m3u8FileDomain) + decodeField(item.addr);
      if (!httpUrl(raw)) throw fail("媒体地址格式异常");
      results.push({ name: label([item.desc, item.title].filter(Boolean).join(" ")) || "默认", url: rewriteMediaUrl(raw, script), headers: { "User-Agent": "" } });
    } catch (error) {
      lastError = error;
    }
  }
  if (!results.length) throw lastError || fail("上游未返回可播放的媒体地址");
  return results;
}
async function play(request) {
  let payload;
  try {
    const id = String(request.body?.id || "");
    if (!id.startsWith("dmghg:") || id.length > 4096) throw fail("播放 ID 无效");
    payload = JSON.parse(Buffer.from(id.slice(6), "base64url").toString("utf8"));
    if (!/^\d+$/.test(payload.id) || typeof payload.play !== "string" || !payload.play || typeof payload.part !== "string" || !payload.part) throw fail("播放 ID 无效");
  } catch {
    throw fail("播放 ID 无效，请重新打开详情");
  }
  const data = await api("/pc/video/play", { id: payload.id, play: payload.play, part: payload.part });
  const results = [];
  let lastError;
  for (const entry of Array.isArray(data) ? data : []) {
    try {
      results.push(...await resolvePlayback(entry));
    } catch (error) {
      lastError = error;
    }
  }
  const unique = results.filter((item, index) => results.findIndex((other) => other.url === item.url) === index);
  if (!unique.length) throw lastError || fail("此剧集暂无可用线路");
  return {
    parse: 0,
    url: unique.length === 1 ? unique[0].url : unique.flatMap((item) => [item.name, item.url]),
    header: unique[0].headers
  };
}
var dmghg_default = {
  meta: { key: "dmghg", name: "动漫共和国", type: 3 },
  api: async (fastify) => {
    fastify.post("/init", async () => {
      channelCache = void 0;
      return {};
    });
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/search", search);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
  }
};
export {
  decodeApiResponse,
  dmghg_default as default,
  resolvePlayback
};
