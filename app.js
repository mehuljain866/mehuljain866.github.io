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

  // 2. Smooth animated count-up utility (GPU-friendly rAF)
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
  let liveCount = 115138;
  fetch("https://raw.githubusercontent.com/mehuljain866/Pixel-NAS/main/README.md")
    .then(r => (r.ok ? r.text() : ""))
    .then(md => {
      const m = md.match(/\b(\d{1,3}(?:,\d{3})+)\s+items?\s+archived/i) || md.match(/\b(\d{1,3}(?:,\d{3})+)\s+photos/i);
      if (m && m[1]) {
        liveCount = parseInt(m[1].replace(/,/g, ""), 10);
        document.querySelectorAll("[data-live-count]").forEach(node => {
          node.dataset.countTarget = String(liveCount);
          node.textContent = m[1];
        });
      }
    })
    .catch(() => {});

  // 3. Pixel-based heroFade (fixes mobile/tablet washed-out text!) + scroll progress rail
  const rail = document.getElementById("scrollRail");
  let scrollP = 0;
  let heroFade = 0;
  let railRaf = 0;

  function syncScroll() {
    const sy = window.scrollY || 0;
    const vh = Math.max(1, window.innerHeight);
    const max = Math.max(1, document.documentElement.scrollHeight - vh);
    scrollP = Math.max(0, Math.min(1, sy / max));
    // Fade black hole out cleanly as soon as the user scrolls past the hero on ANY screen size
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

  // 4. Lively 60 FPS WebGL Event Horizon shader (smart DPR cap + 3-octave fBM)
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
    const vsSrc = `
      attribute vec2 a_pos;
      void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
    `;
    const fsSrc = `
      precision mediump float;
      uniform vec2 u_res;
      uniform vec2 u_mouse;
      uniform float u_time;
      uniform float u_heroFade;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      // 3-octave fBM keeps frame times locked under 8ms for silky 60 FPS everywhere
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

        // Frame cleanly right on desktop, centered above copy on portrait/mobile
        vec2 heroCenter = mix(vec2(0.71, 0.50), vec2(0.50, 0.77), portrait);
        vec2 scrollCenter = vec2(0.50, 0.48);
        vec2 center = mix(heroCenter, scrollCenter, u_heroFade);
        center += (u_mouse - 0.5) * vec2(0.04, 0.03) * (1.0 - portrait * 0.7);

        float scale = mix(1.0, 1.40, portrait);
        vec2 p = (uv - center) * vec2(aspect, 1.0) * scale;
        float r = length(p);

        // Deep cosmic void base
        vec3 col = vec3(0.019, 0.024, 0.034);

        // Circular pinpoint stars with gentle gravitational bend + twinkling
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

        // Lively swirling accretion disk with gentle breathing pulse
        float breath = 1.0 + 0.06 * sin(u_time * 1.15);
        float tilt = 0.24 + (u_mouse.y - 0.5) * 0.08 * (1.0 - portrait);
        vec2 dp = vec2(p.x, p.y / tilt);
        float dr = length(dp);
        float dang = atan(dp.y, dp.x);
        float swirl = fbm(vec2(dang * 2.4 - u_time * 0.68 + dr * 9.5, dr * 11.5 - u_time * 0.34));
        float diskBand = exp(-abs(dr - 0.29) * 14.0) * smoothstep(0.15, 0.22, dr);
        float diskIntensity = diskBand * (0.48 + 1.05 * swirl) * breath;

        // Photon ring + outer ambient glow
        float halo = exp(-abs(r - 0.195) * 19.0) * breath;
        float innerGlow = exp(-abs(r - 0.172) * 56.0) * breath;
        float wideGlow = exp(-r * 2.7) * 0.26;

        vec3 rimCyan = vec3(0.22, 0.68, 0.98);
        vec3 hotWhite = vec3(0.92, 0.96, 1.0);
        vec3 diskCol = mix(rimCyan, hotWhite, clamp(swirl * 1.08, 0.0, 1.0));

        // Rapid pixel-based fade after hero so body text is ALWAYS crisp on mobile, tablet, & desktop
        float dim = mix(1.0, 0.09, smoothstep(0.0, 1.0, u_heroFade)) * mix(1.0, 0.88, portrait);

        col += rimCyan * wideGlow * mix(dim, 0.20, u_heroFade);
        col += diskCol * diskIntensity * 0.98 * dim;
        col += rimCyan * halo * 0.64 * dim;
        col += hotWhite * innerGlow * 0.90 * dim;

        // Event horizon core fades smoothly into the calm background void on scroll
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

  // 5. Interactive mockup tabs (Pixel-NAS & Project Arcadia)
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

  // 6. rAF-throttled 3D Glass Card Tilt + Specular Glint (desktop fine pointers only)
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
          const rx = (0.5 - y) * 6.5;
          const ry = (x - 0.5) * 7.5;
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

    // 7. Magnetic buttons (rAF-throttled)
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

  // 8. Scroll reveal + count-up triggers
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
    { threshold: 0.14 }
  );
  document.querySelectorAll(".reveal-up, .reveal-stagger").forEach(el => revObs.observe(el));

  // 9. Signature Camera Shutter Surprise -> Photography contact sheet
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

  // 10. Copy email button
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
      setTimeout(() => {
        emailFb.textContent = addr;
      }, 2400);
    });
  }
})();
