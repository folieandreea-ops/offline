// Meniul comun Offline: hamburger, pagina activă, limba salvată, Revelion temporar.
(function () {
    var nav = document.getElementById('siteNav');
    if (!nav) return;
    var toggle = document.getElementById('navToggle');
    var menu = document.getElementById('navMenu');
    var langBtn = document.getElementById('langToggle');
    var root = document.documentElement;
    var STORAGE_KEY = 'offline-lang';

    // Revelion: se ascunde automat după data din data-until
    nav.querySelectorAll('[data-until]').forEach(function (el) {
        if (new Date() >= new Date(el.getAttribute('data-until'))) el.remove();
    });

    // Pagina activă
    var page = location.pathname.split('/').pop() || 'index.html';
    nav.querySelectorAll('.site-nav__menu a').forEach(function (a) {
        var href = a.getAttribute('href');
        if (href.indexOf('#') === -1 && href === page) a.setAttribute('aria-current', 'page');
    });

    // Hamburger
    function setOpen(open) {
        nav.classList.toggle('is-open', open);
        root.classList.toggle('nav-open', open);
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        toggle.setAttribute('aria-label', label(open ? 'close' : 'open'));
    }
    toggle.addEventListener('click', function () {
        setOpen(!nav.classList.contains('is-open'));
    });
    menu.addEventListener('click', function (e) {
        if (e.target.closest('a')) setOpen(false);
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && nav.classList.contains('is-open')) {
            setOpen(false);
            toggle.focus();
        }
    });
    window.matchMedia('(min-width: 961px)').addEventListener('change', function (mq) {
        if (mq.matches) setOpen(false);
    });

    // Limba
    var labels = {
        ro: { open: 'Deschide meniul', close: 'Închide meniul', nav: 'Meniu principal' },
        en: { open: 'Open menu', close: 'Close menu', nav: 'Main menu' }
    };
    function lang() { return root.getAttribute('lang') === 'en' ? 'en' : 'ro'; }
    function label(key) { return labels[lang()][key]; }

    function applyNavLang() {
        var l = lang();
        document.querySelectorAll('[data-ro][data-en]').forEach(function (el) {
            el.textContent = el.getAttribute('data-' + l);
        });
        langBtn.textContent = l === 'ro' ? 'EN' : 'RO';
        menu.setAttribute('aria-label', label('nav'));
        toggle.setAttribute('aria-label', label(nav.classList.contains('is-open') ? 'close' : 'open'));
    }

    function switchLang() {
        if (typeof window.switchLanguage === 'function') {
            window.switchLanguage();
        } else {
            root.setAttribute('lang', lang() === 'ro' ? 'en' : 'ro');
        }
        applyNavLang();
        try { localStorage.setItem(STORAGE_KEY, lang()); } catch (e) {}
    }
    langBtn.addEventListener('click', switchLang);

    var saved = null;
    try { saved = localStorage.getItem(STORAGE_KEY); } catch (e) {}
    if (saved === 'en' && lang() === 'ro') switchLang();
    else applyNavLang();
})();
