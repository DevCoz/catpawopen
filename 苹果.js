import crypto from "node:crypto";
import axios from "axios";
var APP_NAME = "小苹果影视";
var PACKAGE_NAME = "com.hhkxxl.xcydzkj";
var VERSION = "1.0.0.8";
var VERSION_CODE = "1008";
var SITE_URLS = [
  "https://xpgandroid01-1372779881.cos.ap-guangzhou.myqcloud.com/app_xpg_android.txt",
  "https://xpgandroid02-1372779881.cos.ap-hongkong.myqcloud.com/app_xpg_android.txt",
  "https://xpgandroid03-1372779881.cos.ap-beijing.myqcloud.com/app_xpg_android.txt",
  "https://xpgandroid04-1372779881.cos.ap-shanghai.myqcloud.com/app_xpg_android.txt",
  "https://xpgandroid05-1372779881-1372779881.cos.ap-chengdu.myqcloud.com/app_xpg_android.txt"
];
var BOOTSTRAP_PUBLIC_KEY = "MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCr8SzZhjYy+rsya1K09t8d2K50pWFoBkgUqMpKOiW+3IEVKd4eTdvg9RSOjQ82kypL6R9BnsmrS1V8s4PVDwjQbUtYhTPPC9Hz16qY7rpD6m0d2vr09/UpWQ5uOy9PR0QTrsioveZ+DIe9jc3C+zBCu/kZSY/R8stwJoiitki3gwIDAQAB";
var SIGN_KEY = "OC1A06E197EF10CF3F6058CA7A803B5E";
var CERTIFICATE = "3074B8EEC7FB7633C8E922DA21F22167######11A46E0A4C09009FBBEEA1ABAB26D03B98C8DB13";
var DERIVE_KEY = "11GK2we32144LO&hilUITB)FMd1khdaF";
var FAKE_PUBLIC_FIELD = 2;
var UA = "okhttp/3.12.11";
var PAGE_SIZE = 20;
var HOST_TTL = 10 * 60 * 1e3;
var KEY_TTL = 30 * 60 * 1e3;
var HOME_TTL = 5 * 60 * 1e3;
var CATEGORY_TTL = 60 * 1e3;
var RESULT_CACHE_LIMIT = 64;
var MAX_RESPONSE = 4 * 1024 * 1024;
var FILTER_FIELDS = [
  { key: "class", property: "movieClass", param: "vodClass", name: "类型" },
  { key: "area", property: "area", param: "vodArea", name: "地区" },
  { key: "lang", property: "lang", param: "vodLang", name: "语言" },
  { key: "year", property: "year", param: "vodYear", name: "年份" },
  { key: "extend_sort", property: "extendSort", param: "vodOrderBy", name: "排序" }
];
function aesEncrypt(value, key) {
  const cipher = crypto.createCipheriv("aes-" + Buffer.byteLength(key) * 8 + "-ecb", Buffer.from(key), null);
  return Buffer.concat([cipher.update(String(value), "utf8"), cipher.final()]).toString("base64");
}
function aesDecrypt(value, key) {
  const cipher = crypto.createDecipheriv("aes-" + Buffer.byteLength(key) * 8 + "-ecb", Buffer.from(key), null);
  return Buffer.concat([cipher.update(Buffer.from(value, "base64")), cipher.final()]).toString("utf8");
}
var encodedSafeCode = Buffer.from(aesEncrypt(CERTIFICATE + "~~~~~~" + PACKAGE_NAME + ">>>+++" + VERSION_CODE, DERIVE_KEY)).toString("base64");
var DATA_KEY = (encodedSafeCode.slice(0, 16) + encodedSafeCode.slice(-16)).toUpperCase();
function randomString(length) {
  const alphabet = "1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  let value = "";
  while (value.length < length - 1) {
    const letter = alphabet[crypto.randomInt(alphabet.length)];
    if (!value.includes(letter)) value += letter;
  }
  return value + "=";
}
function rsaEncrypt(value, publicKey) {
  const key = crypto.createPublicKey({ key: Buffer.from(publicKey, "base64"), format: "der", type: "spki" });
  return crypto.publicEncrypt({ key, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(String(value))).toString("base64");
}
function varint(value) {
  let number = BigInt(value);
  if (number < 0n) throw new Error("小苹果 Protobuf 整数不能为负数");
  const bytes = [];
  while (number >= 128n) {
    bytes.push(Number(number & 127n) | 128);
    number >>= 7n;
  }
  bytes.push(Number(number));
  return Buffer.from(bytes);
}
function encodeFields(fields) {
  return Buffer.concat(fields.map(([id, value]) => {
    if (typeof value === "number" || typeof value === "bigint") {
      return Buffer.concat([varint(id * 8), varint(value)]);
    }
    const bytes = Buffer.isBuffer(value) ? value : Buffer.from(String(value));
    return Buffer.concat([varint(id * 8 + 2), varint(bytes.length), bytes]);
  }));
}
function parseFields(value) {
  const bytes = Buffer.from(value || []), fields = new Map();
  let offset = 0;
  const read = () => {
    let number = 0n;
    for (let count = 0; count < 10 && offset < bytes.length; count++) {
      const byte = bytes[offset++];
      if (count === 9 && byte > 1) break;
      number |= BigInt(byte & 127) << BigInt(count * 7);
      if (!(byte & 128)) return number <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(number) : number;
    }
    throw new Error("小苹果 Protobuf varint 截断或溢出");
  };
  while (offset < bytes.length) {
    const tag = Number(read()), id = Math.floor(tag / 8), wire = tag % 8;
    if (!Number.isSafeInteger(tag) || id < 1 || id > 536870911) throw new Error("小苹果 Protobuf 字段无效");
    let data;
    if (wire === 0) data = read();
    else {
      const length = wire === 2 ? Number(read()) : wire === 1 ? 8 : wire === 5 ? 4 : -1;
      if (length < 0) throw new Error("小苹果 Protobuf wire type 无效");
      if (!Number.isSafeInteger(length) || offset + length > bytes.length) throw new Error("小苹果 Protobuf 字段截断");
      data = bytes.subarray(offset, offset + length);
      offset += length;
    }
    if (!fields.has(id)) fields.set(id, []);
    fields.get(id).push(data);
  }
  return fields;
}
var first = (fields, id) => fields.get(id)?.[0];
var stringField = (fields, id) => Buffer.isBuffer(first(fields, id)) ? first(fields, id).toString("utf8") : "";
var integerField = (fields, id) => typeof first(fields, id) === "number" || typeof first(fields, id) === "bigint" ? first(fields, id) : 0;
var text = (value) => String(value ?? "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").trim();
var positiveId = (value) => /^[1-9]\d*$/.test(String(value ?? "").trim()) ? String(value).trim() : "";
var pageNumber = (body) => Math.max(1, Number.parseInt(body?.page ?? body?.pg, 10) || 1);
var formEncode = (value) => new URLSearchParams([["v", String(value)]]).toString().slice(2);
function apiError(code) {
  const error = new Error("小苹果接口返回 " + code);
  error.code = code;
  return error;
}
function unwrapProto(data) {
  const fields = parseFields(data);
  const code = Number(integerField(fields, 1));
  if (code !== 200) throw apiError(code);
  const result = first(fields, 3);
  if (result !== void 0 && !Buffer.isBuffer(result)) throw new Error("小苹果接口数据格式无效");
  return result || Buffer.alloc(0);
}
function unwrapJson(response) {
  if (Number(response?.code) !== 200) throw apiError(Number(response?.code) || "无效状态");
  if (typeof response.data !== "string") return response.data;
  try {
    return JSON.parse(response.data);
  } catch (_) {
  }
  try {
    return JSON.parse(aesDecrypt(aesDecrypt(response.data, DATA_KEY), SIGN_KEY));
  } catch (_) {
    throw new Error("小苹果接口数据解密或 JSON 格式无效");
  }
}
function secureRequest(params) {
  const query = Object.entries(params).filter(([, value]) => value !== void 0 && value !== null && String(value) !== "").map(([name, value]) => name + "=" + String(value).replace(/[&\r\n\0]/g, " ")).join("&");
  const timestamp = Date.now(), random = randomString(8);
  const encrypted = random + aesEncrypt(query + timestamp, DATA_KEY);
  return encodeFields([[1, encrypted.slice(0, 20)], [2, encrypted.slice(20)], [3, randomString(20)], [4, timestamp], [5, random]]);
}
function createClient() {
  const device = crypto.randomBytes(8).toString("hex").toUpperCase();
  const state = { host: "", hostExpires: 0, hostPending: null, publicKey: "", keyHost: "", keyExpires: 0, keyPending: null, revision: 0 };
  const sessionChanged = () => Object.assign(new Error("小苹果初始化状态已变化"), { code: "XPG_SESSION_CHANGED" });
  const baseParams = () => ({
    country: "CN",
    vName: VERSION,
    vApp: VERSION_CODE,
    pkg: PACKAGE_NAME,
    uuid: device,
    udid: device,
    androidID: device,
    appName: formEncode(APP_NAME),
    plat: "android",
    vOs: "11",
    _vOsCode: 30,
    cpu: "arm64-v8a",
    tenantId: "*",
    chid: "10000",
    young: 0,
    v: 1,
    device: 0
  });
  function invalidate(host, revision, onlyKey = false) {
    if (revision !== state.revision || host && host !== state.host) return;
    state.revision++;
    state.publicKey = "";
    state.keyHost = "";
    state.keyExpires = 0;
    state.keyPending = null;
    if (!onlyKey) {
      state.host = "";
      state.hostExpires = 0;
      state.hostPending = null;
    }
  }
  async function getHost() {
    if (state.host && Date.now() < state.hostExpires) return state.host;
    if (state.hostPending) return state.hostPending;
    const revision = state.revision;
    const pending = (async () => {
      for (const entry of SITE_URLS) {
        try {
          const { data } = await axios.get(entry, { headers: { "User-Agent": UA }, timeout: 5e3, maxContentLength: 64 * 1024 });
          if (data?.enabled === false) continue;
          const url = new URL(String(data?.domain || "").trim());
          if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) continue;
          if (state.revision !== revision) throw sessionChanged();
          if (state.host !== url.origin) {
            state.revision++;
            state.publicKey = "";
            state.keyExpires = 0;
          }
          state.host = url.origin;
          state.hostExpires = Date.now() + HOST_TTL;
          return state.host;
        } catch (error) {
          if (error.code === "XPG_SESSION_CHANGED") throw error;
        }
      }
      throw new Error("小苹果域名发现失败，所有发布入口均不可用");
    })().finally(() => {
      if (state.hostPending === pending) state.hostPending = null;
    });
    state.hostPending = pending;
    return pending;
  }
  async function getPublicKey(host) {
    if (state.publicKey && state.keyHost === host && Date.now() < state.keyExpires) return state.publicKey;
    if (state.keyPending?.host === host) return state.keyPending.promise;
    const revision = state.revision;
    const pending = (async () => {
      const timestamp = Date.now(), random = randomString(16);
      const request2 = encodeFields([
        [1, timestamp],
        [2, rsaEncrypt("" + timestamp + random, BOOTSTRAP_PUBLIC_KEY)],
        [3, randomString(16)],
        [4, random],
        [5, randomString(16)]
      ]);
      const { data } = await axios.post(host + "/api/v5/find/app/zone", request2, {
        headers: { "User-Agent": UA, "Content-Type": "application/x-protobuf", publicParams: JSON.stringify(baseParams()) },
        responseType: "arraybuffer",
        timeout: 12e3,
        maxContentLength: MAX_RESPONSE
      });
      const fields = parseFields(unwrapProto(data));
      const publicKey = [1, 2, 3, 4, 5].filter((id) => id !== FAKE_PUBLIC_FIELD).map((id) => stringField(fields, id)).join("");
      try {
        crypto.createPublicKey({ key: Buffer.from(publicKey, "base64"), format: "der", type: "spki" });
      } catch (_) {
        throw new Error("小苹果公钥响应无效");
      }
      if (state.host !== host || state.revision !== revision) throw sessionChanged();
      state.publicKey = publicKey;
      state.keyHost = host;
      state.keyExpires = Date.now() + KEY_TTL;
      return publicKey;
    })().finally(() => {
      if (state.keyPending?.promise === pending) state.keyPending = null;
    });
    state.keyPending = { host, promise: pending };
    return pending;
  }
  function headers(publicKey, json = false) {
    const timestamp = Date.now(), random = randomString(16);
    const encrypted = aesEncrypt("" + timestamp + random, SIGN_KEY);
    return {
      "User-Agent": UA,
      "Content-Type": json ? "application/json" : "application/x-protobuf",
      Accept: json ? "application/json" : "application/x-protobuf",
      publicParams: JSON.stringify({
        ...baseParams(),
        timestamp,
        random_str: random,
        sig: rsaEncrypt("" + timestamp + random + VERSION_CODE, publicKey),
        sig2: encrypted.slice(0, 8),
        sig3: encrypted.slice(8)
      })
    };
  }
  async function withSession(action) {
    for (let attempt = 0; attempt < 2; attempt++) {
      let host, revision = state.revision;
      try {
        host = await getHost();
        revision = state.revision;
        const publicKey = await getPublicKey(host);
        if (state.host !== host || state.revision !== revision) throw sessionChanged();
        return await action(host, publicKey, revision);
      } catch (error) {
        const code = error.response?.status || error.code;
        const auth = code === 401 || code === 403;
        const changed = code === "XPG_SESSION_CHANGED";
        const retryable = changed || auth || Number(code) >= 500 || ["ECONNRESET", "ETIMEDOUT", "ECONNABORTED", "EAI_AGAIN", "ENOTFOUND", "ERR_NETWORK"].includes(code);
        if (!attempt && retryable) {
          if (!changed) invalidate(host, revision, auth);
          continue;
        }
        if (error.message?.startsWith("小苹果")) throw error;
        throw new Error("小苹果接口请求失败（" + (code || "protocol") + "）");
      }
    }
  }
  function request(path, params, json = false) {
    return withSession(async (host, publicKey, revision) => {
      const options = { headers: headers(publicKey, json), timeout: 12e3, maxContentLength: MAX_RESPONSE };
      const response = json ? await axios.get(host + path, options) : await axios.post(host + path, secureRequest(params), { ...options, responseType: "arraybuffer" });
      if (state.host !== host || state.revision !== revision) throw sessionChanged();
      return json ? unwrapJson(response.data) : unwrapProto(response.data);
    });
  }
  return {
    init: () => withSession(async () => ({})),
    getJson: (path) => request(path, null, true),
    postProto: (path, params) => request(path, params),
    revision: () => state.revision
  };
}
function cover(fields) {
  const data = first(fields, 2);
  if (!Buffer.isBuffer(data)) return "";
  const image = parseFields(data);
  return stringField(image, 2) || stringField(image, 1);
}
function parseDrama(data) {
  const fields = parseFields(data);
  return {
    vod_id: positiveId(integerField(fields, 3)),
    vod_name: text(stringField(fields, 5)),
    vod_pic: cover(fields),
    vod_remarks: text(stringField(fields, 13)),
    vod_area: text(stringField(fields, 1)),
    vod_year: String(integerField(fields, 14) || ""),
    vod_actor: text(stringField(fields, 12)),
    vod_director: text(stringField(fields, 7)),
    vod_class: text(stringField(fields, 15)),
    vod_content: text(stringField(fields, 4))
  };
}
function pageResult(data, page) {
  const fields = parseFields(data);
  const list = (fields.get(1) || []).map(parseDrama).filter((vod) => vod.vod_id && vod.vod_name);
  const total = Number(integerField(fields, 16));
  return {
    page,
    pagecount: total > 0 ? Math.ceil(total / PAGE_SIZE) : list.length >= PAGE_SIZE ? page + 1 : page,
    limit: PAGE_SIZE,
    total: total > 0 ? total : (page - 1) * PAGE_SIZE + list.length,
    list
  };
}
function jsonDrama(vod) {
  return {
    vod_id: positiveId(vod?.id),
    vod_name: text(vod?.name),
    vod_pic: text(vod?.coverImage?.thumbnailPath || vod?.coverImage?.path),
    vod_remarks: text(vod?.remark),
    vod_area: text(vod?.area),
    vod_year: String(vod?.year || ""),
    vod_actor: text(vod?.actor),
    vod_director: text(vod?.director),
    vod_content: text(vod?.intro || vod?.brief)
  };
}
function buildFilters(data) {
  return FILTER_FIELDS.filter((field) => typeof data?.[field.property] === "string" && data[field.property].trim()).map((field) => ({ key: field.key, name: field.name, init: "", value: [
    { n: "全部", v: "" },
    ...[...new Set(data[field.property].split(",").map(text).filter(Boolean))].map((value) => ({ n: value, v: value }))
  ] }));
}
function parseDetail(data) {
  const fields = parseFields(data);
  const vod = {
    vod_id: positiveId(integerField(fields, 4)),
    vod_name: text(stringField(fields, 9)),
    vod_pic: cover(fields),
    type_name: text(stringField(fields, 13)),
    vod_area: text(stringField(fields, 1)),
    vod_year: String(integerField(fields, 18) || ""),
    vod_actor: text(stringField(fields, 25)),
    vod_director: text(stringField(fields, 12)),
    vod_remarks: text(stringField(fields, 26)),
    vod_content: text(stringField(fields, 6) || stringField(fields, 7))
  };
  const groups = new Map(), usedNames = new Set();
  for (const entry of fields.get(29) || []) {
    const video = parseFields(entry), path = stringField(video, 4);
    if (!path) continue;
    const source = stringField(video, 9), sourceCn = text(stringField(video, 10)) || source || APP_NAME;
    const groupKey = source || sourceCn;
    if (!groups.has(groupKey)) {
      const label = sourceCn.replace(/[$#]/g, "_");
      let name = label, suffix = 2;
      while (usedNames.has(name)) name = label + " (" + suffix++ + ")";
      usedNames.add(name);
      groups.set(groupKey, { name, episodes: [], paths: new Set() });
    }
    const group = groups.get(groupKey);
    if (group.paths.has(path)) continue;
    group.paths.add(path);
    const episode = Number(integerField(video, 13)), season = Number(integerField(video, 12));
    let title = text(stringField(video, 2) || stringField(video, 3));
    if (/^\d+$/.test(title)) title = "第" + title.padStart(2, "0") + "集";
    if (!title) title = "第" + String(episode || group.episodes.length + 1).padStart(2, "0") + "集";
    const id = Buffer.from(JSON.stringify({ vodPlayFrom: source, playUrl: path })).toString("base64url");
    group.episodes.push({ title: title.replace(/[$#]/g, "_"), id, season, episode });
  }
  for (const group of groups.values()) {
    group.episodes.sort((left, right) => left.season - right.season || (left.episode && right.episode ? left.episode - right.episode : 0));
  }
  vod.vod_play_from = [...groups.values()].map((group) => group.name).join("$$$");
  vod.vod_play_url = [...groups.values()].map((group) => group.episodes.map((episode) => episode.title + "$" + episode.id).join("#")).join("$$$");
  return vod;
}
async function resolvePlay(client, body) {
  let payload;
  try {
    const id = String(body?.id || "");
    if (!id || id.length > 32768 || !/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error();
    payload = JSON.parse(Buffer.from(id, "base64url").toString("utf8"));
    if (typeof payload?.playUrl !== "string" || !payload.playUrl || typeof payload?.vodPlayFrom !== "string") throw new Error();
  } catch (_) {
    return { parse: 0, url: "", msg: "无效播放 ID" };
  }
  const data = await client.postProto("/api/proto/v5/videoUsableUrl", {
    vodPlayFrom: formEncode(payload.vodPlayFrom),
    playUrl: formEncode(payload.playUrl)
  });
  const fields = parseFields(data), url = stringField(fields, 1);
  try {
    if (!["http:", "https:"].includes(new URL(url).protocol)) throw new Error();
  } catch (_) {
    return { parse: 0, url: "", msg: "当前线路未返回播放地址" };
  }
  const header = { "User-Agent": UA };
  for (const entry of fields.get(6) || []) {
    const item = parseFields(entry), name = stringField(item, 1);
    if (name) {
      if (name.toLowerCase() === "user-agent") delete header["User-Agent"];
      header[name] = stringField(item, 2);
    }
  }
  return { parse: 0, jx: 0, url, header };
}
async function register(fastify) {
  const client = createClient();
  const results = new Map(), resultPending = new Map();
  function cachedResult(key) {
    const entry = results.get(key);
    if (!entry || entry.revision !== client.revision() || Date.now() >= entry.expires) {
      results.delete(key);
      return;
    }
    results.delete(key);
    results.set(key, entry);
    return entry;
  }
  async function getCachedResult(key, ttl, load) {
    await client.init();
    const cached = cachedResult(key);
    if (cached) return cached.value;
    const revision = client.revision(), existing = resultPending.get(key);
    if (existing?.revision === revision) return existing.promise;
    const entry = { revision };
    const pending = load().then((value) => {
      if (client.revision() === revision && resultPending.get(key) === entry) {
        results.delete(key);
        results.set(key, { revision, value, expires: Date.now() + ttl });
        while (results.size > RESULT_CACHE_LIMIT) results.delete(results.keys().next().value);
      }
      return value;
    }).finally(() => {
      if (resultPending.get(key) === entry) resultPending.delete(key);
    });
    entry.promise = pending;
    resultPending.set(key, entry);
    return pending;
  }
  function getFilters(id) {
    return getCachedResult("filters:" + id, HOME_TTL, async () => buildFilters(await client.getJson("/api/ex/v3/drama/typeExtend?cate=" + id)));
  }
  let metadata = null, metadataExpires = 0, metadataRevision = -1, metadataPending = null;
  async function getMetadata() {
    await client.init();
    if (metadata && Date.now() < metadataExpires && metadataRevision === client.revision()) return metadata;
    if (metadataPending) return metadataPending;
    const pending = (async () => {
      const tags = await client.getJson("/api/ex/v3/security/tag/list");
      if (!Array.isArray(tags)) throw new Error("小苹果首页分类数据格式无效");
      const classes = [...new Map(tags.filter((tag) => Number(tag?.state) === 1 && Number(tag?.mode) === 1 && positiveId(tag?.typeId) && text(tag?.name)).map((tag) => [String(tag.typeId), { type_id: String(tag.typeId), type_name: text(tag.name) }])).values()];
      const recommendations = tags.filter((tag) => Number(tag?.state) === 1 && Number(tag?.mode) === 2).flatMap((tag) => (Array.isArray(tag.sections) ? tag.sections : []).flatMap((section) => Array.isArray(section?.vodList) ? section.vodList : [])).map(jsonDrama).filter((vod) => vod.vod_id && vod.vod_name);
      const list = [...new Map(recommendations.map((vod) => [vod.vod_id, vod])).values()].slice(0, PAGE_SIZE);
      metadata = { class: classes, list };
      metadataExpires = Date.now() + HOME_TTL;
      metadataRevision = client.revision();
      return metadata;
    })().finally(() => {
      if (metadataPending === pending) metadataPending = null;
    });
    metadataPending = pending;
    return pending;
  }
  fastify.post("/init", client.init);
  fastify.post("/home", async (request) => {
    const data = await getMetadata(), filters = {};
    if (request.body?.deferFilters === true) {
      const filtersPending = [];
      for (const item of data.class) {
        const cached = cachedResult("filters:" + item.type_id);
        if (cached) {
          if (cached.value.length) filters[item.type_id] = cached.value;
        } else {
          filters[item.type_id] = [{ key: "class", name: "类型", init: "", value: [{ n: "全部", v: "" }] }];
          filtersPending.push(item.type_id);
        }
      }
      return { ...data, filters, filters_pending: filtersPending };
    }
    await Promise.all(data.class.map(async (item) => {
      try {
        const values = await getFilters(item.type_id);
        if (values.length) filters[item.type_id] = values;
      } catch (_) {
      }
    }));
    return { ...data, filters };
  });
  fastify.post("/homeVod", async () => ({ list: (await getMetadata()).list }));
  fastify.post("/filters", async (request) => {
    const id = positiveId(request.body?.id ?? request.body?.tid);
    if (!id || !(await getMetadata()).class.some((item) => item.type_id === id)) return { filters: [] };
    return { filters: await getFilters(id) };
  });
  fastify.post("/category", async (request) => {
    const body = request.body || {}, page = pageNumber(body), id = positiveId(body.id ?? body.tid);
    if (!id) return { page, pagecount: page, limit: PAGE_SIZE, total: 0, list: [] };
    const filters = body.filters || body.extend || {};
    const params = { pagesize: String(PAGE_SIZE), typeId1: id, page: String(page) };
    for (const field of FILTER_FIELDS) if (filters[field.key]) params[field.param] = String(filters[field.key]);
    return getCachedResult("category:" + JSON.stringify(params), CATEGORY_TTL, async () => pageResult(await client.postProto("/api/proto/v5/drama/category", params), page));
  });
  fastify.post("/search", async (request) => {
    const body = request.body || {}, page = pageNumber(body), keyword = text(body.wd ?? body.keyword);
    if (!keyword) return { page, pagecount: page, limit: PAGE_SIZE, total: 0, list: [] };
    return pageResult(await client.postProto("/api/proto/v5/drama/search", { searchKeys: keyword, page: String(page), pagesize: String(PAGE_SIZE) }), page);
  });
  fastify.post("/detail", async (request) => {
    const ids = [...new Set((Array.isArray(request.body?.id) ? request.body.id : [request.body?.id]).map(positiveId).filter(Boolean))];
    const list = await Promise.all(ids.map(async (id) => parseDetail(await client.postProto("/api/proto/v5/drama/getDetail", { id }))));
    return { list: list.filter((vod) => vod.vod_id && vod.vod_name) };
  });
  fastify.post("/play", (request) => resolvePlay(client, request.body));
}
var xiaopingguo_default = {
  meta: { key: "xiaopingguo", name: "苹果", type: 3 },
  api: register
};
export {
  xiaopingguo_default as default
};
