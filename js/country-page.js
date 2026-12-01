/* ==========================================================================
   ANEL TRIPS — Dynamic Country Cultural Guide Controller
   ========================================================================== */

(function () {
  const countries = window.ANEL_COUNTRIES || [];
  if (!countries.length) return;

  window.ANEL.renderHeader("country");
  window.ANEL.renderFooter();

  const params = new URLSearchParams(window.location.search);
  const requestedSlug = (params.get("c") || "japan").toLowerCase();
  const country = countries.find((c) => c.slug === requestedSlug) || countries[0];

  document.title = `${country.name} — ANEL Trips Cultural Guide`;

  const CATEGORIES = [
    { key: "clothing", label: "Traditional Clothing (Vêtements)", icon: "fa-shirt" },
    { key: "music", label: "Traditional Music (Genre Musical)", icon: "fa-music" },
    { key: "gastronomy", label: "Signature Gastronomy (Gastronomie)", icon: "fa-utensils" },
    { key: "currency", label: "Local Currency (Monnaie)", icon: "fa-money-bill-wave" }
  ];

  let activeCat = "all";
  let activeView = "cards";

  /* ---- Render Hero ---- */
  function renderHero() {
    const hero = document.getElementById("countryHero");
    const isSaved = window.ANEL.getSavedSlugs().includes(country.slug);
    hero.style.backgroundImage = `url('${country.pageBg}')`;

    hero.innerHTML = `
      <div class="hero-inner">
        <div class="breadcrumb">
          <a href="index.html"><i class="fa-solid fa-house"></i> Home</a>
          <i class="fa-solid fa-angle-right"></i>
          <a href="index.html#destinations">Destinations</a>
          <i class="fa-solid fa-angle-right"></i>
          <span>${window.ANEL.escapeHTML(country.name)}</span>
        </div>

        <h1>Welcome to <span>${window.ANEL.escapeHTML(country.name)}</span></h1>
        <p class="hero-subtitle">${window.ANEL.escapeHTML(country.shortDesc)}</p>

        <div class="hero-highlights">
          ${country.highlights
            .map(
              (h) =>
                `<span class="highlight-chip"><i class="fa-solid fa-sparkles"></i> ${window.ANEL.escapeHTML(h)}</span>`
            )
            .join("")}
        </div>

        <div class="hero-cta-row">
          <button type="button" class="btn-hero-book" id="heroBookBtn">
            <i class="fa-solid fa-plane-departure"></i> Book Ticket from $${country.flightPrice}
          </button>
          <button type="button" class="btn-hero-save ${isSaved ? "saved" : ""}" id="heroSaveBtn">
            <i class="${isSaved ? "fa-solid" : "fa-regular"} fa-heart"></i>
            ${isSaved ? "Saved in My Trips" : "Save Destination"}
          </button>
        </div>
      </div>
    `;

    document.getElementById("heroBookBtn").onclick = () => window.ANEL.openBookingModal(country);
    document.getElementById("heroSaveBtn").onclick = () => {
      const savedNow = window.ANEL.toggleSaved(country.slug);
      renderHero();
      window.ANEL.showToast(
        savedNow ? `Saved ${country.name} to My Trips!` : `Removed ${country.name} from saved list.`,
        savedNow ? "success" : "info"
      );
    document.getElementById("heroSaveBtn").onclick = async () => {
      try {
        const savedNow = await window.ANEL.toggleSaved(country.slug);
        if (savedNow === null) return;
        renderHero();
        window.ANEL.showToast(
          savedNow ? `Saved ${country.name} to My Trips!` : `Removed ${country.name} from saved list.`,
          savedNow ? "success" : "info"
        );
      } catch (err) {
        window.ANEL.showToast(err.message, "error");
      }
    };
  }

  /* ---- Render Quick Facts ---- */
  function renderFacts() {
    const bar = document.getElementById("factsBar");
    const facts = [
      { icon: "fa-earth-americas", label: "Region", value: country.region },
      { icon: "fa-landmark", label: "Capital", value: country.capital },
      { icon: "fa-language", label: "Language", value: country.language },
      { icon: "fa-coins", label: "Currency", value: country.currency },
      { icon: "fa-calendar-days", label: "Best Time", value: country.bestTime }
    ];
    bar.innerHTML = facts
      .map(
        (f) => `
      <div class="fact-box">
        <div class="fact-icon"><i class="fa-solid ${f.icon}"></i></div>
        <div>
          <small>${f.label}</small>
          <strong>${window.ANEL.escapeHTML(f.value)}</strong>
        </div>
      </div>
    `
      )
      .join("");
  }

  /* ---- Decorated Vinyl Music Player Markup ---- */
  function getAudioMime(src) {
    return src.toLowerCase().endsWith(".mp4") ? "audio/mp4" : "audio/mpeg";
  }

  function renderMusicPlayerHTML(item, mini = false) {
    const mime = getAudioMime(item.src);
    return `
      <div class="music-deck ${mini ? "music-deck-mini" : ""}" data-music-deck>
        <div class="music-deck-top">
          <div class="vinyl-wrap">
            <div class="vinyl-disc">
              <div class="vinyl-core"><i class="fa-solid fa-music"></i></div>
            </div>
            <div class="music-label-group">
              <span class="music-kicker"><i class="fa-solid fa-headphones"></i> Traditional Music</span>
              <span class="music-status-text" data-music-status>Ready to play</span>
            </div>
          </div>
          <div class="eq-bars" aria-hidden="true">
            <span></span><span></span><span></span><span></span><span></span><span></span>
          </div>
        </div>
        <div class="music-controls">
          <button type="button" class="music-play-btn" data-music-toggle aria-label="Play ${window.ANEL.escapeHTML(item.name)}">
            <i class="fa-solid fa-play"></i>
          </button>
          <div class="music-progress-wrap">
            <input type="range" class="music-seek" data-music-seek min="0" max="100" value="0" step="0.1" aria-label="Seek track">
            <div class="music-times">
              <span data-music-cur>0:00</span>
              <span data-music-dur>--:--</span>
            </div>
          </div>
          <button type="button" class="music-mute-btn" data-music-mute aria-label="Mute or unmute">
            <i class="fa-solid fa-volume-high"></i>
          </button>
        </div>
        <audio preload="metadata" data-music-audio>
          <source src="${item.src}" type="${mime}">
        </audio>
      </div>
    `;
  }

  function renderDecorativeMusicBanner(item) {
    return `
      <div class="music-deck music-deck-decorative">
        <div class="music-deck-top">
          <div class="vinyl-wrap">
            <div class="vinyl-disc">
              <div class="vinyl-core"><i class="fa-solid ${item.icon || "fa-music"}"></i></div>
            </div>
            <div class="music-label-group">
              <span class="music-kicker"><i class="fa-solid fa-compact-disc"></i> Musical Tradition</span>
              <span class="music-status-text">${window.ANEL.escapeHTML(country.name)} Soundscape</span>
            </div>
          </div>
          <div class="eq-bars" aria-hidden="true">
            <span></span><span></span><span></span><span></span><span></span><span></span>
          </div>
        </div>
      </div>
    `;
  }

  /* ---- Render Cultural Content (Cards or Classic Table) ---- */
  function renderMediaForCard(item, catKey) {
    if (item.mediaType === "image") {
      return `
        <div class="culture-card-img-wrap ${item.isWide ? "wide" : ""}" data-lightbox-src="${item.src}" data-lightbox-cap="${window.ANEL.escapeHTML(item.name)}">
          <img src="${item.src}" alt="${window.ANEL.escapeHTML(item.name)}" loading="lazy">
          <span class="zoom-hint"><i class="fa-solid fa-expand"></i></span>
        </div>
      `;
    }
    if (item.mediaType === "audio" || item.mediaType === "video") {
      return renderMusicPlayerHTML(item, false);
    }
    if (catKey === "music") {
      return renderDecorativeMusicBanner(item);
    }
    return `
      <div class="culture-card-icon-banner">
        <i class="fa-solid ${item.icon || "fa-compass"}"></i>
      </div>
    `;
  }

  function renderMediaForTable(item, catKey) {
    if (item.mediaType === "image") {
      return `<img src="${item.src}" alt="${window.ANEL.escapeHTML(item.name)}" data-lightbox-src="${item.src}" data-lightbox-cap="${window.ANEL.escapeHTML(item.name)}" loading="lazy">`;
    }
    if (item.mediaType === "audio" || item.mediaType === "video") {
      return renderMusicPlayerHTML(item, true);
    }
    if (catKey === "music") {
      return `<span style="display:inline-flex;align-items:center;gap:8px;color:var(--accent);font-weight:600;"><i class="fa-solid ${item.icon || "fa-music"}"></i> Musical Tradition</span>`;
    }
    return `<span style="display:inline-flex;align-items:center;gap:8px;color:var(--accent);font-weight:600;"><i class="fa-solid ${item.icon || "fa-sparkles"}"></i> Cultural Highlight</span>`;
  }

  function renderCulture() {
    const container = document.getElementById("cultureContent");
    const visibleCats =
      activeCat === "all" ? CATEGORIES : CATEGORIES.filter((cat) => cat.key === activeCat);

    if (activeView === "cards") {
      container.innerHTML = visibleCats
        .map((cat) => {
          const items = country.culture[cat.key] || [];
          if (!items.length) return "";
          return `
            <div class="cat-group">
              <h2 class="cat-group-title"><i class="fa-solid ${cat.icon}"></i> ${cat.label}</h2>
              <div class="cat-cards-grid">
                ${items
                  .map(
                    (item) => `
                  <article class="culture-card">
                    ${renderMediaForCard(item, cat.key)}
                    <div class="culture-card-body">
                      <h4>${window.ANEL.escapeHTML(item.name)}</h4>
                      <p>${window.ANEL.escapeHTML(item.description)}</p>
                    </div>
                  </article>
                `
                  )
                  .join("")}
              </div>
            </div>
          `;
        })
        .join("");
    } else {
      const rows = [];
      visibleCats.forEach((cat) => {
        const items = country.culture[cat.key] || [];
        items.forEach((item, idx) => {
          rows.push(`
            <tr>
              <td class="cat-cell">${idx === 0 ? cat.label : ""}</td>
              <td class="name-cell">${window.ANEL.escapeHTML(item.name)}</td>
              <td class="media-cell">${renderMediaForTable(item, cat.key)}</td>
              <td class="desc-cell">${window.ANEL.escapeHTML(item.description)}</td>
            </tr>
          `);
        });
      });

      container.innerHTML = `
        <div class="classic-table-wrap">
          <table class="classic-table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Name</th>
                <th>Media</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>${rows.join("")}</tbody>
          </table>
        </div>
      `;
    }

    bindMusicDecks();
  }

  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  // Interactive Music Deck controller (vinyl spin, equalizer, scrubber, single active track)
  function bindMusicDecks() {
    const decks = Array.from(document.querySelectorAll("[data-music-deck]"));

    decks.forEach((deck) => {
      const audio = deck.querySelector("[data-music-audio]");
      const playBtn = deck.querySelector("[data-music-toggle]");
      const seek = deck.querySelector("[data-music-seek]");
      const curEl = deck.querySelector("[data-music-cur]");
      const durEl = deck.querySelector("[data-music-dur]");
      const muteBtn = deck.querySelector("[data-music-mute]");
      const statusEl = deck.querySelector("[data-music-status]");
      if (!audio || !playBtn) return;

      function syncPlayingUI(isPlaying) {
        deck.classList.toggle("playing", isPlaying);
        playBtn.innerHTML = isPlaying
          ? '<i class="fa-solid fa-pause"></i>'
          : '<i class="fa-solid fa-play"></i>';
        if (statusEl) {
          statusEl.textContent = isPlaying ? "Now playing..." : "Paused";
        }
      }

      playBtn.addEventListener("click", () => {
        if (audio.paused) {
          decks.forEach((other) => {
            if (other !== deck) {
              const otherAudio = other.querySelector("[data-music-audio]");
              if (otherAudio && !otherAudio.paused) otherAudio.pause();
            }
          });
          audio.play().catch(() => {
            window.ANEL.showToast("Unable to play audio in this browser.", "error");
          });
        } else {
          audio.pause();
        }
      });

      audio.addEventListener("play", () => syncPlayingUI(true));
      audio.addEventListener("pause", () => syncPlayingUI(false));
      audio.addEventListener("ended", () => {
        syncPlayingUI(false);
        if (statusEl) statusEl.textContent = "Finished — replay anytime";
        if (seek) seek.value = 0;
      });

      audio.addEventListener("loadedmetadata", () => {
        if (durEl) durEl.textContent = formatTime(audio.duration);
      });

      audio.addEventListener("timeupdate", () => {
        if (curEl) curEl.textContent = formatTime(audio.currentTime);
        if (seek && audio.duration) {
          seek.value = (audio.currentTime / audio.duration) * 100;
        }
      });

      if (seek) {
        seek.addEventListener("input", () => {
          if (audio.duration) {
            audio.currentTime = (Number(seek.value) / 100) * audio.duration;
          }
        });
      }

      if (muteBtn) {
        muteBtn.addEventListener("click", () => {
          audio.muted = !audio.muted;
          muteBtn.innerHTML = audio.muted
            ? '<i class="fa-solid fa-volume-xmark"></i>'
            : '<i class="fa-solid fa-volume-high"></i>';
        });
      }
    });
  }

  /* ---- Tabs & View Toggle ---- */
  document.getElementById("cultureTabs").addEventListener("click", (e) => {
    const tab = e.target.closest(".culture-tab");
    if (!tab) return;
    document.querySelectorAll(".culture-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    activeCat = tab.dataset.cat;
    renderCulture();
  });

  document.querySelector(".view-toggle").addEventListener("click", (e) => {
    const btn = e.target.closest(".view-btn");
    if (!btn) return;
    document.querySelectorAll(".view-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeView = btn.dataset.view;
    renderCulture();
  });

  /* ---- Lightbox ---- */
  const lightbox = document.getElementById("imageLightbox");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxCap = document.getElementById("lightboxCaption");

  document.getElementById("cultureContent").addEventListener("click", (e) => {
    const target = e.target.closest("[data-lightbox-src]");
    if (!target) return;
    lightboxImg.src = target.dataset.lightboxSrc;
    lightboxImg.alt = target.dataset.lightboxCap || "";
    lightboxCap.textContent = target.dataset.lightboxCap || "";
    lightbox.classList.add("open");
  });

  document.getElementById("lightboxClose").onclick = () => lightbox.classList.remove("open");
  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox) lightbox.classList.remove("open");
  });

  /* ---- Floating "Buy a Ticket" Mini-Page ---- */
  const miniPage = document.getElementById("miniPage");
  const reopenBtn = document.getElementById("reopenMiniBtn");
  document.getElementById("miniTitle").textContent = `Fly to ${country.name}`;
  document.getElementById("miniSubtitle").textContent = `Round-trip flights starting at $${country.flightPrice}.`;

  document.getElementById("closeMiniPageBtn").onclick = () => {
    miniPage.classList.add("hidden");
    reopenBtn.classList.add("visible");
  };
  reopenBtn.onclick = () => {
    miniPage.classList.remove("hidden");
    reopenBtn.classList.remove("visible");
  };
  document.getElementById("floatingBuyBtn").onclick = () => window.ANEL.openBookingModal(country);

  /* ---- Country Switcher Pills ---- */
  document.getElementById("countryPills").innerHTML = countries
    .map(
      (c) => `
    <a href="country.html?c=${encodeURIComponent(c.slug)}" class="country-pill ${
        c.slug === country.slug ? "current" : ""
      }">
      <img src="${c.heroImage}" alt="${c.name}" loading="lazy">
      <span>${window.ANEL.escapeHTML(c.name)}</span>
    </a>
  `
    )
    .join("");

  renderHero();
  renderFacts();
  renderCulture();
  document.addEventListener("anel:savedChanged", renderHero);
  document.addEventListener("anel:sessionReady", renderHero);
})();
