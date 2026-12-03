// Until the first Path visit: the Path tab glows and a bouncing callout under the menu invites the user to try it.
// The callout's × hides it for good; app.js marks the Path as visited when it opens.
(() => {
  const KEY = "adbquiz.pathVisited";
  const link = document.querySelector('.site-nav a[href="path.html"]');
  try {
    if (!link || localStorage.getItem(KEY)) return;
  } catch (e) {
    return;
  }
  link.classList.add("new");
  const box = document.createElement("div");
  box.className = "path-callout";
  box.innerHTML = `<a href="path.html"><span class="pill">New</span> <strong>Try the Path →</strong>
    <span>3 short exams per module, a ✓ or ✗ on each, and your chance to pass the final.</span></a>
    <button type="button" aria-label="Hide this tip">×</button>`;
  link.closest("nav").after(box);
  // Point the arrow at the Path tab.
  box.style.setProperty("--arrow-x", `${link.offsetLeft - box.offsetLeft + link.offsetWidth / 2 - 8}px`);
  box.querySelector("button").addEventListener("click", () => {
    try { localStorage.setItem(KEY, "true"); } catch (e) {}
    box.remove();
    link.classList.remove("new");
  });
})();
