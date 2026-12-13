(function () {
  var el = document.getElementById('gb-splash');
  window.__gbDismissSplash = function () {
    if (window.__gbSplashDone) return;
    window.__gbSplashDone = true;
    var node = document.getElementById('gb-splash');
    if (node && node.parentNode) {
      node.parentNode.removeChild(node);
    }
    window.dispatchEvent(new CustomEvent('gb-splash-done'));
  };
  if (!el) {
    window.__gbSplashDone = true;
    return;
  }
  try {
    if (
      /^\/content\/?$/i.test(window.location.pathname) ||
      window.sessionStorage.getItem('splashSeen') === '1'
    ) {
      window.__gbDismissSplash();
      return;
    }
    window.sessionStorage.setItem('splashSeen', '1');
  } catch (e) {
    window.__gbDismissSplash();
    return;
  }
  // Safety fallback in case the JS bundle fails to mount
  setTimeout(window.__gbDismissSplash, 2500);
})();
