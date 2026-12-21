// Clark Roofing — interactions & animations
document.addEventListener("DOMContentLoaded", () => {
  // Header on scroll
  const header = document.getElementById("siteHeader");
  const onScroll = () => {
    header && header.classList.toggle("scrolled", window.scrollY > 30);
    const bar = document.getElementById("scrollBar");
    if (bar) {
      const h = document.documentElement.scrollHeight - innerHeight;
      bar.style.width = (h > 0 ? (scrollY / h) * 100 : 0) + "%";
    }
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Mobile menu
  const menuBtn = document.getElementById("menuBtn");
  const mobileNav = document.getElementById("mobileNav");
  menuBtn && menuBtn.addEventListener("click", () => {
    mobileNav.classList.toggle("hidden");
    document.body.classList.toggle("overflow-hidden");
  });

  // Scroll reveal
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

  // Counters
  const cio = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target, end = +el.dataset.count, dur = 1800, t0 = performance.now();
      const tick = (t) => {
        const p = Math.min((t - t0) / dur, 1), v = Math.floor(end * (1 - Math.pow(1 - p, 3)));
        el.textContent = v.toLocaleString() + (el.dataset.suffix || "");
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      cio.unobserve(el);
    });
  }, { threshold: 0.5 });
  document.querySelectorAll("[data-count]").forEach((el) => cio.observe(el));

  // Hero slideshow
  const slides = document.querySelectorAll(".hero-slide");
  const dots = document.querySelectorAll("[data-dot]");
  if (slides.length) {
    let i = 0;
    const show = (n) => {
      slides[i].classList.remove("active"); dots[i] && dots[i].classList.remove("!w-10", "!bg-brand-500");
      i = n; slides[i].classList.add("active"); dots[i] && dots[i].classList.add("!w-10", "!bg-brand-500");
    };
    dots.forEach((d) => d.addEventListener("click", () => show(+d.dataset.dot)));
    show(0);
    setInterval(() => show((i + 1) % slides.length), 6500);
  }

  // Rotating word in hero
  const rot = document.getElementById("rotWord");
  if (rot) {
    const words = JSON.parse(rot.dataset.words); let k = 0;
    setInterval(() => {
      rot.style.opacity = 0; rot.style.transform = "translateY(20px)";
      setTimeout(() => { k = (k + 1) % words.length; rot.textContent = words[k]; rot.style.opacity = 1; rot.style.transform = "none"; }, 350);
    }, 2600);
  }

  // Mouse parallax
  document.querySelectorAll("[data-parallax]").forEach((el) => {
    const s = +el.dataset.parallax;
    addEventListener("mousemove", (e) => {
      const x = (e.clientX / innerWidth - 0.5) * s, y = (e.clientY / innerHeight - 0.5) * s;
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    });
  });

  // Tilt cards
  document.querySelectorAll(".tilt").forEach((card) => {
    card.addEventListener("mousemove", (e) => {
      const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `perspective(900px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg)`;
    });
    card.addEventListener("mouseleave", () => (card.style.transform = ""));
  });

  // Project filter
  document.querySelectorAll("[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-filter]").forEach((b) => b.classList.remove("bg-brand-500", "text-white", "border-brand-500"));
      btn.classList.add("bg-brand-500", "text-white", "border-brand-500");
      const f = btn.dataset.filter;
      document.querySelectorAll("[data-cat]").forEach((it) => {
        const ok = f === "all" || it.dataset.cat === f;
        it.style.display = ok ? "" : "none";
      });
    });
  });

  // Lightbox
  const lb = document.getElementById("lightbox");
  if (lb) {
    const img = lb.querySelector("img"), cap = lb.querySelector("p");
    document.querySelectorAll("[data-lightbox]").forEach((a) => a.addEventListener("click", (e) => {
      e.preventDefault(); img.src = a.dataset.lightbox; cap.textContent = a.dataset.caption || "";
      lb.classList.remove("hidden"); lb.classList.add("flex");
    }));
    lb.addEventListener("click", () => { lb.classList.add("hidden"); lb.classList.remove("flex"); });
  }

  // FAQ accordion
  document.querySelectorAll("[data-acc]").forEach((b) => b.addEventListener("click", () => {
    const p = b.nextElementSibling, icon = b.querySelector("svg");
    const open = p.style.maxHeight && p.style.maxHeight !== "0px";
    p.style.maxHeight = open ? "0px" : p.scrollHeight + "px";
    icon && icon.classList.toggle("rotate-45", !open);
  }));

  // Multi-step appointment form
  const form = document.getElementById("bookingForm");
  if (form) {
    const panels = form.querySelectorAll(".step-panel");
    const pills = document.querySelectorAll("[data-step-pill]");
    const bar = document.getElementById("stepBar");
    let s = 0;
    const go = (n) => {
      panels[s].classList.remove("active"); s = n; panels[s].classList.add("active");
      pills.forEach((p, idx) => {
        p.classList.toggle("bg-brand-500", idx <= s); p.classList.toggle("text-white", idx <= s);
        p.classList.toggle("border-brand-500", idx <= s);
      });
      if (bar) bar.style.width = ((s + 1) / panels.length) * 100 + "%";
    };
    const valid = () => {
      const req = panels[s].querySelectorAll("[required]");
      for (const f of req) {
        if (f.type === "radio") { if (!panels[s].querySelector(`[name="${f.name}"]:checked`)) { f.closest("fieldset")?.classList.add("animate-pulse"); setTimeout(()=>f.closest("fieldset")?.classList.remove("animate-pulse"),900); return false; } }
        else if (!f.value.trim()) { f.focus(); f.classList.add("!border-red-500"); setTimeout(() => f.classList.remove("!border-red-500"), 1500); return false; }
      }
      return true;
    };
    form.querySelectorAll("[data-next]").forEach((b) => b.addEventListener("click", () => valid() && go(s + 1)));
    form.querySelectorAll("[data-prev]").forEach((b) => b.addEventListener("click", () => go(s - 1)));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!valid()) return;
      const d = new FormData(form), lines = [];
      for (const [k, v] of d.entries()) if (v) lines.push(`${k}: ${v}`);
      const sum = document.getElementById("bookingSummary");
      if (sum) sum.innerHTML = lines.map((l) => `<li>${l.replace(/</g, "&lt;")}</li>`).join("");
      const mail = document.getElementById("mailLink");
      if (mail) mail.href = "mailto:info@clarkroofingtx.com?subject=" + encodeURIComponent("Inspection Appointment Request") + "&body=" + encodeURIComponent(lines.join("\n"));
      go(panels.length - 1);
    });
    go(0);
  }

  // Quick booking (home)
  document.querySelectorAll("[data-quickbook]").forEach((f) => f.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = new URLSearchParams(new FormData(f)).toString();
    location.href = "appointment.html?" + q;
  }));
  // Prefill appointment from query
  if (form && location.search) {
    const p = new URLSearchParams(location.search);
    p.forEach((v, k) => {
      const el = form.querySelector(`[name="${k}"]`);
      if (!el) return;
      if (el.type === "radio") { const r = form.querySelector(`[name="${k}"][value="${v}"]`); r && (r.checked = true); }
      else el.value = v;
    });
  }

  // Year
  document.querySelectorAll("[data-year]").forEach((y) => (y.textContent = new Date().getFullYear()));
});
