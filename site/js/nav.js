// Meniul comun Offline: hamburger, pagina activă, limba salvată, Revelion temporar.
(function () {
    var nav = document.getElementById('siteNav');
    if (!nav) return;
    var toggle = document.getElementById('navToggle');
    var menu = document.getElementById('navMenu');
    var langBtn = document.getElementById('langToggle');
    var root = document.documentElement;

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

    // Limba (js/i18n.js)
    var labels = {
        ro: { open: 'Deschide meniul', close: 'Închide meniul', nav: 'Meniu principal' },
        en: { open: 'Open menu', close: 'Close menu', nav: 'Main menu' }
    };
    function label(key) { return labels[window.I18N.lang][key]; }
    function applyNavLang() {
        langBtn.textContent = window.I18N.lang === 'ro' ? 'EN' : 'RO';
        menu.setAttribute('aria-label', label('nav'));
        toggle.setAttribute('aria-label', label(nav.classList.contains('is-open') ? 'close' : 'open'));
    }
    langBtn.addEventListener('click', function () { window.I18N.toggle(); });
    window.I18N.onChange(applyNavLang);
    applyNavLang();
})();
