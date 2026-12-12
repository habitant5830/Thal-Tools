// Header
const header = `
  <header>
    <a href="/index.html">
      <img class="header-logo" src="/images/logo.png" alt="Thal Tools">
    </a>

    <nav aria-label="Main navigation">
      <a href="/index.html">Home</a>
      <a href="/about.html">About</a>

      <button
        type="button"
        class="theme-toggle"
        id="themeToggle"
        aria-label="Switch to dark theme"
        title="Switch to dark theme"
      >
        <span id="themeToggleIcon" aria-hidden="true">☾</span>
      </button>
    </nav>
  </header>
`;

const headerPlace = document.getElementById("header");

if (headerPlace) {
  headerPlace.innerHTML = header;

  const themeToggle = document.getElementById("themeToggle");
  const themeToggleIcon = document.getElementById("themeToggleIcon");

  function updateThemeButton() {
    const isDark = document.documentElement.dataset.theme === "dark";

    themeToggleIcon.textContent = isDark ? "☀" : "☾";

    const label = isDark ? "Switch to light theme" : "Switch to dark theme";

    themeToggle.setAttribute("aria-label", label);
    themeToggle.setAttribute("title", label);
  }

  updateThemeButton();

  themeToggle.addEventListener("click", () => {
    const isDark = document.documentElement.dataset.theme === "dark";
    const nextTheme = isDark ? "light" : "dark";

    document.documentElement.dataset.theme = nextTheme;
    localStorage.setItem("thal-theme", nextTheme);

    updateThemeButton();
  });
}

// Footer
const footer = `
  <footer>
    <a href="/privacy.html">Privacy Policy</a>
    <p>© 2026 Thal Tools. All rights reserved.</p>
  </footer>
`;

const footerPlace = document.getElementById("footer");

if (footerPlace) {
  footerPlace.innerHTML = footer;
}
