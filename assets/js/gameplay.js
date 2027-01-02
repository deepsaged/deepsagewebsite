/* Media slider of a game page: one gameplay clip and screenshots (docs/sdd/2026-12-23-game-pages-to-launcher-installs.md,
 * REQ-GI2, REQ-GI12). The clip is muted and loops; it starts on its own only when it is on screen and the visitor has not
 * asked for less motion or less data. Event: video_play {item_id, trigger: auto | user}, once per page view. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.DsGameplay = api;
    if (root.document) api.init(root.document, root);
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  function mayAutoplay(win) {
    var reduce = win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var net = win.navigator && win.navigator.connection;
    return !reduce && !(net && net.saveData);
  }

  function playReporter(win) {
    var sent = false;
    return function (trigger) {
      if (sent) return false;
      sent = true;
      if (typeof win.dsTrack === 'function') win.dsTrack('video_play', { item_id: win.location.pathname, trigger: trigger });
      return true;
    };
  }

  function initVideo(slider, win) {
    var video = slider.querySelector('video');
    if (!video) return null;
    var toggle = slider.querySelector('.media-toggle');
    var report = playReporter(win);
    var trigger = 'auto', stoppedByUser = !mayAutoplay(win), visible = false;
    function label() {
      toggle.setAttribute('aria-label', toggle.getAttribute(video.paused ? 'data-play' : 'data-pause'));
      toggle.classList.toggle('is-paused', video.paused);
    }
    function play() { var p = video.play(); if (p && p.catch) p.catch(label); }
    function sync() { if (visible && !video.hidden && !stoppedByUser) play(); else video.pause(); }
    video.addEventListener('playing', function () { report(trigger); label(); });
    video.addEventListener('pause', label);
    toggle.addEventListener('click', function () {
      stoppedByUser = !video.paused;
      trigger = 'user';
      if (stoppedByUser) video.pause(); else play();
    });
    if (win.IntersectionObserver) {
      new win.IntersectionObserver(function (entries) { visible = entries[entries.length - 1].isIntersecting; sync(); }, { threshold: 0.4 }).observe(slider);
    } else { visible = true; sync(); }
    label();
    return { video: video, toggle: toggle, sync: sync };
  }

  function init(doc, win) {
    var slider = doc.querySelector('.media-slider');
    if (!slider) return;
    var main = doc.getElementById('media-main-img');
    var thumbs = slider.querySelectorAll('.media-thumb');
    var clip = initVideo(slider, win);
    var current = 0;
    function show(i) {
      current = (i + thumbs.length) % thumbs.length;
      var thumb = thumbs[current], isClip = thumb.hasAttribute('data-clip');
      if (!isClip) { main.src = thumb.getAttribute('data-src'); main.alt = thumb.querySelector('img').alt; }
      if (clip) {
        main.hidden = isClip;
        clip.video.hidden = clip.toggle.hidden = !isClip;
        clip.sync();
      }
      for (var k = 0; k < thumbs.length; k++) thumbs[k].classList.toggle('active', k === current);
      var strip = thumb.parentNode;                                        // scroll the strip only, never the page
      strip.scrollLeft = thumb.offsetLeft - strip.offsetLeft - (strip.clientWidth - thumb.offsetWidth) / 2;
    }
    for (var k = 0; k < thumbs.length; k++) {
      thumbs[k].addEventListener('click', function () { show(parseInt(this.dataset.index, 10)); });
    }
    slider.querySelector('.media-prev').addEventListener('click', function () { show(current - 1); });
    slider.querySelector('.media-next').addEventListener('click', function () { show(current + 1); });
    doc.addEventListener('keydown', function (e) {
      var tag = (doc.activeElement && doc.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') show(current - 1);
      if (e.key === 'ArrowRight') show(current + 1);
    });
  }

  return { mayAutoplay: mayAutoplay, playReporter: playReporter, init: init };
});
