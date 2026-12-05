(() => {
  const weeklyCount = 14;
  const day = 86400000;
  const numberedOffers = [...(window.TURBE_DATA?.offers ?? [])]
    .sort((a, b) => a.id < b.id ? -1 : Number(a.id > b.id));
  const view = Object.fromEntries([...document.querySelectorAll("[id^='perfect-']")]
    .map((element) => [element.id.slice("perfect-".length), element]));
  const modeButtons = { weekly: view.weekly, marathon: view.marathon };
  const matches = new Map();
  const context = view.canvas.getContext("2d");
  let game;
  let routeRows = new Map();
  let mapPins = new Map();

  function hash(text) {
    let value = 2166136261;
    for (let index = 0; index < text.length; index++) {
      value = Math.imul(value ^ text.charCodeAt(index), 16777619);
    }
    return value >>> 0;
  }

  function randomFrom(seed) {
    let value = seed;
    return () => {
      value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function shuffled(items, random) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index--) {
      const swap = Math.floor(random() * (index + 1));
      [result[index], result[swap]] = [result[swap], result[index]];
    }
    return result;
  }

  function weekStart(date) {
    const parts = new Intl.DateTimeFormat("en", {
      timeZone: "Europe/Rome", year: "numeric", month: "numeric", day: "numeric",
    }).formatToParts(date);
    const fields = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
    const localDate = new Date(Date.UTC(fields.year, fields.month - 1, fields.day));
    return new Date(localDate.getTime() - (localDate.getUTCDay() + 6) % 7 * day);
  }

  function distance(from, to) {
    return Math.abs(from.x - to.x) + Math.abs(from.y - to.y);
  }

  function routeCost(route, distances) {
    let total = 0;
    let at = 0;
    for (const stop of route) {
      total += distances[at][stop];
      at = stop;
    }
    return total + distances[at][0];
  }

  function firstDifference(route, other) {
    return route.findIndex((stop, index) => stop !== other[index]);
  }

  function exactTour(distances) {
    const size = distances.length;
    const all = (1 << (size - 1)) - 1;
    const memo = new Uint16Array((all + 1) * size);

    // Minimum remaining distance from a stop through all still-unvisited shops to the base.
    function minimum(at, remaining) {
      if (!remaining) return distances[at][0];
      const state = remaining * size + at;
      if (memo[state]) return memo[state];
      let best = Infinity;
      for (let choices = remaining; choices; choices &= choices - 1) {
        const bit = choices & -choices;
        const stop = 32 - Math.clz32(bit);
        best = Math.min(best, distances[at][stop] + minimum(stop, remaining ^ bit));
      }
      memo[state] = best;
      return best;
    }

    const steps = minimum(0, all);
    const route = [];
    let at = 0;
    let remaining = all;
    while (remaining) {
      const target = minimum(at, remaining);
      // Shop numbers are visited in ascending order to resolve tied minima.
      for (let choices = remaining; choices; choices &= choices - 1) {
        const bit = choices & -choices;
        const stop = 32 - Math.clz32(bit);
        if (distances[at][stop] + minimum(stop, remaining ^ bit) !== target) continue;
        route.push(stop);
        at = stop;
        remaining ^= bit;
        break;
      }
    }
    return { steps, route };
  }

  function nearestTour(stops, distances, random) {
    const available = [...stops];
    const route = [];
    let at = 0;
    while (available.length) {
      available.sort((a, b) => distances[at][a] - distances[at][b] || a - b);
      const index = random && random() < .25 ? Math.floor(random() * Math.min(3, available.length)) : 0;
      [at] = available.splice(index, 1);
      route.push(at);
    }
    return route;
  }

  function reversed(route, first, last) {
    return [...route.slice(0, first), ...route.slice(first, last + 1).reverse(), ...route.slice(last + 1)];
  }

  function referenceTour(stops, distances) {
    let route = nearestTour(stops, distances);
    for (;;) {
      let bestChange = 0;
      let first = 0;
      let last = 0;
      for (let start = 0; start < route.length - 1; start++) {
        const before = route[start - 1] ?? 0;
        const left = route[start];
        for (let end = start + 1; end < route.length; end++) {
          const right = route[end];
          const after = route[end + 1] ?? 0;
          const change = distances[before][right] + distances[left][after] -
            distances[before][left] - distances[right][after];
          if (change >= bestChange) continue;
          bestChange = change;
          first = start;
          last = end;
        }
      }
      if (bestChange === 0) return { steps: routeCost(route, distances), route };
      route = reversed(route, first, last);
    }
  }

  function loadRecord(board) {
    try {
      const route = JSON.parse(localStorage.getItem(board.key));
      if (Array.isArray(route) && route.length === board.stops.length &&
          new Set(route).size === route.length && route.every((number) => board.stops.includes(number))) {
        return { route, steps: routeCost(route, board.distances) };
      }
    } catch {
      // Records stay available for the session if browser storage is disabled.
    }
    return null;
  }

  function startingRoute(board) {
    const random = randomFrom(hash(board.key + "/partenza/" + board.attempt));
    if (board.weekly) return shuffled(board.stops, random);
    return nearestTour(board.stops, board.distances, random);
  }

  function makeGame(mode, now) {
    const weekly = mode === "weekly";
    const monday = weekStart(now);
    const periodKey = weekly ? monday.toISOString().slice(0, 10) : "catalogo";
    const offers = weekly
      ? shuffled(numberedOffers, randomFrom(hash(periodKey + "/tappe"))).slice(0, weeklyCount)
      : numberedOffers;
    const key = "turbe:giro-perfetto:v1/" + periodKey + "/" + hash(offers.map((offer) => offer.id).join("/"));
    const columns = weekly ? 7 : 19;
    const rows = weekly ? 5 : Math.max(12, Math.ceil((offers.length + 1) / columns));
    const base = { x: Math.floor(columns / 2), y: Math.floor(rows / 2) };
    const cells = Array.from({ length: columns * rows }, (_, index) => ({
      x: index % columns, y: Math.floor(index / columns),
    })).filter((point) => distance(point, base) !== 0);
    const positions = shuffled(cells, randomFrom(hash(key + "/mappa")));
    const points = [base, ...offers.map((offer, index) => ({ ...positions[index], offer }))];
    const distances = points.map((from) => points.map((to) => distance(from, to)));
    const stops = offers.map((_, index) => index + 1);
    const target = weekly ? exactTour(distances) : referenceTour(stops, distances);
    const board = {
      weekly, key, columns, rows, points, distances, stops, target,
      monday, attempt: 0, selected: null, history: [], offerNumber: null,
    };
    const saved = loadRecord(board);
    board.route = saved?.route ?? startingRoute(board);
    board.record = saved ?? { route: board.route, steps: routeCost(board.route, distances) };
    return board;
  }

  function updateRecord(steps) {
    const record = game.record;
    const difference = record ? firstDifference(game.route, record.route) : -1;
    if (record && (steps > record.steps ||
        (steps === record.steps && (difference < 0 || game.route[difference] > record.route[difference])))) {
      return false;
    }
    game.record = { steps, route: game.route };
    try {
      localStorage.setItem(game.key, JSON.stringify(game.route));
    } catch {
      // The record is already kept in memory.
    }
    return true;
  }

  function makeMarker(number) {
    const point = game.points[number];
    const marker = document.createElement(number ? "button" : "span");
    marker.className = number ? "perfect-pin" : "perfect-pin perfect-pin-base";
    marker.textContent = number || "Base";
    marker.style.left = (point.x + .5) / game.columns * 100 + "%";
    marker.style.top = (point.y + .5) / game.rows * 100 + "%";
    if (number) {
      marker.type = "button";
      marker.setAttribute("aria-label", "Tappa " + number + ", " + point.offer.name);
      marker.title = point.offer.name;
      marker.addEventListener("click", () => selectStop(number));
      mapPins.set(number, marker);
    }
    return marker;
  }

  function buildBoard() {
    mapPins = new Map();
    view.markers.replaceChildren(makeMarker(0));
    if (game.weekly) view.markers.append(...game.stops.map(makeMarker));
    routeRows = new Map();
    for (const number of game.stops) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "perfect-stop";
      const id = document.createElement("span");
      id.className = "perfect-stop-id";
      id.textContent = number;
      const name = document.createElement("span");
      name.textContent = game.points[number].offer.name;
      button.append(id, name);
      button.addEventListener("click", () => selectStop(number));
      item.append(button);
      routeRows.set(number, { item, button });
    }
    view.search.hidden = game.weekly;
    view.filter.value = "";
    view.empty.hidden = true;
  }

  function drawMap() {
    if (!context || !game || !view.map.clientWidth) return;
    const width = view.map.clientWidth;
    const height = view.map.clientHeight;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    view.canvas.width = Math.round(width * scale);
    view.canvas.height = Math.round(height * scale);
    context.scale(scale, scale);
    const cellWidth = width / game.columns;
    const cellHeight = height / game.rows;
    const x = (point) => (point.x + .5) * cellWidth;
    const y = (point) => (point.y + .5) * cellHeight;

    context.beginPath();
    for (let column = 1; column < game.columns; column++) {
      context.moveTo(column * cellWidth, 0);
      context.lineTo(column * cellWidth, height);
    }
    for (let row = 1; row < game.rows; row++) {
      context.moveTo(0, row * cellHeight);
      context.lineTo(width, row * cellHeight);
    }
    context.strokeStyle = "#dec2d4";
    context.stroke();

    context.beginPath();
    let previous = game.points[0];
    context.moveTo(x(previous), y(previous));
    for (const number of [...game.route, 0]) {
      const point = game.points[number];
      context.lineTo(x(point), y(previous));
      context.lineTo(x(point), y(point));
      previous = point;
    }
    context.strokeStyle = game.weekly ? "#9e487d" : "#b77a9d";
    context.lineWidth = game.weekly ? 4 : 2;
    context.lineJoin = "round";
    context.lineCap = "round";
    context.stroke();

    if (game.weekly) return;
    for (const number of game.stops) {
      const point = game.points[number];
      const highlighted = number === game.selected || number === game.offerNumber;
      context.beginPath();
      context.arc(x(point), y(point), highlighted ? 6 : 2.8, 0, 2 * Math.PI);
      context.fillStyle = highlighted ? "#e3fa55" : "#42153a";
      context.fill();
      if (highlighted) {
        context.strokeStyle = "#42153a";
        context.lineWidth = 2;
        context.stroke();
      }
    }
  }

  function filterRoute() {
    const query = view.filter.value.trim().toLocaleLowerCase("it");
    let count = 0;
    for (const [number, { item }] of routeRows) {
      const name = game.points[number].offer.name.toLocaleLowerCase("it");
      item.hidden = Boolean(query && query !== String(number) && !name.includes(query));
      if (!item.hidden) count++;
    }
    view.empty.hidden = count > 0;
  }

  function renderRoute() {
    const focused = document.activeElement;
    const items = game.route.map((number, index) => {
      const row = routeRows.get(number);
      row.item.value = index + 1;
      return row.item;
    });
    view.route.replaceChildren(...items);
    filterRoute();
    if (view.route.contains(focused)) focused.focus({ preventScroll: true });
  }

  function renderSelection() {
    for (const [number, { button }] of routeRows) {
      const selected = number === game.selected;
      button.setAttribute("aria-pressed", selected);
      mapPins.get(number)?.setAttribute("aria-pressed", selected);
    }
    const offer = game.points[game.offerNumber]?.offer;
    view.offer.hidden = !offer;
    view["offer-jump"].hidden = !offer;
    if (offer) {
      view["offer-name"].textContent = offer.name;
      view["offer-condition"].textContent = offer.condition;
      view["offer-link"].href = offer.url;
    }
    drawMap();
  }

  function report(message, steps = routeCost(game.route, game.distances)) {
    const difference = firstDifference(game.route, game.target.route);
    const atMinimum = game.weekly && steps === game.target.steps;
    view.status.dataset.result = atMinimum && difference === -1 ? "win" : "";
    if (atMinimum) {
      message += difference < 0
        ? " Giro perfetto trovato!"
        : " Distanza minima! Alla posizione " + (difference + 1) + " cerca un numero di tappa più piccolo.";
    }
    view.status.textContent = message.trim();
  }

  function renderTurn(message, updateBest = false) {
    const steps = routeCost(game.route, game.distances);
    const newRecord = updateBest && updateRecord(steps);
    view.steps.textContent = steps;
    view.record.textContent = game.record?.steps ?? "—";
    view.undo.disabled = !game.history.length;
    view.restore.disabled = !game.record || firstDifference(game.route, game.record.route) === -1;
    renderRoute();
    renderSelection();
    report(message + (newRecord ? " Nuovo record." : ""), steps);
  }

  function selectStop(number) {
    game.offerNumber = number;
    if (!game.selected || game.selected === number) {
      game.selected = game.selected === number ? null : number;
      renderSelection();
      report(game.selected ? "Tappa " + number + " scelta. Tocca la seconda tappa." : "Scegli due tappe da invertire.");
      return;
    }
    const first = game.route.indexOf(game.selected);
    const second = game.route.indexOf(number);
    const previous = game.route;
    game.history.push(previous);
    game.route = reversed(previous, Math.min(first, second), Math.max(first, second));
    game.selected = null;
    const change = routeCost(game.route, game.distances) - routeCost(previous, game.distances);
    const difference = Math.abs(change);
    const stepsText = difference === 1 ? " passo" : " passi";
    const message = change === 0 ? "Stessa distanza." :
      difference + stepsText + (change < 0 ? " in meno." : " in più.");
    renderTurn(message, true);
  }

  function openMode(mode) {
    view.weekly.setAttribute("aria-pressed", mode === "weekly");
    view.marathon.setAttribute("aria-pressed", mode === "marathon");
    const now = new Date();
    const roundKey = mode === "weekly" ? weekStart(now).toISOString() : mode;
    if (!matches.has(roundKey)) matches.set(roundKey, makeGame(mode, now));
    game = matches.get(roundKey);
    const dateFormat = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", timeZone: "UTC" });
    view.round.textContent = game.weekly
      ? dateFormat.formatRange(game.monday, new Date(game.monday.getTime() + 6 * day))
      : game.stops.length + " attività";
    view["target-label"].textContent = game.weekly ? "Giro perfetto" : "Riferimento";
    view.target.textContent = game.target.steps;
    buildBoard();
    renderTurn("Scegli due tappe da invertire.");
  }

  if (numberedOffers.length < weeklyCount) {
    view.status.textContent = "Le convenzioni non si sono caricate. Ricarica la pagina per giocare.";
    return;
  }

  for (const [mode, button] of Object.entries(modeButtons)) {
    button.disabled = false;
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-pressed") !== "true") openMode(mode);
    });
  }
  view["catalog-count"].textContent = numberedOffers.length + " tappe";
  view.shuffle.disabled = false;
  view.shuffle.addEventListener("click", () => {
    game.history.push(game.route);
    game.attempt++;
    game.route = startingRoute(game);
    game.selected = game.offerNumber = null;
    renderTurn("Nuovo ordine. Scegli due tappe da invertire.", true);
  });
  view.undo.addEventListener("click", () => {
    game.route = game.history.pop();
    game.selected = game.offerNumber = null;
    renderTurn("Mossa annullata.");
  });
  view.restore.addEventListener("click", () => {
    game.history.push(game.route);
    game.route = game.record.route;
    game.selected = game.offerNumber = null;
    renderTurn("Record ripristinato.");
  });
  view.filter.addEventListener("input", filterRoute);
  view["offer-jump"].addEventListener("click", () => {
    view.offer.focus({ preventScroll: true });
    view.offer.scrollIntoView({ block: "nearest" });
  });
  new ResizeObserver(drawMap).observe(view.map);
  openMode(location.hash === "#maratona" ? "marathon" : "weekly");
})();
