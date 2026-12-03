'use strict';
/* ==========================================================
   RisingVote — Rising School Smart Voting & Polling Portal
   Pure vanilla JS • all data in localStorage • works offline
   ========================================================== */

/* ---------- 1. Helpers & constants (defined before any data loads) ---------- */
const KEY = 'risingVoteData_v1', VOTER_KEY = 'risingVoteVoter_v1', ADMIN_KEY = 'risingVoteAdmin_v1', HIDE_KEY = 'risingVoteHidden_v1';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const initials = n => n.replace(/^(Mr|Ms|Mrs|Dr)\.\s*/, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const CATS = {proctor: 'Proctor & Head Proctor', teachers: 'Teachers', vacations: 'Vacations', trips: 'School Trips', custom: 'Custom'};
const FILTERS = [['all', 'All Polls'], ['proctor', 'Proctor & Head Proctor'], ['teachers', 'Teachers'], ['vacations', 'Vacations'], ['trips', 'School Trips']];
const DEMO_VOTERS = [
  ['Ali Raza', 'Student — Class 10', 'S-1001'], ['Sara Khan', 'Student — Class 9', 'S-1002'], ['Hamza Tariq', 'Student — Class 10', 'S-1003'],
  ['Maryam Iqbal', 'Student — Class 9', 'S-1004'], ['Mr. Imran Qureshi', 'Teacher / Faculty', 'T-201'], ['Ms. Sana Malik', 'Teacher / Faculty', 'T-202'], ['Bilal Ahmed', 'Staff', 'ST-301']
];

/* ---------- 2. Default Rising School polls (pre-loaded on first visit) ---------- */
function defaults() {
  // P(tag, category, title, description, options[name, detail, note], seeded vote counts)
  const P = (tag, category, title, desc, opts, counts) => ({id: uid(), tag, category, title, desc, status: 'open',
    options: opts.map((o, i) => ({id: uid(), name: o[0], sub: o[1], note: o[2] || '', seed: counts[i]}))});
  const polls = [
    P('head', 'proctor', 'Head Proctor Election', 'Choose the school-wide Head Proctor who will lead assemblies, discipline and student voice.', [
      ['Hamza Ali', 'Class 10 Science • Discipline & Assemblies', '“Punctual assemblies, respectful corridors and a stronger discipline team.”'],
      ['Ayesha Noor', 'Class 10 Science • Inter-House Coordination', '“One school, four houses — fair events and teamwork for everyone.”'],
      ['Usman Tariq', 'Class 10 Computer • Student Voice', '“Your ideas deserve a seat at the table. I will bring them to the Principal.”'],
      ['Fatima Zahra', 'Class 10 Science • Welfare & Support', '“A school where every student feels safe, heard and supported.”']], [17, 13, 9, 5]),
    P('wing', 'proctor', 'Wing Proctor Election', 'Vote for the Wing / Section Proctor responsible for punctuality, lab and classroom order and event support.', [
      ['Bilal Ahmed', 'Class 9 • Wing A', 'Focus: punctuality & lab order'],
      ['Maryam Iqbal', 'Class 9 • Wing B', 'Focus: classroom order & clean corridors'],
      ['Ali Hassan', 'Class 10 • Wing C', 'Focus: event support & volunteers']], [9, 7, 5]),
    P('teacher', 'teachers', 'Best / Most Inspiring Teacher', 'Honour the teacher who makes learning exciting. Students and staff can vote — please keep it kind and fair.', [
      ['Mr. Usman Ali', 'Computer Science', 'Makes coding fun with live web projects.'],
      ['Mr. Imran Qureshi', 'Physics', 'Explains tough concepts with simple experiments.'],
      ['Mr. Tariq Mehmood', 'Mathematics', 'Patient, step-by-step problem solving.'],
      ['Ms. Ayesha Khan', 'English', 'Builds confident speakers and writers.']], [15, 11, 9, 6]),
    P('vacation', 'vacations', 'Holiday & Break Preference Poll', 'Which break plan do you prefer for the next term?', [
      ['Extended Winter Break + Study Camp', 'Dec 26 – Jan 10', 'Optional study camp from Jan 5'],
      ['Spring Nature & Science Break', 'Mar 22 – Mar 30', 'Nature walks and science club'],
      ['Short Mid-Term Break + Sports Gala', 'Oct 9 – Oct 13', 'Inter-house sports gala']], [11, 7, 5]),
    P('trip', 'trips', 'Educational Excursion Vote', 'Where should our next school trip go?', [
      ['Islamabad Science Museum & Shakarparian Trip', 'Full day • Rs 1,500 per student', 'Museum tour, viewpoint and picnic'],
      ['Taxila Museum & Heritage Discovery Trip', 'Full day • Rs 1,200 per student', 'Museum, Dharmarajika and a guided history walk'],
      ['Margalla Trail & Eco-Awareness Excursion', 'Half day • Rs 800 per student', 'Guided trail, tree plantation and eco talk']], [9, 7, 3])
  ];
  // turn the seed counts into real ballots so every tally comes from one source of truth
  const ballots = [], used = new Set();
  polls.forEach(p => p.options.forEach(o => {
    for (let i = 0; i < o.seed; i++) ballots.push({pollId: p.id, optionId: o.id, key: `seed-${o.id}-${i}`, name: 'Demo Voter', role: 'Student', receipt: newReceipt(used), time: Date.now() - Math.floor(Math.random() * 6e5)});
    delete o.seed;
  }));
  return {polls, ballots};
}
function newReceipt(used) {
  let r; do { r = 'RV-' + (1000 + Math.floor(Math.random() * 9000)); } while (used.has(r)); used.add(r); return r;
}

/* ---------- 3. State, storage & derived data ---------- */
let db = load();
let voter = loadJSON(VOTER_KEY, null);
let hidden = loadJSON(HIDE_KEY, {});        // polls whose live bars are hidden
let sel = {};                               // selected (not yet cast) option per poll
let lastPct = {};                           // previous bar widths so bars animate smoothly
let filter = 'all', resFilter = 'all', query = '', afterVoter = null, flashId = null;

function loadJSON(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; } }
function load() {
  const d = loadJSON(KEY, null);
  if (d && Array.isArray(d.polls) && Array.isArray(d.ballots)) return d;
  const f = defaults(); localStorage.setItem(KEY, JSON.stringify(f)); return f;
}
function save() { localStorage.setItem(KEY, JSON.stringify(db)); }
const isAdmin = () => localStorage.getItem(ADMIN_KEY) === '1';
const voterKey = v => String(v.id || v.name).toLowerCase().replace(/\s+/g, '');
const myBallot = pid => voter ? db.ballots.find(b => b.pollId === pid && b.key === voterKey(voter)) : null;
const totalVotes = () => db.ballots.length;
function tally(p) {
  const bs = db.ballots.filter(b => b.pollId === p.id), total = bs.length;
  const rows = p.options.map(o => { const v = bs.filter(b => b.optionId === o.id).length; return {...o, votes: v, pct: total ? v / total * 100 : 0}; });
  const ranked = [...rows].sort((a, b) => b.votes - a.votes);
  return {rows, ranked, total, leader: total && ranked[0].votes > 0 ? ranked[0] : null};
}
const pollByTag = (tag, cat) => db.polls.find(p => p.tag === tag) || db.polls.find(p => p.category === cat);
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2800); }
const pct0 = n => Math.round(n) + '%';

/* ---------- 4. Router ---------- */
const VIEWS = ['active', 'results', 'how', 'admin'];
function route(scroll = true) {
  let h = location.hash.slice(1); if (!VIEWS.includes(h)) h = 'active';
  VIEWS.forEach(v => $('view-' + v).classList.toggle('active', v === h));
  document.querySelectorAll('#navLinks a').forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + h));
  if (scroll) window.scrollTo(0, 0);
  const nb = document.querySelector('.navbar'); if (nb) { nb.classList.remove('open'); $('menuBtn').setAttribute('aria-expanded', 'false'); }
}
window.addEventListener('hashchange', route);

/* ---------- 5. Rendering ---------- */
function barAttr(key, pct) { const from = lastPct[key] || 0; lastPct[key] = pct; return `style="width:${from}%" data-w="${pct}%"`; }
function animateBars() {
  const go = () => document.querySelectorAll('[data-w]').forEach(e => { e.style.width = e.dataset.w; });
  (window.requestAnimationFrame || setTimeout)(() => (window.requestAnimationFrame || setTimeout)(go));
}
function renderTop() {
  const open = db.polls.filter(p => p.status === 'open');
  $('tickerText').textContent = `LIVE BALLOTS OPEN: ${open.map(p => p.title).join(' • ') || 'none right now'}  |  Total Votes Cast: ${totalVotes()}`;
  const pill = $('voterPill');
  pill.textContent = voter ? `${voter.name} • ${voter.role.replace('Student — ', '')}` : 'Guest Voter';
  pill.classList.toggle('set', !!voter);
  const ab = $('adminBtn'); ab.textContent = isAdmin() ? 'Admin Panel (Active)' : 'Admin Login'; ab.classList.toggle('on', isAdmin());
  $('footStatus').innerHTML = `localStorage Ballot Engine: Active<br>Total Polls: ${db.polls.length}<br>Total Votes Cast: ${totalVotes()}`;
}
function renderMetrics() {
  const hp = pollByTag('head', 'proctor'), tp = pollByTag('trip', 'trips');
  const hl = hp && tally(hp).leader, tl = tp && tally(tp).leader;
  $('metrics').innerHTML = [
    ['m1', 'Active Polls', db.polls.filter(p => p.status === 'open').length, ''],
    ['m2', 'Total Votes Cast', totalVotes(), ''],
    ['m3', 'Leading Head Proctor', hl ? hl.name : 'No votes yet', 'txt'],
    ['m4', 'Top Trip Choice', tl ? tl.name.split(' & ')[0] : 'No votes yet', 'txt']
  ].map(m => `<div class="card metric ${m[0]}"><small>${m[1]}</small><b class="${m[3]}">${esc(m[2])}</b></div>`).join('');
}
function pollMatches(p, cat, q) { return (cat === 'all' || p.category === cat) && (!q || (p.title + ' ' + p.desc + ' ' + p.options.map(o => o.name).join(' ')).toLowerCase().includes(q)); }
function renderPollCards() {
  $('filterPills').innerHTML = FILTERS.map(f => `<button class="${f[0] === filter ? 'active' : ''}" data-f="${f[0]}">${f[1]}</button>`).join('');
  const list = db.polls.filter(p => pollMatches(p, filter, query.toLowerCase().trim()));
  $('pollGrid').innerHTML = list.map(pollCard).join('') || '<div class="card empty">No polls match your search yet. Try another keyword.</div>';
}
function pollCard(p) {
  const t = tally(p), mine = myBallot(p.id), open = p.status === 'open', locked = !open || !!mine, hide = !!hidden[p.id];
  const opts = t.rows.map(o => {
    const chosen = sel[p.id] === o.id, isMine = mine && mine.optionId === o.id, isLead = t.leader && t.leader.id === o.id;
    return `<label class="opt ${chosen && !locked ? 'sel' : ''} ${isMine ? 'mine' : ''} ${locked ? 'locked' : ''} ${hide ? 'nores' : ''} ${isLead ? 'lead' : ''}" data-poll="${p.id}" data-opt="${o.id}">
      <input type="radio" name="r_${p.id}" ${chosen ? 'checked' : ''} ${locked ? 'disabled' : ''}>
      <span class="av">${esc(initials(o.name))}</span>
      <span class="otext"><b>${esc(o.name)}</b><small>${esc(o.sub)}</small>${o.note ? `<em>${esc(o.note)}</em>` : ''}</span>
      <span class="ores">${o.votes}<small>${pct0(o.pct)}</small></span>
      <span class="obar"><i ${barAttr(p.id + o.id, o.pct)}></i></span></label>`;
  }).join('');
  const receipt = mine ? `<div class="receipt"><span class="tick"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg></span><div><b>Vote Recorded</b><br>Receipt ID <b>${mine.receipt}</b> • you voted for ${esc(p.options.find(o => o.id === mine.optionId).name)}</div><button data-switch>Switch voter</button></div>` : '';
  const btn = !open ? '<button class="btn ghost" disabled>Poll Closed</button>' : mine ? '<button class="btn ghost" disabled>Already Voted</button>' : `<button class="btn primary" data-cast="${p.id}">Cast Vote</button>`;
  return `<article class="card poll ${flashId === p.id ? 'flash' : ''}" id="poll_${p.id}">
    <div class="poll-top"><span class="badge ${p.category}">${CATS[p.category]}</span><span class="badge ${open ? 'open' : 'closed'}">${open ? 'Open' : 'Closed'}</span></div>
    <h3>${esc(p.title)}</h3><p class="muted">${esc(p.desc)}</p>
    <div class="opts">${opts}</div>${receipt}
    <div class="poll-foot"><span class="mono">${t.total} vote${t.total === 1 ? '' : 's'} cast</span>
      <div class="foot-btns"><button class="btn ghost sm" data-hide="${p.id}">${hide ? 'Show' : 'Hide'} live results</button>${btn}</div></div></article>`;
}
function renderResults() {
  $('resPills').innerHTML = [...FILTERS.slice(0, 1).map(f => ['all', 'All Polls Overview']), ...FILTERS.slice(1)].map(f => `<button class="${f[0] === resFilter ? 'active' : ''}" data-f="${f[0]}">${f[1]}</button>`).join('');
  const list = db.polls.filter(p => resFilter === 'all' || p.category === resFilter);
  $('overview').innerHTML = resFilter === 'all' && list.length ? `<div class="overview">${list.map(p => { const t = tally(p); return `<div class="card ov"><small>${esc(p.title)}</small><b>${t.leader ? esc(t.leader.name) : 'No votes yet'}</b><span>${t.leader ? pct0(t.leader.pct) + ' • ' + t.leader.votes + ' of ' + t.total + ' votes' : '—'}</span></div>`; }).join('')}</div>` : '';
  $('resGrid').innerHTML = list.map(p => {
    const t = tally(p);
    const lead = t.leader ? `<div class="leader"><span class="crown">&#9819;</span><div><small>${p.status === 'closed' ? 'FINAL WINNER' : '#1 CURRENT LEADER'}</small><b>${esc(t.leader.name)}</b></div></div>` : '<div class="leader"><div><small>NO VOTES YET</small><b>Be the first to vote</b></div></div>';
    const rows = t.ranked.map((o, i) => `<div class="rank"><span class="n">#${i + 1}</span><span class="nm">${esc(o.name)}</span><span class="vv">${o.votes} • ${pct0(o.pct)}</span><div class="bar ${t.leader && i === 0 ? 'lead' : ''} ${flashId === p.id ? 'pulsing' : ''}"><i ${barAttr('r' + p.id + o.id, o.pct)}></i></div></div>`).join('');
    return `<article class="card res"><div class="poll-top"><span class="badge ${p.category}">${CATS[p.category]}</span><span class="badge ${p.status}">${p.status === 'open' ? 'Open' : 'Closed'}</span></div><h3>${esc(p.title)}</h3>${lead}${rows}<div class="total">Total votes: ${t.total}</div></article>`;
  }).join('') || '<div class="card empty">No polls in this category yet.</div>';
}
function renderAdmin() {
  $('loginView').hidden = isAdmin(); $('adminView').hidden = !isAdmin();
  $('adminPolls').innerHTML = db.polls.map(p => `<div class="ap"><div><b>${esc(p.title)}</b><small>${CATS[p.category]} • ${tally(p).total} votes • ${p.status}</small></div>
    <div class="acts"><button class="btn ghost sm" data-toggle="${p.id}">${p.status === 'open' ? 'Close' : 'Open'}</button><button class="btn danger-o sm" data-del="${p.id}">Delete</button></div></div>`).join('') || '<p class="muted">No polls yet.</p>';
}
function renderAll() { renderTop(); renderMetrics(); renderPollCards(); renderResults(); renderAdmin(); animateBars(); route(false); }

/* ---------- 6. Voting flow (anti-double-vote) ---------- */
function castVote(pid) {
  const p = db.polls.find(x => x.id === pid); if (!p || p.status !== 'open') return toast('This poll is closed.');
  if (!voter) { afterVoter = () => castVote(pid); return openVoterModal(); }
  if (myBallot(pid)) return toast('You have already voted in this poll.');
  if (!sel[pid]) return toast('Please select an option first.');
  const used = new Set(db.ballots.map(b => b.receipt));
  const ballot = {pollId: pid, optionId: sel[pid], key: voterKey(voter), name: voter.name, role: voter.role, receipt: newReceipt(used), time: Date.now()};
  db.ballots.push(ballot); delete sel[pid]; flashId = pid; save(); renderAll();
  toast(`Vote recorded! Receipt ${ballot.receipt}`);
  const card = $('poll_' + pid); if (card && card.scrollIntoView) card.scrollIntoView({behavior: 'smooth', block: 'center'});
  setTimeout(() => { flashId = null; }, 1800);
}
$('pollGrid').addEventListener('click', e => {
  const sw = e.target.closest('[data-switch]'), ct = e.target.closest('[data-cast]'), hd = e.target.closest('[data-hide]'), op = e.target.closest('.opt');
  if (sw) return openVoterModal();
  if (ct) return castVote(ct.dataset.cast);
  if (hd) { hidden[hd.dataset.hide] = !hidden[hd.dataset.hide]; localStorage.setItem(HIDE_KEY, JSON.stringify(hidden)); return renderPollCards(), animateBars(); }
  if (op && !op.classList.contains('locked')) {          // select without a full re-render so nothing flickers
    e.preventDefault(); const pid = op.dataset.poll; sel[pid] = op.dataset.opt;
    document.querySelectorAll(`[data-poll="${pid}"]`).forEach(x => x.classList.toggle('sel', x === op));
  }
});
$('filterPills').onclick = e => { const b = e.target.closest('button'); if (b) { filter = b.dataset.f; renderPollCards(); animateBars(); } };
$('search').oninput = e => { query = e.target.value; renderPollCards(); animateBars(); };
$('resPills').onclick = e => { const b = e.target.closest('button'); if (b) { resFilter = b.dataset.f; renderResults(); animateBars(); } };

/* ---------- 7. Voter pass modal ---------- */
function openVoterModal() {
  $('vDemo').innerHTML = '<option value="">— choose a demo voter —</option>' + DEMO_VOTERS.map((d, i) => `<option value="${i}">${esc(d[0])} (${esc(d[2])})</option>`).join('');
  $('vName').value = voter ? voter.name : ''; $('vRole').value = voter ? voter.role : 'Student — Class 10'; $('vId').value = voter ? voter.id : '';
  $('voterModal').hidden = false; $('vName').focus();
}
function fillDemo(d) { $('vName').value = d[0]; $('vRole').value = d[1]; $('vId').value = d[2]; }
$('vDemo').onchange = e => { if (e.target.value !== '') fillDemo(DEMO_VOTERS[+e.target.value]); };
$('vRandom').onclick = () => { // random demo voter with a fresh ID so judges can test unlimited ballots
  const base = DEMO_VOTERS[Math.floor(Math.random() * DEMO_VOTERS.length)];
  fillDemo([base[0].split(' ')[0] + ' ' + String.fromCharCode(65 + Math.floor(Math.random() * 26)) + '.', base[1], 'D-' + (1000 + Math.floor(Math.random() * 9000))]);
};
$('vCancel').onclick = () => { $('voterModal').hidden = true; afterVoter = null; };
$('voterModal').addEventListener('click', e => { if (e.target === $('voterModal')) $('vCancel').click(); });
$('voterForm').onsubmit = e => {
  e.preventDefault();
  voter = {name: $('vName').value.trim(), role: $('vRole').value, id: $('vId').value.trim()};
  localStorage.setItem(VOTER_KEY, JSON.stringify(voter)); $('voterModal').hidden = true; sel = {};
  renderAll(); toast(`Voter pass saved for ${voter.name}`);
  const f = afterVoter; afterVoter = null; if (f) setTimeout(f, 50);
};
$('voterPill').onclick = openVoterModal;

/* ---------- 8. Admin portal ---------- */
$('loginForm').onsubmit = e => {
  e.preventDefault();
  if ($('lUser').value.trim() === 'admin' && $('lPass').value === 'vote123') { localStorage.setItem(ADMIN_KEY, '1'); $('lErr').textContent = ''; $('lPass').value = ''; renderAll(); toast('Welcome, Election Commissioner'); }
  else $('lErr').textContent = 'Incorrect username or password.';
};
$('logoutBtn').onclick = () => { localStorage.removeItem(ADMIN_KEY); renderAll(); toast('Logged out'); };
function addOptRow(name = '', detail = '') {
  const rows = $('optRows'); if (rows.children.length >= 6) return toast('A poll can have at most 6 options.');
  const d = document.createElement('div'); d.className = 'optrow';
  d.innerHTML = `<input placeholder="Option / candidate name" value="${esc(name)}"><input placeholder="Detail (class, cost, dates...)" value="${esc(detail)}"><button type="button" aria-label="Remove option">&times;</button>`;
  rows.appendChild(d);
}
$('addOpt').onclick = () => addOptRow();
$('optRows').onclick = e => { if (e.target.closest('button')) { if ($('optRows').children.length <= 2) return toast('A poll needs at least 2 options.'); e.target.closest('.optrow').remove(); } };
$('pollForm').onsubmit = e => {
  e.preventDefault();
  const opts = [...$('optRows').children].map(r => [r.children[0].value.trim(), r.children[1].value.trim()]).filter(o => o[0]);
  if (opts.length < 2) return toast('Please add at least 2 options.');
  db.polls.unshift({id: uid(), tag: '', category: $('pCat').value, title: $('pTitle').value.trim(), desc: $('pDesc').value.trim(), status: 'open', options: opts.map(o => ({id: uid(), name: o[0], sub: o[1], note: ''}))});
  save(); $('pollForm').reset(); $('optRows').innerHTML = ''; addOptRow(); addOptRow(); renderAll(); toast('Poll published live!');
};
$('adminPolls').onclick = e => {
  const t = e.target.closest('[data-toggle]'), d = e.target.closest('[data-del]');
  if (t) { const p = db.polls.find(x => x.id === t.dataset.toggle); p.status = p.status === 'open' ? 'closed' : 'open'; save(); renderAll(); toast(`Poll ${p.status}`); }
  if (d && confirm('Delete this poll and all of its votes?')) { db.polls = db.polls.filter(p => p.id !== d.dataset.del); db.ballots = db.ballots.filter(b => b.pollId !== d.dataset.del); save(); renderAll(); toast('Poll deleted'); }
};
$('resetVotes').onclick = () => { if (confirm('Clear ALL votes in every poll?')) { db.ballots = []; sel = {}; lastPct = {}; save(); renderAll(); toast('All demo votes cleared'); } };
$('restoreBtn').onclick = () => { if (confirm('Restore the default Rising School polls and votes?')) { db = defaults(); sel = {}; lastPct = {}; save(); renderAll(); toast('Default polls restored'); } };

/* ---------- 9. Mobile menu & init ---------- */
$('menuBtn').onclick = () => { const nb = $('navbar'), o = !nb.classList.contains('open'); nb.classList.toggle('open', o); $('menuBtn').setAttribute('aria-expanded', o); };
window.addEventListener('resize', () => { if (window.innerWidth > 1100) $('navbar').classList.remove('open'); });
$('yr').textContent = new Date().getFullYear();
addOptRow(); addOptRow();
renderAll();
