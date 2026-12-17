/*
 * BEHIND THE MAGIC CURTAIN - ADMIN ENGINE (V3.3)
 * Master PIN: 3011 | Auto WebP Compression, Live Draggable Reordering & Full Multi-Tab CRUD
 */

const MASTER_PIN = "3011";

let reviewImages = [];
let theatreImages = [];
let whatsonImages = [];
let newsImages = [];
let guidePdfQueue = null; // { name, path, base64 }
let guideCoverQueue = null; // { name, base64, preview }
let guidePagesQueue = []; // [{ page, base64, width, height, text, links }]
let editMode = false;
let currentCache = { reviews: [], whatson: [], guides: [], theatres: [], news: [], disneyland: [], nav: [] };
window.currentCache = currentCache;
let draggedRowIndex = null;
let toastTimeout = null;

/* --- 1. PIN Security, Navigation & Mobile Drawer --- */
function unlockStudio() {
    const pin = document.getElementById('pin-input').value.trim();
    if (pin === MASTER_PIN) {
        sessionStorage.setItem('btmc_admin_auth', 'true');
        document.getElementById('pin-gate').style.display = 'none';
        document.getElementById('admin-panel').style.display = 'flex';
        loadSettings();
        loadManagementDashboard();
    } else {
        document.getElementById('pin-error').style.display = 'block';
        document.getElementById('pin-input').value = '';
    }
}

function lockStudio() {
    sessionStorage.removeItem('btmc_admin_auth');
    location.reload();
}

function toggleSidebar(open) {
    const sidebar = document.getElementById('admin-sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (open) {
        sidebar.classList.add('open');
        overlay.classList.add('active');
    } else {
        sidebar.classList.remove('open');
        overlay.classList.remove('active');
    }
}

function switchAdminTab(tabId, btn) {
    document.querySelectorAll('.tab-content').forEach(el => el.style.display = 'none');
    document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));
    document.getElementById(tabId).style.display = 'block';
    if (btn) btn.classList.add('active');
    
    toggleSidebar(false);
    const mainWrap = document.querySelector('.admin-main-wrap');
    if (mainWrap) mainWrap.scrollTop = 0;

    if (tabId === 'tab-newsletter' && window.initNewsletterTab) {
        window.initNewsletterTab();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('unlock-btn');
    if (btn) btn.addEventListener('click', unlockStudio);
    const pinInput = document.getElementById('pin-input');
    if (pinInput) pinInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') unlockStudio(); });

    if (sessionStorage.getItem('btmc_admin_auth') === 'true') {
        document.getElementById('pin-gate').style.display = 'none';
        document.getElementById('admin-panel').style.display = 'flex';
        loadSettings();
        loadManagementDashboard();
    }
    setupDropZones();
    populateConsolidatedAppsScript();

    ['rev-slug', 'news-slug'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('blur', () => {
                if (el.value.trim()) {
                    const titleId = id === 'rev-slug' ? 'rev-title' : 'news-title';
                    const fallback = document.getElementById(titleId)?.value || '';
                    el.value = normalizeHtmlSlug(el.value, fallback, id === 'rev-slug' ? 'review.html' : 'news.html');
                }
            });
        }
    });

    updateStandfirstCounter('rev-summary', 'rev-summary-counter');
    updateStandfirstCounter('news-summary', 'news-summary-counter');
});

function updateStandfirstCounter(inputId, counterId, advisedLimit = 200) {
    const inputEl = document.getElementById(inputId);
    const counterEl = document.getElementById(counterId);
    if (!inputEl || !counterEl) return;
    const len = (inputEl.value || '').length;
    const remaining = advisedLimit - len;
    if (remaining > 20) {
        counterEl.textContent = `${remaining} characters remaining (advised)`;
        counterEl.style.background = '#f0fdfa';
        counterEl.style.color = '#0f766e';
        counterEl.style.borderColor = '#99f6e4';
    } else if (remaining >= 0) {
        counterEl.textContent = `${remaining} characters remaining (advised)`;
        counterEl.style.background = '#fffbeb';
        counterEl.style.color = '#b45309';
        counterEl.style.borderColor = '#fde68a';
    } else {
        counterEl.textContent = `${remaining} characters (over 200 advised)`;
        counterEl.style.background = '#fef2f2';
        counterEl.style.color = '#b91c1c';
        counterEl.style.borderColor = '#fecaca';
    }
}
window.updateStandfirstCounter = updateStandfirstCounter;

function setupDropZones() {
    const zones = [
        { el: document.querySelector('#tab-reviews .drop-zone'), type: 'review' },
        { el: document.querySelector('#tab-theatres .drop-zone'), type: 'theatre' },
        { el: document.querySelector('#tab-whatson .drop-zone'), type: 'whatson' },
        { el: document.querySelector('#tab-news .drop-zone'), type: 'news' }
    ];

    zones.forEach(({ el, type }) => {
        if (!el) return;
        ['dragenter', 'dragover'].forEach(n => el.addEventListener(n, e => { e.preventDefault(); el.style.background = '#edf7f8'; }, false));
        ['dragleave', 'drop'].forEach(n => el.addEventListener(n, e => { e.preventDefault(); el.style.background = '#f8fafc'; }, false));
        el.addEventListener('drop', e => {
            e.preventDefault();
            handleImageSelection(e.dataTransfer.files, type);
        }, false);
    });
}

function showToast(msg, type = 'status-success') {
    const toast = document.getElementById('status-toast');
    if (!toast) return;
    if (toastTimeout) clearTimeout(toastTimeout);
    toast.className = type;
    toast.innerHTML = msg;
    if (type !== 'status-loading') {
        toastTimeout = setTimeout(() => { toast.className = ''; toast.style.display = 'none'; }, 3500);
    }
}

/* --- 2. Inline WYSIWYG Ribbon --- */
// Track selection and focused editor container so ribbon controls and dropdowns insert accurately
let lastActiveEditor = null;
let lastActiveRange = null;
let lastActiveSelectedText = '';
let lastSavedHighlightRange = null;
let lastSavedHighlightText = '';

function saveActiveEditorSelection() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        let container = range.commonAncestorContainer;
        if (container.nodeType === Node.TEXT_NODE) container = container.parentElement;
        const editor = container ? container.closest('.editor-content-area') : null;
        if (editor) {
            lastActiveEditor = editor;
            lastActiveRange = range.cloneRange();
            const text = sel.toString();
            if (!sel.isCollapsed && text && text.trim() !== '') {
                lastActiveSelectedText = text.trim();
                lastSavedHighlightText = text.trim();
                lastSavedHighlightRange = range.cloneRange();
            } else {
                // User has cursor placed at a specific point without highlighting text
                lastActiveSelectedText = '';
                lastSavedHighlightText = '';
                lastSavedHighlightRange = null;
            }
        }
    }
}
window.saveActiveEditorSelection = saveActiveEditorSelection;

document.addEventListener('selectionchange', saveActiveEditorSelection);
document.addEventListener('mouseup', saveActiveEditorSelection);
document.addEventListener('keyup', saveActiveEditorSelection);
document.addEventListener('cut', () => {
    // When text is cut, clear any saved highlight text immediately so it never bleeds into new button/badge insertions
    setTimeout(() => {
        lastActiveSelectedText = '';
        lastSavedHighlightText = '';
        lastSavedHighlightRange = null;
        saveActiveEditorSelection();
    }, 10);
});
document.addEventListener('focusin', (e) => {
    if (e.target && e.target.classList && e.target.classList.contains('editor-content-area')) {
        lastActiveEditor = e.target;
        saveActiveEditorSelection();
    }
});
// Save selection on mousedown & pointerdown before ribbon controls (buttons or selects) take focus
document.addEventListener('mousedown', (e) => {
    if (e.target && e.target.closest && e.target.closest('.editor-ribbon')) {
        saveActiveEditorSelection();
    }
}, true);
document.addEventListener('pointerdown', (e) => {
    if (e.target && e.target.closest && e.target.closest('.editor-ribbon')) {
        saveActiveEditorSelection();
    }
}, true);

function cleanEditorBlockElement(blockEl) {
    if (!blockEl) return;
    // Strip inline font-family, font-size, and color overrides so class styles apply uniformly
    blockEl.style.removeProperty('font-family');
    blockEl.style.removeProperty('font-size');
    blockEl.style.removeProperty('color');
    blockEl.style.removeProperty('line-height');
    blockEl.style.removeProperty('margin-top');
    blockEl.style.removeProperty('margin-bottom');
    if (blockEl.getAttribute('style') === '') blockEl.removeAttribute('style');

    // Remove any leading or trailing <br> elements or empty text nodes inside the heading
    while (blockEl.firstChild && (blockEl.firstChild.nodeName === 'BR' || (blockEl.firstChild.nodeType === 3 && !blockEl.firstChild.textContent.trim()))) {
        blockEl.removeChild(blockEl.firstChild);
    }
    while (blockEl.lastChild && (blockEl.lastChild.nodeName === 'BR' || (blockEl.lastChild.nodeType === 3 && !blockEl.lastChild.textContent.trim()))) {
        blockEl.removeChild(blockEl.lastChild);
    }

    // Clean child nodes inside the heading
    const children = Array.from(blockEl.querySelectorAll('*'));
    children.forEach(el => {
        el.style.removeProperty('font-family');
        el.style.removeProperty('font-size');
        el.style.removeProperty('color');
        el.style.removeProperty('line-height');
        el.style.removeProperty('background-color');
        if (el.getAttribute('style') === '') el.removeAttribute('style');

        // If span or font has no attributes, unwrap it
        if ((el.tagName === 'SPAN' || el.tagName === 'FONT') && el.attributes.length === 0) {
            const parent = el.parentNode;
            if (parent) {
                while (el.firstChild) parent.insertBefore(el.firstChild, el);
                parent.removeChild(el);
            }
        }
    });

    // If the entire heading is wrapped in a single <b> or <strong>, unwrap it since <h3> is already bold
    if (blockEl.tagName === 'H3' || blockEl.tagName === 'H2') {
        if (blockEl.childNodes.length === 1 && (blockEl.firstChild.nodeName === 'B' || blockEl.firstChild.nodeName === 'STRONG')) {
            const inner = blockEl.firstChild;
            while (inner.firstChild) blockEl.insertBefore(inner.firstChild, inner);
            blockEl.removeChild(inner);
        }
    }
}

function slugifyForUtm(str, fallback = 'btmc-feature') {
    const clean = String(str || '')
        .toLowerCase()
        .replace(/\.html?$/i, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '');
    return clean || fallback;
}

function normalizeHtmlSlug(rawSlug, titleFallback = '', defaultSlug = 'article.html') {
    let candidate = String(rawSlug || '').trim().replace(/^\/+/, '');
    if (!candidate && titleFallback) {
        candidate = String(titleFallback).trim();
    }
    if (!candidate) return defaultSlug;
    const withoutExt = candidate.replace(/\.html?$/i, '');
    const slugBody = withoutExt
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '');
    if (!slugBody) return defaultSlug;
    return `${slugBody}.html`;
}
window.normalizeHtmlSlug = normalizeHtmlSlug;

function inferUtmContextFromForm(editorEl = null) {
    const editorId = editorEl?.id || lastActiveEditor?.id || '';
    if (editorId.startsWith('news-')) {
        const rawSlug = document.getElementById('news-slug')?.value || '';
        const rawTitle = document.getElementById('news-title')?.value || '';
        return {
            medium: 'editorial',
            campaign: slugifyForUtm(rawSlug || rawTitle, 'midlands-theatre-news'),
            content: editorId === 'news-details-wysiwyg' ? 'need-to-know' : 'news-story'
        };
    }
    if (editorId === 'wysiwyg-content' || editorId === 'rev-tips-wysiwyg') {
        const rawSlug = document.getElementById('rev-slug')?.value || '';
        const rawTitle = document.getElementById('rev-title')?.value || '';
        return {
            medium: 'editorial',
            campaign: slugifyForUtm(rawSlug || rawTitle, 'show-review'),
            content: editorId === 'rev-tips-wysiwyg' ? 'sensory-tips' : 'show-review'
        };
    }
    if (editorId === 'wo-desc-wysiwyg') {
        const rawTitle = document.getElementById('wo-title')?.value || '';
        return {
            medium: 'referral',
            campaign: slugifyForUtm(rawTitle, 'whats-on'),
            content: 'show-listing'
        };
    }
    if (editorId === 'th-access-wysiwyg' || editorId === 'th-relaxed-wysiwyg') {
        const rawName = document.getElementById('th-name')?.value || '';
        return {
            medium: 'referral',
            campaign: slugifyForUtm(rawName, 'theatre-guide'),
            content: 'theatre-directory'
        };
    }
    // Fallback based on visible tab
    const activeTab = Array.from(document.querySelectorAll('.tab-content')).find(t => t.style.display !== 'none');
    const tabId = activeTab?.id || '';
    if (tabId === 'tab-news') {
        const rawSlug = document.getElementById('news-slug')?.value || document.getElementById('news-title')?.value || '';
        return { medium: 'editorial', campaign: slugifyForUtm(rawSlug, 'midlands-theatre-news'), content: 'news-story' };
    }
    if (tabId === 'tab-whatson') {
        const rawTitle = document.getElementById('wo-title')?.value || '';
        return { medium: 'referral', campaign: slugifyForUtm(rawTitle, 'whats-on'), content: 'show-listing' };
    }
    if (tabId === 'tab-theatres') {
        const rawName = document.getElementById('th-name')?.value || '';
        return { medium: 'referral', campaign: slugifyForUtm(rawName, 'theatre-guide'), content: 'theatre-directory' };
    }
    const rawRev = document.getElementById('rev-slug')?.value || document.getElementById('rev-title')?.value || '';
    return { medium: 'editorial', campaign: slugifyForUtm(rawRev, 'show-review'), content: 'show-review' };
}

function unwrapGoogleRedirectUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
    const trimmed = rawUrl.trim();
    try {
        const parsed = new URL(trimmed, 'https://behindthemagiccurtain.co.uk');
        if ((parsed.hostname === 'www.google.com' || parsed.hostname === 'google.com') && parsed.pathname === '/url') {
            const targetQ = parsed.searchParams.get('q') || parsed.searchParams.get('url');
            if (targetQ) return targetQ;
        }
        if ((parsed.hostname === 'www.google.com' || parsed.hostname === 'google.com') && parsed.pathname === '/search') {
            const qVal = parsed.searchParams.get('q') || '';
            if (/^https?:\/\//i.test(qVal)) return qVal;
        }
    } catch (e) {}
    return trimmed;
}

function appendAutoUtmToUrl(rawUrl, context = {}) {
    if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
    const unwrapped = unwrapGoogleRedirectUrl(rawUrl);
    if (!/^https?:\/\//i.test(unwrapped)) return unwrapped;

    try {
        const u = new URL(unwrapped);
        const host = u.hostname.toLowerCase();
        // Do not add outbound UTM tracking to internal behindthemagiccurtain.co.uk links
        if (host === 'behindthemagiccurtain.co.uk' || host === 'www.behindthemagiccurtain.co.uk') {
            return u.toString();
        }

        const existingSource = (u.searchParams.get('utm_source') || '').toLowerCase();
        const isGenericSource = !existingSource || ['gemini', 'chatgpt', 'google', 'gmail', 'clipboard'].includes(existingSource);

        if (isGenericSource) {
            u.searchParams.set('utm_source', 'behindthemagiccurtain.co.uk');
        }
        if (!u.searchParams.get('utm_medium') || isGenericSource) {
            u.searchParams.set('utm_medium', context.medium || 'editorial');
        }
        if (!u.searchParams.get('utm_campaign') || isGenericSource) {
            u.searchParams.set('utm_campaign', slugifyForUtm(context.campaign, 'btmc-editorial'));
        }
        if (!u.searchParams.get('utm_content')) {
            u.searchParams.set('utm_content', slugifyForUtm(context.content, 'article-link'));
        }
        return u.toString();
    } catch (err) {
        return unwrapped;
    }
}
window.appendAutoUtmToUrl = appendAutoUtmToUrl;

function sanitizeEditorHtml(html, utmContext = null) {
    if (!html || typeof html !== 'string') return '';

    const activeUtmContext = utmContext || inferUtmContextFromForm();

    // 0. Strip MS Word XML/conditional comments, StartFragment/EndFragment comments, and <o:p> tags
    let cleaned = html
        .replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, '')
        .replace(/<!--StartFragment-->/gi, '')
        .replace(/<!--EndFragment-->/gi, '')
        .replace(/<!---->/g, '')
        .replace(/<\/?o:p[^>]*>/gi, '')
        .replace(/<\/?w:[^>]*>/gi, '')
        .replace(/<\/?m:[^>]*>/gi, '')
        .replace(/<\/?v:[^>]*>/gi, '');

    const div = document.createElement('div');
    div.innerHTML = cleaned.trim();

    // 1. Remove scraping/framework junk elements
    const junkSelectors = [
        'sources-carousel-inline',
        'source-inline-chip',
        'source-footnote',
        'sup.superscript',
        'xml',
        'style'
    ];
    junkSelectors.forEach(sel => {
        div.querySelectorAll(sel).forEach(el => el.remove());
    });

    // 1b. Unwrap <response-element> and <link-block> tags while keeping their child links
    div.querySelectorAll('response-element, link-block').forEach(wrapper => {
        const parent = wrapper.parentNode;
        if (parent) {
            while (wrapper.firstChild) parent.insertBefore(wrapper.firstChild, wrapper);
            wrapper.remove();
        }
    });

    // 1c. Remove empty <a> tags that contain no text and no media children
    div.querySelectorAll('a').forEach(a => {
        if (!a.textContent.trim() && a.querySelectorAll('img, i, svg').length === 0) {
            a.remove();
        }
    });

    // 2. Remove Google/Angular/Word attributes and junk styles
    const allElements = div.querySelectorAll('*');
    allElements.forEach(el => {
        const attrsToRemove = [];
        for (let i = 0; i < el.attributes.length; i++) {
            const attrName = el.attributes[i].name;
            if (
                attrName.startsWith('data-path-to-node') ||
                attrName.startsWith('data-index-in-node') ||
                attrName.startsWith('ng-') ||
                attrName.startsWith('_ng') ||
                attrName === 'ng-version' ||
                attrName === 'jslog' ||
                attrName === 'externallink' ||
                attrName === 'decode-data-ved' ||
                attrName === 'data-ved' ||
                attrName === 'data-hveid' ||
                attrName === 'dir' ||
                (attrName === 'id' && el.id.startsWith('p-rc_'))
            ) {
                attrsToRemove.push(attrName);
            }
        }
        attrsToRemove.forEach(a => el.removeAttribute(a));

        if (el.hasAttribute('class')) {
            const cleanClasses = Array.from(el.classList).filter(cls =>
                cls !== 'MsoNormal' &&
                cls !== 'ng-star-inserted' &&
                cls !== 'no-md' &&
                !cls.startsWith('Mso') &&
                !cls.startsWith('citation-') &&
                !cls.includes('apple-converted-space')
            );
            if (cleanClasses.length > 0) {
                el.className = cleanClasses.join(' ');
            } else {
                el.removeAttribute('class');
            }
        }

        // Clean font overrides from style attribute
        if (el.hasAttribute('style')) {
            el.style.removeProperty('font-family');
            el.style.removeProperty('font-size');
            el.style.removeProperty('line-height');
            el.style.removeProperty('direction');
            if (el.tagName === 'H2' || el.tagName === 'H3' || el.tagName === 'H4' || el.tagName === 'P' || el.tagName === 'LI' || el.tagName === 'DIV' || el.tagName === 'SPAN') {
                ['color', 'background', 'background-color', 'font-size', 'font-family', 'line-height', 'margin', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right', 'padding', 'padding-top', 'padding-bottom'].forEach(prop => {
                    el.style.removeProperty(prop);
                });
                const rawStyle = el.getAttribute('style') || '';
                if (/\bmso-/i.test(rawStyle)) {
                    const cleanedStyle = rawStyle.split(';').map(s => s.trim()).filter(s => s && !/^mso-/i.test(s)).join('; ');
                    if (cleanedStyle) el.setAttribute('style', cleanedStyle);
                    else el.removeAttribute('style');
                }
            }
            if (!el.getAttribute('style') || el.getAttribute('style').trim() === '') {
                el.removeAttribute('style');
            }
        }

        // Unwrap deprecated <font> tags
        if (el.tagName === 'FONT') {
            const parent = el.parentNode;
            if (parent) {
                while (el.firstChild) parent.insertBefore(el.firstChild, el);
                parent.removeChild(el);
            }
            return;
        }

        // Unwrap span tags with no attributes
        if (el.tagName === 'SPAN' && el.attributes.length === 0) {
            const parent = el.parentNode;
            if (parent) {
                while (el.firstChild) parent.insertBefore(el.firstChild, el);
                parent.removeChild(el);
            }
            return;
        }

        // Automatically unwrap Google redirects and apply UTM tracking to external <a> links
        if (el.tagName === 'A' && el.hasAttribute('href')) {
            const rawHref = el.getAttribute('href');
            const taggedHref = appendAutoUtmToUrl(rawHref, activeUtmContext);
            el.setAttribute('href', taggedHref);
            if (/^https?:\/\//i.test(taggedHref) && !taggedHref.includes('behindthemagiccurtain.co.uk')) {
                el.setAttribute('target', '_blank');
                el.setAttribute('rel', 'noopener noreferrer');
            }
        }

        // Clean heading internal junk
        if (el.tagName === 'H2' || el.tagName === 'H3') {
            while (el.firstChild && (el.firstChild.nodeName === 'BR' || (el.firstChild.nodeType === 3 && !el.firstChild.textContent.trim()))) {
                el.removeChild(el.firstChild);
            }
            while (el.lastChild && (el.lastChild.nodeName === 'BR' || (el.lastChild.nodeType === 3 && !el.lastChild.textContent.trim()))) {
                el.removeChild(el.lastChild);
            }
            if (el.childNodes.length === 1 && (el.firstChild.nodeName === 'B' || el.firstChild.nodeName === 'STRONG')) {
                const inner = el.firstChild;
                while (inner.firstChild) el.insertBefore(inner.firstChild, inner);
                el.removeChild(inner);
            }
        }
    });

    // 3. Remove completely empty headings
    div.querySelectorAll('h1, h2, h3, h4').forEach(h => {
        if (!h.textContent.trim()) {
            h.remove();
        }
    });

    // 4. Clean up redundant empty paragraphs/spacer blocks
    div.querySelectorAll('div, p').forEach(p => {
        const plainText = (p.textContent || '').replace(/\u00a0/g, '').trim();
        if (!plainText && p.querySelectorAll('img, iframe, video, a, button').length === 0) {
            p.remove();
        }
    });

    // 5. Clean up any editor-only classes and attributes on buttons
    div.querySelectorAll('.btn').forEach(btn => {
        btn.classList.remove('btn-selected-in-editor', 'btn-being-dragged');
        btn.removeAttribute('draggable');
    });

    return div.innerHTML.trim();
}

// Global paste listener for editor content areas to sanitize external clipboard markup
document.addEventListener('paste', (e) => {
    const editor = e.target && e.target.closest ? e.target.closest('.editor-content-area') : null;
    if (!editor) return;

    const htmlData = e.clipboardData ? e.clipboardData.getData('text/html') : '';
    if (htmlData) {
        e.preventDefault();
        const clean = sanitizeEditorHtml(htmlData, inferUtmContextFromForm(editor));
        document.execCommand('insertHTML', false, clean);
    }
});

function applyInlineFormat(command, value = null) {
    if (command === 'formatBlock') {
        const selection = window.getSelection();
        if (selection.rangeCount > 0) {
            document.execCommand('formatBlock', false, `<${value}>`);
            try {
                const range = selection.getRangeAt(0);
                let node = range.commonAncestorContainer;
                if (node && node.nodeType === 3) node = node.parentElement;
                const blockEl = node && node.closest ? node.closest(value) : null;
                if (blockEl) {
                    cleanEditorBlockElement(blockEl);
                }
            } catch (err) {
                console.warn('Formatting cleanup notice:', err);
            }
        }
    } else {
        document.execCommand(command, false, value);
    }
}

// State for Link insertion / editing
let linkTargetEditor = null;
let linkTargetRange = null;
let linkExistingAnchor = null;

function insertInlineLink(triggerElement = null) {
    saveActiveEditorSelection();

    // 1. Resolve target editor
    let targetEditor = null;
    if (triggerElement && triggerElement.closest) {
        const parentContainer = triggerElement.closest('.editor-container');
        if (parentContainer) targetEditor = parentContainer.querySelector('.editor-content-area');
    }
    if (!targetEditor && lastActiveEditor && document.body.contains(lastActiveEditor)) {
        targetEditor = lastActiveEditor;
    }
    if (!targetEditor) {
        const activeTab = Array.from(document.querySelectorAll('.tab-content')).find(t => t.style.display !== 'none');
        if (activeTab) targetEditor = activeTab.querySelector('.editor-content-area');
    }
    if (!targetEditor) targetEditor = document.getElementById('wysiwyg-content') || document.querySelector('.editor-content-area');
    if (!targetEditor) return;

    linkTargetEditor = targetEditor;

    // 2. Resolve range and selected text or existing anchor
    let targetRange = null;
    let selectedText = '';
    let existingHref = 'https://';
    let existingAnchor = null;

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
        const testRange = sel.getRangeAt(0);
        let cont = testRange.commonAncestorContainer;
        if (cont.nodeType === Node.TEXT_NODE) cont = cont.parentElement;
        if (cont && cont.closest && cont.closest('.editor-content-area') === targetEditor) {
            targetRange = testRange.cloneRange();
            if (!sel.isCollapsed) {
                selectedText = sel.toString().trim();
            }
            existingAnchor = cont.closest('a');
        }
    }

    if (!targetRange && lastActiveRange) {
        try {
            if (targetEditor.contains(lastActiveRange.commonAncestorContainer)) {
                targetRange = lastActiveRange.cloneRange();
                let cont = targetRange.commonAncestorContainer;
                if (cont.nodeType === Node.TEXT_NODE) cont = cont.parentElement;
                existingAnchor = cont ? cont.closest('a') : null;
            }
        } catch (e) {}
    }

    if (!selectedText && lastActiveSelectedText) {
        selectedText = lastActiveSelectedText;
    }

    if (existingAnchor) {
        selectedText = existingAnchor.textContent.trim();
        existingHref = existingAnchor.getAttribute('href') || 'https://';
    }

    if (!targetRange) {
        targetRange = document.createRange();
        targetRange.selectNodeContents(targetEditor);
        targetRange.collapse(false);
    }

    linkTargetRange = targetRange;
    linkExistingAnchor = existingAnchor;

    const textInput = document.getElementById('link-modal-text');
    const urlInput = document.getElementById('link-modal-url');
    const newTabCheck = document.getElementById('link-modal-newtab');

    if (textInput) textInput.value = selectedText;
    if (urlInput) urlInput.value = existingHref;
    if (newTabCheck) {
        newTabCheck.checked = existingAnchor ? (existingAnchor.getAttribute('target') === '_blank') : true;
    }

    const overlay = document.getElementById('link-modal-overlay');
    if (overlay) overlay.style.display = 'flex';

    setTimeout(() => {
        if (!selectedText && textInput) {
            textInput.focus();
        } else if (urlInput) {
            urlInput.focus();
            if (urlInput.value === 'https://') {
                urlInput.setSelectionRange(8, 8);
            }
        }
    }, 50);
}

function closeLinkModal() {
    const overlay = document.getElementById('link-modal-overlay');
    if (overlay) overlay.style.display = 'none';
    linkExistingAnchor = null;
    if (linkTargetEditor) linkTargetEditor.focus();
}

function commitLinkFromModal() {
    const textInput = document.getElementById('link-modal-text');
    const urlInput = document.getElementById('link-modal-url');
    const newTabCheck = document.getElementById('link-modal-newtab');

    let text = (textInput && textInput.value.trim()) ? textInput.value.trim() : '';
    let url = (urlInput && urlInput.value.trim()) ? urlInput.value.trim() : '#';

    if (url && !url.startsWith('http://') && !url.startsWith('https://') && !url.startsWith('#') && !url.startsWith('/') && !url.startsWith('mailto:') && !url.startsWith('tel:')) {
        url = 'https://' + url;
    }
    if (!url || url === 'https://') url = '#';
    if (!text) text = url;
    url = appendAutoUtmToUrl(url, inferUtmContextFromForm(linkTargetEditor));

    const openInNewTab = newTabCheck ? newTabCheck.checked : true;

    if (linkExistingAnchor) {
        linkExistingAnchor.textContent = text;
        linkExistingAnchor.setAttribute('href', url);
        if (openInNewTab) {
            linkExistingAnchor.setAttribute('target', '_blank');
            linkExistingAnchor.setAttribute('rel', 'noopener noreferrer');
        } else {
            linkExistingAnchor.removeAttribute('target');
            linkExistingAnchor.removeAttribute('rel');
        }
        closeLinkModal();
        showToast(`🔗 Updated link to: "${url}"`, 'status-success');
        if (linkTargetEditor) linkTargetEditor.dispatchEvent(new Event('input', { bubbles: true }));
        return;
    }

    if (!linkTargetEditor) {
        closeLinkModal();
        return;
    }

    linkTargetEditor.focus();

    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.textContent = text;
    if (openInNewTab) {
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
    }

    let inserted = false;
    if (linkTargetRange && linkTargetEditor.contains(linkTargetRange.commonAncestorContainer)) {
        try {
            linkTargetRange.deleteContents();
            linkTargetRange.insertNode(anchor);
            const spaceNode = document.createTextNode('\u00A0');
            if (anchor.nextSibling) {
                anchor.parentNode.insertBefore(spaceNode, anchor.nextSibling);
            } else {
                anchor.parentNode.appendChild(spaceNode);
            }
            inserted = true;
        } catch (err) {
            console.warn('Link insert range error:', err);
        }
    }

    if (!inserted) {
        try {
            linkTargetEditor.appendChild(anchor);
        } catch (e) {}
    }

    closeLinkModal();
    showToast(`🔗 Inserted Link: "${text}"`, 'status-success');
    linkTargetEditor.dispatchEvent(new Event('input', { bubbles: true }));
}

function escapeHtmlSnippet(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// State for button creation / editing and repositioning
let buttonTargetEditor = null;
let buttonTargetRange = null;
let buttonBeingEdited = null;
let activeSelectedBtnInEditor = null;

function openButtonModal(triggerElement = null, defaultStyle = 'btn-primary', existingBtnToEdit = null) {
    saveActiveEditorSelection();

    // 1. Target editor resolution
    let targetEditor = null;
    if (existingBtnToEdit && existingBtnToEdit.closest) {
        targetEditor = existingBtnToEdit.closest('.editor-content-area');
    }
    if (!targetEditor && triggerElement && triggerElement.closest) {
        const parentContainer = triggerElement.closest('.editor-container');
        if (parentContainer) targetEditor = parentContainer.querySelector('.editor-content-area');
    }
    if (!targetEditor && lastActiveEditor && document.body.contains(lastActiveEditor)) {
        targetEditor = lastActiveEditor;
    }
    if (!targetEditor) {
        const activeTab = Array.from(document.querySelectorAll('.tab-content')).find(t => t.style.display !== 'none');
        if (activeTab) targetEditor = activeTab.querySelector('.editor-content-area');
    }
    if (!targetEditor) targetEditor = document.getElementById('wysiwyg-content') || document.querySelector('.editor-content-area');
    if (!targetEditor) return;

    buttonTargetEditor = targetEditor;
    buttonBeingEdited = existingBtnToEdit;

    // 2. Target range resolution
    let targetRange = null;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
        const testRange = sel.getRangeAt(0);
        let cont = testRange.commonAncestorContainer;
        if (cont.nodeType === Node.TEXT_NODE) cont = cont.parentElement;
        if (cont && cont.closest && cont.closest('.editor-content-area') === targetEditor) {
            targetRange = testRange.cloneRange();
        }
    }
    if (!targetRange && lastActiveRange) {
        try {
            if (targetEditor.contains(lastActiveRange.commonAncestorContainer)) {
                targetRange = lastActiveRange.cloneRange();
            }
        } catch (e) {}
    }
    if (!targetRange) {
        targetRange = document.createRange();
        targetRange.selectNodeContents(targetEditor);
        targetRange.collapse(false);
    }
    buttonTargetRange = targetRange;

    // 3. Prepopulate modal inputs
    const titleEl = document.getElementById('btn-modal-title');
    const submitBtn = document.getElementById('btn-modal-submit');
    const textInput = document.getElementById('btn-modal-text');
    const urlInput = document.getElementById('btn-modal-url');
    const styleSelect = document.getElementById('btn-modal-style');
    const placementSelect = document.getElementById('btn-modal-placement');

    if (existingBtnToEdit) {
        if (titleEl) titleEl.innerHTML = '<i class="fa-solid fa-pen-to-square" style="color:var(--color-primary); margin-right:8px;"></i> Edit Action Button';
        if (submitBtn) submitBtn.innerHTML = '<i class="fa-solid fa-check"></i> Update Button';
        if (textInput) textInput.value = existingBtnToEdit.textContent.trim();
        if (urlInput) urlInput.value = existingBtnToEdit.getAttribute('href') || 'https://';
        if (styleSelect) styleSelect.value = existingBtnToEdit.classList.contains('btn-secondary') ? 'btn-secondary' : 'btn-primary';
        
        const parentWrap = existingBtnToEdit.closest('.btn-block-wrap');
        if (parentWrap) {
            if (parentWrap.style.textAlign === 'center') {
                if (placementSelect) placementSelect.value = 'block-center';
            } else {
                if (placementSelect) placementSelect.value = 'block-left';
            }
        } else {
            if (placementSelect) placementSelect.value = 'inline';
        }
    } else {
        if (titleEl) titleEl.innerHTML = '<i class="fa-solid fa-square-arrow-up-right" style="color:var(--color-primary); margin-right:8px;"></i> Insert Action Button';
        if (submitBtn) submitBtn.innerHTML = '<i class="fa-solid fa-check"></i> Insert Button';
        
        // ONLY use highlighted text if the user actually highlighted text in targetEditor right now
        let activeHighlighted = '';
        if (targetRange && !targetRange.collapsed) {
            activeHighlighted = targetRange.toString().trim();
        }
        if (textInput) textInput.value = activeHighlighted; // Strictly empty if cursor is collapsed, preventing cut text carry-over!
        if (urlInput) urlInput.value = 'https://';
        if (styleSelect) styleSelect.value = defaultStyle || 'btn-primary';
        if (placementSelect) placementSelect.value = 'inline';
    }

    updateButtonModalPreview();

    const overlay = document.getElementById('btn-modal-overlay');
    if (overlay) overlay.style.display = 'flex';

    setTimeout(() => {
        if (textInput && !textInput.value) {
            textInput.focus();
        } else if (urlInput) {
            urlInput.focus();
            if (urlInput.value === 'https://') {
                urlInput.setSelectionRange(8, 8);
            }
        }
    }, 50);
}

function closeButtonModal() {
    const overlay = document.getElementById('btn-modal-overlay');
    if (overlay) overlay.style.display = 'none';
    buttonBeingEdited = null;
    if (buttonTargetEditor) {
        buttonTargetEditor.focus();
    }
}

function updateButtonModalPreview() {
    const textInput = document.getElementById('btn-modal-text');
    const urlInput = document.getElementById('btn-modal-url');
    const styleSelect = document.getElementById('btn-modal-style');
    const placementSelect = document.getElementById('btn-modal-placement');
    const previewAnchor = document.getElementById('btn-modal-preview-anchor');
    const previewStage = document.getElementById('btn-modal-preview-stage');

    if (!previewAnchor || !previewStage) return;

    const label = (textInput && textInput.value.trim()) ? textInput.value.trim() : 'Book Tickets';
    const style = (styleSelect && styleSelect.value) ? styleSelect.value : 'btn-primary';
    const placement = (placementSelect && placementSelect.value) ? placementSelect.value : 'inline';

    previewAnchor.textContent = label;
    previewAnchor.className = 'btn ' + style;

    if (placement === 'block-center') {
        previewStage.style.justifyContent = 'center';
    } else {
        previewStage.style.justifyContent = 'flex-start';
    }
}

function setButtonModalText(text) {
    const textInput = document.getElementById('btn-modal-text');
    if (textInput) {
        textInput.value = text;
        updateButtonModalPreview();
        const urlInput = document.getElementById('btn-modal-url');
        if (urlInput) {
            urlInput.focus();
            if (urlInput.value === 'https://') {
                urlInput.setSelectionRange(8, 8);
            }
        }
    }
}

function commitButtonFromModal() {
    const textInput = document.getElementById('btn-modal-text');
    const urlInput = document.getElementById('btn-modal-url');
    const styleSelect = document.getElementById('btn-modal-style');
    const placementSelect = document.getElementById('btn-modal-placement');

    const label = (textInput && textInput.value.trim()) ? textInput.value.trim() : 'Book Tickets';
    let url = (urlInput && urlInput.value.trim()) ? urlInput.value.trim() : '#';

    if (url && !url.startsWith('http://') && !url.startsWith('https://') && !url.startsWith('#') && !url.startsWith('/') && !url.startsWith('mailto:') && !url.startsWith('tel:')) {
        url = 'https://' + url;
    }
    if (!url || url === 'https://') url = '#';
    url = appendAutoUtmToUrl(url, inferUtmContextFromForm(buttonTargetEditor));

    const style = (styleSelect && styleSelect.value) ? styleSelect.value : 'btn-primary';
    const placement = (placementSelect && placementSelect.value) ? placementSelect.value : 'inline';

    if (buttonBeingEdited) {
        // Updating existing button
        buttonBeingEdited.textContent = label;
        buttonBeingEdited.setAttribute('href', url);
        buttonBeingEdited.className = 'btn ' + style;
        buttonBeingEdited.setAttribute('draggable', 'true');

        const existingWrap = buttonBeingEdited.closest('.btn-block-wrap');
        if (placement === 'block-center' || placement === 'block-left') {
            const align = placement === 'block-center' ? 'center' : 'left';
            if (existingWrap) {
                existingWrap.style.textAlign = align;
            } else {
                const wrap = document.createElement('p');
                wrap.className = 'btn-block-wrap';
                wrap.style.textAlign = align;
                wrap.style.margin = '16px 0';
                buttonBeingEdited.parentNode.insertBefore(wrap, buttonBeingEdited);
                wrap.appendChild(buttonBeingEdited);
            }
        } else {
            // Inline: unwrap if it was in its own line wrap
            if (existingWrap && existingWrap.childNodes.length <= 2 && existingWrap.textContent.trim() === label) {
                existingWrap.parentNode.insertBefore(buttonBeingEdited, existingWrap);
                existingWrap.remove();
            }
        }

        closeButtonModal();
        showFloatingBarForButton(buttonBeingEdited);
        showToast(`✅ Updated Button: "${label}"`, 'status-success');
        if (buttonTargetEditor) buttonTargetEditor.dispatchEvent(new Event('input', { bubbles: true }));
        return;
    }

    // Creating NEW button
    if (!buttonTargetEditor) {
        closeButtonModal();
        return;
    }

    buttonTargetEditor.focus();

    const newBtn = document.createElement('a');
    newBtn.href = url;
    newBtn.className = 'btn ' + style;
    newBtn.target = '_blank';
    newBtn.rel = 'noopener noreferrer';
    newBtn.textContent = label;
    newBtn.setAttribute('draggable', 'true');

    let insertedNode = newBtn;
    if (placement === 'block-center' || placement === 'block-left') {
        const wrap = document.createElement('p');
        wrap.className = 'btn-block-wrap';
        wrap.style.textAlign = placement === 'block-center' ? 'center' : 'left';
        wrap.style.margin = '16px 0';
        wrap.appendChild(newBtn);
        insertedNode = wrap;
    }

    let inserted = false;
    if (buttonTargetRange && buttonTargetEditor.contains(buttonTargetRange.commonAncestorContainer)) {
        try {
            buttonTargetRange.deleteContents();
            buttonTargetRange.insertNode(insertedNode);
            if (placement === 'inline') {
                const spaceNode = document.createTextNode('\u00A0');
                if (insertedNode.nextSibling) {
                    insertedNode.parentNode.insertBefore(spaceNode, insertedNode.nextSibling);
                } else {
                    insertedNode.parentNode.appendChild(spaceNode);
                }
            }
            inserted = true;
        } catch (err) {
            console.warn('Range insertion error, falling back:', err);
        }
    }

    if (!inserted) {
        try {
            buttonTargetEditor.appendChild(insertedNode);
        } catch (appendErr) {
            console.warn('Fallback button insertion error:', appendErr);
        }
    }

    closeButtonModal();
    showFloatingBarForButton(newBtn);
    showToast(`✅ Inserted Button: "${label}"`, 'status-success');
    buttonTargetEditor.dispatchEvent(new Event('input', { bubbles: true }));
}

function showFloatingBarForButton(btn) {
    if (!btn) return;
    if (activeSelectedBtnInEditor && activeSelectedBtnInEditor !== btn) {
        activeSelectedBtnInEditor.classList.remove('btn-selected-in-editor');
    }
    activeSelectedBtnInEditor = btn;
    btn.classList.add('btn-selected-in-editor');

    const bar = document.getElementById('editor-btn-floating-bar');
    if (!bar) return;
    bar.style.display = 'flex';
    positionFloatingBarForButton(btn);
}

function positionFloatingBarForButton(btn) {
    const bar = document.getElementById('editor-btn-floating-bar');
    if (!bar || !btn) return;

    const rect = btn.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
        bar.style.display = 'none';
        return;
    }

    const barHeight = 36;
    let top = rect.top - barHeight - 8;
    if (top < 10) {
        top = rect.bottom + 8;
    }
    let left = rect.left + (rect.width / 2) - 130;
    if (left < 10) left = 10;
    if (left + 280 > window.innerWidth) left = window.innerWidth - 290;

    bar.style.top = `${top}px`;
    bar.style.left = `${left}px`;
}

function hideFloatingBar() {
    const bar = document.getElementById('editor-btn-floating-bar');
    if (bar) bar.style.display = 'none';
    if (activeSelectedBtnInEditor) {
        activeSelectedBtnInEditor.classList.remove('btn-selected-in-editor');
        activeSelectedBtnInEditor = null;
    }
}

function moveActiveEditorButton(direction) {
    if (!activeSelectedBtnInEditor) return;
    const btn = activeSelectedBtnInEditor;
    const editor = btn.closest('.editor-content-area');
    if (!editor) return;

    const wrap = btn.closest('.btn-block-wrap');
    const unitToMove = (wrap && wrap.childNodes.length <= 2 && wrap.textContent.trim() === btn.textContent.trim()) ? wrap : btn;
    const parent = unitToMove.parentNode;
    if (!parent) return;

    if (direction === 'up') {
        const prev = unitToMove.previousElementSibling;
        if (prev) {
            parent.insertBefore(unitToMove, prev);
            showToast('⬆️ Moved Button Up', 'status-success');
        } else if (parent !== editor) {
            const grandParent = parent.parentNode;
            if (grandParent) {
                grandParent.insertBefore(unitToMove, parent);
                showToast('⬆️ Moved Button Up', 'status-success');
            }
        }
    } else if (direction === 'down') {
        const next = unitToMove.nextElementSibling;
        if (next) {
            if (next.nextElementSibling) {
                parent.insertBefore(unitToMove, next.nextElementSibling);
            } else {
                parent.appendChild(unitToMove);
            }
            showToast('⬇️ Moved Button Down', 'status-success');
        } else if (parent !== editor) {
            const grandParent = parent.parentNode;
            if (grandParent) {
                if (parent.nextElementSibling) {
                    grandParent.insertBefore(unitToMove, parent.nextElementSibling);
                } else {
                    grandParent.appendChild(unitToMove);
                }
                showToast('⬇️ Moved Button Down', 'status-success');
            }
        }
    } else if (direction === 'left') {
        const prev = btn.previousSibling;
        if (prev) {
            btn.parentNode.insertBefore(btn, prev);
            showToast('⬅️ Moved Button Left', 'status-success');
        }
    } else if (direction === 'right') {
        const next = btn.nextSibling;
        if (next) {
            if (next.nextSibling) {
                btn.parentNode.insertBefore(btn, next.nextSibling);
            } else {
                btn.parentNode.appendChild(btn);
            }
            showToast('➡️ Moved Button Right', 'status-success');
        }
    }

    positionFloatingBarForButton(btn);
    editor.dispatchEvent(new Event('input', { bubbles: true }));
}

function editActiveEditorButton() {
    if (!activeSelectedBtnInEditor) return;
    openButtonModal(activeSelectedBtnInEditor, null, activeSelectedBtnInEditor);
}

function deleteActiveEditorButton() {
    if (!activeSelectedBtnInEditor) return;
    const btn = activeSelectedBtnInEditor;
    const wrap = btn.closest('.btn-block-wrap');
    const editor = btn.closest('.editor-content-area');
    
    if (wrap && wrap.childNodes.length <= 2 && wrap.textContent.trim() === btn.textContent.trim()) {
        wrap.remove();
    } else {
        btn.remove();
    }
    hideFloatingBar();
    if (editor) editor.dispatchEvent(new Event('input', { bubbles: true }));
    showToast('🗑️ Button deleted', 'status-success');
}

// Global listeners for editor buttons interaction and drag & drop
document.addEventListener('click', (e) => {
    const btn = e.target.closest('.editor-content-area .btn');
    if (btn) {
        e.preventDefault();
        e.stopPropagation();
        showFloatingBarForButton(btn);
        return;
    }
    if (!e.target.closest('#editor-btn-floating-bar') && !e.target.closest('#btn-modal-overlay')) {
        hideFloatingBar();
    }
});

window.addEventListener('scroll', () => {
    if (activeSelectedBtnInEditor) positionFloatingBarForButton(activeSelectedBtnInEditor);
}, true);
window.addEventListener('resize', () => {
    if (activeSelectedBtnInEditor) positionFloatingBarForButton(activeSelectedBtnInEditor);
});

let draggedEditorBtn = null;
document.addEventListener('dragstart', (e) => {
    const btn = e.target.closest('.editor-content-area .btn');
    if (btn) {
        draggedEditorBtn = btn;
        btn.classList.add('btn-being-dragged');
        e.dataTransfer.setData('text/plain', btn.textContent);
        e.dataTransfer.effectAllowed = 'move';
    }
});
document.addEventListener('dragend', (e) => {
    if (draggedEditorBtn) {
        draggedEditorBtn.classList.remove('btn-being-dragged');
        draggedEditorBtn = null;
    }
});
document.addEventListener('dragover', (e) => {
    if (draggedEditorBtn && e.target.closest('.editor-content-area')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    }
});
document.addEventListener('drop', (e) => {
    if (!draggedEditorBtn) return;
    const editor = e.target.closest('.editor-content-area');
    if (!editor) {
        draggedEditorBtn.classList.remove('btn-being-dragged');
        draggedEditorBtn = null;
        return;
    }

    e.preventDefault();
    const wrap = draggedEditorBtn.closest('.btn-block-wrap');
    const toMove = (wrap && wrap.childNodes.length <= 2 && wrap.textContent.trim() === draggedEditorBtn.textContent.trim()) ? wrap : draggedEditorBtn;

    // Guard: Prevent dropping an element inside itself or its children
    if (toMove.contains(e.target)) {
        draggedEditorBtn.classList.remove('btn-being-dragged');
        showFloatingBarForButton(draggedEditorBtn);
        draggedEditorBtn = null;
        return;
    }

    let dropRange = null;
    if (document.caretRangeFromPoint) {
        dropRange = document.caretRangeFromPoint(e.clientX, e.clientY);
    } else if (e.rangeParent) {
        dropRange = document.createRange();
        dropRange.setStart(e.rangeParent, e.rangeOffset);
    }

    if (dropRange && toMove.contains(dropRange.commonAncestorContainer)) {
        draggedEditorBtn.classList.remove('btn-being-dragged');
        showFloatingBarForButton(draggedEditorBtn);
        draggedEditorBtn = null;
        return;
    }

    let moved = false;
    if (dropRange && editor.contains(dropRange.commonAncestorContainer)) {
        try {
            dropRange.insertNode(toMove);
            moved = true;
        } catch (err) {
            console.warn('Drop insertNode error:', err);
        }
    }

    if (!moved) {
        try {
            if (e.target && editor.contains(e.target) && e.target !== toMove && !toMove.contains(e.target)) {
                e.target.parentNode.insertBefore(toMove, e.target.nextSibling);
                moved = true;
            } else {
                editor.appendChild(toMove);
                moved = true;
            }
        } catch (fallbackErr) {
            console.warn('Drop fallback append error:', fallbackErr);
        }
    }

    draggedEditorBtn.classList.remove('btn-being-dragged');
    showFloatingBarForButton(draggedEditorBtn);
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    showToast('📍 Moved Button to new position', 'status-success');
    draggedEditorBtn = null;
});

function applyBadgeLabel(type, triggerElement = null) {
    if (!type) return;

    if (type.startsWith('btn')) {
        openButtonModal(triggerElement, type);
        return;
    }

    // Badge label logic (tag-age, tag-adhd, etc.)
    saveActiveEditorSelection();
    let targetEditor = null;
    if (triggerElement && triggerElement.closest) {
        const parentContainer = triggerElement.closest('.editor-container');
        if (parentContainer) targetEditor = parentContainer.querySelector('.editor-content-area');
    }
    if (!targetEditor && lastActiveEditor && document.body.contains(lastActiveEditor)) {
        targetEditor = lastActiveEditor;
    }
    if (!targetEditor) {
        const activeTab = Array.from(document.querySelectorAll('.tab-content')).find(t => t.style.display !== 'none');
        if (activeTab) targetEditor = activeTab.querySelector('.editor-content-area');
    }
    if (!targetEditor) targetEditor = document.getElementById('wysiwyg-content');
    if (!targetEditor) return;

    let targetRange = null;
    let selectedText = '';

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
        const testRange = sel.getRangeAt(0);
        let cont = testRange.commonAncestorContainer;
        if (cont.nodeType === Node.TEXT_NODE) cont = cont.parentElement;
        if (cont && cont.closest && cont.closest('.editor-content-area') === targetEditor) {
            targetRange = testRange.cloneRange();
            if (!sel.isCollapsed) selectedText = sel.toString().trim();
        }
    }

    if (!targetRange && lastActiveRange) {
        try {
            if (targetEditor.contains(lastActiveRange.commonAncestorContainer)) {
                targetRange = lastActiveRange.cloneRange();
            }
        } catch (e) {}
    }

    if (!selectedText && lastActiveSelectedText) {
        selectedText = lastActiveSelectedText;
    }

    if (!selectedText) {
        const defaultBadges = {
            'tag-age': 'Ages 7+',
            'tag-adhd': 'Sensory Friendly',
            'tag-sensory': 'Sensory Notes',
            'tag-touring': 'UK Tour',
            'tag-mature': 'Mature Themes'
        };
        const defaultLabel = defaultBadges[type] || 'Label';
        let entered = null;
        try {
            entered = prompt('Enter badge text (e.g. Ages 7+, Sensory Friendly):', defaultLabel);
        } catch (e) {}
        selectedText = (entered && entered.trim()) ? entered.trim() : defaultLabel;
    }

    const snippetHtml = `<span class="tag ${type}">${escapeHtmlSnippet(selectedText)}</span>&nbsp;`;
    targetEditor.focus();

    let inserted = false;
    if (targetRange && targetEditor.contains(targetRange.commonAncestorContainer)) {
        try {
            targetRange.deleteContents();
            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = snippetHtml;
            const frag = document.createDocumentFragment();
            let child, lastNode;
            while ((child = tempDiv.firstChild)) {
                lastNode = frag.appendChild(child);
            }
            targetRange.insertNode(frag);
            if (lastNode) {
                const newRange = document.createRange();
                newRange.setStartAfter(lastNode);
                newRange.collapse(true);
                const currentSel = window.getSelection();
                currentSel.removeAllRanges();
                currentSel.addRange(newRange);
                lastActiveRange = newRange.cloneRange();
            }
            inserted = true;
        } catch (err) {
            console.warn('Range insertion error:', err);
        }
    }

    if (!inserted) {
        targetEditor.insertAdjacentHTML('beforeend', snippetHtml);
    }

    targetEditor.dispatchEvent(new Event('input', { bubbles: true }));
    showToast(`🏷️ Inserted Badge: "${selectedText}"`, 'status-success');
}

function insertInlineButton(triggerElement = null) {
    saveActiveEditorSelection();
    openButtonModal(triggerElement, 'btn-primary');
}

// Global exposure for inline HTML event handlers
window.applyInlineFormat = applyInlineFormat;
window.insertInlineLink = insertInlineLink;
window.closeLinkModal = closeLinkModal;
window.commitLinkFromModal = commitLinkFromModal;
window.applyBadgeLabel = applyBadgeLabel;
window.insertInlineButton = insertInlineButton;
window.openButtonModal = openButtonModal;
window.closeButtonModal = closeButtonModal;
window.updateButtonModalPreview = updateButtonModalPreview;
window.setButtonModalText = setButtonModalText;
window.commitButtonFromModal = commitButtonFromModal;
window.moveActiveEditorButton = moveActiveEditorButton;
window.editActiveEditorButton = editActiveEditorButton;
window.deleteActiveEditorButton = deleteActiveEditorButton;
window.showFloatingBarForButton = showFloatingBarForButton;
window.hideFloatingBar = hideFloatingBar;

/* --- Video Embed Engine --- */

function parseVideoEmbedUrl(url) {
    if (!url) return null;
    const cleanUrl = url.trim();

    // YouTube: handles watch?v=, youtu.be/, shorts/, embed/
    const ytMatch = cleanUrl.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i);
    if (ytMatch && ytMatch[1]) {
        return `https://www.youtube-nocookie.com/embed/${ytMatch[1]}?rel=0`;
    }

    // Vimeo: handles standard and channel URLs
    const vimeoMatch = cleanUrl.match(/vimeo\.com\/(?:channels\/(?:\w+\/)?|groups\/([^\/]*)\/videos\/|album\/(\d+)\/video\/|video\/|)(\d+)/i);
    if (vimeoMatch && (vimeoMatch[3] || vimeoMatch[2])) {
        const id = vimeoMatch[3] || vimeoMatch[2];
        return `https://player.vimeo.com/video/${id}?color=bd2419&title=0&byline=0&portrait=0`;
    }

    return null;
}

// State for Video embed
let videoTargetEditor = null;
let videoTargetRange = null;

function insertVideoEmbed(triggerElement = null) {
    saveActiveEditorSelection();

    // 1. Resolve target editor
    let targetEditor = null;
    if (triggerElement && triggerElement.closest) {
        const parentContainer = triggerElement.closest('.editor-container');
        if (parentContainer) {
            targetEditor = parentContainer.querySelector('.editor-content-area');
        }
    }

    if (!targetEditor && lastActiveEditor && document.body.contains(lastActiveEditor)) {
        targetEditor = lastActiveEditor;
    }

    if (!targetEditor) {
        const activeTab = Array.from(document.querySelectorAll('.tab-content')).find(t => t.style.display !== 'none');
        if (activeTab) {
            targetEditor = activeTab.querySelector('.editor-content-area');
        }
    }

    if (!targetEditor) {
        targetEditor = document.getElementById('wysiwyg-content') || document.querySelector('.editor-content-area');
    }

    if (!targetEditor) return;

    videoTargetEditor = targetEditor;

    // 2. Resolve target range
    let targetRange = null;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
        const testRange = sel.getRangeAt(0);
        let cont = testRange.commonAncestorContainer;
        if (cont.nodeType === Node.TEXT_NODE) cont = cont.parentElement;
        if (cont && cont.closest && cont.closest('.editor-content-area') === targetEditor) {
            targetRange = testRange.cloneRange();
        }
    }

    if (!targetRange && lastActiveRange) {
        try {
            if (targetEditor.contains(lastActiveRange.commonAncestorContainer)) {
                targetRange = lastActiveRange.cloneRange();
            }
        } catch (e) {}
    }

    if (!targetRange) {
        targetRange = document.createRange();
        targetRange.selectNodeContents(targetEditor);
        targetRange.collapse(false);
    }

    videoTargetRange = targetRange;

    const urlInput = document.getElementById('video-modal-url');
    if (urlInput) urlInput.value = '';
    updateVideoModalPreview();

    const overlay = document.getElementById('video-modal-overlay');
    if (overlay) overlay.style.display = 'flex';

    setTimeout(() => {
        if (urlInput) urlInput.focus();
    }, 50);
}

function closeVideoModal() {
    const overlay = document.getElementById('video-modal-overlay');
    if (overlay) overlay.style.display = 'none';
    if (videoTargetEditor) videoTargetEditor.focus();
}

function updateVideoModalPreview() {
    const urlInput = document.getElementById('video-modal-url');
    const stage = document.getElementById('video-modal-preview-stage');
    const submitBtn = document.getElementById('video-modal-submit');
    if (!stage) return;

    const url = urlInput ? urlInput.value.trim() : '';
    if (!url) {
        stage.innerHTML = '<span>Paste a YouTube or Vimeo URL above to preview here</span>';
        if (submitBtn) submitBtn.disabled = false;
        return;
    }

    const embedUrl = parseVideoEmbedUrl(url);
    if (embedUrl) {
        stage.innerHTML = `<div style="position:relative; width:100%; max-width:380px; aspect-ratio:16/9; margin:0 auto; border-radius:6px; overflow:hidden; box-shadow:0 4px 12px rgba(0,0,0,0.15);"><iframe src="${embedUrl}" style="position:absolute; top:0; left:0; width:100%; height:100%; border:0;" allowfullscreen></iframe></div>`;
        if (submitBtn) submitBtn.disabled = false;
    } else {
        stage.innerHTML = '<span style="color:#ef4444;"><i class="fa-solid fa-triangle-exclamation"></i> Unrecognized video link. Please enter a valid YouTube or Vimeo URL.</span>';
    }
}

function commitVideoFromModal() {
    const urlInput = document.getElementById('video-modal-url');
    const url = urlInput ? urlInput.value.trim() : '';
    if (!url) {
        showToast('Please enter a YouTube or Vimeo URL', 'status-danger');
        return;
    }

    const embedUrl = parseVideoEmbedUrl(url);
    if (!embedUrl) {
        showToast('Unrecognized format. Please provide a standard YouTube or Vimeo URL.', 'status-danger');
        return;
    }

    if (!videoTargetEditor) {
        closeVideoModal();
        return;
    }

    videoTargetEditor.focus();

    const wrapper = document.createElement('div');
    wrapper.className = 'btmc-video-container';
    wrapper.innerHTML = `<iframe src="${embedUrl}" title="Video player" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen loading="lazy"></iframe>`;

    const spacerP = document.createElement('p');
    spacerP.innerHTML = '<br>';

    const frag = document.createDocumentFragment();
    frag.appendChild(wrapper);
    frag.appendChild(spacerP);

    let inserted = false;
    if (videoTargetRange && videoTargetEditor.contains(videoTargetRange.commonAncestorContainer)) {
        try {
            videoTargetRange.deleteContents();
            videoTargetRange.insertNode(frag);
            inserted = true;
        } catch (err) {
            console.warn('Video range insertion error:', err);
        }
    }

    if (!inserted) {
        try {
            videoTargetEditor.appendChild(frag);
            inserted = true;
        } catch (e) {}
    }

    closeVideoModal();
    showToast('🎬 Embedded Video successfully', 'status-success');
    videoTargetEditor.dispatchEvent(new Event('input', { bubbles: true }));
}

window.insertVideoEmbed = insertVideoEmbed;
window.closeVideoModal = closeVideoModal;
window.updateVideoModalPreview = updateVideoModalPreview;
window.commitVideoFromModal = commitVideoFromModal;

/* --- 3. Seamless Auto-WebP Compression Engine --- */
async function processAndCompressImage(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target.result;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                const maxDim = 1200;
                let width = img.width, height = img.height;
                if (width > height && width > maxDim) { height = Math.round((height * maxDim) / width); width = maxDim; }
                else if (height > maxDim) { width = Math.round((width * maxDim) / height); height = maxDim; }
                canvas.width = width;
                canvas.height = height;
                ctx.drawImage(img, 0, 0, width, height);

                const webpBase64 = canvas.toDataURL('image/webp', 0.86);
                const rawName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
                const cleanWebpName = rawName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '') + '.webp';
                resolve({ base64: webpBase64.split(',')[1], preview: webpBase64, name: cleanWebpName });
            };
        };
    });
}

async function handleImageSelection(fileList, type) {
    if (!fileList || fileList.length === 0) return;
    const targetArray = type === 'review' ? reviewImages : (type === 'theatre' ? theatreImages : (type === 'whatson' ? whatsonImages : newsImages));

    showToast('⏳ Optimising images...', 'status-loading');

    for (let i = 0; i < fileList.length; i++) {
        if (fileList[i].type.startsWith('image/')) {
            const processed = await processAndCompressImage(fileList[i]);
            targetArray.push({ base64: processed.base64, name: processed.name, preview: processed.preview });
        }
    }
    renderImagePreviews(type);
    showToast('✨ Image ready!', 'status-success');
}

function renderImagePreviews(type) {
    const containerId = `${type}-image-list`;
    const targetArray = type === 'review' ? reviewImages : (type === 'theatre' ? theatreImages : (type === 'whatson' ? whatsonImages : newsImages));
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = targetArray.map((item, idx) => `
        <div class="img-item">
            <div style="display:flex; align-items:center; gap:12px;">
                <span style="font-weight:700; color:#888;">#${idx + 1}</span>
                <img src="${item.preview}">
                <span>${item.name}</span>
                ${idx === 0 
                    ? '<span class="img-queue-badge badge-main-img"><i class="fa-solid fa-star"></i> Primary Card Photo</span>' 
                    : '<span class="img-queue-badge badge-gallery-img"><i class="fa-solid fa-images"></i> Carousel Slide</span>'}
            </div>
            <div style="display:flex; gap:6px;">
                ${idx > 0 ? `<button type="button" onclick="moveImageInQueue('${type}', ${idx}, -1)" class="btn-edit" title="Move Up"><i class="fa-solid fa-arrow-up"></i></button>` : ''}
                ${idx < targetArray.length - 1 ? `<button type="button" onclick="moveImageInQueue('${type}', ${idx}, 1)" class="btn-edit" title="Move Down"><i class="fa-solid fa-arrow-down"></i></button>` : ''}
                <button type="button" onclick="removeImage('${type}', ${idx})" class="btn-delete"><i class="fa-solid fa-trash"></i></button>
            </div>
        </div>
    `).join('');
}

function moveImageInQueue(type, idx, direction) {
    const targetArray = type === 'review' ? reviewImages : (type === 'theatre' ? theatreImages : (type === 'whatson' ? whatsonImages : newsImages));
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= targetArray.length) return;
    const [moved] = targetArray.splice(idx, 1);
    targetArray.splice(targetIdx, 0, moved);
    renderImagePreviews(type);
}

function removeImage(type, idx) {
    const targetArray = type === 'review' ? reviewImages : (type === 'theatre' ? theatreImages : (type === 'whatson' ? whatsonImages : newsImages));
    targetArray.splice(idx, 1);
    renderImagePreviews(type);
}

function syncReviewMeta() {
    if (editMode) return;
    const title = document.getElementById('rev-title').value;
    document.getElementById('rev-slug').value = normalizeHtmlSlug('', title, 'review.html');
}
window.syncReviewSlug = syncReviewMeta;

function syncNewsSlug() {
    if (editMode) return;
    const title = document.getElementById('news-title').value;
    document.getElementById('news-slug').value = normalizeHtmlSlug('', title, 'news.html');
}

/* --- 4. Edit Mode Dispatchers --- */
function enterEditReview(id) {
    const item = currentCache.reviews.find(r => r.id === id);
    if (!item) return;

    editMode = true;
    document.getElementById('edit-banner').style.display = 'flex';
    document.getElementById('edit-item-title').textContent = `Review: ${item.title}`;

    switchAdminTab('tab-reviews', document.querySelector('.admin-nav-tabs button:nth-child(1)'));
    document.getElementById('rev-edit-id').value = item.id;
    document.getElementById('rev-title').value = item.title || '';
    document.getElementById('rev-slug').value = normalizeHtmlSlug(item.slug, item.title, 'review.html');
    document.getElementById('rev-subtitle').value = item.subtitle || '';
    document.getElementById('rev-rating').value = item.rating || '5.0';
    document.getElementById('rev-age').value = item.age || 'All Ages';
    document.getElementById('tag-adhd').checked = !!item.tags?.adhd;
    document.getElementById('tag-sensory').checked = !!item.tags?.sensory;
    document.getElementById('tag-mature').checked = !!item.tags?.mature;
    document.getElementById('rev-image-alt').value = item.altText || '';
    document.getElementById('rev-summary').value = item.summary || '';
    updateStandfirstCounter('rev-summary', 'rev-summary-counter');
    document.getElementById('wysiwyg-content').innerHTML = item.bodyHtml || '<p></p>';
    
    if (item.tipsHtml) {
        document.getElementById('rev-tips-wysiwyg').innerHTML = item.tipsHtml;
    } else if (Array.isArray(item.tips)) {
        document.getElementById('rev-tips-wysiwyg').innerHTML = `<ul>${item.tips.map(t => `<li>${t}</li>`).join('')}</ul>`;
    } else {
        document.getElementById('rev-tips-wysiwyg').innerHTML = '';
    }

    const isDraft = item.status === 'draft';
    document.getElementById('rev-published').checked = !isDraft;
    document.getElementById('rev-submit-btn').innerHTML = isDraft 
        ? '<i class="fa-solid fa-cloud-arrow-up"></i> Save & Publish Live' 
        : '<i class="fa-solid fa-floppy-disk"></i> Overwrite Review';
    const revDraftBtn = document.getElementById('rev-draft-btn');
    if (revDraftBtn) {
        revDraftBtn.innerHTML = isDraft ? '<i class="fa-solid fa-file-pen"></i> Update Draft' : '<i class="fa-solid fa-file-pen"></i> Save as Draft';
    }

    reviewImages = [];
    if (item.mainImage) reviewImages.push({ base64: null, name: item.mainImage, preview: `images/${item.mainImage}` });
    if (item.galleryImages && Array.isArray(item.galleryImages)) {
        item.galleryImages.forEach(gImg => reviewImages.push({ base64: null, name: gImg, preview: `images/${gImg}` }));
    }
    renderImagePreviews('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function enterEditWhatsOn(id) {
    const item = currentCache.whatson.find(w => w.id === id);
    if (!item) return;

    editMode = true;
    document.getElementById('edit-banner').style.display = 'flex';
    document.getElementById('edit-item-title').textContent = `What's On: ${item.title}`;

    switchAdminTab('tab-whatson', document.querySelectorAll('.admin-nav-tabs button')[1]);
    document.getElementById('wo-edit-id').value = item.id;
    document.getElementById('wo-title').value = item.title || '';
    document.getElementById('wo-venue').value = item.venue || '';
    document.getElementById('wo-region').value = item.region || 'West Midlands';
    document.getElementById('wo-dates').value = item.dates || '';
    const startDateInput = document.getElementById('wo-start-date');
    if (startDateInput) {
        const parsed = parseWhatsOnIsoDates(item);
        startDateInput.value = item.startDate || parsed.startDate || '';
    }
    whatsOnStartDateManual = !!item.startDate;
    document.getElementById('wo-expiry').value = item.expiryDate || '';
    document.getElementById('wo-runtime').value = item.runtime || '';
    document.getElementById('wo-age').value = item.age || 'Ages 4+';
    document.getElementById('wo-category').value = item.category || 'theatre';
    document.getElementById('wo-is-touring').checked = !!item.isTouring;

    // Accessibility filter tags - strictly honor user's saved tag preferences; never scan description text
    const relaxedCb = document.getElementById('wo-tag-relaxed');
    const bslCb = document.getElementById('wo-tag-bsl');
    const capCb = document.getElementById('wo-tag-captioned');
    const audioCb = document.getElementById('wo-tag-audio');

    const tags = (item.tags && typeof item.tags === 'object') ? item.tags : null;
    if (relaxedCb) relaxedCb.checked = tags ? (tags.relaxed !== undefined ? !!tags.relaxed : !!item.hasRelaxed) : !!item.hasRelaxed;
    if (bslCb) bslCb.checked = tags ? !!tags.bsl : false;
    if (capCb) capCb.checked = tags ? !!tags.captioned : false;
    if (audioCb) audioCb.checked = tags ? !!tags.audioDescribed : false;

    document.getElementById('wo-desc-wysiwyg').innerHTML = item.desc || '';
    document.getElementById('wo-ticket-link').value = item.ticketLink || '';
    document.getElementById('wo-site-link').value = item.siteLink || '';
    document.getElementById('wo-submit-btn').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Overwrite Live Show';

    whatsonImages = [];
    if (item.image) whatsonImages.push({ base64: null, name: item.image, preview: `images/${item.image}` });
    renderImagePreviews('whatson');
    updateWhatsOnSeoPreview();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function enterEditTheatre(id) {
    const item = currentCache.theatres.find(t => t.id === id);
    if (!item) return;

    editMode = true;
    document.getElementById('edit-banner').style.display = 'flex';
    document.getElementById('edit-item-title').textContent = `Theatre: ${item.name}`;

    switchAdminTab('tab-theatres', document.querySelectorAll('.admin-nav-tabs button')[2]);
    document.getElementById('th-edit-id').value = item.id;
    document.getElementById('th-name').value = item.name || '';
    document.getElementById('th-location').value = item.location || '';
    document.getElementById('th-website').value = item.website || '';
    document.getElementById('th-access-wysiwyg').innerHTML = item.accessibility || '';
    document.getElementById('th-relaxed-wysiwyg').innerHTML = item.relaxed || '';
    document.getElementById('th-submit-btn').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Overwrite Live Theatre';

    theatreImages = [];
    if (item.image) theatreImages.push({ base64: null, name: item.image, preview: `images/${item.image}` });
    renderImagePreviews('theatre');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function enterEditNews(id) {
    const item = currentCache.news.find(n => n.id === id);
    if (!item) return;

    editMode = true;
    document.getElementById('edit-banner').style.display = 'flex';
    document.getElementById('edit-item-title').textContent = `News: ${item.title}`;

    switchAdminTab('tab-news', document.querySelectorAll('.admin-nav-tabs button')[3]);
    document.getElementById('news-edit-id').value = item.id;
    document.getElementById('news-title').value = item.title || '';
    document.getElementById('news-slug').value = normalizeHtmlSlug(item.slug, item.title, 'news.html');
    document.getElementById('news-category').value = item.category || 'Theatre News';
    document.getElementById('news-author').value = item.author || 'Katy Rose Meaney';
    document.getElementById('news-summary').value = item.summary || '';
    updateStandfirstCounter('news-summary', 'news-summary-counter');
    document.getElementById('news-body-wysiwyg').innerHTML = item.bodyHtml || '';
    document.getElementById('news-details-wysiwyg').innerHTML = item.detailsHtml || '';
    const isDraft = item.status === 'draft';
    document.getElementById('news-published').checked = !isDraft;
    document.getElementById('news-submit-btn').innerHTML = isDraft 
        ? '<i class="fa-solid fa-cloud-arrow-up"></i> Publish Live' 
        : '<i class="fa-solid fa-floppy-disk"></i> Overwrite Story';
    const newsDraftBtn = document.getElementById('news-draft-btn');
    if (newsDraftBtn) {
        newsDraftBtn.innerHTML = isDraft ? '<i class="fa-solid fa-file-pen"></i> Update Draft' : '<i class="fa-solid fa-file-pen"></i> Save as Draft';
    }

    newsImages = [];
    if (item.mainImage) newsImages.push({ base64: null, name: item.mainImage, preview: `images/${item.mainImage}` });
    if (item.galleryImages && Array.isArray(item.galleryImages)) {
        item.galleryImages.forEach(gImg => newsImages.push({ base64: null, name: gImg, preview: `images/${gImg}` }));
    }
    renderImagePreviews('news');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function enterEditDisneyland(id) {
    const item = currentCache.disneyland.find(d => d.id === id);
    if (!item) return;

    editMode = true;
    document.getElementById('edit-banner').style.display = 'flex';
    document.getElementById('edit-item-title').textContent = `DLP Attraction: ${item.name}`;

    const dlpTabBtn = Array.from(document.querySelectorAll('.admin-nav-tabs button')).find(b => b.getAttribute('onclick')?.includes('tab-disneyland'));
    switchAdminTab('tab-disneyland', dlpTabBtn);
    document.getElementById('dlp-edit-id').value = item.id;
    document.getElementById('dlp-name').value = item.name || '';
    document.getElementById('dlp-park').value = item.park || 'Disneyland Park';
    document.getElementById('dlp-land').value = item.land || '';
    document.getElementById('dlp-type').value = item.type || 'Ride';
    document.getElementById('dlp-height').value = item.minHeight || 'None';
    document.getElementById('dlp-speed').value = item.thrillLevel || 3;
    document.getElementById('dlp-fear').value = item.fearFactor || 3;
    document.getElementById('dlp-noise').value = item.noiseLevel || 3;
    document.getElementById('dlp-darkness').value = item.darkness || 3;
    document.getElementById('dlp-notes').value = item.sensoryNotes || '';
    document.getElementById('dlp-adhd').value = item.adhdTip || '';
    document.getElementById('dlp-submit-btn').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Overwrite Attraction Baseline';
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function enterEditGuide(id) {
    const item = (currentCache.guides || []).find(g => g.id === id);
    if (!item) return;

    editMode = true;
    document.getElementById('edit-banner').style.display = 'flex';
    document.getElementById('edit-item-title').textContent = `Family Guide: ${item.title}`;

    const guidesTabBtn = Array.from(document.querySelectorAll('.admin-nav-tabs button')).find(b => b.getAttribute('onclick')?.includes('tab-guides'));
    switchAdminTab('tab-guides', guidesTabBtn);

    document.getElementById('guide-edit-id').value = item.id;
    document.getElementById('guide-title').value = item.title || '';
    document.getElementById('guide-season').value = item.season || '';
    document.getElementById('guide-subtitle').value = item.subtitle || '';
    document.getElementById('guide-region').value = item.region || 'West Midlands & Surrounding Counties';
    document.getElementById('guide-page-count').value = item.pageCount || 16;
    document.getElementById('guide-standfirst').value = item.standfirst || '';
    document.getElementById('guide-highlights').value = Array.isArray(item.highlights) ? item.highlights.join('\n') : '';
    document.getElementById('guide-pdf-path').value = item.pdfFile || '';
    document.getElementById('guide-cover-filename').value = item.coverImage || '';
    document.getElementById('guide-extracted-text').value = item.extractedText || '';
    const linksArr = Array.isArray(item.extractedLinks) ? item.extractedLinks : [];
    document.getElementById('guide-extracted-links-json').value = JSON.stringify(linksArr);

    const badge = document.getElementById('guide-links-count-badge');
    if (badge) badge.textContent = `${linksArr.length} Embedded Links Indexed`;

    const isDraft = item.status === 'draft';
    const pubCb = document.getElementById('guide-published');
    if (pubCb) pubCb.checked = !isDraft;

    const submitBtn = document.getElementById('guide-submit-btn');
    if (submitBtn) {
        submitBtn.innerHTML = isDraft
            ? '<i class="fa-solid fa-cloud-arrow-up"></i> Publish Guide Live'
            : '<i class="fa-solid fa-floppy-disk"></i> Overwrite Family Guide';
    }

    guidePdfQueue = null;
    guidePagesQueue = [];
    guideCoverQueue = item.coverImage ? { name: item.coverImage, base64: null, preview: `images/${item.coverImage}` } : null;
    renderGuideCoverPreview();

    const pdfStatus = document.getElementById('guide-pdf-status');
    if (pdfStatus) pdfStatus.innerHTML = `<i class="fa-solid fa-circle-check"></i> Current PDF: <code>${item.pdfFile}</code>`;

    window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.enterEditGuide = enterEditGuide;

function cancelEditMode() {
    editMode = false;
    document.getElementById('edit-banner').style.display = 'none';
    document.querySelectorAll('form').forEach(f => f.reset());
    updateStandfirstCounter('rev-summary', 'rev-summary-counter');
    updateStandfirstCounter('news-summary', 'news-summary-counter');

    document.getElementById('rev-edit-id').value = '';
    document.getElementById('wo-edit-id').value = '';
    document.getElementById('th-edit-id').value = '';
    document.getElementById('news-edit-id').value = '';
    document.getElementById('dlp-edit-id').value = '';
    const guideEditId = document.getElementById('guide-edit-id');
    if (guideEditId) guideEditId.value = '';

    document.getElementById('rev-submit-btn').innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Save & Publish Live';
    const revDraftBtn = document.getElementById('rev-draft-btn');
    if (revDraftBtn) revDraftBtn.innerHTML = '<i class="fa-solid fa-file-pen"></i> Save as Draft';
    const revPubCb = document.getElementById('rev-published');
    if (revPubCb) revPubCb.checked = true;

    document.getElementById('wo-submit-btn').innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Save What\'s On Show';
    document.getElementById('th-submit-btn').innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Save Theatre Entry';
    
    document.getElementById('news-submit-btn').innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Publish News Story';
    const newsDraftBtn = document.getElementById('news-draft-btn');
    if (newsDraftBtn) newsDraftBtn.innerHTML = '<i class="fa-solid fa-file-pen"></i> Save as Draft';
    const newsPubCb = document.getElementById('news-published');
    if (newsPubCb) newsPubCb.checked = true;

    const guideSubmitBtn = document.getElementById('guide-submit-btn');
    if (guideSubmitBtn) guideSubmitBtn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Publish Family Guide';
    const guideDraftBtn = document.getElementById('guide-draft-btn');
    if (guideDraftBtn) guideDraftBtn.innerHTML = '<i class="fa-solid fa-file-pen"></i> Save as Draft';
    const guidePubCb = document.getElementById('guide-published');
    if (guidePubCb) guidePubCb.checked = true;

    document.getElementById('dlp-submit-btn').innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Save Disneyland Baseline';

    document.getElementById('wysiwyg-content').innerHTML = '';
    document.getElementById('rev-tips-wysiwyg').innerHTML = '';
    document.getElementById('wo-desc-wysiwyg').innerHTML = '';
    document.getElementById('th-access-wysiwyg').innerHTML = '';
    document.getElementById('th-relaxed-wysiwyg').innerHTML = '';
    document.getElementById('news-body-wysiwyg').innerHTML = '';
    document.getElementById('news-details-wysiwyg').innerHTML = '';

    reviewImages = [];
    theatreImages = [];
    whatsonImages = [];
    newsImages = [];
    guidePdfQueue = null;
    guideCoverQueue = null;
    guidePagesQueue = [];
    renderImagePreviews('review');
    renderImagePreviews('theatre');
    renderImagePreviews('whatson');
    renderImagePreviews('news');
    renderGuideCoverPreview();

    const pdfStatus = document.getElementById('guide-pdf-status');
    if (pdfStatus) pdfStatus.innerHTML = '';
    const linksBadge = document.getElementById('guide-links-count-badge');
    if (linksBadge) linksBadge.textContent = '0 Embedded Links Indexed';

    // Reset What's On specific tags & SEO preview
    ['wo-tag-relaxed', 'wo-tag-bsl', 'wo-tag-captioned', 'wo-tag-audio', 'wo-is-touring'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.checked = false;
    });
    whatsOnStartDateManual = false;
    const woStartEl = document.getElementById('wo-start-date');
    if (woStartEl) woStartEl.value = '';
    updateWhatsOnSeoPreview();
}

/* --- 5. Publishing Handlers & Draft Architecture --- */
function handlePublishCheckboxToggle(type, isChecked) {
    if (type === 'review') {
        const submitBtn = document.getElementById('rev-submit-btn');
        const draftBtn = document.getElementById('rev-draft-btn');
        const isEditing = !!document.getElementById('rev-edit-id').value;
        if (isChecked) {
            submitBtn.innerHTML = isEditing ? '<i class="fa-solid fa-floppy-disk"></i> Overwrite Review' : '<i class="fa-solid fa-cloud-arrow-up"></i> Save & Publish Live';
            if (draftBtn) draftBtn.innerHTML = '<i class="fa-solid fa-file-pen"></i> Save as Draft';
        } else {
            submitBtn.innerHTML = '<i class="fa-solid fa-file-pen"></i> Save as Draft';
            if (draftBtn) draftBtn.innerHTML = '<i class="fa-solid fa-file-pen"></i> Save as Draft';
        }
    } else if (type === 'news') {
        const submitBtn = document.getElementById('news-submit-btn');
        const draftBtn = document.getElementById('news-draft-btn');
        const isEditing = !!document.getElementById('news-edit-id').value;
        if (isChecked) {
            submitBtn.innerHTML = isEditing ? '<i class="fa-solid fa-floppy-disk"></i> Overwrite Story' : '<i class="fa-solid fa-cloud-arrow-up"></i> Publish News Story';
            if (draftBtn) draftBtn.innerHTML = '<i class="fa-solid fa-file-pen"></i> Save as Draft';
        } else {
            submitBtn.innerHTML = '<i class="fa-solid fa-file-pen"></i> Save as Draft';
            if (draftBtn) draftBtn.innerHTML = '<i class="fa-solid fa-file-pen"></i> Save as Draft';
        }
    } else if (type === 'guide') {
        const submitBtn = document.getElementById('guide-submit-btn');
        const draftBtn = document.getElementById('guide-draft-btn');
        const isEditing = !!document.getElementById('guide-edit-id')?.value;
        if (submitBtn) {
            if (isChecked) {
                submitBtn.innerHTML = isEditing ? '<i class="fa-solid fa-floppy-disk"></i> Overwrite Family Guide' : '<i class="fa-solid fa-cloud-arrow-up"></i> Publish Family Guide';
                if (draftBtn) draftBtn.innerHTML = '<i class="fa-solid fa-file-pen"></i> Save as Draft';
            } else {
                submitBtn.innerHTML = '<i class="fa-solid fa-file-pen"></i> Save as Draft';
                if (draftBtn) draftBtn.innerHTML = '<i class="fa-solid fa-file-pen"></i> Save as Draft';
            }
        }
    }
}

async function saveReviewAsDraft() {
    const pubCb = document.getElementById('rev-published');
    if (pubCb) pubCb.checked = false;
    handlePublishCheckboxToggle('review', false);
    const title = document.getElementById('rev-title').value.trim();
    if (!title) {
        showToast('⚠️ Please enter a show title before saving as draft.', 'status-error');
        document.getElementById('rev-title').focus();
        return;
    }
    const slugInput = document.getElementById('rev-slug');
    if (!slugInput.value.trim()) {
        syncReviewSlug();
    }
    await handleReviewSubmit(true);
}

async function saveNewsAsDraft() {
    const pubCb = document.getElementById('news-published');
    if (pubCb) pubCb.checked = false;
    handlePublishCheckboxToggle('news', false);
    const title = document.getElementById('news-title').value.trim();
    if (!title) {
        showToast('⚠️ Please enter a headline before saving as draft.', 'status-error');
        document.getElementById('news-title').focus();
        return;
    }
    const slugInput = document.getElementById('news-slug');
    if (!slugInput.value.trim()) {
        syncNewsSlug();
    }
    await handleNewsSubmit(true);
}

async function handleReviewSubmit(forceDraft = false) {
    const creds = getCredentials();
    if (!creds) return;

    const title = document.getElementById('rev-title').value.trim();
    if (!title) {
        showToast('⚠️ Please enter a show title.', 'status-error');
        document.getElementById('rev-title').focus();
        return;
    }
    const slugInput = document.getElementById('rev-slug');
    if (!slugInput.value.trim()) {
        syncReviewMeta();
    }
    const slug = normalizeHtmlSlug(slugInput.value, title, 'review.html');
    slugInput.value = slug;
    const editId = document.getElementById('rev-edit-id').value;
    const isPublished = forceDraft ? false : document.getElementById('rev-published').checked;
    const nowIso = new Date().toISOString();

    showToast(isPublished ? '⏳ Uploading images and compiling live review...' : '⏳ Saving review draft...', 'status-loading');

    try {
        for (let item of reviewImages) {
            if (item.base64) {
                await commitGitHubFile(creds.owner, creds.repo, creds.token, `images/${item.name}`, item.base64, `Upload image: ${item.name}`);
            }
        }

        const reviews = await fetchJsonFile(creds.owner, creds.repo, creds.token, 'data/reviews.json');
        const existingItem = editId ? reviews.find(r => r.id === editId) : null;
        const previousSlug = existingItem?.slug || '';
        
        const primaryImage = reviewImages.length > 0 ? reviewImages[0].name : (existingItem?.mainImage || 'placeholder.webp');
        const carouselImages = [...new Set(reviewImages.slice(1).map(img => img.name).filter(name => name && name !== primaryImage))];
        const tipsHtmlContent = document.getElementById('rev-tips-wysiwyg') ? document.getElementById('rev-tips-wysiwyg').innerHTML : '';
        const revCampaign = slugifyForUtm(slug || title, 'show-review');

        const reviewEntry = {
            id: editId || 'rev_' + Date.now(),
            title,
            slug,
            subtitle: document.getElementById('rev-subtitle').value.trim(),
            rating: parseFloat(document.getElementById('rev-rating').value) || 5.0,
            age: document.getElementById('rev-age').value.trim() || 'All Ages',
            tags: {
                adhd: document.getElementById('tag-adhd').checked,
                sensory: document.getElementById('tag-sensory').checked,
                mature: document.getElementById('tag-mature').checked
            },
            mainImage: primaryImage,
            galleryImages: carouselImages,
            altText: document.getElementById('rev-image-alt').value.trim() || title,
            summary: document.getElementById('rev-summary').value.trim(),
            bodyHtml: sanitizeEditorHtml(document.getElementById('wysiwyg-content').innerHTML, { medium: 'editorial', campaign: revCampaign, content: 'show-review' }),
            tipsHtml: sanitizeEditorHtml(tipsHtmlContent, { medium: 'editorial', campaign: revCampaign, content: 'sensory-tips' }),
            order: existingItem && existingItem.order !== undefined ? existingItem.order : 1,
            rank: existingItem ? (Number(existingItem.rank) || 1) : 1,
            status: isPublished ? 'published' : 'draft',
            dateDrafted: existingItem?.dateDrafted || nowIso,
            dateModified: nowIso,
            ...(existingItem?.startDate ? { startDate: existingItem.startDate } : {}),
            ...(existingItem?.endDate ? { endDate: existingItem.endDate } : {}),
            ...(existingItem?.venue ? { venue: existingItem.venue } : {})
        };

        const updatedReviews = editId ? reviews.map(r => r.id === editId ? reviewEntry : r) : [reviewEntry, ...reviews];
        
        // Re-calculate ranks and orders:
        // Published items receive consecutive ranks 1, 2, 3...
        // Draft items receive ranks 1000+ so they never displace published ranks 1 or 2!
        let publishedRank = 1;
        let draftRank = 1000;
        updatedReviews.forEach((r, idx) => {
            r.order = idx + 1;
            if (r.status === 'published') {
                r.rank = publishedRank++;
            } else {
                r.rank = draftRank++;
            }
        });

        await commitGitHubFile(creds.owner, creds.repo, creds.token, 'data/reviews.json', btoa(unescape(encodeURIComponent(JSON.stringify(updatedReviews, null, 2)))), `Update reviews (${title})`);

        const pageHtml = buildFullReviewPageHtml(reviewEntry, updatedReviews);
        await commitGitHubFile(creds.owner, creds.repo, creds.token, slug, btoa(unescape(encodeURIComponent(pageHtml))), `Publish review page: ${title}`);

        if (previousSlug && previousSlug !== slug) {
            await deleteGitHubFile(creds.owner, creds.repo, creds.token, previousSlug, `Remove old review slug file: ${previousSlug}`).catch(() => {});
        }

        await syncRepositorySitemap(creds, { reviews: updatedReviews });

        showToast(isPublished ? `🎉 Successfully published "${title}" live & updated sitemap.xml!` : `💾 Saved draft for "${title}"! (Hidden from live site & sitemap)`, 'status-success');
        cancelEditMode();
        loadManagementDashboard();
    } catch (err) {
        showToast(`❌ Error: ${err.message}`, 'status-error');
    }
}

async function handleNewsSubmit(forceDraft = false) {
    const creds = getCredentials();
    if (!creds) return;

    const editId = document.getElementById('news-edit-id').value;
    const title = document.getElementById('news-title').value.trim();
    if (!title) {
        showToast('⚠️ Please enter a headline.', 'status-error');
        document.getElementById('news-title').focus();
        return;
    }
    const slugInput = document.getElementById('news-slug');
    if (!slugInput.value.trim()) {
        syncNewsSlug();
    }
    const slug = normalizeHtmlSlug(slugInput.value, title, 'news.html');
    slugInput.value = slug;
    const isPublished = forceDraft ? false : document.getElementById('news-published').checked;
    const nowIso = new Date().toISOString();

    showToast(isPublished ? '⏳ Uploading images and compiling news article...' : '⏳ Saving news story draft...', 'status-loading');
    try {
        for (let item of newsImages) {
            if (item.base64) {
                await commitGitHubFile(creds.owner, creds.repo, creds.token, `images/${item.name}`, item.base64, `Upload news image: ${item.name}`);
            }
        }

        const newsList = await fetchJsonFile(creds.owner, creds.repo, creds.token, 'data/news.json');
        const existing = editId ? newsList.find(n => n.id === editId) : null;
        const previousSlug = existing?.slug || '';

        const primaryImage = newsImages.length > 0 ? newsImages[0].name : (existing?.mainImage || 'news-default.webp');
        const carouselImages = [...new Set(newsImages.slice(1).map(img => img.name).filter(name => name && name !== primaryImage))];

        // Date logic:
        // On news stories the date shown on the HTML should be the date that it's published, not the draft date.
        // This is updated based on when it's published for the first time, as opposed to when it was drafted.
        let finalDatePublished = null;
        if (isPublished) {
            const wasAlreadyPublished = existing && existing.status === 'published' && existing.datePublished;
            if (wasAlreadyPublished) {
                finalDatePublished = existing.datePublished;
            } else {
                finalDatePublished = nowIso; // First time published live!
            }
        } else {
            // Draft status - datePublished remains null
            finalDatePublished = null;
        }

        const newsCampaign = slugifyForUtm(slug || title, 'midlands-theatre-news');

        const entry = {
            id: editId || 'news_' + Date.now(),
            title,
            slug,
            category: document.getElementById('news-category').value.trim() || 'Theatre News',
            author: document.getElementById('news-author').value.trim() || 'Katy Rose Meaney',
            summary: document.getElementById('news-summary').value.trim(),
            bodyHtml: sanitizeEditorHtml(document.getElementById('news-body-wysiwyg').innerHTML, { medium: 'editorial', campaign: newsCampaign, content: 'news-story' }),
            detailsHtml: sanitizeEditorHtml(document.getElementById('news-details-wysiwyg').innerHTML, { medium: 'editorial', campaign: newsCampaign, content: 'need-to-know' }),
            mainImage: primaryImage,
            galleryImages: carouselImages,
            dateDrafted: existing?.dateDrafted || (existing ? existing.datePublished : null) || nowIso,
            datePublished: finalDatePublished,
            dateModified: nowIso,
            status: isPublished ? 'published' : 'draft',
            order: existing && existing.order !== undefined ? existing.order : 1,
            rank: existing ? (Number(existing.rank) || 1) : 1
        };

        const updated = editId ? newsList.map(n => n.id === editId ? entry : n) : [entry, ...newsList];

        // Re-calculate ranks and orders:
        let publishedRank = 1;
        let draftRank = 1000;
        updated.forEach((n, idx) => {
            n.order = idx + 1;
            if (n.status === 'published') {
                n.rank = publishedRank++;
            } else {
                n.rank = draftRank++;
            }
        });

        await commitGitHubFile(creds.owner, creds.repo, creds.token, 'data/news.json', btoa(unescape(encodeURIComponent(JSON.stringify(updated, null, 2)))), `Save news story: ${title}`);
        
        const pageHtml = buildFullNewsPageHtml(entry, updated);
        await commitGitHubFile(creds.owner, creds.repo, creds.token, slug, btoa(unescape(encodeURIComponent(pageHtml))), `Publish news page: ${title}`);

        if (previousSlug && previousSlug !== slug) {
            await deleteGitHubFile(creds.owner, creds.repo, creds.token, previousSlug, `Remove old news slug file: ${previousSlug}`).catch(() => {});
        }

        await syncRepositorySitemap(creds, { news: updated });

        showToast(isPublished ? `🎉 News story published live & sitemap.xml updated!` : `💾 Saved news story as draft! (Hidden from live site & sitemap)`, 'status-success');
        cancelEditMode();
        loadManagementDashboard();
    } catch (err) {
        showToast(`❌ News error: ${err.message}`, 'status-error');
    }
}

async function handleWhatsOnSubmit() {
    const creds = getCredentials();
    if (!creds) return;

    const editId = document.getElementById('wo-edit-id').value;
    const title = document.getElementById('wo-title').value.trim();

    showToast('⏳ Saving What\'s On show...', 'status-loading');
    try {
        for (let item of whatsonImages) {
            if (item.base64) {
                await commitGitHubFile(creds.owner, creds.repo, creds.token, `images/${item.name}`, item.base64, `Upload show image: ${item.name}`);
            }
        }

        const shows = await fetchJsonFile(creds.owner, creds.repo, creds.token, 'data/whatson.json');
        const primaryImage = whatsonImages.length > 0 ? whatsonImages[0].name : (editId ? shows.find(w => w.id === editId)?.image || 'show-default.webp' : 'show-default.webp');

        const relaxedChecked = document.getElementById('wo-tag-relaxed')?.checked || false;
        const bslChecked = document.getElementById('wo-tag-bsl')?.checked || false;
        const capChecked = document.getElementById('wo-tag-captioned')?.checked || false;
        const audioChecked = document.getElementById('wo-tag-audio')?.checked || false;

        const datesVal = document.getElementById('wo-dates').value.trim();
        const expiryVal = document.getElementById('wo-expiry').value;
        const startInputVal = document.getElementById('wo-start-date')?.value || '';
        const resolvedDates = parseWhatsOnIsoDates({ dates: datesVal, startDate: startInputVal, expiryDate: expiryVal });

        const entry = {
            id: editId || 'wo_' + Date.now(),
            title,
            venue: document.getElementById('wo-venue').value.trim(),
            region: document.getElementById('wo-region').value.trim() || 'West Midlands',
            dates: datesVal,
            startDate: startInputVal || resolvedDates.startDate,
            expiryDate: expiryVal,
            runtime: document.getElementById('wo-runtime').value.trim(),
            age: document.getElementById('wo-age').value.trim() || 'Ages 4+',
            category: document.getElementById('wo-category').value,
            isTouring: document.getElementById('wo-is-touring').checked,
            tags: {
                relaxed: relaxedChecked,
                bsl: bslChecked,
                captioned: capChecked,
                audioDescribed: audioChecked
            },
            image: primaryImage,
            desc: sanitizeEditorHtml(document.getElementById('wo-desc-wysiwyg').innerHTML, { medium: 'referral', campaign: slugifyForUtm(title, 'whats-on'), content: 'show-listing' }),
            ticketLink: appendAutoUtmToUrl(document.getElementById('wo-ticket-link').value.trim(), { medium: 'referral', campaign: slugifyForUtm(title, 'whats-on'), content: 'ticket-link' }),
            siteLink: appendAutoUtmToUrl(document.getElementById('wo-site-link').value.trim(), { medium: 'referral', campaign: slugifyForUtm(title, 'whats-on'), content: 'venue-website' }),
            rank: editId ? (shows.find(w => w.id === editId)?.rank || 1) : shows.length + 1
        };

        const updated = editId ? shows.map(w => w.id === editId ? entry : w) : [...shows, entry];
        updated.forEach((w, idx) => w.rank = idx + 1);

        currentCache.whatson = updated;
        renderDraggableTable('whatson', 'manage-whatson-table-container', currentCache.whatson);

        await commitGitHubFile(creds.owner, creds.repo, creds.token, 'data/whatson.json', btoa(unescape(encodeURIComponent(JSON.stringify(updated, null, 2)))), `Save What's On: ${title}`);
        await syncWhatsOnStaticPage(creds, updated);
        await syncRepositorySitemap(creds);
        showToast(`✅ Saved "${title}" & synced What's On Event schema!`, 'status-success');
        cancelEditMode();
        loadManagementDashboard();
    } catch (err) {
        showToast(`❌ Error: ${err.message}`, 'status-error');
    }
}

async function ensureLocalImageUploadedToGitHub(owner, repo, token, imageName) {
    if (!imageName) return;
    const path = `images/${imageName}`;
    const url = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
    try {
        const checkRes = await fetch(`${url}?_cb=${Date.now()}`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Accept': 'application/vnd.github.v3+json'
            }
        });
        if (checkRes.ok) return; // Already exists in GitHub repo
    } catch (e) {}

    // Fetch from local workspace and upload to GitHub
    const localRes = await fetch(`images/${imageName}?_cb=${Date.now()}`);
    if (!localRes.ok) return;
    const blob = await localRes.blob();
    const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result || '').toString().split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
    if (base64) {
        await commitGitHubFile(owner, repo, token, path, base64, `Upload theatre photo: ${imageName}`);
    }
}

async function handleTheatreSubmit() {
    const creds = getCredentials();
    if (!creds) return;

    const editId = document.getElementById('th-edit-id').value;
    const name = document.getElementById('th-name').value.trim();

    showToast('⏳ Saving Theatre Guide & syncing venue photo...', 'status-loading');
    try {
        for (let item of theatreImages) {
            if (item.base64) {
                await commitGitHubFile(creds.owner, creds.repo, creds.token, `images/${item.name}`, item.base64, `Upload theatre photo: ${item.name}`);
            } else if (item.name) {
                await ensureLocalImageUploadedToGitHub(creds.owner, creds.repo, creds.token, item.name);
            }
        }

        const theatres = (currentCache.theatres && currentCache.theatres.length > 0)
            ? [...currentCache.theatres]
            : await fetchJsonFile(creds.owner, creds.repo, creds.token, 'data/theatres.json');
        const primaryImage = theatreImages.length > 0 ? theatreImages[0].name : (editId ? theatres.find(t => t.id === editId)?.image || 'birmingham-hippodrome.webp' : 'birmingham-hippodrome.webp');

        const entry = {
            id: editId || 'th_' + Date.now(),
            name,
            location: document.getElementById('th-location').value.trim(),
            image: primaryImage,
            website: appendAutoUtmToUrl(document.getElementById('th-website').value.trim(), { medium: 'referral', campaign: slugifyForUtm(name, 'theatre-guide'), content: 'theatre-directory' }),
            accessibility: sanitizeEditorHtml(document.getElementById('th-access-wysiwyg').innerHTML, { medium: 'referral', campaign: slugifyForUtm(name, 'theatre-guide'), content: 'theatre-accessibility' }),
            relaxed: sanitizeEditorHtml(document.getElementById('th-relaxed-wysiwyg').innerHTML, { medium: 'referral', campaign: slugifyForUtm(name, 'theatre-guide'), content: 'theatre-relaxed' }),
            rank: editId ? (theatres.find(t => t.id === editId)?.rank || 1) : theatres.length + 1
        };

        const updatedTheatres = editId ? theatres.map(t => t.id === editId ? entry : t) : [...theatres, entry];
        updatedTheatres.forEach((t, idx) => t.rank = idx + 1);
        currentCache.theatres = updatedTheatres;

        await commitGitHubFile(creds.owner, creds.repo, creds.token, 'data/theatres.json', btoa(unescape(encodeURIComponent(JSON.stringify(updatedTheatres, null, 2)))), `Save theatre: ${name}`);
        showToast(`✅ Successfully saved "${name}"!`, 'status-success');
        cancelEditMode();
        loadManagementDashboard();
    } catch (err) {
        showToast(`❌ Error: ${err.message}`, 'status-error');
    }
}

async function syncLocalTheatresToGitHub() {
    const creds = getCredentials();
    if (!creds) return;

    const btn = document.getElementById('btn-sync-theatres-gh');
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Syncing Photos & Data...';
    }

    showToast('⏳ Uploading venue photos and syncing Theatre Guide to GitHub...', 'status-loading');
    try {
        const list = (currentCache.theatres && currentCache.theatres.length > 0)
            ? [...currentCache.theatres]
            : await (await fetch(`data/theatres.json?_cb=${Date.now()}`, { cache: 'no-store' })).json();

        list.forEach((t, idx) => t.rank = idx + 1);

        for (const t of list) {
            if (t.image) {
                await ensureLocalImageUploadedToGitHub(creds.owner, creds.repo, creds.token, t.image);
            }
        }

        await commitGitHubFile(
            creds.owner,
            creds.repo,
            creds.token,
            'data/theatres.json',
            btoa(unescape(encodeURIComponent(JSON.stringify(list, null, 2)))),
            `Sync full Theatre Guide (${list.length} venues) & photos`
        );

        showToast(`✅ Synced all ${list.length} venues & photos to GitHub!`, 'status-success');
        loadManagementDashboard();
    } catch (err) {
        showToast(`❌ GitHub Sync Error: ${err.message}`, 'status-error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = origHtml;
        }
    }
}
window.syncLocalTheatresToGitHub = syncLocalTheatresToGitHub;

async function handleDisneylandSubmit() {
    const creds = getCredentials();
    if (!creds) return;

    const editId = document.getElementById('dlp-edit-id').value;
    const name = document.getElementById('dlp-name').value.trim();
    const idSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/(^_|_$)+/g, '');

    showToast('⏳ Updating Disneyland baseline...', 'status-loading');
    try {
        const attractions = await fetchJsonFile(creds.owner, creds.repo, creds.token, 'data/disneyland.json');
        
        const entry = {
            id: editId || `dlp_${idSlug}`,
            name,
            park: document.getElementById('dlp-park').value,
            land: document.getElementById('dlp-land').value.trim(),
            type: document.getElementById('dlp-type').value,
            minHeight: document.getElementById('dlp-height').value.trim() || 'None',
            thrillLevel: parseInt(document.getElementById('dlp-speed').value, 10) || 3,
            fearFactor: parseInt(document.getElementById('dlp-fear').value, 10) || 3,
            noiseLevel: parseInt(document.getElementById('dlp-noise').value, 10) || 3,
            darkness: parseInt(document.getElementById('dlp-darkness').value, 10) || 3,
            sensoryNotes: document.getElementById('dlp-notes').value.trim(),
            adhdTip: document.getElementById('dlp-adhd').value.trim()
        };

        const updated = editId ? attractions.map(d => d.id === editId ? entry : d) : [...attractions, entry];

        await commitGitHubFile(creds.owner, creds.repo, creds.token, 'data/disneyland.json', btoa(unescape(encodeURIComponent(JSON.stringify(updated, null, 2)))), `Update Disneyland: ${name}`);
        showToast(`✅ Attraction "${name}" saved!`, 'status-success');
        cancelEditMode();
        loadManagementDashboard();
    } catch (err) {
        showToast(`❌ DLP Error: ${err.message}`, 'status-error');
    }
}

/* --- 5B. Family Guides Publisher & Automated PDF.js Cover / SEO Extractor --- */
function syncGuidePaths() {
    if (editMode) return;
    const title = (document.getElementById('guide-title')?.value || '').trim();
    if (!title) return;
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const pdfInput = document.getElementById('guide-pdf-path');
    const coverInput = document.getElementById('guide-cover-filename');
    if (pdfInput && !guidePdfQueue) {
        pdfInput.value = `guides/${slug}.pdf`;
    }
    if (coverInput && !guideCoverQueue) {
        coverInput.value = `${slug}-cover.webp`;
    }
}
window.syncGuidePaths = syncGuidePaths;

function renderGuideCoverPreview() {
    const box = document.getElementById('guide-cover-preview-box');
    if (!box) return;
    if (!guideCoverQueue || !guideCoverQueue.preview) {
        box.innerHTML = '';
        return;
    }
    box.innerHTML = `
        <div class="img-item">
            <div style="display:flex; align-items:center; gap:12px;">
                <img src="${guideCoverQueue.preview}" alt="Guide Cover Preview" style="width:48px; height:68px; object-fit:cover; border-radius:4px; border:1px solid #cbd5e1;">
                <div>
                    <strong style="font-size:0.84rem; display:block;">${guideCoverQueue.name}</strong>
                    <span class="img-queue-badge badge-main-img">A4 WebP Cover Ready</span>
                </div>
            </div>
        </div>
    `;
}

async function handleGuideCoverSelection(files) {
    if (!files || files.length === 0) return;
    const file = files[0];
    const titleVal = (document.getElementById('guide-title')?.value || file.name.replace(/\.[^.]+$/, '')).trim();
    const slug = titleVal.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'family-guide';
    const fileName = `${slug}-cover.webp`;

    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const MAX_WIDTH = 1200;
            let width = img.width;
            let height = img.height;
            if (width > MAX_WIDTH) {
                height *= MAX_WIDTH / width;
                width = MAX_WIDTH;
            }
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            const dataUrl = canvas.toDataURL('image/webp', 0.88);
            const base64 = dataUrl.split(',')[1];
            guideCoverQueue = { name: fileName, base64, preview: dataUrl };
            const coverInput = document.getElementById('guide-cover-filename');
            if (coverInput) coverInput.value = fileName;
            renderGuideCoverPreview();
            showToast('🖼️ Custom cover converted to WebP!', 'status-success');
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}
window.handleGuideCoverSelection = handleGuideCoverSelection;

async function handleGuidePdfSelection(files) {
    if (!files || files.length === 0) return;
    const file = files[0];
    const statusEl = document.getElementById('guide-pdf-status');
    if (statusEl) statusEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Reading PDF, rendering WebP magazine pages &amp; extracting SEO text/clickable links...`;

    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
    const pdfPath = `guides/${cleanName}`;
    const pdfPathInput = document.getElementById('guide-pdf-path');
    if (pdfPathInput) pdfPathInput.value = pdfPath;

    // Read base64 for GitHub commit
    const base64 = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve((r.result || '').toString().split(',')[1]);
        r.onerror = reject;
        r.readAsDataURL(file);
    });

    guidePdfQueue = { name: cleanName, path: pdfPath, base64 };
    guidePagesQueue = [];

    // Use PDF.js to auto-render all pages to WebP (.webp) + Page 1 cover and extract all text + percentage link hotspots
    if (window.pdfjsLib) {
        try {
            const arrayBuffer = await file.arrayBuffer();
            const pdfDoc = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            const numPages = pdfDoc.numPages;

            const pageCountInput = document.getElementById('guide-page-count');
            if (pageCountInput) pageCountInput.value = numPages;

            const allPageTexts = [];
            const extractedLinks = [];
            const seenUrls = new Set();
            const renderedPages = [];

            for (let p = 1; p <= numPages; p++) {
                if (statusEl) {
                    statusEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Converting PDF page ${p} of ${numPages} into instant-loading WebP...`;
                }
                const page = await pdfDoc.getPage(p);
                const baseVp = page.getViewport({ scale: 1.0 });
                const targetScale = 1720 / baseVp.width;
                const vp = page.getViewport({ scale: targetScale });
                const canvas = document.createElement('canvas');
                canvas.width = 1720;
                canvas.height = Math.round(vp.height);
                const ctx = canvas.getContext('2d');
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                await page.render({ canvasContext: ctx, viewport: vp }).promise;

                // If Page 1, also populate cover image queue (unless custom cover already queued)
                if (p === 1) {
                    const coverDataUrl = canvas.toDataURL('image/webp', 0.92);
                    const coverBase64 = coverDataUrl.split(',')[1];
                    const coverSlug = cleanName.replace(/\.pdf$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
                    const coverFileName = `${coverSlug}-cover.webp`;
                    guideCoverQueue = { name: coverFileName, base64: coverBase64, preview: coverDataUrl };
                    const coverInput = document.getElementById('guide-cover-filename');
                    if (coverInput) coverInput.value = coverFileName;
                    renderGuideCoverPreview();
                }

                const pageDataUrl = canvas.toDataURL('image/webp', 0.92);
                const pageBase64 = pageDataUrl.split(',')[1];

                const textContent = await page.getTextContent();
                const pageText = textContent.items.map(item => item.str).join(' ').replace(/\s+/g, ' ').trim();
                if (pageText) {
                    allPageTexts.push(`[Page ${p}] ${pageText}`);
                }

                const annotations = await page.getAnnotations();
                const pageHotspots = [];
                annotations.forEach(annot => {
                    const url = annot.url || annot.unsafeUrl;
                    if (annot.subtype === 'Link' && url && Array.isArray(annot.rect) && annot.rect.length === 4) {
                        let label = url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
                        try {
                            const u = new URL(url);
                            const utmContent = u.searchParams.get('utm_content') || u.searchParams.get('utm_campaign');
                            if (utmContent) {
                                label = `${u.hostname.replace(/^www\./, '')} (${utmContent.replace(/_/g, ' ')})`;
                            }
                        } catch (e) {}

                        const rect = vp.convertToViewportRectangle(annot.rect);
                        const x1 = Math.min(rect[0], rect[2]);
                        const y1 = Math.min(rect[1], rect[3]);
                        const x2 = Math.max(rect[0], rect[2]);
                        const y2 = Math.max(rect[1], rect[3]);

                        const leftPct = Math.max(0, Math.min(100, (x1 / vp.width) * 100));
                        const topPct = Math.max(0, Math.min(100, (y1 / vp.height) * 100));
                        const widthPct = Math.max(0.5, Math.min(100 - leftPct, ((x2 - x1) / vp.width) * 100));
                        const heightPct = Math.max(0.5, Math.min(100 - topPct, ((y2 - y1) / vp.height) * 100));

                        pageHotspots.push({
                            url,
                            label,
                            leftPct: Number(leftPct.toFixed(3)),
                            topPct: Number(topPct.toFixed(3)),
                            widthPct: Number(widthPct.toFixed(3)),
                            heightPct: Number(heightPct.toFixed(3))
                        });

                        if (!seenUrls.has(url)) {
                            seenUrls.add(url);
                            extractedLinks.push({ page: p, label, url });
                        }
                    }
                });

                renderedPages.push({
                    page: p,
                    base64: pageBase64,
                    width: Math.round(baseVp.width),
                    height: Math.round(baseVp.height),
                    text: pageText,
                    links: pageHotspots
                });
            }

            guidePagesQueue = renderedPages;

            const textArea = document.getElementById('guide-extracted-text');
            if (textArea) textArea.value = allPageTexts.join('\n\n');

            const linksInput = document.getElementById('guide-extracted-links-json');
            if (linksInput) linksInput.value = JSON.stringify(extractedLinks);

            const badge = document.getElementById('guide-links-count-badge');
            if (badge) badge.textContent = `${extractedLinks.length} Embedded Links Indexed`;

            if (statusEl) {
                statusEl.innerHTML = `<i class="fa-solid fa-circle-check"></i> Pre-rendered ${numPages} WebP magazine pages, cover art &amp; ${extractedLinks.length} clickable link hotspots!`;
            }
            showToast(`✅ Converted ${numPages} pages to WebP & extracted ${extractedLinks.length} links!`, 'status-success');
        } catch (err) {
            console.warn('PDF.js auto-extraction warning:', err);
            if (statusEl) statusEl.innerHTML = `<i class="fa-solid fa-circle-check"></i> PDF queued (${cleanName}). Ready to upload.`;
        }
    }
}
window.handleGuidePdfSelection = handleGuidePdfSelection;

async function saveGuideAsDraft() {
    const pubCb = document.getElementById('guide-published');
    if (pubCb) pubCb.checked = false;
    handlePublishCheckboxToggle('guide', false);
    const title = (document.getElementById('guide-title')?.value || '').trim();
    if (!title) {
        showToast('⚠️ Please enter a Guide Title before saving as draft.', 'status-error');
        document.getElementById('guide-title')?.focus();
        return;
    }
    await handleGuideSubmit(true);
}
window.saveGuideAsDraft = saveGuideAsDraft;

async function handleGuideSubmit(forceDraft = false) {
    const creds = getCredentials();
    if (!creds) return;

    const editId = document.getElementById('guide-edit-id').value;
    const title = document.getElementById('guide-title').value.trim();
    const subtitle = document.getElementById('guide-subtitle').value.trim();
    const season = document.getElementById('guide-season').value.trim() || 'Seasonal Edition';
    const region = document.getElementById('guide-region').value.trim() || 'West Midlands';
    let pageCount = parseInt(document.getElementById('guide-page-count').value, 10) || 16;
    const standfirst = document.getElementById('guide-standfirst').value.trim();
    const highlightsRaw = document.getElementById('guide-highlights').value.trim();
    const highlights = highlightsRaw ? highlightsRaw.split('\n').map(s => s.trim()).filter(Boolean) : [];
    const pdfFile = document.getElementById('guide-pdf-path').value.trim();
    const coverImage = document.getElementById('guide-cover-filename').value.trim();
    const extractedText = document.getElementById('guide-extracted-text').value.trim();
    let extractedLinks = [];
    try {
        extractedLinks = JSON.parse(document.getElementById('guide-extracted-links-json').value || '[]');
    } catch (e) {
        extractedLinks = [];
    }

    const isPublished = forceDraft ? false : document.getElementById('guide-published').checked;
    const nowIso = new Date().toISOString();
    const todayIso = nowIso.split('T')[0];

    showToast(isPublished ? '⏳ Publishing Family Guide, WebP pages & standalone HTML page...' : '⏳ Saving Family Guide draft...', 'status-loading');

    try {
        const guides = await fetchJsonFile(creds.owner, creds.repo, creds.token, 'data/guides.json');
        const existing = editId ? guides.find(g => g.id === editId) : null;

        const slugBase = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'family-guide';
        const htmlSlug = `${slugBase}.html`;
        const slugId = 'guide_' + title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/(^_|_$)/g, '');

        // Upload new PDF if queued
        if (guidePdfQueue && guidePdfQueue.base64) {
            showToast(`⏳ Uploading PDF (${pdfFile})...`, 'status-loading');
            await commitGitHubFile(creds.owner, creds.repo, creds.token, pdfFile, guidePdfQueue.base64, `Upload Family Guide PDF: ${pdfFile}`);
        }

        // Upload new Cover WebP if queued
        if (guideCoverQueue && guideCoverQueue.base64) {
            showToast(`⏳ Uploading cover art (${coverImage})...`, 'status-loading');
            await commitGitHubFile(creds.owner, creds.repo, creds.token, `images/${coverImage}`, guideCoverQueue.base64, `Upload Family Guide Cover: ${coverImage}`);
        }

        let pageImages = existing?.pageImages ? [...existing.pageImages] : [];
        let pageData = existing?.pageData ? [...existing.pageData] : [];

        // If a new/revised PDF was selected, upload all 1..N WebP page images & replace manifest
        if (Array.isArray(guidePagesQueue) && guidePagesQueue.length > 0) {
            pageCount = guidePagesQueue.length;
            pageImages = [];
            pageData = [];

            for (let i = 0; i < guidePagesQueue.length; i++) {
                const pg = guidePagesQueue[i];
                const imgPath = `images/guides/${slugBase}-page-${pg.page}.webp`;
                showToast(`⏳ Uploading magazine page ${pg.page} of ${guidePagesQueue.length}...`, 'status-loading');
                await commitGitHubFile(creds.owner, creds.repo, creds.token, imgPath, pg.base64, `Upload ${title} Page ${pg.page} WebP`);
                pageImages.push(imgPath);
                pageData.push({
                    page: pg.page,
                    image: imgPath,
                    width: pg.width,
                    height: pg.height,
                    text: pg.text || '',
                    links: Array.isArray(pg.links) ? pg.links : []
                });
            }
        }

        // Clean up any orphaned files from the previous version (e.g., extra pages when new PDF has fewer pages, or renamed PDF/cover/slug)
        if (existing) {
            const newPageSet = new Set(pageImages);
            const oldPages = Array.isArray(existing.pageImages) ? existing.pageImages : [];
            for (const oldImgPath of oldPages) {
                if (oldImgPath && !newPageSet.has(oldImgPath)) {
                    await deleteGitHubFile(creds.owner, creds.repo, creds.token, oldImgPath, `Remove old page image ${oldImgPath}`);
                }
            }
            if (existing.pdfFile && existing.pdfFile !== pdfFile) {
                await deleteGitHubFile(creds.owner, creds.repo, creds.token, existing.pdfFile, `Remove replaced PDF ${existing.pdfFile}`);
            }
            if (existing.coverImage && existing.coverImage !== coverImage) {
                await deleteGitHubFile(creds.owner, creds.repo, creds.token, `images/${existing.coverImage}`, `Remove replaced cover ${existing.coverImage}`);
            }
            if (existing.slug && existing.slug !== htmlSlug) {
                await deleteGitHubFile(creds.owner, creds.repo, creds.token, existing.slug, `Remove renamed guide HTML ${existing.slug}`);
            }
        }

        const entry = {
            id: editId || slugId,
            slug: htmlSlug,
            title,
            subtitle,
            season,
            region,
            status: isPublished ? 'published' : 'draft',
            rank: existing ? (Number(existing.rank) || 1) : 1,
            datePublished: existing?.datePublished || todayIso,
            updatedAt: nowIso,
            pageCount,
            coverImage,
            pdfFile,
            standfirst,
            highlights,
            pageImages,
            pageData,
            extractedLinks: (Array.isArray(extractedLinks) && extractedLinks.length > 0) ? extractedLinks : (existing?.extractedLinks || []),
            extractedText: extractedText || (existing?.extractedText || '')
        };

        // Generate & commit the standalone light-theme HTML guide page (or remove if switched to draft)
        if (isPublished) {
            showToast(`⏳ Generating standalone HTML page (${htmlSlug})...`, 'status-loading');
            const fullGuideHtml = buildFullGuidePageHtml(entry);
            await commitGitHubFile(creds.owner, creds.repo, creds.token, htmlSlug, btoa(unescape(encodeURIComponent(fullGuideHtml))), `Publish Family Guide HTML: ${htmlSlug}`);
        } else if (existing?.slug) {
            await deleteGitHubFile(creds.owner, creds.repo, creds.token, existing.slug, `Unpublish draft guide HTML: ${existing.slug}`);
        }

        const updated = editId ? guides.map(g => g.id === editId ? entry : g) : [entry, ...guides];
        let pubRank = 1;
        let draftRank = 1000;
        updated.forEach((g, idx) => {
            g.order = idx + 1;
            if (g.status === 'published') {
                g.rank = pubRank++;
            } else {
                g.rank = draftRank++;
            }
        });

        currentCache.guides = updated;
        renderDraggableTable('guides', 'manage-guides-table-container', currentCache.guides);

        await commitGitHubFile(creds.owner, creds.repo, creds.token, 'data/guides.json', btoa(unescape(encodeURIComponent(JSON.stringify(updated, null, 2)))), `Save Family Guide: ${title}`);
        await syncRepositorySitemap(creds, { guides: updated });
        showToast(isPublished ? `🎉 Published "${title}" (${htmlSlug}) & updated sitemap.xml!` : `💾 Saved "${title}" as draft!`, 'status-success');
        cancelEditMode();
        loadManagementDashboard();
    } catch (err) {
        showToast(`❌ Guide Error: ${err.message}`, 'status-error');
    }
}
window.handleGuideSubmit = handleGuideSubmit;

/* --- 6. HTML Template Generators --- */
function escapeGuideTemplateHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getStaticHeaderNavHtml(activeUrl = '') {
    const navItems = [
        { title: 'Home', url: '/' },
        { title: "What's On", url: 'whats-on.html' },
        { title: 'Family Guides', url: 'family-guides.html' },
        { title: 'Theatre Guide', url: 'theatre-guide.html' },
        { title: 'Tips for Parents', url: 'tips-for-parents.html' },
        { title: 'Reviews', url: 'reviews.html' },
        { title: 'News', url: 'news.html' },
        { title: 'Panto Guide', url: 'pantomime.html' }
    ];
    return navItems.map(item => `<li><a href="${item.url}"${activeUrl === item.url ? ' class="active"' : ''}>${item.title}</a></li>`).join('\n                    ');
}

function getStaticFooterHtml() {
    return `<div class="container">
            <p class="footer-social-tagline">Follow us on social media</p>
            <div class="footer-social-links">
                <a href="https://www.facebook.com/share/1GMtoVD5PB/" target="_blank" rel="noopener noreferrer" aria-label="Visit our Facebook page">
                    <i class="fa-brands fa-facebook" aria-hidden="true"></i>
                </a>
                <a href="https://www.instagram.com/behind.the.magic.curtain" target="_blank" rel="noopener noreferrer" aria-label="Visit our Instagram page">
                    <i class="fa-brands fa-instagram" aria-hidden="true"></i>
                </a>
            </div>
            <p class="footer-copyright">&copy; 2026 Behind the Magic Curtain. All rights reserved.</p>
        </div>`;
}

function buildCompleteSitemapXml({ reviews = [], news = [], guides = [] }) {
    const today = new Date().toISOString().split('T')[0];
    const urls = [
        { loc: 'https://behindthemagiccurtain.co.uk/', lastmod: today, changefreq: 'weekly', priority: '1.0' },
        { loc: 'https://behindthemagiccurtain.co.uk/whats-on.html', lastmod: today, changefreq: 'daily', priority: '0.9' },
        { loc: 'https://behindthemagiccurtain.co.uk/family-guides.html', lastmod: today, changefreq: 'weekly', priority: '0.9' },
        { loc: 'https://behindthemagiccurtain.co.uk/reviews.html', lastmod: today, changefreq: 'weekly', priority: '0.9' },
        { loc: 'https://behindthemagiccurtain.co.uk/news.html', lastmod: today, changefreq: 'daily', priority: '0.9' },
        { loc: 'https://behindthemagiccurtain.co.uk/theatre-guide.html', lastmod: today, changefreq: 'monthly', priority: '0.8' },
        { loc: 'https://behindthemagiccurtain.co.uk/tips-for-parents.html', lastmod: today, changefreq: 'monthly', priority: '0.8' },
        { loc: 'https://behindthemagiccurtain.co.uk/pantomime.html', lastmod: today, changefreq: 'weekly', priority: '0.8' },
        { loc: 'https://behindthemagiccurtain.co.uk/disneyland-paris.html', lastmod: '2026-08-27', changefreq: 'weekly', priority: '0.7' },
        { loc: 'https://behindthemagiccurtain.co.uk/dlp-pre-arrival-checklist.html', lastmod: '2026-08-27', changefreq: 'monthly', priority: '0.6' },
        { loc: 'https://behindthemagiccurtain.co.uk/dlp-rides-checklist.html', lastmod: '2026-08-27', changefreq: 'monthly', priority: '0.6' },
        { loc: 'https://behindthemagiccurtain.co.uk/dlp-shows-guide.html', lastmod: '2026-08-27', changefreq: 'monthly', priority: '0.6' },
        { loc: 'https://behindthemagiccurtain.co.uk/privacy.html', lastmod: '2026-08-27', changefreq: 'yearly', priority: '0.4' }
    ];

    const seen = new Set(urls.map(u => u.loc));

    (guides || []).forEach(g => {
        if (g.status === 'draft') return;
        const slug = g.slug || `${(g.title || 'family-guide').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}.html`;
        const loc = `https://behindthemagiccurtain.co.uk/${slug}`;
        const lastmod = (g.updatedAt || g.datePublished || today).substring(0, 10);
        if (!seen.has(loc)) {
            seen.add(loc);
            urls.push({ loc, lastmod, changefreq: 'weekly', priority: '0.9' });
        }
        if (g.pdfFile) {
            const pdfLoc = `https://behindthemagiccurtain.co.uk/${g.pdfFile}`;
            if (!seen.has(pdfLoc)) {
                seen.add(pdfLoc);
                urls.push({ loc: pdfLoc, lastmod, changefreq: 'monthly', priority: '0.8' });
            }
        }
    });

    (reviews || []).forEach(r => {
        if (r.status === 'draft' || !r.slug) return;
        const loc = `https://behindthemagiccurtain.co.uk/${r.slug}`;
        const lastmod = (r.dateModified || r.dateDrafted || '2026-11-25').substring(0, 10);
        if (!seen.has(loc)) {
            seen.add(loc);
            urls.push({ loc, lastmod, changefreq: 'monthly', priority: '0.8' });
        }
    });

    (news || []).forEach(n => {
        if (n.status === 'draft' || !n.slug) return;
        const loc = `https://behindthemagiccurtain.co.uk/${n.slug}`;
        const lastmod = (n.dateModified || n.datePublished || '2026-11-25').substring(0, 10);
        if (!seen.has(loc)) {
            seen.add(loc);
            urls.push({ loc, lastmod, changefreq: 'monthly', priority: '0.7' });
        }
    });

    const xmlEntries = urls.map(u => `  <url>
    <loc>${escapeGuideTemplateHtml(u.loc)}</loc>
    <lastmod>${escapeGuideTemplateHtml(u.lastmod)}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${xmlEntries}
</urlset>
`;
}

function buildCompleteRssXml({ reviews = [], news = [] } = {}) {
    const feedItems = [];

    (news || []).forEach(n => {
        if (!n || n.status === 'draft' || !n.slug) return;
        const isoDate = n.datePublished || n.dateModified || n.dateDrafted || '2026-11-25T12:00:00Z';
        const dt = new Date(isoDate);
        const pubDate = !isNaN(dt.getTime()) ? dt.toUTCString() : new Date('2026-11-25T12:00:00Z').toUTCString();
        const sortTs = !isNaN(dt.getTime()) ? dt.getTime() : 0;
        const link = `https://behindthemagiccurtain.co.uk/${n.slug}`;
        const desc = buildCleanMetaDescription(n.summary, 220);
        const imgFile = (n.mainImage || 'news-default.webp').replace(/^images\//, '');
        const imgUrl = `https://behindthemagiccurtain.co.uk/images/${imgFile}`;
        feedItems.push({
            title: n.title || 'Midlands Theatre News',
            link,
            guid: link,
            pubDate,
            sortTs,
            category: n.category || 'Theatre News',
            author: `hello@behindthemagiccurtain.co.uk (${n.author || 'Katy Rose Meaney'})`,
            description: desc,
            imageUrl: imgUrl
        });
    });

    (reviews || []).forEach(r => {
        if (!r || r.status === 'draft' || !r.slug) return;
        const isoDate = r.dateDrafted || r.dateModified || '2026-11-25T12:00:00Z';
        const dt = new Date(isoDate);
        const pubDate = !isNaN(dt.getTime()) ? dt.toUTCString() : new Date('2026-11-25T12:00:00Z').toUTCString();
        const sortTs = !isNaN(dt.getTime()) ? dt.getTime() : 0;
        const link = `https://behindthemagiccurtain.co.uk/${r.slug}`;
        const desc = buildCleanMetaDescription(r.summary, 220);
        const imgFile = (r.mainImage || 'logo.webp').replace(/^images\//, '');
        const imgUrl = `https://behindthemagiccurtain.co.uk/images/${imgFile}`;
        feedItems.push({
            title: `${r.title} Review & Sensory Guide`,
            link,
            guid: link,
            pubDate,
            sortTs,
            category: 'Theatre Reviews',
            author: 'hello@behindthemagiccurtain.co.uk (Katy Rose Meaney)',
            description: desc,
            imageUrl: imgUrl
        });
    });

    feedItems.sort((a, b) => b.sortTs - a.sortTs);
    const lastBuildDate = feedItems.length > 0 ? feedItems[0].pubDate : new Date().toUTCString();

    const itemsXml = feedItems.map(item => `    <item>
      <title>${escapeGuideTemplateHtml(item.title)}</title>
      <link>${escapeGuideTemplateHtml(item.link)}</link>
      <guid isPermaLink="true">${escapeGuideTemplateHtml(item.guid)}</guid>
      <pubDate>${escapeGuideTemplateHtml(item.pubDate)}</pubDate>
      <category>${escapeGuideTemplateHtml(item.category)}</category>
      <author>${escapeGuideTemplateHtml(item.author)}</author>
      <description>${escapeGuideTemplateHtml(item.description)}</description>
      <enclosure url="${escapeGuideTemplateHtml(item.imageUrl)}" type="image/webp" length="0" />
    </item>`).join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Behind the Magic Curtain | Midlands Family Theatre News &amp; Sensory Reviews</title>
    <link>https://behindthemagiccurtain.co.uk/</link>
    <description>Inclusive West Midlands family theatre news, sensory-friendly show reviews, relaxed performance guides, and neurodivergent family days out.</description>
    <language>en-gb</language>
    <lastBuildDate>${escapeGuideTemplateHtml(lastBuildDate)}</lastBuildDate>
    <atom:link href="https://behindthemagiccurtain.co.uk/rss.xml" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>
`;
}

async function fetchTextFile(owner, repo, token, path) {
    const bust = `_cb=${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const separator = path.includes('?') ? '&' : '?';
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}${separator}${bust}`, {
        headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/vnd.github.v3+json'
        }
    });
    if (!res.ok) return null;
    const data = await res.json();
    const binaryString = atob(data.content.replace(/\s/g, ''));
    const bytes = Uint8Array.from(binaryString, char => char.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
}

function buildStaticHubArchiveHtml(type, items = []) {
    const published = (items || [])
        .filter(item => item && item.status === 'published')
        .sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999));

    let ariaLabel = 'Complete Published Archive';
    let heading = 'All Published Pages';
    let listItems = '';

    if (type === 'reviews') {
        ariaLabel = 'Complete Published Show Reviews Archive';
        heading = 'All Published Family Theatre Reviews';
        listItems = published
            .filter(r => r.slug)
            .map(r => `                        <li><a href="${escapeGuideTemplateHtml(r.slug)}">${escapeGuideTemplateHtml(r.title)}${r.venue ? ` – ${escapeGuideTemplateHtml(r.venue)}` : ''}</a></li>`)
            .join('\n');
    } else if (type === 'news') {
        ariaLabel = 'Complete Published News Archive';
        heading = 'All Published Midlands Theatre News Stories';
        listItems = published
            .filter(n => n.slug)
            .map(n => `                        <li><a href="${escapeGuideTemplateHtml(n.slug)}">${escapeGuideTemplateHtml(n.title)}</a></li>`)
            .join('\n');
    } else if (type === 'guides') {
        ariaLabel = 'Complete Published Family Guides Archive';
        heading = 'All Published Midlands Family Guides';
        listItems = published
            .map(g => {
                const slug = g.slug || `${(g.title || 'family-guide').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}.html`;
                const pdfLink = g.pdfFile ? ` (<a href="${escapeGuideTemplateHtml(g.pdfFile)}">Download PDF</a>)` : '';
                return `                        <li><a href="${escapeGuideTemplateHtml(slug)}">${escapeGuideTemplateHtml(g.title)}</a>${pdfLink}</li>`;
            })
            .join('\n');
    }

    return `<!-- BTMC_STATIC_ARCHIVE_START:${type} -->
                <nav class="sr-only" aria-label="${ariaLabel}">
                    <h2>${heading}</h2>
                    <ul>
${listItems}
                    </ul>
                </nav>
                <!-- BTMC_STATIC_ARCHIVE_END:${type} -->`;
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

function buildStaticReviewCardHtml(r, indent = '                    ') {
    const ratingVal = Math.max(0, Math.min(5, Math.round(parseFloat(r.rating) || 5)));
    let starsHtml = '';
    for (let i = 1; i <= 5; i++) {
        starsHtml += i <= ratingVal
            ? `<i class="fa-solid fa-star" aria-hidden="true"></i>`
            : `<i class="fa-regular fa-star" aria-hidden="true"></i>`;
    }
    const tags = [`<span class="tag tag-age">${escapeGuideTemplateHtml(r.age || 'All Ages')}</span>`];
    if (r.tags?.adhd) tags.push(`<span class="tag tag-adhd">Sensory Strategy</span>`);
    if (r.tags?.sensory) tags.push(`<span class="tag tag-sensory">Sensory Notes</span>`);
    if (r.tags?.mature) tags.push(`<span class="tag tag-mature">Mature themes</span>`);

    const imgFile = r.cardImage || r.mainImage || 'logo.webp';
    const imgSrc = imgFile.startsWith('images/') ? imgFile : `images/${imgFile}`;
    const altText = escapeGuideTemplateHtml(r.altText || r.title || 'Show review image');
    const summaryText = escapeGuideTemplateHtml((r.summary || '').replace(/\s+/g, ' ').trim());

    return `${indent}<article class="card">
${indent}    <img src="${escapeGuideTemplateHtml(imgSrc)}" alt="${altText}" loading="lazy" decoding="async">
${indent}    <div class="card-content">
${indent}        <div class="card-star-rating" role="img" aria-label="Rated ${ratingVal} out of 5 stars">${starsHtml}</div>
${indent}        <h3>${escapeGuideTemplateHtml(r.title)}</h3>
${indent}        <div class="card-tags">
${indent}            ${tags.join('\n' + indent + '            ')}
${indent}        </div>
${indent}        <p>${summaryText}</p>
${indent}        <a href="${escapeGuideTemplateHtml(r.slug)}" class="btn btn-secondary">Read Full Review</a>
${indent}    </div>
${indent}</article>`;
}

function buildStaticNewsCardHtml(n, indent = '                    ') {
    const rawImg = (n.mainImage || '').trim();
    const isCustomImg = rawImg && !rawImg.includes('news-default') && !rawImg.includes('logo.webp');
    const imgSrc = isCustomImg ? (rawImg.startsWith('images/') ? rawImg : `images/${rawImg}`) : 'images/logo.webp';
    const summaryText = escapeGuideTemplateHtml((n.summary || '').replace(/\s+/g, ' ').trim());

    return `${indent}<article class="card">
${indent}    <img src="${escapeGuideTemplateHtml(imgSrc)}" alt="${escapeGuideTemplateHtml(n.title)}" loading="lazy" decoding="async">
${indent}    <div class="card-content">
${indent}        <div class="card-tags">
${indent}            <span class="tag">${escapeGuideTemplateHtml(n.category || 'Theatre News')}</span>
${indent}        </div>
${indent}        <h3>${escapeGuideTemplateHtml(n.title)}</h3>
${indent}        <p>${summaryText}</p>
${indent}        <a href="${escapeGuideTemplateHtml(n.slug)}" class="btn btn-secondary">Read Full Story</a>
${indent}    </div>
${indent}</article>`;
}

function buildMoreArticlesSectionHtml(type, currentSlug, items = []) {
    const isReviews = type === 'reviews';
    const heading = isReviews ? 'More Reviews' : 'More News';
    const gridId = isReviews ? 'more-reviews-grid' : 'more-news-grid';
    const peers = selectPeerArticlesForSlug(items, currentSlug, 3);
    const cardsHtml = peers
        .map(item => isReviews ? buildStaticReviewCardHtml(item, '                    ') : buildStaticNewsCardHtml(item, '                    '))
        .join('\n\n');

    return `            <!-- BTMC_MORE_ARTICLES_START:${type} -->
            <div class="container" style="margin-top: 56px; padding-top: 40px; border-top: 1px solid var(--color-border);">
                <h2 style="font-family: var(--font-heading); color: var(--color-text); margin-bottom: 24px; text-align: center;">${heading}</h2>
                <div class="card-grid" id="${gridId}" data-current-slug="${escapeGuideTemplateHtml(currentSlug)}">
${cardsHtml}
                </div>
            </div>
            <!-- BTMC_MORE_ARTICLES_END:${type} -->`;
}

function buildStaticHubCardsBlockHtml(markerKey, items = [], limit = 9) {
    const isReviews = markerKey === 'reviews' || markerKey === 'home-reviews';
    const published = (items || [])
        .filter(item => item && item.status === 'published' && item.slug)
        .sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999))
        .slice(0, limit);

    const cardsHtml = published
        .map(item => isReviews ? buildStaticReviewCardHtml(item, '                    ') : buildStaticNewsCardHtml(item, '                    '))
        .join('\n\n');

    return `<!-- BTMC_STATIC_CARDS_START:${markerKey} -->
${cardsHtml}
                    <!-- BTMC_STATIC_CARDS_END:${markerKey} -->`;
}

function replaceBetweenMarkers(html, startMarker, endMarker, replacementBlock) {
    const startIdx = html.indexOf(startMarker);
    const endIdx = html.indexOf(endMarker);
    if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) return html;
    return html.slice(0, startIdx) + replacementBlock + html.slice(endIdx + endMarker.length);
}

async function syncStaticHubArchive(creds, type, items) {
    const fileMap = {
        reviews: 'reviews.html',
        news: 'news.html',
        guides: 'family-guides.html'
    };
    const targetFile = fileMap[type];
    if (!targetFile || !creds || !creds.owner || !creds.repo || !creds.token) return;

    try {
        const currentHtml = await fetchTextFile(creds.owner, creds.repo, creds.token, targetFile);
        if (!currentHtml) return;

        let updatedHtml = replaceBetweenMarkers(
            currentHtml,
            `<!-- BTMC_STATIC_ARCHIVE_START:${type} -->`,
            `<!-- BTMC_STATIC_ARCHIVE_END:${type} -->`,
            buildStaticHubArchiveHtml(type, items)
        );

        if (type === 'reviews' || type === 'news') {
            updatedHtml = replaceBetweenMarkers(
                updatedHtml,
                `<!-- BTMC_STATIC_CARDS_START:${type} -->`,
                `<!-- BTMC_STATIC_CARDS_END:${type} -->`,
                buildStaticHubCardsBlockHtml(type, items, 9)
            );
        }

        if (updatedHtml !== currentHtml) {
            await commitGitHubFile(
                creds.owner,
                creds.repo,
                creds.token,
                targetFile,
                btoa(unescape(encodeURIComponent(updatedHtml))),
                `Auto-sync static crawlable cards and archive links in ${targetFile}`
            );
        }
    } catch (err) {
        console.warn(`Could not auto-sync static archive in ${targetFile}:`, err);
    }
}

async function syncIndexFeaturedCards(creds, { reviews, news } = {}) {
    if (!creds || !creds.owner || !creds.repo || !creds.token) return;
    try {
        const currentHtml = await fetchTextFile(creds.owner, creds.repo, creds.token, 'index.html');
        if (!currentHtml) return;
        let updatedHtml = currentHtml;
        if (Array.isArray(reviews)) {
            updatedHtml = replaceBetweenMarkers(
                updatedHtml,
                '<!-- BTMC_STATIC_CARDS_START:home-reviews -->',
                '<!-- BTMC_STATIC_CARDS_END:home-reviews -->',
                buildStaticHubCardsBlockHtml('home-reviews', reviews, 3)
            );
        }
        if (Array.isArray(news)) {
            updatedHtml = replaceBetweenMarkers(
                updatedHtml,
                '<!-- BTMC_STATIC_CARDS_START:home-news -->',
                '<!-- BTMC_STATIC_CARDS_END:home-news -->',
                buildStaticHubCardsBlockHtml('home-news', news, 3)
            );
        }
        if (updatedHtml !== currentHtml) {
            await commitGitHubFile(
                creds.owner,
                creds.repo,
                creds.token,
                'index.html',
                btoa(unescape(encodeURIComponent(updatedHtml))),
                'Auto-sync featured review and news cards in index.html'
            );
        }
    } catch (err) {
        console.warn('Could not auto-sync featured cards in index.html:', err);
    }
}

async function syncRepositorySitemap(creds, overrides = {}) {
    if (!creds || !creds.owner || !creds.repo || !creds.token) return;
    try {
        const reviews = overrides.reviews || currentCache.reviews || await fetchJsonFile(creds.owner, creds.repo, creds.token, 'data/reviews.json').catch(() => []);
        const news = overrides.news || currentCache.news || await fetchJsonFile(creds.owner, creds.repo, creds.token, 'data/news.json').catch(() => []);
        const guides = overrides.guides || currentCache.guides || await fetchJsonFile(creds.owner, creds.repo, creds.token, 'data/guides.json').catch(() => []);

        const sitemapXml = buildCompleteSitemapXml({ reviews, news, guides });
        await commitGitHubFile(creds.owner, creds.repo, creds.token, 'sitemap.xml', btoa(unescape(encodeURIComponent(sitemapXml))), 'Auto-update sitemap.xml with live published pages');

        const rssXml = buildCompleteRssXml({ reviews, news });
        await commitGitHubFile(creds.owner, creds.repo, creds.token, 'rss.xml', btoa(unescape(encodeURIComponent(rssXml))), 'Auto-update rss.xml with live published News and Reviews');

        if (overrides.reviews) await syncStaticHubArchive(creds, 'reviews', reviews);
        if (overrides.news) await syncStaticHubArchive(creds, 'news', news);
        if (overrides.guides) await syncStaticHubArchive(creds, 'guides', guides);
        if (overrides.whatson) await syncWhatsOnStaticPage(creds, overrides.whatson);
        if (overrides.reviews || overrides.news) {
            await syncIndexFeaturedCards(creds, {
                reviews: overrides.reviews ? reviews : null,
                news: overrides.news ? news : null
            });
        }
    } catch (err) {
        console.warn('Could not auto-sync sitemap.xml:', err);
    }
}

async function syncWhatsOnStaticPage(creds, shows = null) {
    if (!creds || !creds.owner || !creds.repo || !creds.token) return;
    try {
        const list = Array.isArray(shows)
            ? shows
            : (currentCache.whatson?.length ? currentCache.whatson : await fetchJsonFile(creds.owner, creds.repo, creds.token, 'data/whatson.json').catch(() => []));
        const currentHtml = await fetchTextFile(creds.owner, creds.repo, creds.token, 'whats-on.html');
        if (!currentHtml) return;

        const today = new Date().toISOString().split('T')[0];
        const activeShows = list
            .filter(s => s.status !== 'draft' && (!s.expiryDate || s.expiryDate >= today))
            .sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999));

        const schemaPayload = buildWhatsOnSchemaPayload(activeShows, today);
        const schemaInner = `\n    <script type="application/ld+json" id="whatson-events-schema">\n    ${JSON.stringify(schemaPayload)}\n    <\/script>\n    `;
        const cardsInner = `\n${buildStaticWhatsOnCardsHtml(activeShows)}\n                `;

        let updatedHtml = replaceBetweenMarkers(
            currentHtml,
            '<!-- BTMC_WHATSON_SCHEMA_START -->',
            '<!-- BTMC_WHATSON_SCHEMA_END -->',
            schemaInner
        );
        updatedHtml = replaceBetweenMarkers(
            updatedHtml,
            '<!-- BTMC_STATIC_WHATSON_START -->',
            '<!-- BTMC_STATIC_WHATSON_END -->',
            cardsInner
        );

        if (updatedHtml !== currentHtml) {
            await commitGitHubFile(
                creds.owner,
                creds.repo,
                creds.token,
                'whats-on.html',
                btoa(unescape(encodeURIComponent(updatedHtml))),
                `Auto-sync What's On static cards & valid TheaterEvent schema (${activeShows.length} shows)`
            );
        }
    } catch (err) {
        console.warn('Could not auto-sync whats-on.html:', err);
    }
}

async function syncAllSeoAndFeeds() {
    const creds = getCredentials();
    if (!creds) return;
    const btn = document.getElementById('btn-sync-all-seo');
    if (btn) btn.disabled = true;
    showToast('⏳ Syncing sitemap, RSS feed, static hubs & What\'s On Event schema...', 'status-loading');
    try {
        const [reviews, news, guides, whatson] = await Promise.all([
            fetchJsonFile(creds.owner, creds.repo, creds.token, 'data/reviews.json').catch(() => []),
            fetchJsonFile(creds.owner, creds.repo, creds.token, 'data/news.json').catch(() => []),
            fetchJsonFile(creds.owner, creds.repo, creds.token, 'data/guides.json').catch(() => []),
            fetchJsonFile(creds.owner, creds.repo, creds.token, 'data/whatson.json').catch(() => [])
        ]);

        // Backfill any missing ISO startDate in whatson.json automatically
        let whatsonBackfilled = false;
        const normalizedWhatson = whatson.map(s => {
            if (!s.startDate || !/^\d{4}-\d{2}-\d{2}$/.test(s.startDate)) {
                whatsonBackfilled = true;
                return { ...s, startDate: parseWhatsOnIsoDates(s).startDate };
            }
            return s;
        });
        if (whatsonBackfilled) {
            await commitGitHubFile(
                creds.owner,
                creds.repo,
                creds.token,
                'data/whatson.json',
                btoa(unescape(encodeURIComponent(JSON.stringify(normalizedWhatson, null, 2)))),
                'Backfill ISO startDate fields for Google Events schema'
            );
        }

        currentCache.reviews = reviews;
        currentCache.news = news;
        currentCache.guides = guides;
        currentCache.whatson = normalizedWhatson;

        await syncRepositorySitemap(creds, {
            reviews,
            news,
            guides,
            whatson: normalizedWhatson
        });

        showToast('✅ All SEO feeds, sitemap.xml, rss.xml & What\'s On Event schema synced!', 'status-success');
    } catch (err) {
        showToast(`❌ SEO sync failed: ${err.message}`, 'status-error');
    } finally {
        if (btn) btn.disabled = false;
    }
}
window.syncAllSeoAndFeeds = syncAllSeoAndFeeds;

function buildFullGuidePageHtml(d) {
    const slug = d.slug || `${(d.title || 'family-guide').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}.html`;
    const canonicalUrl = `https://behindthemagiccurtain.co.uk/${slug}`;
    const pdfFileName = (d.pdfFile || '').split('/').pop() || 'BTMC-Family-Guide.pdf';
    const versionTag = d.updatedAt ? `?v=${ encodeURIComponent(d.updatedAt.replace(/[^0-9]/g, '').slice(0, 14)) }` : '';
    const formattedDate = d.datePublished
        ? new Date(d.datePublished).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
        : 'Seasonal Edition';
    const isDraft = d.status === 'draft';
    const robotsDirective = isDraft ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1';

    const pages = Array.isArray(d.pageData) && d.pageData.length > 0
        ? d.pageData
        : (Array.isArray(d.pageImages) ? d.pageImages.map((img, i) => ({ page: i + 1, image: img, width: 596, height: 842, text: '', links: [] })) : []);

    const extractedLinks = Array.isArray(d.extractedLinks) ? d.extractedLinks : [];

    const guideSchema = JSON.stringify({
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "BreadcrumbList",
                "@id": `${canonicalUrl}#breadcrumb`,
                "itemListElement": [
                    { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://behindthemagiccurtain.co.uk/" },
                    { "@type": "ListItem", "position": 2, "name": "Family Guides", "item": "https://behindthemagiccurtain.co.uk/family-guides.html" },
                    { "@type": "ListItem", "position": 3, "name": d.title, "item": canonicalUrl }
                ]
            },
            {
                "@type": ["Article", "PublicationIssue"],
                "@id": `${canonicalUrl}#guide`,
                "headline": d.title,
                "name": d.title,
                "alternativeHeadline": d.subtitle || "",
                "description": d.standfirst || d.subtitle || d.title,
                "image": [`https://behindthemagiccurtain.co.uk/images/${d.coverImage}`],
                "datePublished": d.datePublished || "2026-11-01",
                "dateModified": (d.updatedAt || d.datePublished || "2026-11-26").substring(0, 10),
                "numberOfPages": d.pageCount || pages.length || 16,
                "isAccessibleForFree": true,
                "inLanguage": "en-GB",
                "url": canonicalUrl,
                "author": {
                    "@type": "Organization",
                    "name": "Behind the Magic Curtain",
                    "url": "https://behindthemagiccurtain.co.uk/"
                },
                "publisher": {
                    "@type": "Organization",
                    "name": "Behind the Magic Curtain",
                    "logo": {
                        "@type": "ImageObject",
                        "url": "https://behindthemagiccurtain.co.uk/images/logo.webp"
                    }
                },
                "encoding": {
                    "@type": "MediaObject",
                    "contentUrl": `https://behindthemagiccurtain.co.uk/${d.pdfFile}`,
                    "encodingFormat": "application/pdf"
                }
            },
            ...(extractedLinks.length > 0 ? [{
                "@type": "ItemList",
                "name": `${d.title} - Featured Venues & Ticket Links`,
                "numberOfItems": extractedLinks.length,
                "itemListElement": extractedLinks.map((lnk, idx) => ({
                    "@type": "ListItem",
                    "position": idx + 1,
                    "name": lnk.label || lnk.url,
                    "url": lnk.url
                }))
            }] : [])
        ]
    });

    const preloadLinksHtml = pages.slice(0, 4).map(pg =>
        `    <link rel="preload" as="image" href="${escapeGuideTemplateHtml(pg.image)}${versionTag}">`
    ).join('\n');

    const pagesHtml = pages.map((pg, idx) => {
        const pNum = pg.page || (idx + 1);
        const imgSrc = `${escapeGuideTemplateHtml(pg.image)}${versionTag}`;
        const links = Array.isArray(pg.links) ? pg.links : [];
        const hotspotsHtml = links.map(lnk => `
                        <a href="${escapeGuideTemplateHtml(lnk.url)}" target="_blank" rel="noopener noreferrer" class="guide-hotspot-link" title="${escapeGuideTemplateHtml(lnk.label || 'Open venue or booking link')}" aria-label="${escapeGuideTemplateHtml(lnk.label || 'Open venue or booking link')}" style="left:${lnk.leftPct}%; top:${lnk.topPct}%; width:${lnk.widthPct}%; height:${lnk.heightPct}%;"></a>`).join('');

        const srLinksHtml = links.length > 0
            ? `<ul>${links.map(lnk => `<li><a href="${escapeGuideTemplateHtml(lnk.url)}">${escapeGuideTemplateHtml(lnk.label || lnk.url)}</a></li>`).join('')}</ul>`
            : '';

        return `
                <article class="guide-magazine-page" id="page-${pNum}" aria-label="${escapeGuideTemplateHtml(d.title)} - Page ${pNum} of ${pages.length}">
                    <div class="guide-page-stage">
                        <img src="${imgSrc}" alt="${escapeGuideTemplateHtml(d.title)} - Page ${pNum}" width="${Math.round(pg.width || 596)}" height="${Math.round(pg.height || 842)}" loading="eager" fetchpriority="${pNum <= 3 ? 'high' : 'auto'}" decoding="sync">
                        <div class="guide-page-hotspots">${hotspotsHtml}
                        </div>
                    </div>
                    <div class="sr-only">
                        <h2>${escapeGuideTemplateHtml(d.title)} - Page ${pNum}</h2>
                        <p>${escapeGuideTemplateHtml(pg.text || '')}</p>
                        ${srLinksHtml}
                    </div>
                </article>`;
    }).join('\n');

    return `<!DOCTYPE html>
<html lang="en-GB">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeGuideTemplateHtml(d.title)} | Behind the Magic Curtain</title>

    <!-- BTMC Favicons -->
    <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
    <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png">
    <link rel="icon" type="image/png" sizes="512x512" href="/favicon-512x512.png">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">
    <link rel="icon" href="/favicon.ico">

    <meta name="description" content="${escapeGuideTemplateHtml(d.standfirst || d.subtitle || d.title)}">
    <meta name="robots" content="${robotsDirective}">
    <link rel="canonical" href="${canonicalUrl}">
    <meta property="og:type" content="article">
    <meta property="og:site_name" content="Behind the Magic Curtain">
    <meta property="og:locale" content="en_GB">
    <meta property="og:title" content="${escapeGuideTemplateHtml(d.title)} | Behind the Magic Curtain">
    <meta property="og:description" content="${escapeGuideTemplateHtml(d.standfirst || d.subtitle || d.title)}">
    <meta property="og:url" content="${canonicalUrl}">
    <meta property="og:image" content="https://behindthemagiccurtain.co.uk/images/${escapeGuideTemplateHtml(d.coverImage)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeGuideTemplateHtml(d.title)} | Behind the Magic Curtain">
    <meta name="twitter:description" content="${escapeGuideTemplateHtml(d.standfirst || d.subtitle || d.title)}">
    <meta name="twitter:image" content="https://behindthemagiccurtain.co.uk/images/${escapeGuideTemplateHtml(d.coverImage)}">

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&family=Poppins:wght@400;500;600;700&family=Raleway:wght@500;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="style.css">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">
${preloadLinksHtml}
    <script type="application/ld+json">
    ${guideSchema}
    <\/script>
    <style>
        .sr-only {
            position: absolute;
            width: 1px;
            height: 1px;
            padding: 0;
            margin: -1px;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
        }
        .guide-sticky-toolbar {
            position: sticky;
            top: 72px;
            z-index: 90;
            background: rgba(255, 255, 255, 0.96);
            backdrop-filter: blur(8px);
            border-bottom: 1px solid var(--color-border, #e2e8f0);
            padding: 10px 0;
            box-shadow: 0 4px 14px rgba(15, 23, 42, 0.05);
        }
        .guide-sticky-toolbar-inner {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            flex-wrap: wrap;
        }
        .guide-magazine-stack {
            max-width: 860px;
            margin: 0 auto;
            display: flex;
            flex-direction: column;
            gap: 24px;
        }
        .guide-magazine-page {
            background: #ffffff;
            border-radius: 12px;
            border: none;
            box-shadow: 0 0 0 1px #e2e8f0, 0 10px 28px rgba(15, 23, 42, 0.08);
            overflow: hidden;
        }
        .guide-page-stage {
            position: relative;
            width: 100%;
            line-height: 0;
        }
        .guide-page-stage img {
            display: block;
            width: 100%;
            height: auto;
            user-select: none;
            image-rendering: -webkit-optimize-contrast;
            transform: translateZ(0);
            backface-visibility: hidden;
        }
        .guide-page-hotspots {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            pointer-events: none;
            z-index: 5;
        }
        .guide-hotspot-link {
            position: absolute;
            pointer-events: auto;
            display: block;
            background: transparent;
            border: none;
            outline: none;
            text-decoration: none;
            cursor: pointer;
            -webkit-tap-highlight-color: transparent;
        }
        .guide-subscribe-card {
            max-width: 860px;
            margin: 36px auto 10px auto;
            background: linear-gradient(135deg, #fffdf9 0%, #f0fdfa 100%);
            border: 2px solid var(--color-accent, #00838f);
            border-radius: 16px;
            padding: 24px 26px;
            box-shadow: 0 10px 28px rgba(0, 131, 143, 0.10);
        }
        .guide-subscribe-top {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            margin-bottom: 16px;
        }
        .guide-subscribe-form {
            display: flex;
            flex-wrap: wrap;
            gap: 10px;
            align-items: center;
        }
        .guide-subscribe-form input[type="text"],
        .guide-subscribe-form input[type="email"] {
            flex: 1 1 200px;
            padding: 11px 15px;
            border: 1.5px solid #cbd5e1;
            border-radius: 10px;
            font-size: 0.94rem;
            font-family: var(--font-body);
            background: #fff;
        }
        @media (max-width: 640px) {
            .guide-sticky-toolbar {
                top: 62px;
                padding: 8px 0;
            }
            .guide-magazine-stack {
                gap: 16px;
            }
            .guide-magazine-page {
                border-radius: 8px;
            }
        }
    </style>
</head>
<body>
    <header class="site-header">
        <div class="container">
            <div class="logo"><a href="/">Behind the Magic Curtain</a></div>
            <nav class="main-nav" aria-label="Main Navigation"><button class="nav-toggle" aria-label="Toggle navigation menu"><span class="hamburger"></span></button>
                <ul>
                    ${getStaticHeaderNavHtml('family-guides.html')}
                </ul>
            </nav>
        </div>
    </header>

    <main>
        <section class="page-header" style="padding-bottom: 28px;">
            <div class="container" style="max-width: 860px;">
                <div style="display:flex; justify-content:center; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:14px;">
                    <span class="tag" style="background:var(--color-primary); color:#fff;">${escapeGuideTemplateHtml(d.season || 'Seasonal Guide')}</span>
                    <span class="tag" style="background:var(--color-accent); color:#fff;"><i class="fa-solid fa-location-dot"></i> ${escapeGuideTemplateHtml(d.region || 'West Midlands')}</span>
                    <span class="tag" style="background:#f1f5f9; color:#334155;"><i class="fa-regular fa-file-lines"></i> ${pages.length} Pages</span>
                    <time datetime="${escapeGuideTemplateHtml(d.datePublished || '')}" style="font-size:0.85rem; color:var(--color-text-light);"><i class="fa-regular fa-clock"></i> ${formattedDate}</time>
                </div>
                <h1>${escapeGuideTemplateHtml(d.title)}</h1>
                ${d.subtitle ? `<p style="font-size:1.12rem; font-weight:600; color:var(--color-primary); margin-top:8px;">${escapeGuideTemplateHtml(d.subtitle)}</p>` : ''}
                ${d.standfirst ? `<p style="font-size:1rem; color:var(--color-text-light); max-width:740px; margin:10px auto 0 auto; line-height:1.6;">${escapeGuideTemplateHtml(d.standfirst)}</p>` : ''}
                <div style="margin-top: 20px; display:flex; justify-content:center; gap:12px; flex-wrap:wrap;">
                    <button type="button" class="btn btn-primary" onclick="downloadGuidePdf('${escapeGuideTemplateHtml(d.pdfFile)}${versionTag}', '${escapeGuideTemplateHtml(pdfFileName)}', this)">
                        <i class="fa-solid fa-file-arrow-down"></i> Download Free PDF
                    </button>
                    <a href="family-guides.html" class="btn btn-secondary">
                        <i class="fa-solid fa-arrow-left"></i> Back to Family Guides
                    </a>
                </div>
            </div>
        </section>

        <div class="guide-sticky-toolbar">
            <div class="container" style="max-width: 860px;">
                <div class="guide-sticky-toolbar-inner">
                    <div style="display:flex; align-items:center; gap:12px; min-width:0;">
                        <a href="family-guides.html" style="color:var(--color-text); text-decoration:none; font-weight:700; font-size:0.88rem; display:inline-flex; align-items:center; gap:6px; white-space:nowrap;">
                            <i class="fa-solid fa-arrow-left" style="color:var(--color-primary);"></i> All Guides
                        </a>
                        <span style="color:#cbd5e1;">|</span>
                        <span style="font-weight:600; font-size:0.88rem; color:#475569; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                            ${escapeGuideTemplateHtml(d.title)} (${pages.length} Pages)
                        </span>
                    </div>
                    <button type="button" class="btn btn-primary" style="padding: 7px 16px; font-size: 0.84rem;" onclick="downloadGuidePdf('${escapeGuideTemplateHtml(d.pdfFile)}${versionTag}', '${escapeGuideTemplateHtml(pdfFileName)}', this)">
                        <i class="fa-solid fa-file-arrow-down"></i> Download Free PDF
                    </button>
                </div>
            </div>
        </div>

        <section class="page-content" style="padding-top: 28px;">
            <div class="container">
                <div class="guide-magazine-stack">
${pagesHtml}
                </div>

                <!-- Subscribe & Follow Card Below Guide -->
                <section class="guide-subscribe-card" aria-label="Subscribe for Future Midlands Family Guides">
                    <div class="guide-subscribe-top">
                        <div>
                            <h3 style="margin: 0 0 4px 0; font-family: var(--font-heading); font-size: 1.3rem; color: var(--color-text);">
                                <i class="fa-solid fa-envelope-open-text" style="color: var(--color-accent, #00838f); margin-right: 6px;"></i> Loving this guide? Get our next Midlands Family Guide straight to your inbox!
                            </h3>
                            <p style="margin: 0; font-size: 0.92rem; color: #475569;">
                                Follow us on social media and join our free BTMC Family Club so you never miss a new Midlands family guide, accessible performance alert, or discount code as soon as it drops.
                            </p>
                        </div>
                        <div style="display:flex; gap:10px; flex-wrap:wrap;">
                            <a href="https://www.instagram.com/behindthemagiccurtain" target="_blank" rel="noopener" class="btn btn-secondary" style="padding: 8px 14px; font-size: 0.84rem; display: inline-flex; align-items: center; gap: 6px; text-decoration: none;">
                                <i class="fa-brands fa-instagram" style="font-size: 1rem; color: #e1306c;"></i> Follow on Instagram
                            </a>
                            <a href="https://www.facebook.com/behindthemagiccurtain" target="_blank" rel="noopener" class="btn btn-secondary" style="padding: 8px 14px; font-size: 0.84rem; display: inline-flex; align-items: center; gap: 6px; text-decoration: none;">
                                <i class="fa-brands fa-facebook" style="font-size: 1rem; color: #1877f2;"></i> Follow on Facebook
                            </a>
                        </div>
                    </div>
                    <form id="guides-page-subscribe-form" class="guide-subscribe-form" onsubmit="event.preventDefault(); handleGuidesSubscription('page');">
                        <input type="text" id="guides-sub-name" placeholder="Your Name *" required aria-label="Your Name">
                        <input type="email" id="guides-sub-email" placeholder="Your Email Address *" required aria-label="Your Email Address">
                        <button type="submit" id="guides-sub-btn" class="btn btn-primary" style="padding: 11px 22px; font-weight: 700; white-space: nowrap;">
                            <i class="fa-solid fa-paper-plane"></i> Send Me the Next Guide
                        </button>
                    </form>
                    <p style="margin: 8px 0 0 0; font-size: 0.76rem; color: #64748b;">
                        Zero spam. All guides are 100% free. You can <a href="unsubscribe.html" style="color: var(--color-accent); text-decoration: underline;">unsubscribe or delete your data</a> anytime.
                    </p>
                </section>

                <div style="margin-top: 32px; text-align: center; display:flex; justify-content:center; gap:14px; flex-wrap:wrap;">
                    <button type="button" class="btn btn-primary" onclick="downloadGuidePdf('${escapeGuideTemplateHtml(d.pdfFile)}${versionTag}', '${escapeGuideTemplateHtml(pdfFileName)}', this)">
                        <i class="fa-solid fa-file-arrow-down"></i> Download Free PDF
                    </button>
                    <a href="family-guides.html" class="btn btn-secondary"><i class="fa-solid fa-arrow-left"></i> Back to All Family Guides</a>
                </div>
            </div>
        </section>
    </main>

    <!-- Hidden Google Form Target for Guides Club Opt-In -->
    <iframe name="guides_submit_target_iframe" id="guides_submit_target_iframe" style="display:none;"></iframe>
    <form id="native_guides_form" action="https://docs.google.com/forms/d/e/1FAIpQLScODeuHl2_gKBfoitmXdtpmIavjbk3pKyVq3ctHFOnhsgdObg/formResponse" method="POST" target="guides_submit_target_iframe" style="display:none;">
        <input type="hidden" name="entry.1934084784" id="guides_gform_optin">
        <input type="hidden" name="entry.1983797623" id="guides_gform_contact">
        <input type="hidden" name="entry.266837979" id="guides_gform_diary">
    </form>

    <footer class="site-footer">${getStaticFooterHtml()}</footer>
    <script src="script.js"><\/script>
</body>
</html>`;
}
window.buildFullGuidePageHtml = buildFullGuidePageHtml;

function buildCleanMetaDescription(rawSummary, maxLen = 155) {
    const text = String(rawSummary || '').replace(/<[^>]+>/g, ' ').trim();
    if (!text) return 'Sensory-friendly family theatre reviews, news, and accessibility guides across the West Midlands from Behind the Magic Curtain.';
    const firstPara = text.split(/\n\s*\n|\r?\n/).map(p => p.replace(/\s+/g, ' ').trim()).find(Boolean) || text.replace(/\s+/g, ' ').trim();
    if (firstPara.length <= maxLen) return firstPara;

    // Prefer a complete sentence boundary within 95..maxLen so snippets never cut off awkwardly mid-thought
    const windowStr = firstPara.slice(0, maxLen + 1);
    const sentenceMatches = [...windowStr.matchAll(/[.!?](?=\s|$)/g)];
    if (sentenceMatches.length > 0) {
        const lastEnd = sentenceMatches[sentenceMatches.length - 1].index + 1;
        if (lastEnd >= 95 && lastEnd <= maxLen) {
            return firstPara.slice(0, lastEnd).trim();
        }
    }

    const sliced = firstPara.slice(0, maxLen - 1);
    const lastSpace = sliced.lastIndexOf(' ');
    return (lastSpace > 95 ? sliced.slice(0, lastSpace) : sliced).replace(/[.,;:\s-]+$/, '') + '…';
}

const BTMC_UK_VENUES = [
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

let whatsOnStartDateManual = false;

function markWhatsOnStartDateManual() {
    const val = document.getElementById('wo-start-date')?.value || '';
    whatsOnStartDateManual = !!val;
}
window.markWhatsOnStartDateManual = markWhatsOnStartDateManual;

function resolveWhatsOnVenueMeta(venueRaw, regionRaw) {
    const venueStr = (venueRaw || '').trim();
    const regionStr = (regionRaw || 'West Midlands').trim();
    const hay = venueStr.toLowerCase();
    const matched = BTMC_UK_VENUES.find(v => v.match.some(k => hay.includes(k)));
    if (matched) {
        return {
            matched: true,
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
        matched: false,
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
        return { startDate: start, endDate: end, parsedEnd: expiryIso || '' };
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
        return { startDate: start, endDate: expiryIso || start, parsedEnd: expiryIso || '' };
    }

    const pad = n => String(n).padStart(2, '0');
    const years = [...cleaned.matchAll(/\b(20\d{2})\b/g)].map(m => parseInt(m[1], 10));
    const expYear = expiryIso ? parseInt(expiryIso.slice(0, 4), 10) : parseInt(todayIso.slice(0, 4), 10);
    const expMonth = expiryIso ? parseInt(expiryIso.slice(5, 7), 10) : parseInt(todayIso.slice(5, 7), 10);
    const monthPat = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

    const mDdm = cleaned.match(new RegExp(`^\\s*(\\d{1,2})\\s*[–—-]\\s*(\\d{1,2})\\s+(${monthPat})\\b(?:\\s*,?\\s*(20\\d{2}))?`, 'i'));
    const allDm = [...cleaned.matchAll(new RegExp(`\\b(\\d{1,2})\\s+(${monthPat})\\b(?:\\s*,?\\s*(20\\d{2}))?`, 'gi'))];
    const mMd = cleaned.match(new RegExp(`\\b(${monthPat})\\s+(\\d{1,2})(?:\\s*[–—-]\\s*(\\d{1,2}))?\\b(?:[^0-9]*(20\\d{2}))?`, 'i'));

    let day = null, month = null, year = null, parsedEnd = '';
    if (mDdm) {
        day = parseInt(mDdm[1], 10);
        const endDay = parseInt(mDdm[2], 10);
        month = months[mDdm[3].toLowerCase()];
        year = mDdm[4] ? parseInt(mDdm[4], 10) : (years[0] || expYear);
        parsedEnd = `${year}-${pad(month)}-${pad(endDay)}`;
    } else if (allDm.length > 0 && (!mMd || allDm[0].index <= mMd.index)) {
        const first = allDm[0];
        day = parseInt(first[1], 10);
        month = months[first[2].toLowerCase()];
        const last = allDm.length > 1 ? allDm[allDm.length - 1] : null;
        if (first[3]) {
            year = parseInt(first[3], 10);
        } else {
            const endYr = years.length ? years[years.length - 1] : expYear;
            const endM = last ? months[last[2].toLowerCase()] : expMonth;
            year = month > endM ? endYr - 1 : endYr;
        }
        if (last) {
            const lDay = parseInt(last[1], 10);
            const lMonth = months[last[2].toLowerCase()];
            const lYear = last[3] ? parseInt(last[3], 10) : (years.length ? years[years.length - 1] : year);
            parsedEnd = `${lYear}-${pad(lMonth)}-${pad(lDay)}`;
        } else {
            parsedEnd = `${year}-${pad(month)}-${pad(day)}`;
        }
    } else if (mMd) {
        month = months[mMd[1].toLowerCase()];
        day = parseInt(mMd[2], 10);
        year = mMd[4] ? parseInt(mMd[4], 10) : (years.length ? years[years.length - 1] : expYear);
        const endDay = mMd[3] ? parseInt(mMd[3], 10) : day;
        parsedEnd = `${year}-${pad(month)}-${pad(endDay)}`;
    }

    if (year && month && day) {
        let start = `${year}-${pad(month)}-${pad(day)}`;
        const endCandidate = expiryIso || parsedEnd || start;
        if (expiryIso && start > expiryIso) start = expiryIso;
        return { startDate: start, endDate: endCandidate >= start ? endCandidate : start, parsedEnd };
    }

    const fallbackStart = expiryIso && expiryIso < todayIso ? expiryIso : todayIso;
    return { startDate: fallbackStart, endDate: expiryIso || fallbackStart, parsedEnd: '' };
}

function handleWhatsOnDatesInput() {
    const datesVal = document.getElementById('wo-dates')?.value.trim() || '';
    const startEl = document.getElementById('wo-start-date');
    const expiryEl = document.getElementById('wo-expiry');
    if (datesVal) {
        const parsed = parseWhatsOnIsoDates({ dates: datesVal, expiryDate: expiryEl?.value || '' });
        if (startEl && !whatsOnStartDateManual && parsed.startDate) {
            startEl.value = parsed.startDate;
        }
        if (expiryEl && !expiryEl.value && parsed.parsedEnd) {
            expiryEl.value = parsed.parsedEnd;
        }
    }
    updateWhatsOnSeoPreview();
}
window.handleWhatsOnDatesInput = handleWhatsOnDatesInput;

function updateWhatsOnSeoPreview() {
    const datesBadge = document.getElementById('wo-seo-dates-badge');
    const venueBadge = document.getElementById('wo-seo-venue-badge');
    if (!datesBadge || !venueBadge) return;

    const datesVal = document.getElementById('wo-dates')?.value.trim() || '';
    const startVal = document.getElementById('wo-start-date')?.value || '';
    const expiryVal = document.getElementById('wo-expiry')?.value || '';
    const venueVal = document.getElementById('wo-venue')?.value.trim() || '';
    const regionVal = document.getElementById('wo-region')?.value.trim() || 'West Midlands';

    const { startDate, endDate } = parseWhatsOnIsoDates({ dates: datesVal, startDate: startVal, expiryDate: expiryVal });
    datesBadge.innerHTML = `<i class="fa-solid fa-circle-check" style="margin-right:4px;"></i> Dates: ${startDate} &rarr; ${endDate}`;

    if (!venueVal) {
        venueBadge.style.background = '#f1f5f9';
        venueBadge.style.color = '#334155';
        venueBadge.style.borderColor = '#cbd5e1';
        venueBadge.textContent = 'Venue Address: Enter venue above';
        return;
    }

    const vm = resolveWhatsOnVenueMeta(venueVal, regionVal);
    if (vm.matched) {
        venueBadge.style.background = '#ecfdf5';
        venueBadge.style.color = '#065f46';
        venueBadge.style.borderColor = '#a7f3d0';
        venueBadge.innerHTML = `<i class="fa-solid fa-circle-check" style="margin-right:4px;"></i> ${escapeGuideTemplateHtml(vm.address.streetAddress)}, ${escapeGuideTemplateHtml(vm.address.addressLocality)} ${escapeGuideTemplateHtml(vm.address.postalCode)}`;
    } else {
        venueBadge.style.background = '#fffbeb';
        venueBadge.style.color = '#92400e';
        venueBadge.style.borderColor = '#fde68a';
        venueBadge.innerHTML = `<i class="fa-solid fa-location-dot" style="margin-right:4px;"></i> Regional fallback: ${escapeGuideTemplateHtml(vm.address.addressLocality)}, ${escapeGuideTemplateHtml(vm.address.addressRegion)} (GB)`;
    }
}
window.updateWhatsOnSeoPreview = updateWhatsOnSeoPreview;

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
            if (accessFeatures.length > 0) eventObj.accessibilityFeature = accessFeatures;

            return {
                "@type": "ListItem",
                "position": index + 1,
                "item": eventObj
            };
        })
    };
}

function buildStaticWhatsOnCardsHtml(activeShows) {
    return activeShows.map(s => {
        const cleanDesc = (s.desc || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const imgSrc = s.image ? `images/${escapeGuideTemplateHtml(s.image)}` : 'images/paddington-the-musical.jpg';
        let tagsHtml = `<span class="tag tag-age">${escapeGuideTemplateHtml(s.age || 'Ages 4+')}</span>`;
        if (s.tags?.relaxed) tagsHtml += `<span class="tag tag-sensory"><i class="fa-solid fa-heart"></i> Relaxed</span>`;
        if (s.tags?.bsl) tagsHtml += `<span class="tag tag-touring"><i class="fa-solid fa-hands-asl-interpreting"></i> BSL</span>`;
        if (s.tags?.captioned) tagsHtml += `<span class="tag tag-age"><i class="fa-solid fa-closed-captioning"></i> Captioned</span>`;
        if (s.tags?.audioDescribed) tagsHtml += `<span class="tag tag-mature"><i class="fa-solid fa-headphones"></i> Audio Described</span>`;
        const btns = [];
        if (s.ticketLink) btns.push(`<a href="${escapeGuideTemplateHtml(s.ticketLink)}" class="btn btn-secondary" target="_blank" rel="noopener noreferrer">Book Tickets</a>`);
        if (s.siteLink) btns.push(`<a href="${escapeGuideTemplateHtml(s.siteLink)}" class="btn btn-secondary" target="_blank" rel="noopener noreferrer">Production Website</a>`);
        return `                <article class="listing-card">
                    <div class="listing-image">
                        <img src="${imgSrc}" alt="${escapeGuideTemplateHtml(s.title)}" loading="lazy" decoding="async">
                    </div>
                    <div class="listing-content">
                        <h3>${escapeGuideTemplateHtml(s.title)}</h3>
                        <div class="card-tags">${tagsHtml}</div>
                        <ul class="listing-info">
                            <li><i class="fa-solid fa-location-dot"></i> <span>${escapeGuideTemplateHtml(s.venue)}</span></li>
                            <li><i class="fa-solid fa-calendar-days"></i> <span>${escapeGuideTemplateHtml(s.dates)}</span></li>
                            ${s.runtime ? `<li><i class="fa-solid fa-clock"></i> <span>${escapeGuideTemplateHtml(s.runtime)}</span></li>` : ''}
                        </ul>
                        <p>${escapeGuideTemplateHtml(cleanDesc)}</p>
                        <div style="margin-top: auto; display: flex; gap: 12px; flex-wrap: wrap;">
                            ${btns.join('\n                            ')}
                        </div>
                    </div>
                </article>`;
    }).join('\n\n');
}

function resolveReviewTheaterEventSchema(d, cleanSummary, accessFeatures = []) {
    const primaryHaystack = `${d.slug || ''} ${d.title || ''} ${d.subtitle || ''} ${d.summary || ''}`.toLowerCase();
    const secondaryHaystack = `${d.bodyHtml || ''}`.toLowerCase();
    const venue = BTMC_UK_VENUES.find(v => v.match.some(k => primaryHaystack.includes(k)))
        || BTMC_UK_VENUES.find(v => v.match.some(k => secondaryHaystack.includes(k)))
        || BTMC_UK_VENUES[1];
    const baseDateStr = (d.startDate || d.dateDrafted || d.dateModified || '2026-11-25').substring(0, 10);
    let endDateStr = d.endDate ? String(d.endDate).substring(0, 10) : '';
    if (!endDateStr) {
        const dt = new Date(`${baseDateStr}T12:00:00Z`);
        if (!isNaN(dt.getTime())) {
            dt.setUTCDate(dt.getUTCDate() + 28);
            endDateStr = dt.toISOString().substring(0, 10);
        } else {
            endDateStr = baseDateStr;
        }
    }

    const todayIso = new Date().toISOString().substring(0, 10);
    const isPastRun = Boolean(endDateStr && endDateStr < todayIso);

    return {
        "@type": "TheaterEvent",
        "name": d.title,
        "description": buildCleanMetaDescription(cleanSummary, 155),
        "startDate": baseDateStr,
        "endDate": endDateStr,
        "eventStatus": "https://schema.org/EventScheduled",
        "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
        "image": [`https://behindthemagiccurtain.co.uk/images/${d.mainImage}`],
        "location": {
            "@type": "Place",
            "name": venue.name,
            "address": {
                "@type": "PostalAddress",
                "streetAddress": venue.streetAddress,
                "addressLocality": venue.addressLocality,
                "addressRegion": venue.addressRegion,
                "postalCode": venue.postalCode,
                "addressCountry": "GB"
            }
        },
        "performer": {
            "@type": "PerformingGroup",
            "name": `${d.title} Cast & Production Company`
        },
        "organizer": {
            "@type": "Organization",
            "name": venue.name,
            "url": venue.url
        },
        "offers": {
            "@type": "Offer",
            "url": venue.url,
            "price": "15.00",
            "priceCurrency": "GBP",
            "availability": isPastRun ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
            "validFrom": baseDateStr
        },
        ...(accessFeatures.length > 0 && { "accessibilityFeature": [...new Set(accessFeatures)] })
    };
}

function buildFullNewsPageHtml(d, allNews = null) {
    const isDraft = d.status === 'draft' || !d.datePublished;
    const formattedDate = d.datePublished 
        ? new Date(d.datePublished).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
        : 'Draft (Not Published)';
    const canonicalUrl = `https://behindthemagiccurtain.co.uk/${d.slug}`;
    const robotsDirective = isDraft ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1';
    const cleanSummary = (d.summary || '').replace(/\s+/g, ' ').trim();
    const metaDesc = buildCleanMetaDescription(d.summary, 155);
    const uniqueGallery = [...new Set((Array.isArray(d.galleryImages) ? d.galleryImages : []).filter(imgName => imgName && imgName !== d.mainImage))];
    
    let gallerySection = '';
    if (uniqueGallery.length > 0) {
        gallerySection = `
        <div class="review-gallery">
            <h2>Photo Gallery</h2>
            <div class="swiper btmc-swiper">
                <div class="swiper-wrapper">
                    ${uniqueGallery.map((imgName, idx) => `
                    <div class="swiper-slide">
                        <img src="images/${imgName}" alt="Gallery photo ${idx + 1} of ${uniqueGallery.length} for ${escapeGuideTemplateHtml(d.title)}" loading="lazy">
                    </div>`).join('\n')}
                </div>
                <div class="swiper-pagination"></div>
                <div class="swiper-button-prev" aria-label="Previous slide"></div>
                <div class="swiper-button-next" aria-label="Next slide"></div>
            </div>
        </div>`;
    }

    let detailsCardSection = '';
    if (d.detailsHtml && d.detailsHtml.trim()) {
        detailsCardSection = `
        <article class="news-details-box">
            ${d.detailsHtml}
        </article>`;
    }

    const schemaDatePublished = d.datePublished || d.dateDrafted || d.dateModified || new Date().toISOString();
    const schemaDateModified = d.dateModified || schemaDatePublished;

    const newsSchema = JSON.stringify({
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "BreadcrumbList",
                "@id": `${canonicalUrl}#breadcrumb`,
                "itemListElement": [
                    { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://behindthemagiccurtain.co.uk/" },
                    { "@type": "ListItem", "position": 2, "name": "News", "item": "https://behindthemagiccurtain.co.uk/news.html" },
                    { "@type": "ListItem", "position": 3, "name": d.title, "item": canonicalUrl }
                ]
            },
            {
                "@type": "NewsArticle",
                "@id": `${canonicalUrl}#newsarticle`,
                "mainEntityOfPage": canonicalUrl,
                "headline": d.title,
                "articleSection": d.category || "Theatre News",
                "image": [`https://behindthemagiccurtain.co.uk/images/${d.mainImage}`],
                "datePublished": schemaDatePublished,
                "dateModified": schemaDateModified,
                "inLanguage": "en-GB",
                "author": [{
                    "@type": "Person",
                    "name": d.author,
                    "jobTitle": "Theatre Critic & Features Writer",
                    "url": "https://behindthemagiccurtain.co.uk/"
                }],
                "publisher": {
                    "@type": "Organization",
                    "name": "Behind the Magic Curtain",
                    "url": "https://behindthemagiccurtain.co.uk/",
                    "logo": {
                        "@type": "ImageObject",
                        "url": "https://behindthemagiccurtain.co.uk/images/logo.webp"
                    }
                },
                "description": metaDesc
            }
        ]
    });

    return `<!DOCTYPE html>
<html lang="en-GB">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeGuideTemplateHtml(d.title)} | Behind the Magic Curtain</title>
    
    <!-- BTMC Favicons -->
    <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
    <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png">
    <link rel="icon" type="image/png" sizes="512x512" href="/favicon-512x512.png">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">
    <link rel="icon" href="/favicon.ico">

    <meta name="description" content="${escapeGuideTemplateHtml(metaDesc)}">
    <meta name="robots" content="${robotsDirective}">
    <link rel="canonical" href="${canonicalUrl}">
    <link rel="alternate" type="application/rss+xml" title="Behind the Magic Curtain News &amp; Reviews RSS Feed" href="https://behindthemagiccurtain.co.uk/rss.xml">
    <meta property="og:type" content="article">
    <meta property="og:site_name" content="Behind the Magic Curtain">
    <meta property="og:locale" content="en_GB">
    <meta property="og:url" content="${canonicalUrl}">
    <meta property="og:title" content="${escapeGuideTemplateHtml(d.title)} | Behind the Magic Curtain">
    <meta property="og:description" content="${escapeGuideTemplateHtml(metaDesc)}">
    <meta property="og:image" content="https://behindthemagiccurtain.co.uk/images/${escapeGuideTemplateHtml(d.mainImage)}">
    <meta property="article:published_time" content="${escapeGuideTemplateHtml(schemaDatePublished)}">
    <meta property="article:modified_time" content="${escapeGuideTemplateHtml(schemaDateModified)}">
    <meta property="article:section" content="${escapeGuideTemplateHtml(d.category || 'Theatre News')}">
    <meta property="article:author" content="https://behindthemagiccurtain.co.uk/">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeGuideTemplateHtml(d.title)} | Behind the Magic Curtain">
    <meta name="twitter:description" content="${escapeGuideTemplateHtml(metaDesc)}">
    <meta name="twitter:image" content="https://behindthemagiccurtain.co.uk/images/${escapeGuideTemplateHtml(d.mainImage)}">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&family=Poppins:wght@400;500;600;700&family=Raleway:wght@500;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="style.css">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.css">
    <script type="application/ld+json">
    ${newsSchema}
    <\/script>
</head>
<body>
    <header class="site-header">
        <div class="container">
            <div class="logo"><a href="/">Behind the Magic Curtain</a></div>
            <nav class="main-nav" aria-label="Main Navigation"><button class="nav-toggle" aria-label="Toggle navigation menu"><span class="hamburger"></span></button>
                <ul>
                    ${getStaticHeaderNavHtml('news.html')}
                </ul>
            </nav>
        </div>
    </header>
    <main>
        <section class="page-header">
            <div class="container" style="max-width: 820px;">
                <div style="display:flex; justify-content:center; gap:12px; align-items:center; margin-bottom:12px;">
                    <span class="tag" style="background:var(--color-accent);">${escapeGuideTemplateHtml(d.category || 'News')}</span>
                    <time datetime="${d.datePublished}" style="font-size:0.85rem; color:var(--color-text-light);"><i class="fa-regular fa-clock"></i> ${formattedDate}</time>
                </div>
                <h1>${escapeGuideTemplateHtml(d.title)}</h1>
                ${cleanSummary ? `<p class="news-standfirst">${escapeGuideTemplateHtml(cleanSummary)}</p>` : ''}
                <p style="font-size:1.15rem; color:var(--color-text-light); margin-top:12px;">By <strong>${escapeGuideTemplateHtml(d.author)}</strong></p>
            </div>
        </section>
        <section class="page-content">
            <div class="container content-article">
                <img src="images/${d.mainImage}" alt="${escapeGuideTemplateHtml(d.title)}" class="review-main-image" fetchpriority="high" decoding="async">
                ${d.bodyHtml}
                ${gallerySection}
                ${detailsCardSection}
                <div style="margin-top: 40px; text-align: center;">
                    <a href="news.html" class="btn btn-secondary"><i class="fa-solid fa-arrow-left"></i> Back to All News</a>
                </div>
            </div>
${buildMoreArticlesSectionHtml('news', d.slug, allNews || currentCache.news || [])}
        </section>
    </main>
    <footer class="site-footer">${getStaticFooterHtml()}</footer>
    <script src="https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js"><\/script>
    <script src="script.js?v=2.2.0"><\/script>
</body>
</html>`;
}


function buildFullReviewPageHtml(d, allReviews = null) {
    const ratingPercent = (parseFloat(d.rating) / 5) * 100;
    const canonicalUrl = `https://behindthemagiccurtain.co.uk/${d.slug}`;
    const isDraft = d.status === 'draft';
    const robotsDirective = isDraft ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1';
    const cleanSummary = (d.summary || '').replace(/\s+/g, ' ').trim();
    const metaDesc = buildCleanMetaDescription(d.summary, 155);
    const uniqueGallery = [...new Set((Array.isArray(d.galleryImages) ? d.galleryImages : []).filter(imgName => imgName && imgName !== d.mainImage))];

    let tags = `<span class="tag tag-age">${escapeGuideTemplateHtml(d.age)}</span>`;
    if (d.tags?.adhd) tags += `\n<span class="tag tag-adhd">Sensory Strategy</span>`;
    if (d.tags?.sensory) tags += `\n<span class="tag tag-sensory">Sensory Notes</span>`;
    if (d.tags?.mature) tags += `\n<span class="tag tag-mature">Mature themes</span>`;

    let tipsSection = '';
    if (d.tipsHtml && d.tipsHtml.trim()) {
        const trimmedTips = d.tipsHtml.trim();
        const wrappedTips = (/^<(ul|ol)\b/i.test(trimmedTips) || !/<li\b/i.test(trimmedTips))
            ? trimmedTips
            : `<ul>\n${trimmedTips}\n</ul>`;
        tipsSection = `<article>\n<h3>Sensory Strategies &amp; Parent Insights</h3>\n${wrappedTips}\n</article>`;
    } else if (d.tips && d.tips.length > 0) {
        tipsSection = `<article>\n<h3>Sensory Strategies &amp; Parent Insights</h3>\n<ul>\n${d.tips.map(t => `<li>${t}</li>`).join('\n')}\n</ul>\n</article>`;
    }

    let gallerySection = '';
    if (uniqueGallery.length > 0) {
        gallerySection = `
        <div class="review-gallery">
            <h2>Production Gallery</h2>
            <div class="swiper btmc-swiper">
                <div class="swiper-wrapper">
                    ${uniqueGallery.map((imgName, idx) => `
                    <div class="swiper-slide">
                        <img src="images/${imgName}" alt="Production scene ${idx + 1} of ${uniqueGallery.length} from ${escapeGuideTemplateHtml(d.title)}" loading="lazy">
                    </div>`).join('\n')}
                </div>
                <div class="swiper-pagination"></div>
                <div class="swiper-button-prev" aria-label="Previous slide"></div>
                <div class="swiper-button-next" aria-label="Next slide"></div>
            </div>
        </div>`;
    }

    const accessFeatures = [];
    if (d.tags?.adhd) accessFeatures.push("RelaxedPerformance", "NeurodivergentAccessible");
    if (d.tags?.sensory) accessFeatures.push("SensoryFriendly");

    const reviewSchema = JSON.stringify({
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "BreadcrumbList",
                "@id": `${canonicalUrl}#breadcrumb`,
                "itemListElement": [
                    { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://behindthemagiccurtain.co.uk/" },
                    { "@type": "ListItem", "position": 2, "name": "Reviews", "item": "https://behindthemagiccurtain.co.uk/reviews.html" },
                    { "@type": "ListItem", "position": 3, "name": d.title, "item": canonicalUrl }
                ]
            },
            {
                "@type": "Review",
                "@id": `${canonicalUrl}#review`,
                "url": canonicalUrl,
                "inLanguage": "en-GB",
                "name": `${d.title} Sensory Review`,
                "reviewBody": cleanSummary,
                "datePublished": (d.dateDrafted || d.dateModified || "2026-11-25").substring(0, 10),
                "dateModified": (d.dateModified || d.dateDrafted || "2026-11-25").substring(0, 10),
                "author": {
                    "@type": "Person",
                    "name": "Katy Rose Meaney",
                    "jobTitle": "Theatre Critic & Features Writer",
                    "url": "https://behindthemagiccurtain.co.uk/"
                },
                "publisher": {
                    "@type": "Organization",
                    "name": "Behind the Magic Curtain",
                    "url": "https://behindthemagiccurtain.co.uk/",
                    "logo": {
                        "@type": "ImageObject",
                        "url": "https://behindthemagiccurtain.co.uk/images/logo.webp"
                    }
                },
                "itemReviewed": resolveReviewTheaterEventSchema(d, cleanSummary, accessFeatures),
                "reviewRating": {
                    "@type": "Rating",
                    "ratingValue": d.rating,
                    "bestRating": "5"
                }
            }
        ]
    });

    return `<!DOCTYPE html>
<html lang="en-GB">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeGuideTemplateHtml(d.title)} Review & Sensory Guide | Behind the Magic Curtain</title>
    
    <!-- BTMC Favicons -->
    <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
    <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png">
    <link rel="icon" type="image/png" sizes="512x512" href="/favicon-512x512.png">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">
    <link rel="icon" href="/favicon.ico">

    <meta name="description" content="${escapeGuideTemplateHtml(metaDesc)}">
    <meta name="robots" content="${robotsDirective}">
    <link rel="canonical" href="${canonicalUrl}">
    <link rel="alternate" type="application/rss+xml" title="Behind the Magic Curtain News &amp; Reviews RSS Feed" href="https://behindthemagiccurtain.co.uk/rss.xml">
    <meta property="og:type" content="article">
    <meta property="og:site_name" content="Behind the Magic Curtain">
    <meta property="og:locale" content="en_GB">
    <meta property="og:url" content="${canonicalUrl}">
    <meta property="og:title" content="${escapeGuideTemplateHtml(d.title)} Review & Sensory Guide | Behind the Magic Curtain">
    <meta property="og:description" content="${escapeGuideTemplateHtml(metaDesc)}">
    <meta property="og:image" content="https://behindthemagiccurtain.co.uk/images/${escapeGuideTemplateHtml(d.mainImage)}">
    <meta property="article:published_time" content="${escapeGuideTemplateHtml((d.dateDrafted || d.dateModified || '2026-11-25').substring(0, 10))}">
    <meta property="article:modified_time" content="${escapeGuideTemplateHtml((d.dateModified || d.dateDrafted || '2026-11-25').substring(0, 10))}">
    <meta property="article:section" content="Theatre Reviews">
    <meta property="article:author" content="https://behindthemagiccurtain.co.uk/">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeGuideTemplateHtml(d.title)} Review & Sensory Guide | Behind the Magic Curtain">
    <meta name="twitter:description" content="${escapeGuideTemplateHtml(metaDesc)}">
    <meta name="twitter:image" content="https://behindthemagiccurtain.co.uk/images/${escapeGuideTemplateHtml(d.mainImage)}">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&family=Poppins:wght@400;500;600;700&family=Raleway:wght@500;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="style.css">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.css">
    <script type="application/ld+json">
    ${reviewSchema}
    <\/script>
</head>
<body>
    <header class="site-header">
        <div class="container">
            <div class="logo"><a href="/">Behind the Magic Curtain</a></div>
            <nav class="main-nav" aria-label="Main Navigation"><button class="nav-toggle" aria-label="Toggle navigation menu"><span class="hamburger"></span></button>
                <ul>
                    ${getStaticHeaderNavHtml('reviews.html')}
                </ul>
            </nav>
        </div>
    </header>
    <main>
        <section class="review-header page-header">
            <div class="container">
                <h1>${escapeGuideTemplateHtml(d.title)}</h1>
                <p class="review-subtitle">${escapeGuideTemplateHtml(d.subtitle)}</p>
                <div class="star-rating" role="img" aria-label="Rated ${d.rating} out of 5 stars">
                    <div class="stars-empty"><i class="fa-regular fa-star"></i><i class="fa-regular fa-star"></i><i class="fa-regular fa-star"></i><i class="fa-regular fa-star"></i><i class="fa-regular fa-star"></i></div>
                    <div class="stars-full" style="width: ${ratingPercent}%;"><i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i><i class="fa-solid fa-star"></i></div>
                </div>
                <div class="card-tags">${tags}</div>
            </div>
        </section>
        <section class="page-content">
            <div class="container content-article">
                <img src="images/${d.mainImage}" alt="${escapeGuideTemplateHtml(d.altText || d.title)}" class="review-main-image" fetchpriority="high" decoding="async">
                <h2>Our Family Verdict</h2>
                ${d.bodyHtml}
                ${gallerySection}
                ${tipsSection}
                <div style="margin-top: 40px; text-align: center;">
                    <a href="reviews.html" class="btn btn-secondary"><i class="fa-solid fa-arrow-left"></i> Back to All Reviews</a>
                </div>
            </div>
${buildMoreArticlesSectionHtml('reviews', d.slug, allReviews || currentCache.reviews || [])}
        </section>
    </main>
    <footer class="site-footer">${getStaticFooterHtml()}</footer>
    <script src="https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js"><\/script>
    <script src="script.js?v=2.2.0"><\/script>
</body>
</html>`;
}
   
/* --- 7. Table Rendering & Drag/Drop Reordering --- */
async function loadManagementDashboard() {
    const creds = getCredentials();

    async function loadData(path) {
        if (creds && creds.owner && creds.repo && creds.token) {
            try {
                return await fetchJsonFile(creds.owner, creds.repo, creds.token, path);
            } catch (err) {
                console.warn(`GitHub fetch failed for ${path}, trying local fallback:`, err);
            }
        }
        const res = await fetch(`${path}?_cb=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`Could not load ${path}`);
        return await res.json();
    }

    try {
        const reviews = await loadData('data/reviews.json');
        currentCache.reviews = reviews.sort((a,b) => ((a.order !== undefined ? Number(a.order) : Number(a.rank)) || 0) - ((b.order !== undefined ? Number(b.order) : Number(b.rank)) || 0));
        renderDraggableTable('reviews', 'manage-reviews-table-container', currentCache.reviews);
    } catch (err) {}

    try {
        const whatson = await loadData('data/whatson.json');
        currentCache.whatson = whatson.sort((a,b) => (Number(a.rank)||0) - (Number(b.rank)||0));
        renderDraggableTable('whatson', 'manage-whatson-table-container', currentCache.whatson);
    } catch (err) {}

    try {
        const guides = await loadData('data/guides.json');
        currentCache.guides = guides.sort((a,b) => ((a.order !== undefined ? Number(a.order) : Number(a.rank)) || 0) - ((b.order !== undefined ? Number(b.order) : Number(b.rank)) || 0));
        renderDraggableTable('guides', 'manage-guides-table-container', currentCache.guides);
    } catch (err) {}

    try {
        const remoteTheatres = await loadData('data/theatres.json');
        let localTheatres = [];
        try {
            const localRes = await fetch(`data/theatres.json?_cb=${Date.now()}`, { cache: 'no-store' });
            if (localRes.ok) localTheatres = await localRes.json();
        } catch (e) {}

        // Merge local additions/standardized profiles if remote has fewer entries
        let mergedTheatres = Array.isArray(remoteTheatres) ? [...remoteTheatres] : [];
        if (Array.isArray(localTheatres) && localTheatres.length > 0) {
            if (mergedTheatres.length < localTheatres.length) {
                const remoteMap = new Map(mergedTheatres.map(t => [t.id, t]));
                mergedTheatres = localTheatres.map(lt => {
                    const rt = remoteMap.get(lt.id);
                    if (!rt) return lt;
                    // Use standardized/expanded profile if remote had short placeholder or inline span
                    const useLocal = (rt.accessibility || '').includes('font-size: 15.2px') || (rt.accessibility || '').length < (lt.accessibility || '').length;
                    return useLocal ? { ...rt, accessibility: lt.accessibility, relaxed: lt.relaxed, website: lt.website || rt.website, image: rt.image || lt.image } : rt;
                });
                // Append any custom remote entries not in localTheatres
                const localIds = new Set(localTheatres.map(lt => lt.id));
                remoteTheatres.forEach(rt => {
                    if (!localIds.has(rt.id)) mergedTheatres.push(rt);
                });
                mergedTheatres.forEach((t, i) => t.rank = i + 1);
            }
        }

        currentCache.theatres = mergedTheatres.sort((a,b) => (Number(a.rank)||0) - (Number(b.rank)||0));
        updateTheatreLocationDatalist(currentCache.theatres);
        renderDraggableTable('theatres', 'manage-theatres-table-container', currentCache.theatres);
    } catch (err) {}

    try {
        const news = await loadData('data/news.json');
        currentCache.news = news.sort((a,b) => ((a.order !== undefined ? Number(a.order) : Number(a.rank)) || 0) - ((b.order !== undefined ? Number(b.order) : Number(b.rank)) || 0));
        renderDraggableTable('news', 'manage-news-table-container', currentCache.news);
    } catch (err) {}

    try {
        const dlp = await loadData('data/disneyland.json');
        currentCache.disneyland = dlp;
        renderDisneylandTable('manage-disneyland-table-container', currentCache.disneyland);
    } catch (err) {}

    loadNavToggles();
}

function updateTheatreLocationDatalist(theatres = []) {
    const datalist = document.getElementById('th-location-datalist');
    if (!datalist) return;
    const locations = [...new Set(theatres.map(t => (t.location || '').trim()).filter(Boolean))];
    datalist.innerHTML = locations.map(loc => `<option value="${loc}"></option>`).join('');
}

async function moveItemRank(type, index, direction) {
    const list = currentCache[type];
    if (!Array.isArray(list)) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= list.length) return;

    const [movedItem] = list.splice(index, 1);
    list.splice(targetIndex, 0, movedItem);

    if (type === 'reviews' || type === 'news' || type === 'guides') {
        let publishedRank = 1;
        let draftRank = 1000;
        list.forEach((item, idx) => {
            item.order = idx + 1;
            if (item.status === 'published') {
                item.rank = publishedRank++;
            } else {
                item.rank = draftRank++;
            }
        });
    } else {
        list.forEach((item, idx) => item.rank = idx + 1);
    }

    const containerMap = {
        reviews: 'manage-reviews-table-container',
        whatson: 'manage-whatson-table-container',
        guides: 'manage-guides-table-container',
        theatres: 'manage-theatres-table-container',
        news: 'manage-news-table-container'
    };
    if (type === 'theatres') updateTheatreLocationDatalist(list);
    renderDraggableTable(type, containerMap[type], list);

    const creds = getCredentials();
    if (!creds) return;
    showToast(`⏳ Saving new ${type} order...`, 'status-loading');
    try {
        await commitGitHubFile(creds.owner, creds.repo, creds.token, `data/${type}.json`, btoa(unescape(encodeURIComponent(JSON.stringify(list, null, 2)))), `Re-order ${type}`);
        if (type === 'whatson') {
            await syncWhatsOnStaticPage(creds, list);
            await syncRepositorySitemap(creds);
        } else if (type === 'reviews' || type === 'news' || type === 'guides') {
            await syncRepositorySitemap(creds, { [type]: list });
        }
        showToast(`✅ ${type} order & live pages updated!`, 'status-success');
    } catch (err) {
        showToast(`❌ Failed to save order: ${err.message}`, 'status-error');
    }
}
window.moveItemRank = moveItemRank;

async function changeTheatreLocationInline(id, newLocation) {
    const cleanLoc = (newLocation || '').trim();
    if (!cleanLoc) return;
    const list = currentCache.theatres || [];
    const target = list.find(t => t.id === id);
    if (!target || target.location === cleanLoc) return;

    target.location = cleanLoc;
    updateTheatreLocationDatalist(list);
    renderDraggableTable('theatres', 'manage-theatres-table-container', list);

    const creds = getCredentials();
    if (!creds) return;
    showToast(`⏳ Moving "${target.name}" to ${cleanLoc}...`, 'status-loading');
    try {
        await commitGitHubFile(creds.owner, creds.repo, creds.token, 'data/theatres.json', btoa(unescape(encodeURIComponent(JSON.stringify(list, null, 2)))), `Move theatre ${target.name} to ${cleanLoc}`);
        showToast(`✅ Moved "${target.name}" to ${cleanLoc}!`, 'status-success');
    } catch (err) {
        showToast(`❌ Error saving location: ${err.message}`, 'status-error');
    }
}
window.changeTheatreLocationInline = changeTheatreLocationInline;

function renderDraggableTable(type, containerId, items) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (items.length === 0) {
        container.innerHTML = `<p style="color:#666; padding:15px 0;">No ${type} entries found.</p>`;
        return;
    }

    let tableHtml = `
        <table class="crud-table" id="table-${type}">
            <thead>
                <tr>
                    <th style="width: 120px;">Rank &amp; Order</th>
                    <th>${type === 'theatres' ? 'Theatre / Venue' : (type === 'whatson' ? 'Show Title' : (type === 'guides' ? 'Family Guide Title' : 'Title'))}</th>
                    ${(type === 'reviews' || type === 'whatson' || type === 'news' || type === 'guides') ? '<th style="width: 160px;">Slot</th>' : ''}
                    ${type === 'whatson' ? '<th>Venue</th><th style="min-width: 170px;">Filter Tags</th><th>End Date</th>' : ''}
                    ${type === 'guides' ? '<th>Edition / Season</th><th>SEO &amp; UTM Index</th>' : ''}
                    ${type === 'theatres' ? '<th style="width: 220px;">City / Location (Editable)</th>' : ''}
                    ${type === 'news' ? '<th>Category</th><th>Publication Date</th>' : ''}
                    <th style="width: 180px;">Actions</th>
                </tr>
            </thead>
            <tbody>
    `;

    let publishedCount = 0;
    let whatsonActiveCount = 0;
    const todayStr = new Date().toISOString().split('T')[0];

    items.forEach((item, index) => {
        const isDraft = item.status === 'draft';
        const isExpired = type === 'whatson' && !!(item.expiryDate && item.expiryDate < todayStr);

        let rankBadgeHtml = '';
        if (isDraft) {
            rankBadgeHtml = `<span class="rank-badge rank-badge-draft">Draft</span>`;
        } else {
            if (type === 'reviews' || type === 'news' || type === 'guides') {
                publishedCount++;
                rankBadgeHtml = `<span class="rank-badge">#${publishedCount}</span>`;
            } else {
                rankBadgeHtml = `<span class="rank-badge">#${index + 1}</span>`;
            }
        }

        if (type === 'whatson' && !isDraft && !isExpired) {
            whatsonActiveCount++;
        }

        let titleContent = `<strong>${item.title || item.name}</strong>`;
        if (type === 'theatres' && item.image) {
            titleContent = `
                <div style="display:flex; align-items:center; gap:10px;">
                    <img src="images/${item.image}" alt="${item.name}" style="width:48px; height:36px; object-fit:cover; border-radius:4px; border:1px solid #cbd5e1; flex-shrink:0;" onerror="this.style.display='none'">
                    <div>
                        <strong>${item.name}</strong>
                        <div style="font-size:0.74rem; color:#64748b;">${item.image}</div>
                    </div>
                </div>
            `;
        } else if (type === 'guides' && item.coverImage) {
            titleContent = `
                <div style="display:flex; align-items:center; gap:10px;">
                    <img src="images/${item.coverImage}" alt="${item.title}" style="width:38px; height:52px; object-fit:cover; border-radius:4px; border:1px solid #cbd5e1; flex-shrink:0;" onerror="this.style.display='none'">
                    <div>
                        <strong>${item.title}</strong>
                        <div style="font-size:0.74rem; color:#64748b;">${item.pdfFile || ''}</div>
                    </div>
                </div>
            `;
        }
        if (isDraft) {
            titleContent += ` <span class="badge-status-draft"><i class="fa-solid fa-file-pen"></i> Draft</span>`;
        }

        let slotHtml = '';
        if (type === 'reviews' || type === 'news') {
            if (isDraft) {
                slotHtml = `<td><span class="badge-draft-slot"><i class="fa-solid fa-eye-slash"></i> Hidden (Draft)</span></td>`;
            } else {
                slotHtml = `<td>${publishedCount <= 3 ? `<span class="badge-featured">Homepage #${publishedCount}</span>` : '<span style="color:#888; font-size:0.85rem;">Directory</span>'}</td>`;
            }
        } else if (type === 'guides') {
            if (isDraft) {
                slotHtml = `<td><span class="badge-draft-slot"><i class="fa-solid fa-eye-slash"></i> Hidden (Draft)</span></td>`;
            } else {
                slotHtml = `<td>${publishedCount === 1 ? `<span class="badge-featured">Featured Issue #1</span>` : '<span style="color:#888; font-size:0.85rem;">Archive Shelf</span>'}</td>`;
            }
        } else if (type === 'whatson') {
            if (isDraft) {
                slotHtml = `<td><span class="badge-draft-slot"><i class="fa-solid fa-eye-slash"></i> Hidden (Draft)</span></td>`;
            } else if (isExpired) {
                slotHtml = `<td><span class="badge-draft-slot" style="color:#b91c1c;"><i class="fa-solid fa-clock-rotate-left"></i> Expired (Hidden)</span></td>`;
            } else {
                slotHtml = `<td>${whatsonActiveCount <= 3 ? `<span class="badge-featured">Homepage #${whatsonActiveCount}</span>` : '<span style="color:#888; font-size:0.85rem;">Directory</span>'}</td>`;
            }
        }

        let newsMetaHtml = '';
        if (type === 'news') {
            const dateStr = item.datePublished 
                ? (item.datePublished.substring(0, 10)) 
                : '<span style="color:#64748b; font-style:italic; font-size:0.85rem;"><i class="fa-solid fa-clock"></i> Draft (Not Published)</span>';
            newsMetaHtml = `<td>${item.category || 'News'}</td><td>${dateStr}</td>`;
        }

        let guidesMetaHtml = '';
        if (type === 'guides') {
            const linkCount = Array.isArray(item.extractedLinks) ? item.extractedLinks.length : 0;
            const pgCount = item.pageCount || 16;
            guidesMetaHtml = `
                <td><span class="tag" style="background:#f1f5f9; color:#334155; font-size:0.75rem;">${item.season || 'Seasonal'}</span></td>
                <td><span style="font-size:0.8rem; color:#00838f; font-weight:600;"><i class="fa-solid fa-check-double"></i> ${pgCount} Pages &bull; ${linkCount} UTM Links</span></td>
            `;
        }

        const upDisabled = index === 0 ? 'disabled style="opacity:0.3; cursor:not-allowed;"' : '';
        const downDisabled = index === items.length - 1 ? 'disabled style="opacity:0.3; cursor:not-allowed;"' : '';

        const editHandler = type === 'reviews'
            ? `enterEditReview('${item.id}')`
            : (type === 'whatson'
                ? `enterEditWhatsOn('${item.id}')`
                : (type === 'guides'
                    ? `enterEditGuide('${item.id}')`
                    : (type === 'theatres'
                        ? `enterEditTheatre('${item.id}')`
                        : `enterEditNews('${item.id}')`)));

        tableHtml += `
            <tr class="draggable-row" draggable="true" data-type="${type}" data-index="${index}">
                <td>
                    <div style="display:flex; align-items:center; gap:6px;">
                        <span class="grab-handle" title="Drag to reorder"><i class="fa-solid fa-bars"></i></span>
                        ${rankBadgeHtml}
                        <span style="display:inline-flex; flex-direction:column; gap:2px; margin-left:2px;">
                            <button type="button" onclick="moveItemRank('${type}', ${index}, -1)" title="Move Up" ${upDisabled} style="background:#f1f5f9; border:1px solid #cbd5e1; border-radius:3px; padding:1px 5px; font-size:0.65rem; cursor:pointer; line-height:1;"><i class="fa-solid fa-chevron-up"></i></button>
                            <button type="button" onclick="moveItemRank('${type}', ${index}, 1)" title="Move Down" ${downDisabled} style="background:#f1f5f9; border:1px solid #cbd5e1; border-radius:3px; padding:1px 5px; font-size:0.65rem; cursor:pointer; line-height:1;"><i class="fa-solid fa-chevron-down"></i></button>
                        </span>
                    </div>
                </td>
                <td>${titleContent}</td>
                ${slotHtml}
                ${type === 'whatson' ? `
                    <td>${item.venue}</td>
                    <td>
                        <div style="display:flex; flex-wrap:wrap; gap:4px; align-items:center;">
                            <span class="tag" style="font-size:0.72rem; background:#f1f5f9; color:#334155; margin:0;">${item.category || 'theatre'}</span>
                            <span class="tag" style="font-size:0.72rem; background:#e0f2fe; color:#0369a1; margin:0;">${item.region || 'West Midlands'}</span>
                            <span class="tag tag-age" style="font-size:0.72rem; margin:0;">${item.age || 'All Ages'}</span>
                            ${item.isTouring ? '<span class="tag tag-touring" style="font-size:0.7rem; margin:0;"><i class="fa-solid fa-route"></i> Tour</span>' : ''}
                        </div>
                    </td>
                    <td>${item.expiryDate || '<span style="color:#aaa;">No Expiry</span>'}</td>
                ` : ''}
                ${guidesMetaHtml}
                ${type === 'theatres' ? `
                    <td>
                        <input type="text" value="${(item.location || '').replace(/"/g, '&quot;')}" list="th-location-datalist" title="Change city/location group and press Enter or click away" onchange="changeTheatreLocationInline('${item.id}', this.value)" style="width:100%; padding:6px 10px; font-size:0.84rem; border:1px solid #cbd5e1; border-radius:6px; background:#f8fafc; font-weight:600; color:#1e293b;">
                    </td>
                ` : ''}
                ${newsMetaHtml}
                <td>
                    <div style="display:flex; gap:6px;">
                        <button type="button" class="btn-edit" onclick="${editHandler}"><i class="fa-solid fa-pen"></i> Edit</button>
                        <button type="button" class="btn-delete" onclick="deleteItem('${type}', '${item.id}')"><i class="fa-solid fa-trash"></i> Delete</button>
                    </div>
                </td>
            </tr>
        `;
    });

    tableHtml += `</tbody></table>`;
    container.innerHTML = tableHtml;

    attachDragEventListeners(type);
}

function renderDisneylandTable(containerId, items) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (items.length === 0) {
        container.innerHTML = `<p style="color:#666; padding:15px 0;">No Disneyland attractions found.</p>`;
        return;
    }

    let tableHtml = `
        <table class="crud-table" id="table-disneyland">
            <thead>
                <tr>
                    <th>Attraction Name</th>
                    <th>Park</th>
                    <th>Land</th>
                    <th>Sensory (S / F / N / D)</th>
                    <th style="width: 160px;">Actions</th>
                </tr>
            </thead>
            <tbody>
    `;

    items.forEach((item) => {
        tableHtml += `
            <tr>
                <td><strong>${item.name}</strong></td>
                <td>${item.park}</td>
                <td>${item.land}</td>
                <td>${item.thrillLevel} / ${item.fearFactor} / ${item.noiseLevel} / ${item.darkness}</td>
                <td>
                    <div style="display:flex; gap:6px;">
                        <button type="button" class="btn-edit" onclick="enterEditDisneyland('${item.id}')"><i class="fa-solid fa-pen"></i> Edit</button>
                        <button type="button" class="btn-delete" onclick="deleteItem('disneyland', '${item.id}')"><i class="fa-solid fa-trash"></i> Delete</button>
                    </div>
                </td>
            </tr>
        `;
    });

    tableHtml += `</tbody></table>`;
    container.innerHTML = tableHtml;
}

function attachDragEventListeners(type) {
    const table = document.getElementById(`table-${type}`);
    if (!table) return;

    const rows = table.querySelectorAll('.draggable-row');
    rows.forEach(row => {
        row.addEventListener('dragstart', (e) => {
            draggedRowIndex = parseInt(row.getAttribute('data-index'), 10);
            row.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
        });

        row.addEventListener('dragend', () => {
            row.classList.remove('dragging');
            table.querySelectorAll('.draggable-row').forEach(r => r.classList.remove('drag-over'));
        });

        row.addEventListener('dragover', (e) => {
            e.preventDefault();
            row.classList.add('drag-over');
        });

        row.addEventListener('dragleave', () => {
            row.classList.remove('drag-over');
        });

        row.addEventListener('drop', async (e) => {
            e.preventDefault();
            row.classList.remove('drag-over');
            const targetIndex = parseInt(row.getAttribute('data-index'), 10);

            if (draggedRowIndex !== null && draggedRowIndex !== targetIndex) {
                const list = currentCache[type];
                const [movedItem] = list.splice(draggedRowIndex, 1);
                list.splice(targetIndex, 0, movedItem);

                if (type === 'reviews' || type === 'news' || type === 'guides') {
                    let publishedRank = 1;
                    let draftRank = 1000;
                    list.forEach((item, idx) => {
                        item.order = idx + 1;
                        if (item.status === 'published') {
                            item.rank = publishedRank++;
                        } else {
                            item.rank = draftRank++;
                        }
                    });
                } else {
                    list.forEach((item, idx) => item.rank = idx + 1);
                }
                
                showToast(`⏳ Saving new ${type} order...`, 'status-loading');
                const creds = getCredentials();
                await commitGitHubFile(creds.owner, creds.repo, creds.token, `data/${type}.json`, btoa(unescape(encodeURIComponent(JSON.stringify(list, null, 2)))), `Re-order ${type}`);
                if (type === 'whatson') {
                    await syncWhatsOnStaticPage(creds, list);
                    await syncRepositorySitemap(creds);
                } else if (type === 'reviews' || type === 'news' || type === 'guides') {
                    await syncRepositorySitemap(creds, { [type]: list });
                }
                showToast(`✅ ${type} order & live pages updated!`, 'status-success');
                loadManagementDashboard();
            }
        });
    });
}

async function deleteItem(type, id) {
    if (!confirm('Are you sure you want to delete this entry?')) return;
    const creds = getCredentials();
    const file = `data/${type}.json`;
    let data = await fetchJsonFile(creds.owner, creds.repo, creds.token, file);
    const targetItem = data.find(item => item.id === id);

    // If deleting a Family Guide, also delete its standalone HTML page, PDF file, cover image, and all WebP page images
    if (type === 'guides' && targetItem) {
        showToast('⏳ Removing Family Guide HTML, PDF & WebP page assets...', 'status-loading');
        if (targetItem.slug) {
            await deleteGitHubFile(creds.owner, creds.repo, creds.token, targetItem.slug, `Delete Family Guide HTML: ${targetItem.slug}`);
        }
        if (targetItem.pdfFile) {
            await deleteGitHubFile(creds.owner, creds.repo, creds.token, targetItem.pdfFile, `Delete Family Guide PDF: ${targetItem.pdfFile}`);
        }
        if (targetItem.coverImage) {
            await deleteGitHubFile(creds.owner, creds.repo, creds.token, `images/${targetItem.coverImage}`, `Delete Family Guide cover: ${targetItem.coverImage}`);
        }
        if (Array.isArray(targetItem.pageImages)) {
            for (const pgImg of targetItem.pageImages) {
                if (pgImg) {
                    await deleteGitHubFile(creds.owner, creds.repo, creds.token, pgImg, `Delete Family Guide page image: ${pgImg}`);
                }
            }
        }
    }

    data = data.filter(item => item.id !== id);
    if (type === 'reviews' || type === 'news' || type === 'guides') {
        let publishedRank = 1;
        let draftRank = 1000;
        data.forEach((item, idx) => {
            item.order = idx + 1;
            if (item.status === 'published') {
                item.rank = publishedRank++;
            } else {
                item.rank = draftRank++;
            }
        });
    } else if (type !== 'disneyland') {
        data.forEach((item, idx) => item.rank = idx + 1);
    }
    
    if ((type === 'reviews' || type === 'news') && targetItem && targetItem.slug) {
        await deleteGitHubFile(creds.owner, creds.repo, creds.token, targetItem.slug, `Delete ${type} HTML: ${targetItem.slug}`).catch(() => {});
    }

    await commitGitHubFile(creds.owner, creds.repo, creds.token, file, btoa(unescape(encodeURIComponent(JSON.stringify(data, null, 2)))), `Delete from ${type}`);
    if (type === 'reviews' || type === 'news' || type === 'guides') {
        await syncRepositorySitemap(creds, { [type]: data });
    } else if (type === 'whatson') {
        await syncWhatsOnStaticPage(creds, data);
        await syncRepositorySitemap(creds);
    }
    showToast('✅ Entry deleted & live SEO synced!', 'status-success');
    loadManagementDashboard();
}

/* --- 8. Nav Switchboard & GitHub Bridge (Order + Visibility) --- */
function renderNavSwitchboardList() {
    const container = document.getElementById('nav-toggle-list');
    if (!container) return;
    const items = currentCache.nav || [];
    container.innerHTML = items.map((item, idx) => {
        const upDisabled = idx === 0 ? 'disabled style="opacity:0.35; cursor:not-allowed;"' : '';
        const downDisabled = idx === items.length - 1 ? 'disabled style="opacity:0.35; cursor:not-allowed;"' : '';
        return `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:12px 18px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; gap:12px;">
            <div style="display:flex; align-items:center; gap:10px;">
                <span class="rank-badge">#${idx + 1}</span>
                <div style="display:flex; flex-direction:column; gap:2px;">
                    <button type="button" onclick="moveNavSwitchboardItem(${idx}, -1)" title="Move Up in Navigation" ${upDisabled} style="background:#fff; border:1px solid #cbd5e1; border-radius:3px; padding:1px 6px; font-size:0.68rem; cursor:pointer;"><i class="fa-solid fa-chevron-up"></i></button>
                    <button type="button" onclick="moveNavSwitchboardItem(${idx}, 1)" title="Move Down in Navigation" ${downDisabled} style="background:#fff; border:1px solid #cbd5e1; border-radius:3px; padding:1px 6px; font-size:0.68rem; cursor:pointer;"><i class="fa-solid fa-chevron-down"></i></button>
                </div>
                <div>
                    <strong>${item.title}</strong>
                    <span style="font-size:0.8rem; color:#64748b; margin-left:6px;">(${item.url})</span>
                </div>
            </div>
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-weight:600; font-size:0.9rem;">
                <input type="checkbox" id="nav-toggle-${idx}" ${item.enabled ? 'checked' : ''} onchange="currentCache.nav[${idx}].enabled = this.checked;">
                <span>Visible in Header</span>
            </label>
        </div>`;
    }).join('');
}

function moveNavSwitchboardItem(index, direction) {
    const items = currentCache.nav || [];
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    const [moved] = items.splice(index, 1);
    items.splice(targetIdx, 0, moved);
    renderNavSwitchboardList();
}
window.moveNavSwitchboardItem = moveNavSwitchboardItem;

async function loadNavToggles() {
    let navData = null;
    const owner = (localStorage.getItem('btmc_gh_owner') || '').trim();
    const repo = (localStorage.getItem('btmc_gh_repo') || '').trim();
    const token = (localStorage.getItem('btmc_gh_token') || '').trim();

    if (owner && repo && token) {
        try {
            navData = await fetchJsonFile(owner, repo, token, 'data/navigation.json');
        } catch (e) {}
    }

    if (!navData || !Array.isArray(navData.items)) {
        try {
            const res = await fetch(`data/navigation.json?_cb=${Date.now()}`, { cache: 'no-store' });
            if (res.ok) navData = await res.json();
        } catch (e) {}
    }

    let items = (navData && Array.isArray(navData.items)) ? navData.items : [];
    // Ensure Family Guides is present in the switchboard even if remote repo hasn't synced it yet
    if (items.length > 0 && !items.some(i => i.url === 'family-guides.html')) {
        const whatsonIdx = items.findIndex(i => i.url === 'whats-on.html');
        const insertAt = whatsonIdx >= 0 ? whatsonIdx + 1 : 2;
        items.splice(insertAt, 0, {
            id: 'nav_guides',
            title: 'Family Guides',
            url: 'family-guides.html',
            enabled: true
        });
    }

    currentCache.nav = items;
    renderNavSwitchboardList();
}

async function saveNavToggles() {
    const creds = getCredentials();
    if (!creds) return;

    currentCache.nav.forEach((item, idx) => {
        const checkbox = document.getElementById(`nav-toggle-${idx}`);
        if (checkbox) item.enabled = checkbox.checked;
    });

    try {
        await commitGitHubFile(creds.owner, creds.repo, creds.token, 'data/navigation.json', btoa(unescape(encodeURIComponent(JSON.stringify({ items: currentCache.nav }, null, 2)))), 'Update Nav Switchboard Order & Toggles');
        showToast('✅ Navigation order & visibility saved!', 'status-success');
    } catch (e) {
        showToast('❌ Failed to update navigation', 'status-error');
    }
}

/* --- 9. Consolidated Google Sheet & Apps Script Automation Helper (V3.7) --- */
const CONSOLIDATED_GOOGLE_APPS_SCRIPT = `// --- BTMC Internal Comms & Automation Engine (V3.7 - Complete GDPR Purge, Farewell Email, DLP Ratings & Family Guides) ---
const ADMIN_EMAIL = "Hello@behindthemagiccurtain.co.uk";

function onFormSubmit(e) {
  // 1. Fallback safety check for manual runs in the Apps Script editor
  if (!e || !e.namedValues) {
    console.warn("onFormSubmit triggered without an event object. Running mock test data.");
    e = {
      namedValues: {
        'Parent Name & Email': ['Katy Rose Meaney (Hello@behindthemagiccurtain.co.uk)'],
        'Mailing List Opt-In Status': ['Yes - Join Club'],
        'Trip Diary Log & Sensory Ratings': ['General Website Footer Signup [SOURCE: FOOTER_CLUB]']
      }
    };
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const responses = e.namedValues;
    const timestamp = new Date();

    // 2. Resilient Field Extraction
    const contactRaw = getNamedValue(responses, 'Name') || getNamedValue(responses, 'Email') || "Anonymous";
    const optInRaw = getNamedValue(responses, 'Opt-In') || getNamedValue(responses, 'Mailing') || "Not Specified";
    const payload = getNamedValue(responses, 'Diary') || getNamedValue(responses, 'Ratings') || getNamedValue(responses, 'Trip') || "No payload data";

    // Parse "Name (email@domain.com)" format cleanly
    let userName = contactRaw;
    let userEmail = "";
    const emailMatch = contactRaw.match(/\\(([^)]+)\\)/);
    if (emailMatch && emailMatch[1].includes("@")) {
      userEmail = emailMatch[1].trim().toLowerCase();
      userName = contactRaw.replace(/\\([^)]+\\)/, "").trim();
    } else if (contactRaw.includes("@")) {
      userEmail = contactRaw.trim().toLowerCase();
      userName = "Theatre Friend";
    }

    // =========================================================================
    // 3. GDPR PURGE & UNSUBSCRIBE INTERCEPTOR (WITH FAREWELL EMAIL)
    // =========================================================================
    const isFullGdprPurge = optInRaw.includes("Delete All Data") || payload.includes("USER_GDPR_PURGE_REQUEST");
    const isUnsubscribeRequest = isFullGdprPurge ||
                                 optInRaw.includes("Unsubscribe") ||
                                 payload.includes("USER_UNSUBSCRIBE_REQUEST");

    if (isUnsubscribeRequest && userEmail !== "") {
      let deletedCount = 0;

      // Always scrub personal contact rows from Mailing_List and Form_responses
      deletedCount += purgeEmailFromSheet(ss.getSheetByName("Mailing_List"), userEmail);
      deletedCount += purgeEmailFromSheet(ss.getSheetByName("Form_responses") || ss.getSheetByName("Form Responses 1") || ss.getSheets()[0], userEmail);

      // For a full GDPR Delete All Data request, also delete from Raw_DLP_Ratings.
      // For an email-only Unsubscribe, anonymize the email column in Raw_DLP_Ratings so Community_Aggregates formulas keep their attraction counts/averages.
      if (isFullGdprPurge) {
        deletedCount += purgeEmailFromSheet(ss.getSheetByName("Raw_DLP_Ratings"), userEmail);
      } else {
        anonymizeEmailInRatingsSheet(ss.getSheetByName("Raw_DLP_Ratings"), userEmail);
      }

      // Send Automated Farewell & Confirmation Email to the User
      const farewellSubject = "You have been unsubscribed | Behind the Magic Curtain";
      const htmlFarewell = \`
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #334155; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
          <div style="background: linear-gradient(135deg, #475569 0%, #1e293b 100%); padding: 25px 20px; text-align: center; color: #ffffff;">
            <h1 style="margin: 0; font-size: 22px;">Behind the Magic Curtain</h1>
            <p style="margin: 6px 0 0 0; color: #cbd5e1; font-size: 14px;">Automated Data & Privacy Confirmation</p>
          </div>
          <div style="padding: 25px; background-color: #ffffff; line-height: 1.6;">
            <h2 style="color: #1e293b; margin-top: 0;">We're sorry to see you go!</h2>
            <p>Hello,</p>
            <p>This is an automated confirmation that your email address (<strong>\${userEmail}</strong>) has been permanently removed from our active mailing list and database.</p>
            <p>In full compliance with UK GDPR, all personal records associated with this email address have been scrubbed from our storage sheets, and you will not receive any further newsletters from us.</p>
            <div style="background-color: #f8fafc; border-left: 4px solid #bd2419; padding: 15px; margin: 20px 0; border-radius: 4px;">
              <strong>Changed your mind?</strong><br>
               Our door is always open! You can still browse all of our free West Midlands family guides, sensory theatre guides, and Disneyland Paris tools anytime at <a href="https://behindthemagiccurtain.co.uk" style="color: #005587; font-weight: bold;">behindthemagiccurtain.co.uk</a>, where you are welcome to re-subscribe whenever you like.
            </div>
            <p style="margin-top: 25px;">Wishing you and your family magical adventures ahead,<br><strong>Katy Rose Meaney</strong><br><span style="font-size: 13px; color: #64748b;">Editor, Behind the Magic Curtain</span></p>
          </div>
        </div>
      \`;

      try {
        MailApp.sendEmail({
          to: userEmail,
          subject: farewellSubject,
          htmlBody: htmlFarewell
        });
      } catch (farewellErr) {
        console.warn("Could not send farewell email to user: " + farewellErr.toString());
      }

      // Send Admin Audit Confirmation
      MailApp.sendEmail({
        to: ADMIN_EMAIL,
        subject: "🗑️ GDPR Unsubscribe & Purge Executed: " + userEmail,
        body: \`An automated unsubscribe/data purge request was received for: \${userEmail}\\n\\nMode: \${isFullGdprPurge ? 'Full GDPR Data Purge (All Tabs)' : 'Email Unsubscribe (Ratings Anonymized)'}\\nAction Taken: Permanently deleted \${deletedCount} row(s) containing this email address across your database tabs, and sent a farewell confirmation email to the user.\\nTimestamp: \${timestamp}\`
      });

      return; // Stop execution here so we don't re-add them
    }

    // =========================================================================
    // 4. PARSE & STORE DISNEYLAND PARIS RATINGS INTO Raw_DLP_Ratings
    // =========================================================================
    const isDlpRating = payload.includes("Ratings: {");
    if (isDlpRating) {
      let ratingsSheet = ss.getSheetByName("Raw_DLP_Ratings");
      if (!ratingsSheet) {
        ratingsSheet = ss.insertSheet("Raw_DLP_Ratings");
        ratingsSheet.appendRow(["Timestamp", "User Email", "Attraction ID", "Attraction Name", "Speed", "Fear", "Noise", "Darkness"]);
      }

      try {
        const jsonString = payload.split("Ratings: ")[1];
        const ratingsData = JSON.parse(jsonString);

        for (const [attrId, scores] of Object.entries(ratingsData)) {
          const item = (typeof scores === 'object') ? scores : {};
          ratingsSheet.appendRow([
            timestamp,
            userEmail || "anonymous",
            attrId,
            item.name || attrId,
            item.speed || "",
            item.fear || "",
            item.noise || "",
            item.dark || ""
          ]);
        }
      } catch (parseErr) {
        console.warn("Could not parse JSON ratings payload: " + parseErr);
      }

      // 5. INSTANT ADMIN EMAIL NOTIFICATION (ONLY FOR REAL DLP RATINGS)
      const isEmptyRating = payload.includes("Ratings: {}");
      if (!isEmptyRating) {
        const adminSubject = "🎢 New DLP Sensory Rating Submitted (" + userName + ")";
        const adminBody = \`New Disneyland Paris sensory ratings submitted on Behind the Magic Curtain:\\n\\n\` +
                          \`From: \${contactRaw}\\n\` +
                          \`Mailing List Status: \${optInRaw}\\n\` +
                          \`Submission Details: \${payload}\\n\` +
                          \`Timestamp: \${timestamp}\`;
        MailApp.sendEmail(ADMIN_EMAIL, adminSubject, adminBody);
      }
    }

    // =========================================================================
    // 6. HANDLE MAILING LIST & AUTOMATED WELCOME EMAIL (FOOTER, DLP & FAMILY GUIDES)
    // =========================================================================
    const isOptedIn = optInRaw.toLowerCase().includes("opted in") || optInRaw.toLowerCase().includes("yes");
    if (isOptedIn && userEmail !== "") {
      let mailSheet = ss.getSheetByName("Mailing_List");
      if (!mailSheet) {
        mailSheet = ss.insertSheet("Mailing_List");
        mailSheet.appendRow(["Timestamp", "Name", "Email Address", "Source / Status"]);
      }

      let sourceTag = optInRaw;
      if (payload.includes("[SOURCE: FAMILY_GUIDES]")) {
        sourceTag = "Family Guides (" + optInRaw + ")";
      } else if (payload.includes("[SOURCE: FOOTER_CLUB]") || payload.includes("General Website Footer Signup")) {
        sourceTag = "Footer Family Club (" + optInRaw + ")";
      } else if (payload.includes("[SOURCE: DLP_COMMUNITY]")) {
        sourceTag = "DLP Community Rater (" + optInRaw + ")";
      }

      // Deduplicate in Mailing_List: update existing row if email is already subscribed, otherwise append new row
      const existingRows = mailSheet.getDataRange().getValues();
      let foundExistingRowIndex = -1;
      for (let r = 1; r < existingRows.length; r++) {
        if (String(existingRows[r][2] || "").trim().toLowerCase() === userEmail) {
          foundExistingRowIndex = r + 1;
          break;
        }
      }

      if (foundExistingRowIndex !== -1) {
        mailSheet.getRange(foundExistingRowIndex, 1).setValue(timestamp);
        if (userName && userName !== "Friend" && userName !== "Theatre Friend" && userName !== "Anonymous") {
          mailSheet.getRange(foundExistingRowIndex, 2).setValue(userName);
        }
        const prevSource = String(mailSheet.getRange(foundExistingRowIndex, 4).getValue() || "");
        if (!prevSource.includes(sourceTag)) {
          mailSheet.getRange(foundExistingRowIndex, 4).setValue(prevSource ? (prevSource + " | " + sourceTag) : sourceTag);
        }
      } else {
        mailSheet.appendRow([timestamp, userName, userEmail, sourceTag]);
      }

      // Send Branded HTML Welcome Email to the User (only on first signup so repeat guide downloads don't spam them)
      if (foundExistingRowIndex === -1) {
        const welcomeSubject = "Welcome to the BTMC Family Club! 🎭✨";
        const htmlWelcome = \`
          <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #334155; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
            <div style="background: linear-gradient(135deg, #005587 0%, #002244 100%); padding: 30px 20px; text-align: center; color: #ffffff;">
              <h1 style="margin: 0; font-size: 24px;">Behind the Magic Curtain</h1>
              <p style="margin: 8px 0 0 0; color: #ffd700; font-size: 15px;">Inclusive Family Theatre, West Midlands Family Guides & Sensory Days Out</p>
            </div>
            <div style="padding: 25px; background-color: #ffffff; line-height: 1.6;">
              <h2 style="color: #005587; margin-top: 0;">Welcome to the Club, \${userName}! ✨</h2>
              <p>Thank you so much for joining our neurodivergent and sensory-aware family community.</p>
              <p>As a member of the BTMC Family Club, you'll be the first to receive:</p>
              <ul style="padding-left: 20px;">
                <li><strong>Quarterly West Midlands Family Guides:</strong> Interactive & downloadable planners for pantomimes, family days out, light trails, and free rainy-day rescues (<a href="https://behindthemagiccurtain.co.uk/family-guides.html" style="color: #00838f; font-weight: bold;">Read our latest Family Guide here</a>).</li>
                <li><strong>Relaxed & Sensory Performance Alerts:</strong> Early notice when West Midlands theatres release accessible tickets.</li>
                <li><strong>Parent Sensory Reviews:</strong> Honest breakdowns of noise, lighting, and strobe cues.</li>
                <li><strong>Disneyland Paris Planning Tools:</strong> Free printable rides & parades sensory checklists (<a href="https://behindthemagiccurtain.co.uk/disneyland-paris.html" style="color: #00838f; font-weight: bold;">Explore DLP Toolkits</a>).</li>
              </ul>
              <p style="margin-top: 25px;">Warmest wishes,<br><strong>Katy Rose Meaney</strong><br><span style="font-size: 13px; color: #64748b;">Editor, Behind the Magic Curtain</span></p>
              
              <!-- GDPR Unsubscribe Footer -->
              <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 30px 0 15px 0;">
              <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">
                You received this email because you opted into the Behind the Magic Curtain Family Club.<br>
                Want to change how you receive these emails or erase your data? 
                <a href="https://behindthemagiccurtain.co.uk/unsubscribe.html?email=\${encodeURIComponent(userEmail)}" style="color: #00838f; text-decoration: underline;">Unsubscribe or Request GDPR Data Deletion here</a>.
              </p>
            </div>
          </div>
        \`;

        MailApp.sendEmail({
          to: userEmail,
          subject: welcomeSubject,
          htmlBody: htmlWelcome
        });
      }
    }

  } catch (error) {
    MailApp.sendEmail(ADMIN_EMAIL, "⚠️ BTMC Script Error Alert", "Error in onFormSubmit: " + error.toString());
  }
}

// --- HELPER 1: Scrub matching email rows from bottom to top ---
function purgeEmailFromSheet(sheet, targetEmail) {
  if (!sheet || !targetEmail) return 0;
  const data = sheet.getDataRange().getValues();
  let deleted = 0;
  const cleanEmail = targetEmail.toLowerCase().trim();

  // Loop backwards from last row to row 2 (preserving header row 1)
  for (let i = data.length - 1; i >= 1; i--) {
    const rowString = data[i].join(" ").toLowerCase();
    if (rowString.includes(cleanEmail)) {
      sheet.deleteRow(i + 1);
      deleted++;
    }
  }
  return deleted;
}

// --- HELPER 2: Anonymize email in Raw_DLP_Ratings so Community_Aggregates formulas stay intact ---
function anonymizeEmailInRatingsSheet(sheet, targetEmail) {
  if (!sheet || !targetEmail) return 0;
  const data = sheet.getDataRange().getValues();
  let anonymized = 0;
  const cleanEmail = targetEmail.toLowerCase().trim();

  for (let i = 1; i < data.length; i++) {
    const cellEmail = String(data[i][1] || "").toLowerCase().trim();
    if (cellEmail.includes(cleanEmail)) {
      sheet.getRange(i + 1, 2).setValue("anonymous");
      anonymized++;
    }
  }
  return anonymized;
}

// --- HELPER 3: Case-Insensitive Partial Key Matcher ---
function getNamedValue(namedValues, targetSubstring) {
  const lowerTarget = targetSubstring.toLowerCase();
  for (const key in namedValues) {
    if (key.toLowerCase().includes(lowerTarget)) {
      return namedValues[key][0] || "";
    }
  }
  return "";
}

// --- WEEKLY DIGEST ROLLUP (Set Time-Driven Trigger for Weekly / Mondays) ---
function sendWeeklySummary() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rawSheet = ss.getSheetByName("Form_responses") || ss.getSheetByName("Form Responses 1") || ss.getSheets()[0];
  const data = rawSheet.getDataRange().getValues();

  const oneWeekAgo = new Date();
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

  let dlpRatingCount = 0;
  let footerSignupCount = 0;
  let familyGuidesSignupCount = 0;
  let mailingListAdditions = 0;

  for (let i = 1; i < data.length; i++) {
    const rowDate = new Date(data[i][0]);
    if (rowDate >= oneWeekAgo) {
      const optInStatus = String(data[i][1] || "");
      const payloadString = String(data[i][3] || "");

      if (payloadString.includes("Ratings: {") && !payloadString.includes("Ratings: {}")) {
        dlpRatingCount++;
      }
      if (payloadString.includes("General Website Footer Signup") || payloadString.includes("[SOURCE: FOOTER_CLUB]")) {
        footerSignupCount++;
      }
      if (payloadString.includes("[SOURCE: FAMILY_GUIDES]")) {
        familyGuidesSignupCount++;
      }
      if (optInStatus.toLowerCase().includes("opted in") || optInStatus.toLowerCase().includes("yes")) {
        mailingListAdditions++;
      }
    }
  }

  const subject = "📊 BTMC Weekly Activity Summary (" + (dlpRatingCount + mailingListAdditions) + " total interactions)";
  const body = \`Hello Katy,\\n\\nHere is your Behind the Magic Curtain activity summary for the past 7 days:\\n\\n\` +
               \`• New Disneyland Paris Sensory Rating Submissions: \${dlpRatingCount}\\n\` +
               \`• New Family Guides Subscribers: \${familyGuidesSignupCount}\\n\` +
               \`• New Website Footer Club Signups: \${footerSignupCount}\\n\` +
               \`• Total New Mailing List Members Added: \${mailingListAdditions}\\n\\n\` +
               \`View your live master database here:\\n\${ss.getUrl()}\\n\\n\` +
               \`Have a magical week!\\nBTMC Automation Engine\`;

  MailApp.sendEmail(ADMIN_EMAIL, subject, body);
}`;

function populateConsolidatedAppsScript() {
    const el = document.getElementById('consolidated-apps-script-code');
    if (el) el.value = CONSOLIDATED_GOOGLE_APPS_SCRIPT;
}

function copyConsolidatedAppsScript() {
    navigator.clipboard.writeText(CONSOLIDATED_GOOGLE_APPS_SCRIPT).then(() => {
        showToast('📋 Copied Google Apps Script to clipboard!', 'status-success');
    }).catch(() => {
        const el = document.getElementById('consolidated-apps-script-code');
        if (el) {
            el.select();
            document.execCommand('copy');
            showToast('📋 Copied Google Apps Script to clipboard!', 'status-success');
        }
    });
}
window.copyConsolidatedAppsScript = copyConsolidatedAppsScript;

function getCredentials() {
    const owner = (localStorage.getItem('btmc_gh_owner') || '').trim();
    const repo = (localStorage.getItem('btmc_gh_repo') || '').trim();
    const token = (localStorage.getItem('btmc_gh_token') || '').trim();
    if (!owner || !repo || !token) {
        toggleSettingsModal();
        showToast('⚠️ Configure GitHub token first.', 'status-error');
        return null;
    }
    return { owner, repo, token };
}

function saveSettings() {
    localStorage.setItem('btmc_gh_owner', document.getElementById('gh-owner').value.trim());
    localStorage.setItem('btmc_gh_repo', document.getElementById('gh-repo').value.trim());
    localStorage.setItem('btmc_gh_token', document.getElementById('gh-token').value.trim());
    showToast('✅ GitHub configuration saved!', 'status-success');
    toggleSettingsModal();
    loadManagementDashboard();
}

function loadSettings() {
    document.getElementById('gh-owner').value = localStorage.getItem('btmc_gh_owner') || '';
    document.getElementById('gh-repo').value = localStorage.getItem('btmc_gh_repo') || '';
    document.getElementById('gh-token').value = localStorage.getItem('btmc_gh_token') || '';
}

function toggleSettingsModal() {
    const el = document.getElementById('settings-drawer');
    el.style.display = el.style.display === 'none' ? 'flex' : 'none';
}

async function fetchJsonFile(owner, repo, token, path) {
    const bust = `_cb=${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const separator = path.includes('?') ? '&' : '?';
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}${separator}${bust}`, {
        headers: { 
            'Authorization': `Bearer ${token}`, 
            'Accept': 'application/vnd.github.v3+json'
        }
    });
    if (res.status === 404) return [];
    if (!res.ok) {
        let errDetail = res.statusText || `Status ${res.status}`;
        try {
            const errJson = await res.json();
            if (errJson && errJson.message) errDetail = errJson.message;
        } catch(e) {}
        throw new Error(`Could not load ${path} (${errDetail})`);
    }
    const data = await res.json();
    const binaryString = atob(data.content.replace(/\s/g, ''));
    const bytes = Uint8Array.from(binaryString, char => char.charCodeAt(0));
    return JSON.parse(new TextDecoder('utf-8').decode(bytes) || '[]');
}

async function commitGitHubFile(owner, repo, token, path, contentBase64, message) {
    const url = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
    let sha = null;
    try {
        const bust = `_cb=${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const getRes = await fetch(`${url}?${bust}`, { 
            headers: { 
                'Authorization': `Bearer ${token}`, 
                'Accept': 'application/vnd.github.v3+json'
            } 
        });
        if (getRes.ok) {
            const data = await getRes.json();
            sha = data.sha;
        }
    } catch(e) {}

    const res = await fetch(url, {
        method: 'PUT',
        headers: { 
            'Authorization': `Bearer ${token}`, 
            'Content-Type': 'application/json', 
            'Accept': 'application/vnd.github.v3+json' 
        },
        body: JSON.stringify({ message, content: contentBase64, ...(sha && { sha }) })
    });
    if (!res.ok) {
        let errDetail = res.statusText || `Status ${res.status}`;
        try {
            const errJson = await res.json();
            if (errJson && errJson.message) errDetail = errJson.message;
        } catch(e) {}
        throw new Error(`GitHub error: ${errDetail}`);
    }
}

async function deleteGitHubFile(owner, repo, token, path, message = 'Delete obsolete file') {
    if (!path) return;
    const url = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
    try {
        const bust = `_cb=${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const getRes = await fetch(`${url}?${bust}`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Accept': 'application/vnd.github.v3+json'
            }
        });
        if (!getRes.ok) return; // File already gone
        const data = await getRes.json();
        if (!data || !data.sha) return;

        await fetch(url, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'Accept': 'application/vnd.github.v3+json'
            },
            body: JSON.stringify({ message, sha: data.sha })
        });
    } catch (e) {
        console.warn(`Could not delete ${path}:`, e);
    }
}

