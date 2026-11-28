/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useEffect, useRef, useState} from 'react';

type PageKey = 'home' | 'pricing';

interface ParsedPage {
  title: string;
  styles: string;
  bodyHtml: string;
  ads: Record<string, string>;
}

const PAGE_SOURCES: Record<PageKey, string> = {
  home: '/assets/aistudio/hero-preview_d7c16b78.html',
  pricing: '/assets/aistudio/pricing-preview_04153657.html',
};

function getInitialPage(): PageKey {
  if (typeof window === 'undefined') return 'home';
  const path = window.location.pathname.toLowerCase();
  if (path.includes('pricing')) return 'pricing';
  return 'home';
}

function parsePreviewHtml(html: string): ParsedPage {
  const adsMatch = html.match(/window\.__ADS\s*=\s*(\{[\s\S]*?\});/);
  let ads: Record<string, string> = {};
  if (adsMatch) {
    try {
      ads = JSON.parse(adsMatch[1]) as Record<string, string>;
    } catch {
      ads = {};
    }
  }

  const doc = new DOMParser().parseFromString(html, 'text/html');
  const title = doc.title || 'Best Video Network';
  const styles = Array.from(doc.querySelectorAll('head style'))
    .map((el) => el.textContent || '')
    .join('\n');

  doc.body.querySelectorAll('script').forEach((scriptEl) => scriptEl.remove());
  const bodyHtml = doc.body.innerHTML;

  return {title, styles, bodyHtml, ads};
}

export default function App() {
  const [page, setPage] = useState<PageKey>(getInitialPage);
  const [pages, setPages] = useState<Partial<Record<PageKey, ParsedPage>>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [missingPageNotice, setMissingPageNotice] = useState<string | null>(
    null,
  );
  const containerRef = useRef<HTMLDivElement>(null);

  // Sync browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      setMissingPageNotice(null);
      setPage(getInitialPage());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Load requested preview page if not cached yet
  useEffect(() => {
    let cancelled = false;
    if (pages[page]) {
      document.title = pages[page]!.title;
      return;
    }

    setLoadError(null);
    fetch(PAGE_SOURCES[page])
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to load preview (${res.status})`);
        }
        return res.text();
      })
      .then((html) => {
        if (cancelled) return;
        const parsed = parsePreviewHtml(html);
        document.title = parsed.title;
        setPages((prev) => ({...prev, [page]: parsed}));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load page.',
        );
      });

    return () => {
      cancelled = true;
    };
  }, [page, pages]);

  // Inject shared original stylesheet (hero has the full CSS superset)
  const activePage = pages[page];
  const activeStyles = pages.home?.styles || activePage?.styles || '';

  useEffect(() => {
    if (!activeStyles) return;
    let styleEl = document.getElementById(
      'bvn-imported-styles',
    ) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'bvn-imported-styles';
      document.head.appendChild(styleEl);
    }
    if (styleEl.textContent !== activeStyles) {
      styleEl.textContent = activeStyles;
    }
  }, [activeStyles]);

  // Preload home in background if user landed directly on /pricing so hero CSS & ads are ready
  useEffect(() => {
    if (page === 'pricing' && !pages.home) {
      fetch(PAGE_SOURCES.home)
        .then((res) => (res.ok ? res.text() : null))
        .then((html) => {
          if (!html) return;
          const parsed = parsePreviewHtml(html);
          setPages((prev) => (prev.home ? prev : {...prev, home: parsed}));
        })
        .catch(() => {
          // Ignore background preload failure
        });
    }
  }, [page, pages.home]);

  // Wire up interactive behaviors from the imported HTML previews
  useEffect(() => {
    const root = containerRef.current;
    if (!root || !activePage) return;

    const cleanups: Array<() => void> = [];

    // 1. Footer year
    root.querySelectorAll('[data-year]').forEach((el) => {
      el.textContent = String(new Date().getFullYear());
    });

    // 2. Mobile menu toggle
    const toggle = root.querySelector<HTMLButtonElement>('.menu-toggle');
    const links = root.querySelector<HTMLElement>('#site-nav');
    if (toggle && links) {
      const onToggle = () => {
        const open = links.classList.toggle('open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && links.classList.contains('open')) {
          links.classList.remove('open');
          toggle.setAttribute('aria-expanded', 'false');
          toggle.focus();
        }
      };
      toggle.addEventListener('click', onToggle);
      document.addEventListener('keydown', onKeyDown);
      cleanups.push(() => {
        toggle.removeEventListener('click', onToggle);
        document.removeEventListener('keydown', onKeyDown);
      });
    }

    // 3. Reveal on scroll
    const reveals = root.querySelectorAll<HTMLElement>('.reveal');
    if ('IntersectionObserver' in window && reveals.length) {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('in');
              io.unobserve(entry.target);
            }
          });
        },
        {threshold: 0.12, rootMargin: '0px 0px -40px 0px'},
      );
      reveals.forEach((el) => io.observe(el));
      cleanups.push(() => io.disconnect());
    } else {
      reveals.forEach((el) => el.classList.add('in'));
    }

    // 4. Hero 3D video wall cycling + pointer parallax
    const wall = root.querySelector<HTMLElement>('[data-wall]');
    if (wall) {
      const adKeys: Record<string, string> = {
        bvn: 'ad-bvn-sign',
        yard: 'ad-yard-signs-99',
        c1: 'ad-cards-01',
        c3: 'ad-cards-03',
        c4: 'ad-cards-04',
      };
      const sets: Record<string, string[]> = {
        main: ['bvn', 'yard', 'c3', 'c1', 'c4'],
        cafe: ['c3', 'bvn', 'c4', 'yard', 'c1'],
        barber: ['c1', 'c3', 'yard', 'bvn', 'c4'],
        gym: ['c4', 'yard', 'bvn', 'c1', 'c3'],
      };
      const reduce =
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      root.querySelectorAll<HTMLElement>('[data-set]').forEach((fig, n) => {
        const box = fig.querySelector<HTMLElement>('.scr-in');
        if (!box) return;
        box.innerHTML = '';
        const setName = fig.dataset.set || '';
        const list = sets[setName] || [];
        const ads: HTMLDivElement[] = [];
        let idx = 0;

        list.forEach((key) => {
          const src = activePage.ads[adKeys[key]];
          if (!src) return;
          const el = document.createElement('div');
          el.className = 'ad ad--img';
          const img = new Image();
          img.src = src;
          img.alt = '';
          img.decoding = 'async';
          img.width = 960;
          img.height = 640;
          el.appendChild(img);
          box.appendChild(el);
          ads.push(el);
        });

        if (!ads.length) return;
        ads[0].classList.add('on');
        if (reduce || ads.length < 2) return;

        const gap = setName === 'main' ? 4200 : 3600;
        let intervalId: number | undefined;
        let resetTimerId: number | undefined;

        const startTimerId = window.setTimeout(() => {
          intervalId = window.setInterval(() => {
            const prev = ads[idx];
            idx = (idx + 1) % ads.length;
            const next = ads[idx];
            prev.classList.remove('on');
            prev.classList.add('off');
            next.classList.add('on');
            resetTimerId = window.setTimeout(() => {
              prev.style.transition = 'none';
              prev.classList.remove('off');
              void prev.offsetWidth;
              prev.style.transition = '';
            }, 750);
          }, gap);
        }, 2200 + n * 700);

        cleanups.push(() => {
          window.clearTimeout(startTimerId);
          if (intervalId !== undefined) window.clearInterval(intervalId);
          if (resetTimerId !== undefined) window.clearTimeout(resetTimerId);
        });
      });

      const hero = wall.closest<HTMLElement>('.hero');
      if (
        hero &&
        !reduce &&
        window.matchMedia('(pointer: fine)').matches
      ) {
        const onPointerMove = (e: PointerEvent) => {
          const r = hero.getBoundingClientRect();
          wall.style.setProperty(
            '--ry',
            `${-16 + ((e.clientX - r.left) / r.width - 0.5) * 10}deg`,
          );
          wall.style.setProperty(
            '--rx',
            `${5 - ((e.clientY - r.top) / r.height - 0.5) * 8}deg`,
          );
        };
        hero.addEventListener('pointermove', onPointerMove);
        cleanups.push(() =>
          hero.removeEventListener('pointermove', onPointerMove),
        );
      }
    }

    // 5. Pricing: swipeable plans on small screens
    const grid = root.querySelector<HTMLElement>('[data-fp-grid]');
    if (grid) {
      const tabs = root.querySelectorAll<HTMLButtonElement>('.fp-tabs button');
      const cards = grid.querySelectorAll<HTMLElement>('.fp-card');
      const mq = window.matchMedia('(max-width: 1060px)');

      const center = (i: number, smooth: boolean) => {
        const c = cards[i];
        if (!c) return;
        grid.scrollTo({
          left: c.offsetLeft - (grid.clientWidth - c.offsetWidth) / 2,
          behavior: smooth ? 'smooth' : 'auto',
        });
      };

      const mark = (i: number) => {
        tabs.forEach((t, n) => {
          t.setAttribute('aria-selected', n === i ? 'true' : 'false');
        });
      };

      const tabHandlers: Array<[HTMLButtonElement, () => void]> = [];
      tabs.forEach((t, n) => {
        const onClick = () => {
          mark(n);
          center(n, true);
        };
        t.addEventListener('click', onClick);
        tabHandlers.push([t, onClick]);
      });

      let raf = 0;
      const onScroll = () => {
        if (!mq.matches) return;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          const mid = grid.scrollLeft + grid.clientWidth / 2;
          let best = 0;
          let d = 1e9;
          cards.forEach((c, n) => {
            const x = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
            if (x < d) {
              d = x;
              best = n;
            }
          });
          mark(best);
        });
      };
      grid.addEventListener('scroll', onScroll, {passive: true});

      if (mq.matches) {
        grid.style.scrollBehavior = 'auto';
        center(1, false);
        mark(1);
        grid.style.scrollBehavior = '';
      }

      cleanups.push(() => {
        cancelAnimationFrame(raf);
        grid.removeEventListener('scroll', onScroll);
        tabHandlers.forEach(([t, fn]) => t.removeEventListener('click', fn));
      });
    }

    // 6. Intercept internal links between imported pages
    const onContainerClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest<HTMLAnchorElement>('a');
      if (!anchor) return;
      const href = anchor.getAttribute('href') || '';
      if (!href || href.startsWith('#') || href.startsWith('tel:') || href.startsWith('http')) {
        return;
      }

      if (href === 'index.html' || href === '/') {
        e.preventDefault();
        setMissingPageNotice(null);
        if (window.location.pathname !== '/') {
          window.history.pushState({}, '', '/');
        }
        setPage('home');
        window.scrollTo({top: 0, behavior: 'smooth'});
        return;
      }

      if (href === 'pricing.html' || href === '/pricing') {
        e.preventDefault();
        setMissingPageNotice(null);
        if (window.location.pathname !== '/pricing') {
          window.history.pushState({}, '', '/pricing');
        }
        setPage('pricing');
        window.scrollTo({top: 0, behavior: 'smooth'});
        return;
      }

      if (href.endsWith('.html') || href.includes('.html?')) {
        e.preventDefault();
        if (links?.classList.contains('open')) {
          links.classList.remove('open');
          toggle?.setAttribute('aria-expanded', 'false');
        }
        const label = anchor.textContent?.trim() || href;
        setMissingPageNotice(
          `The "${label}" page (${href}) was not included in this repository import. Call 541-916-7446 or explore Home and Membership Pricing.`,
        );
      }
    };

    root.addEventListener('click', onContainerClick);
    cleanups.push(() => root.removeEventListener('click', onContainerClick));

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [activePage]);

  if (loadError) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: '24px',
          background: '#0c0c0c',
          color: '#ffffff',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{maxWidth: 480, textAlign: 'center'}}>
          <h1 style={{marginBottom: 12}}>Best Video Network</h1>
          <p style={{color: '#b5b5b5'}}>{loadError}</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {missingPageNotice && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: 20,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1000,
            background: '#161616',
            color: '#ffffff',
            border: '2px solid #f5d90a',
            borderRadius: 14,
            padding: '12px 18px',
            maxWidth: 'min(92vw, 560px)',
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            boxShadow: '0 16px 40px rgba(0, 0, 0, 0.55)',
          }}
        >
          <span style={{fontSize: '0.95rem', lineHeight: 1.4}}>
            {missingPageNotice}
          </span>
          <button
            type="button"
            onClick={() => setMissingPageNotice(null)}
            style={{
              background: '#f5d90a',
              color: '#000',
              border: 0,
              borderRadius: 8,
              padding: '6px 12px',
              fontWeight: 700,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            Dismiss
          </button>
        </div>
      )}
      <div
        ref={containerRef}
        dangerouslySetInnerHTML={
          activePage ? {__html: activePage.bodyHtml} : undefined
        }
      />
    </>
  );
}
