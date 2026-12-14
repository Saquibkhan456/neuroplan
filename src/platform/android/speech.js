// Android only: talking through the phone's own recognizer (the web view has none).
// A classic script; it must load before main.js, which looks for SpeechRecognition when it starts.
(() => {
  'use strict';
  const Cap = window.Capacitor;
  if (!Cap?.isNativePlatform?.()) return;
  const P = Cap.Plugins, SPEECH = P.SpeechRecognition;
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // ---------- talking: a small stand-in for the browser's SpeechRecognition ----------
  // Android listens for one stretch of speech at a time; the app (src/) already restarts it after each pause.
  class NativeSR {
    constructor() { this.lang = 'en-GB'; this.continuous = true; this.interimResults = true; this.onresult = this.onerror = this.onend = null; this._h = []; this._ended = false; }
    async start() {
      try {
        let perm = await SPEECH.checkPermissions();
        if (perm.speechRecognition !== 'granted') perm = await SPEECH.requestPermissions();
        if (perm.speechRecognition !== 'granted') { this.onerror?.({ error: 'not-allowed' }); return this._end(); }
        const { available } = await SPEECH.available();
        if (!available) { this.onerror?.({ error: 'service-not-allowed' }); return this._end(); }
        this._h.push(await SPEECH.addListener('partialResults', d => {
          const t = (d.matches || [])[0]; if (!t || this._ended) return;
          const res = [{ 0: { transcript: t }, isFinal: false, length: 1 }];
          this.onresult?.({ results: res });
        }));
        await SPEECH.start({ language: this.lang, partialResults: true, popup: false, maxResults: 1 });
        // The plugin doesn't always say when it stops (e.g. after silence), so check.
        await wait(600);
        while (!this._ended) {
          const { listening } = await SPEECH.isListening().catch(() => ({ listening: false }));
          if (!listening) break;
          await wait(400);
        }
        await wait(700); // the last words arrive just after it stops
      } catch (e) {
        if (/permission/i.test(String(e?.message || e))) this.onerror?.({ error: 'not-allowed' });
      }
      this._end();
    }
    stop() { SPEECH.stop().catch(() => {}); }
    abort() { this.stop(); }
    _end() {
      if (this._ended) return; this._ended = true;
      this._h.forEach(h => h.remove?.()); this._h = [];
      this.onend?.();
    }
  }
  if (SPEECH) window.SpeechRecognition = NativeSR;
})();
