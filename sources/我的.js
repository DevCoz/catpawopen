import { getCache as getPans } from "@catpaw/pans";
import CryptoJS from "crypto-js";
var hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
var normalizeDbPath = (value) => {
  const path = String(value || "").trim().replace(/\/+$/, "");
  return path.startsWith("/") ? path : `/${path}`;
};
var getLegacyCredentialKey = (seed = "") => {
  return CryptoJS.enc.Hex.stringify(CryptoJS.MD5(String(seed ?? ""))).toString();
};
var getLegacyCredentialKeys = (seeds = []) => {
  const values = Array.isArray(seeds) ? seeds : [seeds];
  return [...new Set(values.map((seed) => getLegacyCredentialKey(seed)))];
};
var findCredentialCacheKey = (data, { key, legacySeeds = [] }) => {
  if (!data || typeof data !== "object" || Array.isArray(data)) return void 0;
  if (hasOwn(data, key)) return key;
  for (const legacyKey of getLegacyCredentialKeys(legacySeeds)) {
    if (hasOwn(data, legacyKey)) return legacyKey;
  }
  return void 0;
};
var readCredentialCache = async (db, { path, key, legacySeeds = [] }) => {
  const data = await db.getObjectDefault(normalizeDbPath(path), {});
  const cacheKey = findCredentialCacheKey(data, { key, legacySeeds });
  return cacheKey === void 0 ? "" : data[cacheKey];
};
import { get115Cookie } from "@catpaw/115";
var PROVIDERS = {
  quark: { key: "myquark", root: "0", name: "夸克" },
  baidu: { key: "mybaidu", root: "/", name: "百度" },
  ali: { key: "myali", root: "root", name: "阿里" },
  tianyi: { key: "mytianyi", root: "-11", name: "天翼" },
  "123": { key: "my123", root: "0", name: "123" },
  "115": { key: "my115", root: "0", name: "115" },
  guangyapan: { key: "myguangyapan", root: "root", name: "光鸭" }
};
function encodeId(kind, data) {
  return `${kind}@@@${Buffer.from(JSON.stringify(data)).toString("base64url")}`;
}
function decodeId(value, kinds) {
  const match = /^([a-z]+)@@@([A-Za-z0-9_-]+)$/.exec(String(value || ""));
  if (!match || !kinds.includes(match[1])) throw new Error("我的网盘参数无效");
  let data;
  try {
    data = JSON.parse(Buffer.from(match[2], "base64url").toString("utf8"));
  } catch {
    throw new Error("我的网盘参数无效");
  }
  if (!data || typeof data.provider !== "string" || !Object.hasOwn(PROVIDERS, data.provider) || typeof data.id !== "string") {
    throw new Error("我的网盘参数无效");
  }
  if (match[1] === "folder" && typeof data.categoryId !== "string") {
    throw new Error("我的网盘目录参数无效");
  }
  if (match[1] === "play" && typeof data.flag !== "string") throw new Error("我的网盘播放参数无效");
  return { ...data, kind: match[1] };
}
async function hasAccount(server, provider) {
  if (provider === "quark" || provider === "ali") {
    const key = provider === "quark" ? "cookie" : "token";
    const fallback = server.config?.[provider]?.[key];
    const value = await readCredentialCache(server.db, {
      path: `/${provider}`,
      key,
      legacySeeds: [fallback, ""]
    });
    return Boolean(String(value || fallback || "").trim());
  }
  if (provider === "115") return Boolean(await get115Cookie(server));
  const paths = { baidu: "/baidu", tianyi: "/tyi", "123": "/pan123", guangyapan: "/guangyapan" };
  const data = await server.db.getObjectDefault(paths[provider], {});
  if (provider === "baidu") return Boolean(data?.baidu_cookie);
  if (provider === "tianyi") return Boolean(data?.cloud_cookie || data?.cloud_account && data?.cloud_password);
  if (provider === "123") return Boolean(data?.pan_auth || data?.pan_passport && data?.pan_password);
  return Boolean(data?.access_token || data?.refresh_token);
}
async function requireAccount(inReq, provider) {
  if (!await hasAccount(inReq.server, provider)) {
    throw new Error(`请先在设置中配置${PROVIDERS[provider].name}账号`);
  }
}
async function callProvider(inReq, provider, method, body) {
  const headers = {};
  for (const key of ["host", "x-forwarded-host", "x-forwarded-proto"]) {
    if (inReq.headers[key]) headers[key] = inReq.headers[key];
  }
  headers["x-forwarded-proto"] ||= inReq.protocol;
  const response = await inReq.server.inject({
    method: "POST",
    url: `/spider/${PROVIDERS[provider].key}/3/${method}`,
    headers,
    payload: body
  });
  if (response.statusCode >= 400) {
    throw new Error(`${PROVIDERS[provider].name}请求失败，请检查登录状态后重试`);
  }
  return response.json();
}
function wrapItem(provider, item) {
  if (item.cate && item.cate.id !== void 0 && item.cate.id !== null) {
    const id = encodeId("folder", {
      provider,
      id: String(item.vod_id),
      categoryId: String(item.cate.id)
    });
    return {
      ...item,
      vod_id: id,
      type_id: id,
      type_name: item.cate.name || item.vod_name,
      vod_tag: "folder",
      cate: { ...item.cate, id }
    };
  }
  return { ...item, vod_id: encodeId("file", { provider, id: String(item.vod_id) }) };
}
function wrapDetail(provider, vod, id) {
  const result = { ...vod, vod_id: id };
  if (!vod.vod_play_url) return result;
  const flags = String(vod.vod_play_from || "").split("$$$");
  result.vod_play_url = String(vod.vod_play_url).split("$$$").map((line, index) => line.split("#").map((episode) => {
    const separator = episode.indexOf("$");
    if (separator < 0) return episode;
    const playId = encodeId("play", {
      provider,
      id: episode.slice(separator + 1),
      flag: flags[index] || ""
    });
    return `${episode.slice(0, separator)}$${playId}`;
  }).join("#")).join("$$$");
  return result;
}
async function home(inReq) {
  const pans = await getPans(inReq.server);
  return {
    class: pans.filter((pan) => Object.hasOwn(PROVIDERS, pan.key) && pan.enable !== false).map((pan) => ({
      type_id: encodeId("root", { provider: pan.key, id: PROVIDERS[pan.key].root }),
      type_name: pan.name || PROVIDERS[pan.key].name,
      type_flag: "1"
    }))
  };
}
async function category(inReq) {
  const body = inReq.body || {};
  const page = Math.max(1, Number.parseInt(body.page, 10) || 1);
  try {
    const data = decodeId(body.id, ["root", "folder"]);
    await requireAccount(inReq, data.provider);
    const result = await callProvider(inReq, data.provider, "category", {
      ...body,
      id: data.kind === "folder" ? data.categoryId : data.id,
      page
    });
    return { ...result, list: (result.list || []).map((item) => wrapItem(data.provider, item)) };
  } catch (error) {
    return { page, pagecount: page, limit: 0, total: 0, list: [], msg: error.message };
  }
}
async function detail(inReq) {
  const body = inReq.body || {};
  const ids = Array.isArray(body.id) ? body.id : [body.id];
  const list = [];
  for (const id of ids) {
    try {
      const data = decodeId(id, ["file", "folder"]);
      if (data.kind === "folder") await requireAccount(inReq, data.provider);
      const result = await callProvider(inReq, data.provider, "detail", { ...body, id: data.id });
      list.push(...(result.list || []).map((vod) => wrapDetail(data.provider, vod, id)));
    } catch (error) {
      list.push({ vod_id: String(id || ""), vod_name: "我的网盘", vod_content: error.message });
    }
  }
  return { list };
}
async function play(inReq) {
  try {
    const body = inReq.body || {};
    const data = decodeId(body.id, ["play"]);
    await requireAccount(inReq, data.provider);
    return await callProvider(inReq, data.provider, "play", {
      ...body,
      id: data.id,
      flag: data.flag || body.flag || ""
    });
  } catch (error) {
    return { parse: 0, url: "", msg: error.message };
  }
}
var mycloud_default = {
  meta: { key: "mycloud", name: "我的", type: 3, searchable: 0, quickSearch: 0 },
  api: async (fastify) => {
    fastify.post("/init", async () => ({}));
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.post("/search", async () => ({ page: 1, pagecount: 1, list: [] }));
  }
};
export {
  mycloud_default as default
};
