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

  // 2. Live Pixel-NAS count fetched directly from the repository README (graceful fallback)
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

  // 3. Scroll-linked Night -> Day palette interpolation
  const root = document.documentElement;
  const themeMeta = document.getElementById("themeMeta");
  let scrollP = 0;

  const mix = (a, b, t) => Math.round(a + (b - a) * t);
  const rgb = (c1, c2, t) => `rgb(${mix(c1[0], c2[0], t)}, ${mix(c1[1], c2[1], t)}, ${mix(c1[2], c2[2], t)})`;
  const rgba = (c1, c2, a1, a2, t) =>
    `rgba(${mix(c1[0], c2[0], t)}, ${mix(c1[1], c2[1], t)}, ${mix(c1[2], c2[2], t)}, ${(a1 + (a2 - a1) * t).toFixed(3)})`;

  function applyScrollPalette(p) {
    // Smooth dawn transition with sharp ink-contrast flip so text is NEVER mid-grey on mid-blue
    const raw = Math.max(0, Math.min(1, (p - 0.14) / 0.62));
    const eased = raw * raw * (3 - 2 * raw);
    // Ink switches crisply across a narrow band (0.38 -> 0.62) so contrast stays high everywhere
    const inkT = Math.max(0, Math.min(1, (eased - 0.36) / 0.26));
    const bg = rgb([7, 9, 15], [244, 246, 250], eased);
    root.style.setProperty("--bg", bg);
    root.style.setProperty("--ink", rgb([245, 247, 252], [15, 23, 42], inkT));
    root.style.setProperty("--ink-2", rgb([210, 218, 232], [51, 65, 85], inkT));
    root.style.setProperty("--muted", rgb([162, 176, 198], [94, 109, 130], inkT));
    root.style.setProperty("--rule", rgba([255, 255, 255], [15, 23, 42], 0.16, 0.12, inkT));
    root.style.setProperty("--glass", rgba([10, 16, 30], [255, 255, 255], 0.42, 0.72, eased));
    root.style.setProperty("--glass-border", rgba([255, 255, 255], [15, 23, 42], 0.18, 0.11, inkT));
    root.style.setProperty("--accent", rgb([125, 184, 255], [37, 99, 235], inkT));
    root.style.setProperty("--btn-ink", rgb([7, 9, 15], [255, 255, 255], inkT));
    if (themeMeta) themeMeta.setAttribute("content", eased > 0.5 ? "#f4f6fa" : "#07090f");
    return eased;
  }

  let dayFactor = 0;
  function updateScroll() {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollP = Math.max(0, Math.min(1, window.scrollY / max));
    dayFactor = applyScrollPalette(scrollP);
  }
  window.addEventListener("scroll", updateScroll, { passive: true });
  window.addEventListener("resize", updateScroll, { passive: true });
  updateScroll();

  // 4. Lightweight custom WebGL shader hero (reacts to mouse + scroll night->day)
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
      uniform float u_day;

      float wave(vec2 p, float t, float freq, float amp) {
        return sin(p.x * freq + t) * amp + cos(p.x * freq * 0.57 - t * 0.72) * (amp * 0.65);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_res;
        float aspect = u_res.x / max(1.0, u_res.y);
        vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

        vec3 nightTop = vec3(0.025, 0.035, 0.068);
        vec3 nightBot = vec3(0.055, 0.088, 0.175);
        vec3 dayTop = vec3(0.88, 0.92, 0.985);
        vec3 dayBot = vec3(0.96, 0.97, 0.99);

        vec3 base = mix(mix(nightBot, nightTop, uv.y), mix(dayBot, dayTop, uv.y), u_day);

        // Soft volumetric cobalt ribbons
        float t = u_time * 0.35;
        float mShift = (u_mouse.x - 0.5) * 0.45;
        float y1 = 0.24 + wave(p + mShift, t, 2.1, 0.09) + (u_mouse.y - 0.5) * 0.08;
        float y2 = 0.46 + wave(p - mShift * 0.6, -t * 0.85, 2.8, 0.065);
        float g1 = exp(-abs(uv.y - y1) * 5.2);
        float g2 = exp(-abs(uv.y - y2) * 7.0);

        vec3 nightGlow = vec3(0.24, 0.52, 0.96);
        vec3 dayGlow = vec3(0.15, 0.39, 0.92);
        vec3 glow = mix(nightGlow, dayGlow, u_day);

        // Subtle cursor halo
        float d = length((uv - u_mouse) * vec2(aspect, 1.0));
        float halo = exp(-d * 3.1) * mix(0.22, 0.11, u_day);

        vec3 col = base + glow * (g1 * mix(0.24, 0.10, u_day) + g2 * mix(0.14, 0.06, u_day) + halo);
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
    const uDay = gl.getUniformLocation(prog, "u_day");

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
      mouse.x += (mouse.tx - mouse.x) * 0.06;
      mouse.y += (mouse.ty - mouse.y) * 0.06;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.uniform1f(uTime, prefersReduced ? 0 : (now - start) * 0.001);
      gl.uniform1f(uDay, dayFactor);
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
