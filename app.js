"use strict";
const GNEWS_BASE = "https://gnews.io/api/v4";
const COUNTRY_KEY = "pulse_country";
const THEME_KEY = "pulse_theme";
const GNEWS_API_KEY = "074fd134b9360ed7076a90b11ee4b475";

const CATEGORIES = [
  { id: "general", label: "Portada" },
  { id: "world", label: "Mundo" },
  { id: "nation", label: "Nacional" },
  { id: "business", label: "Negocios" },
  { id: "technology", label: "Tecnología" },
  { id: "entertainment", label: "Entretenimiento" },
  { id: "sports", label: "Deportes" },
  { id: "science", label: "Ciencia" },
  { id: "health", label: "Salud" },
];

const COUNTRIES = [
  { code: "mx", label: "México", flag: "🇲🇽" },
  { code: "es", label: "España", flag: "🇪🇸" },
  { code: "ar", label: "Argentina", flag: "🇦🇷" },
  { code: "co", label: "Colombia", flag: "🇨🇴" },
  { code: "cl", label: "Chile", flag: "🇨🇱" },
  { code: "pe", label: "Perú", flag: "🇵🇪" },
  { code: "us", label: "Estados Unidos", flag: "🇺🇸" },
];

const state = {
  apiKey: GNEWS_API_KEY,
  country: localStorage.getItem(COUNTRY_KEY) || "mx",
  category: "general",
  query: "",
  theme: localStorage.getItem(THEME_KEY) || "dark",
};

// elementos del DOM que usamos en varias funciones
const els = {
  categories: document.getElementById("categories"),
  grid: document.getElementById("grid"),
  status: document.getElementById("status"),
  pageTitle: document.getElementById("page-title"),
  pageMeta: document.getElementById("page-meta"),
  searchForm: document.getElementById("search-form"),
  searchInput: document.getElementById("search-input"),
  searchClear: document.getElementById("search-clear"),
  themeToggle: document.getElementById("theme-toggle"),
  countrySelect: document.getElementById("country-select"),
  countryTrigger: document.getElementById("country-trigger"),
  countryMenu: document.getElementById("country-menu"),
  countryFlag: document.getElementById("country-flag"),
  countryLabel: document.getElementById("country-label"),
};

function timeAgo(dateStr) {
  const d = new Date(dateStr);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (isNaN(diff)) return "";
  if (diff < 60) return "hace un momento";
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
  if (diff < 604800) return `hace ${Math.floor(diff / 86400)} d`;
  return d.toLocaleDateString("es", { day: "numeric", month: "short" });
}

function escapeHtml(str) {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function debounce(fn, wait) {
  let t;
  return function (...args) {
    clearTimeout(t);
    t = setTimeout(() => fn.apply(this, args), wait);
  };
}

function renderCategories() {
  els.categories.innerHTML = "";
  CATEGORIES.forEach((cat) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cat-btn" + (cat.id === state.category ? " active" : "");
    btn.textContent = cat.label;
    btn.addEventListener("click", () => {
      if (state.category === cat.id && !state.query) return;
      state.category = cat.id;
      state.query = "";
      els.searchInput.value = "";
      els.searchClear.hidden = true;
      renderCategories();
      loadNews();
    });
    els.categories.appendChild(btn);
  });
}

function renderCountryMenu() {
  els.countryMenu.innerHTML = "";
  COUNTRIES.forEach((c) => {
    const li = document.createElement("li");
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", c.code === state.country);
    li.innerHTML = `<span class="flag">${c.flag}</span><span>${c.label}</span>`;
    li.addEventListener("click", () => {
      state.country = c.code;
      localStorage.setItem(COUNTRY_KEY, c.code);
      updateCountryTrigger();
      renderCountryMenu();
      closeCountryMenu();
      loadNews();
    });
    els.countryMenu.appendChild(li);
  });
}

function updateCountryTrigger() {
  const currentCountry = COUNTRIES.find((item) => item.code === state.country) || COUNTRIES[0];
  els.countryFlag.textContent = currentCountry.flag;
  els.countryLabel.textContent = currentCountry.label;
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
}

function updateThemeToggle() {
  if (!els.themeToggle) return;
  const isDark = state.theme === "dark";
  els.themeToggle.setAttribute(
    "aria-label",
    isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"
  );
  els.themeToggle.classList.toggle("is-light", !isDark);
}

function toggleTheme() {
  state.theme = state.theme === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_KEY, state.theme);
  applyTheme(state.theme);
  updateThemeToggle();
}

function openCountryMenu() {
  els.countryMenu.hidden = false;
  els.countryTrigger.setAttribute("aria-expanded", "true");
}
function closeCountryMenu() {
  els.countryMenu.hidden = true;
  els.countryTrigger.setAttribute("aria-expanded", "false");
}

els.countryTrigger.addEventListener("click", (e) => {
  e.stopPropagation();
  els.countryMenu.hidden ? openCountryMenu() : closeCountryMenu();
});
els.themeToggle.addEventListener("click", toggleTheme);
document.addEventListener("click", (e) => {
  if (!els.countrySelect.contains(e.target)) closeCountryMenu();
});

function renderSkeletons(n = 9) {
  els.status.hidden = true;
  els.grid.hidden = false;
  let html = "";
  for (let i = 0; i < n; i++) {
    const featured = i === 0 ? " featured" : "";
    html += `
      <div class="card skeleton${featured}">
        <div class="card-media"></div>
        <div class="card-body">
          <div class="skel-line sm"></div>
          <div class="skel-line lg"></div>
          <div class="skel-line"></div>
          <div class="skel-line" style="width:70%"></div>
        </div>
      </div>`;
  }
  els.grid.innerHTML = html;
}

function articleCard(article, index) {
  const {
    title,
    description,
    image,
    url,
    publishedAt,
    source: sourceInfo,
  } = article;

  const featured = index === 0 ? " featured" : "";
  const source = escapeHtml(sourceInfo && sourceInfo.name ? sourceInfo.name : "Fuente");
  const safeTitle = escapeHtml(title || "Sin título");
  const desc = escapeHtml(description || "");
  const when = timeAgo(publishedAt);

  const media = image
    ? `<img src="${escapeHtml(image)}" alt="" loading="lazy"
         onerror="this.parentElement.innerHTML='<div class=&quot;ph&quot;>${imgIconStr}</div>'" />`
    : `<div class="ph">${imgIconStr}</div>`;

  return `
    <a class="card${featured}" href="${escapeHtml(url)}" target="_blank" rel="noopener">
      <div class="card-media">${media}</div>
      <div class="card-body">
        <div class="card-source">
          <span>${source}</span>
          <span class="dot"></span>
          <time>${when}</time>
        </div>
        <h2 class="card-title">${safeTitle}</h2>
        ${desc ? `<p class="card-desc">${desc}</p>` : ""}
      </div>
    </a>`;
}

const imgIconStr =
  '<svg viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'currentColor\' stroke-width=\'1.5\'><rect x=\'3\' y=\'3\' width=\'18\' height=\'18\' rx=\'2\'/><circle cx=\'9\' cy=\'9\' r=\'2\'/><path d=\'m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21\'/></svg>';

function renderArticles(articles) {
  if (!articles.length) {
    showStatus(
      "empty",
      "Sin resultados",
      "No encontramos noticias para esta búsqueda. Prueba con otros términos o cambia de categoría."
    );
    return;
  }
  els.status.hidden = true;
  els.grid.hidden = false;
  els.grid.innerHTML = articles.map(articleCard).join("");
}

/* ---------------- Estados (error/empty/apikey) ---------------- */
function showStatus(type, title, text) {
  els.grid.hidden = true;
  els.status.hidden = false;

  const icons = {
    empty:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
    error:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>',
  };

  els.status.innerHTML = `
    ${icons[type] || icons.error}
    <h2>${escapeHtml(title)}</h2>
    <p>${text}</p>
  `;
}

async function loadNews() {
  if (!state.apiKey) {
    showStatus(
      "key",
      "Añade tu API key",
      "Configura una API Key válida de GNews para comenzar."
    );
    els.pageMeta.textContent = "API key no configurada";
    return;
  }

  renderSkeletons();
  updateHeader();

  const params = new URLSearchParams({
    apikey: state.apiKey,
    lang: "es",
    max: "12",
  });

  let endpoint;

  if (state.query) {
    endpoint = "search";
    params.set("q", state.query);
    params.set("sortby", "publishedAt");
  } else {
    endpoint = "top-headlines";
    params.set("category", state.category);
    params.set("country", state.country);
  }

  try {
    const response = await fetch(
      `${GNEWS_BASE}/${endpoint}?${params.toString()}`
    );

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error(
          "Tu API key no es válida o no tiene permisos."
        );
      }

      if (response.status === 429) {
        throw new Error(
          "Has superado el límite de peticiones de GNews."
        );
      }

      throw new Error(`Error HTTP ${response.status}`);
    }

    const data = await response.json();

    if (data.errors) {
      throw new Error(data.errors.join(", "));
    }

    const articles = (data.articles || [])
      .filter(article => article.title && article.url)
      .sort(
        (a, b) =>
          new Date(b.publishedAt) -
          new Date(a.publishedAt)
      );

    renderArticles(articles);

    els.pageMeta.textContent = state.query
      ? `${articles.length} resultados para "${state.query}"`
      : `${articles.length} titulares · ${new Date().toLocaleDateString(
          "es",
          {
            weekday: "long",
            day: "numeric",
            month: "long",
          }
        )}`;
  } catch (error) {
    const message = error.message || "Error desconocido";

    if (
      message.includes("API key") ||
      message.includes("permisos")
    ) {
      showStatus("key", "API key inválida", message);
      els.pageMeta.textContent = "Error de autenticación";
      return;
    }

    showStatus(
      "error",
      "No se pudieron cargar las noticias",
      message
    );

    els.pageMeta.textContent = "Error";
    console.error("GNews Error:", error);
  }
}

function updateHeader() {
  if (state.query) {
    els.pageTitle.textContent = "Resultados de búsqueda";
    return;
  }
  const cat = CATEGORIES.find((c) => c.id === state.category) || CATEGORIES[0];
  els.pageTitle.textContent = cat.label;
}

const doSearch = debounce((value) => {
  state.query = value.trim();
  els.searchClear.hidden = !state.query;
  loadNews();
}, 450);

els.searchInput.addEventListener("input", (e) => doSearch(e.target.value));
els.searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  state.query = els.searchInput.value.trim();
  els.searchClear.hidden = !state.query;
  loadNews();
});
els.searchClear.addEventListener("click", () => {
  els.searchInput.value = "";
  state.query = "";
  els.searchClear.hidden = true;
  els.searchInput.focus();
  loadNews();
});

function init() {
  applyTheme(state.theme);
  updateThemeToggle();
  renderCategories();
  renderCountryMenu();
  updateCountryTrigger();
  loadNews();
}

init();
