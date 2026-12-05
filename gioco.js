(() => {
  const columns = 7;
  const rows = 5;
  const base = { x: 3, y: 2 };
  const levels = {
    breve: { count: 7, steps: 14, seed: 11 },
    medio: { count: 10, steps: 18, seed: 23 },
    lungo: { count: 14, steps: 22, seed: 41 },
  };
  const icons = {
    care: "✨", sport: "⚡", culture: "🎨", food: "🍕", travel: "🧭", shop: "🛍️",
  };
  const starterShops = [
    ["pizza-futura", 2, 2, 2],
    ["libreria-scattisparsi", 5, 1, 7],
    ["darsena-multi-spazio", 1, 1, 8],
    ["mercato-coperto-ravenna", 4, 2, 4],
    ["barbara-liverani-studio", 5, 4, 10],
    ["fargo-cafe", 2, 4, 6],
    ["labart-scuola-darte-e-artigianato", 1, 3, 7],
  ];
  const offers = (window.TURBE_DATA?.offers ?? []).filter(
    (offer) => offer.cities.includes("ravenna") && offer.condition
  );
  const get = (id) => document.getElementById(id);
  const levelSelect = get("game-level");
  const pins = get("map-pins");
  const route = get("map-route");
  const message = get("game-message");
  const finish = get("game-finish");
  const undo = get("game-undo");
  const restart = get("game-restart");
  const newMap = get("game-new");
  const offerPanel = get("game-offer");
  const offerLink = get("game-offer-link");

  const storageKey = "turbe:giro-turbato:v1";
  let saved = { maps: {}, records: {} };
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    if (stored?.maps && stored?.records) saved = stored;
  } catch {
    // The game also runs when the browser blocks storage.
  }

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(saved));
    } catch {
      // This session still keeps its own records.
    }
  }

  const distance = (from, to) => Math.abs(from.x - to.x) + Math.abs(from.y - to.y);
  const currentStop = () => trip.at(-1) ?? base;
  const recordKey = () => level + "/" + mapNumber;
  const pointsText = (points) => points + (points === 1 ? " punto" : " punti");
  const stepsText = (steps) => steps + (steps === 1 ? " passo" : " passi");

  function shuffle(items, random) {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index--) {
      const swap = Math.floor(random() * (index + 1));
      [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
    }
    return shuffled;
  }

  function makeMap(settings) {
    if (level === "breve" && mapNumber === 1) {
      const firstMap = starterShops.map(([id, x, y, points]) => ({
        offer: offers.find((offer) => offer.id === id), x, y, points,
      }));
      if (firstMap.every((shop) => shop.offer)) return firstMap;
    }

    let seed = (settings.seed + Math.imul(mapNumber, 747796405)) >>> 0;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const cells = Array.from({ length: columns * rows }, (_, index) => ({
      x: index % columns, y: Math.floor(index / columns),
    })).filter((cell) => distance(cell, base) > 0);
    const positions = shuffle(cells, random);
    return shuffle(offers, random).slice(0, settings.count).map((offer, index) => {
      const position = positions[index];
      return { offer, ...position, points: 2 + Math.floor(random() * 6) + distance(position, base) };
    });
  }

  function exampleScore(options, budget) {
    let at = base;
    let total = 0;
    let remaining = [...options];
    while (remaining.length) {
      const move = remaining
        .map((shop) => ({ shop, cost: distance(at, shop) }))
        .filter(({ shop, cost }) => cost + distance(shop, base) <= budget)
        .sort((a, b) => b.shop.points / b.cost - a.shop.points / a.cost)[0];
      if (!move) break;
      total += move.shop.points;
      budget -= move.cost;
      at = move.shop;
      remaining = remaining.filter((shop) => shop !== at);
    }
    return total;
  }

  let level;
  let mapNumber;
  let shops;
  let benchmark;
  let trip = [];
  let spent = 0;
  let score = 0;
  let finished = false;
  const shopButtons = new Map();
  const basePin = document.createElement("span");
  basePin.className = "base-pin";
  basePin.textContent = "Base";
  placePin(basePin, base);

  function placePin(pin, point) {
    pin.style.gridColumn = point.x + 1;
    pin.style.gridRow = point.y + 1;
  }

  function makePins() {
    pins.replaceChildren(basePin);
    shopButtons.clear();
    for (const shop of [...shops].sort((a, b) => a.y - b.y || a.x - b.x)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "shop-pin";
      placePin(button, shop);
      const icon = document.createElement("span");
      icon.className = "shop-icon";
      icon.textContent = icons[shop.offer.groups[0]] ?? "★";
      const badge = document.createElement("span");
      badge.className = "shop-points";
      badge.textContent = "+" + shop.points;
      button.append(icon, badge);
      button.addEventListener("click", () => visitShop(shop));
      pins.append(button);
      shopButtons.set(shop, button);
    }
  }

  function drawSegment(from, to) {
    if (from.x === to.x && from.y === to.y) return;
    const segment = document.createElement("span");
    const horizontal = from.y === to.y;
    segment.className = "route-piece " + (horizontal ? "route-across" : "route-down");
    segment.style.left = (Math.min(from.x, to.x) + 0.5) / columns * 100 + "%";
    segment.style.top = (Math.min(from.y, to.y) + 0.5) / rows * 100 + "%";
    if (horizontal) segment.style.width = Math.abs(to.x - from.x) / columns * 100 + "%";
    else segment.style.height = Math.abs(to.y - from.y) / rows * 100 + "%";
    route.append(segment);
  }

  function render() {
    const remaining = levels[level].steps - spent;
    const at = finished ? base : currentStop();
    const record = saved.records[recordKey()];
    get("game-score").textContent = score;
    get("game-left").textContent = remaining;
    get("game-home-cost").textContent = distance(at, base);
    get("game-best").textContent = record?.score ?? "—";
    get("game-target").textContent = "Percorso di esempio · " + pointsText(benchmark);
    basePin.classList.toggle("pin-current", at === base);
    finish.disabled = !trip.length || finished;
    undo.disabled = !trip.length || finished;

    for (const [shop, button] of shopButtons) {
      const visited = trip.includes(shop);
      const cost = distance(at, shop);
      const reachable = cost + distance(shop, base) <= remaining;
      button.classList.toggle("pin-visited", visited);
      button.classList.toggle("pin-current", at === shop);
      button.classList.toggle("pin-unreachable", !finished && !visited && !reachable);
      const detail = visited ? "già visitato" : finished ? "vedi convenzione" : stepsText(cost) + " da qui";
      const label = shop.offer.name + ", " + pointsText(shop.points) + ", " + detail;
      button.title = label;
      button.setAttribute("aria-label", label);
    }

    const stops = get("game-stops");
    stops.replaceChildren();
    route.replaceChildren();
    let previous = base;
    const itinerary = finished ? [...trip, base] : trip;
    for (const stop of itinerary) {
      const item = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = stop.offer?.name ?? "Ritorno alla base";
      const detail = document.createElement("strong");
      detail.textContent = stop === base ? stepsText(distance(previous, base)) : "+" + stop.points;
      item.append(name, detail);
      stops.append(item);
      const corner = { x: stop.x, y: previous.y };
      drawSegment(previous, corner);
      drawSegment(corner, stop);
      previous = stop;
    }
    get("game-empty").hidden = itinerary.length > 0;
  }

  function showOffer(shop) {
    offerPanel.hidden = !shop;
    if (!shop) return;
    get("game-offer-name").textContent = shop.offer.name;
    get("game-offer-condition").textContent = shop.offer.condition;
    offerLink.href = shop.offer.url;
  }

  function visitShop(shop) {
    showOffer(shop);
    if (finished) {
      message.textContent = "Giro concluso. Puoi esplorare le convenzioni o rifare il giro.";
      return;
    }
    if (trip.includes(shop)) {
      message.textContent = shop.offer.name + " è già nel tuo percorso.";
      return;
    }
    const cost = distance(currentStop(), shop);
    const needed = cost + distance(shop, base);
    if (spent + needed > levels[level].steps) {
      message.textContent = "Ti servono " + stepsText(needed) + " per questa tappa e il rientro.";
      return;
    }
    spent += cost;
    score += shop.points;
    trip.push(shop);
    render();
    message.textContent = shop.offer.name + " · +" + pointsText(shop.points) + " · " + stepsText(cost) + " usati.";
  }

  function startTrip() {
    trip = [];
    spent = 0;
    score = 0;
    finished = false;
    showOffer(null);
    render();
    message.textContent = "Scegli il primo negozio.";
  }

  function loadMap() {
    level = levelSelect.value;
    mapNumber = saved.maps[level] ?? 1;
    const settings = levels[level];
    shops = makeMap(settings);
    benchmark = exampleScore(shops, settings.steps);
    get("game-map-number").textContent = "Mappa " + mapNumber;
    makePins();
    startTrip();
  }

  undo.addEventListener("click", () => {
    if (!trip.length || finished) return;
    const removed = trip.pop();
    spent -= distance(currentStop(), removed);
    score -= removed.points;
    showOffer(trip.at(-1));
    render();
    shopButtons.get(removed).focus();
    message.textContent = "Tappa annullata. Scegli il prossimo negozio.";
  });

  finish.addEventListener("click", () => {
    if (!trip.length || finished) return;
    spent += distance(currentStop(), base);
    finished = true;
    const previousBest = saved.records[recordKey()];
    const improved = !previousBest || score > previousBest.score ||
      (score === previousBest.score && spent < previousBest.spent);
    if (improved) {
      saved.records[recordKey()] = { score, spent };
      persist();
    }
    render();
    restart.focus();
    let result = "Giro concluso";
    if (previousBest && improved) result = "Nuovo record";
    else if (!previousBest && score > benchmark) result = "Hai battuto il percorso di esempio";
    message.textContent = result + " · " + pointsText(score) + " in " + stepsText(spent) + ".";
  });

  restart.addEventListener("click", startTrip);
  newMap.addEventListener("click", () => {
    saved.maps[level] = mapNumber + 1;
    persist();
    loadMap();
    shopButtons.values().next().value?.focus();
  });
  levelSelect.addEventListener("change", loadMap);

  if (offers.length < levels.lungo.count) {
    levelSelect.disabled = true;
    restart.disabled = true;
    newMap.disabled = true;
    message.textContent = "Le convenzioni non si sono caricate. Ricarica la pagina per giocare.";
    return;
  }
  loadMap();
})();
