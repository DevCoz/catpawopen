import { load as loadHtml } from "cheerio";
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
function createHtmlSession(headers) {
  const cookies = new Map();
  const cookieHeader = (target) => {
    const url = new URL(target);
    return [...cookies.values()].filter((item) => item.expires > Date.now() && (url.hostname === item.domain || item.subdomains && url.hostname.endsWith("." + item.domain)) && (url.pathname === item.path || url.pathname.startsWith(item.path) && (item.path.endsWith("/") || url.pathname[item.path.length] === "/")) && (!item.secure || url.protocol === "https:")).sort((a, b) => b.path.length - a.path.length).map((item) => item.name + "=" + item.value).join("; ");
  };
  return {
    clear() {
      cookies.clear();
    },
    cookieHeader,
    async request(target, options = {}) {
      const deadline = Date.now() + 15e3;
      let method = options.method || "GET", data = options.data;
      for (let attempt = 0; attempt < 6; attempt++) {
        const url = new URL(target), cookie = cookieHeader(target), timeout = Math.min(1e4, deadline - Date.now());
        if (timeout <= 0) throw new Error("站点请求超时");
        const response = await req_default.request({
          url: target,
          method,
          data,
          headers: { ...headers, ...options.headers, ...cookie ? { Cookie: cookie } : {} },
          responseType: "text",
          timeout,
          maxRedirects: 0,
          maxContentLength: 4 * 1024 * 1024,
          validateStatus: () => true
        });
        const setCookie = response.headers?.["set-cookie"];
        for (const line of Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : []) {
          const parts = line.split(";").map((item) => item.trim()), at = parts[0].indexOf("=");
          if (at < 1) continue;
          const attrs = Object.fromEntries(parts.slice(1).map((item) => {
            const split = item.indexOf("=");
            return [item.slice(0, split < 0 ? void 0 : split).toLowerCase(), split < 0 ? true : item.slice(split + 1)];
          }));
          const domain = String(attrs.domain || url.hostname).replace(/^\./, "").toLowerCase();
          if (url.hostname !== domain && !url.hostname.endsWith("." + domain)) continue;
          const name = parts[0].slice(0, at), path = String(attrs.path || "").startsWith("/") ? attrs.path : url.pathname.slice(0, url.pathname.lastIndexOf("/")) || "/";
          const maxAge = Number(attrs["max-age"]), parsedExpiry = Date.parse(attrs.expires);
          const expires = attrs["max-age"] != null && Number.isFinite(maxAge) ? Date.now() + maxAge * 1e3 : Number.isFinite(parsedExpiry) ? parsedExpiry : Date.now() + 2 * 60 * 60 * 1e3;
          const key = JSON.stringify([domain, path, name]);
          if (expires <= Date.now()) cookies.delete(key);
          else cookies.set(key, { name, value: parts[0].slice(at + 1), domain, path, subdomains: !!attrs.domain, secure: !!attrs.secure, expires });
        }
        if ([301, 302, 303, 307, 308].includes(response.status) && response.headers?.location) {
          target = new URL(response.headers.location, target).href;
          if (response.status === 303 || [301, 302].includes(response.status) && method === "POST") {
            method = "GET";
            data = void 0;
          }
          continue;
        }
        if (response.status !== 200) throw new Error("站点返回 HTTP " + response.status);
        return String(response.data);
      }
      throw new Error("站点重定向次数过多");
    }
  };
}
var SITE = "https://dmbus.cc";
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
var text = (value) => String(value ?? "").trim();
var label = (value) => text(value).replace(/[$#]/g, " ");
var pageOf = (value) => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : 1;
var absolute = (value, base = SITE) => {
  try {
    const url = new URL(text(value), base);
    return value && /^https?:$/.test(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
};
function listing(html, page) {
  const $ = loadHtml(html), seen = new Map();
  for (const node of $(".v_list li").toArray()) {
    const anchor = $(node).find("a.title").first(), id = anchor.attr("href")?.match(/^\/v\/(\d+)\.html$/)?.[1];
    if (!id) continue;
    seen.set(id, { vod_id: id, vod_name: text(anchor.attr("title") || anchor.text()), vod_pic: absolute($(node).find(".cover").attr("data-bg")), vod_remarks: text($(node).find(".desc").first().text()) });
  }
  const list = [...seen.values()].filter((item) => item.vod_name);
  const pages = $(".pages a, .page a, .pagination a").toArray().map((node) => Number($(node).text())).filter(Number.isSafeInteger);
  return { page, pagecount: Math.max(page, list.length >= 36 ? page + 1 : page, ...pages), limit: 36, list };
}
var dmbus_default = {
  meta: { key: "dmbus", name: "动漫巴士", type: 3 },
  api: async (fastify) => {
    const headers = { "User-Agent": UA, Referer: SITE + "/" };
    const session = createHtmlSession(headers);
    let home, homeExpires = 0;
    fastify.post("/init", async () => ({}));
    fastify.post("/home", async () => {
      if (home && homeExpires > Date.now()) return home;
      const classes = [["1", "国漫"], ["2", "日漫"], ["3", "欧美"], ["4", "电影"]].map(([type_id, type_name]) => ({ type_id, type_name }));
      const filters = {};
      await Promise.all(classes.map(async (item) => {
        const $ = loadHtml(await session.request(SITE + "/list-" + item.type_id + ".html"));
        const options = { sort: new Map(), class: new Map([["", "全部"]]), year: new Map([["", "全部"]]) };
        for (const node of $(`a[href^="/show-${item.type_id}-"]`).toArray()) {
          const parts = ($(node).attr("href") || "").replace(/^\/show-/, "").replace(/\.html$/, "").split("-");
          for (const [key, index] of [["sort", 2], ["class", 3], ["year", 5]]) {
            if (!parts[index]) continue;
            const value = decodeURIComponent(parts[index]);
            if (!options[key].has(value)) options[key].set(value, value);
          }
        }
        const sortNames = { time: "最新", hits: "最热", score: "评分" };
        filters[item.type_id] = Object.entries(options).filter(([, value]) => value.size > 1).map(([key, values]) => ({
          key,
          name: "",
          init: key === "sort" && values.has("time") ? "time" : "",
          value: [...values].map(([v, n]) => ({ n: key === "sort" ? sortNames[v] || n : n, v }))
        }));
      }));
      home = { class: classes, filters };
      homeExpires = Date.now() + 5 * 60 * 1e3;
      return home;
    });
    fastify.post("/category", async (request) => {
      const body = request.body || {}, page = pageOf(body.page), filters = body.filters || {}, id = text(body.id);
      if (!/^[1-4]$/.test(id)) return listing("", page);
      const selected = [text(filters.sort), text(filters.class), text(filters.year)];
      const path = selected.some(Boolean) ? "/show-" + [id, "", selected[0], encodeURIComponent(selected[1]), "", selected[2], page > 1 ? page : ""].join("-") + ".html" : "/list-" + id + (page > 1 ? "-" + page : "") + ".html";
      return listing(await session.request(SITE + path), page);
    });
    fastify.post("/search", async (request) => {
      const keyword = text(request.body?.wd), page = pageOf(request.body?.page);
      if (!keyword) return listing("", page);
      const query = new URLSearchParams({ wd: keyword });
      if (page > 1) query.set("page", String(page));
      return listing(await session.request(SITE + "/s----------.html?" + query), page);
    });
    fastify.post("/detail", async (request) => {
      const raw = request.body?.id, id = text(Array.isArray(raw) ? raw[0] : raw);
      if (!/^\d+$/.test(id)) return { list: [] };
      const $ = loadHtml(await session.request(SITE + "/v/" + id + ".html"));
      const vod = {
        vod_id: id,
        vod_name: text($(".v_title a").first().text()),
        vod_pic: absolute($('meta[property="og:image"]').attr("content")),
        vod_content: text($("#intro p").text() || $('meta[property="og:description"]').attr("content")),
        vod_year: text($('meta[property="og:video:release_date"]').attr("content")),
        vod_remarks: text($(".v_desc .desc").first().text())
      };
      const names = $(".play_from li").toArray().map((node) => label($(node).text()));
      const groups = new Map(), seen = new Set();
      for (const node of $('a[href^="/p/"]').toArray()) {
        const anchor = $(node), path = anchor.attr("href"), match = path?.match(new RegExp("^/p/" + id + "-(\\d+)-(\\d+)\\.html$"));
        if (!match || seen.has(path)) continue;
        seen.add(path);
        if (!groups.has(match[1])) groups.set(match[1], []);
        groups.get(match[1]).push({ number: Number(match[2]), name: label(anchor.text() || match[2]), path });
      }
      if (!vod.vod_name || !groups.size) return { list: [] };
      return { list: [{
        ...vod,
        vod_play_from: [...groups.keys()].map((line, i) => names[i] || "线路" + line).join("$$$"),
        vod_play_url: [...groups.values()].map((items) => items.sort((a, b) => a.number - b.number).map((item) => item.name + "$dbs:" + Buffer.from(item.path).toString("base64url")).join("#")).join("$$$")
      }] };
    });
    fastify.post("/play", async (request) => {
      const empty = { parse: 0, url: "", header: {} }, id = text(request.body?.id);
      try {
        if (!id.startsWith("dbs:") || id.length > 8192) return empty;
        const path = Buffer.from(id.slice(4), "base64url").toString();
        if (!/^\/p\/\d+-\d+-\d+\.html$/.test(path)) return empty;
        const $ = loadHtml(await session.request(SITE + path));
        const iframe = absolute($("iframe").first().attr("src"));
        if (!iframe) return { parse: 1, url: SITE + path, header: headers };
        const response = await req_default.get(iframe, { headers, responseType: "text", timeout: 8e3, maxContentLength: 1024 * 1024 });
        const raw = String(response.data).match(/window\.__HHJX_BOOTSTRAP__\s*=\s*(\{[\s\S]*?\});?\s*<\/script>/)?.[1];
        if (!raw) return { parse: 1, url: iframe, header: headers };
        const boot = JSON.parse(raw);
        const body = { url: boot.url, t: boot.t, key: boot.key, client_fallback: false };
        if (boot.act === 99) body.act = 99;
        const parsed = await req_default.post(new URL("/api/parse", iframe).href, JSON.stringify(body), {
          headers: { ...headers, Referer: iframe, Origin: new URL(iframe).origin, "Content-Type": "application/json" },
          timeout: 8e3,
          maxContentLength: 256 * 1024
        });
        const data = typeof parsed.data === "string" ? JSON.parse(parsed.data) : parsed.data;
        const url = absolute(data.url, iframe);
        if (Number(data.code) !== 200 || !url) return empty;
        return { parse: data.ext === "link" ? 1 : 0, url, header: { "User-Agent": UA, ...data.referer === "never" ? {} : { Referer: data.referer || SITE + "/" } } };
      } catch {
        return empty;
      }
    });
  }
};
export {
  dmbus_default as default
};
