const STORAGE_KEY = 'agenda-items-agenda-personal';
const tasksEl = document.querySelector('#tasks');
const form = document.querySelector('#task-form');
const filterEl = document.querySelector('#filter');
const searchEl = document.querySelector('#search');
const countEl = document.querySelector('#count');
const messageEl = document.querySelector('#form-message');
let tasks = [];
try { tasks = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { tasks = []; }
const today = new Date();
document.querySelector('#today-label').textContent = new Intl.DateTimeFormat('es-MX',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(today);
document.querySelector('#task-date').value = new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);

function persist(){
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); }
  catch { messageEl.textContent = 'No fue posible guardar en este navegador. Revisa el espacio disponible.'; }
}
function safe(text){
  return String(text || '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function prettyDate(value){
  if(!value) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
}
function render(){
  const q = searchEl.value.trim().toLocaleLowerCase('es-MX');
  const mode = filterEl.value;
  const visible = tasks.filter(t => {
    const matchesMode = mode === 'all' || (mode === 'pending' && !t.done) || (mode === 'done' && t.done) || (mode === 'important' && t.important);
    const haystack = [t.title,t.category,t.place,t.notes].join(' ').toLocaleLowerCase('es-MX');
    return matchesMode && haystack.includes(q);
  }).sort((a,b) => (a.date || '9999').localeCompare(b.date || '9999') || (a.time || '99:99').localeCompare(b.time || '99:99'));
  countEl.textContent = `${visible.length} ${visible.length === 1 ? 'actividad' : 'actividades'}`;
  tasksEl.replaceChildren();
  if(!visible.length){
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = tasks.length ? 'No hay actividades que coincidan con este filtro.' : 'Tu agenda está lista. Agrega tu primera actividad en el formulario.';
    tasksEl.append(empty);
    return;
  }
  for(const t of visible){
    const card = document.createElement('article');
    card.className = 'task' + (t.done ? ' completed' : '');
    const content = document.createElement('div');
    content.innerHTML = `<h3 class="task-title">${safe(t.title)}</h3><p class="task-meta">${safe(prettyDate(t.date))}${t.time ? ' · '+safe(t.time) : ''}${t.place ? ' · '+safe(t.place) : ''}</p><span class="tag">${safe(t.category)}${t.important ? ' · Importante' : ''}</span>${t.notes ? `<p class="task-notes">${safe(t.notes)}</p>` : ''}`;
    const actions = document.createElement('div');
    actions.className = 'actions';
    const done = document.createElement('button');
    done.type = 'button'; done.textContent = t.done ? '↶ Reabrir' : '✓ Completar';
    done.addEventListener('click',()=>{t.done=!t.done;persist();render();});
    const important = document.createElement('button');
    important.type='button'; important.textContent=t.important?'★ Importante':'☆ Marcar';
    important.setAttribute('aria-pressed',String(t.important));
    important.addEventListener('click',()=>{t.important=!t.important;persist();render();});
    const remove = document.createElement('button');
    remove.type='button'; remove.className='danger'; remove.textContent='Eliminar';
    remove.addEventListener('click',()=>{if(confirm('¿Eliminar esta actividad de tu agenda?')){tasks=tasks.filter(x=>x.id!==t.id);persist();render();}});
    actions.append(done,important,remove);
    card.append(content,actions);
    tasksEl.append(card);
  }
}
form.addEventListener('submit', event=>{
  event.preventDefault();
  const title = document.querySelector('#task-title').value.trim();
  if(!title) return;
  tasks.push({
    id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())+Math.random()),
    title,
    category: document.querySelector('#category').value,
    date: document.querySelector('#task-date').value,
    time: document.querySelector('#task-time').value,
    place: document.querySelector('#task-place').value.trim(),
    notes: document.querySelector('#task-notes').value.trim(),
    done:false, important:false, createdAt:new Date().toISOString()
  });
  persist();
  form.reset();
  document.querySelector('#task-date').value = new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
  messageEl.textContent = 'Actividad guardada correctamente.';
  render();
  document.querySelector('#task-title').focus();
});
filterEl.addEventListener('change',render);
searchEl.addEventListener('input',render);
render();

function updateConnection(){
  const online = navigator.onLine;
  document.querySelector('#connection').textContent = online ? 'En línea' : 'Sin conexión';
  document.querySelector('#cache-message').hidden = online;
}
window.addEventListener('online',updateConnection);
window.addEventListener('offline',updateConnection);
updateConnection();

if('serviceWorker' in navigator && /^https?:$/.test(location.protocol)){
  navigator.serviceWorker.register('./sw.js').catch(err=>console.error('No se pudo activar el modo sin conexión:',err));
}
