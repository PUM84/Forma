import {EXERCISES,BY_ID,TYPES,INTENSITIES} from './exercises.js';
import {KEY,isoDay,load,persist,seed,draftFor,saveDraft,normalizeSet,complete,removeWorkout,summarize,weekStats,validDay} from './journal.js';
import {createWellness} from './wellness.js';
const $=q=>document.querySelector(q);
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=isoDay();
const dateText=day=>new Date(day+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long'});
const fmt=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1}).format(n);
const view=$('#view');
let {state,warning}=load(localStorage,today);
let date=today,page='journal',edit=null,search='',group='',toastTimer;
let draft=draftFor(state,date);
$('#today').textContent=new Date(today+'T12:00:00').toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
function notice(text){$('#status').textContent=text;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#status').textContent='',6000)}
function commit(next){try{persist(localStorage,next)}catch{throw Error('Не удалось сохранить данные в браузере. Проверь доступ к локальному хранилищу.')}state=next}
function applyDraft(next){commit(saveDraft(state,next,today));draft=draftFor(state,date)}
function selectDay(day){if(!validDay(day,today))throw Error('Выбери корректную дату не позднее сегодняшней');date=day;draft=draftFor(state,date);edit=null}
function theme(value){document.documentElement.dataset.theme=value;$('#theme').textContent=value==='dark'?'Светлая тема':'Тёмная тема';$('#theme').setAttribute('aria-pressed',String(value==='dark'));try{localStorage.setItem(KEY+'-theme',value)}catch{}}
let preferred='light';try{preferred=localStorage.getItem(KEY+'-theme')==='dark'?'dark':'light'}catch{}theme(preferred);
function navigate(next){page=next;edit=null;document.querySelectorAll('[data-nav]').forEach(b=>{if(b.dataset.nav===next)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});render();window.scrollTo({top:0,behavior:'auto'})}
const option=(value,label,selected=false)=>`<option value="${escape(value)}"${selected?' selected':''}>${escape(label)}</option>`;
const kinds=['Смешанная','Силовая','Кардио'];
const sorted=()=>state.history.slice().sort((a,b)=>b.day.localeCompare(a.day));
function summaryText(w){const s=summarize(w);return `${s.exercises} упр. · ${s.sets} записей${s.seconds?` · ${fmt(s.seconds/60)} мин (кардио/статика)`:''}`}
function setText(ex,s){if(ex.type==='distance')return `${fmt(s.distance_km)} км · ${fmt(s.minutes)} мин · ${fmt(s.minutes/s.distance_km)} мин/км${s.watts?' · '+fmt(s.watts)+' Вт':''}`;if(ex.type==='time')return `${fmt(s.seconds)} сек`;return `${fmt(s.reps)} повт. · ${fmt(s.kg)} кг`}
function historyRow(w){return `<button class="history-row" data-action="detail" data-id="${escape(w.id)}"><span><strong>${escape(dateText(w.day))} · ${escape(w.kind)}</strong><small>${escape(summaryText(w))}${w.sample?' · пример':''}</small></span><span class="arrow">›</span></button>`}
function chart(){const series=weekStats(state.history,today),max=Math.max(1,...series.map(d=>d.minutes));return `<div class="chart" aria-label="Минуты кардио и статических упражнений за последние семь дней">${series.map(d=>`<div class="barcol"><div class="barspace"><div class="bar ${d.done?'':'no'} h${d.done?Math.max(3,Math.round(d.minutes/max*100)):3}"></div></div><b>${d.done?fmt(d.minutes):'·'}</b><small>${new Date(d.day+'T12:00:00').getDate()}</small></div>`).join('')}</div><p class="sub">Только кардио и упражнения на время. Силовые подходы не хронометрируются.</p>`}
const field=(key,label,value,min,max,step='1',required=true)=>`<label>${label}<input type="number" name="${key}" min="${min}" max="${max}" step="${step}" value="${escape(value)}" ${required?'required':''}></label>`;
function setForm(exercise){const ex=BY_ID[exercise.id],idx=edit?.id===ex.id?edit.index:null,s=idx!=null?exercise.sets[idx]:{};return `<form class="setform" data-form="set" data-id="${ex.id}" data-index="${idx??''}">
${ex.type==='distance'?field('distance_km','Дистанция, км',s.distance_km??'',.001,300,.001)+field('minutes','Время, мин',s.minutes??'',.1,1440,.1)+(['spin','recumbent','rowing'].includes(ex.id)?field('watts','Мощность, Вт (необязательно)',s.watts??'',1,1000,1,false):''):(ex.type==='time'?field('seconds','Время нагрузки, сек',s.seconds??'',1,3600):field('reps','Повторения',s.reps??'',1,1000)+field('kg',ex.type==='reps'?'Доп. вес, кг':'Вес, кг',s.kg??0,0,1000,.01))}
<label>Интенсивность<select name="intensity">${Object.entries(INTENSITIES).map(([v,l])=>option(v,l,v===(s.intensity??'moderate'))).join('')}</select></label>
<button class="primary" type="submit">${idx!=null?'Сохранить изменения':'+ Записать подход'}</button>
${idx!=null?'<button class="secondary wide" type="button" data-action="cancel-edit">Отмена</button>':''}</form>`}
function exerciseCard(ex){const x=BY_ID[ex.id];return `<article class="exercise"><div class="exercise-head"><div><h3>${escape(x.name)}</h3><small>${escape(x.group)}</small></div><button class="icon-btn" data-action="remove-ex" data-id="${x.id}" aria-label="Удалить упражнение ${escape(x.name)}">×</button></div>
${ex.sets.map((s,i)=>`<div class="setrow"><div><b>${i+1}.</b> ${escape(setText(x,s))}<br><span>${escape(INTENSITIES[s.intensity])}</span></div><div><button class="icon-btn" data-action="edit-set" data-id="${x.id}" data-index="${i}" aria-label="Изменить подход ${i+1}">Изм.</button><button class="icon-btn" data-action="remove-set" data-id="${x.id}" data-index="${i}" aria-label="Удалить подход ${i+1}">×</button></div></div>`).join('')}
${setForm(ex)}</article>`}
function journal(){
 const totals=state.history.reduce((a,w)=>{const s=summarize(w);return {sets:a.sets+s.sets,seconds:a.seconds+s.seconds}}, {sets:0,seconds:0});
 const week=weekStats(state.history,today).filter(x=>x.done).length,existing=state.history.find(w=>w.day===date);
 const ds=summarize(draft);
 return `<div class="hero"><div><p class="eyebrow">ДНЕВНИК ДВИЖЕНИЯ</p><h1>Твоя форма.<br>Твой ритм.</h1><p>Записывай упражнения, подходы и дистанции. Следи за историей в своём темпе.</p></div><div class="hero-figure"><strong>${week}</strong><small>занятий за 7 дней</small></div></div>
 <div class="metrics"><div class="metric"><small>Всего тренировок</small><strong>${state.history.length}</strong></div><div class="metric"><small>Записей в истории</small><strong>${totals.sets}</strong></div><div class="metric"><small>Кардио и статика</small><strong>${fmt(totals.seconds/60)} <span>мин</span></strong></div></div>
 <div class="workspace"><section class="panel"><div class="panel-title"><div><h2>Тренировка</h2><p class="sub">Черновик сохраняется автоматически</p></div><span class="chip">${existing?'Сохранена':'Черновик'}</span></div>
 <div class="form-grid"><label>Дата<input id="date" type="date" value="${date}" max="${today}" required></label><label>Тип занятия<select id="kind" ${existing?'disabled':''}>${kinds.map(k=>option(k,k,k===draft.kind)).join('')}</select></label></div>
 ${existing?`<p class="sub">На эту дату уже есть завершённая тренировка.</p><button class="primary wide" data-action="detail" data-id="${escape(existing.id)}">Посмотреть тренировку</button>`:`
 <div class="add"><label>Добавить упражнение<select id="exercise-select">${EXERCISES.filter(e=>!draft.exercises.some(x=>x.id===e.id)).map(e=>option(e.id,e.name)).join('')}</select></label><button class="secondary" data-action="add-ex" ${draft.exercises.length===EXERCISES.length?'disabled':''}>Добавить</button></div>
 ${draft.exercises.length?draft.exercises.map(exerciseCard).join(''):'<div class="empty">Выбери упражнение, чтобы начать запись.</div>'}
 <div class="save-row"><p class="sub">${ds.exercises} упр. · ${ds.sets} записей${ds.seconds?` · ${fmt(ds.seconds/60)} мин`:''}</p><button class="primary" data-action="finish" ${!draft.exercises.length||draft.exercises.some(e=>!e.sets.length)?'disabled':''}>Завершить тренировку</button></div>`}
 </section><div><section class="panel"><div class="panel-title"><div><h2>Последние 7 дней</h2><p class="sub">Тренировочная активность</p></div></div>${chart()}</section>
 <section class="panel"><div class="panel-title"><div><h2>Последние записи</h2><p class="sub">История тренировок</p></div></div>${sorted().slice(0,3).map(historyRow).join('')||'<p class="sub">История пока пуста.</p>'}<button class="secondary wide" data-nav="history">Вся история</button></section></div></div>`
}
function history(){return `<div class="heading"><h1>История тренировок</h1><p class="sub">Сохранённые занятия и их подробности.</p></div><div class="panel">${sorted().map(historyRow).join('')||'<p class="sub">Пока нет тренировок.</p>'}</div><section class="panel"><h2>Локальные данные журнала</h2><p class="sub">Примеры вымышлены. Записи, сделанные тобой, не покидают этот браузер. Сброс заменяет только данные данного демо.</p><button class="danger" data-action="reset">Сбросить журнал</button></section>`}
const groups=[...new Set(EXERCISES.map(e=>e.group))];
function catalogItems(){const rows=EXERCISES.filter(e=>(!group||e.group===group)&&e.name.toLowerCase().includes(search.toLowerCase().trim()));return rows.length?rows.map(e=>`<article class="catalog-item"><small>${escape(e.group)}</small><h3>${escape(e.name)}</h3><p>${escape(TYPES[e.type])}</p><button class="secondary wide" data-action="catalog-add" data-id="${e.id}">В тренировку</button></article>`).join(''):'<p class="sub">Ничего не найдено.</p>'}
function catalog(){return `<div class="heading"><h1>Упражнения</h1><p class="sub">${EXERCISES.length} упражнений, четыре формата записи.</p></div><div class="catalog-tools"><label>Поиск<input id="search" type="search" placeholder="Например, жим" value="${escape(search)}"></label><label>Категория<select id="group">${option('','Все категории',!group)}${groups.map(g=>option(g,g,group===g)).join('')}</select></label></div><div class="catalog-list" id="catalog-list">${catalogItems()}</div>`}
const wellness=createWellness({storage:localStorage,today,render,notice});
function render(){view.innerHTML=page==='journal'?journal():page==='history'?history():page==='catalog'?catalog():wellness.render(page)}
function openDetail(id){const w=state.history.find(x=>x.id===id);if(!w)return;const s=summarize(w);$('#detail-content').innerHTML=`<h2>${escape(w.kind)}</h2><p class="sub">${escape(dateText(w.day))}${w.sample?' · вымышленный пример':''}</p><div class="detail-metrics"><span>${s.sets} записей</span>${s.seconds?`<span>${fmt(s.seconds/60)} мин (кардио/статика)</span>`:''}<span>${fmt(s.volume)} кг объёма</span>${s.distance?'<span>'+fmt(s.distance)+' км</span>':''}</div>${w.exercises.map(e=>`<div class="detail-ex"><h3>${escape(BY_ID[e.id].name)}</h3>${e.sets.map((s,i)=>`<p>${i+1}. ${escape(setText(BY_ID[e.id],s))} · ${escape(INTENSITIES[s.intensity])}</p>`).join('')}</div>`).join('')}<button class="danger wide" data-action="delete-workout" data-id="${escape(w.id)}">Удалить запись</button>`;if(!$('#detail').open)$('#detail').showModal()}
function addExercise(id){if(!BY_ID[id])throw Error('Выбери упражнение');if(draft.exercises.some(e=>e.id===id))throw Error('Упражнение уже добавлено');applyDraft({...draft,exercises:[...draft.exercises,{id,sets:[]}]});edit=null}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 try{
 if(b.dataset.nav){navigate(b.dataset.nav);return}
 if(b.id==='theme'){theme(document.documentElement.dataset.theme==='dark'?'light':'dark');return}
 if(b.id==='close-detail'){$('#detail').close();return}
 const a=b.dataset.action;if(!a)return;
 const id=b.dataset.id,index=Number(b.dataset.index);
 if(wellness.action(a,id))return;
 if(a==='detail'){openDetail(id);return}
 if(a==='add-ex'){addExercise($('#exercise-select').value)}
 if(a==='catalog-add'){if(state.history.some(w=>w.day===date))selectDay(today);addExercise(id);navigate('journal');notice('Упражнение добавлено');return}
 if(a==='remove-ex'){applyDraft({...draft,exercises:draft.exercises.filter(x=>x.id!==id)});edit=null}
 if(a==='edit-set'){edit={id,index};render();view.querySelector(`form[data-id="${id}"] input`)?.focus();return}
 if(a==='cancel-edit')edit=null;
 if(a==='remove-set'){applyDraft({...draft,exercises:draft.exercises.map(x=>x.id===id?{...x,sets:x.sets.filter((_,i)=>i!==index)}:x)});edit=null}
 if(a==='finish'){const next=complete(state,draft,today);commit(next);draft=draftFor(state,date);render();openDetail(state.history.find(w=>w.day===date).id);notice('Тренировка сохранена');return}
 if(a==='delete-workout'){if(!confirm('Удалить эту локальную запись?'))return;commit(removeWorkout(state,id));$('#detail').close();draft=draftFor(state,date);notice('Запись удалена')}
 if(a==='reset'){if(!confirm('Заменить все локальные записи демопримерами?'))return;commit(seed(today));selectDay(today);notice('Демоданные восстановлены')}
 render();
 }catch(err){notice(err.message)}
});
document.addEventListener('submit',e=>{const form=e.target;if(!form.dataset.form)return;e.preventDefault();try{if(form.dataset.form!=='set'){wellness.submit(form,Object.fromEntries(new FormData(form)));return}const id=form.dataset.id,idx=form.dataset.index,values=Object.fromEntries(new FormData(form)),set=normalizeSet(id,values);applyDraft({...draft,exercises:draft.exercises.map(x=>x.id===id?{...x,sets:idx===''?[...x.sets,set]:x.sets.map((s,i)=>i===Number(idx)?set:s)}:x)});edit=null;render();notice('Подход сохранён в черновике')}catch(err){notice(err.message)}});
document.addEventListener('change',e=>{try{
 if(wellness.change(e.target))return;
 if(e.target.id==='date'){selectDay(e.target.value);render()}
 if(e.target.id==='kind'){applyDraft({...draft,kind:e.target.value})}
 if(e.target.id==='group'){group=e.target.value;$('#catalog-list').innerHTML=catalogItems()}
 }catch(err){notice(err.message);render()}});
document.addEventListener('input',e=>{if(wellness.input(e.target))return;if(e.target.id==='search'){search=e.target.value;$('#catalog-list').innerHTML=catalogItems()}});
render();if(warning)notice(warning);
