const KEY = 'pulse-data-v2';
const base = {
  user: { name: '', theme: 'dark', target: 70 },
  cats: ['Personal', 'Learning', 'Content Creation'],
  tasks: [],       
  logs: {},        
  freezes: [],    
  journal: {},     
  ach: {},        
  challenge: null, 
  certs: {}       
};
let db = load();
function load() {
  try { return { ...structuredClone(base), ...JSON.parse(localStorage.getItem(KEY)) }; }
  catch (e) { return structuredClone(base); }
}
const save = () => localStorage.setItem(KEY, JSON.stringify(db));

const pad = n => String(n).padStart(2, '0');
const dkey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pkey = s => { const [y, m, d] = s.split('-'); return new Date(y, m - 1, d); };
const today = () => dkey(new Date());
const addDays = (s, n) => { const d = pkey(s); d.setDate(d.getDate() + n); return dkey(d); };
const $ = s => document.querySelector(s);
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function isScheduled(t, k) {           
  if (k < t.start || (t.end && k > t.end)) return false;
  if (t.freq === 'once') return k === t.start;
  if (t.freq === 'weekdays') return t.days.includes(pkey(k).getDay());
  return true;
}
const tasksOn = k => db.tasks.filter(t => isScheduled(t, k));
const isDone = (t, k) => (db.logs[k] || []).includes(t.id);
function dayStats(k) {
  const l = tasksOn(k), done = l.filter(t => isDone(t, k)).length;
  return { n: l.length, done, pct: l.length ? Math.round(done / l.length * 100) : 0 };
}
function status(k) {                    
  if (k > today()) return 'future';
  const d = dayStats(k);
  if (!d.n) return 'none';
  if (d.pct >= db.user.target) return 'good';
  if (db.freezes.includes(k)) return 'frozen';
  if (k === today()) return 'pending';  
  return d.done ? 'part' : 'miss';
}
const firstDate = () => db.tasks.map(t => t.start).sort()[0];
function streaks() {
  let run = 0, best = 0, good = 0, total = 0;
  const f = firstDate();
  if (f) for (let k = f; k <= today(); k = addDays(k, 1)) {
    const s = status(k);
    if (s === 'good') { run++; good++; best = Math.max(best, run); }
    else if (s === 'part' || s === 'miss') run = 0;   
    total += dayStats(k).done;
  }
  return { cur: run, best, good, total };
}
function monthStats(y, m) {
  let sched = 0, done = 0, good = 0;
  for (let i = 1; i <= new Date(y, m + 1, 0).getDate(); i++) {
    const k = dkey(new Date(y, m, i)); if (k > today()) break;
    const d = dayStats(k); sched += d.n; done += d.done;
    if (status(k) === 'good') good++;
  }
  return { sched, done, good, pct: sched ? Math.round(done / sched * 100) : 0 };
}
function allMonths() {
  const f = firstDate(), out = [], now = new Date(); if (!f) return out;
  for (let d = new Date(pkey(f).getFullYear(), pkey(f).getMonth(), 1); d <= now; d = new Date(d.getFullYear(), d.getMonth() + 1, 1))
    out.push({ y: d.getFullYear(), m: d.getMonth(), ...monthStats(d.getFullYear(), d.getMonth()) });
  return out;
}
function perfectWeeks() {              
  const f = firstDate(), w = {}; if (!f) return 0;
  for (let k = f; k <= today(); k = addDays(k, 1)) {
    const wk = addDays(k, -pkey(k).getDay()), d = dayStats(k);
    w[wk] = w[wk] || { n: 0, done: 0 }; w[wk].n += d.n; w[wk].done += d.done;
  }
  return Object.entries(w).filter(([wk, x]) => addDays(wk, 6) < today() && x.n && x.done === x.n).length;
}
const levelOf = p => p >= 100 ? 'Perfect Month' : p >= 90 ? 'Outstanding' : p >= 80 ? 'Excellent' : p >= 70 ? 'Great Progress' : p >= 50 ? 'Improving' : 'Keep Growing';
function rangeData(from) {             
  const r = { sched: 0, done: 0, byTask: {}, byDay: Array(7).fill(0), byCat: {} };
  for (let k = from; k <= today(); k = addDays(k, 1)) tasksOn(k).forEach(t => {
    const x = r.byTask[t.id] = r.byTask[t.id] || { t, n: 0, d: 0 };
    r.sched++; x.n++;
    if (isDone(t, k)) { r.done++; x.d++; r.byDay[pkey(k).getDay()]++; r.byCat[t.cat] = (r.byCat[t.cat] || 0) + 1; }
  });
  return r;
}


const ACH = [
  ['first', 'First Task Completed', '', s => s.total, 1], ['s3', '3-Day Streak', '', s => s.best, 3],
  ['s7', '7-Day Streak', '', s => s.best, 7], ['s14', '14-Day Streak', '', s => s.best, 14],
  ['s21', '21-Day Streak', '', s => s.best, 21], ['s30', '30-Day Streak', '', s => s.best, 30],
  ['s100', '100-Day Streak', '', s => s.best, 100], ['t100', '100 Tasks Completed', '', s => s.total, 100],
  ['pw', 'Perfect Week', '', s => s.pw, 1], ['mc', 'Monthly Champion (90%)', '', s => s.mbest, 90]
];
function fullStats() {
  const s = streaks(); s.pw = perfectWeeks(); s.mbest = Math.max(0, ...allMonths().map(m => m.pct)); return s;
}
function checkBadges() {
  const s = fullStats();
  ACH.forEach(a => { if (!db.ach[a[0]] && a[3](s) >= a[4]) { db.ach[a[0]] = today(); toast(' Badge unlocked: ' + a[1]); } });
}
function nextBadge() {
  const s = fullStats(), a = ACH.find(x => !db.ach[x[0]]);
  return a ? { a, cur: Math.min(a[3](s), a[4]) } : null;
}

const NAV = [['dashboard', 'Dashboard', 'layout-dashboard'], ['tasks', 'My Tasks', 'check-square'], ['progress', 'My Progress', 'trending-up'],
['analytics', 'Analytics', 'bar-chart-3'], ['achievements', 'Achievements', 'trophy']];
const QUOTES = ['One task at a time. One day at a time.', 'Your consistency is your superpower.', "Don't wait for motivation. Build discipline.", 'Your future self will thank you.'];
let view = 'dashboard', cal = new Date(), selDay = today(), fcat = '', rng = '7', certSel = '', charts = [], editId = null;
const views = {}, after = {};

function render() {
  charts.forEach(c => c.destroy()); charts = [];
  document.documentElement.dataset.theme = db.user.theme;
  $('#nav').innerHTML = NAV.map(n => `<button class="${n[0] === view ? 'on' : ''}" data-action="nav" data-view="${n[0]}">${n[1]}</button>`).join('');
  $('#pname').textContent = db.user.name;
  $('#view').innerHTML = views[view]();
  if (after[view]) after[view]();
}
const bar = p => `<div class="bar"><i style="width:${p}%"></i></div>`;
function row(t, k, extra = '') {        
  const d = isDone(t, k);
  return `<div class="row">${extra || `<input type="checkbox" ${d ? 'checked' : ''} ${k > today() ? 'disabled' : ''} data-action="toggle" data-id="${t.id}" data-date="${k}" aria-label="Complete ${esc(t.title)}">`}
  <div class="t grow ${d ? 'done' : ''}"><b>${esc(t.title)}</b><small>${t.dur ? t.dur + ' min' : ''}</small></div><span class="tagc">${esc(t.cat)}</span>
  <button class="lk" data-action="edit" data-id="${t.id}">Edit</button><button class="lk" data-action="del" data-id="${t.id}">Delete</button></div>`;
}
const emptyFirst = `<div class="empty"><p>No tasks yet. Start building your progress.</p><button class="btn" data-action="add">Add Your First Task</button></div>`;

views.dashboard = () => {
  const n = new Date(), t = today(), d = dayStats(t), m = monthStats(n.getFullYear(), n.getMonth()), s = streaks(), list = tasksOn(t), nb = nextBadge();
  const g = n.getHours() < 12 ? 'Good morning' : n.getHours() < 18 ? 'Good afternoon' : 'Good evening';
  return `<div class="head"><h1>${g}, ${esc(db.user.name)}</h1><p class="muted">${n.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · ${QUOTES[n.getDate() % 4]}</p></div>
  <div class="stats"><div class="card"><small>Today's progress</small><b>${d.pct}%</b>${bar(d.pct)}</div>
  <div class="card"><small>Current streak</small><b>${s.cur} ${s.cur === 1 ? 'day' : 'days'}</b><small>Best: ${s.best}</small></div>
  <div class="card"><small>This month</small><b>${m.pct}%</b>${bar(m.pct)}</div></div>
  <div class="bar-row"><button class="btn" data-action="add">+ Add task</button><button class="btn ghost" data-action="nav" data-view="progress">View monthly progress</button></div>
  <div class="cols"><div class="card"><h2>Today's tasks</h2>${!db.tasks.length ? emptyFirst : list.length ? list.map(x => row(x, t)).join('') : '<p class="empty">Nothing scheduled today. Enjoy the rest!</p>'}</div>
  <div><div class="card"><h2>This week</h2><canvas id="weekChart" height="170"></canvas></div>
  <div class="card"><h2>Next badge</h2>${nb ? `<b>${nb.a[1]}</b>${bar(Math.round(nb.cur / nb.a[4] * 100))}<small>${nb.cur} / ${nb.a[4]}</small>` : '<p>You earned every badge. Amazing!</p>'}</div></div></div>`;
};

function nextDate(t) { for (let i = 1; i <= 60; i++) { const k = addDays(today(), i); if (isScheduled(t, k)) return k; } return ''; }
views.tasks = () => {
  const t = today(), act = db.tasks.filter(x => (!x.end || x.end >= t) && (!fcat || x.cat === fcat));
  const todo = act.filter(x => isScheduled(x, t) && !isDone(x, t)), done = act.filter(x => isScheduled(x, t) && isDone(x, t));
  const up = act.filter(x => !isScheduled(x, t) && nextDate(x));
  const grp = (title, l, fn) => `<div class="card"><h2>${title} (${l.length})</h2>${l.length ? l.map(fn).join('') : '<small>Nothing here.</small>'}</div>`;
  return `<div class="bar-row"><div><h1>My Tasks</h1><p class="muted">Add what you want to do. Tick it off when it is done.</p></div><button class="btn" data-action="add">+ Add task</button></div>
  <label style="max-width:240px">Filter by category <select id="fcat"><option value="">All</option>${db.cats.map(c => `<option ${c === fcat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
  ${db.tasks.length ? grp("Today's tasks", todo, x => row(x, t)) + grp('Upcoming', up, x => row(x, t, `<small style="width:64px">${nextDate(x).slice(5)}</small>`)) + grp('Completed today', done, x => row(x, t)) : `<div class="card">${emptyFirst}</div>`}`;
};

views.progress = () => {
  const y = cal.getFullYear(), mo = cal.getMonth(), ms = monthStats(y, mo), s = streaks(), live = y === new Date().getFullYear() && mo === new Date().getMonth();
  const off = new Date(y, mo, 1).getDay(), days = new Date(y, mo + 1, 0).getDate(), ok = x => ['good', 'frozen'].includes(status(x));
  let cells = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(c => `<span class="h">${c}</span>`).join('') + '<span></span>'.repeat(off);
  for (let i = 1; i <= days; i++) {
    const k = dkey(new Date(y, mo, i)), link = ok(k) && ok(addDays(k, -1)) && (off + i - 1) % 7 > 0;
    cells += `<button class="${status(k)} ${link ? 'link' : ''} ${k === selDay ? 'sel' : ''}" data-action="day" data-date="${k}" aria-label="${k}">${i}</button>`;
  }
  const d = dayStats(selDay), st = status(selDay), used = db.freezes.filter(f => f.startsWith(selDay.slice(0, 7))).length, j = db.journal[selDay] || {};
  const canFreeze = selDay < today() && (st === 'part' || st === 'miss') && used < 2;
  const msg = s.cur === 0 ? "Finish today's goal to start a new chain." : s.cur < 7 ? `${s.cur}-day chain. Keep it going!` : `${s.cur} days in a row. You are unstoppable!`;
  return `<div class="head"><h1>My Progress</h1><p class="muted">Your month at a glance.</p></div>
  <div class="card"><div class="mnav"><button class="ib" data-action="prev" aria-label="Previous month">←</button><b>${MON[mo]} ${y} <span class="tagc">${live ? 'Live' : 'Final'}</span></b><button class="ib" data-action="next" aria-label="Next month">→</button></div>
  <div class="mrow"><div><div class="big">${ms.pct}%</div>${bar(ms.pct)}</div>
  <div class="nums"><div><b>${ms.done}</b><small>Completed</small></div><div><b>${ms.sched}</b><small>Scheduled</small></div><div><b>${ms.good}</b><small>Successful days</small></div></div></div></div>
  <div class="card"><h2>Don't break the chain</h2><p><b>${s.cur}</b> current · <b>${s.best}</b> longest</p><p class="muted" style="margin:4px 0 16px">${msg}</p>
  <div class="cal">${cells}</div>
  <div class="legend"><span style="--c:var(--good)">Goal achieved</span><span style="--c:var(--warn)">Partial</span><span style="--c:var(--bad)">Missed</span><span style="--c:var(--accent2)">Freeze</span><span style="--c:var(--surface2)">No tasks</span></div></div>
  <div class="card"><h2>${selDay}</h2><p class="muted" style="margin-bottom:8px">${d.n ? `${d.done} of ${d.n} done (${d.pct}%)${st === 'good' ? ' · Goal achieved ' : st === 'frozen' ? ' · Protected by a freeze ' : ''}` : 'No tasks scheduled'}</p>
  ${tasksOn(selDay).map(x => row(x, selDay)).join('')}
  ${canFreeze ? `<p class="muted" style="margin-top:12px">Streak Freezes left this month: ${2 - used}</p><button class="btn ghost" data-action="freeze" data-date="${selDay}"> Use a Streak Freeze</button>` : ''}
  <h2 style="margin-top:20px">Reflection (optional)</h2>
  <label>What did I achieve today? <textarea id="ja" rows="2">${esc(j.a || '')}</textarea></label>
  <label>What can I improve tomorrow? <textarea id="jb" rows="2">${esc(j.b || '')}</textarea></label>
  <button class="btn" data-action="savej">Save reflection</button></div>
  ${challengeCard(ms.done, ms.pct, s.cur)}`;
};
function challengeCard(done, pct, cur) {
  const c = db.challenge, mk = today().slice(0, 7), types = { tasks: 'Complete N tasks', pct: 'Reach N% monthly completion', streak: 'Reach an N-day streak' };
  if (!c || c.month !== mk) return `<div class="card"><h2>Monthly goal</h2><div class="two"><label>Goal <select id="cType">${Object.entries(types).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
  <label>N <input id="cNum" type="number" min="1" max="1000" value="20"></label></div><button class="btn" data-action="setgoal">Set my goal</button></div>`;
  const val = c.type === 'tasks' ? done : c.type === 'pct' ? pct : cur, p = Math.min(100, Math.round(val / c.target * 100));
  return `<div class="card"><h2>Monthly goal</h2><b>${types[c.type].replace('N', c.target)}</b>${bar(p)}<p class="muted" style="margin-top:8px">${val} / ${c.target} · ${val >= c.target ? 'Goal reached! ' : (c.target - val) + ' to go'}</p>
  <button class="btn ghost" style="margin-top:10px" data-action="cleargoal">Change goal</button></div>`;
}

views.analytics = () => {
  const from = rng === '7' ? addDays(today(), -6) : rng === '30' ? addDays(today(), -29) : today().slice(0, 8) + '01';
  const r = rangeData(from), pct = r.sched ? Math.round(r.done / r.sched * 100) : 0;
  const hab = Object.values(r.byTask).filter(x => x.n).sort((a, b) => b.d / b.n - a.d / a.n)[0];
  const maxD = Math.max(...r.byDay), day = maxD ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][r.byDay.indexOf(maxD)] : '-';
  return `<div class="bar-row"><div><h1>Analytics</h1><p class="muted">See what is working.</p></div>
  <label style="margin:0">Period <select id="rng"><option value="7" ${rng === '7' ? 'selected' : ''}>Last 7 days</option><option value="30" ${rng === '30' ? 'selected' : ''}>Last 30 days</option><option value="m" ${rng === 'm' ? 'selected' : ''}>This month</option></select></label></div>
  <div class="stats"><div class="card"><small>Completion</small><b>${pct}%</b></div><div class="card"><small>Tasks completed</small><b>${r.done}</b></div>
  <div class="card"><small>Best habit</small><b style="font-size:1.2rem">${hab ? esc(hab.t.title) : '-'}</b></div><div class="card"><small>Most productive day</small><b style="font-size:1.2rem">${day}</b></div></div>
  <div class="cols"><div class="card"><h2>Weekly activity (%)</h2><canvas id="weekChart" height="150"></canvas></div><div class="card"><h2>Category distribution</h2><canvas id="catChart" height="150"></canvas></div></div>
  <div class="card"><h2>Monthly performance (%)</h2><canvas id="monthChart" height="100"></canvas></div>`;
};
function weekChart() {
  const ks = [6, 5, 4, 3, 2, 1, 0].map(i => addDays(today(), -i));
  charts.push(new Chart($('#weekChart'), {
    type: 'line', data: { labels: ks.map(k => pkey(k).toLocaleDateString(undefined, { weekday: 'short' })), datasets: [{ data: ks.map(k => dayStats(k).pct), borderColor: '#8B7CFF', backgroundColor: '#8B7CFF33', fill: true, tension: .35 }] },
    options: { plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 100 } } }
  }));
}
after.dashboard = weekChart;
after.analytics = () => {
  weekChart();
  const from = rng === '7' ? addDays(today(), -6) : rng === '30' ? addDays(today(), -29) : today().slice(0, 8) + '01', r = rangeData(from), ms = allMonths().slice(-6);
  charts.push(new Chart($('#catChart'), { type: 'doughnut', data: { labels: Object.keys(r.byCat), datasets: [{ data: Object.values(r.byCat), backgroundColor: ['#8B7CFF', '#55B8FF', '#35C98A', '#F5B94C', '#F16D7A'], borderWidth: 0 }] } }));
  charts.push(new Chart($('#monthChart'), {
    type: 'bar', data: { labels: ms.map(m => MON[m.m].slice(0, 3)), datasets: [{ data: ms.map(m => m.pct), backgroundColor: '#55B8FF', borderRadius: 6 }] },
    options: { plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 100 } } }
  }));
};

views.achievements = () => {
  const nb = nextBadge(), ms = allMonths().filter(m => m.sched > 0).reverse(), now = new Date(), cur = now.getFullYear() + '-' + now.getMonth();
  let cert = '<p class="empty">Complete some tasks and your first certificate preview will appear here.</p>';
  if (ms.length) {
    if (!ms.some(m => m.y + '-' + m.m === certSel)) certSel = ms[0].y + '-' + ms[0].m;
    const m = ms.find(x => x.y + '-' + x.m === certSel), live = certSel === cur;
    if (!live && !db.certs[certSel]) { db.certs[certSel] = { id: 'PULSE-' + m.y + pad(m.m + 1) + '-' + Math.random().toString(36).slice(2, 8).toUpperCase(), issued: today() }; save(); }
    const c = db.certs[certSel];
    cert = `<label style="max-width:220px">Month <select id="certSel">${ms.map(x => `<option value="${x.y}-${x.m}" ${x.y + '-' + x.m === certSel ? 'selected' : ''}>${MON[x.m]} ${x.y}</option>`).join('')}</select></label>
    <p class="muted" style="margin-bottom:12px">${live ? ' Preview only. Not earned yet. Your certificate is issued when the month ends.' : ' Earned certificate'}</p>
    <div class="cert" id="certCard"><h3>PULSE</h3><small>CERTIFICATE OF ACHIEVEMENT</small><small>Awarded to</small><span class="nm">${esc(db.user.name)}</span>
    <small>${MON[m.m]} ${m.y}</small><div class="big">${m.pct}%</div><div>${m.done} of ${m.sched} tasks completed</div><b style="color:#D4AF37">${levelOf(m.pct)}</b><div class="seal">★</div>
    <small>ID: ${live ? 'PREVIEW' : c.id} · Issued: ${live ? 'not yet' : c.issued}</small></div>
    <div class="actions" style="justify-content:center;margin-top:16px"><button class="btn" data-action="download">Download PNG</button><button class="btn ghost" data-action="print">Print / Save PDF</button><button class="btn ghost" data-action="share">Share</button></div>
    <p class="muted" style="text-align:center;margin-top:10px;font-size:.8rem">Certificates are created on your device and are not independently verified.</p>`;
  }
  return `<div class="head"><h1>Achievements</h1><p class="muted">Badges you earn and certificates for every month.</p></div>
  <div class="card">${nb ? `<h2>Next: ${nb.a[1]}</h2>${bar(Math.round(nb.cur / nb.a[4] * 100))}<small>${nb.cur} / ${nb.a[4]}</small>` : '<h2>You earned every badge!</h2>'}</div>
  <div class="card"><div class="badges">${ACH.map(a => `<div class="badge ${db.ach[a[0]] ? 'on' : ''}"><span class="med">${a[4]}${a[0] === 'mc' ? '%' : ''}</span><b>${a[1]}</b><small>${db.ach[a[0]] ? 'Earned ' + db.ach[a[0]] : 'Locked'}</small></div>`).join('')}</div></div>
  <div class="card"><h2>Monthly certificate</h2>${cert}</div>`;
};

let tt;
function toast(msg) { const e = $('#toast'); e.textContent = msg; e.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('show'), 2600); }
function openTask(id) {
  editId = id; const t = db.tasks.find(x => x.id === id);
  $('#taskTitle').textContent = t ? 'Edit task' : 'New task';
  $('#tCat').innerHTML = db.cats.map(c => `<option>${esc(c)}</option>`).join('');
  $('#tName').value = t ? t.title : ''; $('#tCat').value = t ? t.cat : db.cats[0]; $('#tPri').value = t ? t.pri : 'medium';
  $('#tFreq').value = t ? t.freq : 'daily'; $('#tStart').value = t ? t.start : today(); $('#tDur').value = t ? t.dur : ''; $('#tDesc').value = t ? t.desc : '';
  document.querySelectorAll('#tDays input').forEach(c => c.checked = !!t && t.days.includes(+c.value));
  $('#tDays').hidden = $('#tFreq').value !== 'weekdays';
  $('#taskDialog').showModal();
}
function openSettings() {
  $('#setDialog').innerHTML = `<h2>Settings</h2><label>Display name <input id="sName" value="${esc(db.user.name)}"></label>
  <label>Daily consistency target (%) <input id="sTarget" type="number" min="10" max="100" value="${db.user.target}"></label>
  <label>Theme <select id="sTheme"><option value="dark" ${db.user.theme === 'dark' ? 'selected' : ''}>Dark</option><option value="light" ${db.user.theme === 'light' ? 'selected' : ''}>Light</option></select></label>
  <p style="font-size:.88rem;margin-bottom:6px">Categories</p><div class="chips">${db.cats.map(c => `<span class="tagc">${esc(c)} <button class="ib" style="padding:0 4px" data-action="rmcat" data-cat="${esc(c)}" aria-label="Remove ${esc(c)}">×</button></span>`).join('')}</div>
  <label>Add a category <input id="sCat" placeholder="e.g. Fitness"></label>
  <div class="actions" style="justify-content:flex-start"><button class="btn ghost" data-action="export">Export backup</button><label class="btn ghost" style="margin:0">Import backup<input type="file" id="imp" accept=".json" hidden></label><button class="btn danger" data-action="reset">Reset data</button></div>
  <div class="actions"><button class="btn ghost" data-action="closedlg" data-dlg="setDialog">Close</button><button class="btn" data-action="savesettings">Save</button></div>
  <small>Your data is stored only in this browser.</small>`;
  $('#setDialog').showModal();
}
const certBlob = () => html2canvas($('#certCard'), { scale: 2 }).then(c => new Promise(r => c.toBlob(r)));
const CHEER = ['Nice work! ', 'One step closer!', 'Great job!', 'Small steps, big results.'];
const A = {
  nav: el => { view = el.dataset.view; render(); window.scrollTo(0, 0); },
  profile: () => $('#menu').hidden = !$('#menu').hidden,
  settings: () => { $('#menu').hidden = true; openSettings(); },
  closedlg: el => $('#' + el.dataset.dlg).close(),
  add: () => openTask(null),
  edit: el => openTask(el.dataset.id),
  del: el => {                          
    if (!confirm('Delete this task? Your past progress will be kept.')) return;
    const t = db.tasks.find(x => x.id === el.dataset.id);
    if (t.start >= today()) db.tasks = db.tasks.filter(x => x !== t); else t.end = addDays(today(), -1);
    save(); render(); toast('Task deleted');
  },
  toggle: el => {
    const k = el.dataset.date, id = el.dataset.id; if (k > today()) return;
    const a = db.logs[k] || [];
    if (a.includes(id)) db.logs[k] = a.filter(x => x !== id); else { db.logs[k] = [...a, id]; toast(CHEER[a.length % 4]); }
    checkBadges(); save(); render();
  },
  day: el => { selDay = el.dataset.date; render(); },
  prev: () => { cal = new Date(cal.getFullYear(), cal.getMonth() - 1, 1); render(); },
  next: () => { cal = new Date(cal.getFullYear(), cal.getMonth() + 1, 1); render(); },
  freeze: el => {
    const k = el.dataset.date;
    if (db.freezes.filter(f => f.startsWith(k.slice(0, 7))).length >= 2 || k >= today()) return;
    if (!confirm('Use a Streak Freeze for ' + k + '? Tasks stay marked as not done, but your chain is protected.')) return;
    db.freezes.push(k); save(); render(); toast(' Day protected');
  },
  savej: () => { db.journal[selDay] = { a: $('#ja').value, b: $('#jb').value }; save(); toast('Reflection saved'); },
  setgoal: () => { db.challenge = { type: $('#cType').value, target: Math.max(1, +$('#cNum').value || 1), month: today().slice(0, 7) }; save(); render(); },
  cleargoal: () => { db.challenge = null; save(); render(); },
  download: () => certBlob().then(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'pulse-certificate.png'; a.click(); }),
  print: () => window.print(),
  share: () => certBlob().then(b => {
    const f = new File([b], 'pulse-certificate.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: 'My PULSE certificate' }).catch(() => { });
    else { A.download(); toast('Sharing is not supported here. Image downloaded instead.'); }
  }),
  savesettings: () => {
    db.user.name = $('#sName').value.trim() || db.user.name;
    db.user.target = Math.min(100, Math.max(10, +$('#sTarget').value || 70));
    db.user.theme = $('#sTheme').value;
    const c = $('#sCat').value.trim(); if (c && !db.cats.includes(c)) db.cats.push(c);
    save(); $('#setDialog').close(); render(); toast('Settings saved');
  },
  rmcat: el => {
    const c = el.dataset.cat;
    if (db.tasks.some(t => t.cat === c)) return toast('This category is used by a task.');
    if (db.cats.length < 2) return; db.cats = db.cats.filter(x => x !== c); save(); openSettings();
  },
  export: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' })); a.download = 'pulse-backup-' + today() + '.json'; a.click(); },
  reset: () => { if (confirm('Delete ALL your data? This cannot be undone.')) { localStorage.removeItem(KEY); location.reload(); } }
};
document.addEventListener('click', e => {
  if (!e.target.closest('.profile')) $('#menu').hidden = true;
  const el = e.target.closest('[data-action]'); if (el && A[el.dataset.action]) A[el.dataset.action](el);
});
document.addEventListener('change', e => {
  const id = e.target.id;
  if (id === 'fcat') { fcat = e.target.value; render(); }
  if (id === 'rng') { rng = e.target.value; render(); }
  if (id === 'certSel') { certSel = e.target.value; render(); }
  if (id === 'tFreq') $('#tDays').hidden = e.target.value !== 'weekdays';
  if (id === 'imp' && e.target.files[0]) {  
    const r = new FileReader();
    r.onload = () => {
      try {
        const d = JSON.parse(r.result); if (!Array.isArray(d.tasks) || typeof d.logs !== 'object' || !d.user) throw 0;
        if (!confirm('Importing replaces your current data. Continue?')) return;
        db = { ...structuredClone(base), ...d }; save(); $('#setDialog').close(); render(); toast('Backup imported');
      } catch (x) { toast('This is not a valid PULSE backup.'); }
    };
    r.readAsText(e.target.files[0]);
  }
});
$('#taskForm').addEventListener('submit', e => {
  e.preventDefault(); if (!$('#taskDialog').open) return;   
  const days = [...document.querySelectorAll('#tDays input:checked')].map(c => +c.value), freq = $('#tFreq').value;
  if (freq === 'weekdays' && !days.length) return toast('Pick at least one weekday.');
  const d = { title: $('#tName').value.trim(), cat: $('#tCat').value, pri: $('#tPri').value, freq, days, start: $('#tStart').value, dur: $('#tDur').value, desc: $('#tDesc').value.trim() };
  if (editId) Object.assign(db.tasks.find(t => t.id === editId), d); else db.tasks.push({ id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), end: '', ...d });
  $('#taskDialog').close(); save(); render(); toast('Task saved');
});
$('#wTarget').addEventListener('input', e => $('#wVal').textContent = e.target.value + '%');
$('#welcomeForm').addEventListener('submit', e => {
  e.preventDefault(); db.user.name = $('#wName').value.trim(); db.user.target = +$('#wTarget').value;
  save(); $('#welcome').close(); render();
});
$('#welcome').addEventListener('cancel', e => e.preventDefault());

render();
if (!db.user.name) $('#welcome').showModal();
