(() => {
"use strict";

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const STORE = "calligraphyCaliperSaveV1";
const defaults = {
  highScore:0, previousBest:0, levelsCompleted:[], totalChallenges:0, overallAttempts:0, overallCorrect:0,
  unlocked:1, settings:{sound:true,music:true,volume:.35,animations:true,difficulty:"normal"},
  achievements:[]
};
let save = loadSave();

function loadSave(){
  try{return {...defaults,...JSON.parse(localStorage.getItem(STORE)||"{}"),
    settings:{...defaults.settings,...(JSON.parse(localStorage.getItem(STORE)||"{}").settings||{})}};}
  catch{return structuredClone(defaults);}
}
function persist(){localStorage.setItem(STORE,JSON.stringify(save));}

const screens = ["menu","levels","game","help","settings","score","about"];
function showScreen(name){
  $$(".screen").forEach(s=>s.classList.remove("active"));
  const el = $("#"+name+"Screen");
  if(el){el.classList.add("active");}
  if(name==="score") renderScore();
  if(name==="help") requestAnimationFrame(drawHelp);
  if(name==="levels") updateLevelCards();
}

const level1 = [
  {name:"Quill Ferrule",w:18.2,range:[17.8,18.6],shape:"ferrule"},
  {name:"Nib Sleeve",w:22.2,range:[20.9,21.7],shape:"sleeve"},
  {name:"Wax Seal Disk",w:25.6,range:[25.1,26.1],shape:"disk"},
  {name:"Parchment Rivet",w:16.8,range:[17.2,18.0],shape:"rivet"},
  {name:"Ink Collar",w:29.3,range:[28.8,29.8],shape:"collar"},
  {name:"Brass Escutcheon",w:23.7,range:[24.2,24.8],shape:"disk"},
  {name:"Binding Eyelet",w:19.9,range:[19.5,20.4],shape:"eyelet"},
  {name:"Master's Folio Pin",w:27.1,range:[26.6,27.6],shape:"rivet"}
];
const level2 = [
  {name:"Crown Filigree",w:31.2,range:[30.9,31.5]},
  {name:"Royal Vellum Clip",w:18.7,range:[19.0,19.4]},
  {name:"Scribe's Agraffe",w:26.1,range:[25.8,26.4]},
  {name:"Gilded Margin Pin",w:22.8,range:[22.2,22.6]},
  {name:"Emperor's Ferrule",w:34.6,range:[34.3,34.9]},
  {name:"Illuminator's Wash",w:20.3,range:[20.0,20.6]},
  {name:"Archive Key Plate",w:28.9,range:[28.6,29.2]},
  {name:"Vellum Guard",w:24.4,range:[24.1,24.7]},
  {name:"Gold Monogram",w:32.7,range:[32.4,33.0]},
  {name:"Notary's Rosette",w:17.6,range:[17.3,17.9]},
  {name:"Ceremonial Spacer",w:27.5,range:[27.2,27.8]},
  {name:"Master Caliper Knob",w:30.4,range:[30.1,30.7]}
];

let audioCtx=null, musicTimer=null;
function ensureAudio(){if(!audioCtx)audioCtx=new (window.AudioContext||window.webkitAudioContext)();}
function tone(freq=440,duration=.08,type="sine",gain=.08){
  if(!save.settings.sound)return;
  ensureAudio();
  const o=audioCtx.createOscillator(),g=audioCtx.createGain();
  o.type=type;o.frequency.value=freq;
  g.gain.value=gain*save.settings.volume;
  o.connect(g).connect(audioCtx.destination);o.start();g.gain.exponentialRampToValueAtTime(.0001,audioCtx.currentTime+duration);o.stop(audioCtx.currentTime+duration);
}
function buttonSound(){tone(520,.05,"triangle",.06);}
function startMusic(){
  if(musicTimer||!save.settings.music)return;
  musicTimer=setInterval(()=>{if(save.settings.music)tone([196,220,247][Math.floor(Math.random()*3)],.18,"sine",.025)},2200);
}
function stopMusic(){clearInterval(musicTimer);musicTimer=null;}

let state=null, raf=0, lastTime=0;
const canvas=$("#gameCanvas"), ctx=canvas.getContext("2d");
const spills=[{x:.18,y:.65,r:27,speed:.00012},{x:.74,y:.48,r:24,speed:-.0001},{x:.48,y:.78,r:20,speed:.00009}];

function startLevel(level){
  showScreen("game");
  const source=level===1?level1:level2;
  const total=source.length;
  state={level,index:0,source:[...source],jaw:source[0].w,friction:"high",score:0,combo:1,attempts:0,correct:0,
    remaining:total,total,completed:0,time: level===1?180:150,paused:false,ended:false,started:performance.now(),wrongHint:false};
  $("#frictionControls").style.display=level===2?"flex":"none";
  setFriction("high");
  loadChallenge();
  updateHUD();
  cancelAnimationFrame(raf);lastTime=performance.now();raf=requestAnimationFrame(gameLoop);
  startMusic();
  tone(330,.12,"triangle",.08);
  if(level===1) toast("Lesson: align the jaws, compare the range, then sort.");
}

function loadChallenge(){
  if(!state)return;
  const p=state.source[state.index];
  $("#partName").textContent=p.name;
  $("#partWidth").textContent=p.w.toFixed(1)+" mm";
  $("#toleranceValue").textContent=p.range[0].toFixed(1)+" – "+p.range[1].toFixed(1)+" mm";
  $("#challengeTitle").textContent=state.level===1?"Apprentice Trial":"Master's Challenge";
  $("#challengeText").textContent=state.level===1&&state.index===0?"Close the jaws around the stamped width.":"Align jaws to the stamped width.";
  $("#hintText").textContent=state.level===1?"Hint: Use ← / → for fine adjustment.":"Switch friction to control precision.";
  state.jaw=p.w;
  $("#jawSlider").value=state.jaw;
  updateJawReadout();
  updateHUD();
  if(state.level===2) spills.forEach((s,i)=>{s.x=[.12,.74,.48][i];});
}

function setJaw(v){
  if(!state||state.paused)return;
  v=Math.max(10,Math.min(60,v));
  state.jaw=Number(v.toFixed(1));
  state.jaw=Math.max(10,Math.min(60,state.jaw));
  $("#jawSlider").value=state.jaw;
  updateJawReadout();
}
function updateJawReadout(){
  $("#measuredValue").textContent=(state?.jaw||0).toFixed(1)+" mm";
}

function setFriction(mode){
  state.friction=mode;
  $$(".friction").forEach(b=>b.classList.toggle("active",b.dataset.friction===mode));
  $("#frictionHigh").classList.toggle("active",mode==="high");
  $("#frictionZero").classList.toggle("active",mode==="zero");
  if(mode==="high")$("#jawSlider").step=".1";else $("#jawSlider").step=".5";
  toast(mode==="high"?"High friction: controlled movement":"Zero friction: rapid movement");
}

function categoryFor(w,range){if(w<range[0])return "under";if(w>range[1])return "over";return "within";}
function sortPart(tray){
  if(!state||state.paused||state.ended)return;
  const p=state.source[state.index];
  state.attempts++;
  save.overallAttempts++;
  const trueCat=categoryFor(p.w,p.range);
  const measured=state.jaw;
  const alignment=Math.abs(measured-p.w)<=.11;
  if(tray===trueCat&&alignment){
    state.correct++;save.overallCorrect++;save.totalChallenges++;
    const points=(state.level===1?100:150)+Math.round(state.combo*25)+(alignment?25:0);
    state.score+=points;state.combo=Math.min(8,state.combo+1);state.completed++;
    save.highScore=Math.max(save.highScore,state.score);
    $(`[data-tray="${tray}"]`).classList.remove("flash-good");void $(`[data-tray="${tray}"]`).offsetWidth;$(`[data-tray="${tray}"]`).classList.add("flash-good");
    tone(660,.12,"triangle",.09);setTimeout(()=>tone(880,.15,"triangle",.07),90);
    achievementCheck();
    if(state.completed>=state.total){
      completeLevel();
      return;
    }
    state.index++;
    updateHUD();loadChallenge();
  }else{
    state.combo=1;state.score=Math.max(0,state.score-30);
    $(`[data-tray="${tray}"]`).classList.remove("flash-bad");void $(`[data-tray="${tray}"]`).offsetWidth;$(`[data-tray="${tray}"]`).classList.add("flash-bad");
    tone(145,.22,"sawtooth",.08);
    toast(!alignment?"The jaws are not aligned closely enough.":"That tray does not match the tolerance.");
  }
  persist();updateHUD();
}

function accuracy(){if(!state)return 100;return state.attempts?Math.round(state.correct/state.attempts*100):100;}
function updateHUD(){
  if(!state)return;
  $("#scoreValue").textContent=state.score;
  $("#bestValue").textContent=save.highScore;
  $("#levelValue").textContent=state.level;
  $("#accuracyValue").textContent=accuracy()+"%";
  $("#comboValue").textContent="×"+state.combo;
  $("#partsValue").textContent=state.total-state.completed;
  $("#timerValue").textContent=formatTime(state.time);
  $("#progressBar").style.width=(state.completed/state.total*100)+"%";
  $("#categoryHint").textContent=state.level===1?"Below / within / above":"Account for the stamped tolerance";
}
function formatTime(s){s=Math.max(0,Math.ceil(s));return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");}

function completeLevel(){
  state.ended=true;cancelAnimationFrame(raf);
  updateHUD();
  save.previousBest=Math.max(save.previousBest,save.highScore);
  if(!save.levelsCompleted.includes(state.level))save.levelsCompleted.push(state.level);
  save.unlocked=Math.max(save.unlocked,state.level===1?2:2);
  persist();
  const acc=accuracy(), stars=acc>=95?3:acc>=80?2:1;
  unlockAchievement(state.level===1?"Master Measurer":"Precision Champion");
  modal(`<h2>Level ${state.level===1?"I":"II"} Completed</h2><div class="stars">${"★".repeat(stars)+"☆".repeat(3-stars)}</div>
    <p><b>Score:</b> ${state.score}<br><b>Accuracy:</b> ${acc}%</p>
    <p>${state.level===1?"Level 2 — The Master's Challenge is now unlocked.":"The Royal Atelier recognizes your mastery."}</p>
    <div class="modal-actions"><button class="gold-button" data-modal-action="again">Play Again</button>
    ${state.level===1?'<button class="gold-button" data-modal-action="level2">Enter Level 2</button>':''}
    <button class="gold-button" data-modal-action="menu">Main Menu</button></div>`);
  burst(18);
  tone(523,.18,"triangle",.1);setTimeout(()=>tone(659,.18,"triangle",.1),160);setTimeout(()=>tone(784,.28,"triangle",.1),320);
}
function gameOver(){
  state.ended=true;cancelAnimationFrame(raf);
  modal(`<h2>Workshop Closed</h2><p>The timer expired before the folio was complete.</p>
    <p><b>Score:</b> ${state.score}<br><b>Completed:</b> ${state.completed}/${state.total}</p>
    <div class="modal-actions"><button class="gold-button" data-modal-action="again">Instant Restart</button><button class="gold-button" data-modal-action="menu">Main Menu</button></div>`);
}

function gameLoop(now){
  if(!state||state.ended)return;
  const dt=Math.min(.05,(now-lastTime)/1000||0);lastTime=now;
  if(!state.paused){
    state.time-=dt;
    if(state.time<=0){updateHUD();gameOver();return;}
    if(state.level===2){
      spills.forEach(s=>{s.x+=s.speed*dt*1000;if(s.x<.08||s.x>.92)s.speed*=-1;
        if(Math.abs(s.x-.5)<.08&&checkCaliperSpill(s)){state.time=Math.max(0,state.time-2);toast("Ink spill! 2 seconds lost.");s.x=s.x<.5?.92:.08;}
      });
    }
  }
  updateHUD();
  drawGame(now);
  raf=requestAnimationFrame(gameLoop);
}

function checkCaliperSpill(s){
  const jawHalf=state.jaw/60*250;
  const cx=canvas.width/2,jawLeft=cx-jawHalf,jawRight=cx+jawHalf;
  const sx=s.x*canvas.width,sy=s.y*canvas.height;
  return sy>canvas.height*.52&&((jawLeft-sx)*(jawLeft-sx)+(canvas.height*.55-sy)*(canvas.height*.55-sy)<s.r*s.r||
    (jawRight-sx)*(jawRight-sx)+(canvas.height*.55-sy)*(canvas.height*.55-sy)<s.r*s.r);
}

function drawGame(now){
  const w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);
  const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,"#dec88e");g.addColorStop(1,"#aa854b");ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  ctx.fillStyle="#0001";ctx.fillRect(0,h*.72,w,h*.28);
  ctx.strokeStyle="#80603a";ctx.lineWidth=2;
  for(let x=20;x<w;x+=30){ctx.beginPath();ctx.moveTo(x,h*.72);ctx.lineTo(x,h*.78);ctx.stroke();}
  drawPart(w,h);
  drawCaliper(w,h);
  if(state.level===2)drawSpills(w,h,now);
  if(save.settings.animations){
    ctx.fillStyle="#fff6";for(let i=0;i<5;i++){ctx.beginPath();ctx.arc((now*.015+i*173)%w,(h*.2+Math.sin(now*.001+i)*15)%h,1.5,0,7);ctx.fill();}
  }
}

function drawPart(w,h){
  const p=state.source[state.index], pw=Math.max(30,p.w*5), cx=w*.5, y=h*.32;
  ctx.save();ctx.translate(cx,y);
  ctx.fillStyle="#b8a98d";ctx.strokeStyle="#59483b";ctx.lineWidth=3;
  if(p.shape==="disk"||p.shape==="rosette"){ctx.beginPath();ctx.arc(0,0,pw*.32,0,7);ctx.fill();ctx.stroke();ctx.beginPath();ctx.arc(0,0,pw*.08,0,7);ctx.fillStyle="#5c4938";ctx.fill();}
  else if(p.shape==="eyelet"){ctx.beginPath();ctx.arc(0,0,pw*.28,0,7);ctx.fill();ctx.stroke();ctx.beginPath();ctx.arc(0,0,pw*.1,0,7);ctx.fillStyle="#dec88e";ctx.fill();}
  else{ctx.fillRect(-pw/2,-18,pw,36);ctx.strokeRect(-pw/2,-18,pw,36);ctx.fillStyle="#816e55";ctx.fillRect(-pw/2,-8,pw,16);}
  ctx.restore();
  ctx.fillStyle="#2e231b";ctx.font="16px Georgia";ctx.textAlign="center";ctx.fillText(p.name,cx,y+55);
}

function drawCaliper(w,h){
  const jawHalf=state.jaw/60*250,cx=w/2;
  ctx.save();
  ctx.shadowColor="#0007";ctx.shadowBlur=12;
  const beam=ctx.createLinearGradient(0,h*.55,0,h*.69);beam.addColorStop(0,"#f1d778");beam.addColorStop(.5,"#997438");beam.addColorStop(1,"#604527");
  ctx.fillStyle=beam;ctx.strokeStyle="#4c3922";ctx.lineWidth=3;
  ctx.fillRect(95,h*.57,w-190,34);ctx.strokeRect(95,h*.57,w-190,34);
  ctx.fillStyle="#d9bc65";
  const left=cx-jawHalf,right=cx+jawHalf;
  ctx.fillRect(left-12,h*.40,24,h*.34);ctx.strokeRect(left-12,h*.40,24,h*.34);
  ctx.fillRect(right-12,h*.40,24,h*.34);ctx.strokeRect(right-12,h*.40,24,h*.34);
  ctx.fillRect(left-7,h*.68,14,85);ctx.fillRect(right-7,h*.68,14,85);
  ctx.restore();
  ctx.fillStyle="#2d2118";ctx.font="bold 13px Georgia";ctx.textAlign="center";
  ctx.fillText(state.jaw.toFixed(1)+" mm",cx,h*.87);
  ctx.strokeStyle="#3a291d";ctx.lineWidth=1;
  for(let i=0;i<21;i++){const x=120+i*(w-240)/20;ctx.beginPath();ctx.moveTo(x,h*.58);ctx.lineTo(x,h*.58+(i%5===0?12:7));ctx.stroke();}
}

function drawSpills(w,h,now){
  spills.forEach((s,i)=>{
    ctx.save();ctx.translate(s.x*w,s.y*h);ctx.rotate(now*.0001*(i%2?1:-1));
    ctx.fillStyle="rgba(38,20,45,.9)";
    ctx.beginPath();
    for(let a=0;a<7;a++){const ang=a/7*Math.PI*2,r=s.r*(.78+((a*7+i)%3)*.13);ctx.lineTo(Math.cos(ang)*r,Math.sin(ang)*r*.7);}
    ctx.closePath();ctx.fill();ctx.restore();
  });
}

let particles=[];
function burst(n){
  particles=[];for(let i=0;i<n;i++)particles.push({x:innerWidth/2,y:innerHeight/2,vx:(Math.random()-0.5)*8,vy:(Math.random()-0.8)*8,l:100});
  const loop=()=>{if(!particles.length)return;particles.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.vy+=.15;p.l--;});particles=particles.filter(p=>p.l>0);requestAnimationFrame(loop)};
  loop();
}

function modal(html){
  $("#modalContent").innerHTML=html+"";
  $("#modal").classList.remove("hidden");
  $$("#modalContent [data-modal-action]").forEach(b=>b.onclick=()=>{
    $("#modal").classList.add("hidden");
    const act=b.dataset.modalAction;
    if(act==="again"&&state)startLevel(state.level);
    if(act==="level2")startLevel(2);
    if(act==="menu")showScreen("menu");
  });
}
function pauseGame(){
  if(!state||state.ended)return;
  state.paused=true;
  modal(`<h2>Paused</h2><div class="modal-actions">
    <button class="gold-button" data-modal-action="resume">Resume</button>
    <button class="gold-button" data-modal-action="restart">Restart Level</button>
    <button class="gold-button" data-modal-action="help">How to Play</button>
    <button class="gold-button" data-modal-action="settings">Settings</button>
    <button class="gold-button" data-modal-action="menu">Main Menu</button></div>`);
  $$("#modalContent [data-modal-action]").forEach(b=>b.onclick=()=>{
    const act=b.dataset.modalAction;
    $("#modal").classList.add("hidden");
    if(act==="resume"){state.paused=false;lastTime=performance.now();}
    if(act==="restart")startLevel(state.level);
    if(act==="help"){state.paused=false;showScreen("help");}
    if(act==="settings"){state.paused=false;showScreen("settings");}
    if(act==="menu"){cancelAnimationFrame(raf);showScreen("menu");}
  });
}

function toast(text){
  const t=$("#toast");t.textContent=text;t.classList.add("show");clearTimeout(t.timer);t.timer=setTimeout(()=>t.classList.remove("show"),2200);
}
function unlockAchievement(name){
  if(save.achievements.includes(name))return;
  save.achievements.push(name);persist();toast("Achievement unlocked: "+name);
}
function achievementCheck(){
  if(!save.achievements.includes("First Precision"))unlockAchievement("First Precision");
  if(state.correct===1&&Math.abs(state.jaw-state.source[state.index].w)<=.11)unlockAchievement("Perfect Alignment");
  if(state.level===2&&save.achievements.includes("Ink Dodger")){}
  if(save.totalChallenges>=8)unlockAchievement("Master Measurer");
}

function drawHelp(){
  const c=$("#helpCanvas"),x=c.getContext("2d");x.clearRect(0,0,c.width,c.height);
  x.fillStyle="#d9c58f";x.fillRect(0,0,c.width,c.height);
  x.fillStyle="#b89a57";x.fillRect(80,55,600,22);
  x.fillStyle="#dcca82";x.fillRect(270,35,22,105);x.fillRect(470,35,22,105);
  x.fillStyle="#5a4530";x.font="18px Georgia";x.textAlign="center";x.fillText("OPEN JAWS",381,145);x.fillText("COMPARE WIDTH",381,165);
  x.fillStyle="#59352d";x.fillRect(330,78,105,20);
}

function updateLevelCards(){
  $("#level2Card").classList.toggle("locked",save.unlocked<2);
  const b=$("#level2Card button");b.disabled=save.unlocked<2;
}
function renderScore(){
  $("#ledger").innerHTML=`<div>Highest score<b>${save.highScore}</b></div><div>Previous best<b>${save.previousBest}</b></div>
    <div>Levels completed<b>${save.levelsCompleted.length}</b></div><div>Total challenges<b>${save.totalChallenges}</b></div>
    <div>Overall accuracy<b>${save.overallAttempts?Math.round(save.overallCorrect/save.overallAttempts*100):100}%</b></div>
    <div>Achievements<b>${save.achievements.length}</b></div>`;
}

function applySettings(){
  $("#soundToggle").checked=save.settings.sound;$("#musicToggle").checked=save.settings.music;
  $("#volumeControl").value=save.settings.volume;$("#animationToggle").checked=save.settings.animations;
  $("#difficultySelect").value=save.settings.difficulty;
}

// Navigation
$$("[data-action]").forEach(b=>b.onclick=()=>{buttonSound();const a=b.dataset.action;if(a==="play")showScreen("levels");else showScreen(a==="levels"?"levels":a==="help"?"help":a==="settings"?"settings":a==="scoreboard"?"score":"about");});
$$("[data-back]").forEach(b=>b.onclick=()=>{buttonSound();showScreen("menu");});
$$("[data-start-level]").forEach(b=>b.onclick=()=>{buttonSound();const n=+b.dataset.startLevel;if(n===2&&save.unlocked<2){toast("Complete Level 1 to unlock.");return;}startLevel(n);});
$("#pauseButton").onclick=pauseGame;
$$("[data-tray]").forEach(b=>b.onclick=()=>{buttonSound();sortPart(b.dataset.tray);});
$("#frictionHigh").onclick=()=>{buttonSound();setFriction("high")};$("#frictionZero").onclick=()=>{buttonSound();setFriction("zero")};

$("#jawSlider").addEventListener("input",e=>setJaw(+e.target.value));
$("#jawMinus").onclick=()=>{buttonSound();setJaw(state.jaw-(state.friction==="high"?.2:.5));};
$("#jawPlus").onclick=()=>{buttonSound();setJaw(state.jaw+(state.friction==="high"?.2:.5));};

let dragging=false;
canvas.addEventListener("pointerdown",e=>{dragging=true;canvas.setPointerCapture(e.pointerId);adjustJawPointer(e)});
canvas.addEventListener("pointermove",e=>{if(dragging)adjustJawPointer(e)});
canvas.addEventListener("pointerup",()=>dragging=false);
function adjustJawPointer(e){
  if(!state)return;
  const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*(canvas.width/r.width);
  const cx=canvas.width/2, jaw= (Math.abs(x-cx)/250)*60;
  setJaw(jaw);
}

window.addEventListener("keydown",e=>{
  if(!state||state.paused)return;
  if(["ArrowLeft","a","A"].includes(e.key)){e.preventDefault();setJaw(state.jaw-(state.friction==="high"?.1:.5));}
  if(["ArrowRight","d","D"].includes(e.key)){e.preventDefault();setJaw(state.jaw+(state.friction==="high"?.1:.5));}
  if(e.key==="Escape")pauseGame();
  if(e.key==="Enter")sortPart("within");
});

$("#soundToggle").onchange=e=>{save.settings.sound=e.target.checked;persist();buttonSound()};
$("#musicToggle").onchange=e=>{save.settings.music=e.target.checked;persist();save.settings.music?startMusic():stopMusic()};
$("#volumeControl").oninput=e=>{save.settings.volume=+e.target.value;persist()};
$("#animationToggle").onchange=e=>{save.settings.animations=e.target.checked;persist()};
$("#difficultySelect").onchange=e=>{save.settings.difficulty=e.target.value;persist()};
$("#resetProgress").onclick=()=>{
  modal(`<h2>Reset all progress?</h2><p>This cannot be undone.</p><div class="modal-actions"><button class="danger-button" id="confirmReset">Reset</button><button class="gold-button" data-modal-action="cancel">Cancel</button></div>`);
  $("#confirmReset").onclick=()=>{save=structuredClone(defaults);persist();applySettings();$("#modal").classList.add("hidden");toast("Progress reset.");renderScore();updateLevelCards()};
  $$("#modalContent [data-modal-action]").forEach(b=>b.onclick=()=>$("#modal").classList.add("hidden"));
};

// Loading
let load=0;
const loadTimer=setInterval(()=>{
  load+=12;$("#loadingBar").style.width=Math.min(load,100)+"%";
  if(load>=100){clearInterval(loadTimer);setTimeout(()=>{$("#loadingScreen").classList.add("done");applySettings();updateLevelCards();},250);}
},90);
applySettings();
updateLevelCards();
})();
