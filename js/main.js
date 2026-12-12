(() => {
  'use strict';

  // 1. Mobile navigation drawer
  const menuToggle = document.getElementById('menu-toggle');
  const mobileDrawer = document.getElementById('mobile-drawer');

  if (menuToggle && mobileDrawer) {
    const closeDrawer = () => {
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', 'Otevřít menu');
      mobileDrawer.hidden = true;
    };

    menuToggle.addEventListener('click', () => {
      const expanded = menuToggle.getAttribute('aria-expanded') === 'true';
      menuToggle.setAttribute('aria-expanded', String(!expanded));
      menuToggle.setAttribute('aria-label', expanded ? 'Otevřít menu' : 'Zavřít menu');
      mobileDrawer.hidden = expanded;
    });

    mobileDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', closeDrawer);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !mobileDrawer.hidden) {
        closeDrawer();
        menuToggle.focus();
      }
    });
  }

  // 2. HAIR philosophy interactive cards
  const hairCards = document.querySelectorAll('.hair-card');
  hairCards.forEach((card) => {
    const activate = () => {
      hairCards.forEach((c) => c.classList.remove('is-active'));
      card.classList.add('is-active');
    };
    card.addEventListener('click', activate);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate();
      }
    });
  });

  // 3. Service tabs
  const tabButtons = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.service-panel');

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = `panel-${btn.dataset.tab}`;
      tabButtons.forEach((b) => {
        const isCurrent = b === btn;
        b.classList.toggle('is-active', isCurrent);
        b.setAttribute('aria-selected', String(isCurrent));
      });
      tabPanels.forEach((panel) => {
        const match = panel.id === targetId;
        panel.classList.toggle('is-active', match);
        panel.hidden = !match;
      });
    });
  });

  // 4. "Rezervovat" buttons in Services -> pre-select in Booking widget
  document.querySelectorAll('.book-service-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const serviceId = btn.dataset.serviceId;
      if (typeof window.noirSelectService === 'function') {
        window.noirSelectService(serviceId);
      }
      const bookingEl = document.getElementById('rezervace');
      if (bookingEl) {
        bookingEl.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });

  // 5. Before / After drag slider
  const baSlider = document.getElementById('ba-slider');
  const baRange = document.getElementById('ba-range');
  if (baSlider && baRange) {
    const updateBa = (val) => {
      const clamped = Math.max(5, Math.min(95, Number(val)));
      baSlider.style.setProperty('--ba-pos', `${clamped}%`);
      baRange.value = String(clamped);
    };

    baRange.addEventListener('input', (e) => updateBa(e.target.value));
  }

  // 6. Gallery Lightbox
  const triggers = Array.from(document.querySelectorAll('.gallery-trigger'));
  const lightbox = document.getElementById('lightbox');
  const lbImg = document.getElementById('lightbox-img');
  const lbCap = document.getElementById('lightbox-caption');
  const lbClose = document.getElementById('lightbox-close');
  const lbPrev = document.getElementById('lightbox-prev');
  const lbNext = document.getElementById('lightbox-next');

  if (lightbox && lbImg && lbCap && triggers.length > 0) {
    let currentIdx = 0;
    let lastFocused = null;

    const showAt = (idx) => {
      currentIdx = (idx + triggers.length) % triggers.length;
      const trg = triggers[currentIdx];
      const img = trg.querySelector('img');
      lbImg.src = trg.dataset.img || img.src;
      lbImg.alt = img ? img.alt : '';
      lbCap.textContent = trg.dataset.caption || '';
    };

    const openLb = (idx, opener) => {
      lastFocused = opener;
      showAt(idx);
      lightbox.hidden = false;
      document.body.style.overflow = 'hidden';
      lbClose.focus();
    };

    const closeLb = () => {
      lightbox.hidden = true;
      document.body.style.overflow = '';
      if (lastFocused) lastFocused.focus();
    };

    triggers.forEach((trg, idx) => {
      trg.addEventListener('click', () => openLb(idx, trg));
    });

    lbClose.addEventListener('click', closeLb);
    lbPrev.addEventListener('click', () => showAt(currentIdx - 1));
    lbNext.addEventListener('click', () => showAt(currentIdx + 1));

    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) closeLb();
    });

    document.addEventListener('keydown', (e) => {
      if (lightbox.hidden) return;
      if (e.key === 'Escape') closeLb();
      if (e.key === 'ArrowLeft') showAt(currentIdx - 1);
      if (e.key === 'ArrowRight') showAt(currentIdx + 1);
    });
  }

  // 7. Highlight today in opening hours table
  const todayDay = new Date().getDay();
  const todayRow = document.querySelector(`.hours-table tr[data-day="${todayDay}"]`);
  if (todayRow) {
    todayRow.classList.add('is-today');
  }

  // 8. Scroll reveal animations
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -24px 0px' }
    );
    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }
})();
