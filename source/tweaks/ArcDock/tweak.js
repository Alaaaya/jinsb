// ArcDock - the dock moves: bob (up and down), pulse (grows), wobble (tilts), arc (lifts along an arc), slide (sideways).
// Core Animation on the dock view's layer only; nothing saved, so a respring clears it.
const KEY = "alaaya.arcdock";

function docks() {
  const out = [];
  for (const name of ["SBDockView", "SBFloatingDockView"]) {
    try { for (const v of views(name)) out.push(v); } catch (e) { log("ArcDock: views", name, e); }
  }
  return out;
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
    if (!on || motion === "off") clearDock(dock);
    else addDock(dock, motion, duration, amplitude);
  }
}

let active = true;
apply();
onPrefs(apply);
onSwitch(state => { active = state; apply(); });
every(2, () => { if (active) apply(); });
