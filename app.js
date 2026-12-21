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

function publishErrors(state, draft) {
  var errors = [];
  if (!state.youtube) errors.push("Connect YouTube first.");
  if (!state.tiktok) errors.push("Connect TikTok first.");
  if (state.youtube && state.tiktok && state.youtube !== state.tiktok) {
    errors.push("Handles do not match: YouTube @" + state.youtube +
      " vs TikTok @" + state.tiktok + ". Posting blocked.");
  }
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
    normalizeHandle: normalizeHandle,
    isValidHandle: isValidHandle,
    createState: createState,
    sameHandle: sameHandle,
    connect: connect,
    publishErrors: publishErrors,
    createPost: createPost
  };
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", function () {
    var state = createState();
    try {
      var saved = JSON.parse(localStorage.getItem("crosspost96-demo") || "{}");
      if (isValidHandle(saved.youtube || "")) state.youtube = saved.youtube;
      if (isValidHandle(saved.tiktok || "")) state.tiktok = saved.tiktok;
    } catch (e) { /* demo state is optional */ }

    function $(id) { return document.getElementById(id); }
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
        ? "@" + state.youtube + " connected (demo)" : "Not connected";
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
      detail.textContent = result.entry.caption +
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

    $("btn-connect-youtube").addEventListener("click", function () { openPanel("youtube"); });
    $("btn-connect-tiktok").addEventListener("click", function () { openPanel("tiktok"); });
    $("btn-do-connect-youtube").addEventListener("click", function () { doConnect("youtube"); });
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
