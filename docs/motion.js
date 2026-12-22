// The directory also works as ordinary fragment links with JavaScript disabled.
const chapters = [...document.querySelectorAll(".chapters section")];
const links = [...document.querySelectorAll("nav a")];
let frame = 0;

function updateDirectory() {
  frame = 0;
  const readingLine = Math.max(document.querySelector(".masthead").offsetHeight + 24, Math.min(window.innerHeight * 0.32, 220));
  let current = null;
  for (const chapter of chapters) {
    if (chapter.getBoundingClientRect().top > readingLine) break;
    current = chapter;
  }
  if (Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight) {
    // Short final chapters can share the same scroll position after a jump.
    const target = chapters.find(chapter => "#" + chapter.id === location.hash);
    current = target && target.getBoundingClientRect().top >= 0 ? target : chapters[chapters.length - 1];
  }
  for (const link of links) {
    if (current && link.hash === "#" + current.id) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}

function scheduleUpdate() {
  if (!frame) frame = requestAnimationFrame(updateDirectory);
}

window.addEventListener("scroll", scheduleUpdate, { passive: true });
window.addEventListener("resize", scheduleUpdate);
window.addEventListener("hashchange", scheduleUpdate);
updateDirectory();

if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.replace("awaiting", "entered");
      observer.unobserve(entry.target);
    }
  }, { rootMargin: "0px 0px -12px 0px" });

  for (const element of document.querySelectorAll(".entry, .watermark")) {
    if (element.getBoundingClientRect().top < window.innerHeight) continue;
    element.classList.add("awaiting");
    observer.observe(element);
  }
}

// Resting on the university crest fades it into the motto and back, in a loop.
const crest = document.querySelector(".uoft-mark");
let mottoTimer = 0;
function turnCrest() {
  const motto = crest.classList.toggle("show-motto");
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) mottoTimer = setTimeout(turnCrest, motto ? 3600 : 2800);
}
crest.addEventListener("mouseenter", () => { clearTimeout(mottoTimer); mottoTimer = setTimeout(turnCrest, 150); });
crest.addEventListener("mouseleave", () => { clearTimeout(mottoTimer); crest.classList.remove("show-motto"); });

// Switch between the light and dark versions, and remember the choice.
const themeToggle = document.querySelector(".theme-toggle");
const root = document.documentElement;
themeToggle.setAttribute("aria-pressed", String(root.dataset.theme === "dark"));
themeToggle.addEventListener("click", () => {
  const theme = root.dataset.theme === "dark" ? "light" : "dark";
  const apply = () => {
    root.dataset.theme = theme;
    themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
    document.dispatchEvent(new Event("themechange"));
  };
  try { localStorage.setItem("theme", theme); } catch {}
  if (document.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(apply);
  else apply();
});
