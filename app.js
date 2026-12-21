"use strict";
/* CrossPost96 demo flow.
   Honest scope: this is a front-end demo. Real TikTok login and posting
   open after TikTok approval. MSR 4096 fingerprint approval (96) is not
   installed yet; it is added after TikTok approval. */

function normalizeHandle(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/^@+/, "").trim().toLowerCase();
}

function isValidHandle(handle) {
  return /^[a-z0-9._]{2,30}$/.test(handle);
}

var SHORTS_PER_PAGE = 5;
function batchPage(items, page, perPage) {
  var list = Array.isArray(items) ? items : [];
  var size = perPage || SHORTS_PER_PAGE;
  var pages = Math.max(1, Math.ceil(list.length / size));
  var current = Math.min(Math.max(1, page || 1), pages);
  return { items: list.slice((current-1)*size, current*size), page: current, pages: pages, total: list.length, hasPrev: current>1, hasNext: current<pages };
}
function createState() {
  return { youtube: null, tiktok: null, posts: [] };
}

function sameHandle(state) {
  if (!state.youtube || !state.tiktok) return null;
  return state.youtube === state.tiktok;
}

function connect(state, platform, rawHandle) {
  var handle = normalizeHandle(rawHandle);
  if (!isValidHandle(handle)) {
    return { ok: false, error: "Enter a valid handle, for example @beastmodeasia." };
  }
  state[platform] = handle;
  var match = sameHandle(state);
  if (match === false) {
    return {
      ok: true,
      handle: handle,
      match: false,
      message: "Connected @" + handle + ", but handles do not match: YouTube @" +
        state.youtube + " vs TikTok @" + state.tiktok +
        ". Posting is blocked until both handles are exactly the same."
    };
  }
  if (match === true) {
    return {
      ok: true,
      handle: handle,
      match: true,
      message: "Same-handle check passed: @" + handle + " on both YouTube and TikTok."
    };
  }
  return {
    ok: true,
    handle: handle,
    match: null,
    message: "Connected @" + handle + " (demo). Now connect the other account with the exact same handle."
  };
}

function isVideoFile(file) {
  if (!file || !file.name) return false;
  if (file.type && String(file.type).indexOf("video/") === 0) return true;
  return /\.(mp4|mov|webm|m4v|avi|mkv)$/i.test(String(file.name));
}

function formatBytes(bytes) {
  var n = Number(bytes) || 0;
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
  return (n / (1024 * 1024)).toFixed(1) + " MB";
}

function formatDuration(seconds) {
  if (seconds === null || seconds === undefined || seconds === "") return "duration unknown";
  var n = Number(seconds);
  if (!isFinite(n) || n < 0) return "duration unknown";
  var total = Math.round(n);
  var m = Math.floor(total / 60);
  var sec = total % 60;
  return m + ":" + (sec < 10 ? "0" : "") + sec;
}

function parseYouTubeShortUrl(raw) {
  var text = String(raw || "").trim();
  var m = text.match(/youtube\.com\/shorts\/([A-Za-z0-9_-]{6,})/) ||
    text.match(/youtu\.be\/([A-Za-z0-9_-]{6,})/) ||
    text.match(/youtube\.com\/watch\?[^#]*v=([A-Za-z0-9_-]{6,})/);
  return m ? m[1] : null;
}

function hasSelectedVideo(video) {
  if (!video) return false;
  if (video.source === "youtube") return !!parseYouTubeShortUrl(video.youtubeUrl || "");
  return isVideoFile(video);
}

function publishErrors(state, draft) {
  var errors = [];
  if (!state.youtube) errors.push("Connect YouTube first.");
  if (!state.tiktok) errors.push("Connect TikTok first.");
  if (state.youtube && state.tiktok && state.youtube !== state.tiktok) {
    errors.push("Handles do not match: YouTube @" + state.youtube +
      " vs TikTok @" + state.tiktok + ". Posting blocked.");
  }
  if (!draft || !hasSelectedVideo(draft.video)) errors.push("Select a video first: a YouTube Short or a video file.");
  if (!draft || !String(draft.title || "").trim()) errors.push("Enter a video title.");
  if (!draft || !String(draft.caption || "").trim()) errors.push("Enter a caption.");
  if (!draft || draft.confirmed !== true) {
    errors.push("Tick the confirmation box: you confirm this exact video and caption.");
  }
  return errors;
}

function createPost(state, draft, mode) {
  var errors = publishErrors(state, draft);
  if (errors.length) return { ok: false, errors: errors };
  var entry = {
    status: mode === "schedule" ? "Queued" : "Live preview",
    mode: mode === "schedule" ? "schedule" : "publish",
    title: String(draft.title).trim(),
    caption: String(draft.caption).trim(),
    handle: state.tiktok,
    videoName: draft.video.name || draft.video.youtubeUrl,
    videoSource: draft.video.source || "file",
    youtubeUrl: draft.video.youtubeUrl || "",
    videoSize: draft.video.size || 0,
    videoDuration: draft.video.duration || null,
    aiLabel: true,
    note: mode === "schedule"
      ? "Demo queue entry. Real scheduling opens after TikTok approval."
      : "Demo preview only. Real TikTok posting opens after TikTok approval."
  };
  state.posts.unshift(entry);
  return { ok: true, entry: entry };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    batchPage: batchPage, SHORTS_PER_PAGE: SHORTS_PER_PAGE,
    normalizeHandle: normalizeHandle,
    isValidHandle: isValidHandle,
    createState: createState,
    sameHandle: sameHandle,
    connect: connect,
    isVideoFile: isVideoFile,
    parseYouTubeShortUrl: parseYouTubeShortUrl,
    hasSelectedVideo: hasSelectedVideo,
    formatBytes: formatBytes,
    formatDuration: formatDuration,
    publishErrors: publishErrors,
    createPost: createPost
  };
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", function () {
    var state = createState();
    var selectedVideo = null;
    var previewUrl = null;
    try {
      var saved = JSON.parse(localStorage.getItem("crosspost96-demo") || "{}");
      if (isValidHandle(saved.youtube || "")) state.youtube = saved.youtube;
      if (isValidHandle(saved.tiktok || "")) state.tiktok = saved.tiktok;
    } catch (e) { /* demo state is optional */ }

    function $(id) { return document.getElementById(id); }
    var params = new URLSearchParams(window.location.search);
    if (params.get("ownership") === "google" && isValidHandle(params.get("youtube_handle") || "")) {
      state.youtube = normalizeHandle(params.get("youtube_handle"));
      state.youtubeTitle = params.get("youtube_title") || "";
    }
    function save() {
      try {
        localStorage.setItem("crosspost96-demo",
          JSON.stringify({ youtube: state.youtube, tiktok: state.tiktok }));
      } catch (e) { /* ignore */ }
    }
    function setMsg(el, text, ok) {
      el.textContent = text;
      el.className = "msg " + (ok ? "ok" : "err");
      el.hidden = !text;
    }
    function refresh() {
      $("state-youtube").textContent = state.youtube
        ? "@" + state.youtube + (state.youtubeTitle ? " (" + state.youtubeTitle + ")" : "") + " ownership confirmed by Google" : "Not connected";
      $("state-tiktok").textContent = state.tiktok
        ? "@" + state.tiktok + " connected (demo) · AI label on" : "Not connected · AI label on";
      var match = sameHandle(state);
      var banner = $("handle-check-result");
      if (match === true) {
        setMsg(banner, "Same-handle check passed: @" + state.youtube +
          " on both YouTube and TikTok.", true);
      } else if (match === false) {
        setMsg(banner, "Same-handle check failed: YouTube @" + state.youtube +
          " vs TikTok @" + state.tiktok + ". Posting is blocked.", false);
      } else {
        banner.hidden = true;
      }
      save();
    }
    function openPanel(platform) {
      var panel = $("panel-" + platform);
      panel.hidden = false;
      panel.scrollIntoView({ behavior: "smooth", block: "center" });
      $("input-" + platform).focus();
    }
    function doConnect(platform) {
      var result = connect(state, platform, $("input-" + platform).value);
      setMsg($("msg-" + platform),
        result.ok ? result.message : result.error,
        result.ok && result.match !== false);
      refresh();
      if (result.ok && result.match === true) {
        $("dashboard").scrollIntoView({ behavior: "smooth" });
      }
    }
    function doPost(mode) {
      var draft = {
        video: selectedVideo,
        title: $("input-title").value,
        caption: $("input-caption").value,
        confirmed: $("input-confirm").checked
      };
      var result = createPost(state, draft, mode);
      var msg = $("msg-post");
      if (!result.ok) {
        setMsg(msg, result.errors.join(" "), false);
        return;
      }
      var list = $("status-list");
      var empty = $("status-empty");
      if (empty) empty.remove();
      var row = document.createElement("div");
      row.className = "status-row";
      var badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = result.entry.status;
      var body = document.createElement("div");
      var title = document.createElement("strong");
      title.textContent = result.entry.title + " → @" + result.entry.handle;
      var detail = document.createElement("p");
      detail.textContent = result.entry.videoName + " (" +
        formatBytes(result.entry.videoSize) + ", " +
        formatDuration(result.entry.videoDuration) + ") · " + result.entry.caption +
        " · AI label on · " + result.entry.note;
      body.appendChild(title);
      body.appendChild(detail);
      row.appendChild(badge);
      row.appendChild(body);
      list.prepend(row);
      $("input-confirm").checked = false;
      setMsg(msg, result.entry.status + ": \"" + result.entry.title +
        "\" added to your status list (demo).", true);
    }

    function clearVideo() {
      selectedVideo = null;
      if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
      var preview = $("video-preview");
      preview.removeAttribute("src");
      preview.hidden = true;
      $("video-meta").hidden = true;
      var frame = $("video-embed");
      frame.removeAttribute("src");
      frame.hidden = true;
      $("btn-remove-video").hidden = true;
      $("input-video").value = "";
    }
    function showVideoMeta() {
      if (!selectedVideo) return;
      var meta = $("video-meta");
      meta.textContent = selectedVideo.name + " · " + formatBytes(selectedVideo.size) +
        " · " + formatDuration(selectedVideo.duration);
      meta.hidden = false;
    }
    function selectYouTubeShort(videoId, title) {
      clearVideo();
      selectedVideo = {
        source: "youtube",
        name: title || ("YouTube Short " + videoId),
        youtubeUrl: "https://youtube.com/shorts/" + videoId,
        videoId: videoId, size: 0, duration: null
      };
      var frame = $("video-embed");
      frame.src = "https://www.youtube-nocookie.com/embed/" + videoId;
      frame.hidden = false;
      $("btn-remove-video").hidden = false;
      var meta = $("video-meta");
      meta.textContent = selectedVideo.name + " · " + selectedVideo.youtubeUrl;
      meta.hidden = false;
      if (title && !$("input-title").value.trim()) $("input-title").value = title;
      setMsg($("msg-post"), "YouTube Short selected (demo). Real posting opens after TikTok approval.", true);
    }
    $("btn-use-short-url").addEventListener("click", function () {
      var id = parseYouTubeShortUrl($("input-short-url").value);
      if (!id) {
        setMsg($("msg-post"), "Paste a valid YouTube Shorts link, for example https://youtube.com/shorts/VIDEO_ID", false);
        return;
      }
      selectYouTubeShort(id, "");
      fetch("https://www.youtube.com/oembed?url=" +
        encodeURIComponent("https://youtube.com/shorts/" + id) + "&format=json")
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (data && data.title && selectedVideo && selectedVideo.videoId === id) {
            selectedVideo.name = data.title;
            if (!$("input-title").value.trim() || $("input-title").value.indexOf("YouTube Short") === 0) {
              $("input-title").value = data.title;
            }
            $("video-meta").textContent = data.title + " · " + selectedVideo.youtubeUrl +
              (data.author_name ? " · " + data.author_name : "");
          }
        }).catch(function () { /* title stays manual */ });
    });
    var allShorts = [], shortsPage = 1;
    function renderShortsPage() {
      var batch = batchPage(allShorts, shortsPage, SHORTS_PER_PAGE);
      shortsPage = batch.page;
      var list = $("shorts-list"); list.innerHTML = "";
      batch.items.forEach(function (short) {
        var btn = document.createElement("button");
        btn.type = "button"; btn.className = "short-item";
        btn.textContent = short.title || short.youtube_url;
        btn.addEventListener("click", function () { selectYouTubeShort(short.video_id, short.title); });
        list.appendChild(btn);
      });
      $("shorts-pager").hidden = batch.total === 0;
      $("shorts-page-count").textContent = "Page " + batch.page + " of " + batch.pages + " · " + batch.total + " Shorts";
      $("btn-shorts-prev").disabled = !batch.hasPrev;
      $("btn-shorts-next").disabled = !batch.hasNext;
    }
    $("btn-shorts-prev").addEventListener("click", function () { shortsPage -= 1; renderShortsPage(); });
    $("btn-shorts-next").addEventListener("click", function () { shortsPage += 1; renderShortsPage(); });
    $("btn-load-shorts").addEventListener("click", function () {
      var handle = state.youtube || normalizeHandle($("input-youtube").value);
      if (!isValidHandle(handle || "")) {
        setMsg($("msg-post"), "Connect YouTube first, then load your Shorts.", false);
        return;
      }
      setMsg($("msg-post"), "Loading Shorts for @" + handle + "...", true);
      fetch("https://crosspost96-connector.sultanramzanrana.workers.dev/api/youtube/channel?handle=" + encodeURIComponent(handle))
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (res) {
          if (!res.ok || !res.d.channel) throw new Error("backend");
          return fetch("https://crosspost96-connector.sultanramzanrana.workers.dev/api/youtube/shorts?channel_id=" +
            encodeURIComponent(res.d.channel.channel_id));
        })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          allShorts = data.shorts || [];
          shortsPage = 1;
          renderShortsPage();
          setMsg($("msg-post"), allShorts.length +
            " Shorts loaded, 5 at a time. Tap one to select it, Next for more.", true);
        })
        .catch(function () {
          setMsg($("msg-post"),
            "Shorts list backend is not deployed yet. Paste your Shorts link below, or choose a video file. Real list loads after the free Worker deploy.", false);
        });
    });

    $("btn-select-video").addEventListener("click", function () { $("input-video").click(); });
    $("btn-remove-video").addEventListener("click", clearVideo);
    $("input-video").addEventListener("change", function (event) {
      var file = event.target.files && event.target.files[0];
      if (!file) { clearVideo(); return; }
      if (!isVideoFile(file)) {
        clearVideo();
        setMsg($("msg-post"), "That file is not a video. Select a video file.", false);
        return;
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(file);
      selectedVideo = { name: file.name, size: file.size, type: file.type, duration: null };
      var preview = $("video-preview");
      preview.src = previewUrl;
      preview.hidden = false;
      $("btn-remove-video").hidden = false;
      showVideoMeta();
      preview.onloadedmetadata = function () {
        if (selectedVideo) selectedVideo.duration = preview.duration;
        showVideoMeta();
      };
      if (!$("input-title").value.trim()) {
        $("input-title").value = file.name.replace(/\.[^.]+$/, "");
      }
      setMsg($("msg-post"), "Video selected: " + file.name + " (demo preview only, not uploaded).", true);
    });

    $("btn-connect-youtube").addEventListener("click", function () { openPanel("youtube"); });
    $("btn-connect-tiktok").addEventListener("click", function () { openPanel("tiktok"); });
    $("btn-do-connect-youtube").addEventListener("click", function () {
      // Ownership only via Google OAuth (mine=true), never handle alone.
      setMsg($("msg-youtube"), "Opening Google sign-in to confirm your channel...", true);
      fetch("https://crosspost96-connector.sultanramzanrana.workers.dev/auth/google/start", { redirect: "manual" })
        .then(function (r) {
          if (r.status === 503 || r.status === 404) {
            setMsg($("msg-youtube"), "Google login setup needed: OAuth client is not configured yet. Sultan step guide: GOOGLE-OAUTH-SETUP.md. Handle alone does not connect YouTube.", false);
          } else {
            window.location.href = "https://crosspost96-connector.sultanramzanrana.workers.dev/auth/google/start";
          }
        })
        .catch(function () {
          setMsg($("msg-youtube"), "Google login setup needed: connector backend is not deployed yet. Handle alone does not connect YouTube.", false);
        });
    });
    $("btn-do-connect-tiktok").addEventListener("click", function () { doConnect("tiktok"); });
    $("btn-publish").addEventListener("click", function () { doPost("publish"); });
    $("btn-schedule").addEventListener("click", function () { doPost("schedule"); });
    ["youtube", "tiktok"].forEach(function (platform) {
      $("input-" + platform).addEventListener("keydown", function (event) {
        if (event.key === "Enter") doConnect(platform);
      });
      if (state[platform]) {
        $("panel-" + platform).hidden = false;
        $("input-" + platform).value = "@" + state[platform];
      }
    });
    refresh();
  });
}
