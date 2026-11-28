"use strict";

const byId = id => document.getElementById(id);
const key = "contour.portrait.v1";
const blankCard = () => ({ name: "", detail: "", badge: "", photo: "" });
let saved = readCard();
let draft = blankCard();
let fileVersion = 0;
let timer;

function readCard() {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (!value || typeof value.name !== "string" || !value.name.trim()) return null;
    return {
      name: value.name.slice(0, 60),
      detail: typeof value.detail === "string" ? value.detail.slice(0, 64) : "",
      badge: typeof value.badge === "string" ? value.badge.slice(0, 4) : "",
      photo: typeof value.photo === "string" && /^data:image\/(jpeg|png);base64,/.test(value.photo) ? value.photo : ""
    };
  } catch { return null; }
}

function announce(message) {
  clearTimeout(timer);
  byId("notice").textContent = message;
  timer = setTimeout(() => { byId("notice").textContent = ""; }, 3500);
}

for (const [host, template] of [["sample-card", "sample-template"], ["draft-card", "full-template"], ["saved-card", "full-template"]]) {
  byId(host).append(byId(template).content.cloneNode(true));
}

function fitText(node, maxSize) {
  const sheetWidth = node.closest(".card-size").clientWidth;
  if (!sheetWidth) return;
  const size = sheetWidth * maxSize / 100;
  node.style.fontSize = size + "px";
  if (node.scrollWidth > node.clientWidth) {
    node.style.fontSize = Math.max(sheetWidth * .035, size * node.clientWidth / node.scrollWidth) + "px";
  }
}

function fillCard(host, data) {
  const field = selector => host.querySelector(selector);
  const name = field(".card-name");
  const detail = field(".card-detail");
  name.textContent = data.name.trim() || "Your name";
  detail.textContent = data.detail.trim();
  const badge = data.badge.trim();
  field(".badge-value").textContent = badge;
  field(".badge-value").hidden = !badge;
  field(".portrait-frame").style.setProperty("--badge-length", Array.from(badge).length);
  const img = field(".portrait");
  if (data.photo && img.getAttribute("src") !== data.photo) img.src = data.photo;
  if (!data.photo) img.removeAttribute("src");
  img.hidden = !data.photo;
  img.alt = data.photo ? "Portrait of " + name.textContent : "";
  field(".monogram").hidden = Boolean(data.photo);
  field(".monogram").textContent = (data.name.trim() || "Your portrait").split(/\s+/u).slice(0, 2).map(s => Array.from(s)[0]).join("").toUpperCase();
  fitText(name, 7.25);
  fitText(detail, 5.25);
}

const cardResize = new ResizeObserver(entries => {
  for (const { target } of entries) {
    fitText(target.querySelector(".card-name"), 7.25);
    fitText(target.querySelector(".card-detail"), 5.25);
  }
});
for (const print of document.querySelectorAll(".card-print")) cardResize.observe(print);

const pageRoot = document.documentElement;
const qrBoxes = [...document.querySelectorAll(".code-box, .sample-qr")];
for (const box of qrBoxes) box.append(byId("qr-template").content.cloneNode(true));
const countdownInterval = 60000;
const codeCount = 5;
const codeDelay = () => 2000 + Math.random() * 3000;
let qrStart = 0;
let codeIndex = 0;
let nextCodeAt = 0;

function updateCodes(now) {
  const elapsed = now - qrStart;
  if (now >= nextCodeAt) {
    codeIndex = (codeIndex + 1) % codeCount;
    nextCodeAt = now + codeDelay();
  }
  const position = (codeIndex / (codeCount - 1) * 100) + "%";
  const remaining = String(1 - (elapsed % countdownInterval) / countdownInterval);
  for (const box of qrBoxes) {
    box.style.setProperty("--qr-position", position);
    box.style.setProperty("--qr-remaining", remaining);
  }
}

const viewport = window.visualViewport;
function sizeStudioWindow() {
  if (!viewport || !pageRoot.classList.contains("studio-open")) return;
  // Account for the mobile keyboard, while leaving pinch zoom to the browser.
  if (Math.abs(viewport.scale - 1) > .01) return;
  pageRoot.style.setProperty("--studio-height", viewport.height + "px");
  pageRoot.style.setProperty("--studio-top", viewport.offsetTop + "px");
}
viewport?.addEventListener("resize", sizeStudioWindow);
viewport?.addEventListener("scroll", sizeStudioWindow);

const paneButtons = [...document.querySelectorAll(".editor-switch button")];
function setEditorPane(pane) {
  const openingPreview = pane === "preview" && byId("edit").dataset.pane !== pane;
  byId("edit").dataset.pane = pane;
  for (const button of paneButtons) button.setAttribute("aria-pressed", String(button.dataset.pane === pane));
  if (openingPreview) restartPaper(byId("draft-card"));
}
for (const button of paneButtons) button.addEventListener("click", () => setEditorPane(button.dataset.pane));

function showRoute() {
  const requested = location.hash.slice(1);
  let page = ["home", "edit", "card"].includes(requested) ? requested : "home";
  saved = readCard();
  if (page === "card" && !saved) {
    page = "edit";
    history.replaceState(null, "", "#edit");
  }
  fileVersion++;
  fields.forEach(resetField);
  qrStart = performance.now();
  codeIndex = 0;
  nextCodeAt = qrStart + codeDelay();
  updateCodes(qrStart);
  pageRoot.classList.toggle("studio-open", page !== "home");
  pageRoot.classList.toggle("editing", page === "edit");
  document.querySelector('meta[name="theme-color"]').content = page === "home" ? "#fafaf7" : "#223D4E";
  sizeStudioWindow();
  if (page !== "home") byId("notice").textContent = "";
  for (const id of ["home", "edit", "card"]) byId(id).hidden = id !== page;
  if (page === "edit") {
    setEditorPane("details");
    draft = saved ? { ...saved } : blankCard();
    byId("name-field").value = draft.name;
    byId("line-field").value = draft.detail;
    byId("badge-field").value = draft.badge;
    byId("file-field").value = "";
    byId("name-field").setCustomValidity("");
    byId("form-status").textContent = "";
    byId("save-card").disabled = false;
    fileLabel();
    fillCard(byId("draft-card"), draft);
  } else if (page === "card") {
    fillCard(byId("saved-card"), saved);
    byId("viewer-title").textContent = saved.name + "’s portrait card";
  } else {
    byId("home").scrollTop = 0;
    byId("home-title").innerHTML = saved ? "Your saved<br><em>portrait card.</em>" : "Create your<br><em>portrait card.</em>";
    byId("home-intro").textContent = saved ? "Your portrait card is ready. Open the studio to view your card or update your details." : "Frame your photo and details with flowing contour lines. Save your card and open it whenever you like.";
  }
  if (page !== "edit") restartPaper(byId(page));
  document.title = ({ home: "Portrait studio", edit: "Card editor", card: "Your portrait card" })[page] + " · Contour";
  if (requested) byId(page).querySelector("h1").focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

byId("open-studio").addEventListener("click", () => { location.hash = readCard() ? "card" : "edit"; });
window.addEventListener("hashchange", showRoute);
window.addEventListener("pageshow", event => {
  if (event.persisted) {
    fields.forEach(resetField);
    restartPaper(document.querySelector("main > .view:not([hidden])"));
  }
});
window.addEventListener("storage", event => {
  if ((event.key === key || event.key === null) && location.hash !== "#edit") showRoute();
});

function fileLabel() {
  byId("upload-label").textContent = draft.photo ? "Replace photo" : "Choose a photo";
  byId("remove-photo").hidden = !draft.photo;
}
for (const [id, prop] of [["name-field", "name"], ["line-field", "detail"], ["badge-field", "badge"]]) {
  byId(id).addEventListener("input", event => {
    draft[prop] = event.target.value;
    event.target.setCustomValidity("");
    fillCard(byId("draft-card"), draft);
  });
}

async function cropPortrait(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Choose a JPG, PNG, or WebP photo.");
  if (file.size > 16 * 1024 * 1024) throw new Error("Choose a photo smaller than 16 MB.");
  const url = URL.createObjectURL(file);
  try {
    return await transparentPortrait(url);
  } finally { URL.revokeObjectURL(url); }
}

async function transparentPortrait(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 558;
  canvas.height = 717;
  const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
  const w = canvas.width / scale, h = canvas.height / scale;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, (image.naturalWidth - w) / 2, (image.naturalHeight - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let hasAlpha = false, visible = false;
  for (let i = 3; i < pixels.length; i += 4) {
    hasAlpha ||= pixels[i] < 255;
    visible ||= pixels[i] > 0;
    if (hasAlpha && visible) break;
  }
  if (!visible) throw new Error("This picture is fully transparent. Choose a portrait with visible pixels.");
  if (!hasAlpha) {
    const { removePortraitBackground } = await import("./portrait-cutout.js");
    await removePortraitBackground(canvas);
  }
  return canvas.toDataURL("image/png");
}

async function updateOldPortrait() {
  const original = saved?.photo;
  if (!original?.startsWith("data:image/jpeg;")) return;
  try {
    const photo = await transparentPortrait(original);
    const current = readCard();
    if (current?.photo !== original) return;
    localStorage.setItem(key, JSON.stringify({ ...current, photo }));
    if (saved?.photo === original) {
      saved.photo = photo;
      fillCard(byId("saved-card"), saved);
    }
    if (draft.photo === original) {
      draft.photo = photo;
      fillCard(byId("draft-card"), draft);
    }
  } catch {
    // Keep the previously saved portrait available if processing or storage fails.
  }
}

byId("file-field").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  const version = ++fileVersion;
  byId("save-card").disabled = true;
  byId("form-status").textContent = "Preparing your cutout on this device…";
  try {
    const photo = await cropPortrait(file);
    if (version !== fileVersion) return;
    draft.photo = photo;
    fileLabel();
    fillCard(byId("draft-card"), draft);
    byId("form-status").textContent = "";
  } catch (error) {
    if (version === fileVersion) byId("form-status").textContent = error.name === "EncodingError" ? "This image could not be read. Try another photo." : error.message;
  } finally {
    if (version === fileVersion) {
      byId("save-card").disabled = false;
      event.target.value = "";
    }
  }
});

byId("remove-photo").addEventListener("click", () => {
  fileVersion++;
  byId("file-field").value = "";
  byId("save-card").disabled = false;
  byId("form-status").textContent = "";
  draft.photo = "";
  byId("save-card").disabled = false;
  byId("file-field").value = "";
  byId("form-status").textContent = "";
  fileLabel();
  fillCard(byId("draft-card"), draft);
});
byId("editor-form").addEventListener("submit", event => {
  event.preventDefault();
  if (byId("save-card").disabled) return;
  const data = { ...draft, name: draft.name.trim(), detail: draft.detail.trim(), badge: draft.badge.trim() };
  if (!data.name) {
    const field = byId("name-field");
    field.setCustomValidity("Enter a name for this card.");
    field.reportValidity();
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    byId("form-status").textContent = "Couldn’t save in this browser. Allow site storage or try a smaller photo. Your draft is still here.";
    return;
  }
  saved = data;
  location.hash = "home";
  announce("Card saved on this device.");
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !byId("card").hidden) location.hash = "home";
});

// Neighboring lines follow the same bend so the whole band moves smoothly.
const motionPref = window.matchMedia("(prefers-reduced-motion: reduce)");
const between = (low, high) => low + Math.random() * (high - low);

function stripePose() {
  return {
    neck: between(.12, .26), bow: between(.07, .28), tail: between(.42, .66),
    lowerEdge: between(.65, .90), landing: between(.17, .45), spread: between(.28, .61)
  };
}

function newCrossing() {
  const from = Math.random() < .5 ? 0 : 1;
  return {
    from, to: 1 - from, age: 0, rest: 17 + Math.random()*21,
    duration: 9 + Math.random()*6,
    angle: (Math.random() < .5 ? -1 : 1) * (.94 + Math.random()*.65)
  };
}

function newPaperMotion() {
  return {
    stripes: {
      from: stripePose(), to: stripePose(), age: 0, duration: between(5, 10),
      upperCount: Math.round(between(11, 16)), lowerCount: Math.round(between(18, 24)),
      upperPhase: between(0, 2*Math.PI), lowerPhase: between(0, 2*Math.PI)
    },
    rotation: Math.random() * 2*Math.PI,
    turnRate: (Math.random() < .5 ? -1 : 1) * (.21 + Math.random()*.18),
    bands: [between(-.47, -.41), between(.37, .47)].map((lane, i) => ({
      lane, phase: Math.random() * 2*Math.PI,
      speed: (Math.random() < .5 ? -1 : 1) * (.54 + Math.random()*.59),
      width: i === 0 ? between(.045, .078) : between(.13, .205),
      span: i === 0 ? between(.49, .65) : between(.78, .98),
      bend: i === 0 ? between(.33, .45) : between(.50, .68),
      strands: Math.round(i === 0 ? between(7, 11) : between(15, 20))
    })),
    crossing: newCrossing()
  };
}

const patterns = [...document.querySelectorAll("canvas[data-pattern]")].map(canvas => ({
  canvas, ctx: canvas.getContext("2d"), paper: canvas.dataset.pattern === "paper" ? newPaperMotion() : null,
  overlay: canvas.closest(".portrait-sheet")?.querySelector(".portrait-overlay"),
  perimeter: canvas.closest(".full-size")?.querySelector(".perimeter-contour"),
  t: Math.random() * 12, shift: 0, goal: Math.random() * 2 - 1, age: 0, duration: 3 + Math.random() * 6
}));

function measureCardLayers(p) {
  if (!p.overlay) return;
  const paper = p.canvas.getBoundingClientRect();
  const frame = p.overlay.parentElement.getBoundingClientRect();
  p.overlayRegion = null;
  if (!paper.width || !frame.width) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  p.overlay.width = Math.round(frame.width * dpr);
  p.overlay.height = Math.round(frame.height * dpr);
  const stage = p.field.element.getBoundingClientRect();
  p.perimeter.width = Math.round(stage.width * dpr);
  p.perimeter.height = Math.round(stage.height * dpr);
  p.paperOffset = { x: paper.left - stage.left, y: paper.top - stage.top };
  p.overlayFrame = { x: frame.left - stage.left, y: frame.top - stage.top, width: frame.width, height: frame.height };
  p.overlayRegion = [
    (frame.left - paper.left) / paper.width, (frame.top - paper.top) / paper.height,
    frame.width / paper.width, frame.height / paper.height
  ];
}

function drawPortraitOverlay(p) {
  if (!p.overlayRegion || motionPref.matches) return;
  const photo = p.overlay.previousElementSibling;
  if (photo.hidden || !photo.complete || !photo.naturalWidth) return;
  const [x, y, w, h] = p.overlayRegion;
  const { width, height } = p.overlay;
  const ctx = p.overlay.getContext("2d");
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(p.canvas, x * p.canvas.width, y * p.canvas.height,
    w * p.canvas.width, h * p.canvas.height, 0, 0, width, height);
  const glow = p.field.glow;
  if (glow) {
    const frame = p.overlayFrame;
    ctx.save();
    ctx.scale(width / frame.width, height / frame.height);
    ctx.translate(glow.x - frame.x, glow.y - frame.y);
    ctx.scale(glow.aspect, 1);
    const wash = ctx.createRadialGradient(0, 0, 0, 0, 0, glow.radius);
    wash.addColorStop(0, "rgb(" + p.field.rgb + " / .6)");
    wash.addColorStop(.55, "rgb(" + p.field.rgb + " / .42)");
    wash.addColorStop(1, "rgb(" + p.field.rgb + " / 0)");
    ctx.fillStyle = wash;
    ctx.fillRect(-glow.radius, -glow.radius, 2 * glow.radius, 2 * glow.radius);
    ctx.restore();
  }
  // Tint the person only. Transparent pixels already show the original paper.
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(photo, 0, 0, width, height);
  ctx.globalCompositeOperation = "source-over";
}

function restartPaper(host) {
  const p = patterns.find(p => p.paper && host.contains(p.canvas));
  p.paper = newPaperMotion();
  p.t = Math.random() * 12;
  drawPattern(p);
}

function advancePaperMotion(motion, dt) {
  const { stripes, crossing } = motion;
  stripes.age += dt;
  if (stripes.age >= stripes.duration) {
    stripes.age -= stripes.duration;
    stripes.from = stripes.to;
    stripes.to = stripePose();
    stripes.duration = between(5, 10);
  }
  crossing.age += dt;
  if (crossing.age >= crossing.rest + crossing.duration) motion.crossing = newCrossing();
}

// Keep the pink on a short stretch of the strands, with grey ink on either side.
function stripeInk(gradient, center, tapered = false) {
  gradient.addColorStop(0, tapered ? "rgba(78,91,102,0)" : "rgba(78,91,102,.26)");
  gradient.addColorStop(center - .18, "rgba(111,108,117,.31)");
  gradient.addColorStop(center - .045, tapered ? "rgba(162,100,130,.42)" : "rgba(162,100,130,.66)");
  gradient.addColorStop(center + .045, tapered ? "rgba(171,110,139,.40)" : "rgba(171,110,139,.62)");
  gradient.addColorStop(center + .18, "rgba(115,111,119,.32)");
  gradient.addColorStop(1, tapered ? "rgba(78,91,102,0)" : "rgba(78,91,102,.23)");
  return gradient;
}

function drawEdgeStripes(ctx, stripes, t, shortSide) {
  const progress = stripes.age / stripes.duration;
  const ease = progress * progress * (3 - 2*progress);
  const value = key => stripes.from[key] + ease*(stripes.to[key] - stripes.from[key]);
  const upperWave = Math.sin(t*2.9 + stripes.upperPhase);
  const lowerWave = Math.sin(t*2.5 + stripes.lowerPhase);
  const neck = value("neck") + .020*upperWave;
  const bow = value("bow") + .039*upperWave;
  const tail = value("tail");

  // The upper fan pinches near the top, bows into the paper, then opens
  // down the left edge. Each curve has a continuous tangent at its neck.
  ctx.beginPath();
  for (let i = 0; i < stripes.upperCount; i++) {
    const k = i / (stripes.upperCount - 1);
    const x = neck + .082*(k - .5), y = .056 - .027*k;
    const tilt = .028 + .043*k + .012*upperWave;
    ctx.moveTo(neck + .105 + .075*k, -.065);
    ctx.bezierCurveTo(neck + .10 + .045*k, -.025, x - tilt, y - .063, x, y);
    ctx.bezierCurveTo(x + 2*tilt, y + .126, bow + .20*k, .22 + .035*k, -.095, tail + .21*k);
  }
  ctx.lineWidth = .86 / shortSide;
  ctx.strokeStyle = stripeInk(ctx.createLinearGradient(0, -.04, 0, .49), .24 + .045*upperWave);
  ctx.stroke();

  // The lower stripes have a much wider sweep. Their entry height and
  // spread change independently of the bend in the upper fan.
  const edge = value("lowerEdge") + .055 + .037*lowerWave;
  const landing = value("landing") - .047*lowerWave;
  const spread = value("spread");
  ctx.beginPath();
  for (let i = 0; i < stripes.lowerCount; i++) {
    const k = i / (stripes.lowerCount - 1);
    ctx.moveTo(-.16, edge - .23*k);
    ctx.bezierCurveTo(.15, edge - .04 - .18*k,
                      landing - .15 + spread*k*.66, .86 - .09*k + .018*lowerWave,
                      landing + spread*k, 1.10);
  }
  ctx.lineWidth = .81 / shortSide;
  ctx.strokeStyle = stripeInk(ctx.createLinearGradient(-.13, 0, landing + spread, 0), .37 + .09*lowerWave);
  ctx.stroke();
}

function drawPaperBands(ctx, motion, t, shift, shortSide) {
  const { crossing } = motion;
  const progress = Math.max(0, Math.min(1, (crossing.age - crossing.rest) / crossing.duration));
  const overlap = Math.sin(Math.PI * progress) ** 2;
  ctx.save();
  ctx.translate(.5 + .025*Math.cos(.63*t), .5 + .025*Math.sin(.82*t));
  ctx.rotate(motion.rotation + t*motion.turnRate + .10*shift);
  for (const [i, band] of motion.bands.entries()) {
    const orbit = band.phase + band.speed*t + .2*shift;
    const reach = i === crossing.from ? overlap : 0;
    const lane = band.lane + reach*(motion.bands[crossing.to].lane - band.lane);
    // Turn the ends in around the perimeter. Even at a crossing each band
    // retains its bow, and the narrow band has a much shorter reach.
    const { span } = band;
    const arch = -Math.sign(band.lane) * band.bend * (.88 + .12*Math.cos(orbit));
    const tangent = .075*Math.sin(orbit + .6*t);
    ctx.save();
    ctx.translate(.08*Math.cos(orbit), lane + .035*Math.sin(orbit));
    ctx.rotate(.12*Math.sin(orbit+.5) + reach*crossing.angle);
    ctx.beginPath();
    for (let j = 0; j < band.strands; j++) {
      const y = (j/(band.strands-1) - .5) * band.width;
      ctx.moveTo(-span, arch + y*.34);
      ctx.bezierCurveTo(-span*.81, arch*.82 + y, -span*.38, y*1.24 + tangent, 0, y);
      ctx.bezierCurveTo(span*.38, y*.76 - tangent, span*.77, arch*.53 + y, span, arch*.94 + y*.30);
    }
    ctx.strokeStyle = stripeInk(ctx.createLinearGradient(-span, 0, span, 0), .5 + .23*Math.sin(orbit), true);
    ctx.lineWidth = (i === 0 ? .72 : .94) / shortSide;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

const perimeterPath = new Path2D(
  "M 1 .04 C .96 .55 .58 1.04 .02 .98 C -.50 .94 -.99 .66 -1.02 .04 " +
  "C -1.06 -.43 -.59 -1.02 -.06 -1.03 C .22 -1.03 .41 -.88 .62 -.78 " +
  "C .88 -.63 1.04 -.29 1 .04 Z"
);

function drawPerimeter(ctx, width, height, angle) {
  // Between the short half-side and half-diagonal: arcs cross the edges on any aspect ratio.
  const radius = .445 * Math.hypot(width, height);
  const spacing = Math.min(width, height) * .009;
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(angle);
  ctx.globalAlpha = .78;
  ctx.strokeStyle = stripeInk(ctx.createLinearGradient(-radius, 0, radius, 0), .55);
  for (let strand = 0; strand < 4; strand++) {
    const r = radius + strand * spacing;
    ctx.save();
    ctx.scale(r, r);
    ctx.lineWidth = .85 / r;
    ctx.stroke(perimeterPath);
    ctx.restore();
  }
  ctx.restore();
}

function drawPattern(p) {
  const { canvas, ctx, t, shift } = p;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h || !ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
    canvas.width = Math.round(w*dpr);
    canvas.height = Math.round(h*dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.scale(w, h);
  ctx.beginPath();
  if (canvas.dataset.pattern === "field") {
    // Broad arcs wrap around the specimen, like contour lines on a relief map.
    for (let i = -15; i < 56; i++) {
      const k = i * .028;
      ctx.moveTo(-.12, -.32 + k);
      ctx.bezierCurveTo(.24 + .035*Math.sin(t), -.50+k*.60, .22+shift*.03, .04+k*.64, .43+k*.15, -.09+k*.73);
      ctx.bezierCurveTo(.72+k*.10, -.26+k*.72, .51+k*.13, .52+k*.56, 1.15, .18+k*.78);
    }
    ctx.strokeStyle = "rgba(56,99,67,.22)";
    ctx.lineWidth = .72 / w;
    ctx.stroke();
  } else {
    drawPaperBands(ctx, p.paper, t, shift, Math.min(w, h));
    drawEdgeStripes(ctx, p.paper.stripes, t, Math.min(w, h));
  }
  ctx.restore();
  if (p.paper) {
    const angle = p.paper.rotation + .8 * t;
    if (p.perimeter && p.paperOffset) {
      // Continue the same curve across the blue surround and the inset white paper.
      const rim = p.perimeter.getContext("2d");
      const width = p.perimeter.width / dpr, height = p.perimeter.height / dpr;
      rim.setTransform(dpr, 0, 0, dpr, 0, 0);
      rim.clearRect(0, 0, width, height);
      drawPerimeter(rim, width, height, angle);
      ctx.save();
      ctx.translate(-p.paperOffset.x, -p.paperOffset.y);
      drawPerimeter(ctx, width, height, angle);
      ctx.restore();
    } else if (!p.perimeter) {
      drawPerimeter(ctx, w, h, angle);
    }
  }
  drawPortraitOverlay(p);
}

function newPass(opening = false) {
  const duration = between(35, 47);
  const sides = ["right", "bottom", "left"];
  const side = opening ? "right" : sides[Math.floor(Math.random() * sides.length)];
  const anchor = between(side === "bottom" ? .08 : .28, .92);
  return {
    age: 0, duration, side,
    anchor, drift: (anchor > .5 ? -1 : 1) * between(.08, .22),
    stretch: between(1.18, 1.75), gap: between(.045, .10),
    peakAt: duration * between(.28, .72),
    peakRadius: between(3.5, 4.5)
  };
}

const fields = [...document.querySelectorAll(".color-field")].map(element => ({
  element, sweep: element.querySelector(".color-sweep"),
  paper: element.parentElement.querySelector(".paper"),
  qr: element.parentElement.querySelector(".qr-frame"),
  width: 0, height: 0, slices: [], exposedArea: 0, pass: null
}));
for (const field of fields) {
  const pattern = patterns.find(p => field.paper.contains(p.canvas));
  pattern.field = field;
}

function measureField(field) {
  const bounds = field.element.getBoundingClientRect();
  const { width, height } = bounds;
  field.width = width;
  field.height = height;
  if (!width || !height) return;
  const paper = field.paper.getBoundingClientRect();
  field.topClearance = Math.max(12, paper.top - bounds.top);
  const qr = field.qr.getBoundingClientRect();
  const centerX = bounds.left + width / 2;
  const centerY = bounds.top + height / 2;
  field.slices = [];
  field.exposedArea = 0;
  // Sample the exposed rim in horizontal slices. The caption has no backing.
  function addRegion(left, top, right, bottom) {
    if (right <= left || bottom <= top) return;
    const rows = Math.ceil(180 * (bottom - top) / height);
    const step = (bottom - top) / rows;
    field.exposedArea += (right - left) * (bottom - top);
    for (let i = 0; i < rows; i++) {
      field.slices.push({
        left: left - centerX, right: right - centerX,
        y: top - centerY + (i + .5) * step, height: step
      });
    }
  }
  addRegion(bounds.left, bounds.top, bounds.right, paper.top);
  addRegion(bounds.left, paper.top, paper.left, paper.bottom);
  addRegion(paper.right, paper.top, bounds.right, paper.bottom);
  addRegion(bounds.left, paper.bottom, qr.left, qr.bottom);
  addRegion(qr.right, paper.bottom, bounds.right, qr.bottom);
  addRegion(bounds.left, qr.bottom, bounds.right, bounds.bottom);
  field.sweep.style.setProperty("--sweep-size", Math.min(width, height) + "px");
}

function radiusForCoverage(field, centerX, centerY, aspect, share) {
  const target = share * field.exposedArea;
  // The transparent tip of the ellipse can rise only to the paper's top margin.
  // Capping the radius keeps the soft fade intact even on the largest pass.
  let low = 0, high = Math.max(0, centerY + field.height / 2 - field.topClearance);
  while (high - low > .25) {
    const radius = (low + high) / 2;
    let area = 0;
    for (const row of field.slices) {
      const offset = row.y - centerY;
      const chordSquared = radius * radius - offset * offset;
      if (chordSquared <= 0) continue;
      const halfWidth = aspect * Math.sqrt(chordSquared);
      const left = Math.max(row.left, centerX - halfWidth);
      const right = Math.min(row.right, centerX + halfWidth);
      area += Math.max(0, right - left) * row.height;
    }
    if (area <= target) low = radius;
    else high = radius;
  }
  return low;
}

function resetField(field) {
  field.pass = null;
  field.glow = null;
  field.sweep.hidden = true;
  field.sweep.dataset.color = "red";
  field.rgb = getComputedStyle(field.sweep).getPropertyValue("--sweep-rgb");
}

function drawField(field, dt) {
  const { width: w, height: h } = field;
  if (!w || !h) {
    if (field.pass) resetField(field);
    return;
  }
  if (!field.pass) {
    field.pass = newPass(true);
    field.pass.age = -2; // Hold the solid blue for two seconds on each opening.
  }
  field.pass.age += dt;
  if (field.pass.age <= 0) return;
  if (field.pass.age >= field.pass.duration) {
    field.sweep.dataset.color = field.sweep.dataset.color === "red" ? "yellow" : "red";
    field.rgb = getComputedStyle(field.sweep).getPropertyValue("--sweep-rgb");
    field.pass = newPass();
  }
  const pass = field.pass, progress = pass.age / pass.duration;
  const swell = Math.sin(Math.PI * progress) ** 2;
  const horizontal = pass.side === "bottom";
  const outward = pass.side === "left" ? -1 : 1;
  const size = Math.min(w, h);
  const along = pass.anchor + pass.drift * swell - .5;
  const gap = size * pass.gap * (1 - .4 * swell);
  const stretch = pass.stretch * (1.08 - .22 * swell);
  const aspect = horizontal ? stretch : 1 / stretch;
  // The ellipse center stays outside its chosen edge. Every tint contour
  // therefore reaches that edge, even as its curved front moves inward.
  let x = horizontal ? along * w : outward * (w / 2 + gap);
  let y = horizontal ? outward * (h / 2 + gap) : along * h;
  const offset = Math.min(1, Math.abs(pass.age - pass.peakAt) / pass.peakRadius);
  const pulse = (1 + Math.cos(Math.PI * offset)) / 2;
  const usualShare = .165 + .035 * swell;
  const radius = radiusForCoverage(field, x, y, aspect, usualShare + (.236 - usualShare) * pulse);
  const ramp = Math.min(1, pass.age / 4.5, (pass.duration - pass.age) / 4.5);
  const visible = ramp * ramp * (3 - 2 * ramp);
  const normalRadius = horizontal ? radius : radius * aspect;
  const retreat = outward * (1 - visible) * Math.max(0, normalRadius - gap + 2);
  if (horizontal) y += retreat;
  else x += retreat;
  const scale = 2 * radius / size;
  field.glow = { x: w / 2 + x, y: h / 2 + y, aspect, radius };
  field.sweep.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${scale * aspect}, ${scale})`;
  field.sweep.hidden = false;
}
const canvasResize = new ResizeObserver(() => {
  for (const p of patterns) {
    measureCardLayers(p);
    drawPattern(p);
  }
});
for (const p of patterns) {
  canvasResize.observe(p.canvas);
  if (p.perimeter) canvasResize.observe(p.perimeter);
  if (p.overlay) canvasResize.observe(p.overlay.parentElement);
}
const fieldResize = new ResizeObserver(() => {
  for (const field of fields) {
    measureField(field);
    drawField(field, 0);
  }
});
for (const field of fields) {
  for (const node of [field.element, field.paper, field.qr]) fieldResize.observe(node);
}
let lastTime = performance.now();
document.addEventListener("visibilitychange", () => { lastTime = performance.now(); });
function animate(now) {
  const elapsed = (now - lastTime) / 1000;
  if (now - lastTime >= 1000 / 32) {
    lastTime = now;
    if (!document.hidden) updateCodes(Math.max(qrStart, now));
    if (!motionPref.matches && !document.hidden) {
      for (const field of fields) drawField(field, elapsed);
      const dt = Math.min(elapsed, .12);
      for (const p of patterns) {
        if (!p.canvas.clientWidth) continue;
        const motionDt = p.paper ? dt * .45 : dt;
        p.age += motionDt;
        if (p.age >= p.duration) {
          p.age = 0; p.duration = 3 + Math.random()*6; p.goal = Math.random()*2 - 1;
        }
        p.shift += (p.goal - p.shift) * (1 - Math.exp(-motionDt * .55));
        if (p.paper) advancePaperMotion(p.paper, motionDt);
        p.t += motionDt * .24;
        drawPattern(p);
      }
    }
  }
  requestAnimationFrame(animate);
}
showRoute();
updateOldPortrait();
requestAnimationFrame(animate);
