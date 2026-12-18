(function () {
  try {
    var t = localStorage.getItem("pf-theme");
    var eff = t === "light" || t === "dark" ? t : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    document.documentElement.dataset.theme = eff;
    var a = localStorage.getItem("pf-accent");
    if (a && /^#[0-9a-fA-F]{6}$/.test(a)) document.documentElement.style.setProperty("--fy-a", a);
  } catch (e) {}
})();
