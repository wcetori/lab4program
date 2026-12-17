// 1. Умовні тарифи навчальної служби доставки
const cities = ['Вінниця', 'Київ', 'Львів', 'Одеса', 'Дніпро', 'Харків'];
// Кожен рядок і стовпець відповідає місту в масиві cities.
// Значення — навчальні тарифні зони, а не фактичні відстані.
const zones = [
  [0, 1, 2, 2, 3, 3],
  [1, 0, 2, 2, 2, 2],
  [2, 2, 0, 3, 3, 3],
  [2, 2, 3, 0, 2, 3],
  [3, 2, 3, 2, 0, 1],
  [3, 2, 3, 3, 1, 0]
];

function calculate(data) {
  const {from, to, pcs, monitors, value, service} = data || {};
  const a = cities.indexOf(from);
  const b = cities.indexOf(to);
  if (a < 0 || b < 0) return {error: 'Виберіть міста зі списку.'};
  if (a === b) return {error: 'Виберіть два різні міста.'};
  if (![pcs, monitors].every(n => Number.isInteger(n) && n >= 0 && n <= 10)) {
    return {error: 'Кількість кожного виду техніки має бути цілим числом від 0 до 10.'};
  }
  if (pcs + monitors === 0) return {error: 'Додайте хоча б один ПК або монітор.'};
  if (!Number.isInteger(value) || value < 1 || value > 2000000) {
    return {error: 'Вкажіть загальну вартість від 1 до 2 000 000 грн без копійок.'};
  }
  if (!['standard', 'express'].includes(service)) {
    return {error: 'Невідомий тип доставки.'};
  }

  const zone = zones[a][b];
  const routeFee = 450 + 200 * zone;
  const packing = 350 * pcs + 250 * monitors;
  const insurance = Math.ceil(value / 100); // 1%, округлення вгору до гривні
  const expressFee = service === 'express' ? 450 : 0;
  const days = zone + (service === 'express' ? 0 : 1);
  const total = routeFee + packing + insurance + expressFee;
  return {from, to, pcs, monitors, value, service, zone,
          routeFee, packing, insurance, expressFee, total, days};
}

// 2. Сервер Node.js. Для запуску виконайте node lab4.cjs
const http = require('node:http');

async function handle(req, res) {
  function send(status, data) {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify(data));
  }

  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'});
    return res.end(html);
  }
  if (req.url !== '/api/delivery') return send(404, {error: 'Сторінку не знайдено.'});
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return send(405, {error: 'Потрібен метод POST.'});
  }
  const type = req.headers['content-type'] || '';
  if (type.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return send(415, {error: 'Потрібен формат JSON.'});
  }

  let body = '';
  req.setEncoding('utf8');
  try {
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 4096) return send(413, {error: 'Запит завеликий.'});
    }
    const data = JSON.parse(body);
    const result = calculate(data);
    send(result.error ? 422 : 200, result);
  } catch {
    send(400, {error: 'Не вдалося прочитати JSON.'});
  }
}


// 3. Ця функція виконується в браузері
function client() {
  const el = id => document.getElementById(id);
  const form = el('shipment');
  const from = el('from');
  const to = el('to');
  const money = n => n.toLocaleString('uk-UA') + ' ₴';
  const pretty = data => JSON.stringify(data, null, 2);
  let revision = 0;

  function resetQuote() {
    revision++;
    el('result').hidden = true;
    el('trace').hidden = true;
    el('notice').textContent = 'Натисніть «Розрахувати», щоб оновити вартість.';
    el('error').textContent = '';
    el('route').textContent = from.value + ' → ' + to.value;
    el('submit').disabled = false;
  }
  form.addEventListener('input', resetQuote);
  el('swap').onclick = () => {
    [from.value, to.value] = [to.value, from.value];
    resetQuote();
  };
  for (const button of form.querySelectorAll('[data-step]')) {
    button.onclick = () => {
      const input = el(button.dataset.field);
      if (button.dataset.step === 'up') input.stepUp();
      else input.stepDown();
      resetQuote();
    };
  }

  async function requestQuote(event) {
    event.preventDefault();
    resetQuote();
    const id = revision;
    const payload = {
      from: from.value,
      to: to.value,
      pcs: el('pcs').valueAsNumber,
      monitors: el('monitors').valueAsNumber,
      value: el('value').valueAsNumber,
      service: form.elements.service.value
    };
    el('submit').disabled = true;
    el('notice').textContent = 'Розраховуємо…';
    try {
      const response = await fetch('/api/delivery', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (id !== revision) return;
      el('notice').textContent = '';
      el('sent').textContent = pretty(payload);
      el('received').textContent = pretty(data);
      el('status').textContent = 'HTTP ' + response.status;
      el('trace').hidden = false;
      if (!response.ok) {
        el('error').textContent = data.error || 'Помилка запиту.';
        return;
      }

      el('total').textContent = money(data.total);
      el('days').textContent = data.days + (data.days === 1 ? ' день' : ' дні');
      el('zone').textContent = 'Маршрут · зона ' + data.zone;
      el('routeFee').textContent = money(data.routeFee);
      el('packing').textContent = money(data.packing);
      el('insurance').textContent = money(data.insurance);
      el('expressFee').textContent = money(data.expressFee);
      el('result').hidden = false;
    } catch {
      if (id !== revision) return;
      el('notice').textContent = '';
      el('error').textContent = 'Немає відповіді. Перевірте, чи працює сервер, і повторіть запит.';
    } finally {
      if (id === revision) el('submit').disabled = false;
    }
  }
  form.addEventListener('submit', requestQuote);
  form.requestSubmit();
}

// 4. Розмітка та стилі сторінки
function options(selected) {
  return cities.map((city, i) =>
    '<option' + (i === selected ? ' selected' : '') + '>' + city + '</option>'
  ).join('');
}

function counter(id, label) {
  return `<div>
    <label class="field" for="${id}">${label}</label>
    <div class="counter">
      <button type="button" data-field="${id}" data-step="down" aria-label="${label} −1">−</button>
      <input type="number" id="${id}" inputmode="numeric" min="0" max="10" value="1" required>
      <button type="button" data-field="${id}" data-step="up" aria-label="${label} +1">+</button>
    </div>
  </div>`;
}

const html = `<!doctype html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TechMove — перевезення техніки</title>
<link rel="icon" href="data:,">
<style>
body {margin:0;background:#edf5ff}
#flypost {min-height:100vh}
#flypost {
  --blue:#1369e8; --ink:#122746; --gray:#526882; --line:#dce6f1;
  background:linear-gradient(123deg,#f7fafe,#edf5ff); color:var(--ink);
  font:16px/1.45 "Segoe UI",Arial,sans-serif; color-scheme:light;
  padding:0 5% 36px; isolation:isolate; text-align:left;
}
#flypost * {box-sizing:border-box}
#flypost [hidden] {display:none!important}
#flypost .wrap {max-width:1010px;margin:auto}
#flypost header,#flypost .flex {display:flex;align-items:center;justify-content:space-between;gap:10px}
#flypost header {padding:22px 0;border-bottom:1px solid var(--line)}
#flypost .brand {font-size:24px;font-weight:800;letter-spacing:-1.3px;display:flex;align-items:center}
#flypost .brand i {display:block;width:26px;height:22px;background:var(--blue);transform:skew(-24deg);border-radius:5px;margin:0 12px 0 5px;position:relative}
#flypost .brand i:before {content:"";position:absolute;top:6px;width:18px;height:3px;background:white;box-shadow:-6px 6px white}
#flypost .brand span,#flypost .blue {color:var(--blue)}
#flypost .tag {font-size:13px;font-weight:600;color:var(--gray)}
#flypost h1 {font-size:clamp(30px,4vw,46px);letter-spacing:-.045em;line-height:1.12;color:var(--ink);font-weight:750;margin:34px 0 10px}
#flypost p {margin:0;font-size:15px;color:var(--gray)}
#flypost .cols {display:grid;grid-template-columns:1.28fr 1fr;gap:22px;align-items:start;margin:26px 0 18px}
#flypost .panel {background:white;border:1px solid #e0eaf6;border-radius:24px;box-shadow:0 12px 34px #254d8210;overflow:hidden;min-width:0}
#flypost form,#flypost .bill {padding:clamp(20px,3vw,32px);margin:0}
#flypost h2 {font-size:21px;font-weight:700;letter-spacing:-.6px;margin:0;color:var(--ink)}
#flypost .field,#flypost legend {font:600 14px/1.4 "Segoe UI",Arial,sans-serif;color:var(--gray);display:block;padding:0}
#flypost .pair {display:grid;grid-template-columns:1fr 40px 1fr;gap:10px;align-items:end;margin:24px 0}
#flypost label {min-width:0;margin:0}
#flypost select,#flypost input[type=number],#flypost button {
  font:600 16px/1.25 "Segoe UI",Arial,sans-serif;color:var(--ink);
  border:1px solid var(--line);background:#f8fbff;border-radius:12px;min-width:0;
  height:48px;padding:0 12px;width:100%;box-shadow:none
}
#flypost select,#flypost button,#flypost .option {cursor:pointer;transition:.18s ease}
#flypost select,#flypost input[type=number] {display:block;margin-top:8px}
#flypost select:hover,#flypost button:hover,#flypost .option:hover {border-color:#81b5ff}
#flypost #swap {padding:0;color:var(--blue);font-size:23px;background:white;border-radius:50%;height:40px;margin-bottom:4px}
#flypost #swap:hover {background:#e7f3ff;transform:rotate(180deg)}
#flypost .counts {display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:18px}
#flypost .counter {margin-top:8px;display:grid;grid-template-columns:44px 1fr 44px;align-items:center;background:#f8fbff;border:1px solid var(--line);border-radius:12px}
#flypost .counter button {background:transparent;border:none;color:var(--blue);padding:0;font-size:22px}
#flypost .counter button:hover {background:#e4f0ff}
#flypost .counter input[type=number] {appearance:textfield;padding:0;text-align:center;margin:0;background:transparent;border:none}
#flypost .counter input::-webkit-inner-spin-button {appearance:none}
#flypost #value {margin-bottom:20px}
#flypost .option:has(:checked) {border-color:#4792fd;background:#edf6ff;color:#095bcf}
#flypost fieldset {padding:0;margin:0 0 26px;border:0;min-width:0}
#flypost .types {display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px}
#flypost .option {display:flex;align-items:center;gap:9px;border:1px solid var(--line);border-radius:14px;padding:14px 10px;font-weight:600;font-size:15px}
#flypost input[type=radio] {accent-color:var(--blue);width:17px;height:17px;margin:0;flex:none}
#flypost small {display:block;font-weight:400;font-size:13px;color:var(--gray);margin-top:2px}
#flypost #submit {display:flex;align-items:center;justify-content:space-between;background:linear-gradient(110deg,#1664dc,#2484f9);color:white;border:0;height:56px;padding:0 20px;box-shadow:0 6px 16px #146bfd29}
#flypost #submit span {font-size:24px;font-weight:400}
#flypost #submit:hover {filter:brightness(.94);transform:translateY(-1px)}
#flypost #submit:disabled {opacity:.65}
#flypost .scene {height:185px;position:relative;display:grid;place-items:center;overflow:hidden;background:radial-gradient(#7ebaf349 1px,transparent 1.5px) 0 0/18px 18px,linear-gradient(145deg,#e5f6ff,#bcddff)}
#flypost .rig {width:246px;height:145px;position:relative;filter:drop-shadow(3px 12px 7px #396eb542);transition:transform .35s}
#flypost .scene:hover .rig {transform:translateY(-3px)}
#flypost .rig:before {content:"";position:absolute;bottom:5px;left:47px;width:81px;height:9px;background:linear-gradient(#fff,#96b8d8);border-radius:50%}
#flypost .rig:after {content:"";position:absolute;left:79px;bottom:11px;width:17px;height:22px;background:linear-gradient(#728dac,#f3fbff)}
#flypost .monitor {position:absolute;top:16px;left:0;width:174px;height:100px;z-index:1;border:4px solid #193558;border-bottom:7px solid #e8f3ff;border-radius:6px;box-shadow:-2px 2px #91aacf;overflow:hidden;background:linear-gradient(145deg,#f7feff,#6abfff 45%,#126ef0 85%)}
#flypost .monitor:before,#flypost .monitor:after {content:"";position:absolute;width:212px;height:110px;border-radius:50%;left:-24px;top:40px;transform:rotate(-22deg);background:linear-gradient(#f3feff,#4296ff 13%,#0642c2 40%)}
#flypost .monitor:after {left:-52px;top:45px;transform:rotate(23deg);background:linear-gradient(#9beaff,#2370f0 23%,#05218c 50%)}
#flypost .tower {position:absolute;z-index:2;top:9px;right:0;width:60px;height:127px;background:linear-gradient(125deg,#fff,#e0edfb);border-radius:5px;box-shadow:0 3px 0 #7293b6,inset 0 0 2px #93acc9;display:grid;place-content:center;gap:6px}
#flypost .tower:before {content:"";position:absolute;right:100%;width:18px;height:122px;top:2px;transform:skewY(-12deg);background:linear-gradient(120deg,#b0cbe6,#6a8eb7);border-radius:4px 0 0 3px}
#flypost .tower i {display:block;width:33px;height:33px;border-radius:50%;background:radial-gradient(circle,#eefaff 0 18%,transparent 20% 50%,#b2f3ff 54%,#237df5 65%,#d0eaff 71%),repeating-conic-gradient(#1b529c 0deg,#5ebffe 30deg,#234679 45deg)}
#flypost .bill {padding-top:22px}
#flypost #route {font-size:19px}
#flypost #result {margin-top:12px}
#flypost #total {font-size:40px;letter-spacing:-1.6px;font-weight:750;color:var(--blue)}
#flypost #days {font-size:14px;font-weight:600;padding:6px 12px;border-radius:20px;background:#e7f3ff;color:#105ebc}
#flypost dl {margin:15px 0 0;border-top:1px dashed #c9d7e6;padding-top:7px}
#flypost dl div {margin-top:10px;color:var(--gray);font-size:14px}
#flypost dd {margin:0;color:var(--ink);font-weight:600}
#flypost #notice:not(:empty),#flypost #error:not(:empty) {margin-top:18px}
#flypost #error {color:#ac2727}
#flypost details {border-top:1px solid var(--line);font-size:14px;background:#f8fbff}
#flypost summary {padding:16px 22px;cursor:pointer;font-weight:600;color:#155eb9}
#flypost .data {padding:0 20px 16px;overflow-wrap:anywhere}
#flypost pre {font:13px/1.5 Consolas,monospace;color:#213f64;background:#e8f1fc;white-space:pre-wrap;padding:12px;border-radius:10px;margin:8px 0}
#flypost .note {font-size:13px;text-align:center}
@media(max-width:850px){
  #flypost .cols {grid-template-columns:1fr}
  #flypost .wrap {max-width:590px}
  #flypost .scene {height:165px}
}
@media(max-width:510px){
  #flypost {padding:0 4% 22px}
  #flypost header {padding:14px 0}
  #flypost .tag {font-size:12px}
  #flypost h1 {margin-top:24px}
  #flypost .pair {grid-template-columns:1fr;gap:2px;margin:18px 0}
  #flypost #swap {width:44px;height:44px;margin:-2px 0 -18px;justify-self:end;transform:rotate(90deg)}
  #flypost .counts {gap:10px}
  #flypost .types {grid-template-columns:1fr}
  #flypost .option {padding:10px 12px}
  #flypost .option span {display:flex;justify-content:space-between;flex:1;flex-wrap:wrap;gap:4px}
}
@media(max-width:390px){#flypost .counts {grid-template-columns:1fr} #flypost .rig {transform:scale(.88)} #flypost .scene:hover .rig {transform:scale(.88)}}
@media(prefers-reduced-motion:reduce){#flypost * {transition:none!important}}
</style>
</head>
<body>
<div id="flypost" lang="uk">
  <div class="wrap">
    <header>
      <div class="brand"><i aria-hidden="true"></i>Tech<span>Move</span></div>
      <div class="tag">Доставка Україною</div>
    </header>
    <h1>Перевезення <span class="blue">техніки</span></h1>
    <p>Дізнайтеся вартість доставки ПК і моніторів із захисним пакуванням та страхуванням.</p>
    <div class="cols">
      <form id="shipment" class="panel">
        <h2>Деталі відправлення</h2>
        <div class="pair">
          <label class="field">Звідки<select id="from">${options(0)}</select></label>
          <button type="button" id="swap" aria-label="Поміняти міста місцями">⇄</button>
          <label class="field">Куди<select id="to">${options(1)}</select></label>
        </div>
        <div class="counts">
          ${counter('pcs', 'Системні блоки')}
          ${counter('monitors', 'Монітори')}
        </div>
        <label class="field">Загальна вартість техніки, грн
          <input id="value" type="number" inputmode="numeric" min="1" max="2000000" step="1" value="60000" required>
        </label>
        <fieldset>
          <legend>Тип доставки</legend>
          <div class="types">
            <label class="option"><input type="radio" name="service" value="standard" checked>
              <span>Стандарт<small>2–4 дні</small></span></label>
            <label class="option"><input type="radio" name="service" value="express">
              <span>Експрес<small>1–3 дні · +450 ₴</small></span></label>
          </div>
        </fieldset>
        <button type="submit" id="submit">Розрахувати <span aria-hidden="true">→</span></button>
        <p id="error" role="alert"></p>
      </form>
      <section class="panel" aria-label="Кошторис">
        <div class="scene" aria-hidden="true">
          <div class="rig"><div class="monitor"></div><div class="tower"><i></i><i></i><i></i></div></div>
        </div>
        <div class="bill" aria-live="polite">
          <h2 id="route"></h2>
          <p id="notice"></p>
          <div id="result" hidden>
            <div class="flex"><strong id="total"></strong><span id="days"></span></div>
            <dl>
              <div class="flex"><dt id="zone"></dt><dd id="routeFee"></dd></div>
              <div class="flex"><dt>Захисне пакування</dt><dd id="packing"></dd></div>
              <div class="flex"><dt>Страхування · 1%</dt><dd id="insurance"></dd></div>
              <div class="flex"><dt>Доплата за експрес</dt><dd id="expressFee"></dd></div>
            </dl>
          </div>
        </div>
        <details hidden id="trace">
          <summary>Запит і відповідь у JSON</summary>
          <div class="data">
            <b>POST /api/delivery</b><pre id="sent"></pre>
            <b id="status"></b><pre id="received"></pre>
          </div>
        </details>
      </section>
    </div>
    <p class="note">Навчальні тарифи. Пакування одного ПК — 350 ₴, монітора — 250 ₴.</p>
  </div>
</div>
<script>(${client.toString()})();</script>
</body>
</html>`;

// 5. Сайт доступний лише на цьому комп’ютері
const server = http.createServer(handle);
server.on('error', err => console.error('Помилка запуску:', err.message));
server.listen(3000, '127.0.0.1', () => {
  const address = 'http://127.0.0.1:3000';
  console.log('TechMove — ' + address);
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    require('node:child_process').execFile('explorer.exe', [address], () => {});
  }
});
