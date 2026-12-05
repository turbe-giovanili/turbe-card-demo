(() => {
  const accounts = [
    { id: 'martina', name: 'Martina Rossi', email: 'martina@turbe.example' },
    { id: 'luca', name: 'Luca Bianchi', email: 'luca@turbe.example' }
  ];
  const demoPassword = 'TurbeDemo26!';
  const storeKey = 'turbe:profilo-demo:v1';
  const $ = (id) => document.getElementById(id);
  const form = $('profile-form');
  const items = $('profile-items');
  const filter = document.querySelector('.profile-filters');
  const dates = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', timeZone: 'Europe/Rome' });
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
  const initiatives = window.TURBE_DATA.events.map((entry, index) => ({
    ...entry, index, kind: entry.type === 'Evento' ? 'event' : 'call'
  }));
  const statusLabels = {
    registered: 'Iscrizione di prova', cancelled: 'Iscrizione annullata',
    draft: 'Bozza locale', submitted: 'Candidatura di prova', withdrawn: 'Candidatura ritirata'
  };
  let state = { account: null, records: {} };
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey));
    if (saved?.records && typeof saved.records === 'object') state = saved;
  } catch {
    // Login and actions still work for the current page session.
  }
  let account = accounts.find(({ id }) => id === state.account);
  let kind = 'event';

  function persist() {
    try {
      localStorage.setItem(storeKey, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  function records() {
    return state.records[account.id] ??= {};
  }

  function dateLabel(iso) {
    return dates.format(new Date(iso + 'T12:00:00Z'));
  }

  function actions(entry, record) {
    if (entry.kind === 'event') {
      const active = record?.status === 'registered';
      return active
        ? '<button class="button border" type="submit" value="cancelled">Annulla iscrizione</button>'
        : '<button class="button lime" type="submit" value="registered">Iscriviti per prova</button>';
    }
    if (record?.status === 'submitted') {
      const note = record.note ? `<p class="profile-saved-note">${escape(record.note)}</p>` : '';
      return note + '<button class="button border" type="submit" value="withdrawn">Ritira candidatura</button>';
    }
    return `<label class="field">Motivazione di prova<textarea name="note" rows="2" maxlength="350" placeholder="Scrivi un esempio (facoltativo)">${escape(record?.note)}</textarea></label>
      <div class="profile-actions">
        <button class="button border" type="submit" value="draft">Salva bozza</button>
        <button class="button lime" type="submit" value="submitted">Invia candidatura di prova</button>
      </div>`;
  }

  function renderItems() {
    const saved = records();
    const myItems = Object.values(saved);
    const counts = (status) => myItems.filter((item) => item?.status === status).length;
    $('profile-summary').textContent =
      `${counts('registered')} iscrizioni · ${counts('draft')} bozze · ${counts('submitted')} candidature di prova`;
    for (const button of filter.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.value === kind));
    }
    const filtered = initiatives.filter((entry) =>
      entry.kind === kind && (!$('profile-mine').checked || saved[entry.url]));
    items.innerHTML = filtered.map((entry) => {
      const record = saved[entry.url];
      const status = statusLabels[record?.status] || 'Da provare';
      return `<article class="card-panel profile-item">
        <div class="profile-item-meta"><span>${entry.kind === 'call' ? 'Scadenza · ' : ''}${dateLabel(entry.date)}</span><strong>${status}</strong></div>
        <h3>${escape(entry.title)}</h3>
        <p class="muted">${escape(entry.desc)}</p>
        <a class="text-link" href="${escape(entry.url)}" target="_blank" rel="noopener noreferrer">Scheda ufficiale</a>
        <form data-initiative="${entry.index}">${actions(entry, record)}</form>
      </article>`;
    }).join('') || '<p class="empty">Qui compariranno le attività che provi con questo profilo.</p>';
  }

  function renderAccount() {
    $('profile-login').hidden = Boolean(account);
    $('profile-dashboard').hidden = !account;
    if (!account) return;
    $('profile-dashboard-title').textContent = 'Ciao, ' + account.name;
    renderItems();
  }

  for (const sample of accounts) {
    const button = document.createElement('button');
    button.className = 'profile-account';
    button.type = 'button';
    const name = document.createElement('strong');
    name.textContent = sample.name;
    const email = document.createElement('span');
    email.textContent = sample.email;
    button.append(name, email);
    button.addEventListener('click', () => {
      $('profile-email').value = sample.email;
      $('profile-password').value = demoPassword;
      $('profile-login-status').textContent = 'Credenziali compilate. Premi Accedi.';
      form.querySelector('button').focus();
    });
    $('profile-account-list').append(button);
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const email = $('profile-email').value.trim().toLowerCase();
    const sample = accounts.find((entry) => entry.email === email);
    if (!sample || $('profile-password').value !== demoPassword) {
      $('profile-login-status').textContent = 'Credenziali di prova errate. Scegli un account dall’elenco.';
      return;
    }
    account = sample;
    state.account = account.id;
    const saved = persist();
    form.reset();
    $('profile-login-status').textContent = '';
    $('profile-status').textContent = saved ? '' : 'Il browser limita il salvataggio. La prova vale per questa sessione.';
    renderAccount();
    $('profile-dashboard-title').focus();
  });

  $('profile-logout').addEventListener('click', () => {
    account = null;
    state.account = null;
    persist();
    kind = 'event';
    $('profile-mine').checked = false;
    $('profile-status').textContent = '';
    renderAccount();
    $('profile-email').focus();
  });

  filter.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || kind === button.value) return;
    kind = button.value;
    $('profile-status').textContent = '';
    renderItems();
  });
  $('profile-mine').addEventListener('change', renderItems);

  items.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!account) return;
    const entry = initiatives[Number(event.target.dataset.initiative)];
    const status = event.submitter?.value;
    const allowed = entry?.kind === 'event'
      ? ['registered', 'cancelled'] : ['draft', 'submitted', 'withdrawn'];
    if (!entry || !allowed.includes(status)) return;
    const saved = records();
    const note = event.target.elements.note?.value.trim().slice(0, 350) ?? saved[entry.url]?.note ?? '';
    saved[entry.url] = { status, note };
    const persisted = persist();
    renderItems();
    const feedback = $('profile-status');
    feedback.textContent = statusLabels[status] + ' · ' + entry.title +
      (persisted ? '' : ' · salvataggio disponibile fino a quando la pagina resta aperta.');
    items.querySelector(`form[data-initiative="${entry.index}"] button`)?.focus({ preventScroll: true });
  });

  renderAccount();
})();
