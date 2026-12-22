'use strict';

/*
 * PPO New Year Theme — новогоднее оформление главной страницы.
 * Снегопад на canvas, предложение включить тему при первом визите,
 * переключатель в шапке. Выбор хранится в localStorage (nyTheme: 'on' | 'off').
 */
(function () {
  "use strict";

  var STORAGE_KEY = "nyTheme";
  var html = document.documentElement;
  var reducedMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function getSaved() {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      return null;
    }
  }

  function save(value) {
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch (e) {}
  }

  function ready(fn) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn);
    } else {
      fn();
    }
  }

  ready(function () {
    var toggle = document.getElementById("nyToggle");
    var prompt = document.getElementById("nyPrompt");
    var promptEnable = document.getElementById("nyPromptEnable");
    var promptDismiss = document.getElementById("nyPromptDismiss");
    var promptClose = document.getElementById("nyPromptClose");
    var flash = document.getElementById("nyFlash");
    var canvas = document.getElementById("nySnow");

    /* ---------- Снегопад на canvas ---------- */

    var snow = (function () {
      var ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;
      var flakes = [];
      var bursts = [];
      var rafId = null;
      var running = false;
      var width = 0;
      var height = 0;
      var dpr = 1;
      var lastTime = 0;

      function resize() {
        if (!canvas || !ctx) return;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth || 1280;
        height = window.innerHeight || 720;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      function makeFlake(initial) {
        var big = Math.random() < 0.16;
        return {
          x: Math.random() * width,
          y: initial ? Math.random() * height : -12 - Math.random() * 40,
          r: big ? 2.2 + Math.random() * 1.8 : 0.8 + Math.random() * 1.6,
          vy: (big ? 0.5 : 0.35) + Math.random() * 0.9,
          drift: (Math.random() - 0.5) * 0.5,
          sway: 0.4 + Math.random() * 0.9,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.35 + Math.random() * 0.55,
          gold: Math.random() < 0.12,
          crystal: big && Math.random() < 0.55,
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 0.7
        };
      }

      function seed() {
        var target = width < 640 ? 38 : width < 1024 ? 60 : 85;
        flakes = [];
        for (var i = 0; i < target; i++) flakes.push(makeFlake(true));
      }

      function drawFlake(f, t, light) {
        var x = f.x + Math.sin(t * 0.001 * f.sway + f.phase) * 18;
        var y = f.y;

        if (f.gold) {
          ctx.save();
          ctx.globalAlpha = f.alpha * (0.65 + 0.35 * Math.sin(t * 0.003 + f.phase));
          ctx.fillStyle = light ? "#c28712" : "#ffd166";
          ctx.beginPath();
          ctx.arc(x, y, f.r * 0.75, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = light ? "rgba(176, 118, 12, 0.75)" : "rgba(255, 224, 130, 0.8)";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(x - f.r * 2, y);
          ctx.lineTo(x + f.r * 2, y);
          ctx.moveTo(x, y - f.r * 2);
          ctx.lineTo(x, y + f.r * 2);
          ctx.stroke();
          ctx.restore();
          return;
        }

        if (f.crystal) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(f.rot);
          ctx.globalAlpha = f.alpha;
          ctx.strokeStyle = light ? "rgba(74, 127, 156, 0.85)" : "rgba(235, 248, 255, 0.95)";
          ctx.lineWidth = 1;
          ctx.lineCap = "round";
          var len = f.r * 2.1;
          var bl = len * 0.32;
          for (var a = 0; a < 6; a++) {
            var ang = (Math.PI / 3) * a;
            var dx = Math.cos(ang) * len;
            var dy = Math.sin(ang) * len;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(dx, dy);
            ctx.stroke();
            var bx = dx * 0.55;
            var by = dy * 0.55;
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(ang + Math.PI / 3) * bl, by + Math.sin(ang + Math.PI / 3) * bl);
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(ang - Math.PI / 3) * bl, by + Math.sin(ang - Math.PI / 3) * bl);
            ctx.stroke();
          }
          ctx.restore();
          return;
        }

        ctx.globalAlpha = f.alpha;
        ctx.fillStyle = light ? "#6f9fb8" : "#f2f9ff";
        ctx.beginPath();
        ctx.arc(x, y, f.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      function drawBurst(p, ratio) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, ratio * 1.4) * p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.45 + ratio * 0.55), 0, Math.PI * 2);
        ctx.fill();
        if (p.star) {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x - p.r * 2.2, p.y);
          ctx.lineTo(p.x + p.r * 2.2, p.y);
          ctx.moveTo(p.x, p.y - p.r * 2.2);
          ctx.lineTo(p.x, p.y + p.r * 2.2);
          ctx.stroke();
        }
        ctx.restore();
      }

      function frame(t) {
        rafId = null;
        if (!running || !ctx) return;

        var dt = Math.min(50, lastTime ? t - lastTime : 16);
        lastTime = t;
        var k = dt / 16.67;

        ctx.clearRect(0, 0, width, height);
        var light = html.classList.contains("light-theme");

        for (var i = 0; i < flakes.length; i++) {
          var f = flakes[i];
          f.y += f.vy * k;
          f.x += f.drift * k;
          f.rot += f.vr * 0.01 * k;
          if (f.y > height + 14) {
            flakes[i] = makeFlake(false);
            flakes[i].x = Math.random() * width;
            f = flakes[i];
          }
          if (f.x < -20) f.x = width + 15;
          else if (f.x > width + 20) f.x = -15;
          drawFlake(f, t, light);
        }

        for (var b = bursts.length - 1; b >= 0; b--) {
          var p = bursts[b];
          p.x += p.vx * k;
          p.y += p.vy * k;
          p.vy += 0.055 * k;
          p.vx *= 0.992;
          p.life -= dt;
          if (p.life <= 0) {
            bursts.splice(b, 1);
            continue;
          }
          drawBurst(p, p.life / p.maxLife);
        }

        if (!document.hidden) {
          rafId = requestAnimationFrame(frame);
        }
      }

      function onResize() {
        if (!running) return;
        resize();
        seed();
      }

      function onVisibility() {
        if (!running || !ctx) return;
        if (document.hidden) {
          if (rafId) cancelAnimationFrame(rafId);
          rafId = null;
        } else if (!rafId) {
          lastTime = 0;
          rafId = requestAnimationFrame(frame);
        }
      }

      function start() {
        if (!canvas || !ctx || reducedMotion || running) return;
        resize();
        seed();
        running = true;
        window.addEventListener("resize", onResize);
        document.addEventListener("visibilitychange", onVisibility);
        if (!document.hidden) {
          lastTime = 0;
          rafId = requestAnimationFrame(frame);
        }
      }

      function stop() {
        if (!running) return;
        running = false;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
        bursts = [];
        if (ctx) ctx.clearRect(0, 0, width, height);
        window.removeEventListener("resize", onResize);
        document.removeEventListener("visibilitychange", onVisibility);
      }

      function burst(x, y) {
        if (!running || reducedMotion) return;
        var light = html.classList.contains("light-theme");
        var colors = light
          ? ["#c28712", "#d97706", "#dc2626", "#0e7490", "#ffffff"]
          : ["#ffd166", "#ffe9a8", "#ff9f43", "#ffffff", "#ff6b6b"];
        for (var i = 0; i < 38; i++) {
          var ang = Math.random() * Math.PI * 2;
          var sp = 1.2 + Math.random() * 4.4;
          var life = 700 + Math.random() * 650;
          bursts.push({
            x: x,
            y: y,
            vx: Math.cos(ang) * sp,
            vy: Math.sin(ang) * sp - 1.3,
            r: 1.4 + Math.random() * 2.4,
            life: life,
            maxLife: life,
            alpha: 0.7 + Math.random() * 0.3,
            color: colors[(Math.random() * colors.length) | 0],
            star: Math.random() < 0.35
          });
        }
      }

      return { start: start, stop: stop, burst: burst, isRunning: function () { return running; } };
    })();

    /* ---------- Применение темы ---------- */

    function celebrate() {
      if (reducedMotion) return;

      if (flash) {
        flash.classList.remove("is-active");
        void flash.offsetWidth;
        flash.classList.add("is-active");
        setTimeout(function () {
          flash.classList.remove("is-active");
        }, 1000);
      }

      if (toggle) {
        toggle.classList.remove("is-burst");
        void toggle.offsetWidth;
        toggle.classList.add("is-burst");
        setTimeout(function () {
          toggle.classList.remove("is-burst");
        }, 760);
      }

      if (toggle && snow.isRunning()) {
        var rect = toggle.getBoundingClientRect();
        snow.burst(rect.left + rect.width / 2, rect.top + rect.height / 2);
      }
    }

    function applyTheme(on, options) {
      options = options || {};
      on = !!on;

      html.classList.toggle("new-year", on);

      if (toggle) {
        toggle.setAttribute("aria-pressed", on ? "true" : "false");
        var label = on ? "Отключить новогоднюю тему" : "Включить новогоднюю тему";
        toggle.title = label;
        toggle.setAttribute("aria-label", label);
      }

      if (on) snow.start();
      else snow.stop();

      if (options.persist) save(on ? "on" : "off");
      if (on && options.celebrate) celebrate();
    }

    if (toggle) {
      toggle.addEventListener("click", function () {
        if (autoPromptTimer) {
          clearTimeout(autoPromptTimer);
          autoPromptTimer = null;
        }
        if (promptShown) closePrompt(false);
        var next = !html.classList.contains("new-year");
        applyTheme(next, { persist: true, celebrate: next });
      });
    }

    /* ---------- Окно предложения при первом визите ---------- */

    var promptShown = false;
    var lastFocused = null;
    var autoPromptTimer = null;
    var FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    function openPrompt() {
      if (!prompt || promptShown) return;
      promptShown = true;
      lastFocused = document.activeElement;
      prompt.hidden = false;
      html.classList.add("ny-prompt-open");
      requestAnimationFrame(function () {
        if (!promptShown) return;
        if (promptEnable) {
          try {
            promptEnable.focus({ preventScroll: true });
          } catch (e) {
            promptEnable.focus();
          }
        }
      });
    }

    function closePrompt(saveOff) {
      if (!prompt || !promptShown) return;
      promptShown = false;
      prompt.hidden = true;
      html.classList.remove("ny-prompt-open");
      if (saveOff) save("off");
      if (lastFocused && typeof lastFocused.focus === "function") {
        try {
          lastFocused.focus({ preventScroll: true });
        } catch (e) {}
      }
      lastFocused = null;
    }

    if (promptEnable) {
      promptEnable.addEventListener("click", function () {
        closePrompt(false);
        applyTheme(true, { persist: true, celebrate: true });
      });
    }

    if (promptDismiss) {
      promptDismiss.addEventListener("click", function () {
        closePrompt(true);
      });
    }

    if (promptClose) {
      promptClose.addEventListener("click", function () {
        closePrompt(true);
      });
    }

    if (prompt) {
      prompt.addEventListener("click", function (e) {
        if (e.target === prompt) closePrompt(true);
      });
    }

    // Перехватываем клавиатуру в фазе захвата, пока открыто окно:
    // Escape закрывает, Tab не выходит за пределы окна, буквы не уводят фокус в поиск.
    document.addEventListener("keydown", function (e) {
      if (!promptShown) return;
      var key = e.key;

      if (key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        closePrompt(true);
        return;
      }

      if (key === "Tab") {
        if (!prompt) return;
        var list = Array.prototype.slice.call(prompt.querySelectorAll(FOCUSABLE)).filter(function (el) {
          return el.offsetParent !== null;
        });
        if (!list.length) return;
        var first = list[0];
        var last = list[list.length - 1];
        if (e.shiftKey && (document.activeElement === first || !prompt.contains(document.activeElement))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !prompt.contains(document.activeElement))) {
          e.preventDefault();
          first.focus();
        }
        return;
      }

      if (key === "Enter" || key === " " || key === "Spacebar") return;

      if (!e.ctrlKey && !e.metaKey && !e.altKey && key && key.length === 1) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);

    /* ---------- Инициализация ---------- */

    var initiallyOn = getSaved() === "on";
    applyTheme(initiallyOn, { persist: false });

    function maybeAutoPrompt() {
      autoPromptTimer = null;
      if (getSaved() !== null || html.classList.contains("new-year") || promptShown) return;
      var active = document.activeElement;
      if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable)) {
        autoPromptTimer = setTimeout(maybeAutoPrompt, 1500);
        return;
      }
      openPrompt();
    }

    if (getSaved() === null) {
      autoPromptTimer = setTimeout(maybeAutoPrompt, 1100);
    }

    window.PPONewYear = {
      isEnabled: function () {
        return html.classList.contains("new-year");
      },
      setEnabled: function (on) {
        applyTheme(!!on, { persist: true, celebrate: false });
      },
      snowRunning: function () {
        return snow.isRunning();
      }
    };
  });
})();
