// The staff scanner's QR reader off the page's thread (scanning round, 2026-12-22, S03). Hand-written, not a vendor
// build: app.src.html (_scanWk) starts it on a phone without BarcodeDetector (every iPhone) and sends it the guide
// square of a camera frame - an ImageBitmap where OffscreenCanvas exists, else the frame's pixels - and which way round
// to read it (normal or light-on-dark, one per frame in turn). It answers {id, txt} with the code's text, or ''.
// The name carries a number as everything in vendor/ does (cached by name): change the file, change the number
// (and the two places that name it: service-worker.js's shell list and _scanWk).
/* global jsQR, OffscreenCanvas */
importScripts('jsqr-1.4.0.min.js');
let cv = null, g = null;
self.onmessage = (ev) => {
  const m = ev.data || {};
  let txt = '';
  try {
    let data, w, h;
    if (m.bmp) {
      w = m.bmp.width; h = m.bmp.height;
      if (!cv) { cv = new OffscreenCanvas(w, h); g = cv.getContext('2d', { willReadFrequently: true }); }
      if (cv.width !== w) cv.width = w;
      if (cv.height !== h) cv.height = h;
      g.drawImage(m.bmp, 0, 0);
      try { m.bmp.close(); } catch (e) { /* already closed */ }
      data = g.getImageData(0, 0, w, h).data;
    } else {
      data = new Uint8ClampedArray(m.buf); w = m.w; h = m.h;
    }
    const code = jsQR(data, w, h, { inversionAttempts: m.inv ? 'onlyInvert' : 'dontInvert' });
    if (code && code.data) txt = code.data;
  } catch (e) { txt = ''; }
  self.postMessage({ id: m.id, txt });
};
self.postMessage({ ready: true });
