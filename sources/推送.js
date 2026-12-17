import { detail as _detail, play, proxy } from "@catpaw/pan";
function getFirstPlayName(vodPlayUrl) {
  const first = String(vodPlayUrl || "").split("#")[0] || "";
  const index = first.indexOf("$");
  return index > 0 ? first.slice(0, index).trim() : "";
}
async function init(_inReq, _outResp) {
  return {};
}
async function support(_inReq, _outResp) {
  return "true";
}
async function detail(inReq, _outResp) {
  const ids = !Array.isArray(inReq.body.id) ? [inReq.body.id] : inReq.body.id;
  const videos = [];
  for (const id of ids) {
    let vod = {
      vod_id: id,
      vod_content: "",
      vod_name: id,
      vod_pic: "https://pic.rmb.bdstatic.com/bjh/1d0b02d0f57f0a42201f92caba5107ed.jpeg"
    };
    const vodFromUrl = await _detail(id, inReq);
    if (vodFromUrl) {
      vod.vod_play_from = vodFromUrl.froms;
      vod.vod_play_url = vodFromUrl.urls;
      const firstName = getFirstPlayName(vodFromUrl.originalUrls || vod.vod_play_url);
      if (firstName) {
        vod.vod_name = firstName;
      }
    }
    videos.push(vod);
  }
  return {
    list: videos
  };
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
    let resp = await inReq.server.inject().post(`${prefix}/support`).payload({
      clip: "https://xx.xx/1.m3u8"
    });
    dataResult.support = resp.json();
    printErr(resp.json());
    resp = await inReq.server.inject().post(`${prefix}/detail`).payload({
      id: "https://xx.xx/1.m3u8"
    });
    dataResult.detail = resp.json();
    printErr(resp.json());
    resp = await inReq.server.inject().post(`${prefix}/play`).payload({
      flag: "xx",
      id: "https://xx.xx/1.m3u8"
    });
    dataResult.play = resp.json();
    printErr(resp.json());
    return dataResult;
  } catch (err) {
    console.error(err);
    outResp.code(500);
    return { err: err.message, tip: "check debug console output" };
  }
}
var push_default = {
  meta: {
    key: "push",
    name: "推送",
    type: 4
  },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/support", support);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.get("/test", test);
    fastify.get("/proxy/:site/:what/:flag/:shareId/:fileId/:end", proxy);
  }
};
export {
  push_default as default
};
