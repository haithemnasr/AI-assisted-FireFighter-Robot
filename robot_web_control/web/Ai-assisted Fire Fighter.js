/* ========================================
   CONFIG - UPDATE THESE IP ADDRESSES
   ======================================== */
let ROBOT_BASE = "http://192.168.1.118"; // ESP32 Controller IP
let STREAM_URL = "http://192.168.1.187:8000/video_feed"; // PC IP_Python YOLO stream

// Sensor thresholds for map marking
const OBSTACLE_MARK_DIST_CM = 20; // Mark obstacle if closer than 20cm
const FLAMME_FIRE_THRESHOLD = 500; // Analog threshold for flame sensors (adjust if needed)

/* ========================================
   INITIALIZATION
   ======================================== */
document.getElementById('robotIp').innerText = ROBOT_BASE;
document.getElementById('robotIpInput').value = ROBOT_BASE;

function loadVideoStream() {
  document.getElementById('videoStream').src = STREAM_URL + "?t=" + Date.now();
}
loadVideoStream();

/* ========================================
   POLLING AND UI STATE
   ======================================== */
const pollIntervalMs = 1000;
let alarmPlaying = false;
let audioCtx, oscillator;
let history = [];

/* ========================================
   GRID MAP CONFIG
   ======================================== */
const GRID_ROWS = 15;
const GRID_COLS = 15;
const canvas = document.getElementById('gridMap');
const ctx = canvas.getContext('2d');
let cellSize = Math.floor(canvas.width / GRID_COLS);
let mapGrid = []; // 0 free, 1 obstacle, 2 fire
let path = [];    // array of {x,y}
let robot = {
  x: Math.floor(GRID_COLS/2),
  y: Math.floor(GRID_ROWS/2),
  orient: 0 // 0=N,1=E,2=S,3=W
};
const ORIENT_LABEL = ['N','E','S','W'];

/* ========================================
   LOGGING & HISTORY
   ======================================== */
function logEvent(txt){
  const t = new Date().toLocaleTimeString();
  const el = document.getElementById('eventLog');
  el.innerHTML = "["+t+"] " + txt + "\n" + el.innerHTML;
}

function addHistory(txt){
  const t = new Date().toLocaleString();
  history.unshift({t,txt});
  if(history.length>80) history.pop();
  renderHistory();
}

function renderHistory(){
  const el = document.getElementById('historyList');
  el.innerHTML = history.map(h=>`<div style="padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.02)"><strong>${h.txt}</strong><div class="small">${h.t}</div></div>`).join('');
  document.getElementById('lastUpdate').innerText = history.length? history[0].t : "--";
}

/* ========================================
   MAP FUNCTIONS
   ======================================== */
function initMap(){
  mapGrid = Array.from({length:GRID_ROWS}, ()=> Array(GRID_COLS).fill(0));
  path = [];
  robot.x = Math.floor(GRID_COLS/2);
  robot.y = Math.floor(GRID_ROWS/2);
  robot.orient = 0;
  path.push({x:robot.x,y:robot.y});
  drawMap();
  updateOrientLabel();
}

function drawMap(highlightCell=null){
  cellSize = Math.floor(canvas.width / GRID_COLS);
  ctx.clearRect(0,0,canvas.width,canvas.height);

  // Draw grid cells
  for(let r=0;r<GRID_ROWS;r++){
    for(let c=0;c<GRID_COLS;c++){
      const x = c*cellSize;
      const y = r*cellSize;
      
      ctx.fillStyle = 'rgba(255,255,255,0.01)';
      ctx.fillRect(x,y,cellSize,cellSize);

      if(mapGrid[r][c] === 1){
        ctx.fillStyle = 'rgba(59,130,246,0.9)'; // blue obstacle
        ctx.fillRect(x+2,y+2,cellSize-4,cellSize-4);
      } else if(mapGrid[r][c] === 2){
        ctx.fillStyle = 'rgba(239,68,68,0.95)'; // red fire
        ctx.fillRect(x+2,y+2,cellSize-4,cellSize-4);
      }
      
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.strokeRect(x,y,cellSize,cellSize);
    }
  }

  // Draw path
  for(let i=0;i<path.length;i++){
    const p = path[i];
    const px = p.x*cellSize + cellSize/2;
    const py = p.y*cellSize + cellSize/2;
    const alpha = 0.12 + 0.88 * (i/path.length);
    ctx.fillStyle = `rgba(245,158,11,${alpha})`;
    ctx.beginPath();
    ctx.arc(px,py, cellSize*0.18, 0, Math.PI*2);
    ctx.fill();
  }

  // Draw robot
  const rx = robot.x*cellSize + cellSize/2;
  const ry = robot.y*cellSize + cellSize/2;
  ctx.fillStyle = 'rgba(16,185,129,0.95)';
  ctx.beginPath();
  ctx.arc(rx,ry, cellSize*0.28, 0, Math.PI*2);
  ctx.fill();
  
  // Orientation triangle
  ctx.fillStyle = 'rgba(6,95,70,0.95)';
  ctx.beginPath();
  const triSize = cellSize*0.22;
  let tx = rx, ty = ry - triSize;
  if(robot.orient === 1){ tx = rx + triSize; ty = ry; }
  if(robot.orient === 2){ tx = rx; ty = ry + triSize; }
  if(robot.orient === 3){ tx = rx - triSize; ty = ry; }
  ctx.moveTo(tx,ty);
  ctx.lineTo(rx - triSize*0.6, ry + triSize*0.6);
  ctx.lineTo(rx + triSize*0.6, ry + triSize*0.6);
  ctx.closePath();
  ctx.fill();

  if(highlightCell){
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.strokeRect(highlightCell.c*cellSize+1, highlightCell.r*cellSize+1, cellSize-2, cellSize-2);
  }
}

function updateOrientLabel(){
  document.getElementById('orientLabel').innerText = ORIENT_LABEL[robot.orient];
}

function moveRobotLocal(dir){
  let dx=0, dy=0;
  if(dir === 'FORWARD'){
    if(robot.orient === 0) dy = -1;
    if(robot.orient === 1) dx = 1;
    if(robot.orient === 2) dy = 1;
    if(robot.orient === 3) dx = -1;
  } else {
    if(robot.orient === 0) dy = 1;
    if(robot.orient === 1) dx = -1;
    if(robot.orient === 2) dy = -1;
    if(robot.orient === 3) dx = 1;
  }
  const nx = Math.max(0, Math.min(GRID_COLS-1, robot.x + dx));
  const ny = Math.max(0, Math.min(GRID_ROWS-1, robot.y + dy));
  
  if(mapGrid[ny][nx] === 1){
    logEvent("Movement blocked by obstacle on map");
    return false;
  }
  robot.x = nx; robot.y = ny;
  path.push({x:robot.x,y:robot.y});
  drawMap();
  return true;
}

function rotateRobotLeft(){
  robot.orient = (robot.orient + 3) % 4;
  updateOrientLabel();
  drawMap();
}

function rotateRobotRight(){
  robot.orient = (robot.orient + 1) % 4;
  updateOrientLabel();
  drawMap();
}

function markObstacleAhead(){
  let tx = robot.x, ty = robot.y;
  if(robot.orient === 0) ty -= 1;
  else if(robot.orient === 1) tx += 1;
  else if(robot.orient === 2) ty += 1;
  else tx -= 1;
  if(tx>=0 && tx<GRID_COLS && ty>=0 && ty<GRID_ROWS){
    mapGrid[ty][tx] = 1;
    drawMap();
    addHistory(`Obstacle marqué en (${tx},${ty})`);
  }
}

function markFireAtAhead(){
  let tx = robot.x, ty = robot.y;
  if(robot.orient === 0) ty -= 1;
  else if(robot.orient === 1) tx += 1;
  else if(robot.orient === 2) ty += 1;
  else tx -= 1;
  if(tx>=0 && tx<GRID_COLS && ty>=0 && ty<GRID_ROWS){
    mapGrid[ty][tx] = 2;
    drawMap();
    addHistory(`Feu marqué en (${tx},${ty})`);
  }
}

function clearMap(){
  initMap();
  addHistory("Carte réinitialisée");
}

let replayTimer = null;
function replayPath(){
  if(replayTimer) return;
  const steps = [...path];
  let i = 0;
  initMap();
  replayTimer = setInterval(()=>{
    if(i >= steps.length){
      clearInterval(replayTimer);
      replayTimer = null;
      drawMap();
      return;
    }
    robot.x = steps[i].x;
    robot.y = steps[i].y;
    drawMap();
    i++;
  }, 220);
}

/* ========================================
   NETWORK FUNCTIONS
   ======================================== */
async function fetchJson(path){
  try{
    const r = await fetch(ROBOT_BASE + path, {cache:'no-cache'});
    if(!r.ok) throw new Error('http '+r.status);
    return await r.json();
  }catch(e){ 
    console.warn('fetchJson fail',e); 
    return null; 
  }
}

async function fetchText(path){
  try{
    const r = await fetch(ROBOT_BASE + path, {cache:'no-cache'});
    if(!r.ok) throw new Error('http '+r.status);
    return (await r.text()).trim();
  }catch(e){ 
    console.warn('fetchText fail',e); 
    return null; 
  }
}

function safeFetch(path){
  fetch(ROBOT_BASE + path, {method:'GET', cache:'no-cache'})
    .then(r=>{
      if(!r.ok) throw new Error("status "+r.status);
      return r.text();
    })
    .then(t=>console.log("ok",path,t))
    .catch(e=>{
      logEvent('Erreur fetch ' + path + ' : ' + e.message);
      document.getElementById('connStatus').innerText = 'ERR';
    });
}

/* ========================================
   UI ACTIONS AND COMMANDS
   ======================================== */
function cmd(name){
  safeFetch('/' + name);
  logEvent("Commande envoyée: " + name.toUpperCase());
  addHistory("CMD: " + name.toUpperCase());
  
  name = name.toUpperCase();
  if(name === 'FORWARD') moveRobotLocal('FORWARD');
  else if(name === 'BACKWARD') moveRobotLocal('BACKWARD');
  else if(name === 'LEFT') rotateRobotLeft();
  else if(name === 'RIGHT') rotateRobotRight();
  else if(name === 'STOP') {/* no move */ }
  else if(name === 'SPRAY') addHistory('SPRAY manuelle');
}

function setMode(m){
  if(m === 'auto') {
    safeFetch('/auto');
    document.getElementById('modeBadge').className = 'badge warn';
    document.getElementById('modeBadge').innerText = 'Mode: AUTO';
    logEvent('Mode AUTO activé - Navigation autonome');
  } else {
    safeFetch('/manual');
    document.getElementById('modeBadge').className = 'badge ok';
    document.getElementById('modeBadge').innerText = 'Mode: MANUAL';
    logEvent('Mode MANUAL activé - Controle par interface');
  }
  addHistory('Mode => ' + m.toUpperCase());
}

function emergencyStop(){
  safeFetch('/stop');
  logEvent('EMERGENCY STOP activé');
  addHistory('EMERGENCY STOP');
  deactivateAlarm();
}

/* ========================================
   ALARM CONTROL
   ======================================== */
function activateAlarm(){
  if(alarmPlaying) return;
  alarmPlaying = true;
  document.getElementById('alertOverlay').classList.add('show');
  document.body.style.transition = 'background .5s';
  document.body.style.background = 'linear-gradient(180deg,#3b0f0f 0%, #2a0d0d 100%)';
  
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    oscillator = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = 880;
    gain.gain.value = 0.02;
    oscillator.connect(gain);
    gain.connect(audioCtx.destination);
    oscillator.start();
    let up = true;
    window.alarmInterval = setInterval(()=> {
      oscillator.frequency.value = up?880:660;
      up = !up;
    }, 400);
  } catch(e){ console.warn('Audio failed', e); }
  
  logEvent('ALERTE: FIRE DETECTED !');
  addHistory('ALERTE: FIRE');
}

function deactivateAlarm(){
  if(!alarmPlaying) return;
  alarmPlaying = false;
  document.getElementById('alertOverlay').classList.remove('show');
  document.body.style.background = 'linear-gradient(180deg,#071428 0%, #081428 100%)';
  
  try {
    if(window.alarmInterval) clearInterval(window.alarmInterval);
    if(oscillator){ oscillator.stop(); oscillator.disconnect(); }
    if(audioCtx){ audioCtx.close(); }
  } catch(e){}
  
  logEvent('Alarm cleared');
}

/* ========================================
   MAIN POLL STATUS
   ======================================== */
let lastIAstate = 'NO_FIRE';

async function pollStatus(){
  // IA status (from camera detection)
  const ia = await fetchText('/ia_status');
  if(ia){
    document.getElementById('iaState').innerText = ia;
    if(ia === 'FIRE') {
      activateAlarm();
      lastIAstate = 'FIRE';
      addHistory('IA: FIRE');
      markFireAtAhead();
    } else {
      deactivateAlarm();
      lastIAstate = 'NO_FIRE';
    }
  } else {
    document.getElementById('iaState').innerText = '--';
    deactivateAlarm();
  }

  // Sensors 
  // This section will work once you add WiFi/WebServer to ESP32
  const s = await fetchJson('/sensors');
  if(s){
    // Update sensor displays (these elements need to be added to HTML)
    const setIfExists = (id, val) => {
      const el = document.getElementById(id);
      if(el) el.innerText = val ?? '--';
    };
    
    setIfExists('ultraFront', s.ultra_front);
    setIfExists('ultraLeft', s.ultra_left);
    setIfExists('ultraRight', s.ultra_right);
    setIfExists('flammeFront', s.flamme_front);
    setIfExists('flammeLeft', s.flamme_left);
    setIfExists('flammeRight', s.flamme_right);
    setIfExists('battery', s.battery);
    
    document.getElementById('connStatus').innerText = 'OK';
    document.getElementById('wifiBadge').className = 'badge ok';

    // Mark obstacles on map based on ultrasonic readings
    if(typeof s.ultra_front === 'number' && s.ultra_front > 0 && s.ultra_front < OBSTACLE_MARK_DIST_CM){
      markObstacleAhead();
    }
    
    // Mark side obstacles
    if(typeof s.ultra_left === 'number' && s.ultra_left > 0 && s.ultra_left < OBSTACLE_MARK_DIST_CM){
      let tx = robot.x, ty = robot.y;
      if(robot.orient === 0){ tx -= 1; }
      else if(robot.orient === 1){ ty -= 1; }
      else if(robot.orient === 2){ tx += 1; }
      else { ty += 1; }
      if(tx>=0 && tx<GRID_COLS && ty>=0 && ty<GRID_ROWS){ 
        mapGrid[ty][tx]=1; 
        drawMap(); 
      }
    }
    
    if(typeof s.ultra_right === 'number' && s.ultra_right > 0 && s.ultra_right < OBSTACLE_MARK_DIST_CM){
      let tx = robot.x, ty = robot.y;
      if(robot.orient === 0){ tx += 1; }
      else if(robot.orient === 1){ ty += 1; }
      else if(robot.orient === 2){ tx -= 1; }
      else { ty -= 1; }
      if(tx>=0 && tx<GRID_COLS && ty>=0 && ty<GRID_ROWS){ 
        mapGrid[ty][tx]=1; 
        drawMap(); 
      }
    }

    // Flame sensor fire detection
    if(typeof s.flamme_front === 'number' && s.flamme_front > FLAMME_FIRE_THRESHOLD){
      markFireAtAhead();
      activateAlarm();
    }

    // Auto mode movement
    const modeLabel = document.getElementById('modeBadge').innerText || '';
    if(modeLabel.includes('AUTO') && lastIAstate === 'FIRE'){
      moveRobotLocal('FORWARD');
    }
  } else {
    document.getElementById('connStatus').innerText = 'NO RESP';
    document.getElementById('wifiBadge').className = 'badge warn';
  }

  testPing();
}

/* ========================================
   PING TEST
   ======================================== */
async function testPing(){
  const t0 = performance.now();
  try{
    const r = await fetch(ROBOT_BASE + '/ping', {method:'GET', cache:'no-cache'});
    if(r.ok){
      const elapsed = Math.round(performance.now()-t0);
      document.getElementById('ping').innerText = elapsed;
      document.getElementById('connStatus').innerText = 'OK';
      return elapsed;
    }
  }catch(e){
    document.getElementById('ping').innerText = '--';
    document.getElementById('connStatus').innerText = 'DOWN';
  }
  return null;
}

/* ========================================
   APPLY SETTINGS
   ======================================== */
function applyIp(){
  const ip = document.getElementById('robotIpInput').value.trim();
  if(!ip){ alert("IP vide !"); return; }
  ROBOT_BASE = ip.replace(/\/$/,'');
  document.getElementById('robotIp').innerText = ROBOT_BASE;
  logEvent("Nouvelle IP appliquée : " + ROBOT_BASE);
  addHistory("Changement IP");
  pollStatus();
}

/* ========================================
   EVENT LISTENERS
   ======================================== */
document.getElementById("btnRefresh").addEventListener("click", ()=>{
  loadVideoStream();
  logEvent("Flux video rafrachi");
});

/* ========================================
   INITIALIZATION
   ======================================== */
function init(){
  logEvent("Interface chargée. En attente du robot...");
  initMap();
  pollStatus();
  setInterval(pollStatus, pollIntervalMs);
}

init();