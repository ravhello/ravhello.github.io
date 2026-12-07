const canonical = document.querySelector('link[rel="canonical"]');
const destination = new URL(canonical.href);
destination.search = window.location.search;
destination.hash = window.location.hash;
window.location.replace(destination.href);
