(function () {
  "use strict";

  const el = {
    loadingScreen: document.getElementById("loadingScreen"),
    loginScreen: document.getElementById("loginScreen"),
    adminShell: document.getElementById("adminShell"),
    loginForm: document.getElementById("loginForm"),
    loginError: document.getElementById("loginError"),
    loginUsername: document.getElementById("loginUsername"),
    loginPassword: document.getElementById("loginPassword"),
    nav: document.getElementById("adminNav"),
    main: document.getElementById("adminMain"),
    whoami: document.getElementById("whoami"),
    logoutBtn: document.getElementById("logoutBtn"),
    githubStatus: document.getElementById("githubStatus"),
    draftsBtn: document.getElementById("draftsBtn"),
    modalRoot: document.getElementById("modalRoot"),
    toastStack: document.getElementById("toastStack"),
  };

  const CATEGORY_COLORS = [
    { value: "", label: "Без цвета" },
    { value: "red", label: "Красный" },
    { value: "yellow", label: "Жёлтый" },
    { value: "green", label: "Зелёный" },
    { value: "orange", label: "Оранжевый" },
  ];

  let currentView = { type: "welcome" };
  let searchTerms = {};
  let advancedOpen = {};
  let navFilterTerm = "";
  let modalCloseHandler = null;
  let modalKeyHandler = null;
  let catHandlePressed = false;

  document.addEventListener("mouseup", () => { catHandlePressed = false; });

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  function toast(message, kind) {
    const t = document.createElement("div");
    t.className = "toast" + (kind ? " " + kind : "");
    t.textContent = message;
    el.toastStack.appendChild(t);
    setTimeout(() => t.remove(), 3600);
  }

  function closeModal() {
    if (modalKeyHandler) {
      document.removeEventListener("keydown", modalKeyHandler);
      modalKeyHandler = null;
    }
    const cb = modalCloseHandler;
    modalCloseHandler = null;
    el.modalRoot.innerHTML = "";
    if (cb) cb();
  }

  function openModal(html, opts) {
    opts = opts || {};
    if (el.modalRoot.innerHTML) closeModal();
    modalCloseHandler = opts.onClose || null;
    el.modalRoot.innerHTML = `<div class="modal-overlay" id="modalOverlay"><div class="modal" role="dialog" aria-modal="true"><button type="button" class="modal__close" id="modalCloseBtn" aria-label="Закрыть окно">×</button>${html}</div></div>`;
    const overlay = document.getElementById("modalOverlay");
    overlay.addEventListener("mousedown", (e) => {
      if (e.target === overlay) closeModal();
    });
    document.getElementById("modalCloseBtn").addEventListener("click", closeModal);
    modalKeyHandler = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeModal();
      }
    };
    document.addEventListener("keydown", modalKeyHandler);
    const focusEl = opts.focus
      ? document.querySelector(opts.focus)
      : el.modalRoot.querySelector(".modal input:not([type=checkbox]):not([type=radio]), .modal select, .modal textarea, .modal button.primary");
    if (focusEl) {
      setTimeout(() => {
        try { focusEl.focus(); } catch (_) {}
      }, 30);
    }
  }

  function confirmDialog(opts) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (value) => {
        if (done) return;
        done = true;
        resolve(value);
      };
      openModal(`
        <h3>${escapeHtml(opts.title || "Подтвердите действие")}</h3>
        <p class="sub">${escapeHtml(opts.message || "")}</p>
        <div class="modal__footer">
          <button type="button" id="confirmCancel">${escapeHtml(opts.cancelText || "Отмена")}</button>
          <button type="button" id="confirmOk" class="${opts.danger ? "danger" : "primary"}">${escapeHtml(opts.confirmText || "Подтвердить")}</button>
        </div>
      `, {
        onClose: () => finish(false),
        focus: opts.danger ? "#confirmCancel" : "#confirmOk",
      });
      document.getElementById("confirmCancel").addEventListener("click", () => {
        finish(false);
        closeModal();
      });
      document.getElementById("confirmOk").addEventListener("click", () => {
        finish(true);
        closeModal();
      });
    });
  }

  function user() { return PPOAuth.currentUser(); }

  async function withBusyButton(btn, fn, busyText) {
    const original = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = busyText || "Сохраняю…";
    }
    try {
      return await fn();
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = original;
      }
    }
  }

  function renderGithubStatus() {
    const cfg = PPOGithub.getConfig();
    if (cfg && cfg.owner && cfg.repo) {
      el.githubStatus.innerHTML = `<span class="pill good">GitHub: ${escapeHtml(cfg.owner)}/${escapeHtml(cfg.repo)}</span>`;
    } else {
      el.githubStatus.innerHTML = `<span class="pill">GitHub не подключён</span>`;
    }
    el.githubStatus.style.cursor = "pointer";
  }
  el.githubStatus.addEventListener("click", openGithubSettingsModal);

  function openGithubSettingsModal() {
    const cfg = PPOGithub.getConfig() || { owner: "", repo: "", branch: "", token: "" };
    openModal(`
      <h3>Подключение к GitHub</h3>
      <p class="sub">Чтобы изменения из админки реально сохранялись в репозиторий (и были видны всем на GitHub
        Pages), нужен персональный токен доступа с правом записи в этот репозиторий.
        Токен хранится только в этом браузере и никуда, кроме api.github.com, не отправляется.</p>
      <div class="field"><label>Владелец (пользователь/организация)</label><input type="text" id="ghOwner" value="${escapeHtml(cfg.owner || "")}" placeholder="PolkaX"></div>
      <div class="field"><label>Репозиторий</label><input type="text" id="ghRepo" value="${escapeHtml(cfg.repo || "")}" placeholder="TABLE-PPO"></div>
      <div class="field"><label>Ветка (необязательно, по умолчанию — основная)</label><input type="text" id="ghBranch" value="${escapeHtml(cfg.branch || "")}" placeholder="main"></div>
      <div class="field"><label>Токен доступа (Personal Access Token)</label><input type="password" id="ghToken" value="${escapeHtml(cfg.token || "")}" placeholder="github_pat_…"></div>
      <div id="ghTestResult"></div>
      <p class="login-note">Создайте токен в GitHub → Settings → Developer settings → Fine-grained tokens,
        ограничив его ТОЛЬКО этим репозиторием и правом «Contents: Read and write». Не используйте токен с
        доступом ко всем репозиториям — это как выдать ключ от всего аккаунта.</p>
      <div class="modal__footer">
        <button type="button" id="ghDisconnect" class="danger">Отключить</button>
        <button type="button" id="ghTest">Проверить</button>
        <button type="button" class="primary" id="ghSave">Сохранить</button>
      </div>
    `);
    document.getElementById("ghDisconnect").addEventListener("click", () => {
      PPOGithub.clearConfig();
      closeModal();
      renderGithubStatus();
      toast("Отключено от GitHub", "success");
    });
    document.getElementById("ghTest").addEventListener("click", async (e) => {
      const btn = e.target;
      const testCfg = readGithubForm();
      const resultEl = document.getElementById("ghTestResult");
      await withBusyButton(btn, async () => {
        const res = await PPOGithub.testConnection(testCfg);
        resultEl.innerHTML = res.ok
          ? `<div class="confirm-bar" style="background:#132a1e;border-color:#245c39;color:#bdf5d0;">Подключение работает (ветка по умолчанию: ${escapeHtml(res.defaultBranch)})</div>`
          : `<div class="confirm-bar">${escapeHtml(res.error)}</div>`;
      }, "Проверяю…");
    });
    document.getElementById("ghSave").addEventListener("click", () => {
      PPOGithub.saveConfig(readGithubForm());
      closeModal();
      renderGithubStatus();
      toast("Настройки GitHub сохранены", "success");
    });
  }

  function readGithubForm() {
    return {
      owner: document.getElementById("ghOwner").value.trim(),
      repo: document.getElementById("ghRepo").value.trim(),
      branch: document.getElementById("ghBranch").value.trim(),
      token: document.getElementById("ghToken").value.trim(),
    };
  }

  function requireGithub() {
    if (PPOGithub.isConfigured()) return true;
    toast("Сначала подключите GitHub (кнопка в верхней панели) — без этого сохранить изменения нельзя.", "error");
    openGithubSettingsModal();
    return false;
  }

  function renderDraftsBadge() {
    if (!el.draftsBtn) return;
    const u = user();
    const slugs = PPOStore.listDraftSlugs();
    if (!u || !slugs.length) {
      el.draftsBtn.style.display = "none";
      el.draftsBtn.textContent = "";
      return;
    }
    el.draftsBtn.style.display = "inline-flex";
    el.draftsBtn.textContent = `Черновики: ${slugs.length}`;
  }

  el.draftsBtn.addEventListener("click", openDraftsModal);

  // ---------- boot ----------
  async function boot() {
    el.loadingScreen.style.display = "flex";
    el.loginScreen.style.display = "none";
    el.adminShell.style.display = "none";
    try {
      await Promise.all([PPOStore.init(), PPOAuth.init()]);
    } catch (e) {
      el.loadingScreen.innerHTML = `<div class="card" style="max-width:420px;">
        <h3>Не удалось загрузить данные</h3>
        <p class="sub">${escapeHtml(e.message)}</p>
        <p class="sub">Если вы открыли файл напрямую (file://) — данные не загрузятся из-за ограничений
          браузера. Запустите локальный сервер (например, <code>python3 -m http.server</code>) или откройте
          сайт через GitHub Pages.</p>
      </div>`;
      return;
    }
    el.loadingScreen.style.display = "none";
    renderGithubStatus();
    render();
  }

  function render() {
    const u = user();
    renderDraftsBadge();
    if (!u) {
      el.loginScreen.style.display = "flex";
      el.adminShell.style.display = "none";
      el.whoami.style.display = "none";
      el.logoutBtn.style.display = "none";
      el.draftsBtn.style.display = "none";
      return;
    }
    el.loginScreen.style.display = "none";
    el.adminShell.style.display = "flex";
    el.whoami.style.display = "inline-flex";
    el.logoutBtn.style.display = "inline-block";
    el.whoami.textContent = u.username + (u.isMaster ? " · главный администратор" : u.permissions.isSuper ? " · супер-админ" : "");
    if (!currentView.slugPicked) pickDefaultView(u);
    renderNav(u);
    renderMain(u);
  }

  function pickDefaultView(u) {
    const cats = PPOStore.getAllCategories();
    const accessible = cats.find((c) => u.permissions.isSuper || PPOAuth.canAny(u, c.slug));
    if (accessible) currentView = { type: "category", slug: accessible.slug };
    else if (PPOAuth.can(u, "manageUsers")) currentView = { type: "users" };
    else currentView = { type: "welcome" };
    currentView.slugPicked = true;
  }

  // ---------- nav ----------
  function entryCount(slug) {
    return PPOStore.getEntries(slug).filter((it) => it.kind !== "blank").length;
  }

  function navItem(cat, count, active, depth) {
    const dot = PPOStore.hasDraft(cat.slug) ? '<span class="admin-nav__dot" title="Есть несохранённые изменения"></span>' : "";
    const pad = 10 + depth * 16;
    return `<button type="button" class="admin-nav__item ${depth > 0 ? "child" : ""} ${active ? "is-active" : ""}" data-view="category" data-slug="${escapeHtml(cat.slug)}" style="padding-left:${pad}px">` +
      `<span>${dot}${escapeHtml(cat.title)}</span><span class="admin-nav__badge">${count}</span></button>`;
  }

  function buildNavListHtml(u) {
    const all = PPOStore.getAllCategories();
    const bySlug = new Map(all.map((c) => [c.slug, c]));
    const childrenOf = new Map();
    all.forEach((c) => {
      if (c.parent && bySlug.has(c.parent)) {
        if (!childrenOf.has(c.parent)) childrenOf.set(c.parent, []);
        childrenOf.get(c.parent).push(c);
      }
    });
    const roots = all.filter((c) => !c.parent || !bySlug.has(c.parent));
    const term = navFilterTerm.trim().toLowerCase();
    function visible(cat) { return u.permissions.isSuper || PPOAuth.canAny(u, cat.slug); }
    function matches(cat) {
      if (!term) return true;
      return (cat.title || "").toLowerCase().includes(term) || (cat.slug || "").toLowerCase().includes(term);
    }
    function branch(cat, depth, force) {
      const children = (childrenOf.get(cat.slug) || []).filter(visible);
      const catVisible = visible(cat);
      if (!catVisible && children.length === 0) return "";
      const selfMatch = force || matches(cat);
      const childForce = force || (!!term && selfMatch);
      const childHtml = children.map((ch) => branch(ch, depth + 1, childForce)).join("");
      if (term && !selfMatch && !childHtml) return "";
      let out = navItem(cat, entryCount(cat.slug), currentView.type === "category" && currentView.slug === cat.slug, depth);
      out += childHtml;
      return out;
    }
    return roots.map((r) => branch(r, 0, false)).join("");
  }

  function renderNav(u) {
    renderDraftsBadge();
    const canManageCats = u.permissions.isSuper || u.permissions.canManageCategories;
    const canManageUsers = u.permissions.isSuper || u.permissions.canManageUsers;
    let manageHtml = "";
    if (canManageCats) {
      manageHtml += '<div class="admin-nav__section-title">Управление</div>';
      manageHtml += `<button type="button" class="admin-nav__item ${currentView.type === "categories-manage" ? "is-active" : ""}" data-view="categories-manage">Категории и порядок</button>`;
    }
    if (canManageUsers) {
      if (!canManageCats) manageHtml += '<div class="admin-nav__section-title">Управление</div>';
      manageHtml += `<button type="button" class="admin-nav__item ${currentView.type === "users" ? "is-active" : ""}" data-view="users">Пользователи и права</button>`;
    }
    el.nav.innerHTML = `
      <div class="admin-nav__search">
        <input type="search" id="navFilter" placeholder="Поиск категории…" value="${escapeHtml(navFilterTerm)}" aria-label="Поиск категории">
      </div>
      <div id="navList">${buildNavListHtml(u)}</div>
      ${manageHtml}
    `;
    const filterInput = document.getElementById("navFilter");
    filterInput.addEventListener("input", () => {
      navFilterTerm = filterInput.value;
      const listEl = document.getElementById("navList");
      if (listEl) listEl.innerHTML = buildNavListHtml(user() || u);
    });
  }

  el.nav.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-view]");
    if (!btn) return;
    const view = btn.getAttribute("data-view");
    currentView = view === "category"
      ? { type: "category", slug: btn.getAttribute("data-slug"), slugPicked: true }
      : { type: view, slugPicked: true };
    render();
  });

  // ---------- main views ----------
  function renderMain(u) {
    if (currentView.type === "category") return renderCategoryView(u, currentView.slug);
    if (currentView.type === "users") return renderUsersView(u);
    if (currentView.type === "categories-manage") return renderCategoriesManageView(u);
    el.main.innerHTML = `<div class="no-permission">Выберите раздел слева, чтобы начать.</div>`;
  }

  function renderCategoryView(u, slug, focusField) {
    const cat = PPOStore.getCategory(slug);
    if (!cat) { el.main.innerHTML = `<div class="no-permission">Категория не найдена.</div>`; return; }
    if (!u.permissions.isSuper && !PPOAuth.canAny(u, slug)) {
      el.main.innerHTML = `<div class="no-permission">У вас нет прав на эту категорию.</div>`;
      return;
    }
    const canAdd = PPOAuth.can(u, "add", slug);
    const canEdit = PPOAuth.can(u, "edit", slug);
    const canDelete = PPOAuth.can(u, "delete", slug);
    const templated = PPOStore.hasTemplate(slug);
    const query = (searchTerms[slug] || "").toLowerCase();
    const allEntries = PPOStore.getEntries(slug);
    const entries = allEntries.filter((it) => {
      if (it.kind === "blank") return !query;
      const text = it.kind === "entry" ? it.name : it.text;
      return !query || text.toLowerCase().includes(query);
    });
    const shownCount = allEntries.filter((it) => it.kind !== "blank").length;
    const draftPending = PPOStore.hasDraft(slug);
    const parentCat = cat.parent ? PPOStore.getCategory(cat.parent) : null;
    const subParts = [`${shownCount} запис${shownCount === 1 ? "ь" : "ей"}`];
    if (parentCat) subParts.push(`в разделе «${parentCat.title}»`);
    else if (cat.parent) subParts.push("подкатегория");
    if (!templated) subParts.push("режим «как есть»");

    el.main.innerHTML =
      `<div class="admin-main__header">
        <div><h2>${escapeHtml(cat.title)}</h2><div class="sub">${escapeHtml(subParts.join(" · "))}</div></div>
        <div class="perm-summary">
          ${canAdd ? '<span class="pill good">можно добавлять</span>' : ""}
          ${canEdit ? '<span class="pill good">можно редактировать</span>' : ""}
          ${canDelete ? '<span class="pill good">можно удалять</span>' : ""}
        </div>
      </div>
      ${draftPending ? `<div class="draft-bar" id="draftBar">
        <span>Есть несохранённые изменения в этой категории.</span>
        <span class="spacer"></span>
        <button type="button" id="discardDraftBtn">Отменить всё</button>
        <button type="button" class="primary" id="saveDraftBtn">Сохранить изменения</button>
      </div>` : ""}
      <div class="toolbar">
        <input type="search" id="catSearch" placeholder="Найти в категории…" value="${escapeHtml(searchTerms[slug] || "")}">
        <span class="toolbar__meta sub" id="searchMeta"></span>
      </div>
      ${canAdd ? renderAddSection(templated, slug) : ""}
      <div class="phrase-list" id="phraseList"></div>`;

    const updateSearchMeta = (count) => {
      const meta = document.getElementById("searchMeta");
      if (!meta) return;
      const q = (searchTerms[slug] || "").trim();
      meta.textContent = q ? `Найдено: ${count} из ${shownCount}` : `${shownCount} запис${shownCount === 1 ? "ь" : "ей"}`;
    };
    updateSearchMeta(entries.filter((it) => it.kind !== "blank").length);

    renderPhraseList(entries, { canEdit, canDelete }, slug, { canReorder: canEdit && !query });

    document.getElementById("catSearch").addEventListener("input", (e) => {
      searchTerms[slug] = e.target.value;
      const q = e.target.value.trim().toLowerCase();
      const filtered = PPOStore.getEntries(slug).filter((it) => {
        if (it.kind === "blank") return !q;
        const text = it.kind === "entry" ? it.name : it.text;
        return !q || text.toLowerCase().includes(q);
      });
      updateSearchMeta(filtered.filter((it) => it.kind !== "blank").length);
      renderPhraseList(filtered, { canEdit, canDelete }, slug, { canReorder: canEdit && !q });
    });

    if (canAdd) wireAddSection(u, slug, templated, focusField);

    if (draftPending) {
      document.getElementById("discardDraftBtn").addEventListener("click", async () => {
        const ok = await confirmDialog({
          title: "Отменить изменения?",
          message: "Все несохранённые изменения в этой категории будут потеряны.",
          confirmText: "Отменить всё",
          cancelText: "Оставить",
          danger: true,
        });
        if (!ok) return;
        PPOStore.discardDraft(slug);
        toast("Изменения отменены", "success");
        renderNav(u);
        renderCategoryView(u, slug);
      });
      document.getElementById("saveDraftBtn").addEventListener("click", async (e) => {
        if (!requireGithub()) return;
        await withBusyButton(e.target, async () => {
          const res = await PPOStore.saveDraft(slug);
          if (!res.ok) return toast(res.error, "error");
          toast("Сохранено в репозиторий одним коммитом", "success");
          renderNav(u);
          renderCategoryView(u, slug);
        }, "Сохраняю…");
      });
    }
  }

  function renderAddSection(templated, slug) {
    const advancedOpenForCurrent = !!advancedOpen[slug];
    const advanced = `
      <button type="button" id="toggleAdvancedAdd" style="margin-top:10px; font-size:12.5px;">+ дополнительные варианты добавления</button>
      <div id="advancedAddPanel" style="display:${advancedOpenForCurrent ? "block" : "none"}; margin-top:12px;">
        <div class="add-row">
          <textarea id="newRawText" placeholder="Свободный текст строки, если она не укладывается в купить/продать" rows="2"></textarea>
          <button type="button" id="addRawBtn">Добавить строку</button>
        </div>
        <button type="button" id="addBlankBtn" style="margin-top:8px;">+ вставить пустую клетку</button>

        <div style="margin-top:18px; padding-top:14px; border-top:1px solid var(--line);">
          <div style="font-size:13px; font-weight:600; margin-bottom:4px;">Добавить пару купить/продать вручную</div>
          <p class="sub" style="margin:0 0 10px;">Соберёт стандартные 4 строки + пустую прокладку, но текст можно
            дополнить чем угодно — например размером склада или количеством гаражных мест.</p>
          <div class="field">
            <label>Текст (подставится после «Куплю» / «Продам»)</label>
            <input type="text" id="pairDesc" placeholder='квартиру в ЖК &quot;Якутия&quot;, Гвардейский р-н. Склад 5х36. 1 г/м.'>
          </div>
          <div class="field">
            <label>Фиксированная сумма (вместо «Свободный» / «Договорная»)</label>
            <input type="text" id="pairAmount" placeholder="1.000.000 рублей">
          </div>
          <div id="pairPreview" class="sub" style="margin:8px 0; white-space:pre-line; font-family:var(--font-mono); font-size:12px;"></div>
          <button type="button" id="addPairBtn">Добавить пару</button>
        </div>
      </div>`;

    if (templated) {
      return `<div class="card" style="margin-bottom:16px;">
        <div style="display:flex; gap:8px; align-items:flex-end; flex-wrap:wrap;">
          <div style="flex:1; min-width:220px;">
            <label style="display:block; font-size:12.5px; color:var(--text-1); margin-bottom:6px;">Название (одно на карточку — остальное соберётся само)</label>
            <input type="text" id="newEntryName" placeholder='Например: РР Фантом'>
          </div>
          <button type="button" class="primary" id="addEntryBtn">Добавить</button>
        </div>
        <div id="entryPreview" class="sub" style="margin-top:10px; white-space:pre-line; font-family:var(--font-mono); font-size:12px;"></div>
        ${advanced}
      </div>`;
    }
    return `<div class="card" style="margin-bottom:16px;">
      <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap; margin-bottom:14px; padding-bottom:14px; border-bottom:1px solid var(--line);">
        <div style="flex:1; min-width:240px; font-size:13px; color:var(--text-1);">В этой категории включён режим «как есть» — каждую строку нужно писать целиком.
          Включите автосборку, и достаточно будет вводить только название.</div>
        <button type="button" class="primary" id="enableTplBtn">Включить автосборку</button>
      </div>
      <div class="add-row">
        <textarea id="newRawText" placeholder="Текст новой строки" rows="2"></textarea>
        <button type="button" class="primary" id="addRawBtn">Добавить</button>
      </div>
      <button type="button" id="addBlankBtn" style="margin-top:8px;">+ вставить пустую клетку</button>
    </div>`;
  }

  function wireAddSection(u, slug, templated, focusField) {
    const rerender = (nextFocus) => {
      renderNav(u);
      renderCategoryView(u, slug, nextFocus);
    };

    const enableTplBtn = document.getElementById("enableTplBtn");
    if (enableTplBtn) {
      enableTplBtn.addEventListener("click", () => {
        PPOStore.stageEnableTemplate(slug);
        toast("Автосборка включена — не забудьте «Сохранить изменения»", "success");
        rerender("name");
      });
    }

    if (templated) {
      const nameInput = document.getElementById("newEntryName");
      if (focusField === "name") nameInput.focus();
      const preview = document.getElementById("entryPreview");
      nameInput.addEventListener("input", () => {
        const name = nameInput.value.trim();
        preview.textContent = name ? PPOStore.previewEntryLines(slug, name).filter((l) => l !== "").join("\n") : "";
      });
      const submitName = () => {
        const res = PPOStore.stageAddEntry(slug, nameInput.value);
        if (!res.ok) return toast(res.error, "error");
        toast("Добавлено в черновик — не забудьте сохранить", "success");
        rerender("name");
      };
      document.getElementById("addEntryBtn").addEventListener("click", submitName);
      nameInput.addEventListener("keydown", (e) => { if (e.key === "Enter") submitName(); });
      document.getElementById("toggleAdvancedAdd").addEventListener("click", () => {
        const panel = document.getElementById("advancedAddPanel");
        const nowOpen = panel.style.display === "none";
        panel.style.display = nowOpen ? "block" : "none";
        advancedOpen[slug] = nowOpen;
      });

      const pairDesc = document.getElementById("pairDesc");
      const pairAmount = document.getElementById("pairAmount");
      const pairPreview = document.getElementById("pairPreview");
      if (focusField === "pairDesc") pairDesc.focus();
      const updatePairPreview = () => {
        const d = pairDesc.value.trim(), a = pairAmount.value.trim();
        if (!d || !a) { pairPreview.textContent = ""; return; }
        pairPreview.textContent = [
          `Куплю ${d}. Бюджет: Свободный.`,
          `Куплю ${d}. Бюджет: ${a}.`,
          `Продам ${d}. Цена: Договорная.`,
          `Продам ${d}. Цена: ${a}.`,
        ].join("\n");
      };
      pairDesc.addEventListener("input", updatePairPreview);
      pairAmount.addEventListener("input", updatePairPreview);
      document.getElementById("addPairBtn").addEventListener("click", () => {
        const res = PPOStore.stageAddPair(slug, pairDesc.value, pairAmount.value);
        if (!res.ok) return toast(res.error, "error");
        toast("Пара добавлена в черновик — не забудьте сохранить", "success");
        rerender("pairDesc");
      });
    }

    document.getElementById("addBlankBtn").addEventListener("click", () => {
      PPOStore.stageAddBlank(slug);
      toast("Пустая клетка добавлена в черновик", "success");
      rerender();
    });

    const rawInput = document.getElementById("newRawText");
    if (focusField === "raw") rawInput.focus();
    const submitRaw = () => {
      const res = PPOStore.stageAddRawLine(slug, rawInput.value);
      if (!res.ok) return toast(res.error, "error");
      toast("Строка добавлена в черновик — не забудьте сохранить", "success");
      rerender("raw");
    };
    document.getElementById("addRawBtn").addEventListener("click", submitRaw);
    rawInput.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        submitRaw();
      }
    });
  }

  function clearPhraseDropMarkers(listEl) {
    if (!listEl) return;
    listEl.querySelectorAll(".phrase").forEach((r) => r.classList.remove("drop-before", "drop-after"));
  }

  function renderPhraseList(entries, perms, slug, options) {
    const listEl = document.getElementById("phraseList");
    if (!listEl) return;
    options = options || {};
    const canReorder = !!options.canReorder;
    if (!entries.length) {
      listEl.innerHTML = `<div class="no-permission">Ничего не найдено.</div>`;
      listEl.ondragstart = null;
      listEl.ondragover = null;
      listEl.ondrop = null;
      listEl.ondragend = null;
      listEl.ondragleave = null;
      return;
    }
    const total = entries.length;
    listEl.innerHTML = entries
      .map((it, index) => {
        const moveControls = canReorder
          ? `<span class="drag-handle" title="Перетащите, чтобы изменить порядок" aria-hidden="true">⋮⋮</span>
             <div class="phrase__move">
               <button type="button" data-action="up" title="Переместить выше" ${index === 0 ? "disabled" : ""}>↑</button>
               <button type="button" data-action="down" title="Переместить ниже" ${index === total - 1 ? "disabled" : ""}>↓</button>
             </div>`
          : "";
        if (it.kind === "blank") {
          return `<div class="phrase phrase--blank" data-id="${escapeHtml(it.id)}" data-kind="blank" ${canReorder ? 'draggable="true"' : ""}>
            ${moveControls}
            <div class="phrase__text"><em>— пустая клетка —</em></div>
            <div class="phrase__actions">
              ${perms.canDelete ? `<button type="button" data-action="delete" class="danger">Убрать</button>` : ""}
            </div>
          </div>`;
        }
        const label = it.kind === "entry"
          ? (it.isGeneric ? '<em>Универсальный вариант (без названия)</em>' : escapeHtml(it.name))
          : escapeHtml(it.text);
        const badge = it.kind === "entry"
          ? '<span class="phrase__badge">купить/продать</span>'
          : '<span class="phrase__badge" style="color:var(--text-2); border-color:var(--line);">строка</span>';
        return `<div class="phrase" data-id="${escapeHtml(it.id)}" data-kind="${it.kind}" ${canReorder ? 'draggable="true"' : ""}>
          ${moveControls}
          <div class="phrase__text" data-view-text>${label}</div>
          ${badge}
          <div class="phrase__actions">
            ${perms.canEdit ? `<button type="button" data-action="edit">${it.kind === "entry" ? "Переименовать" : "Изменить"}</button>` : ""}
            ${perms.canDelete ? `<button type="button" data-action="delete" class="danger">Удалить</button>` : ""}
          </div>
        </div>`;
      })
      .join("");

    const moveBlock = (id, direction) => {
      const res = PPOStore.stageMoveBlock(slug, id, direction);
      if (!res.ok) return toast(res.error, "error");
      renderNav(user());
      renderCategoryView(user(), slug);
    };

    listEl.querySelectorAll(".phrase").forEach((row) => {
      const id = row.getAttribute("data-id");
      const kind = row.getAttribute("data-kind");
      const editBtn = row.querySelector('[data-action="edit"]');
      const delBtn = row.querySelector('[data-action="delete"]');
      const upBtn = row.querySelector('[data-action="up"]');
      const downBtn = row.querySelector('[data-action="down"]');
      if (editBtn) editBtn.addEventListener("click", () => enterEditMode(row, id, slug, kind));
      if (upBtn) upBtn.addEventListener("click", () => moveBlock(id, "up"));
      if (downBtn) downBtn.addEventListener("click", () => moveBlock(id, "down"));
      if (delBtn) delBtn.addEventListener("click", async () => {
        if (kind !== "blank") {
          const ok = await confirmDialog({
            title: "Удалить запись?",
            message: kind === "entry" ? "Удалить эту карточку целиком (все её строки купить/продать)?" : "Удалить эту строку?",
            confirmText: "Удалить",
            danger: true,
          });
          if (!ok) return;
        }
        PPOStore.stageDeleteBlock(slug, id);
        toast("Убрано из черновика — не забудьте сохранить", "success");
        renderNav(user());
        renderCategoryView(user(), slug);
      });
    });

    // Перетаскивание записей внутри категории (только когда нет поискового фильтра)
    let draggedId = null;
    if (!canReorder) {
      listEl.ondragstart = null;
      listEl.ondragover = null;
      listEl.ondrop = null;
      listEl.ondragend = null;
      listEl.ondragleave = null;
      return;
    }
    listEl.ondragstart = (e) => {
      const row = e.target.closest(".phrase");
      if (!row) return;
      draggedId = row.getAttribute("data-id");
      row.classList.add("is-dragging");
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        try { e.dataTransfer.setData("text/plain", draggedId); } catch (_) {}
      }
    };
    listEl.ondragend = () => {
      draggedId = null;
      clearPhraseDropMarkers(listEl);
      const dragged = listEl.querySelector(".phrase.is-dragging");
      if (dragged) dragged.classList.remove("is-dragging");
    };
    listEl.ondragleave = (e) => {
      if (!e.relatedTarget || !listEl.contains(e.relatedTarget)) clearPhraseDropMarkers(listEl);
    };
    listEl.ondragover = (e) => {
      if (draggedId === null) return;
      const row = e.target.closest(".phrase");
      if (!row) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      if (row.getAttribute("data-id") === draggedId) {
        clearPhraseDropMarkers(listEl);
        return;
      }
      const rect = row.getBoundingClientRect();
      const after = e.clientY > rect.top + rect.height / 2;
      listEl.querySelectorAll(".phrase").forEach((r) => r.classList.remove("drop-before", "drop-after"));
      row.classList.add(after ? "drop-after" : "drop-before");
    };
    listEl.ondrop = (e) => {
      if (draggedId === null) return;
      const row = e.target.closest(".phrase");
      if (!row) return;
      e.preventDefault();
      const targetId = row.getAttribute("data-id");
      const after = row.classList.contains("drop-after");
      const ids = Array.from(listEl.querySelectorAll(".phrase")).map((r) => r.getAttribute("data-id"));
      const currentDragged = draggedId;
      draggedId = null;
      clearPhraseDropMarkers(listEl);
      const draggedEl = listEl.querySelector(".phrase.is-dragging");
      if (draggedEl) draggedEl.classList.remove("is-dragging");
      if (targetId === currentDragged) return;
      const fromIdx = ids.indexOf(currentDragged);
      if (fromIdx < 0) return;
      ids.splice(fromIdx, 1);
      let insertAt = ids.indexOf(targetId);
      if (insertAt < 0) return;
      if (after) insertAt += 1;
      ids.splice(insertAt, 0, currentDragged);
      const res = PPOStore.stageReorderBlocks(slug, ids);
      if (!res.ok) return toast(res.error, "error");
      toast("Порядок записей изменён в черновике", "success");
      renderNav(user());
      renderCategoryView(user(), slug);
    };
  }

  function enterEditMode(row, id, slug, kind) {
    const textEl = row.querySelector("[data-view-text]");
    if (!textEl) return;
    const original = kind === "entry"
      ? (textEl.textContent === "Универсальный вариант (без названия)" ? "" : textEl.textContent)
      : textEl.textContent;
    textEl.outerHTML = `<div class="phrase__text" data-edit-text><input type="text" value="${escapeHtml(original)}"></div>`;
    const input = row.querySelector("input");
    const actions = row.querySelector(".phrase__actions");
    actions.innerHTML = `<button type="button" data-action="save" class="primary">Ок</button><button type="button" data-action="cancel">Отмена</button>`;
    const save = () => {
      const value = input.value;
      const res = kind === "entry"
        ? PPOStore.stageEditEntry(slug, id, value)
        : PPOStore.stageEditRawLine(slug, id, value);
      if (!res.ok) return toast(res.error, "error");
      toast("Изменено в черновике — не забудьте сохранить", "success");
      renderNav(user());
      renderCategoryView(user(), slug);
    };
    actions.querySelector('[data-action="save"]').addEventListener("click", save);
    actions.querySelector('[data-action="cancel"]').addEventListener("click", () => renderCategoryView(user(), slug));
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        save();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        renderCategoryView(user(), slug);
      }
    });
    input.focus();
    input.select();
  }

  // ---------- users & permissions ----------
  function permBadges(perm) {
    if (perm.isSuper) return '<span class="pill accent">супер-админ</span>';
    const out = [];
    if (perm.canManageUsers) out.push('<span class="pill good">пользователи</span>');
    if (perm.canManageCategories) out.push('<span class="pill good">категории</span>');
    const catCount = Object.keys(perm.categories || {}).filter((s) => {
      const c = perm.categories[s];
      return c && (c.add || c.edit || c.delete);
    }).length;
    if (catCount) out.push(`<span class="pill">${catCount} категор${catCount === 1 ? "ия" : "ий"}</span>`);
    return out.join(" ") || '<span class="pill">нет прав</span>';
  }

  function renderUsersView(u) {
    if (!u.permissions.isSuper && !u.permissions.canManageUsers) {
      el.main.innerHTML = `<div class="no-permission">У вас нет прав на управление пользователями.</div>`;
      return;
    }
    const users = PPOAuth.listUsers();
    el.main.innerHTML = `
      <div class="admin-main__header">
        <div><h2>Пользователи и права</h2><div class="sub">${users.length} пользовател${users.length === 1 ? "ь" : "ей"} · хранится в data/users.json репозитория</div></div>
        <button type="button" class="primary" id="createUserBtn">+ Новый пользователь</button>
      </div>
      <table class="users-table">
        <thead><tr><th>Логин</th><th>Права</th><th>Создан</th><th></th></tr></thead>
        <tbody id="usersTbody"></tbody>
      </table>`;

    const tbody = document.getElementById("usersTbody");
    tbody.innerHTML = users
      .map(
        (usr) => `<tr data-username="${escapeHtml(usr.username)}">
          <td>${escapeHtml(usr.username)}${usr.isMaster ? " 👑" : ""}</td>
          <td>${permBadges(usr.permissions)}</td>
          <td>${new Date(usr.createdAt).toLocaleDateString("ru-RU")}</td>
          <td style="text-align:right; white-space:nowrap;">
            ${usr.isMaster ? "" : `<button type="button" data-action="perms">Права</button>
            <button type="button" data-action="reset">Сбросить пароль</button>
            <button type="button" data-action="delete" class="danger">Удалить</button>`}
          </td>
        </tr>`
      )
      .join("");

    tbody.querySelectorAll("tr").forEach((tr) => {
      const username = tr.getAttribute("data-username");
      const permsBtn = tr.querySelector('[data-action="perms"]');
      const resetBtn = tr.querySelector('[data-action="reset"]');
      const delBtn = tr.querySelector('[data-action="delete"]');
      if (permsBtn) permsBtn.addEventListener("click", () => openPermissionsModal(username));
      if (resetBtn) resetBtn.addEventListener("click", () => openResetPasswordModal(username));
      if (delBtn) delBtn.addEventListener("click", async () => {
        if (!requireGithub()) return;
        const ok = await confirmDialog({
          title: "Удалить пользователя?",
          message: `Удалить пользователя «${username}»?`,
          confirmText: "Удалить",
          danger: true,
        });
        if (!ok) return;
        await withBusyButton(delBtn, async () => {
          const res = await PPOAuth.deleteUser(username);
          if (!res.ok) return toast(res.error, "error");
          toast("Пользователь удалён", "success");
          renderUsersView(u);
        }, "Удаляю…");
      });
    });

    document.getElementById("createUserBtn").addEventListener("click", () => openCreateUserModal(u));
  }

  function permMatrixHtml(existingPerms) {
    const cats = PPOStore.getAllCategories();
    const rows = cats
      .map((c) => {
        const p = (existingPerms.categories && existingPerms.categories[c.slug]) || {};
        return `<tr data-slug="${escapeHtml(c.slug)}">
          <td class="cat-name">${c.parent ? "&nbsp;&nbsp;↳ " : ""}${escapeHtml(c.title)}</td>
          <td class="checkbox-cell"><input type="checkbox" data-perm="add" ${p.add ? "checked" : ""}></td>
          <td class="checkbox-cell"><input type="checkbox" data-perm="edit" ${p.edit ? "checked" : ""}></td>
          <td class="checkbox-cell"><input type="checkbox" data-perm="delete" ${p.delete ? "checked" : ""}></td>
        </tr>`;
      })
      .join("");
    return `<table class="perm-matrix" id="permMatrixTable">
      <thead><tr><th>Категория</th><th>Добавлять</th><th>Редактировать</th><th>Удалять</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }

  function readPermMatrix(baseCategories) {
    const out = {};
    const rendered = new Set();
    document.querySelectorAll("#permMatrixTable tbody tr").forEach((tr) => {
      const slug = tr.getAttribute("data-slug");
      rendered.add(slug);
      const add = tr.querySelector('[data-perm="add"]').checked;
      const editP = tr.querySelector('[data-perm="edit"]').checked;
      const del = tr.querySelector('[data-perm="delete"]').checked;
      if (add || editP || del) out[slug] = { add, edit: editP, delete: del };
    });
    if (baseCategories) {
      Object.keys(baseCategories).forEach((slug) => {
        if (!rendered.has(slug)) out[slug] = baseCategories[slug];
      });
    }
    return out;
  }

  function openCreateUserModal(actingUser) {
    const allowSuper = actingUser.permissions.isSuper;
    openModal(`
      <h3>Новый пользователь</h3>
      <p class="sub">Выдайте доступ только к тем категориям, которые понадобятся этому человеку. Учтите: реальная
        запись в репозиторий возможна, только если у этого человека также будет свой GitHub-токен с доступом
        к репозиторию — права здесь управляют только тем, что видно и доступно в самой админке.</p>
      <div class="field"><label>Логин</label><input type="text" id="newUsername" autocomplete="off"></div>
      <div class="field"><label>Пароль</label><input type="password" id="newPassword" autocomplete="new-password"></div>
      <div class="switch-row">
        <div><div class="label">Управление категориями</div><div class="desc">Может создавать/скрывать категории и менять их порядок</div></div>
        <input type="checkbox" id="permManageCategories">
      </div>
      <div class="switch-row">
        <div><div class="label">Управление пользователями</div><div class="desc">Может создавать пользователей и менять права</div></div>
        <input type="checkbox" id="permManageUsers">
      </div>
      ${allowSuper ? `<div class="switch-row">
        <div><div class="label">Супер-администратор</div><div class="desc">Полный доступ ко всему, минуя матрицу ниже</div></div>
        <input type="checkbox" id="permSuper">
      </div>` : ""}
      <div class="field" style="margin-top:14px;"><label>Права по категориям</label>${permMatrixHtml({ categories: {} })}</div>
      <div class="modal__footer">
        <button type="button" id="cancelCreate">Отмена</button>
        <button type="button" class="primary" id="confirmCreate">Создать</button>
      </div>
    `);
    document.getElementById("cancelCreate").addEventListener("click", closeModal);
    document.getElementById("confirmCreate").addEventListener("click", async (e) => {
      if (!requireGithub()) return;
      const username = document.getElementById("newUsername").value;
      const password = document.getElementById("newPassword").value;
      const permissions = {
        isSuper: allowSuper && document.getElementById("permSuper") ? document.getElementById("permSuper").checked : false,
        canManageUsers: document.getElementById("permManageUsers").checked,
        canManageCategories: document.getElementById("permManageCategories").checked,
        categories: readPermMatrix(),
      };
      await withBusyButton(e.target, async () => {
        const res = await PPOAuth.createUser(username, password, permissions);
        if (!res.ok) return toast(res.error, "error");
        toast("Пользователь создан и сохранён в репозиторий", "success");
        closeModal();
        renderUsersView(user());
      }, "Создаю…");
    });
  }

  function openPermissionsModal(username) {
    const usr = PPOAuth.listUsers().find((x) => x.username === username);
    if (!usr) return;
    const actingSuper = user().permissions.isSuper;
    openModal(`
      <h3>Права пользователя «${escapeHtml(username)}»</h3>
      <div class="switch-row">
        <div><div class="label">Управление категориями</div></div>
        <input type="checkbox" id="permManageCategories" ${usr.permissions.canManageCategories ? "checked" : ""}>
      </div>
      <div class="switch-row">
        <div><div class="label">Управление пользователями</div></div>
        <input type="checkbox" id="permManageUsers" ${usr.permissions.canManageUsers ? "checked" : ""}>
      </div>
      ${actingSuper ? `<div class="switch-row">
        <div><div class="label">Супер-администратор</div></div>
        <input type="checkbox" id="permSuper" ${usr.permissions.isSuper ? "checked" : ""}>
      </div>` : ""}
      <div class="field" style="margin-top:14px;"><label>Права по категориям</label>${permMatrixHtml(usr.permissions)}</div>
      <div class="modal__footer">
        <button type="button" id="cancelPerms">Отмена</button>
        <button type="button" class="primary" id="savePerms">Сохранить</button>
      </div>
    `);
    document.getElementById("cancelPerms").addEventListener("click", closeModal);
    document.getElementById("savePerms").addEventListener("click", async (e) => {
      if (!requireGithub()) return;
      const permissions = {
        isSuper: actingSuper && document.getElementById("permSuper") ? document.getElementById("permSuper").checked : usr.permissions.isSuper,
        canManageUsers: document.getElementById("permManageUsers").checked,
        canManageCategories: document.getElementById("permManageCategories").checked,
        categories: readPermMatrix(usr.permissions.categories),
      };
      await withBusyButton(e.target, async () => {
        const res = await PPOAuth.updateUserPermissions(username, permissions);
        if (!res.ok) return toast(res.error, "error");
        toast("Права обновлены", "success");
        closeModal();
        renderUsersView(user());
        renderNav(user());
      }, "Сохраняю…");
    });
  }

  function openResetPasswordModal(username) {
    openModal(`
      <h3>Сбросить пароль «${escapeHtml(username)}»</h3>
      <div class="field"><label>Новый пароль</label><input type="password" id="resetPass" autocomplete="new-password"></div>
      <div class="field"><label>Повторите пароль</label><input type="password" id="resetPass2" autocomplete="new-password"></div>
      <p class="login-note">Минимальная длина пароля — 4 символа.</p>
      <div class="modal__footer">
        <button type="button" id="cancelReset">Отмена</button>
        <button type="button" class="primary" id="confirmReset">Сохранить</button>
      </div>
    `);
    document.getElementById("cancelReset").addEventListener("click", closeModal);
    const submitReset = async (e) => {
      if (!requireGithub()) return;
      const p1 = document.getElementById("resetPass").value;
      const p2 = document.getElementById("resetPass2").value;
      if (!p1 || p1.length < 4) return toast("Пароль должен быть не короче 4 символов.", "error");
      if (p1 !== p2) return toast("Пароли не совпадают.", "error");
      await withBusyButton(e.target, async () => {
        const res = await PPOAuth.resetPassword(username, p1);
        if (!res.ok) return toast(res.error, "error");
        toast("Пароль обновлён", "success");
        closeModal();
      }, "Сохраняю…");
    };
    document.getElementById("confirmReset").addEventListener("click", submitReset);
    document.getElementById("resetPass2").addEventListener("keydown", (e) => {
      if (e.key === "Enter") document.getElementById("confirmReset").click();
    });
  }

  // ---------- categories management ----------
  function colorOptionsHtml(selected) {
    const value = selected || "";
    return CATEGORY_COLORS
      .map((c) => `<option value="${escapeHtml(c.value)}" ${value === c.value ? "selected" : ""}>${escapeHtml(c.label)}</option>`)
      .join("");
  }

  function colorDotHtml(color) {
    if (!color) return "";
    const allowed = CATEGORY_COLORS.some((c) => c.value === color);
    if (!allowed) return "";
    return `<span class="cat-dot cat-dot--${escapeHtml(color)}" title="Цвет заголовка: ${escapeHtml(color)}"></span>`;
  }

  function renderCategoriesManageView(u) {
    if (!u.permissions.isSuper && !u.permissions.canManageCategories) {
      el.main.innerHTML = `<div class="no-permission">У вас нет прав на управление категориями.</div>`;
      return;
    }
    const visible = PPOStore.getAllCategories();
    const all = PPOStore.getAllCategoriesIncludingHidden();
    const visibleSet = new Set(visible.map((c) => c.slug));
    const allBySlug = new Map(all.map((c) => [c.slug, c]));
    const hidden = all.filter((c) => !visibleSet.has(c.slug));
    const visibleBySlug = new Map(visible.map((c) => [c.slug, c]));
    const childrenOf = new Map();
    visible.forEach((c) => {
      if (c.parent && visibleBySlug.has(c.parent)) {
        if (!childrenOf.has(c.parent)) childrenOf.set(c.parent, []);
        childrenOf.get(c.parent).push(c);
      }
    });
    const roots = visible.filter((c) => !c.parent || !visibleBySlug.has(c.parent));

    const rowsHtml = (cats, parentSlug, depth) => cats.map((cat, idx, siblings) => {
      const count = entryCount(cat.slug);
      const templated = PPOStore.hasTemplate(cat.slug);
      const canOpen = u.permissions.isSuper || PPOAuth.canAny(u, cat.slug);
      const kids = childrenOf.get(cat.slug) || [];
      const meta = [
        `${count} запис${count === 1 ? "ь" : "ей"}`,
        templated ? "автосборка" : "как есть",
      ];
      if (depth > 0) meta.push("подкатегория");
      if (kids.length) meta.push(`подкатегорий: ${kids.length}`);
      let html = `<div class="cat-row ${depth > 0 ? "cat-row--child" : ""}" data-slug="${escapeHtml(cat.slug)}" data-parent="${escapeHtml(parentSlug || "")}" draggable="true" style="--depth:${depth}">
        <span class="cat-row__handle" title="Перетащите, чтобы изменить порядок">⋮⋮</span>
        <div class="cat-row__main">
          <div class="cat-row__title">${colorDotHtml(cat.color)}${escapeHtml(cat.title)}</div>
          <div class="cat-row__meta">${escapeHtml(meta.join(" · "))}</div>
        </div>
        <div class="cat-row__actions">
          ${canOpen ? `<button type="button" data-action="open">Открыть</button>` : ""}
          <button type="button" data-action="up" title="Переместить выше" aria-label="Переместить выше" ${idx === 0 ? "disabled" : ""}>↑</button>
          <button type="button" data-action="down" title="Переместить ниже" aria-label="Переместить ниже" ${idx === siblings.length - 1 ? "disabled" : ""}>↓</button>
          <button type="button" data-action="edit">Изменить</button>
          <button type="button" data-action="hide" class="danger">Скрыть</button>
        </div>
      </div>`;
      if (kids.length) html += rowsHtml(kids, cat.slug, depth + 1);
      return html;
    }).join("");

    const listHtml = rowsHtml(roots, "", 0);
    const parentOptions = visible.filter((c) => !c.parent && !c.hidden)
      .map((c) => `<option value="${escapeHtml(c.slug)}">${escapeHtml(c.title)}</option>`)
      .join("");

    const hiddenHtml = hidden.length
      ? `<h3 class="section-title">Скрытые категории</h3>
        <div class="cat-list" id="hiddenCatList">
          ${hidden.map((c) => {
            const parentCat = c.parent ? allBySlug.get(c.parent) : null;
            const parentHidden = c.parent && !visibleSet.has(c.parent);
            const reason = parentHidden
              ? `скрыта вместе с родителем${parentCat ? ` «${parentCat.title}»` : ""}`
              : "скрыта";
            const actions = parentHidden
              ? '<span class="sub">сначала верните родительскую</span>'
              : '<button type="button" data-action="restore">Показать снова</button>';
            return `<div class="cat-row cat-row--compact" data-slug="${escapeHtml(c.slug)}">
              <div class="cat-row__main">
                <div class="cat-row__title">${colorDotHtml(c.color)}${escapeHtml(c.title)}</div>
                <div class="cat-row__meta">${escapeHtml(reason)}</div>
              </div>
              <div class="cat-row__actions">${actions}</div>
            </div>`;
          }).join("")}
        </div>`
      : "";

    el.main.innerHTML = `
      <div class="admin-main__header">
        <div><h2>Категории и порядок</h2><div class="sub">${visible.length} видимых${hidden.length ? ", " + hidden.length + " скрыто" : ""} · порядок сохраняется в data/manifest.json</div></div>
      </div>
      <div class="card" style="margin-bottom:18px;">
        <h3 style="font-size:15px;">Добавить категорию</h3>
        <div class="cat-add-grid">
          <input type="text" id="newCatTitle" placeholder="Название категории">
          <select id="newCatParent" aria-label="Родительская категория">
            <option value="">— без родителя —</option>
            ${parentOptions}
          </select>
          <select id="newCatColor" aria-label="Цвет заголовка на сайте">
            ${colorOptionsHtml("")}
          </select>
          <button type="button" class="primary" id="addCatBtn">Добавить</button>
        </div>
        <label style="display:flex; gap:8px; align-items:center; margin-top:12px; font-size:13px; color:var(--text-1); cursor:pointer;">
          <input type="checkbox" id="newCatTemplated" checked style="width:auto;">
          Автосборка: достаточно написать название — строки «Куплю / Продам» соберутся сами
        </label>
      </div>
      <div class="cat-order-hint">
        <span>Порядок категорий: перетаскивайте строки за <strong>⋮⋮</strong> или используйте стрелки ↑ / ↓.
        Изменения сразу сохраняются в репозиторий и применяются в меню и на сайте.</span>
      </div>
      ${listHtml ? `<div class="cat-list" id="catList">${listHtml}</div>` : `<div class="no-permission">Видимых категорий пока нет.</div>`}
      ${hiddenHtml}
      <div class="card" style="margin-top:26px;">
        <h3 style="font-size:15px;">Экспорт (только для просмотра)</h3>
        <p class="sub" style="margin:6px 0 12px;">Все данные и так хранятся в репозитории — эта кнопка просто
          выгружает текущий срез для локальной проверки/бэкапа.</p>
        <button type="button" id="exportBtn">Скачать копию (.json)</button>
      </div>`;

    document.getElementById("exportBtn").addEventListener("click", () => {
      const payload = PPOStore.exportAll();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `ppo-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    });

    const listEl = document.getElementById("catList");
    if (listEl) wireCategoryList(listEl, u);

    const hiddenListEl = document.getElementById("hiddenCatList");
    if (hiddenListEl) {
      hiddenListEl.addEventListener("click", async (e) => {
        const btn = e.target.closest('button[data-action="restore"]');
        if (!btn) return;
        const row = btn.closest(".cat-row");
        const slug = row.getAttribute("data-slug");
        if (!requireGithub()) return;
        await withBusyButton(btn, async () => {
          const res = await PPOStore.restoreCategory(slug);
          if (!res.ok) return toast(res.error, "error");
          toast("Категория возвращена", "success");
          renderCategoriesManageView(user());
          renderNav(user());
        }, "Возвращаю…");
      });
    }

    const addBtn = document.getElementById("addCatBtn");
    addBtn.addEventListener("click", async (e) => {
      if (!requireGithub()) return;
      const title = document.getElementById("newCatTitle").value;
      const parent = document.getElementById("newCatParent").value || null;
      const color = document.getElementById("newCatColor").value || null;
      const templated = document.getElementById("newCatTemplated").checked;
      if (!title.trim()) return toast("Введите название категории.", "error");
      await withBusyButton(e.target, async () => {
        const res = await PPOStore.addCategory(title, parent, color, templated);
        if (!res.ok) return toast(res.error, "error");
        toast("Категория добавлена", "success");
        renderCategoriesManageView(user());
        renderNav(user());
      }, "Добавляю…");
    });
  }

  function clearCatDropMarkers(listEl) {
    listEl.querySelectorAll(".cat-row").forEach((r) => r.classList.remove("drop-before", "drop-after"));
  }

  function wireCategoryList(listEl, u) {
    let dragSlug = null;

    listEl.addEventListener("mousedown", (e) => {
      catHandlePressed = !!e.target.closest(".cat-row__handle");
    });

    listEl.addEventListener("dragstart", (e) => {
      const row = e.target.closest(".cat-row");
      if (!row || !catHandlePressed) {
        e.preventDefault();
        return;
      }
      dragSlug = row.getAttribute("data-slug");
      row.classList.add("is-dragging");
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        try { e.dataTransfer.setData("text/plain", dragSlug); } catch (_) {}
      }
    });

    listEl.addEventListener("dragend", () => {
      dragSlug = null;
      catHandlePressed = false;
      clearCatDropMarkers(listEl);
      const dragged = listEl.querySelector(".cat-row.is-dragging");
      if (dragged) dragged.classList.remove("is-dragging");
    });

    listEl.addEventListener("dragleave", (e) => {
      if (!e.relatedTarget || !listEl.contains(e.relatedTarget)) clearCatDropMarkers(listEl);
    });

    listEl.addEventListener("dragover", (e) => {
      if (!dragSlug) return;
      const row = e.target.closest(".cat-row");
      if (!row) return;
      if (row.getAttribute("data-slug") === dragSlug) {
        clearCatDropMarkers(listEl);
        return;
      }
      const srcRow = Array.from(listEl.querySelectorAll(".cat-row")).find((r) => r.getAttribute("data-slug") === dragSlug);
      if (!srcRow || (srcRow.getAttribute("data-parent") || "") !== (row.getAttribute("data-parent") || "")) {
        clearCatDropMarkers(listEl);
        return;
      }
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      const rect = row.getBoundingClientRect();
      const after = e.clientY > rect.top + rect.height / 2;
      clearCatDropMarkers(listEl);
      row.classList.add(after ? "drop-after" : "drop-before");
    });

    listEl.addEventListener("drop", async (e) => {
      if (!dragSlug) return;
      const row = e.target.closest(".cat-row");
      if (!row) return;
      e.preventDefault();
      const currentDrag = dragSlug;
      const targetSlug = row.getAttribute("data-slug");
      const targetParent = row.getAttribute("data-parent") || "";
      const after = row.classList.contains("drop-after");
      const srcRow = Array.from(listEl.querySelectorAll(".cat-row")).find((r) => r.getAttribute("data-slug") === currentDrag);
      const cleanup = () => {
        dragSlug = null;
        catHandlePressed = false;
        clearCatDropMarkers(listEl);
        listEl.querySelectorAll(".cat-row.is-dragging").forEach((r) => r.classList.remove("is-dragging"));
      };
      if (!srcRow || (srcRow.getAttribute("data-parent") || "") !== targetParent || currentDrag === targetSlug) {
        cleanup();
        return;
      }
      const siblingRows = Array.from(listEl.querySelectorAll(".cat-row"))
        .filter((r) => (r.getAttribute("data-parent") || "") === targetParent);
      const beforeOrder = siblingRows.map((r) => r.getAttribute("data-slug"));
      const nextOrder = beforeOrder.slice();
      const fromIdx = nextOrder.indexOf(currentDrag);
      if (fromIdx < 0) { cleanup(); return; }
      nextOrder.splice(fromIdx, 1);
      let insertAt = nextOrder.indexOf(targetSlug);
      if (insertAt < 0) { cleanup(); return; }
      if (after) insertAt += 1;
      nextOrder.splice(insertAt, 0, currentDrag);
      cleanup();
      if (nextOrder.join("\n") === beforeOrder.join("\n")) return;
      if (!requireGithub()) return;
      const res = await PPOStore.reorderCategories(targetParent || null, nextOrder);
      if (!res.ok) {
        toast(res.error, "error");
        return;
      }
      toast("Порядок категорий сохранён", "success");
      renderCategoriesManageView(user());
      renderNav(user());
    });

    listEl.addEventListener("click", async (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const row = btn.closest(".cat-row");
      if (!row) return;
      const slug = row.getAttribute("data-slug");
      const action = btn.getAttribute("data-action");

      if (action === "open") {
        currentView = { type: "category", slug, slugPicked: true };
        render();
        return;
      }
      if (action === "edit") {
        openEditCategoryModal(slug);
        return;
      }
      if (action === "up" || action === "down") {
        if (!requireGithub()) return;
        await withBusyButton(btn, async () => {
          const res = await PPOStore.moveCategory(slug, action);
          if (!res.ok) return toast(res.error, "error");
          toast(action === "up" ? "Категория перемещена выше" : "Категория перемещена ниже", "success");
          renderCategoriesManageView(user());
          renderNav(user());
        }, "…");
        return;
      }
      if (action === "hide") {
        if (!requireGithub()) return;
        const cat = allCatBySlug(slug);
        const ok = await confirmDialog({
          title: "Скрыть категорию?",
          message: `Скрыть «${cat ? cat.title : slug}» со всего сайта и из админки? Записи внутри сохранятся, категорию можно будет вернуть.`,
          confirmText: "Скрыть",
          danger: true,
        });
        if (!ok) return;
        await withBusyButton(btn, async () => {
          const res = await PPOStore.removeCategory(slug);
          if (!res.ok) return toast(res.error, "error");
          toast("Категория скрыта", "success");
          renderCategoriesManageView(user());
          renderNav(user());
        }, "Скрываю…");
      }
    });
  }

  function allCatBySlug(slug) {
    return PPOStore.getAllCategoriesIncludingHidden().find((c) => c.slug === slug) || null;
  }

  function openEditCategoryModal(slug) {
    const cat = PPOStore.getCategory(slug);
    if (!cat) return;
    const all = PPOStore.getAllCategoriesIncludingHidden();
    const visibleRoots = PPOStore.getAllCategories().filter((c) => !c.parent && c.slug !== slug);
    const hasChildren = all.some((c) => c.parent === slug);
    const parentValue = cat.parent || "";
    const currentParentIsVisibleRoot = !cat.parent || visibleRoots.some((c) => c.slug === cat.parent);
    const parentOpts = `<option value="">— без родителя —</option>` + visibleRoots
      .map((c) => `<option value="${escapeHtml(c.slug)}" ${parentValue === c.slug ? "selected" : ""}>${escapeHtml(c.title)}</option>`)
      .join("");
    openModal(`
      <h3>Категория «${escapeHtml(cat.title)}»</h3>
      <p class="sub">Служебный код (slug): <code>${escapeHtml(cat.slug)}</code>. Изменения сразу сохраняются в репозиторий.</p>
      <div class="field">
        <label for="editCatTitle">Название</label>
        <input type="text" id="editCatTitle" value="${escapeHtml(cat.title)}">
      </div>
      <div class="field">
        <label for="editCatParent">Родительская категория</label>
        <select id="editCatParent" ${hasChildren ? "disabled" : ""}>
          ${parentOpts}
        </select>
        ${hasChildren
          ? '<p class="login-note" style="margin-top:6px;">У этой категории есть подкатегории — её нельзя вложить в другую категорию.</p>'
          : (!currentParentIsVisibleRoot ? '<p class="login-note" style="margin-top:6px;">Текущий родитель скрыт — при сохранении без выбора категория станет корневой.</p>' : "")}
      </div>
      <div class="field">
        <label for="editCatColor">Цвет заголовка на сайте</label>
        <select id="editCatColor">${colorOptionsHtml(cat.color || "")}</select>
      </div>
      <div class="modal__footer">
        <button type="button" id="cancelEditCat">Отмена</button>
        <button type="button" class="primary" id="saveEditCat">Сохранить</button>
      </div>
    `, { focus: "#editCatTitle" });
    document.getElementById("cancelEditCat").addEventListener("click", closeModal);
    document.getElementById("saveEditCat").addEventListener("click", async (e) => {
      if (!requireGithub()) return;
      const title = document.getElementById("editCatTitle").value;
      const parentSelect = document.getElementById("editCatParent");
      const parent = hasChildren ? (cat.parent || null) : (parentSelect.value || null);
      const color = document.getElementById("editCatColor").value || null;
      await withBusyButton(e.target, async () => {
        const res = await PPOStore.updateCategory(slug, { title, parent, color });
        if (!res.ok) return toast(res.error, "error");
        toast("Категория обновлена", "success");
        closeModal();
        renderCategoriesManageView(user());
        renderNav(user());
      }, "Сохраняю…");
    });
  }

  // ---------- drafts overview ----------
  function openDraftsModal() {
    const u = user();
    if (!u) return;
    const slugs = PPOStore.listDraftSlugs();
    if (!slugs.length) {
      toast("Несохранённых черновиков нет", "success");
      return;
    }
    const rows = slugs.map((slug) => {
      const cat = PPOStore.getCategory(slug);
      const canOpen = cat && (u.permissions.isSuper || PPOAuth.canAny(u, slug));
      const entries = PPOStore.getEntries(slug).filter((it) => it.kind !== "blank").length;
      return `<div class="draft-row" data-slug="${escapeHtml(slug)}">
        <div class="draft-row__main">
          <div class="draft-row__title">${escapeHtml(cat ? cat.title : slug)}</div>
          <div class="draft-row__meta">${entries} запис${entries === 1 ? "ь" : "ей"} · черновик хранится в этом браузере</div>
        </div>
        <div class="draft-row__actions">
          ${canOpen ? '<button type="button" data-action="open">Открыть</button>' : ""}
          <button type="button" data-action="save" class="primary">Сохранить</button>
          <button type="button" data-action="discard" class="danger">Отменить</button>
        </div>
      </div>`;
    }).join("");
    openModal(`
      <h3>Несохранённые черновики</h3>
      <p class="sub">Эти изменения пока есть только в вашем браузере. Сохранение отправит выбранную категорию одним коммитом в репозиторий.</p>
      <div class="draft-list" id="draftList">${rows}</div>
      <div class="modal__footer">
        <button type="button" id="discardAllDrafts" class="danger">Отменить все</button>
        <button type="button" id="saveAllDrafts" class="primary">Сохранить все</button>
      </div>
    `);

    document.getElementById("draftList").addEventListener("click", async (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const row = btn.closest(".draft-row");
      const slug = row.getAttribute("data-slug");
      const action = btn.getAttribute("data-action");
      if (action === "open") {
        closeModal();
        currentView = { type: "category", slug, slugPicked: true };
        render();
        return;
      }
      if (action === "discard") {
        const title = draftTitle(slug);
        const ok = await confirmDialog({
          title: "Отменить черновик?",
          message: `Все несохранённые изменения в «${title}» будут потеряны.`,
          confirmText: "Отменить изменения",
          cancelText: "Оставить",
          danger: true,
        });
        if (!ok) {
          openDraftsModal();
          return;
        }
        PPOStore.discardDraft(slug);
        toast("Черновик отменён", "success");
        renderNav(user());
        if (currentView.type === "category" && currentView.slug === slug) renderCategoryView(user(), slug);
        if (PPOStore.listDraftSlugs().length) openDraftsModal();
        else closeModal();
        return;
      }
      if (action === "save") {
        if (!requireGithub()) return;
        await withBusyButton(btn, async () => {
          const res = await PPOStore.saveDraft(slug);
          if (!res.ok) return toast(res.error, "error");
          toast("Черновик сохранён в репозиторий", "success");
          renderNav(user());
          if (currentView.type === "category" && currentView.slug === slug) renderCategoryView(user(), slug);
          if (PPOStore.listDraftSlugs().length) openDraftsModal();
          else closeModal();
        });
      }
    });

    document.getElementById("discardAllDrafts").addEventListener("click", async () => {
      const count = PPOStore.listDraftSlugs().length;
      const ok = await confirmDialog({
        title: "Отменить все черновики?",
        message: `Будет отменено черновиков: ${count}. Это действие нельзя отменить.`,
        confirmText: "Отменить все",
        cancelText: "Оставить",
        danger: true,
      });
      if (!ok) {
        openDraftsModal();
        return;
      }
      PPOStore.discardAllDrafts();
      toast("Все черновики отменены", "success");
      closeModal();
      renderNav(user());
      if (currentView.type === "category") renderCategoryView(user(), currentView.slug);
    });

    document.getElementById("saveAllDrafts").addEventListener("click", async (e) => {
      if (!requireGithub()) return;
      await withBusyButton(e.target, async () => {
        const list = PPOStore.listDraftSlugs();
        let saved = 0;
        for (const slug of list) {
          const res = await PPOStore.saveDraft(slug);
          if (res.ok) saved += 1;
          else toast(`«${draftTitle(slug)}»: ${res.error}`, "error");
        }
        if (saved) toast(`Сохранено черновиков: ${saved}`, "success");
        renderNav(user());
        if (currentView.type === "category") renderCategoryView(user(), currentView.slug);
        if (PPOStore.listDraftSlugs().length) openDraftsModal();
        else closeModal();
      }, "Сохраняю все…");
    });
  }

  function draftTitle(slug) {
    const cat = PPOStore.getCategory(slug);
    return cat ? cat.title : slug;
  }

  // ---------- global hotkeys ----------
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "S")) {
      e.preventDefault();
      if (el.modalRoot.innerHTML) return;
      if (currentView.type === "category" && PPOStore.hasDraft(currentView.slug)) {
        const btn = document.getElementById("saveDraftBtn");
        if (btn) btn.click();
      }
    }
  });

  // ---------- login ----------
  el.loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    el.loginError.style.display = "none";
    const submitBtn = el.loginForm.querySelector('button[type="submit"]');
    await withBusyButton(submitBtn, async () => {
      const res = await PPOAuth.login(el.loginUsername.value, el.loginPassword.value);
      if (!res.ok) {
        el.loginError.textContent = res.error;
        el.loginError.style.display = "block";
        return;
      }
      currentView = { type: "welcome" };
      render();
    }, "Вхожу…");
  });

  el.logoutBtn.addEventListener("click", () => {
    PPOAuth.logout();
    currentView = { type: "welcome" };
    render();
  });

  window.addEventListener("beforeunload", (e) => {
    if (PPOStore.anyDraftsPending()) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  boot();
})();
