/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useEffect, useRef, useState} from 'react';

type PageKey =
  | 'home'
  | 'services'
  | 'pricing'
  | 'order'
  | 'contact'
  | 'signin'
  | 'signup'
  | 'account'
  | 'ninja-strategy'
  | 'ninja-content'
  | 'ninja-network'
  | 'ninja-tech'
  | 'ninja-update'
  | 'ninja-results';

interface ParsedPage {
  title: string;
  bodyHtml: string;
}

interface AssetBundle {
  styles: string;
  ads: Record<string, string>;
  images: Record<string, string>;
}

interface UserProfile {
  name: string;
  business: string;
  email: string;
  phone: string;
  city?: string;
  password: string;
}

const USERS_STORAGE_KEY = 'bvn_users_v1';
const SESSION_STORAGE_KEY = 'bvn_session_email_v1';

const PAGE_SOURCES: Record<PageKey, string> = {
  home: '/assets/aistudio/index_422834a0.html',
  services: '/assets/aistudio/services_273d6d95.html',
  pricing: '/assets/aistudio/pricing_e01341d1.html',
  order: '/assets/aistudio/order_0fc5e4d0.html',
  contact: '/assets/aistudio/contact_cce69bc2.html',
  signin: '/assets/aistudio/signin_b58aaf1a.html',
  signup: '/assets/aistudio/signup_e580ef1a.html',
  account: '/assets/aistudio/account_fcf2d460.html',
  'ninja-strategy': '/assets/aistudio/ninja-strategy_4d28e65b.html',
  'ninja-content': '/assets/aistudio/ninja-content_b1cf970f.html',
  'ninja-network': '/assets/aistudio/ninja-network_68718e6a.html',
  'ninja-tech': '/assets/aistudio/ninja-tech_799af189.html',
  'ninja-update': '/assets/aistudio/ninja-update_6e824378.html',
  'ninja-results': '/assets/aistudio/ninja-results_bd995fcc.html',
};

const ROUTE_PATHS: Record<PageKey, string> = {
  home: '/',
  services: '/services',
  pricing: '/pricing',
  order: '/order',
  contact: '/contact',
  signin: '/signin',
  signup: '/signup',
  account: '/account',
  'ninja-strategy': '/ninja-strategy',
  'ninja-content': '/ninja-content',
  'ninja-network': '/ninja-network',
  'ninja-tech': '/ninja-tech',
  'ninja-update': '/ninja-update',
  'ninja-results': '/ninja-results',
};

const SERVICE_LABELS: Record<string, string> = {
  strategy: 'Strategy Ninja — Advertising Plan',
  content: 'Content Ninja — Ad Design & Creative',
  network: 'Network Ninja — Screen Placement',
  tech: 'Tech Ninja — Installation & Maintenance',
  update: 'Update Ninja — Electronic Ad Updates',
  results: 'Results Ninja — Performance Tracking',
};

function resolvePageFromHref(rawHref: string): {
  page: PageKey;
  query: string;
  hash: string;
} | null {
  const clean = rawHref.split('#')[0].split('?')[0].replace(/^\/+/, '').toLowerCase();
  const queryIdx = rawHref.indexOf('?');
  const hashIdx = rawHref.indexOf('#');
  let query = '';
  let hash = '';
  if (queryIdx !== -1) {
    query =
      hashIdx !== -1 && hashIdx > queryIdx
        ? rawHref.slice(queryIdx, hashIdx)
        : rawHref.slice(queryIdx);
  }
  if (hashIdx !== -1) {
    hash = rawHref.slice(hashIdx);
  }

  const map: Record<string, PageKey> = {
    '': 'home',
    'index.html': 'home',
    index: 'home',
    'services.html': 'services',
    services: 'services',
    'pricing.html': 'pricing',
    pricing: 'pricing',
    'order.html': 'order',
    order: 'order',
    'contact.html': 'contact',
    contact: 'contact',
    'signin.html': 'signin',
    signin: 'signin',
    'signup.html': 'signup',
    signup: 'signup',
    'account.html': 'account',
    account: 'account',
    'ninja-strategy.html': 'ninja-strategy',
    'ninja-strategy': 'ninja-strategy',
    'ninja-content.html': 'ninja-content',
    'ninja-content': 'ninja-content',
    'ninja-network.html': 'ninja-network',
    'ninja-network': 'ninja-network',
    'ninja-tech.html': 'ninja-tech',
    'ninja-tech': 'ninja-tech',
    'ninja-update.html': 'ninja-update',
    'ninja-update': 'ninja-update',
    'ninja-results.html': 'ninja-results',
    'ninja-results': 'ninja-results',
  };

  const page = map[clean];
  return page ? {page, query, hash} : null;
}

function getInitialRoute(): {page: PageKey; query: string; hash: string} {
  if (typeof window === 'undefined') {
    return {page: 'home', query: '', hash: ''};
  }
  const resolved = resolvePageFromHref(
    window.location.pathname + window.location.search + window.location.hash,
  );
  return resolved || {page: 'home', query: window.location.search, hash: window.location.hash};
}

function loadUsers(): UserProfile[] {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveUsers(users: UserProfile[]): void {
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // Ignore storage quota errors
  }
}

function getCurrentUser(): UserProfile | null {
  try {
    const email = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!email) return null;
    const users = loadUsers();
    return (
      users.find((u) => u.email.toLowerCase() === email.toLowerCase()) || null
    );
  } catch {
    return null;
  }
}

function setCurrentSession(email: string | null): void {
  try {
    if (email) {
      localStorage.setItem(SESSION_STORAGE_KEY, email);
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function extractAssetBundle(heroPreviewHtml: string): AssetBundle {
  const adsMatch = heroPreviewHtml.match(/window\.__ADS\s*=\s*(\{[\s\S]*?\});/);
  let ads: Record<string, string> = {};
  if (adsMatch) {
    try {
      ads = JSON.parse(adsMatch[1]) as Record<string, string>;
    } catch {
      ads = {};
    }
  }

  const doc = new DOMParser().parseFromString(heroPreviewHtml, 'text/html');
  const styles = Array.from(doc.querySelectorAll('head style'))
    .map((el) => el.textContent || '')
    .join('\n');

  const getImg = (selector: string): string =>
    doc.querySelector<HTMLImageElement>(selector)?.getAttribute('src') || '';

  const logo = getImg('img[alt="Best Video Network logo"]');
  const heroNinja = '/assets/aistudio/ninja_a5f18df3.png';
  const ninjaOnly = getImg('.rv-ninja img');

  const images: Record<string, string> = {
    'assets/img/logo.png': logo,
    'assets/img/hero-ninja.png': heroNinja,
    'assets/img/01_ninja_reading_book.png': getImg(
      'img[alt="Strategy Ninja mascot"]',
    ),
    'assets/img/03_ninja_pointing.png': getImg(
      'img[alt="Content Ninja mascot"]',
    ),
    'assets/img/02_ninja_laptop.png': getImg(
      'img[alt="Network Ninja mascot"]',
    ),
    'assets/img/04_ninja_wrench.png': getImg('img[alt="Tech Ninja mascot"]'),
    'assets/img/05_ninja_envelope.png': getImg(
      'img[alt="Update Ninja mascot"]',
    ),
    'assets/img/06_ninja_growth_chart.png': getImg(
      'img[alt="Results Ninja mascot"]',
    ),
    'assets/img/ninja-only.png': ninjaOnly,
    'assets/img/crouch.png': ninjaOnly || heroNinja,
  };

  return {styles, ads, images};
}

function parsePageHtml(
  html: string,
  images: Record<string, string>,
): ParsedPage {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const title = doc.title || 'Best Video Network';

  doc.body.querySelectorAll('script').forEach((scriptEl) => scriptEl.remove());

  // Replace relative assets/img/* URLs with extracted data URIs
  doc.body.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    const src = img.getAttribute('src') || '';
    if (images[src]) {
      img.setAttribute('src', images[src]);
    }
    if (img.classList.contains('wall-ninja')) {
      img.setAttribute('width', '992');
      img.setAttribute('height', '1087');
      if (!img.getAttribute('alt')) {
        img.setAttribute('alt', 'Best Video Network ninja mascot');
      }
    }
  });

  // Add #team anchor on the home page ninja section for breadcrumb navigation
  const teamSection = doc.body.querySelector(
    'section[aria-labelledby="ninja-title"]',
  );
  if (teamSection && !teamSection.id) {
    teamSection.id = 'team';
  }

  // Append partners credit at the very bottom of the site footer
  const footerContainer = doc.body.querySelector('.site-footer .container');
  if (footerContainer && !footerContainer.querySelector('.footer-partners')) {
    const partners = doc.createElement('div');
    partners.className = 'footer-partners';
    partners.innerHTML =
      'Proudly hosted and powered by our partners - <a href="https://leadnestit.com" target="_blank" rel="noopener noreferrer">LeadNestIT.com</a> &amp; <a href="https://signsdelivered.com" target="_blank" rel="noopener noreferrer">SignsDelivered.com</a>';
    footerContainer.appendChild(partners);
  }

  return {title, bodyHtml: doc.body.innerHTML};
}

export default function App() {
  const [route, setRoute] = useState(getInitialRoute);
  const [bundle, setBundle] = useState<AssetBundle | null>(null);
  const [pages, setPages] = useState<Partial<Record<PageKey, ParsedPage>>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [authVersion, setAuthVersion] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const navigate = (
    page: PageKey,
    query = '',
    hash = '',
    replace = false,
  ) => {
    const targetUrl = ROUTE_PATHS[page] + query + hash;
    if (replace) {
      window.history.replaceState({}, '', targetUrl);
    } else if (
      window.location.pathname + window.location.search + window.location.hash !==
      targetUrl
    ) {
      window.history.pushState({}, '', targetUrl);
    }
    setRoute({page, query, hash});
    if (!hash) {
      window.scrollTo({top: 0, behavior: 'smooth'});
    }
  };

  // Browser back/forward sync
  useEffect(() => {
    const onPopState = () => {
      setRoute(getInitialRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Load shared CSS + image bundle once from hero-preview
  useEffect(() => {
    let cancelled = false;
    fetch('/assets/aistudio/hero-preview_d7c16b78.html')
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to load assets (${res.status})`);
        }
        return res.text();
      })
      .then((html) => {
        if (cancelled) return;
        setBundle(extractAssetBundle(html));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load site assets.',
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Inject shared CSS + crossfade + mobile-friendly polish overrides
  useEffect(() => {
    if (!bundle?.styles) return;
    let styleEl = document.getElementById(
      'bvn-imported-styles',
    ) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'bvn-imported-styles';
      document.head.appendChild(styleEl);
    }

    const enhancementsCss = `
      .scr-in .ad {
        clip-path: none;
        opacity: 0;
        z-index: 1;
        transition: opacity .85s ease-in-out;
      }
      .scr-in .ad.on {
        clip-path: none;
        opacity: 1;
        z-index: 2;
      }
      .scr-in .ad.off {
        clip-path: none;
        opacity: 0;
        z-index: 1;
      }
      .ad--img img {
        object-fit: cover;
        object-position: center;
        transform: scale(1);
      }
      @keyframes ad-zoom {
        from { transform: scale(1.03); }
        to { transform: scale(1); }
      }
      /* Mobile-friendly smoothness & touch ergonomics */
      .btn, .choice span, .fp-btn, .fp-tabs button, .menu-toggle, .nav-links a, .terms summary, .plan-pick {
        -webkit-tap-highlight-color: transparent;
        touch-action: manipulation;
      }
      .bvn-service-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        background: #1d1a05;
        border: 2px solid var(--yellow);
        border-radius: 14px;
        padding: 12px 16px;
        margin-bottom: 22px;
        color: #fff;
      }
      .bvn-service-banner strong {
        color: var(--yellow);
        font-family: var(--font-head);
        font-size: 1.15rem;
        letter-spacing: .03em;
        text-transform: uppercase;
      }
      /* Compact inner page headers & reduce empty vertical/horizontal voids */
      .page-hero {
        padding: clamp(20px, 3vw, 34px) 0 clamp(18px, 2.5vw, 28px);
      }
      .page-hero:not(:has(h1)) {
        padding: 14px 0;
      }
      .page-hero:not(.page-hero--flyer) h1 {
        font-size: clamp(2.1rem, 4vw + .4rem, 3.4rem);
        margin-bottom: 0.25em;
      }
      .page-hero .breadcrumb {
        margin-bottom: 8px;
      }
      .page-hero .eyebrow {
        margin-bottom: 6px;
      }
      .page-hero .lead {
        margin-top: 6px;
        margin-bottom: 0;
      }
      .page-hero::before {
        opacity: .12;
      }
      .page-hero::after {
        bottom: -20px;
        opacity: .14;
      }
      .page-hero + .section {
        padding-top: clamp(24px, 3.5vw, 44px);
        padding-bottom: clamp(44px, 6vw, 76px);
      }
      main:has(.auth-wrap) .page-hero .container {
        text-align: center;
      }
      main:has(.auth-wrap) .page-hero .lead {
        margin-inline: auto;
      }
      main:has(.auth-wrap) .page-hero + .section {
        padding-top: clamp(20px, 3vw, 32px);
      }
      /* Full-body hero ninja positioning & subtle contrast glow */
      .wall::after {
        content: '';
        position: absolute;
        right: -2%;
        bottom: 0;
        width: 44%;
        height: 54%;
        background: radial-gradient(closest-side, rgba(215, 25, 32, .22), rgba(255, 255, 255, .07) 52%, transparent 80%);
        pointer-events: none;
        z-index: 4;
      }
      .wall-ninja {
        right: -1%;
        bottom: -2%;
        width: clamp(160px, 41%, 258px);
        max-height: 54%;
        object-fit: contain;
        z-index: 5;
        pointer-events: none;
        filter: drop-shadow(0 14px 24px rgba(0, 0, 0, .92)) drop-shadow(0 0 10px rgba(255, 255, 255, .14));
      }
      @media (max-width: 880px) {
        .wall {
          width: min(100%, 440px);
          margin: 12px auto 6px;
        }
        .wall-ninja {
          right: 0;
          bottom: 0;
          width: 39%;
          max-height: 48%;
        }
      }
      @media (max-width: 768px) {
        .page-hero {
          padding: 18px 0 16px;
        }
        .page-hero + .section {
          padding-top: 20px;
          padding-bottom: 40px;
        }
        .field input, .field textarea, .field select {
          box-sizing: border-box;
          width: 100%;
          min-width: 0;
          max-width: 100%;
          font-size: 16px;
        }
        .form-grid > *,
        .field {
          min-width: 0;
          max-width: 100%;
        }
        .field input[type="date"] {
          -webkit-appearance: none;
          appearance: none;
          display: flex;
          align-items: center;
          height: 50px;
          min-height: 50px;
          max-height: 50px;
          padding: 0 14px;
          line-height: 1.2;
          text-align: left;
          overflow: hidden;
        }
        .field input[type="date"]::-webkit-date-and-time-value {
          text-align: left;
          margin: 0;
        }
        .nav-links {
          box-shadow: 0 20px 40px rgba(0, 0, 0, .65);
        }
        .form-card, .auth-card {
          border-radius: 18px;
          padding: 20px 16px;
          overflow: hidden;
        }
        .choice span {
          padding: 14px 16px;
        }
        .terms summary {
          font-size: 1.05rem;
          padding: 14px 0;
        }
      }
      @media (max-width: 640px) {
        .form-grid,
        .choice-group--3 {
          grid-template-columns: minmax(0, 1fr);
        }
        .hero {
          padding: 28px 0 36px;
        }
        .wall {
          width: min(100%, 380px);
          margin: 14px auto 4px;
        }
        .wall-ninja {
          right: 0;
          bottom: 0;
          width: 38%;
          max-height: 46%;
        }
        .form-actions .btn,
        .auth-actions .btn {
          width: 100%;
        }
        .auth-actions {
          flex-direction: column;
          align-items: stretch;
        }
        .auth-switch {
          text-align: center;
          padding-top: 4px;
        }
        .contact-card {
          padding: 16px;
        }
      }
      /* Sample-design Pricing flyer visual parity (desktop + smooth mobile) */
      .page-hero--flyer {
        background:
          radial-gradient(620px 320px at 32% 45%, rgba(215, 25, 32, .26), transparent 72%),
          radial-gradient(460px 260px at 80% 35%, rgba(255, 200, 0, .11), transparent 70%),
          transparent;
        border-bottom: 1px solid rgba(255, 255, 255, .1);
      }
      .page-hero--flyer::before,
      .page-hero--flyer::after {
        display: none;
      }
      .fp-t1,
      .fp-t2 {
        position: relative;
        display: inline-block;
        padding-inline: 0.14em;
      }
      .fp-stamp {
        color: #fff;
        background: #050505;
        border: 2px solid #fff;
        box-shadow: 0 0 0 3px #000, 0 14px 34px -8px rgba(215, 25, 32, .65);
      }
      .fp-stamp b {
        color: #ffe600;
        font-weight: 400;
      }
      .fp-card {
        box-shadow: 0 0 0 3px #fff, 0 0 36px -2px var(--c), 0 26px 46px -18px #000;
      }
      .fp-feat-tv span b {
        font-weight: 900;
        letter-spacing: .01em;
        color: #111;
      }
      .fp-price {
        display: grid;
        grid-template-columns: .94fr 1.26fr;
        align-items: end;
        gap: 8px;
        margin-top: 14px;
      }
      .fp-reg {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-end;
        text-align: center;
        padding-right: 8px;
        padding-bottom: 4px;
        border-right: 2px solid #d4d4d4;
      }
      .fp-base {
        display: flex;
        flex-direction: column;
        align-items: center;
        margin-bottom: 4px;
      }
      .fp-base strong {
        display: block;
        font: 800 clamp(1.75rem, 2.4vw, 2.3rem)/.92 var(--font-head);
        color: #6b7078;
        letter-spacing: .01em;
      }
      .fp-base span {
        display: block;
        font: 800 .95rem/1 var(--font-head);
        color: #111;
        letter-spacing: .05em;
        text-transform: uppercase;
      }
      .fp-reg > b {
        display: block;
        font: 800 clamp(2.15rem, 3vw, 2.85rem)/.92 var(--font-head);
        color: #000;
      }
      .fp-reg > span {
        display: block;
        margin-top: 2px;
        font: 800 .68rem/1.1 var(--font-body);
        font-style: italic;
        text-transform: none;
        color: #111;
      }
      .fp-promo {
        position: relative;
        text-align: center;
        padding-top: 38px;
        padding-bottom: 2px;
        isolation: isolate;
      }
      .fp-promo::before {
        top: 24px;
        bottom: 10px;
        background: radial-gradient(closest-side, #fff34f 34%, #ffe600 66%, rgba(255, 230, 0, 0) 100%);
      }
      .fp-grand {
        padding: 5px 15px;
        font-size: .95rem;
        box-shadow: 0 3px 8px rgba(0, 0, 0, .24);
      }
      .fp-promo strong {
        font-size: clamp(2.95rem, 4.3vw, 4.3rem);
        line-height: .88;
        color: #e11d27;
        text-shadow: 2px 2px 0 #fff, -1px -1px 0 #fff, 3px 3px 0 rgba(0, 0, 0, .18);
      }
      .fp-promo > span {
        display: block;
        margin-top: 2px;
        font-weight: 800;
        font-style: italic;
        font-size: .7rem;
        line-height: 1.1;
        color: #000;
      }
      .fp-save {
        margin: 14px -22px 0;
        padding: 13px 16px 11px;
        clip-path: polygon(0 8%, 4% 0, 10% 6%, 18% 0, 26% 7%, 36% 0, 46% 6%, 56% 0, 66% 7%, 76% 0, 86% 6%, 94% 0, 100% 7%, 100% 93%, 94% 100%, 86% 94%, 76% 100%, 66% 93%, 56% 100%, 46% 94%, 36% 100%, 26% 93%, 18% 100%, 10% 94%, 4% 100%, 0 92%);
      }
      .fp-save span {
        font-size: clamp(1.15rem, 1.7vw, 1.38rem);
      }
      .fp-save strong {
        font-size: clamp(1.85rem, 2.7vw, 2.45rem);
      }
      .fp-strip {
        background: #050505;
        box-shadow: 0 18px 40px -20px rgba(0, 0, 0, .9);
      }
      .fp-strip .fp-ic {
        background: rgba(255, 255, 255, .07);
      }
      @keyframes fp-fade {
        from { opacity: 0; transform: translateY(6px); }
        to { opacity: 1; transform: none; }
      }
      @media (max-width: 1060px) {
        .page-hero + .section.fp-section {
          padding-top: 16px;
          padding-bottom: 36px;
        }
        .fp-tabs {
          position: static;
          margin: 0 auto 8px;
          width: calc(100% - 28px);
        }
        .fp-grid {
          display: block;
          overflow: visible;
          padding: 44px 18px 24px;
        }
        .fp-card {
          display: none;
          width: 100%;
          max-width: 420px;
          margin-inline: auto;
        }
        .fp-card.is-active {
          display: flex;
          animation: fp-fade .24s ease;
        }
        .fp-note {
          margin: 6px 16px 0;
        }
      }
      @media (max-width: 700px) {
        .page-hero--flyer {
          padding: 18px 0 22px;
        }
        .fp-hero {
          grid-template-columns: 1fr;
          text-align: center;
          justify-items: center;
          gap: 14px;
        }
        .fp-title {
          display: flex;
          flex-direction: column;
          align-items: center;
          width: 100%;
        }
        .fp-title .breadcrumb {
          margin-bottom: 6px;
        }
        .fp-title h1 {
          align-items: center;
          transform-origin: center;
          font-size: clamp(2.65rem, 12vw, 3.6rem);
          line-height: .88;
          overflow: visible;
        }
        .fp-sub {
          margin-top: 8px;
          font-size: .98rem;
          max-width: 32ch;
        }
        .fp-stamp {
          justify-self: center;
          font-size: 1.24rem;
          padding: 10px 20px;
          transform: rotate(-2deg);
        }
        .fp-grid {
          padding: 42px 18px 22px;
        }
        .fp-card {
          max-width: 400px;
          padding: 48px 16px 16px;
          border-width: 6px;
          border-radius: 24px;
        }
        .fp-badge {
          top: -36px;
          width: 70px;
          height: 70px;
        }
        .fp-badge .fp-ic {
          width: 36px;
          height: 36px;
        }
        .fp-card--blue .fp-badge {
          left: 20px;
          transform: none;
        }
        .fp-ribbon {
          top: -22px;
          right: 12px;
          left: auto;
          transform: none;
          padding: 6px 16px;
          font-size: 1rem;
        }
        .fp-name {
          font-size: 3rem;
          line-height: .94;
        }
        .fp-tag {
          margin: 4px 0 8px;
        }
        .fp-feats li {
          padding: 7px 0;
          gap: 10px;
          font-size: .92rem;
        }
        .fp-feats .fp-ic {
          width: 30px;
          height: 30px;
          padding: 6px;
        }
        .fp-save {
          margin: 12px -16px 0;
          padding: 11px 14px 9px;
        }
        .fp-btn {
          margin-top: 12px;
          padding: 12px;
          font-size: 1.4rem;
        }
      }
      @media (max-width: 640px) {
        .fp-price {
          grid-template-columns: .94fr 1.26fr;
          gap: 6px;
          margin-top: 10px;
        }
        .fp-reg {
          padding-right: 6px;
        }
        .fp-base strong {
          font-size: 1.55rem;
        }
        .fp-base span {
          font-size: .82rem;
        }
        .fp-reg > b {
          font-size: 1.95rem;
        }
        .fp-promo {
          padding-top: 34px;
        }
        .fp-grand {
          font-size: .84rem;
          padding: 4px 12px;
        }
        .fp-promo strong {
          font-size: 2.75rem;
        }
        .fp-reg > span,
        .fp-promo > span {
          font-size: .62rem;
        }
        .fp-save strong {
          font-size: 1.72rem;
        }
      }
      .footer-partners {
        margin-top: 14px;
        padding-top: 14px;
        border-top: 1px solid rgba(255, 255, 255, .08);
        text-align: center;
        color: var(--muted);
        font-size: .88rem;
        line-height: 1.5;
      }
      .footer-partners a {
        color: var(--yellow);
        font-weight: 700;
        text-decoration: none;
      }
      .footer-partners a:hover {
        color: #fff;
        text-decoration: underline;
      }
    `;

    const nextCss = bundle.styles + '\n' + enhancementsCss;
    if (styleEl.textContent !== nextCss) {
      styleEl.textContent = nextCss;
    }
  }, [bundle]);

  // Fetch & parse current page once bundle images are ready
  useEffect(() => {
    if (!bundle) return;
    let cancelled = false;
    const cached = pages[route.page];
    if (cached) {
      document.title = cached.title;
      return;
    }

    setLoadError(null);
    fetch(PAGE_SOURCES[route.page])
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to load page (${res.status})`);
        }
        return res.text();
      })
      .then((html) => {
        if (cancelled) return;
        const parsed = parsePageHtml(html, bundle.images);
        document.title = parsed.title;
        setPages((prev) => ({...prev, [route.page]: parsed}));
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
  }, [bundle, route.page, pages]);

  const activePage = pages[route.page];

  // Scroll to hash if present (e.g. index.html#team)
  useEffect(() => {
    if (!activePage || !route.hash) return;
    const id = route.hash.slice(1);
    const target = document.getElementById(id);
    if (target) {
      window.setTimeout(() => {
        target.scrollIntoView({behavior: 'smooth', block: 'start'});
      }, 60);
    }
  }, [activePage, route.hash]);

  // Wire all interactive behaviors for the active page
  useEffect(() => {
    const root = containerRef.current;
    if (!root || !activePage || !bundle) return;

    const cleanups: Array<() => void> = [];

    // 1. Footer year
    root.querySelectorAll('[data-year]').forEach((el) => {
      el.textContent = String(new Date().getFullYear());
    });

    // 2. Sync header Sign in / My profile link with current session
    const currentUser = getCurrentUser();
    const authNavLink = root.querySelector<HTMLAnchorElement>(
      '#site-nav a[href="signin.html"], #site-nav a[href="account.html"]',
    );
    if (authNavLink) {
      if (currentUser) {
        authNavLink.textContent = 'My profile';
        authNavLink.setAttribute('href', 'account.html');
        if (route.page === 'account') {
          authNavLink.setAttribute('aria-current', 'page');
        } else {
          authNavLink.removeAttribute('aria-current');
        }
      } else {
        authNavLink.textContent = 'Sign in';
        authNavLink.setAttribute('href', 'signin.html');
        if (route.page === 'signin' || route.page === 'signup') {
          authNavLink.setAttribute('aria-current', 'page');
        }
      }
    }

    // 3. Mobile menu toggle + outside click + Escape close
    const toggle = root.querySelector<HTMLButtonElement>('.menu-toggle');
    const links = root.querySelector<HTMLElement>('#site-nav');
    const closeMenu = () => {
      if (!links || !toggle) return;
      links.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open menu');
    };
    if (toggle && links) {
      const onToggle = () => {
        const open = links.classList.toggle('open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && links.classList.contains('open')) {
          closeMenu();
          toggle.focus();
        }
      };
      const onDocClick = (e: MouseEvent) => {
        if (!links.classList.contains('open')) return;
        const target = e.target as Node | null;
        if (
          target &&
          !links.contains(target) &&
          !toggle.contains(target)
        ) {
          closeMenu();
        }
      };
      toggle.addEventListener('click', onToggle);
      document.addEventListener('keydown', onKeyDown);
      document.addEventListener('click', onDocClick);
      cleanups.push(() => {
        toggle.removeEventListener('click', onToggle);
        document.removeEventListener('keydown', onKeyDown);
        document.removeEventListener('click', onDocClick);
      });
    }

    // 4. Reveal on scroll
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
        {threshold: 0.08, rootMargin: '0px 0px -24px 0px'},
      );
      reveals.forEach((el) => io.observe(el));
      cleanups.push(() => io.disconnect());
    } else {
      reveals.forEach((el) => el.classList.add('in'));
    }

    // 5. Hero 3D video wall cycling + pointer parallax
    const wall = root.querySelector<HTMLElement>('[data-wall]');
    if (wall) {
      const adSources: Record<string, string | undefined> = {
        bbq: '/assets/aistudio/8afb1b8b-2b45-4a77-9cbc-95b10e69d59e_79431afd.jpeg',
        atv: '/assets/aistudio/f4ba0b62-eb42-4ee1-82e8-1aabd83b6fc5_62b5c1b4.jpeg',
        brows: '/assets/aistudio/2fe80b1c-2b2b-46c3-a28a-21301161df81_8ae905ad.jpeg',
        claw: '/assets/aistudio/2bb6dd1d-4538-4580-bf73-4b1ed668ad61_9fbc51e8.jpeg',
        tattoo: '/assets/aistudio/bcac2f54-56ad-49c5-b4de-2b41bd579fd1_04f970ad.jpeg',
        bvnSeen: '/assets/aistudio/ee58e210-8934-4462-aeda-1f1b5cebf9a2_5ff838ff.jpeg',
        bvnSupport: '/assets/aistudio/57e0c1f2-87b2-445e-93be-b161a3571741_d97b0ede.jpeg',
        yard: bundle.ads['ad-yard-signs-99'],
        c1: bundle.ads['ad-cards-01'],
        c3: bundle.ads['ad-cards-03'],
        c4: bundle.ads['ad-cards-04'],
      };
      const sets: Record<string, string[]> = {
        cafe: ['bbq', 'brows', 'yard'],
        barber: ['atv', 'tattoo', 'c1'],
        gym: ['claw', 'c3', 'c4'],
        main: ['bvnSeen', 'bvnSupport'],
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
          const src = adSources[key];
          if (!src) return;
          const el = document.createElement('div');
          el.className = 'ad ad--img';
          const img = new Image();
          img.src = src;
          img.alt = '';
          img.loading = 'eager';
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
              prev.classList.remove('off');
            }, 900);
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

    // 6. Pricing: tab switcher & touch swipe on small screens (avoids flex height gap)
    const grid = root.querySelector<HTMLElement>('[data-fp-grid]');
    if (grid) {
      const tabs = root.querySelectorAll<HTMLButtonElement>('.fp-tabs button');
      const cards = grid.querySelectorAll<HTMLElement>('.fp-card');
      const mq = window.matchMedia('(max-width: 1060px)');
      let activeIdx = 1;

      const setActive = (i: number) => {
        const clamped = Math.max(0, Math.min(cards.length - 1, i));
        activeIdx = clamped;
        tabs.forEach((t, n) => {
          t.setAttribute('aria-selected', n === clamped ? 'true' : 'false');
        });
        cards.forEach((c, n) => {
          c.classList.toggle('is-active', n === clamped);
        });
      };

      const tabHandlers: Array<[HTMLButtonElement, () => void]> = [];
      tabs.forEach((t, n) => {
        const onClick = () => {
          setActive(n);
        };
        t.addEventListener('click', onClick);
        tabHandlers.push([t, onClick]);
      });

      let touchStartX = 0;
      let touchStartY = 0;
      const onTouchStart = (e: TouchEvent) => {
        if (!mq.matches || e.touches.length !== 1) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      };
      const onTouchEnd = (e: TouchEvent) => {
        if (!mq.matches || e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
          if (dx < 0 && activeIdx < cards.length - 1) {
            setActive(activeIdx + 1);
          } else if (dx > 0 && activeIdx > 0) {
            setActive(activeIdx - 1);
          }
        }
      };
      grid.addEventListener('touchstart', onTouchStart, {passive: true});
      grid.addEventListener('touchend', onTouchEnd, {passive: true});

      setActive(1);

      cleanups.push(() => {
        grid.removeEventListener('touchstart', onTouchStart);
        grid.removeEventListener('touchend', onTouchEnd);
        tabHandlers.forEach(([t, fn]) => t.removeEventListener('click', fn));
      });
    }

    // 7. Order page query params (?plan=... & ?service=...) and user prefill
    if (route.page === 'order') {
      const params = new URLSearchParams(route.query || window.location.search);
      const selectedPlan = params.get('plan')?.toLowerCase();
      if (selectedPlan) {
        const planInput = root.querySelector<HTMLInputElement>(
          `input[name="plan"][value="${selectedPlan}"]`,
        );
        if (planInput) {
          planInput.checked = true;
        }
      }

      const selectedService = params.get('service')?.toLowerCase();
      const formCard = root.querySelector<HTMLElement>('.form-card');
      if (selectedService && SERVICE_LABELS[selectedService] && formCard) {
        const existingBanner = formCard.querySelector('.bvn-service-banner');
        if (!existingBanner) {
          const banner = document.createElement('div');
          banner.className = 'bvn-service-banner';
          banner.innerHTML = `<span>Selected service: <strong>${SERVICE_LABELS[selectedService]}</strong></span>`;
          formCard.prepend(banner);
        }
      }

      const dateInput = root.querySelector<HTMLInputElement>('#sdate');
      if (dateInput && !dateInput.value) {
        dateInput.value = new Date().toISOString().split('T')[0];
      }

      if (currentUser) {
        const biz = root.querySelector<HTMLInputElement>('#biz');
        const contact = root.querySelector<HTMLInputElement>('#contact');
        const phone = root.querySelector<HTMLInputElement>('#phone');
        const email = root.querySelector<HTMLInputElement>('#email');
        if (biz && !biz.value) biz.value = currentUser.business;
        if (contact && !contact.value) contact.value = currentUser.name;
        if (phone && !phone.value) phone.value = currentUser.phone;
        if (email && !email.value) email.value = currentUser.email;
      }
    }

    if (route.page === 'contact' && currentUser) {
      const cname = root.querySelector<HTMLInputElement>('#cname');
      const cbiz = root.querySelector<HTMLInputElement>('#cbiz');
      const cemail = root.querySelector<HTMLInputElement>('#cemail');
      const cphone = root.querySelector<HTMLInputElement>('#cphone');
      if (cname && !cname.value) cname.value = currentUser.name;
      if (cbiz && !cbiz.value) cbiz.value = currentUser.business;
      if (cemail && !cemail.value) cemail.value = currentUser.email;
      if (cphone && !cphone.value) cphone.value = currentUser.phone;
    }

    // 8. Generic form validation for Order and Contact forms (form[data-validate])
    const rules = {
      required: (v: string) => v.trim().length > 0,
      email: (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()),
      phone: (v: string) => v.replace(/\D/g, '').length >= 10,
      zip: (v: string) => /^\d{5}(-\d{4})?$/.test(v.trim()),
    };
    const messages: Record<string, string> = {
      required: 'This field is required.',
      email: 'Please enter a valid email address.',
      phone: 'Please enter a valid phone number (10 digits).',
      zip: 'Please enter a valid ZIP code.',
    };

    const getFieldProblem = (
      input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
    ): string | null => {
      if (input instanceof HTMLInputElement && input.type === 'radio') {
        return root.querySelector(
          `input[name="${input.name}"]:checked`,
        )
          ? null
          : 'required';
      }
      if (input instanceof HTMLInputElement && input.type === 'checkbox') {
        return input.checked ? null : 'required';
      }
      const value = input.value || '';
      if (input.hasAttribute('required') && !rules.required(value)) {
        return 'required';
      }
      if (!value.trim()) return null;
      const t = input.dataset.rule;
      if (t && t in rules && !rules[t as keyof typeof rules](value)) {
        return t;
      }
      return null;
    };

    const validateDataFormField = (
      input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
    ): boolean => {
      const problem = getFieldProblem(input);
      const container =
        input.closest('.field') ||
        input.closest('fieldset') ||
        input.closest('.form-section');
      const err = container?.querySelector<HTMLElement>('.error') || null;
      const fieldWrap = input.closest('.field');
      if (fieldWrap) {
        fieldWrap.classList.toggle('invalid', Boolean(problem));
      }
      if (err) {
        err.textContent = problem
          ? input.dataset.error || messages[problem] || 'Invalid value.'
          : '';
        err.style.display = problem ? 'block' : '';
      }
      return !problem;
    };

    root.querySelectorAll<HTMLFormElement>('form[data-validate]').forEach((form) => {
      const success = form.parentElement?.querySelector<HTMLElement>('.form-success');
      const onSubmit = (e: SubmitEvent) => {
        e.preventDefault();
        const fields = form.querySelectorAll<
          HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >(
          'input[required], textarea[required], select[required], input[type="checkbox"][required]',
        );
        let valid = true;
        let firstBad:
          | HTMLInputElement
          | HTMLTextAreaElement
          | HTMLSelectElement
          | null = null;
        for (const f of Array.from(fields)) {
          if (!validateDataFormField(f)) {
            valid = false;
            if (!firstBad) firstBad = f;
          }
        }
        if (!valid && firstBad) {
          firstBad.scrollIntoView({behavior: 'smooth', block: 'center'});
          firstBad.focus({preventScroll: true});
          return;
        }
        form.hidden = true;
        if (success) {
          success.classList.add('show');
          success.scrollIntoView({behavior: 'smooth', block: 'center'});
          success.setAttribute('tabindex', '-1');
          success.focus({preventScroll: true});
        }
      };
      form.addEventListener('submit', onSubmit);
      cleanups.push(() => form.removeEventListener('submit', onSubmit));

      form
        .querySelectorAll<
          HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >('input, textarea, select')
        .forEach((input) => {
          const onBlur = () => {
            if (input.value || input.hasAttribute('required')) {
              validateDataFormField(input);
            }
          };
          const onInput = () => {
            const wrap = input.closest('.field');
            if (wrap?.classList.contains('invalid')) {
              validateDataFormField(input);
            }
          };
          const onChange = () => {
            if (
              input instanceof HTMLInputElement &&
              (input.type === 'checkbox' || input.type === 'radio')
            ) {
              validateDataFormField(input);
            }
          };
          input.addEventListener('blur', onBlur);
          input.addEventListener('input', onInput);
          input.addEventListener('change', onChange);
          cleanups.push(() => {
            input.removeEventListener('blur', onBlur);
            input.removeEventListener('input', onInput);
            input.removeEventListener('change', onChange);
          });
        });
    });

    // 9. Auth forms (Sign up, Sign in, Account / Profile)
    const validateAuthField = (input: HTMLInputElement): boolean => {
      const value = input.value.trim();
      let problem: string | null = null;
      if (input.hasAttribute('required') && !value) {
        problem = input.dataset.req || 'This field is required.';
      } else if (value && input.type === 'email' && !rules.email(value)) {
        problem = 'Please enter a valid email address.';
      } else if (value && input.type === 'tel' && !rules.phone(value)) {
        problem = 'Please enter a valid phone number (10 digits).';
      } else if (
        value &&
        input.dataset.min &&
        value.length < Number(input.dataset.min)
      ) {
        problem = `Must be at least ${input.dataset.min} characters.`;
      } else if (value && input.dataset.match) {
        const target = root.querySelector<HTMLInputElement>(
          `#${input.dataset.match}`,
        );
        if (target && target.value !== input.value) {
          problem = 'Passwords do not match.';
        }
      }

      const wrap = input.closest('.field');
      const err = wrap?.querySelector<HTMLElement>('.error');
      if (wrap) wrap.classList.toggle('invalid', Boolean(problem));
      if (err) {
        err.textContent = problem || '';
        err.style.display = problem ? 'block' : '';
      }
      return !problem;
    };

    const bindAuthValidation = (form: HTMLFormElement) => {
      form.querySelectorAll<HTMLInputElement>('input').forEach((input) => {
        const onBlur = () => {
          if (input.value || input.hasAttribute('required')) {
            validateAuthField(input);
          }
        };
        const onInput = () => {
          if (input.closest('.field')?.classList.contains('invalid')) {
            validateAuthField(input);
          }
        };
        input.addEventListener('blur', onBlur);
        input.addEventListener('input', onInput);
        cleanups.push(() => {
          input.removeEventListener('blur', onBlur);
          input.removeEventListener('input', onInput);
        });
      });
    };

    // Sign up form
    const signupForm = root.querySelector<HTMLFormElement>('#signupForm');
    if (signupForm) {
      bindAuthValidation(signupForm);
      const onSubmit = (e: SubmitEvent) => {
        e.preventDefault();
        const inputs = Array.from(
          signupForm.querySelectorAll<HTMLInputElement>('input'),
        );
        let firstBad: HTMLInputElement | null = null;
        for (const inp of inputs) {
          if (!validateAuthField(inp) && !firstBad) firstBad = inp;
        }
        if (firstBad) {
          firstBad.focus();
          return;
        }

        const name = (
          signupForm.querySelector<HTMLInputElement>('#su-name')?.value || ''
        ).trim();
        const business = (
          signupForm.querySelector<HTMLInputElement>('#su-business')?.value ||
          ''
        ).trim();
        const email = (
          signupForm.querySelector<HTMLInputElement>('#su-email')?.value || ''
        ).trim();
        const phone = (
          signupForm.querySelector<HTMLInputElement>('#su-phone')?.value || ''
        ).trim();
        const password =
          signupForm.querySelector<HTMLInputElement>('#su-pass')?.value || '';
        const status = root.querySelector<HTMLElement>('#su-status');

        const users = loadUsers();
        const existingIdx = users.findIndex(
          (u) => u.email.toLowerCase() === email.toLowerCase(),
        );
        const newUser: UserProfile = {
          name,
          business,
          email,
          phone,
          city: existingIdx >= 0 ? users[existingIdx].city : '',
          password,
        };
        if (existingIdx >= 0) {
          users[existingIdx] = newUser;
        } else {
          users.push(newUser);
        }
        saveUsers(users);
        setCurrentSession(email);
        if (status) {
          status.textContent = 'Account created! Opening your profile...';
        }
        setAuthVersion((v) => v + 1);
        navigate('account');
      };
      signupForm.addEventListener('submit', onSubmit);
      cleanups.push(() => signupForm.removeEventListener('submit', onSubmit));
    }

    // Sign in form
    const signinForm = root.querySelector<HTMLFormElement>('#signinForm');
    if (signinForm) {
      bindAuthValidation(signinForm);
      const onSubmit = (e: SubmitEvent) => {
        e.preventDefault();
        const inputs = Array.from(
          signinForm.querySelectorAll<HTMLInputElement>('input'),
        );
        let firstBad: HTMLInputElement | null = null;
        for (const inp of inputs) {
          if (!validateAuthField(inp) && !firstBad) firstBad = inp;
        }
        if (firstBad) {
          firstBad.focus();
          return;
        }

        const email = (
          signinForm.querySelector<HTMLInputElement>('#si-email')?.value || ''
        ).trim();
        const password =
          signinForm.querySelector<HTMLInputElement>('#si-pass')?.value || '';
        const status = root.querySelector<HTMLElement>('#si-status');

        const users = loadUsers();
        const match = users.find(
          (u) => u.email.toLowerCase() === email.toLowerCase(),
        );
        if (!match) {
          if (status) {
            status.style.color = '#ff6b70';
            status.textContent =
              'No account found for that email. Please create an account first.';
          }
          return;
        }
        if (match.password !== password) {
          if (status) {
            status.style.color = '#ff6b70';
            status.textContent = 'Incorrect password. Please try again.';
          }
          return;
        }

        setCurrentSession(match.email);
        if (status) {
          status.style.color = 'var(--yellow)';
          status.textContent = 'Signed in! Redirecting to your profile...';
        }
        setAuthVersion((v) => v + 1);
        navigate('account');
      };
      signinForm.addEventListener('submit', onSubmit);
      cleanups.push(() => signinForm.removeEventListener('submit', onSubmit));
    }

    // Account / Profile page
    if (route.page === 'account') {
      const guestCard = root.querySelector<HTMLElement>('#acc-guest');
      const memberCard = root.querySelector<HTMLElement>('#acc-member');
      const avatarEl = root.querySelector<HTMLElement>('#acc-avatar');
      const nameEl = root.querySelector<HTMLElement>('#acc-name');
      const bizEl = root.querySelector<HTMLElement>('#acc-business');
      const emailEl = root.querySelector<HTMLElement>('#acc-email');
      const profileForm = root.querySelector<HTMLFormElement>('#profileForm');
      const signoutBtn = root.querySelector<HTMLButtonElement>('#signout');

      if (!currentUser) {
        if (guestCard) guestCard.hidden = false;
        if (memberCard) memberCard.hidden = true;
      } else {
        if (guestCard) guestCard.hidden = true;
        if (memberCard) memberCard.hidden = false;
        if (avatarEl) {
          avatarEl.textContent = (
            currentUser.name ||
            currentUser.email ||
            'B'
          )
            .charAt(0)
            .toUpperCase();
        }
        if (nameEl) nameEl.textContent = currentUser.name;
        if (bizEl) bizEl.textContent = currentUser.business;
        if (emailEl) emailEl.textContent = currentUser.email;

        const pfName = root.querySelector<HTMLInputElement>('#pf-name');
        const pfBiz = root.querySelector<HTMLInputElement>('#pf-business');
        const pfPhone = root.querySelector<HTMLInputElement>('#pf-phone');
        const pfCity = root.querySelector<HTMLInputElement>('#pf-city');
        if (pfName) pfName.value = currentUser.name;
        if (pfBiz) pfBiz.value = currentUser.business;
        if (pfPhone) pfPhone.value = currentUser.phone;
        if (pfCity) pfCity.value = currentUser.city || '';
      }

      if (profileForm) {
        bindAuthValidation(profileForm);
        const onSave = (e: SubmitEvent) => {
          e.preventDefault();
          if (!currentUser) return;
          const requiredInputs = Array.from(
            profileForm.querySelectorAll<HTMLInputElement>('input[required]'),
          );
          let firstBad: HTMLInputElement | null = null;
          for (const inp of requiredInputs) {
            if (!validateAuthField(inp) && !firstBad) firstBad = inp;
          }
          if (firstBad) {
            firstBad.focus();
            return;
          }

          const updated: UserProfile = {
            ...currentUser,
            name: (
              root.querySelector<HTMLInputElement>('#pf-name')?.value || ''
            ).trim(),
            business: (
              root.querySelector<HTMLInputElement>('#pf-business')?.value || ''
            ).trim(),
            phone: (
              root.querySelector<HTMLInputElement>('#pf-phone')?.value || ''
            ).trim(),
            city: (
              root.querySelector<HTMLInputElement>('#pf-city')?.value || ''
            ).trim(),
          };
          const users = loadUsers();
          const idx = users.findIndex(
            (u) => u.email.toLowerCase() === currentUser.email.toLowerCase(),
          );
          if (idx >= 0) {
            users[idx] = updated;
          } else {
            users.push(updated);
          }
          saveUsers(users);
          if (avatarEl) {
            avatarEl.textContent = updated.name.charAt(0).toUpperCase() || 'B';
          }
          if (nameEl) nameEl.textContent = updated.name;
          if (bizEl) bizEl.textContent = updated.business;
          const status = root.querySelector<HTMLElement>('#pf-status');
          if (status) {
            status.textContent = 'Changes saved!';
          }
          setAuthVersion((v) => v + 1);
        };
        profileForm.addEventListener('submit', onSave);
        cleanups.push(() => profileForm.removeEventListener('submit', onSave));
      }

      if (signoutBtn) {
        const onSignout = () => {
          setCurrentSession(null);
          setAuthVersion((v) => v + 1);
        };
        signoutBtn.addEventListener('click', onSignout);
        cleanups.push(() => signoutBtn.removeEventListener('click', onSignout));
      }
    }

    // 10. Intercept internal navigation clicks across all 14 pages
    const onContainerClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest<HTMLAnchorElement>('a');
      if (!anchor) return;
      const href = anchor.getAttribute('href') || '';
      if (!href || href.startsWith('tel:') || href.startsWith('http')) {
        return;
      }

      if (href.startsWith('#')) {
        e.preventDefault();
        const el = document.getElementById(href.slice(1));
        if (el) {
          el.scrollIntoView({behavior: 'smooth', block: 'start'});
        }
        return;
      }

      const resolved = resolvePageFromHref(href);
      if (resolved) {
        e.preventDefault();
        closeMenu();
        navigate(resolved.page, resolved.query, resolved.hash);
      }
    };

    root.addEventListener('click', onContainerClick);
    cleanups.push(() => root.removeEventListener('click', onContainerClick));

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [activePage, bundle, route.page, route.query, authVersion]);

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
    <div
      ref={containerRef}
      dangerouslySetInnerHTML={
        activePage ? {__html: activePage.bodyHtml} : undefined
      }
    />
  );
}
