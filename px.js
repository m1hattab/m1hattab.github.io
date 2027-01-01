/* Meta Pixel events — الكود الأساسي بالـ head، وهذا يسجل القسم والضغطات على أزرار الاشتراك والمراسلة */
(function () {
  if (!window.fbq) return;
  var seen = {};
  function side() { return document.body && document.body.classList.contains('app') ? 'app' : 'course'; }
  function view() {
    var s = side();
    if (seen[s]) return;
    seen[s] = 1;
    fbq('track', 'ViewContent', { content_name: s === 'app' ? 'Hattab Patterns app' : 'Fashion course', content_category: s });
  }
  function watch() {
    view();
    new MutationObserver(view).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var h = a.href || '';
    var wa = /wa\.me\//.test(h), ig = /ig\.me\/m\//.test(h);
    if (!wa && !ig) return;
    var t = '';
    try { t = decodeURIComponent((h.split('text=')[1] || '')).replace(/\+/g, ' '); } catch (x) {}
    var via = wa ? 'whatsapp' : 'instagram';
    if (/الدورة وتطبيق|الاثنين/.test(t)) {
      fbq('track', 'Lead', { content_name: 'Course + app bundle', content_category: 'bundle', via: via });
    } else if (/تطبيق الحطاب باترون/.test(t)) {
      fbq('track', 'Lead', { content_name: 'Hattab Patterns app', content_category: 'app', plan: (t.split(':')[1] || '').trim(), via: via });
    } else if (/كود تجربة/.test(t)) {
      fbq('track', 'StartTrial', { content_name: 'Hattab Patterns app trial', content_category: 'app', via: via });
    } else if (/اشترك بدورة/.test(t) || ig) {
      fbq('track', 'Lead', { content_name: 'Fashion course', content_category: 'course', via: via });
    } else {
      fbq('track', 'Contact', { content_category: side(), via: via });
    }
  }, true);
})();
