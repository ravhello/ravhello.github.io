(() => {
  const script = document.currentScript;
  const target = new URL(script.dataset.destination, location.origin);
  target.search = location.search;
  if (location.hash) target.hash = location.hash;
  location.replace(target.href);
})();
