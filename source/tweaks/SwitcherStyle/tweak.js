// SwitcherStyle 1.7 - ten looks for the App Switcher cards (from the SwitcherStyle preview pack).
// 1.6 found the real cards on iOS 27 (SBReusableSnapshotItemContainer, SBAppSwitcherPageView) and set
// radius/rim on their layers, but NOTHING changed on screen: the snapshot picture covers the container.
// 1.7 draws the look itself: a UIView "ring" laid over each card (corner radius, accent rim, surface
// tint), kept on top by the 1 s ticker. Close All: 1.6 killed=0 - now it probes which kill selectors
// exist and logs their errors.

const SS_STYLES = {
  atelier:  { radius: 22, surface: "FAF8F3", accent: "6A7152", bg: "E7E2D8", rim: 1.5, shadow: 0.30 },
  noir:     { radius: 16, surface: "252B28", accent: "CEB77F", bg: "161918", rim: 1.0, shadow: 0.45 },
  glass:    { radius: 28, surface: "EFFAFFD0", accent: "356E80", bg: "CCE3EA", rim: 1.25, shadow: 0.18 },
  folio:    { radius: 3,  surface: "FFFCF4", accent: "AD482D", bg: "ECE9DF", rim: 2.0, shadow: 0.35 },
  orbit:    { radius: 32, surface: "394358", accent: "E9BC7B", bg: "252C3A", rim: 1.25, shadow: 0.40 },
  bloom:    { radius: 42, surface: "FFF1E8", accent: "9D4C67", bg: "E9D7D2", rim: 1.5, shadow: 0.25 },
  terminal: { radius: 0,  surface: "1E3027", accent: "B0D982", bg: "13221D", rim: 2.0, shadow: 0.0 },
  cobalt:   { radius: 8,  surface: "EFEFE7", accent: "E3EF85", bg: "183DCC", rim: 2.0, shadow: 0.30 },
  clay:     { radius: 34, surface: "EDD5B8", accent: "5A4734", bg: "B66F50", rim: 1.0, shadow: 0.35 },
  outline:  { radius: 14, surface: "F5F5ED", accent: "1A6264", bg: "F5F5ED", rim: 2.5, shadow: 0.0 },
};

const SS_CARD_CLASSES = [
  "SBReusableSnapshotItemContainer", "SBAppSwitcherPageView", "SBFluidSwitcherItemContainer",
  "SBAppSwitcherSnapshotView", "SBDisplayItemView", "SBAppSwitcherPageContentView",
  "SBDeckSwitcherPageView", "SBAppSwitcherPageBackgroundView"
];

function ssOn() {
  try { let on = pref("enabled"); if (on === undefined || on === null) on = true; return !!on; } catch (e) { return true; }
}
function ssStyle() {
  try {
    const id = String(pref("style") || "atelier");
    const key = id.replace(/^ss:/, "").trim().toLowerCase();
    return { id: SS_STYLES[key] ? key : "atelier", s: SS_STYLES[key] || SS_STYLES.atelier };
  } catch (e) { return { id: "atelier", s: SS_STYLES.atelier }; }
}
function ssNum(key, dflt) {
  try { const v = Number(pref(key)); return Number.isFinite(v) && v > 0 ? v : dflt; } catch (e) { return dflt; }
}
function ssFlag(key, dflt) {
  try { const v = pref(key); return v === undefined || v === null ? dflt : !!v; } catch (e) { return dflt; }
}
function ssColor(hex, alpha) {
  try {
    const s = String(hex || "202020").replace("#", "");
    const r = parseInt(s.substr(0, 2), 16) / 255, g = parseInt(s.substr(2, 2), 16) / 255, b = parseInt(s.substr(4, 2), 16) / 255;
    const a = s.length >= 8 ? parseInt(s.substr(6, 2), 16) / 255 : (alpha === undefined ? 1 : alpha);
    return cls("UIColor").colorWithRed_green_blue_alpha_(r, g, b, Number.isFinite(a) ? a : 1);
  } catch (e) { return null; }
}

let ssLastFound = "";
function ssCards() {
  const out = [];
  const counts = [];
  for (const n of SS_CARD_CLASSES) {
    let vs = [];
    try { vs = views(n) || []; } catch (e) { vs = []; }
    if (vs.length) counts.push(n + "=" + vs.length);
    for (const v of vs) {
      let dup = false;
      try { for (const k of out) if (v.isEqual_(k)) { dup = true; break; } } catch (e) {}
      if (!dup) out.push(v);
    }
  }
  const line = counts.join(" ") || "none";
  if (line !== ssLastFound) { ssLastFound = line; log("SwitcherStyle: views " + line); }
  return out;
}

// Class name + frame parsed out of the view description (struct returns do not cross the bridge).
function ssInfo(v) {
  let s = "";
  try { s = String(v); } catch (e) { s = ""; }
  const cm = s.match(/^<([A-Za-z0-9_]+)/);
  const fm = s.match(/frame\s*=\s*\(([-\d.]+)\s+([-\d.]+);\s*([-\d.]+)\s+([-\d.]+)/);
  return {
    cls: cm ? cm[1] : "?",
    x: fm ? parseFloat(fm[1]) : 0, y: fm ? parseFloat(fm[2]) : 0,
    w: fm ? parseFloat(fm[3]) : -1, h: fm ? parseFloat(fm[4]) : -1,
    key: (s.match(/0x[0-9a-f]+/i) || [""])[0] || ("noaddr@" + (cm ? cm[1] : "?") + "@" + (s.match(/frame\s*=\s*\(([-\d.]+)\s+([-\d.]+);\s*([-\d.]+)\s+([-\d.]+)/) || []).slice(1).join(","))
  };
}

// Round every clipping descendant (the visible card edge lives deep on iOS 27).
function ssClipDeep(root, radius, depth) {
  if (depth > 5) return 0;
  let subs = [];
  try { subs = root.subviews() || []; } catch (e) { return 0; }
  let n = 0;
  for (const s of subs) {
    if (ssIsRing(s)) continue;
    let l = null; try { l = s.layer(); } catch (e) { l = null; }
    if (l) {
      let cr = 0; try { cr = Number(l.cornerRadius()); } catch (e) { cr = 0; }
      let masked = false; try { masked = !!l.masksToBounds(); } catch (e) { masked = false; }
      if (cr > 0.5 || masked) {
        try { l.setCornerRadius_(radius); l.setMasksToBounds_(true); l.setCornerCurve_("continuous"); n++; } catch (e) {}
      }
    }
    n += ssClipDeep(s, radius, depth + 1);
  }
  return n;
}

// ---------- the visible look: a ring view laid over each card ----------
const ssRings = [];   // { ring, card, key }
function ssIsRing(v) {
  try { for (const r of ssRings) if (r.ring && v && v.isEqual_(r.ring)) return true; } catch (e) {}
  return false;
}
function ssRingDrop(k) {
  for (let i = ssRings.length - 1; i >= 0; i--) if (ssRings[i].key === k) ssRings.splice(i, 1);
}
function ssRingMake(card, info, st, radius, rim, tint, accent, surface) {
  if (!card || info.w < 60 || info.h < 60) return 0;
  let rec = null;
  for (const r of ssRings) if (r.key === info.key) { rec = r; break; }
  const fill = surface ? ssColor(st.surface, tint ? 0.34 : 0) : null;
  if (!rec) {
    const V = cls("UIView");
    if (!V) return 0;
    let v = null;
    try { v = V.alloc().initWithFrame_([0, 0, info.w, info.h]); } catch (e) { v = null; }
    if (!v) return 0;
    try { v.setUserInteractionEnabled_(false); } catch (e) {}
    try { v.setClipsToBounds_(true); } catch (e) {}
    const l = v.layer();
    try { l.setCornerRadius_(radius); l.setCornerCurve_("continuous"); l.setMasksToBounds_(true); } catch (e) {}
    if (rim && accent) { try { l.setBorderColor_(accent); l.setBorderWidth_(st.rim); } catch (e) {} }
    if (fill) { try { l.setBackgroundColor_(fill); } catch (e) {} }
    rec = { ring: v, key: info.key, cls: info.cls };
    ssRings.push(rec);
    if (ssRings.length > 24) ssRings.shift();
    log("SwitcherStyle: ring made " + info.cls + " w=" + info.w + " h=" + info.h + " r=" + radius + " ringClass=" + (String(v).match(/^<([A-Za-z0-9_]+)/) || ["", "?"])[1]);
  }
  const ring = rec.ring;
  try { ring.setFrame_([0, 0, info.w, info.h]); } catch (e) {}
  const l2 = ring.layer();
  try { l2.setCornerRadius_(radius); } catch (e) {}
  try { l2.setBorderWidth_(rim ? st.rim : 0); } catch (e) {}
  if (accent) { try { l2.setBorderColor_(accent); } catch (e) {} }
  try { l2.setBackgroundColor_(ssColor(st.surface, tint ? 0.34 : 0)); } catch (e) {}
  let sup = null; try { sup = ring.superview(); } catch (e) { sup = null; }
  if (!sup) {
    try { card.addSubview_(ring); } catch (e) { log("SwitcherStyle: ring add err " + e); }
    try { card.bringSubviewToFront_(ring); } catch (e) {}
  }
  return 1;
}

// ---------- Close All button ----------
let ssBtn = null;
let ssBtnTried = false;
let ssBtnCount = 0;
let ssKillLogged = false;

function ssCloseAllOn() {
  try { const v = pref("closeAllOn"); return v === undefined || v === null ? true : !!v; } catch (e) { return true; }
}

function ssHas(obj, sel) {
  try { return !!obj.respondsToSelector_(sel); } catch (e) {}
  try { return !!obj.instancesRespondToSelector_(sel); } catch (e) {}
  return false;
}
function ssSelList(obj, sels) {
  const out = [];
  for (const s of sels) if (ssHas(obj, s)) out.push(s);
  return out.join(",") || "none";
}

const SS_APP_EXIT = ["kill", "killWithReason:", "_kill", "terminateWithReason:", "terminate:", "quit", "forceTerminate"];

function ssKillApps() {
  const probe = [];
  let ac = null;
  try { ac = cls("SBApplicationController"); } catch (e) { ac = null; }
  if (!ac) { log("SwitcherStyle: closeAll no SBApplicationController"); return; }
  let s = null;
  for (const sel of ["sharedInstance", "sharedInstanceIfExists"]) {
    try { if (!s && ssHas(ac, sel)) s = ac.call(sel); } catch (e) {}
  }
  if (!s) { log("SwitcherStyle: closeAll no appController instance"); return; }
  probe.push("ctl=" + ssSelList(s, ["killAllApps", "terminateAllApplications", "terminateApplicationForReason:", "allApplications", "applications"]));
  for (const cn of ["SBMainWorkspace", "SBWorkspace", "SpringBoard", "SBUIController"]) {
    let k = null; try { k = cls(cn); } catch (e) { k = null; }
    if (!k) { probe.push(cn + "=noclass"); continue; }
    let inst = null;
    try { inst = k.call("sharedInstance"); } catch (e) { inst = null; }
    probe.push(cn + "." + ssSelList(inst || k, ["terminateAllApps", "terminateAllApplications", "killAllApps", "_killAllApps", "killAllApplications"]));
  }
  let apps = [];
  for (const sel of ["allApplications", "applications"]) {
    try { if (!apps.length && ssHas(s, sel)) { const a = s.call(sel); if (a && a.length) apps = a; } } catch (e) {}
  }
  let killed = 0, tried = 0, skipped = 0;
  let firstErr = "";
  let firstBid = "";
  let firstKillSels = "";
  for (const a of apps) {
    if (!a) continue;
    let bid = "";
    try { bid = String(a.call("bundleIdentifier") || ""); } catch (e) { bid = ""; }
    if (!firstBid) firstBid = bid;
    if (bid.indexOf("com.apple.") === 0) { skipped++; continue; }
    tried++;
    if (!firstKillSels) firstKillSels = bid + " " + ssSelList(a, SS_APP_EXIT);
    let ok = false;
    for (const sel of SS_APP_EXIT) {
      if (ok) break;
      try {
        if (!ssHas(a, sel)) continue;
        if (sel.indexOf(":") > 0) a.call(sel, 5); else a.call(sel);
        ok = true; killed++;
      } catch (e) { if (!firstErr) firstErr = sel + " -> " + e; }
    }
  }
  log("SwitcherStyle: closeAll probe " + probe.join(" | "));
  log("SwitcherStyle: closeAll appSels " + firstKillSels);
  log("SwitcherStyle: closeAll sample bid=" + firstBid + " apps=" + apps.length + " running=" + tried + " skippedApple=" + skipped + " killed=" + killed + (firstErr ? " firstErr=" + firstErr : ""));
  // close the switcher itself
  try {
    const mc = cls("SBMainSwitcherViewController");
    if (mc) for (const sel of ["sharedInstanceIfExists", "sharedInstance"]) {
      try {
        if (ssHas(mc, sel)) {
          const m = mc.call(sel);
          if (m) {
            for (const d of ["dismissSwitcherAnimated:", "dismissSwitcherAnimated:completion:"]) {
              try { if (ssHas(m, d)) { m.call(d, true, null); log("SwitcherStyle: closeAll dismissed by " + d); break; } } catch (e) {}
            }
          }
          break;
        }
      } catch (e) {}
    }
  } catch (e) { log("SwitcherStyle: closeAll dismiss err " + e); }
}

function ssButtonEnsure(root) {
  if (!ssCloseAllOn()) { return; }
  if (!ssBtn) {
    if (ssBtnTried) return;
    ssBtnTried = true;
    try {
      const B = cls("UIButton");
      if (!B) { log("SwitcherStyle: closeAll no UIButton class"); return; }
      let b = null;
      try { b = B.buttonWithType_(1); } catch (e) { b = null; }
      if (!b) { try { b = B.alloc().initWithFrame_([0, 0, 200, 48]); } catch (e) { b = null; } }
      if (!b) { log("SwitcherStyle: closeAll button alloc failed"); return; }
      try { b.setTitle_forState_("إغلاق الكل", 0); } catch (e) { log("SwitcherStyle: closeAll setTitle err " + e); }
      try { b.setTitleColor_forState_(ssColor("FFFFFF", 1), 0); } catch (e) {}
      try { b.titleLabel().setFont_(cls("UIFont").boldSystemFontOfSize_(16)); } catch (e) {}
      try { b.setBackgroundColor_(ssColor("1C1C1E", 0.86)); } catch (e) {}
      try { b.layer().setCornerRadius_(24); b.layer().setMasksToBounds_(true); } catch (e) {}
      try { b.addTarget_action_forControlEvents_(b, "ssCloseAllTap:", 64); } catch (e) { log("SwitcherStyle: closeAll addTarget err " + e); }
      ssBtn = b;
      log("SwitcherStyle: closeAll button made");
    } catch (e) { log("SwitcherStyle: closeAll make err " + e); }
    if (!ssBtn) return;
  }
  try {
    const W = Number(device && device.width) || 402, H = Number(device && device.height) || 874;
    const bw = 168, bh = 46, bx = Math.round((W - bw) / 2), by = Math.round(H - 118);
    ssBtn.setFrame_([bx, by, bw, bh]);
    ssBtn.setHidden_(false);
    if (!ssBtn.superview()) root.addSubview_(ssBtn);
    else if (ssBtn.superview().isEqual_(root) === false) { root.addSubview_(ssBtn); }
    ssBtnCount++;
  } catch (e) { log("SwitcherStyle: closeAll place err " + e); }
}

let ssMatched = 0;
function ssRefresh() {
  try {
    const on = ssOn();
    const { id: styleId, s: st } = ssStyle();
    const radius = Math.round(st.radius * ssNum("radiusScale", 100) / 100);
    const shadow = ssFlag("shadow", st.shadow > 0) && st.shadow > 0;
    const rim = ssFlag("rim", st.rim > 0);
    const tint = ssFlag("tintOn", true);
    const accent = ssColor(st.accent, 0.9);
    const surface = ssColor(st.surface, 1);
    const cards = ssCards();
    if (!cards.length) return;
    let done = 0, rings = 0;
    for (const c of cards) {
      const info = ssInfo(c);
      try { log("SwitcherStyle: v1.7 card " + info.cls + " x=" + info.x + " y=" + info.y + " w=" + info.w + " h=" + info.h); } catch (e) {}
      const big = info.w >= 200 || info.h >= 200;
      if (!on || !big) continue;
      let layer = null; try { layer = c.layer(); } catch (e) { layer = null; }
      if (!layer) continue;
      try { layer.setCornerRadius_(radius); } catch (e) {}
      try { layer.setCornerCurve_("continuous"); } catch (e) {}
      try { layer.setMasksToBounds_(true); } catch (e) {}
      try { c.setClipsToBounds_(true); } catch (e) {}
      let clipped = 0; try { clipped = ssClipDeep(c, radius, 0); } catch (e) { clipped = 0; }
      if (surface) { try { layer.setBackgroundColor_(surface); } catch (e) {} }
      if (accent) {
        try { layer.setBorderColor_(accent); } catch (e) {}
        try { layer.setBorderWidth_(rim ? st.rim : 0); } catch (e) {}
      }
      try {
        if (shadow) { layer.setShadowColor_(ssColor("000000", 1)); layer.setShadowOpacity_(st.shadow); layer.setShadowRadius_(18); }
        else layer.setShadowOpacity_(0);
      } catch (e) {}
      try { rings += ssRingMake(c, info, st, radius, rim, tint, accent, surface); } catch (e) { log("SwitcherStyle: ring err " + e); }
      done++;
      try { log("SwitcherStyle: styled " + info.cls + " r=" + radius + " clipped=" + clipped + " rim=" + (rim ? st.rim : 0) + " style=" + styleId); } catch (e) {}
    }
    if (done !== ssMatched) { ssMatched = done; log("SwitcherStyle: cards=" + done + " of " + cards.length + " r=" + radius + " style=" + styleId + " rim=" + (rim ? st.rim : 0) + " shadow=" + (shadow ? st.shadow : 0) + " rings=" + rings); }
    // Close All button under the cards (root = top-most superview of a big card)
    try {
      let rootView = null;
      for (const c of cards) {
        const info = ssInfo(c);
        if (info.w < 200 && info.h < 200) continue;
        let p = c;
        for (let i = 0; i < 40; i++) { let sp = null; try { sp = p.superview(); } catch (e) { sp = null; } if (!sp) break; p = sp; }
        rootView = p; break;
      }
      if (rootView) ssButtonEnsure(rootView);
    } catch (e) { log("SwitcherStyle: closeAll refresh err " + e); }
    if (tint) {
      try {
        const bg = ssColor(st.bg, 1);
        for (const v of (views("SBFluidSwitcherViewController") || [])) { try { v.view().setBackgroundColor_(bg); } catch (e) {} }
      } catch (e) {}
    }
  } catch (e) { try { log("SwitcherStyle: refresh", e); } catch (e2) {} }
}

try {
  if (cls("SBFluidSwitcherViewController")) {
    hook("SBFluidSwitcherViewController", "viewDidAppear:", (self, orig, ...a) => {
      const r = orig(...a);
      try { if (typeof after === "function") after(0.1, ssRefresh); else ssRefresh(); } catch (e) {}
      return r;
    });
    log("SwitcherStyle: v1.7 hooked SBFluidSwitcherViewController viewDidAppear:");
  } else { log("SwitcherStyle: no class SBFluidSwitcherViewController"); }
} catch (e) { log("SwitcherStyle: hook", e); }

try {
  const okTap = hook("UIControl", "sendAction:to:forEvent:", (self, orig, action, target, ev) => {
    try {
      if (ssBtn && self && self.isEqual_ && self.isEqual_(ssBtn)) {
        log("SwitcherStyle: closeAll tapped");
        ssKillApps();
        return true;
      }
    } catch (e) { log("SwitcherStyle: closeAll tap err " + e); }
    return orig(action, target, ev);
  });
  log("SwitcherStyle: v1.7 closeAll hook=" + okTap);
} catch (e) { log("SwitcherStyle: closeAll hook err " + e); }

try {
  every(1.0, ssRefresh);
  onPrefs(() => { ssLastFound = ""; ssMatched = -1; ssRefresh(); });
  onSwitch(() => { ssLastFound = ""; ssMatched = -1; ssRefresh(); });
} catch (e) { log("SwitcherStyle: timers", e); }

ssRefresh();
log("SwitcherStyle: on v1.7 style=" + ssStyle().id + " enabled=" + ssOn() + " cards=" + ssCards().length);
