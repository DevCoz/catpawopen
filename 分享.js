function conversion(bytes) {
  let mb = bytes / (1024 * 1024);
  if (mb > 1024) {
    return `${(mb / 1024).toFixed(2)}GB`;
  } else {
    return `${parseInt(mb).toFixed(0)}MB`;
  }
}
import {
  getShareData,
  isMediaFile,
  listShareFiles,
  play as play115
} from "@catpaw/115";
import {
  clearFenxiangIndexCaches,
  getFenxiangFolderFiles,
  listFenxiangIndexedItems,
  searchFenxiangIndexes
} from "@catpaw/fenxiang-index";
import { getResources } from "@catpaw/fenxiang";
var ID_PREFIX = "FENXIANG@";
var LEGACY_ID_PREFIX = "SHARE115@";
var PAGE_LIMIT = 115;
var REMOTE_DIRECTORY_PAGE_LIMIT = 9999;
var SEARCH_PAGE_LIMIT = 60;
var SEARCH_MAX_RESULTS = 120;
var FOLDER_PIC = "https://img.icons8.com/fluency/96/folder-invoices--v1.png";
var VIDEO_PIC = "https://img.icons8.com/color/48/video.png";
function encodeFenxiangId(payload) {
  return ID_PREFIX + Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}
function decodeFenxiangId(value) {
  const text = String(value || "");
  const prefix = text.startsWith(ID_PREFIX) ? ID_PREFIX : text.startsWith(LEGACY_ID_PREFIX) ? LEGACY_ID_PREFIX : "";
  if (!prefix) return null;
  try {
    const payload = JSON.parse(Buffer.from(text.slice(prefix.length), "base64url").toString("utf8"));
    return payload && typeof payload === "object" ? payload : null;
  } catch (_error) {
    return null;
  }
}
function clearFenxiangCaches() {
  clearFenxiangIndexCaches();
}
function sanitizeEpisodeName(value) {
  return String(value || "播放").replaceAll("$", "＄").replaceAll("#", "＃");
}
function joinPath(parent, name) {
  return parent ? `${parent}/${name}` : name;
}
function paginate(items, page, limit = PAGE_LIMIT) {
  const currentPage = Math.max(1, Number.parseInt(page, 10) || 1);
  const offset = (currentPage - 1) * limit;
  return {
    page: currentPage,
    pagecount: Math.max(1, Math.ceil(items.length / limit)),
    limit,
    total: items.length,
    list: items.slice(offset, offset + limit)
  };
}
async function listVisibleShareItems(shareData, dirID) {
  const items = [];
  let page = 1;
  let pagecount = 1;
  do {
    const result = await listShareFiles({
      ...shareData,
      dirID,
      page,
      limit: REMOTE_DIRECTORY_PAGE_LIMIT
    });
    items.push(...result.list.filter((item) => Number(item.fc) === 0 || isMediaFile(item.n)));
    pagecount = Math.max(1, Number.parseInt(result.pagecount, 10) || 1);
    page += 1;
  } while (page <= pagecount);
  return items;
}
async function loadResources(server) {
  const resources = await getResources(server);
  return resources.filter((item) => getShareData(item.url));
}
function resourceToVod(resource) {
  const id = encodeFenxiangId({ kind: "share", resourceId: resource.id });
  return {
    vod_id: id,
    vod_name: resource.name,
    vod_pic: FOLDER_PIC,
    vod_remarks: resource.category || "115 分享",
    vod_tag: "folder",
    cate: { id, name: resource.name },
    ratio: 1.33
  };
}
function shareItemToVod(item, resource, parentPath) {
  const isFolder = Number(item.fc) === 0;
  const name = String(item.n || item.name || "未命名").trim() || "未命名";
  const path = joinPath(parentPath, name);
  const payload = isFolder ? { kind: "folder", resourceId: resource.id, cid: String(item.cid || ""), name, path } : { kind: "file", resourceId: resource.id, fid: String(item.fid || ""), name, path, size: Number(item.s || 0) };
  const id = encodeFenxiangId(payload);
  return {
    vod_id: id,
    vod_name: name,
    vod_pic: isFolder ? FOLDER_PIC : VIDEO_PIC,
    vod_remarks: isFolder ? "目录" : conversion(Number(item.s || 0)),
    vod_tag: isFolder ? "folder" : "file",
    ...isFolder ? { cate: { id, name } } : {},
    ratio: 1.33
  };
}
function indexSearchItemToVod(item, resource) {
  if (item.kind === "folder") {
    const id = encodeFenxiangId({
      kind: "folder",
      resourceId: resource.id,
      cid: String(item.id || ""),
      name: item.name,
      path: item.path
    });
    return {
      vod_id: id,
      vod_name: item.name,
      vod_pic: FOLDER_PIC,
      vod_remarks: item.episodeCount ? `${item.episodeCount}集` : "合集",
      vod_tag: "file",
      ratio: 1.33
    };
  }
  const rawItem = { fc: 1, fid: item.id, n: item.name, s: item.size };
  return shareItemToVod(rawItem, resource, String(item.parentPath || ""));
}
function indexCategoryItemToVod(item, resource) {
  const rawItem = item.kind === "folder" ? { fc: 0, cid: item.id, n: item.name } : { fc: 1, fid: item.id, n: item.name, s: item.size };
  return shareItemToVod(rawItem, resource, String(item.parentPath || ""));
}
async function init(_inReq, _outResp) {
  return {};
}
async function home(inReq, _outResp) {
  const resources = await loadResources(inReq.server);
  const categories = [...new Set(resources.map((item) => item.category).filter(Boolean))];
  return {
    class: [
      {
        type_id: encodeFenxiangId({ kind: "category", category: null }),
        type_name: "全部",
        type_flag: "1"
      },
      ...categories.map((category2) => ({
        type_id: encodeFenxiangId({ kind: "category", category: category2 }),
        type_name: category2,
        type_flag: "1"
      }))
    ],
    filters: {}
  };
}
async function category(inReq, _outResp) {
  const page = Math.max(1, Number.parseInt(inReq.body?.page, 10) || 1);
  const decoded = decodeFenxiangId(inReq.body?.id);
  if (!decoded) return { page, pagecount: page, limit: PAGE_LIMIT, total: 0, list: [] };
  const resources = await loadResources(inReq.server);
  if (decoded.kind === "category" || decoded.kind === "group") {
    const selectedCategory = decoded.category ?? decoded.group;
    const selected = selectedCategory == null ? resources : resources.filter((item) => item.category === selectedCategory);
    return paginate(selected.map(resourceToVod), page);
  }
  if (!["share", "folder"].includes(decoded.kind)) {
    return { page, pagecount: page, limit: PAGE_LIMIT, total: 0, list: [] };
  }
  const resource = resources.find((item) => item.id === decoded.resourceId);
  const shareData = getShareData(resource?.url);
  if (!resource || !shareData) {
    return { page, pagecount: page, limit: PAGE_LIMIT, total: 0, list: [] };
  }
  try {
    const parentId = decoded.kind === "folder" ? decoded.cid : "";
    const indexedItems = await listFenxiangIndexedItems(resource, parentId);
    if (indexedItems) {
      return paginate(indexedItems.map((item) => indexCategoryItemToVod(item, resource)), page);
    }
  } catch (error) {
    console.warn("[fenxiang] read indexed category failed:", error.message);
  }
  try {
    const visibleItems = await listVisibleShareItems(
      shareData,
      decoded.kind === "folder" ? decoded.cid : ""
    );
    const parentPath = decoded.kind === "folder" ? String(decoded.path || "") : "";
    return paginate(visibleItems.map((item) => shareItemToVod(item, resource, parentPath)), page);
  } catch (error) {
    console.error("[fenxiang] category failed:", error.message);
    return { page, pagecount: page, limit: PAGE_LIMIT, total: 0, list: [] };
  }
}
async function detail(inReq, _outResp) {
  const ids = Array.isArray(inReq.body?.id) ? inReq.body.id : [inReq.body?.id];
  const resources = await loadResources(inReq.server);
  const list = await Promise.all(ids.map(async (rawId) => {
    const decoded = decodeFenxiangId(rawId);
    const resource = resources.find((item) => item.id === decoded?.resourceId);
    if (!decoded || !resource) {
      return { vod_id: rawId, vod_name: "分享资源已失效", vod_content: "资源不存在或已停用" };
    }
    if (decoded.kind === "folder") {
      let indexedFolder = null;
      try {
        indexedFolder = await getFenxiangFolderFiles(resource, decoded.cid);
      } catch (error) {
        console.warn("[fenxiang] read indexed folder failed:", error.message);
      }
      const shareData2 = getShareData(resource.url);
      const files = [...indexedFolder?.files || []].sort((left, right) => String(left.path || left.name || "").localeCompare(
        String(right.path || right.name || ""),
        "zh-CN",
        { numeric: true, sensitivity: "base" }
      ));
      if (shareData2 && files.length > 0) {
        const folderPath = String(indexedFolder.folder.path || decoded.path || "");
        const prefix = folderPath ? `${folderPath}/` : "";
        const playUrl = files.map((file) => {
          const filePath = String(file.path || file.name || "播放");
          const episodeName = prefix && filePath.startsWith(prefix) ? filePath.slice(prefix.length) : String(file.name || filePath);
          return `${sanitizeEpisodeName(episodeName)}$${shareData2.shareCode}*${shareData2.receiveCode}*${file.id}`;
        }).join("#");
        return {
          vod_id: rawId,
          vod_name: decoded.name || indexedFolder.folder.name,
          vod_pic: FOLDER_PIC,
          vod_remarks: `${files.length}集`,
          vod_content: [
            resource.category ? `分类: ${resource.category}` : "",
            folderPath ? `路径: ${folderPath}` : "",
            `共 ${files.length} 个视频`
          ].filter(Boolean).join("\n"),
          vod_play_from: "115 分享",
          vod_play_url: playUrl
        };
      }
    }
    if (decoded.kind !== "file") {
      return {
        vod_id: rawId,
        vod_name: decoded.name || resource.name,
        vod_pic: FOLDER_PIC,
        vod_content: decoded.path ? `目录: ${decoded.path}` : `115 分享: ${resource.name}`
      };
    }
    const shareData = getShareData(resource.url);
    const playId = shareData && decoded.fid ? `${shareData.shareCode}*${shareData.receiveCode}*${decoded.fid}` : "";
    return {
      vod_id: rawId,
      vod_name: decoded.name,
      vod_pic: VIDEO_PIC,
      vod_remarks: conversion(Number(decoded.size || 0)),
      vod_content: [
        resource.category ? `分类: ${resource.category}` : "",
        decoded.path ? `路径: ${decoded.path}` : "",
        decoded.size ? `大小: ${conversion(Number(decoded.size))}` : ""
      ].filter(Boolean).join("\n"),
      vod_play_from: playId ? "115 分享" : "",
      vod_play_url: playId ? `${sanitizeEpisodeName(decoded.name)}$${playId}` : ""
    };
  }));
  return { list };
}
async function search(inReq, _outResp) {
  const keyword = String(inReq.body?.wd || "").trim().toLowerCase();
  const page = Math.max(1, Number.parseInt(inReq.body?.page, 10) || 1);
  if (!keyword) return { page, pagecount: page, limit: SEARCH_PAGE_LIMIT, total: 0, list: [] };
  const resources = await loadResources(inReq.server);
  const matched = resources.filter((item) => item.name.toLowerCase().includes(keyword) || item.category.toLowerCase().includes(keyword));
  const indexedResults = matched.length > 0 ? [] : await searchFenxiangIndexes(resources, keyword, { limit: SEARCH_MAX_RESULTS });
  const results = matched.length > 0 ? matched.map(resourceToVod) : indexedResults.map(({ resource, item }) => indexSearchItemToVod(item, resource));
  return paginate(results, page, SEARCH_PAGE_LIMIT);
}
async function play(inReq, outResp) {
  return play115(inReq, outResp);
}
var fenxiang_default = {
  meta: {
    key: "fenxiang",
    name: "分享",
    type: 3,
    searchable: 1,
    quickSearch: 1,
    filterable: 0
  },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/search", search);
    fastify.post("/play", play);
  }
};
export {
  clearFenxiangCaches,
  decodeFenxiangId,
  fenxiang_default as default,
  encodeFenxiangId
};
