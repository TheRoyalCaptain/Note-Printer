const $ = id => document.getElementById(id);
const LAYOUTS = [
  ['', 'Vrij'], ['shopping', 'Boodschappen'], ['tasks', 'Taken'], ['reminder', 'Herinnering'],
  ['message', 'Berichtje'], ['appointment', 'Afspraak'], ['parcel', 'Pakket'],
  ['warning', 'Waarschuwing'], ['instructions', 'Instructies'], ['contact', 'Contact']
];
const CHECKLISTS = ['shopping', 'tasks', 'instructions', 'parcel'];
let categories = [], category = 'meal', untilEdited = false;
let activeTemplate = '', templateId = null, noteId = null, photo = '';
let view = 'food';

async function api(path, options = {}) {
  const response = await fetch('api/' + path, {headers: {'Content-Type': 'application/json'}, ...options});
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(result.error || 'De bewerking is mislukt.');
  return result;
}
const send = (path, body, method = 'POST') => api(path, {method, body: JSON.stringify(body)});

function message(text, error = false) {
  const target = document.querySelector(`#${view} .feedback`);
  target.textContent = text;
  target.className = 'feedback' + (error ? ' error' : '');
}
function button(label, action, className = '') {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.className = className;
  element.onclick = async () => {
    element.disabled = true;
    try { await action(); } catch (error) { message(error.message, true); }
    finally { element.disabled = false; }
  };
  return element;
}
const option = (value, label) => new Option(label, value);

/* Preview: the server renders the real PDF, so this is what comes out of the printer. */
function previewer(target, read, ready, empty) {
  let timer, serial = 0;
  const show = text => {
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    $(target).replaceChildren(paragraph);
  };
  return () => {
    clearTimeout(timer);
    const current = ++serial, data = read();
    if (!ready(data)) return show(empty);
    timer = setTimeout(async () => {
      try {
        const {pages} = await send('render', data);
        if (current !== serial) return;
        $(target).replaceChildren(...pages.map((source, index) => {
          const image = document.createElement('img');
          image.src = source;
          image.alt = `Voorbeeld van label ${index + 1}`;
          return image;
        }));
      } catch (error) { if (current === serial) show(error.message); }
    }, 300);
  };
}

/* Food */
const isoDay = value => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
const storageChoice = () => document.querySelector('[name=storage]:checked').value;
function addDays(day, days) {
  const value = new Date(day + 'T12:00:00');
  value.setDate(value.getDate() + days);
  return isoDay(value);
}
function defaultUntil() {
  const found = categories.find(item => item.id === category);
  if (found && $('made').value) $('until').value = addDays($('made').value, found[storageChoice()]);
  untilEdited = false;
}
function foodData() {
  return {
    kind: 'food', title: $('food-name').value, storage: storageChoice(), category, amount: $('amount').value,
    made: $('made').value, until: $('until').value, copies: Number($('food-copies').value)
  };
}
const updateFood = previewer('food-preview', foodData, data => data.title.trim() && data.made, 'Vul een naam in om je label te zien.');

function renderCategories() {
  $('category').replaceChildren(...categories.map(item => option(item.id, item.name)));
  $('category').value = category;
}
let recent = [];
function useDish(dish) {
  $('food-name').value = dish.title;
  $('amount').value = dish.amount;
  document.querySelector(`[name=storage][value=${dish.storage}]`).checked = true;
  category = dish.category;
  $('category').value = category;
  $('made').value = isoDay(new Date());
  // Keep the shelf life this dish had last time.
  const days = Math.round((new Date(dish.until) - new Date(dish.made)) / 86400000);
  $('until').value = addDays($('made').value, days);
  untilEdited = true;
  updateFood();
}
async function loadRecent() {
  const {items} = await api('history');
  const dishes = new Map();
  for (const item of items) {
    const key = item.title.toLowerCase();
    if (item.kind === 'food' && !dishes.has(key)) dishes.set(key, item.food);
  }
  recent = [...dishes.values()].slice(0, 20);
  $('recent-block').hidden = !recent.length;
  $('recent').replaceChildren(option('', 'Kies een gerecht…'), ...recent.map((dish, index) => option(index, dish.title)));
}

/* Notes */
function eventInput(value) {
  const match = /^(\d\d)-(\d\d)-(\d{4}) (\d\d:\d\d)$/.exec(value || '');
  return match ? `${match[3]}-${match[2]}-${match[1]}T${match[4]}` : value || '';
}
function noteData() {
  return {
    title: $('title').value, body: $('body').value, recipient: $('recipient').value, sender: $('sender').value,
    event_at: $('event-at').value, copies: Number($('copies').value), date: $('date').checked,
    checklist: $('checklist').checked, paginate: $('paginate').checked, qr: $('qr').value,
    template: activeTemplate, heading: $('heading').value, font_size: Number($('font-size').value),
    icon: $('icon').value, photo
  };
}
const updateNote = previewer('note-preview', noteData, data => data.title.trim() || data.body.trim() || data.qr.trim(), 'Typ iets om je label te zien.');

function renderLayouts() {
  $('layout').value = activeTemplate;
}
function chooseLayout(id) {
  // Choosing a layout never replaces what you typed.
  activeTemplate = id;
  $('checklist').checked = CHECKLISTS.includes(id);
  if (id === 'warning' && !photo) $('icon').value = 'warning';
  else if (id !== 'warning' && $('icon').value === 'warning') $('icon').value = '';
  updateNote();
}
function forgetTemplate() {
  templateId = null;
  $('template-name').value = '';
  $('delete-template').hidden = true;
  $('my-templates').value = '';
}
function applyNote(note) {
  forgetTemplate();
  activeTemplate = note.template || '';
  for (const key of ['title', 'body', 'recipient', 'sender', 'qr', 'icon', 'heading']) $(key).value = note[key] || '';
  $('event-at').value = eventInput(note.event_at);
  for (const key of ['date', 'checklist', 'paginate']) $(key).checked = !!note[key];
  $('copies').value = note.copies || 1;
  $('font-size').value = String(note.font_size || 0);
  photo = note.photo || '';
  $('photo').value = '';
  $('clear-photo').hidden = !photo;
  renderLayouts();
  updateNote();
}
async function loadTemplates() {
  const {items} = await api('templates');
  $('my-templates-block').hidden = !items.length;
  $('my-templates').replaceChildren(option('', 'Kies een sjabloon…'), ...items.map(item => option(item.id, item.name)));
  $('my-templates').value = templateId || '';
}
async function openTemplate(id) {
  if (!id) return forgetTemplate();
  const {item} = await api('templates/' + id);
  applyNote(item.payload);
  noteId = null;
  templateId = item.id;
  $('template-name').value = item.name;
  $('delete-template').hidden = false;
  $('my-templates').value = item.id;
}
async function saveTemplate(asNew) {
  const name = $('template-name').value.trim();
  if (!name) throw Error('Geef het sjabloon eerst een naam.');
  const id = asNew ? null : templateId;
  const result = await send(id ? 'templates/' + id : 'templates', {name, note: noteData()}, id ? 'PUT' : 'POST');
  templateId = result.id;
  $('delete-template').hidden = false;
  await loadTemplates();
  message(result.message);
}
async function compressPhoto(file) {
  if (!file) return;
  const image = new Image(), url = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url; });
    const scale = Math.min(1, 360 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    context.filter = 'grayscale(1)';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL('image/jpeg', .72);
    if (result.length > 360000) throw Error('De foto is te groot. Kies een kleinere afbeelding.');
    photo = result;
    $('clear-photo').hidden = false;
    updateNote();
  } catch (error) {
    $('photo').value = '';
    message(error.message || 'De foto kon niet worden gelezen.', true);
  } finally { URL.revokeObjectURL(url); }
}
async function openPdf() {
  const tab = window.open('', '_blank');
  try {
    const response = await fetch('api/preview', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(noteData())});
    if (!response.ok) throw Error((await response.json()).error);
    const url = URL.createObjectURL(await response.blob());
    if (tab) tab.location.href = url;
    else { const link = document.createElement('a'); link.href = url; link.download = 'notitie.pdf'; link.click(); }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) { if (tab) tab.close(); throw error; }
}
async function printLabel(event, data, after) {
  event.preventDefault();
  const submit = event.submitter || document.querySelector(`#${view} .primary`);
  submit.disabled = true;
  message('Afdruk wordt verzonden…');
  try {
    const result = await send('print', data);
    message(result.message + '.');
  } catch (error) { message(error.message, true); }
  finally {
    submit.disabled = false;
    await after?.().catch(() => {});  // failed prints are logged too
  }
}

/* Lists, printer and navigation */
function row(title, detail, actions) {
  const item = document.createElement('div');
  item.className = 'item';
  const info = document.createElement('div'), strong = document.createElement('strong'), small = document.createElement('small');
  strong.textContent = title;
  small.textContent = detail;
  info.append(strong, small);
  const buttons = document.createElement('div');
  buttons.className = 'actions';
  buttons.append(...actions);
  item.append(info, buttons);
  return item;
}
const moment = value => new Date(value).toLocaleString('nl-NL', {dateStyle: 'medium', timeStyle: 'short'});
const shortDay = value => new Date(value + 'T12:00:00').toLocaleDateString('nl-NL', {day: 'numeric', month: 'short'});
function fill(container, rows, empty) {
  if (rows.length) $(container).replaceChildren(...rows);
  else $(container).textContent = empty;
}
async function loadSaved() {
  const [notes, history] = await Promise.all([api('notes'), api('history')]);
  fill('saved-list', notes.items.map(item => row(item.title, moment(item.updated_at), [
    button('Open', async () => {
      const result = await api('notes/' + item.id);
      applyNote(result.item.payload);
      noteId = item.id;
      switchView('note');
    }),
    button('Verwijder', async () => {
      await api('notes/' + item.id, {method: 'DELETE'});
      if (noteId === item.id) noteId = null;
      await loadSaved();
    }, 'danger')
  ])), 'Nog geen bewaarde notities.');
  fill('history-list', history.items.map(item => {
    const food = item.food;
    const detail = [
      food ? `${food.storage === 'freezer' ? 'Vriezer' : 'Koelkast'} · op vóór ${shortDay(food.until)}` : 'Notitie',
      (item.status === 'sent' ? 'Verzonden ' : 'Mislukt ') + moment(item.created_at),
      item.status === 'sent' ? '' : item.detail
    ].filter(Boolean).join(' · ');
    return row(item.title, detail, [
      button('Zelfde label', async () => {
        const result = await api(`history/${item.id}/reprint`, {method: 'POST'});
        await loadSaved();
        message(result.message + '.');
      }),
      button(food ? 'Vandaag gemaakt' : 'Open', async () => {
        if (food) { useDish(food); switchView('food'); return; }
        const result = await api('history/' + item.id);
        applyNote(result.item.payload);
        noteId = null;
        switchView('note');
      }),
      button('Verwijder', async () => {
        await api('history/' + item.id, {method: 'DELETE'});
        await loadSaved();
        await loadRecent();
      }, 'danger')
    ]);
  }), 'Nog niets geprint.');
}
async function loadPrinter() {
  const state = await api('printer');
  $('printer-details').textContent = (state.connected ? 'Verbonden: DYMO LabelWriter ' + state.model : state.error) + ' · ' + state.state;
  fill('job-list', state.jobs.map(job => {
    const id = job.split(/\s+/)[0];
    return row(id, job, [button('Annuleer', async () => { await send('printer/cancel', {job: id}); await loadPrinter(); })]);
  }), 'Geen afdrukken in de wachtrij.');
}
async function refreshStatus() {
  let status;
  try { status = await api('status'); }
  catch { status = {connected: false, message: 'Printerstatus niet beschikbaar'}; }
  $('status').textContent = status.message + (status.model ? ' · ' + status.model : '');
  $('status').className = 'status' + (status.connected ? ' good' : '');
}
function switchView(name) {
  view = name;
  for (const section of document.querySelectorAll('.view')) section.hidden = section.id !== name;
  for (const tab of document.querySelectorAll('nav button')) tab.classList.toggle('active', tab.dataset.view === name);
  message('');
  if (name === 'saved') loadSaved().catch(error => message(error.message, true));
  if (name === 'printer') loadPrinter().catch(error => message(error.message, true));
  window.scrollTo(0, 0);
}
function importShortcut() {
  const params = new URLSearchParams(location.search);
  if (!params.has('text') && !params.has('title')) return;
  const template = params.get('template') || '';
  applyNote({
    template: LAYOUTS.some(([id]) => id === template) ? template : '', checklist: CHECKLISTS.includes(template),
    title: (params.get('title') || '').slice(0, 80), body: (params.get('text') || '').slice(0, 2500)
  });
  history.replaceState({}, '', location.pathname);
  switchView('note');
  message('Tekst uit je snelkoppeling ingevuld. Bekijk het label en druk op Print.');
}

async function start() {
  for (const tab of document.querySelectorAll('nav button')) tab.onclick = () => switchView(tab.dataset.view);

  $('layout').replaceChildren(...LAYOUTS.map(([id, name]) => option(id, name)));
  $('made').value = isoDay(new Date());
  $('food-name').oninput = $('amount').oninput = $('food-copies').oninput = updateFood;
  $('made').oninput = () => { if (!untilEdited) defaultUntil(); updateFood(); };
  $('until').oninput = () => { untilEdited = true; updateFood(); };
  for (const radio of document.querySelectorAll('[name=storage]')) radio.onchange = () => { defaultUntil(); updateFood(); };
  for (const chip of document.querySelectorAll('[data-days]')) chip.onclick = () => {
    if (chip.dataset.days) { $('until').value = addDays($('made').value || isoDay(new Date()), Number(chip.dataset.days)); untilEdited = true; }
    else defaultUntil();
    updateFood();
  };
  for (const chip of document.querySelectorAll('[data-amount]')) chip.onclick = () => { $('amount').value = chip.dataset.amount; updateFood(); };
  for (const step of document.querySelectorAll('[data-step]')) step.onclick = () => {
    const input = step.parentElement.querySelector('input');
    input.value = Math.min(10, Math.max(1, (Number(input.value) || 1) + Number(step.dataset.step)));
    input.dispatchEvent(new Event('input'));
  };
  $('food-form').onsubmit = event => printLabel(event, foodData(), loadRecent);

  $('note-form').addEventListener('input', event => { if (!['photo', 'template-name', 'layout', 'my-templates'].includes(event.target.id)) updateNote(); });
  $('layout').onchange = () => chooseLayout($('layout').value);
  $('my-templates').onchange = () => openTemplate(Number($('my-templates').value)).catch(error => message(error.message, true));
  $('category').onchange = () => { category = $('category').value; defaultUntil(); updateFood(); };
  $('recent').onchange = () => { const dish = recent[$('recent').value]; if ($('recent').value !== '' && dish) useDish(dish); };
  $('copies').oninput = updateNote;
  $('note-form').onsubmit = event => printLabel(event, noteData());
  $('photo').onchange = event => compressPhoto(event.target.files[0]);
  $('clear-photo').onclick = () => { photo = ''; $('photo').value = ''; $('clear-photo').hidden = true; updateNote(); };
  $('new-note').onclick = () => { noteId = null; applyNote({}); message(''); };
  const run = action => async () => { try { await action(); } catch (error) { message(error.message, true); } };
  $('save-note').onclick = run(async () => {
    const result = await send(noteId ? 'notes/' + noteId : 'notes', noteData(), noteId ? 'PUT' : 'POST');
    noteId = result.id;
    message(result.message);
  });
  $('open-pdf').onclick = run(openPdf);
  $('save-template').onclick = run(() => saveTemplate(false));
  $('save-as-template').onclick = run(() => saveTemplate(true));
  $('delete-template').onclick = run(async () => {
    await api('templates/' + templateId, {method: 'DELETE'});
    forgetTemplate();
    await loadTemplates();
    message('Sjabloon verwijderd.');
  });
  $('shortcut-url').value = location.origin + location.pathname + '?text=';
  $('copy-shortcut').onclick = async () => {
    try { await navigator.clipboard.writeText($('shortcut-url').value); }
    catch { $('shortcut-url').select(); document.execCommand('copy'); }
    message('URL gekopieerd.');
  };

  renderLayouts();
  updateNote();
  updateFood();
  importShortcut();
  refreshStatus();
  setInterval(refreshStatus, 15000);
  try {
    categories = (await api('food/options')).items;
    renderCategories();
    defaultUntil();
    updateFood();
    await Promise.all([loadTemplates(), loadRecent()]);
  } catch (error) { message(error.message, true); }
}
start();
