/*
 * What every Djinja-C web app shares, beside djinja-visuals.css: the top bar, 2DSUITE's menu, light and dark,
 * "install this app" and the one sign-in. Copyright (c) 2026 Djinja-C Limited.
 *
 * The source is djinja-c-intelligence/design-convention/djinja-app.js on GitHub. Change it THERE and run
 * "node convention.mjs sync": the copies in the apps are replaced. How to use it: README.md beside it.
 *
 *   DjinjaApp.start({ app, name, logo, menu, gate, onMember })   the bar, the menu and the door
 *   DjinjaAccount.token() .me() .signIn() .signOut()             who is signed in, for the app's own requests
 */
(function (root) {
  'use strict';
  var doc = document, html = doc.documentElement, SITE = 'https://djinja-c.com', noop = function () {};
  function read(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
  function write(key, v) { try { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, v); } catch (_) {} }
  function json(key) { try { return JSON.parse(read(key)) || null; } catch (_) { return null; } }

  // ---- Light or dark: the website's own switch, light until the person says otherwise. An app that must open
  // dark says so, and may keep a choice of its own: <html data-theme-default="dark" data-theme-key="dops_theme">.
  var THEME = html.getAttribute('data-theme-key') || 'djinja_theme';
  function theme() { return read(THEME) || html.getAttribute('data-theme-default') || 'light'; }
  function paintTheme() {
    var light = theme() !== 'dark', m = doc.querySelector('meta[name="theme-color"]');
    html.classList.toggle('light', light); html.setAttribute('data-theme', light ? 'light' : 'dark');
    if (m) m.setAttribute('content', light ? '#e0e8f2' : '#0c1928');
  }
  function setTheme(t) { write(THEME, t); paintTheme(); paintBar(); root.dispatchEvent(new Event('djinja-theme')); }
  paintTheme();

  // ---- The account. People sign in on djinja-c.com, and the app gets a sign-in of its own back in the address
  // (#djinja_token=dj_...). It is kept as 'djinja_sso', so one sign-in serves every app on djinja-c.com.
  // `djinja_state` is made here and must come back with it: a link from somebody else cannot sign anyone in.
  (function arrival() {
    var h = new URLSearchParams(location.hash.slice(1)), t = h.get('djinja_token'), mine = json('djinja_state');
    if (!t) return;
    history.replaceState(null, '', location.pathname + location.search);           // it never stays in the address bar
    if (/^dj_[\w-]{20,}$/.test(t) && mine && mine.s === h.get('state') && Date.now() - mine.at < 36e5) { write('djinja_sso', JSON.stringify({ a: t })); write('djinja_me', null); }
    write('djinja_state', null);
  })();
  function sso() { var s = json('djinja_sso'); return s && /^dj_/.test(s.a || '') ? s.a : ''; }
  function forget() { write('djinja_sso', null); write('djinja_me', null); }
  function call(path, body) {
    return fetch(SITE + '/api/account/' + path, { method: body ? 'POST' : 'GET', cache: 'no-store', headers: Object.assign({ authorization: 'Bearer ' + sso() }, body ? { 'content-type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
  }
  // the last answer of the server: it opens the app at once, and for 14 days without internet
  function last() { var c = json('djinja_me'); return sso() && c && Date.now() - c.at < 14 * 864e5 ? c.me : null; }
  // -> { email, plan, until, apps, ai }, null when nobody is signed in, undefined when djinja-c.com does not answer
  function me() {
    if (!sso()) return Promise.resolve(null);
    return call('me').then(function (r) {
      if (r.status === 401) { forget(); return null; }
      return r.ok ? r.json().then(function (j) { write('djinja_me', JSON.stringify({ at: Date.now(), me: j })); return j; }) : undefined;
    }).catch(noop);
  }
  function home() { return opt.home || location.origin + location.pathname; }
  function signIn(change) {
    var s = Array.from(crypto.getRandomValues(new Uint8Array(12)), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    write('djinja_state', JSON.stringify({ s: s, at: Date.now() }));
    location.href = SITE + '/auth.html?app=' + encodeURIComponent(opt.app || '2dsuite') + '&state=' + s + (change === true ? '&change=1' : change === 'new' ? '&new=1' : '') + '&return=' + encodeURIComponent(home());
  }
  // signs out of this browser: the app's sign-in ends on the server, then djinja-c.com signs out too
  function signOut() {
    var done = function () { forget(); if (navigator.onLine === false) location.reload(); else location.href = SITE + '/auth.html?out=1&return=' + encodeURIComponent(home()); };
    return (sso() ? call('signout', {}) : Promise.resolve()).then(done, done);
  }
  root.DjinjaAccount = { token: function () { return Promise.resolve(sso()); }, signedIn: function () { return !!sso(); }, me: me, last: last, call: call, signIn: signIn, signOut: signOut, forget: forget };
  // an app with a door shows nothing before it knows who is there: <html data-dj-gate>
  if (html.hasAttribute('data-dj-gate') && !last()) html.classList.add('dj-locked');

  // ---- Words: this file's own, in the languages of the site. A page's text is translated by the page, and an app with
  // more languages answers for this file's words too: window.djinjaI18n = { t: function (english) { ... } }
  var LANG = ['pt', 'es', 'fr', 'de', 'it'], WORDS = {
    'Menu': ['Menu', 'Menú', 'Menu', 'Menü', 'Menu'],
    'View': ['Ver', 'Ver', 'Affichage', 'Ansicht', 'Vista'],
    'Language': ['Idioma', 'Idioma', 'Langue', 'Sprache', 'Lingua'],
    'Account': ['Conta', 'Cuenta', 'Compte', 'Konto', 'Account'],
    'Help': ['Ajuda', 'Ayuda', 'Aide', 'Hilfe', 'Aiuto'],
    'Light look': ['Aspeto claro', 'Aspecto claro', 'Apparence claire', 'Helles Design', 'Aspetto chiaro'],
    'Dark look': ['Aspeto escuro', 'Aspecto oscuro', 'Apparence sombre', 'Dunkles Design', 'Aspetto scuro'],
    'Full screen': ['Ecrã inteiro', 'Pantalla completa', 'Plein écran', 'Vollbild', 'Schermo intero'],
    'Install this app': ['Instalar esta app', 'Instalar esta app', 'Installer cette app', 'Diese App installieren', 'Installa questa app'],
    'Tap Share, then Add to Home Screen.': ['Toque em Partilhar e depois em Adicionar ao ecrã principal.', 'Toca Compartir y luego Añadir a pantalla de inicio.', 'Touchez Partager, puis Sur l\'écran d\'accueil.', 'Tippen Sie auf Teilen, dann auf Zum Home-Bildschirm.', 'Tocca Condividi, poi Aggiungi alla schermata Home.'],
    'Home': ['Início', 'Inicio', 'Accueil', 'Start', 'Home'],
    'Apps': ['Apps', 'Apps', 'Apps', 'Apps', 'App'],
    'All apps': ['Todas as apps', 'Todas las apps', 'Toutes les apps', 'Alle Apps', 'Tutte le app'],
    'Plan': ['Plano', 'Plan', 'Plan', 'Tarif', 'Piano'],
    'Plans': ['Planos', 'Planes', 'Plans', 'Tarife', 'Piani'],
    'Team': ['Equipa', 'Equipo', 'Équipe', 'Team', 'Team'],
    'Codes': ['Códigos', 'Códigos', 'Codes', 'Codes', 'Codici'],
    'Access': ['Acesso', 'Acceso', 'Accès', 'Zugriff', 'Accesso'],
    'My account': ['A minha conta', 'Mi cuenta', 'Mon compte', 'Mein Konto', 'Il mio account'],
    'My apps': ['As minhas apps', 'Mis apps', 'Mes apps', 'Meine Apps', 'Le mie app'],
    'Website': ['Website', 'Sitio web', 'Site web', 'Website', 'Sito web'],
    'Sign in': ['Iniciar sessão', 'Iniciar sesión', 'Se connecter', 'Anmelden', 'Accedi'],
    'Sign out': ['Terminar sessão', 'Cerrar sesión', 'Se déconnecter', 'Abmelden', 'Esci'],
    'Sign in to open {app}': ['Inicie sessão para abrir {app}', 'Inicia sesión para abrir {app}', 'Connectez-vous pour ouvrir {app}', 'Melden Sie sich an, um {app} zu öffnen', 'Accedi per aprire {app}'],
    'One Djinja-C account opens every app.': ['Uma conta Djinja-C abre todas as apps.', 'Una cuenta Djinja-C abre todas las apps.', 'Un compte Djinja-C ouvre toutes les apps.', 'Ein Djinja-C-Konto öffnet jede App.', 'Un account Djinja-C apre tutte le app.'],
    'Sign in or create an account': ['Entrar ou criar conta', 'Entrar o crear una cuenta', 'Se connecter ou créer un compte', 'Anmelden oder Konto erstellen', 'Accedi o crea un account'],
    '{app} is not on your plan yet': ['{app} ainda não está no seu plano', '{app} aún no está en tu plan', '{app} n\'est pas encore dans votre plan', '{app} ist noch nicht in Ihrem Tarif', '{app} non è ancora nel tuo piano'],
    'You are signed in as {email}. When {app} is paid with this email, it opens here by itself.': ['Tem sessão iniciada como {email}. Quando {app} for pago com este email, abre aqui sozinho.', 'Has iniciado sesión como {email}. Cuando {app} se pague con este correo, se abre aquí solo.', 'Vous êtes connecté en tant que {email}. Dès que {app} est payé avec cet e-mail, il s\'ouvre ici tout seul.', 'Sie sind als {email} angemeldet. Sobald {app} mit dieser E-Mail bezahlt ist, öffnet es sich hier von selbst.', 'Hai effettuato l\'accesso come {email}. Quando {app} viene pagato con questa email, si apre qui da solo.'],
    'See the plans': ['Ver os planos', 'Ver los planes', 'Voir les plans', 'Tarife ansehen', 'Vedi i piani'],
    'I have paid: check again': ['Já paguei: verificar de novo', 'Ya he pagado: comprobar de nuevo', 'J\'ai payé : vérifier à nouveau', 'Ich habe bezahlt: erneut prüfen', 'Ho pagato: controlla di nuovo'],
    'Use another account': ['Usar outra conta', 'Usar otra cuenta', 'Utiliser un autre compte', 'Anderes Konto verwenden', 'Usa un altro account'],
    '{app} is not paid with this email yet.': ['{app} ainda não está pago com este email.', '{app} aún no está pagado con este correo.', '{app} n\'est pas encore payé avec cet e-mail.', '{app} ist mit dieser E-Mail noch nicht bezahlt.', '{app} non è ancora pagato con questa email.'],
    'This month\'s AI credits are used up': ['Os créditos de IA deste mês acabaram', 'Los créditos de IA de este mes se han agotado', 'Les crédits IA de ce mois sont épuisés', 'Die KI-Credits dieses Monats sind aufgebraucht', 'I crediti AI di questo mese sono finiti'],
    'They come back on {day}. A higher plan gives you more now. Everything you made is still here.': ['Voltam em {day}. Um plano superior dá-lhe mais agora. Tudo o que fez continua aqui.', 'Vuelven el {day}. Un plan superior te da más ahora. Todo lo que hiciste sigue aquí.', 'Ils reviennent le {day}. Un plan supérieur vous en donne plus maintenant. Tout ce que vous avez fait est toujours là.', 'Sie sind am {day} wieder da. Ein höherer Tarif gibt Ihnen jetzt mehr. Alles, was Sie gemacht haben, ist noch hier.', 'Tornano il {day}. Un piano superiore te ne dà di più adesso. Tutto quello che hai fatto è ancora qui.'],
    '{n} AI credits left this month': ['{n} créditos de IA restantes este mês', '{n} créditos de IA restantes este mes', '{n} crédits IA restants ce mois-ci', 'Noch {n} KI-Credits diesen Monat', '{n} crediti AI rimasti questo mese'],
    'No internet': ['Sem internet', 'Sin internet', 'Pas d\'internet', 'Kein Internet', 'Nessuna connessione'],
    'djinja-c.com cannot be reached. Check your connection and try again.': ['Não é possível chegar a djinja-c.com. Verifique a ligação e tente de novo.', 'No se puede acceder a djinja-c.com. Comprueba la conexión e inténtalo de nuevo.', 'djinja-c.com est injoignable. Vérifiez votre connexion et réessayez.', 'djinja-c.com ist nicht erreichbar. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.', 'djinja-c.com non è raggiungibile. Controlla la connessione e riprova.'],
    'Install': ['Instalar', 'Instalar', 'Installer', 'Installieren', 'Installa'],
    'Try again': ['Tentar de novo', 'Intentar de nuevo', 'Réessayer', 'Erneut versuchen', 'Riprova'],
    'Close': ['Fechar', 'Cerrar', 'Fermer', 'Schließen', 'Chiudi']
  };
  function lang() { return (html.lang || 'en').slice(0, 2); }
  function say(text, v) {
    var i = LANG.indexOf(lang()), w = i < 0 ? null : WORDS[text], s = w ? w[i] : lang() !== 'en' && root.djinjaI18n && root.djinjaI18n.t ? root.djinjaI18n.t(text) : text;
    return v ? s.replace(/\{(\w+)\}/g, function (all, k) { return v[k] == null ? all : v[k]; }) : s;
  }

  // ---- Drawn line icons, 24 x 24: 2DSUITE's own where it has one. A menu row may also bring its own drawing.
  var ICONS = {
    menu: '<path d="M4 7h16M4 12h16M4 17h11"/>', plus: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>', clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>', globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.3 3.5 8.5s-1.1 6.1-3.5 8.5M12 3.5C9.6 5.9 8.5 8.8 8.5 12s1.1 6.1 3.5 8.5"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.01"/>', chat: '<path d="M4 5h16v11H9.5L5 20v-4H4z"/><path d="M8 9h8M8 12h5"/>', power: '<path d="M12 4v7"/><path d="M7.5 7.2a6.5 6.5 0 1 0 9 0"/>', star: '<path d="M12 3.5l2.1 5.4 5.4 2.1-5.4 2.1-2.1 5.4-2.1-5.4L4.5 11l5.4-2.1z"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.4-4.4"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 9V5.5A1.5 1.5 0 0 0 13.5 4h-8A1.5 1.5 0 0 0 4 5.5v8A1.5 1.5 0 0 0 5.5 15H9"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>', moon: '<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z"/>',
    user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.8 20c.8-3.8 3.7-5.8 7.2-5.8s6.4 2 7.2 5.8"/>', apps: '<path d="M12 3l3.6 2v4L12 11 8.4 9V5zM7.4 12.2l3.6 2v4l-3.6 2-3.6-2v-4zM16.6 12.2l3.6 2v4l-3.6 2-3.6-2v-4z"/>',
    down: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14"/>', home: '<path d="M4 11l8-7 8 7M6.5 9.5V20h11V9.5M10 20v-5.5h4V20"/>', list: '<path d="M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
    pin: '<path d="M12 21c4.5-4.6 6.8-8 6.8-11a6.8 6.8 0 1 0-13.6 0c0 3 2.3 6.4 6.8 11z"/><circle cx="12" cy="10" r="2.4"/>', key: '<circle cx="8" cy="15.5" r="3.8"/><path d="M10.8 12.7L19 4.5M15.5 8l2.8 2.8M13 10.5l1.8 1.8"/>', card: '<rect x="3" y="6" width="18" height="12.5" rx="2.2"/><path d="M3 10.3h18M6.8 15h3.5"/>',
    chev: '<path d="M9 6l6 6-6 6"/>'
  };
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function icon(name) { var s = el('span'); s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || (/^</.test(name || '') ? name : ICONS.info)) + '</svg>'; return s.firstChild; }
  function button(cls, text, run) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', run); return b; }

  // ---- The bar and the menu
  var opt = {}, who = null, bar = null, box = null, gate = null, deferred = null;
  root.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; paintBar(); });
  root.addEventListener('appinstalled', function () { deferred = null; paintBar(); });
  var iPhone = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
  function install() {
    if (deferred) { deferred.prompt(); deferred = null; paintBar(); } else toast(say('Tap Share, then Add to Home Screen.'));
  }
  function row(r) {
    var b = r.href ? el('a', 'dj-m-item') : button('dj-m-item', null, noop), ic = el('span', 'dj-m-ic');
    if (r.href) { b.href = r.href; if (r.blank) { b.target = '_blank'; b.rel = 'noopener'; } }
    if (r.red) b.classList.add('dj-m-exit');
    b.setAttribute('role', 'menuitem'); ic.appendChild(icon(r.icon)); b.appendChild(ic); b.appendChild(el('span', 'dj-m-lbl', say(r.text)));
    if (r.hint) b.appendChild(el('span', 'dj-m-hint', say(r.hint)));
    if (r.keys) { var k = el('span', 'dj-m-kb'); r.keys.forEach(function (x) { k.appendChild(el('kbd', '', x)); }); b.appendChild(k); }
    if (r.more) { var c = el('span', 'dj-m-chev'); c.appendChild(icon('chev')); b.appendChild(c); }
    b.addEventListener('click', function (e) { closeMenu(); if (r.run) r.run(e); });
    return b;
  }
  function tools(list) {
    var t = el('div', 'dj-m-tools');
    list.forEach(function (r) { var b = button('dj-m-tool', null, function (e) { closeMenu(); r.run(e); }); b.title = say(r.text); b.setAttribute('aria-label', b.title); b.appendChild(icon(r.icon)); t.appendChild(b); });
    return t;
  }
  function column(sections, colours) {
    var col = el('div', 'dj-m-col'), n = 0;
    sections.forEach(function (s) {
      var rows = (s.rows || []).filter(function (r) { return r && (!r.show || r.show()); });
      if (!rows.length) return;
      var box = el('div', 'dj-m-sect ' + colours[n++ % 3]); box.appendChild(el('div', 'dj-m-hdr', say(s.title).toUpperCase()));
      rows.forEach(function (r) { box.appendChild(r.tools ? tools(r.tools) : row(r)); }); col.appendChild(box);
    });
    return col;
  }
  function shared() {
    var light = theme() !== 'dark', pick = doc.querySelector('.dj-lang-btn');
    return [
      { title: 'View', rows: [
        { icon: light ? 'moon' : 'sun', text: light ? 'Dark look' : 'Light look', run: function () { setTheme(light ? 'dark' : 'light'); } },
        doc.fullscreenEnabled && { icon: 'full', text: 'Full screen', keys: ['F11'], run: function () { if (doc.fullscreenElement) doc.exitFullscreen(); else html.requestFullscreen().catch(noop); } },
        (deferred || iPhone) && { icon: 'down', text: 'Install this app', run: install } ] },
      { title: 'Language', rows: [ (opt.language || pick) && { icon: 'globe', text: (opt.language && opt.language.name && opt.language.name()) || (pick && pick.querySelector('.dj-lang-name') || {}).textContent || 'English', more: true,
        run: function (e) { e.stopPropagation(); if (opt.language) opt.language.open(); else pick.click(); } } ] },
      { title: 'Account', rows: [
        !who && opt.app && !opt.guest && { icon: 'user', text: 'Sign in', run: signIn },
        { icon: 'user', text: 'My account', href: SITE + '/account.html', show: function () { return !!who || !opt.app; } },
        { icon: 'info', text: 'Help', href: opt.help || SITE + '/help.html', blank: true } ] }];
  }
  function drawMenu() {
    var own = (typeof opt.menu === 'function' ? opt.menu() : opt.menu) || [], cols = el('div', 'dj-m-cols'), foot = el('div', 'dj-m-foot');
    // in front of the door only the links work: what the app does itself waits until it is open
    if (html.classList.contains('dj-locked')) own = own.map(function (s) { return { title: s.title, rows: (s.rows || []).filter(function (r) { return r && r.href; }) }; });
    cols.appendChild(column(own, ['c-gr', 'c-or', 'c-cy'])); cols.appendChild(column(shared(), ['c-gr', 'c-or', 'c-cy']));
    foot.appendChild(el('span', 'dj-m-brand', opt.name || 'DJINJA-C'));
    if (who) foot.appendChild(row({ icon: 'power', text: 'Sign out', red: true, run: opt.signOut || signOut }));
    box.replaceChildren(cols, foot);
  }
  // what is paid, the largest first: 'Studio', 'Business', or the one app somebody took alone
  var NAMES = { pro: 'Pro', studio: 'Studio', enterprise: 'Enterprise', business: 'Business', '2dsite': '2DSite', '2dweb': '2DWeb', 'live-translate': '2DTranslate', '2dops': '2Dops', '2dforge': '2Dforge', '2ddj': '2DDJ', '2lemond': '2Lemond' };
  function planName(m) { var id = m.plans && m.plans[0] ? m.plans[0].id : m.plan; return id ? NAMES[id] || id : 'Free'; }
  function menuButton() { return bar && bar.querySelector('.dj-menubtn'); }
  function openMenu() { drawMenu(); box.classList.add('open'); menuButton().classList.add('on'); menuButton().setAttribute('aria-expanded', 'true'); }
  function closeMenu() { if (!box || !box.classList.contains('open')) return; box.classList.remove('open'); menuButton().classList.remove('on'); menuButton().setAttribute('aria-expanded', 'false'); }
  doc.addEventListener('click', function (e) { if (box && !box.parentNode.contains(e.target)) closeMenu(); });
  doc.addEventListener('keydown', function (e) {
    if (!box || !box.classList.contains('open')) return;
    if (e.key === 'Escape') { closeMenu(); menuButton().focus(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      var all = Array.from(box.querySelectorAll('button,a')), i = all.indexOf(doc.activeElement); e.preventDefault();
      all[(i + (e.key === 'ArrowDown' ? 1 : i < 0 ? 0 : all.length - 1)) % all.length].focus();
    }
  });
  function drawBar() {
    bar = doc.querySelector('header.dj-appbar') || doc.body.insertBefore(el('header', 'dj-appbar'), doc.body.firstChild);
    bar.classList.add('dj-frame'); bar.setAttribute('data-i18n-skip', ''); bar.setAttribute('translate', 'no');
    var pills = bar.querySelector('.dj-pills') || el('span', 'dj-pills'), L = el('div', 'side'), R = el('div', 'side r'), wrap = el('div', 'dj-menuwrap'), logo = el('a', 'dj-logo'), img = el('img'), slot = el('span');
    var mb = button('dj-menubtn', null, function () { if (box.classList.contains('open')) closeMenu(); else openMenu(); }), ic = el('span', 'dj-mb-icon');
    ic.appendChild(icon('menu')); mb.appendChild(ic); mb.appendChild(el('span', 'dj-m-lb')); mb.setAttribute('aria-haspopup', 'true'); mb.setAttribute('aria-expanded', 'false');
    box = el('div', 'dj-menu'); box.setAttribute('role', 'menu'); wrap.appendChild(mb); wrap.appendChild(box);
    L.appendChild(wrap); L.appendChild(pills);
    logo.href = opt.start || './'; img.src = opt.logo; img.alt = ''; logo.appendChild(img); logo.appendChild(el('span', '', opt.name));
    var put = button('dj-ib dj-install', null, install), own = bar.querySelector('.dj-tools'); put.appendChild(icon('down')); put.appendChild(el('span')); put.hidden = true; R.appendChild(put);
    if (own) R.appendChild(own);   // what one app adds here: 2DSUITE's zoom and voice
    var th = button('dj-ib th', null, function () { setTheme(theme() === 'dark' ? 'light' : 'dark'); }); R.appendChild(th);
    slot.setAttribute('data-lang-slot', 'icon'); if (doc.querySelector('script[src*="i18n.js"]') && !opt.language) R.appendChild(slot);
    if (opt.app || opt.account) R.appendChild(el('span', 'dj-meslot'));
    bar.replaceChildren(L, logo, R); paintBar();
  }
  function paintBar() {
    if (!bar) return;
    var th = bar.querySelector('.dj-ib.th'), slot = bar.querySelector('.dj-meslot'), light = theme() !== 'dark', b;
    bar.querySelector('.dj-m-lb').textContent = say('Menu').toUpperCase(); menuButton().setAttribute('aria-label', say('Menu'));
    th.replaceChildren(icon(light ? 'moon' : 'sun')); th.title = say(light ? 'Dark look' : 'Light look'); th.setAttribute('aria-label', th.title);
    // Chrome and Edge say when the app can be installed; once it is, the button goes
    var put = bar.querySelector('.dj-install'); put.hidden = !deferred; put.lastChild.textContent = say('Install'); put.title = say('Install this app'); put.setAttribute('aria-label', put.title);
    if (!slot) return;
    if (who) {
      b = el('a', 'dj-me'); b.href = SITE + '/account.html'; b.appendChild(el('span', 'av ' + (who.plan || (who.plans && who.plans.length ? 'pro' : '')), (who.name || who.email || '?').charAt(0).toUpperCase())); b.appendChild(el('span', 'nm', planName(who)));
      b.title = who.email + (who.ai ? '\n' + say('{n} AI credits left this month', { n: who.ai.left.toLocaleString(lang()) }) : '');
    } else if (opt.app && !sso() && !opt.guest) {   // not while the server is being asked who this is. A phone shows the symbol, wider screens the words
      b = button('dj-me out', null, signIn); b.appendChild(icon('user')); b.appendChild(el('span', 'nm', say('Sign in'))); b.title = say('Sign in'); b.setAttribute('aria-label', b.title);
    }
    slot.replaceChildren(b || '');
  }

  // ---- The door: 'signin' lets every member in, 'plan' only those whose plan has this app
  function allowed(m) { return !!m && (opt.gate !== 'plan' || !!(m.apps && m.apps[opt.app])); }
  function shut() { if (gate) gate.remove(); gate = null; shown = null; }
  var shown = null;
  function door(kind, m) {
    var over = kind === 'more', v = { app: opt.title || opt.name, email: (m && m.email) || (who && who.email) || '' }, card = el('div', 'dj-panel dj-gatecard'), lg = el('img', 'lg');
    shut(); shown = [kind, m];
    if (!over) html.classList.add('dj-locked');
    gate = el('div', 'dj dj-gate' + (over ? ' over' : '')); gate.setAttribute('data-i18n-skip', ''); gate.setAttribute('translate', 'no');
    lg.src = opt.logo; lg.alt = ''; card.appendChild(lg);
    var add = function (cls, text, run) { var b = typeof run === 'string' ? el('a', 'dj-cap ' + cls, say(text)) : button('dj-cap ' + cls, say(text), run); if (typeof run === 'string') b.href = run; card.appendChild(b); return b; };
    var title = function (t, p) { card.appendChild(el('h1', '', say(t, v))); if (p) card.appendChild(el('p', '', say(p, v))); };
    if (kind === 'signin') {
      title('Sign in to open {app}', opt.about || 'One Djinja-C account opens every app.'); add('gr', 'Sign in or create an account', signIn);
      if (opt.about) card.appendChild(el('p', 'sm', say('One Djinja-C account opens every app.')));
    } else if (kind === 'pay') {
      title('{app} is not on your plan yet', 'You are signed in as {email}. When {app} is paid with this email, it opens here by itself.');
      add('gr', 'See the plans', SITE + '/auth.html?plan=' + (opt.app === '2dsuite' ? 'pro' : opt.app));
      add('cy', 'I have paid: check again', function () { check().then(function () { if (gate) toast(say('{app} is not paid with this email yet.', v)); }); });
      if (opt.sample) add('quiet', opt.sample.text, function () { opt.sample.run(); html.classList.remove('dj-locked'); shut(); });
      add('quiet', 'Use another account', function () { signIn(true); });
    } else if (kind === 'more') {
      v.day = m && m.resets ? new Date(m.resets + 'T12:00:00').toLocaleDateString(lang(), { day: 'numeric', month: 'long' }) : '1';
      title('This month\'s AI credits are used up', 'They come back on {day}. A higher plan gives you more now. Everything you made is still here.');
      add('gr', 'See the plans', SITE + '/plans.html'); add('quiet', 'Close', shut);
    } else { title('No internet', 'djinja-c.com cannot be reached. Check your connection and try again.'); add('gr', 'Try again', function () { check(); }); }
    gate.appendChild(card);
    if (over) doc.body.appendChild(gate); else bar.parentNode.insertBefore(gate, bar.nextSibling);
  }
  function enter(m) {
    var news = JSON.stringify(m) !== JSON.stringify(who); who = m; paintBar();
    if (!allowed(m)) return door('pay', m);
    if (shown && shown[0] !== 'more') shut();
    html.classList.remove('dj-locked');
    if (news && opt.onMember) opt.onMember(m);
  }
  // asks the server who this is and opens the door, or says what is missing
  function check() {
    return me().then(function (m) {
      if (m) enter(m);
      else if (m === null) { who = null; paintBar(); if (opt.gate) door('signin'); if (opt.onMember) opt.onMember(null); }
      else if (!who && opt.gate) door('offline');
      return m;
    });
  }
  // what an app's own server answered: need 'signin', 'pay' or 'more'
  function need(kind, j) {
    if (kind === 'signin') { forget(); who = null; opt.guest = false; paintBar(); door('signin'); } else door(kind, kind === 'more' ? (j && j.ai) || (who && who.ai) : j);
  }
  function toast(text) { var t = el('div', 'dj-toast', text); t.setAttribute('role', 'status'); t.setAttribute('data-i18n-skip', ''); doc.body.appendChild(t); setTimeout(function () { t.remove(); }, 3600); }

  function start(o) {
    opt = o || {}; drawBar();
    if (opt.guest) { opt.gate = ''; html.classList.remove('dj-locked'); }   // invited by a member (a call link): no account needed for that
    new MutationObserver(function () { closeMenu(); paintBar(); if (shown) door(shown[0], shown[1]); }).observe(html, { attributes: true, attributeFilter: ['lang'] });
    root.addEventListener('storage', function (e) { if (e.key === 'djinja_sso' && opt.app) check(); if (e.key === THEME) { paintTheme(); paintBar(); root.dispatchEvent(new Event('djinja-theme')); } });
    if (!opt.app) return Promise.resolve(null);
    var ask = /[?&]sign(in|up)\b/.exec(location.search);   // sent here by the members area, or by a page about the app
    if (ask && !sso()) { signIn(ask[1] === 'up' && 'new'); return Promise.resolve(null); }
    if (last()) enter(last()); else if (!sso() && opt.gate) door('signin');
    return check();
  }
  root.DjinjaApp = { start: start, check: check, need: need, toast: toast, say: say, icon: icon, theme: theme, setTheme: setTheme, setMember: function (m) { who = m; paintBar(); }, member: function () { return who; }, install: install, canInstall: function () { return !!(deferred || iPhone); }, menu: { open: openMenu, close: closeMenu } };
})(window);
