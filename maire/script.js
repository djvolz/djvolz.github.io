document.addEventListener('DOMContentLoaded', () => {
    const menuToggle = document.querySelector('.menu-toggle');
    const navLinks = document.querySelector('.nav-links');

    const setMenu = (open) => {
        navLinks.classList.toggle('nav-active', open);
        menuToggle.setAttribute('aria-expanded', String(open));
    };

    menuToggle.addEventListener('click', () => {
        setMenu(!navLinks.classList.contains('nav-active'));
    });

    // Close the mobile menu after choosing a section or pressing Escape.
    // (Smooth scrolling is handled in CSS so the URL hash still updates.)
    navLinks.querySelectorAll('a').forEach((link) => {
        link.addEventListener('click', () => setMenu(false));
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && navLinks.classList.contains('nav-active')) {
            setMenu(false);
            menuToggle.focus();
        }
    });

    // Highlight the nav link for the section currently in view.
    const links = new Map(
        [...navLinks.querySelectorAll('a[href^="#"]')].map((a) => [a.getAttribute('href').slice(1), a])
    );
    const sections = [...links.keys()].map((id) => document.getElementById(id)).filter(Boolean);
    let ticking = false;
    const updateActive = () => {
        ticking = false;
        const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
        const marker = window.innerHeight * 0.4;
        let current = sections[0];
        if (atBottom) {
            current = sections[sections.length - 1];
        } else {
            sections.forEach((s) => {
                if (s.getBoundingClientRect().top <= marker) current = s;
            });
        }
        links.forEach((a, id) => {
            if (id === current.id) a.setAttribute('aria-current', 'true');
            else a.removeAttribute('aria-current');
        });
    };
    window.addEventListener('scroll', () => {
        if (!ticking) {
            ticking = true;
            requestAnimationFrame(updateActive);
        }
    }, { passive: true });
    updateActive();

    // The real address never appears in the page, even after scripts run: it is
    // stored reversed and only assembled into a mailto: link when a person clicks.
    const reverse = (str) => [...str].reverse().join('');
    document.querySelectorAll('.email').forEach((el) => {
        el.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.href = 'mailto:' + reverse(el.dataset.u) + '@' + reverse(el.dataset.d);
        });
    });

    // ----- "Explain it simply" mode -----
    // Off by default; remembered per browser; ?simple=1 in the URL turns it on (handy for sharing).
    // A value from the URL applies to this visit only: it is never saved, and toggling drops it
    // from the address so a reload keeps the reader's choice.
    const toggle = document.getElementById('simple-toggle');
    const applySimple = (on) => {
        document.body.classList.toggle('simple-mode', on);
        toggle.checked = on;
    };
    const fromUrl = new URLSearchParams(location.search).get('simple');
    let stored = null;
    try { stored = localStorage.getItem('simple-mode'); } catch (e) { /* ignore */ }
    applySimple(fromUrl === '1' || (fromUrl === null && stored === '1'));
    toggle.addEventListener('change', () => {
        applySimple(toggle.checked);
        try { localStorage.setItem('simple-mode', toggle.checked ? '1' : '0'); } catch (e) { /* private mode */ }
        const url = new URL(location.href);
        if (url.searchParams.has('simple')) {
            url.searchParams.delete('simple');
            history.replaceState(history.state, '', url);
        }
    });
    const isSimple = () => document.body.classList.contains('simple-mode');

    // ----- Visual summaries -----
    // Hovering shows a preview; clicking the link or the preview opens it full size.
    const lightbox = document.querySelector('.lightbox');
    const lbTitle = lightbox.querySelector('.lightbox-title');
    const lbImg = lightbox.querySelector('img');
    const lbCap = lightbox.querySelector('.lightbox-cap');
    const lbFlip = lightbox.querySelector('.lightbox-flip');
    let lbViz = null;

    // Each preview holds a science version (.sci) and, when available, an analogy (.simple).
    const versionOf = (v, simple) => {
        const cls = simple && v.querySelector('.viz-pop img.simple') ? 'simple' : 'sci';
        const img = v.querySelector(`.viz-pop img.${cls}`) || v.querySelector('.viz-pop img');
        const cap = v.querySelector(`.viz-pop .viz-cap.${cls}`) || v.querySelector('.viz-pop .viz-cap');
        return { simple: cls === 'simple', img, cap };
    };

    const showInLightbox = (v, simple) => {
        const ver = versionOf(v, simple);
        lbImg.src = ver.img.getAttribute('src');
        lbImg.alt = ver.img.alt;
        lbCap.textContent = ver.cap.textContent;
        const hasAnalogy = !!v.querySelector('.viz-pop img.simple');
        lbFlip.hidden = !hasAnalogy;
        lbFlip.textContent = ver.simple ? 'Show the science version' : 'Show the everyday analogy';
        lbFlip.dataset.simple = ver.simple ? '1' : '0';
    };

    const openLightbox = (v) => {
        lbViz = v;
        const item = v.closest('.pub-item, .research-item');
        const heading = item && item.querySelector('.pub-title, h3');
        // use whichever heading text is currently visible
        let title = '';
        if (heading) {
            const visible = [...heading.querySelectorAll('.sci, .simple')].find((el) => el.offsetParent !== null);
            title = (visible || heading).textContent.trim();
        }
        lbTitle.textContent = title;
        showInLightbox(v, isSimple());
        lightbox.showModal();
    };

    lbFlip.addEventListener('click', () => showInLightbox(lbViz, lbFlip.dataset.simple !== '1'));
    lightbox.querySelector('.lightbox-close').addEventListener('click', () => lightbox.close());
    // Close on a backdrop click only. Clicks on content inside the dialog (including keyboard
    // "clicks", which report clientX/Y of 0,0) have a different target and are ignored.
    lightbox.addEventListener('click', (e) => {
        if (e.target !== lightbox) return;
        const r = lightbox.getBoundingClientRect();
        const outside = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        if (outside) lightbox.close();
    });

    // Position a preview (fixed) next to its link, always fully on screen and below the header.
    const placeViz = (v) => {
        const pop = v.querySelector('.viz-pop');
        const header = document.querySelector('.site-header').offsetHeight;
        const r = v.getBoundingClientRect();
        const w = pop.offsetWidth;
        const h = pop.offsetHeight;
        const gap = 12;
        const minTop = header + 8;
        const maxTop = window.innerHeight - h - 8;
        let top;
        if (r.top - gap - h >= minTop) top = r.top - gap - h;              // above
        else if (r.bottom + gap + h <= window.innerHeight - 8) top = r.bottom + gap; // below
        else top = Math.max(minTop, Math.min(maxTop, r.bottom + gap));       // squeeze
        const left = Math.max(16, Math.min(window.innerWidth - w - 16, r.left));
        pop.style.top = `${Math.round(top)}px`;
        pop.style.left = `${Math.round(left)}px`;
    };

    const vizzes = [...document.querySelectorAll('.viz')];
    vizzes.forEach((v) => {
        v.addEventListener('mouseenter', () => placeViz(v));
        v.querySelector('.viz-toggle').addEventListener('click', () => openLightbox(v));
        v.querySelector('.viz-pop').addEventListener('click', () => openLightbox(v));
    });
    window.addEventListener('scroll', () => {
        vizzes.forEach((v) => { if (v.matches(':hover')) placeViz(v); });
    }, { passive: true });

    document.getElementById('year').textContent = new Date().getFullYear();
});
