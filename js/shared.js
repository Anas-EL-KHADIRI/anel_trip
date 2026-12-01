/* ==========================================================================
   ANEL TRIPS — Shared State, Auth, Bookings, Bookmarks, Subscribe & UI
   Works identically over file:// and http:// using localStorage
   ANEL TRIPS — Full-Stack API Client, Shared UI, Checkout & Payment Modal
   Talks to the FastAPI + SQLite backend (/api/*) with session cookies + JWT/token
   ========================================================================== */

(function () {
  const KEYS = {
    USERS: "anel_users_v1",
    SESSION: "anel_session_v1",
    BOOKINGS: "anel_bookings_v1",
    SAVED: "anel_saved_v1",
    SUBSCRIBER: "anel_subscriber_v1"
  const TOKEN_KEY = "anel_auth_token_v2";
  const SUB_KEY = "anel_subscribed_v2";

  // Automatically use same origin when served by FastAPI, fallback to localhost:8000
  const API_BASE =
    window.location.protocol === "http:" || window.location.protocol === "https:"
      ? ""
      : "http://127.0.0.1:8000";

  const state = {
    user: null,
    savedSlugs: [],
    bookings: [],
    backendOnline: true,
    health: null
  };

  function readJSON(key, fallback) {
  function getToken() {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
      return localStorage.getItem(TOKEN_KEY) || "";
    } catch {
      return fallback;
      return "";
    }
  }

  function writeJSON(key, value) {
  function setToken(token) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.warn("Storage write failed:", e);
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {}
  }

  function escapeHTML(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function apiFetch(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const token = getToken();
    if (token && !headers["Authorization"]) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    let resp;
    try {
      resp = await fetch(API_BASE + path, {
        ...options,
        headers,
        credentials: "include"
      });
    } catch {
      state.backendOnline = false;
      throw new Error(
        "Cannot reach the ANEL Trips backend server. Run start.bat and open http://localhost:8000"
      );
    }

    state.backendOnline = true;
    const isJSON = (resp.headers.get("content-type") || "").includes("application/json");
    const data = isJSON ? await resp.json() : null;

    if (!resp.ok) {
      const msg =
        (data && (data.detail || data.message || data.error)) ||
        `Request failed (${resp.status})`;
      throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
    }
    return data;
  }

  /* ---- Toast System ---- */
  function ensureToastStack() {
    let stack = document.getElementById("anel-toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.id = "anel-toast-stack";
      stack.className = "toast-stack";
      document.body.appendChild(stack);
    }
    return stack;
  }

  function showToast(message, type = "info") {
    const stack = ensureToastStack();
    const toast = document.createElement("div");
    toast.className = `anel-toast ${type}`;
    const icon =
      type === "success"
        ? "fa-circle-check"
        : type === "error"
        ? "fa-circle-exclamation"
        : "fa-compass";
    toast.innerHTML = `<i class="fa-solid ${icon}"></i><span>${escapeHTML(message)}</span>`;
    stack.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateX(20px)";
      toast.style.transition = "all 0.25s ease";
      setTimeout(() => toast.remove(), 260);
    }, 3400);
    }, 3800);
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  /* ---- Session Hydration ---- */
  async function refreshSession() {
    try {
      const [meData, healthData] = await Promise.all([
        apiFetch("/api/auth/me"),
        apiFetch("/api/health").catch(() => null)
      ]);
      state.user = meData.authenticated ? meData.user : null;
      state.savedSlugs = meData.saved_slugs || [];
      state.bookings = meData.bookings || [];
      state.health = healthData;
    } catch {
      state.user = null;
      state.savedSlugs = [];
      state.bookings = [];
    }
    renderHeaderActions();
    document.dispatchEvent(new CustomEvent("anel:sessionReady", { detail: state }));
    return state;
  }

  /* ---- Auth Helpers ---- */
  function getUsers() {
    return readJSON(KEYS.USERS, []);
  /* ---- Auth API ---- */
  async function registerUser({ fullName, username, email, password }) {
    const data = await apiFetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        full_name: fullName,
        username,
        email: email || null,
        password
      })
    });
    if (data.token) setToken(data.token);
    await refreshSession();
    return data;
  }

  function getSession() {
    return readJSON(KEYS.SESSION, null);
  async function loginUser({ username, password }) {
    const data = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password })
    });
    if (data.token) setToken(data.token);
    await refreshSession();
    return data;
  }

  function setSession(user) {
    writeJSON(KEYS.SESSION, user);
  async function loginDemo() {
    return loginUser({ username: "explorer", password: "explorer123" });
  }

  function clearSession() {
    localStorage.removeItem(KEYS.SESSION);
  async function logoutUser() {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch {}
    setToken("");
    state.user = null;
    state.savedSlugs = [];
    state.bookings = [];
    renderHeaderActions();
    document.dispatchEvent(new CustomEvent("anel:sessionReady", { detail: state }));
  }

  function registerUser({ fullName, username, password }) {
    const users = getUsers();
    const normalized = username.trim().toLowerCase();
    if (users.some((u) => u.username.toLowerCase() === normalized)) {
      return { ok: false, error: "That username is already registered." };
    }
    const newUser = {
      id: "u_" + Date.now(),
      fullName: fullName.trim(),
      username: username.trim(),
      password,
      createdAt: new Date().toISOString()
    };
    users.push(newUser);
    writeJSON(KEYS.USERS, users);
    setSession({ id: newUser.id, fullName: newUser.fullName, username: newUser.username });
    return { ok: true, user: newUser };
  async function resetPassword({ username, newPassword }) {
    return apiFetch("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ username, new_password: newPassword })
    });
  }

  function loginUser({ username, password }) {
    const users = getUsers();
    const normalized = username.trim().toLowerCase();
    const match = users.find(
      (u) => u.username.toLowerCase() === normalized && u.password === password
    );
    if (!match) {
      return { ok: false, error: "Invalid username or password." };
    }
    setSession({ id: match.id, fullName: match.fullName, username: match.username });
    return { ok: true, user: match };
  }

  function loginDemo() {
    const demo = { id: "demo_traveler", fullName: "Anas Explorer", username: "explorer" };
    setSession(demo);
    return demo;
  }

  /* ---- Saved Destinations ---- */
  /* ---- Saved Destinations API ---- */
  function getSavedSlugs() {
    return readJSON(KEYS.SAVED, []);
    return state.savedSlugs;
  }

  function toggleSaved(slug) {
    const list = getSavedSlugs();
    const idx = list.indexOf(slug);
    let saved;
    if (idx >= 0) {
      list.splice(idx, 1);
      saved = false;
    } else {
      list.push(slug);
      saved = true;
  async function toggleSaved(slug) {
    if (!state.user) {
      showToast("Please log in to save destinations to your account.", "info");
      setTimeout(() => {
        window.location.href = "login.html";
      }, 900);
      return null;
    }
    writeJSON(KEYS.SAVED, list);
    const data = await apiFetch(`/api/saved/${encodeURIComponent(slug)}/toggle`, {
      method: "POST"
    });
    state.savedSlugs = data.saved_slugs || [];
    renderHeaderActions();
    return saved;
    document.dispatchEvent(new CustomEvent("anel:savedChanged"));
    return data.saved;
  }

  /* ---- Bookings ---- */
  /* ---- Bookings API ---- */
  function getBookings() {
    return readJSON(KEYS.BOOKINGS, []);
    return state.bookings;
  }

  function addBooking(booking) {
    const bookings = getBookings();
    const record = {
      ref: "ANEL-" + Math.random().toString(36).substring(2, 7).toUpperCase(),
      createdAt: new Date().toISOString(),
      ...booking
    };
    bookings.unshift(record);
    writeJSON(KEYS.BOOKINGS, bookings);
    renderHeaderActions();
    return record;
  async function cancelBooking(ref) {
    const data = await apiFetch(`/api/bookings/${encodeURIComponent(ref)}/cancel`, {
      method: "POST"
    });
    await refreshSession();
    return data;
  }

  function cancelBooking(ref) {
    const next = getBookings().filter((b) => b.ref !== ref);
    writeJSON(KEYS.BOOKINGS, next);
    renderHeaderActions();
  }

  /* ---- Newsletter Subscriber ---- */
  /* ---- Newsletter API ---- */
  function getSubscriber() {
    return readJSON(KEYS.SUBSCRIBER, null);
    try {
      const raw = localStorage.getItem(SUB_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveSubscriber(email, interest) {
    const sub = { email: email.trim(), interest, subscribedAt: new Date().toISOString() };
    writeJSON(KEYS.SUBSCRIBER, sub);
    return sub;
  async function subscribeNewsletter(email, interest) {
    const data = await apiFetch("/api/subscribe", {
      method: "POST",
      body: JSON.stringify({ email, interest })
    });
    try {
      localStorage.setItem(SUB_KEY, JSON.stringify({ email, interest }));
    } catch {}
    return data;
  }

  /* ---- Shared Header Rendering ---- */
  function renderHeader(activePage) {
    const host = document.getElementById("site-header-host");
    if (!host) return;

    host.innerHTML = `
      <header class="site-header" id="siteHeader">
        <a href="index.html" class="brand">
          <img src="assets/logo.jpg" alt="ANEL Trips Logo">
          <div class="brand-text">
            <span class="brand-name">ANEL <span>TRIPS</span></span>
            <span class="brand-sub">World Cultural Explorer</span>
          </div>
        </a>

        <nav class="nav-links" id="navLinks">
          <a href="index.html" class="${activePage === "home" ? "active" : ""}">Home</a>
          <a href="index.html#destinations" class="${activePage === "country" ? "active" : ""}">Destinations</a>
          <a href="contacts.html" class="${activePage === "contacts" ? "active" : ""}">Contacts</a>
          <a href="about-us.html" class="${activePage === "about" ? "active" : ""}">About Us</a>
          <a href="admin.html" id="navAdminLink" class="${activePage === "admin" ? "active" : ""}" style="display:none;">Admin</a>
        </nav>

        <div class="header-actions" id="headerActions"></div>
      </header>
    `;

    renderHeaderActions();

    window.addEventListener(
      "scroll",
      () => {
        const hdr = document.getElementById("siteHeader");
        if (hdr) hdr.classList.toggle("scrolled", window.scrollY > 30);
      },
      { passive: true }
    );
  }

  function renderHeaderActions() {
    const actions = document.getElementById("headerActions");
    if (!actions) return;

    const session = getSession();
    const bookings = getBookings();
    const saved = getSavedSlugs();
    const tripCount = bookings.length + saved.length;
    const user = state.user;
    const navAdmin = document.getElementById("navAdminLink");
    if (navAdmin) {
      navAdmin.style.display = user && user.role === "admin" ? "" : "none";
    }

    const activeBookings = state.bookings.filter((b) => b.status === "confirmed");
    const tripCount = activeBookings.length + state.savedSlugs.length;

    const tripsBtn = `
      <button type="button" class="btn-icon-pill hide-mobile" id="openTripsBtn" title="My Trips & Bookings">
        <i class="fa-solid fa-suitcase-rolling"></i>
        <span>My Trips</span>
        ${tripCount > 0 ? `<span class="pill-badge">${tripCount}</span>` : ""}
      </button>
    `;

    let authHTML;
    if (session) {
      const initials = (session.fullName || session.username || "AT")
    if (user) {
      const initials = (user.full_name || user.username || "AT")
        .split(/\s+/)
        .map((p) => p[0])
        .join("")
        .slice(0, 2);
      authHTML = `
        <div class="user-menu">
          <button type="button" class="user-avatar-btn" id="userMenuToggle">
            <span class="user-initials">${escapeHTML(initials)}</span>
            <span class="hide-mobile">${escapeHTML(session.username)}</span>
            <span class="hide-mobile">${escapeHTML(user.username)}</span>
            <i class="fa-solid fa-chevron-down" style="font-size:0.7rem;opacity:0.7"></i>
          </button>
          <div class="user-dropdown" id="userDropdown">
            <div class="user-dropdown-header">
              <strong>${escapeHTML(session.fullName)}</strong>
              <small>@${escapeHTML(session.username)}</small>
              <strong>${escapeHTML(user.full_name)}</strong>
              <small>@${escapeHTML(user.username)} ${user.role === "admin" ? "· Admin" : ""}</small>
            </div>
            ${
              user.role === "admin"
                ? `<button type="button" id="dropdownAdminBtn"><i class="fa-solid fa-shield-halved" style="color:var(--accent)"></i> Admin Dashboard</button>`
                : ""
            }
            <button type="button" id="dropdownTripsBtn">
              <i class="fa-solid fa-ticket"></i> My Bookings (${bookings.length})
              <i class="fa-solid fa-ticket"></i> My Bookings (${state.bookings.length})
            </button>
            <button type="button" id="dropdownSavedBtn">
              <i class="fa-solid fa-heart"></i> Saved Destinations (${saved.length})
              <i class="fa-solid fa-heart"></i> Saved Destinations (${state.savedSlugs.length})
            </button>
            <button type="button" class="logout-btn" id="logoutBtn">
              <i class="fa-solid fa-right-from-bracket"></i> Log Out
            </button>
          </div>
        </div>
      `;
    } else {
      authHTML = `
        <a href="login.html" class="btn-nav-primary">
          <i class="fa-solid fa-user"></i> Log In
        </a>
      `;
    }

    actions.innerHTML = `
      ${tripsBtn}
      ${authHTML}
      <button type="button" class="menu-toggle" id="mobileMenuToggle" aria-label="Toggle Menu">
        <i class="fa-solid fa-bars"></i>
      </button>
    `;

    const tripsTrigger = document.getElementById("openTripsBtn");
    if (tripsTrigger) tripsTrigger.addEventListener("click", () => openTripsModal("bookings"));
    document.getElementById("openTripsBtn")?.addEventListener("click", () => openTripsModal("bookings"));
    document.getElementById("mobileMenuToggle")?.addEventListener("click", () => {
      document.getElementById("navLinks")?.classList.toggle("mobile-open");
    });

    const menuToggle = document.getElementById("mobileMenuToggle");
    if (menuToggle) {
      menuToggle.addEventListener("click", () => {
        document.getElementById("navLinks")?.classList.toggle("mobile-open");
      });
    }

    const userToggle = document.getElementById("userMenuToggle");
    const dropdown = document.getElementById("userDropdown");
    if (userToggle && dropdown) {
      userToggle.addEventListener("click", (e) => {
        e.stopPropagation();
        dropdown.classList.toggle("open");
      });
      document.addEventListener("click", () => dropdown.classList.remove("open"));
    }

    document.getElementById("dropdownAdminBtn")?.addEventListener("click", () => {
      window.location.href = "admin.html";
    });
    document.getElementById("dropdownTripsBtn")?.addEventListener("click", () => openTripsModal("bookings"));
    document.getElementById("dropdownSavedBtn")?.addEventListener("click", () => openTripsModal("saved"));
    document.getElementById("logoutBtn")?.addEventListener("click", () => {
      clearSession();
      renderHeaderActions();
    document.getElementById("logoutBtn")?.addEventListener("click", async () => {
      await logoutUser();
      showToast("You have been logged out.", "info");
    });
  }

  /* ---- Shared Subscribe Modal ---- */
  function openSubscribeModal(preselectCountry) {
    let backdrop = document.getElementById("anelSubscribeModal");
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.id = "anelSubscribeModal";
      backdrop.className = "anel-modal-backdrop";
      document.body.appendChild(backdrop);
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.classList.remove("open");
      });
    }

    const existing = getSubscriber();
    const countries = window.ANEL_COUNTRIES || [];
    const options = countries
      .map(
        (c) =>
          `<option value="${c.name}" ${
            c.slug === preselectCountry ? "selected" : ""
          }>${c.name}</option>`
      )
      .join("");

    backdrop.innerHTML = `
      <div class="anel-modal">
        <button type="button" class="anel-modal-close" aria-label="Close">&times;</button>
        <span class="modal-kicker">ANEL TRIPS NEWSLETTER</span>
        <h2>Subscribe for Travel Drops</h2>
        <p class="modal-desc">
          Get curated cultural guides, seasonal flight deals, and new destination stories directly from Anas.
          Saved directly to our database with instant welcome email delivery.
        </p>
        <form id="subscribeForm">
          <div class="form-group">
            <label for="subEmail">Email Address</label>
            <input type="email" id="subEmail" required placeholder="traveler@example.com" value="${
              existing ? escapeHTML(existing.email) : ""
              existing ? escapeHTML(existing.email) : state.user?.email ? escapeHTML(state.user.email) : ""
            }">
          </div>
          <div class="form-group">
            <label for="subInterest">Dream Destination</label>
            <select id="subInterest">
              <option value="All Destinations">All 13 Destinations</option>
              ${options}
            </select>
          </div>
          <button type="submit" class="btn-full">
          <button type="submit" class="btn-full" id="subSubmitBtn">
            <i class="fa-solid fa-paper-plane"></i> ${existing ? "Update Subscription" : "Subscribe Now"}
          </button>
        </form>
      </div>
    `;

    backdrop.querySelector(".anel-modal-close").onclick = () => backdrop.classList.remove("open");
    backdrop.querySelector("#subscribeForm").onsubmit = (e) => {
    backdrop.querySelector("#subscribeForm").onsubmit = async (e) => {
      e.preventDefault();
      const email = backdrop.querySelector("#subEmail").value;
      const btn = backdrop.querySelector("#subSubmitBtn");
      const email = backdrop.querySelector("#subEmail").value.trim();
      const interest = backdrop.querySelector("#subInterest").value;
      saveSubscriber(email, interest);
      backdrop.classList.remove("open");
      showToast(`Subscribed ${email} for ${interest} updates!`, "success");
      document.dispatchEvent(new CustomEvent("anel:subscribed"));
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Subscribing...';
      try {
        const res = await subscribeNewsletter(email, interest);
        backdrop.classList.remove("open");
        showToast(
          `Subscribed ${email} for ${interest}! (${res.delivery?.mode === "smtp" ? "Welcome email sent" : "Saved to DB & outbox"})`,
          "success"
        );
        document.dispatchEvent(new CustomEvent("anel:subscribed"));
      } catch (err) {
        showToast(err.message, "error");
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Subscribe Now';
      }
    };

    backdrop.classList.add("open");
  }

  /* ---- Shared My Trips & Saved Destinations Modal ---- */
  function openTripsModal(initialTab = "bookings") {
    let backdrop = document.getElementById("anelTripsModal");
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.id = "anelTripsModal";
      backdrop.className = "anel-modal-backdrop";
      document.body.appendChild(backdrop);
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.classList.remove("open");
      });
    }

    function renderContent(tab) {
      const bookings = getBookings();
      const savedSlugs = getSavedSlugs();
      if (!state.user) {
        backdrop.innerHTML = `
          <div class="anel-modal" style="text-align:center;">
            <button type="button" class="anel-modal-close" aria-label="Close">&times;</button>
            <span class="modal-kicker">TRAVELER PASSPORT</span>
            <h2>Sign In to View Your Trips</h2>
            <p class="modal-desc">Your bookings, receipts, and saved destinations are stored securely in your ANEL Trips account.</p>
            <a href="login.html" class="btn-full" style="display:inline-block;text-align:center;">Log In / Demo Explorer</a>
          </div>
        `;
        backdrop.querySelector(".anel-modal-close").onclick = () => backdrop.classList.remove("open");
        return;
      }

      const bookings = state.bookings;
      const savedSlugs = state.savedSlugs;
      const countries = window.ANEL_COUNTRIES || [];

      const bookingsHTML =
        bookings.length === 0
          ? `<div class="empty-state"><i class="fa-solid fa-plane-departure" style="font-size:1.8rem;margin-bottom:8px;display:block;color:var(--accent)"></i>No tickets booked yet. Open any country guide and click <strong>Buy Ticket</strong>!</div>`
          : `<div class="saved-list">
              ${bookings
                .map(
                  (b) => `
                <div class="saved-item">
                  <div class="saved-item-info">
                    <strong>${escapeHTML(b.countryName)} · ${escapeHTML(b.cabin)}</strong>
                    <small>Ref: ${escapeHTML(b.ref)} · ${escapeHTML(b.departDate)} → ${escapeHTML(b.returnDate)}</small>
                    <small>${b.travelers} traveler(s) · Total: $${Number(b.totalPrice).toLocaleString()}</small>
                    <strong>${escapeHTML(b.country_name)} · ${escapeHTML(b.cabin_class)}</strong>
                    <small>Ref: ${escapeHTML(b.booking_ref)} · ${escapeHTML(b.depart_date)} → ${escapeHTML(b.return_date)}</small>
                    <small>
                      $${Number(b.total_price).toLocaleString()} · ${escapeHTML(b.card_brand || "Card")} •••• ${escapeHTML(b.card_last4 || "4242")}
                      · <span style="color:${b.status === "confirmed" ? "var(--success)" : "#ff8a8a"};font-weight:600;text-transform:uppercase;">${escapeHTML(b.status)} (${escapeHTML(b.payment_status)})</span>
                    </small>
                  </div>
                  <div class="saved-item-actions">
                    <a href="country.html?c=${encodeURIComponent(b.countrySlug)}" class="btn-mini">Guide</a>
                    <button type="button" class="btn-mini danger" data-cancel-ref="${escapeHTML(b.ref)}">Cancel</button>
                    <a href="country.html?c=${encodeURIComponent(b.country_slug)}" class="btn-mini">Guide</a>
                    ${
                      b.status === "confirmed"
                        ? `<button type="button" class="btn-mini danger" data-cancel-ref="${escapeHTML(b.booking_ref)}">Cancel &amp; Refund</button>`
                        : ""
                    }
                  </div>
                </div>
              `
                )
                .join("")}
            </div>`;

      const savedHTML =
        savedSlugs.length === 0
          ? `<div class="empty-state"><i class="fa-regular fa-heart" style="font-size:1.8rem;margin-bottom:8px;display:block;color:var(--accent)"></i>No saved destinations yet. Tap the heart icon on any country card to save it here.</div>`
          ? `<div class="empty-state"><i class="fa-regular fa-heart" style="font-size:1.8rem;margin-bottom:8px;display:block;color:var(--accent)"></i>No saved destinations yet. Tap the heart icon on any country card to save it to your account.</div>`
          : `<div class="saved-list">
              ${savedSlugs
                .map((slug) => {
                  const c = countries.find((x) => x.slug === slug);
                  if (!c) return "";
                  return `
                    <div class="saved-item">
                      <div class="saved-item-info">
                        <strong>${escapeHTML(c.name)}</strong>
                        <small>${escapeHTML(c.region)} · Capital: ${escapeHTML(c.capital)}</small>
                      </div>
                      <div class="saved-item-actions">
                        <a href="country.html?c=${encodeURIComponent(c.slug)}" class="btn-mini">Explore</a>
                        <button type="button" class="btn-mini danger" data-remove-saved="${escapeHTML(c.slug)}">Remove</button>
                      </div>
                    </div>
                  `;
                })
                .join("")}
            </div>`;

      backdrop.innerHTML = `
        <div class="anel-modal">
          <button type="button" class="anel-modal-close" aria-label="Close">&times;</button>
          <span class="modal-kicker">TRAVELER PASSPORT</span>
          <span class="modal-kicker">TRAVELER PASSPORT · DATABASE SYNCED</span>
          <h2>My ANEL Trips</h2>
          <div style="display:flex;gap:8px;margin:14px 0 10px;">
            <button type="button" class="btn-mini" id="tabBookings" style="${
              tab === "bookings" ? "background:var(--accent);border-color:var(--accent);" : ""
            }">Bookings (${bookings.length})</button>
            <button type="button" class="btn-mini" id="tabSaved" style="${
              tab === "saved" ? "background:var(--accent);border-color:var(--accent);" : ""
            }">Saved (${savedSlugs.length})</button>
          </div>
          ${tab === "bookings" ? bookingsHTML : savedHTML}
        </div>
      `;

      backdrop.querySelector(".anel-modal-close").onclick = () => backdrop.classList.remove("open");
      backdrop.querySelector("#tabBookings").onclick = () => renderContent("bookings");
      backdrop.querySelector("#tabSaved").onclick = () => renderContent("saved");

      backdrop.querySelectorAll("[data-cancel-ref]").forEach((btn) => {
        btn.onclick = () => {
          cancelBooking(btn.dataset.cancelRef);
          showToast("Booking cancelled.", "info");
          renderContent("bookings");
        btn.onclick = async () => {
          btn.disabled = true;
          try {
            await cancelBooking(btn.dataset.cancelRef);
            showToast("Booking cancelled & payment refunded.", "info");
            renderContent("bookings");
          } catch (err) {
            showToast(err.message, "error");
            btn.disabled = false;
          }
        };
      });

      backdrop.querySelectorAll("[data-remove-saved]").forEach((btn) => {
        btn.onclick = () => {
          toggleSaved(btn.dataset.removeSaved);
        btn.onclick = async () => {
          await toggleSaved(btn.dataset.removeSaved);
          renderContent("saved");
          document.dispatchEvent(new CustomEvent("anel:savedChanged"));
        };
      });
    }

    renderContent(initialTab);
    backdrop.classList.add("open");
  }

  /* ---- Shared Ticket Booking Modal ---- */
  /* ---- Card Formatting & Brand Helpers ---- */
  function detectCardBrand(num) {
    const d = num.replace(/\D/g, "");
    if (d.startsWith("4")) return "Visa";
    if (/^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/.test(d)) return "Mastercard";
    if (/^3[47]/.test(d)) return "Amex";
    if (/^(6011|65)/.test(d)) return "Discover";
    return "Card";
  }

  function formatCardNumber(val) {
    return val
      .replace(/\D/g, "")
      .slice(0, 16)
      .replace(/(.{4})/g, "$1 ")
      .trim();
  }

  function formatExpiry(val) {
    const digits = val.replace(/\D/g, "").slice(0, 4);
    if (digits.length >= 3) return digits.slice(0, 2) + "/" + digits.slice(2);
    return digits;
  }

  /* ---- 2-Step Ticket Booking & Real Server Payment Checkout Modal ---- */
  function openBookingModal(country) {
    if (!country) return;
    let backdrop = document.getElementById("anelBookingModal");
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.id = "anelBookingModal";
      backdrop.className = "anel-modal-backdrop";
      document.body.appendChild(backdrop);
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.classList.remove("open");
      });
    }

    const session = getSession();
    const user = state.user;
    const today = new Date();
    const departDefault = new Date(today.getTime() + 14 * 86400000).toISOString().split("T")[0];
    const returnDefault = new Date(today.getTime() + 21 * 86400000).toISOString().split("T")[0];

    const multipliers = { Economy: 1, Business: 1.85, "First Class": 2.9 };
    const stripeActive = state.health && state.health.payment_mode === "stripe";

    backdrop.innerHTML = `
      <div class="anel-modal">
        <button type="button" class="anel-modal-close" aria-label="Close">&times;</button>
        <span class="modal-kicker">ANEL TRIPS BOOKING</span>
        <h2>Fly to ${escapeHTML(country.name)}</h2>
        <p class="modal-desc">
          Capital: ${escapeHTML(country.capital)} · Best season: ${escapeHTML(country.bestTime)}
        </p>
        <form id="bookingForm">
          <div class="form-group">
            <label for="bkName">Passenger Full Name</label>
            <input type="text" id="bkName" required placeholder="Your full name" value="${
              session ? escapeHTML(session.fullName) : ""
            }">
          </div>
          <div class="form-row">
            <div class="form-group">
              <label for="bkDepart">Departure Date</label>
              <input type="date" id="bkDepart" required value="${departDefault}">
    const draft = {
      passenger_name: user ? user.full_name : "",
      passenger_email: user && user.email ? user.email : "",
      depart_date: departDefault,
      return_date: returnDefault,
      travelers: 1,
      cabin_class: "Economy"
    };

    function calcTotal() {
      return Math.round(country.flightPrice * draft.travelers * (multipliers[draft.cabin_class] || 1));
    }

    function renderStep1() {
      backdrop.innerHTML = `
        <div class="anel-modal">
          <button type="button" class="anel-modal-close" aria-label="Close">&times;</button>
          <span class="modal-kicker">STEP 1 OF 2 · FLIGHT DETAILS</span>
          <h2>Fly to ${escapeHTML(country.name)}</h2>
          <p class="modal-desc">
            Capital: ${escapeHTML(country.capital)} · Best season: ${escapeHTML(country.bestTime)}
          </p>
          <form id="bookingStep1Form">
            <div class="form-row">
              <div class="form-group">
                <label for="bkName">Passenger Full Name</label>
                <input type="text" id="bkName" required placeholder="Full name" value="${escapeHTML(draft.passenger_name)}">
              </div>
              <div class="form-group">
                <label for="bkEmail">Email (for E-Ticket)</label>
                <input type="email" id="bkEmail" required placeholder="you@example.com" value="${escapeHTML(draft.passenger_email)}">
              </div>
            </div>
            <div class="form-group">
              <label for="bkReturn">Return Date</label>
              <input type="date" id="bkReturn" required value="${returnDefault}">
            <div class="form-row">
              <div class="form-group">
                <label for="bkDepart">Departure Date</label>
                <input type="date" id="bkDepart" required value="${draft.depart_date}">
              </div>
              <div class="form-group">
                <label for="bkReturn">Return Date</label>
                <input type="date" id="bkReturn" required value="${draft.return_date}">
              </div>
            </div>
          </div>
          <div class="form-row">
            <div class="form-row">
              <div class="form-group">
                <label for="bkTravelers">Travelers</label>
                <select id="bkTravelers">
                  ${[1, 2, 3, 4]
                    .map(
                      (n) =>
                        `<option value="${n}" ${draft.travelers === n ? "selected" : ""}>${n} Traveler${n > 1 ? "s" : ""}</option>`
                    )
                    .join("")}
                </select>
              </div>
              <div class="form-group">
                <label for="bkCabin">Cabin Class</label>
                <select id="bkCabin">
                  <option value="Economy" ${draft.cabin_class === "Economy" ? "selected" : ""}>Economy</option>
                  <option value="Business" ${draft.cabin_class === "Business" ? "selected" : ""}>Business (1.85x)</option>
                  <option value="First Class" ${draft.cabin_class === "First Class" ? "selected" : ""}>First Class (2.9x)</option>
                </select>
              </div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-radius:14px;background:rgba(241,104,58,0.12);border:1px solid rgba(241,104,58,0.3);margin:14px 0;">
              <div>
                <small style="color:var(--text-muted);display:block;font-size:0.75rem;">Round-Trip Total (Server Verified)</small>
                <strong id="bkPriceDisplay" style="font-size:1.35rem;color:#fff;">$${calcTotal().toLocaleString()}</strong>
              </div>
              <span style="font-size:0.78rem;color:var(--accent);font-weight:600;"><i class="fa-solid fa-lock"></i> Secure Checkout</span>
            </div>
            <button type="submit" class="btn-full">
              Continue to Payment <i class="fa-solid fa-arrow-right"></i>
            </button>
          </form>
        </div>
      `;

      const travEl = backdrop.querySelector("#bkTravelers");
      const cabinEl = backdrop.querySelector("#bkCabin");
      const priceEl = backdrop.querySelector("#bkPriceDisplay");

      const updatePrice = () => {
        draft.travelers = Number(travEl.value) || 1;
        draft.cabin_class = cabinEl.value;
        priceEl.textContent = "$" + calcTotal().toLocaleString();
      };
      travEl.onchange = updatePrice;
      cabinEl.onchange = updatePrice;

      backdrop.querySelector(".anel-modal-close").onclick = () => backdrop.classList.remove("open");
      backdrop.querySelector("#bookingStep1Form").onsubmit = (e) => {
        e.preventDefault();
        draft.passenger_name = backdrop.querySelector("#bkName").value.trim();
        draft.passenger_email = backdrop.querySelector("#bkEmail").value.trim();
        draft.depart_date = backdrop.querySelector("#bkDepart").value;
        draft.return_date = backdrop.querySelector("#bkReturn").value;
        updatePrice();

        if (draft.return_date < draft.depart_date) {
          showToast("Return date must be on or after departure date.", "error");
          return;
        }
        renderStep2();
      };
    }

    function renderStep2() {
      const total = calcTotal();
      backdrop.innerHTML = `
        <div class="anel-modal">
          <button type="button" class="anel-modal-close" aria-label="Close">&times;</button>
          <span class="modal-kicker">STEP 2 OF 2 · SECURE PAYMENT</span>
          <h2>Pay $${total.toLocaleString()}</h2>
          <p class="modal-desc">
            ${escapeHTML(country.name)} · ${escapeHTML(draft.cabin_class)} · ${draft.travelers} traveler(s) · ${escapeHTML(draft.depart_date)} → ${escapeHTML(draft.return_date)}
          </p>

          <form id="bookingPayForm">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <span id="cardBrandBadge" style="font-size:0.78rem;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,0.1);color:#fff;font-weight:600;">
                <i class="fa-regular fa-credit-card"></i> Card Payment
              </span>
              <button type="button" id="fillTestCardBtn" class="btn-mini" style="font-size:0.74rem;">
                <i class="fa-solid fa-wand-magic-sparkles"></i> Fill Test Visa Card
              </button>
            </div>

            <div class="form-group">
              <label for="bkTravelers">Travelers</label>
              <select id="bkTravelers">
                <option value="1">1 Traveler</option>
                <option value="2">2 Travelers</option>
                <option value="3">3 Travelers</option>
                <option value="4">4 Travelers</option>
              </select>
              <label for="cardHolder">Cardholder Name</label>
              <input type="text" id="cardHolder" required placeholder="Name on card" value="${escapeHTML(draft.passenger_name)}">
            </div>

            <div class="form-group">
              <label for="bkCabin">Cabin Class</label>
              <select id="bkCabin">
                <option value="Economy">Economy</option>
                <option value="Business">Business (1.85x)</option>
                <option value="First Class">First Class (2.9x)</option>
              </select>
              <label for="cardNumber">Card Number (Luhn Validated)</label>
              <input type="text" id="cardNumber" required inputmode="numeric" maxlength="19" placeholder="4242 4242 4242 4242">
            </div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-radius:14px;background:rgba(241,104,58,0.12);border:1px solid rgba(241,104,58,0.3);margin:14px 0;">
            <div>
              <small style="color:var(--text-muted);display:block;font-size:0.75rem;">Estimated Round-Trip Total</small>
              <strong id="bkPriceDisplay" style="font-size:1.35rem;color:#fff;">$${country.flightPrice.toLocaleString()}</strong>

            <div class="form-row">
              <div class="form-group">
                <label for="cardExpiry">Expiry (MM/YY)</label>
                <input type="text" id="cardExpiry" required inputmode="numeric" maxlength="5" placeholder="12/28">
              </div>
              <div class="form-group">
                <label for="cardCvv">CVV</label>
                <input type="password" id="cardCvv" required inputmode="numeric" maxlength="4" placeholder="424">
              </div>
            </div>
            <span style="font-size:0.78rem;color:var(--accent);font-weight:600;">Instant Confirmation</span>
          </div>
          <button type="submit" class="btn-full">
            <i class="fa-solid fa-plane-up"></i> Confirm Ticket Booking
          </button>
        </form>
      </div>
    `;

    const travelersEl = backdrop.querySelector("#bkTravelers");
    const cabinEl = backdrop.querySelector("#bkCabin");
    const priceEl = backdrop.querySelector("#bkPriceDisplay");
            <div id="payErrorBox" style="display:none;padding:10px 12px;border-radius:10px;background:rgba(239,68,68,0.18);border:1px solid rgba(239,68,68,0.45);color:#ffd5d5;font-size:0.82rem;margin-bottom:10px;"></div>

    function computeTotal() {
      const count = Number(travelersEl.value) || 1;
      const mult = multipliers[cabinEl.value] || 1;
      const total = Math.round(country.flightPrice * count * mult);
      priceEl.textContent = "$" + total.toLocaleString();
      return total;
    }
            <div style="display:grid;grid-template-columns:auto 1fr;gap:10px;margin-top:8px;">
              <button type="button" id="backToStep1" class="btn-mini" style="padding:0 16px;border-radius:12px;">
                <i class="fa-solid fa-arrow-left"></i> Back
              </button>
              <button type="submit" class="btn-full" id="paySubmitBtn" style="margin-top:0;">
                <i class="fa-solid fa-lock"></i> Pay $${total.toLocaleString()} Now
              </button>
            </div>
            ${
              stripeActive
                ? `<button type="button" id="payWithStripeBtn" class="btn-mini" style="width:100%;margin-top:10px;padding:11px;border-radius:12px;border-color:#635bff;color:#c9c5ff;">
                    <i class="fa-brands fa-stripe-s"></i> Or Pay with Stripe Checkout
                  </button>`
                : ""
            }
          </form>
        </div>
      `;

    travelersEl.onchange = computeTotal;
    cabinEl.onchange = computeTotal;
      const cardNumEl = backdrop.querySelector("#cardNumber");
      const cardExpEl = backdrop.querySelector("#cardExpiry");
      const brandEl = backdrop.querySelector("#cardBrandBadge");
      const errEl = backdrop.querySelector("#payErrorBox");

    backdrop.querySelector(".anel-modal-close").onclick = () => backdrop.classList.remove("open");
    backdrop.querySelector("#bookingForm").onsubmit = (e) => {
      e.preventDefault();
      const passenger = backdrop.querySelector("#bkName").value.trim();
      const departDate = backdrop.querySelector("#bkDepart").value;
      const returnDate = backdrop.querySelector("#bkReturn").value;
      const travelers = Number(travelersEl.value);
      const cabin = cabinEl.value;
      const totalPrice = computeTotal();
      cardNumEl.addEventListener("input", () => {
        cardNumEl.value = formatCardNumber(cardNumEl.value);
        const brand = detectCardBrand(cardNumEl.value);
        brandEl.innerHTML = `<i class="fa-regular fa-credit-card"></i> ${brand}`;
      });
      cardExpEl.addEventListener("input", () => {
        cardExpEl.value = formatExpiry(cardExpEl.value);
      });

      if (returnDate < departDate) {
        showToast("Return date must be after departure date.", "error");
        return;
      backdrop.querySelector("#fillTestCardBtn").onclick = () => {
        cardNumEl.value = "4242 4242 4242 4242";
        cardExpEl.value = "12/28";
        backdrop.querySelector("#cardCvv").value = "424";
        brandEl.innerHTML = `<i class="fa-brands fa-cc-visa"></i> Visa (Test Card)`;
      };

      backdrop.querySelector(".anel-modal-close").onclick = () => backdrop.classList.remove("open");
      backdrop.querySelector("#backToStep1").onclick = renderStep1;

      async function submitCheckout(paymentMode) {
        const payBtn = backdrop.querySelector("#paySubmitBtn");
        errEl.style.display = "none";
        payBtn.disabled = true;
        payBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Processing Payment...';

        try {
          const res = await apiFetch("/api/bookings/checkout", {
            method: "POST",
            body: JSON.stringify({
              country_slug: country.slug,
              passenger_name: draft.passenger_name,
              passenger_email: draft.passenger_email,
              depart_date: draft.depart_date,
              return_date: draft.return_date,
              travelers: draft.travelers,
              cabin_class: draft.cabin_class,
              payment_mode: paymentMode,
              card_holder: backdrop.querySelector("#cardHolder").value.trim(),
              card_number: cardNumEl.value,
              card_expiry: cardExpEl.value,
              card_cvv: backdrop.querySelector("#cardCvv").value
            })
          });

          if (res.stripe_checkout_url) {
            window.location.href = res.stripe_checkout_url;
            return;
          }

          await refreshSession();
          renderReceipt(res.booking, res.email);
          showToast(`Payment approved! Ticket ${res.booking.booking_ref} issued.`, "success");
        } catch (err) {
          errEl.textContent = err.message;
          errEl.style.display = "block";
          payBtn.disabled = false;
          payBtn.innerHTML = `<i class="fa-solid fa-lock"></i> Pay $${total.toLocaleString()} Now`;
        }
      }

      const record = addBooking({
        countrySlug: country.slug,
        countryName: country.name,
        passenger,
        departDate,
        returnDate,
        travelers,
        cabin,
        totalPrice
      });
      backdrop.querySelector("#bookingPayForm").onsubmit = (e) => {
        e.preventDefault();
        submitCheckout("card");
      };

      backdrop.querySelector("#payWithStripeBtn")?.addEventListener("click", () => submitCheckout("stripe"));
    }

    function renderReceipt(booking, emailInfo) {
      backdrop.innerHTML = `
        <div class="anel-modal" style="text-align:center;">
          <button type="button" class="anel-modal-close" aria-label="Close">&times;</button>
          <div style="width:62px;height:62px;border-radius:50%;background:rgba(34,197,94,0.18);color:var(--success);display:flex;align-items:center;justify-content:center;font-size:1.7rem;margin:0 auto 14px;">
            <i class="fa-solid fa-check"></i>
          </div>
          <span class="modal-kicker">BOARDING PASS ISSUED</span>
          <h2>You're heading to ${escapeHTML(country.name)}!</h2>
          <p class="modal-desc">Reference <strong>${escapeHTML(record.ref)}</strong> has been saved to My Trips.</p>
          <div style="text-align:left;background:rgba(255,255,255,0.05);border:1px dashed rgba(255,255,255,0.22);border-radius:14px;padding:16px;margin:16px 0;font-size:0.86rem;">
            <div><strong>Passenger:</strong> ${escapeHTML(passenger)}</div>
            <div><strong>Destination:</strong> ${escapeHTML(country.name)} (${escapeHTML(country.capital)})</div>
            <div><strong>Dates:</strong> ${escapeHTML(departDate)} → ${escapeHTML(returnDate)}</div>
            <div><strong>Class &amp; Seats:</strong> ${escapeHTML(cabin)} · ${travelers} traveler(s)</div>
            <div><strong>Total Paid:</strong> $${totalPrice.toLocaleString()}</div>
          <span class="modal-kicker">PAYMENT APPROVED · BOARDING PASS ISSUED</span>
          <h2>You're heading to ${escapeHTML(booking.country_name)}!</h2>
          <p class="modal-desc">
            Ref <strong>${escapeHTML(booking.booking_ref)}</strong> · ${
              emailInfo?.mode === "smtp"
                ? `E-ticket emailed to ${escapeHTML(booking.passenger_email)}`
                : `Saved to database & receipt generated in backend/outbox/`
            }
          </p>
          <div style="text-align:left;background:rgba(255,255,255,0.05);border:1px dashed rgba(255,255,255,0.22);border-radius:14px;padding:16px;margin:16px 0;font-size:0.85rem;line-height:1.75;">
            <div><strong>Passenger:</strong> ${escapeHTML(booking.passenger_name)} (${escapeHTML(booking.passenger_email)})</div>
            <div><strong>Destination:</strong> ${escapeHTML(booking.country_name)}</div>
            <div><strong>Dates:</strong> ${escapeHTML(booking.depart_date)} → ${escapeHTML(booking.return_date)}</div>
            <div><strong>Cabin &amp; Travelers:</strong> ${escapeHTML(booking.cabin_class)} · ${booking.travelers} traveler(s)</div>
            <div><strong>Payment:</strong> ${escapeHTML(booking.card_brand)} •••• ${escapeHTML(booking.card_last4)} · <code>${escapeHTML(booking.transaction_id)}</code></div>
            <div><strong>Total Paid:</strong> <span style="color:var(--success);font-weight:700;">$${Number(booking.total_price).toLocaleString()} USD</span></div>
          </div>
          <button type="button" class="btn-full" id="closeSuccessBtn">Done</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <button type="button" class="btn-mini" id="printReceiptBtn" style="padding:12px;border-radius:12px;">
              <i class="fa-solid fa-print"></i> Print Receipt
            </button>
            <button type="button" class="btn-full" id="closeSuccessBtn" style="margin-top:0;">Done</button>
          </div>
        </div>
      `;
      backdrop.querySelector(".anel-modal-close").onclick = () => backdrop.classList.remove("open");
      backdrop.querySelector("#closeSuccessBtn").onclick = () => backdrop.classList.remove("open");
      showToast(`Ticket ${record.ref} booked for ${country.name}!`, "success");
    };
      backdrop.querySelector("#printReceiptBtn").onclick = () => window.print();
    }

    renderStep1();
    backdrop.classList.add("open");
  }

  /* ---- Footer ---- */
  function renderFooter() {
    const host = document.getElementById("site-footer-host");
    if (!host) return;
    host.innerHTML = `
      <footer class="site-footer">
        <div class="footer-inner">
          <div>
            <strong style="color:#fff;letter-spacing:1.5px;">ANEL <span style="color:var(--accent)">TRIPS</span></strong>
            <span style="margin-left:10px;">· Created by Anas El Khadiri · Upgraded Edition</span>
            <span style="margin-left:10px;">· Full-Stack Edition (FastAPI + SQLite) · By Anas El Khadiri</span>
          </div>
          <div class="footer-links">
            <a href="index.html">Home</a>
            <a href="index.html#destinations">Destinations</a>
            <a href="contacts.html">Contacts</a>
            <a href="about-us.html">About Us</a>
            <a href="login.html">Log In</a>
            <a href="admin.html">Admin</a>
            <a href="/docs" target="_blank" rel="noopener">API Docs</a>
          </div>
        </div>
      </footer>
    `;
  }

  const ready = refreshSession();

  window.ANEL = {
    API_BASE,
    ready,
    apiFetch,
    refreshSession,
    renderHeader,
    renderHeaderActions,
    renderFooter,
    showToast,
    escapeHTML,
    getSession,
    getSession: () => state.user,
    getHealth: () => state.health,
    registerUser,
    loginUser,
    loginDemo,
    clearSession,
    clearSession: logoutUser,
    resetPassword,
    getSavedSlugs,
    toggleSaved,
    getBookings,
    addBooking,
    cancelBooking,
    getSubscriber,
    subscribeNewsletter,
    openSubscribeModal,
    openTripsModal,
    openBookingModal
  };
})();
