"use strict";
const test = require("node:test");
const assert = require("node:assert");
const app = require("./app.js");

const video = { name: "clip.mp4", size: 2048, type: "video/mp4", duration: 20,
  file: { name: "clip.mp4", size: 2048, type: "video/mp4" } };
const short = { source: "youtube", name: "My Short", youtubeUrl: "https://youtube.com/shorts/abc123XYZ", videoId: "abc123XYZ" };

function connected() {
  const s = app.createState();
  app.connect(s, "youtube", "@beastmodeasia");
  app.connect(s, "tiktok", "@beastmodeasia");
  return s;
}
const creator = { creator_username: "beastmodeasia", creator_nickname: "Beast Mode Asia",
  privacy_level_options: ["PUBLIC_TO_EVERYONE", "SELF_ONLY"],
  comment_disabled: false, duet_disabled: false, stitch_disabled: false,
  max_video_post_duration_sec: 600, sandbox: false };
const tiktokSettings = { privacy_level: "PUBLIC_TO_EVERYONE", allow_comment: false,
  allow_duet: false, allow_stitch: false, commercial_content: false,
  brand_organic: false, brand_content: false };
const draft = (over) => Object.assign(
  { video, title: "T", caption: "C", confirmed: true, gateApproved: true, isAi: true,
    creatorInfo: creator, tiktokSettings, youtubePrivacy: "public" }, over || {});

test("normalize + valid handle", () => {
  assert.equal(app.normalizeHandle(" @BeastModeAsia "), "beastmodeasia");
  assert.equal(app.isValidHandle("beastmodeasia"), true);
  assert.equal(app.isValidHandle("x"), false);
});
test("same-handle pass and mismatch", () => {
  assert.equal(app.sameHandle(connected()), true);
  const s = app.createState();
  app.connect(s, "youtube", "@aone");
  const r = app.connect(s, "tiktok", "@btwo");
  assert.equal(r.match, false);
});
test("video file detection", () => {
  assert.equal(app.isVideoFile(video), true);
  assert.equal(app.isVideoFile({ name: "photo.jpg", type: "image/jpeg" }), false);
  assert.equal(app.isVideoFile(null), false);
});
test("format bytes and duration", () => {
  assert.equal(app.formatBytes(2048), "2.0 KB");
  assert.equal(app.formatDuration(65), "1:05");
  assert.equal(app.formatDuration(null), "duration unknown");
});
test("parse YouTube Shorts urls", () => {
  assert.equal(app.parseYouTubeShortUrl("https://youtube.com/shorts/abc123XYZ"), "abc123XYZ");
  assert.equal(app.parseYouTubeShortUrl("https://www.youtube.com/watch?v=abc123XYZ"), "abc123XYZ");
  assert.equal(app.parseYouTubeShortUrl("https://example.com/nope"), null);
});
test("selected video: file or YouTube Short", () => {
  assert.equal(app.hasSelectedVideo(video), true);
  assert.equal(app.hasSelectedVideo(short), true);
  assert.equal(app.hasSelectedVideo(null), false);
  assert.equal(app.hasSelectedVideo({ source: "youtube", youtubeUrl: "bad" }), false);
});
test("publish blocked without selected video", () => {
  const r = app.createPost(connected(), draft({ video: null }), "publish");
  assert.equal(r.ok, false);
  assert.match(r.errors.join(" "), /Choose a video from your gallery first/);
});
test("publish blocked unconnected / mismatch / no confirmation / empty title", () => {
  assert.equal(app.createPost(app.createState(), draft(), "publish").ok, false);
  const s = app.createState();
  app.connect(s, "youtube", "@aone"); app.connect(s, "tiktok", "@btwo");
  assert.equal(app.createPost(s, draft(), "publish").ok, false);
  assert.equal(app.createPost(connected(), draft({ confirmed: false }), "publish").ok, false);
  assert.equal(app.createPost(connected(), draft({ title: "" }), "publish").ok, false);
  assert.equal(app.createPost(connected(), draft({ caption: "" }), "publish").ok, false);
});
test("publish declared AI: approved not published, AI label on", () => {
  const r = app.createPost(connected(), draft(), "publish");
  assert.equal(r.ok, true);
  assert.equal(r.entry.status, "Approved — not published");
  assert.equal(r.entry.aiLabel, true);
  assert.equal(r.entry.videoName, "clip.mp4");
});
test("posted Short alone cannot publish to both: gallery file required", () => {
  const r = app.createPost(connected(), draft({ video: short }), "publish");
  assert.equal(r.ok, false);
  assert.match(r.errors.join(" "), /gallery/);
});
test("both-only: publish targets are YouTube and TikTok together", () => {
  assert.deepEqual(app.publishTargets("both"),
    ["youtube-to-tiktok", "tiktok-to-youtube"]);
  assert.equal(app.createState().direction, "both");
  assert.equal(app.directionMeta("both").destination, "YouTube + TikTok");
});


test("96 security never blocks normal publish", () => {
  const r = app.createPost(connected(), draft({ gateApproved: false }), "publish");
  assert.equal(r.ok, true);
  assert.equal(r.entry.security96, "background");
  assert.equal(r.entry.gate96Approved, false);
});
test("gate binding key changes with caption", () => {
  const s = connected();
  assert.notEqual(app.gateBindingKey(s, draft()), app.gateBindingKey(s, draft({ caption: "Other" })));
});

test("direction meta both ways, no dead labels", () => {
  assert.equal(app.directionMeta("tiktok-to-youtube").destination, "YouTube");
  assert.equal(app.directionMeta("youtube-to-tiktok").destination, "TikTok");
  assert.equal(app.directionMeta("both").loadLabel, undefined);
  assert.equal(app.parseTikTokVideoUrl("https://www.tiktok.com/@beastmodeasia/video/123456789"), "123456789");
});
test("reverse post entry is honest, no fake live claim", () => {
  const s = connected(); s.direction = "tiktok-to-youtube";
  const r = app.createPost(s, draft({ targets: ["youtube"] }), "publish");
  assert.equal(r.ok, true);
  assert.equal(r.entry.direction, "tiktok-to-youtube");
  assert.match(r.entry.note, /real platform upload/);
  assert.notEqual(app.gateBindingKey(s, draft({ targets: ["youtube"] })),
    app.gateBindingKey(connected(), draft()));
});

test("plan lock and habit streak/queue reminder", () => {
  assert.equal(app.PLAN.trialDays, 15);
  assert.equal(app.PLAN.platforms, 4);
  assert.match(app.planSummary({ trial_days_left: 15 }),
    /All 4 platforms free: 15 days left/);
  assert.equal(app.streakCount(["2026-12-20", "2026-12-21", "2026-12-22"], "2026-12-22"), 3);
  assert.equal(app.streakCount(["2026-12-20"], "2026-12-22"), 0);
  assert.match(app.habitReminder({ days: ["2026-12-21"], queue: [] }, "2026-12-22"), /streak is waiting/);
  assert.match(app.habitReminder({ days: ["2026-12-22"], queue: [{ title: "x" }] }, "2026-12-22"), /Queue ready: 1/);
});
test("posting record row shows post/cross/title/date/approved by", () => {
  const r = app.postingRow({ post: "https://youtube.com/shorts/abc12345",
    cross: "youtube -> tiktok", title: "My Title", date: "2026-12-22T16:51:00.000Z",
    approved_by: { handle: "beastmodeasia", device_id: "dev96-1" }, status: "approved" });
  assert.equal(r.cross, "youtube -> tiktok");
  assert.equal(r.title, "My Title");
  assert.equal(r.approvedBy, "@beastmodeasia"); assert.doesNotMatch(r.approvedBy, /dev96/);
  assert.equal(r.date, "2026-12-22T16:51:00.000Z");
});
test("pricing lock shown in plan constants", () => {
  assert.equal(app.PLAN.allPlatformsUsd, 9);
  assert.equal(app.PLAN.extraHandleUsd, 5);
});

test("device history shows removed previous device, one active", () => {
  const label = app.deviceHistoryLabel([
    { device_id: "dev-old", status: "removed", added_at: Date.UTC(2026,11,20), removed_at: Date.UTC(2026,11,22) },
    { device_id: "dev-new", status: "active", added_at: Date.UTC(2026,11,22) }]);
  assert.doesNotMatch(label, /dev-old|dev-new/);
  assert.match(label, /Device active \(added 2026-12-22\)/);
  assert.match(label, /1 previous device removed/);
  assert.equal(app.deviceHistoryLabel([]), "Device: none added yet");
});
test("add device: fingerprint permission first, no success message on refresh", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const add = src.slice(src.indexOf("function addDevice()"), src.indexOf('$("btn-do-add-device").addEventListener'));
  assert.ok(add.indexOf("gateContinue()") >= 0);
  assert.ok(add.indexOf("gateContinue()") < add.indexOf('"/device/add"'),
    "fingerprint prompt must come before device add");
  assert.ok(add.indexOf("Fingerprint verified") < add.indexOf("Device added and bound"));
  assert.match(add, /Fingerprint permission needed first\. Device not added yet/);
  const init = src.slice(src.indexOf("function api96Init()"), src.indexOf("function api96Assign"));
  assert.doesNotMatch(init, /Device added and bound/,
    "background ignition/refresh must not show device-added success");
  assert.doesNotMatch(src, /deviceMsg\("Fingerprint operated\. Tap Add device/);
  // One button: Add device -> fingerprint -> "96 Security Activated" ON.
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  assert.doesNotMatch(html, /btn-gate-continue|Use fingerprint/);
  assert.match(src, /"96 Security Activated"/);
  assert.match(add, /setDeviceButton\(true\)/);
});
test("dashboard KPI, toast vanish, logout clears session", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  for (const id of ["kpi-today","kpi-scheduled","kpi-streak","kpi-device","plan-trial-bar","platform-youtube-bar","btn-logout","toast-region"])
    assert.ok(html.includes(`id="${id}"`), id);
  assert.doesNotMatch(html, /plan-box|msg-plan|Next scheduled post|Publishing to TikTok/);
  assert.match(src, /showToast/);
  assert.match(src, /toast-out/); assert.match(src, /One-time toast only/);
  assert.match(src, /function logout\(\)/);
  assert.match(src, /localStorage\.removeItem\("crosspost96-demo"\)/);
  assert.match(src, /localStorage\.removeItem\("crosspost96-device96"\)/);
  assert.match(src, /\/device\/revoke/);
});

test("AI declaration per post: AI label only if AI", () => {
  const ai = app.createPost(connected(), draft({ isAi: true }), "publish");
  assert.equal(ai.entry.aiLabel, true); assert.equal(ai.entry.isAi, true);
  const notAi = app.createPost(connected(), draft({ isAi: false }), "publish");
  assert.equal(notAi.ok, true);
  assert.equal(notAi.entry.aiLabel, false); assert.equal(notAi.entry.isAi, false);
  const undeclared = app.createPost(connected(), draft({ isAi: null }), "publish");
  assert.equal(undeclared.ok, false);
  assert.match(undeclared.errors.join(" "), /Declare if this video is AI/);
  assert.equal(app.postingRow({ ai_label: "off", is_ai: false }).aiLabel, "Off (not AI)");
  assert.equal(app.postingRow({ ai_label: "on", is_ai: true }).aiLabel, "On (AI)");
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  assert.ok(html.includes('id="btn-ai-yes"') && html.includes('id="btn-ai-no"'));
  assert.doesNotMatch(html, /AI label always on/);
});

test("header side by side no overlap, paired cards side by side on phone", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  // Brand cannot shrink under the nav (the screenshot overlap), nav sits right.
  assert.match(css, /\.brand\{flex:0 0 auto;margin-right:0\}/);
  assert.match(css, /\.site-nav\{flex:1 1 auto;min-width:0;justify-content:flex-end/);
  assert.match(css, /\.header-inner\{justify-content:space-between\}/);
  assert.match(html, /theme\.min\.css\?v=68/);
  assert.match(html, /<nav class="site-nav d-flex align-items-center"><a href="index\.html">Home<\/a><a href="privacy\.html">Privacy<\/a><a href="terms\.html">Terms<\/a>/);
  // Two-item rows/cards are side by side, not stacked.
  assert.match(css, /\.connect-grid:has\(>#panel-tiktok:not\(\[hidden\]\)\)\{grid-template-columns:1fr 1fr\}/);
  assert.match(css, /\.publish-row\{grid-template-columns:1fr 1fr/);
  assert.match(css, /\.cards\{grid-template-columns:1fr 1fr\}/);
  assert.match(css, /\.steps\{grid-template-columns:1fr 1fr\}/);
  assert.doesNotMatch(html, / style=/);
});

test("no reverse permissions button, composer and dashboard named separately", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.match(css, /\[hidden\]\{display:none!important\}/);
  // One connect covers both directions: no reverse-permissions step.
  assert.doesNotMatch(html, /btn-reverse-permissions/);
  assert.doesNotMatch(src, /btn-reverse-permissions|reversePermissionsMissing|phase=list|phase=upload/);
  // No duplicate/unnecessary buttons: one connect set, one logout.
  assert.doesNotMatch(html, /id="btn-connect-youtube"|id="btn-connect-tiktok"|id="btn-add-device"|id="btn-logout-dash"/);
  assert.doesNotMatch(html, /btn-dir-yt-tt|btn-dir-tt-yt/);
  // Publish card is the New post composer, not the dashboard; no sandbox badge.
  assert.doesNotMatch(html, /CrossPost96 Dashboard/);
  assert.doesNotMatch(html, /Sandbox connect live/);
  assert.match(html, /<section class="wrap container-fluid" id="publish" hidden>/);
  assert.match(html, /<div class="dash-bar"><strong>New post<\/strong>/);
  assert.match(html, /<h3>Composer<\/h3>/);
  // Dashboard is its own section after publish, holding usage + record.
  const publishAt = html.indexOf('id="publish"');
  const dashboardAt = html.indexOf('id="dashboard"');
  assert.ok(publishAt >= 0 && dashboardAt > publishAt);
  assert.ok(html.indexOf('id="usage-dashboard"') > dashboardAt);
  assert.match(html, /<p class="kicker">Dashboard<\/p>/);
});

test("audit: typed handle is not proof, one toast, full logout, recovery box", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.doesNotMatch(html, /id="input-youtube"|id="input-tiktok"/);
  assert.doesNotMatch(src, /function doConnect/);
  assert.match(src, /connect_proof/);
  assert.match(src, /proofHeaders/);
  assert.match(src, /localStorage\.removeItem\("crosspost96-habit"\)/);
  assert.match(html, /id="recovery-box" hidden/);
  assert.match(src, /NotAllowedError/);
  assert.match(html, /type="datetime-local"/);
  assert.doesNotMatch(html, /AI label always on/);
  for (const f of ["terms.html","privacy.html","support.html","manifest.webmanifest"]) {
    const t = fs.readFileSync(path.join(__dirname, f), "utf8");
    assert.doesNotMatch(t, /AI label always|always published with the AI/, f);
  }
});

test("bootstrap 5 grid and utilities with one theme override, no inline style", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const pages = ["index.html","privacy.html","terms.html","support.html","callback.html","offline.html"];
  for (const f of pages) {
    const h = fs.readFileSync(path.join(__dirname, f), "utf8");
    assert.match(h, /bootstrap-subset\.css\?v=3/); assert.doesNotMatch(h, /cdn\.jsdelivr/);
    assert.ok(h.indexOf("bootstrap-subset.css") < h.indexOf("theme.min.css"), f + ": theme overrides bootstrap");
    assert.doesNotMatch(h, / style=/);
    assert.doesNotMatch(h, /<style/);
  }
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  for (const cls of ["row g-3","col-6 col-md-4","col-12 col-md-4","col-6 col-md-3","col-6 col-lg-3","col-12 col-lg-7","container-fluid","d-flex","form-control","table-responsive","btn w-100"]) {
    assert.ok(html.includes(cls), "missing bootstrap class " + cls);
  }
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  assert.match(css, /Bootstrap 5 method/);
  assert.match(css, /--bs-primary:#f97316/);
});

test("browser-check: boxed sections, one-row header, gated controls, destination only", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.match(css, /section\.wrap\{background:var\(--card\);border:1px solid/);
  assert.match(css, /\.header-inner\{flex-wrap:nowrap!important/);
  assert.doesNotMatch(html, /hero-card/);
  assert.match(html, /id="btn-do-add-device" aria-pressed="false" disabled/);
  assert.match(html, /id="post-to-platform">Select a connected platform/);
  assert.doesNotMatch(html, /id="state-youtube"|id="state-tiktok"|direction-note|composer-note|ai-note/);
  assert.match(html, /Select platforms to publish to/);
  assert.match(src, /state\.direction = DIRECTION_BOTH;/);
  assert.match(css, /\.postings-table\{min-width:0;table-layout:fixed/);
});

test("pagespeed: local subset, minified assets, composer hidden until ready", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  assert.match(html, /app\.min\.js\?v=79/); assert.match(html, /theme\.min\.css\?v=68/);
  assert.match(html, /id="composer-controls" hidden/);
  const sub = fs.readFileSync(path.join(__dirname, "bootstrap-subset.css"), "utf8");
  assert.ok(sub.length < 6000, "subset small: " + sub.length);
  for (const cls of [".col-6",".row",".btn",".form-control",".table-responsive"]) assert.ok(sub.includes(cls), cls);
  const minCss = fs.readFileSync(path.join(__dirname, "theme.min.css"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  assert.ok(minCss.length < css.length);
  assert.match(css, /PageSpeed \+ recheck fixes/);
  assert.doesNotMatch(css, /#btn-publish\{background:#0a7a42/);
  assert.match(css, /\.badge\.is-published\{background:#0a7a42;color:#fff\}/);
  assert.match(css, /\.postings-table td\.is-published\{color:var\(--ok\)/);
  assert.match(css, /\.section-lead,\.page p\{text-align:left;hyphens:none\}/);
  const minJs = fs.readFileSync(path.join(__dirname, "app.min.js"), "utf8");
  assert.ok(minJs.length < fs.readFileSync(path.join(__dirname, "app.js"), "utf8").length);
  const headers = fs.readFileSync(path.join(__dirname, "_headers"), "utf8");
  assert.match(headers, /max-age=31536000, immutable/);
});

test("header footer logo big clear side by side name", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  assert.match(css, /\.brand img\{width:56px;height:56px/);
  assert.match(css, /\.site-footer \.footer-brand img\{width:44px;height:44px/);
  assert.match(css, /\.brand-sub\{display:block;font-size:\.52rem/);
  assert.match(css, /Phone header fix[\s\S]*\.brand img\{width:52px;height:52px/);
  assert.match(css, /\.site-nav\{order:3!important;flex:1 1 100%;min-width:0;overflow:visible;justify-content:space-between/);
  assert.match(css, /\.nav-logout\{order:2!important;margin-left:auto/);
  assert.match(css, /Header logo on black like the footer/);
  assert.match(css, /\.site-header\{background:#000;border-bottom:1px solid #1d2029/);
  assert.match(css, /\.brand img\{width:60px;height:60px;flex:0 0 60px;border-radius:0;background:#000;object-fit:cover\}/);
  assert.match(css, /@media\(max-width:640px\)\{\s*\.brand img\{width:52px;height:52px;flex:0 0 52px;border-radius:0\}/);
  for (const f of ["index.html","privacy.html","terms.html","support.html","callback.html"]) {
    const h = fs.readFileSync(path.join(__dirname, f), "utf8");
    assert.match(h, /width="56" height="56" alt="CrossPost96 shield 96 logo"><span class="brand-text"><span class="brand-name">CrossPost<span>96<\/span>/, f);
    assert.match(h, /<span class="brand-sub">Post Once. Share Everywhere.<\/span>/, f);
    assert.match(h, /width="48" height="48" alt="CrossPost96 shield 96 logo"><span class="footer-brand-text"><span class="footer-brand-name">CrossPost<span>96<\/span><\/span><span class="footer-tagline">Post Once. Share Everywhere.<\/span>/, f);
  }
});

test("publish confirm endpoint both directions + file required", () => {
  assert.equal(app.confirmEndpoint("youtube-to-tiktok"), "/post/confirm");
  assert.equal(app.confirmEndpoint("tiktok-to-youtube"), "/post/confirm-youtube");
  assert.equal(app.publishFileError(draft({ video: short })), "This posted video cannot be moved directly. Choose your original video from your gallery to publish it. Nothing was posted.");
  assert.equal(app.publishFileError(draft({ video: { ...video, file: { name: "clip.mp4" } } })), "");
});

test("title auto-trim 100 for YouTube, counter shown, approval not blocked", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const long = "A".repeat(150);
  assert.equal(app.textLimits(app.DIRECTION_TT_YT).title, 100);
  assert.equal(app.trimmedDraftText(app.DIRECTION_TT_YT, long, "C").title.length, 100);
  assert.equal(app.trimmedDraftText(app.DIRECTION_YT_TT, long, "C").title.length, 150);
  const s = connected(); s.direction = app.DIRECTION_TT_YT;
  const d = draft({ title: long });
  assert.deepEqual(app.publishErrors(s, d), []);
  const r = app.createPost(s, d, "publish");
  assert.equal(r.ok, true); assert.equal(r.entry.title.length, 100);
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  assert.match(html, /id="title-counter"[^>]*>0 \/ 100 characters</);
  assert.match(html, /id="caption-counter"[^>]*>0 \/ 2200 characters</);
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.match(src, /counter\.textContent = input\.value\.length \+ " \/ " \+ row\[2\] \+ " characters"/);
  assert.match(src, /function currentDraft\(\) \{ updateTextCounters\(\);/);
});

test("gallery once, both together, no server storage, Meta pending honest", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.match(html, /Choose video from gallery/);
  assert.match(html, /id="input-gallery-video" type="file" accept="video\/\*"/);
  assert.match(html, /id="btn-publish" disabled>Publish</);
  assert.match(html, /id="platform-facebook" disabled/);
  assert.match(html, /id="platform-instagram" disabled/);
  assert.match(html, /Coming soon/); assert.doesNotMatch(html, /Meta approval pending/);
  // Connect cards: platform + status + connect button only, no extra words.
  assert.match(html, /id="btn-do-connect-youtube">Connect YouTube<\/button>/);
  assert.match(html, /id="btn-do-connect-tiktok">Connect TikTok<\/button>/);
  assert.match(html, /id="btn-do-connect-facebook">Connect Facebook<\/button>/);
  assert.match(html, /id="btn-do-connect-instagram">Connect Instagram<\/button>/);
  assert.doesNotMatch(html, /Google sign-in confirms|Same handle as your other|One login: Page|Auto-connects with Facebook|Instagram auto-connects|After at least one account links|Connect the accounts you have/);
  assert.match(src, /"btn-do-connect-facebook", "btn-do-connect-instagram"/);
  assert.match(html, /id="select-yt-privacy"/);
  assert.match(html, /id="select-privacy"/);
  assert.doesNotMatch(html, /btn-dir-|Load my YouTube Shorts|Load my TikTok videos/);
  assert.match(src, /input-gallery-video/);
  assert.match(src, /Promise\.all\(targets\.map/);
  assert.match(src, /never stored on our server/);
  assert.doesNotMatch(src, /vault/i);
  const privacy = fs.readFileSync(path.join(__dirname, "privacy.html"), "utf8");
  assert.match(privacy, /never stores your video file on our server/);
});

test("dashboard: published only counts, queue sync, no device ids, stats 2x2", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const now = Date.parse("2026-12-22T20:00:00");
  const rows = [
    { status: "approved", direction: "youtube-to-tiktok", date: "2026-12-22T18:00:00.000Z" },
    { status: "approved", direction: "tiktok-to-youtube", date: "2026-12-22T18:05:00.000Z" },
    { status: "approved", direction: "youtube-to-tiktok", date: "2026-12-22T18:10:00.000Z" },
    { status: "scheduled-approved", direction: "youtube-to-tiktok", date: "2026-12-22T18:15:00.000Z" },
    { status: "published", direction: "tiktok-to-youtube", published_at: "2026-12-22T19:00:00.000Z", date: "2026-12-22T18:20:00.000Z" },
  ];
  const st = app.dashboardStats(rows, now);
  assert.equal(st.postsToday, 1); assert.equal(st.postsTotal, 1);
  assert.equal(st.scheduled, 1); assert.equal(st.queue.length, 4);
  assert.equal(st.tiktokToYoutube, 1); assert.equal(st.youtubeToTiktok, 0);
  assert.deepEqual(st.platforms, { youtube: 1, tiktok: 0, facebook: 0, instagram: 0 });
  assert.equal(app.postingRow({ status: "approved", approved_by: { handle: "beastmodeasia", device_id: "dev-secret-1" } }).approvedBy, "@beastmodeasia");
  assert.equal(app.postingRow({ status: "approved" }).status, "Approved — not published");
  assert.equal(app.postingRow({ status: "published" }).status, "Published");
  assert.equal(app.postingRow({ status: "failed", destination: "tiktok" }).status, "Failed");
  const label = app.deviceHistoryLabel([
    { device_id: "dev-secret-1", status: "active", added_at: Date.parse("2026-12-22") },
    { device_id: "dev-secret-2", status: "removed", removed_at: Date.parse("2026-12-22") }]);
  assert.doesNotMatch(label, /dev-secret/);
  assert.match(label, /Device active/);
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.match(src, /function renderQueue\(rows\)/);
  assert.match(src, /lastPostings = rows;\s*renderQueue\(rows\);/);
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  assert.match(css, /\.kpi-grid\.row>\.kpi-card\{flex:0 0 50%;width:50%\}/);
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  assert.match(html, /Published today/);
});

test("how-it-works and pricing cards: 2 columns inside box on phone", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  assert.match(css, /\.steps\.row>\.step,\.cards\.row>\.card\{flex:0 0 calc\(50% - 6px\)/);
  assert.match(css, /\.steps\.row,\.cards\.row\{[^}]*background:var\(--soft\);border:1px solid var\(--line\);border-radius:18px;padding:12px\}/);
  assert.match(css, /#pricing \.cards\.row>\.card\{flex-basis:calc\(25% - 9px\)/);
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  assert.match(html, /theme\.min\.css\?v=68/);
  assert.doesNotMatch(html, /card featured/, "pricing/about first cards normal like the rest, no white-on-white featured");
});

test("equal 2-column grids, no empty side, footer/dashboard compact", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  assert.match(css, /\.connect-grid\.row>\.connect-panel,\.kpi-grid\.row>\.kpi-card\{flex:0 0 calc\(50% - 6px\)/);
  assert.match(css, /\.connect-grid\.row>#panel-device\{flex-basis:100%/);
  assert.match(css, /\.cards\.three\.row>\.card:last-child\{flex-basis:100%/);
  assert.match(css, /\.footer-nav\{flex:1 1 auto;display:grid;grid-template-columns:1fr 1fr/);
  assert.match(css, /\.status-row\{flex-direction:row;gap:10px;padding:10px 12px/);
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  assert.doesNotMatch(html, /about-cards/);
  assert.match(html, /theme\.min\.css\?v=68/);
});

test("hero box: bold left little right side by side on phone", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  assert.match(html, /<div class="hero-box">\s*<div class="hero-bold">/);
  assert.ok(html.indexOf('class="hero-bold"') < html.indexOf('class="hero-little"'));
  assert.ok(html.indexOf("<h1>") < html.indexOf('class="hero-little"'));
  assert.ok(html.indexOf('class="hero-lead"') > html.indexOf('class="hero-little"')); assert.match(html, /One upload\. Every chosen stage\./); assert.doesNotMatch(html, /One video\. Select your platforms/);
  assert.match(css, /\.hero-box\{width:calc\(100% - 16px\);max-width:1120px;margin:10px auto 0;display:grid;grid-template-columns:1fr 1fr/);
  assert.match(css, /\.hero-bold\{border-right:1px solid/);
  assert.match(html, /theme\.min\.css\?v=68/);
});

test("justify only box/card words, not whole website", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  const tail = css.slice(css.indexOf("Justify only box/card words"));
  assert.match(tail, /\.hero-box p,\.card p,\.step p,\.connect-panel p,\.dash-panel p,\.dash-card p\{text-align:justify;text-align-last:left;text-justify:inter-word;hyphens:auto/);
  assert.match(tail, /p,\.section-lead,\.page p\{text-align:left;hyphens:none\}/);
  assert.doesNotMatch(css, /(^|\n)p,[^{]*\{text-align:justify/);
  assert.match(tail, /word-spacing:-\.01em\}/);
  assert.match(tail, /h1,h2,h3,h4[^{]*\{text-align:left\}/);
  for (const f of ["index.html","privacy.html","terms.html","support.html","callback.html","offline.html"]) {
    const h = fs.readFileSync(path.join(__dirname, f), "utf8");
    assert.match(h, /<html lang="en">/, f);
    assert.match(h, /theme\.min\.css\?v=68/, f);
  }
});

test("hero three tags in one row, equal chips full width", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  assert.match(css, /\.hero \.trust-row\{grid-column:1\/-1;display:flex;flex-wrap:nowrap/);
  assert.match(css, /\.hero \.trust-chip\{flex:1 1 0;min-width:0;text-align:center/);
  const row = html.match(/<div class="trust-row">([\s\S]*?)<\/div>/)[1];
  assert.equal((row.match(/trust-chip/g) || []).length, 3);
  assert.ok(html.indexOf('class="trust-row"') > html.indexOf('class="hero-little"'));
});

test("AI auto-check: signs select Yes, explicit not-AI selects No, no sign is honest null", () => {
  assert.equal(app.detectAi("My #aivideo short").isAi, true);
  assert.equal(app.detectAi("made with Runway gen-4").isAi, true);
  assert.equal(app.detectAi("c2pa content credentials trainedAlgorithmicMedia").isAi, true);
  assert.equal(app.detectAi("Real video, not AI, my office").isAi, false);
  assert.equal(app.detectAi("Salary gone in 3 days #shorts"), null);
  assert.equal(app.detectAi(""), null);
  const fs = require("node:fs"); const path = require("node:path");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  assert.match(html, /id="ai-check-note"/);
  assert.match(src, /autoCheckAiFile\(file\)/);
  assert.match(src, /if \(!aiManual\) autoCheckAiFile\(file\);/);
  assert.match(src, /aiManual = true; setDeclaredAi\(value\)/);
  assert.match(src, /no AI sign found, so Yes, AI label on is selected to be safe/);
});

test("final audit: compact footer all pages, dead code gone, guards fixed", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  // Compact footer: brand left, links right 2x2 on phone, one row wide.
  assert.match(css, /\.site-footer \.footer-inner\{display:grid;grid-template-columns:auto minmax\(0,1fr\);align-items:center;gap:8px 14px;max-width:1120px;margin:0 auto;padding:14px 16px\}/);
  assert.match(css, /\.site-footer \.footer-nav\{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:2px;background:#11131a;border:1px solid #232733;border-radius:999px/);
  assert.match(css, /@media\(max-width:640px\)\{[\s\S]*?\.site-footer \.footer-brand img\{width:38px;height:38px/);
  assert.match(css, /Footer links flow like the header nav/);
  assert.match(css, /\.site-footer \.footer-note\{grid-column:1\/-1;text-align:center;font-size:\.8rem/);
  for (const f of ["index.html","privacy.html","terms.html","support.html","callback.html","offline.html"]) {
    const h = fs.readFileSync(path.join(__dirname, f), "utf8");
    assert.match(h, /<div class="footer-inner container-fluid">/, f);
    assert.match(h, /<nav class="footer-nav" aria-label="Footer">/, f);
    assert.doesNotMatch(h, /footer-nav col|footer-inner container-fluid row/, f);
    assert.match(h, /theme\.min\.css\?v=68/, f);
    assert.match(h, /bootstrap-subset\.css\?v=3/, f);
    assert.doesNotMatch(h, / style=/, f);
  }
  // Dead classes removed from the one theme.
  assert.doesNotMatch(css, /\.hero-inner|\.hero-card|\.notice|\.plan-box|\.button-note|\.logout-button/);
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  assert.doesNotMatch(html, /msg-install/);
  assert.match(html, /id="btn-install-app"[^>]*>Install app<\/button>/); assert.doesNotMatch(html, /Install CrossPost96|Install app \(optional\)|msg-install/);
  assert.match(html, /id="input-gallery-video" type="file"/);
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.doesNotMatch(src, /__cp96ReleasePost|setTimeout\(release, 15000\)/);
  assert.match(src, /guardTimer = setTimeout\(releasePost, 300000\)/);
  assert.equal((src.match(/TikTok connect failed/g) || []).length, 1);
  assert.equal(app.postingRow({ status: "approved" }).approvedBy, "Not recorded");
  const cb = fs.readFileSync(path.join(__dirname, "callback.html"), "utf8");
  assert.match(cb, /name="robots" content="noindex, nofollow"/);
  assert.match(cb, /Return to CrossPost96/);
  const headers = fs.readFileSync(path.join(__dirname, "_headers"), "utf8");
  assert.match(headers, /\/sw\.js\n {2}Cache-Control: no-cache/);
  assert.doesNotMatch(headers, /\/\*\.js\n/);
});

test("HTTP 202 processing: shown processing, never published, dashboard does not count it", () => {
  assert.equal(app.publishResultState(202, { ok: true, status: "processing" }), "processing");
  assert.equal(app.publishResultState(202, { ok: true }), "processing");
  assert.equal(app.publishResultState(200, { ok: true, status: "processing" }), "processing");
  assert.equal(app.publishResultState(200, { ok: true, status: "published" }), "published");
  assert.equal(app.publishResultState(500, { ok: false }), "failed");
  assert.equal(app.publishResultState(202, { ok: false }), "failed");
  assert.equal(app.publishResultState(200, null), "failed");
  const now = Date.parse("2026-12-22T20:00:00");
  const rows = [
    { status: "processing", direction: "youtube-to-tiktok", date: "2026-12-22T19:30:00.000Z" },
    { status: "published", direction: "tiktok-to-youtube", published_at: "2026-12-22T19:00:00.000Z", date: "2026-12-22T18:20:00.000Z" },
  ];
  const st = app.dashboardStats(rows, now);
  assert.equal(st.postsToday, 1);
  assert.equal(st.postsTotal, 1);
  assert.equal(st.youtubeToTiktok, 0);
  assert.equal(st.tiktokToYoutube, 1);
  assert.equal(st.queue.length, 1);
  assert.equal(st.queue[0].status, "processing");
  assert.equal(app.postingRow({ status: "processing" }).status, "Processing — not published yet");
  const fs = require("node:fs"); const path = require("node:path");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.match(src, /state: publishResultState\(r\.status, j\)/);
  assert.match(src, /finishBothRecorded\(draft, results\)/);
  assert.match(src, /res\.state === "processing" \? "Processing"/);
  assert.match(src, /not published live yet/);
});

test("privacy/terms/home honesty: retention, deletion, Drive scheduling, extra handle", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const read = (f) => fs.readFileSync(path.join(__dirname, f), "utf8");
  const privacy = read("privacy.html");
  assert.match(privacy, /Effective date: 2026-12-23\./);
  assert.match(privacy, /Cloudflare KV/);
  assert.match(privacy, /Access tokens are kept for up to 30 days/);
  assert.match(privacy, /Plan and device records[\s\S]*kept for up to 400 days/);
  assert.match(privacy, /does not delete the access tokens stored on the server in Cloudflare KV/);
  assert.match(privacy, /mailto:ceo@msr4096\.com/);
  assert.match(privacy, /uses YouTube API Services/);
  assert.match(privacy, /google\.com\/policies\/privacy/);
  assert.match(privacy, /Limited Use requirements/);
  assert.match(privacy, /never used to train AI models/);
  for (const sc of ["youtube.readonly","youtube.upload","drive.file","user.info.basic","user.info.profile","video.publish","pages_show_list","pages_manage_posts","instagram_basic","instagram_content_publish"])
    assert.match(privacy, new RegExp(sc.replace(".","\\.")), sc);
  assert.doesNotMatch(privacy, /pages_read_engagement/); assert.match(privacy, /We do not request video\.upload or video\.list/);
  assert.match(privacy, /within 7 calendar days/);
  assert.match(privacy, /data-deletion\.html/);
  const del = read("data-deletion.html");
  assert.match(del, /Data Deletion/); assert.match(del, /within 7 calendar days/);
  const terms = read("terms.html");
  assert.match(terms, /not affiliated with, sponsored or endorsed by Google, YouTube, TikTok or Meta/);
  assert.match(terms, /fake engagement/); assert.match(terms, /minimum age/);
  assert.match(terms, /stores your video in your own Google Drive/);
  assert.match(terms, /publishes it automatically at the scheduled minute/);
  assert.match(privacy, /drive\.file permission/);
  assert.match(terms, /When checkout opens, extra handles are billed \+\$5\/month each/);
  assert.match(terms, /payment method is not attached yet, so checkout is disabled and no charge is made today/);
  for (const platform of ["YouTube", "TikTok", "Facebook", "Instagram"]) {
    assert.match(terms, new RegExp(platform));
    assert.match(privacy, new RegExp(platform));
  }
  assert.match(terms, /same title and the same caption on every selected platform/);
  assert.match(terms, /Facebook and Instagram publishing opens only after Meta App Review/);
  assert.match(privacy, /One Facebook login connects your Page and its linked Instagram/);
  assert.match(privacy, /Apps and Websites/);
  const html = read("index.html");
  assert.match(html, /id="btn-schedule"/); assert.match(html, /id="input-schedule-time"/);
  assert.match(html, /Select platforms to publish to/);
  assert.match(html, /Extra handle/);
  assert.match(html, /<h3>Extra handle<\/h3><p>Per month, each\./);
  assert.match(html, /No charge today/); assert.match(html, /btn-checkout-extra/);
  assert.match(html, /app\.min\.js\?v=79/);
  const sw = read("sw.js");
  assert.match(sw, /crosspost96-pwa-v93/);
  assert.doesNotMatch(sw, /data-deletion\.html|logo-full|icon-512/); // light precache
  const appSrc = read("app.js");
  assert.doesNotMatch(appSrc, /allShorts|renderShortsPage|batchPage|gateActiveCheck/); // logout/cache regression
  assert.doesNotMatch(appSrc, /\/plan\/check|\/plan\/status/); // no duplicate preflight calls
  assert.match(sw, /app\.min\.js\?v=79/);
  assert.doesNotMatch(html + sw, /app\.min\.js\?v=44/);
  const src = read("app.js");
  assert.match(src, /"Publishing\.\.\. Keep this page open\."/);
});

test("tiktok creator settings: privacy manual, toggles, branded disclosure", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  for (const id of ["tiktok-settings","creator-avatar","creator-name","select-privacy",
    "check-allow-comment","check-allow-duet","check-allow-stitch","check-commercial",
    "check-brand-organic","check-brand-content"])
    assert.match(html, new RegExp('id="' + id + '"'), id);
  assert.match(html, /<option value="">Select privacy<\/option>/);
  assert.doesNotMatch(html, /id="check-(allow|commercial|brand)[^>]*checked/);
  assert.match(html, /Music Usage Confirmation/);
  assert.match(app.tiktokSettingsErrors({}, creator, 20).join(" "), /Select who can watch/);
  assert.match(app.tiktokSettingsErrors({ ...tiktokSettings, commercial_content: true }, creator, 20).join(" "),
    /Your brand and\/or Branded content/);
  assert.match(app.tiktokSettingsErrors({ ...tiktokSettings, privacy_level: "SELF_ONLY",
    commercial_content: true, brand_content: true }, creator, 20).join(" "), /cannot be private/);
  assert.deepEqual(app.tiktokSettingsErrors({ ...tiktokSettings, commercial_content: true,
    brand_organic: true }, creator, 20), []);
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.match(src, /\/tiktok\/creator-info/);
  assert.match(src, /tiktok_settings: draft\.tiktokSettings/);
});

test("dead preview/pager css removed, message wrap kept", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  assert.doesNotMatch(css, /\.video-embed|\.video-placeholder|\.shorts-pager/);
  assert.match(css, /\.queue-note,\.video-meta\{overflow-wrap:anywhere/);
});

test("gallery preview shows chosen video, no platform list", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.match(html, /id="video-preview" controls playsinline preload="metadata" hidden/);
  assert.doesNotMatch(html, /video-placeholder|input-short-url|btn-load-shorts/);
  assert.match(src, /input-gallery-video/);
  assert.match(src, /handleDirectFile\(file\)/);
});

test("logout button in header on every page when connected", () => {
  const fs = require("node:fs"); const path = require("node:path");
  for (const f of ["index.html","privacy.html","terms.html","support.html","callback.html","offline.html"]) {
    const h = fs.readFileSync(path.join(__dirname, f), "utf8");
    assert.match(h, /class="nav-logout" type="button" id="btn-logout" hidden>Log out<\/button>/, f);
  }
  for (const f of ["privacy.html","terms.html","support.html","callback.html","offline.html"]) {
    assert.match(fs.readFileSync(path.join(__dirname, f), "utf8"), /logout\.min\.js\?v=3/, f);
  }
  const src = fs.readFileSync(path.join(__dirname, "logout.js"), "utf8");
  assert.match(src, /btn\.hidden = !connected/);
  assert.match(src, /crosspost96-demo/);
});

test("one toast only, gallery choice confirms once", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.match(src, /old\.textContent === text\) old\.remove\(\)/);
  assert.match(src, /Video ready: /);
});

test("composer 2 columns side by side inside the same box, AI kept after publish", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.match(css, /#composer-controls\{display:grid;grid-template-columns:1fr 1fr/); assert.match(css, /#composer-controls\{grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)\}/);
  assert.match(css, /#composer-controls>\.composer-wide/);
  assert.equal((html.match(/composer-wide/g) || []).length, 2);
  assert.match(html, /class="dashboard">/);
  assert.doesNotMatch(src, /gateApproval = null; resetAiCheck\(\);\n      if \(!habit\.days/);
  assert.match(src, /Keep the AI declaration for this same video/);
});

test("publish fix: sequential upload, AI label default on, buttons side by side", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  // Parallel same-file uploads failed to fetch on both platforms.
  assert.doesNotMatch(src, /Promise\.all\(targets\.map\(function \(d, idx\) \{\s*return confirmOne/);
  assert.match(src, /One upload at a time from the same gallery file/);
  // No AI sign must default to label ON, never off.
  assert.match(src, /no AI sign found, so Yes, AI label on is selected to be safe/);
  assert.doesNotMatch(src, /No, no label selected\. If this video is AI/);
  // Publish + Schedule 2 columns side by side, never stacked.
  assert.match(css, /#composer-controls>\.publish-row\{display:flex;flex-wrap:nowrap/);
  assert.match(css, /#composer-controls>\.publish-row>\.button\{flex:1 1 0;min-width:0/);
});

test("composer workflow order: video title platform AI privacy schedule fingerprint publish", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const ids = ["gallery-panel","input-title","input-caption","platform-youtube","btn-ai-yes",
    "tiktok-settings","youtube-settings","input-schedule-time","btn-gate-approve-post",
    "input-confirm","btn-publish","btn-schedule"];
  const pos = ids.map((id) => html.indexOf('id="' + id + '"'));
  assert.ok(pos.every((p) => p >= 0), ids.join(","));
  assert.deepEqual(pos, [...pos].sort((a, b) => a - b), "workflow order");
});

test("composer easy workflow: numbered steps, equal 2-column cards, box same", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  for (const t of ["1 Video","2 Write","3 Platforms","4 Publish","1 · Video","2 · Title","3 · Select platforms to publish to","4 · Schedule (optional)"])
    assert.ok(html.includes(t), t);
  assert.match(css, /#composer-controls\{align-items:stretch/);
  assert.match(css, /#composer-controls>\.field\{background:var\(--soft\);border:1px solid var\(--line\);border-radius:16px/);
  assert.match(css, /#composer-controls \.platform-row\{display:grid;grid-template-columns:1fr 1fr/);
  assert.match(css, /#composer-controls \.direction-switch\{grid-template-columns:1fr/);
});

test("preview fixed screen under Add video, title caption same column", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  const gallery = html.indexOf('id="gallery-panel"');
  const choose = html.indexOf('for="input-gallery-video"');
  const screen = html.indexOf('class="preview-screen"');
  const title = html.indexOf('id="input-title"');
  const caption = html.indexOf('id="input-caption"');
  assert.ok(gallery < choose && choose < screen && screen < title && title < caption);
  assert.doesNotMatch(html, /class="field" id="direct-panel"/);
  assert.match(css, /#gallery-panel\{grid-row:span 2\}/);
  assert.match(css, /\.preview-screen\{position:relative;width:100%;aspect-ratio:9\/16;background:#000/); assert.doesNotMatch(html, /Not stored on CrossPost96/);
  assert.match(css, /\.preview-screen \.video-preview\{position:absolute;inset:0;width:100%;height:100%/);
});

test("payment upgrade buttons side by side equal halves", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  assert.match(html, /class="upgrade-row">[\s\S]*id="btn-checkout"[\s\S]*id="btn-checkout-extra"/);
  assert.match(css, /\.upgrade-row\{display:flex;flex-wrap:nowrap;gap:10px/);
  assert.match(css, /\.upgrade-row>\.button\{flex:1 1 0;min-width:0/);
});

test("publish button always answers: tap-through toasts, instant check, timeouts, creator retry", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  // Big toasts covered Publish and ate the tap on Sultan's phone.
  assert.match(css, /\.toast\{pointer-events:none/);
  assert.doesNotMatch(css, /\.toast\{pointer-events:auto/);
  assert.match(src, /region\.children\.length > 2/);
  // Tap answers instantly with the first missing step, before any
  // server roundtrip, and shows busy state on the button itself.
  assert.match(src, /Instant local check first/);
  assert.match(src, /localErrors\[0\]/);
  assert.match(src, /"Publishing\.\.\."/);
  assert.match(src, /Already working on it/);
  // Hung plan/prepare/settings requests time out instead of
  // leaving the button disabled and silent.
  assert.match(src, /function fetchWithTimeout/);
  assert.doesNotMatch(src, /\/plan\/check/); // prepare checks plan, no duplicate preflight
  assert.match(src, /\/post\/prepare"[\s\S]*?\}, 25000\)/);
  // One failed TikTok settings load retries; Publish tap retries too.
  assert.match(src, /function retryCreatorInfo/);
  assert.match(src, /if \(!creatorInfo\) loadCreatorInfo\(\);/);
  // Draft text/privacy survive refresh.
  assert.match(src, /crosspost96-draft/);
  assert.match(src, /savedDraft\.privacy/);
});

test("regression 2026-12-23 demo: optional 96 approval never toasts over publishing", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  // Notice routing: mid-publish results go inline to the device
  // panel, never as a toast over the publishing flow, and never
  // claim an approval that did not happen.
  const midFail = app.optionalApprovalNotice(false, true,
    "96 approval blocked: MSR session verification failed (MSR HTTP 401)");
  assert.equal(midFail.target, "device");
  assert.match(midFail.text, /was not added/);
  assert.match(midFail.text, /Publishing continues without it/);
  assert.match(midFail.text, /background security, not a gate/);
  const midOk = app.optionalApprovalNotice(true, true);
  assert.equal(midOk.target, "device");
  assert.match(midOk.text, /not added to this post/);
  const ok = app.optionalApprovalNotice(true, false);
  assert.deepEqual(ok, { target: "post", ok: true,
    text: "96 approval added for this exact post." });
  const fail = app.optionalApprovalNotice(false, false, "gate approval failed");
  assert.equal(fail.target, "post");
  assert.match(fail.text, /Optional 96 approval not added \(gate approval failed\)/);
  assert.match(fail.text, /You can still publish/);
  // Publish cannot start while optional approval is running, and
  // approval cannot start while publishing is running.
  assert.match(src, /if \(gateApprovalInFlight\) \{/);
  assert.match(src, /Finishing the optional 96 approval first/);
  assert.match(src, /if \(gateApprovalInFlight\) return;/);
  assert.match(src, /Publishing is already running, so the optional 96 approval cannot be added/);
  // A session already verified by Add device is reused after MSR
  // confirms it on /auth/me: no second fingerprint prompt.
  assert.match(src, /function gateVerifiedSession\(\)/);
  assert.match(src, /MSR_API \+ "\/auth\/me"/);
  assert.match(src, /gateContinue\(true\)/);
  // Add device still runs the fresh fingerprint flow.
  assert.match(src, /return gateContinue\(\)\.then\(function \(\) \{\s*deviceMsg\("Fingerprint verified\. Adding this device\.\.\."/);
  // The old confusing mid-publish toast wording is gone.
  assert.doesNotMatch(src, /Optional 96 approval not added: " \+/);
});

test("pricing: 4 platforms 15 days free everywhere", () => {
  const fs = require("fs"), path = require("path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const terms = fs.readFileSync(path.join(__dirname, "terms.html"), "utf8");
  assert.match(html, /15 days free, then \$9\/month/);
  assert.match(html, /plan-trial-days/);
  assert.doesNotMatch(html, /One direction|Both directions|Free 1 month/);
  assert.match(terms, /free trial is 15 days for all four platforms/);
});

test("dashboard platform split: all 4 platform counts", () => {
  const fs = require("fs"), path = require("path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  assert.match(html, /Platform split/);
  for (const name of ["youtube", "tiktok", "facebook", "instagram"]) {
    assert.match(html, new RegExp('id="platform-' + name + '-count"'));
    assert.match(html, new RegExp('id="platform-' + name + '-bar"'));
  }
  assert.doesNotMatch(html, /dir-yt-tt|dir-tt-yt|Published split/);
  const st = app.dashboardStats([
    { status: "published", direction: "youtube-to-tiktok" },
    { status: "published", direction: "tiktok-to-youtube" },
    { status: "published", platform: "facebook" },
    { status: "published", destination: "Instagram" },
    { status: "approved", platform: "facebook" },
  ]);
  assert.deepEqual(st.platforms, { youtube: 1, tiktok: 1, facebook: 1, instagram: 1 });
});

test("composer, dashboard and pricing hidden until device added", () => {
  const fs = require("fs"), path = require("path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.match(html, /id="publish" hidden/);
  assert.match(html, /id="pricing" hidden/);
  assert.match(html, /id="dashboard" hidden/);
  assert.match(src, /var deviceReady = !!\(anyLinked && deviceOn\);/);
  assert.match(src, /pub\.hidden = !deviceReady/);
  assert.match(src, /pr\.hidden = !deviceReady/);
  assert.match(src, /dash\.hidden = !deviceReady/);
});

test("composer 4-platform completeness: FB/IG settings, labels, video spec", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  for (const id of ["facebook-settings","instagram-settings","facebook-account",
    "instagram-account","video-spec-note","composer-targets-label","schedule-note"])
    assert.match(html, new RegExp('id="' + id + '"'), id);
  assert.match(html, /Page Reel/);
  assert.equal(app.publishButtonLabel(true), "Publish to all 4");
  assert.equal(app.publishButtonLabel(false), "Publish to both");
  assert.equal(app.scheduleButtonLabel(true), "Schedule all 4");
  assert.match(app.targetNames(true), /Facebook and Instagram/);
  assert.match(app.videoSpecNote(20, 1920, 1080), /9:16 vertical/);
  assert.match(app.videoSpecNote(200, 1080, 1920), /Over 3 minutes/);
  assert.equal(app.videoSpecNote(20, 1080, 1920), "");
  const ids = ["tiktok-settings","youtube-settings","facebook-settings","instagram-settings","input-schedule-time"];
  const pos = ids.map((id) => html.indexOf('id="' + id + '"'));
  assert.deepEqual(pos, [...pos].sort((a, b) => a - b), "platform settings order");
});

test("subset: missing platform never blocks rest; deselect works", () => {
  const only = app.createState(); app.connect(only, "tiktok", "@solohandle");
  assert.deepEqual(app.connectedPlatforms(only), ["tiktok"]);
  assert.deepEqual(app.selectedPlatforms(only), ["tiktok"]);
  assert.equal(app.publishButtonLabel(false, only), "Publish to TikTok");
  assert.deepEqual(app.publishErrors(only, draft({ targets: ["tiktok"] })), []);
  const three = connected();
  three.metaConnected = true; three.instagramHandle = "beastmodeasia";
  three.selected.youtube = false;
  assert.deepEqual(app.selectedPlatforms(three), ["tiktok", "facebook", "instagram"]);
  assert.equal(app.scheduleButtonLabel(true, three),
    "Schedule TikTok, Facebook and Instagram");
  three.selected = { youtube: false, tiktok: false, facebook: false, instagram: false };
  assert.match(app.publishErrors(three, draft({ targets: [] })).join(" "),
    /Select at least one/);
  const fs = require("node:fs"); const path = require("node:path");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.match(src, /chip\.addEventListener\("change"/);
  assert.match(src, /panel\.hidden = selectedPlatforms\(state\)\.indexOf\(name\) < 0/);
});

test("tiktok settings checks side by side, compact, no faltu notes", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  assert.equal((html.match(/class="tt-check-row"/g) || []).length, 2);
  for (const id of ["check-allow-comment","check-allow-duet","check-allow-stitch","check-commercial","check-brand-organic","check-brand-content"])
    assert.match(html, new RegExp('id="' + id + '"'), id);
  assert.match(css, /\.tt-check-row\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\);gap:6px/);
  assert.doesNotMatch(html, /Promoting a brand or product|Your own brand\.|Same text on every selected platform/);
  assert.match(html, /Music Usage Confirmation/);
});

test("dashboard flow statistics pricing listing exact", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  const pos = (x) => html.indexOf(x);
  assert.ok(pos('id="dashboard"') < pos('id="pricing"'), "pricing inside dashboard");
  assert.ok(pos('id="pricing"') < pos('class="dash-card dash-record"'), "pricing above posting record");
  assert.ok(pos('>Statistics</h3>') < pos('id="pricing"'), "statistics first");
  assert.ok(pos('id="pricing"') < pos('>Listing</h3>'), "pricing before listing");
  assert.ok(pos('>Listing</h3>') < pos('class="dash-card dash-record"'), "listing is posting record");
  assert.doesNotMatch(html, /Checkout code is ready|Posting record and plan/);
  assert.equal((html.match(/Free trial left/g) || []).length, 1);
  assert.ok(pos('id="pricing"') < pos('id="how-it-works"'), "pricing not a separate section below dashboard");
  assert.doesNotMatch(html, /<section[^>]*id="pricing"/, "pricing is not its own section");
  assert.match(html, /class="dash-pricing" id="pricing" hidden/);
  assert.match(css, /\.dash-pricing\{margin:0 0 12px\}/);
});

test("dashboard responsive 2 column phone tablet, 4 desktop", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  const min = fs.readFileSync(path.join(__dirname, "theme.min.css"), "utf8");
  // Phone/tablet: statistics + pricing exactly 2 columns, shrinkable.
  assert.match(css, /#dashboard \.kpi-grid\.row>\.kpi-card,#dashboard \.dash-pricing \.cards\.row>\.card\{flex:1 1 calc\(50% - 5px\)/);
  assert.match(css, /#dashboard \.split-grid\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
  // Desktop only (992px+) opens to 4; no 768px squeeze.
  const desk = css.lastIndexOf("@media(min-width:992px)");
  assert.ok(desk > 0 && css.indexOf("flex-basis:calc(25% - 7.5px)", desk) > desk, "4 columns only at desktop");
  assert.match(min, /#dashboard \.dash-pricing \.cards\.row>\.card,#dashboard \.kpi-grid\.row>\.kpi-card\{flex:1 1 calc\(50% - 5px\)/);
  assert.match(min, /@media\(min-width:992px\)/);
});

test("regression 2026-12-23: stale optional 96 approval auto-clears, fingerprint publish proceeds", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  // Approval binds gallery file exactly like publish: source_url.
  assert.match(src, /source_url: draft\.video && draft\.video\.name \? "file:" \+ draft\.video\.name/);
  assert.doesNotMatch(src, /binding\.youtube_url = "file:"/);
  // Local stale approval cleared before publish.
  assert.match(src, /if \(gateApproval && !draft\.gateApproved\) gateApproval = null/);
  // Server mismatch from an older cached page retries prepare once
  // without the optional approval instead of blocking publish.
  assert.match(src, /optional 96 approval does not match/);
  assert.match(src, /gateApproval = null; draft\.gateApproved = false;/);
  assert.match(src, /return prepareOne\(direction, draft, mode, true\)/);
});

test("logout clears cache and refreshes page", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const logout = fs.readFileSync(path.join(__dirname, "logout.js"), "utf8");
  for (const code of [src, logout]) {
    assert.match(code, /caches\.keys\(\)/);
    assert.match(code, /caches\.delete\(k\)/);
    assert.match(code, /logged-out=/);
    assert.match(code, /location\.replace/);
  }
});

test("chunked publish + AI binary guard + logout SW unregister (2026-12-23)", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const logoutSrc = fs.readFileSync(path.join(__dirname, "logout.js"), "utf8");
  // Chunked session, no whole-file confirm for YouTube/TikTok.
  assert.match(src, /\/post\/upload-session/);
  assert.match(src, /\/post\/upload-chunk/);
  assert.match(src, /X-Upload-Offset/);
  assert.match(src, /expected_offset/);
  // Binary bytes can never declare not-AI (label silently off bug).
  assert.equal(app.detectAi("xx not ai xx", true), null);
  assert.equal(app.detectAi("not ai, real video").isAi, false);
  assert.equal(app.detectAi("c2pa trainedAlgorithmicMedia", true).isAi, true);
  // Logout unregisters service workers before deleting caches.
  assert.match(src, /getRegistrations\(\)[\s\S]*unregister\(\)/);
  assert.match(logoutSrc, /getRegistrations\(\)[\s\S]*unregister\(\)/);
  assert.match(logoutSrc, /caches\.delete/);
});

test("AI manual note matches selection + confirmation scroll + large video warning (2026-12-23)", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  // Manual tap rewrites the note so it can never say Yes while No is selected.
  assert.match(src, /You selected No, not AI — no AI label will be added/);
  assert.match(src, /You selected Yes, AI — the AI label will be on/);
  assert.match(src, /manualAi\(false\)/);
  // Confirmation error scrolls to the whole row, highlights and focuses it.
  assert.match(html, /id="confirm-row"/);
  assert.match(src, /confirmation box\/, "confirm-row"/);
  assert.match(src, /classList\.add\("is-needed"\)/);
  // Large file warning, small file silent.
  assert.match(app.videoSpecNote(51, 1080, 1920, 42.8 * 1024 * 1024), /Large video \(42\.8 MB\)/);
  assert.equal(app.videoSpecNote(20, 1080, 1920, 5 * 1024 * 1024), "");
});

test("upload progress speed/ETA + resume record (2026-12-23)", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  // Real measured values only: percent, transferred, speed, ETA.
  assert.equal(app.formatEta(11), "about 11s left");
  assert.equal(app.formatEta(125), "about 2m 5s left");
  assert.equal(app.formatEta(Infinity), "");
  const text = app.uploadProgressText("YouTube", 68 * 1024 * 1024,
    100 * 1024 * 1024, 1024 * 1024);
  assert.match(text, /Publishing to YouTube\.\.\. 68% · 68\.0 MB of 100\.0 MB/);
  assert.match(text, /1\.0 MB\/s · about 32s left/);
  // No speed measured yet: no invented speed/ETA.
  assert.doesNotMatch(app.uploadProgressText("TikTok", 0, 1000, 0), /\/s|left/);
  // Resume record: same file+title only, expires with the session.
  const f = { name: "v.mp4", size: 10, lastModified: 5 };
  assert.notEqual(app.resumeKey("YouTube", f, "A"), app.resumeKey("YouTube", f, "B"));
  assert.equal(app.resumeRecord(JSON.stringify(
    { session_token: "t", expires_at: 2000 }), 1000).session_token, "t");
  assert.equal(app.resumeRecord(JSON.stringify(
    { session_token: "t", expires_at: 500 }), 1000), null);
  assert.equal(app.resumeRecord("not json", 1000), null);
  // 3-minute same-chunk retry + offline wait + resume persistence.
  assert.match(src, /Date\.now\(\) - since > 180000/);
  assert.match(src, /navigator\.onLine === false/);
  assert.match(src, /Resuming upload from/);
  assert.match(src, /Waiting for platform processing/);
  // Per-leg timing summary (measure before optimizing): exact legs,
  // missing leg omitted, never invented.
  assert.equal(app.formatTimingSummary("TikTok", { session_init_ms: 800,
    phone_to_worker_ms: 12400, worker_to_platform_ms: 3100,
    status_ms: 500, total_ms: 17000 }),
    "Timings: session init 0.8s · phone → CrossPost96 12.4s · " +
    "CrossPost96 → TikTok 3.1s · status 0.5s · total 17.0s");
  assert.equal(app.formatTimingSummary("YouTube", { session_init_ms: null,
    phone_to_worker_ms: 0, worker_to_platform_ms: 0,
    status_ms: null, total_ms: 0 }), "");
  assert.match(src, /addTimings\(res\.j && res\.j\.timings\)/);
  assert.match(src, /j\.timing_text = formatTimingSummary\(dest, timings\)/);
  assert.match(src, /r\.j\.timing_text/);
});

test("publish status bar full box below publish, shown on click", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  // Hidden before click, full-width box with progress bar, placed
  // after the Publish/Schedule row and before the queue.
  assert.match(html, /class="post-status" id="msg-post"[^>]*hidden/);
  assert.match(html, /id="msg-post-text"/); assert.match(html, /id="msg-post-bar"/);
  assert.ok(html.indexOf('class="publish-row') < html.indexOf('id="msg-post"'));
  assert.ok(html.indexOf('id="msg-post"') < html.indexOf("Queue and post status"));
  assert.match(css, /#composer-controls>#msg-post\{grid-column:1\/-1;width:100%\}/);
  assert.match(css, /\.post-status\[hidden\]\{display:none\}/);
  assert.match(css, /\.post-status-track\{/); assert.match(css, /\.post-status-bar\{/);
  // Shown the moment Publish is clicked; later progress/retry/result
  // messages update the same box instead of floating toasts.
  assert.match(src, /function doPost\(mode\) \{\s*\/\/ Status box appears below Publish/);
  assert.match(src, /showPostStatus\(mode === "schedule" \? "Scheduling\.\.\." : "Publishing\.\.\.", true\)/);
  assert.match(src, /el\.id === "msg-post" && postStatusShown/);
  assert.match(src, /box\.hidden = false/);
});

test("every selected platform has a live status line during publish", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "theme.css"), "utf8");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  // Sultan 2026-12-23: TikTok live status never showed while YouTube
  // uploaded first. The status box now carries one live line per
  // selected platform, inside the box below Publish.
  assert.match(html, /id="msg-post-platforms"/);
  assert.ok(html.indexOf('id="msg-post-text"') < html.indexOf('id="msg-post-platforms"'));
  assert.ok(html.indexOf('id="msg-post-platforms"') < html.indexOf('id="msg-post-bar"'));
  assert.match(css, /\.post-status-line\.is-waiting\{/);
  assert.match(css, /\.post-status-line\.is-done\{/);
  assert.match(css, /\.post-status-line\.is-failed\{/);
  // All targets get a line at prepare time; later platforms say
  // Waiting instead of being invisible until their turn.
  assert.match(src, /resetLiveLines\(targets\.map\(destinationName\)/);
  assert.match(src, /"Waiting — starts after " \+ dests\[i - 1\] \+ " finishes"/);
  // Upload start, chunk progress and retry update that platform's line.
  assert.match(src, /setLiveLine\(dest, "Uploading\.\.\. 0%", "active"\)/);
  assert.match(src, /setLiveLine\(dest, "Uploading\.\.\. " \+/);
  assert.match(src, /"Connection dropped — retrying at "/);
  // Final per-platform result stays on its own line.
  assert.match(src, /setLiveLine\(r\.dest, \(r\.state === "published" \? "Published"/);
  // Prepare refusal marks every platform; none silently missing.
  assert.match(src, /"Not posted — stopped before upload"/);
  // No double status (Sultan 2026-12-23): chunk progress/retry live
  // only on the per-platform line, never repeated in the headline.
  assert.doesNotMatch(src, /setMsg\(\$\("msg-post"\),\s*\n?\s*uploadProgressText/);
  assert.doesNotMatch(src, /Connection dropped\. Retrying/);
  assert.match(src, /"Publishing\.\.\. Keep this page open\."/);
  // Session open retries network drops (TikTok Failed to fetch):
  // idempotent server open, terminal refusals answer at once.
  assert.match(src, /openSessionRetry\(Date\.now\(\)\)/);
  assert.match(src, /res\.status !== 429 && res\.status < 500/);
  assert.match(src, /retrying " \+ dest \+ " session/);
  // Gallery video survives refresh from device storage only;
  // Remove/logout delete the device copy.
  assert.match(src, /indexedDB\.open\("crosspost96-gallery", 1\)/);
  assert.match(src, /idbGallery\("put", \{ file: file/);
  assert.match(src, /idbGallery\("get"\)\.then/);
  assert.match(src, /clearVideo\(true\); invalidateDraft/);
});
test("processing posts auto-poll every 10s until terminal (why taking long)", () => {
  const fs = require("node:fs"); const path = require("node:path");
  const src = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.match(src, /function watchProcessing\(rows\)/);
  assert.match(src, /watchProcessing\(rows\);/);
  assert.match(src, /\}, 10000\);/);
  assert.match(src, /checking automatically every 10 seconds/);
});
