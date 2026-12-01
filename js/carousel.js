/* ==========================================================================
   ANEL TRIPS — Interactive Hero Carousel & Destination Grid Controller
   ========================================================================== */

(function () {
  const countries = window.ANEL_COUNTRIES || [];
  if (!countries.length) return;

  window.ANEL.renderHeader("home");
  window.ANEL.renderFooter();

  const carouselDom = document.getElementById("heroCarousel");
  const sliderDom = document.getElementById("carouselList");
  const thumbnailBorderDom = document.getElementById("carouselThumbnails");
  const nextDom = document.getElementById("next");
  const prevDom = document.getElementById("prev");
  const toggleAutoDom = document.getElementById("toggleAuto");
  const counterDom = document.getElementById("slideCounter");

  const TIME_RUNNING = 600;
  const TIME_AUTO_NEXT = 5000;

  let isAutoPlaying = true;
  let runTimeOut = null;
  let runNextAuto = null;

  function buildCarousel() {
    const isSub = Boolean(window.ANEL.getSubscriber());
    sliderDom.innerHTML = countries
      .map(
        (c, idx) => `
      <div class="item" data-slug="${c.slug}" data-index="${idx}">
        <img src="${c.heroImage}" alt="${c.name}">
        <div class="content">
          <div class="author">anas</div>
          <div class="title">anel trips</div>
          <div class="topic">${c.displayTopic}</div>
          <div class="des">${window.ANEL.escapeHTML(c.shortDesc)}</div>
          <div class="meta-pills">
            <span class="meta-pill"><i class="fa-solid fa-location-dot"></i> ${window.ANEL.escapeHTML(c.capital)}</span>
            <span class="meta-pill"><i class="fa-solid fa-earth-americas"></i> ${window.ANEL.escapeHTML(c.region)}</span>
            <span class="meta-pill"><i class="fa-solid fa-plane"></i> From $${c.flightPrice}</span>
          </div>
          <div class="buttons">
            <a href="country.html?c=${encodeURIComponent(c.slug)}" class="btn-see-more">
              SEE MORE <i class="fa-solid fa-arrow-right"></i>
            </a>
            <button type="button" class="btn-subscribe ${isSub ? "subscribed" : ""}" data-sub-country="${c.slug}">
              ${isSub ? '<i class="fa-solid fa-check"></i> SUBSCRIBED' : "SUBSCRIBE"}
            </button>
          </div>
        </div>
      </div>
    `
      )
      .join("");

    thumbnailBorderDom.innerHTML = countries
      .map(
        (c, idx) => `
      <div class="item" data-slug="${c.slug}" data-index="${idx}" title="Jump to ${c.name}">
        <img src="${c.heroImage}" alt="${c.name}">
        <div class="content">
          <div class="title">${c.displayTopic}</div>
          <div class="sub">${window.ANEL.escapeHTML(c.capital)}</div>
        </div>
      </div>
    `
      )
      .join("");

    // Match original ANEL Trips carousel behavior: thumbnail strip starts with next slide
    const firstThumb = thumbnailBorderDom.querySelector(".item");
    if (firstThumb) thumbnailBorderDom.appendChild(firstThumb);

    updateCounter();
    restartProgressAnimation();
  }

  function updateCounter() {
    const activeItem = sliderDom.querySelector(".item");
    if (!activeItem || !counterDom) return;
    const idx = Number(activeItem.dataset.index) + 1;
    const padded = String(idx).padStart(2, "0");
    const total = String(countries.length).padStart(2, "0");
    counterDom.textContent = `${padded} / ${total}`;
  }

  function restartProgressAnimation() {
    carouselDom.classList.remove("running");
    void carouselDom.offsetWidth; // trigger reflow for progress bar restart
    if (isAutoPlaying) {
      carouselDom.classList.add("running");
    }
  }

  function scheduleAutoNext() {
    clearTimeout(runNextAuto);
    if (!isAutoPlaying) return;
    restartProgressAnimation();
    runNextAuto = setTimeout(() => {
      showSlider("next");
    }, TIME_AUTO_NEXT);
  }

  function showSlider(type) {
    const sliderItems = sliderDom.querySelectorAll(".item");
    const thumbItems = thumbnailBorderDom.querySelectorAll(".item");
    if (!sliderItems.length) return;

    carouselDom.classList.remove("next", "prev");
    void carouselDom.offsetWidth;

    if (type === "next") {
      sliderDom.appendChild(sliderItems[0]);
      thumbnailBorderDom.appendChild(thumbItems[0]);
      carouselDom.classList.add("next");
    } else {
      sliderDom.prepend(sliderItems[sliderItems.length - 1]);
      thumbnailBorderDom.prepend(thumbItems[thumbItems.length - 1]);
      carouselDom.classList.add("prev");
    }

    updateCounter();

    clearTimeout(runTimeOut);
    runTimeOut = setTimeout(() => {
      carouselDom.classList.remove("next", "prev");
    }, TIME_RUNNING);

    scheduleAutoNext();
  }

  function jumpToSlug(targetSlug) {
    const currentSlug = sliderDom.querySelector(".item")?.dataset.slug;
    if (!targetSlug || currentSlug === targetSlug) return;

    // Rotate DOM cleanly until targetSlug is first in slider and last in thumbnail
    let guard = 0;
    while (sliderDom.querySelector(".item").dataset.slug !== targetSlug && guard < countries.length) {
      sliderDom.appendChild(sliderDom.querySelector(".item"));
      thumbnailBorderDom.appendChild(thumbnailBorderDom.querySelector(".item"));
      guard++;
    }
    carouselDom.classList.remove("next", "prev");
    void carouselDom.offsetWidth;
    carouselDom.classList.add("next");
    updateCounter();

    clearTimeout(runTimeOut);
    runTimeOut = setTimeout(() => {
      carouselDom.classList.remove("next", "prev");
    }, TIME_RUNNING);

    scheduleAutoNext();
  }

  buildCarousel();
  scheduleAutoNext();

  nextDom.addEventListener("click", () => showSlider("next"));
  prevDom.addEventListener("click", () => showSlider("prev"));

  toggleAutoDom.addEventListener("click", () => {
    isAutoPlaying = !isAutoPlaying;
    toggleAutoDom.innerHTML = isAutoPlaying
      ? '<i class="fa-solid fa-pause"></i>'
      : '<i class="fa-solid fa-play"></i>';
    if (isAutoPlaying) {
      scheduleAutoNext();
    } else {
      clearTimeout(runNextAuto);
      carouselDom.classList.remove("running");
    }
  });

  // Delegate clicks on Subscribe buttons inside carousel
  sliderDom.addEventListener("click", (e) => {
    const subBtn = e.target.closest(".btn-subscribe");
    if (subBtn) {
      window.ANEL.openSubscribeModal(subBtn.dataset.subCountry);
    }
  });

  // Delegate clicks on thumbnails to jump straight to that country
  thumbnailBorderDom.addEventListener("click", (e) => {
    const thumb = e.target.closest(".item");
    if (thumb) {
      jumpToSlug(thumb.dataset.slug);
    }
  });

  // Update Subscribe buttons across slides once user subscribes
  document.addEventListener("anel:subscribed", () => {
    sliderDom.querySelectorAll(".btn-subscribe").forEach((btn) => {
      btn.classList.add("subscribed");
      btn.innerHTML = '<i class="fa-solid fa-check"></i> SUBSCRIBED';
    });
  });

  // Keyboard navigation when viewing hero
  document.addEventListener("keydown", (e) => {
    if (document.querySelector(".anel-modal-backdrop.open")) return;
    if (document.activeElement && ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) return;
    if (window.scrollY > window.innerHeight * 0.7) return;
    if (e.key === "ArrowRight") showSlider("next");
    if (e.key === "ArrowLeft") showSlider("prev");
  });

  // Touch swipe on mobile
  let touchStartX = 0;
  carouselDom.addEventListener(
    "touchstart",
    (e) => {
      touchStartX = e.changedTouches[0].screenX;
    },
    { passive: true }
  );
  carouselDom.addEventListener(
    "touchend",
    (e) => {
      const diff = e.changedTouches[0].screenX - touchStartX;
      if (Math.abs(diff) > 55) {
        showSlider(diff < 0 ? "next" : "prev");
      }
    },
    { passive: true }
  );

  /* ========================================================================
     Explore All 13 Destinations Grid (Search + Region Filter + Bookmarks)
     ======================================================================== */

  const gridDom = document.getElementById("destinationsGrid");
  const searchDom = document.getElementById("destSearch");
  const regionFiltersDom = document.getElementById("regionFilters");

  let activeRegion = "All";
  let searchQuery = "";

  function hasOriginalMedia(country) {
    const allItems = [
      ...country.culture.clothing,
      ...country.culture.music,
      ...country.culture.gastronomy,
      ...country.culture.currency
    ];
    const hasAudio = allItems.some((i) => i.mediaType === "audio");
    if (hasAudio) return "Photos & Music";
    return null;
  }

  function renderDestinationsGrid() {
    const saved = window.ANEL.getSavedSlugs();
    const q = searchQuery.trim().toLowerCase();

    const filtered = countries.filter((c) => {
      if (activeRegion !== "All" && c.region !== activeRegion) return false;
      if (!q) return true;
      const haystack = [
        c.name,
        c.capital,
        c.region,
        c.language,
        c.shortDesc,
        ...c.highlights,
        ...c.culture.gastronomy.map((g) => g.name),
        ...c.culture.clothing.map((g) => g.name)
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    if (!filtered.length) {
      gridDom.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <i class="fa-solid fa-compass" style="font-size:2rem;color:var(--accent);display:block;margin-bottom:10px;"></i>
          No destinations matched "<strong>${window.ANEL.escapeHTML(searchQuery)}</strong>". Try another keyword or region!
        </div>
      `;
      return;
    }

    gridDom.innerHTML = filtered
      .map((c) => {
        const isSaved = saved.includes(c.slug);
        const mediaBadge = hasOriginalMedia(c);
        return `
          <article class="dest-card">
            <div class="dest-card-media">
              <a href="country.html?c=${encodeURIComponent(c.slug)}">
                <img src="${c.heroImage}" alt="${c.name}" loading="lazy">
              </a>
              <span class="dest-region-tag">${window.ANEL.escapeHTML(c.region)}</span>
              ${
                mediaBadge
                  ? `<span class="dest-rich-tag"><i class="fa-solid fa-headphones"></i> ${mediaBadge}</span>`
                  : ""
              }
              <button type="button" class="btn-save-heart ${isSaved ? "saved" : ""}" data-save-slug="${c.slug}" aria-label="Save ${c.name}">
                <i class="${isSaved ? "fa-solid" : "fa-regular"} fa-heart"></i>
              </button>
            </div>
            <div class="dest-card-body">
              <div class="dest-card-top">
                <h3>${window.ANEL.escapeHTML(c.name)}</h3>
                <span class="dest-price">From $${c.flightPrice}</span>
              </div>
              <div class="dest-meta">
                <i class="fa-solid fa-landmark"></i> ${window.ANEL.escapeHTML(c.capital)} · ${window.ANEL.escapeHTML(c.currency)}
              </div>
              <p class="dest-summary">${window.ANEL.escapeHTML(c.shortDesc)}</p>
              <div class="dest-card-actions">
                <a href="country.html?c=${encodeURIComponent(c.slug)}" class="btn-card-guide">
                  Explore Culture <i class="fa-solid fa-arrow-right"></i>
                </a>
                <button type="button" class="btn-card-ticket" data-book-slug="${c.slug}">
                  <i class="fa-solid fa-ticket"></i> Ticket
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  regionFiltersDom.addEventListener("click", (e) => {
    const chip = e.target.closest(".filter-chip");
    if (!chip) return;
    regionFiltersDom.querySelectorAll(".filter-chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    activeRegion = chip.dataset.region;
    renderDestinationsGrid();
  });

  searchDom.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    renderDestinationsGrid();
  });

  gridDom.addEventListener("click", (e) => {
  gridDom.addEventListener("click", async (e) => {
    const saveBtn = e.target.closest("[data-save-slug]");
    if (saveBtn) {
      const slug = saveBtn.dataset.saveSlug;
      const country = countries.find((c) => c.slug === slug);
      const isNowSaved = window.ANEL.toggleSaved(slug);
      renderDestinationsGrid();
      window.ANEL.showToast(
        isNowSaved ? `Saved ${country.name} to My Trips!` : `Removed ${country.name} from saved list.`,
        isNowSaved ? "success" : "info"
      );
      try {
        const isNowSaved = await window.ANEL.toggleSaved(slug);
        if (isNowSaved === null) return;
        renderDestinationsGrid();
        window.ANEL.showToast(
          isNowSaved ? `Saved ${country.name} to My Trips!` : `Removed ${country.name} from saved list.`,
          isNowSaved ? "success" : "info"
        );
      } catch (err) {
        window.ANEL.showToast(err.message, "error");
      }
      return;
    }

    const bookBtn = e.target.closest("[data-book-slug]");
    if (bookBtn) {
      const country = countries.find((c) => c.slug === bookBtn.dataset.bookSlug);
      window.ANEL.openBookingModal(country);
    }
  });

  document.addEventListener("anel:savedChanged", renderDestinationsGrid);
  document.addEventListener("anel:sessionReady", renderDestinationsGrid);
  renderDestinationsGrid();
})();
