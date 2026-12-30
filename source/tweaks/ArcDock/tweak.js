// ArcDock - dock look + motion. Core Animation and CALayer properties on the dock view; nothing saved,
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

function applyLook(dock) {
  try {
    const layer = dock.layer();
    const radius = Number(pref("cornerRadius")) || 0;
    if (radius > 0) layer.setCornerRadius_(radius);
    const bg = String(pref("backgroundMode"));
    if (bg === "clear") layer.setBackgroundColor_(null);
    else if (bg === "color" || bg === "gradient") {
      const c = hexColor(pref("bgColor"), 0.85); if (c) layer.setBackgroundColor_(c);
    }
    if (!!pref("shadowOn")) {
      layer.setShadowOpacity_(0.35);
      layer.setShadowRadius_(12);
      layer.setShadowOffset_(0);
    }
    const shape = String(pref("shape"));
    if (shape === "pill" || shape === "shelf") {
      try { layer.setMasksToBounds_(false); } catch (e) {}
    }
  } catch (e) { log("ArcDock: look", e); }
}

function clearDock(dock) { try { dock.layer().removeAnimationForKey_(KEY); } catch (e) {} }

function addDock(dock, motion, duration, amplitude) {
  try {
    const layer = dock.layer();
    if (layer.animationForKey_(KEY)) return;                         // already moving
    let keyPath = "transform.translation.y", from = 0, to = -amplitude;
    if (motion === "pulse") { keyPath = "transform.scale"; from = 1.0; to = 1.0 + amplitude / 100.0; }
    else if (motion === "wobble") { keyPath = "transform.rotation.z"; from = -amplitude / 100.0; to = amplitude / 100.0; }
    else if (motion === "arc") { keyPath = "transform.rotation.x"; from = -amplitude / 100.0; to = amplitude / 100.0; }
    else if (motion === "slide") { keyPath = "transform.translation.x"; from = -amplitude; to = amplitude; }
    else if (motion === "bounce") { keyPath = "transform.translation.y"; from = 0; to = -amplitude; }
    else if (motion === "equalizer") { keyPath = "transform.scale.y"; from = 1.0; to = 1.0 + amplitude / 100.0; }
    const anim = cls("CABasicAnimation").animationWithKeyPath_(keyPath);
    anim.setDuration_(duration);
    anim.setFromValue_(from);
    anim.setToValue_(to);
    anim.setAutoreverses_(true);
    anim.setRepeatCount_(1e9);
    anim.setTimingFunction_(cls("CAMediaTimingFunction").functionWithName_("easeInEaseOut"));
    layer.addAnimation_forKey_(anim, KEY);
    log("ArcDock:", motion, "duration", duration, "amplitude", amplitude, "on", String(dock.class()));
  } catch (e) { log("ArcDock: add", e); }
}

function apply() {
  const on = !!pref("enabled");
  const motion = String(pref("motion"));
  const duration = Number(pref("duration"));
  const amplitude = Number(pref("amplitude"));
  for (const dock of docks()) {
    applyLook(dock);
    if (!on || motion === "off") clearDock(dock);
    else addDock(dock, motion, duration, amplitude);
  }
}

let active = true;
apply();
onPrefs(apply);
onSwitch(state => { active = state; apply(); });
every(2, () => { if (active) apply(); });      // a dock that was made later
