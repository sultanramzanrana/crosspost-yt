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

var DIRECTION_YT_TT = "youtube-to-tiktok";
var DIRECTION_TT_YT = "tiktok-to-youtube";
var DIRECTION_BOTH = "both";
function normalizeDirection(raw) {
  return raw === DIRECTION_TT_YT ? DIRECTION_TT_YT
    : raw === DIRECTION_BOTH ? DIRECTION_BOTH : DIRECTION_YT_TT;
}
// Sultan (2026-12-23): choose once from the gallery, publish to
// YouTube and TikTok together, like Facebook and Instagram.
var PLATFORMS = ["youtube", "tiktok", "facebook", "instagram"];
var PLATFORM_NAMES = { youtube: "YouTube", tiktok: "TikTok",
  facebook: "Facebook", instagram: "Instagram" };
// Sultan (2026-12-23): one composer; each platform selects/deselects
// separately. A missing account never blocks the rest: post to the
// connected + selected platforms only, same schedule for selected.
function connectedPlatforms(state) {
  var out = [];
  if (state && state.youtube) out.push("youtube");
  if (state && state.tiktok) out.push("tiktok");
  if (state && state.metaConnected) out.push("facebook");
  if (state && state.metaConnected && state.instagramHandle) out.push("instagram");
  return out;
}
function selectedPlatforms(state) {
  var sel = (state && state.selected) || {};
  return connectedPlatforms(state).filter(function (name) {
    return sel[name] !== false; });
}
function primaryHandle(state) {
  return (state && (state.youtube || state.tiktok ||
    state.instagramHandle)) || null;
}
function platformDirection(name) {
  return name === "youtube" ? DIRECTION_TT_YT
    : name === "tiktok" ? DIRECTION_YT_TT : name;
}
function publishTargets(direction, metaConnected, state) {
  if (state) return selectedPlatforms(state).map(platformDirection);
  var targets = normalizeDirection(direction) === DIRECTION_BOTH
    ? [DIRECTION_YT_TT, DIRECTION_TT_YT] : [normalizeDirection(direction)];
  if (metaConnected && normalizeDirection(direction) === DIRECTION_BOTH)
    targets = targets.concat(["facebook", "instagram"]);
  return targets;
}
function targetNamesFor(list) {
  var names = (list || []).map(function (n) { return PLATFORM_NAMES[n] || n; });
  if (!names.length) return "no platform selected";
  if (names.length === 1) return names[0];
  return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
}
function targetNames(metaConnected, state) {
  if (state) return targetNamesFor(selectedPlatforms(state));
  return metaConnected ? "YouTube, TikTok, Facebook and Instagram" : "YouTube and TikTok";
}
function publishButtonLabel(metaConnected, state) {
  var list = state ? selectedPlatforms(state) : null;
  if (list) return list.length ? "Publish to " + targetNamesFor(list)
    : "Select a platform";
  return metaConnected ? "Publish to all 4" : "Publish to both";
}
function scheduleButtonLabel(metaConnected, state) {
  var list = state ? selectedPlatforms(state) : null;
  if (list) return list.length ? "Schedule " + targetNamesFor(list)
    : "Select a platform";
  return metaConnected ? "Schedule all 4" : "Schedule both";
}
function videoSpecNote(duration, width, height, size) {
  var notes = [];
  if (size && size > 25 * 1024 * 1024)
    notes.push("Large video (" + formatBytes(size) + "): upload will be slow on weak data. A smaller file posts faster.");
  if (width && height && height <= width)
    notes.push("Not vertical: Shorts and Reels work best at 9:16 vertical.");
  if (duration && duration > 180)
    notes.push("Over 3 minutes: may not count as a Short/Reel on every platform.");
  return notes.join(" ");
}
function directionMeta(direction) {
  var d = normalizeDirection(direction);
  if (d === DIRECTION_BOTH)
    return { direction: d, source: "Gallery", destination: "YouTube + TikTok" };
  return d === DIRECTION_TT_YT
    ? { direction: d, source: "TikTok", destination: "YouTube" }
    : { direction: DIRECTION_YT_TT, source: "YouTube", destination: "TikTok" };
}
function textLimits(direction) {
  // Both: the stricter limit of each platform (YouTube title 100,
  // TikTok caption 2200) so one title/caption fits both posts.
  if (normalizeDirection(direction) === DIRECTION_BOTH)
    return { title: 100, caption: 2200 };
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
  return { youtube: null, tiktok: null, posts: [], direction: DIRECTION_BOTH,
    metaConnected: false, facebookPage: "", instagramHandle: "",
    selected: { youtube: true, tiktok: true, facebook: true, instagram: true } };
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

// Real upload progress from measured bytes/time only (never demo
// values): percent, transferred, remaining, smoothed speed and ETA.
function formatEta(seconds) {
  if (!isFinite(seconds) || seconds === null || seconds === undefined) return "";
  var total = Math.max(0, Math.round(seconds));
  if (total < 60) return "about " + total + "s left";
  var m = Math.floor(total / 60), sec = total % 60;
  return "about " + m + "m" + (sec ? " " + sec + "s" : "") + " left";
}
function uploadProgressText(dest, offset, size, speedBps) {
  var pct = size > 0 ? Math.min(100, Math.round((offset / size) * 100)) : 0;
  var text = "Publishing to " + dest + "... " + pct + "% · " +
    formatBytes(offset) + " of " + formatBytes(size);
  if (speedBps && isFinite(speedBps) && speedBps > 0 && offset < size)
    text += " · " + formatBytes(speedBps) + "/s · " +
      formatEta((size - offset) / speedBps);
  return text + ". Keep this page open...";
}
// Timing measurements (2026-12-23, measure before optimizing): the
// Worker times each network leg separately (session init, phone ->
// CrossPost96 chunk receive, CrossPost96 -> platform PUT, platform
// status answer); the browser adds the total. Real measured values
// only; a missing leg is omitted, never invented. This shows which
// leg is slow before any chunk-size or parallel change is made.
function formatTimingSummary(dest, t) {
  if (!t) return "";
  var sec = function (ms) { return (ms / 1000).toFixed(1) + "s"; };
  var parts = [];
  if (isFinite(t.session_init_ms) && t.session_init_ms !== null)
    parts.push("session init " + sec(t.session_init_ms));
  if (isFinite(t.phone_to_worker_ms) && t.phone_to_worker_ms > 0)
    parts.push("phone → CrossPost96 " + sec(t.phone_to_worker_ms));
  if (isFinite(t.worker_to_platform_ms) && t.worker_to_platform_ms > 0)
    parts.push("CrossPost96 → " + dest + " " + sec(t.worker_to_platform_ms));
  if (isFinite(t.status_ms) && t.status_ms !== null)
    parts.push("status " + sec(t.status_ms));
  if (isFinite(t.total_ms) && t.total_ms > 0)
    parts.push("total " + sec(t.total_ms));
  return parts.length ? "Timings: " + parts.join(" · ") : "";
}
// Resume record: same file + same platform within the 1-hour server
// session life resumes from the server-confirmed offset instead of
// opening a second upload (which could post twice).
function resumeKey(dest, file, title) {
  return "crosspost96-resume:" + dest + ":" + (file.name || "") + ":" +
    file.size + ":" + (file.lastModified || 0) + ":" + (title || "");
}
function resumeRecord(raw, now) {
  try {
    var rec = JSON.parse(raw || "null");
    if (!rec || !rec.session_token || !(rec.expires_at > now)) return null;
    return rec;
  } catch (e) { return null; }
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
  var targets = (draft && Array.isArray(draft.targets))
    ? draft.targets : selectedPlatforms(state);
  if (!connectedPlatforms(state).length)
    errors.push("Connect at least one platform account first.");
  else if (!targets.length)
    errors.push("Select at least one connected platform to post to.");
  targets.forEach(function (name) {
    if (connectedPlatforms(state).indexOf(name) < 0)
      errors.push(PLATFORM_NAMES[name] + " is not connected. Deselect it or connect it first.");
  });
  if (state.youtube && state.tiktok && state.youtube !== state.tiktok) {
    errors.push("Handles do not match: YouTube @" + state.youtube +
      " vs TikTok @" + state.tiktok + ". Posting blocked.");
  }
  if (state.instagramHandle && primaryHandle(state) &&
      state.instagramHandle !== primaryHandle(state) &&
      (state.youtube || state.tiktok)) {
    errors.push("Handles do not match: Instagram @" + state.instagramHandle +
      " vs @" + primaryHandle(state) + ". Posting blocked.");
  }
  if (!draft || !hasSelectedVideo(draft.video)) {
    errors.push("Choose a video from your gallery first.");
  }
  if (draft && hasSelectedVideo(draft.video) &&
      !(draft.video && draft.video.file)) {
    errors.push("Choose the video from your gallery so it can publish to the selected platforms.");
  }
  if (targets.indexOf("youtube") >= 0 &&
      draft && draft.youtubePrivacy !== "public" &&
      draft.youtubePrivacy !== "private") {
    errors.push("Select who can watch this video on YouTube (Public or Private).");
  }
  if (!draft || !String(draft.title || "").trim()) errors.push("Enter a video title.");
  if (!draft || !String(draft.caption || "").trim()) errors.push("Enter a caption.");
  if (!draft || typeof draft.isAi !== "boolean") {
    errors.push("Declare if this video is AI: Yes (label on) or No (no label).");
  }
  if (targets.indexOf("tiktok") >= 0 && draft) {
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
    handle: primaryHandle(state),
    videoName: draft.video.name || draft.video.youtubeUrl || draft.video.tiktokUrl,
    videoSource: draft.video.source || "file",
    youtubeUrl: draft.video.youtubeUrl || "",
    tiktokUrl: draft.video.tiktokUrl || "",
    videoSize: draft.video.size || 0,
    videoDuration: draft.video.duration || null,
    isAi: draft.isAi === true, aiLabel: draft.isAi === true, security96: "background", gate96Approved: draft.gateApproved === true,
    note: mode === "schedule"
      ? "Scheduled from your Google Drive: it publishes automatically at the scheduled time. Published shows only after the real upload succeeds."
      : "Approved only. Published shows only after the real platform upload succeeds."
  };
  state.posts.unshift(entry);
  return { ok: true, entry: entry };
}

function confirmEndpoint(direction) {
  if (direction === "facebook") return "/post/confirm-facebook";
  if (direction === "instagram") return "/post/confirm-instagram";
  return normalizeDirection(direction) === DIRECTION_TT_YT
    ? "/post/confirm-youtube" : "/post/confirm";
}
function destinationName(direction) {
  if (direction === "facebook") return "Facebook";
  if (direction === "instagram") return "Instagram";
  return normalizeDirection(direction) === DIRECTION_TT_YT ? "YouTube" : "TikTok";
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
  "This posted video cannot be moved directly. Choose your original video from your gallery to publish it. Nothing was posted.";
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
  return [normalizeDirection(state.direction), primaryHandle(state) || "",
    (draft.targets || selectedPlatforms(state)).join(","),
    video.youtubeUrl || video.tiktokUrl || video.name || "",
    text.title, text.caption,
    draft.isAi === true ? "ai" : draft.isAi === false ? "not-ai" : "undeclared",
    draft.youtubePrivacy || "",
    JSON.stringify(draft.tiktokSettings || null)].join("|");
}
// Optional 96 approval is background security, never a gate. Its
// result must never overwrite the publishing message mid-upload:
// while a post is in flight the notice goes to the device panel and
// says plainly that publishing continues without the optional
// approval. Nothing here claims an approval that did not happen.
function optionalApprovalNotice(approved, postInFlight, detail) {
  var why = detail ? " (" + detail + ")" : "";
  if (approved && !postInFlight)
    return { target: "post", ok: true,
      text: "96 approval added for this exact post." };
  if (approved && postInFlight)
    return { target: "device", ok: false,
      text: "Optional 96 approval finished after publishing started, so it was not added to this post. Publishing continues; 96 stays background security." };
  if (!approved && postInFlight)
    return { target: "device", ok: false,
      text: "Optional 96 approval was not added" + why +
        ". Publishing continues without it; 96 is background security, not a gate." };
  return { target: "post", ok: false,
    text: "Optional 96 approval not added" + why +
      ". You can still publish; 96 is background security, not a gate." };
}

// ---- Plan / habit (Sultan pricing, 2026-12-23) ----
// All 4 platforms free for 15 days, scheduling included, then
// $9/month. Habit: streak, queue ready, reminders,
// saved defaults. No payment yet; expiry shows a clear upgrade prompt.
var PLAN = { trialDays: 15, platforms: 4, allPlatformsUsd: 9, extraHandleUsd: 5 };
function daysLeft(untilMs, nowMs) {
  if (!untilMs) return null;
  return Math.max(0, Math.ceil((untilMs - (nowMs || Date.now())) / 86400000));
}
function planSummary(plan, nowMs) {
  if (!plan) return "Free trial: all 4 platforms free for 15 days, scheduling included.";
  var left = plan.trial_days_left;
  if (left === null || left === undefined) left = plan.schedule_days_left;
  return left === null || left === undefined ? "Free trial active."
    : "All 4 platforms free: " + left + " days left";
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
    platform: (function () { var raw = String(p.platform || p.destination || "").toLowerCase();
      if (raw.indexOf("youtube") >= 0) return "YouTube";
      if (raw.indexOf("tiktok") >= 0) return "TikTok";
      if (raw.indexOf("facebook") >= 0) return "Facebook";
      if (raw.indexOf("instagram") >= 0) return "Instagram";
      return p.direction === "tiktok-to-youtube" ? "YouTube" : "TikTok"; })(),
    title: p.title || "",
    date: p.date || (p.created_at ? new Date(p.created_at).toISOString() : ""),
    approvedBy: (approved.handle || p.handle) ? "@" + (approved.handle || p.handle) : "Not recorded",
    aiLabel: p.ai_label === "on" || p.is_ai === true ? "On (AI)" : "Off (not AI)",
    status: p.status === "published" ? "Published"
      : p.status === "processing" ? "Processing \u2014 not published yet"
      : ["scheduled-approved","scheduled-drive","scheduled-due","publishing-scheduled"].includes(p.status) ? "Scheduled"
      : p.status === "approved" ? "Approved — not published"
      : p.status === "failed" ? "Failed"
      : (p.status || "")
  };
}
// Dashboard stats from posting records: published only counts as a
// post; approved/scheduled/processing stay in the queue, never in
// posts today, posts total or the platform split.
function dashboardStats(postings, nowMs) {
  var rows = Array.isArray(postings) ? postings : [];
  var published = rows.filter(function (p) { return p.status === "published"; });
  var day = function (ms) { var d = new Date(ms);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
      "-" + String(d.getDate()).padStart(2, "0"); };
  var today = day(nowMs || Date.now());
  var platformOf = function (p) {
    var raw = String(p.platform || p.destination || "").toLowerCase();
    if (raw.indexOf("youtube") >= 0) return "youtube";
    if (raw.indexOf("tiktok") >= 0) return "tiktok";
    if (raw.indexOf("facebook") >= 0) return "facebook";
    if (raw.indexOf("instagram") >= 0) return "instagram";
    return p.direction === "tiktok-to-youtube" ? "youtube" : "tiktok";
  };
  var platforms = { youtube: 0, tiktok: 0, facebook: 0, instagram: 0 };
  published.forEach(function (p) { platforms[platformOf(p)] += 1; });
  return {
    postsToday: published.filter(function (p) {
      return day(Date.parse(p.published_at || p.date || "")) === today; }).length,
    postsTotal: published.length,
    scheduled: rows.filter(function (p) { return ["scheduled-approved","scheduled-drive","scheduled-due","publishing-scheduled"].includes(p.status); }).length,
    platforms: platforms,
    youtubeToTiktok: platforms.tiktok,
    tiktokToYoutube: platforms.youtube,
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
function detectAi(text, binary) {
  var t = " " + String(text || "").toLowerCase().replace(/[_-]+/g, " ") + " ";
  // Binary file bytes must never count as a "not AI" declaration:
  // random/metadata bytes can contain those words and silently turned
  // the AI label OFF. Only the creator's own title/caption/file name
  // can declare not-AI; binary is scanned for strong AI signs only.
  if (!binary && /\b(not ai|no ai|non ai|real video|100% real|no filter ai)\b/.test(t) &&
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
    normalizeHandle: normalizeHandle,
    isValidHandle: isValidHandle,
    createState: createState,
    sameHandle: sameHandle,
    connect: connect,
    isVideoFile: isVideoFile,
    parseYouTubeShortUrl: parseYouTubeShortUrl,
    hasSelectedVideo: hasSelectedVideo,
    formatBytes: formatBytes,
    formatDuration: formatDuration, formatEta: formatEta,
    uploadProgressText: uploadProgressText, formatTimingSummary: formatTimingSummary,
    resumeKey: resumeKey,
    resumeRecord: resumeRecord,
    publishErrors: publishErrors, confirmEndpoint: confirmEndpoint, publishResultState: publishResultState, publishFileError: publishFileError, attachFileToVideo: attachFileToVideo, OFFICIAL_LIMIT_MESSAGE: OFFICIAL_LIMIT_MESSAGE, isPlatformVideo: isPlatformVideo,
    textLimits: textLimits, trimToLimit: trimToLimit, trimmedDraftText: trimmedDraftText,
    createPost: createPost, gateBindingKey: gateBindingKey,
    optionalApprovalNotice: optionalApprovalNotice,
    normalizeDirection: normalizeDirection, directionMeta: directionMeta,
    parseTikTokVideoUrl: parseTikTokVideoUrl,
    DIRECTION_YT_TT: DIRECTION_YT_TT, DIRECTION_TT_YT: DIRECTION_TT_YT,
    DIRECTION_BOTH: DIRECTION_BOTH, publishTargets: publishTargets, targetNames: targetNames, publishButtonLabel: publishButtonLabel, scheduleButtonLabel: scheduleButtonLabel, videoSpecNote: videoSpecNote,
    PLATFORMS: PLATFORMS, connectedPlatforms: connectedPlatforms, selectedPlatforms: selectedPlatforms, primaryHandle: primaryHandle, targetNamesFor: targetNamesFor,
    destinationName: destinationName,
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
      state.direction = DIRECTION_BOTH;
      state.tiktokScopes = state.tiktok ? (saved.tiktokScopes || "") : "";
      state.youtubeUploadGranted = state.youtube && saved.youtubeUploadGranted === true;
      state.metaConnected = saved.metaConnected === true;
      state.facebookPage = saved.facebookPage || "";
      state.instagramHandle = saved.instagramHandle || "";
      state.metaProof = saved.metaProof || "";
      if (saved.selected && typeof saved.selected === "object")
        PLATFORMS.forEach(function (n) {
          if (typeof saved.selected[n] === "boolean") state.selected[n] = saved.selected[n]; });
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
    if (params.get("meta_connected") === "1") {
      state.metaConnected = true;
      state.facebookPage = params.get("facebook_page") || "";
      state.instagramHandle = params.get("instagram_handle") || "";
      if (params.get("connect_proof")) state.metaProof = params.get("connect_proof");
    }
    var metaError = params.get("meta_error") || "";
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
    }
    function save() {
      try {
        localStorage.setItem("crosspost96-demo",
          JSON.stringify({ youtube: state.youtube, youtubeTitle: state.youtubeTitle || "", youtubeChannelId: state.youtubeChannelId || "", tiktok: state.tiktok, direction: state.direction, tiktokScopes: state.tiktokScopes || "", youtubeUploadGranted: !!state.youtubeUploadGranted, youtubeProof: state.youtubeProof || "", tiktokProof: state.tiktokProof || "", metaConnected: !!state.metaConnected, facebookPage: state.facebookPage || "", instagramHandle: state.instagramHandle || "", metaProof: state.metaProof || "", selected: state.selected }));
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
      // Toasts never block taps: they are tap-through (pointer-events
      // none in theme.css) so a big message can never cover the
      // Publish button and eat the tap. Max two at once.
      var toast = document.createElement("div");
      toast.className = "toast " + (ok ? "ok" : "err");
      toast.textContent = text;
      region.appendChild(toast);
      while (region.children.length > 2) region.firstChild.remove();
      setTimeout(function () { toast.classList.add("toast-out"); }, ok ? 4000 : 7000);
      setTimeout(function () { toast.remove(); }, ok ? 4500 : 7500);
    }
    // Publish status bar (Sultan 2026-12-23): full-width box directly
    // below the Publish/Schedule buttons, shown on Publish click.
    // Progress, retry and final result update this one box in place;
    // no floating toast covers the queue during publishing.
    var postStatusShown = false;
    function showPostStatus(text, ok) {
      var box = $("msg-post"); if (!box || !text) return;
      postStatusShown = true;
      box.hidden = false;
      box.className = "post-status " + (ok ? "ok" : "err");
      var label = $("msg-post-text");
      if (label) label.textContent = text; else box.textContent = text;
      var bar = $("msg-post-bar");
      if (bar) {
        var m = String(text).match(/(\d{1,3})%/);
        if (m) bar.style.width = Math.min(100, Number(m[1])) + "%";
        else if (/Published|Scheduled|Upload complete/i.test(text)) bar.style.width = "100%";
        else if (!ok) bar.style.width = "0%";
      }
    }

    // Per-platform live status (Sultan 2026-12-23: "Tiktok live
    // status show nhi hua"): uploads run one platform at a time, so
    // the single status line only ever showed the platform uploading
    // now and TikTok looked missing while YouTube uploaded. Every
    // selected platform now gets its own live line in the status box
    // from the Publish tap: Waiting -> Uploading % -> Published /
    // Processing / Failed, updated in place, never removed mid-post.
    var liveOrder = [], liveLines = {};
    function renderLiveLines() {
      var host = $("msg-post-platforms"); if (!host) return;
      host.textContent = "";
      liveOrder.forEach(function (dest) {
        var line = liveLines[dest]; if (!line) return;
        var el = document.createElement("span");
        el.className = "post-status-line is-" + line.kind;
        el.textContent = dest + " — " + line.text;
        host.appendChild(el);
      });
    }
    function setLiveLine(dest, text, kind) {
      if (!dest) return;
      if (liveOrder.indexOf(dest) < 0) liveOrder.push(dest);
      liveLines[dest] = { text: text, kind: kind || "active" };
      renderLiveLines();
    }
    function resetLiveLines(dests, firstText) {
      liveOrder = []; liveLines = {};
      dests.forEach(function (dest, i) {
        setLiveLine(dest, i === 0 ? firstText
          : "Waiting — starts after " + dests[i - 1] + " finishes",
          i === 0 ? "active" : "waiting");
      });
    }
    function setMsg(el, text, ok) {
      if (el && el.id === "msg-post" && postStatusShown) {
        showPostStatus(text, ok); return;
      }
      // One-time toast only: never the same message inline AND as a toast.
      if (el && el.id !== "msg-post") el.hidden = true;
      showToast(text, ok);
    }
    function proofHeaders() {
      var proof = state.tiktokProof || state.youtubeProof || state.metaProof || "";
      return proof ? { Authorization: "Bearer " + proof } : {};
    }
    // A hung request must never leave Publish dead and silent: every
    // check/prepare call times out and the tap gets a plain answer.
    function fetchWithTimeout(url, opts, ms) {
      if (typeof AbortController === "undefined") return fetch(url, opts);
      var ctl = new AbortController();
      var timer = setTimeout(function () { ctl.abort(); }, ms || 10000);
      var merged = Object.assign({}, opts || {}, { signal: ctl.signal });
      return fetch(url, merged).then(function (r) {
        clearTimeout(timer); return r;
      }, function (e) { clearTimeout(timer); throw e; });
    }
    // Draft text/settings survive a refresh (the gallery file itself
    // cannot), so Publish after refresh does not start from zero.
    var savedDraft = {};
    try { savedDraft = JSON.parse(localStorage.getItem("crosspost96-draft") || "{}") || {}; } catch (e) { savedDraft = {}; }
    function saveDraft() {
      try {
        localStorage.setItem("crosspost96-draft", JSON.stringify({
          title: $("input-title") ? $("input-title").value : "",
          caption: $("input-caption") ? $("input-caption").value : "",
          privacy: $("select-privacy") ? $("select-privacy").value : "",
          ytPrivacy: $("select-yt-privacy") ? $("select-yt-privacy").value : ""
        }));
      } catch (e) { /* ignore */ }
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
      var show = selectedPlatforms(state).indexOf("tiktok") >= 0;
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
      var sel = $("select-privacy"), chosen = sel.value || savedDraft.privacy || "";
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
        ? "TikTok sandbox: set your TikTok account to private for this test post; the post stays Only me until TikTok approves CrossPost96 for public posting."
        : "These settings come from your TikTok account. Select privacy for this post; comment, duet and stitch stay off unless you turn them on.";
      var cnote = $("commercial-note"), t = currentTikTokSettings();
      if (cnote) cnote.textContent = !t.commercial_content ? ""
        : t.brand_content && t.privacy_level === "SELF_ONLY"
          ? "Branded content cannot be private. Choose another privacy level."
          : t.brand_content ? "Your post will be labelled as branded content."
          : t.brand_organic ? "Your post will be labelled as promoting your own brand." : "";
    }
    var creatorRetries = 0;
    function loadCreatorInfo() {
      if (creatorLoading || creatorInfo || !state.tiktok ||
          selectedPlatforms(state).indexOf("tiktok") < 0) {
        renderCreatorInfo(); return;
      }
      creatorLoading = true; renderCreatorInfo();
      fetchWithTimeout(GATE_API + "/tiktok/creator-info", { method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" }, proofHeaders()),
        body: JSON.stringify({ handle: state.tiktok }) }, 12000)
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          creatorLoading = false;
          if (res.ok && res.j.creator) { creatorInfo = res.j.creator; creatorRetries = 0; }
          else {
            creatorInfo = null;
            var note = $("creator-note");
            if (note) note.textContent = (res.j && res.j.error) ||
              "TikTok account settings could not be loaded. Tap Publish and it will load again.";
            $("creator-name").textContent = "@" + state.tiktok;
            retryCreatorInfo();
          }
          renderCreatorInfo();
        })
        .catch(function () {
          creatorLoading = false; creatorInfo = null;
          var note = $("creator-note");
          if (note) note.textContent = "TikTok account settings could not be loaded. Loading again...";
          renderCreatorInfo();
          retryCreatorInfo();
        });
    }
    // One failed settings load must not block Publish forever: retry
    // automatically, and every Publish tap retries too (in doPost).
    function retryCreatorInfo() {
      if (creatorInfo || creatorRetries >= 3) return;
      creatorRetries++;
      setTimeout(loadCreatorInfo, 3000);
    }
    function refresh() {
      var setStep = function (id, ok, text) { var el = $(id); if (el) { el.textContent = text; el.classList.toggle("is-ok", !!ok); } };
      setStep("status-step-youtube", !!state.youtube, state.youtube ? "@" + state.youtube : "Not connected");
      setStep("status-step-tiktok", !!state.tiktok, state.tiktok ? "@" + state.tiktok : "Not connected");
      setStep("status-step-facebook", !!state.metaConnected,
        state.metaConnected ? (state.facebookPage || "Connected") : "Coming soon");
      setStep("status-step-instagram", !!state.metaConnected,
        state.metaConnected ? "@" + (state.instagramHandle || state.tiktok || "") : "Coming soon");
      var connected = connectedPlatforms(state);
      PLATFORMS.forEach(function (name) {
        var chip = $("platform-" + name); if (!chip) return;
        var isConnected = connected.indexOf(name) >= 0;
        chip.disabled = !isConnected;
        chip.checked = isConnected && state.selected[name] !== false;
        var label = chip.closest("label");
        if (label) { label.classList.toggle("is-pending", !isConnected);
          var note = label.querySelector(".platform-note");
          if (note) note.textContent = isConnected ? "Connected"
            : (name === "facebook" || name === "instagram")
              ? (state.metaConnected ? "Not linked" : "Coming soon")
              : "Not connected"; }
        var panel = $(name + "-settings");
        if (panel && name !== "tiktok")
          panel.hidden = selectedPlatforms(state).indexOf(name) < 0;
      });
      renderCreatorInfo();
      var fbAcc = $("facebook-account"), igAcc = $("instagram-account");
      if (fbAcc) fbAcc.textContent = state.metaConnected ? (state.facebookPage || "Facebook Page") : "Coming soon";
      if (igAcc) igAcc.textContent = state.metaConnected ? "@" + (state.instagramHandle || state.tiktok || "") : "Coming soon";
      var fbSt = $("facebook-state"), igSt = $("instagram-state");
      if (fbSt) fbSt.textContent = state.metaConnected ? "Connected" : "Not connected";
      if (igSt) igSt.textContent = state.metaConnected ? "Connected" : "Not connected";
      var ctl = $("composer-targets-label");
      if (ctl) ctl.textContent = "Post to " + targetNamesFor(selectedPlatforms(state)) + " together";
      var pubBtn = $("btn-publish"), schBtn = $("btn-schedule");
      if (pubBtn && !postInFlight) pubBtn.textContent = publishButtonLabel(state.metaConnected, state);
      if (schBtn && !postInFlight) schBtn.textContent = scheduleButtonLabel(state.metaConnected, state);
      var sn = $("schedule-note");
      if (sn) { var tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
        sn.textContent = "One schedule for selected platforms" + (tz ? " (" + tz + " time)" : "") + ". Video stored in your Google Drive, published automatically at that time."; }
      var fbBtn = $("btn-do-connect-facebook");
      if (fbBtn) fbBtn.textContent = state.metaConnected
        ? "Facebook connected" : "Connect Facebook";
      var igBtn = $("btn-do-connect-instagram");
      if (igBtn) igBtn.textContent = state.metaConnected
        ? "Instagram connected" : "Connect Instagram";
      var anyLinked = connectedPlatforms(state).length > 0;
      var deviceOn = $("btn-do-add-device") && $("btn-do-add-device").classList.contains("is-on");
      setStep("status-step-device", deviceOn, deviceOn ? "Activated" : (anyLinked ? "Ready" : "Waiting"));
      var addBtn = $("btn-do-add-device"); if (addBtn) addBtn.disabled = !anyLinked && !deviceOn;
      // Sultan: composer + dashboard + pricing show only after device is added.
      var deviceReady = !!(anyLinked && deviceOn);
      var pub = $("publish"); if (pub) pub.hidden = !deviceReady;
      var pr = $("pricing"); if (pr) pr.hidden = !deviceReady;
      var dash = $("dashboard"); if (dash) dash.hidden = !deviceReady;
      var ready = deviceReady;
      var cc = $("composer-controls"); if (cc) cc.hidden = !ready;
      var cn = $("composer-locked-note"); if (cn) { cn.hidden = ready;
        cn.textContent = "Connect at least one platform, same handle, add device to unlock."; }
      ["input-gallery-video","btn-ai-yes","btn-ai-no","btn-gate-approve-post","btn-publish","input-title","input-caption","input-confirm","select-yt-privacy","input-schedule-time","btn-schedule"].forEach(function (id) { var el = $(id); if (el) el.disabled = !ready; });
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
      var loggedIn = connectedPlatforms(state).length > 0;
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
      state.direction = DIRECTION_BOTH;
      var dest = $("post-to-platform"); if (dest) dest.textContent =
        selectedPlatforms(state).length
          ? targetNamesFor(selectedPlatforms(state)).replace(/, /g, " + ").replace(" and ", " + ")
          : "Select a connected platform";
      var destState = $("state-destination");
      if (destState) destState.textContent = primaryHandle(state)
        ? "@" + primaryHandle(state) + " · " + connectedPlatforms(state).length + " connected"
        : "Not connected";
      updateTextCounters();
      renderCreatorInfo();
      save();
    }
    function invalidateDraft() {
      gateApproval = null;
      var c = $("input-confirm"); if (c) c.checked = false;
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
    function firstMissingField(error) {
      var map = [
        [/gallery|Select a video/, "gallery-panel"],
        [/video title/, "input-title"],
        [/caption/, "input-caption"],
        [/Declare if this video is AI/, "label-ai"],
        [/privacy|TikTok account settings/, "tiktok-settings"],
        [/YouTube \(Public or Private\)/, "select-yt-privacy"],
        [/confirmation box/, "confirm-row"],
        [/Connect YouTube/, "panel-youtube"],
        [/Connect TikTok|Handles do not match/, "panel-tiktok"]
      ];
      for (var i = 0; i < map.length; i++) {
        if (map[i][0].test(error || "")) return $(map[i][1]);
      }
      return null;
    }
    function doPost(mode) {
      // Status box appears below Publish the moment it is clicked,
      // before validation or any server call answers.
      showPostStatus(mode === "schedule" ? "Scheduling..." : "Publishing...", true);
      var statusBar = $("msg-post-bar"); if (statusBar) statusBar.style.width = "0%";
      if (postInFlight) {
        setMsg($("msg-post"), "Already working on it. Keep this page open...", true);
        return;
      }
      // Never start publishing while the optional 96 approval is
      // still running: its fingerprint prompt and result would land
      // mid-upload and confuse a clean publish. It settles first.
      if (gateApprovalInFlight) {
        setMsg($("msg-post"),
          "Finishing the optional 96 approval first. Tap Publish again in a moment; nothing was posted yet.", true);
        return;
      }
      if (mode !== "schedule") mode = "publish";
      if (mode === "schedule") {
        var when = Date.parse(($("input-schedule-time") || {}).value || "");
        if (!when || when <= Date.now()) {
          setMsg($("msg-post"), "Schedule needs a future date and time. One schedule applies to selected platforms.", false);
          var whenEl = $("input-schedule-time");
          if (whenEl) whenEl.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
      }
      // Instant local check first: the tap always answers at once,
      // with the first missing step only, scrolled into view. The
      // server plan check never delays or swallows the tap.
      if (!creatorInfo) loadCreatorInfo();
      var draft = currentDraft();
      var localErrors = publishErrors(state, draft);
      if (!localErrors.length && publishFileError(draft)) localErrors = [publishFileError(draft)];
      if (localErrors.length) {
        setMsg($("msg-post"), localErrors[0], false);
        var target = firstMissingField(localErrors[0]);
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "center" });
          if (target.id === "confirm-row") {
            target.classList.add("is-needed");
            setTimeout(function () { var box = $("input-confirm");
              if (box) box.focus({ preventScroll: true }); }, 450);
          }
        }
        return;
      }
      postInFlight = true;
      $("btn-publish").disabled = true; $("btn-schedule").disabled = true;
      var approveBtn = $("btn-gate-approve-post");
      if (approveBtn) approveBtn.disabled = true;
      $("btn-publish").textContent = mode === "schedule" ? "Scheduling..." : "Publishing...";
      setMsg($("msg-post"), mode === "schedule"
        ? "Scheduling..."
        : "Publishing... Keep this page open.", true);
      var guardTimer = null;
      releasePostGuard = function () {
        if (guardTimer) clearTimeout(guardTimer);
        guardTimer = null; releasePostGuard = null; postInFlight = false;
        $("btn-publish").disabled = false; $("btn-schedule").disabled = false;
        var approveBtn2 = $("btn-gate-approve-post");
        if (approveBtn2) approveBtn2.disabled = false;
         $("btn-publish").textContent = publishButtonLabel(state.metaConnected, state);
      };
      guardTimer = setTimeout(releasePost, 300000);
      finishPost(mode, draft);
    }
    function prepareOne(direction, draft, mode, retriedWithoutApproval) {
      return fetchWithTimeout(GATE_API + "/post/prepare", { method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" }, proofHeaders()),
        body: JSON.stringify({ youtube_handle: state.youtube || undefined,
          tiktok_handle: state.tiktok || undefined,
          instagram_handle: state.instagramHandle || undefined,
          handle: primaryHandle(state),
          direction: direction,
          destination: direction === DIRECTION_TT_YT ? "youtube"
            : direction === DIRECTION_YT_TT ? "tiktok" : direction, title: draft.title, caption: draft.caption,
          is_ai: draft.isAi === true,
          youtube_url: "", tiktok_url: "",
          source_url: draft.video && draft.video.name ? "file:" + draft.video.name : "",
          video_id: "",
          device_id: api96.deviceId || "", mode: mode === "schedule" ? "schedule" : "publish",
          scheduled_at: mode === "schedule" ? new Date($("input-schedule-time").value).toISOString() : null,
          privacy_level: direction === DIRECTION_TT_YT
            ? (draft.youtubePrivacy === "private" ? "SELF_ONLY" : "PUBLIC_TO_EVERYONE")
            : undefined,
          tiktok_settings: direction === DIRECTION_YT_TT ? (draft.tiktokSettings || null) : null,
          duration_sec: (draft.video && draft.video.duration) || null,
          gate96_approval_token: draft.gateApproved && gateApproval &&
            gateApproval.platform === (direction === DIRECTION_TT_YT ? "youtube"
              : direction === DIRECTION_YT_TT ? "tiktok" : direction)
            ? gateApproval.token : undefined }) }, 25000)
        .then(function (r) { return r.json().catch(function () { return {}; })
          .then(function (j) { return { status: r.status, j: j }; }); })
        .then(function (res) {
          // Stale optional approval (older cached page/server): clear
          // it automatically and prepare once more without it. The
          // fingerprint approval is background security, never a
          // publish gate, so it must not block an exact confirmed post.
          if (!retriedWithoutApproval && res.j && !res.j.ok &&
              /optional 96 approval does not match/.test(res.j.error || "")) {
            gateApproval = null; draft.gateApproved = false;
            return prepareOne(direction, draft, mode, true);
          }
          return res;
        });
    }
    function confirmOne(direction, token, draft) {
      var dest = destinationName(direction);
      setLiveLine(dest, "Uploading... 0%", "active");
      if (!token) return Promise.resolve({ direction: direction, dest: dest,
        state: "failed", status: 0, j: { error: "server gave no confirmation token" } });
      // Facebook/Instagram keep the multipart confirm (Meta not live yet).
      if (direction === "facebook" || direction === "instagram") {
        var form = new FormData();
        form.append("confirmation_token", token);
        form.append("confirmed", "true");
        if (draft.video && draft.video.file)
          form.append("video", draft.video.file, draft.video.file.name || draft.video.name || "video.mp4");
        return fetch(GATE_API + confirmEndpoint(direction), { method: "POST", body: form })
          .then(function (r) { return r.json().catch(function () { return {}; })
            .then(function (j) { return { direction: direction, dest: dest,
              status: r.status, j: j, state: publishResultState(r.status, j) }; }); })
          .catch(function (e) { return { direction: direction, dest: dest,
            status: 0, state: "failed",
            j: { error: "upload could not reach the server: " + ((e && e.message) || e) +
              ". Check " + dest + " before retrying, so it does not post twice." } }; });
      }
      // YouTube/TikTok chunked session (2026-12-23 fix): one whole-file
      // request from the phone died with "Failed to fetch" on both
      // platforms. Now: open the platform session, then send short
      // small chunks. A lost chunk response retries/resyncs by server
      // offset, so the same post can never upload twice.
      var file = draft.video && draft.video.file;
      if (!file) return Promise.resolve({ direction: direction, dest: dest,
        state: "failed", status: 0,
        j: { error: "choose the gallery video again; nothing was posted" } });
      // Per-leg timings summed from the Worker's own measurements
      // (see formatTimingSummary). Retry attempts count too: their
      // time was really spent. A chunk whose response was lost and
      // resynced by offset cannot be counted, so legs can slightly
      // undercount; total is the browser's own elapsed time.
      var publishStarted = Date.now();
      var timings = { session_init_ms: null, phone_to_worker_ms: 0,
        worker_to_platform_ms: 0, status_ms: null, total_ms: null };
      var addTimings = function (t) {
        if (!t) return;
        if (isFinite(t.phone_to_worker_ms))
          timings.phone_to_worker_ms += t.phone_to_worker_ms;
        if (isFinite(t.worker_to_platform_ms))
          timings.worker_to_platform_ms += t.worker_to_platform_ms;
        if (isFinite(t.status_ms) && t.status_ms !== null)
          timings.status_ms = t.status_ms;
      };
      var finishTimings = function (j) {
        timings.total_ms = Date.now() - publishStarted;
        j.timings = timings;
        j.timing_text = formatTimingSummary(dest, timings);
        return j;
      };
      var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
      // Reliability: a dropped connection retries the SAME chunk for
      // up to 3 minutes (weak phone data), waiting while offline.
      // The server offset resync + tombstone result make every retry
      // duplicate-safe; the resume record below survives a page
      // reload, so the next Publish tap continues this same upload
      // from the confirmed offset instead of starting a second one.
      var rKey = resumeKey(dest, file, draft.title);
      var saveResume = function (rec) {
        try { localStorage.setItem(rKey, JSON.stringify(rec)); } catch (e) {}
      };
      var clearResume = function () {
        try { localStorage.removeItem(rKey); } catch (e) {}
      };
      var saved = null;
      try { saved = resumeRecord(localStorage.getItem(rKey), Date.now()); }
      catch (e) { saved = null; }
      // Session open retries like chunks (Sultan 2026-12-23 TikTok
      // "Failed to fetch" at session open): the open is idempotent
      // server-side, so a lost response returns the SAME session and
      // can never open a second platform upload. Only network drops
      // and transient 429/5xx retry; a real refusal (403 private
      // account, 401 permission) answers at once.
      var openSessionOnce = function () {
        return fetch(GATE_API + "/post/upload-session", { method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirmation_token: token, confirmed: true,
            file_size: file.size, file_name: file.name || draft.video.name || "video.mp4" }) })
          .then(function (r) { return r.json().catch(function () { return {}; })
            .then(function (j) { return { status: r.status, j: j }; }); });
      };
      var openSessionRetry = function (since) {
        return openSessionOnce().then(function (res) {
          if (res.j && res.j.ok) return res;
          if (res.status !== 429 && res.status < 500) return res;
          throw new Error((res.j && res.j.error) || ("HTTP " + res.status));
        }).catch(function (e) {
          if (Date.now() - since > 180000) throw e;
          var offline = typeof navigator !== "undefined" &&
            navigator.onLine === false;
          setLiveLine(dest, (offline
            ? "No connection — waiting to open " + dest + " session..."
            : "Connection dropped — retrying " + dest + " session..."), "active");
          return wait(offline ? 3000
            : Math.min(1500 + (Date.now() - since) / 10, 15000))
            .then(function () { return openSessionRetry(since); });
        });
      };
      var openSession = saved
        ? Promise.resolve({ status: 200, j: { ok: true, resumed: true,
            session_token: saved.session_token,
            chunk_size: saved.chunk_size, max_chunk_size: saved.max_chunk_size,
            offset: saved.offset || 0 } })
        : openSessionRetry(Date.now());
      return openSession
        .then(function (session) {
          if (session.j.timings && isFinite(session.j.timings.session_init_ms))
            timings.session_init_ms = session.j.timings.session_init_ms;
          if (!session.j.ok || !session.j.session_token)
            return { direction: direction, dest: dest, status: session.status,
              state: "failed",
              j: finishTimings({ error: session.j.error || "upload session could not be opened; nothing was posted" }) };
          var chunkSize = session.j.chunk_size || (1024 * 1024);
          var maxChunkSize = session.j.max_chunk_size || chunkSize;
          var offset = session.j.offset || 0;
          var speedBps = 0; // smoothed from real chunk timings
          var persist = function () {
            saveResume({ session_token: session.j.session_token,
              chunk_size: chunkSize, max_chunk_size: maxChunkSize,
              offset: offset, expires_at: Date.now() + 55 * 60 * 1000 });
          };
          persist();
          if (session.j.resumed && offset > 0)
            setLiveLine(dest, "Resuming upload from " +
              Math.round((offset / file.size) * 100) + "% (" +
              formatBytes(offset) + " already transferred)...", "active");
          var sendChunk = function (failSince) {
            var end = Math.min(offset + chunkSize, file.size);
            var chunkStarted = Date.now();
            setLiveLine(dest, "Uploading... " +
              uploadProgressText(dest, offset, file.size, speedBps)
                .replace("Publishing to " + dest + "... ", "")
                .replace(". Keep this page open...", ""), "active");
            // No duplicate headline (Sultan 2026-12-23 "Showing
            // double status"): the per-platform line above is the
            // one progress status; the headline stays short and
            // only the progress bar moves here.
            var statusBar = $("msg-post-bar");
            if (statusBar) statusBar.style.width =
              (file.size > 0 ? Math.min(100, Math.round((offset / file.size) * 100)) : 0) + "%";
            return fetch(GATE_API + "/post/upload-chunk", { method: "POST",
              headers: { "Content-Type": "video/mp4",
                "X-Upload-Session": session.j.session_token,
                "X-Upload-Offset": String(offset) },
              body: file.slice(offset, end) })
              .then(function (r) { return r.json().catch(function () { return {}; })
                .then(function (j) { return { status: r.status, j: j }; }); })
              .then(function (res) {
                addTimings(res.j && res.j.timings);
                if (res.j && typeof res.j.expected_offset === "number" &&
                    res.j.expected_offset !== offset && !res.j.retryable) {
                  // Server already has more of the file (a response was
                  // lost): jump to its offset, never re-send/post twice.
                  offset = res.j.expected_offset; persist();
                  return sendChunk(0);
                }
                if (res.j && res.j.done === false && typeof res.j.offset === "number") {
                  var moved = res.j.offset - offset;
                  offset = res.j.offset; persist();
                  var elapsed = Math.max(1, Date.now() - chunkStarted);
                  if (moved > 0) {
                    var inst = moved / (elapsed / 1000);
                    speedBps = speedBps ? speedBps * 0.6 + inst * 0.4 : inst;
                  }
                  if (elapsed < 2500) chunkSize = Math.min(maxChunkSize, chunkSize * 2);
                  else if (elapsed > 10000 && dest === "YouTube")
                    chunkSize = Math.max(256 * 1024, Math.floor(chunkSize / 2 / (256 * 1024)) * 256 * 1024);
                  return sendChunk(0);
                }
                if (res.j && res.j.retryable)
                  return retryChunk(failSince, res);
                clearResume();
                if (res.j && res.j.ok)
                  setLiveLine(dest,
                    "Upload complete. Waiting for platform processing...", "active");
                return { direction: direction, dest: dest, status: res.status,
                  j: finishTimings(res.j || {}),
                  state: publishResultState(res.status, res.j) };
              })
              .catch(function (e) {
                if (dest === "YouTube")
                  chunkSize = Math.max(256 * 1024, Math.floor(chunkSize / 2 / (256 * 1024)) * 256 * 1024);
                return retryChunk(failSince, null, e);
              });
          };
          var retryChunk = function (failSince, res, err) {
            var since = failSince || Date.now();
            if (Date.now() - since > 180000) {
              // Keep the resume record: next Publish tap continues
              // this same upload from the confirmed offset.
              persist();
              return { direction: direction, dest: dest,
                status: res ? res.status : 0, state: "failed",
                j: finishTimings({ error: "upload connection dropped at " +
                  Math.round((offset / file.size) * 100) + "% (" +
                  formatBytes(offset) + " of " + formatBytes(file.size) +
                  " transferred). Tap Publish again with the same video " +
                  "to resume from here; it will not post twice." }) };
            }
            var offline = typeof navigator !== "undefined" &&
              navigator.onLine === false;
            setLiveLine(dest, (offline ? "No connection — waiting to resume at "
              : "Connection dropped — retrying at ") +
              Math.round((offset / file.size) * 100) +
              "% — nothing is duplicated", "active");
            return wait(offline ? 3000
              : Math.min(1500 + (Date.now() - since) / 10, 15000))
              .then(function () { return sendChunk(since); });
          };
          return sendChunk(0);
        })
        .catch(function (e) { return { direction: direction, dest: dest,
          status: 0, state: "failed",
          j: finishTimings({ error: "upload session could not reach the server: " + ((e && e.message) || e) +
            ". Check " + dest + " before retrying, so it does not post twice." }) }; });
    }
    function finishPost(mode, draft) {
      draft.gateApproved = !!(gateApproval && gateApproval.key === gateBindingKey(state, draft));
      if (gateApproval && !draft.gateApproved) gateApproval = null; // stale approval auto-clears; publish proceeds
      var errors0 = publishErrors(state, draft);
      if (!errors0.length) {
        var fileError = publishFileError(draft);
        if (fileError) errors0.push(fileError);
      }
      if (errors0.length) { setMsg($("msg-post"), errors0[0], false);
        releasePost(); return; }
      setMsg($("msg-post"),
        mode === "schedule" ? "Scheduling..." : "Publishing... Keep this page open.", true);
      var targets = (draft.targets || selectedPlatforms(state)).map(platformDirection);
      resetLiveLines(targets.map(destinationName),
        mode === "schedule" ? "Preparing schedule..." : "Preparing...");
      // Prepare both first: if either platform refuses (permission,
      // privacy, plan), nothing is uploaded to either one.
      Promise.all(targets.map(function (d) { return prepareOne(d, draft, mode); }))
        .then(function (prepared) {
          for (var k = 0; k < prepared.length; k++) {
            var res = prepared[k];
            if (res.status === 402) {
              targets.forEach(function (d) { setLiveLine(destinationName(d),
                "Not posted — free trial ended", "failed"); });
              setMsg($("msg-post"), res.j.error || "Free trial ended. Upgrade to keep posting.", false);
              releasePost(); return null;
            }
            if (!res.j.ok) {
              targets.forEach(function (d, i2) { setLiveLine(destinationName(d),
                i2 === k ? "Not approved — " + (res.j.error || "server check failed")
                  : "Not posted — stopped before upload", "failed"); });
              setMsg($("msg-post"), "Posting not approved for " +
                destinationName(targets[k]) + ": " +
                (res.j.error || "server check failed") + " Nothing was posted.", false);
              releasePost(); return null;
            }
          }
          if (mode === "schedule") {
            // Sultan: scheduled file goes to the customer's Google
            // Drive once; cron publishes it at the scheduled time.
            setMsg($("msg-post"),
              "Storing your video in your Google Drive for the schedule...", true);
            var form = new FormData();
            form.append("confirmation_tokens",
              prepared.map(function (r) { return r.j.confirmation_token; }).join(","));
            form.append("confirmed", "true");
            if (draft.video && draft.video.file)
              form.append("video", draft.video.file,
                draft.video.file.name || draft.video.name || "video.mp4");
            return fetch(GATE_API + "/schedule/drive-upload", { method: "POST", body: form })
              .then(function (r) { return r.json().catch(function () { return {}; })
                .then(function (j) { return { status: r.status, j: j }; }); })
              .then(function (res) {
                loadPostings();
                $("input-confirm").checked = false; gateApproval = null;
                targets.forEach(function (d) { setLiveLine(destinationName(d),
                  res.j && res.j.ok ? "Scheduled" : "Schedule failed",
                  res.j && res.j.ok ? "done" : "failed"); });
                if (res.j && res.j.ok) {
                  setMsg($("msg-post"), "Scheduled together for " +
                    new Date($("input-schedule-time").value).toLocaleString() +
                    " to " + targetNamesFor(draft.targets || selectedPlatforms(state)) +
                    " with the same title and caption. Your video is stored in your Google Drive and will publish automatically at that time.", true);
                } else {
                  setMsg($("msg-post"), "Drive storage failed: " +
                    ((res.j && res.j.error) || ("HTTP " + res.status)) +
                    " The schedule will not publish automatically until the video is stored in your Drive. Nothing was posted.", false);
                }
                releasePost(); return null;
              })
              .catch(function (e) {
                setMsg($("msg-post"), "Drive storage could not reach the server: " +
                  ((e && e.message) || e) + " Nothing was posted.", false);
                releasePost(); return null;
              });
          }
          setMsg($("msg-post"), "Publishing... Keep this page open.", true);
          // One upload at a time from the same gallery file: sending
          // the same large file to both platforms in parallel from a
          // phone saturates the connection and both fail to fetch.
          // Sequential keeps one tap = both platforms, reliably.
          var results = [];
          var chain = Promise.resolve();
          targets.forEach(function (d, idx) {
            chain = chain.then(function () {
              return confirmOne(d, prepared[idx].j.confirmation_token, draft)
                .then(function (r) {
                  results.push(r);
                  setLiveLine(r.dest, (r.state === "published" ? "Published"
                    : r.state === "processing" ? "Processing — not live yet"
                    : "Failed — " + ((r.j && r.j.error) || "upload failed")) +
                    ((r.j && r.j.timing_text) ? " · " + r.j.timing_text : ""),
                    r.state === "failed" ? "failed" : "done");
                });
            });
          });
          return chain.then(function () { return results; });
        })
        .then(function (results) {
          if (!results) return;
          loadPostings();
          finishBothRecorded(draft, results);
        })
        .catch(function () {
          setMsg($("msg-post"),
            "Posting server unreachable; nothing was approved or recorded. Try again.", false);
          releasePost();
        });
    }
    function finishBothRecorded(draft, results) {
      api96Assign(draft);
      var list = $("status-list");
      var empty = $("status-empty");
      if (empty) empty.remove();
      var parts = [];
      var allOk = true;
      results.forEach(function (res) {
        var ok = res.state === "published" || res.state === "processing";
        if (!ok) allOk = false;
        var row = document.createElement("div");
        row.className = "status-row" + (res.state === "published" ? " is-published" : "");
        var badge = document.createElement("span");
        badge.className = "badge" + (res.state === "published" ? " is-published" : "");
        badge.textContent = res.state === "published" ? "Published"
          : res.state === "processing" ? "Processing" : "Failed";
        var body = document.createElement("div");
        var title = document.createElement("strong");
        title.textContent = draft.title + " (Gallery → " + res.dest + ") → @" + primaryHandle(state);
        var detail = document.createElement("p");
        var outcome = res.state === "published"
          ? ((res.j.youtube_url || (res.j.publish_id ? "TikTok publish ID " + res.j.publish_id : "Published")) +
             (res.j.privacy_level ? " · privacy " + res.j.privacy_level : "") +
             (res.j.note ? " · " + res.j.note : ""))
          : res.state === "processing"
          ? "Accepted and still processing — not published live yet." +
            (res.j.note ? " " + res.j.note : "")
          : "Failed (HTTP " + res.status + "): " +
            (res.j.error || res.j.message || "platform upload failed") +
            " Nothing is live on " + res.dest + ".";
        detail.textContent = outcome + " · AI label " +
          (draft.isAi ? "on (declared AI)" : "off (declared not AI)") +
          ((res.j && res.j.timing_text) ? " · " + res.j.timing_text : "");
        body.appendChild(title); body.appendChild(detail);
        row.appendChild(badge); row.appendChild(body);
        list.prepend(row);
        parts.push(res.dest + ": " + (res.state === "published" ? "published live" +
          (res.j.youtube_url ? " " + res.j.youtube_url : "") +
          (res.j.privacy_level === "SELF_ONLY" && res.dest === "TikTok"
            ? " (private: TikTok sandbox limit, public after TikTok approval)" : "")
          : res.state === "processing" ? "processing, not live yet"
          : "failed — " + (res.j.error || "upload failed")));
      });
      $("input-confirm").checked = false; gateApproval = null;
      // Keep the AI declaration for this same video so Schedule
      // both works on the next tap; a new video re-runs auto-check.
      if (!habit.days.includes(todayKey())) habit.days.push(todayKey());
      habit.defaults = { caption: draft.caption, direction: DIRECTION_BOTH,
        time: habit.defaults.time || "" };
      saveHabit(); renderHabit();
      setMsg($("msg-post"), (allOk
        ? "Done."
        : "Partly done — check each platform above.") +
        " AI label " + (draft.isAi ? "on." : "off."), allOk);
      releasePost();
    }

    // Gallery video restore (Sultan 2026-12-23 "why gallery
    // remove"): a page refresh clears the file input (browser
    // security), so the chosen video looked removed and had to be
    // picked again before a retry. The file copy now stays in this
    // device's browser storage only (IndexedDB, never our server)
    // and restores after refresh; Remove video / logout delete it.
    function idbGallery(mode, value) {
      return new Promise(function (resolve) {
        if (!window.indexedDB) { resolve(null); return; }
        var open = indexedDB.open("crosspost96-gallery", 1);
        open.onupgradeneeded = function () { open.result.createObjectStore("video"); };
        open.onerror = function () { resolve(null); };
        open.onsuccess = function () {
          var db = open.result;
          var tx = db.transaction("video", mode === "get" ? "readonly" : "readwrite");
          var store = tx.objectStore("video");
          var req = mode === "get" ? store.get("current")
            : mode === "delete" ? store.delete("current")
            : store.put(value, "current");
          req.onsuccess = function () { resolve(mode === "get" ? (req.result || null) : true); };
          req.onerror = function () { resolve(null); };
        };
      });
    }
    function clearVideo(keepStored) {
      selectedVideo = null;
      var cleared = keepStored ? Promise.resolve(true) : idbGallery("delete");
      var gallery = $("input-gallery-video"); if (gallery) gallery.value = "";
      if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
      var preview = $("video-preview");
      preview.removeAttribute("src");
      preview.hidden = true;
      $("video-meta").hidden = true;
      var specEl = $("video-spec-note"); if (specEl) specEl.hidden = true;
      $("btn-remove-video").hidden = true;
      renderDirect();
      return cleared;
    }
    function showVideoMeta() {
      if (!selectedVideo) return;
      var meta = $("video-meta");
      meta.textContent = (selectedVideo.fileName || selectedVideo.name) + " · " + formatBytes(selectedVideo.size) +
        " · " + formatDuration(selectedVideo.duration);
      meta.hidden = false;
    }
    // Gallery once (Sultan 2026-12-23): the chosen file stays in
    // browser memory and streams to YouTube and TikTok together in
    // the publish requests; it is never stored on our server.
    // Drag-and-drop / paste still work as extra ways to choose it.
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
        var spec = $("video-spec-note");
        if (spec) { var note = videoSpecNote(preview.duration, preview.videoWidth, preview.videoHeight, file.size);
          spec.textContent = note; spec.hidden = !note; }
      };
      if (!aiManual) autoCheckAiFile(file);
      if (!restoringGallery)
        idbGallery("put", { file: file, name: file.name,
          type: file.type || "video/mp4", lastModified: file.lastModified || 0 });
      renderDirect();
      setMsg($("msg-post"), "Video ready: " + file.name +
        ". It will publish to the selected platforms together and is not stored on CrossPost96. Check title, caption and AI answer, tick confirmation and tap Publish.", true);
    }
    var restoringGallery = false;
    $("btn-remove-video").addEventListener("click", function () { clearVideo(); resetAiCheck(); });
    // Restore the gallery video after a refresh (device copy only).
    idbGallery("get").then(function (savedGallery) {
      if (!savedGallery || !savedGallery.file || selectedVideo) return;
      var restored = savedGallery.file;
      try {
        if (!(restored instanceof File))
          restored = new File([restored], savedGallery.name || "video.mp4",
            { type: savedGallery.type || "video/mp4",
              lastModified: savedGallery.lastModified || Date.now() });
      } catch (e) { return; }
      restoringGallery = true;
      handleDirectFile(restored);
      restoringGallery = false;
    });
    $("input-gallery-video").addEventListener("change", function () {
      var file = this.files && this.files[0];
      if (file) { clearVideo(true); invalidateDraft(); handleDirectFile(file); }
    });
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
      // TikTok connects alone too; if another account is connected,
      // the server enforces the exact same handle.
      setMsg($("msg-tiktok"), "Opening TikTok sign-in...", true);
      window.location.href = "https://crosspost96-connector.sultanramzanrana.workers.dev/auth/tiktok/start" +
        (primaryHandle(state) ? "?youtube_handle=" + encodeURIComponent(primaryHandle(state)) : "");
    });
    function startCheckout(extraHandles) {
      fetchWithTimeout(GATE_API + "/billing/checkout", { method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" }, proofHeaders()),
        body: JSON.stringify({ handle: primaryHandle(state), extra_handles: extraHandles }) }, 15000)
        .then(function (r) { return r.json().catch(function () { return {}; })
          .then(function (j) { return { status: r.status, j: j }; }); })
        .then(function (res) {
          if (res.j && res.j.checkout_url) { window.location.href = res.j.checkout_url; return; }
          setMsg($("msg-billing"), (res.j && res.j.error) ||
            "Payment method not attached yet; no charge was made.", false);
        })
        .catch(function () { setMsg($("msg-billing"),
          "Payment server unreachable; no charge was made.", false); });
    }
    var checkoutBtn = $("btn-checkout");
    if (checkoutBtn) checkoutBtn.addEventListener("click", function () { startCheckout(0); });
    var checkoutExtraBtn = $("btn-checkout-extra");
    if (checkoutExtraBtn) checkoutExtraBtn.addEventListener("click", function () { startCheckout(1); });
    // One Meta login connects Facebook + its linked Instagram, so both
    // connect buttons start the same flow.
    ["btn-do-connect-facebook", "btn-do-connect-instagram"].forEach(function (id) {
      var btn = $(id); if (!btn) return;
      btn.addEventListener("click", function () {
        window.location.href = GATE_API + "/auth/meta/start" +
          (primaryHandle(state) ? "?handle=" + encodeURIComponent(primaryHandle(state)) : "");
      });
    });
    if (params.get("tiktok_connected") === "1" && state.tiktok) {
      $("panel-tiktok").hidden = false; $("panel-device").hidden = false;
      setMsg($("msg-tiktok"), "TikTok connected: @" + state.tiktok + " (same-handle check passed on the server).", true);
    if (metaError) setMsg($("msg-post"), metaError, false);
    if (params.get("meta_connected") === "1") setMsg($("msg-post"),
      "Facebook + Instagram connected: " + (state.facebookPage || "Page") +
      (state.instagramHandle ? " + @" + state.instagramHandle : "") +
      " (same-handle check passed on the server).", true);
    }
    PLATFORMS.forEach(function (name) {
      var chip = $("platform-" + name); if (!chip) return;
      chip.addEventListener("change", function () {
        state.selected[name] = chip.checked;
        invalidateDraft(); save(); refresh(); applyDirection();
        if (name === "tiktok" && chip.checked) loadCreatorInfo();
      });
    });
    $("btn-publish").addEventListener("click", function () { doPost("publish"); });
    $("btn-schedule").addEventListener("click", function () { doPost("schedule"); });
    $("input-schedule-time").addEventListener("input", invalidateDraft);
    ["youtube", "tiktok"].forEach(function (platform) {
      if (state[platform]) $("panel-" + platform).hidden = false;
    });

    var gateApproval = null; // {key, token} memory only, one exact post
    var gateApprovalInFlight = false;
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
    // A session verified minutes ago (for example by Add device)
    // must not trigger a second fingerprint prompt for the optional
    // approval. Reuse it only after MSR itself confirms it on
    // /auth/me from this same browser; an expired or rejected
    // session is dropped and the fingerprint flow runs as before.
    function gateVerifiedSession() {
      var token = null;
      try { token = sessionStorage.getItem("msr4096_session"); } catch (e) {}
      if (!token) return Promise.resolve(null);
      return fetch(MSR_API + "/auth/me", {
        headers: { Authorization: "Bearer " + token } })
        .then(function (r) {
          if (r.ok) return token;
          try { sessionStorage.removeItem("msr4096_session"); } catch (e) {}
          return null;
        })
        .catch(function () { return null; });
    }
    function gateContinue(reuseVerifiedSession) {
      var fresh = function () { return gateContinueFresh(); };
      if (!reuseVerifiedSession) return fresh();
      return gateVerifiedSession().then(function (token) {
        if (token) return token; // already verified: no prompt, no extra toast
        return fresh();
      });
    }
    function gateContinueFresh() {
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
    // Device private key: non-exportable CryptoKey in IndexedDB
    // (deep audit 2026-12-23). Legacy exportable JWK in localStorage
    // is migrated once, then deleted; new keys are generated
    // extractable only to export the PUBLIC key, re-imported
    // non-extractable, and the private JWK is never stored.
    function idbDeviceKey(mode, value) {
      return new Promise(function (resolve) {
        if (!window.indexedDB) { resolve(null); return; }
        var open = indexedDB.open("crosspost96-device", 1);
        open.onupgradeneeded = function () { open.result.createObjectStore("keys"); };
        open.onerror = function () { resolve(null); };
        open.onsuccess = function () {
          var db = open.result;
          var tx = db.transaction("keys", mode === "get" ? "readonly" : "readwrite");
          var store = tx.objectStore("keys");
          var req = mode === "get" ? store.get("device") : store.put(value, "device");
          req.onsuccess = function () { resolve(mode === "get" ? (req.result || null) : true); };
          req.onerror = function () { resolve(null); };
        };
      });
    }
    function api96Init() {
      if (!window.crypto || !crypto.subtle) return Promise.resolve(null);
      var saved = null;
      try { saved = JSON.parse(localStorage.getItem("crosspost96-device96") || "null"); } catch (e) {}
      return idbDeviceKey("get").then(function (stored) {
        if (stored && stored.privateKey && stored.deviceId) {
          api96.deviceId = stored.deviceId;
          return { privateKey: stored.privateKey };
        }
        if (saved && saved.privateJwk && saved.deviceId) {
          // Migrate legacy JWK -> non-exportable key, delete JWK copy.
          api96.deviceId = saved.deviceId;
          return crypto.subtle.importKey("jwk", saved.privateJwk,
            { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"])
            .then(function (priv) {
              return idbDeviceKey("put", { deviceId: saved.deviceId, privateKey: priv })
                .then(function () {
                  try { localStorage.setItem("crosspost96-device96",
                    JSON.stringify({ deviceId: saved.deviceId })); } catch (e) {}
                  return { privateKey: priv };
                });
            });
        }
        return crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])
          .then(function (pair) {
            return Promise.all([crypto.subtle.exportKey("jwk", pair.publicKey),
              crypto.subtle.exportKey("jwk", pair.privateKey)]).then(function (jwks) {
              return msrPost("/api96/device/register", { public_key_jwk: { x: jwks[0].x, y: jwks[0].y }, label: "crosspost96-web" })
                .then(function (reg) {
                  api96.deviceId = reg.device_id;
                  return crypto.subtle.importKey("jwk", jwks[1],
                    { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"])
                    .then(function (priv) {
                      return idbDeviceKey("put", { deviceId: reg.device_id, privateKey: priv })
                        .then(function () {
                          try { localStorage.setItem("crosspost96-device96",
                            JSON.stringify({ deviceId: reg.device_id })); } catch (e) {}
                          return { privateKey: priv, challenge: reg.challenge };
                        });
                    });
                });
            });
          });
      }).then(function (k) {
        if (!k.challenge) {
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
        body: JSON.stringify({ youtube_handle: state.youtube || undefined,
          tiktok_handle: state.tiktok || undefined,
          instagram_handle: state.instagramHandle || undefined,
          handle: primaryHandle(state),
          destination: (selectedPlatforms(state)[0] || "tiktok"),
          direction: platformDirection(selectedPlatforms(state)[0] || "tiktok"),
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
        // No sign found is not proof it is not AI (signs are often
        // stripped). Default to Yes, AI label on, so an AI video
        // never publishes without its label; tap No if not AI.
        setDeclaredAi(true);
        if (note) note.textContent = "Auto-check: no AI sign found, so Yes, AI label on is selected to be safe. If this video is not AI, tap No.";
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
      var head = file.slice(0, 512 * 1024);
      var tail = file.size > 1024 * 1024 ? file.slice(file.size - 512 * 1024) : null;
      var read = function (blob) {
        return blob ? blob.arrayBuffer().then(function (buf) {
          return new TextDecoder("iso-8859-1").decode(buf); }).catch(function () { return ""; })
          : Promise.resolve("");
      };
      Promise.all([read(head), read(tail)]).then(function (parts) {
        if (aiManual) return;
        var v = selectedVideo || {};
        var textResult = detectAi([file.name, v.name || "",
          $("input-title").value, $("input-caption").value].join(" "));
        applyAiCheck(textResult || detectAi(parts.join(" "), true));
      }).catch(function () { autoCheckAiText(); });
    }
    function resetAiCheck() {
      aiManual = false; setDeclaredAi(null);
      var note = $("ai-check-note");
      if (note) note.textContent = "Auto-check runs when you select a video and selects Yes or No for you. You can change it.";
    }
    function currentDraft() { updateTextCounters();
      var text = trimmedDraftText(state.direction, $("input-title").value, $("input-caption").value);
      return { video: selectedVideo, targets: selectedPlatforms(state),
        title: text.title,
      caption: text.caption, confirmed: $("input-confirm").checked,
      isAi: declaredAi, tiktokSettings: currentTikTokSettings(),
      youtubePrivacy: ($("select-yt-privacy") || {}).value || "",
      creatorInfo: creatorInfo }; }
    function approvePost96() {
      if (gateApprovalInFlight) return;
      if (postInFlight) {
        var panel = $("msg-device-panel");
        if (panel) { panel.hidden = false; panel.className = "msg err";
          panel.textContent = "Publishing is already running, so the optional 96 approval cannot be added to this post now. Publishing continues; 96 stays background security."; }
        return;
      }
      var draft = currentDraft();
      var errors = publishErrors(state, Object.assign({}, draft, { gateApproved: true, confirmed: true }));
      if (errors.length) { setMsg($("msg-post"), errors[0], false); return; }
      gateApprovalInFlight = true;
      var approveBtn = $("btn-gate-approve-post");
      if (approveBtn) approveBtn.disabled = true;
      var settleApproval = function () {
        gateApprovalInFlight = false;
        if (approveBtn) approveBtn.disabled = false;
      };
      var showApprovalNotice = function (notice) {
        if (notice.target === "device") {
          // Inline only, no toast: a publishing flow in progress
          // must not get a confusing optional-approval toast, but
          // the honest result stays readable in the device panel.
          var el = $("msg-device-panel");
          if (el) { el.hidden = false;
            el.className = "msg " + (notice.ok ? "ok" : "err");
            el.textContent = notice.text; }
        } else setMsg($("msg-post"), notice.text, notice.ok);
      };
      // Fingerprint approval never opens the gallery and does not need
      // the file: it binds this exact video, title, caption and AI choice.
      var firstPlatform = (draft.targets || selectedPlatforms(state))[0] || "tiktok";
      var binding = { youtube_handle: state.youtube || undefined,
        tiktok_handle: state.tiktok || undefined,
        instagram_handle: state.instagramHandle || undefined,
        handle: primaryHandle(state), destination: firstPlatform,
        is_ai: draft.isAi === true,
        direction: platformDirection(firstPlatform),
        title: draft.title.trim(), caption: draft.caption.trim(),
        youtube_url: (draft.video && draft.video.youtubeUrl) || "",
        tiktok_url: (draft.video && draft.video.tiktokUrl) || "",
        source_url: draft.video && draft.video.name ? "file:" + draft.video.name : "",
        video_id: (draft.video && draft.video.videoId) || "",
        tiktok_settings: draft.tiktokSettings || null,
        duration_sec: (draft.video && draft.video.duration) || null };

      fetch(GATE_API + "/gate96/challenge", { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, proofHeaders()), body: JSON.stringify(binding) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "gate challenge failed"); return j; }); })
        .then(function (chal) { return gateContinue(true).then(function (token) {
          return fetch(GATE_API + "/gate96/approve", { method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ challenge_id: chal.challenge_id, msr_session_token: token }) })
            .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "gate approval failed"); return j; }); }); }); })
        .then(function (appr) {
          var key = gateBindingKey(state, draft);
          if (key !== gateBindingKey(state, currentDraft())) {
            gateApproval = null;
            showApprovalNotice(optionalApprovalNotice(false, postInFlight,
              "the post changed while approving"));
            return;
          }
          gateApproval = { key: key, token: appr.approval_token,
            platform: firstPlatform };
          showApprovalNotice(optionalApprovalNotice(true, postInFlight));
        })
        .catch(function (e) { gateApproval = null;
          showApprovalNotice(optionalApprovalNotice(false, postInFlight,
            String((e && e.message) || e))); })
        .then(settleApproval, settleApproval);
    }
    function deviceMsg(text, ok) { setMsg($("msg-device-panel"), text, ok); }
    function setDeviceButton(on) {
      var b = $("btn-do-add-device"); if (!b) return;
      b.textContent = on ? "96 Security Activated" : "Add device";
      b.classList.toggle("is-on", !!on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
      try {
        if (on) localStorage.setItem("crosspost96-96-activated", primaryHandle(state) || "");
        else localStorage.removeItem("crosspost96-96-activated");
      } catch (e) {}
      refresh();
    }
    function addDevice() {
      if (!connectedPlatforms(state).length) {
        deviceMsg("Connect at least one platform first, then add this device.", false);
        openPanel("youtube"); return Promise.resolve(null);
      }
      deviceMsg("Fingerprint operated. Approve fingerprint permission to add this device...", true);
      return gateContinue().then(function () {
        deviceMsg("Fingerprint verified. Adding this device...", true);
        return api96Init();
      }).then(function (r) {
        if (r && r.deviceId && r.session) {
          return fetch(GATE_API + "/device/add", { method: "POST",
            headers: Object.assign({ "Content-Type": "application/json" }, proofHeaders()),
            body: JSON.stringify({ device_id: r.deviceId,
              youtube_handle: state.youtube || undefined,
              tiktok_handle: state.tiktok || undefined,
              instagram_handle: state.instagramHandle || undefined,
              handle: primaryHandle(state) }) })
            .then(function (resp) { return resp.json().then(function (j) { return { status: resp.status, j: j }; }); })
            .then(function (res) {
              if (!res.j.ok) { deviceMsg("Device not added: " + (res.j.error || "handle check failed"), false); return null; }
              var removedCount = (res.j.removed_devices || []).length;
              setDeviceButton(true);
              deviceMsg("Device added and bound to @" + primaryHandle(state) + ". " +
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
      }).catch(function (e) {
        setDeviceButton(false);
        // gateContinue already showed the exact server/fingerprint error;
        // do not stack a second, misleading permission message on top.
        if (e && (e.name === "NotAllowedError" || e.name === "AbortError"))
          deviceMsg("Fingerprint permission needed first. Device not added yet. Tap Add device and approve fingerprint.", false);
        return null;
      });
    }
    $("btn-do-add-device").addEventListener("click", addDevice);
    $("btn-gate-approve-post").addEventListener("click", approvePost96);
    function manualAi(value) {
      aiManual = true; setDeclaredAi(value);
      var note = $("ai-check-note");
      if (note) note.textContent = value
        ? "You selected Yes, AI — the AI label will be on."
        : "You selected No, not AI — no AI label will be added.";
      invalidateDraft();
    }
    $("btn-ai-yes").addEventListener("click", function () { manualAi(true); });
    $("btn-ai-no").addEventListener("click", function () { manualAi(false); });
    $("input-confirm").addEventListener("change", function () {
      var row = $("confirm-row"); if (row) row.classList.remove("is-needed");
    });
    ["input-title", "input-caption"].forEach(function (id) {
      $(id).addEventListener("input", function () { updateTextCounters(); invalidateDraft(); saveDraft();
        if (!aiManual && selectedVideo) autoCheckAiText(); });
    });
    $("select-yt-privacy").addEventListener("change", function () { invalidateDraft(); saveDraft(); });
    ["select-privacy","check-allow-comment","check-allow-duet","check-allow-stitch",
     "check-commercial","check-brand-organic","check-brand-content"].forEach(function (id) {
      var el = $(id); if (el) el.addEventListener("change", function () {
        invalidateDraft(); saveDraft(); renderCreatorInfo();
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
    if (savedDraft.title) $("input-title").value = savedDraft.title;
    if (savedDraft.caption) $("input-caption").value = savedDraft.caption;
    if (savedDraft.ytPrivacy === "private" || savedDraft.ytPrivacy === "public")
      $("select-yt-privacy").value = savedDraft.ytPrivacy;
    refresh(); applyDirection(); loadCreatorInfo(); showGoogleResult(); renderHabit();
    try {
      var activatedFor = localStorage.getItem("crosspost96-96-activated") || "";
      if (activatedFor && primaryHandle(state) && activatedFor === primaryHandle(state)) setDeviceButton(true);
    } catch (e) {}
    if (window.location.search) {
      window.history.replaceState({}, "", window.location.pathname + window.location.hash);
    }
    var hasSavedDevice = false;
    try { hasSavedDevice = !!(JSON.parse(localStorage.getItem("crosspost96-device96") || "null") || {}).deviceId; } catch (e) {}
    if (connectedPlatforms(state).length) $("panel-device").hidden = false;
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
        var row = document.createElement("div");
        row.className = "status-row" + (p.status === "published" ? " is-published" : "");
        var badge = document.createElement("span");
        badge.className = "badge" + (p.status === "published" ? " is-published" : "");
        badge.textContent = r.status;
        var body = document.createElement("div");
        var title = document.createElement("strong");
        title.textContent = r.title + " (" + r.platform + ")";
        var detail = document.createElement("p");
        detail.textContent = (r.date ? r.date.slice(0, 10) + " · " : "") +
          (p.status === "published" ? "Live on " + (p.destination || "destination")
            : p.status === "processing" ? "Processing on the platform \u2014 checking automatically every 10 seconds, not published yet"
            : ["scheduled-approved","scheduled-drive","scheduled-due","publishing-scheduled"].includes(p.status)
              ? "Scheduled" + (p.scheduled_at ? " for " + String(p.scheduled_at).slice(0, 16).replace("T", " ") : "") +
                (p.drive_file_id ? " · stored in your Google Drive" : "")
              : p.status === "failed"
                ? "Not published" + (p.error ? " — " + p.error : " — check the platform before preparing again.")
              : "Approved only — not published yet");
        body.appendChild(title); body.appendChild(detail);
        row.appendChild(badge); row.appendChild(body);
        list.appendChild(row);
      });
    }
    // Processing poll (Sultan 2026-12-23 "why taking long"): TikTok
    // processing used to sit on screen forever because nothing
    // refreshed the queue after Publish. While any post is
    // processing, re-check every 10 seconds (the server polls
    // TikTok on each check) and update the live line + queue the
    // moment it turns Published/Failed. Stops when nothing is
    // processing, or after 5 minutes (cron keeps polling server-side).
    var processingPollTimer = null, processingPollCount = 0;
    var processingSeen = {};
    function watchProcessing(rows) {
      var still = [];
      (rows || []).forEach(function (p) {
        var key = (p.id || p.title || "") + "|" + postingRow(p).platform;
        if (p.status === "processing") { processingSeen[key] = p; still.push(p); }
        else if (processingSeen[key]) {
          delete processingSeen[key];
          if (p.status === "published")
            setLiveLine(postingRow(p).platform, "Published", "done");
          else if (p.status === "failed")
            setLiveLine(postingRow(p).platform,
              "Failed — " + (p.error || "check the platform"), "failed");
        }
      });
      if (still.length && !processingPollTimer && processingPollCount < 30) {
        processingPollTimer = setTimeout(function () {
          processingPollTimer = null; processingPollCount++;
          loadPostings();
        }, 10000);
      }
      if (!still.length) processingPollCount = 0;
    }
    function renderPostings(j) {
      var body = $("postings-body"); if (!body) return;
      var rows = (j && j.postings) || [];
      lastPostings = rows;
      renderQueue(rows);
      watchProcessing(rows);
      body.innerHTML = "";
      if (!rows.length) {
        var tr = document.createElement("tr"); var td = document.createElement("td");
        td.colSpan = 5;
        td.textContent = "No postings yet.";
        tr.appendChild(td); body.appendChild(tr);
      }
      rows.forEach(function (p) {
        var r = postingRow(p); var tr = document.createElement("tr");
        [r.title, r.platform, r.date ? r.date.slice(0, 10) : "", r.aiLabel, r.status].forEach(function (v, i) {
          var td = document.createElement("td");
          if (i === 4 && p.status === "published") td.className = "is-published";
          td.textContent = v; tr.appendChild(td);
        });
        body.appendChild(tr);
      });
      var dh = $("devices-history");
      if (dh) dh.textContent = deviceHistoryLabel((j && j.devices) || []);
    }
    function loadPostings() {
      if (!primaryHandle(state)) { renderPostings(null); return Promise.resolve(null); }
      return fetch(GATE_API + "/postings/list", { method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" }, proofHeaders()),
        body: JSON.stringify({ handle: primaryHandle(state) }) })
        .then(function (r) { return r.json(); })
        .then(function (j) { renderPostings(j); renderUsage(j); return j; })
        .catch(function () { return null; });
    }
    function renderUsage(j) {
      var u = (j && j.usage) || null, plan = (j && j.plan) || null;
      var set = function (id, t) { var el = $(id); if (el) el.textContent = t; };
      var bar = function (id, pct) { var el = $(id); if (el) el.style.width = Math.max(0, Math.min(100, pct)) + "%"; };
      set("usage-handle", primaryHandle(state)
        ? "@" + primaryHandle(state) + " · " + connectedPlatforms(state).length + " platform(s) connected"
        : "Not connected yet");
      var rows = (j && Array.isArray(j.postings)) ? j.postings : lastPostings;
      var stats = rows ? dashboardStats(rows) : null;
      var publishedTotal = stats ? stats.postsTotal : (u ? (u.posts_total || 0) : 0);
      if (stats) {
        set("kpi-today", String(stats.postsToday));
        set("kpi-total", "Published total " + stats.postsTotal);
        set("kpi-scheduled", String(stats.scheduled));
      } else if (u) {
        set("kpi-today", String(u.posts_today || 0));
        set("kpi-total", "Published total " + (u.posts_total || 0));
        set("kpi-scheduled", String(u.scheduled_total || 0));
      }
      var kpiToday = $("kpi-today");
      if (kpiToday) kpiToday.classList.toggle("is-published", publishedTotal > 0);
      var activeDevice = j && Array.isArray(j.devices) && api96.deviceId &&
        j.devices.some(function (d) { return d.device_id === api96.deviceId && d.status === "active"; });
      set("kpi-device", activeDevice ? "Active" : "Not added");
      var trial = plan ? (plan.trial_days_left !== null && plan.trial_days_left !== undefined
        ? plan.trial_days_left : plan.schedule_days_left) : null;
      set("plan-trial-days", trial === null || trial === undefined ? "Not started" : trial + " days");
      bar("plan-trial-bar", trial ? trial / PLAN.trialDays * 100 : 0);
      var split = stats ? stats.platforms : (u ? (u.platform_counts || {
        youtube: u.youtube_posts || u.tiktok_to_youtube || 0,
        tiktok: u.tiktok_posts || u.youtube_to_tiktok || 0,
        facebook: u.facebook_posts || 0, instagram: u.instagram_posts || 0 }) :
        { youtube: 0, tiktok: 0, facebook: 0, instagram: 0 });
      var max = Math.max(split.youtube || 0, split.tiktok || 0,
        split.facebook || 0, split.instagram || 0, 1);
      ["youtube", "tiktok", "facebook", "instagram"].forEach(function (name) {
        set("platform-" + name + "-count", String(split[name] || 0));
        bar("platform-" + name + "-bar", (split[name] || 0) / max * 100);
      });
      var loggedIn = !!(connectedPlatforms(state).length || api96.deviceId);
      ["btn-logout"].forEach(function (id) { var b = $(id); if (b) b.hidden = !loggedIn; });
    }
    function logout() {
      var savedDevice = null;
      try { savedDevice = JSON.parse(localStorage.getItem("crosspost96-device96") || "null"); } catch (e) {}
      var deviceId = api96.deviceId || (savedDevice && savedDevice.deviceId);
      var handle = primaryHandle(state);
      var finish = function () {
        try {
          localStorage.removeItem("crosspost96-demo");
          localStorage.removeItem("crosspost96-device96");
          localStorage.removeItem("crosspost96-habit");
          localStorage.removeItem("crosspost96-draft");
          localStorage.removeItem("crosspost96-96-activated");
          sessionStorage.removeItem("msr4096_session");
        } catch (e) {}
        state.youtube = ""; state.tiktok = ""; state.youtubeTitle = "";
        state.youtubeChannelId = ""; state.tiktokScopes = "";
        state.youtubeUploadGranted = false; state.tiktokReal = false;
        state.youtubeProof = ""; state.tiktokProof = ""; state.metaProof = "";
        state.metaConnected = false; state.facebookPage = ""; state.instagramHandle = "";
        state.direction = DIRECTION_YT_TT;
        api96.deviceId = null; api96.session = null; gateApproval = null; creatorInfo = null;
        habit = { days: [], queue: [], defaults: {} };
        ["input-title", "input-caption"]
          .forEach(function (id) { var el = $(id); if (el) el.value = ""; });
        $("input-confirm").checked = false; setDeclaredAi(null);
        $("recovery-box").hidden = true;
        $("recovery-text").textContent = "";
        resetAiCheck();
        $("status-list").innerHTML =
          '<div class="status-row" id="status-empty"><span class="badge">Queue</span>' +
          "<div><strong>No posts yet</strong><p>Your queued and published posts will appear here.</p></div></div>";
        var galleryCleared = clearVideo(); setDeviceButton(false); applyDirection(); renderHabit();
        renderUsage(null); renderPostings(null);
        // Sultan: logout clears cache and refreshes the page, so no
        // stale logged-in shell or old assets survive logout.
        var refresh = function () {
          window.location.replace(window.location.pathname + "?logged-out=" + Date.now());
        };
        // Deleting caches alone did not work: the still-active service
        // worker re-cached the old shell/assets on the refresh. Unregister
        // every service worker first, then delete all caches, then refresh
        // so the page loads completely fresh from the network.
        var clearAll = function () {
          var jobs = [];
          if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations)
            jobs.push(navigator.serviceWorker.getRegistrations().then(function (regs) {
              return Promise.all(regs.map(function (r) { return r.unregister(); }));
            }));
          if (window.caches && caches.keys)
            jobs.push(caches.keys().then(function (keys) {
              return Promise.all(keys.map(function (k) { return caches.delete(k); }));
            }));
          return Promise.all(jobs);
        };
        Promise.race([Promise.all([clearAll(), galleryCleared]),
          new Promise(function (resolve) { setTimeout(resolve, 2500); })
        ]).then(refresh).catch(refresh);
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
      if (primaryHandle(state)) {
        loadPostings();
      }
    });
  });
}
