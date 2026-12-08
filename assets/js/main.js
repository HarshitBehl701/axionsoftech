/* ==========================================================================
   AXION SOFTECH — interaction layer
   ========================================================================== */
(function () {
  "use strict";

  const docEl = document.documentElement;
  const body = document.body;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const $ = (sel, ctx) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));
  const clamp = (n, min, max) => Math.min(Math.max(n, min), max);
  const lerp = (a, b, t) => a + (b - a) * t;

  const scrollHandlers = [];
  let scrollTicking = false;

  function onScroll(fn) {
    scrollHandlers.push(fn);
    fn();
  }

  function runScroll() {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(() => {
      const y = window.scrollY;
      scrollHandlers.forEach((fn) => fn(y));
      scrollTicking = false;
    });
  }

  window.addEventListener("scroll", runScroll, { passive: true });
  window.addEventListener("resize", () => scrollHandlers.forEach((fn) => fn(window.scrollY)), { passive: true });

  function isEditable(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
  }

  /* -----------------------------------------------------------------------
     Theme
     ----------------------------------------------------------------------- */
  function currentTheme() {
    return docEl.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function applyTheme(theme) {
    docEl.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("axion-theme", theme);
    } catch (error) {
      /* storage may be unavailable */
    }
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#0b0b0c" : "#f3efe6");
    $$(".theme-toggle").forEach((btn) => {
      const next = theme === "dark" ? "light" : "dark";
      btn.setAttribute("aria-label", `Switch to ${next} theme`);
      btn.setAttribute("title", `Switch to ${next} theme`);
      btn.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    });
    document.dispatchEvent(new CustomEvent("axion:theme", { detail: { theme } }));
  }

  function initTheme() {
    applyTheme(currentTheme());
    $$(".theme-toggle").forEach((btn) => {
      btn.addEventListener("click", (event) => {
        const next = currentTheme() === "dark" ? "light" : "dark";
        const commit = () => applyTheme(next);
        const canAnimate =
          typeof document.startViewTransition === "function" &&
          !reduceMotion.matches &&
          body &&
          !body.classList.contains("no-theme-transition");

        if (!canAnimate) {
          commit();
          return;
        }

        const x = event.clientX || window.innerWidth / 2;
        const y = event.clientY || 60;
        const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

        try {
          const transition = document.startViewTransition(commit);
          transition.ready
            .then(() => {
              docEl.animate(
                {
                  clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`],
                },
                {
                  duration: 620,
                  easing: "cubic-bezier(0.16, 1, 0.3, 1)",
                  pseudoElement: "::view-transition-new(root)",
                }
              );
            })
            .catch(() => {});
        } catch (error) {
          commit();
        }
      });
    });

    const saved = (() => {
      try {
        return localStorage.getItem("axion-theme");
      } catch (error) {
        return null;
      }
    })();

    if (!saved) {
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (event) => {
        applyTheme(event.matches ? "dark" : "light");
      });
    }
  }

  /* -----------------------------------------------------------------------
     Preloader
     ----------------------------------------------------------------------- */
  function initPreloader() {
    const preloader = $(".preloader");
    const sessionKey = "axion-visited";

    let visited = false;
    try {
      visited = sessionStorage.getItem(sessionKey) === "1";
    } catch (error) {
      visited = false;
    }

    if (!preloader || visited || reduceMotion.matches) {
      if (preloader) {
        preloader.classList.add("is-done");
        preloader.hidden = true;
      }
      docEl.classList.remove("is-loading");
      body.classList.add("is-loaded");
      return;
    }

    docEl.classList.add("is-loading");
    const count = $(".preloader__count", preloader);
    const bar = $(".preloader__bar span", preloader);
    const start = performance.now();
    const duration = 1050;

    try {
      sessionStorage.setItem(sessionKey, "1");
    } catch (error) {
      /* ignore */
    }

    const tick = (now) => {
      const progress = clamp((now - start) / duration, 0, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      if (count) count.textContent = String(Math.round(eased * 100)).padStart(2, "0");
      if (bar) bar.style.transform = `scaleX(${eased})`;
      if (progress < 1) {
        window.requestAnimationFrame(tick);
      } else {
        window.setTimeout(finish, 180);
      }
    };

    const finish = () => {
      preloader.classList.add("is-done");
      docEl.classList.remove("is-loading");
      body.classList.add("is-loaded");
      window.setTimeout(() => {
        preloader.setAttribute("aria-hidden", "true");
        preloader.hidden = true;
      }, 900);
    };

    window.requestAnimationFrame(tick);
  }

  /* -----------------------------------------------------------------------
     Header, scroll progress & mobile dock
     ----------------------------------------------------------------------- */
  function initNavigation() {
    const header = $(".site-header");
    const progress = $(".scroll-progress span");
    const dock = $(".dock");

    onScroll((y) => {
      if (header) header.classList.toggle("is-scrolled", y > 10);
      if (progress) {
        const max = docEl.scrollHeight - window.innerHeight;
        progress.style.transform = `scaleX(${max > 0 ? clamp(y / max, 0, 1) : 0})`;
      }
    });

    // Mark the active item for the current section, including nested article pages.
    const path = window.location.pathname.replace(/\\/g, "/");
    const page = path.split("/").pop() || "index.html";
    const dockMap = {
      "index.html": "home",
      "": "home",
      "services.html": "services",
      "packages.html": "packages",
      "insights.html": "insights",
      "contact.html": "contact",
    };
    let dockPage = dockMap[page] || (path.includes("/insights/") ? "insights" : "");
    if (!dockPage && page === "") dockPage = "home";
    if (dock) {
      $$(".dock__item", dock).forEach((link) => {
        if (link.dataset.dock === dockPage) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      });
    }

    // Give the thumb a little breathing room around form fields.
    if (dock) {
      document.addEventListener("focusin", (event) => {
        if (event.target.matches("input, textarea, select")) dock.classList.add("is-hidden");
      });
      document.addEventListener("focusout", () => {
        window.setTimeout(() => {
          if (!document.activeElement || !document.activeElement.matches("input, textarea, select")) {
            dock.classList.remove("is-hidden");
          }
        }, 80);
      });
    }

    $$("[data-to-top]").forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        window.scrollTo({ top: 0, behavior: reduceMotion.matches ? "auto" : "smooth" });
      });
    });

    // Keep the footer year honest.
    const year = new Date().getFullYear();
    $$("[data-year]").forEach((el) => {
      el.textContent = String(year);
    });

    // Studio clock (IST), shared by the hero and contact page.
    const clocks = $$("[data-clock]");
    if (clocks.length) {
      const formatter = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
      const updateClock = () => {
        const time = formatter.format(new Date());
        clocks.forEach((el) => {
          el.textContent = `${time} IST`;
        });
      };
      updateClock();
      window.setInterval(updateClock, 30000);
    }
  }

  /* -----------------------------------------------------------------------
     Custom cursor
     ----------------------------------------------------------------------- */
  function initCursor() {
    if (!finePointer.matches || reduceMotion.matches) return;
    const dot = $(".cursor-dot");
    const ring = $(".cursor-ring");
    const label = ring ? $("span", ring) : null;
    if (!dot || !ring) return;

    docEl.classList.add("has-cursor");
    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    let ringX = mouseX;
    let ringY = mouseY;
    let visible = false;

    const render = () => {
      ringX = lerp(ringX, mouseX, 0.16);
      ringY = lerp(ringY, mouseY, 0.16);
      dot.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0)`;
      ring.style.transform = `translate3d(${ringX}px, ${ringY}px, 0)`;
      window.requestAnimationFrame(render);
    };

    document.addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerType === "touch") return;
        mouseX = event.clientX;
        mouseY = event.clientY;
        if (!visible) {
          visible = true;
          dot.style.opacity = "1";
          ring.style.opacity = "1";
        }
      },
      { passive: true }
    );

    document.addEventListener("pointerleave", () => {
      visible = false;
      dot.style.opacity = "0";
      ring.style.opacity = "0";
    });

    document.addEventListener("pointerover", (event) => {
      const target = event.target.closest("a, button, summary, [data-cursor]");
      if (!target) return;
      ring.classList.add("is-hover");
      const custom = target.getAttribute("data-cursor");
      if (custom && label) {
        label.textContent = custom;
        ring.classList.add("has-label");
      }
    });

    document.addEventListener("pointerout", (event) => {
      const target = event.target.closest("a, button, summary, [data-cursor]");
      if (!target) return;
      if (event.relatedTarget && target.contains(event.relatedTarget)) return;
      ring.classList.remove("is-hover", "has-label");
      if (label) label.textContent = "";
    });

    window.requestAnimationFrame(render);
  }

  /* -----------------------------------------------------------------------
     Magnetic elements
     ----------------------------------------------------------------------- */
  function initMagnets() {
    if (!finePointer.matches || reduceMotion.matches) return;

    $$("[data-magnetic]").forEach((el) => {
      let frame = 0;
      const strength = Number(el.dataset.magnetic) || 9;

      const move = (event) => {
        const rect = el.getBoundingClientRect();
        const x = event.clientX - (rect.left + rect.width / 2);
        const y = event.clientY - (rect.top + rect.height / 2);
        const offsetX = clamp(x / (rect.width / 2), -1, 1) * strength;
        const offsetY = clamp(y / (rect.height / 2), -1, 1) * strength;
        window.cancelAnimationFrame(frame);
        frame = window.requestAnimationFrame(() => {
          el.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0)`;
        });
      };

      const leave = () => {
        window.cancelAnimationFrame(frame);
        el.style.transform = "";
      };

      el.addEventListener("pointermove", move, { passive: true });
      el.addEventListener("pointerleave", leave);
    });
  }

  /* -----------------------------------------------------------------------
     Scroll reveals & counters
     ----------------------------------------------------------------------- */
  function initReveals() {
    const items = $$("[data-reveal]");
    if (!items.length) return;

    if (reduceMotion.matches || !("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("is-in"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -7% 0px" }
    );

    items.forEach((el) => observer.observe(el));
  }

  function animateNumber(el, target, options) {
    const settings = options || {};
    const duration = settings.duration || 1200;
    const start = Number(el.dataset.counted || 0);
    const startTime = performance.now();

    if (reduceMotion.matches) {
      el.textContent = String(target);
      el.dataset.counted = String(target);
      return;
    }

    const tick = (now) => {
      const p = clamp((now - startTime) / duration, 0, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(lerp(start, target, eased)));
      if (p < 1) {
        window.requestAnimationFrame(tick);
      } else {
        el.dataset.counted = String(target);
      }
    };
    window.requestAnimationFrame(tick);
  }

  function initCounters() {
    const counters = $$("[data-count]");
    if (!counters.length) return;

    if (reduceMotion.matches || !("IntersectionObserver" in window)) {
      counters.forEach((el) => {
        el.textContent = el.dataset.count;
        el.dataset.counted = el.dataset.count;
      });
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const value = Number(entry.target.dataset.count);
          if (!Number.isNaN(value)) animateNumber(entry.target, value, { duration: 1350 });
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.6 }
    );

    counters.forEach((el) => observer.observe(el));
  }

  /* -----------------------------------------------------------------------
     Hero type field + orb parallax
     ----------------------------------------------------------------------- */
  function initHeroType() {
    const hero = $(".hero");
    if (!hero) return;

    // Split the headline into individual letters so the pointer can charge them.
    const splitTargets = $$(".hero-line--1 .hero-line__inner, .hero-line--3 .hero-line__inner", hero);
    const letters = [];

    splitTargets.forEach((line) => {
      Array.from(line.childNodes).forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          const fragment = document.createDocumentFragment();
          Array.from(node.textContent).forEach((char) => {
            if (char === " " || char === "\n") {
              fragment.appendChild(document.createTextNode(char));
            } else {
              const span = document.createElement("span");
              span.className = "hero-char";
              span.textContent = char;
              fragment.appendChild(span);
              letters.push(span);
            }
          });
          line.replaceChild(fragment, node);
        }
      });
    });

    if (!letters.length || !finePointer.matches || reduceMotion.matches) return;

    let frame = 0;
    let active = false;

    const reset = () => {
      active = false;
      letters.forEach((letter) => {
        letter.style.setProperty("--charge", "0");
        letter.style.setProperty("--lift", "0");
      });
    };

    const charge = (event) => {
      if (!active) return;
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const rect = hero.getBoundingClientRect();
        const pointerX = event.clientX;
        const pointerY = event.clientY;
        letters.forEach((letter) => {
          const r = letter.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const dist = Math.hypot(pointerX - cx, pointerY - cy);
          const reach = Math.max(140, rect.width * 0.12);
          const chargeValue = clamp(1 - dist / reach, 0, 1);
          letter.style.setProperty("--charge", chargeValue.toFixed(3));
          letter.style.setProperty("--lift", (chargeValue * 7).toFixed(2));
        });
      });
    };

    hero.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "touch") return;
      active = true;
      charge(event);
    });
    hero.addEventListener("pointermove", charge, { passive: true });
    hero.addEventListener("pointerleave", reset);
  }

  /* -----------------------------------------------------------------------
     Boot
     ----------------------------------------------------------------------- */
  function boot() {
    initTheme();
    initPreloader();
    initNavigation();
    initCursor();
    initMagnets();
    initReveals();
    initCounters();
    initHeroType();
    initProcess();
    initLab();
    initPricing();
    initVoices();
    initFilters();
    initPlaceholders();
    initContact();
    initArticle();
    runScroll();
  }

  /* The feature functions live below; function declarations are hoisted. */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }

  /* -----------------------------------------------------------------------
     Pinned process
     ----------------------------------------------------------------------- */
  function initProcess() {
    const section = $(".process");
    if (!section) return;
    const track = $(".process-track", section);
    const cards = $$(".process-card", section);
    const progress = $(".process-progress__track span", section);
    const labels = $$(".process-progress__labels span", section);
    const desktop = window.matchMedia("(min-width: 901px)");
    if (!track || !cards.length) return;

    let maxShift = 0;
    let pinned = false;

    const measure = () => {
      maxShift = Math.max(0, track.scrollWidth - window.innerWidth);
    };

    const update = () => {
      if (!pinned) return;
      const rect = section.getBoundingClientRect();
      const total = Math.max(1, section.offsetHeight - window.innerHeight);
      const p = clamp(-rect.top / total, 0, 1);
      const shift = p * maxShift;
      track.style.transform = `translate3d(${-shift}px, 0, 0)`;
      if (progress) progress.style.transform = `scaleX(${Math.max(0.02, p)})`;
      const current = Math.round(p * (cards.length - 1));
      cards.forEach((card, index) => {
        card.classList.toggle("is-current", index === current);
      });
      if (labels.length) {
        labels.forEach((label, index) => label.classList.toggle("is-active", index === current));
      }
    };

    const setup = () => {
      pinned = desktop.matches && !reduceMotion.matches;
      section.classList.toggle("is-pinned", pinned);
      if (pinned) {
        measure();
        section.classList.add("is-ready");
        update();
      } else {
        section.classList.remove("is-ready", "is-pinned");
        track.style.transform = "";
        if (progress) progress.style.transform = "";
        cards.forEach((card) => card.classList.remove("is-current"));
      }
    };

    setup();
    onScroll(update);
    window.addEventListener("resize", () => {
      setup();
      measure();
      update();
    });
    if (desktop.addEventListener) desktop.addEventListener("change", setup);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); update(); });
  }

  /* -----------------------------------------------------------------------
     Growth lab calculator
     ----------------------------------------------------------------------- */
  function initLab() {
    const lab = $("[data-lab]");
    if (!lab) return;
    const form = $(".lab-form", lab);
    if (!form) return;

    const inputs = {};
    $$("input[type='range']", form).forEach((input) => {
      inputs[input.name] = input;
    });

    const nodes = {
      revenue: $("[data-lab-revenue]", lab),
      leads: $("[data-lab-leads]", lab),
      roas: $("[data-lab-roas]", lab),
      live: $("[data-lab-live]"),
    };

    const cpm = 280;
    const ctr = 0.017;
    const defaults = {};
    Object.keys(inputs).forEach((key) => {
      defaults[key] = inputs[key].value;
    });

    const formatter = new Intl.NumberFormat("en-IN");
    const compact = (value) => {
      if (value >= 10000000) return `${(value / 10000000).toFixed(value >= 100000000 ? 0 : 1).replace(".0", "")} Cr`;
      if (value >= 100000) return `${(value / 100000).toFixed(value >= 1000000 ? 0 : 1).replace(".0", "")} L`;
      if (value >= 1000) return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1).replace(".0", "")}K`;
      return String(Math.round(value));
    };

    const tween = (el, target, format) => {
      if (!el) return;
      const from = Number(el.dataset.value || 0);
      el.dataset.value = String(target);
      if (reduceMotion.matches) {
        el.textContent = format(target);
        return;
      }
      const started = performance.now();
      const duration = 340;
      const tick = (now) => {
        const p = clamp((now - started) / duration, 0, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = format(lerp(from, target, eased));
        if (p < 1) window.requestAnimationFrame(tick);
        else el.textContent = format(target);
      };
      window.requestAnimationFrame(tick);
    };

    const paintRange = (input) => {
      const min = Number(input.min);
      const max = Number(input.max);
      const value = Number(input.value);
      const p = ((value - min) / (max - min)) * 100;
      input.style.setProperty("--p", `${p}%`);
    };

    let scheduled = 0;
    let liveTimeout = 0;

    const calculate = () => {
      const budget = Number(inputs.budget.value);
      const aov = Number(inputs.aov.value);
      const cvr = Number(inputs.cvr.value) / 100;
      const leadToSale = Number(inputs.leadRate.value) / 100;

      const impressions = (budget / cpm) * 1000;
      const clicks = impressions * ctr;
      const leads = clicks * cvr;
      const sales = leads * leadToSale;
      const revenue = sales * aov;
      const roas = budget > 0 ? revenue / budget : 0;

      tween(nodes.revenue, revenue, (value) => compact(value));
      tween(nodes.leads, leads, (value) => compact(value));
      tween(nodes.roas, roas, (value) => `${value.toFixed(1)}×`);

      const budgetOut = $("[data-out='budget']", form);
      const aovOut = $("[data-out='aov']", form);
      const cvrOut = $("[data-out='cvr']", form);
      const leadOut = $("[data-out='leadRate']", form);
      if (budgetOut) budgetOut.textContent = `₹${formatter.format(budget)}`;
      if (aovOut) aovOut.textContent = `₹${formatter.format(aov)}`;
      if (cvrOut) cvrOut.textContent = `${Number(inputs.cvr.value).toFixed(1)}%`;
      if (leadOut) leadOut.textContent = `${Number(inputs.leadRate.value)}%`;

      window.clearTimeout(liveTimeout);
      liveTimeout = window.setTimeout(() => {
        if (nodes.live) {
          nodes.live.textContent = `Modeled monthly revenue ₹${compact(revenue)}, from ${compact(leads)} qualified leads and a ${roas.toFixed(1)} times modeled return.`;
        }
      }, 450);
    };

    const update = () => {
      window.cancelAnimationFrame(scheduled);
      scheduled = window.requestAnimationFrame(() => {
        Object.values(inputs).forEach(paintRange);
        calculate();
      });
    };

    Object.values(inputs).forEach((input) => {
      paintRange(input);
      input.addEventListener("input", update);
    });

    const reset = $("[data-lab-reset]", lab);
    if (reset) {
      reset.addEventListener("click", () => {
        Object.keys(inputs).forEach((key) => {
          inputs[key].value = defaults[key];
        });
        update();
      });
    }

    update();
  }

  /* -----------------------------------------------------------------------
     Pricing cycle
     ----------------------------------------------------------------------- */
  function initPricing() {
    const toggles = $$(".billing-toggle");
    if (!toggles.length) return;

    const format = (value) => {
      const clean = String(value).replace(/[^\d.]/g, "");
      return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(clean));
    };

    toggles.forEach((toggle) => {
      const scope = toggle.closest(".pricing") || document;
      toggle.querySelectorAll("button").forEach((button) => {
        button.addEventListener("click", () => {
          const cycle = button.dataset.cycle;
          if (!cycle) return;
          toggle.querySelectorAll("button").forEach((btn) => btn.setAttribute("aria-pressed", btn === button ? "true" : "false"));
          $$(".plan__price", scope).forEach((price) => {
            const amount = $(".amount", price);
            if (!amount) return;
            const next = amount.dataset[cycle];
            if (!next) return;
            price.classList.add("is-swapping");
            window.setTimeout(() => {
              amount.textContent = format(next);
              price.classList.remove("is-swapping");
            }, 140);
          });
          $$(".plan__billing", scope).forEach((el) => {
            const monthly = el.dataset.monthly;
            const quarterly = el.dataset.quarterly;
            if (cycle === "quarterly" && quarterly) el.textContent = quarterly;
            else if (cycle === "monthly" && monthly) el.textContent = monthly;
          });
        });
      });
    });
  }

  /* -----------------------------------------------------------------------
     Voices slider
     ----------------------------------------------------------------------- */
  function initVoices() {
    const root = $(".voices");
    if (!root) return;
    const voices = $$(".voice", root);
    if (voices.length < 2) return;
    const prev = $(".voice-btn--prev", root);
    const next = $(".voice-btn--next", root);
    const dots = $$(".voice-dot", root);
    const count = $(".voice-count", root);
    let index = 0;
    let timer = 0;
    let inView = true;
    let paused = false;

    const show = (nextIndex, focus) => {
      index = (nextIndex + voices.length) % voices.length;
      voices.forEach((voice, i) => {
        const active = i === index;
        voice.classList.toggle("is-active", active);
        voice.setAttribute("aria-hidden", active ? "false" : "true");
      });
      dots.forEach((dot, i) => dot.setAttribute("aria-current", i === index ? "true" : "false"));
      if (count) count.textContent = `${String(index + 1).padStart(2, "0")} / ${String(voices.length).padStart(2, "0")}`;
      if (focus && dots[index]) dots[index].focus({ preventScroll: true });
    };

    const stop = () => window.clearInterval(timer);
    const play = () => {
      stop();
      if (reduceMotion.matches || paused || !inView) return;
      timer = window.setInterval(() => show(index + 1), 6800);
    };

    prev && prev.addEventListener("click", () => { show(index - 1); play(); });
    next && next.addEventListener("click", () => { show(index + 1); play(); });
    dots.forEach((dot, i) => {
      dot.addEventListener("click", () => { show(i); play(); });
    });

    root.addEventListener("pointerenter", () => { paused = true; stop(); });
    root.addEventListener("pointerleave", () => { paused = false; play(); });
    root.addEventListener("focusin", () => { paused = true; stop(); });
    root.addEventListener("focusout", (event) => {
      if (root.contains(event.relatedTarget)) return;
      paused = false;
      play();
    });

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            inView = entry.isIntersecting;
            if (inView) play();
            else stop();
          });
        },
        { threshold: 0.2 }
      );
      observer.observe(root);
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stop();
      else play();
    });

    show(0);
    play();
  }

  /* -----------------------------------------------------------------------
     Insight filters
     ----------------------------------------------------------------------- */
  function initFilters() {
    const filters = $(".blog-filters");
    if (!filters) return;
    const buttons = $$(".filter-btn", filters);
    const cards = $$("[data-category]");
    const count = $("[data-post-count]");
    if (!buttons.length || !cards.length) return;

    const update = (filter, animate) => {
      const shouldAnimate = animate !== false && !reduceMotion.matches;
      let shown = 0;
      cards.forEach((card) => {
        const match = filter === "all" || card.dataset.category === filter;
        card.hidden = !match;
        if (match) {
          shown += 1;
          if (shouldAnimate && typeof card.animate === "function") {
            card.animate(
              [
                { opacity: 0, transform: "translateY(14px)" },
                { opacity: 1, transform: "translateY(0)" },
              ],
              { duration: 380, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "both" }
            );
          }
        }
      });
      if (count) count.textContent = `${shown} ${shown === 1 ? "field note" : "field notes"}`;
    };

    buttons.forEach((button) => {
      button.addEventListener("click", () => {
        const filter = button.dataset.filter || "all";
        buttons.forEach((btn) => btn.setAttribute("aria-pressed", btn === button ? "true" : "false"));
        update(filter);
      });
    });

    update("all", false);
  }

  /* -----------------------------------------------------------------------
     Placeholder links (social profiles still to be supplied)
     ----------------------------------------------------------------------- */
  function initPlaceholders() {
    const links = $$("[data-placeholder-link]");
    if (!links.length) return;

    let toast = $(".share-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "share-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.body.appendChild(toast);
    }

    let timer = 0;
    links.forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        toast.textContent = "Social profiles are coming soon.";
        toast.classList.add("is-visible");
        window.clearTimeout(timer);
        timer = window.setTimeout(() => toast.classList.remove("is-visible"), 2600);
      });
    });
  }

  /* -----------------------------------------------------------------------
     Contact / brief builder
     ----------------------------------------------------------------------- */
  function initContact() {
    const card = $(".brief-card");
    const form = $(".js-brief-form");
    if (!card || !form) return;

    const fields = {
      name: form.querySelector('[name="name"]'),
      email: form.querySelector('[name="email"]'),
      company: form.querySelector('[name="company"]'),
      budget: form.querySelector('[name="budget"]'),
      notes: form.querySelector('[name="notes"]'),
    };
    const status = $("[data-form-status]", card);
    const success = $(".form-success", card);
    const successTitle = $("[data-success-title]", card);
    const successMail = $("[data-success-mail]", card);
    const copyButton = $("[data-copy-brief]", card);
    const resetButton = $("[data-reset-brief]", card);
    const packageNote = $("[data-package-note]", card);
    const toast = $("[data-share-toast]");
    let lastBody = "";
    let lastMailto = "";

    const packageMap = { signal: "Signal", momentum: "Momentum", apex: "Apex" };

    const params = new URLSearchParams(window.location.search);
    const requestedPackage = (params.get("package") || "").toLowerCase();
    if (packageNote && packageMap[requestedPackage]) {
      packageNote.hidden = false;
      packageNote.innerHTML = `You're asking about <strong>${packageMap[requestedPackage]}</strong>. We'll include it in your brief.`;
      packageNote.dataset.package = packageMap[requestedPackage];
    }

    const setError = (field, message) => {
      if (!field) return;
      const wrap = field.closest(".field");
      const error = document.querySelector(`[data-error-for="${field.name}"]`);
      if (wrap) wrap.classList.add("has-error");
      field.setAttribute("aria-invalid", "true");
      if (error) {
        error.textContent = message;
        error.hidden = false;
      }
      if (status) {
        status.textContent = "Please check the highlighted fields.";
        status.classList.add("is-visible");
      }
    };

    const clearError = (field) => {
      if (!field) return;
      const wrap = field.closest(".field");
      const error = document.querySelector(`[data-error-for="${field.name}"]`);
      if (wrap) wrap.classList.remove("has-error");
      field.removeAttribute("aria-invalid");
      if (error) {
        error.textContent = "";
        error.hidden = true;
      }
      if (status) {
        const anyError = form.querySelector('[aria-invalid="true"]');
        if (!anyError) {
          status.textContent = "";
          status.classList.remove("is-visible");
        }
      }
    };

    Object.values(fields).forEach((field) => {
      if (!field) return;
      field.addEventListener("input", () => clearError(field));
    });

    const validate = () => {
      let firstInvalid = null;
      const name = fields.name ? fields.name.value.trim() : "";
      const email = fields.email ? fields.email.value.trim() : "";
      const notes = fields.notes ? fields.notes.value.trim() : "";
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);

      if (name.length < 2) {
        setError(fields.name, "Tell us your name so we know who we're replying to.");
        firstInvalid = firstInvalid || fields.name;
      }
      if (!emailOk) {
        setError(fields.email, "Use a valid work email, like you@company.com.");
        firstInvalid = firstInvalid || fields.email;
      }
      if (notes.length < 10) {
        setError(fields.notes, "A sentence or two about the project helps us reply usefully.");
        firstInvalid = firstInvalid || fields.notes;
      }

      return firstInvalid;
    };

    const copyText = async (text) => {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (error) {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        let copied = false;
        try {
          copied = document.execCommand("copy");
        } catch (copyError) {
          copied = false;
        }
        document.body.removeChild(area);
        return copied;
      }
    };

    const flashToast = (message) => {
      if (!toast) return;
      toast.textContent = message;
      toast.classList.add("is-visible");
      window.clearTimeout(flashToast.timer);
      flashToast.timer = window.setTimeout(() => toast.classList.remove("is-visible"), 2600);
    };

    form.addEventListener("submit", (event) => {
      event.preventDefault();

      const honeypot = form.querySelector('[name="website"]');
      if (honeypot && honeypot.value) return;

      form.querySelectorAll("[data-error-for]").forEach((error) => {
        error.hidden = true;
        error.textContent = "";
      });
      form.querySelectorAll(".has-error").forEach((field) => field.classList.remove("has-error"));
      form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));

      const invalid = validate();
      if (invalid) {
        invalid.focus({ preventScroll: false });
        return;
      }

      const name = fields.name.value.trim();
      const email = fields.email.value.trim();
      const company = fields.company ? fields.company.value.trim() : "";
      const budget = fields.budget ? fields.budget.value : "";
      const notes = fields.notes.value.trim();
      const services = $$('input[name="services"]:checked', form).map((input) => input.value);
      const selectedPackage = packageNote && !packageNote.hidden ? packageNote.dataset.package : "";

      const subject = `New project brief — ${name}${company ? ` / ${company}` : ""}`;
      const body = [
        `Name: ${name}`,
        `Email: ${email}`,
        company ? `Company: ${company}` : "Company: —",
        budget ? `Monthly budget: ${budget}` : "Monthly budget: Not specified",
        selectedPackage ? `Package interest: ${selectedPackage}` : "",
        services.length ? `Needs: ${services.join(", ")}` : "Needs: Not specified yet",
        "",
        "Project notes:",
        notes,
        "",
        `Sent from axionsoftech.com/contact.html`,
      ]
        .filter(Boolean)
        .join("\n");

      lastBody = body;
      lastMailto = `mailto:hello@axionsoftech.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

      if (successTitle) successTitle.textContent = `Thanks, ${name.split(" ")[0]}.`;
      if (successMail) successMail.href = lastMailto;
      card.classList.add("is-sent");
      if (status) {
        status.textContent = "";
        status.classList.remove("is-visible");
      }
      if (success) {
        success.setAttribute("tabindex", "-1");
        success.focus({ preventScroll: true });
      }
      flashToast("Your brief is ready. Opening your email app…");

      window.setTimeout(() => {
        window.location.href = lastMailto;
      }, 500);
    });

    if (copyButton) {
      copyButton.addEventListener("click", async () => {
        const copied = await copyText(lastBody || "");
        copyButton.textContent = copied ? "Brief copied" : "Copy failed";
        flashToast(copied ? "Brief copied to clipboard." : "Copy failed — select the text manually.");
        window.setTimeout(() => {
          copyButton.textContent = "Copy the brief";
        }, 2400);
      });
    }

    if (resetButton) {
      resetButton.addEventListener("click", () => {
        form.reset();
        card.classList.remove("is-sent");
        form.querySelectorAll("[data-error-for]").forEach((error) => {
          error.hidden = true;
          error.textContent = "";
        });
        form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
        form.querySelectorAll(".has-error").forEach((field) => field.classList.remove("has-error"));
        lastBody = "";
        lastMailto = "";
        if (fields.name) fields.name.focus();
      });
    }
  }

  /* -----------------------------------------------------------------------
     Article table of contents + sharing
     ----------------------------------------------------------------------- */
  function initArticle() {
    const body = $(".article-prose");
    if (!body) return;

    const toc = $(".article-toc");
    const list = $("[data-toc-list]");
    const headings = $$("h2[id]", body);

    if (toc && list && headings.length) {
      headings.forEach((heading) => {
        const li = document.createElement("li");
        const link = document.createElement("a");
        link.href = `#${heading.id}`;
        link.textContent = heading.textContent;
        link.dataset.target = heading.id;
        li.appendChild(link);
        list.appendChild(li);
      });
      toc.hidden = false;

      const links = $$("a", list);
      const updateActive = () => {
        let current = headings[0];
        headings.forEach((heading) => {
          if (heading.getBoundingClientRect().top <= 160) current = heading;
        });
        links.forEach((link) => {
          const active = link.dataset.target === current.id;
          link.classList.toggle("is-active", active);
          if (active) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        });
      };
      onScroll(updateActive);
      window.addEventListener("resize", updateActive);
    }

    const pageUrl = window.location.href.split("#")[0];
    const title = document.title;
    const encodedUrl = encodeURIComponent(pageUrl);
    const encodedTitle = encodeURIComponent(title);

    $$("[data-share-network]").forEach((link) => {
      const network = link.dataset.shareNetwork;
      if (network === "linkedin") {
        link.href = `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`;
      } else if (network === "x") {
        link.href = `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`;
      } else if (network === "whatsapp") {
        link.href = `https://wa.me/?text=${encodedTitle}%20${encodedUrl}`;
      }
    });

    const toast = $("[data-share-toast]");
    const flash = (message) => {
      if (!toast) return;
      toast.textContent = message;
      toast.classList.add("is-visible");
      window.clearTimeout(flash.timer);
      flash.timer = window.setTimeout(() => toast.classList.remove("is-visible"), 2400);
    };

    const copyText = async (text) => {
      try {
        await navigator.clipboard.writeText(text);
        flash("Link copied.");
        return;
      } catch (error) {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        try {
          document.execCommand("copy");
          flash("Link copied.");
        } catch (copyError) {
          flash("Couldn't copy the link.");
        }
        document.body.removeChild(area);
      }
    };

    $$("[data-copy-link]").forEach((button) => {
      button.addEventListener("click", () => copyText(pageUrl));
    });

    const native = $("[data-native-share]");
    if (native) {
      if (navigator.share) {
        native.hidden = false;
        native.addEventListener("click", async () => {
          try {
            await navigator.share({ title, url: pageUrl });
          } catch (error) {
            if (error && error.name !== "AbortError") flash("Sharing isn't available here.");
          }
        });
      } else {
        native.hidden = true;
      }
    }
  }
})();
