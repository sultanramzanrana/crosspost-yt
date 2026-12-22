"use strict";
/* CrossPost96 flow. Honest scope: real posting opens after platform
   approval. 96 Security is background protection, never a gate;
   fingerprint approval is optional for sensitive actions. A typed
   handle proves nothing: only Google/TikTok OAuth connect proof counts. */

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
var DIRECTION_YT_TT = "youtube-to-tiktok";
var DIRECTION_TT_YT = "tiktok-to-youtube";
function normalizeDirection(raw) {
  return raw === DIRECTION_TT_YT ? DIRECTION_TT_YT : DIRECTION_YT_TT;
}
function directionMeta(direction) {
  return normalizeDirection(direction) === DIRECTION_TT_YT
    ? { direction: DIRECTION_TT_YT, source: "TikTok", destination: "YouTube",
        loadLabel: "Load my TikTok videos", pasteLabel: "Or paste a TikTok video link",
        pastePlaceholder: "https://www.tiktok.com/@handle/video/VIDEO_ID",
        note: "Posting your TikTok video to your same-handle YouTube as a Short. One connect covers both directions." }
    : { direction: DIRECTION_YT_TT, source: "YouTube", destination: "TikTok",
        loadLabel: "Load my YouTube Shorts", pasteLabel: "Or paste a YouTube Shorts link",
        pastePlaceholder: "https://youtube.com/shorts/VIDEO_ID",
        note: "Posting your YouTube Short to your same-handle TikTok." };
}
function textLimits(direction) {
  return normalizeDirection(direction) === DIRECTION_TT_YT
    ? { title: 100, caption: 5000 } : { title: 2200, caption: 2200 };
}
function trimToLimit(value, max) {
  var text = String(value || "");
  return text.length > max ? text.slice(0, max).replace(/\s+$/, "") : text;
}
function trimmedDraftText(direction, title, caption) {
  var limits = textLimits(direction);
  return { title: trimToLimit(String(title || "").trim(), limits.title),
    caption: trimToLimit(String(caption || "").trim(), limits.caption) };
}
function parseTikTokVideoUrl(raw) {
  var m = String(raw || "").trim().match(/tiktok\.com\/@[A-Za-z0-9._-]+\/video\/(\d{6,})/);
  return m ? m[1] : null;
}
function createState() {
  return { youtube: null, tiktok: null, posts: [], direction: DIRECTION_YT_TT };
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
    message: "Handle noted @" + handle + ". Now connect the other account with the exact same handle."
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
  if (video.source === "tiktok") return !!parseTikTokVideoUrl(video.tiktokUrl || "");
  return isVideoFile(video);
}

var PRIVACY_LABELS = { PUBLIC_TO_EVERYONE: "Public", MUTUAL_FOLLOW_FRIENDS: "Friends",
  FOLLOWER_OF_CREATOR: "Followers", SELF_ONLY: "Only me" };
function privacyLabel(value) { return PRIVACY_LABELS[value] || value || ""; }
// TikTok Direct Post rules: privacy manually selected (no default),
// comment/duet/stitch manually turned on, commercial disclosure off by
// default and, when on, Your brand and/or Branded content selected;
// branded content can never be private.
function tiktokSettingsErrors(settings, creator, durationSec) {
  var errors = [];
  if (!creator) errors.push("TikTok account settings are still loading. Wait for your TikTok nickname to appear, then publish.");
  var t = settings || {};
  if (!t.privacy_level) errors.push("Select who can watch this TikTok video (privacy).");
  else if (creator && (creator.privacy_level_options || []).indexOf(t.privacy_level) < 0)
    errors.push("That privacy level is not available for your TikTok account. Select another one.");
  if (creator && ((creator.comment_disabled && t.allow_comment) ||
      (creator.duet_disabled && t.allow_duet) ||
      (creator.stitch_disabled && t.allow_stitch)))
    errors.push("An interaction you allowed is disabled in your TikTok account settings. Turn it off here.");
  if (t.commercial_content && !t.brand_organic && !t.brand_content)
    errors.push("Commercial disclosure is on: select Your brand and/or Branded content, or turn disclosure off.");
  if (t.brand_content && t.privacy_level === "SELF_ONLY")
    errors.push("Branded content cannot be private (Only me). Choose another privacy level or turn Branded content off.");
  if (creator && creator.max_video_post_duration_sec && durationSec &&
      durationSec > creator.max_video_post_duration_sec)
    errors.push("This video is longer than your TikTok account limit (" +
      creator.max_video_post_duration_sec + " seconds).");
  return errors;
}
function publishErrors(state, draft) {
  var errors = [];
  if (!state.youtube) errors.push("Connect YouTube first.");
  if (!state.tiktok) errors.push("Connect TikTok first.");
  if (state.youtube && state.tiktok && state.youtube !== state.tiktok) {
    errors.push("Handles do not match: YouTube @" + state.youtube +
      " vs TikTok @" + state.tiktok + ". Posting blocked.");
  }
  if (!draft || !hasSelectedVideo(draft.video)) {
    errors.push(normalizeDirection(state && state.direction) === DIRECTION_TT_YT
      ? "Select a video first: one of your TikTok videos."
      : "Select a video first: one of your YouTube Shorts.");
  }
  if (!draft || !String(draft.title || "").trim()) errors.push("Enter a video title.");
  if (!draft || !String(draft.caption || "").trim()) errors.push("Enter a caption.");
  if (!draft || typeof draft.isAi !== "boolean") {
    errors.push("Declare if this video is AI: Yes (label on) or No (no label).");
  }
  if (normalizeDirection(state && state.direction) !== DIRECTION_TT_YT && draft) {
    errors = errors.concat(tiktokSettingsErrors(draft.tiktokSettings,
      draft.creatorInfo, draft.video && draft.video.duration));
  }
  if (!draft || draft.confirmed !== true) {
    errors.push("Tick the confirmation box: you confirm this exact video and caption.");
  }
  return errors;
}

function createPost(state, draft, mode) {
  var errors = publishErrors(state, draft);
  if (errors.length) return { ok: false, errors: errors };
  var meta = directionMeta(state.direction);
  var text = trimmedDraftText(state.direction, draft.title, draft.caption);
  var entry = {
    status: mode === "schedule" ? "Scheduled" : "Approved — not published",
    mode: mode === "schedule" ? "schedule" : "publish",
    direction: meta.direction, source: meta.source, destination: meta.destination,
    title: text.title,
    caption: text.caption,
    handle: state.tiktok,
    videoName: draft.video.name || draft.video.youtubeUrl || draft.video.tiktokUrl,
    videoSource: draft.video.source || "file",
    youtubeUrl: draft.video.youtubeUrl || "",
    tiktokUrl: draft.video.tiktokUrl || "",
    videoSize: draft.video.size || 0,
    videoDuration: draft.video.duration || null,
    isAi: draft.isAi === true, aiLabel: draft.isAi === true, security96: "background", gate96Approved: draft.gateApproved === true,
    note: mode === "schedule"
      ? "Scheduled record only: it will not post automatically until the scheduler is live. Published shows only after the real upload succeeds."
      : "Approved only. Published shows only after the real platform upload succeeds."
  };
  state.posts.unshift(entry);
  return { ok: true, entry: entry };
}

function confirmEndpoint(direction) {
  return normalizeDirection(direction) === DIRECTION_TT_YT
    ? "/post/confirm-youtube" : "/post/confirm";
}
// HTTP 202 (or a processing status in the body) means the platform
// accepted the upload but it is not live yet: show Processing, never
// Published live, and the dashboard never counts it as published.
function publishResultState(httpStatus, body) {
  if (!body || body.ok !== true) return "failed";
  if (httpStatus === 202 || body.status === "processing" ||
      body.processing === true) return "processing";
  return "published";
}
// Direct-to-platform only: CrossPost96 stores no video file on its
// server. Selecting an already-posted video, or tapping Approve or
// Publish, never opens a gallery (there is no gallery/file button and
// no file input at all). Direct transfer of an already-posted video is
// not available through official APIs, so that exact limit is shown
// plainly; a new original is dropped or pasted onto the composer, stays
// in browser memory, and streams directly to the destination platform
// in the publish request.
var OFFICIAL_LIMIT_MESSAGE =
  "Direct transfer of an already-posted video is not possible through official APIs: " +
  "the YouTube Data API provides metadata only and has no video download endpoint (YouTube Developer Policies prohibit downloading or storing YouTube audiovisual content without prior written approval), " +
  "the TikTok Display API returns metadata only with no download_url or file, and TikTok PULL_FROM_URL only accepts a domain or URL prefix verified as owned by the app, so youtube.com and tiktok.com links cannot be pulled. " +
  "Nothing was posted. To publish this video to the other platform, drop or paste your own original here: it streams directly to the destination platform and is not stored on the CrossPost96 server.";
function publishFileError(draft) {
  if (draft && draft.video && draft.video.file) return "";
  return OFFICIAL_LIMIT_MESSAGE;
}
function isPlatformVideo(video) {
  return !!(video && (video.youtubeUrl || video.tiktokUrl));
}
// A selected Short/TikTok link carries title + URL only; the upload
// APIs need the original file bytes, and neither platform API offers
// a download of the creator's video. So the file is attached to the
// selected video (keeping its URL/title) instead of replacing it.
function attachFileToVideo(video, file) {
  var base = (video && (video.youtubeUrl || video.tiktokUrl)) ? video : {};
  return Object.assign({}, base, {
    name: base.name || file.name, fileName: file.name,
    size: file.size, type: file.type,
    duration: base.duration || null, file: file });
}
function gateBindingKey(state, draft) {
  if (!state || !draft) return "";
  var video = draft.video || {};
  var text = trimmedDraftText(state.direction, draft.title, draft.caption);
  return [normalizeDirection(state.direction), state.tiktok || "",
    video.youtubeUrl || video.tiktokUrl || video.name || "",
    text.title, text.caption,
    draft.isAi === true ? "ai" : draft.isAi === false ? "not-ai" : "undeclared",
    JSON.stringify(draft.tiktokSettings || null)].join("|");
}

// ---- Plan / habit (Sultan pricing lock, 2026-12-22) ----
// One direction free 3 months, both directions free 1 month,
// scheduling free 15 days. Habit: streak, queue ready, reminders,
// saved defaults. No payment yet; expiry shows a clear upgrade prompt.
var PLAN = { singleDays: 90, bothDays: 30, scheduleDays: 15, oneDirectionUsd: 5, bothDirectionsUsd: 9, scheduleAddonUsd: 3, extraHandleUsd: 5 };
function daysLeft(untilMs, nowMs) {
  if (!untilMs) return null;
  return Math.max(0, Math.ceil((untilMs - (nowMs || Date.now())) / 86400000));
}
function planSummary(plan, nowMs) {
  if (!plan) return "Free trial: one direction 3 months, both directions 1 month, scheduling 15 days.";
  var parts = [];
  if (plan.single_days_left !== null && plan.single_days_left !== undefined)
    parts.push("First direction free: " + plan.single_days_left + " days left");
  if (plan.both_days_left !== null && plan.both_days_left !== undefined)
    parts.push("Both directions free: " + plan.both_days_left + " days left");
  if (plan.schedule_days_left !== null && plan.schedule_days_left !== undefined)
    parts.push("Scheduling free: " + plan.schedule_days_left + " days left");
  return parts.length ? parts.join(" · ") : "Free trial active.";
}
function streakCount(days, today) {
  var set = {}; (days || []).forEach(function (d) { set[d] = true; });
  var count = 0; var cursor = new Date(today + "T12:00:00");
  if (!set[today]) cursor.setDate(cursor.getDate() - 1);
  while (true) {
    var key = cursor.getFullYear() + "-" +
      String(cursor.getMonth() + 1).padStart(2, "0") + "-" +
      String(cursor.getDate()).padStart(2, "0");
    if (!set[key]) break;
    count += 1; cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}
function habitReminder(habit, today) {
  var streak = streakCount(habit && habit.days, today);
  var queued = habit && habit.queue ? habit.queue.length : 0;
  if (queued > 0) return "Queue ready: " + queued + " post(s) waiting. Keep your " + streak + "-day streak alive.";
  if (streak > 0 && !(habit.days || []).includes(today))
    return "Your " + streak + "-day streak is waiting: post or schedule one video today to keep it.";
  if (streak > 0) return streak + "-day streak. Queue tomorrow's post now so it is ready.";
  return "Start your streak: queue one post today, your defaults are saved for next time.";
}
function postingRow(p) {
  p = p || {};
  var approved = p.approved_by || {};
  return {
    post: p.post || p.video_id || "",
    cross: p.cross || ((p.source || "") + " -> " + (p.destination || "")),
    title: p.title || "",
    date: p.date || (p.created_at ? new Date(p.created_at).toISOString() : ""),
    approvedBy: (approved.handle || p.handle) ? "@" + (approved.handle || p.handle) : "Not recorded",
    aiLabel: p.ai_label === "on" || p.is_ai === true ? "On (AI)" : "Off (not AI)",
    status: p.status === "published" ? "Published"
      : p.status === "processing" ? "Processing \u2014 not published yet"
      : p.status === "scheduled-approved" ? "Scheduled"
      : p.status === "approved" ? "Approved — not published"
      : (p.status || "")
  };
}
// Dashboard stats from posting records: published only counts as a
// post; approved/scheduled/processing stay in the queue, never in
// posts today, posts total or the direction split.
function dashboardStats(postings, nowMs) {
  var rows = Array.isArray(postings) ? postings : [];
  var published = rows.filter(function (p) { return p.status === "published"; });
  var day = function (ms) { var d = new Date(ms);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
      "-" + String(d.getDate()).padStart(2, "0"); };
  var today = day(nowMs || Date.now());
  return {
    postsToday: published.filter(function (p) {
      return day(Date.parse(p.published_at || p.date || "")) === today; }).length,
    postsTotal: published.length,
    scheduled: rows.filter(function (p) { return p.status === "scheduled-approved"; }).length,
    youtubeToTiktok: published.filter(function (p) { return p.direction !== "tiktok-to-youtube"; }).length,
    tiktokToYoutube: published.filter(function (p) { return p.direction === "tiktok-to-youtube"; }).length,
    queue: rows.filter(function (p) { return p.status !== "published"; })
  };
}
function deviceHistoryLabel(devices) {
  // Never show device ids to the user: status + dates only.
  var devs = Array.isArray(devices) ? devices : [];
  if (!devs.length) return "Device: none added yet";
  var active = devs.filter(function (d) { return d.status === "active"; });
  var removed = devs.filter(function (d) { return d.status !== "active"; });
  var parts = [];
  if (active.length) parts.push("Device active" +
    (active[0].added_at ? " (added " +
      new Date(active[0].added_at).toISOString().slice(0, 10) + ")" : ""));
  if (removed.length) parts.push(removed.length +
    (removed.length === 1 ? " previous device removed" : " previous devices removed"));
  return parts.join(" \u00b7 ");
}

// AI auto-check: strong signs only (content credentials / AI tool
// metadata / explicit AI wording or hashtags in title, caption or
// file name). No sign found is reported honestly as no sign, never
// as proof the video is not AI; the user can always change Yes/No.
var AI_TOOL_NAMES = ["runway", "pika labs", "kling ai", "luma dream", "dream machine",
  "openai sora", "sora video", "google veo", "veo 3", "hailuo", "minimax video",
  "midjourney", "stable diffusion", "stable video", "d-id", "heygen", "synthesia",
  "elevenlabs", "eleven labs", "capcut ai", "ai avatar", "text to video", "text-to-video"];
function detectAi(text) {
  var t = " " + String(text || "").toLowerCase().replace(/[_-]+/g, " ") + " ";
  if (/\b(not ai|no ai|non ai|real video|100% real|no filter ai)\b/.test(t) &&
      !/#(ai|aivideo|aigenerated)\b/.test(t)) {
    return { isAi: false, reason: "the title says not AI" };
  }
  if (/c2pa|content ?credentials|trainedalgorithmicmedia|digital ?source ?type|ai generated|aigenerated|generated (with|by) ai|made with ai|ai video|ai generated content/.test(t) ||
      /#(ai|aivideo|aigenerated|aiart|aishorts|aitools)\b/.test(t)) {
    return { isAi: true, reason: "AI signs found in the video details" };
  }
  for (var i = 0; i < AI_TOOL_NAMES.length; i++) {
    if (t.indexOf(AI_TOOL_NAMES[i]) !== -1) {
      return { isAi: true, reason: "AI tool sign found: " + AI_TOOL_NAMES[i] };
    }
  }
  return null;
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
    publishErrors: publishErrors, confirmEndpoint: confirmEndpoint, publishResultState: publishResultState, publishFileError: publishFileError, attachFileToVideo: attachFileToVideo, OFFICIAL_LIMIT_MESSAGE: OFFICIAL_LIMIT_MESSAGE, isPlatformVideo: isPlatformVideo,
    textLimits: textLimits, trimToLimit: trimToLimit, trimmedDraftText: trimmedDraftText,
    createPost: createPost, gateBindingKey: gateBindingKey,
    normalizeDirection: normalizeDirection, directionMeta: directionMeta,
    parseTikTokVideoUrl: parseTikTokVideoUrl,
    DIRECTION_YT_TT: DIRECTION_YT_TT, DIRECTION_TT_YT: DIRECTION_TT_YT,
    PLAN: PLAN, daysLeft: daysLeft, planSummary: planSummary,
    streakCount: streakCount, habitReminder: habitReminder, postingRow: postingRow,
    deviceHistoryLabel: deviceHistoryLabel, dashboardStats: dashboardStats, detectAi: detectAi,
    privacyLabel: privacyLabel, tiktokSettingsErrors: tiktokSettingsErrors
  };
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", function () {
    var state = createState();
    var selectedVideo = null;
    var previewUrl = null;
    function renderDirect() {
      var note = $("official-limit-note"); if (!note) return;
      var show = isPlatformVideo(selectedVideo) && !selectedVideo.file;
      note.hidden = !show;
      if (show) note.textContent = OFFICIAL_LIMIT_MESSAGE;
    }
    try {
      var saved = JSON.parse(localStorage.getItem("crosspost96-demo") || "{}");
      state.youtubeProof = saved.youtubeProof || "";
      state.tiktokProof = saved.tiktokProof || "";
      if (isValidHandle(saved.youtube || "") && state.youtubeProof) state.youtube = saved.youtube;
      state.youtubeTitle = state.youtube ? (saved.youtubeTitle || "") : "";
      state.youtubeChannelId = state.youtube ? (saved.youtubeChannelId || "") : "";
      if (isValidHandle(saved.tiktok || "") && state.tiktokProof) {
        state.tiktok = saved.tiktok; state.tiktokReal = true;
      }
      state.direction = DIRECTION_YT_TT;
      state.tiktokScopes = state.tiktok ? (saved.tiktokScopes || "") : "";
      state.youtubeUploadGranted = state.youtube && saved.youtubeUploadGranted === true;
    } catch (e) { /* demo state is optional */ }

    function $(id) { return document.getElementById(id); }
    var GATE_API = "https://crosspost96-connector.sultanramzanrana.workers.dev";
    var MSR_API = "https://msr-4096.sultanramzanrana.workers.dev";
    var params = new URLSearchParams(window.location.search);
    var googleError = params.get("google_error") || "";
    var googleChoice = null;
    if (params.get("ownership") === "google-choice") {
      try { googleChoice = JSON.parse(params.get("youtube_channels") || "[]"); } catch (e) { googleChoice = []; }
    }
    if ((params.get("ownership") === "google" || params.get("ownership") === "google-no-handle") &&
        (isValidHandle(params.get("youtube_handle") || "") || params.get("youtube_title"))) {
      if (isValidHandle(params.get("youtube_handle") || "") && params.get("connect_proof")) {
        state.youtube = normalizeHandle(params.get("youtube_handle"));
        state.youtubeProof = params.get("connect_proof");
      }
      state.youtubeTitle = params.get("youtube_title") || "";
      state.youtubeChannelId = params.get("youtube_channel_id") || "";
    }
    if (params.get("tiktok_connected") === "1" && isValidHandle(params.get("tiktok_handle") || "") &&
        params.get("connect_proof")) {
      state.tiktok = normalizeHandle(params.get("tiktok_handle"));
      state.tiktokProof = params.get("connect_proof");
      state.tiktokReal = true;
      state.tiktokScopes = params.get("tiktok_scopes") || state.tiktokScopes || "";
    }
    if (params.get("youtube_upload_granted") === "1") state.youtubeUploadGranted = true;
    var habit = { days: [], queue: [], defaults: {} };
    try { habit = Object.assign(habit, JSON.parse(localStorage.getItem("crosspost96-habit") || "{}")); } catch (e) {}
    if (!Array.isArray(habit.days)) habit.days = [];
    if (!Array.isArray(habit.queue)) habit.queue = [];
    if (!habit.defaults || typeof habit.defaults !== "object") habit.defaults = {};
    function saveHabit() { try { localStorage.setItem("crosspost96-habit", JSON.stringify(habit)); } catch (e) {} }
    function todayKey() {
      var d = new Date();
      return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
        "-" + String(d.getDate()).padStart(2, "0");
    }
    function renderHabit() {
      var streakEl = $("kpi-streak"); if (!streakEl) return;
      var streak = streakCount(habit.days, todayKey());
      streakEl.textContent = String(streak);
      $("kpi-queue").textContent = habit.queue.length
        ? "Queue ready: " + habit.queue.length : "Queue empty";
      if (habit.defaults.caption && !$("input-caption").value) { $("input-caption").value = habit.defaults.caption; updateTextCounters(); }
      if (habit.defaults.time && $("input-schedule-time") && !$("input-schedule-time").value)
        $("input-schedule-time").value = habit.defaults.time;
    }
    function save() {
      try {
        localStorage.setItem("crosspost96-demo",
          JSON.stringify({ youtube: state.youtube, youtubeTitle: state.youtubeTitle || "", youtubeChannelId: state.youtubeChannelId || "", tiktok: state.tiktok, direction: state.direction, tiktokScopes: state.tiktokScopes || "", youtubeUploadGranted: !!state.youtubeUploadGranted, youtubeProof: state.youtubeProof || "", tiktokProof: state.tiktokProof || "" }));
      } catch (e) { /* ignore */ }
    }
    var toastTimers = {};
    function showToast(text, ok) {
      var region = $("toast-region"); if (!region || !text) return;
      // Duplicate toasts never stack: the same message replaces itself,
      // so repeated taps show exactly one message.
      Array.prototype.slice.call(region.children).forEach(function (old) {
        if (old.textContent === text) old.remove();
      });
      var toast = document.createElement("button");
      toast.type = "button";
      toast.className = "toast " + (ok ? "ok" : "err");
      toast.textContent = text;
      toast.addEventListener("click", function () { toast.remove(); });
      region.appendChild(toast);
      while (region.children.length > 3) region.firstChild.remove();
      setTimeout(function () { toast.classList.add("toast-out"); }, ok ? 4000 : 7000);
      setTimeout(function () { toast.remove(); }, ok ? 4500 : 7500);
    }
    function setMsg(el, text, ok) {
      // One-time toast only: never the same message inline AND as a toast.
      if (el) el.hidden = true;
      showToast(text, ok);
    }
    function proofHeaders() {
      var proof = state.tiktokProof || state.youtubeProof || "";
      return proof ? { Authorization: "Bearer " + proof } : {};
    }
    var creatorInfo = null, creatorLoading = false;
    function currentTikTokSettings() {
      var commercial = !!($("check-commercial") && $("check-commercial").checked);
      return {
        privacy_level: ($("select-privacy") || {}).value || "",
        allow_comment: !!($("check-allow-comment") && $("check-allow-comment").checked),
        allow_duet: !!($("check-allow-duet") && $("check-allow-duet").checked),
        allow_stitch: !!($("check-allow-stitch") && $("check-allow-stitch").checked),
        commercial_content: commercial,
        brand_organic: commercial && !!($("check-brand-organic") && $("check-brand-organic").checked),
        brand_content: commercial && !!($("check-brand-content") && $("check-brand-content").checked)
      };
    }
    function renderCreatorInfo() {
      var panel = $("tiktok-settings"); if (!panel) return;
      var show = normalizeDirection(state.direction) !== DIRECTION_TT_YT &&
        !!(state.youtube && state.tiktok && state.youtube === state.tiktok);
      panel.hidden = !show;
      if (!show) return;
      var ready = !!creatorInfo;
      ["select-privacy","check-allow-comment","check-allow-duet","check-allow-stitch","check-commercial"]
        .forEach(function (id) { var el = $(id); if (el) el.disabled = !ready; });
      var opts = $("commercial-options");
      if (opts) opts.hidden = !$("check-commercial").checked;
      ["check-brand-organic","check-brand-content"].forEach(function (id) {
        var el = $(id); if (el) el.disabled = !ready || !$("check-commercial").checked; });
      if (!ready) return;
      $("creator-name").textContent = creatorInfo.creator_nickname || ("@" + state.tiktok);
      $("creator-handle").textContent = "@" + (creatorInfo.creator_username || state.tiktok);
      var avatar = $("creator-avatar");
      if (avatar && creatorInfo.creator_avatar_url) {
        avatar.src = creatorInfo.creator_avatar_url; avatar.hidden = false;
      } else if (avatar) avatar.hidden = true;
      var sel = $("select-privacy"), chosen = sel.value;
      sel.innerHTML = '<option value="">Select privacy</option>';
      (creatorInfo.privacy_level_options || []).forEach(function (o) {
        var op = document.createElement("option");
        op.value = o; op.textContent = privacyLabel(o); sel.appendChild(op);
      });
      sel.value = (creatorInfo.privacy_level_options || []).indexOf(chosen) >= 0 ? chosen : "";
      [["check-allow-comment", creatorInfo.comment_disabled],
       ["check-allow-duet", creatorInfo.duet_disabled],
       ["check-allow-stitch", creatorInfo.stitch_disabled]].forEach(function (row) {
        var el = $(row[0]); if (!el) return;
        el.disabled = !!row[1]; if (row[1]) el.checked = false;
      });
      var note = $("creator-note");
      if (note) note.textContent = creatorInfo.sandbox
        ? "TikTok sandbox: this post will be private (Only me) until TikTok approves CrossPost96 for public posting."
        : "These settings come from your TikTok account. Select privacy for this post; comment, duet and stitch stay off unless you turn them on.";
      var cnote = $("commercial-note"), t = currentTikTokSettings();
      if (cnote) cnote.textContent = !t.commercial_content ? ""
        : t.brand_content && t.privacy_level === "SELF_ONLY"
          ? "Branded content cannot be private. Choose another privacy level."
          : t.brand_content ? "Your post will be labelled as branded content."
          : t.brand_organic ? "Your post will be labelled as promoting your own brand." : "";
    }
    function loadCreatorInfo() {
      if (creatorLoading || !state.tiktok || state.youtube !== state.tiktok ||
          normalizeDirection(state.direction) === DIRECTION_TT_YT) {
        renderCreatorInfo(); return;
      }
      creatorLoading = true; renderCreatorInfo();
      fetch(GATE_API + "/tiktok/creator-info", { method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" }, proofHeaders()),
        body: JSON.stringify({ handle: state.tiktok }) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          creatorLoading = false;
          if (res.ok && res.j.creator) { creatorInfo = res.j.creator; }
          else {
            creatorInfo = null;
            var note = $("creator-note");
            if (note) note.textContent = (res.j && res.j.error) ||
              "TikTok account settings could not be loaded. Reconnect TikTok and try again.";
            $("creator-name").textContent = "@" + state.tiktok;
          }
          renderCreatorInfo();
        })
        .catch(function () {
          creatorLoading = false; creatorInfo = null;
          var note = $("creator-note");
          if (note) note.textContent = "TikTok account settings could not be loaded. Check your connection and tap Publish again.";
          renderCreatorInfo();
        });
    }
    function refresh() {
      var setStep = function (id, ok, text) { var el = $(id); if (el) { el.textContent = text; el.classList.toggle("is-ok", !!ok); } };
      setStep("status-step-youtube", !!state.youtube, state.youtube ? "@" + state.youtube : "Not connected");
      setStep("status-step-tiktok", !!state.tiktok, state.tiktok ? "@" + state.tiktok : "Not connected");
      var bothLinked = !!(state.youtube && state.tiktok && state.youtube === state.tiktok);
      var deviceOn = $("btn-do-add-device") && $("btn-do-add-device").classList.contains("is-on");
      setStep("status-step-device", deviceOn, deviceOn ? "Activated" : (bothLinked ? "Ready" : "Waiting"));
      var addBtn = $("btn-do-add-device"); if (addBtn) addBtn.disabled = !bothLinked && !deviceOn;
      var ready = bothLinked;
      var cc = $("composer-controls"); if (cc) cc.hidden = !ready;
      var cn = $("composer-locked-note"); if (cn) cn.hidden = ready;
      ["btn-load-shorts","btn-use-short-url","btn-ai-yes","btn-ai-no","btn-gate-approve-post","btn-publish","btn-schedule","input-short-url","input-title","input-caption","input-schedule-time","input-confirm"].forEach(function (id) { var el = $(id); if (el) el.disabled = !ready; });
      var ytState = $("youtube-connect-state");
      if (ytState) ytState.textContent = state.youtube
        ? "Connected @" + state.youtube + " - Google confirmed."
        : "Google sign-in confirms your handle.";
      var ttState = $("tiktok-connect-state");
      if (ttState) ttState.textContent = state.tiktok
        ? "Connected @" + state.tiktok + " - same handle checked."
        : "Must match your YouTube handle exactly.";
      var match = sameHandle(state);
      var banner = $("handle-check-result");
      if (match === true) {
        banner.hidden = true;
      } else if (match === false) {
        banner.textContent = "Same-handle check failed: YouTube @" + state.youtube +
          " vs TikTok @" + state.tiktok + ". Posting is blocked.";
        banner.className = "msg err"; banner.hidden = false;
      } else {
        banner.hidden = true;
      }
      save();
      var loggedIn = !!(state.youtube || state.tiktok);
      ["btn-logout"].forEach(function (id) { var b = $(id); if (b) b.hidden = !loggedIn; });
    }
    function updateTextCounters() {
      var limits = textLimits(state.direction);
      [["input-title", "title-counter", limits.title],
       ["input-caption", "caption-counter", limits.caption]].forEach(function (row) {
        var input = $(row[0]), counter = $(row[1]);
        if (!input) return;
        input.maxLength = row[2];
        if (input.value.length > row[2]) input.value = trimToLimit(input.value, row[2]);
        if (counter) counter.textContent = input.value.length + " / " + row[2] + " characters";
      });
    }
    function applyDirection() {
      var meta = directionMeta(state.direction);
      var reverse = meta.direction === DIRECTION_TT_YT;
      $("btn-dir-yt-tt").className = "direction-btn" + (reverse ? "" : " is-active");
      $("btn-dir-tt-yt").className = "direction-btn" + (reverse ? " is-active" : "");
      $("btn-dir-yt-tt").setAttribute("aria-pressed", reverse ? "false" : "true");
      $("btn-dir-tt-yt").setAttribute("aria-pressed", reverse ? "true" : "false");
      var dest = $("post-to-platform"); if (dest) dest.textContent = meta.destination;
      var destState = $("state-destination");
      if (destState) { var dh = reverse ? state.youtube : state.tiktok; destState.textContent = dh ? "@" + dh + " connected" : "Not connected"; }
      $("btn-load-shorts").textContent = meta.loadLabel;
      $("label-short-url").textContent = meta.pasteLabel;
      $("input-short-url").placeholder = meta.pastePlaceholder;
      updateTextCounters();
      renderCreatorInfo();
      save();
    }
    function invalidateDraft() {
      gateApproval = null;
      var c = $("input-confirm"); if (c) c.checked = false;
    }
    function setDirection(direction) {
      state.direction = normalizeDirection(direction);
      allShorts = []; shortsPage = 1; renderShortsPage();
      clearVideo(); invalidateDraft(); resetAiCheck();
      creatorInfo = null; // fresh creator_info for the post screen
      applyDirection(); loadCreatorInfo();
    }
    function showGoogleResult() {
      if (googleError) {
        $("panel-youtube").hidden = false;
        setMsg($("msg-youtube"), "Google connect failed: " + googleError, false);
        $("panel-youtube").scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      if (googleChoice && googleChoice.length) {
        $("panel-youtube").hidden = false;
        var box = $("msg-youtube"); box.hidden = false; box.className = "msg ok";
        box.textContent = "Google confirmed " + googleChoice.length + " channels. Choose your channel:";
        googleChoice.forEach(function (ch) {
          var b = document.createElement("button"); b.type = "button"; b.className = "button secondary";
          b.textContent = (ch.handle ? "@" + ch.handle + " " : "") + "(" + (ch.title || ch.channel_id) + ")";
          b.addEventListener("click", function () {
            if (!isValidHandle(ch.handle || "")) { setMsg(box, ch.title + " has no @handle on YouTube. Add a handle, then reconnect.", false); return; }
            b.disabled = true;
            fetch(GATE_API + "/auth/google/choose", { method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ choice_token: params.get("google_choice_token") || "",
                channel_id: ch.channel_id }) })
              .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
              .then(function (res) {
                if (!res.ok) throw new Error(res.j.error || "channel choice failed");
                state.youtube = normalizeHandle(res.j.youtube_handle);
                state.youtubeTitle = res.j.youtube_title || "";
                state.youtubeChannelId = res.j.youtube_channel_id || "";
                state.youtubeProof = res.j.connect_proof || "";
                state.tiktokScopes = state.tiktokScopes || "";
                if (res.j.youtube_upload_granted) state.youtubeUploadGranted = true;
                box.hidden = true; refresh(); applyDirection();
                setMsg(box, "YouTube connected: @" + state.youtube + " (" + state.youtubeTitle + ") confirmed by Google.", true);
              })
              .catch(function (e) { b.disabled = false; setMsg(box, e.message || String(e), false); });
          });
          box.appendChild(document.createElement("br")); box.appendChild(b);
        });
        $("panel-youtube").scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      if (params.get("ownership") === "google" && state.youtube) {
        $("panel-youtube").hidden = false;
        setMsg($("msg-youtube"), "YouTube connected: @" + state.youtube +
          (state.youtubeTitle ? " (" + state.youtubeTitle + ")" : "") + " ownership confirmed by Google.", true);
        $("panel-youtube").scrollIntoView({ behavior: "smooth", block: "center" });
      } else if (params.get("ownership") === "google-no-handle") {
        $("panel-youtube").hidden = false;
        setMsg($("msg-youtube"), "Google found your channel: " + (state.youtubeTitle || state.youtubeChannelId) +
          ", but it has no @handle. Add a handle on YouTube, then reconnect.", false);
      }
      if (params.get("tiktok_error")) {
        $("panel-tiktok").hidden = false;
        setMsg($("msg-tiktok"), "TikTok connect failed: " + params.get("tiktok_error"), false);
      }
    }
    function openPanel(platform) {
      var panel = $("panel-" + platform);
      panel.hidden = false;
      panel.scrollIntoView({ behavior: "smooth", block: "center" });
      var btn = $("btn-do-connect-" + platform);
      if (btn) btn.focus();
    }
    var postInFlight = false;
    var releasePostGuard = null;
    function releasePost() { if (releasePostGuard) releasePostGuard(); }
    function doPost(mode) {
      if (postInFlight) return;
      var draft = currentDraft();
      if (mode === "schedule") {
        var when = Date.parse(($("input-schedule-time") || {}).value || "");
        if (!when || when <= Date.now()) {
          setMsg($("msg-post"), "Schedule needs a future date and time.", false);
          return;
        }
      }
      if (mode === "publish" && !publishErrors(state, draft).length &&
          publishFileError(draft)) {
        // Already-posted video with no dropped/pasted original: show the
        // exact official limit. No gallery, no fake publish, no prepare.
        renderDirect();
        setMsg($("msg-post"), publishFileError(draft), false);
        var note = $("official-limit-note");
        if (note) note.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      postInFlight = true;
      $("btn-publish").disabled = true; $("btn-schedule").disabled = true;
      var guardTimer = null;
      releasePostGuard = function () {
        if (guardTimer) clearTimeout(guardTimer);
        guardTimer = null; releasePostGuard = null; postInFlight = false;
        $("btn-publish").disabled = false; $("btn-schedule").disabled = false;
      };
      // Failsafe only if a request never settles; a real video upload
      // can take minutes, so this must not re-enable Publish mid-upload.
      guardTimer = setTimeout(releasePost, 180000);
      // Plan check first (handle trial). Expired = upgrade prompt.
      if (state.tiktok && state.youtube === state.tiktok && (state.tiktokProof || state.youtubeProof)) {
        fetch(GATE_API + "/plan/check", { method: "POST",
          headers: Object.assign({ "Content-Type": "application/json" }, proofHeaders()),
          body: JSON.stringify({ device_id: api96.deviceId, handle: state.tiktok,
            direction: state.direction, mode: mode }) })
          .then(function (r) { return r.json().then(function (j) { return { status: r.status, j: j }; }); })
          .then(function (res) {
            if (res.j && res.j.plan) renderUsage(res.j);
            if (res.status === 402) {
              setMsg($("msg-post"), (res.j.plan && res.j.plan.upgrade_message) ||
                "Free trial ended for this. Upgrade: one direction $5/month, both directions $9/month, scheduling +$3/month, extra handle +$5/month (extra handle is not yet available and payment is not added yet, so no charge is made).", false);
              releasePost();
              return;
            }
            finishPost(mode, draft);
          })
          .catch(function () { finishPost(mode, draft); });
        return;
      }
      finishPost(mode, draft);
    }
    function finishPost(mode, draft) {
      draft.gateApproved = !!(gateApproval && gateApproval.key === gateBindingKey(state, draft));
      var errors0 = publishErrors(state, draft);
      if (mode === "publish" && !errors0.length) {
        var fileError = publishFileError(draft);
        if (fileError) errors0.push(fileError);
      }
      if (errors0.length) { setMsg($("msg-post"), errors0.join(" "), false);
        releasePost(); return; }
      setMsg($("msg-post"), mode === "publish"
        ? "Approval received. Preparing the post on the server..."
        : "Approval received. Recording the scheduled post...", true);
      // Record every approved posting on the server dashboard first.
      fetch(GATE_API + "/post/prepare", { method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" }, proofHeaders()),
        body: JSON.stringify({ youtube_handle: state.youtube, tiktok_handle: state.tiktok,
          direction: state.direction, title: draft.title, caption: draft.caption, is_ai: draft.isAi === true,
          youtube_url: (draft.video && draft.video.youtubeUrl) || "",
          tiktok_url: (draft.video && draft.video.tiktokUrl) || "",
          source_url: (draft.video && (draft.video.youtubeUrl || draft.video.tiktokUrl)) ||
            (draft.video && draft.video.name ? "file:" + draft.video.name : ""),
          video_id: (draft.video && draft.video.videoId) || "",
          device_id: api96.deviceId || "", mode: mode,
          tiktok_settings: draft.tiktokSettings || null,
          duration_sec: (draft.video && draft.video.duration) || null,
          scheduled_at: mode === "schedule" ? new Date($("input-schedule-time").value).toISOString() : null,
          gate96_approval_token: draft.gateApproved && gateApproval ? gateApproval.token : undefined }) })
        .then(function (r) { return r.json().then(function (j) { return { status: r.status, j: j }; }); })
        .then(function (res) {
          if (res.status === 402) { setMsg($("msg-post"), res.j.error || "Free trial ended. Upgrade to keep posting.", false);
            releasePost(); return; }
          if (!res.j.ok) { setMsg($("msg-post"), "Posting not approved: " + (res.j.error || "server check failed"), false);
            releasePost(); return; }
          if (mode === "schedule") { finishPostRecorded(mode, draft); loadPostings(); return; }
          confirmPublish(res.j.confirmation_token, draft);
        })
        .catch(function () { setMsg($("msg-post"), "Posting record server unreachable; nothing was approved or recorded. Try again.", false);
          releasePost(); });
    }
    function confirmPublish(token, draft) {
      if (!token) { setMsg($("msg-post"), "Publish failed: server gave no confirmation token. Nothing was posted. Tap Publish now again.", false);
        releasePost(); return; }
      var dest = normalizeDirection(state.direction) === DIRECTION_TT_YT ? "YouTube" : "TikTok";
      setMsg($("msg-post"), "Approved. Uploading your video to " + dest + " now. Keep this page open...", true);
      var form = new FormData();
      form.append("confirmation_token", token);
      form.append("confirmed", "true");
      // The dropped/pasted original streams in this request directly to
      // the destination platform; it is not stored on our server.
      if (draft.video && draft.video.file)
        form.append("video", draft.video.file, draft.video.file.name || draft.video.name || "video.mp4");
      fetch(GATE_API + confirmEndpoint(state.direction), { method: "POST", body: form })
        .then(function (r) { return r.json().catch(function () { return {}; })
          .then(function (j) { return { status: r.status, j: j }; }); })
        .then(function (res) {
          loadPostings();
          if (res.j && res.j.official_limit) {
            renderDirect();
            setMsg($("msg-post"), res.j.error || OFFICIAL_LIMIT_MESSAGE, false);
            releasePost(); return;
          }
          var resultState = publishResultState(res.status, res.j);
          if (resultState === "failed") {
            setMsg($("msg-post"), "Publish failed on " + dest + " (HTTP " + res.status + "): " +
              (res.j.error || res.j.message || "platform upload failed") +
              " Nothing is live. Fix this, tick confirmation again and tap Publish now.", false);
            $("input-confirm").checked = false; gateApproval = null;
            releasePost(); return;
          }
          finishPostRecorded("publish", draft, res.j, resultState === "processing");
        })
        .catch(function (e) {
          setMsg($("msg-post"), "Publish upload could not reach the server: " + ((e && e.message) || e) +
            ". Check " + dest + " before retrying, so it does not post twice.", false);
          releasePost();
        });
    }
    function finishPostRecorded(mode, draft, live, processing) {
      var result = createPost(state, draft, mode);
      var msg = $("msg-post");
      if (!result.ok) {
        setMsg(msg, result.errors.join(" "), false);
        releasePost();
        return;
      }
      api96Assign(draft);
      var list = $("status-list");
      var empty = $("status-empty");
      if (empty) empty.remove();
      var row = document.createElement("div");
      row.className = "status-row";
      var badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = processing ? "Processing"
        : live ? "Published" : result.entry.status;
      var body = document.createElement("div");
      var title = document.createElement("strong");
      title.textContent = result.entry.title + " (" + result.entry.source + " → " +
        result.entry.destination + ") → @" + result.entry.handle;
      var outcomeDetail = processing
        ? ((live && live.publish_id ? "Publish ID " + live.publish_id + " · " : "") +
          "Still processing on " + result.entry.destination +
          " \u2014 not published live yet" +
          (live && live.note ? " · " + live.note : ""))
        : live ? ((live.youtube_url || (live.publish_id ? "TikTok publish ID " + live.publish_id : "")) +
          (live.privacy_level ? " · privacy " + live.privacy_level : "") +
          (live.note ? " · " + live.note : "")) : result.entry.note;
      var detail = document.createElement("p");
      detail.textContent = result.entry.videoName + " (" +
        formatBytes(result.entry.videoSize) + ", " +
        formatDuration(result.entry.videoDuration) + ") · " + result.entry.caption +
        " · AI label " + (result.entry.aiLabel ? "on (declared AI)" : "off (declared not AI)") + " · " +
        outcomeDetail;
      body.appendChild(title);
      body.appendChild(detail);
      row.appendChild(badge);
      row.appendChild(body);
      list.prepend(row);
      $("input-confirm").checked = false; gateApproval = null; resetAiCheck();
      if (!habit.days.includes(todayKey())) habit.days.push(todayKey());
      if (mode === "schedule") habit.queue.push({ title: result.entry.title,
        direction: result.entry.direction, at: ($("input-schedule-time") || {}).value || "" });
      habit.defaults = { caption: draft.caption, direction: state.direction,
        time: ($("input-schedule-time") || {}).value || habit.defaults.time || "" };
      saveHabit(); renderHabit();
      setMsg(msg, processing
        ? "Processing on " + result.entry.destination + ": \"" + result.entry.title +
          "\" was accepted and is still processing \u2014 not published live yet. " +
          "It is not counted as published in your dashboard; check " +
          result.entry.destination + " and refresh the dashboard later. AI label " +
          (result.entry.aiLabel ? "on." : "off.")
        : live
        ? "Published live: \"" + result.entry.title + "\" on " + result.entry.destination +
          (live.youtube_url ? " " + live.youtube_url : "") +
          (live.privacy_level === "SELF_ONLY" ? " (private: TikTok sandbox/unaudited app limit, public after TikTok approval)" : "") +
          ". AI label " + (result.entry.aiLabel ? "on." : "off.")
        : result.entry.status + ": \"" + result.entry.title +
          "\" recorded in your dashboard. Scheduling is record-only until the scheduler is live, so it will not post automatically; keep the original file ready and publish it yourself at the scheduled time.", true);
      releasePost();
    }

    function clearVideo() {
      selectedVideo = null;
      if ($("input-short-url")) $("input-short-url").value = "";

      if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
      var preview = $("video-preview");
      preview.removeAttribute("src");
      preview.hidden = true;
      $("video-meta").hidden = true;
      $("video-link").hidden = true;
      $("video-placeholder").hidden = true;
      var frame = $("video-embed");
      frame.removeAttribute("src");
      frame.hidden = true;
      $("btn-remove-video").hidden = true;
      renderDirect();
    }
    function showVideoMeta() {
      if (!selectedVideo) return;
      var meta = $("video-meta");
      meta.textContent = (selectedVideo.fileName || selectedVideo.name) + " · " + formatBytes(selectedVideo.size) +
        " · " + formatDuration(selectedVideo.duration);
      meta.hidden = false;
    }
    function showVideoLink(url, label, placeholder) {
      var link = $("video-link");
      link.href = url;
      link.textContent = label + " " + url;
      link.classList.toggle("is-placeholder", !!placeholder);
      link.hidden = false;
      // Link lives inside the preview placeholder, always visible on
      // select (YouTube overlay + TikTok placeholder box), and we
      // scroll it into view so a tap on the list shows it at once.
      var box = $("video-placeholder");
      box.hidden = false;
      if (box.scrollIntoView) box.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    function selectYouTubeShort(videoId, title) {
      clearVideo(); invalidateDraft();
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
      showVideoLink(selectedVideo.youtubeUrl, "▶ Watch on YouTube:", false);
      // Keep the link box in sync with the list selection, so tapping
      // "Use this video" confirms this video instead of reading an
      // empty box and erroring.
      $("input-short-url").value = selectedVideo.youtubeUrl;
      if (title && !$("input-title").value.trim()) { $("input-title").value = title; updateTextCounters(); }
      resetAiCheck(); autoCheckAiText();
      renderDirect();
    }
    function selectTikTokVideo(videoId, title, url) {
      clearVideo(); invalidateDraft();
      selectedVideo = { source: "tiktok",
        name: title || ("TikTok video " + videoId),
        tiktokUrl: url || ("https://www.tiktok.com/@" + (state.tiktok || "") + "/video/" + videoId),
        videoId: videoId, size: 0, duration: null };
      $("btn-remove-video").hidden = false;
      var meta = $("video-meta");
      meta.textContent = selectedVideo.name + " · " + selectedVideo.tiktokUrl;
      meta.hidden = false;
      showVideoLink(selectedVideo.tiktokUrl, "▶ Watch on TikTok:", true);
      $("input-short-url").value = selectedVideo.tiktokUrl;
      if (title && !$("input-title").value.trim()) { $("input-title").value = title; updateTextCounters(); }
      resetAiCheck(); autoCheckAiText();
      renderDirect();
    }
    $("btn-use-short-url").addEventListener("click", function () {
      // A video already picked from the list is already selected:
      // "Use this video" confirms it (one message), it must never
      // demand a pasted link for a video that is on screen.
      var pasted = $("input-short-url").value.trim();
      if (normalizeDirection(state.direction) === DIRECTION_TT_YT) {
        var tid = parseTikTokVideoUrl(pasted);
        if (selectedVideo && selectedVideo.source === "tiktok" &&
            (!pasted || tid === selectedVideo.videoId)) {
          $("input-short-url").value = selectedVideo.tiktokUrl;
          showVideoLink(selectedVideo.tiktokUrl, "▶ Watch on TikTok:", true);
          setMsg($("msg-post"), "Video selected: " + selectedVideo.name +
            ". Check the title, caption and AI answer below, then publish.", true);
          return;
        }
        if (!tid) {
          setMsg($("msg-post"), "Paste a valid TikTok video link, for example https://www.tiktok.com/@beastmodeasia/video/VIDEO_ID", false);
          return;
        }
        selectTikTokVideo(tid, "", pasted);
        return;
      }
      var id = parseYouTubeShortUrl(pasted);
      if (selectedVideo && selectedVideo.source === "youtube" &&
          (!pasted || id === selectedVideo.videoId)) {
        $("input-short-url").value = selectedVideo.youtubeUrl;
        showVideoLink(selectedVideo.youtubeUrl, "▶ Watch on YouTube:", false);
        setMsg($("msg-post"), "Video selected: " + selectedVideo.name +
          ". Check the title, caption and AI answer below, then publish.", true);
        return;
      }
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
              $("input-title").value = data.title; updateTextCounters();
            }
            $("video-meta").textContent = data.title + " · " + selectedVideo.youtubeUrl +
              (data.author_name ? " · " + data.author_name : "");
            if (!aiManual) autoCheckAiText();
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
        btn.textContent = short.title || short.youtube_url || short.tiktok_url;
        btn.addEventListener("click", function () {
          if (normalizeDirection(state.direction) === DIRECTION_TT_YT) {
            selectTikTokVideo(short.video_id, short.title, short.tiktok_url);
          } else { selectYouTubeShort(short.video_id, short.title); }
        });
        list.appendChild(btn);
      });
      $("shorts-pager").hidden = batch.pages <= 1;
      $("shorts-page-count").textContent = "Page " + batch.page + " of " + batch.pages + " · " + batch.total +
        (normalizeDirection(state.direction) === DIRECTION_TT_YT ? " TikTok videos" : " Shorts");
      $("btn-shorts-prev").disabled = !batch.hasPrev;
      $("btn-shorts-next").disabled = !batch.hasNext;
    }
    $("btn-shorts-prev").addEventListener("click", function () { shortsPage -= 1; renderShortsPage(); });
    $("btn-shorts-next").addEventListener("click", function () { shortsPage += 1; renderShortsPage(); });
    $("btn-load-shorts").addEventListener("click", function () {
      if (normalizeDirection(state.direction) === DIRECTION_TT_YT) {
        if (!state.tiktok) {
          setMsg($("msg-post"), "Connect TikTok first, then load your TikTok videos.", false);
          return;
        }
        setMsg($("msg-post"), "Loading TikTok videos for @" + state.tiktok + "...", true);
        fetch(GATE_API + "/tiktok/videos", {
          method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, proofHeaders()),
          body: JSON.stringify({ handle: state.tiktok }) })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
          .then(function (res) {
            if (!res.ok) throw new Error(res.d.error || "TikTok video list permission needed.");
            allShorts = res.d.videos || []; shortsPage = 1; renderShortsPage();
            setMsg($("msg-post"), allShorts.length + " TikTok videos loaded, 5 at a time. Tap one to select it, Next for more.", true);
          })
          .catch(function (e) {
            applyDirection();
            var detail = (e && e.message) || String(e);
            if (/failed to fetch/i.test(detail)) detail =
              "Could not reach the CrossPost96 server. Check your connection and tap Load again.";
            setMsg($("msg-post"), detail +
              " If permission is missing, connect TikTok again and allow all permissions; no fake list was shown.", false);
          });
        return;
      }
      var handle = state.youtube;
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
        .then(function (r) { return r.json().then(function (d) {
          if (!r.ok || !Array.isArray(d.shorts)) throw new Error(d.error || "shorts list failed");
          return d; }); })
        .then(function (data) {
          allShorts = data.shorts || [];
          shortsPage = 1;
          renderShortsPage();
          setMsg($("msg-post"), allShorts.length +
            " Shorts loaded, 5 at a time. Tap one to select it, Next for more.", true);
        })
        .catch(function (e) {
          setMsg($("msg-post"),
            "Shorts list could not load: " + ((e && e.message) || "server error") +
            ". Paste your Shorts link below. No fake list was shown.", false);
        });
    });

    // No gallery, no file button, no file input: a new original arrives
    // only by drag-and-drop or paste onto the composer. It stays in
    // browser memory and streams directly to the destination platform
    // in the publish request; it is never stored on our server.
    function handleDirectFile(file) {
      if (!file) return;
      if (!isVideoFile(file)) {
        setMsg($("msg-post"), "That is not a video. Your selected video is kept; nothing was posted.", false);
        return;
      }
      if (!selectedVideo) {
        selectedVideo = { source: "file", name: file.name.replace(/\.[^.]+$/, ""),
          size: file.size, duration: null };
        if (!$("input-title").value.trim()) {
          $("input-title").value = selectedVideo.name; updateTextCounters();
        }
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(file);
      selectedVideo = attachFileToVideo(selectedVideo, file);
      var preview = $("video-preview");
      preview.src = previewUrl; preview.hidden = false;
      $("btn-remove-video").hidden = false;
      showVideoMeta();
      preview.onloadedmetadata = function () {
        if (selectedVideo) selectedVideo.duration = preview.duration;
        showVideoMeta();
      };
      if (!aiManual) autoCheckAiFile(file);
      renderDirect();
      setMsg($("msg-post"), "Original ready: " + file.name +
        ". It will publish directly to the destination platform and is not stored on the CrossPost96 server. Tick confirmation and tap Publish now.", true);
    }
    $("btn-remove-video").addEventListener("click", function () { clearVideo(); resetAiCheck(); });
    var composerEl = $("composer-controls");
    if (composerEl) {
      composerEl.addEventListener("dragover", function (e) { e.preventDefault(); });
      composerEl.addEventListener("drop", function (e) {
        e.preventDefault();
        var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) handleDirectFile(file);
      });
    }
    document.addEventListener("paste", function (e) {
      var items = (e.clipboardData && e.clipboardData.files) || [];
      if (items.length) handleDirectFile(items[0]);
    });

    $("btn-do-connect-youtube").addEventListener("click", function () {
      // Ownership only via Google OAuth (mine=true), never handle alone.
      setMsg($("msg-youtube"), "Opening Google sign-in to confirm your channel...", true);
      window.location.href = "https://crosspost96-connector.sultanramzanrana.workers.dev/auth/google/start";
    });
    $("btn-do-connect-tiktok").addEventListener("click", function () {
      // Real TikTok Login Kit (sandbox first): YouTube ownership must be
      // Google-confirmed first; the server enforces the same handle.
      if (!state.youtube) {
        setMsg($("msg-tiktok"), "Connect YouTube first (Google sign-in confirms your handle), then connect TikTok with the exact same handle.", false);
        openPanel("youtube"); return;
      }
      setMsg($("msg-tiktok"), "Opening TikTok sign-in for @" + state.youtube + "...", true);
      window.location.href = "https://crosspost96-connector.sultanramzanrana.workers.dev/auth/tiktok/start?youtube_handle=" + encodeURIComponent(state.youtube);
    });
    if (params.get("tiktok_connected") === "1" && state.tiktok) {
      $("panel-tiktok").hidden = false; $("panel-device").hidden = false;
      setMsg($("msg-tiktok"), "TikTok connected: @" + state.tiktok + " (same-handle check passed on the server).", true);
    }
    $("btn-publish").addEventListener("click", function () { doPost("publish"); });
    $("btn-schedule").addEventListener("click", function () { doPost("schedule"); });
    ["youtube", "tiktok"].forEach(function (platform) {
      if (state[platform]) $("panel-" + platform).hidden = false;
    });

    var gateApproval = null; // {key, token} memory only, one exact post
    function gateMsg(text, ok) { setMsg($("msg-device-panel"), text, ok); }
    function b64u(buf) { var b = new Uint8Array(buf), s = ""; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
    function ub64(s) { var t = String(s).replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; var bin = atob(t), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b.buffer; }
    function credJSON(c) { var r = c.response, o = { id: c.id, rawId: b64u(c.rawId), type: c.type, authenticatorAttachment: c.authenticatorAttachment || null, response: { clientDataJSON: b64u(r.clientDataJSON) } };
      if (r.attestationObject) o.response.attestationObject = b64u(r.attestationObject);
      if (r.authenticatorData) o.response.authenticatorData = b64u(r.authenticatorData);
      if (r.signature) o.response.signature = b64u(r.signature);
      if (r.userHandle) o.response.userHandle = b64u(r.userHandle); return o; }
    function msrPost(path, body) { return fetch(MSR_API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || j.ok === false) throw new Error((j.error || ("MSR server HTTP " + r.status)) + " [" + path + " HTTP " + r.status + "]"); return j; }); })
      .catch(function (e) { if (e instanceof TypeError) throw new Error("MSR 4096 server unreachable or origin blocked for " + location.origin + " [" + path + "]: " + e.message); throw e; }); }
    function gateActiveCheck() {
      if (!state.youtube && !state.tiktok) return;
      fetch(MSR_API + "/health").then(function (r) { return r.json().then(function (j) {
        if (!r.ok || !j.ok) throw new Error("HTTP " + r.status);
      }); }).catch(function (e) { gateMsg("96 Security status unavailable right now. Normal connecting and posting still work.", false); });
    }
    function gateSaveSession(d) { var token = d.session_token || d.sessionToken || d.token;
      if (!token) throw new Error("MSR server returned no session token");
      sessionStorage.setItem("msr4096_session", token); return token; }
    function gateContinueLogin() {
      return msrPost("/auth/continue/options", {})
        .then(function (opt) { var pk = opt.publicKey; pk.challenge = ub64(pk.challenge);
          pk.allowCredentials = []; pk.userVerification = "required";
          gateMsg("Use your fingerprint...", true);
          return navigator.credentials.get({ publicKey: pk }).then(function (cred) {
            return msrPost("/auth/continue/verify", { challengeId: opt.challengeId, credential: credJSON(cred) }); }); }); }
    function gateAutoRegister() {
      gateMsg("No 96 fingerprint on this device yet. Creating your 96 account - use your fingerprint...", true);
      return msrPost("/auth/register/options", { auto: true, method: "fingerprint", kind: "fingerprint" })
        .then(function (opt) { var pk = opt.publicKey; pk.challenge = ub64(pk.challenge); pk.user.id = ub64(pk.user.id);
          pk.authenticatorSelection = { authenticatorAttachment: "platform", userVerification: "required", residentKey: "required", requireResidentKey: true };
          return navigator.credentials.create({ publicKey: pk }).then(function (cred) {
            return msrPost("/auth/register/verify", { pendingId: opt.pendingId, username: opt.username,
              method: "fingerprint", kind: "fingerprint", credential: credJSON(cred) }); }); }); }
    function gateContinue() {
      if (!window.PublicKeyCredential || !navigator.credentials) { gateMsg("96 blocked: this browser has no fingerprint sign-in.", false); return Promise.reject(new Error("webauthn")); }
      return gateContinueLogin()
        .then(function (d) { var token = gateSaveSession(d);
          gateMsg("96 ready. Fingerprint verified by MSR server.", true); return token; })
        .catch(function (loginErr) {
          if (loginErr && (loginErr.name === "NotAllowedError" || loginErr.name === "AbortError")) {
            gateMsg("Fingerprint permission was not approved. Nothing was created.", false);
            throw loginErr;
          }
          return gateAutoRegister()
            .then(function (d) { var token = gateSaveSession(d);
              if (d.recovery_phrase) {
                $("recovery-text").textContent =
                  "Save your recovery phrase now. It is shown once: " + d.recovery_phrase;
                $("recovery-box").hidden = false;
                $("recovery-box").scrollIntoView({ behavior: "smooth", block: "center" });
              }
              gateMsg("96 account created and fingerprint verified.", true);
              return token; })
            .catch(function (e) { gateMsg("96 blocked: " + (e.message || e), false); throw e; }); }); }

    // 96 API background: device auto-register + ignition + work assignment.
    // Silent, no user fields, never blocks normal flow.
    var api96 = { deviceId: null, session: null };
    function api96Init() {
      if (!window.crypto || !crypto.subtle) return Promise.resolve(null);
      var saved = null;
      try { saved = JSON.parse(localStorage.getItem("crosspost96-device96") || "null"); } catch (e) {}
      var keyPromise;
      if (saved && saved.privateJwk && saved.deviceId) {
        api96.deviceId = saved.deviceId;
        keyPromise = crypto.subtle.importKey("jwk", saved.privateJwk,
          { name: "ECDSA", namedCurve: "P-256" }, true, ["sign"])
          .then(function (priv) { return { privateKey: priv, saved: saved }; });
      } else {
        keyPromise = crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])
          .then(function (pair) {
            return Promise.all([crypto.subtle.exportKey("jwk", pair.publicKey),
              crypto.subtle.exportKey("jwk", pair.privateKey)]).then(function (jwks) {
              return msrPost("/api96/device/register", { public_key_jwk: { x: jwks[0].x, y: jwks[0].y }, label: "crosspost96-web" })
                .then(function (reg) {
                  api96.deviceId = reg.device_id;
                  try { localStorage.setItem("crosspost96-device96",
                    JSON.stringify({ deviceId: reg.device_id, privateJwk: jwks[1] })); } catch (e) {}
                  return { privateKey: pair.privateKey, challenge: reg.challenge };
                });
            });
          });
      }
      return keyPromise.then(function (k) {
        if (!k.challenge && k.saved) {
          return msrPost("/api96/device/challenge", { device_id: api96.deviceId })
            .then(function (r) { return { privateKey: k.privateKey, challenge: r.challenge }; });
        }
        return k;
      }).then(function (k) {
        return crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k.privateKey,
          new TextEncoder().encode(k.challenge)).then(function (sig) {
          return msrPost("/api96/ignition", { device_id: api96.deviceId, signature: b64u(sig) });
        });
      }).then(function (ig) {
        api96.session = ig.session_token;
        return api96;
      }).catch(function () {
        return null;
      });
    }
    function api96Assign(draft) {
      if (!api96.deviceId || !api96.session) return;
      fetch(GATE_API + "/security96/assign", { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ youtube_handle: state.youtube, tiktok_handle: state.tiktok,
          direction: state.direction,
          title: draft.title, caption: draft.caption, is_ai: draft.isAi === true,
          youtube_url: (draft.video && draft.video.youtubeUrl) || "",
          tiktok_url: (draft.video && draft.video.tiktokUrl) || "",
          video_id: (draft.video && draft.video.videoId) || "",
          device_id: api96.deviceId, api96_session_token: api96.session,
          nonce: Date.now() + "-" + Math.random().toString(36).slice(2) }) })
        .catch(function () {});
    }
    var declaredAi = null;
    function setDeclaredAi(value) {
      declaredAi = value;
      $("btn-ai-yes").className = "direction-btn" + (value === true ? " is-active" : "");
      $("btn-ai-no").className = "direction-btn" + (value === false ? " is-active" : "");
      $("btn-ai-yes").setAttribute("aria-pressed", value === true ? "true" : "false");
      $("btn-ai-no").setAttribute("aria-pressed", value === false ? "true" : "false");
    }
    var aiManual = false;
    function applyAiCheck(result) {
      // A manual Yes/No tap always wins over the auto-check.
      if (aiManual) return;
      var note = $("ai-check-note");
      if (result) {
        setDeclaredAi(result.isAi);
        if (note) note.textContent = "Auto-check: " + result.reason + " — " +
          (result.isAi ? "Yes, AI label on" : "No, no label") + " selected for you. You can change it.";
      } else {
        var prevAi = Array.isArray(lastPostings) && lastPostings.some(function (r) {
          return r && r.aiLabel === "On (AI)"; });
        if (prevAi) {
          setDeclaredAi(true);
          if (note) note.textContent = "Auto-check: no AI sign in this video, but your earlier posts were AI — Yes, AI label on selected. You can change it.";
        } else {
          setDeclaredAi(false);
          if (note) note.textContent = "Auto-check: no AI sign found in the file or title — No, no label selected. If this video is AI, tap Yes.";
        }
      }
      invalidateDraft();
    }
    function autoCheckAiText() {
      var v = selectedVideo || {};
      applyAiCheck(detectAi([v.name || "", v.fileName || "",
        $("input-title").value, $("input-caption").value].join(" ")));
    }
    function autoCheckAiFile(file) {
      if (!file || !file.slice) { autoCheckAiText(); return; }
      var note = $("ai-check-note");
      if (note && !aiManual) note.textContent = "Auto-check: checking the video file for AI signs...";
      var head = file.slice(0, 2 * 1024 * 1024);
      var tail = file.size > 4 * 1024 * 1024 ? file.slice(file.size - 2 * 1024 * 1024) : null;
      var read = function (blob) {
        return blob ? blob.arrayBuffer().then(function (buf) {
          return new TextDecoder("iso-8859-1").decode(buf); }).catch(function () { return ""; })
          : Promise.resolve("");
      };
      Promise.all([read(head), read(tail)]).then(function (parts) {
        if (aiManual) return;
        var v = selectedVideo || {};
        applyAiCheck(detectAi([file.name, v.name || "",
          $("input-title").value, $("input-caption").value, parts.join(" ")].join(" ")));
      }).catch(function () { autoCheckAiText(); });
    }
    function resetAiCheck() {
      aiManual = false; setDeclaredAi(null);
      var note = $("ai-check-note");
      if (note) note.textContent = "Auto-check runs when you select a video and selects Yes or No for you. You can change it.";
    }
    function currentDraft() { updateTextCounters();
      var text = trimmedDraftText(state.direction, $("input-title").value, $("input-caption").value);
      return { video: selectedVideo, title: text.title,
      caption: text.caption, confirmed: $("input-confirm").checked,
      isAi: declaredAi, tiktokSettings: currentTikTokSettings(),
      creatorInfo: creatorInfo }; }
    function approvePost96() {
      var draft = currentDraft();
      var errors = publishErrors(state, Object.assign({}, draft, { gateApproved: true, confirmed: true }));
      if (errors.length) { setMsg($("msg-post"), errors.join(" "), false); return; }
      // Fingerprint approval never opens the gallery and does not need
      // the file: it binds this exact video, title, caption and AI choice.
      var binding = { youtube_handle: state.youtube, tiktok_handle: state.tiktok, is_ai: draft.isAi === true,
        direction: state.direction,
        title: draft.title.trim(), caption: draft.caption.trim(),
        youtube_url: (draft.video && draft.video.youtubeUrl) || "",
        tiktok_url: (draft.video && draft.video.tiktokUrl) || "",
        video_id: (draft.video && draft.video.videoId) || "",
        tiktok_settings: draft.tiktokSettings || null,
        duration_sec: (draft.video && draft.video.duration) || null };
      if (!binding.youtube_url && !binding.tiktok_url && draft.video && draft.video.name) binding.youtube_url = "file:" + draft.video.name;
      fetch(GATE_API + "/gate96/challenge", { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, proofHeaders()), body: JSON.stringify(binding) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "gate challenge failed"); return j; }); })
        .then(function (chal) { return gateContinue().then(function (token) {
          return fetch(GATE_API + "/gate96/approve", { method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ challenge_id: chal.challenge_id, msr_session_token: token }) })
            .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "gate approval failed"); return j; }); }); }); })
        .then(function (appr) { gateApproval = { key: gateBindingKey(state, draft), token: appr.approval_token };
          setMsg($("msg-post"), "Optional fingerprint approval added for this exact post.", true); })
        .catch(function (e) { gateApproval = null; setMsg($("msg-post"), "Optional 96 approval not added: " + (e.message || e), false); });
    }
    function deviceMsg(text, ok) { setMsg($("msg-device-panel"), text, ok); }
    function setDeviceButton(on) {
      var b = $("btn-do-add-device"); if (!b) return;
      b.textContent = on ? "96 Security Activated" : "Add device";
      b.classList.toggle("is-on", !!on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
      try {
        if (on) localStorage.setItem("crosspost96-96-activated", state.tiktok || "");
        else localStorage.removeItem("crosspost96-96-activated");
      } catch (e) {}
      refresh();
    }
    function addDevice() {
      if (!state.youtube || !state.tiktok || state.youtube !== state.tiktok) {
        deviceMsg("Connect YouTube and TikTok first with the exact same handle, then add this device.", false);
        openPanel(state.youtube ? "tiktok" : "youtube"); return Promise.resolve(null);
      }
      deviceMsg("Fingerprint operated. Approve fingerprint permission to add this device...", true);
      return gateContinue().then(function () {
        deviceMsg("Fingerprint verified. Adding this device...", true);
        return api96Init();
      }).then(function (r) {
        if (r && r.deviceId && r.session) {
          return fetch(GATE_API + "/device/add", { method: "POST",
            headers: Object.assign({ "Content-Type": "application/json" }, proofHeaders()),
            body: JSON.stringify({ device_id: r.deviceId, youtube_handle: state.youtube,
              tiktok_handle: state.tiktok }) })
            .then(function (resp) { return resp.json().then(function (j) { return { status: resp.status, j: j }; }); })
            .then(function (res) {
              if (!res.j.ok) { deviceMsg("Device not added: " + (res.j.error || "handle check failed"), false); return null; }
              var removedCount = (res.j.removed_devices || []).length;
              setDeviceButton(true);
              deviceMsg("Device added and bound to @" + state.tiktok + ". " +
                (removedCount ? "Previous device removed. " : "") +
                "This is now your only active device. Handle and plan stay the same. 96 Security active, ignition on.", true);
              renderPostings(res.j); loadPostings();
              return r;
            })
            .catch(function () { deviceMsg("Device check server unreachable; tap Add device again.", false); return null; });
        } else {
          deviceMsg("Device could not be added right now. Your accounts stay linked; tap Add device again.", false);
        }
        return r;
      }).catch(function () {
        setDeviceButton(false); deviceMsg("Fingerprint permission needed first. Device not added yet. Tap Add device and approve fingerprint.", false);
        return null;
      });
    }
    $("btn-do-add-device").addEventListener("click", addDevice);
    $("btn-gate-approve-post").addEventListener("click", approvePost96);
    $("btn-dir-yt-tt").addEventListener("click", function () { setDirection(DIRECTION_YT_TT); });
    $("btn-dir-tt-yt").addEventListener("click", function () { setDirection(DIRECTION_TT_YT); });
    $("btn-ai-yes").addEventListener("click", function () { aiManual = true; setDeclaredAi(true); invalidateDraft(); });
    $("btn-ai-no").addEventListener("click", function () { aiManual = true; setDeclaredAi(false); invalidateDraft(); });
    ["input-title", "input-caption"].forEach(function (id) {
      $(id).addEventListener("input", function () { updateTextCounters(); invalidateDraft();
        if (!aiManual && selectedVideo) autoCheckAiText(); });
    });
    ["input-short-url", "input-schedule-time"].forEach(function (id) {
      $(id).addEventListener("input", invalidateDraft);
    });
    ["select-privacy","check-allow-comment","check-allow-duet","check-allow-stitch",
     "check-commercial","check-brand-organic","check-brand-content"].forEach(function (id) {
      var el = $(id); if (el) el.addEventListener("change", function () {
        invalidateDraft(); renderCreatorInfo();
      });
    });
    $("btn-recovery-copy").addEventListener("click", function () {
      var text = $("recovery-text").textContent.replace(/^.*shown once: /, "");
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text)
        .then(function () { showToast("Recovery phrase copied. Save it somewhere safe.", true); })
        .catch(function () { showToast("Copy failed. Write the phrase down now.", false); });
      else showToast("Copy is not available here. Write the phrase down now.", false);
    });
    $("btn-recovery-saved").addEventListener("click", function () {
      $("recovery-box").hidden = true;
      $("recovery-text").textContent = "";
    });
    $("btn-logout").addEventListener("click", logout);
    refresh(); applyDirection(); loadCreatorInfo(); showGoogleResult(); gateActiveCheck(); renderHabit();
    try {
      var activatedFor = localStorage.getItem("crosspost96-96-activated") || "";
      if (activatedFor && state.tiktok && activatedFor === state.tiktok) setDeviceButton(true);
    } catch (e) {}
    if (window.location.search) {
      window.history.replaceState({}, "", window.location.pathname + window.location.hash);
    }
    var hasSavedDevice = false;
    try { hasSavedDevice = !!(JSON.parse(localStorage.getItem("crosspost96-device96") || "null") || {}).deviceId; } catch (e) {}
    if (state.youtube && state.tiktok && state.youtube === state.tiktok) {
      $("panel-device").hidden = false;
    }
    var lastPostings = null;
    function renderQueue(rows) {
      var list = $("status-list"); if (!list) return;
      list.innerHTML = "";
      if (!rows.length) {
        list.innerHTML = '<div class="status-row" id="status-empty"><span class="badge">Queue</span>' +
          "<div><strong>No posts yet</strong><p>Your queued and published posts will appear here.</p></div></div>";
        return;
      }
      rows.slice(0, 5).forEach(function (p) {
        var r = postingRow(p);
        var row = document.createElement("div"); row.className = "status-row";
        var badge = document.createElement("span"); badge.className = "badge";
        badge.textContent = r.status;
        var body = document.createElement("div");
        var title = document.createElement("strong");
        title.textContent = r.title + " (" + r.cross + ")";
        var detail = document.createElement("p");
        detail.textContent = (r.date ? r.date.slice(0, 10) + " · " : "") +
          (p.status === "published" ? "Live on " + (p.destination || "destination")
            : p.status === "processing" ? "Processing \u2014 not published yet"
            : p.status === "scheduled-approved"
              ? "Scheduled" + (p.scheduled_at ? " for " + String(p.scheduled_at).slice(0, 16).replace("T", " ") : "")
              : "Approved only — not published yet");
        body.appendChild(title); body.appendChild(detail);
        row.appendChild(badge); row.appendChild(body);
        list.appendChild(row);
      });
    }
    function renderPostings(j) {
      var body = $("postings-body"); if (!body) return;
      var rows = (j && j.postings) || [];
      lastPostings = rows;
      renderQueue(rows);
      body.innerHTML = "";
      if (!rows.length) {
        var tr = document.createElement("tr"); var td = document.createElement("td");
        td.colSpan = 7;
        td.textContent = "No postings yet. Approved, scheduled, processing and published posts will be recorded here.";
        tr.appendChild(td); body.appendChild(tr);
      }
      rows.forEach(function (p) {
        var r = postingRow(p); var tr = document.createElement("tr");
        [r.post, r.cross, r.title, r.date, r.approvedBy, r.aiLabel, r.status].forEach(function (v) {
          var td = document.createElement("td");
          td.textContent = v; tr.appendChild(td);
        });
        body.appendChild(tr);
      });
      var dh = $("devices-history");
      if (dh) dh.textContent = deviceHistoryLabel((j && j.devices) || []);
    }
    function loadPostings() {
      if (!state.tiktok) { renderPostings(null); return Promise.resolve(null); }
      return fetch(GATE_API + "/postings/list", { method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" }, proofHeaders()),
        body: JSON.stringify({ handle: state.tiktok }) })
        .then(function (r) { return r.json(); })
        .then(function (j) { renderPostings(j); renderUsage(j); return j; })
        .catch(function () { return null; });
    }
    function renderUsage(j) {
      var u = (j && j.usage) || null, plan = (j && j.plan) || null;
      var set = function (id, t) { var el = $(id); if (el) el.textContent = t; };
      var bar = function (id, pct) { var el = $(id); if (el) el.style.width = Math.max(0, Math.min(100, pct)) + "%"; };
      set("usage-handle", state.tiktok ? "@" + state.tiktok + " · same handle on YouTube and TikTok" : "Not connected yet");
      var rows = (j && Array.isArray(j.postings)) ? j.postings : lastPostings;
      var stats = rows ? dashboardStats(rows) : null;
      if (stats) {
        set("kpi-today", String(stats.postsToday));
        set("kpi-total", "Published total " + stats.postsTotal);
        set("kpi-scheduled", String(stats.scheduled));
      } else if (u) {
        set("kpi-today", String(u.posts_today || 0));
        set("kpi-total", "Published total " + (u.posts_total || 0));
        set("kpi-scheduled", String(u.scheduled_total || 0));
      }
      var activeDevice = j && Array.isArray(j.devices) && api96.deviceId &&
        j.devices.some(function (d) { return d.device_id === api96.deviceId && d.status === "active"; });
      set("kpi-device", activeDevice ? "Active" : "Not added");
      var single = plan ? plan.single_days_left : null;
      var both = plan ? plan.both_days_left : null;
      var sched = plan ? plan.schedule_days_left : null;
      set("plan-single-days", single === null || single === undefined ? "Not started" : single + " days");
      bar("plan-single-bar", single ? single / 90 * 100 : 0);
      set("plan-both-days", both === null || both === undefined ? "Not started" : both + " days");
      bar("plan-both-bar", both ? both / 30 * 100 : 0);
      set("plan-schedule-days", sched === null || sched === undefined ? "Not started" : sched + " days");
      bar("plan-schedule-bar", sched ? sched / 15 * 100 : 0);
      var yt = stats ? stats.youtubeToTiktok : (u ? (u.youtube_to_tiktok || 0) : 0),
        tt = stats ? stats.tiktokToYoutube : (u ? (u.tiktok_to_youtube || 0) : 0),
        max = Math.max(yt, tt, 1);
      set("dir-yt-tt-count", String(yt)); bar("dir-yt-tt-bar", yt / max * 100);
      set("dir-tt-yt-count", String(tt)); bar("dir-tt-yt-bar", tt / max * 100);
      var loggedIn = !!(state.youtube || state.tiktok || api96.deviceId);
      ["btn-logout"].forEach(function (id) { var b = $(id); if (b) b.hidden = !loggedIn; });
    }
    function logout() {
      var savedDevice = null;
      try { savedDevice = JSON.parse(localStorage.getItem("crosspost96-device96") || "null"); } catch (e) {}
      var deviceId = api96.deviceId || (savedDevice && savedDevice.deviceId);
      var handle = state.tiktok;
      var finish = function () {
        try {
          localStorage.removeItem("crosspost96-demo");
          localStorage.removeItem("crosspost96-device96");
          localStorage.removeItem("crosspost96-habit");
          localStorage.removeItem("crosspost96-96-activated");
          sessionStorage.removeItem("msr4096_session");
        } catch (e) {}
        state.youtube = ""; state.tiktok = ""; state.youtubeTitle = "";
        state.youtubeChannelId = ""; state.tiktokScopes = "";
        state.youtubeUploadGranted = false; state.tiktokReal = false;
        state.youtubeProof = ""; state.tiktokProof = "";
        state.direction = DIRECTION_YT_TT;
        api96.deviceId = null; api96.session = null; gateApproval = null; creatorInfo = null;
        habit = { days: [], queue: [], defaults: {} };
        allShorts = []; shortsPage = 1; renderShortsPage();
        ["input-title", "input-caption", "input-short-url", "input-schedule-time"]
          .forEach(function (id) { var el = $(id); if (el) el.value = ""; });
        $("input-confirm").checked = false; setDeclaredAi(null);
        $("recovery-box").hidden = true;
        $("recovery-text").textContent = "";
        resetAiCheck();
        $("status-list").innerHTML =
          '<div class="status-row" id="status-empty"><span class="badge">Queue</span>' +
          "<div><strong>No posts yet</strong><p>Your queued and published posts will appear here.</p></div></div>";
        clearVideo(); setDeviceButton(false); applyDirection(); renderHabit();
        renderUsage(null); renderPostings(null);
        window.history.replaceState({}, "", window.location.pathname);
        window.scrollTo({ top: 0, behavior: "smooth" });
        showToast("Logged out. This device session is cleared.", true);
      };
      if (deviceId && handle) {
        fetch(GATE_API + "/device/revoke", { method: "POST",
          headers: Object.assign({ "Content-Type": "application/json" }, proofHeaders()),
          body: JSON.stringify({ device_id: deviceId, handle: handle }) })
          .then(finish).catch(finish);
      } else finish();
    }
    renderUsage(null);
    (hasSavedDevice ? api96Init() : Promise.resolve(null)).then(function () {
      if (state.tiktok) {
        fetch(GATE_API + "/plan/status", { method: "POST",
          headers: Object.assign({ "Content-Type": "application/json" }, proofHeaders()),
          body: JSON.stringify({ device_id: api96.deviceId, handle: state.tiktok,
            direction: state.direction, mode: "publish", touch: false }) })
          .then(function (r) { return r.json(); })
          .then(function (j) { renderUsage(j); renderPostings(j); })
          .catch(function () {});
        loadPostings();
      }
    });
  });
}
