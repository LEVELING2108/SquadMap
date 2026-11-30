// Sets the theme before the page paints: the visitor's pick on this device, otherwise their system setting.
(function () {
  var pick = null;
  try {
    pick = localStorage.getItem('squadmap.landing.theme');
  } catch (e) {
    // Storage can be blocked (private mode): follow the system setting.
  }
  var dark = pick ? pick === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
