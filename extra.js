'use strict';
// What the app has on top of the sheet: a progression that follows what you really lift, for any exercise, without tiers.
const ADAPT = 'Adaptive';
WF.adapt = 'w'; ENGINE_LABEL.adapt = ADAPT; FACTORS.adapt = {ramp: .9}; ENGINE_KEYS.unshift('adapt');
STYLE_PRESETS.unshift([ADAPT, 'adapt', '3x8-12', 'ramp 90%', 'Follows what you lift: faster when it is easy, a step back when it is too heavy.']);
PROGRAM_PRESETS.unshift([ADAPT, ADAPT, ADAPT, ADAPT, 'Rep ranges that follow what you lift. No tiers.']);

ENGINES.adapt = {
  parse: ENGINES.double.parse,
  start: ENGINES.double.start,
  plan: ENGINES.double.plan,
  next: (st, L, sess) => weightNext_(st, L, sess, (s, J) => {
    const lo = L.sc.lo, hi = L.sc.hi, first = !isNum_(st.w);
    J.forEach(x => {
      if (!x.j.logged) return;
      const n = x.p.sets.length, done = (x.logs || []).slice(0, n).filter(l => l && isNum_(l.reps) && l.reps > 0), kgs = done.filter(l => isNum_(l.kg)).map(l => l.kg);
      if (!done.length) return;
      if (first && new Set(kgs).size > 1) return;                 // still looking for the weight in the first workout
      // The weight you really used: the heaviest one you did at least half of the sets with.
      const used = [...new Set(kgs)].sort((a, b) => b - a).find(k => kgs.filter(q => q === k).length * 2 >= kgs.length);
      let aim = clampInt_(s.r, lo, hi, lo);
      if (used !== undefined && used !== s.w) { if (used > 0 && isNum_(s.w)) aim = lo; s.w = used; s.miss = 0; }
      const low = Math.min(...done.filter(l => !isNum_(l.kg) || l.kg >= s.w).map(l => l.reps));
      if (low < lo - 3 && L.inc > 0 && s.w > 0) {                 // much too heavy: straight to a weight that fits
        s.w = Math.max(0, Math.min(r2_(s.w - L.inc), rnd_(epley_(s.w, low) / (1 + lo / 30), L.inc))); s.r = lo; s.miss = 0; return;
      }
      s.r = aim;
      if (done.length < n) return;                                // sets left out: the target stays
      if (low >= aim) {
        s.miss = 0;
        if (low < hi) { s.r = low + 1; return; }
        if (L.inc > 0) { s.w = r2_(s.w + L.inc * Math.min(3, 1 + Math.floor((low - hi) / 3))); s.r = lo; } else s.r = hi;
        return;
      }
      s.miss = (s.miss || 0) + 1;
      if (s.miss < 2) return;
      s.miss = 0;
      if (low >= lo || !(L.inc > 0)) s.r = Math.max(lo, low); else { s.w = Math.max(0, Math.min(r2_(s.w - L.inc), rnd_(s.w * .9, L.inc))); s.r = lo; }
    });
    return s;
  }),
  describe: L => L.sc.sets + '×' + L.sc.lo + '-' + L.sc.hi + '. Next time you aim for one rep more than your lowest set. Every set at ' + L.sc.hi + ' or more: +' + kgText_(L.inc) + ', and more than one step if you had reps to spare. Two misses in a row: a step back. If you use another weight than planned, it goes on from there.',
  status: ENGINES.double.status
};
{
  const fits = fits_, targets = withTargets_;
  // eslint-disable-next-line no-func-assign
  fits_ = (engine, t) => fits(engine === 'adapt' ? 'double' : engine, t);
  withTargets_ = (st, Lx, k, n, t) => targets(Lx.engine === 'adapt' && t && t.lastReps ? Object.assign({}, st, {r: t.lastReps.v}) : st, Lx, k, n, t);
}
