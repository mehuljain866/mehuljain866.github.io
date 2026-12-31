(() => {
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isTouch = !window.matchMedia("(pointer: fine)").matches;

  // 1. Staggered letter-by-letter reveal for hero H1
  document.querySelectorAll("[data-reveal]").forEach(el => {
    const text = el.textContent.trim();
    el.setAttribute("aria-label", text);
    el.innerHTML = [...text]
      .map((ch, i) => `<span class="ch" aria-hidden="true" style="--i:${i}">${ch === " " ? "&nbsp;" : ch}</span>`)
      .join("");
  });

  // 2. Smooth count-up utility
  function animateCount(el, target) {
    if (prefersReduced) {
      el.textContent = target.toLocaleString("en-US");
      return;
    }
    const dur = 1100;
    const start = performance.now();
    const tick = now => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased).toLocaleString("en-US");
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // Live Pixel-NAS count fetched directly from the repository README
  fetch("https://raw.githubusercontent.com/mehuljain866/Pixel-NAS/main/README.md")
    .then(r => (r.ok ? r.text() : ""))
    .then(md => {
      const m = md.match(/\b(\d{1,3}(?:,\d{3})+)\s+items?\s+archived/i) || md.match(/\b(\d{1,3}(?:,\d{3})+)\s+photos/i);
      if (m && m[1]) {
        const val = parseInt(m[1].replace(/,/g, ""), 10);
        document.querySelectorAll("[data-live-count]").forEach(node => {
          node.dataset.countTarget = String(val);
          node.textContent = m[1];
        });
      }
    })
    .catch(() => {});

  // 3. Pixel-based heroFade + scroll progress rail
  const rail = document.getElementById("scrollRail");
  let scrollP = 0;
  let heroFade = 0;
  let railRaf = 0;

  function syncScroll() {
    const sy = window.scrollY || 0;
    const vh = Math.max(1, window.innerHeight);
    const max = Math.max(1, document.documentElement.scrollHeight - vh);
    scrollP = Math.max(0, Math.min(1, sy / max));
    heroFade = Math.max(0, Math.min(1, sy / (vh * 0.56)));
    if (rail && !railRaf) {
      railRaf = requestAnimationFrame(() => {
        rail.style.transform = `scaleX(${scrollP.toFixed(4)})`;
        railRaf = 0;
      });
    }
  }
  window.addEventListener("scroll", syncScroll, { passive: true });
  window.addEventListener("resize", syncScroll, { passive: true });
  syncScroll();

  // 4. Lively 60 FPS WebGL Event Horizon shader
  const canvas = document.getElementById("heroGl");
  const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
  if (!isTouch) {
    window.addEventListener("pointermove", e => {
      mouse.tx = e.clientX / Math.max(1, window.innerWidth);
      mouse.ty = 1.0 - e.clientY / Math.max(1, window.innerHeight);
    }, { passive: true });
  }

  let gl = null;
  try {
    gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" });
  } catch (_) {}

  if (gl) {
    const vsSrc = `attribute vec2 a_pos; void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`;
    const fsSrc = `
      precision mediump float;
      uniform vec2 u_res;
      uniform vec2 u_mouse;
      uniform float u_time;
      uniform float u_heroFade;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.55;
        for (int i = 0; i < 3; i++) {
          v += a * noise(p);
          p *= 2.08;
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_res;
        float aspect = u_res.x / max(1.0, u_res.y);
        float portrait = 1.0 - smoothstep(0.72, 1.12, aspect);

        vec2 heroCenter = mix(vec2(0.71, 0.50), vec2(0.50, 0.77), portrait);
        vec2 scrollCenter = vec2(0.50, 0.48);
        vec2 center = mix(heroCenter, scrollCenter, u_heroFade);
        center += (u_mouse - 0.5) * vec2(0.04, 0.03) * (1.0 - portrait * 0.7);

        float scale = mix(1.0, 1.40, portrait);
        vec2 p = (uv - center) * vec2(aspect, 1.0) * scale;
        float r = length(p);

        vec3 col = vec3(0.019, 0.024, 0.034);

        vec2 sp = p * (1.0 + 0.045 / max(r, 0.14));
        vec2 starGrid = sp * 40.0;
        vec2 sg = floor(starGrid);
        vec2 sf = fract(starGrid) - 0.5;
        float st = hash(sg);
        if (st > 0.962) {
          vec2 j = vec2(hash(sg + 17.3), hash(sg + 41.7)) - 0.5;
          float d = length(sf - j * 0.65);
          float core = smoothstep(0.075, 0.012, d);
          float tw = 0.5 + 0.5 * sin(u_time * 1.9 + st * 400.0);
          col += vec3(0.80, 0.90, 1.0) * core * tw * 0.62 * smoothstep(0.22, 0.40, r);
        }

        float breath = 1.0 + 0.06 * sin(u_time * 1.15);
        float tilt = 0.24 + (u_mouse.y - 0.5) * 0.08 * (1.0 - portrait);
        vec2 dp = vec2(p.x, p.y / tilt);
        float dr = length(dp);
        float dang = atan(dp.y, dp.x);
        float swirl = fbm(vec2(dang * 2.4 - u_time * 0.68 + dr * 9.5, dr * 11.5 - u_time * 0.34));
        float diskBand = exp(-abs(dr - 0.29) * 14.0) * smoothstep(0.15, 0.22, dr);
        float diskIntensity = diskBand * (0.48 + 1.05 * swirl) * breath;

        float halo = exp(-abs(r - 0.195) * 19.0) * breath;
        float innerGlow = exp(-abs(r - 0.172) * 56.0) * breath;
        float wideGlow = exp(-r * 2.7) * 0.26;

        vec3 rimCyan = vec3(0.22, 0.68, 0.98);
        vec3 hotWhite = vec3(0.92, 0.96, 1.0);
        vec3 diskCol = mix(rimCyan, hotWhite, clamp(swirl * 1.08, 0.0, 1.0));

        float dim = mix(1.0, 0.09, smoothstep(0.0, 1.0, u_heroFade)) * mix(1.0, 0.88, portrait);
        col += rimCyan * wideGlow * mix(dim, 0.20, u_heroFade);
        col += diskCol * diskIntensity * 0.98 * dim;
        col += rimCyan * halo * 0.64 * dim;
        col += hotWhite * innerGlow * 0.90 * dim;

        float hole = smoothstep(0.155, 0.176, r);
        vec3 voidCore = mix(vec3(0.008, 0.010, 0.016), col, u_heroFade * 0.72);
        float frontDisk = smoothstep(0.0, -0.04, p.y) * diskBand * 0.55 * dim;
        col = mix(voidCore, col, hole);
        col += diskCol * frontDisk * (1.0 - hole);

        gl_FragColor = vec4(col, 1.0);
      }
    `;
    const makeShader = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, makeShader(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, makeShader(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, "u_res");
    const uMouse = gl.getUniformLocation(prog, "u_mouse");
    const uTime = gl.getUniformLocation(prog, "u_time");
    const uHeroFade = gl.getUniformLocation(prog, "u_heroFade");

    function resizeGl() {
      const cap = window.innerWidth < 768 ? 1.0 : 1.25;
      const dpr = Math.min(cap, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    window.addEventListener("resize", resizeGl, { passive: true });
    resizeGl();

    let smoothFade = heroFade;
    const start = performance.now();
    function frame(now) {
      mouse.x += (mouse.tx - mouse.x) * 0.06;
      mouse.y += (mouse.ty - mouse.y) * 0.06;
      smoothFade += (heroFade - smoothFade) * 0.14;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.uniform1f(uTime, prefersReduced ? 1.2 : (now - start) * 0.001);
      gl.uniform1f(uHeroFade, smoothFade);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!prefersReduced) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    if (prefersReduced) {
      window.addEventListener("scroll", () => {
        smoothFade = heroFade;
        requestAnimationFrame(frame);
      }, { passive: true });
    }
  }

  // 5. Tabbed mockup cards (Pixel-NAS, Arcadia, AquaWave)
  document.querySelectorAll("[data-tabs]").forEach(card => {
    const kind = card.dataset.tabs;
    const btns = card.querySelectorAll("[data-tab]");
    btns.forEach(btn => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab;
        btns.forEach(b => {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", String(active));
        });
        if (kind === "arcadia") {
          card.querySelectorAll("[data-screen]").forEach(img => {
            img.classList.toggle("active", img.dataset.screen === target);
          });
        } else {
          card.querySelectorAll("[data-panel]").forEach(panel => {
            panel.classList.toggle("active", panel.dataset.panel === target);
          });
        }
      });
    });
  });

  // 6. Interactive 3D Bookshelf
  const books = {
    viveka: {
      vol: "VOL 01 / TEAM AI",
      status: "Finalist 2026",
      title: "Viveka",
      desc: "AI-assisted misinformation verification workspace that checks suspicious forwards and cites sources. USAII Global AI Hackathon 2026 Finalist.",
      stack: "Multi-hop verification, team repository",
      url: "https://github.com/garvitsurana271/viveka",
      cta: "Inspect volume on GitHub",
    },
    pixelstreamer: {
      vol: "VOL 02 / PLAYBACK",
      status: "Open source",
      title: "Pixel-Streamer",
      desc: "Android TV and tablet client that streams shared Google Photos links with no personal Google login required on the TV.",
      stack: "Android TV, Kotlin, Media streaming",
      url: "https://github.com/mehuljain866/Pixel-Streamer",
      cta: "Inspect volume on GitHub",
    },
    esp32: {
      vol: "VOL 03 / HARDWARE",
      status: "In progress",
      title: "ESP32 ADB",
      desc: "ESP32-D0WD-V3 controller board with a 128x64 OLED to wake, sleep, and trigger timed sync cycles wirelessly.",
      stack: "ESP32, OLED, ADB automation, C++",
      url: "https://github.com/mehuljain866",
      cta: "Follow on GitHub",
    },
    memwault: {
      vol: "VOL 04 / ARCHIVE",
      status: "Open source",
      title: "MemWault",
      desc: "Local-first platform that archives and replays Instagram Stories onto a permanent personal timeline before they expire.",
      stack: "Self-hosted web, local timeline storage",
      url: "https://github.com/mehuljain866/MemWault",
      cta: "Inspect volume on GitHub",
    },
  };

  const spines = document.querySelectorAll(".book-spine");
  const reader = document.getElementById("bookReader");
  if (spines.length && reader) {
    const els = {
      vol: document.getElementById("bookVol"),
      status: document.getElementById("bookStatus"),
      title: document.getElementById("bookTitle"),
      desc: document.getElementById("bookDesc"),
      stack: document.getElementById("bookStack"),
      link: document.getElementById("bookLink"),
    };
    spines.forEach(spine => {
      spine.addEventListener("click", () => {
        const entry = books[spine.dataset.book];
        if (!entry) return;
        spines.forEach(s => {
          const active = s === spine;
          s.classList.toggle("active", active);
          s.setAttribute("aria-selected", String(active));
        });
        reader.classList.add("swap");
        setTimeout(() => {
          els.vol.textContent = entry.vol;
          els.status.textContent = entry.status;
          els.title.textContent = entry.title;
          els.desc.textContent = entry.desc;
          els.stack.textContent = entry.stack;
          els.link.href = entry.url;
          els.link.querySelector("span").textContent = entry.cta;
          reader.classList.remove("swap");
        }, prefersReduced ? 0 : 140);
      });
    });
  }

  // 7. Stories Through My Lens dynamic feed + lightbox + video support
  const lb = document.getElementById("lb");
  const lbImg = document.getElementById("lbImg");
  const lbVid = document.getElementById("lbVid");
  const lbCap = document.getElementById("lbCap");
  const lbLink = document.getElementById("lbLink");
  const lbClose = document.getElementById("lbClose");
  const lensTrack = document.getElementById("lensTrack");
  const IG_PROFILE_URL = "https://www.instagram.com/mehulcaptures866/";
  let lastTrigger = null;

  function isPostPermalink(url) {
    return /^https?:\/\/(?:www\.)?instagram\.com\/(?:[^/]+\/)?(?:p|reel|tv)\/[^/?#]+/i.test(url || "");
  }

  function closeLightbox() {
    if (!lb || lb.hidden) return;
    lb.hidden = true;
    lbImg.removeAttribute("src");
    lbImg.hidden = false;
    if (lbVid) {
      lbVid.pause();
      lbVid.removeAttribute("src");
      lbVid.removeAttribute("poster");
      lbVid.load();
      lbVid.hidden = true;
    }
    if (lastTrigger) {
      lastTrigger.focus();
      lastTrigger = null;
    }
  }

  function openLightbox(card) {
    if (!lb || !lbImg || !lbCap || !lbClose) return;
    const vidSrc = card.dataset.video || "";
    const posterSrc = card.dataset.poster || "";
    const im = card.querySelector("img");
    const postUrl = card.dataset.url || IG_PROFILE_URL;
    lastTrigger = card.getAttribute("aria-hidden") === "true" ? null : card;

    if (vidSrc && lbVid) {
      lbImg.hidden = true;
      lbImg.removeAttribute("src");
      lbVid.hidden = false;
      lbVid.src = vidSrc;
      if (posterSrc) lbVid.poster = posterSrc;
      lbVid.play().catch(() => {});
    } else if (im) {
      if (lbVid) {
        lbVid.pause();
        lbVid.removeAttribute("src");
        lbVid.hidden = true;
      }
      lbImg.hidden = false;
      lbImg.src = im.currentSrc || im.src;
      lbImg.alt = im.alt || card.dataset.title || "";
    }
    lbCap.textContent = card.dataset.title || "";
    if (lbLink) {
      lbLink.href = postUrl;
      lbLink.querySelector("span").textContent = isPostPermalink(postUrl) ? "Open post on Instagram" : "Open @mehulcaptures866";
    }
    lb.hidden = false;
    lbClose.focus();
  }

  function bindStoryCards(scope) {
    scope.querySelectorAll("button.story-card").forEach(card => {
      card.addEventListener("click", () => openLightbox(card));
    });
  }

  function buildStoryCard(item, profileUrl, isClone) {
    const postUrl = item.url || "";
    const hasPermalink = isPostPermalink(postUrl);
    const title = (item.title || item.caption || "Instagram post").trim();
    const el = document.createElement(hasPermalink ? "a" : "button");
    el.className = "story-card";
    el.dataset.title = title;
    el.dataset.url = postUrl || profileUrl || IG_PROFILE_URL;
    if (hasPermalink) {
      el.href = postUrl;
      el.target = "_blank";
      el.rel = "noopener";
    } else {
      el.type = "button";
    }
    if (isClone) {
      el.setAttribute("aria-hidden", "true");
      el.tabIndex = -1;
    }

    if (item.video) {
      el.dataset.video = item.video;
      if (item.image) el.dataset.poster = item.image;
      const badge = document.createElement("span");
      badge.className = "story-badge";
      badge.textContent = item.pinned ? "PINNED VIDEO" : "VIDEO";
      el.appendChild(badge);
      const vid = document.createElement("video");
      vid.src = item.video;
      if (item.image) vid.poster = item.image;
      vid.autoplay = true;
      vid.loop = true;
      vid.muted = true;
      vid.defaultMuted = true;
      vid.playsInline = true;
      vid.setAttribute("muted", "");
      vid.setAttribute("playsinline", "");
      vid.preload = "auto";
      if (!isClone) vid.setAttribute("aria-label", item.alt || title);
      el.appendChild(vid);
    } else {
      if (item.pinned) {
        const badge = document.createElement("span");
        badge.className = "story-badge";
        badge.textContent = "PINNED";
        el.appendChild(badge);
      }
      const im = document.createElement("img");
      im.src = item.image;
      im.alt = isClone ? "" : (item.alt || title);
      el.appendChild(im);
    }

    const cap = document.createElement("span");
    cap.className = "story-cap";
    cap.textContent = title;
    el.appendChild(cap);
    return el;
  }

  if (lensTrack) {
    bindStoryCards(lensTrack);
    fetch("assets/ig-feed.json", { cache: "no-store" })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!data) return;
        const profileUrl = data.profileUrl || IG_PROFILE_URL;
        const seen = new Set();
        const items = [];
        const pushUnique = (entry, pinned) => {
          if (!entry || typeof entry === "string" || !entry.image) return;
          const key = (entry.url || entry.video || entry.image).replace(/\/+$/, "");
          if (seen.has(key)) return;
          seen.add(key);
          items.push({ ...entry, pinned: Boolean(pinned || entry.pinned) });
        };
        (Array.isArray(data.pinned) ? data.pinned : []).forEach(e => pushUnique(e, true));
        (Array.isArray(data.latest) ? data.latest : []).forEach(e => pushUnique(e, false));
        (Array.isArray(data.curated) ? data.curated : []).forEach(e => pushUnique(e, false));
        if (!items.length) return;

        const frag = document.createDocumentFragment();
        items.forEach(item => frag.appendChild(buildStoryCard(item, profileUrl, false)));
        items.forEach(item => frag.appendChild(buildStoryCard(item, profileUrl, true)));
        lensTrack.innerHTML = "";
        lensTrack.appendChild(frag);
        bindStoryCards(lensTrack);
        lensTrack.querySelectorAll("video").forEach(v => {
          v.muted = true;
          v.defaultMuted = true;
          v.play().catch(() => {});
        });
      })
      .catch(() => {});
  }

  if (lb && lbClose) {
    lbClose.addEventListener("click", closeLightbox);
    lb.addEventListener("click", e => {
      if (e.target === lb) closeLightbox();
    });
    window.addEventListener("keydown", e => {
      if (e.key === "Escape") closeLightbox();
    });
  }

  // 8. rAF-throttled 3D tilt + magnetic buttons
  if (!prefersReduced && !isTouch) {
    document.querySelectorAll(".glass3d").forEach(card => {
      let raf = 0;
      let lastE = null;
      card.addEventListener("pointermove", e => {
        lastE = e;
        if (raf) return;
        raf = requestAnimationFrame(() => {
          const r = card.getBoundingClientRect();
          const x = (lastE.clientX - r.left) / r.width;
          const y = (lastE.clientY - r.top) / r.height;
          const rx = (0.5 - y) * 5.0;
          const ry = (x - 0.5) * 6.0;
          card.style.transform = `perspective(1100px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
          card.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
          card.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
          raf = 0;
        });
      });
      card.addEventListener("pointerleave", () => {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        card.style.transform = "";
      });
    });

    document.querySelectorAll(".magnetic").forEach(btn => {
      let raf = 0;
      let lastE = null;
      btn.addEventListener("pointermove", e => {
        lastE = e;
        if (raf) return;
        raf = requestAnimationFrame(() => {
          const r = btn.getBoundingClientRect();
          const dx = (lastE.clientX - (r.left + r.width / 2)) * 0.16;
          const dy = (lastE.clientY - (r.top + r.height / 2)) * 0.22;
          btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
          raf = 0;
        });
      });
      btn.addEventListener("pointerleave", () => {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        btn.style.transform = "";
      });
    });
  }

  // 9. Scroll reveals + count-up triggers
  const revObs = new IntersectionObserver(
    entries => {
      entries.forEach(en => {
        if (en.isIntersecting) {
          en.target.classList.add("in");
          en.target.querySelectorAll("[data-count-target]").forEach(node => {
            if (!node.dataset.counted) {
              node.dataset.counted = "1";
              animateCount(node, parseInt(node.dataset.countTarget, 10) || 0);
            }
          });
          revObs.unobserve(en.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  document.querySelectorAll(".reveal-up, .reveal-stagger").forEach(el => revObs.observe(el));

  // 10. Camera Shutter Surprise
  const vf = document.getElementById("viewfinder");
  const vfStatus = document.getElementById("vfStatus");
  const cs = document.getElementById("contactSheet");
  const flash = document.getElementById("shutterFlash");
  const snapBtn = document.getElementById("snapBtn");
  let hasSnapped = false;

  function fireShutter() {
    if (!vf || !cs || !flash) return;
    hasSnapped = true;
    cs.classList.remove("developed");
    vf.classList.remove("snapped");
    vf.classList.add("arming");
    vfStatus.textContent = "AF LOCK";
    setTimeout(() => {
      if (!prefersReduced) {
        flash.classList.remove("fire");
        void flash.offsetWidth;
        flash.classList.add("fire");
      }
      vf.classList.remove("arming");
      vf.classList.add("snapped");
      cs.classList.add("developed");
      cs.querySelectorAll("video").forEach(v => {
        v.muted = true;
        v.defaultMuted = true;
        v.play().catch(() => {});
      });
      vfStatus.textContent = "1/250  F1.8  ISO 100";
    }, prefersReduced ? 0 : 280);
  }
  if (snapBtn) snapBtn.addEventListener("click", fireShutter);
  const photoSec = document.getElementById("photography");
  if (photoSec && "IntersectionObserver" in window) {
    const camObs = new IntersectionObserver(
      entries => {
        entries.forEach(en => {
          if (en.isIntersecting && !hasSnapped) {
            setTimeout(fireShutter, 360);
            camObs.disconnect();
          }
        });
      },
      { threshold: 0.35 }
    );
    camObs.observe(photoSec);
  }

  // 11. Copy email
  const copyBtn = document.getElementById("copyEmailBtn");
  const emailFb = document.getElementById("emailFeedback");
  if (copyBtn && emailFb) {
    copyBtn.addEventListener("click", async () => {
      const addr = copyBtn.dataset.email;
      try {
        await navigator.clipboard.writeText(addr);
        emailFb.textContent = `Copied: ${addr}`;
      } catch (_) {
        emailFb.textContent = addr;
      }
      setTimeout(() => { emailFb.textContent = addr; }, 2400);
    });
  }
})();
