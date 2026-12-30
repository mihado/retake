/* The arithmetic the page depends on, apart from the page so it can be tested (tests/test_ours.py). */
(function (root) {
  const T = {
    // the frame on the screen at t: frame n lasts from n/fps to (n+1)/fps. The 0.001 forgives a time cut off in the last digit.
    frameOf: (t, fps) => Math.floor((t || 0) * fps + 0.001),
    // the middle of that frame: seeking there always shows it
    mid: (t, fps) => (T.frameOf(t, fps) + 0.5) / fps,
    // the same moment in the other version (see film.py); null when its shot isn't there
    mapT(segs, t, fps) {
      for (const [a0, a1, b0, b1] of segs || []) if (t >= a0 - 0.001 && t < a1 - 0.001) return b0 + Math.max(0, Math.min(t - a0, b1 - b0 - 1 / fps));
      return null;
    },
    // may the picture be saved? Not while the file is loading or seeking: it is black then.
    ready: (v) => v.readyState >= 2 && !v.seeking,
  };
  if (typeof module !== 'undefined') module.exports = T; else root.TIMING = T;
})(this);
