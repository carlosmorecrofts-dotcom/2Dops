// 2Dops, the Websites and Leads screens. They were an app of their own, 2Dforge, until Carlos put the two together
// (2026-12-28). They wear the shared look and live in #vForge; the page around them only calls Forge.
var Forge = (function(){
'use strict';
var KEY = 'forge_state_v1';
var S = {}; try { S = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch(e){ S = {}; }
if (!S.mine) S.mine = { s:'a' };
if (!S.leads) S.leads = { kind:'restaurant', area:'', min:4.3, list:[] };
S.mine.reading = S.mine.busy = S.leads.busy = false; if (S.leads.pick) S.leads.pick.busy = false; // closed while working: not working any more
var view = S.view || 'mine';
var HTML = { mine: '', leads: '' }; // the website being previewed: kept out of saved state, it is big
var STY = [['a','Warm'],['b','Night'],['c','Fresh']];
var TOP = 12; // the first KINDS are buttons, the rest sit in "More types"
// Keep in step with KINDS in functions/api/prospects.js (a test checks).
var KINDS = [['restaurant','Restaurants'],['cafe','Cafes and coffee'],['bar','Bars'],['bakery','Bakeries'],['bike','Bike and scooter rental'],['car','Car rental'],['stay','Guesthouses and villas'],['hotel','Hotels and hostels'],['spa','Spas and massage'],['beauty','Beauty and nail salons'],['hair','Hair salons and barbers'],['tattoo','Tattoo studios'],['yoga','Yoga and pilates'],['gym','Gyms and fitness'],['surf','Surf schools'],['dive','Dive centres'],['tour','Tours and drivers'],['dentist','Dentists and clinics'],['vet','Vets and pet grooming'],['laundry','Laundry'],['shop','Shops and boutiques'],['florist','Florists'],['photo','Photographers'],['coworking','Coworking'],['realestate','Real estate'],['repair','Repair and workshops']];
var toast = DjinjaApp.toast, $ = function(id){ return document.getElementById(id); };
function save(){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){} }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function copy(t, msg){ try { navigator.clipboard.writeText(t).then(function(){ toast(msg); }, function(){ toast('Not copied: the browser said no.'); }); } catch(e){ toast('Not copied: the browser said no.'); } }
function base(){ return location.origin + location.pathname.replace(/\/(index\.html)?$/, ''); }
function download(html, name){ var bl = new Blob([html], { type:'text/html' }), u = URL.createObjectURL(bl), a = document.createElement('a'); a.href = u; a.download = String(name || 'website').replace(/[^\w]+/g, '-').toLowerCase() + '.html'; a.click(); setTimeout(function(){ URL.revokeObjectURL(u); }, 2000); }

// Every call carries the sign-in; the server checks it. What is missing (signin, pay, more) has a card of its own.
function api(path, body){
  return DjinjaAccount.token().then(function(t){
    var h = { 'content-type':'application/json' }; if (t) h.authorization = 'Bearer ' + t;
    return fetch('api/' + path, { method:'POST', headers: h, body: JSON.stringify(body) });
  }).then(function(r){ return r.json().catch(function(){ return { error:'The server did not answer.' }; }).then(function(j){
    if (!r.ok && !j.error) j.error = 'Error ' + r.status;
    if (j.need) DjinjaApp.need(j.need, j);
    return j;
  }); }).catch(function(){ return { error:'No connection.' }; });
}
function sorry(j){ if (!j.need) toast(j.error); }

// The options filter what Google already returned: no new search needed.
function leadsShown(){ var L = S.leads, n = 0; return (L.list || []).map(function(x, i){ x._i = i; return x; }).filter(function(x){
  return x.rating >= L.min && x.reviews >= (L.rev || 1) && (L.web === 'none' ? !x.social : L.web === 'social' ? !!x.social : true) && (!L.phone || x.phone); }).map(function(x){ x._n = ++n; return x; }); }
var MAP = null, on = false;
// The map's code is only fetched when there is a map to draw.
function needMap(){
  if (document.getElementById('lfjs')) return;
  var c = document.createElement('link'), s = document.createElement('script');
  c.rel = 'stylesheet'; c.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; c.crossOrigin = '';
  s.id = 'lfjs'; s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.crossOrigin = ''; s.onload = drawMap; s.onerror = function(){ s.remove(); };
  document.head.appendChild(c); document.head.appendChild(s);
}
function drawMap(){
  var el = $('ldMap'); if (!el) return; if (!window.L){ needMap(); return; }
  if (MAP){ MAP.remove(); MAP = null; }
  var pts = leadsShown().filter(function(x){ return x.lat != null; }); if (!pts.length) return;
  MAP = window.L.map(el, { scrollWheelZoom: false });
  window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(MAP);
  var b = [];
  pts.forEach(function(x){
    var m = window.L.marker([x.lat, x.lng], { icon: window.L.divIcon({ className: 'pin', html: '<span>' + x._n + '</span>', iconSize: [28, 28], iconAnchor: [14, 14] }) }).addTo(MAP);
    m.bindPopup('<b>' + esc(x.name) + '</b><br>★ ' + esc(x.rating) + ' · ' + esc(x.reviews) + ' reviews<br><button class="dj-cap sm or" data-w="ldMake" data-i="' + x._i + '">Make their website</button>');
    m.on('click', function(){ document.querySelectorAll('.dj-li.hl').forEach(function(d){ d.classList.remove('hl'); }); var d = $('ld' + x._i); if (d) d.classList.add('hl'); });
    b.push([x.lat, x.lng]);
  });
  MAP.fitBounds(b, { padding: [24, 24], maxZoom: 16 });
}

function head(t, sub){ return '<h1 class="dj-h2">' + esc(t) + '</h1><p class="dj-label">' + esc(sub) + '</p>'; }
function box(title, inner, id){ return '<section class="dj-panel dj-box"' + (id ? ' id="' + id + '"' : '') + '>' + (title ? '<h2>' + title + '</h2>' : '') + inner + '</section>'; }
function doing(msg){ return '<p class="dj-say" role="status">' + msg + '</p>'; }
function styles(sel, act){ return '<div class="dj-tabs" style="margin-top:12px">' + STY.map(function(s){ return '<button class="dj-tab' + (sel === s[0] ? ' on' : '') + '" data-w="' + act + '" data-s="' + s[0] + '" aria-pressed="' + (sel === s[0]) + '">' + s[1] + '</button>'; }).join('') + '</div>'; }
function preview(id, html, busy){ return busy ? doing('Building the website...') : html ? '<iframe class="shot" id="' + id + '" title="Website preview" sandbox="allow-popups"></iframe>' : ''; }
function cap(c, act, text){ return '<button class="dj-cap ' + c + '" data-w="' + act + '">' + text + '</button>'; }
function link(c, href, text){ return '<a class="dj-cap ' + c + '"' + (/^tel:/.test(href) ? '' : ' target="_blank" rel="noopener"') + ' href="' + esc(href) + '">' + text + '</a>'; }

var R = {
  mine: function(){
    var M = S.mine, b = M.biz, name = b && b.facts && b.facts.name ? b.facts.name.value : '';
    return head('Your website', b ? 'Built from everything 2Dops found' : 'Paste one link, get a website') +
      box('Paste a link to the business', '<p class="dj-note">Its Google Maps listing works best: 2Dops reads the name, rating, reviews, hours and phone. A website or a Facebook page works too.</p>' +
        '<label class="dj-lb" for="wbLink">Link</label><input class="dj-field" id="wbLink" type="url" inputmode="url" placeholder="https://maps.app.goo.gl/..." value="' + esc(M.link || '') + '">' +
        '<div class="acts">' + cap('gr', 'learn', b ? 'Read it again' : 'Build the website') + '</div>' +
        (M.reading ? doing('Reading the business...') : M.err ? '<p class="dj-say no" role="alert">' + esc(M.err) + '</p>' : '')) +
      (!b || M.reading ? '' : box(esc(name), styles(M.s, 'mineStyle') + preview('mineFrame', HTML.mine, M.busy) +
        (M.busy || (!HTML.mine && !M.siteLink) ? '' : '<div class="acts">' + (M.siteLink ? link('gr', M.siteLink, 'Open the website') + cap('cy', 'mineCopy', 'Copy the link') : '') + (HTML.mine ? cap('cy', 'mineSave', 'Download') : '') + '</div>'), 'mineCard'));
  },
  leads: function(){
    var L = S.leads, P = L.pick, shown = leadsShown();
    if (!L.rev) L.rev = 30; if (!L.web) L.web = 'any';
    var pick = function(id, label, list, now){ return '<div><label class="dj-lb" for="' + id + '">' + label + '</label><select class="dj-field" id="' + id + '">' + list.map(function(o){ return '<option value="' + o[0] + '"' + (o[0] == now ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></div>'; };
    var from = function(v){ return [v, v]; };
    var form = box('Where and what', '<div class="line"><input class="dj-field" id="ldArea" aria-label="Town or area" placeholder="Town or area, for example Canggu" value="' + esc(L.area) + '">' + cap('gr', 'ldFind', 'Search') + '</div>' +
      '<p class="dj-lb">Tap a type of business</p><div class="kinds">' + KINDS.slice(0, TOP).map(function(k){ return '<button class="dj-card' + (L.kind === k[0] ? ' on' : '') + '" data-w="ldType" data-k="' + k[0] + '" aria-pressed="' + (L.kind === k[0]) + '">' + esc(k[1]) + '</button>'; }).join('') + '</div>' +
      '<div class="line" style="margin-top:8px"><select class="dj-field" id="ldKind" aria-label="More types of business"><option value="">More types...</option>' + KINDS.slice(TOP).map(function(k){ return '<option value="' + k[0] + '"' + (L.kind === k[0] ? ' selected' : '') + '>' + esc(k[1]) + '</option>'; }).join('') + '<option value="other"' + (L.kind === 'other' ? ' selected' : '') + '>Something else...</option></select>' +
      '<input id="ldWhat" class="dj-field' + (L.kind === 'other' ? '' : ' hide') + '" aria-label="What kind of business" placeholder="What kind of business? For example padel courts" value="' + esc(L.what || '') + '"></div>' +
      '<div class="opts">' + pick('ldMin', 'Rating from', [4, 4.3, 4.5, 4.7, 4.9].map(from), L.min) + pick('ldRev', 'Reviews from', [10, 30, 100, 300, 1000].map(from), L.rev) +
      pick('ldWeb', 'Online', [['any','No website or only social'],['none','No website at all'],['social','Only a social page']], L.web) + '</div>' +
      '<label class="tick"><input type="checkbox" id="ldPhone"' + (L.phone ? ' checked' : '') + '> Has a phone</label>');
    var site = !P ? '' : box(esc(P.name), styles(P.s, 'ldStyle') + preview('ldFrame', HTML.leads, P.busy) +
      (P.link && !P.busy ? '<p class="dj-lb">Message for the owner</p><p class="dj-note">' + esc(P.pitch) + '</p><div class="acts">' + link('gr', P.link, 'Open the website') + cap('cy', 'ldCopy', 'Copy the message') + (P.wa ? link('cy', P.wa, 'Send on WhatsApp') : '') + (HTML.leads ? cap('cy', 'ldSave', 'Download') : '') + '</div>' : ''), 'ldCard');
    var list = shown.map(function(x){
      return '<div class="dj-li" id="ld' + x._i + '"><span class="num">' + x._n + '</span><div class="m"><b>' + esc(x.name) + '</b><div class="s">★ ' + esc(x.rating) + ' · ' + esc(x.reviews) + ' reviews · ' + (x.social ? 'only a social page' : 'no website') + '</div><div class="cap">' + esc(x.address) + '</div></div>' +
        '<div class="acts"><button class="dj-cap sm or" data-w="ldMake" data-i="' + x._i + '">Make their website</button>' + (x.maps ? link('sm cy', x.maps, 'Maps') : '') + (x.phone ? link('sm cy', 'tel:' + x.phone.replace(/[^\d+]/g, ''), 'Call') : '') + '</div></div>';
    }).join('');
    return head('Leads', 'Good Google reviews, no website: make them one and sell it') + form +
      (L.busy ? doing('Looking on Google Maps...') : '') + site +
      (!L.busy && L.list && L.list.length ? box(shown.length + (shown.length === 1 ? ' lead' : ' leads'), '<p class="dj-note" style="margin-bottom:12px">' + esc(L.looked) + ' businesses looked at.</p><div id="ldMap" role="region" aria-label="Map of the leads"></div>') : '') +
      (L.busy ? '' : shown.length ? box('', list) : L.looked != null ? doing(esc(L.looked) + ' businesses looked at, none match these options. Try a lower rating, fewer reviews or another area.') : '');
  }
};

function go(v){
  var el = $('vForge'), other = view !== v || !on;
  view = v; S.view = v; save();
  if (el.classList.contains('hide')) return; // the work finished while another tab is open: it shows when the person comes back
  on = true;
  el.innerHTML = R[v]();
  if (other){ el.classList.remove('dj-sweep'); void el.offsetWidth; el.classList.add('dj-sweep'); }
  var f = $('mineFrame'); if (f && HTML.mine) f.srcdoc = HTML.mine;
  var g = $('ldFrame'); if (g && HTML.leads) g.srcdoc = HTML.leads;
  if (v === 'leads') drawMap();
}
function show(id){ var el = $(id); if (el) el.scrollIntoView({ block: 'nearest' }); }
function mineBuild(){
  var M = S.mine; M.busy = true; M.siteLink = ''; HTML.mine = ''; go('mine'); show('mineCard');
  api('site', { biz: M.biz, s: M.s, origin: base() }).then(function(j){ M.busy = false; if (j.error){ sorry(j); go(view); return; } HTML.mine = j.html; M.siteLink = j.link || ''; save(); if (view === 'mine'){ go('mine'); show('mineCard'); } });
}
function learn(l){
  var M = S.mine; M.link = l; M.err = ''; M.reading = true; HTML.mine = ''; go('mine');
  api('gather', { link: l }).then(function(j){ M.reading = false; if (j.error){ M.err = j.need ? '' : j.error; if (!j.need) M.biz = null; go(view); return; } M.biz = j; save(); mineBuild(); });
}
function ldSearch(){
  var L = S.leads; L.area = $('ldArea').value.trim(); L.what = ($('ldWhat').value || '').trim();
  if (!L.area){ go('leads'); toast('Type a town or area'); $('ldArea').focus(); return; }
  if (L.kind === 'other' && !L.what){ toast('Type what kind of business'); $('ldWhat').focus(); return; }
  L.busy = true; L.list = []; L.looked = null; L.pick = null; HTML.leads = ''; go('leads');
  api('prospects', { area: L.area, kind: L.kind, what: L.what, minRating: 4, minReviews: 10 }).then(function(j){ L.busy = false; if (j.error) sorry(j); else { L.list = j.leads; L.looked = j.looked; } go(view); });
}
function ldBuild(){
  var P = S.leads.pick; P.busy = true; HTML.leads = ''; P.link = ''; go('leads'); show('ldCard');
  api('site', { id: P.id, s: P.s, origin: base() }).then(function(j){ P.busy = false; if (j.error){ sorry(j); go(view); return; } HTML.leads = j.html; P.link = j.link; P.pitch = j.pitch; P.wa = P.phone ? 'https://wa.me/' + P.phone.replace(/[^\d]/g, '') + '?text=' + encodeURIComponent(j.pitch) : ''; save(); if (view === 'leads'){ go('leads'); show('ldCard'); } });
}
var DO = {
  learn: function(){ var l = $('wbLink').value.trim(); if (!l){ toast('Paste a link first'); $('wbLink').focus(); return; } learn(l); },
  mineStyle: function(b){ S.mine.s = b.dataset.s; mineBuild(); },
  mineCopy: function(){ copy(S.mine.siteLink, 'Link copied'); },
  mineSave: function(){ download(HTML.mine, (S.mine.biz.facts.name || {}).value + ' website'); },
  mineNew: function(){ S.mine = { s: S.mine.s }; HTML.mine = ''; go('mine'); $('wbLink').focus(); },
  ldFind: ldSearch,
  ldType: function(b){ S.leads.kind = b.dataset.k; ldSearch(); },
  ldMake: function(b){ var x = S.leads.list[+b.dataset.i]; S.leads.pick = { id: x.id, name: x.name, phone: x.phone, s: 'a' }; ldBuild(); },
  ldStyle: function(b){ S.leads.pick.s = b.dataset.s; ldBuild(); },
  ldCopy: function(){ copy(S.leads.pick.pitch, 'Message copied'); },
  ldSave: function(){ download(HTML.leads, S.leads.pick.name + ' website'); }
};
document.addEventListener('click', function(e){
  var b = e.target.closest('#vForge [data-w]'); if (b) DO[b.dataset.w](b);
});
document.addEventListener('change', function(e){ var L = S.leads, id = e.target.id;
  if (id === 'ldKind' && e.target.value){ L.kind = e.target.value; if (L.kind === 'other'){ $('ldWhat').classList.remove('hide'); $('ldWhat').focus(); } else ldSearch(); }
  else if (/^ld(Min|Rev|Web|Phone)$/.test(id)){ L.min = +$('ldMin').value; L.rev = +$('ldRev').value; L.web = $('ldWeb').value; L.phone = $('ldPhone').checked; L.area = $('ldArea').value; go('leads'); $(id).focus(); } });
document.addEventListener('keydown', function(e){ if (e.key !== 'Enter') return; if (e.target.id === 'ldArea' || e.target.id === 'ldWhat') ldSearch(); else if (e.target.id === 'wbLink') DO.learn(); });

return {
  open: function(v){ on = false; go(v); },
  // the business 2Dops already knows: its website is built without reading it again
  build: function(biz){ S.mine = { s: S.mine.s || 'a', link: biz.link || '', biz: biz }; HTML.mine = ''; save(); mineBuild(); },
  read: function(link){ learn(link); },
  fresh: DO.mineNew,
  siteLink: function(){ return S.mine.siteLink || ''; }, copyLink: DO.mineCopy,
  hasPage: function(){ return !!HTML.mine; }, savePage: DO.mineSave,
  redraw: function(){ if (view === 'leads') drawMap(); } // it cannot be measured before the app is on screen
};
})();
