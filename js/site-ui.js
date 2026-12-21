/*
 * PPO Site UI — современный слой главной страницы.
 * Статистика, быстрый переход по категориям, счётчики объявлений,
 * статус поиска и пустое состояние, тост копирования, кнопка «наверх».
 * Не изменяет данные и не вмешивается в store/sync.
 */
(function () {
  "use strict";

  function ready(fn) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn);
    } else {
      fn();
    }
  }

  ready(function () {
    var searchInput = document.getElementById("searchInput");
    var searchClear = document.getElementById("searchClear");
    var searchStatus = document.getElementById("searchStatus");
    var searchStatusText = document.getElementById("searchStatusText");
    var searchEmpty = document.getElementById("searchEmpty");
    var searchReset = document.getElementById("searchReset");
    var categoryNav = document.getElementById("categoryNav");
    var categoryCountEl = document.getElementById("ppoCategoryCount");
    var itemCountEl = document.getElementById("ppoItemCount");
    var categoryLabelEl = document.getElementById("ppoCategoryLabel");
    var itemLabelEl = document.getElementById("ppoItemLabel");
    var scrollTopBtn = document.getElementById("scrollTop");
    var toast = document.getElementById("ppoToast");
    var header = document.querySelector(".site-header");
    var root = document.getElementById("tab1") || document.body;

    var COLOR_MAP = {
      red: "var(--danger)",
      yellow: "var(--warning)",
      green: "var(--success)",
      orange: "var(--orange)",
    };

    function plural(n, one, few, many) {
      var abs = Math.abs(n) % 100;
      var last = abs % 10;
      if (abs > 10 && abs < 20) return many;
      if (last > 1 && last < 5) return few;
      if (last === 1) return one;
      return many;
    }

    function formatNumber(n) {
      try {
        return Number(n).toLocaleString("ru-RU");
      } catch (e) {
        return String(n);
      }
    }

    function ownTitle(block) {
      return block.querySelector(":scope > .title");
    }

    function ownContent(block) {
      return block.querySelector(":scope > .content");
    }

    function ownDataContent(block) {
      return block.querySelector(":scope > .content > .wrapper > .data__content");
    }

    function ownItems(block) {
      var dc = ownDataContent(block);
      if (!dc) return [];
      return Array.prototype.slice.call(dc.children).filter(function (el) {
        return el.classList && el.classList.contains("data__item");
      });
    }

    function itemText(item) {
      var el = item.querySelector(".data__item-text") || item.querySelector(".data__item-text1");
      return el ? el.textContent.trim() : "";
    }

    function isPlaceholder(text) {
      return !text || text === "Загрузка…" || text === "Загрузка...";
    }

    function isHiddenBlock(block) {
      return !!(block && block.closest(".ppo-hidden"));
    }

    function isNested(block) {
      var parent = block.parentElement;
      return !!(parent && parent.closest(".data"));
    }

    function allBlocks() {
      return Array.prototype.slice.call(root.querySelectorAll(".data"));
    }

    function ownCount(block) {
      var count = 0;
      ownItems(block).forEach(function (item) {
        if (item.classList.contains("data__item--spacer")) return;
        if (isPlaceholder(itemText(item))) return;
        count += 1;
      });
      return count;
    }

    function subtreeCount(block) {
      var count = ownCount(block);
      block.querySelectorAll(".data").forEach(function (child) {
        if (isHiddenBlock(child)) return;
        count += ownCount(child);
      });
      return count;
    }

    /* ---------- Счётчики и статистика ---------- */

    function renderCounts() {
      allBlocks().forEach(function (block) {
        if (isHiddenBlock(block)) return;
        var titleWrap = block.querySelector(":scope > .title > .title__wrapper");
        if (!titleWrap) return;
        var badge = titleWrap.querySelector(":scope > .title-count");
        var count = subtreeCount(block);
        if (!badge) {
          badge = document.createElement("span");
          badge.className = "title-count";
          titleWrap.appendChild(badge);
        }
        badge.textContent = formatNumber(count);
        badge.hidden = count === 0;
        badge.title = count + " " + plural(count, "объявление", "объявления", "объявлений");
      });
    }

    function renderStats() {
      var visibleCats = 0;
      var totalItems = 0;
      allBlocks().forEach(function (block) {
        if (isHiddenBlock(block)) return;
        visibleCats += 1;
        totalItems += ownCount(block);
      });
      if (categoryCountEl) categoryCountEl.textContent = formatNumber(visibleCats);
      if (itemCountEl) itemCountEl.textContent = formatNumber(totalItems);
      if (categoryLabelEl) {
        categoryLabelEl.textContent = plural(visibleCats, "категория", "категории", "категорий");
      }
      if (itemLabelEl) {
        itemLabelEl.textContent = plural(totalItems, "объявление", "объявления", "объявлений");
      }
    }

    /* ---------- Быстрый переход по категориям ---------- */

    function renderCategoryNav() {
      if (!categoryNav) return;
      categoryNav.innerHTML = "";
      var topBlocks = allBlocks().filter(function (block) {
        return !isNested(block) && !isHiddenBlock(block);
      });
      if (!topBlocks.length) {
        categoryNav.hidden = true;
        return;
      }
      categoryNav.hidden = false;

      topBlocks.forEach(function (block) {
        var title = ownTitle(block);
        var titleText = title ? title.querySelector(".title-text") : null;
        var colorKey = "accent";
        if (title) {
          if (title.classList.contains("title--red")) colorKey = "red";
          else if (title.classList.contains("title--yellow")) colorKey = "yellow";
          else if (title.classList.contains("title--green")) colorKey = "green";
          else if (title.classList.contains("title--orange")) colorKey = "orange";
        }

        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "category-nav__item";
        btn.setAttribute("data-target", block.id);

        var dot = document.createElement("span");
        dot.className = "category-nav__dot";
        if (COLOR_MAP[colorKey]) {
          dot.style.background = COLOR_MAP[colorKey];
          dot.style.boxShadow = "0 0 0 3px color-mix(in srgb, " + COLOR_MAP[colorKey] + " 18%, transparent)";
        }

        var label = document.createElement("span");
        label.textContent = titleText ? titleText.textContent.trim() : block.id;

        btn.appendChild(dot);
        btn.appendChild(label);
        btn.addEventListener("click", function () {
          var target = document.getElementById(block.id);
          if (!target) return;
          var t = ownTitle(target);
          var c = ownContent(target);
          if (t && c && !c.classList.contains("content--active")) {
            c.classList.add("content--active");
            t.classList.add("title--active");
          }
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        });

        categoryNav.appendChild(btn);
      });
    }

    /* ---------- Поиск: статус, пустое состояние, раскрытие ---------- */

    var searchWasActive = false;
    var collapsedBeforeSearch = {};
    var expandedForSearch = {};

    function collectCollapsed() {
      var map = {};
      allBlocks().forEach(function (block) {
        if (isHiddenBlock(block)) return;
        var title = ownTitle(block);
        var content = ownContent(block);
        if (title && content && !content.classList.contains("content--active")) {
          map[block.id] = true;
        }
      });
      return map;
    }

    function expandForSearch() {
      allBlocks().forEach(function (block) {
        if (isHiddenBlock(block)) return;
        if (block.style.display === "none") return;
        var title = ownTitle(block);
        var content = ownContent(block);
        if (!title || !content) return;
        if (!content.classList.contains("content--active")) {
          content.classList.add("content--active");
          title.classList.add("title--active");
          expandedForSearch[block.id] = true;
        }
      });
    }

    function restoreCollapsed() {
      Object.keys(expandedForSearch).forEach(function (id) {
        if (!collapsedBeforeSearch[id]) return;
        var block = document.getElementById(id);
        if (!block) return;
        var title = ownTitle(block);
        var content = ownContent(block);
        if (title && content) {
          content.classList.remove("content--active");
          title.classList.remove("title--active");
        }
      });
      expandedForSearch = {};
      collapsedBeforeSearch = {};
    }

    function countSearchResults() {
      var cats = 0;
      var items = 0;
      allBlocks().forEach(function (block) {
        if (isHiddenBlock(block)) return;
        if (block.style.display === "none") return;
        var ownVisible = 0;
        ownItems(block).forEach(function (item) {
          if (item.style.display === "none") return;
          if (item.classList.contains("data__item--spacer")) return;
          if (isPlaceholder(itemText(item))) return;
          ownVisible += 1;
        });
        if (ownVisible > 0) {
          cats += 1;
          items += ownVisible;
        }
      });
      return { cats: cats, items: items };
    }

    function updateSearchUi() {
      if (!searchInput) return;
      var rawValue = searchInput.value;
      var query = rawValue.trim();
      if (searchClear) searchClear.hidden = rawValue.length === 0;

      if (!query) {
        if (searchWasActive) restoreCollapsed();
        searchWasActive = false;
        if (searchStatus) searchStatus.hidden = true;
        if (searchEmpty) searchEmpty.hidden = true;
        return;
      }

      if (!searchWasActive) {
        collapsedBeforeSearch = collectCollapsed();
        expandedForSearch = {};
        searchWasActive = true;
      }
      expandForSearch();

      var res = countSearchResults();
      if (res.items > 0) {
        if (searchEmpty) searchEmpty.hidden = true;
        if (searchStatus) {
          searchStatus.hidden = false;
          if (searchStatusText) {
            var catsWord = res.cats % 10 === 1 && res.cats % 100 !== 11 ? "категории" : "категориях";
            searchStatusText.textContent =
              "Найдено " +
              formatNumber(res.items) +
              " " +
              plural(res.items, "объявление", "объявления", "объявлений") +
              " в " +
              formatNumber(res.cats) +
              " " +
              catsWord;
          }
        }
      } else {
        if (searchStatus) searchStatus.hidden = true;
        if (searchEmpty) searchEmpty.hidden = false;
      }
    }

    function clearSearch() {
      if (!searchInput) return;
      searchInput.value = "";
      searchInput.dispatchEvent(new Event("input", { bubbles: true }));
      searchInput.focus();
    }

    if (searchClear) searchClear.addEventListener("click", clearSearch);
    if (searchReset) searchReset.addEventListener("click", clearSearch);

    if (searchInput) {
      // Важно: этот обработчик добавляется ПОСЛЕ обработчика из scripts/script.js,
      // поэтому сначала отрабатывает штатная фильтрация, а затем обновляется UI.
      searchInput.addEventListener("input", updateSearchUi);
      searchInput.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && searchInput.value) {
          e.preventDefault();
          e.stopPropagation();
          clearSearch();
        }
      });
    }

    // Если пользователь сам свернул/раскрыл категорию во время поиска,
    // не трогаем её состояние после очистки поиска.
    root.addEventListener("click", function (e) {
      if (!searchWasActive) return;
      var title = e.target.closest ? e.target.closest(".title") : null;
      if (!title) return;
      var block = title.closest(".data");
      if (!block) return;
      delete expandedForSearch[block.id];
      delete collapsedBeforeSearch[block.id];
    });

    /* ---------- Тост копирования ---------- */

    var toastTimer = null;
    function showToast(text) {
      if (!toast) return;
      toast.textContent = text;
      toast.classList.add("show");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        toast.classList.remove("show");
      }, 2200);
    }

    function fallbackCopy(text) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (e) {
        ok = false;
      }
      document.body.removeChild(ta);
      return ok;
    }

    function copyText(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).then(
          function () { return true; },
          function () { return fallbackCopy(text); }
        );
      }
      return Promise.resolve(fallbackCopy(text));
    }

    document.addEventListener("click", function (e) {
      var item = e.target.closest ? e.target.closest(".data__item") : null;
      if (!item) return;
      if (item.classList.contains("data__item--spacer")) return;
      if (item.closest(".ppo-hidden")) return;
      var text = itemText(item);
      if (isPlaceholder(text)) return;
      copyText(text).then(function (ok) {
        var snippet = text.length > 70 ? text.slice(0, 67).trimEnd() + "…" : text;
        showToast(ok ? "✓ Скопировано: " + snippet : "Не удалось скопировать");
      });
    });

    /* ---------- Кнопка «наверх» и тень шапки ---------- */

    function onScroll() {
      var y = window.scrollY || document.documentElement.scrollTop || 0;
      if (scrollTopBtn) scrollTopBtn.classList.toggle("show", y > 480);
      if (header) header.classList.toggle("is-scrolled", y > 8);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    if (scrollTopBtn) {
      scrollTopBtn.addEventListener("click", function () {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    /* ---------- Обновление после синхронизации данных ---------- */

    function refresh() {
      renderCounts();
      renderStats();
      renderCategoryNav();
      if (searchInput && searchInput.value.trim() !== "") {
        // Данные перестроились — прогоняем штатный поиск заново.
        searchInput.dispatchEvent(new Event("input", { bubbles: true }));
      } else {
        updateSearchUi();
      }
    }

    document.addEventListener("ppo:synced", refresh);
    if (window.__ppoSynced) {
      refresh();
    } else {
      refresh();
    }

    window.PPOUi = { refresh: refresh };
  });
})();
