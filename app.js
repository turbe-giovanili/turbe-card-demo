(() => {
  const data = window.TURBE_DATA;
  const $ = (id) => document.getElementById(id);
  const euro = new Intl.NumberFormat('it-IT', {style:'currency', currency:'EUR', maximumFractionDigits:2});
  const format = (value) => euro.format(value);
  const sortIt = (a, b) => a.localeCompare(b, 'it', {sensitivity:'base'});
  const normalize = (value) => value.toLocaleLowerCase('it').normalize('NFD').replace(/\p{M}/gu, '');
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[character]));
  const options = (entries) => entries.map(([value,label]) => `<option value="${escape(value)}">${escape(label)}</option>`).join('');
  const external = (url) => `href="${escape(url)}" target="_blank" rel="noopener noreferrer"`;
  const today = data.updated;

  function dateObject(value) { return new Date(`${value}T12:00:00+01:00`); }
  function showEvents() {
    const upcoming = data.events.filter(event => event.end >= today);
    const month = new Intl.DateTimeFormat('it-IT', {month:'short', timeZone:'Europe/Rome'});
    $('events').innerHTML = upcoming.map(event => {
      const date = dateObject(event.date);
      const image = event.image ? `<img src="${escape(event.image)}" alt="" loading="lazy" width="380" height="135">` : '';
      return `<article class="event-card"><div class="event-cover">${image}</div>
        <div class="event-body"><time datetime="${event.date}" class="date"><strong>${event.date.slice(-2)}</strong>${month.format(date)}</time>
        <div><span class="event-meta">${escape(event.type)} · ${escape(event.meta)}</span><h3>${escape(event.title)}</h3>
        <p>${escape(event.desc)}</p><a class="text-link" ${external(event.url)}>Dettagli iniziativa</a></div></div></article>`;
    }).join('') || '<p class="empty">Consulta il calendario ufficiale per i prossimi appuntamenti.</p>';
  }

  const cityOptions = [['', 'Tutte le città'], ...Object.entries(data.cities).sort((a,b) => sortIt(a[1],b[1]))];
  $('offer-city').innerHTML = options(cityOptions);
  $('sim-city').innerHTML = options(cityOptions);
  $('offer-category').innerHTML = options([['', 'Tutte le categorie'], ...Object.entries(data.categories)
    .filter(([key]) => key !== 'best-deals' && data.offers.some(item => item.categories.includes(key)))
    .sort((a,b) => sortIt(a[1], b[1]))]);
  const rates = [...new Set(data.offers.flatMap(offer => offer.percent))].sort((a,b) => a-b);
  $('offer-type').innerHTML = options([['', 'Tutti i vantaggi'], ...rates.map(rate => [String(rate), `${rate}%`]), ['other', 'Importi, tariffe e altri vantaggi']]);
  let shown = 12;

  function cityMatches(offer, city) { return !city || offer.cities.includes(city); }

  function renderOffers() {
    const search = normalize($('offer-search').value).trim().split(/\s+/).filter(Boolean);
    const city = $('offer-city').value;
    const category = $('offer-category').value;
    const type = $('offer-type').value;
    const best = $('best-deals').checked;
    const matches = data.offers.filter(offer => {
      if (!cityMatches(offer, city) || (best && !offer.best) || (category && !offer.categories.includes(category))) return false;
      if (type === 'other' && offer.percent.length && !offer.rules.some(rule => rule[1] === 'once-value') && !/(gratuit|omaggio|\d\s*€)/i.test(offer.condition)) return false;
      if (type && type !== 'other' && !offer.percent.includes(Number(type))) return false;
      const text = normalize([offer.name, offer.condition, ...offer.places, ...offer.categories.map(id => data.categories[id])].join(' '));
      return search.every(word => text.includes(word));
    });
    if ($('offer-sort').value === 'alpha') matches.sort((a,b) => sortIt(a.name,b.name));
    if ($('offer-sort').value === 'percent') matches.sort((a,b) => Math.max(0,...b.percent) - Math.max(0,...a.percent) || sortIt(a.name,b.name));
    $('offer-count').textContent = `${matches.length} ${matches.length === 1 ? 'attività trovata' : 'attività trovate'}`;
    $('offers').innerHTML = matches.slice(0,shown).map(offer => {
      const cats = offer.categories.filter(key => key !== 'best-deals').map(key => data.categories[key]);
      const label = offer.best ? 'Best Deal' : offer.percent.length ? offer.percent.map(rate => `${rate}%`).join(' · ') : 'Vantaggio Card';
      const places = offer.places.length > 4 ? `${offer.places.slice(0,3).join(', ')} e altre sedi` : offer.places.join(', ');
      return `<article class="offer-card"><div class="offer-top"><span class="offer-category">${escape(cats[0] || 'Convenzione')}</span><span class="pill">${escape(label)}</span></div>
        <h3>${escape(offer.name)}</h3><span class="offer-meta">${escape(places)}</span><p>${escape(offer.condition)}</p>
        <a class="text-link" ${external(offer.url)} aria-label="Scheda di ${escape(offer.name)}">Scheda attività</a></article>`;
    }).join('') || '<p class="empty">Nessuna attività corrisponde ai filtri. Prova un’altra ricerca o azzera i filtri.</p>';
    $('load-offers').hidden = shown >= matches.length;
  }

  const filterIds = ['offer-search','offer-city','offer-category','offer-type','best-deals','offer-sort'];
  for (const id of filterIds) {
    $(id).addEventListener(id === 'offer-search' ? 'input' : 'change', () => { shown = 12; renderOffers(); });
  }
  function resetOffers(search = '') {
    $('offer-search').value = search;
    $('offer-city').value = '';
    $('offer-category').value = '';
    $('offer-type').value = '';
    $('best-deals').checked = false;
    $('offer-sort').value = 'recent';
    shown = 12;
    renderOffers();
  }
  $('clear').addEventListener('click', () => resetOffers());
  $('load-offers').addEventListener('click', () => { shown += 12; renderOffers(); });

  const profiles = [
    {name:'Occasionale', share:.25},
    {name:'Abituale', share:.5},
    {name:'Intensivo', share:1},
  ];
  const state = { profile:1, choices:{}, transactions:{}, opened:new Set() };
  const smallCents = (value) => Math.round(value * 100) / 100;
  const amount = (value) => Math.max(0, Math.min(100000, Number(String(value).replace(',','.')) || 0));
  const budgets = () => Object.fromEntries(data.groups.map(([key]) => [key, amount($(`budget-${key}`).value)]));
  $('budget-fields').innerHTML = data.groups.map(([key,label]) => `<label class="budget-row" for="budget-${key}">${escape(label)}<span class="money"><input id="budget-${key}" type="number" min="0" max="100000" step="0.01" inputmode="decimal" placeholder="0" aria-label="${escape(label)}, euro al mese"> €/mese</span></label>`).join('');

  function candidates(group) {
    const city = $('sim-city').value;
    return data.offers.filter(offer => offer.groups.includes(group) && cityMatches(offer, city)).sort((a,b) => sortIt(a.name,b.name));
  }

  function menuFor(offers) {
    return offers.flatMap(offer => offer.rules.map(([label, kind, value, min], index) => ({
      key:`${offer.id}/${index}`, offer, label, kind, value, min,
    })));
  }

  function activeGroups() {
    return Object.entries(budgets()).filter(([,monthly]) => monthly > 0).map(([key,monthly]) => {
      const offers = candidates(key);
      const menu = menuFor(offers);
      const choices = menu.filter(item => item.kind === 'rate' && /^(?:\d+\s*%\s*\.?|\d+\s*%\s+su tutto\.?)/i.test(item.offer.condition));
      const fallback = choices[0];
      const selected = state.choices[key] === '' ? null : menu.find(item => item.key === state.choices[key]) || fallback;
      return {key, monthly, offers, menu, selected};
    });
  }

  function totalFor(groups, share) {
    const used = new Set();
    const lines = {};
    for (const group of groups) {
      const {key, monthly, selected} = group;
      if (!selected) { lines[key] = {saved:0, note:'Scegli un’offerta per includerla nella stima.'}; continue; }
      const eligible = monthly * 12 * share;
      const {kind, value, min} = selected;
      if (kind === 'rate' || kind === 'after-first') {
        const saved = smallCents(kind === 'rate' ? eligible * value / 100 : monthly * share * (0.5 + 11 * value / 100));
        lines[key] = {saved, note:`Spesa annua prevista presso l’attività: ${format(eligible)}.`};
        continue;
      }
      const transaction = amount(state.transactions[key]?.[selected.key] ?? min);
      if (!transaction || transaction < min) {
        lines[key] = {saved:0, note:`Inserisci il prezzo intero di un acquisto ammissibile${min ? ` di almeno ${format(min)}` : ''}.`};
      } else if (transaction > eligible) {
        lines[key] = {saved:0, note:`L’acquisto supera la spesa prevista per questo profilo (${format(eligible)}).`};
      } else if (used.has(selected.key)) {
        lines[key] = {saved:0, note:'Questo vantaggio per singolo acquisto è già contato in un’altra categoria.'};
      } else {
        used.add(selected.key);
        const saved = kind === 'once-value' ? Math.min(value, transaction) : transaction * value / 100;
        lines[key] = {saved:smallCents(saved),note:'Un solo acquisto ammissibile in un anno.'};
      }
    }
    const saved = smallCents(Object.values(lines).reduce((sum,line) => sum + line.saved, 0));
    return {saved, lines};
  }

  function renderTotals(groups) {
    const active = groups.length > 0;
    const results = profiles.map(profile => totalFor(groups,profile.share));
    const current = results[state.profile];
    const monthly = Object.values(budgets()).reduce((sum,value) => sum+value,0);
    $('budget-total').textContent = `${format(monthly)} al mese · ${format(monthly*12)} all’anno`;
    for (const [index,button] of [...$('profiles').children].entries()) {
      button.setAttribute('aria-pressed', index === state.profile ? 'true' : 'false');
      button.querySelector('strong').textContent = active ? format(results[index].saved) : '—';
    }
    $('summary').innerHTML = `<div class="summary-result"><span>${escape(profiles[state.profile].name)}</span>
      <strong>${active ? format(current.saved) : '—'}</strong><p>${active ? 'Totale degli sconti stimati con la Card gratuita.' : 'Inserisci una spesa mensile o carica l’esempio per vedere i risultati.'}</p></div>`;
    for (const group of groups) {
      const line = current.lines[group.key];
      $(`saving-${group.key}`).textContent = `${format(line.saved)} all’anno`;
      $(`note-${group.key}`).textContent = line.note;
    }
  }

  function menuLabel(item) {
    const description = item.kind === 'once-value' ? `${format(item.value)} di sconto` : item.kind === 'after-first' ? '50% primo mese · 10% dal secondo' : `${item.value}%`;
    return `${item.offer.name} · ${description} · ${item.label}`;
  }

  function renderPlans(groups) {
    if (!groups.length) {
      $('plans').innerHTML = '<p class="empty">Aggiungi una spesa per vedere le attività adatte e confrontare le offerte.</p>';
      return;
    }
    $('plans').innerHTML = groups.map(({key,offers,menu,selected}) => {
      const label = data.groups.find(([id]) => id === key)[1];
      const choices = options([['','Nessuna offerta selezionata'], ...menu.map(item => [item.key,menuLabel(item)])]);
      const once = selected && selected.kind.startsWith('once-');
      const price = once ? state.transactions[key]?.[selected.key] ?? selected.min : '';
      const transaction = once ? `<label class="field plan-once">Prezzo intero di un acquisto<span class="money"><input data-transaction="${key}" type="number" min="0" max="100000" step="0.01" inputmode="decimal" value="${price || ''}"> €</span></label>` : '';
      const alternatives = offers.map(offer => `<li><a class="text-link" ${external(offer.url)}>${escape(offer.name)}</a><p>${escape(offer.places.join(', '))} · ${escape(offer.condition)} ${offer.rules.length ? '' : '<em>Da verificare sulla scheda.</em>'}</p></li>`).join('');
      return `<details class="plan-cat" data-plan="${key}" ${state.opened.has(key) || state.opened.size === 0 && key === groups[0].key ? 'open' : ''}>
        <summary>${escape(label)} <span id="saving-${key}"></span></summary>
        ${menu.length ? `<div class="plan-form"><label class="field">Offerta da simulare<select class="plan-select" data-choice="${key}">${choices}</select></label>${transaction}</div>` : ''}
        ${selected ? `<p class="plan-selected"><strong>Condizioni:</strong> ${escape(selected.offer.condition)}</p>` : ''}
        <p class="plan-selected" id="note-${key}"></p>
        ${alternatives ? `<details><summary>Tutte le attività della categoria (${offers.length})</summary><ul class="plan-list">${alternatives}</ul></details>` : '<p class="muted">Nessuna attività per la città selezionata.</p>'}</details>`;
    }).join('');
    for (const group of groups) {
      const select = $('plans').querySelector(`[data-choice="${group.key}"]`);
      if (select) select.value = group.selected?.key || '';
    }
  }

  function updateSimulation() {
    const groups = activeGroups();
    renderPlans(groups);
    renderTotals(groups);
  }

  $('profiles').innerHTML = profiles.map((profile,index) => `<button type="button" class="profile" data-profile="${index}">${profile.name}<span>${profile.share*100}% della spesa</span><strong></strong></button>`).join('');
  $('profiles').addEventListener('click', event => {
    const button = event.target.closest('[data-profile]');
    if (!button) return;
    state.profile = Number(button.dataset.profile);
    renderTotals(activeGroups());
  });
  $('plans').addEventListener('toggle', event => {
    const {plan} = event.target.dataset;
    if (!plan) return;
    if (event.target.open) state.opened.add(plan);
    else state.opened.delete(plan);
  }, true);
  $('plans').addEventListener('change', event => {
    const {choice} = event.target.dataset;
    if (choice) {
      state.choices[choice] = event.target.value;
      state.opened.add(choice);
      updateSimulation();
      $('plans').querySelector(`[data-choice="${choice}"]`)?.focus();
    }
  });
  $('plans').addEventListener('input', event => {
    const {transaction} = event.target.dataset;
    if (!transaction) return;
    const groups = activeGroups();
    const selected = groups.find(group => group.key === transaction)?.selected;
    if (!selected) return;
    state.transactions[transaction] ??= {};
    state.transactions[transaction][selected.key] = event.target.value;
    renderTotals(groups);
  });
  $('budget-fields').addEventListener('input', updateSimulation);
  $('sim-city').addEventListener('change', () => { state.choices = {}; updateSimulation(); });
  $('example').addEventListener('click', () => {
    const example = {food:90,culture:35,sport:45,shop:30,care:0,travel:0};
    for (const [key] of data.groups) $(`budget-${key}`).value = example[key] || '';
    $('sim-city').value = 'ravenna';
    state.choices = {food:'pizza-futura/0',culture:'libreria-scattisparsi/0',sport:'now-gym-h24/0',shop:'vicolo-37/0'};
    state.profile = 1;
    state.opened.clear();
    updateSimulation();
  });

  let linkedOffer;
  function route() {
    const [requested, query] = location.hash.slice(1).split('?');
    if (requested === 'contenuto') return;
    const name = ['inizio','card','avvisi','simulatore','profilo','chi-siamo'].includes(requested) ? requested : 'inizio';
    for (const page of document.querySelectorAll('.page')) page.hidden = page.id !== `page-${name}`;
    for (const link of document.querySelectorAll('[data-route]')) {
      if (link.dataset.route === name) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    if (name === 'card') {
      const offerId = new URLSearchParams(query).get('attivita');
      const offer = data.offers.find(item => item.id === offerId);
      if (offer || linkedOffer) resetOffers(offer?.name);
      linkedOffer = offer;
      if (offer) {
        $('offer-count').scrollIntoView();
        return;
      }
    }
    window.scrollTo(0,0);
  }

  const isAndroidApp = navigator.userAgent.includes(' TurbeCardAndroid');
  $('nearby-settings').hidden = !isAndroidApp;
  if (isAndroidApp) {
    for (const link of document.querySelectorAll('.nearby-entry')) link.href = 'turbe://avvisi';
  }
  $('preview-alert').addEventListener('click', event => {
    const preview = $('sample-alert');
    preview.hidden = !preview.hidden;
    event.currentTarget.setAttribute('aria-expanded', String(!preview.hidden));
    event.currentTarget.textContent = preview.hidden ? 'Mostra l’anteprima' : 'Nascondi l’anteprima';
  });
  $('last-sync').textContent = `Dati verificati il ${new Intl.DateTimeFormat('it-IT').format(dateObject(data.updated))}`;
  showEvents();
  renderOffers();
  updateSimulation();
  route();
  window.addEventListener('hashchange', route);
})();
