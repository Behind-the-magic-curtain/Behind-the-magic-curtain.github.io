/*
 * BEHIND THE MAGIC CURTAIN - CORE ENGINE (V3.3)
 * On-Brand Floating Toasts, Whole-Card Click Architecture, Global Search & Dynamic Renderers
 */

let dlpAttractionsCache = [];
let userCustomRatings = {};
try {
    const rawRatings = localStorage.getItem('btmc_user_dlp_ratings');
    userCustomRatings = rawRatings ? JSON.parse(rawRatings) : {};
} catch (e) {
    console.warn('Could not read user ratings from localStorage:', e);
    userCustomRatings = {};
}
let btmcToastTimer = null;

function getUrlFilterParam(key) {
    const rawHash = (window.location.hash || '').replace(/^#/, '');
    if (rawHash) {
        const directParams = new URLSearchParams(rawHash.includes('=') ? rawHash : '');
        const directVal = directParams.get(key);
        if (directVal !== null) return directVal;
        if (rawHash.includes('&')) {
            const subParams = new URLSearchParams(rawHash.split('&').slice(1).join('&'));
            const subVal = subParams.get(key);
            if (subVal !== null) return subVal;
        }
    }
    return new URLSearchParams(window.location.search).get(key);
}

// --- 0. BTMC Cookie Consent & Analytics Governance Manager ---
document.addEventListener("DOMContentLoaded", function () {
    const consentStatus = localStorage.getItem("btmc_cookie_consent");

    if (!consentStatus) {
        showCookieBanner();
    } else if (consentStatus === "accepted") {
        loadGoogleAnalytics();
    }

    initDynamicNavigation();
    initGlobalSearchTray();
    initGlobalFooter();
    initDynamicPages();
    initSwiperGalleries();
});

function showCookieBanner() {
    const banner = document.createElement("div");
    banner.id = "btmc-cookie-banner";
    banner.innerHTML = `
        <div style="position: fixed; bottom: 0; left: 0; width: 100%; background: #1a1a1a; color: #fff; padding: 15px 20px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; z-index: 9999; font-family: 'Poppins', sans-serif; box-shadow: 0 -4px 10px rgba(0,0,0,0.3); border-top: 3px solid #00838f;">
            <div style="flex: 1; min-width: 280px; margin-right: 15px; font-size: 0.9rem;">
                We use cookies to enhance your experience and analyze site traffic. Read our <a href="privacy.html" style="color: #ffd700; text-decoration: underline;">Privacy & Cookie Policy</a>.
            </div>
            <div style="display: flex; gap: 10px; margin-top: 10px;">
                <button id="btmc-accept-cookies" style="background: #00838f; color: #fff; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer; font-weight: 600; font-size: 0.9rem;">Accept All</button>
                <button id="btmc-reject-cookies" style="background: #333; color: #fff; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer; font-size: 0.9rem;">Reject</button>
            </div>
        </div>
    `;
    document.body.appendChild(banner);

    document.getElementById("btmc-accept-cookies").addEventListener("click", function () {
        localStorage.setItem("btmc_cookie_consent", "accepted");
        loadGoogleAnalytics();
        banner.remove();
    });

    document.getElementById("btmc-reject-cookies").addEventListener("click", function () {
        localStorage.setItem("btmc_cookie_consent", "rejected");
        banner.remove();
    });
}

function loadGoogleAnalytics() {
    // Dynamically inject GA4 script safely after consent
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=G-CPHCSFHVJK";
    document.head.appendChild(script);

    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-CPHCSFHVJK');
}

/* --- 1. On-Brand Toast System (Replaces window.alert) --- */
function showBtmcToast(message, type = 'toast-success', duration = 4000) {
    let toast = document.getElementById('btmc-global-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'btmc-global-toast';
        document.body.appendChild(toast);
    }

    if (btmcToastTimer) clearTimeout(btmcToastTimer);

    let icon = '<i class="fa-solid fa-circle-check" style="color:var(--color-secondary);"></i>';
    if (type === 'toast-error') icon = '<i class="fa-solid fa-circle-exclamation"></i>';
    if (type === 'toast-info') icon = '<i class="fa-solid fa-circle-info" style="color:var(--color-secondary);"></i>';

    toast.className = `show ${type}`;
    toast.innerHTML = `${icon} <span>${message}</span>`;

    btmcToastTimer = setTimeout(() => {
        toast.classList.remove('show');
    }, duration);
}
window.showBtmcToast = showBtmcToast;

function saveRatingsToDevice() {
    try {
        if (!userCustomRatings || typeof userCustomRatings !== 'object') {
            userCustomRatings = {};
        }
        localStorage.setItem('btmc_user_dlp_ratings', JSON.stringify(userCustomRatings));
        const count = Object.keys(userCustomRatings).length;
        if (count > 0) {
            showBtmcToast(`Saved ${count} custom sensory rating${count === 1 ? '' : 's'} to your device!`, 'toast-success');
        } else {
            showBtmcToast("Disneyland Paris sensory ratings saved to your device!", 'toast-success');
        }
    } catch (e) {
        console.error('Failed saving ratings to localStorage:', e);
        showBtmcToast("Could not save ratings. Please check storage permissions.", "toast-error");
    }
}
window.saveRatingsToDevice = saveRatingsToDevice;

/* --- 2. Dynamic Nav Controller --- */
async function initDynamicNavigation() {
    const navUl = document.querySelector('.main-nav ul');
    const rawPath = window.location.pathname.split('/').pop() || '';
    const isHomePage = rawPath === '' || rawPath === 'index.html';

    try {
        const res = await fetch('/data/navigation.json');
        if (res.ok) {
            const navData = await res.json();
            if (navUl && navData.items) {
                navUl.innerHTML = navData.items
                    .filter(item => item.enabled)
                    .map(item => {
                        const normalizedUrl = (item.url === 'index.html' || item.url === '/') ? '/' : item.url;
                        const isActive = normalizedUrl === '/' ? isHomePage : (rawPath === normalizedUrl.replace(/^\//, ''));
                        return `<li><a href="${normalizedUrl}" class="${isActive ? 'active' : ''}">${item.title}</a></li>`;
                    })
                    .join('');
            }
        }
    } catch (e) {
        console.warn('Navigation fallback:', e);
    }

    const navToggle = document.querySelector('.nav-toggle');
    const mainNav = document.querySelector('.main-nav');
    if (navToggle && mainNav) {
        navToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            const tray = document.getElementById('btmc-search-tray');
            if (tray && tray.classList.contains('active')) toggleSearchTray(false);
            mainNav.classList.toggle('nav-open');
        });

        document.addEventListener('click', (e) => {
            if (mainNav.classList.contains('nav-open') && !mainNav.contains(e.target) && !navToggle.contains(e.target)) {
                mainNav.classList.remove('nav-open');
            }
        });
    }
}

/* --- 3. Internal Search Engine Tray --- */
function initGlobalSearchTray() {
    const siteHeader = document.querySelector('.site-header');
    if (!siteHeader) return;

    let searchBtn = document.getElementById('btn-global-search-trigger');
    if (!searchBtn) {
        const navContainer = siteHeader.querySelector('.container');
        if (navContainer) {
            searchBtn = document.createElement('button');
            searchBtn.id = 'btn-global-search-trigger';
            searchBtn.className = 'header-search-btn';
            searchBtn.setAttribute('aria-label', 'Toggle Search Tray');
            searchBtn.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i>';
            navContainer.appendChild(searchBtn);
        }
    }

    if (!document.getElementById('btmc-search-tray')) {
        const trayHtml = `
            <div id="btmc-search-tray" class="search-dropdown-tray">
                <div class="container">
                    <div class="search-tray-inner">
                        <div class="search-input-wrap">
                            <i class="fa-solid fa-magnifying-glass search-field-icon"></i>
                            <input type="search" id="global-search-input" placeholder="Search shows, relaxed venues, ADHD/Autism/PDA parent tips..." autocomplete="off">
                            <button type="button" id="close-search-tray-btn" class="search-close-btn" aria-label="Close search">&times;</button>
                        </div>
                        <div id="global-search-results" class="search-results-dropdown" style="display:none;"></div>
                    </div>
                </div>
            </div>
        `;
        siteHeader.insertAdjacentHTML('afterend', trayHtml);

        searchBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const tray = document.getElementById('btmc-search-tray');
            toggleSearchTray(!tray.classList.contains('active'));
        });

        document.getElementById('close-search-tray-btn').addEventListener('click', () => toggleSearchTray(false));
        document.getElementById('global-search-input').addEventListener('input', debounceSearch(handleGlobalSearchInput, 250));

        document.addEventListener('click', (e) => {
            const tray = document.getElementById('btmc-search-tray');
            if (tray && tray.classList.contains('active') && !tray.contains(e.target) && !searchBtn.contains(e.target)) {
                toggleSearchTray(false);
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') toggleSearchTray(false);
        });
    }
}

function toggleSearchTray(open) {
    const tray = document.getElementById('btmc-search-tray');
    const input = document.getElementById('global-search-input');
    const results = document.getElementById('global-search-results');
    const triggerBtn = document.getElementById('btn-global-search-trigger');
    const mainNav = document.querySelector('.main-nav');

    if (!tray) return;

    if (open) {
        if (mainNav && mainNav.classList.contains('nav-open')) mainNav.classList.remove('nav-open');
        tray.classList.add('active');
        if (triggerBtn) triggerBtn.classList.add('active');
        setTimeout(() => input.focus(), 150);
    } else {
        tray.classList.remove('active');
        if (triggerBtn) triggerBtn.classList.remove('active');
        input.value = '';
        results.style.display = 'none';
        results.innerHTML = '';
    }
}

function debounceSearch(fn, delay) {
    let timer = null;
    return function (...args) {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), delay);
    };
}

const BTMC_PARENT_TIPS_INDEX = [
    {
        title: "Tips for Parents: Neurodiverse Family Theatre Guide",
        desc: "Complete parent guide for stress-free theatre trips with neurodiverse children (ADHD, Autism/ASD, PDA, AuDHD & Sensory Processing Needs).",
        url: "tips-for-parents.html",
        badge: "Parent Guide",
        keywords: "tips for parents neurodiverse neurodivergentneurodiversity adhd autism asd autistic pda pathological demand avoidance audhd sensory processing spd anxious anxiety children kids family guide"
    },
    {
        title: "PDA Profile Strategies: Protecting Autonomy & Low-Demand Theatre Trips",
        desc: "How to support children with Pathological Demand Avoidance (PDA) at the theatre using declarative language, seat/snack choices, and no-pressure exit plans.",
        url: "tips-for-parents.html#tip-pda-autonomy",
        badge: "PDA & Autism Tip",
        keywords: "pda pathological demand avoidance autonomy low demand declarative language choices anxiety meltdown overwhelm trapped autism asd audhd neurodiverse tips for parents"
    },
    {
        title: "Look for Relaxed Performances (ADHD, Autism & Sensory Friendly)",
        desc: "House lights stay dimly lit, harsh strobes and loud bangs are softened, shushing is banned, and quiet breakout rooms are available.",
        url: "tips-for-parents.html#tip-relaxed-performances",
        badge: "Relaxed Theatre Tip",
        keywords: "relaxed performance autism asd adhd pda audhd sensory friendly spd stimming fidgeting chill out room quiet space lights noise tips for parents"
    },
    {
        title: "Pre-Load with Visual Stories, Trailers & Theatre Photos",
        desc: "Reduce fear of the unknown for autistic and anxious children by previewing YouTube clips, auditorium photos, and venue Visual Stories.",
        url: "tips-for-parents.html#tip-visual-stories",
        badge: "Autism & Anxiety Tip",
        keywords: "autism asd autistic visual story social story youtube trailers photos predictability fear of the unknown anxiety pre-load audhd pda tips for parents"
    },
    {
        title: "Book an Aisle Seat for Movement & Brain Breaks",
        desc: "An aisle seat offers an immediate, low-stress exit for ADHD movement breaks, toilet trips, or PDA/Autism sensory breathers in the foyer.",
        url: "tips-for-parents.html#tip-aisle-seat",
        badge: "ADHD & PDA Tip",
        keywords: "aisle seat movement break brain break exit escape route adhd restless pda trapped autism foyer toilet tips for parents"
    },
    {
        title: "Pack a Silent Fidget Bag & Sensory Toolkit",
        desc: "Keep restless hands regulated during quieter dialogue moments with silent fidgets like Tangles, marble mesh, or soft silicone poppers.",
        url: "tips-for-parents.html#tip-fidget-bag",
        badge: "ADHD & Sensory Tip",
        keywords: "fidget bag silent fidgets tangle popper marble mesh adhd focus restless hands sensory bag toolkit spd autism tips for parents"
    },
    {
        title: "Silent Snacks & Oral Proprioceptive Regulation",
        desc: "Ditch noisy crinkly wrappers by decanting treats into tubs or pouches, and pack chewy sweets or a straw bottle for calming oral sensory input.",
        url: "tips-for-parents.html#tip-silent-snacks",
        badge: "Sensory Tip",
        keywords: "silent snacks wrappers tubs pouches chewy straw proprioceptive oral sensory regulation noise distraction autism adhd spd tips for parents"
    },
    {
        title: "Bring Familiar Ear Defenders for Live Bands & Crowd Noise",
        desc: "Packing your child's own comfortable ear defenders or noise-filtering earplugs provides an instant safety net for loud panto cheering and music.",
        url: "tips-for-parents.html#tip-ear-defenders",
        badge: "Auditory Tip",
        keywords: "ear defenders loops earplugs loud noise auditory overload sensitivity band applause shouting panto autism adhd spd sensory tips for parents"
    },
    {
        title: "Plan for Blackouts, Intervals & Transition Warnings",
        desc: "Check running times in advance and give gentle two-minute transition warnings before auditorium lights dim or intervals begin.",
        url: "tips-for-parents.html#tip-transitions-intervals",
        badge: "Autism & ADHD Tip",
        keywords: "transitions interval blackout dark running time warning schedule autism asd adhd pda waiting queues tips for parents"
    }
];

async function handleGlobalSearchInput(e) {
    const query = e.target.value.trim().toLowerCase();
    const resultsContainer = document.getElementById('global-search-results');
    if (query.length < 2) {
        resultsContainer.style.display = 'none';
        resultsContainer.innerHTML = '';
        return;
    }

    resultsContainer.style.display = 'flex';
    resultsContainer.innerHTML = '<p class="search-msg"><i class="fa-solid fa-spinner fa-spin"></i> Searching...</p>';

    try {
        const [reviews, whatson, theatres, news, dlp, guides] = await Promise.all([
            fetch('data/reviews.json').then(r => r.ok ? r.json() : []).catch(() => []),
            fetch('data/whatson.json').then(r => r.ok ? r.json() : []).catch(() => []),
            fetch('data/theatres.json').then(r => r.ok ? r.json() : []).catch(() => []),
            fetch('data/news.json').then(r => r.ok ? r.json() : []).catch(() => []),
            fetch('data/disneyland.json').then(r => r.ok ? r.json() : []).catch(() => []),
            fetch('data/guides.json').then(r => r.ok ? r.json() : []).catch(() => [])
        ]);

        let matches = [];

        BTMC_PARENT_TIPS_INDEX.forEach(tip => {
            const hay = `${tip.title} ${tip.desc} ${tip.keywords}`.toLowerCase();
            if (hay.includes(query)) {
                matches.push({
                    type: 'Tips for Parents',
                    title: tip.title,
                    desc: tip.desc,
                    url: tip.url,
                    badge: tip.badge
                });
            }
        });

        guides.forEach(g => {
            if (g.status === 'draft') return;
            const hay = `${g.title} ${g.subtitle || ''} ${g.season || ''} ${g.region || ''} ${g.standfirst || ''} ${(g.highlights || []).join(' ')} ${g.extractedText || ''}`.toLowerCase();
            if (hay.includes(query)) {
                matches.push({
                    type: 'Family Guide',
                    title: g.title,
                    desc: g.standfirst || g.subtitle || 'Free interactive & downloadable West Midlands family guide',
                    url: `family-guides.html#q=${encodeURIComponent(query)}`,
                    badge: g.season || 'Family Guide'
                });
            }
        });

        reviews.forEach(r => {
            if (r.status === 'draft') return;
            const tagKeywords = `${r.tags?.adhd ? 'adhd neurodiverse neurodivergent sensory strategy' : ''} ${r.tags?.sensory ? 'sensory notes autism asd ear defenders' : ''} ${r.age || ''}`;
            const plainTips = (r.tipsHtml || '').replace(/<[^>]+>/g, ' ');
            if (`${r.title} ${r.summary} ${r.subtitle || ''} ${tagKeywords} ${plainTips}`.toLowerCase().includes(query)) {
                matches.push({ type: 'Review', title: r.title, desc: r.summary, url: r.slug, badge: `${r.rating}★ Review` });
            }
        });

        whatson.forEach(w => {
            if (`${w.title} ${w.venue} ${w.desc}`.toLowerCase().includes(query)) {
                matches.push({ type: "What's On", title: w.title, desc: `${w.venue} • ${w.dates}`, url: `whats-on.html#q=${encodeURIComponent(w.title)}`, badge: 'Live Show' });
            }
        });

        theatres.forEach(t => {
            if (`${t.name} ${t.location} ${t.accessibility} ${t.relaxed || ''}`.toLowerCase().includes(query)) {
                matches.push({ type: 'Theatre Guide', title: t.name, desc: `${t.location} - ${t.accessibility.replace(/<[^>]+>/g, ' ').substring(0, 80)}...`, url: `theatre-guide.html#q=${encodeURIComponent(t.name)}`, badge: 'Venue' });
            }
        });

        news.forEach(n => {
            if (n.status === 'draft') return;
            if (`${n.title} ${n.summary} ${n.category || ''}`.toLowerCase().includes(query)) {
                matches.push({ type: 'News', title: n.title, desc: n.summary, url: n.slug, badge: n.category || 'News' });
            }
        });

        dlp.forEach(d => {
            if (`${d.name} ${d.land} ${d.sensoryNotes || ''} ${d.adhdTip || ''}`.toLowerCase().includes(query)) {
                matches.push({ type: 'Disneyland Paris', title: d.name, desc: `${d.park} (${d.land}) - ${d.sensoryNotes || ''}`, url: `disneyland-paris.html#interactive-rater&q=${encodeURIComponent(d.name)}`, badge: 'DLP Sensory' });
            }
        });

        if (matches.length === 0) {
            resultsContainer.innerHTML = `<p class="search-msg">No results found for "<strong>${query}</strong>".</p>`;
            return;
        }

        resultsContainer.innerHTML = matches.slice(0, 10).map(m => `
            <a href="${m.url}" class="search-result-card">
                <div class="result-header">
                    <span class="result-title">${m.title}</span>
                    <span class="result-badge">${m.badge}</span>
                </div>
                <p class="result-desc">${m.desc}</p>
            </a>
        `).join('');

    } catch (err) {
        resultsContainer.innerHTML = `<p class="search-msg" style="color:var(--color-primary);">Search error. Please try again.</p>`;
    }
}

/* --- 4. Dynamic Page Switcher --- */
function initDynamicPages() {
    if (document.getElementById('home-featured-grid') || document.querySelector('.home-featured #home-featured-grid')) loadFeaturedReviews();
    if (document.getElementById('home-featured-whatson-grid')) loadFeaturedWhatsOn();
    if (document.getElementById('home-featured-news-grid')) loadFeaturedNews();
    if (document.querySelector('#all-reviews-grid')) loadReviewsDirectory();
    if (document.querySelector('#whatson-list')) loadWhatsOnDirectory();
    if (document.querySelector('#theatre-list')) loadTheatreGuideDirectory();
    if (document.querySelector('#news-feed-list')) loadNewsDirectory();
    if (document.querySelector('#panto-list')) loadPantomimeDirectory();
    if (document.querySelector('#dlp-rater-list')) initInteractiveDisneylandRater();
    if (document.getElementById('guides-directory-list')) loadFamilyGuidesDirectory();
    if (document.body && document.body.classList.contains('page-guide-reader')) initOnPageGuideReader();
    if (document.getElementById('more-reviews-grid')) loadMoreReviewsOnArticle();
    if (document.getElementById('more-news-grid')) loadMoreNewsOnArticle();
}

/* --- 5. Interactive Disneyland Paris Rater Engine --- */
async function initInteractiveDisneylandRater() {
    const container = document.getElementById('dlp-rater-list');
    const searchInput = document.getElementById('dlp-rater-search');
    const filterBtns = document.querySelectorAll('.rater-controls-bar .filter-btn');
    if (!container) return;

    try {
        const res = await fetch('data/disneyland.json');
        if (!res.ok) throw new Error('Could not load Disneyland database');
        dlpAttractionsCache = await res.json();

        updateCustomRatedCount();

        const queryParam = getUrlFilterParam('q');
        if (queryParam && searchInput) searchInput.value = queryParam;

        let currentFilter = 'all';

        const render = () => {
            const query = searchInput ? searchInput.value.toLowerCase().trim() : '';

            const filtered = dlpAttractionsCache.filter(item => {
                const matchesType = currentFilter === 'all' || item.type === currentFilter;
                const matchesText = `${item.name} ${item.park} ${item.land} ${item.sensoryNotes || ''} ${item.adhdTip || ''}`.toLowerCase().includes(query);
                return matchesType && matchesText;
            });

            if (filtered.length === 0) {
                container.innerHTML = '<p style="text-align:center; color:#777; margin:40px 0;">No matching attractions found.</p>';
                return;
            }

            container.innerHTML = filtered.map(item => buildInteractiveRaterCard(item)).join('');
        };

        render();

        if ((window.location.hash || '').startsWith('#interactive-rater')) {
            const anchorEl = document.getElementById('interactive-rater');
            if (anchorEl) anchorEl.scrollIntoView({ behavior: 'smooth' });
        }

        window.addEventListener('hashchange', () => {
            const updatedQ = getUrlFilterParam('q');
            if (updatedQ !== null && searchInput) {
                searchInput.value = updatedQ;
                render();
            }
            if ((window.location.hash || '').startsWith('#interactive-rater')) {
                const anchorEl = document.getElementById('interactive-rater');
                if (anchorEl) anchorEl.scrollIntoView({ behavior: 'smooth' });
            }
        });

        if (searchInput) searchInput.addEventListener('input', render);

        filterBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                filterBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentFilter = btn.getAttribute('data-filter');
                render();
            });
        });

    } catch (err) {
        container.innerHTML = `<p style="text-align:center; color:#bd2419;">Failed to load Disneyland guide: ${err.message}</p>`;
    }
}

function buildInteractiveRaterCard(item) {
    const saved = userCustomRatings[item.id] || {};
    const speedVal = saved.speed !== undefined ? saved.speed : item.thrillLevel;
    const fearVal = saved.fear !== undefined ? saved.fear : item.fearFactor;
    const noiseVal = saved.noise !== undefined ? saved.noise : item.noiseLevel;
    const darkVal = saved.dark !== undefined ? saved.dark : item.darkness;

    return `
    <article class="rater-card" id="card-${item.id}">
        <div class="rater-card-left">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                <h3>${item.name}</h3>
                <span class="tag tag-age">${item.minHeight === 'None' ? 'All Heights' : item.minHeight}</span>
            </div>
            <span class="rater-park-tag"><i class="fa-solid fa-map-pin" style="color:var(--color-primary);"></i> ${item.park} • ${item.land}</span>
            <p class="rater-desc-box">${item.sensoryNotes || ''}</p>
            ${item.adhdTip ? `<div class="rater-adhd-box"><strong>Sensory Strategy:</strong> ${item.adhdTip}</div>` : ''}
        </div>
        <div class="rater-card-right">
            <div class="slider-group">
                <div class="slider-header">
                    <span>🚀 Speed / Motion</span>
                    <span class="slider-val-badge" id="val-${item.id}-speed">${speedVal} / 5 (Base: ${item.thrillLevel})</span>
                </div>
                <input type="range" class="custom-range-slider" min="1" max="5" step="1" value="${speedVal}" oninput="updateSliderRating('${item.id}', 'speed', this.value, ${item.thrillLevel})">
                <div class="slider-legend"><span>1: Gentle / Static</span><span>5: Intense Thrill</span></div>
            </div>
            <div class="slider-group">
                <div class="slider-header">
                    <span>👻 Fear / Spookiness</span>
                    <span class="slider-val-badge" id="val-${item.id}-fear">${fearVal} / 5 (Base: ${item.fearFactor})</span>
                </div>
                <input type="range" class="custom-range-slider" min="1" max="5" step="1" value="${fearVal}" oninput="updateSliderRating('${item.id}', 'fear', this.value, ${item.fearFactor})">
                <div class="slider-legend"><span>1: Cheerful</span><span>5: Scary / Jumps</span></div>
            </div>
            <div class="slider-group">
                <div class="slider-header">
                    <span>🔊 Noise Level</span>
                    <span class="slider-val-badge" id="val-${item.id}-noise">${noiseVal} / 5 (Base: ${item.noiseLevel})</span>
                </div>
                <input type="range" class="custom-range-slider" min="1" max="5" step="1" value="${noiseVal}" oninput="updateSliderRating('${item.id}', 'noise', this.value, ${item.noiseLevel})">
                <div class="slider-legend"><span>1: Quiet / Soft</span><span>5: Loud / Pyros</span></div>
            </div>
            <div class="slider-group">
                <div class="slider-header">
                    <span>🌑 Darkness</span>
                    <span class="slider-val-badge" id="val-${item.id}-dark">${darkVal} / 5 (Base: ${item.darkness})</span>
                </div>
                <input type="range" class="custom-range-slider" min="1" max="5" step="1" value="${darkVal}" oninput="updateSliderRating('${item.id}', 'dark', this.value, ${item.darkness})">
                <div class="slider-legend"><span>1: Daylight</span><span>5: Total Darkness</span></div>
            </div>
        </div>
    </article>`;
}

function updateSliderRating(id, metric, value, baseVal) {
    const intVal = parseInt(value);
    if (!userCustomRatings[id]) {
        const original = dlpAttractionsCache.find(a => a.id === id);
        userCustomRatings[id] = {
            name: original ? original.name : id,
            speed: original ? original.thrillLevel : 3,
            fear: original ? original.fearFactor : 3,
            noise: original ? original.noiseLevel : 3,
            dark: original ? original.darkness : 3
        };
    }
    userCustomRatings[id][metric] = intVal;
    localStorage.setItem('btmc_user_dlp_ratings', JSON.stringify(userCustomRatings));

    const badge = document.getElementById(`val-${id}-${metric}`);
    if (badge) badge.textContent = `${intVal} / 5 (Base: ${baseVal})`;
    updateCustomRatedCount();
}

function updateCustomRatedCount() {
    const count = Object.keys(userCustomRatings).length;
    const badge = document.getElementById('custom-rated-count');
    if (badge) badge.textContent = `${count} Custom Rated`;
}

/* --- 6. What's On Directory --- */
const BTMC_WHATSON_VENUES = [
    { match: ['wolverhampton grand', 'grand theatre'], name: 'Wolverhampton Grand Theatre', streetAddress: 'Lichfield Street', addressLocality: 'Wolverhampton', addressRegion: 'West Midlands', postalCode: 'WV1 1DE', url: 'https://www.grandtheatre.co.uk/' },
    { match: ['birmingham rep', 'the rep', 'centenary square'], name: 'Birmingham Rep', streetAddress: '6 Centenary Square, Broad Street', addressLocality: 'Birmingham', addressRegion: 'West Midlands', postalCode: 'B1 2EP', url: 'https://www.birmingham-rep.co.uk/' },
    { match: ['hippodrome', 'patrick studio'], name: 'Birmingham Hippodrome', streetAddress: 'Hurst Street, Southside', addressLocality: 'Birmingham', addressRegion: 'West Midlands', postalCode: 'B5 4TB', url: 'https://www.birminghamhippodrome.com/' },
    { match: ['the alexandra', 'alexandra theatre'], name: 'The Alexandra, Birmingham', streetAddress: 'Suffolk Street Queensway', addressLocality: 'Birmingham', addressRegion: 'West Midlands', postalCode: 'B5 4DS', url: 'https://www.atgtickets.com/venues/the-alexandra-birmingham/' },
    { match: ['midlands arts centre', 'mac (midlands', 'mac birmingham', 'cannon hill'], name: 'Midlands Arts Centre (MAC)', streetAddress: 'Cannon Hill Park', addressLocality: 'Birmingham', addressRegion: 'West Midlands', postalCode: 'B12 9QH', url: 'https://macbirmingham.co.uk/' },
    { match: ['symphony hall', 'town hall', 'b:music'], name: 'Symphony Hall & Town Hall (B:Music)', streetAddress: '8 Centenary Square, Broad Street', addressLocality: 'Birmingham', addressRegion: 'West Midlands', postalCode: 'B1 2EA', url: 'https://bmusic.co.uk/' },
    { match: ['utilita arena'], name: 'Utilita Arena Birmingham', streetAddress: 'King Edwards Road', addressLocality: 'Birmingham', addressRegion: 'West Midlands', postalCode: 'B1 2AA', url: 'https://www.utilitaarenabham.co.uk/' },
    { match: ['bp pulse', 'nec arena'], name: 'BP Pulse LIVE', streetAddress: 'Perimeter Road, National Exhibition Centre', addressLocality: 'Birmingham', addressRegion: 'West Midlands', postalCode: 'B40 1NT', url: 'https://www.bppulselive.co.uk/' },
    { match: ['lichfield garrick', 'garrick'], name: 'Lichfield Garrick Theatre', streetAddress: 'Castle Dyke', addressLocality: 'Lichfield', addressRegion: 'Staffordshire', postalCode: 'WS13 6HR', url: 'https://www.lichfieldgarrick.com/' },
    { match: ['stafford gatehouse', 'gatehouse theatre'], name: 'Stafford Gatehouse Theatre', streetAddress: 'Eastgate Street', addressLocality: 'Stafford', addressRegion: 'Staffordshire', postalCode: 'ST16 2LT', url: 'https://www.gatehousetheatre.co.uk/' },
    { match: ['regent theatre'], name: 'Regent Theatre', streetAddress: 'Piccadilly', addressLocality: 'Stoke-on-Trent', addressRegion: 'Staffordshire', postalCode: 'ST1 1AP', url: 'https://www.atgtickets.com/venues/regent-theatre/' },
    { match: ['new vic'], name: 'New Vic Theatre', streetAddress: 'Etruria Road', addressLocality: 'Newcastle-under-Lyme', addressRegion: 'Staffordshire', postalCode: 'ST5 0JG', url: 'https://www.newvictheatre.org.uk/' },
    { match: ['belgrade theatre', 'belgrade'], name: 'Belgrade Theatre', streetAddress: 'Belgrade Square, Corporation Street', addressLocality: 'Coventry', addressRegion: 'West Midlands', postalCode: 'CV1 1GS', url: 'https://www.belgrade.co.uk/' },
    { match: ['warwick arts centre'], name: 'Warwick Arts Centre', streetAddress: 'University of Warwick', addressLocality: 'Coventry', addressRegion: 'West Midlands', postalCode: 'CV4 7AL', url: 'https://www.warwickartscentre.co.uk/' },
    { match: ['royal shakespeare', '(rsc)', 'swan theatre'], name: 'Royal Shakespeare Theatre (RSC)', streetAddress: 'Waterside', addressLocality: 'Stratford-upon-Avon', addressRegion: 'Warwickshire', postalCode: 'CV37 6BB', url: 'https://www.rsc.org.uk/' },
    { match: ['curve theatre', 'curve'], name: 'Curve Theatre', streetAddress: '60 Rutland Street', addressLocality: 'Leicester', addressRegion: 'Leicestershire', postalCode: 'LE1 1SB', url: 'https://www.curveonline.co.uk/' },
    { match: ['derby theatre'], name: 'Derby Theatre', streetAddress: '15 Theatre Walk, Derbion', addressLocality: 'Derby', addressRegion: 'Derbyshire', postalCode: 'DE1 2NF', url: 'https://derbytheatre.co.uk/' },
    { match: ['theatre royal & royal concert hall', 'theatre royal and royal concert hall', 'nottingham theatre royal'], name: 'Theatre Royal & Royal Concert Hall', streetAddress: 'Theatre Square', addressLocality: 'Nottingham', addressRegion: 'Nottinghamshire', postalCode: 'NG1 5ND', url: 'https://trch.co.uk/' },
    { match: ['nottingham playhouse'], name: 'Nottingham Playhouse', streetAddress: 'Wellington Circus', addressLocality: 'Nottingham', addressRegion: 'Nottinghamshire', postalCode: 'NG1 5AF', url: 'https://nottinghamplayhouse.co.uk/' },
    { match: ['savoy theatre'], name: 'The Savoy Theatre', streetAddress: 'Savoy Court, Strand', addressLocality: 'London', addressRegion: 'Greater London', postalCode: 'WC2R 0ET', url: 'https://www.thesavoytheatre.com/' },
    { match: ['winter gardens'], name: 'Winter Gardens Blackpool', streetAddress: '97 Church Street', addressLocality: 'Blackpool', addressRegion: 'Lancashire', postalCode: 'FY1 1HL', url: 'https://www.wintergardensblackpool.co.uk/' }
];

function resolveWhatsOnVenueMeta(venueRaw, regionRaw) {
    const venueStr = (venueRaw || '').trim();
    const regionStr = (regionRaw || 'West Midlands').trim();
    const hay = venueStr.toLowerCase();
    const matched = BTMC_WHATSON_VENUES.find(v => v.match.some(k => hay.includes(k)));
    if (matched) {
        return {
            name: venueStr || matched.name,
            organizerName: matched.name,
            url: matched.url,
            address: {
                "@type": "PostalAddress",
                "streetAddress": matched.streetAddress,
                "addressLocality": matched.addressLocality,
                "addressRegion": matched.addressRegion,
                "postalCode": matched.postalCode,
                "addressCountry": "GB"
            }
        };
    }
    const parts = venueStr.split(',').map(p => p.trim()).filter(Boolean);
    const locality = parts.length > 1 ? parts[parts.length - 1] : (regionStr === 'UK Tour' ? 'United Kingdom' : regionStr);
    return {
        name: venueStr || 'UK Touring Venues',
        organizerName: venueStr || 'Behind the Magic Curtain',
        url: 'https://behindthemagiccurtain.co.uk/whats-on.html',
        address: {
            "@type": "PostalAddress",
            "streetAddress": venueStr || 'Selected UK Theatre Venues',
            "addressLocality": locality,
            "addressRegion": regionStr || 'West Midlands',
            "addressCountry": "GB"
        }
    };
}

function parseWhatsOnIsoDates(show, fallbackToday) {
    const todayIso = fallbackToday || new Date().toISOString().split('T')[0];
    const isoRe = /^\d{4}-\d{2}-\d{2}$/;
    const expiryIso = isoRe.test(show.expiryDate || '') ? show.expiryDate : '';
    if (isoRe.test(show.startDate || '')) {
        const start = show.startDate;
        const end = expiryIso && expiryIso >= start ? expiryIso : start;
        return { startDate: start, endDate: end };
    }

    const months = {
        jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
        apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
        aug: 8, august: 8, sep: 9, sept: 9, september: 9,
        oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
    };
    const raw = (show.dates || '').trim();
    const cleaned = raw
        .replace(/\([^)]*\)/g, '')
        .replace(/\b(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b\.?/gi, '')
        .replace(/(\d+)(st|nd|rd|th)\b/gi, '$1')
        .replace(/\s+/g, ' ')
        .trim();

    if (/^booking\s+until\b/i.test(cleaned)) {
        const start = expiryIso && expiryIso < todayIso ? expiryIso : todayIso;
        return { startDate: start, endDate: expiryIso || start };
    }

    const years = [...cleaned.matchAll(/\b(20\d{2})\b/g)].map(m => parseInt(m[1], 10));
    const expYear = expiryIso ? parseInt(expiryIso.slice(0, 4), 10) : parseInt(todayIso.slice(0, 4), 10);
    const expMonth = expiryIso ? parseInt(expiryIso.slice(5, 7), 10) : parseInt(todayIso.slice(5, 7), 10);
    const monthPat = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

    const mDdm = cleaned.match(new RegExp(`^\\s*(\\d{1,2})\\s*[–—-]\\s*(\\d{1,2})\\s+(${monthPat})\\b(?:\\s*,?\\s*(20\\d{2}))?`, 'i'));
    const mDm = cleaned.match(new RegExp(`\\b(\\d{1,2})\\s+(${monthPat})\\b(?:\\s*,?\\s*(20\\d{2}))?`, 'i'));
    const mMd = cleaned.match(new RegExp(`\\b(${monthPat})\\s+(\\d{1,2})\\b(?:[^0-9]*(20\\d{2}))?`, 'i'));

    let day = null, month = null, year = null;
    if (mDdm) {
        day = parseInt(mDdm[1], 10);
        month = months[mDdm[3].toLowerCase()];
        year = mDdm[4] ? parseInt(mDdm[4], 10) : (years[0] || expYear);
    } else if (mDm && (!mMd || mDm.index <= mMd.index)) {
        day = parseInt(mDm[1], 10);
        month = months[mDm[2].toLowerCase()];
        if (mDm[3]) {
            year = parseInt(mDm[3], 10);
        } else {
            const endYr = years.length ? years[years.length - 1] : expYear;
            const rest = cleaned.slice(mDm.index + mDm[0].length);
            const mEndM = rest.match(new RegExp(`\\b(${monthPat})\\b`, 'i'));
            const endM = mEndM ? months[mEndM[1].toLowerCase()] : expMonth;
            year = month > endM ? endYr - 1 : endYr;
        }
    } else if (mMd) {
        month = months[mMd[1].toLowerCase()];
        day = parseInt(mMd[2], 10);
        year = mMd[3] ? parseInt(mMd[3], 10) : (years.length ? years[years.length - 1] : expYear);
    }

    if (year && month && day) {
        const pad = n => String(n).padStart(2, '0');
        let start = `${year}-${pad(month)}-${pad(day)}`;
        if (expiryIso && start > expiryIso) start = expiryIso;
        return { startDate: start, endDate: expiryIso && expiryIso >= start ? expiryIso : start };
    }

    const fallbackStart = expiryIso && expiryIso < todayIso ? expiryIso : todayIso;
    return { startDate: fallbackStart, endDate: expiryIso || fallbackStart };
}

function buildWhatsOnSchemaPayload(activeShows, todayIso) {
    return {
        "@context": "https://schema.org",
        "@type": "ItemList",
        "name": "What's On: West Midlands Family Theatre & Relaxed Shows",
        "itemListElement": activeShows.map((s, index) => {
            const venueMeta = resolveWhatsOnVenueMeta(s.venue, s.region);
            const { startDate, endDate } = parseWhatsOnIsoDates(s, todayIso);
            const cleanDesc = (s.desc || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
                || `${s.title} at ${venueMeta.name}.`;
            const showUrl = s.siteLink || s.ticketLink || `https://behindthemagiccurtain.co.uk/whats-on.html#q=${encodeURIComponent(s.title)}`;
            const imageUrl = s.image
                ? (s.image.startsWith('http') ? s.image : `https://behindthemagiccurtain.co.uk/images/${s.image}`)
                : 'https://behindthemagiccurtain.co.uk/images/paddington-the-musical.jpg';
            const accessFeatures = [];
            if (s.tags?.relaxed) accessFeatures.push('relaxedPerformance');
            if (s.tags?.bsl) accessFeatures.push('signLanguageInterpretation');
            if (s.tags?.captioned) accessFeatures.push('captions');
            if (s.tags?.audioDescribed) accessFeatures.push('audioDescription');

            const eventObj = {
                "@type": "TheaterEvent",
                "name": s.title,
                "description": cleanDesc.slice(0, 300),
                "url": showUrl,
                "startDate": startDate,
                "endDate": endDate,
                "eventStatus": "https://schema.org/EventScheduled",
                "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
                "image": [imageUrl],
                "location": {
                    "@type": "Place",
                    "name": venueMeta.name,
                    "address": venueMeta.address
                },
                "performer": {
                    "@type": "PerformingGroup",
                    "name": `${s.title} Production Company`
                },
                "organizer": {
                    "@type": "Organization",
                    "name": venueMeta.organizerName,
                    "url": s.siteLink || venueMeta.url
                },
                "offers": {
                    "@type": "Offer",
                    "url": s.ticketLink || showUrl,
                    "priceCurrency": "GBP",
                    "availability": "https://schema.org/InStock",
                    "validFrom": startDate
                }
            };
            if (accessFeatures.length > 0) {
                eventObj.accessibilityFeature = accessFeatures;
            }

            return {
                "@type": "ListItem",
                "position": index + 1,
                "item": eventObj
            };
        })
    };
}

async function loadWhatsOnDirectory() {
    const container = document.getElementById('whatson-list');
    const searchInput = document.getElementById('whatson-search-input');
    const searchClearBtn = document.getElementById('whatson-search-clear');
    const filterSection = document.getElementById('whatson-filter-section');
    const toggleBtn = document.getElementById('whatson-filter-toggle');
    const filterPanel = document.getElementById('whatson-filter-panel');
    const activeBadge = document.getElementById('whatson-active-badge');
    const activeChipsContainer = document.getElementById('whatson-active-chips');
    const panelCloseBtn = document.getElementById('whatson-panel-close-btn');
    const panelResetBtn = document.getElementById('whatson-panel-reset-btn');
    const collapsedCount = document.getElementById('whatson-collapsed-count');
    const typeButtons = document.querySelectorAll('#whatson-type-buttons .filter-btn');
    const locationButtons = document.querySelectorAll('#whatson-location-buttons .filter-btn');
    const ageButtons = document.querySelectorAll('#whatson-age-buttons .filter-btn');
    const resultsCount = document.getElementById('whatson-results-count');
    const clearAllBtn = document.getElementById('whatson-clear-all');

    if (!container) return;

    try {
        const res = await fetch('data/whatson.json');
        if (!res.ok) throw new Error('Could not load What\'s On');
        const shows = await res.json();
        const today = new Date().toISOString().split('T')[0];

        const activeShows = shows
            .filter(s => s.status !== 'draft' && (!s.expiryDate || s.expiryDate >= today))
            .sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999));

        const schemaData = buildWhatsOnSchemaPayload(activeShows, today);

        let scriptTag = document.getElementById('whatson-events-schema');
        if (!scriptTag) {
            scriptTag = document.createElement('script');
            scriptTag.id = 'whatson-events-schema';
            scriptTag.type = 'application/ld+json';
            document.head.appendChild(scriptTag);
        }
        scriptTag.textContent = JSON.stringify(schemaData);

        let selectedType = 'all';
        let selectedLocation = 'all';
        let selectedAge = 'all';

        // Collapsible Drawer State & Controls
        let isPinnedOpen = false;
        let hoverTimeout = null;

        const openPanel = (pinned = false) => {
            if (hoverTimeout) clearTimeout(hoverTimeout);
            if (filterPanel) filterPanel.classList.add('open');
            if (toggleBtn) {
                toggleBtn.classList.add('open');
                toggleBtn.setAttribute('aria-expanded', 'true');
            }
            if (pinned) isPinnedOpen = true;
        };

        const closePanel = () => {
            if (hoverTimeout) clearTimeout(hoverTimeout);
            if (filterPanel) filterPanel.classList.remove('open');
            if (toggleBtn) {
                toggleBtn.classList.remove('open');
                toggleBtn.setAttribute('aria-expanded', 'false');
            }
            isPinnedOpen = false;
        };

        // Click to Toggle / Pin Open
        if (toggleBtn) {
            toggleBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (filterPanel && filterPanel.classList.contains('open')) {
                    closePanel();
                } else {
                    openPanel(true);
                }
            });
        }

        // Close on "Done" button
        if (panelCloseBtn) {
            panelCloseBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                closePanel();
            });
        }

        // Hover Behavior for Desktop
        const canHover = window.matchMedia('(hover: hover)').matches;
        if (canHover && filterSection && filterPanel) {
            const handleMouseEnter = () => {
                if (hoverTimeout) clearTimeout(hoverTimeout);
                openPanel(false);
            };

            const handleMouseLeave = () => {
                if (!isPinnedOpen) {
                    hoverTimeout = setTimeout(() => {
                        if (!isPinnedOpen) closePanel();
                    }, 350);
                }
            };

            if (toggleBtn) {
                toggleBtn.addEventListener('mouseenter', handleMouseEnter);
                toggleBtn.addEventListener('mouseleave', handleMouseLeave);
            }
            filterPanel.addEventListener('mouseenter', handleMouseEnter);
            filterPanel.addEventListener('mouseleave', handleMouseLeave);
        }

        // Close when clicking outside
        document.addEventListener('click', (e) => {
            if (filterPanel && filterPanel.classList.contains('open')) {
                if (filterSection && !filterSection.contains(e.target)) {
                    closePanel();
                }
            }
        });

        // Close on Escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && filterPanel && filterPanel.classList.contains('open')) {
                closePanel();
            }
        });

        // Search clear button
        if (searchClearBtn && searchInput) {
            searchClearBtn.addEventListener('click', () => {
                searchInput.value = '';
                searchClearBtn.style.display = 'none';
                searchInput.focus();
                render();
            });
        }

        // Read URL hash or legacy query parameters (#q=... or ?q=...)
        const applyUrlFilterParams = () => {
            const queryParam = getUrlFilterParam('q');
            if (queryParam !== null && searchInput) {
                searchInput.value = queryParam;
            }
            const typeParam = getUrlFilterParam('type');
            if (typeParam) {
                selectedType = typeParam;
                typeButtons.forEach(b => b.classList.toggle('active', b.getAttribute('data-type') === typeParam));
            }
            const locParam = getUrlFilterParam('location');
            if (locParam) {
                selectedLocation = locParam;
                locationButtons.forEach(b => b.classList.toggle('active', b.getAttribute('data-location') === locParam));
            }
            const ageParam = getUrlFilterParam('age');
            if (ageParam) {
                selectedAge = ageParam;
                ageButtons.forEach(b => b.classList.toggle('active', b.getAttribute('data-age') === ageParam));
            }
        };
        applyUrlFilterParams();

        const render = () => {
            const q = searchInput ? searchInput.value.toLowerCase().trim() : '';

            // Toggle clear search button visibility
            if (searchClearBtn) {
                searchClearBtn.style.display = q.length > 0 ? 'inline-flex' : 'none';
            }

            const filtered = activeShows.filter(s => {
                // 1. Text Search Filter
                if (q) {
                    const text = `${s.title} ${s.venue} ${s.dates} ${s.region || ''} ${s.desc || ''}`.toLowerCase();
                    if (!text.includes(q)) return false;
                }

                // 2. Type of Performance Filter
                if (selectedType !== 'all') {
                    const cat = (s.category || '').toLowerCase();
                    const title = (s.title || '').toLowerCase();
                    const desc = (s.desc || '').toLowerCase();
                    if (selectedType === 'panto') {
                        const isPanto = cat === 'panto' || title.includes('panto') || desc.includes('pantomime');
                        if (!isPanto) return false;
                    } else if (selectedType === 'musical') {
                        const isMusical = cat === 'musical' || title.includes('musical') || desc.includes('musical');
                        if (!isMusical) return false;
                    } else if (selectedType === 'theatre') {
                        const isOtherSpecialty = ['panto', 'musical', 'dance', 'circus'].includes(cat);
                        if (isOtherSpecialty) return false;
                    } else if (selectedType === 'dance') {
                        const isDance = ['dance', 'circus', 'ballet'].includes(cat) || desc.includes('dance') || desc.includes('ballet') || desc.includes('circus');
                        if (!isDance) return false;
                    }
                }

                // 3. Location Filter
                if (selectedLocation !== 'all') {
                    const reg = (s.region || '').toLowerCase();
                    const ven = (s.venue || '').toLowerCase();
                    if (selectedLocation === 'midlands') {
                        const isMidlands = reg.includes('midlands') ||
                            ['staffordshire', 'warwickshire', 'worcestershire', 'shropshire', 'derbyshire', 'leicestershire', 'nottinghamshire', 'northamptonshire'].some(r => reg.includes(r)) ||
                            ['birmingham', 'wolverhampton', 'lichfield', 'belgrade', 'coventry', 'stafford', 'stoke', 'regent', 'newcastle-under-lyme', 'new vic', 'stratford', 'warwick', 'mac', 'hippodrome', 'rep', 'alexandra', 'bp pulse', 'utilita', 'symphony hall', 'town hall', 'leicester', 'curve', 'derby', 'nottingham', 'tamworth', 'cannock', 'malvern', 'worcester'].some(c => ven.includes(c));
                        if (!isMidlands) return false;
                    } else if (selectedLocation === 'london') {
                        const isLondon = reg.includes('london') || ['london', 'west end', 'savoy'].some(c => ven.includes(c));
                        if (!isLondon) return false;
                    } else if (selectedLocation === 'tour') {
                        const isTour = s.isTouring === true || reg.includes('tour') || ven.includes('tour');
                        if (!isTour) return false;
                    }
                }

                // 4. Age Rating Filter (Inclusive Child-Suitability Matching)
                if (selectedAge !== 'all') {
                    const ageRaw = (s.age || '').toLowerCase().trim();
                    const numMatch = ageRaw.match(/\d+/);
                    const ageNum = numMatch ? parseInt(numMatch[0], 10) : 0;
                    const isAllAges = ageRaw.includes('all') || ageRaw.includes('family') || ageRaw === '0+' || ageRaw.includes('ages 0+');

                    if (selectedAge === 'under5') {
                        // Suitable for under 5s (0-4): All Ages, 0+, Under 5s, 2+, 3+, 4+
                        const isUnder5 = isAllAges || ageRaw.includes('under') || (numMatch && ageNum <= 4);
                        if (!isUnder5) return false;
                    } else if (selectedAge === '4plus') {
                        // Suitable for ages 4-6: All Ages, 0+, plus shows starting between 4 and 6 (e.g. 4+, 5+, 6+)
                        const is4to6 = isAllAges || (numMatch && ageNum >= 4 && ageNum <= 6);
                        if (!is4to6) return false;
                    } else if (selectedAge === '7plus') {
                        // Suitable for ages 7+: Shows starting at 7+ or 10+, plus universal family/all ages shows
                        const is7plus = isAllAges || (numMatch && ageNum >= 7);
                        if (!is7plus) return false;
                    }
                }

                return true;
            });

            // Calculate active filter count & chips
            let activeCount = 0;
            const activeChips = [];

            if (selectedType !== 'all') {
                activeCount++;
                const activeBtn = document.querySelector(`#whatson-type-buttons .filter-btn[data-type="${selectedType}"]`);
                activeChips.push({ key: 'type', label: activeBtn ? activeBtn.textContent : selectedType });
            }
            if (selectedLocation !== 'all') {
                activeCount++;
                const activeBtn = document.querySelector(`#whatson-location-buttons .filter-btn[data-location="${selectedLocation}"]`);
                activeChips.push({ key: 'location', label: activeBtn ? activeBtn.textContent : selectedLocation });
            }
            if (selectedAge !== 'all') {
                activeCount++;
                const activeBtn = document.querySelector(`#whatson-age-buttons .filter-btn[data-age="${selectedAge}"]`);
                activeChips.push({ key: 'age', label: activeBtn ? activeBtn.textContent : selectedAge });
            }
            if (q.length > 0) {
                activeCount++;
                activeChips.push({ key: 'query', label: `"${q}"` });
            }

            // Update badge on toggle button
            if (activeBadge) {
                if (activeCount > 0) {
                    activeBadge.textContent = activeCount;
                    activeBadge.style.display = 'inline-block';
                    if (toggleBtn) toggleBtn.classList.add('has-active');
                } else {
                    activeBadge.style.display = 'none';
                    if (toggleBtn) toggleBtn.classList.remove('has-active');
                }
            }

            // Update active chips summary bar
            if (activeChipsContainer) {
                if (activeChips.length > 0) {
                    activeChipsContainer.innerHTML = activeChips.map(chip => `
                        <div class="active-chip">
                            <span>${chip.label}</span>
                            <button type="button" data-clear-key="${chip.key}" aria-label="Remove filter ${chip.label}">
                                <i class="fa-solid fa-xmark"></i>
                            </button>
                        </div>
                    `).join('') + `
                        <button type="button" id="whatson-chips-clear-all" style="background:none; border:none; color:var(--color-primary); font-size:0.8rem; font-weight:600; cursor:pointer; text-decoration:underline; padding:4px 6px;">Clear all</button>
                    `;
                    activeChipsContainer.style.display = 'flex';

                    // Attach clear single chip listeners
                    activeChipsContainer.querySelectorAll('[data-clear-key]').forEach(btn => {
                        btn.addEventListener('click', (e) => {
                            e.stopPropagation();
                            const key = btn.getAttribute('data-clear-key');
                            if (key === 'type') {
                                selectedType = 'all';
                                typeButtons.forEach(b => b.classList.toggle('active', b.getAttribute('data-type') === 'all'));
                            } else if (key === 'location') {
                                selectedLocation = 'all';
                                locationButtons.forEach(b => b.classList.toggle('active', b.getAttribute('data-location') === 'all'));
                            } else if (key === 'age') {
                                selectedAge = 'all';
                                ageButtons.forEach(b => b.classList.toggle('active', b.getAttribute('data-age') === 'all'));
                            } else if (key === 'query') {
                                if (searchInput) searchInput.value = '';
                            }
                            render();
                        });
                    });

                    const chipsClearAll = document.getElementById('whatson-chips-clear-all');
                    if (chipsClearAll) chipsClearAll.addEventListener('click', resetAllFilters);
                } else {
                    activeChipsContainer.innerHTML = '';
                    activeChipsContainer.style.display = 'none';
                }
            }

            // Update UI status & reset visibility
            const isFiltered = activeCount > 0;
            if (clearAllBtn) {
                clearAllBtn.style.display = isFiltered ? 'inline-flex' : 'none';
            }
            if (panelResetBtn) {
                panelResetBtn.style.display = isFiltered ? 'inline-block' : 'none';
            }

            const countText = isFiltered 
                ? `Showing ${filtered.length} of ${activeShows.length} upcoming shows`
                : `Showing all ${activeShows.length} upcoming shows`;

            if (resultsCount) resultsCount.textContent = countText;
            if (collapsedCount) collapsedCount.textContent = countText;

            if (filtered.length > 0) {
                container.innerHTML = filtered.map(s => buildWhatsOnCardHTML(s)).join('');
            } else {
                container.innerHTML = `
                <div style="text-align: center; padding: 48px 24px; background: #fff; border-radius: 12px; border: 1.5px dashed var(--color-border); margin: 30px 0; width: 100%;">
                    <i class="fa-solid fa-calendar-xmark" style="font-size: 2.5rem; color: var(--color-primary); margin-bottom: 14px; display: inline-block;"></i>
                    <h3 style="font-size: 1.25rem; margin-bottom: 8px; font-family: var(--font-heading);">No shows match your current filters</h3>
                    <p style="color: var(--color-text-light); max-width: 450px; margin: 0 auto 20px auto; font-size: 0.95rem;">Try adjusting your selected performance type, location, or age rating filters.</p>
                    <button type="button" class="btn btn-secondary reset-whatson-inline-btn" style="padding: 9px 22px;"><i class="fa-solid fa-rotate-left"></i> Reset All Filters</button>
                </div>`;
                const inlineReset = container.querySelector('.reset-whatson-inline-btn');
                if (inlineReset) inlineReset.addEventListener('click', resetAllFilters);
            }
        };

        function resetAllFilters() {
            selectedType = 'all';
            selectedLocation = 'all';
            selectedAge = 'all';
            if (searchInput) searchInput.value = '';

            typeButtons.forEach(b => b.classList.toggle('active', b.getAttribute('data-type') === 'all'));
            locationButtons.forEach(b => b.classList.toggle('active', b.getAttribute('data-location') === 'all'));
            ageButtons.forEach(b => b.classList.toggle('active', b.getAttribute('data-age') === 'all'));

            render();
        }

        typeButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                typeButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                selectedType = btn.getAttribute('data-type') || 'all';
                render();
            });
        });

        locationButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                locationButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                selectedLocation = btn.getAttribute('data-location') || 'all';
                render();
            });
        });

        ageButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                ageButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                selectedAge = btn.getAttribute('data-age') || 'all';
                render();
            });
        });

        if (searchInput) {
            searchInput.addEventListener('input', render);
        }

        if (clearAllBtn) {
            clearAllBtn.addEventListener('click', resetAllFilters);
        }

        if (panelResetBtn) {
            panelResetBtn.addEventListener('click', resetAllFilters);
        }

        window.addEventListener('hashchange', () => {
            applyUrlFilterParams();
            render();
        });

        render();

    } catch (e) {
        console.warn('What\'s On fallback:', e);
    }
}

/* --- 7. Theatre Directory --- */
async function loadTheatreGuideDirectory() {
    const container = document.getElementById('theatre-list');
    const searchInput = document.getElementById('theatre-search-input');
    const locationSelect = document.getElementById('theatre-location-filter');
    const quickJumpContainer = document.getElementById('theatre-quick-jump');
    const resultsStatus = document.getElementById('theatre-results-status');
    const clearBtn = document.getElementById('theatre-clear-filters-btn');
    if (!container) return;

    try {
        const res = await fetch('data/theatres.json');
        if (!res.ok) throw new Error('Could not load Theatres');
        const theatres = await res.json();
        theatres.sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999));

        // Preserve Admin Studio rank order for locations
        const locations = [...new Set(theatres.map(t => (t.location || '').trim()).filter(Boolean))];

        if (locationSelect) {
            locationSelect.innerHTML = '<option value="all">All Locations (' + theatres.length + ')</option>' +
                locations.map(l => {
                    const count = theatres.filter(t => (t.location || '').trim() === l).length;
                    return `<option value="${l}">${l} (${count})</option>`;
                }).join('');
        }

        const applyTheatreUrlParams = () => {
            const queryParam = getUrlFilterParam('q');
            const locParam = getUrlFilterParam('location');
            if (queryParam !== null && searchInput) searchInput.value = queryParam;
            if (locParam && locationSelect && locations.includes(locParam)) {
                locationSelect.value = locParam;
            }
        };
        applyTheatreUrlParams();

        const renderQuickJumpPills = (activeLoc) => {
            if (!quickJumpContainer) return;
            const allActive = activeLoc === 'all';
            let pillsHtml = `<button type="button" class="filter-btn ${allActive ? 'active' : ''}" data-jump-loc="all" style="padding: 6px 14px; font-size: 0.84rem; border-radius: 50px;">All Venues (${theatres.length})</button>`;
            locations.forEach(loc => {
                const count = theatres.filter(t => (t.location || '').trim() === loc).length;
                const isActive = activeLoc === loc;
                pillsHtml += `<button type="button" class="filter-btn ${isActive ? 'active' : ''}" data-jump-loc="${loc}" style="padding: 6px 14px; font-size: 0.84rem; border-radius: 50px;"><i class="fa-solid fa-location-dot" style="font-size:0.75rem; margin-right:4px;"></i>${loc} (${count})</button>`;
            });
            quickJumpContainer.innerHTML = pillsHtml;

            quickJumpContainer.querySelectorAll('[data-jump-loc]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const targetLoc = btn.getAttribute('data-jump-loc') || 'all';
                    if (locationSelect) {
                        locationSelect.value = targetLoc;
                    }
                    render();
                });
            });
        };

        const render = () => {
            const q = searchInput ? searchInput.value.toLowerCase().trim() : '';
            const loc = locationSelect ? locationSelect.value : 'all';
            const isFiltered = q.length > 0 || loc !== 'all';

            renderQuickJumpPills(loc);

            if (clearBtn) {
                clearBtn.style.display = isFiltered ? 'inline-flex' : 'none';
            }

            const filtered = theatres.filter(t => {
                const haystack = `${t.name} ${t.location} ${t.accessibility} ${t.relaxed || ''}`.toLowerCase();
                let matchesText = true;
                if (q) {
                    const words = q.split(/\s+/).filter(Boolean);
                    matchesText = haystack.includes(q) || words.every(w => haystack.includes(w));
                }
                const matchesLoc = loc === 'all' || (t.location || '').trim() === loc;
                return matchesText && matchesLoc;
            });

            if (resultsStatus) {
                resultsStatus.textContent = isFiltered
                    ? `Showing ${filtered.length} of ${theatres.length} accessible venues`
                    : `Showing all ${theatres.length} accessible venues across ${locations.length} locations`;
            }

            if (filtered.length === 0) {
                container.innerHTML = `
                <div style="text-align: center; padding: 42px 20px; background: #fff; border-radius: 12px; border: 1.5px dashed var(--color-border); margin: 24px 0;">
                    <i class="fa-solid fa-masks-theater" style="font-size: 2.2rem; color: var(--color-primary); margin-bottom: 12px; display: inline-block;"></i>
                    <h3 style="font-size: 1.2rem; margin-bottom: 8px; font-family: var(--font-heading);">No matching theatre venues found</h3>
                    <p style="color: var(--color-text-light); max-width: 440px; margin: 0 auto 16px auto; font-size: 0.92rem;">Try clearing your search or selecting "All Locations" to browse all Midlands &amp; UK theatre accessibility guides.</p>
                    <button type="button" class="btn btn-secondary" id="theatre-empty-reset-btn" style="padding: 8px 20px;">Reset All Filters</button>
                </div>`;
                const emptyReset = document.getElementById('theatre-empty-reset-btn');
                if (emptyReset) emptyReset.addEventListener('click', resetTheatreFilters);
                return;
            }

            const groups = {};
            filtered.forEach(t => {
                const region = (t.location || 'Other Venues').trim();
                if (!groups[region]) groups[region] = [];
                groups[region].push(t);
            });

            container.innerHTML = Object.keys(groups).map(region => {
                const regionSlug = region.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                return `
                <div class="theatre-region-group" id="region-${regionSlug}" style="margin-bottom: 45px;">
                    <h2 style="font-size:1.6rem; color:var(--color-primary); border-bottom:2px solid #e0e0e0; padding-bottom:8px; margin-bottom:20px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
                        <span><i class="fa-solid fa-location-dot"></i> ${region}</span>
                        <span style="font-size:0.85rem; font-weight:600; color:var(--color-text-light);">${groups[region].length} ${groups[region].length === 1 ? 'Venue' : 'Venues'}</span>
                    </h2>
                    <div class="theatre-region-cards">
                        ${groups[region].map(t => buildTheatreCardHTML(t)).join('')}
                    </div>
                </div>`;
            }).join('');
        };

        function resetTheatreFilters() {
            if (searchInput) searchInput.value = '';
            if (locationSelect) locationSelect.value = 'all';
            render();
        }

        render();

        if (searchInput) searchInput.addEventListener('input', render);
        if (locationSelect) locationSelect.addEventListener('change', render);
        if (clearBtn) clearBtn.addEventListener('click', resetTheatreFilters);
        window.addEventListener('hashchange', () => {
            applyTheatreUrlParams();
            render();
        });

    } catch (e) {
        console.warn('Theatre load failure:', e);
    }
}

/* --- 8. News Directory (9-Tile Progressive Pagination & Filter Bar) --- */
async function loadNewsDirectory() {
    const container = document.getElementById('news-feed-list');
    if (!container) return;

    const searchInput = document.getElementById('news-search-input');
    const searchClearBtn = document.getElementById('news-search-clear');
    const resultsCount = document.getElementById('news-results-count');
    const categoryPillsContainer = document.getElementById('news-category-pills');
    const paginationWrap = document.getElementById('news-pagination-wrap');
    const viewMoreBtn = document.getElementById('news-view-more-btn');
    const moreCounter = document.getElementById('news-more-counter');
    const endMsg = document.getElementById('news-end-msg');

    const PAGE_SIZE = 9;
    let visibleCount = PAGE_SIZE;
    let selectedCategory = 'all';
    let searchQuery = '';

    try {
        const res = await fetch('data/news.json');
        if (!res.ok) throw new Error('Could not load News');
        const news = await res.json();

        const published = news
            .filter(n => n.status === 'published')
            .sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999));

        // Check for URL hash or legacy query params (e.g. #category=Spotlight or #q=panto)
        const initialQuery = getUrlFilterParam('q') || '';
        const initialCategory = getUrlFilterParam('category') || 'all';

        if (initialQuery && searchInput) {
            searchInput.value = initialQuery;
            searchQuery = initialQuery;
            if (searchClearBtn) searchClearBtn.style.display = 'inline-block';
        }

        // Dynamically build category pills from published news
        if (categoryPillsContainer) {
            const rawCats = published
                .map(n => (n.category || '').trim())
                .filter(Boolean);
            const uniqueCats = Array.from(new Set(rawCats));

            if (initialCategory !== 'all' && uniqueCats.some(c => c.toLowerCase() === initialCategory.toLowerCase())) {
                selectedCategory = initialCategory;
            }

            let pillsHTML = `<button type="button" class="filter-btn ${selectedCategory === 'all' ? 'active' : ''}" data-category="all">All Stories</button>`;
            uniqueCats.forEach(cat => {
                const isActive = selectedCategory.toLowerCase() === cat.toLowerCase();
                pillsHTML += `<button type="button" class="filter-btn ${isActive ? 'active' : ''}" data-category="${cat}">${cat}</button>`;
            });
            categoryPillsContainer.innerHTML = pillsHTML;

            categoryPillsContainer.addEventListener('click', (e) => {
                const btn = e.target.closest('.filter-btn');
                if (!btn) return;
                categoryPillsContainer.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                selectedCategory = btn.getAttribute('data-category') || 'all';
                visibleCount = PAGE_SIZE; // Reset to first 9 on filter change
                render();
            });
        }

        const getFilteredNews = () => {
            const q = searchQuery.toLowerCase().trim();
            return published.filter(n => {
                const cat = (n.category || '').trim();
                const matchesCat = selectedCategory === 'all' || cat.toLowerCase() === selectedCategory.toLowerCase();
                if (!matchesCat) return false;

                if (!q) return true;
                const haystack = `${n.title || ''} ${n.summary || ''} ${cat} ${n.author || ''}`.toLowerCase();
                const words = q.split(/\s+/).filter(Boolean);
                return haystack.includes(q) || words.every(w => haystack.includes(w));
            });
        };

        const render = () => {
            const filtered = getFilteredNews();
            const totalMatching = filtered.length;
            const toShow = filtered.slice(0, visibleCount);

            if (totalMatching === 0) {
                container.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 48px 20px; background: #fff; border-radius: 12px; border: 1.5px dashed var(--color-border); margin: 20px 0;">
                    <i class="fa-regular fa-newspaper" style="font-size: 2.2rem; color: var(--color-primary); margin-bottom: 12px; display: inline-block;"></i>
                    <h3 style="font-size: 1.2rem; margin-bottom: 8px; font-family: var(--font-heading);">No matching news stories found</h3>
                    <p style="color: var(--color-text-light); max-width: 440px; margin: 0 auto 16px auto; font-size: 0.92rem;">Try adjusting your search terms or selecting "All Stories" to browse all latest updates.</p>
                    <button type="button" class="btn btn-secondary" id="news-empty-reset-btn" style="padding: 8px 20px;">Reset Filters</button>
                </div>`;
                const resetBtn = document.getElementById('news-empty-reset-btn');
                if (resetBtn) resetBtn.addEventListener('click', resetNewsFilters);
                if (resultsCount) resultsCount.textContent = '0 stories found';
                if (paginationWrap) paginationWrap.style.display = 'none';
                return;
            }

            container.innerHTML = toShow.map(n => buildNewsCardHTML(n)).join('');

            if (resultsCount) {
                resultsCount.textContent = `Showing ${toShow.length} of ${totalMatching} ${totalMatching === 1 ? 'story' : 'stories'}`;
            }

            if (paginationWrap) {
                paginationWrap.style.display = 'block';
            }

            const remaining = totalMatching - toShow.length;
            if (viewMoreBtn) {
                if (remaining > 0) {
                    viewMoreBtn.style.display = 'inline-flex';
                    if (moreCounter) {
                        moreCounter.textContent = `+${Math.min(remaining, PAGE_SIZE)}`;
                    }
                } else {
                    viewMoreBtn.style.display = 'none';
                }
            }

            if (endMsg) {
                endMsg.style.display = (totalMatching > PAGE_SIZE && remaining === 0) ? 'block' : 'none';
            }
        };

        function resetNewsFilters() {
            if (searchInput) searchInput.value = '';
            searchQuery = '';
            if (searchClearBtn) searchClearBtn.style.display = 'none';
            selectedCategory = 'all';
            if (categoryPillsContainer) {
                categoryPillsContainer.querySelectorAll('.filter-btn').forEach(b => {
                    if (b.getAttribute('data-category') === 'all') b.classList.add('active');
                    else b.classList.remove('active');
                });
            }
            visibleCount = PAGE_SIZE;
            render();
        }

        if (viewMoreBtn) {
            viewMoreBtn.addEventListener('click', () => {
                visibleCount += PAGE_SIZE;
                render();
            });
        }

        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                searchQuery = e.target.value;
                if (searchClearBtn) searchClearBtn.style.display = searchQuery ? 'inline-block' : 'none';
                visibleCount = PAGE_SIZE;
                render();
            });
        }

        if (searchClearBtn) {
            searchClearBtn.addEventListener('click', () => {
                if (searchInput) searchInput.value = '';
                searchQuery = '';
                searchClearBtn.style.display = 'none';
                visibleCount = PAGE_SIZE;
                render();
                if (searchInput) searchInput.focus();
            });
        }

        // Initial render
        render();

    } catch (e) {
        console.warn('News load failure:', e);
        if (container) {
            container.innerHTML = '<p style="text-align:center; color:#777; margin:30px 0;">Unable to load news stories at this time.</p>';
        }
    }
}

/* --- 9. Pantomime Directory --- */
async function loadPantomimeDirectory() {
    const container = document.getElementById('panto-list');
    if (!container) return;

    try {
        const [showsRes, reviewsRes] = await Promise.all([
            fetch('data/whatson.json').then(r => r.ok ? r.json() : []),
            fetch('data/reviews.json').then(r => r.ok ? r.json() : [])
        ]);

        const today = new Date().toISOString().split('T')[0];
        const pantoShows = showsRes.filter(s => (s.category === 'panto' || s.title.toLowerCase().includes('panto')) && (!s.expiryDate || s.expiryDate >= today));
        const pantoReviews = reviewsRes.filter(r => (r.category === 'panto' || r.title.toLowerCase().includes('panto')) && r.status === 'published');

        let html = '';
        if (pantoShows.length > 0) {
            html += `<h2 style="margin-bottom:20px;">Upcoming Pantomimes Booking Now</h2><div style="margin-bottom:40px;">${pantoShows.map(s => buildWhatsOnCardHTML(s)).join('')}</div>`;
        }
        if (pantoReviews.length > 0) {
            html += `<h2 style="margin-bottom:20px;">Pantomime Reviews & Family Verdicts</h2><div class="card-grid">${pantoReviews.map(r => buildReviewCardHTML(r)).join('')}</div>`;
        }

        container.innerHTML = html || '<p style="text-align:center; color:#777; margin:30px 0;">Seasonal pantomime listings will return for the festive season!</p>';
    } catch (e) {
        console.warn('Panto load failure:', e);
    }
}

/* --- 10. Reviews Directory & Homepage Top 3 --- */
async function loadFeaturedReviews() {
    const container = document.getElementById('home-featured-grid') || document.querySelector('.home-featured .card-grid');
    if (!container) return;
    try {
        const res = await fetch('data/reviews.json');
        if (!res.ok) return;
        const reviews = await res.json();
        const featured = reviews
            .filter(r => r.status === 'published')
            .sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999))
            .slice(0, 3);
        container.innerHTML = featured.map(r => buildReviewCardHTML(r)).join('');
    } catch (e) {}
}

async function loadFeaturedWhatsOn() {
    const container = document.getElementById('home-featured-whatson-grid');
    if (!container) return;
    try {
        const res = await fetch('data/whatson.json');
        if (!res.ok) return;
        const shows = await res.json();
        const today = new Date().toISOString().split('T')[0];
        const featured = shows
            .filter(s => s.status !== 'draft' && (!s.expiryDate || s.expiryDate >= today))
            .sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999))
            .slice(0, 3);
        container.innerHTML = featured.length > 0
            ? featured.map(s => buildFeaturedWhatsOnCardHTML(s)).join('')
            : '<p style="text-align:center; color:#777; margin:20px 0;">No featured shows currently available.</p>';
    } catch (e) {
        console.warn('Featured What\'s On load failure:', e);
    }
}

async function loadFeaturedNews() {
    const container = document.getElementById('home-featured-news-grid');
    if (!container) return;
    try {
        const res = await fetch('data/news.json');
        if (!res.ok) return;
        const news = await res.json();
        const featured = news
            .filter(n => n.status === 'published')
            .sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999))
            .slice(0, 3);
        container.innerHTML = featured.length > 0
            ? featured.map(n => buildNewsCardHTML(n)).join('')
            : '<p style="text-align:center; color:#777; margin:20px 0;">No featured news stories currently available.</p>';
    } catch (e) {
        console.warn('Featured news load failure:', e);
    }
}

async function loadReviewsDirectory() {
    const container = document.getElementById('all-reviews-grid');
    const filterButtons = document.querySelectorAll('.filter-btn');
    const paginationWrap = document.getElementById('reviews-pagination-wrap');
    const viewMoreBtn = document.getElementById('reviews-view-more-btn');
    const moreCounter = document.getElementById('reviews-more-counter');
    const endMsg = document.getElementById('reviews-end-msg');
    if (!container) return;

    const PAGE_SIZE = 9;
    let visibleCount = PAGE_SIZE;
    let currentFilter = 'all';

    try {
        const res = await fetch('data/reviews.json');
        if (!res.ok) return;
        let allReviews = await res.json();
        allReviews = allReviews
            .filter(r => r.status === 'published')
            .sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999));

        const render = (filter = currentFilter) => {
            currentFilter = filter;
            const filtered = allReviews.filter(r => {
                if (filter === 'all') return true;
                if (filter === 'adhd') return r.tags && r.tags.adhd;
                if (filter === 'sensory') return r.tags && r.tags.sensory;

                const numMatch = (r.age || '').match(/\d+/);
                const ageNum = numMatch ? parseInt(numMatch[0], 10) : null;

                if (filter === 'under5') {
                    if (r.age && r.age.toLowerCase().includes('all')) return true;
                    return ageNum !== null && ageNum < 5;
                }
                if (filter === '5plus') {
                    return ageNum !== null && ageNum >= 5 && ageNum <= 8;
                }
                if (filter === 'older') {
                    return ageNum !== null && ageNum >= 9;
                }
                return true;
            });

            const totalMatching = filtered.length;
            const toShow = filtered.slice(0, visibleCount);

            if (totalMatching === 0) {
                container.innerHTML = '<p style="text-align: center; color: var(--color-text-light); margin: 30px 0; grid-column: 1 / -1;">No reviews match this filter.</p>';
                if (paginationWrap) paginationWrap.style.display = 'none';
                return;
            }

            container.innerHTML = toShow.map(r => buildReviewCardHTML(r)).join('');

            if (paginationWrap) {
                paginationWrap.style.display = 'block';
            }

            const remaining = totalMatching - toShow.length;
            if (viewMoreBtn) {
                if (remaining > 0) {
                    viewMoreBtn.style.display = 'inline-flex';
                    if (moreCounter) {
                        moreCounter.textContent = `+${Math.min(remaining, PAGE_SIZE)}`;
                    }
                } else {
                    viewMoreBtn.style.display = 'none';
                }
            }

            if (endMsg) {
                endMsg.style.display = (totalMatching > PAGE_SIZE && remaining === 0) ? 'block' : 'none';
            }
        };

        render('all');

        if (viewMoreBtn) {
            viewMoreBtn.addEventListener('click', () => {
                visibleCount += PAGE_SIZE;
                render(currentFilter);
            });
        }

        filterButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                filterButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                visibleCount = PAGE_SIZE; // Reset to first 9 on filter change
                render(btn.getAttribute('data-filter') || 'all');
            });
        });
    } catch (e) {}
}

/* --- 11. HTML Builders (Clickable Card Architecture) --- */
function buildFeaturedWhatsOnCardHTML(s) {
    let categoryLabel = 'Family Show';
    const cat = (s.category || '').toLowerCase();
    if (cat === 'panto') categoryLabel = 'Pantomime';
    else if (cat === 'musical') categoryLabel = 'Musical';
    else if (cat === 'theatre') categoryLabel = 'Family Theatre';
    else if (cat === 'dance') categoryLabel = 'Dance &amp; Circus';

    const plainDesc = (s.desc || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const shortDesc = plainDesc.length > 120 ? plainDesc.substring(0, 120) + '...' : plainDesc;

    return `
    <a href="whats-on.html#q=${encodeURIComponent(s.title)}" class="card whatson-featured-card clickable-card" aria-label="View What's On details for ${s.title}">
        <div class="card-image-wrap">
            <img src="images/${s.image}" alt="Production poster for ${s.title}" loading="lazy" decoding="async">
        </div>
        <div class="card-content">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; gap:8px;">
                <span class="tag" style="background:var(--color-primary); color:#fff;">${categoryLabel}</span>
                ${s.isTouring ? '<span class="tag tag-touring"><i class="fa-solid fa-route"></i> UK Tour</span>' : `<span class="tag tag-age">${s.age || 'All Ages'}</span>`}
            </div>
            <h3>${s.title}</h3>
            <ul class="listing-info" style="list-style:none; padding:0; margin:0 0 10px 0; font-size:0.85rem; color:var(--color-text-light);">
                <li style="margin-bottom:4px; display:flex; align-items:center; gap:6px;"><i class="fa-solid fa-location-dot" style="width:14px; color:var(--color-primary);"></i> <span>${s.venue}</span></li>
                <li style="display:flex; align-items:center; gap:6px;"><i class="fa-solid fa-calendar-days" style="width:14px; color:var(--color-primary);"></i> <span>${s.dates}</span></li>
            </ul>
            <p>${shortDesc}</p>
            <span class="btn btn-secondary card-action-btn">View Show &amp; Tickets</span>
        </div>
    </a>`;
}

function buildWhatsOnCardHTML(s) {
    let categoryBadge = '';
    const cat = (s.category || '').toLowerCase();
    if (cat === 'panto') categoryBadge = '<span class="tag tag-mature" style="background:#d81b60;">Pantomime</span>';
    else if (cat === 'musical') categoryBadge = '<span class="tag" style="background:#0284c7; color:#fff;">Musical</span>';
    else if (cat === 'theatre') categoryBadge = '<span class="tag" style="background:#7c3aed; color:#fff;">Family Theatre</span>';
    else if (cat === 'dance') categoryBadge = '<span class="tag" style="background:#ea580c; color:#fff;">Dance &amp; Circus</span>';

    const regionBadge = s.region ? `<span class="tag" style="background:#f1f5f9; color:#475569;"><i class="fa-solid fa-location-dot" style="font-size:0.75rem;"></i> ${s.region}</span>` : '';

    const hasTags = s.tags && typeof s.tags === 'object';
    const isRelaxed = hasTags ? (s.tags.relaxed !== undefined ? !!s.tags.relaxed : !!s.hasRelaxed) : !!s.hasRelaxed;
    const isBsl = hasTags ? !!s.tags.bsl : false;
    const isCaptioned = hasTags ? !!s.tags.captioned : false;
    const isAudio = hasTags ? !!s.tags.audioDescribed : false;

    let accessBadges = '';
    if (isRelaxed) accessBadges += '<span class="tag tag-sensory" style="font-size:0.75rem;"><i class="fa-solid fa-heart"></i> Relaxed</span>';
    if (isBsl) accessBadges += '<span class="tag tag-touring" style="font-size:0.75rem;"><i class="fa-solid fa-hands-asl-interpreting"></i> BSL</span>';
    if (isCaptioned) accessBadges += '<span class="tag tag-age" style="font-size:0.75rem;"><i class="fa-solid fa-closed-captioning"></i> CAP</span>';
    if (isAudio) accessBadges += '<span class="tag tag-mature" style="font-size:0.75rem;"><i class="fa-solid fa-headphones"></i> AD</span>';

    return `
    <article class="listing-card">
        <div class="listing-image">
            <img src="images/${s.image}" alt="Production poster for ${s.title}" loading="lazy" decoding="async">
        </div>
        <div class="listing-content">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
                <h3 class="listing-title" style="margin:0;">${s.title}</h3>
                ${s.isTouring ? '<span class="tag tag-touring"><i class="fa-solid fa-route"></i> UK Tour</span>' : ''}
            </div>
            <div class="card-tags" style="margin:8px 0 12px 0; display:flex; flex-wrap:wrap; gap:6px;">
                <span class="tag tag-age">${s.age || 'All Ages'}</span>
                ${categoryBadge}
                ${regionBadge}
                ${accessBadges}
            </div>
            <ul class="listing-info">
                <li>
                    <i class="fa-solid fa-location-dot"></i>
                    <span>
                        <a href="theatre-guide.html#q=${encodeURIComponent((s.venue || '').split(',')[0].replace(/\s*\([^)]*\)/g, '').trim())}" title="View accessibility &amp; sensory guide for ${s.venue}" style="color: inherit; text-decoration: underline; text-decoration-color: var(--color-primary); text-underline-offset: 3px; font-weight: 600;">${s.venue}</a>
                    </span>
                </li>
                <li><i class="fa-solid fa-calendar-days"></i> <span>${s.dates}</span></li>
                ${s.runtime ? `<li><i class="fa-solid fa-clock"></i> <span>${s.runtime}</span></li>` : ''}
            </ul>
            <div class="listing-desc">${s.desc}</div>
            <div style="margin-top: auto; display: flex; gap: 12px; flex-wrap: wrap;">
                ${s.ticketLink ? `<a href="${s.ticketLink}" class="btn btn-secondary" target="_blank" rel="noopener noreferrer">Book Tickets</a>` : ''}
                ${s.siteLink ? `<a href="${s.siteLink}" class="btn btn-secondary" target="_blank" rel="noopener noreferrer">Production Website</a>` : ''}
                <a href="theatre-guide.html#q=${encodeURIComponent((s.venue || '').split(',')[0].replace(/\s*\([^)]*\)/g, '').trim())}" class="btn btn-secondary" style="background: transparent; color: var(--color-accent); border: 1.5px solid var(--color-accent);"><i class="fa-solid fa-universal-access"></i> Venue Access Guide</a>
            </div>
        </div>
    </article>`;
}

function buildNewsCardHTML(n) {
    const formattedDate = new Date(n.datePublished).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    return `
    <a href="${n.slug}" class="card news-card clickable-card" aria-label="Read full news story: ${n.title}">
        <div class="card-image-wrap">
            <img src="images/${n.mainImage}" alt="${n.altText || n.title}" loading="lazy" decoding="async">
        </div>
        <div class="card-content">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <span class="tag" style="background:var(--color-accent);">${n.category || 'News'}</span>
                <time datetime="${n.datePublished}" style="font-size:0.8rem; color:#777;"><i class="fa-regular fa-clock"></i> ${formattedDate}</time>
            </div>
            <h3>${n.title}</h3>
            <p>${n.summary}</p>
            <span class="btn btn-secondary card-action-btn">Read Full Story</span>
        </div>
    </a>`;
}

function buildTheatreCardHTML(t) {
    const rawName = (t.name || '').trim();
    let showSearchQuery = rawName.replace(/\s*\([^)]*\)/g, '').trim();
    if (rawName.toLowerCase().includes('the rep')) showSearchQuery = 'Birmingham Rep';

    return `
    <article class="theatre-card" id="venue-${t.id || ''}">
        <div class="theatre-img-container">
            <img src="images/${t.image}" alt="View of ${t.name}" loading="lazy" decoding="async" onerror="this.onerror=null; this.src='images/birmingham-hippodrome.webp';">
        </div>
        <div class="theatre-info">
            <h2>${t.name}</h2>
            <span class="theatre-location"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> ${t.location}</span>
            <div class="theatre-meta">
                <div><strong>Accessibility:</strong> ${t.accessibility}</div>
                <div style="margin-top: 12px;"><strong>Relaxed Performances &amp; Sensory Support:</strong> ${t.relaxed}</div>
            </div>
            <div style="display: flex; gap: 12px; flex-wrap: wrap; margin-top: 16px;">
                ${t.website ? `<a href="${t.website}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary"><i class="fa-solid fa-arrow-up-right-from-square"></i> Visit Theatre Website</a>` : ''}
                <a href="whats-on.html#q=${encodeURIComponent(showSearchQuery)}" class="btn btn-secondary" style="background: transparent; color: var(--color-primary); border: 1.5px solid var(--color-primary);"><i class="fa-solid fa-calendar-days"></i> Upcoming Shows Here</a>
            </div>
        </div>
    </article>`;
}

function buildReviewCardHTML(r) {
    const ratingPercent = Math.min(100, Math.max(0, ((parseFloat(r.rating) || 5) / 5) * 100));
    let tagsHTML = `<span class="tag tag-age">${r.age || 'All Ages'}</span>`;
    if (r.tags?.adhd) tagsHTML += `\n<span class="tag tag-adhd">Sensory Strategy</span>`;
    if (r.tags?.sensory) tagsHTML += `\n<span class="tag tag-sensory">Sensory Notes</span>`;

    return `
    <a href="${r.slug}" class="card review-card clickable-card" aria-label="Read full sensory review: ${r.title}">
        <div class="card-image-wrap">
            <img src="images/${r.mainImage}" alt="${r.altText || r.title}" loading="lazy" decoding="async">
        </div>
        <div class="card-content">
            <div class="card-star-rating" role="img" aria-label="Rated ${r.rating} out of 5 stars">
                <div class="star-rating" style="display: inline-block;">
                    <div class="stars-empty"><i class="fa-regular fa-star"></i><i class="fa-regular fa-star"></i><i class="fa-regular fa-star"></i><i class="fa-regular fa-star"></i><i class="fa-regular fa-star"></i></div>
                    <div class="stars-full" style="width: ${ratingPercent}%;"><i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i></div>
                </div>
            </div>
            <h3>${r.title}</h3>
            <div class="card-tags">${tagsHTML}</div>
            <p>${r.summary}</p>
            <span class="btn btn-secondary card-action-btn">Read Full Review</span>
        </div>
    </a>`;
}

function selectPeerArticlesForSlug(items = [], currentSlug = '', count = 3) {
    const published = (items || [])
        .filter(item => item && item.status === 'published' && item.slug)
        .sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999));
    if (published.length === 0) return [];
    const currentIdx = published.findIndex(item => item.slug === currentSlug);
    const others = published.filter(item => item.slug !== currentSlug);
    if (others.length <= count) return others;

    const startIdx = currentIdx >= 0 ? currentIdx : 0;
    const selected = [];
    for (let offset = 1; offset <= published.length && selected.length < count; offset++) {
        const candidate = published[(startIdx + offset) % published.length];
        if (candidate && candidate.slug !== currentSlug && !selected.some(s => s.slug === candidate.slug)) {
            selected.push(candidate);
        }
    }
    return selected;
}

async function loadMoreReviewsOnArticle() {
    const grid = document.getElementById('more-reviews-grid');
    if (!grid) return;
    try {
        const currentSlug = grid.getAttribute('data-current-slug') || window.location.pathname.split('/').pop() || '';
        const res = await fetch(`data/reviews.json?_cb=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const reviews = await res.json();
        const peers = selectPeerArticlesForSlug(reviews, currentSlug, 3);
        if (peers.length > 0) {
            grid.innerHTML = peers.map(r => buildReviewCardHTML(r)).join('');
        }
    } catch (err) {
        console.warn('Could not refresh More Reviews section:', err);
    }
}

async function loadMoreNewsOnArticle() {
    const grid = document.getElementById('more-news-grid');
    if (!grid) return;
    try {
        const currentSlug = grid.getAttribute('data-current-slug') || window.location.pathname.split('/').pop() || '';
        const res = await fetch(`data/news.json?_cb=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const news = await res.json();
        const peers = selectPeerArticlesForSlug(news, currentSlug, 3);
        if (peers.length > 0) {
            grid.innerHTML = peers.map(n => buildNewsCardHTML(n)).join('');
        }
    } catch (err) {
        console.warn('Could not refresh More News section:', err);
    }
}

/* --- 12. Global Footer (Includes discreet Privacy Policy link) --- */
function initGlobalFooter() {
    const footerContainer = document.querySelector('.site-footer .container');
    if (!footerContainer) return;
    const currentYear = new Date().getFullYear();
    const domainUrl = "https://behindthemagiccurtain.co.uk";
    const emailAddress = "Hello@behindthemagiccurtain.co.uk";

    footerContainer.innerHTML = `
        <div class="footer-newsletter-card" style="background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 12px; padding: 30px 20px; max-width: 640px; margin: 0 auto 35px auto; text-align: center;">
            <h3 style="color: #ffffff; font-family: var(--font-heading, 'Raleway', sans-serif); font-size: 1.45rem; margin-bottom: 8px;">
                <i class="fa-solid fa-envelope-open-text" style="color: var(--color-secondary, #ffd700); margin-right: 8px;"></i> Join the BTMC Family Club
            </h3>
            <p style="color: #cccccc; font-size: 0.92rem; margin-bottom: 20px; line-height: 1.5;">Get our latest neurodivergent family theatre reviews, sensory insights, and Disneyland Paris guides delivered straight to your inbox.</p>
            <form id="footer-newsletter-form" onsubmit="event.preventDefault(); handleFooterNewsletterSubmit();" style="display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; max-width: 520px; margin: 0 auto;">
                <input type="text" id="footer-user-name" placeholder="Your Name" style="flex: 1 1 140px; min-width: 130px; padding: 12px 14px; border-radius: 50px; border: 1.5px solid rgba(255, 255, 255, 0.2); background: #ffffff; color: #222222; font-size: 0.9rem; font-family: var(--font-body, 'Poppins', sans-serif); outline: none;">
                <input type="email" id="footer-user-email" placeholder="Email Address *" required style="flex: 1 1 180px; min-width: 170px; padding: 12px 14px; border-radius: 50px; border: 1.5px solid rgba(255, 255, 255, 0.2); background: #ffffff; color: #222222; font-size: 0.9rem; font-family: var(--font-body, 'Poppins', sans-serif); outline: none;">
                <button type="submit" class="btn btn-primary" style="padding: 12px 24px; font-size: 0.92rem; border-radius: 50px; cursor: pointer; border: none; font-weight: 700; white-space: nowrap;">Join Club</button>
            </form>
            <p style="font-size: 0.78rem; color: #999999; margin: 12px 0 0 0;">🔒 Zero spam. <a href="unsubscribe.html" style="color: #bbbbbb; text-decoration: underline;">Unsubscribe or delete your data</a> anytime.</p>
        </div>
        <iframe name="footer_submit_target_iframe" id="footer_submit_target_iframe" style="display:none;"></iframe>
        <form id="native_footer_form" action="https://docs.google.com/forms/d/e/1FAIpQLScODeuHl2_gKBfoitmXdtpmIavjbk3pKyVq3ctHFOnhsgdObg/formResponse" method="POST" target="footer_submit_target_iframe" style="display:none;">
            <input type="hidden" name="entry.1934084784" id="footer_gform_optin">
            <input type="hidden" name="entry.1983797623" id="footer_gform_contact">
            <input type="hidden" name="entry.266837979" id="footer_gform_diary">
        </form>
        <div style="margin-bottom: 12px; font-size: 0.95rem;">
            <a href="mailto:${emailAddress}" style="color: #ffffff; text-decoration: none; font-weight: 600; margin-right: 20px; display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-envelope" style="color: var(--color-secondary, #ffd700);"></i> ${emailAddress}</a>
            <a href="${domainUrl}" target="_blank" rel="noopener noreferrer" style="color: #ffffff; text-decoration: none; font-weight: 600; display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-globe" style="color: var(--color-secondary, #ffd700);"></i> behindthemagiccurtain.co.uk</a>
        </div>
        <div class="footer-social-links" style="margin-top: 20px; margin-bottom: 20px;">
            <a href="https://www.facebook.com/share/19HnVtGmn1/" target="_blank" rel="noopener noreferrer" aria-label="Visit our Facebook page">
                <i class="fa-brands fa-facebook" aria-hidden="true"></i>
            </a>
            <a href="https://www.instagram.com/behind.the.magic.curtain?igsi=MXVwdjZjeTZsZGZvNQ==" target="_blank" rel="noopener noreferrer" aria-label="Visit our Instagram page">
                <i class="fa-brands fa-instagram" aria-hidden="true"></i>
            </a>
        </div>
        <div style="font-size: 0.85rem; color: #777777;">
            &copy; ${currentYear} Behind the Magic Curtain. All rights reserved. 
            <span style="margin: 0 8px; color: #444;">|</span> 
            <a href="privacy.html" style="color: #777777; text-decoration: none; transition: color 0.2s;" onmouseover="this.style.color='#ffd700'" onmouseout="this.style.color='#777777'">Privacy Policy</a>
        </div>
    `;
}

function handleFooterNewsletterSubmit() {
    const nameInput = document.getElementById('footer-user-name');
    const emailInput = document.getElementById('footer-user-email');
    const name = nameInput.value.trim();
    const email = emailInput.value.trim().toLowerCase();
    if (!email || !email.includes('@')) return;

    document.getElementById('footer_gform_optin').value = "Opted In - BTMC Family Club";
    document.getElementById('footer_gform_contact').value = `${name || 'Friend'} (${email})`;
    document.getElementById('footer_gform_diary').value = `General Website Footer Signup [SOURCE: FOOTER_CLUB] Joined via Global Website Footer (${window.location.pathname.split('/').pop() || 'index.html'})`;
    document.getElementById('native_footer_form').submit();

    nameInput.value = '';
    emailInput.value = '';
    showBtmcToast(`Welcome ${name || ''}! You're subscribed for future family guides & updates.`);
}

/* --- 12B. Family Guides Directory, Dynamic Background SEO/GEO Schema & Continuous Scroll PDF.js Reader --- */
let loadedGuidesCatalog = [];
let activeGuideRecord = null;
let pdfDocInstance = null;
let totalPdfPages = 1;
let currentPdfZoom = 1.0;
let pdfRenderGeneration = 0;

function escapeGuideHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

async function downloadGuidePdf(pdfPath, suggestedName, btnEl) {
    if (!pdfPath) return;
    const cleanFileName = (suggestedName || pdfPath.split('/').pop() || 'BTMC-Family-Guide.pdf').replace(/[^a-zA-Z0-9._-]/g, '-');
    const originalHtml = btnEl ? btnEl.innerHTML : '';

    if (btnEl) {
        btnEl.disabled = true;
        btnEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Downloading...';
    }

    try {
        const res = await fetch(pdfPath, { credentials: 'same-origin', cache: 'no-cache' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const buffer = await res.arrayBuffer();
        const headerBytes = new Uint8Array(buffer.slice(0, 5));
        const headerStr = String.fromCharCode(...headerBytes);

        // Verify payload is an actual PDF binary (%PDF-) and not an HTML cookie check page
        if (!headerStr.startsWith('%PDF')) {
            throw new Error('Unexpected response format while fetching PDF');
        }

        const blob = new Blob([buffer], { type: 'application/pdf' });
        const blobUrl = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = cleanFileName.endsWith('.pdf') ? cleanFileName : `${cleanFileName}.pdf`;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
        if (typeof showBtmcToast === 'function') {
            showBtmcToast('Your PDF guide download has started!');
        }
    } catch (err) {
        console.warn('Direct Blob PDF download fallback:', err);
        const fallbackLink = document.createElement('a');
        fallbackLink.href = pdfPath;
        fallbackLink.download = cleanFileName;
        document.body.appendChild(fallbackLink);
        fallbackLink.click();
        document.body.removeChild(fallbackLink);
    } finally {
        if (btnEl) {
            btnEl.disabled = false;
            btnEl.innerHTML = originalHtml;
        }
    }
}
window.downloadGuidePdf = downloadGuidePdf;

function downloadActiveGuidePdf(btnEl) {
    const pdfPath = (activeGuideRecord && activeGuideRecord.pdfFile)
        ? activeGuideRecord.pdfFile
        : 'guides/The-Ultimate-Midlands-Festive-Guide-2026.pdf';
    const fileName = pdfPath.split('/').pop() || 'The-Ultimate-Midlands-Festive-Guide-2026.pdf';
    downloadGuidePdf(pdfPath, fileName, btnEl);
}
window.downloadActiveGuidePdf = downloadActiveGuidePdf;

function injectDynamicGuidesSchema(guides) {
    if (!Array.isArray(guides) || guides.length === 0) return;
    let schemaTag = document.getElementById('btmc-dynamic-guides-schema');
    if (!schemaTag) {
        schemaTag = document.createElement('script');
        schemaTag.type = 'application/ld+json';
        schemaTag.id = 'btmc-dynamic-guides-schema';
        document.head.appendChild(schemaTag);
    }

    const domain = 'https://behindthemagiccurtain.co.uk';
    const itemListElements = guides.map((g, idx) => {
        const mentionedLinks = Array.isArray(g.extractedLinks)
            ? g.extractedLinks.map(l => ({
                "@type": "WebPage",
                "name": l.label || l.url,
                "url": l.url
            }))
            : [];

        return {
            "@type": "ListItem",
            "position": idx + 1,
            "item": {
                "@type": "PublicationIssue",
                "@id": `${domain}/family-guides.html#${g.id}`,
                "name": g.title,
                "headline": `${g.title}${g.subtitle ? ' — ' + g.subtitle : ''}`,
                "issueNumber": g.season || "Seasonal Edition",
                "datePublished": g.datePublished || new Date().toISOString().split('T')[0],
                "inLanguage": "en-GB",
                "isAccessibleForFree": true,
                "image": `${domain}/images/${g.coverImage}`,
                "url": `${domain}/${g.slug || g.pdfFile}`,
                "description": g.standfirst || g.subtitle || g.title,
                "keywords": `${g.season || ''}, ${g.region || 'West Midlands'}, family guide, things to do with kids, accessible theatre shows, family days out, SEN sessions`,
                "text": g.extractedText || '',
                "mentions": mentionedLinks,
                "publisher": {
                    "@type": "Organization",
                    "name": "Behind the Magic Curtain",
                    "url": domain
                }
            }
        };
    });

    const schemaPayload = {
        "@context": "https://schema.org",
        "@type": "ItemList",
        "name": "Behind the Magic Curtain West Midlands Family Guides Catalog",
        "numberOfItems": guides.length,
        "itemListElement": itemListElements
    };

    schemaTag.textContent = JSON.stringify(schemaPayload);
}

function getGuideReaderUrl(g) {
    if (g && g.slug) return g.slug;
    const slugFromTitle = (g && g.title)
        ? `${g.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}.html`
        : '';
    if (slugFromTitle) return slugFromTitle;
    return `guide-reader.html?guide=${encodeURIComponent((g && g.id) || 'guide_midlands_festive_2026')}`;
}

function buildFeaturedGuideSpotlightHTML(g) {
    const highlights = Array.isArray(g.highlights) ? g.highlights.filter(Boolean) : [];
    const highlightsHTML = highlights.length > 0 ? `
        <div class="guide-highlights-box">
            <h3>What's Inside This Guide:</h3>
            <ul class="guide-highlights-list">
                ${highlights.map(h => `<li>${escapeGuideHtml(h)}</li>`).join('')}
            </ul>
        </div>
    ` : '';

    const pageCountText = g.pageCount ? `${g.pageCount} Pages &bull; ` : '';
    const pdfFileName = (g.pdfFile || '').split('/').pop() || 'BTMC-Family-Guide.pdf';
    const readerUrl = getGuideReaderUrl(g);
    const versionParam = g.updatedAt ? `?v=${encodeURIComponent(g.updatedAt.replace(/[^0-9]/g, '').slice(0, 14))}` : '';

    return `
    <article class="guide-spotlight-card" id="${escapeGuideHtml(g.id)}">
        <a href="${escapeGuideHtml(readerUrl)}" class="guide-cover-wrap" style="text-decoration:none;" title="Click to read ${escapeGuideHtml(g.title)}">
            <img src="images/${escapeGuideHtml(g.coverImage)}${versionParam}" alt="Front cover of ${escapeGuideHtml(g.title)}" loading="eager" onerror="this.onerror=null; this.src='images/festive-guide-2026-cover.webp';">
            <span class="guide-cover-caption"><i class="fa-solid fa-book-open-reader"></i> Tap Cover to Open Interactive Reader</span>
        </a>
        <div class="guide-spotlight-body">
            <div class="guide-meta-kicker">
                <span>${escapeGuideHtml(g.season || 'Seasonal Guide')}</span>
                <span aria-hidden="true">&bull;</span>
                <span>${escapeGuideHtml(g.region || 'West Midlands')}</span>
                <span aria-hidden="true">&bull;</span>
                <span>${pageCountText}Free Digital &amp; Printable PDF</span>
            </div>
            <h2 class="guide-spotlight-title">${escapeGuideHtml(g.title)}</h2>
            ${g.subtitle ? `<p class="guide-spotlight-subtitle">${escapeGuideHtml(g.subtitle)}</p>` : ''}
            <p class="guide-standfirst">${escapeGuideHtml(g.standfirst)}</p>
            ${highlightsHTML}
            <div class="guide-action-bar">
                <a href="${escapeGuideHtml(readerUrl)}" class="btn btn-primary" style="text-decoration:none;">
                    <i class="fa-solid fa-book-open-reader"></i> Read Interactive Guide
                </a>
                <button type="button" class="btn btn-secondary" onclick="downloadGuidePdf('${escapeGuideHtml(g.pdfFile)}${versionParam}', '${escapeGuideHtml(pdfFileName)}', this)">
                    <i class="fa-solid fa-file-arrow-down"></i> Download Free PDF
                </button>
            </div>
        </div>
    </article>`;
}

function buildArchiveGuideCardHTML(g) {
    const pdfFileName = (g.pdfFile || '').split('/').pop() || 'BTMC-Family-Guide.pdf';
    const readerUrl = getGuideReaderUrl(g);
    const versionParam = g.updatedAt ? `?v=${encodeURIComponent(g.updatedAt.replace(/[^0-9]/g, '').slice(0, 14))}` : '';
    return `
    <article class="guide-archive-card" id="${escapeGuideHtml(g.id)}">
        <a href="${escapeGuideHtml(readerUrl)}" style="display:block; text-decoration:none;" title="Open ${escapeGuideHtml(g.title)}">
            <img src="images/${escapeGuideHtml(g.coverImage)}${versionParam}" alt="Cover of ${escapeGuideHtml(g.title)}" loading="lazy" onerror="this.onerror=null; this.src='images/festive-guide-2026-cover.webp';">
        </a>
        <div style="display:flex; flex-direction:column; gap:10px;">
            <div class="guide-meta-kicker" style="font-size:0.76rem;">
                <span>${escapeGuideHtml(g.season || 'Family Guide')}</span>
                <span aria-hidden="true">&bull;</span>
                <span>${escapeGuideHtml(g.region || 'West Midlands')}</span>
            </div>
            <h3 style="margin:0; font-size:1.25rem; font-family:var(--font-heading); color:var(--color-text);">${escapeGuideHtml(g.title)}</h3>
            ${g.subtitle ? `<p style="margin:0; font-size:0.88rem; font-weight:600; color:var(--color-primary);">${escapeGuideHtml(g.subtitle)}</p>` : ''}
            <p style="margin:0; font-size:0.88rem; color:#475569; line-height:1.55;">${escapeGuideHtml(g.standfirst)}</p>
            <div style="display:flex; flex-wrap:wrap; gap:10px; margin-top:4px;">
                <a href="${escapeGuideHtml(readerUrl)}" class="btn btn-primary" style="padding:9px 16px; font-size:0.85rem; text-decoration:none;">
                    <i class="fa-solid fa-book-open-reader"></i> Read Guide
                </a>
                <button type="button" class="btn btn-secondary" style="padding:9px 16px; font-size:0.85rem;" onclick="downloadGuidePdf('${escapeGuideHtml(g.pdfFile)}${versionParam}', '${escapeGuideHtml(pdfFileName)}', this)">
                    <i class="fa-solid fa-file-arrow-down"></i> Download PDF
                </button>
            </div>
        </div>
    </article>`;
}

async function loadFamilyGuidesDirectory() {
    const container = document.getElementById('guides-directory-list');
    const searchInput = document.getElementById('guides-search-input');
    const paginationWrap = document.getElementById('guides-pagination-wrap');
    const viewMoreBtn = document.getElementById('guides-view-more-btn');
    const moreCounter = document.getElementById('guides-more-counter');
    const endMsg = document.getElementById('guides-end-msg');
    if (!container) return;

    const PAGE_SIZE = 3;
    let visibleCount = PAGE_SIZE;

    try {
        const res = await fetch('data/guides.json');
        if (!res.ok) throw new Error('Could not load data/guides.json');
        const allGuides = await res.json();

        loadedGuidesCatalog = allGuides
            .filter(g => g.status !== 'draft')
            .sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999));

        if (loadedGuidesCatalog.length > 0) {
            activeGuideRecord = loadedGuidesCatalog[0];
            injectDynamicGuidesSchema(loadedGuidesCatalog);
        }

        const initialQuery = getUrlFilterParam('q') || '';
        const autoOpenGuideId = getUrlFilterParam('guide') || getUrlFilterParam('open');

        if (initialQuery && searchInput) {
            searchInput.value = initialQuery;
        }

        const render = () => {
            const q = searchInput ? searchInput.value.toLowerCase().trim() : '';

            const filtered = loadedGuidesCatalog.filter(g => {
                if (!q) return true;
                const highlightsStr = Array.isArray(g.highlights) ? g.highlights.join(' ') : '';
                const linksStr = Array.isArray(g.extractedLinks) ? g.extractedLinks.map(l => `${l.label} ${l.url}`).join(' ') : '';
                const haystack = `${g.title || ''} ${g.subtitle || ''} ${g.season || ''} ${g.region || ''} ${g.standfirst || ''} ${highlightsStr} ${g.extractedText || ''} ${linksStr}`.toLowerCase();
                const words = q.split(/\s+/).filter(Boolean);
                return haystack.includes(q) || words.every(w => haystack.includes(w));
            });

            const totalMatching = filtered.length;
            const toShow = filtered.slice(0, visibleCount);

            if (totalMatching === 0) {
                container.innerHTML = `
                <div style="text-align: center; padding: 48px 20px; background: #fff; border-radius: 14px; border: 1.5px dashed var(--color-border); margin: 20px 0;">
                    <i class="fa-solid fa-book-open" style="font-size: 2.3rem; color: var(--color-primary); margin-bottom: 12px; display: inline-block;"></i>
                    <h3 style="font-size: 1.25rem; margin-bottom: 8px; font-family: var(--font-heading);">No family guides matched "${escapeGuideHtml(q)}"</h3>
                    <p style="color: var(--color-text-light); max-width: 460px; margin: 0 auto 18px auto; font-size: 0.92rem;">Try clearing your search to view all seasonal West Midlands family guides, theatre shows, and days out.</p>
                    <button type="button" class="btn btn-secondary" id="guides-reset-search-btn" style="padding: 9px 22px;">Show All Guides</button>
                </div>`;
                const resetBtn = document.getElementById('guides-reset-search-btn');
                if (resetBtn) {
                    resetBtn.addEventListener('click', () => {
                        if (searchInput) searchInput.value = '';
                        visibleCount = PAGE_SIZE;
                        render();
                    });
                }
                if (paginationWrap) paginationWrap.style.display = 'none';
                return;
            }

            const featuredGuide = toShow[0];
            const archiveGuides = toShow.slice(1);

            let html = buildFeaturedGuideSpotlightHTML(featuredGuide);
            if (archiveGuides.length > 0) {
                html += `
                <div style="margin-top: 40px;">
                    <h2 style="font-size: 1.5rem; font-family: var(--font-heading); color: var(--color-text); margin-bottom: 16px; border-bottom: 2px solid #e2e8f0; padding-bottom: 8px;">
                        More Midlands Family Guides &amp; Seasonal Editions
                    </h2>
                    <div class="guides-archive-grid">
                        ${archiveGuides.map(g => buildArchiveGuideCardHTML(g)).join('')}
                    </div>
                </div>`;
            }

            container.innerHTML = html;

            const remaining = totalMatching - toShow.length;
            if (paginationWrap) {
                paginationWrap.style.display = (totalMatching > PAGE_SIZE || remaining > 0) ? 'block' : 'none';
            }
            if (viewMoreBtn) {
                if (remaining > 0) {
                    viewMoreBtn.style.display = 'inline-flex';
                    if (moreCounter) {
                        moreCounter.textContent = `+${Math.min(remaining, PAGE_SIZE)}`;
                    }
                } else {
                    viewMoreBtn.style.display = 'none';
                }
            }
            if (endMsg) {
                endMsg.style.display = (totalMatching > PAGE_SIZE && remaining === 0) ? 'block' : 'none';
            }
        };

        render();

        if (viewMoreBtn) {
            viewMoreBtn.addEventListener('click', () => {
                visibleCount += PAGE_SIZE;
                render();
            });
        }

        if (searchInput) {
            searchInput.addEventListener('input', () => {
                visibleCount = PAGE_SIZE;
                render();
            });
        }

        window.addEventListener('hashchange', () => {
            const updatedQ = getUrlFilterParam('q');
            if (updatedQ !== null && searchInput) {
                searchInput.value = updatedQ;
                visibleCount = PAGE_SIZE;
                render();
            }
        });

        if (autoOpenGuideId) {
            const target = loadedGuidesCatalog.find(g => g.id === autoOpenGuideId);
            if (target) {
                openInteractiveGuideReader(target.id);
            }
        }
    } catch (err) {
        console.warn('Guides directory fallback:', err);
    }
}

async function initOnPageGuideReader() {
    const scrollContainer = document.getElementById('pdf-pages-scroll-container');
    if (!scrollContainer) return;

    const urlParams = new URLSearchParams(window.location.search);
    const guideId = urlParams.get('guide') || 'guide_midlands_festive_2026';
    const directPdf = urlParams.get('pdf');
    const directTitle = urlParams.get('title');

    let guide = null;
    try {
        const res = await fetch('data/guides.json');
        if (res.ok) {
            const allGuides = await res.json();
            loadedGuidesCatalog = allGuides;
            guide = allGuides.find(g => g.id === guideId) || allGuides[0];
        }
    } catch (e) {
        console.warn('Could not load guides catalog on reader page:', e);
    }

    // If this is a catalog Family Guide with a pre-built static HTML page, redirect to it for instant loading
    if (!directPdf && guide && guide.slug) {
        window.location.replace(guide.slug);
        return;
    }

    if (directPdf) {
        guide = {
            id: guideId,
            title: directTitle || 'Behind the Magic Curtain Family Guide',
            pdfFile: directPdf,
            pageCount: 1
        };
    } else if (!guide) {
        window.location.replace('the-ultimate-midlands-festive-guide-2026.html');
        return;
    }

    activeGuideRecord = guide;
    document.title = `${guide.title} | Interactive Reader | Behind the Magic Curtain`;

    const titleEl = document.getElementById('pdf-reader-doc-title');
    const pageCountEl = document.getElementById('pdf-page-count-label');
    if (titleEl) titleEl.textContent = guide.title;
    if (pageCountEl) pageCountEl.textContent = 'Loading Guide...';

    currentPdfZoom = 1.0;

    if (!window.pdfjsLib) {
        downloadActiveGuidePdf();
        return;
    }

    try {
        const loadingTask = window.pdfjsLib.getDocument(guide.pdfFile);
        pdfDocInstance = await loadingTask.promise;
        totalPdfPages = pdfDocInstance.numPages;
        if (pageCountEl) pageCountEl.textContent = `${totalPdfPages} Pages`;
        await renderAllGuidePdfPages();
    } catch (err) {
        console.error('Error loading interactive PDF on page:', err);
        scrollContainer.innerHTML = `
            <div style="background:#1e293b; color:#fff; padding:32px; border-radius:12px; text-align:center; max-width:520px; margin:40px auto;">
                <h2 style="margin-top:0; color:#ffd700;">Ready to Download</h2>
                <p style="color:#cbd5e1; margin-bottom:20px;">Click below to download the full PDF guide directly to your device.</p>
                <button type="button" class="btn btn-primary" onclick="downloadActiveGuidePdf(this)">
                    <i class="fa-solid fa-file-arrow-down"></i> Download Free PDF
                </button>
            </div>`;
    }
}
window.initOnPageGuideReader = initOnPageGuideReader;

function openInteractiveGuideReader(guideId) {
    const targetId = guideId || 'guide_midlands_festive_2026';
    const matched = Array.isArray(loadedGuidesCatalog) ? loadedGuidesCatalog.find(g => g.id === targetId) : null;
    const url = matched ? getGuideReaderUrl(matched) : 'the-ultimate-midlands-festive-guide-2026.html';
    window.location.href = url;
}
window.openInteractiveGuideReader = openInteractiveGuideReader;

async function renderAllGuidePdfPages() {
    if (!pdfDocInstance) return;
    const scrollContainer = document.getElementById('pdf-pages-scroll-container');
    const viewportContainer = document.getElementById('pdf-reader-viewport');
    if (!scrollContainer) return;

    const myGeneration = ++pdfRenderGeneration;
    scrollContainer.innerHTML = '';

    const availableWidth = Math.min((viewportContainer ? viewportContainer.clientWidth : window.innerWidth) - 20, 860);
    const outputScale = Math.min(window.devicePixelRatio || 1, 2.0);

    // Create all page stage placeholders first so vertical scroll layout is immediate
    const pageStages = [];
    for (let pageNum = 1; pageNum <= totalPdfPages; pageNum++) {
        const stage = document.createElement('div');
        stage.className = 'pdf-page-stage';
        stage.dataset.pageNumber = String(pageNum);

        const canvas = document.createElement('canvas');
        const annotLayer = document.createElement('div');
        annotLayer.className = 'pdf-annotation-layer';

        const pill = document.createElement('span');
        pill.className = 'pdf-page-number-pill';
        pill.textContent = `Page ${pageNum} / ${totalPdfPages}`;

        stage.appendChild(canvas);
        stage.appendChild(annotLayer);
        stage.appendChild(pill);
        scrollContainer.appendChild(stage);
        pageStages.push({ pageNum, stage, canvas, annotLayer });
    }

    // Sequentially render each page into its stacked stage with clickable UTM link overlays
    for (const item of pageStages) {
        if (myGeneration !== pdfRenderGeneration || !pdfDocInstance) return;
        try {
            const page = await pdfDocInstance.getPage(item.pageNum);
            if (myGeneration !== pdfRenderGeneration) return;

            const unscaledViewport = page.getViewport({ scale: 1 });
            const baseScale = Math.max(0.4, availableWidth / unscaledViewport.width);
            const cssScale = baseScale * currentPdfZoom;

            const cssViewport = page.getViewport({ scale: cssScale });
            const renderViewport = page.getViewport({ scale: cssScale * outputScale });

            item.canvas.width = Math.floor(renderViewport.width);
            item.canvas.height = Math.floor(renderViewport.height);
            item.canvas.style.width = `${Math.floor(cssViewport.width)}px`;
            item.canvas.style.height = 'auto';

            item.annotLayer.style.width = '100%';
            item.annotLayer.style.height = '100%';
            item.annotLayer.innerHTML = '';

            const ctx = item.canvas.getContext('2d');
            await page.render({
                canvasContext: ctx,
                viewport: renderViewport
            }).promise;

            const annotations = await page.getAnnotations();
            const vpW = cssViewport.width || 1;
            const vpH = cssViewport.height || 1;

            annotations.forEach(annot => {
                const targetUrl = annot.url || annot.unsafeUrl;
                if (annot.subtype === 'Link' && targetUrl && annot.rect) {
                    const rect = cssViewport.convertToViewportRectangle(annot.rect);
                    const x1 = Math.min(rect[0], rect[2]);
                    const y1 = Math.min(rect[1], rect[3]);
                    const width = Math.abs(rect[2] - rect[0]);
                    const height = Math.abs(rect[3] - rect[1]);

                    const leftPct = (x1 / vpW) * 100;
                    const topPct = (y1 / vpH) * 100;
                    const widthPct = (width / vpW) * 100;
                    const heightPct = (height / vpH) * 100;

                    const linkEl = document.createElement('a');
                    linkEl.href = targetUrl;
                    linkEl.target = '_blank';
                    linkEl.rel = 'noopener noreferrer';
                    linkEl.className = 'pdf-annotation-link';
                    linkEl.setAttribute('aria-label', `Open link: ${targetUrl}`);
                    linkEl.style.left = `${leftPct.toFixed(4)}%`;
                    linkEl.style.top = `${topPct.toFixed(4)}%`;
                    linkEl.style.width = `${widthPct.toFixed(4)}%`;
                    linkEl.style.height = `${heightPct.toFixed(4)}%`;

                    item.annotLayer.appendChild(linkEl);
                }
            });
        } catch (e) {
            console.warn(`PDF page ${item.pageNum} render warning:`, e);
        }
    }
}

function adjustGuideZoom(delta) {
    if (!pdfDocInstance) return;
    const nextZoom = Math.min(2.2, Math.max(0.6, +(currentPdfZoom + delta).toFixed(2)));
    if (nextZoom === currentPdfZoom) return;
    const docEl = document.documentElement;
    const currentScrollY = window.pageYOffset || docEl.scrollTop || 0;
    const scrollRatio = docEl.scrollHeight > 0 ? currentScrollY / docEl.scrollHeight : 0;
    currentPdfZoom = nextZoom;
    renderAllGuidePdfPages().then(() => {
        if (scrollRatio > 0) {
            window.scrollTo({
                top: document.documentElement.scrollHeight * scrollRatio,
                behavior: 'auto'
            });
        }
    });
}
window.adjustGuideZoom = adjustGuideZoom;

function closeInteractiveGuideReader() {
    const modal = document.getElementById('interactive-pdf-reader-modal');
    if (modal) modal.classList.remove('pdf-reader-Modal-open');
    pdfRenderGeneration++;
    document.body.style.overflow = '';
}
window.closeInteractiveGuideReader = closeInteractiveGuideReader;

// Escape key closes Interactive PDF Reader
document.addEventListener('keydown', (e) => {
    const modal = document.getElementById('interactive-pdf-reader-modal');
    if (!modal || !modal.classList.contains('pdf-reader-Modal-open')) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;

    if (e.key === 'Escape') {
        e.preventDefault();
        closeInteractiveGuideReader();
    }
});

function handleGuidesSubscription(sourceContext = 'page') {
    const isReader = sourceContext === 'reader';
    const nameInput = document.getElementById(isReader ? 'reader-sub-name' : 'guides-sub-name');
    const emailInput = document.getElementById(isReader ? 'reader-sub-email' : 'guides-sub-email');
    if (!nameInput || !emailInput) return;

    const name = nameInput.value.trim();
    const email = emailInput.value.trim().toLowerCase();
    if (!name || !email || !email.includes('@')) return;

    const currentGuideTitle = activeGuideRecord && activeGuideRecord.title
        ? activeGuideRecord.title
        : (loadedGuidesCatalog[0]?.title || 'The Ultimate Midlands Festive Guide 2026');

    const optinEl = document.getElementById('guides_gform_optin');
    const contactEl = document.getElementById('guides_gform_contact');
    const diaryEl = document.getElementById('guides_gform_diary');
    const nativeForm = document.getElementById('native_guides_form');

    if (optinEl && contactEl && diaryEl && nativeForm) {
        optinEl.value = "Opted In - Family Guides & BTMC Club";
        contactEl.value = `${name} (${email})`;
        diaryEl.value = `[SOURCE: FAMILY_GUIDES] Subscribed for future Midlands Family Guides while viewing: ${currentGuideTitle} (${isReader ? 'Interactive Reader Footer' : 'Family Guides Hub Banner'})`;
        nativeForm.submit();
    }

    nameInput.value = '';
    emailInput.value = '';

    if (isReader) {
        const subBar = document.getElementById('pdf-reader-sub-bar');
        if (subBar) subBar.style.display = 'none';
    }

    showBtmcToast(`Thank you ${name}! You're on the list to receive our next Midlands Family Guide as soon as it drops.`);
}
window.handleGuidesSubscription = handleGuidesSubscription;

/* --- 13. Swiper Carousel Auto-Initializer --- */
function initSwiperGalleries() {
    if (typeof Swiper !== 'undefined') {
        if (document.querySelector('.btmc-swiper')) {
            new Swiper('.btmc-swiper', {
                loop: true,
                slidesPerView: 1,
                spaceBetween: 20,
                navigation: {
                    nextEl: '.swiper-button-next',
                    prevEl: '.swiper-button-prev',
                },
                pagination: {
                    el: '.swiper-pagination',
                    clickable: true,
                },
            });
        }
        if (document.querySelector('.review-swiper')) {
            new Swiper('.review-swiper', {
                loop: true,
                slidesPerView: 1,
                spaceBetween: 20,
                navigation: {
                    nextEl: '.swiper-button-next',
                    prevEl: '.swiper-button-prev',
                },
                pagination: {
                    el: '.swiper-pagination',
                    clickable: true,
                },
            });
        }
    }
}

/* --- 14. Disneyland Paris Toolkit & Community Modal Handlers (Ungated) --- */
let pendingTargetResource = null;

function requestToolkitAccess(resourceType) {
    pendingTargetResource = resourceType;
    openToolkitResource(resourceType);
}

function closeUnlockModal() {
    const modal = document.getElementById('download-unlock-modal');
    if (modal) modal.style.display = 'none';
}

function processUnlockSubmission() {
    const nameInput = document.getElementById('unlock-name');
    const emailInput = document.getElementById('unlock-email');
    
    if (!nameInput || !emailInput) return;

    const name = nameInput.value.trim();
    const email = emailInput.value.trim().toLowerCase();

    if (!name || !email) return;

    const contactString = `${name} (${email})`;
    const optInStatus = "Opted In - DLP Toolkits & Newsletter";
    const payloadBody = `[SOURCE: DLP_TOOLKIT] Toolkit Unlock Signup from Disneyland Paris page. Target: ${pendingTargetResource || 'General DLP Toolkit'}`;

    const optinEl = document.getElementById('dlp_gform_optin');
    const contactEl = document.getElementById('dlp_gform_contact');
    const diaryEl = document.getElementById('dlp_gform_diary');
    const nativeForm = document.getElementById('native_dlp_form');

    if (optinEl && contactEl && diaryEl && nativeForm) {
        optinEl.value = optInStatus;
        contactEl.value = contactString;
        diaryEl.value = payloadBody;
        nativeForm.submit();
    }

    localStorage.setItem('btmc_toolkit_unlocked', 'true');
    closeUnlockModal();
    openToolkitResource(pendingTargetResource);
}

function openToolkitResource(type) {
    if (type === 'checklist') {
        window.open('dlp-rides-checklist.html', '_blank');
    } else if (type === 'shows') {
        window.open('dlp-shows-guide.html', '_blank');
    } else {
        window.print();
    }
}

function openCommunityModal() {
    const modal = document.getElementById('community-modal');
    if (modal) modal.style.display = 'flex';
}
window.openCommunityModal = openCommunityModal;

function closeCommunityModal() {
    const modal = document.getElementById('community-modal');
    if (modal) modal.style.display = 'none';
}
window.closeCommunityModal = closeCommunityModal;

function handleCommunitySubmit() {
    const name = document.getElementById('dlp-user-name').value.trim();
    const email = document.getElementById('dlp-user-email').value.trim().toLowerCase();
    const optIn = document.getElementById('dlp-join-optin').checked;

    const contactString = `${name || 'Anonymous'} (${email || 'No email provided'})`;
    const optInStatus = optIn ? "Opted In - Community & News" : "Opted Out";
    const ratingsSummary = JSON.stringify(userCustomRatings);
    const payloadBody = `[SOURCE: DLP_COMMUNITY] Community DLP Ratings Submission. Ratings: ${ratingsSummary}`;

    document.getElementById('dlp_gform_optin').value = optInStatus;
    document.getElementById('dlp_gform_contact').value = contactString;
    document.getElementById('dlp_gform_diary').value = payloadBody;
    
    document.getElementById('native_dlp_form').submit();
    closeCommunityModal();
    showBtmcToast("Thank you! Your family sensory log has been submitted.");
}
window.handleCommunitySubmit = handleCommunitySubmit;

/* -------------------------------------------------- */
/* Floating Back to Top Button Engine                 */
/* -------------------------------------------------- */
function initBackToTopButton() {
    let btn = document.getElementById('back-to-top-btn');
    if (!btn) {
        btn = document.createElement('button');
        btn.id = 'back-to-top-btn';
        btn.type = 'button';
        btn.setAttribute('aria-label', 'Back to top');
        btn.title = 'Back to top';
        btn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="display:block;pointer-events:none;"><path d="M12 19V5M5 12l7-7 7 7"/></svg>`;
        document.body.appendChild(btn);
    }

    const getScrollY = () => {
        return window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
    };

    const updatePositionAndVisibility = () => {
        const scrollY = getScrollY();
        if (scrollY > 120) {
            btn.classList.add('visible');
        } else {
            btn.classList.remove('visible');
        }

        // Check for Disneyland Paris sticky bottom bar or On-Page Guide Reader subscribe bar
        const stickyBar = document.getElementById('sticky-rater-bar') || document.querySelector('.sticky-rater-bar');
        if (stickyBar) {
            const barHeight = stickyBar.offsetHeight || 65;
            btn.style.setProperty('bottom', `${barHeight + 18}px`, 'important');
            return;
        }

        const readerSubBar = document.getElementById('pdf-reader-sub-bar');
        if (readerSubBar && readerSubBar.style.display !== 'none' && readerSubBar.offsetHeight > 0) {
            const subBarHeight = readerSubBar.offsetHeight;
            btn.style.setProperty('bottom', `${subBarHeight + 14}px`, 'important');
            return;
        }

        // Adjust position if cookie banner is actively visible
        const cookieBanner = document.getElementById('cookie-banner') || document.getElementById('btmc-cookie-banner');
        if (cookieBanner && cookieBanner.style.display !== 'none' && cookieBanner.offsetHeight > 0) {
            const bannerHeight = cookieBanner.offsetHeight;
            btn.style.bottom = `${bannerHeight + 16}px`;
        } else {
            btn.style.removeProperty('bottom');
        }
    };

    window.addEventListener('scroll', updatePositionAndVisibility, { passive: true });
    document.addEventListener('scroll', updatePositionAndVisibility, { passive: true });
    window.addEventListener('resize', updatePositionAndVisibility, { passive: true });

    // Initial check
    updatePositionAndVisibility();

    btn.addEventListener('click', (e) => {
        e.preventDefault();
        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBackToTopButton);
} else {
    initBackToTopButton();
}
