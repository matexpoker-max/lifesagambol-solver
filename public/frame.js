(function () {
  var d = document.documentElement, framed = true;
  try { framed = window.self !== window.top; } catch (e) {}
  if (framed) { d.classList.add("sv-framed"); return; }
  var signed = false;
  try { signed = /(?:^|;\s*)lag_in_ck=[^;]+/.test(document.cookie || ""); } catch (e) {}
  try { signed = signed || !!localStorage.getItem("lag_in_ls"); } catch (e) {}
  if (!signed) location.replace("/gto-solver");
})();
