/* ==========================================================================
   AXION SOFTECH — live "charged O" shader
   A small WebGL field that turns the letterform into a moving material.
   ========================================================================== */
(function () {
  "use strict";

  const canvas = document.querySelector("[data-orb]");
  if (!canvas) return;

  const slot = canvas.closest(".orb-slot");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: false,
    powerPreference: "low-power",
  });

  if (!gl) return;

  const vertexSource = `
    attribute vec2 aPos;
    void main() {
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const fragmentSource = `
    precision highp float;

    uniform vec2 uRes;
    uniform float uTime;
    uniform vec2 uPointer;
    uniform float uHover;
    uniform float uDark;
    uniform vec3 uAccent;
    uniform vec3 uBlue;
    uniform vec3 uInk;
    uniform vec3 uPaper;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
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
      float value = 0.0;
      float amplitude = 0.55;
      mat2 rot = mat2(0.82, -0.57, 0.57, 0.82);
      for (int i = 0; i < 5; i++) {
        value += amplitude * noise(p);
        p = rot * p * 2.03 + 9.4;
        amplitude *= 0.5;
      }
      return value;
    }

    void main() {
      vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / min(uRes.x, uRes.y);
      float radius = length(uv);
      if (radius > 1.0) discard;

      float z = sqrt(max(0.0, 1.0 - radius * radius));
      vec3 normal = normalize(vec3(uv, z));

      // The pointer bends the material.
      normal.xy += uPointer * (0.12 + uHover * 0.12);
      normal = normalize(normal);

      vec2 sphere = vec2(atan(normal.x, normal.z), asin(clamp(normal.y, -1.0, 1.0)));
      float flow = fbm(sphere * 2.1 + vec2(uTime * 0.16, -uTime * 0.23));
      flow += fbm(sphere * 4.2 + flow * 1.4 + vec2(-uTime * 0.1, uTime * 0.13)) * 0.55;

      float band = sin(flow * 7.4 + uTime * 0.5 + normal.z * 2.5);
      float bandMix = smoothstep(-0.55, 0.55, band);
      float inkMix = smoothstep(0.32, 0.92, sin(flow * 11.0 - uTime * 0.7) * 0.5 + 0.5);
      float paperMix = smoothstep(0.68, 0.98, fbm(sphere * 5.0 + vec2(-uTime * 0.2, uTime * 0.14)));

      vec3 color = mix(uAccent, uBlue, smoothstep(-0.7, 0.7, flow));
      color = mix(color, uInk, inkMix * 0.8);
      color = mix(color, uPaper, paperMix * 0.24);
      color += uPaper * bandMix * 0.12;

      float stripe = smoothstep(0.93, 0.995, sin(flow * 19.0 + normal.y * 5.0 + uTime * 0.8) * 0.5 + 0.5);
      color += uPaper * stripe * 0.28;

      vec3 light = normalize(vec3(-0.55, 0.72, 0.75));
      float diffuse = max(dot(normal, light), 0.0);
      float specular = pow(max(dot(reflect(-light, normal), vec3(0.0, 0.0, 1.0)), 0.0), 30.0);
      float rim = pow(1.0 - z, 2.6);

      color *= 0.55 + diffuse * 0.75;
      color += uPaper * specular * 0.8;
      color = mix(color, uAccent, rim * 0.34);

      // Deepen the lower-right edge for a sense of volume.
      float crescent = smoothstep(0.15, 1.05, length(uv - vec2(0.48, -0.4)));
      color *= mix(1.0, 0.58, crescent * 0.65);

      float edge = smoothstep(0.86, 1.0, radius);
      color = mix(color, uInk, edge * 0.5);

      gl_FragColor = vec4(color, 1.0);
    }
  `;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn(gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  const vertexShader = compile(gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = compile(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertexShader || !fragmentShader) return;

  const program = gl.createProgram();
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn(gl.getProgramInfoLog(program));
    return;
  }

  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const uniforms = {
    res: gl.getUniformLocation(program, "uRes"),
    time: gl.getUniformLocation(program, "uTime"),
    pointer: gl.getUniformLocation(program, "uPointer"),
    hover: gl.getUniformLocation(program, "uHover"),
    dark: gl.getUniformLocation(program, "uDark"),
    accent: gl.getUniformLocation(program, "uAccent"),
    blue: gl.getUniformLocation(program, "uBlue"),
    ink: gl.getUniformLocation(program, "uInk"),
    paper: gl.getUniformLocation(program, "uPaper"),
  };

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = 1;
  colorCanvas.height = 1;
  const colorCtx = colorCanvas.getContext("2d", { willReadFrequently: true });

  function toRgb(value, fallback) {
    if (!value) return fallback;
    try {
      colorCtx.clearRect(0, 0, 1, 1);
      colorCtx.fillStyle = "#000";
      colorCtx.fillStyle = value;
      colorCtx.fillRect(0, 0, 1, 1);
      const pixel = colorCtx.getImageData(0, 0, 1, 1).data;
      return [pixel[0] / 255, pixel[1] / 255, pixel[2] / 255];
    } catch (error) {
      return fallback;
    }
  }

  let themeColors = {
    accent: [1, 0.3, 0],
    blue: [0.16, 0.25, 1],
    ink: [0.07, 0.07, 0.06],
    paper: [0.95, 0.94, 0.9],
    dark: 0,
  };

  function readTheme() {
    const styles = getComputedStyle(document.documentElement);
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    themeColors = {
      accent: toRgb(styles.getPropertyValue("--accent").trim(), [1, 0.3, 0]),
      blue: toRgb(styles.getPropertyValue("--blue").trim(), [0.16, 0.25, 1]),
      ink: toRgb(styles.getPropertyValue("--field-ink").trim(), [0.07, 0.07, 0.06]),
      paper: toRgb(styles.getPropertyValue("--field-paper").trim(), [0.95, 0.94, 0.9]),
      dark: isDark ? 1 : 0,
    };
    updateUniforms();
  }

  function updateUniforms() {
    gl.uniform3fv(uniforms.accent, themeColors.accent);
    gl.uniform3fv(uniforms.blue, themeColors.blue);
    gl.uniform3fv(uniforms.ink, themeColors.ink);
    gl.uniform3fv(uniforms.paper, themeColors.paper);
    gl.uniform1f(uniforms.dark, themeColors.dark);
  }

  let width = 0;
  let height = 0;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    if (!slot) return;
    const rect = slot.getBoundingClientRect();
    const nextWidth = Math.max(1, Math.round(rect.width * dpr));
    const nextHeight = Math.max(1, Math.round(rect.height * dpr));
    if (nextWidth === width && nextHeight === height) return;
    width = nextWidth;
    height = nextHeight;
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
    gl.uniform2f(uniforms.res, width, height);
    draw(performance.now() / 1000);
  }

  let pointerTarget = { x: 0, y: 0 };
  let pointerCurrent = { x: 0, y: 0 };
  let hoverTarget = 0;
  let hoverCurrent = 0;
  let visible = true;
  let raf = 0;
  let lastTime = 0;

  function draw(timeSeconds) {
    pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * 0.08;
    pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * 0.08;
    hoverCurrent += (hoverTarget - hoverCurrent) * 0.08;

    gl.uniform1f(uniforms.time, reduceMotion.matches ? 1.8 : timeSeconds);
    gl.uniform2f(uniforms.pointer, pointerCurrent.x, pointerCurrent.y);
    gl.uniform1f(uniforms.hover, hoverCurrent);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function animate(now) {
    const seconds = now / 1000;
    draw(seconds);
    lastTime = seconds;
    if (!reduceMotion.matches && visible) {
      raf = window.requestAnimationFrame(animate);
    }
  }

  function start() {
    if (reduceMotion.matches) {
      draw(1.8);
      return;
    }
    if (!visible) return;
    window.cancelAnimationFrame(raf);
    raf = window.requestAnimationFrame(animate);
  }

  function stop() {
    window.cancelAnimationFrame(raf);
  }

  function pointerMove(event) {
    if (!slot || reduceMotion.matches) return;
    const rect = slot.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    pointerTarget.x = Math.max(-1, Math.min(1, (event.clientX - cx) / (rect.width * 0.72)));
    pointerTarget.y = Math.max(-1, Math.min(1, -(event.clientY - cy) / (rect.height * 0.72)));

    const distance = Math.hypot(event.clientX - cx, event.clientY - cy);
    hoverTarget = distance < rect.width * 0.95 ? 1 : 0.25;
  }

  readTheme();
  resize();
  updateUniforms();
  canvas.classList.add("is-live");
  if (slot) slot.classList.add("is-live");

  const observer = new ResizeObserver(resize);
  if (slot) observer.observe(slot);

  if ("IntersectionObserver" in window) {
    const visibility = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          visible = entry.isIntersecting;
          if (visible) start();
          else stop();
        });
      },
      { threshold: 0.05 }
    );
    visibility.observe(canvas);
  } else {
    start();
  }

  window.addEventListener("pointermove", pointerMove, { passive: true });
  document.addEventListener("axion:theme", () => {
    readTheme();
    draw(reduceMotion.matches ? 1.8 : performance.now() / 1000);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else start();
  });
  reduceMotion.addEventListener &&
    reduceMotion.addEventListener("change", () => {
      if (reduceMotion.matches) {
        stop();
        draw(1.8);
      } else {
        start();
      }
    });

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    stop();
    canvas.classList.remove("is-live");
    if (slot) slot.classList.remove("is-live");
  });

  canvas.addEventListener("webglcontextrestored", () => {
    window.location.reload();
  });

  start();
})();
