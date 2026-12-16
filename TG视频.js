import { Readable } from "node:stream";
/*! @license
TGFileBot: https://github.com/lm317379829/TGFileBot
Upstream revision: f146d52e21dd8adc73d87e6c7ca4e1630c731008 (2026-10-16).
频道、相册及评论区流程由 MyCatPaw 重新适配为 JavaScript 视频源。
teleproto 1.232.0: https://github.com/sanyok12345/teleproto
cifrante 0.6.0: https://github.com/sanyok12345/cifrante

                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.

MIT License

Copyright (c) 2019 GramJS
Copyright (c) 2025-present sanyok12345

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

MIT License

Copyright (c) 2026 sanyok12345

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import { Api, utils } from "teleproto";
import { getTGVideoSource as getTGVideo, closeTGVideo, describeTGError, tgError, isTGFloodError, peerDescriptor, inputPeer } from "@catpaw/tgvideo";
var resolvePublicServerBaseUrl = (request, options = {}) => {
  const includePrefix = options.includePrefix !== false;
  const forwardedHost = String(request.headers?.["x-forwarded-host"] || "").split(",")[0].trim();
  const host = forwardedHost || String(request.headers?.host || "").split(",")[0].trim();
  const forwardedProto = String(request.headers?.["x-forwarded-proto"] || "").split(",")[0].trim();
  const proto = forwardedProto || String(request.protocol || "").trim() || (request.socket?.encrypted ? "https" : "http");
  const prefix = includePrefix ? String(request.server?.prefix || "").replace(/\/$/, "") : "";
  if (host) return `${proto}://${host}${prefix}`;
  const address = request.server?.address?.();
  if (address?.url) return `${String(address.url).replace(/\/$/, "")}${prefix}`;
  if (address?.port) return `http://127.0.0.1:${address.port}${prefix}`;
  return prefix || "";
};
var VIDEO_EXTENSIONS = /\.(mp4|mkv|webm|mov|m4v|avi|ts|m2ts|flv|wmv|mpeg|mpg)$/i;
var MIME_TYPES = {
  mp4: "video/mp4",
  mkv: "video/x-matroska",
  webm: "video/webm",
  mov: "video/quicktime",
  m4v: "video/mp4",
  avi: "video/x-msvideo",
  ts: "video/mp2t",
  m2ts: "video/mp2t",
  flv: "video/x-flv",
  wmv: "video/x-ms-wmv",
  mpeg: "video/mpeg",
  mpg: "video/mpeg"
};
var string = (value) => String(value || "").replace(/\s+/g, " ").trim();
var messageText = (message) => String(message?.message || "");
var groupId = (message) => message?.groupedId?.toString() === "0" ? "" : message?.groupedId?.toString() || "";
var mediaDocument = (message) => message?.media?.document || message?.media?.webpage?.document;
var mediaForDownload = (message) => message.media?.document ? message : new Api.MessageMediaDocument({ document: mediaDocument(message) });
var messageKey = (peer, message) => `${peer.type}:${peer.id}:${message.id}`;
function videoInfo(message) {
  const document = mediaDocument(message);
  if (!document || !document.id) return null;
  const attributes = document.attributes || [];
  const name = attributes.find((attr) => attr instanceof Api.DocumentAttributeFilename)?.fileName || "";
  if (!String(document.mimeType || "").startsWith("video/") && !attributes.some((attr) => attr instanceof Api.DocumentAttributeVideo) && !VIDEO_EXTENSIONS.test(name)) return null;
  const size = Number(document.size?.toString() || 0);
  if (!Number.isSafeInteger(size) || size < 1) return null;
  const extension = name.match(VIDEO_EXTENSIONS)?.[1]?.toLowerCase() || "mp4";
  return {
    document,
    name: name || `Telegram ${message.id}.${extension}`,
    size,
    extension,
    mime: String(document.mimeType || "").startsWith("video/") ? document.mimeType : MIME_TYPES[extension]
  };
}
function embeddedPreview(messages) {
  for (const message of messages) {
    const sizes = [...mediaDocument(message)?.thumbs || [], ...message.media?.photo?.sizes || []];
    for (const size of sizes) {
      if (!(size instanceof Api.PhotoCachedSize) && !(size instanceof Api.PhotoStrippedSize)) continue;
      const bytes = size.bytes;
      if (!Buffer.isBuffer(bytes) || bytes.length < 4 || bytes.length > 128 * 1024) continue;
      const jpeg = size instanceof Api.PhotoStrippedSize ? utils.strippedPhotoToJpg(bytes) : bytes;
      if (jpeg[0] === 255 && jpeg[1] === 216 && jpeg[2] === 255) return jpeg;
    }
  }
  return null;
}
function chineseNumber(text) {
  text = text.replace(/两/g, "二");
  if (/^\d+$/.test(text)) return Number(text);
  const digits = { 零: 0, "〇": 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  let result = 0, section = 0, value = 0;
  for (const char of text) {
    if (Object.hasOwn(digits, char)) value = digits[char];
    else if (char === "十" || char === "百" || char === "千") {
      section += (value || 1) * { 十: 10, 百: 100, 千: 1e3 }[char];
      value = 0;
    } else if (char === "万") {
      result += (section + value) * 1e4;
      section = 0;
      value = 0;
    } else return 0;
  }
  return result + section + value;
}
var releaseEpisode = (text) => text.match(/\s+-\s*(\d{1,4})(?:v\d+)?(?=\s|$|[\[（(【])/i);
function episodeNumber(value) {
  const text = string(value).replace(/_/g, " ").replace(/[０-９]/g, (char) => String(char.charCodeAt(0) - 65296));
  const release = releaseEpisode(text);
  if (release && !/^(?:19|20)\d{2}$/.test(release[1])) return Number(release[1]);
  const match = text.match(/第\s*([\d零〇一二三四五六七八九十百千万两]{1,8})\s*[集话話回期]/) || text.match(/(?:^|[^\d])(?:第\s*)?(\d{1,4})\s*[集话話回期](?=\D|$)/) || text.match(/(?:^|[\s.\-【\[（(])(?:[sS]\d+[\s.-]*)?(?:E[ .-]*|[eE][pP][ .-]*|e[.-]*)(\d{1,4})(?=\D|$)/);
  if (match) return chineseNumber(match[1]);
  const leading = text.match(/^(\d{1,4})(?=[\s._\-【\[（(]|$)/);
  return leading && !/^(?:19|20)\d{2}$/.test(leading[1]) ? Number(leading[1]) : 0;
}
function cleanTitleLine(value) {
  return string(value).replace(/^>+\s*/, "").replace(/^\*\*(.*?)\*\*$|^__(.*?)__$/g, (_all, bold, under) => bold || under).replace(/^`(.*?)`$/, "$1").replace(/^\[(.*?)\]\([^)]*\)$/, "$1").replace(/^[-•]\s*|^\*\s+/, "").trim();
}
var genreTags = new Set(["剧情", "喜剧", "爱情", "动作", "科幻", "动画", "悬疑", "惊悚", "恐怖", "犯罪", "奇幻", "冒险", "传记", "历史", "战争", "武侠", "古装", "电影", "电视剧", "动漫", "日漫", "国漫"]);
var technicalTitlePart = /\b(?:\d{3,4}[pi]|[248]k|\d{3,4}x\d{3,4}|h[ ._-]?26[45]|x26[45]|avc|hevc|aac|ddp|web[ ._-]?dl|webrip|bdrip|hdr|sdr|dv|chs|cht|big5|gb_cn)\b|(?:内封|外挂|简繁|简日|中英双语|中文字幕|高码率|\d+帧)/i;
function chineseTitle(value) {
  const words = string(value).split(" ");
  const han = /[\u2e80-\u2e99\u2e9b-\u2ef3\u2f00-\u2fd5\u3005\u3007\u3021-\u3029\u3038-\u303b\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufa6d\ufa70-\ufad9\u{16fe2}-\u{16fe3}\u{16ff0}-\u{16ff6}\u{20000}-\u{2a6df}\u{2a700}-\u{2b81d}\u{2b820}-\u{2cead}\u{2ceb0}-\u{2ebe0}\u{2ebf0}-\u{2ee5d}\u{2f800}-\u{2fa1d}\u{30000}-\u{3134a}\u{31350}-\u{33479}]/u;
  const kana = /[\u3041-\u3096\u309d-\u309f\u30a1-\u30fa\u30fd-\u30ff\u31f0-\u31ff\u32d0-\u32fe\u3300-\u3357\uff66-\uff6f\uff71-\uff9d\u{1aff0}-\u{1aff3}\u{1aff5}-\u{1affb}\u{1affd}-\u{1affe}\u{1b000}-\u{1b122}\u{1b132}\u{1b150}-\u{1b152}\u{1b155}\u{1b164}-\u{1b167}\u{1f200}]/u;
  const chinese = (word) => han.test(word) && !kana.test(word);
  const start = words.findIndex(chinese);
  if (start < 0) return value;
  const selected = [];
  for (let index = start; index < words.length; index++) {
    const word = words[index];
    if (!chinese(word) && !/^(?:[A-Z]+(?:-\d+)?|Re|\d{1,3})$/.test(word)) break;
    if (/^\d+$/.test(word) && words[index + 1] && !chinese(words[index + 1])) break;
    selected.push(word);
  }
  return selected.join(" ");
}
function parseTitle(text, fileName = "") {
  const lines = String(text || "").split(/\r?\n/).map(cleanTitleLine).filter(Boolean);
  const named = lines.find((line2) => /^(?:名称|片名|剧名|标题)\s*[:：]\s*\S/.test(line2));
  const bracketed = lines.slice(0, 10).find((line2) => /^[【《][^】》]+[】》]/.test(line2));
  let line = named?.replace(/^(?:名称|片名|剧名|标题)\s*[:：]\s*/, "") || bracketed || lines.find((value) => !/^(主演|类型|制片国家(?:\/地区)?|语言|上映日期|片长|又名|导演|编剧|首播|集数|季数|单集片长|剧情简介|描述|相关标签)\s*[:：]/.test(value) && !/^[^|｜]{1,60}[|｜].*(?:在线看|在线观看)/.test(value) && !/^(?:\[贴|⬇|单集约|https?:\/\/)/.test(value)) || fileName;
  const release = releaseEpisode(line);
  const episode = release ? episodeNumber(line) : episodeNumber(fileName) || episodeNumber(line);
  const seasons = [...line.matchAll(/第\s*[\d零〇一二三四五六七八九十百两]+\s*季|最[终終]季|年番\d*/g)].map((match) => match[0]);
  if (release && /[|｜]/.test(line)) line = line.slice(line.indexOf(line.includes("|") ? "|" : "｜") + 1);
  line = line.replace(/^\[[^\]]*(?:字幕[组組社]|subs|raws)[^\]]*\]\s*/i, "");
  const bracket = line.match(/^[【《\[]\s*([^】》\]]+?)\s*[】》\]]/);
  if (bracket && !technicalTitlePart.test(bracket[1])) line = bracket[1];
  line = line.replace(/\[[^\]]*\]|【[^】]*】|\([^)]*\)|（[^）]*）/g, (block) => technicalTitlePart.test(block) || /^[\[(][a-f\d]{8}[\])]$/i.test(block) || /^(?:(?:本季)?完(?:结|結)?|\d+\s*[集话話回])$/.test(block.slice(1, -1).trim()) || block.slice(1, -1).split("/").every((part) => genreTags.has(part)) ? " " : block);
  line = line.replace(/[（(](?:19|20)\d{2}[）)]/g, " ").replace(/#([^\s#]+)/g, (_all, tag) => technicalTitlePart.test(tag) || genreTags.has(tag) || /^(?:NF|AMZN)$/i.test(tag) ? "" : tag).replace(/(?:评论区|留言区)(?:更|更新|选集).*$/, "").replace(/第\s*[\d０-９零〇一二三四五六七八九十百千两]+\s*[集话話回]/g, " ");
  if (release) line = line.replace(/\s+-\s*\d{1,4}(?:v\d+)?(?=\s|$).*$/i, "");
  else line = line.replace(/第\s*[\d０-９零〇一二三四五六七八九十百千两]+\s*期/g, " ");
  line = line.replace(/\s+(?:(?:[248]K|\d{3,4}[pi]|HDR|SDR|H[ ._-]?26[45])\b|\d+帧).*$/i, "").replace(VIDEO_EXTENSIONS, "").replace(/_/g, " ");
  let title = chineseTitle(string(line));
  for (const season of new Set(seasons)) if (title && !title.includes(season)) title += ` ${season}`;
  title = string(title) || string(fileName) || "Telegram 视频";
  return { name: title.slice(0, 200), remark: episode ? `第${episode}集` : "" };
}
function isAd(text) {
  const source = String(text || "").toLowerCase();
  const lines = source.trim().split(/\r?\n/).map((line) => line.trim());
  const channelLine = /^(?:短剧|动漫|电影|电视剧|影视)频道[^\n]*@[a-z\d_]{4,}/;
  if (/^想观看.*点击.*链接/.test(lines[0]) && lines.filter((line) => /^👉/.test(line)).length >= 3 || channelLine.test(lines[0]) && lines.filter((line) => channelLine.test(line)).length >= 3) return true;
  const hits = (words) => words.filter((word) => source.includes(word)).length;
  const strong = hits([
    "@duguan",
    "赌馆",
    "活动频道",
    "首存",
    "流水",
    "注册送",
    "新用户注册",
    "关闭vpn",
    "娱乐城",
    "娱乐平台",
    "赌场",
    "博彩",
    "百家乐",
    "六合彩",
    "送彩金",
    "彩金",
    "投注",
    "充值",
    "提款",
    "提现",
    "上分",
    "下分",
    "返水",
    "佣金",
    "盘口",
    "验资",
    "官方客服",
    "福利频道",
    "注册网址",
    "担保域名"
  ]);
  const actions = hits([
    "注册",
    "首存",
    "首充",
    "充值",
    "存款",
    "流水",
    "返水",
    "下注",
    "投注",
    "上分",
    "下分",
    "彩金",
    "送彩金",
    "佣金",
    "救援金",
    "提款",
    "提现",
    "出款",
    "领取"
  ]);
  const scenes = hits([
    "活动频道",
    "平台",
    "信誉平台",
    "娱乐城",
    "娱乐平台",
    "赌场",
    "博彩",
    "百家乐",
    "六合彩",
    "视讯",
    "真人博彩",
    "真人百家乐",
    "盘口",
    "狗庄",
    "pg集团",
    "pg娱乐城",
    "pg直营",
    "汇旺",
    "豪博娱乐",
    "验资",
    "vpn",
    "浏览器用4g网络"
  ]);
  const contacts = hits(["官方客服", "福利频道", "注册网址", "担保域名", "总群", "客服", "频道", "bot", "http://", "https://"]) > 0 || (source.match(/@[a-z0-9_]{4,}/g) || []).length >= 2 || /[a-z0-9][a-z0-9-]+\.(?:com|net|cc|top|vip|app)\b/.test(source);
  return strong >= 2 || actions > 0 && scenes > 0 || actions >= 2 && contacts || scenes >= 2 && contacts || (source.match(/注册/g) || []).length >= 3;
}
function parseByteRange(header, size) {
  const full = { status: 200, start: 0, end: size - 1, length: size };
  if (!header || typeof header !== "string" || header.includes(",")) return full;
  const match = header.trim().match(/^bytes=(\d*)-(\d*)$/i);
  if (!match || !match[1] && !match[2]) return full;
  const fail = { status: 416, start: 0, end: 0, length: 0 };
  const first = match[1] ? Number(match[1]) : null;
  const last = match[2] ? Number(match[2]) : null;
  if (first !== null && !Number.isSafeInteger(first) || last !== null && !Number.isSafeInteger(last)) return fail;
  if (first === null) {
    if (!last) return fail;
    const start = Math.max(0, size - last);
    return { status: 206, start, end: size - 1, length: size - start };
  }
  if (first >= size || last !== null && last < first) return fail;
  const end = Math.min(last ?? size - 1, size - 1);
  return { status: 206, start: first, end, length: end - first + 1 };
}
function trimCache(runtime) {
  while (runtime.cache.size > 300) {
    const key = [...runtime.cache.keys()].find((key2) => !key2.startsWith("pages:") && !key2.startsWith("searchQuery:")) ?? runtime.cache.keys().next().value;
    runtime.cache.delete(key);
  }
}
function cached(runtime, key, load, ttl = 3e4) {
  const existing = runtime.cache.get(key);
  runtime.cache.delete(key);
  if (existing && existing.expires > Date.now()) {
    runtime.cache.set(key, existing);
    return existing.value;
  }
  const version = runtime.version;
  const entry = { expires: Date.now() + ttl };
  entry.value = Promise.resolve().then(async () => {
    if (runtime.version !== version) throw tgError("配置已变化，请刷新列表", 409);
    const value = await load();
    if (runtime.version !== version) throw tgError("配置已变化，请刷新列表", 409);
    return value;
  }).catch((error) => {
    if (runtime.cache.get(key) === entry) runtime.cache.delete(key);
    throw error;
  });
  if (runtime.version === version) runtime.cache.set(key, entry);
  trimCache(runtime);
  return entry.value;
}
function rememberMessages(runtime, peer, messages) {
  for (const message of messages) {
    if (!message?.id || message instanceof Api.MessageEmpty) continue;
    const key = `message:${peer.type}:${peer.id}:${message.id}`;
    runtime.cache.delete(key);
    runtime.cache.set(key, { value: message, expires: Date.now() + 12e4 });
  }
  trimCache(runtime);
}
function rememberAlbums(runtime, peer, messages) {
  const groups = new Map();
  for (let index = 0; index < messages.length; index++) {
    const id = groupId(messages[index]);
    if (!id) continue;
    const group = groups.get(id) || { first: index, last: index, messages: [] };
    group.last = index;
    group.messages.push(messages[index]);
    groups.set(id, group);
  }
  for (const [id, group] of groups) {
    if (group.first === 0 || group.last === messages.length - 1) continue;
    const key = `album:${peer.type}:${peer.id}:${id}`;
    runtime.cache.delete(key);
    runtime.cache.set(key, {
      value: group.messages.sort((a, b) => a.id - b.id),
      expires: Date.now() + 6e4
    });
  }
  trimCache(runtime);
}
async function getMessage(runtime, peer, mid, refresh = false) {
  const load = async () => {
    const messages = await runtime.getMessages(inputPeer(peer), { ids: [mid] });
    const message = messages.find((item) => item?.id === mid);
    if (!message || message instanceof Api.MessageEmpty) throw tgError("该消息已被删除或无法读取", 404);
    return message;
  };
  return refresh ? load() : cached(runtime, `message:${peer.type}:${peer.id}:${mid}`, load, 12e4);
}
async function album(runtime, peer, message) {
  const id = groupId(message);
  if (!id) return [message];
  return cached(runtime, `album:${peer.type}:${peer.id}:${id}`, async () => {
    const ids = Array.from({ length: 25 }, (_, index) => message.id - 12 + index).filter((value) => value > 0);
    const siblings = await runtime.getMessages(inputPeer(peer), { ids });
    rememberMessages(runtime, peer, siblings);
    return siblings.filter((item) => groupId(item) === id).sort((a, b) => a.id - b.id);
  }, 6e4);
}
var hasComments = (message) => Number(message?.replies?.replies || 0) > 0 || /(剧集选择|评论区|评论|留言|comment=)/i.test(messageText(message) + buttonLinks(message).join(" ") + (message?.replyMarkup?.rows || []).flatMap((row) => row.buttons || []).map((button) => button.text || "").join(" "));
function buttonLinks(message) {
  return (message?.replyMarkup?.rows || []).flatMap((row) => (row.buttons || []).map((button) => button.url).filter(Boolean));
}
async function listItems(runtime, peer, messages, config) {
  const result = [], groups = new Set();
  for (const message of messages) {
    if (!message?.id || message instanceof Api.MessageEmpty) continue;
    const gid = groupId(message);
    if (gid && groups.has(gid)) continue;
    if (gid) groups.add(gid);
    const context = gid ? await album(runtime, peer, message) : [message];
    const representative = context.find((item) => videoInfo(item)) || message;
    const info = videoInfo(representative);
    const caption = context.find((item) => messageText(item).trim()) || representative;
    const parent = context.find((item) => Number(item?.replies?.replies || 0) > 0) || caption;
    if (!info && (!config.includeComments || !hasComments(parent))) continue;
    const text = messageText(caption);
    if (config.filterAds && isAd(text + "\n" + (info?.name || ""))) continue;
    const title = parseTitle(text, info?.name);
    result.push({
      peer,
      mid: representative.id,
      root: parent.id,
      name: title.name,
      remark: title.remark,
      preview: embeddedPreview(context),
      size: info?.size || 0,
      date: Number(representative.date || caption.date || 0),
      text: text.slice(0, 1200),
      group: gid,
      key: gid ? `${peer.type}:${peer.id}:g${gid}` : messageKey(peer, representative)
    });
  }
  return result;
}
async function channelPage(runtime, channel, query, page, config) {
  const peer = peerDescriptor(await runtime.peer(channel.ref));
  const key = `pages:${channel.ref}:${query}:${config.pageSize}:${config.filterAds}:${config.includeComments}`;
  let entry = runtime.cache.get(key);
  runtime.cache.delete(key);
  if (!entry || entry.expires <= Date.now()) {
    const value = { page: 0, offset: 0, buffer: [], seen: new Set(), done: false, pages: new Map(), pending: Promise.resolve() };
    entry = { expires: Date.now() + 12e4, value };
  }
  runtime.cache.set(key, entry);
  trimCache(runtime);
  const state = entry.value;
  const version = runtime.version;
  const load = async () => {
    if (runtime.version !== version) throw tgError("配置已变化，请刷新列表", 409);
    if (state.pages.has(page)) return state.pages.get(page);
    if (page <= state.page || page - state.page > 6) throw tgError("分页缓存已过期，请从第一页重新翻页", 409);
    while (state.page < page) {
      const items = [];
      let batches = 0;
      try {
        while (items.length < config.pageSize) {
          while (state.buffer.length && items.length < config.pageSize) items.push(state.buffer.shift());
          if (items.length === config.pageSize || state.done || batches++ >= 2) break;
          const messages = await runtime.getMessages(inputPeer(peer), { limit: 100, offsetId: state.offset, search: query || void 0 });
          if (runtime.version !== version) throw tgError("配置已变化，请刷新列表", 409);
          rememberMessages(runtime, peer, messages);
          if (!query) rememberAlbums(runtime, peer, messages);
          const ids = messages.map((item) => item?.id).filter((value) => value > 0);
          if (!ids.length) {
            state.done = true;
            break;
          }
          const offset = Math.min(...ids);
          if (state.offset && offset >= state.offset) throw tgError("Telegram 分页没有继续前进，请刷新列表", 503);
          const converted = await listItems(runtime, peer, messages, config);
          if (runtime.version !== version) throw tgError("配置已变化，请刷新列表", 409);
          state.offset = offset;
          state.done = messages.length < 100;
          for (const item of converted) {
            if (state.seen.has(item.key)) continue;
            state.seen.add(item.key);
            state.buffer.push({ ...item, channel: channel.name || channel.ref });
          }
          while (state.seen.size > 800) state.seen.delete(state.seen.values().next().value);
        }
      } catch (error) {
        state.buffer.unshift(...items);
        throw error;
      }
      state.page++;
      state.pages.set(state.page, { items, more: state.buffer.length > 0 || !state.done });
      while (state.pages.size > 8) state.pages.delete(state.pages.keys().next().value);
    }
    return state.pages.get(page);
  };
  const pending = state.pending.then(load);
  state.pending = pending.catch(() => {
  });
  return pending;
}
var baseUrl = (request) => resolvePublicServerBaseUrl(request);
function formatSize(size) {
  if (!size) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(4, Math.floor(Math.log(size) / Math.log(1024)));
  return `${(size / 1024 ** index).toFixed(index > 0 ? 1 : 0)} ${units[index]}`;
}
async function toVod(runtime, request, item) {
  const id = await runtime.token("vod", { peer: item.peer, mid: item.mid, root: item.root || item.mid, channel: item.channel || "" });
  if (item.preview) {
    const key = `thumb:${item.peer.type}:${item.peer.id}:${item.mid}`;
    runtime.cache.delete(key);
    runtime.cache.set(key, { value: item.preview, expires: Date.now() + 12e4 });
    trimCache(runtime);
  }
  return {
    vod_id: id,
    vod_name: item.name,
    type_name: item.channel || "",
    vod_pic: item.preview ? `${baseUrl(request)}/thumb?token=${id}` : "",
    vod_remarks: item.remark || (item.size ? "" : "评论区剧集"),
    topRightRemarks: formatSize(item.size)
  };
}
function searchScore(item, query) {
  const normalize = (text) => string(text).replace(/^[#]+|[\s._\-:：,，.。!！?？、/\\|()[\]【】（）《》<>"'“”‘’·]/g, "").toLowerCase();
  const name = normalize(item.name), word = normalize(query), first = normalize(item.text.split("\n")[0]);
  return name === word ? 100 : first === word ? 95 : name.startsWith(word) ? 80 : name.includes(word) ? 60 : first.includes(word) ? 50 : 10;
}
async function list(request, searching = false) {
  const runtime = getTGVideo(request.server), config = await runtime.readConfig();
  const page = Math.max(1, Number.parseInt(request.body?.page || "1", 10) || 1);
  const query = searching ? string(request.body?.wd).slice(0, 200) : "";
  if (page > 1e4) throw tgError("页码超出范围");
  if (searching && !query) return { page, pagecount: page, list: [] };
  const id = request.body?.id || config.channels[0]?.ref;
  const channels = searching ? config.channels : config.channels.filter((channel) => channel.ref === id);
  if (!channels.length) throw tgError(config.channels.length ? "频道未配置，请刷新分类" : "请先在 TG 视频源设置中添加频道");
  runtime.checkFloodWait();
  await runtime.getDownloadClient();
  const warnings = [];
  let successful = 0, more = false;
  const results = [];
  for (const channel of channels) {
    try {
      const keyword = searching && !query.startsWith("#") ? await cached(runtime, `searchQuery:${channel.ref}:${query}`, async () => {
        const first = await channelPage(runtime, channel, query, 1, config);
        return first.items.length || first.more ? query : `#${query}`;
      }, 12e4) : query;
      const result = await channelPage(runtime, channel, keyword, page, config);
      successful++;
      more ||= result.more;
      results.push(result.items);
    } catch (error) {
      if (isTGFloodError(error)) throw error;
      warnings.push(`${channel.name || channel.ref}: ${describeTGError(error)}`);
    }
  }
  if (!successful) throw tgError(warnings[0] || "无法读取 Telegram 频道", 503);
  const seen = new Set();
  const items = results.flat().filter((item) => !seen.has(item.key) && seen.add(item.key));
  items.sort((a, b) => (searching ? searchScore(b, query) - searchScore(a, query) : 0) || b.date - a.date || b.mid - a.mid);
  return {
    page,
    pagecount: more ? page + 1 : page,
    limit: config.pageSize,
    total: items.length,
    list: await Promise.all(items.map((item) => toVod(runtime, request, item))),
    ...warnings.length ? { warnings } : {}
  };
}
async function discussion(runtime, peer, mid, parent) {
  return cached(runtime, `discussion:${peer.type}:${peer.id}:${mid}`, async () => {
    const result = await runtime.getDiscussion(inputPeer(peer), mid);
    const sourceId = utils.getPeerId(inputPeer(peer));
    const target = result.messages.find((message) => message.peerId && utils.getPeerId(message.peerId) !== sourceId && (!parent.replies?.channelId || String(message.peerId.channelId) === String(parent.replies.channelId)));
    if (!target) throw tgError("该帖子没有可读取的讨论区", 404);
    const chat = result.chats.find((entity) => utils.getPeerId(entity) === utils.getPeerId(target.peerId));
    if (!chat) throw tgError("讨论区信息不可用", 404);
    const input = utils.getInputPeer(chat);
    runtime.peers.set(utils.getPeerId(input), input);
    return { peer: peerDescriptor(input), mid: target.id };
  }, 6e4);
}
async function replies(runtime, peer, mid, limit, config) {
  const result = [], seen = new Set();
  let offsetId = 0, read = 0, more = false;
  while (read < limit) {
    const batchSize = Math.min(100, limit - read);
    const messages = await runtime.getMessages(inputPeer(peer), { replyTo: mid, limit: batchSize, offsetId });
    if (!messages.length) break;
    read += messages.length;
    const buckets = new Map();
    for (const message of messages) {
      if (!message.peerId) continue;
      const actualId = utils.getPeerId(message.peerId);
      let bucket = buckets.get(actualId);
      if (!bucket) {
        const actualPeer = actualId === utils.getPeerId(inputPeer(peer)) ? peer : peerDescriptor(await runtime.getInputEntity(message.peerId));
        bucket = { peer: actualPeer, messages: [] };
        buckets.set(actualId, bucket);
      }
      bucket.messages.push(message);
    }
    for (const bucket of buckets.values()) {
      rememberMessages(runtime, bucket.peer, bucket.messages);
      rememberAlbums(runtime, bucket.peer, bucket.messages);
      for (const item of await listItems(runtime, bucket.peer, bucket.messages, { ...config, includeComments: false })) {
        const root = bucket.messages.find((message) => message.id === item.mid) || await getMessage(runtime, bucket.peer, item.mid);
        for (const sibling of await album(runtime, bucket.peer, root)) {
          const info = videoInfo(sibling), key = messageKey(bucket.peer, sibling);
          if (info && !seen.has(key)) {
            seen.add(key);
            result.push({ ...item, peer: bucket.peer, mid: sibling.id, message: sibling, size: info.size, key });
          }
        }
      }
    }
    const next = Math.min(...messages.map((message) => message.id).filter(Boolean));
    if (!next || offsetId && next >= offsetId) break;
    offsetId = next;
    more = messages.length === batchSize && (!Number.isFinite(messages.total) || messages.total > read);
    if (!more) break;
  }
  return { items: result, truncated: read >= limit && more };
}
async function commentItems(runtime, peer, parent, config) {
  let directError, items = [], truncated = false;
  try {
    const direct = await replies(runtime, peer, parent.id, config.replyLimit, config);
    items = direct.items;
    truncated = direct.truncated;
  } catch (error) {
    if (isTGFloodError(error)) throw error;
    directError = error;
  }
  if (!items.length && peer.type === "channel") {
    try {
      const target = await discussion(runtime, peer, parent.id, parent);
      const result = await replies(runtime, target.peer, target.mid, config.replyLimit, config);
      items = result.items;
      truncated = result.truncated;
      directError = null;
    } catch (error) {
      if (isTGFloodError(error)) throw error;
      directError = error;
    }
  }
  if (!items.length) {
    const links = [...new Set([...buttonLinks(parent), ...messageText(parent).match(/https?:\/\/t\.me\/[^\s<>]+/gi) || []])].slice(0, 5);
    for (const link of links) {
      const match = link.match(/t\.me\/(?:c\/(\d+)|([a-zA-Z]\w+))\/(\d+)/);
      if (!match || !hasComments(parent)) continue;
      try {
        const target = peerDescriptor(await runtime.peer(match[1] ? `-100${match[1]}` : match[2]));
        const message = await getMessage(runtime, target, Number(match[3]));
        const thread = await discussion(runtime, target, message.id, message);
        const result = await replies(runtime, thread.peer, thread.mid, config.replyLimit, config);
        items.push(...result.items);
        truncated ||= result.truncated;
        directError = null;
      } catch (error) {
        if (isTGFloodError(error)) throw error;
        directError = error;
      }
    }
  }
  return { items, truncated, error: directError && !items.length ? describeTGError(directError) : "" };
}
async function detail(request) {
  const runtime = getTGVideo(request.server), config = await runtime.readConfig();
  const ids = (Array.isArray(request.body?.id) ? request.body.id : [request.body?.id]).filter(Boolean);
  if (ids.length > 20) throw tgError("单次最多查询 20 个详情");
  const list2 = [];
  for (const id of ids) {
    const payload = await runtime.decode(id, "vod");
    const message = await getMessage(runtime, payload.peer, payload.mid);
    const siblings = await album(runtime, payload.peer, message);
    const caption = siblings.find((item) => messageText(item).trim()) || message;
    let parent = message, parentWarning = "";
    if (payload.root && payload.root !== message.id) {
      try {
        parent = await getMessage(runtime, payload.peer, payload.root);
      } catch (error) {
        if (isTGFloodError(error)) throw error;
        parentWarning = `关联帖子读取失败：${describeTGError(error)}`;
      }
    }
    const info = videoInfo(message), title = parseTitle(messageText(caption), info?.name);
    const items = siblings.filter((item) => videoInfo(item)).map((item) => ({ peer: payload.peer, mid: item.id, message: item }));
    let comment = { items: [], error: "", truncated: false };
    if (config.includeComments && config.replyLimit && hasComments(parent)) comment = await commentItems(runtime, payload.peer, parent, config);
    items.push(...comment.items);
    const seen = new Set(), episodes = [];
    for (const item of items) {
      const key = `${item.peer.type}:${item.peer.id}:${item.mid}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const media = item.message || await getMessage(runtime, item.peer, item.mid);
      const file = videoInfo(media);
      if (!file || config.filterAds && isAd(messageText(media) + "\n" + file.name)) continue;
      const parsed = parseTitle(messageText(media) || messageText(caption), file.name);
      const label = string(`${parsed.remark || file.name} ${formatSize(file.size)}`).replace(/[$#]/g, " ");
      episodes.push({
        number: episodeNumber(parsed.remark || file.name),
        mid: item.mid,
        label,
        token: await runtime.token("vod", { peer: item.peer, mid: item.mid, root: item.mid, channel: payload.channel || "" })
      });
    }
    episodes.sort((a, b) => (a.number && b.number ? a.number - b.number : a.number ? -1 : b.number ? 1 : 0) || a.mid - b.mid);
    const warnings = [
      parentWarning,
      comment.error ? `评论区读取失败：${comment.error}` : "",
      comment.truncated ? `评论区已达到 ${config.replyLimit} 条消息的读取上限` : "",
      !episodes.length ? "该帖子没有可播放的视频，或讨论区当前不可访问" : ""
    ].filter(Boolean);
    list2.push({
      ...await toVod(runtime, request, { ...payload, ...title, size: info?.size || 0, preview: embeddedPreview(siblings) }),
      vod_id: id,
      vod_content: [payload.channel, messageText(caption), ...warnings].filter(Boolean).join("\n"),
      vod_play_from: episodes.length ? "Telegram" : "",
      vod_play_url: episodes.map((item) => `${item.label}$${item.token}`).join("#"),
      ...warnings.length ? { warnings } : {}
    });
  }
  return { list: list2 };
}
async function* downloadRange(runtime, peer, mid, message, range, signal) {
  const client = await runtime.getDownloadClient();
  const original = videoInfo(message);
  let position = range.start, attempts = 0;
  while (position <= range.end) {
    runtime.checkFloodWait();
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", cancel, { once: true });
    const iterator = client.iterDownload(mediaForDownload(message), {
      offset: position,
      limit: range.end - position + 1,
      requestSize: 512 * 1024,
      signal: controller.signal
    });
    try {
      while (position <= range.end) {
        if (signal.aborted) return;
        const timer = setTimeout(cancel, 3e4);
        let next;
        try {
          next = await iterator.next();
        } finally {
          clearTimeout(timer);
        }
        if (signal.aborted) return;
        if (next.done) throw tgError("Telegram 返回的媒体数据不完整", 502);
        const chunk = Buffer.from(next.value).subarray(0, range.end - position + 1);
        if (!chunk.length) throw tgError("Telegram 返回了空媒体分片", 502);
        position += chunk.length;
        yield chunk;
      }
      return;
    } catch (error) {
      if (signal.aborted) return;
      error = runtime.recordFlood(error);
      if (isTGFloodError(error)) throw error;
      const code = String(error?.errorMessage || error?.message || "");
      if (!/FILE_REFERENCE_(?:\d+_)?(?:EXPIRED|INVALID)/.test(code) || attempts++ >= 2) throw tgError(describeTGError(error), error.statusCode || 502);
      message = await getMessage(runtime, peer, mid, true);
      const refreshed = videoInfo(message);
      if (!refreshed || String(refreshed.document.id) !== String(original.document.id) || refreshed.size !== original.size) throw tgError("视频文件已变化，请重新播放", 409);
    } finally {
      controller.abort();
      signal.removeEventListener("abort", cancel);
      await iterator.return?.();
    }
  }
}
async function stream(request, reply) {
  const runtime = getTGVideo(request.server);
  const payload = await runtime.decode(request.query.token, "stream");
  const message = await getMessage(runtime, payload.peer, payload.mid);
  const info = videoInfo(message);
  if (!info) throw tgError("该消息不是可播放的视频", 404);
  const etag = `"${info.document.id}-${info.size}"`;
  const range = parseByteRange(request.headers["if-range"] && request.headers["if-range"] !== etag ? "" : request.headers.range, info.size);
  reply.code(range.status).header("Accept-Ranges", "bytes").header("ETag", etag).header("Cache-Control", "private, no-store");
  if (range.status === 416) return reply.header("Content-Range", `bytes */${info.size}`).header("Content-Length", "0").send();
  reply.type(info.mime).header("Content-Length", String(range.length));
  if (range.status === 206) reply.header("Content-Range", `bytes ${range.start}-${range.end}/${info.size}`);
  if (request.method === "HEAD") return reply.send();
  if (request.raw.aborted || reply.raw.destroyed) return reply;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  runtime.streams.add(controller);
  request.raw.on("aborted", cancel);
  reply.raw.on("close", cancel);
  const cleanup = () => {
    controller.abort();
    runtime.streams.delete(controller);
    request.raw.removeListener("aborted", cancel);
    reply.raw.removeListener("close", cancel);
  };
  const iterator = downloadRange(runtime, payload.peer, payload.mid, message, range, controller.signal);
  let first;
  try {
    first = await iterator.next();
  } catch (error) {
    cleanup();
    throw error;
  }
  if (first.done) {
    cleanup();
    return reply.send();
  }
  const body = Readable.from((async function* () {
    try {
      yield first.value;
      yield* iterator;
    } finally {
      await iterator.return?.();
    }
  })(), { objectMode: false });
  body.once("close", cleanup);
  return reply.send(body);
}
async function thumb(request, reply) {
  const runtime = getTGVideo(request.server), payload = await runtime.decode(request.query.token, "vod");
  const key = `thumb:${payload.peer.type}:${payload.peer.id}:${payload.mid}`;
  const entry = runtime.cache.get(key);
  if (!entry || entry.expires <= Date.now()) {
    runtime.cache.delete(key);
    return reply.code(204).send();
  }
  return reply.type("image/jpeg").header("Cache-Control", "private, max-age=120").send(entry.value);
}
var run = (handler) => async (request, reply) => {
  try {
    return await handler(request, reply);
  } catch (error) {
    for (const header of ["Content-Length", "Content-Range", "Content-Type"]) reply.removeHeader(header);
    if (error.retryAfter) reply.header("Retry-After", String(error.retryAfter));
    return reply.code(error?.statusCode || 503).send({ error: describeTGError(error) });
  }
};
var tgvideo_default = {
  meta: { key: "tgvideo", name: "TG视频", type: 3 },
  api: async (fastify) => {
    fastify.addHook("onClose", () => closeTGVideo(fastify));
    fastify.post("/init", run(async () => ({})));
    fastify.post("/home", run(async (request) => {
      const config = await getTGVideo(request.server).readConfig();
      return { class: config.channels.map((channel) => ({ type_id: channel.ref, type_name: channel.name || channel.ref })) };
    }));
    fastify.post("/category", run((request) => list(request)));
    fastify.post("/search", run((request) => list(request, true)));
    fastify.post("/detail", run(detail));
    fastify.post("/play", run(async (request) => {
      const runtime = getTGVideo(request.server), payload = await runtime.decode(request.body?.id, "vod");
      const info = videoInfo(await getMessage(runtime, payload.peer, payload.mid));
      if (!info) throw tgError("该消息没有可播放的视频", 404);
      const token = await runtime.token("stream", { peer: payload.peer, mid: payload.mid, expires: Date.now() + 24 * 60 * 60 * 1e3 });
      return { parse: 0, url: `${baseUrl(request)}/stream/video.${info.extension}?token=${token}`, extra: { nodanmu: true } };
    }));
    fastify.get("/stream/:file", { exposeHeadRoute: false }, run(stream));
    fastify.head("/stream/:file", run(stream));
    fastify.get("/thumb", run(thumb));
  }
};
export {
  tgvideo_default as default,
  downloadRange,
  episodeNumber,
  isAd,
  parseByteRange,
  parseTitle,
  videoInfo
};
