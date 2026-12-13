(() => {
  'use strict';

  // Mobile navigation drawer
  const openBtn = document.querySelector('.js-hamburger');
  const drawer = document.querySelector('.js-mobile-drawer');
  const closeBtn = document.querySelector('.js-drawer-close');

  const setDrawer = (open) => {
    if (!drawer || !openBtn) return;
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    openBtn.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
    if (open && closeBtn) closeBtn.focus();
  };

  if (openBtn && drawer) {
    openBtn.addEventListener('click', () => setDrawer(true));
    if (closeBtn) closeBtn.addEventListener('click', () => setDrawer(false));
    drawer.addEventListener('click', (e) => {
      if (e.target === drawer) setDrawer(false);
    });
  }

  // Floating Back to Top button
  const fixedTop = document.querySelector('.js-back-to-top-fixed');
  if (fixedTop) {
    const toggleTopBtn = () => {
      fixedTop.classList.toggle('is-visible', window.scrollY > 420);
    };
    window.addEventListener('scroll', toggleTopBtn, { passive: true });
    toggleTopBtn();
  }

  // Smooth scroll for back-to-top anchors
  document.querySelectorAll('.js-scroll-top').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Accessible Lightbox
  const triggers = Array.from(document.querySelectorAll('.js-lightbox-trigger'));
  if (triggers.length) {
    const lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Image viewer');
    lb.setAttribute('aria-hidden', 'true');
    lb.innerHTML =
      '<button type="button" class="lightbox-btn lightbox-close" aria-label="Close image viewer">&times;</button>' +
      '<button type="button" class="lightbox-btn lightbox-prev" aria-label="Previous image">&#8249;</button>' +
      '<div class="lightbox-content">' +
        '<img class="lightbox-img" src="" alt="">' +
        '<p class="lightbox-caption"></p>' +
      '</div>' +
      '<button type="button" class="lightbox-btn lightbox-next" aria-label="Next image">&#8250;</button>';
    document.body.appendChild(lb);

    const imgEl = lb.querySelector('.lightbox-img');
    const capEl = lb.querySelector('.lightbox-caption');
    const btnClose = lb.querySelector('.lightbox-close');
    const btnPrev = lb.querySelector('.lightbox-prev');
    const btnNext = lb.querySelector('.lightbox-next');

    let index = 0;
    let lastFocus = null;

    const show = (i) => {
      index = (i + triggers.length) % triggers.length;
      const item = triggers[index];
      imgEl.src = item.dataset.full || '';
      imgEl.alt = item.dataset.alt || '';
      capEl.textContent = item.dataset.caption || '';
      capEl.style.display = capEl.textContent ? 'block' : 'none';
      const multi = triggers.length > 1;
      btnPrev.style.display = multi ? 'flex' : 'none';
      btnNext.style.display = multi ? 'flex' : 'none';
    };

    const open = (i) => {
      lastFocus = document.activeElement;
      show(i);
      lb.classList.add('is-open');
      lb.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      btnClose.focus();
    };

    const close = () => {
      lb.classList.remove('is-open');
      lb.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    };

    triggers.forEach((btn, i) => {
      btn.addEventListener('click', () => open(i));
    });

    btnClose.addEventListener('click', close);
    btnPrev.addEventListener('click', () => show(index - 1));
    btnNext.addEventListener('click', () => show(index + 1));
    lb.addEventListener('click', (e) => {
      if (e.target === lb) close();
    });

    document.addEventListener('keydown', (e) => {
      if (lb.classList.contains('is-open')) {
        if (e.key === 'Escape') close();
        else if (e.key === 'ArrowLeft') show(index - 1);
        else if (e.key === 'ArrowRight') show(index + 1);
      } else if (drawer && drawer.classList.contains('is-open') && e.key === 'Escape') {
        setDrawer(false);
      }
    });
  }

  // Interactive Photo Album (filterable filmstrip + keyboard/swipe navigation + lightbox sync)
  document.querySelectorAll('.js-photo-album').forEach((album) => {
    const tabs = Array.from(album.querySelectorAll('.js-album-tab'));
    const allThumbs = Array.from(album.querySelectorAll('.js-album-thumb'));
    const stageBtn = album.querySelector('.js-album-stage-btn');
    const stageImg = album.querySelector('.js-album-stage-img');
    const catEl = album.querySelector('.js-album-cat');
    const capEl = album.querySelector('.js-album-caption');
    const countEl = album.querySelector('.js-album-counter');
    const prevBtn = album.querySelector('.js-album-prev');
    const nextBtn = album.querySelector('.js-album-next');
    const stageWrap = album.querySelector('.album-stage-wrap');

    let visibleThumbs = allThumbs.slice();
    let cur = 0;

    const renderSlide = (idx, scrollThumb) => {
      if (!visibleThumbs.length) return;
      cur = (idx + visibleThumbs.length) % visibleThumbs.length;
      const item = visibleThumbs[cur];

      allThumbs.forEach((t) => {
        const active = t === item;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      });

      if (stageImg) {
        stageImg.src = item.dataset.src || '';
        stageImg.alt = item.dataset.alt || '';
      }
      if (stageBtn) {
        stageBtn.dataset.full = item.dataset.full || item.dataset.src || '';
        stageBtn.dataset.alt = item.dataset.alt || '';
        stageBtn.dataset.caption = item.dataset.caption || '';
      }
      if (catEl) catEl.textContent = item.dataset.catLabel || '';
      if (capEl) capEl.textContent = item.dataset.caption || '';
      if (countEl) {
        const a = String(cur + 1).padStart(2, '0');
        const b = String(visibleThumbs.length).padStart(2, '0');
        countEl.textContent = a + ' / ' + b;
      }
      if (scrollThumb && typeof item.scrollIntoView === 'function') {
        item.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    };

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const filter = tab.dataset.filter || 'all';
        tabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-pressed', String(active));
        });
        visibleThumbs = [];
        allThumbs.forEach((thumb) => {
          const match = filter === 'all' || thumb.dataset.cat === filter;
          thumb.classList.toggle('is-hidden', !match);
          if (match) visibleThumbs.push(thumb);
        });
        renderSlide(0, false);
      });
    });

    allThumbs.forEach((thumb) => {
      thumb.addEventListener('click', () => {
        const pos = visibleThumbs.indexOf(thumb);
        if (pos >= 0) renderSlide(pos, true);
      });
    });

    if (prevBtn) prevBtn.addEventListener('click', () => renderSlide(cur - 1, true));
    if (nextBtn) nextBtn.addEventListener('click', () => renderSlide(cur + 1, true));

    // Touch swipe support on stage
    if (stageWrap) {
      let touchStartX = 0;
      stageWrap.addEventListener('touchstart', (e) => {
        touchStartX = e.changedTouches[0].clientX;
      }, { passive: true });
      stageWrap.addEventListener('touchend', (e) => {
        const dx = e.changedTouches[0].clientX - touchStartX;
        if (Math.abs(dx) > 42) renderSlide(cur + (dx < 0 ? 1 : -1), true);
      }, { passive: true });
    }

    renderSlide(0, false);
  });
})();
