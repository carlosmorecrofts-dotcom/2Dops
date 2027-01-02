// 2Dops, the Websites and Leads screens. They were an app of their own, 2Dforge, until Carlos put the two together
// (2026-12-28). They wear the shared look and live in #vForge; the page around them only calls Forge.
var Forge = (function(){
'use strict';
var KEY = 'forge_state_v1';
var S = {}; try { S = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch(e){ S = {}; }
if (!S.mine) S.mine = { s:'a' };
if (!S.leads) S.leads = { kind:'restaurant', area:'', list:[] };
(function(L){ if (L.min == null) L.min = 4.3; if (L.rev == null) L.rev = 30; if (!L.web) L.web = 'any'; if (!L.list) L.list = []; })(S.leads);
S.mine.paying = false; if (S.leads.pick) S.leads.pick.paying = false;
S.mine.reading = S.mine.busy = S.leads.busy = false; if (S.leads.pick) S.leads.pick.busy = false; // closed while working: not working any more
var view = S.view || 'mine';
var HTML = { mine: '', leads: '' }; // the website being previewed: kept out of saved state, it is big
var STY = [['a','Warm'],['b','Night'],['c','Fresh']];
// Every kind is a button: one press finds them. Keep in step with KINDS in functions/api/prospects.js (a test checks).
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

// The options filter what Google already returned: no new search needed. web: a website of their own; social: only a social page.
function leadsShown(){ var L = S.leads, n = 0; return (L.list || []).map(function(x, i){ x._i = i; return x; }).filter(function(x){
  return x.rating >= L.min && x.reviews >= L.rev && (L.web === 'all' || (!x.web && (L.web === 'none' ? !x.social : L.web === 'social' ? !!x.social : true))) && (!L.phone || x.phone); }).map(function(x){ x._n = ++n; return x; }); }

// ---- The map of Leads (Carlos, 2027-01-02: search on the map, see everything on it, full screen with the list on the left).
// One map for the life of the page: every redraw puts it back where it was, with its place, its pins and its open pin.
var MAP = null, MAPEL = null, PINS = null, PIN = {}, drawn = '', on = false, full = false;
var moved = false; // the person moved the map since the last search: a type of business now means "here", not the town typed
var next = null; // what was pressed while a search was still running
var auto = false; // the app itself is moving the map
var late = false; // the results came while the map had no size yet
var hl = ''; // the business picked in the list or on the map
function still(fn){ auto = true; try { fn(); } finally { auto = false; } }
function big(){ return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--o-z')) || 1; } // the size chosen in the bar
// The map's code is only fetched when there is a map to draw.
function needMap(){
  if (document.getElementById('lfjs')) return;
  var c = document.createElement('link'), s = document.createElement('script');
  c.rel = 'stylesheet'; c.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; c.crossOrigin = '';
  s.id = 'lfjs'; s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.crossOrigin = ''; s.onload = drawMap;
  s.onerror = function(){ s.remove(); var d = $('ldSlot'); if (d) d.innerHTML = doing('The map did not load. Searching a town still works.'); };
  document.head.appendChild(c); document.head.appendChild(s);
}
function drawMap(){
  var slot = $('ldSlot'); if (!slot) return; size(); if (!window.L){ needMap(); return; }
  if (!MAP){
    slot.innerHTML = '<div id="ldMap" role="region" aria-label="Map of the businesses"></div>'; MAPEL = slot.firstChild;
    // Leaflet focuses the map at the first press; without this the page scrolls then, and the pin is gone from under the pointer
    MAPEL.focus = function(){ HTMLElement.prototype.focus.call(MAPEL, { preventScroll: true }); };
    MAP = window.L.map(MAPEL, { worldCopyJump: true });
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(MAP);
    PINS = window.L.layerGroup().addTo(MAP);
    var byHand = function(){ if (auto || moved) return; moved = true; var b = $('ldHere'); if (b) b.classList.remove('hide'); };
    MAP.on('dragstart', byHand); MAP.on('zoomstart', byHand);
    MAP.on('moveend', function(){ if (!MAPEL.clientWidth) return; var c = MAP.getCenter(); S.leads.at = [+c.lat.toFixed(5), +c.lng.toFixed(5), MAP.getZoom()]; save(); });
    var at = S.leads.at || [20, 0, 2]; still(function(){ MAP.setView([at[0], at[1]], at[2], { animate: false }); });
    if (!S.leads.at) fit();
    if (window.ResizeObserver){ var ro = new ResizeObserver(size); ro.observe(MAPEL); ro.observe($('vForge')); }
  } else if (MAPEL.parentNode !== slot) slot.appendChild(MAPEL);
  size(); drawPins();
}
// Wide enough for the list beside the map? The map is told its new size too.
function size(){
  var el = $('vForge'), w = el.clientWidth; if (view !== 'leads' || !w) return;
  el.classList.toggle('two', w >= 720); el.classList.toggle('xl', w >= 1240);
  if (!MAP || !MAPEL.clientWidth) return;
  still(function(){ MAP.invalidateSize({ animate: false }); });
  if (w >= 720 || full) MAP.scrollWheelZoom.enable(); else MAP.scrollWheelZoom.disable(); // on a phone-sized page the wheel moves the page
  if (late) fit();
}
function fit(){
  if (!MAP || !MAPEL.clientWidth){ late = true; return; } late = false;
  var b = leadsShown().concat(leadsShown().length ? [] : S.leads.list).filter(function(x){ return x.lat != null; }).map(function(x){ return [x.lat, x.lng]; });
  if (b.length) still(function(){ MAP.fitBounds(b, { padding: [34, 34], maxZoom: 16, animate: false }); });
}
function drawPins(){
  if (!MAP) return;
  var list = leadsShown().filter(function(x){ return x.lat != null; }), px = Math.round((list.length > 60 ? 23 : 28) * big()), key = px + '|' + list.map(function(x){ return x.id + x._n; }).join();
  if (key === drawn) return; drawn = key;
  PINS.clearLayers(); PIN = {}; MAPEL.style.setProperty('--px', px + 'px');
  list.forEach(function(x){
    var m = window.L.marker([x.lat, x.lng], { title: x.name, icon: window.L.divIcon({ className: 'pin' + (x.web ? ' has' : ''), html: '<span>' + x._n + '</span>', iconSize: [px, px], iconAnchor: [px / 2, px / 2] }) });
    m.bindPopup('<div class="pop"><b>' + esc(x.name) + '</b><br>' + facts(x) + '<br>' + makeBtn(x) + '</div>', { maxWidth: 300 * big() });
    m.on('click', function(){ hl = x.id; lit(true); });
    PIN[x._i] = m; PINS.addLayer(m);
  });
}
function facts(x){ return (x.rating ? '★ ' + esc(x.rating) + ' · ' + esc(x.reviews) + ' reviews' : 'No reviews yet') + ' · ' + (x.web ? 'has a website' : x.social ? 'only a social page' : 'no website'); }
function makeBtn(x){ return x.web ? link('sm cy', x.web, 'Their website') : '<button class="dj-cap sm or" data-w="ldMake" data-i="' + x._i + '">Make their website</button>'; }
// The picked business is marked in the list; picked on the map, the list goes to it.
function lit(go2){
  var box = $('ldList'); if (!box) return;
  box.querySelectorAll('.dj-li').forEach(function(d){ var is = d.dataset.id === hl; d.classList.toggle('hl', is); if (is && go2 && $('vForge').classList.contains('two')) box.scrollTop = d.offsetTop - 70; });
}
// Full screen: only the search, the list on the left and the map. Esc or Close goes back.
function setFull(v){
  if (full === v) return; full = v; document.body.classList.toggle('mapfull', v);
  var d = document.documentElement, b = $('ldFull');
  if (v){ if (d.requestFullscreen) d.requestFullscreen().catch(function(){}); } else if (document.fullscreenElement) document.exitFullscreen().catch(function(){});
  if (b) b.textContent = v ? 'Close' : 'Full screen';
  size();
}
document.addEventListener('fullscreenchange', function(){ if (!document.fullscreenElement) setFull(false); });

function head(t, sub){ return '<h1 class="dj-h2">' + esc(t) + '</h1><p class="dj-label">' + esc(sub) + '</p>'; }
function box(title, inner, id){ return '<section class="dj-panel dj-box"' + (id ? ' id="' + id + '"' : '') + '>' + (title ? '<h2>' + title + '</h2>' : '') + inner + '</section>'; }
function doing(msg){ return '<p class="dj-say" role="status">' + msg + '</p>'; }
function styles(sel, act){ return '<div class="dj-tabs" style="margin-top:12px">' + STY.map(function(s){ return '<button class="dj-tab' + (sel === s[0] ? ' on' : '') + '" data-w="' + act + '" data-s="' + s[0] + '" aria-pressed="' + (sel === s[0]) + '">' + s[1] + '</button>'; }).join('') + '</div>'; }
function preview(id, html, busy){ return busy ? doing('Building the website...') : html ? '<iframe class="shot" id="' + id + '" title="Website preview" sandbox="allow-popups"></iframe>' : ''; }
function cap(c, act, text){ return '<button class="dj-cap ' + c + '" data-w="' + act + '">' + text + '</button>'; }
function link(c, href, text){ return '<a class="dj-cap ' + c + '"' + (/^tel:/.test(href) ? '' : ' target="_blank" rel="noopener"') + ' href="' + esc(href) + '">' + text + '</a>'; }

// ---- The payment link of a website (2027-01-02). djinja-c.com makes it and says when it is paid: _orders.js there.
var SALES = null, asked = false; // the websites this builder sells
function gbp(p){ return '£' + (p % 100 ? (p / 100).toFixed(2) : p / 100); }
function sales(body){
  return DjinjaAccount.call('builder/orders', body).then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){
    if (!r.ok) return { error: j.error || 'djinja-c.com did not answer. Try again.' };
    SALES = j; return j;
  }); }).catch(function(){ return { error: 'No connection.' }; });
}
function payLink(X, name, site, v){
  if (X.paying) return; X.paying = true;
  sales({ business: name, site: site || '' }).then(function(j){ X.paying = false; if (j.error){ toast(j.error); return; }
    X.pay = { link: j.order.link, price: j.price, split: j.creator ? null : j.split }; // all of it is the creator's: no "your part" for him
    save(); if (view === v) go(v); copy(X.pay.link, 'Payment link copied'); });
}
function payBox(X, act, wa){
  var p = X.pay; if (!p) return '';
  return '<p class="dj-lb">Payment link for the owner</p><p class="dj-note" style="overflow-wrap:anywhere"><b>' + esc(p.link) + '</b></p>' +
    '<p class="dj-note">They pay ' + gbp(p.price.site) + ' now, then ' + gbp(p.price.care) + ' a month for care, starting 30 days later.' + (p.split ? ' Your part: ' + gbp(p.price.site * p.split.site / 100) + ', then ' + gbp(p.price.care * p.split.care / 100) + ' a month.' : '') + '</p>' +
    '<div class="acts">' + cap('cy', act, 'Copy the payment link') + (wa ? link('cy', wa.split('?')[0] + '?text=' + encodeURIComponent('Here is the payment link for your website: ' + p.link), 'Send it on WhatsApp') : '') + '</div>';
}
function salesBox(){
  if (!asked){ asked = true; sales().then(function(j){ if (!j.error && view === 'mine') go('mine'); }); }
  if (!SALES || !SALES.orders || !SALES.orders.length) return '';
  return box(SALES.creator ? 'Websites the builders sell' : 'Websites you sell', SALES.orders.map(function(o, i){
    return '<div class="dj-li' + (o.status === 'paid' ? ' on' : '') + '"><div class="m"><b>' + esc(o.business) + '</b><div class="s">' + (SALES.creator ? esc(o.code) + ' · ' : '') + (o.status === 'paid' ? 'Paid ' + esc(String(o.paid).slice(0, 10)) + ' · ' + (SALES.creator ? 'the builder\'s part so far ' : 'your part so far ') + gbp(o.earned) : 'Not paid yet') + '</div></div><div class="acts">' +
      (o.status === 'paid' ? '' : '<button class="dj-cap sm cy" data-w="saleCopy" data-i="' + i + '">Copy the payment link</button>') + (o.site ? link('sm', o.site, 'Website') : '') + '</div></div>';
  }).join(''), 'salesCard');
}

// The businesses found: how many, then one line each. A press on a line shows it on the map.
function listHtml(){
  var L = S.leads, shown = leadsShown(), all = L.list.length;
  if (L.busy) return doing('Looking on Google Maps...');
  if (L.looked == null) return doing('Type a town and press Search, or move the map to a place and press a type of business.');
  var more = L.more ? '<p class="dj-note">There is more here than one press brings. Zoom in on the map and press Search here.</p>' : '';
  if (!all) return doing('Nothing found here. Check the name of the town, or try another place on the map.');
  return '<p class="lm-n"><b>' + shown.length + '</b> ' + (shown.length === 1 ? 'match' : 'matches') + ' of ' + all + ' on Google Maps</p>' + more +
    (shown.length ? shown.map(function(x){
      return '<div class="dj-li' + (x.id === hl ? ' hl' : '') + '" id="ld' + x._i + '" data-id="' + esc(x.id) + '"><button class="to" data-w="ldGo" data-i="' + x._i + '" title="Show it on the map"><span class="num' + (x.web ? ' has' : '') + '">' + x._n + '</span><span class="m"><b>' + esc(x.name) + '</b><span class="s">' + facts(x) + '</span><span class="cap">' + esc(x.address) + '</span></span></button>' +
        '<div class="acts">' + makeBtn(x) + (x.maps ? link('sm cy', x.maps, 'Maps') : '') + (x.phone ? link('sm cy', 'tel:' + x.phone.replace(/[^\d+]/g, ''), 'Call') : '') + '</div></div>';
    }).join('') : doing('None of them match the options. Try a lower rating, fewer reviews, or show all.'));
}
// The options changed: the list and the pins follow, the rest of the screen stays.
function paint(){ var a = $('ldList'); if (!a) return; a.innerHTML = listHtml(); a.scrollTop = 0; drawPins(); save(); }

var R = {
  mine: function(){
    var M = S.mine, b = M.biz, name = b && b.facts && b.facts.name ? b.facts.name.value : '';
    return head('Your website', b ? 'Built from everything 2Dops found' : 'Paste one link, get a website') +
      box('Paste a link to the business', '<p class="dj-note">Its Google Maps listing works best: 2Dops reads the name, rating, reviews, hours and phone. A website or a Facebook page works too.</p>' +
        '<label class="dj-lb" for="wbLink">Link</label><input class="dj-field" id="wbLink" type="url" inputmode="url" placeholder="https://maps.app.goo.gl/..." value="' + esc(M.link || '') + '">' +
        '<div class="acts">' + cap('gr', 'learn', b ? 'Read it again' : 'Build the website') + '</div>' +
        (M.reading ? doing('Reading the business...') : M.err ? '<p class="dj-say no" role="alert">' + esc(M.err) + '</p>' : '')) +
      (!b || M.reading ? '' : box(esc(name), styles(M.s, 'mineStyle') + preview('mineFrame', HTML.mine, M.busy) +
        (M.busy || (!HTML.mine && !M.siteLink) ? '' : '<div class="acts">' + (M.siteLink ? link('gr', M.siteLink, 'Open the website') + cap('cy', 'mineCopy', 'Copy the link') : '') + (HTML.mine ? cap('cy', 'mineSave', 'Download') : '') + (M.siteLink ? cap('or', 'minePay', 'Payment link') : '') + '</div>' + payBox(M, 'minePayCopy')), 'mineCard')) + salesBox();
  },
  leads: function(){
    var L = S.leads, P = L.pick;
    var pick = function(id, label, list, now){ return '<select class="dj-field" id="' + id + '" aria-label="' + label + '" title="' + label + '">' + list.map(function(o){ return '<option value="' + o[0] + '"' + (o[0] == now ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'; };
    var site = !P ? '' : P.shut && !P.busy ? box('', '<div class="dj-li"><div class="m"><b>' + esc(P.name) + '</b><div class="s">Website ready</div></div><div class="acts">' + cap('sm cy', 'ldShut', 'Show it') + '</div></div>', 'ldCard') :
      box(esc(P.name), styles(P.s, 'ldStyle') + preview('ldFrame', HTML.leads, P.busy) +
      (P.link && !P.busy ? '<p class="dj-lb">Message for the owner</p><p class="dj-note">' + esc(P.pitch) + '</p><div class="acts">' + link('gr', P.link, 'Open the website') + cap('cy', 'ldCopy', 'Copy the message') + (P.wa ? link('cy', P.wa, 'Send on WhatsApp') : '') + (HTML.leads ? cap('cy', 'ldSave', 'Download') : '') + cap('or', 'ldPay', 'Payment link') + cap('quiet', 'ldShut', 'Back to the map') + '</div>' + payBox(P, 'ldPayCopy', P.wa) : ''), 'ldCard');
    return '<div class="lm-h">' + head('Leads', 'Good Google reviews, no website: make them one and sell it') + '</div>' + site + '<div class="lm"><div class="lm-a">' +
      '<div class="lm-find"><input class="dj-field" id="ldArea" aria-label="Town or area" placeholder="Town or area, for example Canggu" value="' + esc(L.area) + '">' + cap('gr', 'ldFind', 'Search') + cap('cy', 'ldMe', 'My location') + '</div>' +
      '<div class="lm-opts">' + pick('ldMin', 'Rating', [[0, 'Any rating']].concat([4, 4.3, 4.5, 4.7, 4.9].map(function(v){ return [v, '★ ' + v + ' and up']; })), L.min) +
      pick('ldWeb', 'Website', [['any', 'No website or only social'], ['none', 'No website at all'], ['social', 'Only a social page'], ['all', 'All, with a website too']], L.web) + pick('ldRev', 'Reviews', [[0, 'Any reviews']].concat([10, 30, 100, 300, 1000].map(function(v){ return [v, v + '+ reviews']; })), L.rev) +
      '<label class="tick"><input type="checkbox" id="ldPhone"' + (L.phone ? ' checked' : '') + '> Has a phone</label></div>' +
      '<div class="lm-list"><div id="ldList">' + listHtml() + '</div></div></div>' +
      '<div class="lm-b">' +
      '<div class="lm-kinds"><div class="lm-chips" id="ldKinds" role="group" aria-label="Type of business">' + KINDS.concat([['other', 'Something else']]).map(function(k){ return '<button class="dj-card' + (L.kind === k[0] ? ' on' : '') + '" data-w="ldType" data-k="' + k[0] + '" aria-pressed="' + (L.kind === k[0]) + '">' + esc(k[1]) + '</button>'; }).join('') + '</div>' +
      '<input id="ldWhat" class="dj-field' + (L.kind === 'other' ? '' : ' hide') + '" aria-label="What kind of business" placeholder="What kind of business? For example padel courts" value="' + esc(L.what || '') + '"></div>' +
      '<div class="lm-map"><div id="ldSlot"></div><div class="lm-btns"><button class="dj-cap sm or' + (moved ? '' : ' hide') + '" id="ldHere" data-w="ldHere">Search here</button>' + (window.zoomPill ? window.zoomPill() : '') + '<button class="dj-cap sm cy" id="ldFull" data-w="ldFull">' + (full ? 'Close' : 'Full screen') + '</button></div></div></div></div>';
  }
};

function go(v){
  var el = $('vForge'), other = view !== v || !on, a = document.activeElement, was = a && a.id && el.contains(a) ? a.id : '', top = $('ldList') ? $('ldList').scrollTop : 0, side = $('ldKinds') ? $('ldKinds').scrollLeft : 0;
  view = v; S.view = v; save();
  if (v !== 'leads') setFull(false);
  if (el.classList.contains('hide')) return; // the work finished while another tab is open: it shows when the person comes back
  on = true;
  el.classList.toggle('lead', v === 'leads');
  el.innerHTML = R[v]();
  if (other){ el.classList.remove('dj-sweep'); void el.offsetWidth; el.classList.add('dj-sweep'); }
  var f = $('mineFrame'); if (f && HTML.mine) f.srcdoc = HTML.mine;
  var g = $('ldFrame'); if (g && HTML.leads) g.srcdoc = HTML.leads;
  if (v === 'leads'){ drawMap(); $('ldList').scrollTop = top; $('ldKinds').scrollLeft = side; }
  if (was && $(was)) $(was).focus({ preventScroll: true });
}
function show(id){ var el = $(id); if (el) el.scrollIntoView({ block: 'nearest' }); }
function mineBuild(){
  var M = S.mine; M.busy = true; M.siteLink = ''; HTML.mine = ''; go('mine'); show('mineCard');
  api('site', { biz: M.biz, s: M.s, origin: base() }).then(function(j){ M.busy = false; if (j.error){ sorry(j); go(view); return; } HTML.mine = j.html; M.siteLink = j.link || ''; save(); if (view === 'mine'){ go('mine'); show('mineCard'); } });
}
function learn(l){
  var M = S.mine; M.link = l; M.err = ''; M.pay = null; M.reading = true; HTML.mine = ''; go('mine');
  api('gather', { link: l }).then(function(j){ M.reading = false; if (j.error){ M.err = j.need ? '' : j.error; if (!j.need) M.biz = null; go(view); return; } M.biz = j; save(); mineBuild(); });
}
// how: 'town' = the town typed; 'here' = the piece of the map on screen; nothing (a type was pressed) = the town, unless
// the person moved the map since: then they mean the place they are looking at.
// Pressed again while a search still runs: the last press is the one they want, it is searched as soon as that one answers.
function ldSearch(how){
  var L = S.leads; L.area = $('ldArea').value.trim(); L.what = ($('ldWhat').value || '').trim();
  if (L.busy){ next = { how: how }; go('leads'); return; }
  if (L.kind === 'other' && !L.what){ go('leads'); toast('Type what kind of business'); $('ldWhat').focus(); return; }
  var q = { kind: L.kind, what: L.what, minRating: 0, minReviews: 0, all: true }, town = how === 'town' || (how !== 'here' && L.area && (L.area !== L.done || !moved));
  if (town){ if (!L.area){ go('leads'); toast('Type a town or area'); $('ldArea').focus(); return; } q.area = L.area; }
  else {
    var b = MAP && MAP.getBounds(); if (b) q.box = { s: b.getSouth(), w: b.getWest(), n: b.getNorth(), e: b.getEast() };
    if (!b || q.box.n - q.box.s > 3 || q.box.e - q.box.w > 3){ go('leads'); toast('Type a town, or zoom in on the map first'); $('ldArea').focus(); return; }
    L.area = '';
  }
  var from = L.area, was = moved; moved = false;
  L.busy = true; L.list = []; L.looked = null; L.more = false; L.pick = null; HTML.leads = ''; hl = ''; go('leads');
  api('prospects', q).then(function(j){ var n = next; next = null; L.busy = false;
    if (j.error) moved = moved || was; else { L.list = j.leads; L.looked = j.looked; L.more = !!j.more; L.done = from; if (town) moved = false; }
    if (n){ if (view === 'leads' && $('ldArea')) return ldSearch(n.how); L.kind = q.kind; }
    if (j.error) sorry(j);
    go(view); if (j.error || view !== 'leads') return; if ($('ldList')) $('ldList').scrollTop = 0; if (town) fit(); });
}
// Where the person is, once they press it and the browser allows it. It stays on this device until they search there.
function ldMe(){
  if (!navigator.geolocation){ toast('This browser cannot tell where you are'); return; }
  toast('Looking for you...');
  navigator.geolocation.getCurrentPosition(function(p){
    if (!MAP || !$('ldArea')) return; S.leads.area = ''; $('ldArea').value = '';
    still(function(){ MAP.setView([p.coords.latitude, p.coords.longitude], 15, { animate: false }); }); moved = true; $('ldHere').classList.remove('hide'); toast('Now press a type of business');
  }, function(e){ toast(e.code === 1 ? 'The browser did not allow it. Type the town instead.' : 'Your place was not found. Type the town instead.'); }, { timeout: 10000, maximumAge: 600000 });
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
  minePay: function(){ payLink(S.mine, S.mine.biz.facts.name ? S.mine.biz.facts.name.value : '', S.mine.siteLink, 'mine'); },
  minePayCopy: function(){ copy(S.mine.pay.link, 'Payment link copied'); },
  ldPay: function(){ payLink(S.leads.pick, S.leads.pick.name, S.leads.pick.link, 'leads'); },
  ldPayCopy: function(){ copy(S.leads.pick.pay.link, 'Payment link copied'); },
  saleCopy: function(b){ copy(SALES.orders[+b.dataset.i].link, 'Payment link copied'); },
  mineNew: function(){ S.mine = { s: S.mine.s }; HTML.mine = ''; go('mine'); $('wbLink').focus(); },
  ldFind: function(){ ldSearch('town'); },
  ldHere: function(){ ldSearch('here'); },
  ldMe: ldMe,
  ldFull: function(){ setFull(!full); },
  ldType: function(b){ S.leads.kind = b.dataset.k; ldSearch(); },
  ldGo: function(b){ var x = S.leads.list[+b.dataset.i], m = PIN[x._i]; hl = x.id; lit(); if (!m) return; still(function(){ MAP.setView(m.getLatLng(), Math.max(MAP.getZoom(), 15), { animate: false }); }); m.openPopup(); if (!$('vForge').classList.contains('two')) show('ldSlot'); },
  ldShut: function(){ var P = S.leads.pick; P.shut = !P.shut; go('leads'); if (!P.shut) show('ldCard'); },
  ldMake: function(b){ var x = S.leads.list[+b.dataset.i]; setFull(false); S.leads.pick = { id: x.id, name: x.name, phone: x.phone, s: 'a' }; ldBuild(); },
  ldStyle: function(b){ S.leads.pick.s = b.dataset.s; ldBuild(); },
  ldCopy: function(){ copy(S.leads.pick.pitch, 'Message copied'); },
  ldSave: function(){ download(HTML.leads, S.leads.pick.name + ' website'); }
};
document.addEventListener('click', function(e){
  var b = e.target.closest('#vForge [data-w]'); if (b) DO[b.dataset.w](b);
});
// the sheen has crossed: take it off, or it stays parked outside the right edge and makes the screen wider than it is
document.addEventListener('animationend', function(e){ if (e.animationName === 'dj-sweep' && e.target.id === 'vForge') e.target.classList.remove('dj-sweep'); });
document.addEventListener('change', function(e){ var L = S.leads, id = e.target.id;
  if (/^ld(Min|Rev|Web|Phone)$/.test(id)){ L.min = +$('ldMin').value; L.rev = +$('ldRev').value; L.web = $('ldWeb').value; L.phone = $('ldPhone').checked; paint(); } });
document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && full){ setFull(false); return; } if (e.key !== 'Enter') return; if (e.target.id === 'ldArea') ldSearch('town'); else if (e.target.id === 'ldWhat') ldSearch(); else if (e.target.id === 'wbLink') DO.learn(); });

return {
  open: function(v){ on = false; asked = false; go(v); },
  // the business 2Dops already knows: its website is built without reading it again
  build: function(biz){ S.mine = { s: S.mine.s || 'a', link: biz.link || '', biz: biz }; HTML.mine = ''; save(); mineBuild(); },
  read: function(link){ learn(link); },
  fresh: DO.mineNew,
  siteLink: function(){ return S.mine.siteLink || ''; }, copyLink: DO.mineCopy,
  hasPage: function(){ return !!HTML.mine; }, savePage: DO.mineSave,
  redraw: function(){ if (view === 'leads') drawMap(); } // it cannot be measured before the app is on screen
};
})();
