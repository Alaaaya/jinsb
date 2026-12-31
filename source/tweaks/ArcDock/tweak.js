// ArcDock 1.6 - stable 1.4 dock layout, with 1.5 extras off unless enabled. Core Animation and CALayer properties on the dock view; nothing saved,
// so a respring clears it. Shape/look values come from the prefs (package.json).
const KEY = "alaaya.arcdock";

function docks() {
  const out = [];
  for (const name of ["SBDockView", "SBFloatingDockView"]) {
    try { for (const v of views(name)) out.push(v); } catch (e) { log("ArcDock: views", name, e); }
  }
  return out;
}

function hexColor(hex, alpha) {
  try {
    const s = String(hex || "202020CC").replace("#", "");
    const r = parseInt(s.substr(0, 2), 16) / 255, g = parseInt(s.substr(2, 2), 16) / 255, b = parseInt(s.substr(4, 2), 16) / 255;
    const a = s.length >= 8 ? parseInt(s.substr(6, 2), 16) / 255 : alpha;
    return cls("UIColor").colorWithRed_green_blue_alpha_(r, g, b, a);
  } catch (e) { return null; }
}

function descendants(view) {
  const out = [];
  const q = [view];
  while (q.length && out.length < 80) {
    const x = q.shift();
    let subs = [];
    try { subs = x.subviews() || []; } catch (e) { subs = []; }
    for (const s of subs) { out.push(s); q.push(s); }
  }
  return out;
}

function isPlate(v) {
  try {
    const tag = Number(v.tag());
    if (tag >= 88041 && tag <= 88049) return false;
    const n = String(v.class());
    if (/Icon/i.test(n)) return false;
    return /Background|Material|VisualEffect|Platter|Backdrop/i.test(n);
  } catch (e) { return false; }
}

function platesOf(dock) {
  const out = [];
  for (const v of descendants(dock)) if (isPlate(v)) out.push(v);
  try {
    for (const p of views("SBFloatingDockPlatterView")) {
      if (!out.some(x => x.isEqual_(p))) out.push(p);
    }
  } catch (e) {}
  return out;
}

const GRAD = "alaaya.arcdock.gradient";

const EQ_KEY = "alaaya.arcdock.eq";
const OPEN_KEY = "alaaya.arcdock.openbounce";
const NOTIFY_KEY = "alaaya.arcdock.notifypulse";

// View tags for lightweight ArcDock subviews (removed cleanly when pref or tweak turns off)
const TAG_SEARCH  = 88041;
const TAG_CLOCK   = 88042;
const TAG_WEATHER = 88043;
const TAG_BATTERY = 88044;
const TAG_LIBRARY = 88045;
const TAG_BLUR    = 88046;
const TAG_SMART   = 88047;
const WIDGET_TAGS = [TAG_SEARCH, TAG_CLOCK, TAG_WEATHER, TAG_BATTERY, TAG_LIBRARY];
const DOCK_HEIGHT_MAX = 40;
let adAppliedDockHeight = 0;

function cgColor(c) {
  try { return c ? c.CGColor() : null; } catch (e) { return c; }
}

function findTagged(parent, tag) {
  try {
    const subs = parent.subviews() || [];
    for (const s of subs) {
      try { if (Number(s.tag()) === tag) return s; } catch (e) {}
    }
  } catch (e) {}
  return null;
}

function removeTagged(parent, tag) {
  const v = findTagged(parent, tag);
  if (v) try { v.removeFromSuperview(); } catch (e) {}
}

function frameClose(a, b) {
  if (!a || !b || a.length < 4 || b.length < 4) return false;
  for (let i = 0; i < 4; i++) if (Math.abs(a[i] - b[i]) > 0.6) return false;
  return true;
}

// ---- dockHeight: 0 is a no-op. Never recapture a frame we already enlarged. Capped at 40pt. ----
const dockBaseFrames = [];

function getBaseFrame(dock) {
  let entry = dockBaseFrames.find(e => { try { return e.dock.isEqual_(dock); } catch (err) { return false; } });
  const cur = dock.frame();
  if (!entry) {
    entry = { dock, base: cur.slice(), appliedDh: 0, applied: null };
    dockBaseFrames.push(entry);
    if (dockBaseFrames.length > 8) dockBaseFrames.shift();
    return entry;
  }
  const ours = entry.applied && frameClose(cur, entry.applied);
  const base = frameClose(cur, entry.base);
  if (!ours && !base && Math.abs(cur[2] - entry.base[2]) > 2) {
    // SpringBoard changed the dock width (rotation / geometry). Recapture only if this is not our frame.
    entry.base = cur.slice();
    entry.appliedDh = 0;
    entry.applied = null;
  }
  return entry;
}

function applyDockHeight(dock, on) {
  try {
    let want = 0;
    if (on) {
      const raw = Number(pref("dockHeight"));
      if (raw > 0) want = Math.min(DOCK_HEIGHT_MAX, raw);
    }
    const entry = getBaseFrame(dock);
    if (want === 0) {
      if (entry.appliedDh !== 0) {
        const cur = dock.frame();
        if (!frameClose(cur, entry.base)) dock.setFrame_(entry.base);
        entry.appliedDh = 0;
        entry.applied = null;
      }
      adAppliedDockHeight = 0;
      return;
    }
    const b = entry.base;
    const target = [b[0], b[1] - want, b[2], b[3] + want];
    const cur = dock.frame();
    if (!frameClose(cur, target)) dock.setFrame_(target);
    entry.appliedDh = want;
    entry.applied = target.slice();
    adAppliedDockHeight = want;
  } catch (e) { log("ArcDock: dockHeight", e); }
}

let blurAdded = false;
function applyBlur(dock, on) {
  try {
    const want = on && !!pref("blurOn");
    if (!want) {
      if (!blurAdded) return;
      const blur = findTagged(dock, TAG_BLUR);
      if (blur) blur.removeFromSuperview();
      return;
    }
    let blur = findTagged(dock, TAG_BLUR);
    if (!blur) {
      let eff = null;
      try { eff = cls("UIBlurEffect").effectWithStyle_(8); } catch (e) {}
      if (!eff) try { eff = cls("UIBlurEffect").effectWithStyle_(2); } catch (e) {}
      if (!eff) return;
      blur = cls("UIVisualEffectView").alloc().initWithEffect_(eff);
      blur.setTag_(TAG_BLUR);
      blur.setUserInteractionEnabled_(false);
      whenGone(blur, "removeFromSuperview", 0);
      dock.insertSubview_atIndex_(blur, 0);
    }
    blurAdded = true;
    const b = dock.bounds();
    blur.setFrame_(b);
  } catch (e) { log("ArcDock: blur", e); }
}

function removeGradient(dock) {
  try {
    const subs = dock.layer().sublayers() || [];
    for (const s of subs) {
      try { if (String(s.name()) === GRAD) s.removeFromSuperlayer(); } catch (e) {}
    }
  } catch (e) {}
}

function paintGradient(dock) {
  removeGradient(dock);
  try {
    const g = cls("CAGradientLayer").layer();
    g.setName_(GRAD);
    const b = dock.bounds();
    g.setFrame_(b);
    const c1 = hexColor(pref("bgColor"), 0.85);
    const c2 = hexColor(pref("bgColor2"), 0.85);
    const cg = (c) => { try { return c.CGColor(); } catch (e) { return c; } };
    if (c1 && c2) g.setColors_([cg(c1), cg(c2)]);
    g.setStartPoint_([0, 0.5]);
    g.setEndPoint_([1, 0.5]);
    dock.layer().insertSublayer_atIndex_(g, 0);
  } catch (e) { log("ArcDock: gradient", e); }
}

function setPlateAlpha(dock, alpha) {
  for (const p of platesOf(dock)) {
    try {
      whenGone(p, "setAlpha:", 1);
      if (Math.abs(Number(p.alpha()) - alpha) > 0.01) p.setAlpha_(alpha);
    } catch (e) {}
  }
}

function applyLook(dock) {
  try {
    const on = !!pref("enabled");
    applyDockHeight(dock, on);
    const layer = dock.layer();
    const shape = String(pref("shape") || "bar");
    let radius = Number(pref("cornerRadius")) || 0;
    if (on && (shape === "pill" || shape === "shelf") && radius <= 0) {
      const b = dock.bounds();
      radius = Math.max(12, Math.min(b[2], b[3]) / 2);
    }
    if (!on) radius = 0;
    layer.setCornerRadius_(radius);
    if (radius > 0) layer.setMasksToBounds_(true);

    const bg = on ? String(pref("backgroundMode") || "glass") : "glass";
    const plates = platesOf(dock);

    for (const x of [dock].concat(plates)) {
      try {
        if (!x.respondsToSelector_("sbh_hasGlass")) continue;
        whenGone(x, "sbh_applyDockGlass", 0);
        const wantClear = bg === "clear" || bg === "color" || bg === "gradient";
        if (wantClear && x.sbh_hasGlass()) x.sbh_removeGlass();
        else if (!wantClear && !x.sbh_hasGlass()) x.sbh_applyDockGlass();
      } catch (e) {}
    }

    if (bg === "glass") {
      removeGradient(dock);
      setPlateAlpha(dock, 1);
      layer.setBackgroundColor_(null);
    } else if (bg === "clear") {
      removeGradient(dock);
      setPlateAlpha(dock, 0);
      layer.setBackgroundColor_(null);
    } else if (bg === "color") {
      removeGradient(dock);
      setPlateAlpha(dock, 0);
      const c = hexColor(pref("bgColor"), 0.85);
      if (c) {
        layer.setBackgroundColor_(c);
        for (const p of plates) try { p.setBackgroundColor_(c); } catch (e) {}
      }
    } else if (bg === "gradient") {
      setPlateAlpha(dock, 0);
      layer.setBackgroundColor_(null);
      paintGradient(dock);
    } else if (bg === "image") {
      // no image source is exposed by the prefs; fall back to the chosen colour so the control is not a no-op
      removeGradient(dock);
      setPlateAlpha(dock, 0);
      const c = hexColor(pref("bgColor"), 0.85);
      if (c) layer.setBackgroundColor_(c);
    }

    if (on && !!pref("blurOn") && bg !== "clear") {
      setPlateAlpha(dock, bg === "glass" ? 1 : 0.55);
    }
    applyBlur(dock, on);

    if (on && !!pref("shadowOn")) {
      layer.setShadowOpacity_(0.35);
      layer.setShadowRadius_(12);
      layer.setShadowOffset_([0, 4]);
      if (radius > 0) layer.setMasksToBounds_(false);
    } else {
      layer.setShadowOpacity_(0);
    }
  } catch (e) { log("ArcDock: look", e); }
}

function clearDock(dock) { try { dock.layer().removeAnimationForKey_(KEY); } catch (e) {} }

let eqActive = false;
function clearEqualizer() {
  eqActive = false;
  for (const v of dockIcons()) {
    try { v.layer().removeAnimationForKey_(EQ_KEY); } catch (e) {}
  }
}

function applyEqualizer(duration, amplitude) {
  eqActive = true;
  const icons = dockIcons();
  if (!icons.length) return;
  icons.sort((a, b) => {
    try { return a.center()[0] - b.center()[0]; } catch (e) { return 0; }
  });
  const step = duration / Math.max(4, icons.length);
  icons.forEach((v, idx) => {
    try {
      const l = v.layer();
      if (l.animationForKey_(EQ_KEY)) return;
      const anim = cls("CABasicAnimation").animationWithKeyPath_("transform.translation.y");
      anim.setDuration_(Math.max(0.25, duration * 0.75));
      anim.setFromValue_(0);
      anim.setToValue_(-amplitude);
      anim.setAutoreverses_(true);
      anim.setRepeatCount_(1e9);
      anim.setTimeOffset_(idx * step);
      anim.setTimingFunction_(cls("CAMediaTimingFunction").functionWithName_("easeInEaseOut"));
      l.addAnimation_forKey_(anim, EQ_KEY);
    } catch (e) {}
  });
}

function addDock(dock, motion, duration, amplitude) {
  try {
    const layer = dock.layer();
    if (layer.animationForKey_(KEY)) return;                         // already moving
    try { layer.removeAnimationForKey_("alaaya.dockmotion"); } catch (e) {}
    let keyPath = "transform.translation.y", from = 0, to = -amplitude;
    if (motion === "pulse") { keyPath = "transform.scale"; from = 1.0; to = 1.0 + amplitude / 100.0; }
    else if (motion === "wobble") { keyPath = "transform.rotation.z"; from = -amplitude / 100.0; to = amplitude / 100.0; }
    else if (motion === "arc") { keyPath = "transform.rotation.x"; from = -amplitude / 100.0; to = amplitude / 100.0; }
    else if (motion === "slide") { keyPath = "transform.translation.x"; from = -amplitude; to = amplitude; }
    else if (motion === "bounce") { keyPath = "transform.translation.y"; from = 0; to = -amplitude; }
    else if (motion === "parallax") { keyPath = "transform.translation.x"; from = -amplitude; to = amplitude; }
    if (motion === "arc") {
      try { layer.setSublayerTransform_([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / 600, 0, 0, 0, 1]); } catch (e) {}
    }
    let anim;
    if (motion === "bounce") {
      anim = cls("CAKeyframeAnimation").animationWithKeyPath_("transform.translation.y");
      anim.setValues_([0, -amplitude, 0, -amplitude * 0.45, 0]);
      anim.setDuration_(duration);
    } else {
      anim = cls("CABasicAnimation").animationWithKeyPath_(keyPath);
      anim.setDuration_(motion === "parallax" ? duration * 1.6 : duration);
      anim.setFromValue_(from);
      anim.setToValue_(motion === "parallax" ? amplitude * 0.45 : to);
      if (motion === "parallax") anim.setFromValue_(-amplitude * 0.45);
      anim.setAutoreverses_(true);
    }
    anim.setRepeatCount_(1e9);
    anim.setTimingFunction_(cls("CAMediaTimingFunction").functionWithName_("easeInEaseOut"));
    layer.addAnimation_forKey_(anim, KEY);
    log("ArcDock:", motion, "duration", duration, "amplitude", amplitude, "on", String(dock.class()));
  } catch (e) { log("ArcDock: add", e); }
}

// ---- tintIcons (accent tint + subtle glow using ArcDock bgColor) ----
let iconsTinted = false;

function applyTintIcons() {
  const want = !!pref("enabled") && !!pref("tintIcons");
  if (!want && !iconsTinted) return;
  const c = want ? hexColor(pref("bgColor"), 1.0) : null;
  const cg = c ? cgColor(c) : null;
  for (const v of dockIcons()) {
    try {
      if (want && c) {
        v.setTintColor_(c);
        const l = v.layer();
        if (cg) l.setShadowColor_(cg);
        l.setShadowOpacity_(0.45);
        l.setShadowRadius_(6);
        l.setShadowOffset_([0, 0]);
      } else {
        v.setTintColor_(null);
        v.layer().setShadowOpacity_(0);
      }
    } catch (e) {}
  }
  iconsTinted = want;
}

// ---- Dock Widgets (showSearch, showClock, showWeather, showBattery, appLibraryButton) ----
function formatClock() {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return hh + ":" + mm;
}

function readBatteryInfo() {
  try {
    const dev = cls("UIDevice").currentDevice();
    if (!dev) return { text: "--%", color: [1, 1, 1, 0.35] };
    try { dev.setBatteryMonitoringEnabled_(true); } catch (e) {}
    const lvl = Number(dev.batteryLevel());
    const st = Number(dev.batteryState());
    if (!(lvl >= 0)) return { text: "--%", color: [1, 1, 1, 0.35] };
    const pct = Math.round(lvl * 100);
    const charging = st === 2 || st === 3;
    const text = (charging ? "⚡" : "") + pct + "%";
    const color = charging ? [0.25, 0.85, 0.45, 0.9]
      : pct >= 50 ? [0.25, 0.85, 0.45, 0.85]
      : pct >= 20 ? [0.98, 0.78, 0.2, 0.9]
      : [0.96, 0.28, 0.28, 0.95];
    return { text, color };
  } catch (e) {
    return { text: "--%", color: [1, 1, 1, 0.35] };
  }
}

function ensurePill(dock, tag) {
  let lbl = findTagged(dock, tag);
  if (!lbl) {
    lbl = cls("UILabel").alloc().initWithFrame_([0, 2, 64, 18]);
    lbl.setTag_(tag);
    lbl.setTextAlignment_(1);
    lbl.setUserInteractionEnabled_(false);
    try { lbl.setFont_(cls("UIFont").boldSystemFontOfSize_(10)); } catch (e) {}
    try { lbl.setTextColor_(cls("UIColor").whiteColor()); } catch (e) {}
    try { lbl.setBackgroundColor_(cls("UIColor").colorWithRed_green_blue_alpha_(0.08, 0.08, 0.1, 0.55)); } catch (e) {}
    try {
      const l = lbl.layer();
      l.setCornerRadius_(9);
      l.setMasksToBounds_(true);
      l.setBorderWidth_(1);
      const bc = cls("UIColor").colorWithRed_green_blue_alpha_(1, 1, 1, 0.22);
      if (bc) l.setBorderColor_(cgColor(bc));
    } catch (e) {}
    whenGone(lbl, "removeFromSuperview", 0);
    dock.addSubview_(lbl);
  }
  return lbl;
}

let widgetsAdded = false;
function applyWidgets() {
  const on = !!pref("enabled");
  const wantSearch  = on && !!pref("showSearch");
  const wantClock   = on && !!pref("showClock");
  const wantWeather = on && !!pref("showWeather");
  const wantBattery = on && !!pref("showBattery");
  const wantLibrary = on && !!pref("appLibraryButton");
  const any = wantSearch || wantClock || wantWeather || wantBattery || wantLibrary;

  const clockText = wantClock ? formatClock() : "";
  const batInfo = wantBattery ? readBatteryInfo() : null;

  if (!any && !widgetsAdded) return;
  if (any) widgetsAdded = true;
  for (const dock of docks()) {
    try {
      if (!any) {
        for (const t of WIDGET_TAGS) removeTagged(dock, t);
        continue;
      }
      widgetsAdded = true;
      const specs = [];
      if (wantSearch)  specs.push({ tag: TAG_SEARCH,  text: "⌕ Search", w: 66, border: null });
      else removeTagged(dock, TAG_SEARCH);
      if (wantClock)   specs.push({ tag: TAG_CLOCK,   text: clockText,  w: 48, border: null });
      else removeTagged(dock, TAG_CLOCK);
      if (wantWeather) specs.push({ tag: TAG_WEATHER, text: "☀ --°",    w: 50, border: null });
      else removeTagged(dock, TAG_WEATHER);
      if (wantBattery) specs.push({ tag: TAG_BATTERY, text: batInfo.text, w: 50, border: batInfo.color });
      else removeTagged(dock, TAG_BATTERY);
      if (wantLibrary) specs.push({ tag: TAG_LIBRARY, text: "⊞ Lib",    w: 50, border: null });
      else removeTagged(dock, TAG_LIBRARY);

      const b = dock.bounds();
      const dw = b[2] || 320;
      const gap = 6;
      const totalW = specs.reduce((acc, s) => acc + s.w, 0) + gap * Math.max(0, specs.length - 1);
      let x = Math.max(8, (dw - totalW) / 2);
      for (const s of specs) {
        const lbl = ensurePill(dock, s.tag);
        lbl.setText_(s.text);
        lbl.setFrame_([x, 2, s.w, 18]);
        if (s.border) {
          try {
            const bc = cls("UIColor").colorWithRed_green_blue_alpha_(s.border[0], s.border[1], s.border[2], s.border[3]);
            if (bc) { lbl.layer().setBorderColor_(cgColor(bc)); lbl.layer().setBorderWidth_(1.5); }
          } catch (e) {}
        }
        try { dock.bringSubviewToFront_(lbl); } catch (e) {}
        x += s.w + gap;
      }
    } catch (e) { log("ArcDock: widgets", e); }
  }
  if (!any) widgetsAdded = false;
}

function flashPill(pill) {
  try {
    pill.setAlpha_(0.4);
    after(0.18, () => { try { pill.setAlpha_(1); } catch (e) {} });
  } catch (e) {}
}

function openSpotlight() {
  try {
    const ic = cls("SBIconController") && cls("SBIconController").sharedInstance();
    const candidates = [];
    if (ic) {
      candidates.push(ic);
      try { if (ic.respondsToSelector_("iconManager")) candidates.push(ic.iconManager()); } catch (e) {}
      try { if (ic.respondsToSelector_("_rootFolderController")) candidates.push(ic._rootFolderController()); } catch (e) {}
      try {
        const im = ic.respondsToSelector_("iconManager") ? ic.iconManager() : null;
        if (im && im.respondsToSelector_("rootFolderController")) candidates.push(im.rootFolderController());
      } catch (e) {}
    }
    const sels = [
      ["presentSpotlightAnimated:", true],
      ["presentSpotlight:", true],
      ["showSpotlightAnimated:", true],
      ["presentSpotlight", null],
      ["presentSearchAnimated:", true],
    ];
    for (const obj of candidates) {
      if (!obj) continue;
      for (const [sel, arg] of sels) {
        try {
          if (obj.respondsToSelector_(sel)) {
            if (arg === null) obj.call(sel); else obj.call(sel, arg);
            log("ArcDock: showSearch ->", sel);
            return true;
          }
        } catch (e) {}
      }
    }
    log("ArcDock: showSearch tap (no Spotlight selector exposed on this iOS build)");
  } catch (e) { log("ArcDock: showSearch error", e); }
  return false;
}

function openAppLibrary() {
  try {
    const ic = cls("SBIconController") && cls("SBIconController").sharedInstance();
    if (!ic) return false;
    const sels = [
      ["presentLibraryOverlayAnimated:", true],
      ["presentAppLibraryAnimated:", true],
      ["presentLibraryAnimated:", true],
      ["openAppLibrary:", true],
    ];
    for (const [sel, arg] of sels) {
      try {
        if (ic.respondsToSelector_(sel)) { ic.call(sel, arg); log("ArcDock: appLibrary ->", sel); return true; }
      } catch (e) {}
    }
    // Fallback: scroll rootFolderController to trailing App Library page
    let rfc = null;
    try {
      const im = ic.respondsToSelector_("iconManager") ? ic.iconManager() : null;
      if (im && im.respondsToSelector_("rootFolderController")) rfc = im.rootFolderController();
    } catch (e) {}
    if (!rfc) try { if (ic.respondsToSelector_("_rootFolderController")) rfc = ic._rootFolderController(); } catch (e) {}
    if (rfc) {
      try {
        if (rfc.respondsToSelector_("trailingCustomViewPageIndex") && rfc.respondsToSelector_("setCurrentPageIndex:animated:")) {
          const idx = rfc.trailingCustomViewPageIndex();
          rfc.call("setCurrentPageIndex:animated:", idx, true);
          log("ArcDock: appLibrary -> trailingCustomViewPageIndex", idx);
          return true;
        }
      } catch (e) {}
      try {
        if (rfc.respondsToSelector_("maximumPageIndex") && rfc.respondsToSelector_("setCurrentPageIndex:animated:")) {
          const idx = rfc.maximumPageIndex();
          rfc.call("setCurrentPageIndex:animated:", idx, true);
          log("ArcDock: appLibrary -> maximumPageIndex", idx);
          return true;
        }
      } catch (e) {}
    }
    log("ArcDock: appLibrary tap (no App Library selector exposed on this iOS build)");
  } catch (e) { log("ArcDock: appLibrary error", e); }
  return false;
}

function pointInRect(pt, r) {
  return pt && r && pt[0] >= r[0] - 6 && pt[0] <= r[0] + r[2] + 6 && pt[1] >= r[1] - 6 && pt[1] <= r[1] + r[3] + 6;
}

function handleDockTap(view, touches) {
  if (!pref("enabled")) return;
  try {
    const touch = touches && touches.anyObject();
    if (!touch) return;
    // Walk up to SBDockView / SBFloatingDockView
    let dock = view;
    for (let i = 0; i < 6 && dock; i++) {
      const cn = String(dock.class());
      if (cn.indexOf("DockView") >= 0) break;
      dock = dock.superview();
    }
    if (!dock) return;
    const pt = touch.locationInView_(dock);
    const sPill = pref("showSearch") ? findTagged(dock, TAG_SEARCH) : null;
    if (sPill && pointInRect(pt, sPill.frame())) {
      flashPill(sPill);
      openSpotlight();
      return;
    }
    const lPill = pref("appLibraryButton") ? findTagged(dock, TAG_LIBRARY) : null;
    if (lPill && pointInRect(pt, lPill.frame())) {
      flashPill(lPill);
      openAppLibrary();
    }
  } catch (e) {}
}

// ---- Auto-hide (autoHide, hideWithKeyboard, hideInGames) ----
const IDLE_MS = 8000;
let lastTouchMs = Date.now();
let visHidden = false;

function wakeDock() {
  lastTouchMs = Date.now();
  if (visHidden) {
    visHidden = false;
    for (const dock of docks()) try { dock.setAlpha_(1); } catch (e) {}
  }
}

function isKeyboardVisible() {
  for (const name of ["UIRemoteKeyboardWindow", "UIInputSetHostView", "UIKeyboardImpl"]) {
    try {
      for (const v of views(name)) {
        if (v.isHidden()) continue;
        if (Number(v.alpha()) <= 0.01) continue;
        const b = v.bounds();
        if (b && b[3] > 50) return true;
      }
    } catch (e) {}
  }
  return false;
}

const GAME_RE = /game|supercell|rovio|roblox|minecraft|pubg|tencent.ig|activision|ea.|zynga|king.|niantic|mihoyo|hoyoverse|epicgames|mojang|brawlstars|clash|genshin|fortnite|callofduty|candycrush|subway|amongus|chess/i;

function isGameFrontmost() {
  try {
    const sb = cls("SpringBoard") && cls("SpringBoard").sharedApplication();
    if (!sb || !sb.respondsToSelector_("_accessibilityFrontMostApplication")) return false;
    const app = sb._accessibilityFrontMostApplication();
    if (!app) return false;
    try {
      const info = app.respondsToSelector_("info") ? app.info() : null;
      if (info && info.respondsToSelector_("genre") && /game/i.test(String(info.genre() || ""))) return true;
    } catch (e) {}
    const bid = app.respondsToSelector_("bundleIdentifier") ? String(app.bundleIdentifier() || "") : "";
    return !!bid && GAME_RE.test(bid);
  } catch (e) { return false; }
}

function applyVisibility() {
  const on = !!pref("enabled");
  const wantsHide = on && (!!pref("autoHide") || !!pref("hideWithKeyboard") || !!pref("hideInGames"));
  if (!wantsHide && !visHidden) return;
  if (!on) {
    if (visHidden) {
      visHidden = false;
      for (const dock of docks()) try { dock.setAlpha_(1); } catch (e) {}
    }
    return;
  }
  const kb = !!pref("hideWithKeyboard") && isKeyboardVisible();
  const gm = !!pref("hideInGames") && isGameFrontmost();
  const idle = !!pref("autoHide") && (Date.now() - lastTouchMs > IDLE_MS);
  if (kb || gm) {
    visHidden = true;
    for (const dock of docks()) try { if (Number(dock.alpha()) > 0.01) dock.setAlpha_(0); } catch (e) {}
  } else if (idle) {
    // Keep 0.02 alpha so UIKit still delivers touches to wake the dock back up
    visHidden = true;
    for (const dock of docks()) try { if (Number(dock.alpha()) > 0.05) dock.setAlpha_(0.02); } catch (e) {}
  } else if (visHidden) {
    visHidden = false;
    for (const dock of docks()) try { dock.setAlpha_(1); } catch (e) {}
  }
}

// ---- Smart Dock (smartOn, recentApps, timeSuggestions) ----
const recentAppsMap = {};

function iconBundleId(iconView) {
  try {
    const ic = iconView.icon();
    if (!ic) return "";
    if (ic.respondsToSelector_("applicationBundleID")) {
      const id = ic.applicationBundleID();
      if (id) return String(id);
    }
    if (ic.respondsToSelector_("leafIdentifier")) {
      const id = ic.leafIdentifier();
      if (id) return String(id);
    }
  } catch (e) {}
  return "";
}

function recordAppLaunch(iconView) {
  const bid = iconBundleId(iconView);
  if (!bid) return;
  const cur = recentAppsMap[bid] || { count: 0, lastMs: 0 };
  cur.count += 1;
  cur.lastMs = Date.now();
  recentAppsMap[bid] = cur;
}

function timeOfDayScore(bid) {
  const h = new Date().getHours();
  const s = bid.toLowerCase();
  if (h >= 6 && h < 11) {
    if (/mail|calendar|weather|clock|news|notes|reminders/.test(s)) return 3;
  } else if (h >= 11 && h < 18) {
    if (/mobilephone|mobilesms|safari|whatsapp|telegram|slack|teams|notes|maps|mail/.test(s)) return 3;
  } else {
    if (/music|youtube|netflix|spotify|photos|camera|podcasts|tv|instagram|tiktok|twitter|x.|game/.test(s)) return 3;
  }
  return 0;
}

let smartAdded = false;
function applySmartDock() {
  const on = !!pref("enabled");
  const smart = on && !!pref("smartOn");
  const useRecents = smart && !!pref("recentApps");
  const useTime = smart && !!pref("timeSuggestions");
  if ((!smart || (!useRecents && !useTime)) && !smartAdded) return;
  const icons = dockIcons();
  if (!smart || (!useRecents && !useTime)) {
    for (const v of icons) removeTagged(v, TAG_SMART);
    smartAdded = false;
    return;
  }
  smartAdded = true;
  const scored = icons.map(v => {
    const bid = iconBundleId(v);
    let score = 0;
    if (useRecents && bid && recentAppsMap[bid]) {
      const rec = recentAppsMap[bid];
      const recency = Math.max(0, 1 - (Date.now() - rec.lastMs) / (3600 * 1000));
      score += rec.count * 2 + recency * 3;
    }
    if (useTime && bid) score += timeOfDayScore(bid);
    return { v, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const winners = scored.filter(x => x.score > 0).slice(0, 2);
  for (const item of scored) {
    const isTop = winners.some(w => w.v.isEqual_(item.v));
    if (!isTop) {
      removeTagged(item.v, TAG_SMART);
      continue;
    }
    let dot = findTagged(item.v, TAG_SMART);
    if (!dot) {
      dot = cls("UIView").alloc().initWithFrame_([0, 0, 6, 6]);
      dot.setTag_(TAG_SMART);
      dot.setUserInteractionEnabled_(false);
      try { dot.setBackgroundColor_(cls("UIColor").colorWithRed_green_blue_alpha_(0.22, 0.78, 1.0, 0.95)); } catch (e) {}
      try { dot.layer().setCornerRadius_(3); } catch (e) {}
      whenGone(dot, "removeFromSuperview", 0);
      item.v.addSubview_(dot);
    }
    try {
      const b = item.v.bounds();
      dot.setFrame_([(b[2] - 6) / 2, -2, 6, 6]);
    } catch (e) {}
  }
}

// ---- One-shot icon animations (bounceOnOpen, pulseOnNotify) ----
function triggerOpenBounce(iconView) {
  try {
    const l = iconView.layer();
    l.removeAnimationForKey_(OPEN_KEY);
    const anim = cls("CAKeyframeAnimation").animationWithKeyPath_("transform.scale");
    anim.setValues_([1.0, 1.28, 0.92, 1.08, 1.0]);
    anim.setDuration_(0.42);
    anim.setTimingFunction_(cls("CAMediaTimingFunction").functionWithName_("easeInEaseOut"));
    l.addAnimation_forKey_(anim, OPEN_KEY);
  } catch (e) {}
}

function triggerNotifyPulse(iconView) {
  try {
    const l = iconView.layer();
    l.removeAnimationForKey_(NOTIFY_KEY);
    const anim = cls("CAKeyframeAnimation").animationWithKeyPath_("transform.scale");
    anim.setValues_([1.0, 1.18, 0.96, 1.12, 1.0]);
    anim.setDuration_(0.55);
    anim.setRepeatCount_(2);
    anim.setTimingFunction_(cls("CAMediaTimingFunction").functionWithName_("easeInEaseOut"));
    l.addAnimation_forKey_(anim, NOTIFY_KEY);
  } catch (e) {}
}

// ---- Hooks for touches, auto-hide wake, app launch, and notifications ----
// Installed only after one of the features that needs them is turned on.
let featureHooksInstalled = false;
function featureHooksWanted() {
  if (!pref("enabled")) return false;
  return !!(pref("showSearch") || pref("appLibraryButton") || pref("autoHide") || pref("hideWithKeyboard") || pref("hideInGames") || pref("bounceOnOpen") || pref("pulseOnNotify") || (pref("smartOn") && (pref("recentApps") || pref("timeSuggestions"))));
}
function ensureFeatureHooks() {
  if (featureHooksInstalled || !featureHooksWanted()) return;
  featureHooksInstalled = true;
try {
  hook("SBDockView", "touchesBegan:withEvent:", (self, orig, touches, ev) => {
    if (pref("enabled") && (pref("autoHide") || pref("hideWithKeyboard") || pref("hideInGames"))) wakeDock();
    return orig();
  });
} catch (e) { log("ArcDock: hook SBDockView touchesBegan", e); }

try {
  hook("SBDockView", "touchesEnded:withEvent:", (self, orig, touches, ev) => {
    wakeDock();
    handleDockTap(self, touches);
    return orig();
  });
} catch (e) { log("ArcDock: hook SBDockView touchesEnded", e); }

try {
  hook("SBIconListView", "touchesBegan:withEvent:", (self, orig, touches, ev) => {
    if (adIsDock(self)) wakeDock();
    return orig();
  });
} catch (e) {}

try {
  hook("SBIconListView", "touchesEnded:withEvent:", (self, orig, touches, ev) => {
    if (adIsDock(self)) { wakeDock(); handleDockTap(self, touches); }
    return orig();
  });
} catch (e) {}

try {
  hook("SBRootFolderView", "scrollViewDidScroll:", (self, orig, sv) => {
    if (visHidden) wakeDock();
    return orig();
  });
} catch (e) {}

for (const clsName of ["SBIconController", "SBHIconManager"]) {
  try {
    hook(clsName, "iconTapped:", (self, orig, iconView) => {
      wakeDock();
      try {
        if (iconView) {
          if (pref("enabled") && pref("smartOn") && (pref("recentApps") || pref("timeSuggestions"))) recordAppLaunch(iconView);
          if (pref("enabled") && pref("bounceOnOpen")) triggerOpenBounce(iconView);
        }
      } catch (e) {}
      return orig();
    });
  } catch (e) {}
}

try {
  hook("NCNotificationDispatcher", "postNotificationWithRequest:", (self, orig, req) => {
    const r = orig();
    try {
      if (pref("enabled") && pref("pulseOnNotify") && req && req.respondsToSelector_("sectionIdentifier")) {
        const sid = String(req.sectionIdentifier() || "");
        if (sid) {
          for (const v of dockIcons()) {
            if (iconBundleId(v) === sid) triggerNotifyPulse(v);
          }
        }
      }
    } catch (e) {}
    return r;
  });
} catch (e) {}

try {
  hook("SBIconView", "_updateAccessoryViewWithAnimation:", (self, orig, animated) => {
    const r = orig();
    try {
      if (pref("enabled") && pref("pulseOnNotify") && animated) {
        const inDock = dockIcons().some(v => v.isEqual_(self));
        if (inDock) triggerNotifyPulse(self);
      }
    } catch (e) {}
    return r;
  });
} catch (e) {}

}

let applied = "";

function apply() {
  const on = !!pref("enabled");
  const motion = String(pref("motion") || "bob");
  const duration = Number(pref("duration")) || 0.9;
  const amplitude = Number(pref("amplitude")) || 8;
  const sig = (on ? "1" : "0") + "|" + motion + "|" + duration + "|" + amplitude;
  const changed = sig !== applied;
  applied = sig;
  for (const dock of docks()) {
    applyLook(dock);
    if (changed) clearDock(dock);
    if (!on || motion === "off" || motion === "equalizer") {
      clearDock(dock);
      continue;
    }
    if (changed || !dock.layer().animationForKey_(KEY)) addDock(dock, motion, duration, amplitude);
  }
  if (on && motion === "equalizer") applyEqualizer(duration, amplitude);
  else if (eqActive) clearEqualizer();

  applyLabels();
  applyDots();
  applyTintIcons();
  applyWidgets();
  applySmartDock();
  applyVisibility();
  ensureFeatureHooks();
  try { if (adOn || !!pref("enabled")) adUpdate(); } catch (e) {}
}

function dockIcons() {
  const out = [];
  for (const dock of docks()) {
    for (const v of descendants(dock)) {
      try { if (v.isKindOfClass_("SBIconView")) out.push(v); } catch (e) {}
    }
  }
  return out;
}
function applyLabels() {
  const hide = !!pref("enabled") && !!pref("hideLabels");
  if (hide) {
    for (const v of dockIcons()) try { v.setIconLabelAlpha_(0); } catch (e) {}
  } else if (labelHidden) {
    for (const v of dockIcons()) try { v.setIconLabelAlpha_(1); } catch (e) {}
  }
  labelHidden = hide;
}
function applyDots() {
  const hide = !!pref("enabled") && !!pref("hidePageDots");
  if (hide === dotsHidden) return;
  dotsHidden = hide;
  for (const d of views("SBIconListPageControl")) { try { whenGone(d, "setHidden:", 0); d.setHidden_(hide); } catch (e) {} }
}

let active = true;
let labelHidden = false, dotsHidden = false;
apply();
onPrefs(apply);
onSwitch(state => { active = state; applied = ""; apply(); });
every(2, () => { if (active) apply(); });      // a dock that was made later


// ---- more than four icons in the dock (4..10) ----
// The method DockPlus (Lober26) uses: the list's layout numbers (portrait/landscape, the active and the
// provider's configuration), the model's grid size and the list's visible ranges; SpringBoard lays the
// dock out itself after that. Icon views are scaled to the dock's width. Nothing is saved.
const AD_MAX = 10;
let adOn = true, adStates = [], adNextScan = 0, adScaled = [];

function adIsDock(list) {
  try { const l = String(list.iconLocation()); return l === 'SBIconLocationDock' || l === 'SBIconLocationFloatingDock'; } catch (e) { return false; }
}
function adAxis(pair) {
  if (!Array.isArray(pair) || pair.length !== 2) return -1;
  return pair.findIndex((n, i) => Number.isInteger(n) && n >= 4 && n <= AD_MAX && pair[1 - i] === 1);
}
function adConfigs(list) {
  const out = [list.layout().layoutConfiguration()];
  if (list.respondsToSelector_('layoutProvider')) {
    const p = list.layoutProvider();
    if (p && p.respondsToSelector_('layoutForIconLocation:')) {
      const s = p.layoutForIconLocation_(list.iconLocation());
      const c = s && s.layoutConfiguration();
      if (c) out.push(c);
    }
  }
  return out;
}
function adDockIsVertical(w, h) {
  // dockHeight grows the dock. Do not treat that extra height as a vertical dock,
  // which would put the icons into one column (the "rows" overlap).
  if (h > w && adAppliedDockHeight > 0 && (h - adAppliedDockHeight) <= w) return false;
  return h > w;
}
function adRelayout(list, n) {
  if (list.respondsToSelector_('setVisibleColumnRange:visibleRowRange:')) {
    const b = list.bounds(), w = b[2], h = b[3];
    if (w > 0 && h > 0) {
      const vertical = adDockIsVertical(w, h);
      list.setVisibleColumnRange_visibleRowRange_([0, vertical ? 1 : n], [0, vertical ? n : 1]);
    }
  }
  list.setIconsNeedLayout();
  list.layoutIconsNow();
}
function adResize(state, target) {
  const list = state.list, model = list.model(), cfgs = adConfigs(list);
  const grid = model.gridSize(), i = adAxis(grid);
  if (i < 0 || grid[i] !== model.maxNumberOfIcons()) throw Error('unsupported model grid ' + JSON.stringify(grid));
  if (grid[i] !== 4 && grid[i] !== state.last && grid[i] !== target) throw Error('another dock configuration is active');
  const changes = [];
  for (const cfg of cfgs) for (const o of ['Portrait', 'Landscape']) {
    const a = cfg.call('numberOf' + o + 'Columns'), b = cfg.call('numberOf' + o + 'Rows'), pair = [a, b];
    const j = adAxis(pair);
    if (o === 'Landscape' && a === 0 && b === 0) continue;
    if (j < 0) throw Error('unsupported ' + o + ' ' + a + 'x' + b);
    if (pair[j] !== 4 && pair[j] !== state.last && pair[j] !== target) throw Error('another dock layout is active');
    if (pair[j] !== target) changes.push([cfg, o + (j ? 'Rows' : 'Columns'), pair[j]]);
  }
  if (grid[i] === target && !changes.length) {
    state.model = model;
    if (state.ranged !== target) { adRelayout(list, target); state.ranged = target; log('ArcDock icons: relayout at ' + target); }
    return;
  }
  if (grid[i] !== target && !model.respondsToSelector_('setGridSize:')) throw Error('setGridSize: unavailable');
  if (target < grid[i]) {
    const used = model.respondsToSelector_('numberOfIcons') ? model.numberOfIcons() : list.icons().length;
    if (!Number.isInteger(used) || used > target) throw Error('remove extra icons before reducing to ' + target);
  }
  const undo = [];
  try {
    for (const [cfg, key, old] of changes) {
      if (cfg.call('numberOf' + key) === target) continue;
      undo.push(() => cfg.call('setNumberOf' + key + ':', old));
      cfg.call('setNumberOf' + key + ':', target);
      if (cfg.call('numberOf' + key) !== target) throw Error('layout unchanged');
    }
    if (grid[i] !== target) {
      const g2 = grid.slice(); g2[i] = target;
      undo.push(() => model.setGridSize_(grid));
      model.setGridSize_(g2);
      if (model.maxNumberOfIcons() !== target) throw Error('capacity unchanged');
    }
    adRelayout(list, target);
    if (model.maxNumberOfIcons() !== target) throw Error('capacity reset after layout');
    state.last = target; state.model = model; state.ranged = target;
    log('ArcDock icons: capacity=' + target + ' configs=' + cfgs.length);
  } catch (e) {
    for (const r of undo.reverse()) try { r(); } catch (err) {}
    if (undo.length) try { adRelayout(list, grid[i]); } catch (err) {}
    throw e;
  }
}
function adTransformMatches(t, s) {
  return t.length === 6 && t.every((v, i) => Math.abs(v - ((i === 0 || i === 3) ? s : 0)) < 0.0001);
}
// how the icons sit in the dock for a shape: [rotation (rad), dx, dy, scaleMul]
function shapeAt(shape, deg, i, n) {
  const half = (n - 1) / 2, u = half ? (i - half) / half : 0;
  const rad = deg * Math.PI / 180;
  if (shape === 'arc') return [u * rad, 0, -Math.abs(u) * deg * 1.6, 1];
  if (shape === 'fan') return [u * rad * 1.8, 0, -(1 - Math.abs(u)) * deg * 0.8, 1];
  if (shape === 'radial') { const a = u * rad * 2; return [a, Math.sin(a) * deg * 3, -(1 - Math.cos(a)) * deg * 3, 1]; }
  if (shape === 'stack3d') return [u * rad * 1.5, 0, -(1 - Math.abs(u)) * 14, 0.92];
  if (shape === 'grid25') return [0, 0, (i % 2) ? 16 : -16, 0.86];
  return [0, 0, 0, 1];
}
function adPlace(view, s, rot, dx, dy) {
  const c = Math.cos(rot), sn = Math.sin(rot);
  view.setTransform_([s * c, s * sn, -s * sn, s * c, dx, dy]);
}
function adFit(list, n, next) {
  const b = list.bounds(), w = b[2], h = b[3], vertical = adDockIsVertical(w, h);
  if (!(w > 0 && h > 0)) return;
  const icons = list.subviews().filter(v => v.isKindOfClass_('SBIconView'));
  if (!icons.length) return;
  const centers = icons.map(v => v.center()[vertical ? 1 : 0]).sort((x, y) => x - y);
  let pitch = Math.max(w, h) / Math.max(n, icons.length);
  for (let i = 1; i < centers.length; i++) pitch = Math.min(pitch, centers[i] - centers[i - 1]);
  if (!(pitch > 4)) return;
  const cap = Math.max(1, Math.min(1.2, Number(pref('iconScale')) || 1));
  const shape = String(pref('shape') || 'bar');
  const deg = Number(pref('arcDeg')) || 6;
  const order = icons.slice().sort((x, y) => x.center()[vertical ? 1 : 0] - y.center()[vertical ? 1 : 0]);
  order.forEach((view, idx) => {
    const vb = view.bounds(), vw = vb[2], vh = vb[3];
    const sp = shapeAt(shape, deg, idx, order.length);
    const s = Math.min(cap, (pitch - 4) / (vertical ? vh : vw), Math.min(w, h) / (vertical ? vw : vh)) * sp[3];
    if (!(s > 0)) return;
    const old = adScaled.find(e => e.view.isEqual_(view));
    const t = view.transform();
    const same = (arr) => t.length === 6 && arr && t.every((v, k) => Math.abs(v - arr[k]) < 0.0001);
    if (!adTransformMatches(t, 1) && !(old && same(old.t))) return;
    const c = Math.cos(sp[0]), sn = Math.sin(sp[0]);
    const nt = [s * c, s * sn, -s * sn, s * c, sp[1], sp[2]];
    adPlace(view, s, sp[0], sp[1], sp[2]);
    next.push({ view, t: nt });
  });
}
function adScan() {
  const found = [];
  let lists = [];
  try { lists = views('SBIconListView'); } catch (e) { log('ArcDock icons: scan ' + e); }
  for (const list of lists) try {
    if (!adIsDock(list) || !list.window()) continue;
    found.push(adStates.find(s => s.list.isEqual_(list)) || { list, last: 4 });
  } catch (e) {}
  if (!found.length) log('ArcDock icons: dock list not found (' + lists.length + ' lists)');
  return found;
}
function adUpdate() {
  const now = Date.now(), next = [];
  const enabled = !!pref('enabled');
  if ((adOn || enabled) && now >= adNextScan) { adStates = adScan(); adNextScan = now + 30000; }
  const want = Math.min(AD_MAX, Math.max(4, Math.round(Number(pref('icons')) || 10)));
  for (const st of adStates) try {
    if (adOn && !st.list.window()) { adNextScan = 0; continue; }
    adResize(st, adOn ? want : 4);
    if (adOn || enabled) adFit(st.list, want, next);
  } catch (e) { log('ArcDock icons: ' + e); }
  for (const e of adScaled) try {
    if (next.some(n => { try { return n.view.isEqual_(e.view); } catch (err) { return false; } })) continue;
    const t = e.view.transform();
    if (t.length === 6 && e.t && t.every((v, k) => Math.abs(v - e.t[k]) < 0.0001)) e.view.setTransform_([1, 0, 0, 1, 0, 0]);
  } catch (err) {}
  adScaled = next;
}
function adCopy(source, orig) {
  const copy = orig();
  if (!adOn || !copy) return copy;
  try {
    const owner = adStates.find(s => s.last > 4 && s.model && s.model.isEqual_(source));
    if (!owner || copy.isEqual_(source) || copy.maxNumberOfIcons() !== 4) return copy;
    const grid = copy.gridSize(), i = adAxis(grid);
    if (i >= 0 && grid[i] === 4 && source.maxNumberOfIcons() === owner.last && copy.respondsToSelector_('setGridSize:')) {
      const g2 = grid.slice(); g2[i] = owner.last;
      copy.setGridSize_(g2);
    }
  } catch (e) {}
  return copy;
}
try { hook('SBIconListModel', 'copyWithZone:', adCopy); } catch (e) { log('ArcDock icons: hook ' + e); }
function adConfigure() { adOn = !!pref('iconsOn') && !!pref('enabled'); adNextScan = 0; adUpdate(); }
onPrefs(adConfigure);
onSwitch(on => { adOn = on && !!pref('iconsOn'); adNextScan = 0; adUpdate(); });
every(3, () => { if (adOn || !!pref('enabled')) adUpdate(); });
adOn = !!pref('iconsOn') && !!pref('enabled');
adUpdate();
