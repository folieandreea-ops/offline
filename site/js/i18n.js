// Limba site-ului (RO/EN), comună tuturor paginilor.
// Încarcă-l sincron în <head>, înaintea scripturilor paginii.
//
// Text static:   <p data-en="English text">Text românesc</p>   (innerHTML; data-ro se ia automat)
// Atribute:      <input placeholder="…" data-en-placeholder="…">  (placeholder, aria-label, title, alt, content)
// Text din JS:   I18N.t("ro", "en");   la schimbare: I18N.onChange(fn)
(function () {
    var KEY = 'offline-lang';
    var ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'content'];
    var root = document.documentElement;
    var lang = 'ro';
    try { if (localStorage.getItem(KEY) === 'en') lang = 'en'; } catch (e) {}
    root.setAttribute('lang', lang);
    var subs = [];

    function apply(scope) {
        scope = scope || document;
        scope.querySelectorAll('[data-en]').forEach(function (el) {
            if (!el.hasAttribute('data-ro')) el.setAttribute('data-ro', el.innerHTML);
            var v = el.getAttribute('data-' + lang);
            if (el.innerHTML !== v) el.innerHTML = v;
        });
        ATTRS.forEach(function (a) {
            scope.querySelectorAll('[data-en-' + a + ']').forEach(function (el) {
                if (!el.hasAttribute('data-ro-' + a)) el.setAttribute('data-ro-' + a, el.getAttribute(a) || '');
                el.setAttribute(a, el.getAttribute('data-' + lang + '-' + a));
            });
        });
    }

    window.I18N = {
        get lang() { return lang; },
        get locale() { return lang === 'en' ? 'en-GB' : 'ro-RO'; },
        t: function (ro, en) { return lang === 'en' ? en : ro; },
        set: function (l) {
            lang = l === 'en' ? 'en' : 'ro';
            root.setAttribute('lang', lang);
            try { localStorage.setItem(KEY, lang); } catch (e) {}
            apply();
            subs.forEach(function (fn) { fn(lang); });
        },
        toggle: function () { this.set(lang === 'en' ? 'ro' : 'en'); },
        onChange: function (fn) { subs.push(fn); },
        apply: apply
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { apply(); });
    else apply();
})();
