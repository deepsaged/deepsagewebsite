/* Install block and installer links (docs/sdd/2026-12-23-game-pages-to-launcher-installs.md, REQ-GI4, GI5, GI12).
 * Shows the visitor the one launcher download that works on their device, or a button that sends the page to their computer.
 * Nothing is sent to us except: the anonymous download beacon (telemetry contract v1.13) and, after analytics consent,
 *   app_download {asset, os, item_id}  one per click on a download link, to Google Analytics
 *   install_step {step, os, item_id}   step: send_link | howto_open | other_systems */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.DsInstall = api;
    if (root.document) api.init(root.document, root.navigator);
  }
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  /* iPhones say "like Mac OS X" and iPads call themselves a Mac: check them first, an iPad by its touch points.
   * Android phones also say "Linux". */
  function detectOs(ua, touchPoints) {
    if (/Android/.test(ua)) return 'android';
    if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
    if (/Windows/.test(ua)) return 'windows';
    if (/Macintosh|Mac OS X/.test(ua)) return touchPoints > 1 ? 'ios' : 'mac';
    if (/Linux|X11/.test(ua)) return 'linux';
    return '';
  }

  function step(name, os) {
    if (typeof root.dsTrack === 'function') root.dsTrack('install_step', { step: name, os: os || 'unknown', item_id: root.location ? root.location.pathname : '' });
  }

  /* Not named file_download: GA4 enhanced measurement sends that itself for .exe links, so it would count twice. */
  function downloaded(asset, os) {
    if (typeof root.dsTrack === 'function') root.dsTrack('app_download', { asset: asset, os: os || 'unknown', item_id: root.location ? root.location.pathname : '' });
  }

  /* The block holds one variant per device, all hidden, and a plain launcher link for everyone else. */
  function showVariant(block, os) {
    var mine = os && block.querySelector('[data-install-os~="' + os + '"]');
    if (!mine) return false;
    mine.hidden = false;
    block.querySelector('[data-install-default]').hidden = true;
    return true;
  }

  function copyFallback(text, doc) {
    var tmp = doc.createElement('textarea');
    tmp.value = text;
    tmp.style.position = 'fixed';
    tmp.style.opacity = '0';
    doc.body.appendChild(tmp);
    tmp.select();
    var ok = false;
    try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
    tmp.remove();
    return ok;
  }

  function sendLink(button, doc, nav) {
    var url = button.getAttribute('data-url'), title = button.getAttribute('data-title');
    if (nav.share) {
      return nav.share({ title: title, url: url }).then(function () { return 'share'; }, function () { return 'cancelled'; });
    }
    var write = nav.clipboard && nav.clipboard.writeText ? nav.clipboard.writeText(url).then(function () { return true; }, function () { return false; })
      : Promise.resolve(false);
    return write.then(function (ok) {
      if (!ok && !copyFallback(url, doc)) return 'failed';
      var label = button.getAttribute('data-label') || button.textContent;
      button.setAttribute('data-label', label);
      button.textContent = button.getAttribute('data-copied-label');
      setTimeout(function () { button.textContent = label; }, 2500);
      return 'copy';
    });
  }

  /* One anonymous beacon per real click on an enabled installer link: the asset and whether the owner marked this browser
   * (?ds_internal=1). Nothing identifies the visitor. */
  function beaconBody(a, internal) {
    return JSON.stringify({ asset: a.getAttribute('data-asset'), internal: internal });
  }

  function init(doc, nav) {
    var os = detectOs(nav.userAgent || '', nav.maxTouchPoints || 0);
    var qs = /[?&]ds_internal=([01])\b/.exec(root.location.search);
    try { if (qs) { if (qs[1] === '1') root.localStorage.setItem('ds_internal', '1'); else root.localStorage.removeItem('ds_internal'); } } catch (e) { /* storage blocked: counted as a visitor */ }
    Array.prototype.forEach.call(doc.querySelectorAll('[data-install]'), function (block) { showVariant(block, os); });

    doc.addEventListener('click', function (e) {
      if (!e.target || !e.target.closest) return;
      var a = e.target.closest('[data-asset]');
      if (a && a.getAttribute('aria-disabled') !== 'true') {
        downloaded(a.getAttribute('data-asset'), os);
        var internal = false;
        try { internal = root.localStorage.getItem('ds_internal') === '1'; } catch (err) { internal = false; }
        try { if (nav.sendBeacon) nav.sendBeacon('https://telemetry.deepsage.com/v1/download', beaconBody(a, internal)); } catch (err) { /* the download goes on */ }
        var steps = a.closest('[data-install-os]');
        steps = steps && steps.querySelector('details');
        if (steps) steps.open = true;                                     // the next steps appear as the download starts
      }
      var send = e.target.closest('[data-send-link]');
      if (send) sendLink(send, doc, nav).then(function (how) { if (how === 'share' || how === 'copy') step('send_link', os); });
      if (e.target.closest('[data-other-systems]')) step('other_systems', os);
      var summary = e.target.closest('summary');
      if (summary && summary.closest('[data-install], .launcher-card') && !summary.parentNode.open) step('howto_open', os);
    });
  }

  return { detectOs: detectOs, showVariant: showVariant, sendLink: sendLink, beaconBody: beaconBody, init: init };
});
