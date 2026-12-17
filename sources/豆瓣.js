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
var charStr = "abacdefghjklmnopqrstuvwxyzABCDEFGHJKLMNOPQRSTUVWXYZ0123456789";
function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function randStr(len, withNum, onlyNum) {
  var _str = "";
  let containsNum = withNum === void 0 ? true : withNum;
  for (var i = 0; i < len; i++) {
    let idx = onlyNum ? rand(charStr.length - 10, charStr.length - 1) : rand(0, containsNum ? charStr.length - 1 : charStr.length - 11);
    _str += charStr[idx];
  }
  return _str;
}
import dayjs from "dayjs";
import CryptoJS from "crypto-js";
var domain = "https://frodo.douban.com";
var device = {};
var buildDeviceUa = (deviceId) => `Rexxar-Core/0.1.3 api-client/1 com.douban.frodo/7.9.0(216) Android/28 product/Xiaomi11 rom/android network/wifi udid/${deviceId} platform/mobile com.douban.frodo/7.9.0(216) Rexxar/1.2.151 platform/mobile 1.2.151`;
async function ensureDevice(inReq) {
  if (device.id && device.ua) return device;
  const deviceKey = inReq.server.prefix + "/device";
  device = await inReq.server.db.getObjectDefault(deviceKey, {});
  if (!device.id) {
    device.id = randStr(40).toLowerCase();
    device.ua = buildDeviceUa(device.id);
    await inReq.server.db.push(deviceKey, device);
  } else if (!device.ua) {
    device.ua = buildDeviceUa(device.id);
    await inReq.server.db.push(deviceKey, device);
  }
  return device;
}
function sig(link) {
  link += `&udid=${device.id}&uuid=${device.id}&&rom=android&apikey=0dad551ec0f84ed02907ff5c42e8ec70&s=rexxar_new&channel=Yingyongbao_Market&timezone=Asia/Shanghai&device_id=${device.id}&os_rom=android&apple=c52fbb99b908be4d026954cc4374f16d&mooncake=0f607264fc6318a92b9e13c65db7cd3c&sugar=0`;
  const u = new URL(link);
  const ts = dayjs().unix().toString();
  let sha1 = CryptoJS.HmacSHA1("GET&" + encodeURIComponent(u.pathname) + "&" + ts, "bf7dddc7c9cfe6f7");
  let signa = CryptoJS.enc.Base64.stringify(sha1);
  return link + "&_sig=" + encodeURIComponent(signa) + "&_ts=" + ts;
}
async function request(reqUrl, ua) {
  const resp = await req_default.get(reqUrl, {
    headers: {
      "User-Agent": ua || device.ua
    }
  });
  return resp.data;
}
async function init(inReq, _outResp) {
  await ensureDevice(inReq);
  return {};
}
async function home(_inReq, _outResp) {
  let classes = [
    {
      type_id: "t1",
      type_name: "热播"
    },
    {
      type_id: "t2",
      type_name: "片库"
    },
    {
      type_id: "t250",
      type_name: "Top250"
    },
    {
      type_id: "t3",
      type_name: "榜单",
      ratio: 1
    },
    {
      type_id: "t4",
      type_name: "片单",
      ratio: 1
    }
  ];
  let filterObj = {};
  filterObj["t1"] = [
    {
      key: "u",
      name: "",
      init: "movie/hot_gaia",
      value: [
        { n: "电影", v: "movie/hot_gaia" },
        { n: "电视剧", v: "subject_collection/tv_hot/items" },
        { n: "国产剧", v: "subject_collection/tv_domestic/items" },
        { n: "美剧", v: "subject_collection/tv_american/items" },
        { n: "日剧", v: "subject_collection/tv_japanese/items" },
        { n: "韩剧", v: "subject_collection/tv_korean/items" },
        { n: "动漫", v: "subject_collection/tv_animation/items" },
        { n: "综艺", v: "subject_collection/show_hot/items" }
      ]
    }
  ];
  filterObj["t4"] = [
    {
      key: "type",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "电影", v: "movie" },
        { n: "电视剧", v: "tv" }
      ]
    },
    {
      key: "cate",
      name: "",
      init: "all",
      value: [
        { n: "全部", v: "all" },
        { n: "豆瓣片单", v: "official" },
        { n: "精选", v: "selected" },
        { n: "经典", v: "classical" },
        { n: "获奖", v: "prize" },
        { n: "高分", v: "high_score" },
        { n: "榜单", v: "movie_list" },
        { n: "冷门佳片", v: "dark_horse" },
        { n: "主题", v: "topic" },
        { n: "导演", v: "director" },
        { n: "演员", v: "actor" },
        { n: "系列", v: "series" }
      ]
    }
  ];
  filterObj["t2"] = [
    {
      key: "form",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "电影", v: "电影" },
        { n: "电视剧", v: "电视剧" },
        { n: "动漫", v: "动画" },
        { n: "综艺", v: "综艺" },
        { n: "纪录片", v: "纪录片" },
        { n: "短片", v: "短片" }
      ]
    },
    {
      key: "genre",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "剧情", v: "剧情" },
        { n: "喜剧", v: "喜剧" },
        { n: "动作", v: "动作" },
        { n: "科幻", v: "科幻" },
        { n: "爱情", v: "爱情" },
        { n: "悬疑", v: "悬疑" },
        { n: "犯罪", v: "犯罪" },
        { n: "战争", v: "战争" },
        { n: "恐怖", v: "恐怖" },
        { n: "家庭", v: "家庭" },
        { n: "古装", v: "古装" },
        { n: "武侠", v: "武侠" },
        { n: "青春", v: "青春" },
        { n: "同性", v: "同性" },
        { n: "音乐", v: "音乐" },
        { n: "歌舞", v: "歌舞" },
        { n: "历史", v: "历史" },
        { n: "冒险", v: "冒险" },
        { n: "奇幻", v: "奇幻" },
        { n: "传记", v: "传记" },
        { n: "运动", v: "运动" },
        { n: "西部", v: "西部" },
        { n: "灾难", v: "灾难" }
      ]
    },
    {
      key: "region",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "中国大陆", v: "中国大陆" },
        { n: "中国香港", v: "中国香港" },
        { n: "中国台湾", v: "中国台湾" },
        { n: "美国", v: "美国" },
        { n: "英国", v: "英国" },
        { n: "日本", v: "日本" },
        { n: "韩国", v: "韩国" },
        { n: "印度", v: "印度" },
        { n: "法国", v: "法国" },
        { n: "德国", v: "德国" },
        { n: "西班牙", v: "西班牙" },
        { n: "泰国", v: "泰国" },
        { n: "意大利", v: "意大利" },
        { n: "加拿大", v: "加拿大" },
        { n: "澳大利亚", v: "澳大利亚" },
        { n: "俄罗斯", v: "俄罗斯" },
        { n: "瑞典", v: "瑞典" },
        { n: "丹麦", v: "丹麦" },
        { n: "巴西", v: "巴西" },
        { n: "墨西哥", v: "墨西哥" }
      ]
    },
    {
      key: "year",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "2026", v: "2026" },
        { n: "2025", v: "2025" },
        { n: "2024", v: "2024" },
        { n: "2023", v: "2023" },
        { n: "2022", v: "2022" },
        { n: "2021", v: "2021" },
        { n: "2020", v: "2020" },
        { n: "2019", v: "2019" },
        { n: "2010年代", v: "2010年代" },
        { n: "2000年代", v: "2000年代" },
        { n: "90年代", v: "90年代" },
        { n: "80年代", v: "80年代" },
        { n: "70年代", v: "70年代" },
        { n: "60年代", v: "60年代" },
        { n: "更早", v: "更早" }
      ]
    },
    {
      key: "sort",
      name: "",
      init: "U",
      value: [
        { n: "热度", v: "U" },
        { n: "评分", v: "S" },
        { n: "时间", v: "R" }
      ]
    }
  ];
  return {
    class: classes,
    filters: filterObj
  };
}
async function category(inReq, _outResp) {
  await ensureDevice(inReq);
  const tid = inReq.body.id;
  const pg = inReq.body.page;
  const extend = inReq.body.filters;
  let page = pg || 1;
  if (page == 0) page = 1;
  if (tid == "t1") {
    const link = sig(`${domain}/api/v2/${extend.u || "movie/hot_gaia"}?area=全部&sort=recommend&playable=0&loc_id=0&start=${(page - 1) * 30}&count=30`);
    const data = await request(link);
    let videos = [];
    for (const vod of data.items || data.subject_collection_items) {
      let score = (vod.rating ? vod.rating.value || "" : "").toString();
      videos.push({
        vod_id: vod.id,
        vod_name: vod.title,
        vod_pic: vod.pic.normal || vod.pic.large,
        vod_remarks: score.length > 0 ? "评分:" + score : ""
      });
    }
    return {
      page: parseInt(page),
      pagecount: Math.ceil(data.total / 30),
      list: videos
    };
  } else if (tid == "t250") {
    const link = sig(`${domain}/api/v2/subject_collection/movie_top250/items?area=全部&sort=recommend&playable=0&loc_id=0&start=${(page - 1) * 30}&count=30`);
    const data = await request(link);
    let videos = [];
    for (const vod of data.items || data.subject_collection_items) {
      let score = (vod.rating ? vod.rating.value || "" : "").toString();
      videos.push({
        vod_id: vod.id,
        vod_name: vod.title,
        vod_pic: vod.pic.normal || vod.pic.large,
        vod_remarks: score.length > 0 ? "评分:" + score : ""
      });
    }
    return {
      page: parseInt(page),
      pagecount: Math.ceil(data.total / 30),
      list: videos
    };
  } else if (tid == "t2") {
    const form = extend.form || "";
    const genre = extend.genre || "";
    const region = extend.region || "";
    const year = extend.year || "";
    const sort = extend.sort || "U";
    let effForm = form;
    let effGenre = genre;
    let effKind = "movie";
    if (effForm === "动画") {
      effForm = "电视剧";
      if (!effGenre) effGenre = "动画";
    }
    if (effForm === "电视剧" || effForm === "综艺") {
      effKind = "tv";
    }
    const selectedCategories = {};
    if (effGenre) selectedCategories["类型"] = effGenre;
    if (effForm) selectedCategories["形式"] = effForm;
    if (region) selectedCategories["地区"] = region;
    const tags = [];
    if (form) tags.push(form);
    if (genre) tags.push(genre);
    if (region) tags.push(region);
    if (year) tags.push(year);
    const params = new URLSearchParams({
      refresh: "0",
      start: ((page - 1) * 30).toString(),
      count: "30",
      selected_categories: JSON.stringify(selectedCategories),
      uncollect: "false",
      score_range: "0,10"
    });
    if (sort) params.append("sort", sort);
    if (tags.length > 0) params.append("tags", tags.join(","));
    const url = `https://m.douban.com/rexxar/api/v2/${effKind}/recommend?${params.toString()}`;
    const resp = await req_default.get(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Referer": "https://m.douban.com/"
      }
    });
    const data = resp.data;
    const items = data && data.items ? data.items : [];
    let videos = [];
    for (const it of items) {
      if (it && (it.type === "movie" || it.type === "tv")) {
        let score = "";
        if (it.rating && typeof it.rating.value !== "undefined") {
          const rv = it.rating.value;
          score = typeof rv === "number" ? rv.toFixed(1) : rv.toString();
        }
        videos.push({
          vod_id: it.id || "",
          vod_name: it.title || "",
          vod_pic: it.pic && (it.pic.normal || it.pic.large) || "",
          vod_remarks: score ? "评分:" + score : ""
        });
      }
    }
    return {
      page: parseInt(page),
      pagecount: page < 10 ? page + 1 : page,
      // 移动端API不返回total，估算页数
      list: videos
    };
  } else if (tid == "t3") {
    let link = sig(`${domain}/api/v2/movie/category_ranks?count=30&category=recent_hot`);
    let data = await request(link);
    let videos = [];
    for (const vod of data.selected_collections) {
      videos.push({
        vod_id: "cr_" + vod.id,
        vod_name: vod.short_name || vod.title,
        vod_pic: vod.cover_url,
        vod_remarks: "",
        cate: {}
      });
    }
    link = sig(`${domain}/api/v2/tv/category_ranks?count=30&category=recent_hot`);
    data = await request(link);
    for (const vod of data.selected_collections) {
      videos.push({
        vod_id: "cr_" + vod.id,
        vod_name: vod.short_name || vod.title,
        vod_pic: vod.cover_url,
        vod_remarks: "",
        cate: {}
      });
    }
    return {
      page: 1,
      pagecount: 1,
      list: videos
    };
  } else if (tid == "t4") {
    const link = sig(`${domain}/api/v2/skynet/new_playlists?subject_type=${extend["type"] || ""}&category=${extend["cate"] || "all"}&loc_id=0&start=${(page - 1) * 30}&count=30`);
    const data = await request(link);
    let videos = [];
    for (const vod of data.data[0].items) {
      videos.push({
        vod_id: vod.owner ? "dl_" + vod.id : "cr_" + vod.id,
        vod_name: vod.title,
        vod_pic: vod.cover_url,
        vod_remarks: "",
        cate: {}
      });
    }
    return {
      page: parseInt(page),
      pagecount: Math.ceil(data.total / 30),
      list: videos
    };
  } else if (tid.startsWith("cr_")) {
    const link = sig(`${domain}/api/v2/subject_collection/${tid.substring(3)}/items?start=${(page - 1) * 30}&count=30&updated_at=&items_only=1`);
    const data = await request(link);
    let videos = [];
    for (const vod of data.subject_collection_items) {
      let score = (vod.rating ? vod.rating.value || "" : "").toString();
      videos.push({
        vod_id: vod.id,
        vod_name: vod.title,
        vod_pic: vod.pic.normal || vod.pic.large,
        vod_remarks: score.length > 0 ? "评分:" + score : ""
      });
    }
    return {
      page: parseInt(page),
      pagecount: Math.ceil(data.total / 30),
      list: videos
    };
  } else if (tid.startsWith("dl_")) {
    const link = sig(`${domain}/api/v2/doulist/${tid.substring(3)}/posts?start=${(page - 1) * 30}&count=30&updated_at=&items_only=1`);
    const data = await request(link);
    let videos = [];
    for (const it of data.items) {
      const vod = it.content.subject;
      if (!vod) continue;
      let score = (vod.rating ? vod.rating.value || "" : "").toString();
      videos.push({
        vod_id: vod.id,
        vod_name: vod.title,
        vod_pic: vod.pic.normal || vod.pic.large,
        vod_remarks: score.length > 0 ? "评分:" + score : ""
      });
    }
    return {
      page: parseInt(page),
      pagecount: Math.ceil(data.total / 30),
      list: videos
    };
  }
}
async function detail(_inReq, _outResp) {
  return {};
}
async function play(_inReq, _outResp) {
  return {};
}
async function search(_inReq, _outResp) {
  return {};
}
async function test(inReq, outResp) {
  try {
    const printErr = function(json) {
      if (json.statusCode && json.statusCode == 500) {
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
    if (dataResult.home.class.length > 0) {
      resp = await inReq.server.inject().post(`${prefix}/category`).payload({
        id: dataResult.home.class[0].type_id,
        page: 1,
        filter: true,
        filters: {}
      });
      dataResult.category = resp.json();
      printErr(resp.json());
      if (dataResult.category.list.length > 0) {
        resp = await inReq.server.inject().post(`${prefix}/detail`).payload({
          id: dataResult.category.list[0].vod_id
          // dataResult.category.list.map((v) => v.vod_id),
        });
        dataResult.detail = resp.json();
        printErr(resp.json());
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
    printErr(resp.json());
    return dataResult;
  } catch (err) {
    console.error(err);
    outResp.code(500);
    return { err: err.message, tip: "check debug console output" };
  }
}
var douban_default = {
  meta: {
    key: "douban",
    name: "豆瓣",
    type: 3,
    indexs: 1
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
  douban_default as default
};
