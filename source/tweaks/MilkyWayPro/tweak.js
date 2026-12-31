// MilkyWay Pro - Apple Liquid Glass redesign for built-in MilkyWay floating windows.
// 100% event-driven (didMoveToWindow + layoutSubviews + onPrefs + onSwitch): zero polling, zero steady-state writes.
// Uses iOS 26/27 UIGlassEffect when available, falling back cleanly to UIBlurEffect systemUltraThinMaterial.

const MW_TAG_GLASS = 77319;
const MW_TAG_PILL  = 77320;
const MW_TAG_LINE  = 77321;
const MW_KEY_OPEN  = "alaaya.milkywaypro.open";

const MW_PRESETS = {
  "liquid · زجاج سائل": "liquid", "liquid": "liquid",
  "obsidian · أسود زجاجي": "obsidian", "obsidian": "obsidian",
  "frosted · ثلجي فاتح": "frosted", "frosted": "frosted",
  "minimal · بسيط": "minimal", "minimal": "minimal",
  "custom · مخصص": "custom", "custom": "custom"
};
const MW_GLASS = {
  "liquid · زجاج سائل": "liquid", "liquid": "liquid",
  "clear · زجاج شفاف": "clear", "clear": "clear",
  "ultraThin · ضبابي خفيف": "ultraThin", "ultraThin": "ultraThin",
  "dark · ضبابي داكن": "dark", "dark": "dark",
  "light · ضبابي فاتح": "light", "light": "light",
  "off · إيقاف": "off", "off": "off"
};
const MW_BAR = {
  "pill · كبسولة زجاجية": "pill", "pill": "pill",
  "minimal · بسيط": "minimal", "minimal": "minimal",
  "hidden · مخفي": "hidden", "hidden": "hidden"
};
const MW_ANIM = {
  "spring · زنبرك ناعم": "spring", "spring": "spring",
  "fade · تلاشي": "fade", "fade": "fade",
  "none · بدون": "none", "none": "none"
};

let mwActive = true;
let mwRecords = []; // { win, orig, styleSig, geomSig, glassKey }
let mwHooked = false;
let mwMissingLogged = false;

function mwChoice(key, map, fallback) {
  const v = pref(key);
  if (v === undefined || v === null || v === "") return fallback;
  return map[String(v).trim()] || fallback;
}
function mwNum(v, d) {
  const x = Number(v);
  return Number.isFinite(x) ? x : d;
}
function mwLive() { return mwActive && !!pref("enabled"); }

function mwHexColor(hex, fallbackAlpha) {
  try {
    const s = String(hex || "").replace("#", "").trim();
    if (s.length < 6) return null;
    const r = parseInt(s.substr(0, 2), 16) / 255;
    const g = parseInt(s.substr(2, 2), 16) / 255;
    const b = parseInt(s.substr(4, 2), 16) / 255;
    const a = s.length >= 8 ? parseInt(s.substr(6, 2), 16) / 255 : (fallbackAlpha !== undefined ? fallbackAlpha : 1);
    if (![r, g, b, a].every(Number.isFinite)) return null;
    return cls("UIColor").colorWithRed_green_blue_alpha_(r, g, b, a);
  } catch (e) { return null; }
}
function mwRGBA(r, g, b, a) {
  try { return cls("UIColor").colorWithRed_green_blue_alpha_(r, g, b, a); } catch (e) { return null; }
}
function mwCG(c) { try { return c ? c.CGColor() : null; } catch (e) { return c; } }

// Resolve effective configuration (named presets provide curated Liquid Glass looks; custom uses raw sliders)
function mwConfig() {
  const preset = mwChoice("preset", MW_PRESETS, "liquid");
  let glass = mwChoice("glassStyle", MW_GLASS, "liquid");
  let radius = Math.max(0, Math.min(40, mwNum(pref("cornerRadius"), 30)));
  let shadowOn = pref("shadowOn") === undefined ? true : !!pref("shadowOn");
  let borderW = Math.max(0, Math.min(3, mwNum(pref("borderWidth"), 0.5)));
  let borderHex = String(pref("borderColor") || "FFFFFF55").trim();
  let barStyle = mwChoice("titleBarStyle", MW_BAR, "pill");
  let accentHex = String(pref("accentColor") || "0A84FFCC").trim();
  let anim = mwChoice("animStyle", MW_ANIM, "spring");
  let opacity = Math.max(0.5, Math.min(1.0, mwNum(pref("windowOpacity"), 1.0)));
  let tintHex = "";

  if (preset === "liquid") {
    glass = "liquid";
    if (!borderHex) borderHex = "FFFFFF55";
  } else if (preset === "obsidian") {
    glass = "dark";
    borderHex = "FFFFFF33";
    tintHex = "0D101866";
  } else if (preset === "frosted") {
    glass = "light";
    borderHex = "FFFFFF80";
    tintHex = "FFFFFF38";
  } else if (preset === "minimal") {
    glass = "ultraThin";
    borderW = 0.5;
    borderHex = "FFFFFF38";
  }
  return { preset, glass, radius, shadowOn, borderW, borderHex, barStyle, accentHex, anim, opacity, tintHex };
}

// Find MWWindowView's internal subviews via getters first, falling back to subview inspection
function mwParts(win) {
  const parts = { titleBar: null, mainView: null, titleLabel: null, closeBtn: null, minBtn: null, maxBtn: null, sizeBtn: null };
  const tryGet = (sel) => {
    try { if (win.respondsToSelector_(sel)) return win.call(sel); } catch (e) {}
    return null;
  };
  parts.titleBar = tryGet("titleBar");
  parts.mainView = tryGet("mainView");
  parts.titleLabel = tryGet("titleLabel");
  parts.closeBtn = tryGet("closeButton");
  parts.minBtn = tryGet("minButton");
  parts.maxBtn = tryGet("maxButton");
  parts.sizeBtn = tryGet("sizeChanger");

  if (!parts.titleBar || !parts.mainView) {
    try {
      for (const s of win.subviews() || []) {
        const tag = Number(s.tag());
        if (tag === MW_TAG_GLASS) continue;
        let hasBtn = false;
        try {
          for (const c of s.subviews() || []) {
            if (c.isKindOfClass_("UIButton") || c.isKindOfClass_("UILabel")) { hasBtn = true; break; }
          }
        } catch (e) {}
        if (hasBtn && !parts.titleBar) parts.titleBar = s;
        else if (!parts.mainView) parts.mainView = s;
      }
    } catch (e) {}
  }
  if (parts.titleBar && (!parts.titleLabel || !parts.closeBtn)) {
    try {
      const btns = [];
      for (const c of parts.titleBar.subviews() || []) {
        const tag = Number(c.tag());
        if (tag === MW_TAG_PILL || tag === MW_TAG_LINE) continue;
        if (c.isKindOfClass_("UILabel") && !parts.titleLabel) parts.titleLabel = c;
        else if (c.isKindOfClass_("UIButton")) btns.push(c);
      }
      // MWWindowView.m subview order: [sizeChanger, closeBtn, maxBtn, minBtn]
      if (!parts.sizeBtn && btns[0]) parts.sizeBtn = btns[0];
      if (!parts.closeBtn && btns[1]) parts.closeBtn = btns[1];
      if (!parts.maxBtn && btns[2]) parts.maxBtn = btns[2];
      if (!parts.minBtn && btns[3]) parts.minBtn = btns[3];
    } catch (e) {}
  }
  return parts;
}

function mwFindTagged(parent, tag) {
  try {
    for (const s of parent.subviews() || []) {
      if (Number(s.tag()) === tag) return s;
    }
  } catch (e) {}
  return null;
}

function mwFindRecord(win) {
  for (const r of mwRecords) {
    try { if (r.win.isEqual_(win)) return r; } catch (e) {}
  }
  return null;
}

function mwRemember(win, parts) {
  let rec = mwFindRecord(win);
  if (rec) return rec;
  const wl = win.layer();
  const orig = {
    radius: 5, curve: "circular", clips: true, bw: 0, bc: null, alpha: 1,
    shOp: 0, shRad: 3, shOff: [0, -3], shPath: null,
    tbBg: null, mvRadius: 0, mvCurve: "circular", mvCorners: 15, mvBg: null,
    lblHidden: false, lblAlpha: 1, closeAlpha: 1, minHidden: false, maxHidden: false, sizeHidden: false
  };
  try { orig.radius = Number(wl.cornerRadius()) || 5; } catch (e) {}
  try { if (wl.respondsToSelector_("cornerCurve")) { const c = wl.cornerCurve(); if (c) orig.curve = String(c); } } catch (e) {}
  try { orig.clips = !!win.clipsToBounds(); } catch (e) {}
  try { orig.bw = Number(wl.borderWidth()) || 0; } catch (e) {}
  try { orig.bc = wl.borderColor(); } catch (e) {}
  try { orig.alpha = Number(win.alpha()); if (!Number.isFinite(orig.alpha)) orig.alpha = 1; } catch (e) {}
  try { orig.shOp = Number(wl.shadowOpacity()) || 0; } catch (e) {}
  try { orig.shRad = Number(wl.shadowRadius()) || 3; } catch (e) {}
  try { orig.shOff = wl.shadowOffset() || [0, -3]; } catch (e) {}
  try { orig.shPath = wl.shadowPath(); } catch (e) {}
  if (parts.titleBar) { try { orig.tbBg = parts.titleBar.backgroundColor(); } catch (e) {} }
  if (parts.mainView) {
    try {
      const ml = parts.mainView.layer();
      orig.mvRadius = Number(ml.cornerRadius()) || 0;
      if (ml.respondsToSelector_("cornerCurve")) { const c = ml.cornerCurve(); if (c) orig.mvCurve = String(c); }
      if (ml.respondsToSelector_("maskedCorners")) orig.mvCorners = Number(ml.maskedCorners()) || 15;
      orig.mvBg = parts.mainView.backgroundColor();
    } catch (e) {}
  }
  if (parts.titleLabel) { try { orig.lblHidden = !!parts.titleLabel.isHidden(); orig.lblAlpha = Number(parts.titleLabel.alpha()); } catch (e) {} }
  if (parts.closeBtn) { try { orig.closeAlpha = Number(parts.closeBtn.alpha()); } catch (e) {} }
  if (parts.minBtn) { try { orig.minHidden = !!parts.minBtn.isHidden(); } catch (e) {} }
  if (parts.maxBtn) { try { orig.maxHidden = !!parts.maxBtn.isHidden(); } catch (e) {} }
  if (parts.sizeBtn) { try { orig.sizeHidden = !!parts.sizeBtn.isHidden(); } catch (e) {} }

  rec = { win, orig, styleSig: "", geomSig: "", glassKey: "" };
  mwRecords.push(rec);
  return rec;
}

// Create real iOS 26/27 UIGlassEffect when available, falling back to UIBlurEffect systemUltraThinMaterial
function mwMakeEffect(glass, tintHex) {
  if (glass === "off") return null;
  if (glass === "liquid" || glass === "clear") {
    try {
      const GE = cls("UIGlassEffect");
      if (GE) {
        let eff = null;
        if (GE.respondsToSelector_("effectWithStyle:")) {
          eff = GE.effectWithStyle_(glass === "clear" ? 1 : 0);
        } else {
          eff = GE.alloc().init();
        }
        if (eff) {
          try { if (eff.respondsToSelector_("setInteractive:")) eff.setInteractive_(true); } catch (e) {}
          if (tintHex) {
            const tc = mwHexColor(tintHex, 0.25);
            try { if (tc && eff.respondsToSelector_("setTintColor:")) eff.setTintColor_(tc); } catch (e) {}
          }
          return eff;
        }
      }
    } catch (e) { log("MilkyWayPro: UIGlassEffect fallback", e); }
    // Fallback to UIBlurEffect systemUltraThinMaterial (style 11)
    try { return cls("UIBlurEffect").effectWithStyle_(11); } catch (e) { return null; }
  }
  const styleMap = { ultraThin: 11, dark: 16, light: 6 };
  try { return cls("UIBlurEffect").effectWithStyle_(styleMap[glass] !== undefined ? styleMap[glass] : 11); } catch (e) { return null; }
}

function mwEnsureGlass(win, rec, cfg) {
  const existing = mwFindTagged(win, MW_TAG_GLASS);
  if (cfg.glass === "off") {
    if (existing) try { existing.removeFromSuperview(); } catch (e) {}
    rec.glassKey = "off";
    return;
  }
  const gKey = cfg.glass + "|" + cfg.tintHex + "|" + cfg.radius;
  if (existing && rec.glassKey === gKey) return;

  const eff = mwMakeEffect(cfg.glass, cfg.tintHex);
  if (!eff) return;
  let v = existing;
  if (!v) {
    v = cls("UIVisualEffectView").alloc().initWithEffect_(eff);
    v.setTag_(MW_TAG_GLASS);
    v.setUserInteractionEnabled_(false);
    v.setAutoresizingMask_(18); // FlexibleWidth (2) | FlexibleHeight (16)
    try { v.setFrame_(win.bounds()); } catch (e) {}
    whenGone(v, "removeFromSuperview", 0);
    try { win.insertSubview_atIndex_(v, 0); } catch (e) { try { win.addSubview_(v); } catch (e2) {} }
  } else {
    try { v.setEffect_(eff); } catch (e) {}
  }
  try {
    const l = v.layer();
    l.setCornerRadius_(cfg.radius);
    if (l.respondsToSelector_("setCornerCurve:")) l.setCornerCurve_("continuous");
    l.setMasksToBounds_(true);
  } catch (e) {}
  rec.glassKey = gKey;
}

function mwUpdateGeometry(win) {
  if (!mwLive()) return;
  const rec = mwFindRecord(win);
  if (!rec) { mwStyleWindow(win, false); return; }
  const cfg = mwConfig();
  const b = win.bounds(), w = Math.round(Number(b[2]) || 0), h = Math.round(Number(b[3]) || 0);
  if (!(w > 10 && h > 10)) return;
  const gSig = w + "|" + h + "|" + cfg.radius + "|" + (cfg.shadowOn ? 1 : 0) + "|" + cfg.barStyle;
  if (rec.geomSig === gSig) return; // 0 writes at steady state!
  rec.geomSig = gSig;

  // Update shadowPath (avoids offscreen shadow pass)
  if (cfg.shadowOn) {
    try {
      const path = cls("UIBezierPath").bezierPathWithRoundedRect_cornerRadius_(b, cfg.radius);
      if (path) win.layer().setShadowPath_(path.CGPath());
    } catch (e) {}
  }
  // Keep glass view bounds synced
  const gv = mwFindTagged(win, MW_TAG_GLASS);
  if (gv) { try { gv.setFrame_(b); } catch (e) {} }
  // Keep centered pill grabber & minimal hairline synced to titleBar width
  const parts = mwParts(win);
  if (parts.titleBar) {
    const tb = parts.titleBar.bounds(), tw = Number(tb[2]) || w, th = Number(tb[3]) || 24;
    const pill = mwFindTagged(parts.titleBar, MW_TAG_PILL);
    if (pill) { try { pill.setFrame_([(tw - 38) / 2, (th - 4.5) / 2, 38, 4.5]); } catch (e) {} }
    const line = mwFindTagged(parts.titleBar, MW_TAG_LINE);
    if (line) { try { line.setFrame_([0, Math.max(0, th - 0.5), tw, 0.5]); } catch (e) {} }
  }
}

function mwPlayOpenAnim(win, cfg) {
  if (cfg.anim === "none") return;
  try {
    const l = win.layer();
    if (cfg.anim === "spring") {
      const SA = cls("CASpringAnimation");
      if (SA) {
        const sp = SA.animationWithKeyPath_("transform.scale");
        sp.setFromValue_(0.86);
        sp.setToValue_(1.0);
        sp.setDamping_(18);
        sp.setStiffness_(220);
        sp.setMass_(1.0);
        sp.setDuration_(0.45);
        l.addAnimation_forKey_(sp, MW_KEY_OPEN + ".s");
      } else {
        const ba = cls("CABasicAnimation").animationWithKeyPath_("transform.scale");
        ba.setFromValue_(0.9); ba.setToValue_(1.0); ba.setDuration_(0.32);
        ba.setTimingFunction_(cls("CAMediaTimingFunction").functionWithName_("easeOut"));
        l.addAnimation_forKey_(ba, MW_KEY_OPEN + ".s");
      }
      const fo = cls("CABasicAnimation").animationWithKeyPath_("opacity");
      fo.setFromValue_(0.0); fo.setToValue_(cfg.opacity); fo.setDuration_(0.22);
      l.addAnimation_forKey_(fo, MW_KEY_OPEN + ".o");
    } else if (cfg.anim === "fade") {
      const fo = cls("CABasicAnimation").animationWithKeyPath_("opacity");
      fo.setFromValue_(0.0); fo.setToValue_(cfg.opacity); fo.setDuration_(0.26);
      fo.setTimingFunction_(cls("CAMediaTimingFunction").functionWithName_("easeOut"));
      l.addAnimation_forKey_(fo, MW_KEY_OPEN + ".o");
    }
  } catch (e) { log("MilkyWayPro: anim", e); }
}

function mwStyleWindow(win, isNew) {
  if (!win || !mwLive()) return;
  const parts = mwParts(win);
  const rec = mwRemember(win, parts);
  const cfg = mwConfig();
  const sSig = [cfg.preset, cfg.glass, cfg.radius, cfg.shadowOn ? 1 : 0, cfg.borderW, cfg.borderHex, cfg.barStyle, cfg.accentHex, cfg.opacity, cfg.tintHex].join("|");
  if (rec.styleSig === sSig) {
    mwUpdateGeometry(win);
    return;
  }
  rec.styleSig = sSig;
  rec.geomSig = ""; // force geometry/shadowPath sync once

  const wl = win.layer();
  // Window container: continuous corners, border, soft shadow (clipsToBounds=false when shadowOn so shadow isn't clipped)
  try {
    wl.setCornerRadius_(cfg.radius);
    if (wl.respondsToSelector_("setCornerCurve:")) wl.setCornerCurve_("continuous");
    win.setClipsToBounds_(!cfg.shadowOn);
    wl.setBorderWidth_(cfg.borderW);
    const bc = cfg.borderW > 0 ? mwHexColor(cfg.borderHex, 0.35) : null;
    wl.setBorderColor_(bc ? mwCG(bc) : null);
    if (Math.abs(Number(win.alpha()) - cfg.opacity) > 0.005) win.setAlpha_(cfg.opacity);
  } catch (e) {}

  try {
    if (cfg.shadowOn) {
      wl.setShadowOpacity_(0.28);
      wl.setShadowRadius_(24);
      wl.setShadowOffset_([0, 12]);
      const sc = mwRGBA(0, 0, 0, 1);
      if (sc) wl.setShadowColor_(mwCG(sc));
    } else {
      wl.setShadowOpacity_(0);
      wl.setShadowPath_(null);
    }
  } catch (e) {}

  // Single UIGlassEffect / UIBlurEffect backing view
  mwEnsureGlass(win, rec, cfg);

  // Content container: continuous bottom corners so app content hugs the glass silhouette cleanly
  if (parts.mainView) {
    try {
      const ml = parts.mainView.layer();
      ml.setCornerRadius_(cfg.radius);
      if (ml.respondsToSelector_("setCornerCurve:")) ml.setCornerCurve_("continuous");
      if (ml.respondsToSelector_("setMaskedCorners:")) ml.setMaskedCorners_(12); // bottom-left (4) | bottom-right (8)
      parts.mainView.setClipsToBounds_(true);
      if (cfg.glass !== "off") parts.mainView.setBackgroundColor_(cls("UIColor").clearColor());
    } catch (e) {}
  }

  // Title bar styling: pill (default) / minimal / hidden
  if (parts.titleBar) {
    try {
      parts.titleBar.setBackgroundColor_(cfg.glass !== "off" ? cls("UIColor").clearColor() : mwRGBA(0.12, 0.13, 0.16, 0.85));
      const oldPill = mwFindTagged(parts.titleBar, MW_TAG_PILL);
      const oldLine = mwFindTagged(parts.titleBar, MW_TAG_LINE);

      if (cfg.barStyle === "pill" || cfg.barStyle === "hidden") {
        if (oldLine) oldLine.removeFromSuperview();
        if (!oldPill) {
          const pill = cls("UIView").alloc().initWithFrame_([0, 0, 38, 4.5]);
          pill.setTag_(MW_TAG_PILL);
          pill.setUserInteractionEnabled_(false);
          pill.layer().setCornerRadius_(2.25);
          pill.setBackgroundColor_(mwRGBA(1, 1, 1, cfg.barStyle === "hidden" ? 0.35 : 0.62));
          whenGone(pill, "removeFromSuperview", 0);
          parts.titleBar.addSubview_(pill);
        } else {
          oldPill.setBackgroundColor_(mwRGBA(1, 1, 1, cfg.barStyle === "hidden" ? 0.35 : 0.62));
        }
      } else {
        if (oldPill) oldPill.removeFromSuperview();
        if (!oldLine) {
          const line = cls("UIView").alloc().initWithFrame_([0, 23.5, 100, 0.5]);
          line.setTag_(MW_TAG_LINE);
          line.setUserInteractionEnabled_(false);
          line.setBackgroundColor_(mwRGBA(1, 1, 1, 0.24));
          whenGone(line, "removeFromSuperview", 0);
          parts.titleBar.addSubview_(line);
        }
      }

      const hideChrome = cfg.barStyle === "hidden";
      if (parts.titleLabel) {
        parts.titleLabel.setHidden_(hideChrome);
        if (!hideChrome) parts.titleLabel.setAlpha_(cfg.barStyle === "pill" ? 0.85 : 0.95);
      }
      if (parts.minBtn) parts.minBtn.setHidden_(hideChrome);
      if (parts.maxBtn) parts.maxBtn.setHidden_(hideChrome);
      if (parts.sizeBtn) {
        parts.sizeBtn.setHidden_(hideChrome);
        if (!hideChrome) {
          const ac = mwHexColor(cfg.accentHex, 0.45);
          if (ac) parts.sizeBtn.setBackgroundColor_(ac);
        }
      }
      if (parts.closeBtn) parts.closeBtn.setAlpha_(hideChrome ? 0.35 : 0.92);
    } catch (e) { log("MilkyWayPro: titleBar", e); }
  }

  mwUpdateGeometry(win);
  if (isNew) mwPlayOpenAnim(win, cfg);
}

function mwRestoreRecord(rec) {
  const win = rec.win, o = rec.orig;
  try {
    const gv = mwFindTagged(win, MW_TAG_GLASS);
    if (gv) gv.removeFromSuperview();
  } catch (e) {}
  try {
    const wl = win.layer();
    wl.setCornerRadius_(o.radius);
    if (wl.respondsToSelector_("setCornerCurve:")) wl.setCornerCurve_(o.curve);
    win.setClipsToBounds_(o.clips);
    wl.setBorderWidth_(o.bw);
    wl.setBorderColor_(o.bc);
    win.setAlpha_(o.alpha);
    wl.setShadowOpacity_(o.shOp);
    wl.setShadowRadius_(o.shRad);
    wl.setShadowOffset_(o.shOff);
    wl.setShadowPath_(o.shPath);
  } catch (e) {}

  const parts = mwParts(win);
  if (parts.mainView) {
    try {
      const ml = parts.mainView.layer();
      ml.setCornerRadius_(o.mvRadius);
      if (ml.respondsToSelector_("setCornerCurve:")) ml.setCornerCurve_(o.mvCurve);
      if (ml.respondsToSelector_("setMaskedCorners:")) ml.setMaskedCorners_(o.mvCorners);
      if (o.mvBg) parts.mainView.setBackgroundColor_(o.mvBg);
    } catch (e) {}
  }
  if (parts.titleBar) {
    try {
      const pill = mwFindTagged(parts.titleBar, MW_TAG_PILL); if (pill) pill.removeFromSuperview();
      const line = mwFindTagged(parts.titleBar, MW_TAG_LINE); if (line) line.removeFromSuperview();
      if (o.tbBg) parts.titleBar.setBackgroundColor_(o.tbBg);
    } catch (e) {}
  }
  if (parts.titleLabel) { try { parts.titleLabel.setHidden_(o.lblHidden); parts.titleLabel.setAlpha_(o.lblAlpha); } catch (e) {} }
  if (parts.closeBtn) { try { parts.closeBtn.setAlpha_(o.closeAlpha); } catch (e) {} }
  if (parts.minBtn) { try { parts.minBtn.setHidden_(o.minHidden); } catch (e) {} }
  if (parts.maxBtn) { try { parts.maxBtn.setHidden_(o.maxHidden); } catch (e) {} }
  if (parts.sizeBtn) { try { parts.sizeBtn.setHidden_(o.sizeHidden); } catch (e) {} }
}

function mwForgetWindow(win) {
  mwRecords = mwRecords.filter(r => { try { return !r.win.isEqual_(win); } catch (e) { return false; } });
}

function mwRefreshAll() {
  if (!cls("MWWindowView")) {
    if (!mwMissingLogged) { mwMissingLogged = true; log("MilkyWayPro: MWWindowView not found (enable MilkyWay in Tweaks)"); }
    return;
  }
  if (!mwLive()) {
    for (const rec of mwRecords) mwRestoreRecord(rec);
    mwRecords = [];
    return;
  }
  let wins = [];
  try { wins = views("MWWindowView") || []; } catch (e) {}
  for (const w of wins) mwStyleWindow(w, false);
}

function mwInstallHooks() {
  if (mwHooked) return;
  if (!cls("MWWindowView")) {
    if (!mwMissingLogged) { mwMissingLogged = true; log("MilkyWayPro: MWWindowView not found (enable MilkyWay in Tweaks)"); }
    return;
  }
  mwHooked = true;
  try {
    hook("MWWindowView", "didMoveToWindow", (self, orig) => {
      const r = orig();
      if (mwLive()) {
        try { if (self.window()) mwStyleWindow(self, true); } catch (e) {}
      }
      return r;
    });
  } catch (e) { log("MilkyWayPro: hook didMoveToWindow", e); }
  try {
    hook("MWWindowView", "layoutSubviews", (self, orig) => {
      const r = orig();
      if (mwLive()) { try { mwUpdateGeometry(self); } catch (e) {} }
      return r;
    });
  } catch (e) { log("MilkyWayPro: hook layoutSubviews", e); }
  try {
    hook("MWWindowView", "removeFromSuperview", (self, orig) => {
      mwForgetWindow(self);
      return orig();
    });
  } catch (e) {}
}

onPrefs(mwRefreshAll);
onSwitch(on => { mwActive = on; mwRefreshAll(); });
mwInstallHooks();
mwRefreshAll();
