// ArcDock - dock look + motion. Core Animation and CALayer properties on the dock view; nothing saved,
// so a respring clears it. Shape/look values come from the prefs (package.json).
const KEY = "alaaya.arcdock";

// 1.10: "Icon shape" options are shown as bilingual text (the menu shows the stored option text itself),
// so map them back to the keys below. Plain English values work too.
const AD_ICON_MASKS = { "system · عادي": "none", "circle · دائري": "circle", "rounded · مربع مستدير": "rounded", "square · مربع": "square",
  "circle": "circle", "rounded": "rounded", "square": "square" };
function adIconMaskPref() {
  const v = pref("iconMask");
  if (v === undefined || v === null) return "none";
  return AD_ICON_MASKS[String(v).trim()] || "none";
}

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
    else if (motion === "equalizer") { keyPath = "transform.scale.y"; from = 1.0; to = 1.0 + amplitude / 100.0; }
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
    if (!on || motion === "off") continue;
    if (changed || !dock.layer().animationForKey_(KEY)) addDock(dock, motion, duration, amplitude);
  }
  applyLabels();
  applyDots();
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
function adRelayout(list, n) {
  if (list.respondsToSelector_('setVisibleColumnRange:visibleRowRange:')) {
    const b = list.bounds(), w = b[2], h = b[3];
    if (w > 0 && h > 0) list.setVisibleColumnRange_visibleRowRange_([0, w >= h ? n : 1], [0, h > w ? n : 1]);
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
  // 1.9: stronger, clearly different offsets at the default arcDeg (6) so each shape is visible
  // on a 10-icon bar. Vertical offsets stay within ~20pt so icons stay inside the dock.
  if (shape === 'arc') return [u * rad * 1.6, 0, -Math.abs(u) * Math.max(16, deg * 2.2), 1];
  if (shape === 'fan') return [u * rad * 2.6, 0, -(1 - Math.abs(u)) * Math.max(14, deg * 1.8), 1];
  if (shape === 'radial') {
    const a = u * Math.max(rad * 4, 30 * Math.PI / 180);
    return [a, Math.sin(a) * 24, -Math.abs(u) * 12, 0.94];
  }
  if (shape === 'stack3d') return [u * rad * 2.2, -u * 5, -(1 - Math.abs(u)) * 20, 0.82 + 0.18 * (1 - Math.abs(u))];
  if (shape === 'grid25') return [0, 0, (i % 2) ? 17 : -17, 0.82];
  return [0, 0, 0, 1];
}
function adPlace(view, s, rot, dx, dy) {
  const c = Math.cos(rot), sn = Math.sin(rot);
  view.setTransform_([s * c, s * sn, -s * sn, s * c, dx, dy]);
}
// 1.8: overall icon size + row spacing, folded into the single absolute transform adFit sets.
// Both are read only while ArcDock is enabled; at their defaults (1.0 / 0) nothing changes vs 1.7.
function adNum(v, d) {
  const x = Number(v);
  return Number.isFinite(x) ? x : d;
}
function adFit(list, n, next) {
  const b = list.bounds(), w = b[2], h = b[3], vertical = h > w;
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
  const enabled = !!pref('enabled');
  const allMul = enabled ? Math.max(0.6, Math.min(1.4, adNum(pref('allIconScale'), 1))) : 1;
  let gap = enabled ? Math.max(-6, Math.min(16, adNum(pref('iconSpacing'), 0))) : 0;
  const order = icons.slice().sort((x, y) => x.center()[vertical ? 1 : 0] - y.center()[vertical ? 1 : 0]);
  const count = order.length, mid = (count - 1) / 2;
  // pass 1: the 1.7 scale of every icon, times allIconScale; remember which views we may write
  const items = order.map((view, idx) => {
    const vb = view.bounds(), vw = vb[2], vh = vb[3];
    const sp = shapeAt(shape, deg, idx, count);
    const s = Math.min(cap, (pitch - 4) / (vertical ? vh : vw), Math.min(w, h) / (vertical ? vw : vh)) * sp[3];
    const old = adScaled.find(e => e.view.isEqual_(view));
    const t = view.transform();
    const same = (arr) => t.length === 6 && arr && t.every((v, k) => Math.abs(v - arr[k]) < 0.0001);
    // 1.9: always re-apply our absolute transform. The old guard skipped an icon whenever its
    // transform was neither identity nor exactly our last one (e.g. after SpringBoard relaid it
    // out), and it could then stay skipped. ArcDock owns dock icon transforms while enabled.
    const writable = true;
    // size of the icon along the row after rotation
    const c = Math.cos(sp[0]), sn = Math.sin(sp[0]);
    const along = vertical ? Math.abs(sn) * vw + Math.abs(c) * vh : Math.abs(c) * vw + Math.abs(sn) * vh;
    return { view, idx, sp, s, writable, along };
  });
  // No-overlap clamp, only when a new control is off its default. Neighbouring centres end up
  // pitch + gap apart (shape offsets ignored, so conservative): keep the widest icon along the
  // row <= pitch + gap - 1. A negative gap is limited first; a bigger allIconScale is then
  // limited to the room left, but never below the 1.7 size.
  let mul = allMul;
  if (allMul !== 1 || gap !== 0) {
    const base = Math.max.apply(null, items.map(it => (it.s > 0 ? it.s * it.along : 0)));
    if (gap < 0 && base > 0) gap = Math.max(gap, Math.min(0, base * Math.min(allMul, 1) + 1 - pitch));
    if (allMul > 1 && base > 0) {
      const room = pitch + gap - 1;
      if (base * allMul > room) mul = Math.max(1, Math.min(allMul, room / base));
    }
  }
  items.forEach(it => {
    if (!(it.s > 0) || !it.writable) return;
    const s = it.s * mul;
    const sp = it.sp;
    let dx = sp[1], dy = sp[2];
    if (gap !== 0) {
      const shift = (it.idx - mid) * gap;
      if (vertical) dy += shift; else dx += shift;
    }
    const c = Math.cos(sp[0]), sn = Math.sin(sp[0]);
    const nt = [s * c, s * sn, -s * sn, s * c, dx, dy];
    adPlace(it.view, s, sp[0], dx, dy);
    next.push({ view: it.view, t: nt });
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

// 1.10: icon silhouette (Icon shape) + icon fade, on the icon image view only, so labels and badges stay.
// Originals are saved the first time ArcDock touches an image view and put back when the pref returns to
// none / 1.0, when ArcDock is turned off, or when the icon leaves the dock. Re-applied every adUpdate pass.
let adStyled = [];      // { view, radius, masks, curve, mask, alpha }
let adSwitchOn = true;  // the ArcDock switch in the Tweaks tab
let adStyleLogged = false;

function adImageViewOf(icon) {
  for (const name of ["iconImageView", "_iconImageView", "currentImageView"]) {
    try {
      if (!icon.respondsToSelector_(name)) continue;
      const v = icon.call(name);
      if (v && v.respondsToSelector_("layer")) return v;
    } catch (e) {}
  }
  try {
    for (const s of icon.subviews() || []) {
      const n = String(s.class());
      if (/IconImage/i.test(n) && !/Badge/i.test(n)) return s;
    }
  } catch (e) {}
  return null;
}

function adDockIconViews() {
  const out = [];
  const add = (v) => { try { if (!out.some(x => x.isEqual_(v))) out.push(v); } catch (e) {} };
  for (const st of adStates) {
    try { for (const v of st.list.subviews() || []) { try { if (v.isKindOfClass_("SBIconView")) add(v); } catch (e) {} } } catch (e) {}
  }
  for (const v of dockIcons()) add(v);
  return out;
}

function adRememberStyle(view) {
  const old = adStyled.find(e => e.view.isEqual_(view));
  if (old) return old;
  const l = view.layer();
  const e = { view, radius: 0, masks: false, curve: null, mask: null, alpha: 1 };
  try { e.radius = Number(l.cornerRadius()) || 0; } catch (err) {}
  try { e.masks = !!l.masksToBounds(); } catch (err) {}
  try { if (l.respondsToSelector_("cornerCurve")) { const c = l.cornerCurve(); if (c) e.curve = String(c); } } catch (err) {}
  try { const m = l.mask(); if (m) e.mask = m; } catch (err) {}
  try { const a = Number(view.alpha()); if (Number.isFinite(a)) e.alpha = a; } catch (err) {}
  adStyled.push(e);
  return e;
}

function adRestoreStyle(e) {
  try {
    const l = e.view.layer();
    l.setCornerRadius_(e.radius);
    l.setMasksToBounds_(e.masks);
    if (e.curve) try { l.setCornerCurve_(e.curve); } catch (err) {}
    try { const m = l.mask(); if ((m ? true : false) !== (e.mask ? true : false)) l.setMask_(e.mask); } catch (err) {}
  } catch (err) {}
  try { if (Math.abs(Number(e.view.alpha()) - e.alpha) > 0.005) e.view.setAlpha_(e.alpha); } catch (err) {}
}

function adApplyIconStyle() {
  const live = adSwitchOn && !!pref("enabled");
  let shape = live ? adIconMaskPref() : "none";
  if (shape !== "circle" && shape !== "rounded" && shape !== "square") shape = "none";
  let fade = live ? adNum(pref("iconFade"), 1) : 1;
  fade = Math.max(0.3, Math.min(1, fade));
  const wantMask = shape !== "none", wantFade = fade < 0.995;
  const styled = [];
  if (wantMask || wantFade) {
    for (const icon of adDockIconViews()) {
      const img = adImageViewOf(icon);
      if (!img) {
        if (!adStyleLogged) { adStyleLogged = true; log("ArcDock: icon image view not found on", String(icon.class())); }
        continue;
      }
      try {
        const e = adRememberStyle(img);
        styled.push(e);
        const l = img.layer();
        if (wantMask) {
          const b = img.bounds(), side = Math.min(Number(b[2]) || 0, Number(b[3]) || 0);
          if (side > 1) {
            const r = shape === "circle" ? side / 2 : shape === "rounded" ? side * 0.26 : 0;
            // the system squircle is a mask on the image layer; drop it so our clip is the one that shows
            try { if (l.mask()) l.setMask_(null); } catch (err) {}
            if (Math.abs(Number(l.cornerRadius()) - r) > 0.01) l.setCornerRadius_(r);
            if (!l.masksToBounds()) l.setMasksToBounds_(true);
            if (e.curve) try { l.setCornerCurve_("circular"); } catch (err) {}
          }
        } else {
          l.setCornerRadius_(e.radius);
          l.setMasksToBounds_(e.masks);
          if (e.curve) try { l.setCornerCurve_(e.curve); } catch (err) {}
          try { const m = l.mask(); if ((m ? true : false) !== (e.mask ? true : false)) l.setMask_(e.mask); } catch (err) {}
        }
        const a = wantFade ? fade : e.alpha;
        if (Math.abs(Number(img.alpha()) - a) > 0.005) img.setAlpha_(a);
      } catch (err) { log("ArcDock: icon style", err); }
    }
  }
  // put back every image view we styled before but no longer style (pref back to default, disabled, or gone)
  const keep = [];
  for (const e of adStyled) {
    if (styled.some(x => x.view.isEqual_(e.view))) { keep.push(e); continue; }
    adRestoreStyle(e);
  }
  adStyled = keep;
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
  // 1.9: only restore icons ArcDock no longer manages (disabled, or gone from the dock list).
  // Before, this also reset icons that adFit had just re-applied in this same pass, so shapes
  // and the fit scale were wiped every other pass.
  for (const e of adScaled) try {
    if (next.some(n => n.view.isEqual_(e.view))) continue;
    const t = e.view.transform();
    if (t.length === 6 && e.t && t.every((v, k) => Math.abs(v - e.t[k]) < 0.0001)) e.view.setTransform_([1, 0, 0, 1, 0, 0]);
  } catch (err) {}
  adScaled = next;
  try { adApplyIconStyle(); } catch (e) { log('ArcDock: icon style ' + e); }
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
onSwitch(on => { adSwitchOn = on; adOn = on && !!pref('iconsOn'); adNextScan = 0; adUpdate(); });
every(3, () => { if (adOn || !!pref('enabled')) adUpdate(); });
adOn = !!pref('iconsOn') && !!pref('enabled');
adUpdate();
