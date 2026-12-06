// Header
const header = `
    <header>
        <a href="index.html">
            <img class="header-logo" src="images/logo.png" alt="Thal Tools">
        </a>

        <nav aria-label="Main navigation">
            <a href="/index.html">Home</a>
            <a href="/about.html">About</a>
        </nav>
    </header>
                `;

const headerPlace = document.getElementById("header");

if (headerPlace) {
  headerPlace.innerHTML = header;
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
