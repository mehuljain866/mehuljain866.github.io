(() => {
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 1. Staggered letter-by-letter reveal for hero H1
  document.querySelectorAll("[data-reveal]").forEach(el => {
    const text = el.textContent.trim();
    el.setAttribute("aria-label", text);
    el.innerHTML = [...text]
      .map((ch, i) => `<span class="ch" aria-hidden="true" style="--i:${i}">${ch === " " ? "&nbsp;" : ch}</span>`)
      .join("");
  });

  // 2. Live Pixel-NAS count fetched directly from the repository README
  fetch("https://raw.githubusercontent.com/mehuljain866/Pixel-NAS/main/README.md")
    .then(r => (r.ok ? r.text() : ""))
    .then(md => {
      const m = md.match(/\b(\d{1,3}(?:,\d{3})+)\s+items?\s+archived/i) || md.match(/\b(\d{1,3}(?:,\d{3})+)\s+photos/i);
      if (m && m[1]) {
        document.querySelectorAll("[data-live-count]").forEach(node => {
          node.textContent = m[1];
        });
      }
    })
    .catch(() => {});

  // 3. Scroll progress fed smoothly into the Event Horizon WebGL shader
  let scrollP = 0;
  function updateScroll() {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollP = Math.max(0, Math.min(1, window.scrollY / max));
  }
  window.addEventListener("scroll", updateScroll, { passive: true });
  window.addEventListener("resize", updateScroll, { passive: true });
  updateScroll();

  // 4. Eventide-inspired real-time WebGL Black Hole / Event Horizon shader
  const canvas = document.getElementById("heroGl");
  const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
  window.addEventListener("pointermove", e => {
    mouse.tx = e.clientX / Math.max(1, window.innerWidth);
    mouse.ty = 1.0 - e.clientY / Math.max(1, window.innerHeight);
  }, { passive: true });

  let gl = null;
  try {
    gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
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
      uniform float u_scroll;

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

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.06;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_res;
        float aspect = u_res.x / max(1.0, u_res.y);
        // Detect portrait viewports (e.g. mobile) to frame the black hole cleanly above the hero copy
        float portrait = 1.0 - smoothstep(0.72, 1.12, aspect);

        // Shift black hole smoothly from hero focal point deeper into the void on scroll
        vec2 heroCenter = mix(vec2(0.70, 0.50), vec2(0.50, 0.77), portrait);
        vec2 scrollCenter = vec2(0.52, 0.54);
        vec2 center = mix(heroCenter, scrollCenter, smoothstep(0.0, 0.45, u_scroll));
        center += (u_mouse - 0.5) * vec2(0.035, 0.025) * (1.0 - portrait * 0.65);

        // Scale down on narrow portrait screens so the accretion disk stays framed
        float scale = mix(1.0, 1.38, portrait);
        vec2 p = (uv - center) * vec2(aspect, 1.0) * scale;
        float r = length(p);

        // Deep space void base
        vec3 col = vec3(0.019, 0.024, 0.034);

        // Distant crisp circular pinpoint stars bent gently near the event horizon
        vec2 sp = p * (1.0 + 0.045 / max(r, 0.14));
        vec2 starGrid = sp * 42.0;
        vec2 sg = floor(starGrid);
        vec2 sf = fract(starGrid) - 0.5;
        float st = hash(sg);
        if (st > 0.965) {
          vec2 jitter = vec2(hash(sg + 17.3), hash(sg + 41.7)) - 0.5;
          float d = length(sf - jitter * 0.68);
          float core = smoothstep(0.075, 0.012, d);
          float tw = 0.55 + 0.45 * sin(u_time * 1.3 + st * 400.0);
          float fade = smoothstep(0.22, 0.40, r);
          col += vec3(0.78, 0.89, 1.0) * core * tw * 0.55 * fade;
        }

        // Secondary ultra-fine dust stars
        vec2 dustGrid = sp * 78.0;
        vec2 dg = floor(dustGrid);
        vec2 df = fract(dustGrid) - 0.5;
        float dt = hash(dg + 91.2);
        if (dt > 0.978) {
          vec2 dj = vec2(hash(dg + 5.1), hash(dg + 29.4)) - 0.5;
          float dd = length(df - dj * 0.62);
          float dCore = smoothstep(0.065, 0.01, dd);
          float dFade = smoothstep(0.20, 0.36, r);
          col += vec3(0.66, 0.82, 0.98) * dCore * 0.30 * dFade;
        }

        // Tilted accretion disk plane
        float tilt = 0.24 + (u_mouse.y - 0.5) * 0.07 * (1.0 - portrait);
        vec2 dp = vec2(p.x, p.y / tilt);
        float dr = length(dp);
        float dang = atan(dp.y, dp.x);
        float swirl = fbm(vec2(dang * 2.2 - u_time * 0.45 + dr * 9.0, dr * 11.0 - u_time * 0.22));
        float diskBand = exp(-abs(dr - 0.29) * 14.0) * smoothstep(0.15, 0.22, dr);
        float diskIntensity = diskBand * (0.45 + 0.95 * swirl);

        // Upper/lower gravitational lensing halo around the photon ring
        float halo = exp(-abs(r - 0.195) * 19.0);
        float innerGlow = exp(-abs(r - 0.172) * 56.0);
        float wideGlow = exp(-r * 2.8) * 0.24;

        // Luminous ice-white core -> cyan/blue outer horizon rim (Eventide palette)
        vec3 rimCyan = vec3(0.22, 0.68, 0.98);
        vec3 hotWhite = vec3(0.92, 0.96, 1.0);
        vec3 diskCol = mix(rimCyan, hotWhite, clamp(swirl * 1.05, 0.0, 1.0));

        // Dim quickly once past the hero so scrolled sections & body text stay crisp
        float scrollDim = mix(1.0, 0.13, smoothstep(0.02, 0.22, u_scroll));
        float heroDim = scrollDim * mix(1.0, 0.82, portrait);

        // Broad ambient wash lingers softly after hero fades down
        col += rimCyan * wideGlow * mix(heroDim, 0.28, smoothstep(0.04, 0.25, u_scroll));
        col += diskCol * diskIntensity * 0.96 * heroDim;
        col += rimCyan * halo * 0.62 * heroDim;
        col += hotWhite * innerGlow * 0.88 * heroDim;

        // Pure black event horizon core (masked cleanly on front/back)
        float hole = smoothstep(0.155, 0.176, r);
        float holeBlend = mix(0.0, 1.0, smoothstep(0.02, 0.22, u_scroll));
        vec3 voidCore = mix(vec3(0.008, 0.010, 0.016), col * 0.28, holeBlend);
        float frontDisk = smoothstep(0.0, -0.04, p.y) * diskBand * 0.55 * heroDim;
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
    const uScroll = gl.getUniformLocation(prog, "u_scroll");

    function resizeGl() {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    window.addEventListener("resize", resizeGl, { passive: true });
    resizeGl();

    const start = performance.now();
    function frame(now) {
      mouse.x += (mouse.tx - mouse.x) * 0.05;
      mouse.y += (mouse.ty - mouse.y) * 0.05;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.uniform1f(uTime, prefersReduced ? 1.2 : (now - start) * 0.001);
      gl.uniform1f(uScroll, scrollP);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!prefersReduced) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    if (prefersReduced) {
      window.addEventListener("scroll", () => requestAnimationFrame(frame), { passive: true });
    }
  }

  // 5. Real 3D Glass Card Tilt + Specular Cursor Glint
  if (!prefersReduced && window.matchMedia("(pointer: fine)").matches) {
    document.querySelectorAll(".glass3d").forEach(card => {
      card.addEventListener("pointermove", e => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        const rx = (0.5 - y) * 7.5;
        const ry = (x - 0.5) * 9.0;
        card.style.transform = `perspective(1100px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
        card.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
        card.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
      });
      card.addEventListener("pointerleave", () => {
        card.style.transform = "perspective(1100px) rotateX(0deg) rotateY(0deg)";
      });
    });
  }

  // 6. Magnetic button micro-interactions
  if (!prefersReduced && window.matchMedia("(pointer: fine)").matches) {
    document.querySelectorAll(".magnetic").forEach(btn => {
      btn.addEventListener("pointermove", e => {
        const r = btn.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) * 0.18;
        const dy = (e.clientY - (r.top + r.height / 2)) * 0.24;
        btn.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      });
      btn.addEventListener("pointerleave", () => {
        btn.style.transform = "";
      });
    });
  }

  // 7. Scroll reveal observer
  const revObs = new IntersectionObserver(
    entries => {
      entries.forEach(en => {
        if (en.isIntersecting) {
          en.target.classList.add("in");
          revObs.unobserve(en.target);
        }
      });
    },
    { threshold: 0.14 }
  );
  document.querySelectorAll(".reveal-up").forEach(el => revObs.observe(el));

  // 8. Signature Camera Shutter Surprise -> Photography contact sheet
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
            setTimeout(fireShutter, 420);
            camObs.disconnect();
          }
        });
      },
      { threshold: 0.4 }
    );
    camObs.observe(photoSec);
  }

  // 9. Copy email button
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
