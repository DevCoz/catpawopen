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
var HOSTS = ["https://anich.sends.eu.org", "https://eo.api.anich.sends.eu.org.cdn.cloudflare.net"];
var UA = "app.anich Android 1.5.23";
var LIMIT = 30;
var fail = (message) => new Error("AniCh：" + message);
var text = (value) => String(value ?? "").trim();
var label = (value) => text(value).replace(/[$#]/g, " ").trim();
var positive = (value) => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : 1;
var httpUrl = (value) => {
  try {
    const url = new URL(text(value));
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
};
function readFields(input) {
  const bytes = Buffer.from(input);
  const fields = new Map();
  let offset = 0;
  const uint = () => {
    let value = 0;
    for (let shift = 0; shift <= 49; shift += 7) {
      if (offset >= bytes.length) throw fail("Protobuf 数据截断");
      const byte = bytes[offset++];
      value += (byte & 127) * 2 ** shift;
      if (!Number.isSafeInteger(value)) throw fail("Protobuf 整数超出范围");
      if (!(byte & 128)) return value;
    }
    throw fail("Protobuf 整数超出范围");
  };
  while (offset < bytes.length) {
    const tag = uint();
    const field = Math.floor(tag / 8);
    const wire = tag % 8;
    if (!field || field > 536870911) throw fail("Protobuf 字段无效");
    let value;
    if (wire === 0) value = uint();
    else {
      const length = wire === 2 ? uint() : wire === 1 ? 8 : wire === 5 ? 4 : -1;
      if (length < 0) throw fail("不支持的 Protobuf 字段类型");
      if (length > bytes.length - offset) throw fail("Protobuf 数据截断");
      value = bytes.subarray(offset, offset + length);
      offset += length;
    }
    if (!fields.has(field)) fields.set(field, []);
    fields.get(field).push(value);
  }
  return fields;
}
var first = (fields, key) => fields.get(key)?.[0];
var str = (fields, key) => Buffer.isBuffer(first(fields, key)) ? first(fields, key).toString("utf8") : "";
var num = (fields, key) => typeof first(fields, key) === "number" ? first(fields, key) : 0;
var items = (bytes) => (readFields(bytes).get(1) || []).filter(Buffer.isBuffer).map(readFields);
var unique = (list) => [...new Map(list.filter((item) => item.vod_id && item.vod_name).map((item) => [item.vod_id, item])).values()];
function cards(bytes, latest = false) {
  return unique(items(bytes).map((fields) => ({
    vod_id: String(num(fields, latest ? 2 : 1) || ""),
    vod_name: str(fields, latest ? 7 : 2) || (latest ? str(fields, 8) : ""),
    vod_pic: httpUrl(str(fields, latest ? 6 : 7)),
    vod_remarks: latest ? num(fields, 3) ? `更新至${num(fields, 3)}话` : "" : str(fields, 8) || str(fields, 5) || (num(fields, 4) ? `全${num(fields, 4)}话` : "")
  })));
}
function pageResult(list, page) {
  return { page, pagecount: Math.max(1, Math.ceil(list.length / LIMIT)), limit: LIMIT, total: list.length, list: list.slice((page - 1) * LIMIT, page * LIMIT) };
}
function playbackLines(bytes) {
  return items(bytes).flatMap((fields) => {
    const encoded = str(fields, 1);
    const url = httpUrl(Buffer.from(encoded.slice(0, 3) + encoded.slice(4), "base64url").toString("utf8"));
    const slug = str(fields, 5);
    return url && slug ? [{ url, slug, caption: str(fields, 4) }] : [];
  });
}
var anich_default = {
  meta: { key: "anich", name: "AniCh", type: 3 },
  api: async (fastify) => {
    let hostIndex = 0;
    const cache = new Map();
    async function api(route, params = {}, binary = false) {
      for (let attempt = 0; attempt < HOSTS.length; attempt++) {
        const index = (hostIndex + attempt) % HOSTS.length;
        const url = new URL(route, HOSTS[index]);
        for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
        try {
          const response = await req_default.get(url.href, {
            headers: { "User-Agent": UA },
            timeout: 12e3,
            maxContentLength: 4 * 1024 * 1024,
            responseType: binary ? "arraybuffer" : "json",
            validateStatus: () => true
          });
          if (response.status !== 200) continue;
          let data = response.data;
          if (binary) data = Buffer.from(data);
          else if (typeof data === "string") data = JSON.parse(data);
          if (data?.error) continue;
          hostIndex = index;
          return data;
        } catch {
        }
      }
      throw fail("上游接口不可用，请稍后重试");
    }
    async function collection(id) {
      if (!["recommend", "latest", "catalog"].includes(id)) throw fail("分类无效");
      const cached = cache.get(id);
      if (cached?.expires > Date.now()) return cached.list;
      let list;
      if (id === "recommend") {
        const data = await api("/bangumi/recommend", { nsfw: false, res: true });
        list = unique((Array.isArray(data?.data) ? data.data : []).flatMap((section) => (Array.isArray(section.list) ? section.list : []).map((item) => ({
          vod_id: text(item.id),
          vod_name: text(item.title),
          vod_pic: httpUrl(item.image),
          vod_remarks: text(item.tagline)
        }))));
      } else {
        const latest = id === "latest";
        const bytes = await api(latest ? "/bangumi/latest" : "/bangumi/list", latest ? { nsfw: false, res: true } : { skip: 0, res: true }, true);
        list = cards(bytes, latest);
      }
      cache.set(id, { list, expires: Date.now() + 6e4 });
      return list;
    }
    async function vodLines(id, sort) {
      const data = await api(`/vod/${id}/${sort}`);
      if (!Array.isArray(data) || data.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) throw fail("播放响应格式异常");
      return playbackLines(Buffer.from(data));
    }
    fastify.post("/init", async () => {
      cache.clear();
      hostIndex = 0;
      return {};
    });
    fastify.post("/home", async () => ({
      class: [
        { type_id: "recommend", type_name: "推荐" },
        { type_id: "latest", type_name: "最近更新" },
        { type_id: "catalog", type_name: "最新收录" }
      ],
      filters: {},
      list: (await collection("recommend")).slice(0, LIMIT)
    }));
    fastify.post("/category", async (request) => pageResult(await collection(text(request.body?.id) || "recommend"), positive(request.body?.page)));
    fastify.post("/search", async (request) => {
      const keyword = text(request.body?.wd);
      const page = positive(request.body?.page);
      if (!keyword) return pageResult([], page);
      const bytes = await api("/bangumi/search", { keyword, skip: 0, nsfw: false, res: true }, true);
      return pageResult(cards(bytes), page);
    });
    fastify.post("/detail", async (request) => {
      const ids = Array.isArray(request.body?.id) ? request.body.id : [request.body?.id];
      const list = [];
      for (const raw of ids) {
        const id = text(raw);
        if (!/^\d{1,12}$/.test(id)) continue;
        const data = await api("/bangumi/detail/" + id);
        if (!data?.title) continue;
        const bytes = await api("/bangumi/episodes/" + id, {}, true);
        const episodes = [...new Map(items(bytes).filter((fields) => num(fields, 1) && num(fields, 2)).map((fields) => [num(fields, 2), { sort: num(fields, 2), name: label(`第${num(fields, 2)}集 ${str(fields, 8)}`) }])).values()].sort((a, b) => a.sort - b.sort);
        const lines = episodes.length ? await vodLines(id, episodes[0].sort) : [];
        const slugs = [...new Set(lines.map((line) => line.slug))];
        const year = data.airdate ? new Date(data.airdate).getUTCFullYear() : NaN;
        list.push({
          vod_id: id,
          vod_name: text(data.title),
          vod_pic: httpUrl(data.image),
          vod_content: text(data.overview),
          vod_year: Number.isFinite(year) ? String(year) : "",
          vod_area: Array.isArray(data.region) ? data.region.join(" / ") : text(data.region),
          type_name: Array.isArray(data.genres) ? data.genres.join(" / ") : "",
          vod_remarks: data.episodes_total ? `全${data.episodes_total}话` : "",
          vod_play_from: slugs.map(label).join("$$$"),
          vod_play_url: slugs.map((slug) => episodes.map((episode) => episode.name + "$anich:" + Buffer.from(JSON.stringify({ id, sort: episode.sort, slug })).toString("base64url")).join("#")).join("$$$")
        });
      }
      return { list };
    });
    fastify.post("/play", async (request) => {
      let payload;
      try {
        const id = text(request.body?.id);
        if (!id.startsWith("anich:") || id.length > 2048) throw fail("ID 无效");
        payload = JSON.parse(Buffer.from(id.slice(6), "base64url").toString());
        if (!/^\d{1,12}$/.test(payload.id) || !Number.isSafeInteger(payload.sort) || payload.sort < 1 || typeof payload.slug !== "string" || !payload.slug || payload.slug.length > 128) throw fail("ID 无效");
      } catch {
        throw fail("播放 ID 无效，请重新打开详情");
      }
      const lines = (await vodLines(payload.id, payload.sort)).filter((line) => line.slug === payload.slug);
      const choices = [...new Map(lines.map((line) => [line.url, line])).values()];
      if (!choices.length) throw fail("当前集没有所选线路，请切换线路");
      return {
        parse: 0,
        url: choices.length === 1 ? choices[0].url : choices.flatMap((line, index) => [label(line.caption) || `地址${index + 1}`, line.url])
      };
    });
  }
};
export {
  anich_default as default,
  readFields
};
