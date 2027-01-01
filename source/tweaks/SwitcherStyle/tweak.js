// SwitcherStyle 1.4 - ten looks for the App Switcher cards (from the SwitcherStyle preview pack).
// 1.4: the old hook (SBFluidSwitcherViewController viewDidAppear:) never fired on iOS 27.
// Now: find the switcher through SBMainSwitcherViewController (the class the working tweaks use),
// walk its real view tree, log every class once, and restyle the card views that are really there.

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

function ssOn() {
  try { let on = pref("enabled"); if (on === undefined || on === null) on = true; return !!on; } catch (e) { return false; }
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
function ssClassName(v) {
  let n = "";
  try { n = String(v.class()); } catch (e) { n = ""; }
  return n;
}

const SS_CARD_RE = /(SwitcherItemContainer|SwitcherItemView|SwitcherItem|AppSwitcherPage|AppSwitcherSnapshot|AppSwitcherContentView|DisplayItemView|DeckSwitcher|SwitcherCard|SwitcherPageContent)/;
const SS_SKIP_RE = /(RootView|ScrollView|PageDot|PageLabel|Indicator|IconView|Label)/;

// Find the switcher controller (the one other jinsb tweaks already see on iOS 27).
function ssSwitcher() {
  const classes = ["SBMainSwitcherViewController", "SBFluidSwitcherViewController"];
  for (const cn of classes) {
    let C = null;
    try { C = cls(cn); } catch (e) { C = null; }
    if (!C) continue;
    let s = null;
    try {
      if (C.respondsToSelector_("sharedInstanceIfExists")) s = C.sharedInstanceIfExists();
      if (!s && C.respondsToSelector_("sharedInstance")) s = C.sharedInstance();
      if (!s && C.respondsToSelector_("sharedInstanceIfNecessary")) s = C.sharedInstanceIfNecessary();
    } catch (e) { s = null; }
    if (!s) continue;
    let open = false;
    for (const sel of ["isVisible", "isAnySwitcherVisible", "isSwitcherVisible"]) {
      try { if (s.respondsToSelector_(sel) && s.call(sel)) { open = true; break; } } catch (e) {}
    }
    let root = null;
    try { root = s.view(); } catch (e) { root = null; }
    if (open && root) return { open: true, root: root, name: cn, visible: true };
    return { open: !!open, root: root, name: cn, visible: !!open };
  }
  return { open: false, root: null, name: null, visible: false };
}

// Every view under root (subviews only), breadth first, capped.
function ssWalk(root, maxDepth, maxNodes) {
  const out = [];
  const q = [[root, 0]];
  let i = 0;
  while (i < q.length && out.length < maxNodes) {
    const it = q[i++]; const v = it[0], d = it[1];
    if (!v) continue;
    out.push(v);
    if (d >= maxDepth) continue;
    let subs = [];
    try { subs = v.subviews() || []; } catch (e) { subs = []; }
    for (const s of subs) if (s) q.push([s, d + 1]);
  }
  return out;
}

let ssHistKey = "";
let ssMatched = 0;

function ssApply(root, st, radius, accent, surface, rim, shadow, tint) {
  const all = ssWalk(root, 9, 700);
  const hist = {};
  const cards = [];
  for (const v of all) {
    const n = ssClassName(v);
    hist[n] = (hist[n] || 0) + 1;
    if (!n || !SS_CARD_RE.test(n) || SS_SKIP_RE.test(n)) continue;
    cards.push(v);
  }
  // one histogram per switcher opening, to see what iOS 27 really builds
  const key = Object.keys(hist).sort().join(",");
  if (key !== ssHistKey) {
    ssHistKey = key;
    const top = Object.keys(hist).sort((a, b) => hist[b] - hist[a]).slice(0, 28).map(k => k + "=" + hist[k]).join(" ");
    log("SwitcherStyle: tree nodes=" + all.length + " " + top);
  }
  if (tint) { try { root.setBackgroundColor_(ssColor(st.bg, 1)); } catch (e) {} }
  let done = 0;
  for (const v of cards) {
    try {
      const l = v.layer();
      l.setCornerRadius_(radius);
      l.setCornerCurve_("continuous");
      l.setMasksToBounds_(true);
      if (rim && accent) { l.setBorderColor_(accent); l.setBorderWidth_(st.rim); } else { l.setBorderWidth_(0); }
      if (surface) { try { l.setBackgroundColor_(surface); } catch (e) {} }
      done++;
    } catch (e) {}
  }
  if (done !== ssMatched) { ssMatched = done; log("SwitcherStyle: cards=" + done + " of " + all.length + " nodes, r=" + radius + " style=" + ssStyle().id + " rim=" + (rim ? st.rim : 0) + " shadow=" + (shadow ? st.shadow : 0)); }
}

let ssBusy = false;
function ssRefresh() {
  if (ssBusy) return;
  ssBusy = true;
  try {
    const on = ssOn();
    if (!on) { ssBusy = false; return; }
    const sw = ssSwitcher();
    if (!sw || !sw.root || !sw.visible) { ssBusy = false; return; }
    const { s: st } = ssStyle();
    const radius = Math.round(st.radius * ssNum("radiusScale", 100) / 100);
    const rim = ssFlag("rim", st.rim > 0);
    const shadow = ssFlag("shadow", st.shadow > 0);
    const tint = ssFlag("tintOn", true);
    ssApply(sw.root, st, radius, ssColor(st.accent, 0.85), ssColor(st.surface, 1), rim, shadow, tint);
  } catch (e) { log("SwitcherStyle: refresh", e); }
  ssBusy = false;
}

try {
  const sw = ssSwitcher();
  log("SwitcherStyle: v1.4 switcher class=" + (sw.name || "none") + " visible=" + sw.visible + " style=" + ssStyle().id);
  const C = cls("SBMainSwitcherViewController");
  if (C) {
    let ok = false;
    try { ok = hook("SBMainSwitcherViewController", "viewDidAppear:", (self, orig, a) => { const r = orig(a); after(0.1, ssRefresh); return r; }); } catch (e) {}
    log("SwitcherStyle: hook SBMainSwitcherViewController viewDidAppear: " + ok);
  } else { log("SwitcherStyle: no class SBMainSwitcherViewController"); }
  every(0.5, ssRefresh);
  onPrefs(() => { ssHistKey = ""; ssMatched = -1; ssRefresh(); });
} catch (e) { log("SwitcherStyle: start", e); }
