const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const targets = Array.from(document.querySelectorAll("[data-reveal]"));

if (reduce || !("IntersectionObserver" in window)) {
  targets.forEach((el) => el.classList.add("is-visible"));
} else {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
  );
  targets.forEach((el) => observer.observe(el));
}

const nav = document.getElementById("nav");
const setNav = () => nav.classList.toggle("is-stuck", window.scrollY > 12);
setNav();
window.addEventListener("scroll", setNav, { passive: true });
