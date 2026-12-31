// SwitcherStyle - ten looks for the App Switcher cards (from the SwitcherStyle preview pack):
// card radius, corner curve, surface colour, accent rim, shadow and the layout (fan / stack / spread / orbit).
// Only CALayer / view properties on SpringBoard's switcher views; a respring puts everything back.

const SS_ID = "alaaya.switcherstyle";
const SS_STYLES = {
  atelier:  { layout: "fan",    radius: 22, rotation: 8,  gap: 22, surface: "FAF8F3", ink: "272922", accent: "6A7152", bg: "E7E2D8" },
  noir:     { layout: "stack",  radius: 16, rotation: 0,  gap: 18, surface: "252B28", ink: "F0EADB", accent: "CEB77F", bg: "161918" },
  glass:    { layout: "fan",    radius: 28, rotation: 11, gap: 24, surface: "EFFAFFD0", ink: "213F49", accent: "356E80", bg: "CCE3EA" },
  folio:    { layout: "spread", radius: 3,  rotation: 0,  gap: 20, surface: "FFFCF4", ink: "2C2C27", accent: "AD482D", bg: "ECE9DF" },
  orbit:    { layout: "orbit",  radius: 32, rotation: 15, gap: 28, surface: "394358", ink: "F2EAD9", accent: "E9BC7B", bg: "252C3A" },
  bloom:    { layout: "fan",    radius: 42, rotation: 13, gap: 26, surface: "FFF1E8", ink: "623F47", accent: "9D4C67", bg: "E9D7D2" },
  terminal: { layout: "spread", radius: 0,  rotation: 0,  gap: 16, surface: "1E3027", ink: "D8F0B7", accent: "B0D982", bg: "13221D" },
  cobalt:   { layout: "stack",  radius: 8,  rotation: 0,  gap: 20, surface: "EFEFE7", ink: "172751", accent: "E3EF85", bg: "183DCC" },
  clay:     { layout: "orbit",  radius: 34, rotation: 9,  gap: 28, surface: "EDD5B8", ink: "5A4734", accent: "5A4734", bg: "B66F50" },
  outline:  { layout: "spread", radius: 14, rotation: 0,  gap: 20, surface: "F5F5ED", ink: "1A6264", accent: "1A6264", bg: "F5F5ED" },
};

function ssOn() {
  let on = pref("enabled");
  if (on === undefined || on === null) on = true;   // a missing setting counts as on
  return !!on;
}
function ssStyle() {
  const id = String(pref("style") || "atelier");   // the choice text itself (ss:atelier / atelier)
  const key = id.replace(/^ss:/, "").trim().toLowerCase();
  return { id: SS_STYLES[key] ? key : "atelier", s: SS_STYLES[key] || SS_STYLES.atelier };
}
function ssNum(key, dflt) { const v = Number(pref(key)); return Number.isFinite(v) && v > 0 ? v : dflt; }

function ssColor(hex, alpha) {
  try {
    const s = String(hex || "202020").replace("#", "");
    const r = parseInt(s.substr(0, 2), 16) / 255, g = parseInt(s.substr(2, 2), 16) / 255, b = parseInt(s.substr(4, 2), 16) / 255;
    const a = s.length >= 8 ? parseInt(s.substr(6, 2), 16) / 255 : (alpha === undefined ? 1 : alpha);
    return cls("UIColor").colorWithRed_green_blue_alpha_(r, g, b, Number.isFinite(a) ? a : 1);
  } catch (e) { return null; }
}

// Card views of the switcher, in the order SpringBoard lays them out.
const SS_PAGE_CLASSES = ["SBAppSwitcherPageView", "SBDeckSwitcherPageView", "SBFluidSwitcherItemContainer", "SBAppSwitcherPageContentView"];
function ssCards() {
  const out = [];
  for (const n of SS_PAGE_CLASSES) {
    try {
      const vs = views(n);
      for (const v of vs) if (!out.some(x => x.isEqual_(v))) out.push(v);
    } catch (e) {}
  }
  // One card per page: when both a page view and its content view are listed, keep the outer one.
  const kept = [];
  for (const v of out) {
    let inner = false;
    try {
      for (const k of kept) if (v.isDescendantOfView_(k)) { inner = true; break; }
    } catch (e) {}
    if (!inner) kept.push(v);
  }
  // Left to right by the middle of each card.
  kept.sort((a, b) => {
    try { return a.center()[0] - b.center()[0]; } catch (e) { return 0; }
  });
  return kept;
}

function ssStyleCard(card, st, radius, accent, shadow, rim) {
  let layer = null;
  try { layer = card.layer(); } catch (e) { layer = null; }
  if (!layer) return;
  try { if (Math.abs(Number(layer.cornerRadius()) - radius) > 0.01) layer.setCornerRadius_(radius); } catch (e) {}
  try { layer.setValue_forKey_(1, "cornerCurve"); } catch (e) {}      // continuous corners
  try { layer.setMasksToBounds_(true); } catch (e) {}
  try { card.setClipsToBounds_(true); } catch (e) {}
  const surface = ssColor(st.surface, 1);
  if (surface) { try { layer.setBackgroundColor_(surface); } catch (e) {} }
  const ac = ssColor(st.accent, 0.85);
  if (ac) {
    try { layer.setBorderColor_(ac); } catch (e) {}
    try { layer.setBorderWidth_(rim ? 1.25 : 0); } catch (e) {}
  }
  if (shadow) {
    try { layer.setShadowColor_(ssColor("000000", 1)); layer.setShadowOpacity_(0.28); layer.setShadowRadius_(18); layer.setShadowOffset_([0, 8]); } catch (e) {}
  } else {
    try { layer.setShadowOpacity_(0); } catch (e) {}
  }
}

// fan / orbit / stack / spread: a flat affine transform on each card (angle, scale, lift).
function ssLayout(cards, st, rotScale, gapScale) {
  const n = cards.length;
  if (!n) return;
  const mid = (n - 1) / 2;
  const rot = (st.rotation * rotScale) * Math.PI / 180;
  const lift = st.gap * gapScale;
  for (let i = 0; i < n; i++) {
    const d = i - mid;                       // -mid .. +mid
    let s = 1, a = 0, dx = 0, dy = 0;
    if (st.layout === "fan") { a = d * rot * 0.18; dy = Math.abs(d) * lift * 0.35; s = 1 - Math.abs(d) * 0.02; }
    else if (st.layout === "orbit") { a = d * rot * 0.14; dx = d * lift * 0.6; dy = Math.abs(d) * lift * 0.45; s = 1 - Math.abs(d) * 0.035; }
    else if (st.layout === "stack") { dx = d * lift * 0.35; dy = Math.abs(d) * lift * 0.3; s = 1 - Math.abs(d) * 0.05; }
    else { dx = d * (lift - 20) * 0.4; s = 1 - Math.abs(d) * 0.01; }   // spread: wider gaps, no turn
    const c = Math.cos(a), sn = Math.sin(a);
    const t = [s * c, s * sn, -s * sn, s * c, dx, dy];
    try {
      const cur = cards[i].transform();
      let same = !!cur && cur.length === 6;
      if (same) for (let k = 0; k < 6; k++) if (Math.abs(cur[k] - t[k]) > 0.0005) { same = false; break; }
      if (!same) cards[i].setTransform_(t);
    } catch (e) {}
  }
}

function ssApply() {
  const on = ssOn();
  const { s: st } = ssStyle();
  const radius = Math.round(st.radius * ssNum("radiusScale", 100) / 100);
  const rotScale = ssNum("rotationScale", 100) / 100;
  const gapScale = ssNum("gapScale", 100) / 100;
  const shadow = !!pref("shadow"), rim = !!pref("rim");
  const cards = ssCards();
  if (!cards.length) return;
  if (!on) {
    for (const c of cards) {
      try { c.setTransform_([1, 0, 0, 1, 0, 0]); c.layer().setBorderWidth_(0); c.layer().setShadowOpacity_(0); } catch (e) {}
    }
    return;
  }
  for (const c of cards) ssStyleCard(c, st, radius, ssColor(st.accent, 0.85), shadow, rim);
  if (pref("layoutOn") === undefined || pref("layoutOn")) ssLayout(cards, st, rotScale, gapScale);
}

// Tint the switcher's backdrop and the app titles with the style's ink colour.
function ssBackdrop(st) {
  if (!(pref("tintOn") === undefined || pref("tintOn"))) return;
  const ink = ssColor(st.ink, 1);
  if (!ink) return;
  try {
    for (const v of views("SBFluidSwitcherViewController")) {
      try { v.view().setBackgroundColor_(ssColor(st.bg, 1)); } catch (e) {}
    }
  } catch (e) {}
}

let ssBusy = false;
function ssRefresh() {
  if (ssBusy) return;
  ssBusy = true;
  try { const { s: st } = ssStyle(); ssApply(); ssBackdrop(st); } catch (e) { log("SwitcherStyle: refresh", e); }
  ssBusy = false;
}

// Hook the switcher when it appears / lays out, so the cards get the look before they are seen.
for (const [cn, sel] of [
  ["SBFluidSwitcherViewController", "viewWillAppear:"],
  ["SBFluidSwitcherViewController", "viewDidAppear:"],
  ["SBAppSwitcherPageView", "layoutSubviews"],
]) {
  try {
    if (!cls(cn)) continue;
    hook(cn, sel, (self, orig, ...a) => {
      const r = orig(...a);
      try { after(0.05, ssRefresh); } catch (e) {}
      return r;
    });
  } catch (e) { log("SwitcherStyle: hook", cn, sel, e); }
}

const ssStop = every(1.2, ssRefresh);
onPrefs(() => { ssRefresh(); });
onSwitch(() => { ssRefresh(); });
ssRefresh();
log("SwitcherStyle: on", ssStyle().id, "cards", ssCards().length);
