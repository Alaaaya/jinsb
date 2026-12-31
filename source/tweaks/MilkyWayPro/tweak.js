// MilkyWay Pro 1.1 - full themes for built-in MilkyWay floating windows.
// 100% event-driven (didMoveToWindow + layoutSubviews + removeFromSuperview + onPrefs + onSwitch):
// zero polling, zero steady-state writes. Uses iOS 26/27 UIGlassEffect when available,
// falling back cleanly to UIBlurEffect. A "theme" picks one complete design; "Custom" uses the individual prefs.

const MW_TAG_GLASS = 77319;
const MW_TAG_PILL  = 77320;
const MW_TAG_LINE  = 77321;
const MW_KEY_OPEN  = "alaaya.milkywaypro.open";

function mwMap(pairs) {
  const m = {};
  for (const p of pairs) { m[p[0]] = p[1]; m[p[1]] = p[1]; }
  return m;
}
const MW_THEMES = mwMap([
  ["liquid · زجاج سائل", "liquid"],
  ["clear · زجاج شفاف", "clear"],
  ["dark · زجاج داكن", "dark"],
  ["macos · ماك", "macos"],
  ["neon · نيون", "neon"],
  ["minimal · بسيط", "minimal"],
  ["pastel · باستيل", "pastel"],
  ["solid · صلب", "solid"],
  ["custom · مخصص", "custom"]
]);
const MW_GLASS = mwMap([
  ["liquid · زجاج سائل", "liquid"],
  ["clear · زجاج شفاف", "clear"],
  ["ultraThin · ضبابي خفيف", "ultraThin"],
  ["dark · ضبابي داكن", "dark"],
  ["light · ضبابي فاتح", "light"],
  ["off · إيقاف", "off"]
]);
const MW_BAR = mwMap([
  ["pill · كبسولة زجاجية", "pill"],
  ["minimal · بسيط", "minimal"],
  ["hidden · مخفي", "hidden"]
]);
const MW_ANIM = mwMap([
  ["spring · زنبرك ناعم", "spring"],
  ["fade · تلاشي", "fade"],
  ["none · بدون", "none"]
]);

// Complete designs. material: liquid | clear | tinted | ultraThin | dark | light | solid
// bar: pill | minimal (hairline) | hidden (chrome hidden, faint pill) | bare (chrome hidden, nothing added) | macos (tinted bar, centered title)
// buttons: stock (leave MilkyWay's own) | traffic | mono | hidden (only close dot)
const MW_THEME_DEFS = {
  liquid:  { material: "liquid",   tint: "",         radius: 30, curve: "continuous", shadow: { on: true,  color: "000000", opacity: 0.28, radius: 24, offset: [0, 12] },
             borderW: 0.5, border: "FFFFFF55", bar: "pill",    barColor: "",         titleColor: "",         buttons: "stock",   accent: "0A84FFCC", anim: "spring", opacity: 1.0 },
  clear:   { material: "clear",    tint: "",         radius: 32, curve: "continuous", shadow: { on: true,  color: "000000", opacity: 0.18, radius: 20, offset: [0, 10] },
             borderW: 1.0, border: "FFFFFFCC", bar: "pill",    barColor: "",         titleColor: "FFFFFFFF", buttons: "mono",    accent: "FFFFFF66", anim: "spring", opacity: 1.0 },
  dark:    { material: "tinted",   tint: "0B0D14B3", radius: 30, curve: "continuous", shadow: { on: true,  color: "5E7BFF", opacity: 0.35, radius: 28, offset: [0, 0] },
             borderW: 0.5, border: "FFFFFF2E", bar: "pill",    barColor: "",         titleColor: "FFFFFFE6", buttons: "mono",    accent: "5E7BFFCC", anim: "spring", opacity: 1.0 },
  macos:   { material: "light",    tint: "",         radius: 12, curve: "continuous", shadow: { on: true,  color: "000000", opacity: 0.22, radius: 14, offset: [0, 6] },
             borderW: 0.5, border: "00000033", bar: "macos",   barColor: "ECECECF2", titleColor: "3C3C43FF", buttons: "traffic", accent: "00000022", anim: "fade",   opacity: 1.0 },
  neon:    { material: "dark",     tint: "",         radius: 22, curve: "continuous", shadow: { on: true,  color: "00E5FF", opacity: 0.85, radius: 16, offset: [0, 0] },
             borderW: 1.5, border: "FF2BD6E6", bar: "minimal", barColor: "",         titleColor: "00E5FFFF", buttons: "mono",    accent: "FF2BD6CC", anim: "spring", opacity: 1.0 },
  minimal: { material: "ultraThin", tint: "",        radius: 26, curve: "continuous", shadow: { on: true,  color: "000000", opacity: 0.12, radius: 12, offset: [0, 4] },
             borderW: 0.5, border: "FFFFFF40", bar: "bare",    barColor: "",         titleColor: "",         buttons: "hidden",  accent: "",         anim: "fade",   opacity: 1.0 },
  pastel:  { material: "light",    tint: "",         radius: 30, curve: "continuous", shadow: { on: true,  color: "C9A7EB", opacity: 0.30, radius: 22, offset: [0, 10] },
             borderW: 1.0, border: "FFFFFFB3", bar: "pill",    barColor: "F6D6F059", titleColor: "5B4B6BFF", buttons: "mono",    accent: "F2A7C6CC", anim: "spring", opacity: 1.0,
             overlay: "F3D9FA40" },
  solid:   { material: "solid",    tint: "",         radius: 8,  curve: "circular",   shadow: { on: true,  color: "000000", opacity: 0.45, radius: 18, offset: [0, 10] },
             borderW: 0.5, border: "FFFFFF1F", bar: "minimal", barColor: "1C1C1EFF", titleColor: "FFFFFFFF", buttons: "stock",   accent: "0A84FFFF", anim: "spring", opacity: 1.0,
             solidBg: "1C1C1EFF" }
};

let mwActive = true;
let mwRecords = []; // { win, orig, styleSig, geomSig, glassKey }
let mwHooked = false;
let mwMissingLogged = false;

function mwChoice(key, map, fallback) {
  const v = pref(key);
  if (v === undefined || v === null || v === "") return fallback;
  return map[String(v).trim().toLowerCase()] || map[String(v).trim()] || fallback;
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

// Custom: the individual prefs (1.0 behaviour). Any other theme: the complete design, individual prefs ignored.
function mwConfig() {
  const theme = mwChoice("theme", MW_THEMES, "liquid");
  if (theme !== "custom" && MW_THEME_DEFS[theme]) {
    const d = MW_THEME_DEFS[theme];
    return {
      theme, material: d.material, tint: d.tint || "", overlay: d.overlay || "", solidBg: d.solidBg || "",
      radius: d.radius, curve: d.curve, shadow: d.shadow,
      borderW: d.borderW, border: d.border, bar: d.bar, barColor: d.barColor || "", titleColor: d.titleColor || "",
      buttons: d.buttons, accent: d.accent || "", anim: d.anim, opacity: d.opacity
    };
  }
  const glass = mwChoice("glassStyle", MW_GLASS, "liquid");
  const shadowOn = pref("shadowOn") === undefined ? true : !!pref("shadowOn");
  return {
    theme: "custom",
    material: glass === "off" ? "solid" : glass,
    tint: "", overlay: "", solidBg: "",
    radius: Math.max(0, Math.min(40, mwNum(pref("cornerRadius"), 30))),
    curve: "continuous",
    shadow: { on: shadowOn, color: "000000", opacity: 0.28, radius: 24, offset: [0, 12] },
    borderW: Math.max(0, Math.min(3, mwNum(pref("borderWidth"), 0.5))),
    border: String(pref("borderColor") || "FFFFFF55").trim(),
    bar: mwChoice("titleBarStyle", MW_BAR, "pill"),
    barColor: "", titleColor: "",
    buttons: "stock",
    accent: String(pref("accentColor") || "0A84FFCC").trim(),
    anim: mwChoice("animStyle", MW_ANIM, "spring"),
    opacity: Math.max(0.5, Math.min(1.0, mwNum(pref("windowOpacity"), 1.0)))
  };
}
function mwUsesEffect(cfg) { return cfg.material !== "solid"; }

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
function mwCountTagged(parent, tag) {
  let n = 0;
  try { for (const s of parent.subviews() || []) if (Number(s.tag()) === tag) n++; } catch (e) {}
  return n;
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
    radius: 5, curve: "circular", clips: true, bw: 0, bc: null, alpha: 1, winBg: null,
    shOp: 0, shRad: 3, shOff: [0, -3], shPath: null, shCol: null,
    tbBg: null, mvRadius: 0, mvCurve: "circular", mvCorners: 15, mvBg: null,
    lblHidden: false, lblAlpha: 1, lblColor: null, lblAlign: 0,
    closeAlpha: 1, closeBg: null, minHidden: false, minBg: null, maxHidden: false, maxBg: null,
    sizeHidden: false, sizeBg: null
  };
  try { orig.radius = Number(wl.cornerRadius()) || 5; } catch (e) {}
  try { if (wl.respondsToSelector_("cornerCurve")) { const c = wl.cornerCurve(); if (c) orig.curve = String(c); } } catch (e) {}
  try { orig.clips = !!win.clipsToBounds(); } catch (e) {}
  try { orig.bw = Number(wl.borderWidth()) || 0; } catch (e) {}
  try { orig.bc = wl.borderColor(); } catch (e) {}
  try { orig.alpha = Number(win.alpha()); if (!Number.isFinite(orig.alpha)) orig.alpha = 1; } catch (e) {}
  try { orig.winBg = win.backgroundColor(); } catch (e) {}
  try { orig.shOp = Number(wl.shadowOpacity()) || 0; } catch (e) {}
  try { orig.shRad = Number(wl.shadowRadius()) || 3; } catch (e) {}
  try { orig.shOff = wl.shadowOffset() || [0, -3]; } catch (e) {}
  try { orig.shPath = wl.shadowPath(); } catch (e) {}
  try { if (wl.respondsToSelector_("shadowColor")) orig.shCol = wl.shadowColor(); } catch (e) {}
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
  if (parts.titleLabel) {
    try { orig.lblHidden = !!parts.titleLabel.isHidden(); orig.lblAlpha = Number(parts.titleLabel.alpha()); } catch (e) {}
    try { orig.lblColor = parts.titleLabel.textColor(); } catch (e) {}
    try { orig.lblAlign = Number(parts.titleLabel.textAlignment()) || 0; } catch (e) {}
  }
  const bg = (v) => { try { return v ? v.backgroundColor() : null; } catch (e) { return null; } };
  if (parts.closeBtn) { try { orig.closeAlpha = Number(parts.closeBtn.alpha()); } catch (e) {} orig.closeBg = bg(parts.closeBtn); }
  if (parts.minBtn) { try { orig.minHidden = !!parts.minBtn.isHidden(); } catch (e) {} orig.minBg = bg(parts.minBtn); }
  if (parts.maxBtn) { try { orig.maxHidden = !!parts.maxBtn.isHidden(); } catch (e) {} orig.maxBg = bg(parts.maxBtn); }
  if (parts.sizeBtn) { try { orig.sizeHidden = !!parts.sizeBtn.isHidden(); } catch (e) {} orig.sizeBg = bg(parts.sizeBtn); }

  rec = { win, orig, styleSig: "", geomSig: "", glassKey: "" };
  mwRecords.push(rec);
  return rec;
}

// Real iOS 26/27 UIGlassEffect when available, falling back to UIBlurEffect.
function mwGlassEffect(style, tintHex) {
  try {
    const GE = cls("UIGlassEffect");
    if (GE) {
      let eff = null;
      if (GE.respondsToSelector_("effectWithStyle:")) eff = GE.effectWithStyle_(style);
      else eff = GE.alloc().init();
      if (eff) {
        try { if (eff.respondsToSelector_("setInteractive:")) eff.setInteractive_(true); } catch (e) {}
        if (tintHex) {
          const tc = mwHexColor(tintHex, 0.25);
          try { if (tc && eff.respondsToSelector_("setTintColor:")) eff.setTintColor_(tc); } catch (e) {}
        }
        return { eff, kind: "glass" + style + "|" + (tintHex || "") };
      }
    }
  } catch (e) { log("MilkyWayPro: UIGlassEffect fallback", e); }
  return null;
}
function mwBlurEffect(style) {
  try { return { eff: cls("UIBlurEffect").effectWithStyle_(style), kind: "blur" + style }; } catch (e) { return null; }
}
function mwMakeEffect(cfg) {
  const m = cfg.material;
  if (m === "solid") return null;
  if (m === "liquid" || m === "clear" || m === "tinted") {
    const g = mwGlassEffect(m === "clear" ? 1 : 0, m === "tinted" ? (cfg.tint || "0B0D1499") : cfg.tint);
    if (g) return g;
    // Fallback: systemUltraThinMaterial (11), dark -> system material dark (16), tinted -> dark
    return mwBlurEffect(m === "tinted" ? 16 : 11);
  }
  const styleMap = { ultraThin: 11, dark: 16, light: 6 };
  return mwBlurEffect(styleMap[m] !== undefined ? styleMap[m] : 11);
}

// One tagged effect view per window, reused across theme switches (effect swapped in place).
function mwEnsureGlass(win, rec, cfg) {
  const existing = mwFindTagged(win, MW_TAG_GLASS);
  if (!mwUsesEffect(cfg)) {
    if (existing) try { existing.removeFromSuperview(); } catch (e) {}
    rec.glassKey = "solid";
    return;
  }
  const made = mwMakeEffect(cfg);
  if (!made || !made.eff) return;
  const gKey = made.kind + "|" + cfg.radius + "|" + cfg.curve + "|" + (cfg.overlay || "");
  if (existing && rec.glassKey === gKey) return;

  let v = existing;
  if (!v) {
    v = cls("UIVisualEffectView").alloc().initWithEffect_(made.eff);
    v.setTag_(MW_TAG_GLASS);
    v.setUserInteractionEnabled_(false);
    v.setAutoresizingMask_(18); // FlexibleWidth (2) | FlexibleHeight (16)
    try { v.setFrame_(win.bounds()); } catch (e) {}
    whenGone(v, "removeFromSuperview", 0);
    try { win.insertSubview_atIndex_(v, 0); } catch (e) { try { win.addSubview_(v); } catch (e2) {} }
  } else {
    try { v.setEffect_(made.eff); } catch (e) {}
  }
  try {
    const ov = cfg.overlay ? mwHexColor(cfg.overlay, 0.25) : null;
    v.setBackgroundColor_(ov || cls("UIColor").clearColor());
  } catch (e) {}
  try {
    const l = v.layer();
    l.setCornerRadius_(cfg.radius);
    if (l.respondsToSelector_("setCornerCurve:")) l.setCornerCurve_(cfg.curve);
    l.setMasksToBounds_(true);
  } catch (e) {}
  rec.glassKey = gKey;
}

function mwShadowSig(s) { return s.on ? [s.color, s.opacity, s.radius, s.offset[0], s.offset[1]].join(",") : "off"; }

function mwUpdateGeometry(win) {
  if (!mwLive()) return;
  const rec = mwFindRecord(win);
  if (!rec) { mwStyleWindow(win, false); return; }
  const cfg = mwConfig();
  const b = win.bounds(), w = Math.round(Number(b[2]) || 0), h = Math.round(Number(b[3]) || 0);
  if (!(w > 10 && h > 10)) return;
  const gSig = w + "|" + h + "|" + cfg.radius + "|" + mwShadowSig(cfg.shadow) + "|" + cfg.bar;
  if (rec.geomSig === gSig) return; // 0 writes at steady state
  rec.geomSig = gSig;

  // shadowPath avoids the offscreen shadow pass
  if (cfg.shadow.on) {
    try {
      const path = cls("UIBezierPath").bezierPathWithRoundedRect_cornerRadius_(b, cfg.radius);
      if (path) win.layer().setShadowPath_(path.CGPath());
    } catch (e) {}
  }
  const gv = mwFindTagged(win, MW_TAG_GLASS);
  if (gv) { try { gv.setFrame_(b); } catch (e) {} }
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

function mwSetBg(v, color) { try { if (v && color) v.setBackgroundColor_(color); } catch (e) {} }

function mwStyleButtons(parts, rec, cfg) {
  const o = rec.orig;
  const chromeHidden = cfg.bar === "hidden" || cfg.bar === "bare";
  const hideOthers = chromeHidden || cfg.buttons === "hidden";
  if (parts.minBtn) parts.minBtn.setHidden_(hideOthers ? true : o.minHidden);
  if (parts.maxBtn) parts.maxBtn.setHidden_(hideOthers ? true : o.maxHidden);
  if (parts.sizeBtn) parts.sizeBtn.setHidden_(hideOthers ? true : o.sizeHidden);

  if (cfg.buttons === "traffic") {
    mwSetBg(parts.closeBtn, mwHexColor("FF5F57"));
    mwSetBg(parts.minBtn, mwHexColor("FEBC2E"));
    mwSetBg(parts.maxBtn, mwHexColor("28C840"));
    mwSetBg(parts.sizeBtn, mwHexColor(cfg.accent || "00000022", 0.13));
  } else if (cfg.buttons === "mono") {
    const m = mwRGBA(1, 1, 1, 0.55);
    mwSetBg(parts.closeBtn, m); mwSetBg(parts.minBtn, m); mwSetBg(parts.maxBtn, m);
    mwSetBg(parts.sizeBtn, mwHexColor(cfg.accent, 0.4) || mwRGBA(1, 1, 1, 0.25));
  } else {
    // stock: MilkyWay's own button colours
    mwSetBg(parts.closeBtn, o.closeBg); mwSetBg(parts.minBtn, o.minBg); mwSetBg(parts.maxBtn, o.maxBg);
    if (!hideOthers && cfg.accent) mwSetBg(parts.sizeBtn, mwHexColor(cfg.accent, 0.45));
    else mwSetBg(parts.sizeBtn, o.sizeBg);
  }
  if (parts.closeBtn) {
    if (cfg.buttons === "hidden") parts.closeBtn.setAlpha_(0.6);
    else parts.closeBtn.setAlpha_(cfg.bar === "hidden" ? 0.35 : Math.max(o.closeAlpha, 0.92));
  }
}

function mwStyleTitleBar(parts, rec, cfg) {
  if (!parts.titleBar) return;
  const o = rec.orig;
  const tb = parts.titleBar;
  const oldPill = mwFindTagged(tb, MW_TAG_PILL);
  const oldLine = mwFindTagged(tb, MW_TAG_LINE);
  const wantPill = cfg.bar === "pill" || cfg.bar === "hidden";
  const wantLine = cfg.bar === "minimal" || cfg.bar === "bare";

  if (cfg.barColor) mwSetBg(tb, mwHexColor(cfg.barColor));
  else if (mwUsesEffect(cfg)) mwSetBg(tb, cls("UIColor").clearColor());
  else mwSetBg(tb, mwRGBA(0.12, 0.13, 0.16, 0.92));

  if (!wantPill && oldPill) oldPill.removeFromSuperview();
  if (!wantLine && oldLine) oldLine.removeFromSuperview();
  if (wantPill) {
    const pc = mwRGBA(1, 1, 1, cfg.bar === "hidden" ? 0.35 : 0.62);
    if (!oldPill) {
      const pill = cls("UIView").alloc().initWithFrame_([0, 0, 38, 4.5]);
      pill.setTag_(MW_TAG_PILL);
      pill.setUserInteractionEnabled_(false);
      pill.layer().setCornerRadius_(2.25);
      pill.setBackgroundColor_(pc);
      whenGone(pill, "removeFromSuperview", 0);
      tb.addSubview_(pill);
    } else oldPill.setBackgroundColor_(pc);
  }
  if (wantLine) {
    const lc = cfg.theme === "neon" ? mwHexColor("FF2BD680", 0.5) : mwRGBA(1, 1, 1, 0.24);
    if (!oldLine) {
      const line = cls("UIView").alloc().initWithFrame_([0, 23.5, 100, 0.5]);
      line.setTag_(MW_TAG_LINE);
      line.setUserInteractionEnabled_(false);
      line.setBackgroundColor_(lc);
      whenGone(line, "removeFromSuperview", 0);
      tb.addSubview_(line);
    } else oldLine.setBackgroundColor_(lc);
  }

  if (parts.titleLabel) {
    const lbl = parts.titleLabel;
    const chromeHidden = cfg.bar === "hidden" || cfg.bar === "bare";
    lbl.setHidden_(chromeHidden ? true : o.lblHidden);
    if (!chromeHidden) lbl.setAlpha_(cfg.bar === "pill" ? 0.85 : 0.95);
    const tc = cfg.titleColor ? mwHexColor(cfg.titleColor) : o.lblColor;
    try { if (tc) lbl.setTextColor_(tc); } catch (e) {}
    try { lbl.setTextAlignment_(cfg.bar === "macos" ? 1 : o.lblAlign); } catch (e) {}
  }
  mwStyleButtons(parts, rec, cfg);
}

function mwStyleWindow(win, isNew) {
  if (!win || !mwLive()) return;
  const parts = mwParts(win);
  const rec = mwRemember(win, parts);
  const cfg = mwConfig();
  const sSig = [cfg.theme, cfg.material, cfg.tint, cfg.overlay, cfg.solidBg, cfg.radius, cfg.curve, mwShadowSig(cfg.shadow),
    cfg.borderW, cfg.border, cfg.bar, cfg.barColor, cfg.titleColor, cfg.buttons, cfg.accent, cfg.opacity].join("|");
  if (rec.styleSig === sSig) {
    mwUpdateGeometry(win);
    return;
  }
  rec.styleSig = sSig;
  rec.geomSig = ""; // force geometry/shadowPath sync once

  const wl = win.layer();
  try {
    wl.setCornerRadius_(cfg.radius);
    if (wl.respondsToSelector_("setCornerCurve:")) wl.setCornerCurve_(cfg.curve);
    win.setClipsToBounds_(!cfg.shadow.on);
    wl.setBorderWidth_(cfg.borderW);
    const bc = cfg.borderW > 0 ? mwHexColor(cfg.border, 0.35) : null;
    wl.setBorderColor_(bc ? mwCG(bc) : null);
    if (Math.abs(Number(win.alpha()) - cfg.opacity) > 0.005) win.setAlpha_(cfg.opacity);
    if (cfg.material === "solid" && cfg.solidBg) mwSetBg(win, mwHexColor(cfg.solidBg));
    else if (rec.orig.winBg) mwSetBg(win, rec.orig.winBg);
  } catch (e) {}

  try {
    const s = cfg.shadow;
    if (s.on) {
      wl.setShadowOpacity_(s.opacity);
      wl.setShadowRadius_(s.radius);
      wl.setShadowOffset_(s.offset);
      const sc = mwHexColor(s.color) || mwRGBA(0, 0, 0, 1);
      if (sc) wl.setShadowColor_(mwCG(sc));
    } else {
      wl.setShadowOpacity_(0);
      wl.setShadowPath_(null);
    }
  } catch (e) {}

  mwEnsureGlass(win, rec, cfg);

  if (parts.mainView) {
    try {
      const ml = parts.mainView.layer();
      ml.setCornerRadius_(cfg.radius);
      if (ml.respondsToSelector_("setCornerCurve:")) ml.setCornerCurve_(cfg.curve);
      if (ml.respondsToSelector_("setMaskedCorners:")) ml.setMaskedCorners_(12); // bottom-left (4) | bottom-right (8)
      parts.mainView.setClipsToBounds_(true);
      if (cfg.material === "solid" && cfg.solidBg) parts.mainView.setBackgroundColor_(mwHexColor(cfg.solidBg));
      else if (mwUsesEffect(cfg)) parts.mainView.setBackgroundColor_(cls("UIColor").clearColor());
      else if (rec.orig.mvBg) parts.mainView.setBackgroundColor_(rec.orig.mvBg);
    } catch (e) {}
  }

  try { mwStyleTitleBar(parts, rec, cfg); } catch (e) { log("MilkyWayPro: titleBar", e); }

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
    if (o.winBg) win.setBackgroundColor_(o.winBg);
    wl.setShadowOpacity_(o.shOp);
    wl.setShadowRadius_(o.shRad);
    wl.setShadowOffset_(o.shOff);
    wl.setShadowPath_(o.shPath);
    if (o.shCol) wl.setShadowColor_(o.shCol);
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
  if (parts.titleLabel) {
    try { parts.titleLabel.setHidden_(o.lblHidden); parts.titleLabel.setAlpha_(o.lblAlpha); } catch (e) {}
    try { if (o.lblColor) parts.titleLabel.setTextColor_(o.lblColor); } catch (e) {}
    try { parts.titleLabel.setTextAlignment_(o.lblAlign); } catch (e) {}
  }
  if (parts.closeBtn) { try { parts.closeBtn.setAlpha_(o.closeAlpha); mwSetBg(parts.closeBtn, o.closeBg); } catch (e) {} }
  if (parts.minBtn) { try { parts.minBtn.setHidden_(o.minHidden); mwSetBg(parts.minBtn, o.minBg); } catch (e) {} }
  if (parts.maxBtn) { try { parts.maxBtn.setHidden_(o.maxHidden); mwSetBg(parts.maxBtn, o.maxBg); } catch (e) {} }
  if (parts.sizeBtn) { try { parts.sizeBtn.setHidden_(o.sizeHidden); mwSetBg(parts.sizeBtn, o.sizeBg); } catch (e) {} }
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
