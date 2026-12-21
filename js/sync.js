/*
 * PPO Sync — подключается к оригинальной вёрстке сайта и подставляет в неё
 * актуальные данные из репозитория (data/manifest.json + data/categories/*.json).
 * Визуально ничего не перестраивает: у каждого блока категории уже есть
 * id="data-block-<slug>", здесь только обновляется список .data__item внутри
 * его собственного .data__content — включая пустые "прокладки" между
 * группами карточек, они специально сохраняются, чтобы сетка не съезжала.
 *
 * Этот скрипт подключён и выполняется ДО scripts/script.js, поэтому поиск,
 * копирование и раскрытие категорий из оригинального скрипта продолжают
 * работать как раньше — они просто видят уже готовые данные.
 */
(function () {
  "use strict";

  function ownDataContent(block) {
    var content = block.querySelector(":scope > div.content");
    if (!content) return null;
    var wrapper = content.querySelector(":scope > div.wrapper");
    if (!wrapper) return null;
    return wrapper.querySelector(":scope > div.data__content");
  }

  function rebuildCategory(slug) {
    var block = document.getElementById("data-block-" + slug);
    if (!block) return;
    var dataContent = ownDataContent(block);
    if (!dataContent) return;

    Array.prototype.slice.call(dataContent.children).forEach(function (child) {
      if (child.matches && child.matches("div.data__item")) {
        dataContent.removeChild(child);
      }
    });

    // ВАЖНО: берём "сырые" данные (с пустыми "прокладками"), не getItems().
    var rawItems = window.PPOStore.getRawItems(slug);
    var frag = document.createDocumentFragment();
    rawItems.forEach(function (text) {
      var div = document.createElement("div");
      div.className = text ? "data__item" : "data__item data__item--spacer";
      var span = document.createElement("span");
      span.className = "data__item-text";
      if (text) span.textContent = text;
      div.appendChild(span);
      frag.appendChild(div);
    });
    dataContent.insertBefore(frag, dataContent.firstChild);
  }

  var ALLOWED_COLOR_CLASSES = ["title--red", "title--yellow", "title--green", "title--orange"];
  var ALLOWED_COLORS = { red: true, yellow: true, green: true, orange: true };
  var HIDDEN_CLASS = "ppo-hidden";

  function ensureHiddenStyle() {
    if (document.getElementById("ppo-hidden-style")) return;
    var style = document.createElement("style");
    style.id = "ppo-hidden-style";
    // Класс с !important, чтобы штатный поиск на сайте (он управляет
    // style.display у .data) не мог случайно показать скрытую категорию.
    style.textContent = "." + HIDDEN_CLASS + "{display:none !important;}";
    document.head.appendChild(style);
  }

  function findTopLevelContainer() {
    var blocks = document.querySelectorAll('[id^="data-block-"]');
    for (var i = 0; i < blocks.length; i++) {
      if (!blocks[i].parentElement.closest('[id^="data-block-"]')) return blocks[i].parentNode;
    }
    return document.getElementById("tab1") || document.body;
  }

  function createCategoryBlock(cat) {
    var block = document.createElement("div");
    block.className = "data collapse";
    block.id = "data-block-" + cat.slug;
    block.setAttribute("data-ppo-dynamic", "1");

    var title = document.createElement("div");
    title.className = "title title--active";
    title.innerHTML = '<div class="wrapper title__wrapper"><span class="title-cross"></span><h2 class="title-text"></h2></div>';
    title.querySelector(".title-text").textContent = cat.title;

    var content = document.createElement("div");
    content.className = "content content--active";
    content.innerHTML = '<div class="wrapper"><div class="data__content"></div></div>';

    block.appendChild(title);
    block.appendChild(content);

    // Оригинальный scripts/script.js вешает обработчик сворачивания только на
    // блоки, существующие в момент DOMContentLoaded. Для новых категорий,
    // созданных из админки, вешаем такой же обработчик сами.
    title.addEventListener("click", function () {
      content.classList.toggle("content--active");
      title.classList.toggle("title--active");
    });
    return block;
  }

  function ensureCategoryBlocks(categories) {
    var bySlug = {};
    categories.forEach(function (c) { bySlug[c.slug] = c; });
    var building = {};
    function ensure(cat) {
      var existing = document.getElementById("data-block-" + cat.slug);
      if (existing) return existing;
      if (building[cat.slug]) return null;
      building[cat.slug] = true;
      var block = createCategoryBlock(cat);
      var placed = false;
      var parentCat = cat.parent ? bySlug[cat.parent] : null;
      if (parentCat) {
        var parentBlock = ensure(parentCat);
        if (parentBlock) {
          var wrapper = parentBlock.querySelector(":scope > div.content > div.wrapper");
          if (wrapper) {
            wrapper.appendChild(block);
            placed = true;
          }
        }
      }
      if (!placed) findTopLevelContainer().appendChild(block);
      return block;
    }
    categories.forEach(function (c) { ensure(c); });
  }

  function applyCategoryMeta(cat, hidden) {
    var block = document.getElementById("data-block-" + cat.slug);
    if (!block) return;
    var title = block.querySelector(":scope > div.title");
    if (title) {
      var titleText = title.querySelector(".title-text");
      if (titleText) titleText.textContent = cat.title;
      ALLOWED_COLOR_CLASSES.forEach(function (cls) { title.classList.remove(cls); });
      if (cat.color && ALLOWED_COLORS[cat.color]) title.classList.add("title--" + cat.color);
    }
    block.classList.toggle(HIDDEN_CLASS, !!hidden);
  }

  function reorderBlocksInSlots(desiredBlocks) {
    var blocks = desiredBlocks.filter(function (b) { return !!b; });
    if (blocks.length < 2) return;
    // На сайте блоки верхнего уровня могут лежать в разных контейнерах
    // (например, из-за лишнего закрывающего тега в исходной вёрстке часть
    // блоков оказывается прямыми детьми .tabs__content, а часть — #tab1).
    // Поэтому слоты для перестановки собираем по всему документу в его
    // текущем порядке — так порядок категорий всё равно применяется целиком.
    var current = Array.prototype.slice.call(document.querySelectorAll('[id^="data-block-"]'))
      .filter(function (el) { return blocks.indexOf(el) !== -1; });
    if (current.length !== blocks.length) return;
    var markers = current.map(function (el) {
      var m = document.createComment("ppo-slot");
      var parent = el.parentNode;
      parent.insertBefore(m, el);
      parent.removeChild(el);
      return { marker: m, parent: parent };
    });
    for (var i = 0; i < blocks.length; i++) {
      var slot = markers[i];
      if (slot && slot.marker.parentNode === slot.parent) {
        slot.parent.insertBefore(blocks[i], slot.marker);
      } else {
        document.body.appendChild(blocks[i]);
      }
    }
    markers.forEach(function (slot) {
      if (slot.marker.parentNode) slot.marker.parentNode.removeChild(slot.marker);
    });
  }

  function applyCategoryOrder(categories) {
    var bySlug = {};
    categories.forEach(function (c) { bySlug[c.slug] = c; });
    var roots = categories.filter(function (c) { return !c.parent || !bySlug[c.parent]; });
    var rootBlocks = roots.map(function (c) { return document.getElementById("data-block-" + c.slug); }).filter(function (b) {
      return b && b.parentElement && !b.parentElement.closest('[id^="data-block-"]');
    });
    if (rootBlocks.length > 1) reorderBlocksInSlots(rootBlocks);

    categories.forEach(function (cat) {
      var children = categories.filter(function (c) { return c.parent === cat.slug && c.slug !== cat.slug; });
      if (!children.length) return;
      var groups = [];
      children.forEach(function (c) {
        var b = document.getElementById("data-block-" + c.slug);
        if (!b || !b.parentNode) return;
        var group = groups.find(function (g) { return g.parent === b.parentNode; });
        if (!group) {
          group = { parent: b.parentNode, blocks: [] };
          groups.push(group);
        }
        group.blocks.push(b);
      });
      groups.forEach(function (g) {
        if (g.blocks.length > 1) reorderBlocksInSlots(g.blocks);
      });
    });
  }

  function applyManifestToSite() {
    ensureHiddenStyle();
    var categories = window.PPOStore.getAllCategoriesIncludingHidden();
    var bySlug = {};
    categories.forEach(function (c) { bySlug[c.slug] = c; });
    function effectiveHidden(cat) {
      var seen = {};
      var cur = cat;
      while (cur && !seen[cur.slug]) {
        seen[cur.slug] = true;
        if (cur.hidden) return true;
        cur = cur.parent ? bySlug[cur.parent] : null;
      }
      return false;
    }
    ensureCategoryBlocks(categories);
    categories.forEach(function (cat) {
      applyCategoryMeta(cat, effectiveHidden(cat));
      rebuildCategory(cat.slug);
    });
    applyCategoryOrder(categories);
  }

  function rebuildAll() {
    applyManifestToSite();
  }

  function updateFooterAuthPill() {
    var label = document.getElementById("ppoAuthPillLabel");
    if (!label || !window.PPOAuth) return;
    var user = window.PPOAuth.currentUser();
    label.textContent = user ? user.username + " · Админка" : "Войти";
  }

  // Оригинальный scripts/script.js навешивает клик-копирование на карточки
  // .data__item ОДИН раз, в момент DOMContentLoaded — по снимку узлов на тот
  // момент. Так как наши данные подгружаются асинхронно (fetch), к моменту,
  // когда они придут, мы заменяем узлы внутри категорий на новые — и старые
  // обработчики клика на них, соответственно, теряются вместе со старыми
  // узлами. Чтобы копирование по клику не переставало работать, вешаем то же
  // самое поведение через делегирование на document — оно само переживает
  // любую последующую перестройку DOM.
  function bindClickToCopyDelegated() {
    document.addEventListener("click", function (e) {
      var item = e.target.closest(".data__item");
      if (!item || item.classList.contains("data__item--spacer")) return;
      var textEl = item.querySelector(".data__item-text") || item.querySelector(".data__item-text1");
      if (!textEl) return;
      navigator.clipboard.writeText(textEl.innerText).catch(function () {});
      document.querySelectorAll(".data__item--active").forEach(function (el) {
        el.classList.remove("data__item--active");
      });
      item.classList.add("data__item--active");
    });
  }

  // Оригинальный scripts/script.js по правому клику / двойному клику на
  // карточку открывает всплывающий редактор фразы (можно дописать текст,
  // добавить "Возможен торг"/"Возможен обмен"/"Писать СМС", для а/м —
  // варианты FT/DT/ET, и скопировать результат). Он тоже навешивается ОДИН
  // раз при загрузке на снимок узлов, поэтому после нашей асинхронной
  // перестройки DOM переставал открываться на новых карточках. Разметка и
  // CSS-классы редактора уже есть в styles/style.css (не трогали), здесь —
  // тот же самый редактор, но навешанный через делегирование, чтобы
  // переживал любую перестройку списка.
  function bindQuickEditorDelegated() {
    let editor = document.getElementById("data-item-editor");
    if (!editor) {
      editor = document.createElement("div");
      editor.id = "data-item-editor";
      editor.className = "data__item-editor";
      document.body.appendChild(editor);
    }
    let overlay = document.getElementById("data-item-editor-overlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "data-item-editor-overlay";
      overlay.className = "data__item-editor-overlay";
      document.body.appendChild(overlay);
    }
    if (!document.getElementById("phrase-row-styles")) {
      const style = document.createElement("style");
      style.id = "phrase-row-styles";
      style.textContent =
        ".data__item-editor-outer-wrapper{display:flex;flex-direction:column;gap:8px;}" +
        ".data__item-editor-phrase-row{display:flex;flex-direction:row;gap:8px;}";
      document.head.appendChild(style);
    }

    let currentEditingItem = null;

    function selectAMVariant(textarea, variant, container) {
      const isActive = container.querySelector(`[data-variant="${variant}"]`)?.classList.contains("active");
      let currentValue = textarea.value;
      const lastQuoteIndex = currentValue.lastIndexOf('"');
      if (lastQuoteIndex !== -1) {
        const afterQuote = currentValue.slice(lastQuoteIndex + 1);
        const cleanedAfterQuote = afterQuote.replace(/^\s*(FT|DT|ET)?\s*/, "");
        currentValue = isActive
          ? currentValue.slice(0, lastQuoteIndex + 1) + cleanedAfterQuote
          : currentValue.slice(0, lastQuoteIndex + 1) + " " + variant + cleanedAfterQuote;
      } else {
        // Строки без названия в кавычках: "Куплю любой а/м. Бюджет: ..." —
        // вставляем метку сразу после слова а/м / мотоцикл / лодка / вертолет
        const m = /(а\/м|мотоцикл[а-яё]*|лодк[а-яё]*|вертолет[а-яё]*)/i.exec(currentValue);
        if (m) {
          const end = m.index + m[0].length;
          const rest = currentValue.slice(end).replace(/^\s*(FT|DT|ET)(?![A-Za-z])/, "");
          currentValue = currentValue.slice(0, end) + (isActive ? "" : " " + variant) + rest;
        }
      }
      textarea.value = currentValue;
      container.querySelectorAll(".data__item-editor-btn--am").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.variant === variant && !isActive);
      });
      textarea.focus();
    }

    function togglePhrase(textarea, phrase, btn) {
      let text = textarea.value;
      if (btn.classList.contains("active")) {
        text = text.replace(new RegExp("\\s*" + phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), "").trimEnd();
        btn.classList.remove("active");
      } else {
        text = text.trimEnd();
        text = text.length > 0 ? text + " " + phrase : phrase;
        btn.classList.add("active");
      }
      textarea.value = text;
      textarea.focus();
    }

    function closeEditor() {
      editor.classList.remove("show");
      overlay.classList.remove("show");
      if (currentEditingItem) currentEditingItem.classList.remove("data__item--editing");
      currentEditingItem = null;
    }

    function copyEditorText(textarea, btn) {
      const text = textarea.value.trim();
      if (!text) return;
      const done = () => {
        const original = btn.textContent;
        btn.textContent = "Скопировано!";
        btn.classList.add("copied");
        setTimeout(() => { btn.textContent = original; btn.classList.remove("copied"); }, 2000);
      };
      navigator.clipboard.writeText(text).then(done).catch(() => {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        done();
      });
    }

    function openEditor(item) {
      const textSpan = item.querySelector(".data__item-text") || item.querySelector(".data__item-text1");
      if (!textSpan) return;
      const originalText = textSpan.textContent;
      currentEditingItem = item;
      editor.innerHTML = "";

      const outer = document.createElement("div");
      outer.className = "data__item-editor-outer-wrapper";
      const contentWrapper = document.createElement("div");
      contentWrapper.className = "data__item-editor-content-wrapper";
      const leftSide = document.createElement("div");
      leftSide.className = "data__item-editor-left-side";

      const textarea = document.createElement("textarea");
      textarea.value = originalText;
      textarea.spellcheck = false;

      const buttonContainer = document.createElement("div");
      buttonContainer.className = "data__item-editor-buttons";
      const copyBtn = document.createElement("button");
      copyBtn.className = "data__item-editor-btn data__item-editor-btn--copy";
      copyBtn.textContent = "Скопировать в буфер обмена";
      copyBtn.onclick = (e) => { e.stopPropagation(); copyEditorText(textarea, copyBtn); };
      const cancelBtn = document.createElement("button");
      cancelBtn.className = "data__item-editor-btn data__item-editor-btn--cancel";
      cancelBtn.textContent = "Закрыть";
      cancelBtn.onclick = (e) => { e.stopPropagation(); closeEditor(); };
      buttonContainer.appendChild(copyBtn);
      buttonContainer.appendChild(cancelBtn);

      leftSide.appendChild(textarea);
      leftSide.appendChild(buttonContainer);

      const phraseRow = document.createElement("div");
      phraseRow.className = "data__item-editor-phrase-row";
      [
        { label: "Возможен торг", text: "Возможен торг." },
        { label: "Возможен обмен", text: "Возможен обмен." },
        { label: "Писать СМС", text: "Писать СМС." },
      ].forEach(({ label, text }) => {
        const btn = document.createElement("button");
        btn.className = "data__item-editor-btn data__item-editor-btn--am";
        btn.textContent = label;
        btn.dataset.phrase = text;
        if (textarea.value.includes(text)) btn.classList.add("active");
        btn.onclick = (e) => { e.stopPropagation(); togglePhrase(textarea, text, btn); };
        phraseRow.appendChild(btn);
      });

      outer.appendChild(phraseRow);
      contentWrapper.appendChild(leftSide);

      const hasAM = originalText.toLowerCase().includes("а/м");
      const hasMoto = originalText.toLowerCase().includes("мотоцикл");
      const hasBoat = originalText.toLowerCase().includes("лодк");
      const hasHelicopter = originalText.toLowerCase().includes("вертолет");
      if (hasAM || hasMoto || hasBoat || hasHelicopter) {
        const amContainer = document.createElement("div");
        amContainer.className = "data__item-editor-am-buttons-side";
        ["FT", "DT", "ET"].forEach((variant) => {
          const btn = document.createElement("button");
          btn.className = "data__item-editor-btn data__item-editor-btn--am";
          btn.textContent = variant;
          btn.dataset.variant = variant;
          btn.onclick = (e) => { e.stopPropagation(); selectAMVariant(textarea, variant, amContainer); };
          amContainer.appendChild(btn);
        });
        contentWrapper.appendChild(amContainer);
      }

      outer.appendChild(contentWrapper);
      editor.appendChild(outer);
      editor.classList.add("show");
      overlay.classList.add("show");
      setTimeout(() => textarea.focus(), 50);
      item.classList.add("data__item--editing");
    }

    document.addEventListener("contextmenu", (e) => {
      const item = e.target.closest(".data__item");
      if (!item || item.classList.contains("data__item--spacer")) return;
      e.preventDefault();
      openEditor(item);
    });
    document.addEventListener("dblclick", (e) => {
      const item = e.target.closest(".data__item");
      if (!item || item.classList.contains("data__item--spacer")) return;
      openEditor(item);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && currentEditingItem) closeEditor();
    });
    overlay.addEventListener("click", closeEditor);
  }

  document.addEventListener("DOMContentLoaded", function () {
    bindClickToCopyDelegated();
    bindQuickEditorDelegated();
    Promise.all([window.PPOStore.init(), window.PPOAuth.init()])
      .then(function () {
        rebuildAll();
        updateFooterAuthPill();
        window.__ppoSynced = true;
        document.dispatchEvent(new CustomEvent("ppo:synced"));
      })
      .catch(function (e) {
        console.error("PPO: не удалось загрузить данные из репозитория:", e);
      });
  });
})();
