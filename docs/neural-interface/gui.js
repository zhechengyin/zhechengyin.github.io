import { createSimulation, RATE } from "./simulation.js?v=26";

const LENGTH=360;          // samples across the plots
const SHOWN=3;             // the decoder uses every channel, the plot shows a few
const TRAVEL=1100;         // time for a pulse to cross the 3D system, in ms
const TRIGGER=2;           // closed-loop channel, drawn in amber
const COOLDOWN=2600;

const markup=`
  <div class="gui-window">
    <h5>Neural Interface</h5>
    <div class="gui-traces">
      <div class="gui-caption"><span>Brain signals</span></div>
      <canvas role="img" aria-label="Simulated brain signals from three recording electrodes"></canvas>
    </div>
    <div class="gui-decode">
      <div class="gui-caption"><span>Finger velocity</span><span class="gui-key"><i class="is-truth"></i>Actual<i></i>Predicted</span></div>
      <canvas role="img" aria-label="Simulated finger velocity and the decoder's prediction"></canvas>
    </div>
    <div class="gui-controls">
      <button type="button" data-act="record" aria-pressed="false">Read signals</button>
      <button type="button" data-act="decode" aria-pressed="false">Predict movement</button>
      <button type="button" data-act="stimulate" class="is-stim">Stimulate</button>
      <button type="button" data-act="loop" class="is-stim" aria-pressed="false">Closed loop</button>
    </div>
  </div>`;

export function createGui(demo,getViewer) {
  const root=demo.querySelector(".neural-gui"),status=demo.querySelector(".system-status");
  root.innerHTML=markup;
  const [traceCanvas,decodeCanvas]=root.querySelectorAll("canvas");
  const buttons=Object.fromEntries([...root.querySelectorAll("[data-act]")].map(b=>[b.dataset.act,b]));
  const key=root.querySelector(".gui-key");
  const state={record:false,decode:false,loop:false};
  let simulation,open=false,visible=false,frame=0,last=0,owed=0,head=0,filled=0;
  let busy=false,lastFire=-Infinity,guess=0,latest=0,timers=[];
  const traces=Array.from({length:SHOWN},()=>new Float32Array(LENGTH));
  const truth=new Float32Array(LENGTH),guesses=new Float32Array(LENGTH);

  function begin(canvas) {
    const ratio=Math.min(devicePixelRatio||1,2),w=canvas.clientWidth,h=canvas.clientHeight;
    const pw=Math.round(w*ratio),ph=Math.round(h*ratio);
    if(canvas.width!==pw || canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
    const ctx=canvas.getContext("2d");
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
    ctx.lineJoin=ctx.lineCap="round";
    return {ctx,w,h};
  }
  // Newest samples sit at the right edge.
  const at=i=>(head-filled+i+LENGTH*2)%LENGTH;
  function line(ctx,data,x,y) {
    ctx.beginPath();let pen=false;
    for(let i=0;i<filled;i++){
      const value=data[at(i)];
      if(Number.isNaN(value)){pen=false;continue;}
      pen?ctx.lineTo(x(i),y(value)):ctx.moveTo(x(i),y(value));pen=true;
    }
    ctx.stroke();
  }
  // Older samples fade out towards the left edge.
  function fade(ctx,w,h,left=0) {
    const edge=ctx.createLinearGradient(left,0,left+w*.25,0);
    edge.addColorStop(0,"#000");edge.addColorStop(1,"rgba(0,0,0,0)");
    ctx.globalCompositeOperation="destination-out";ctx.fillStyle=edge;ctx.fillRect(0,0,left+w*.25,h);
    ctx.globalCompositeOperation="source-over";
  }
  function rest(ctx,w,y,left=0){ctx.strokeStyle="#34473d";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(w,y);ctx.stroke();}
  function drawTraces() {
    const {ctx,w,h}=begin(traceCanvas);
    if(!w)return;
    const left=88,row=h/SHOWN,x=i=>left+(LENGTH-filled+i)*(w-left)/LENGTH;
    for(let c=0;c<SHOWN;c++){
      const middle=row*(c+.45);
      if(!filled){rest(ctx,w,middle,left);continue;}
      ctx.strokeStyle=state.loop && c===TRIGGER?"#f0bd79":"#8fd3aa";ctx.lineWidth=1.5;
      line(ctx,traces[c],x,value=>middle-Math.max(-1.2,Math.min(1.2,value))*row*.38);
    }
    if(filled)fade(ctx,w,h,left);
    ctx.font="13.6px system-ui,sans-serif";ctx.textBaseline="middle";
    for(let c=0;c<SHOWN;c++){
      ctx.fillStyle=state.loop && c===TRIGGER?"#f0bd79":"#a3b5aa";
      ctx.fillText(`Electrode ${c+1}`,0,row*(c+.45));
    }
  }
  function drawDecode() {
    const {ctx,w,h}=begin(decodeCanvas);
    if(!w)return;
    const y=value=>h/2-Math.max(-1.2,Math.min(1.2,value))*h*.4,x=i=>(LENGTH-filled+i)*(w-6)/LENGTH;
    if(!filled)return rest(ctx,w,h/2);
    ctx.strokeStyle="#7d9085";ctx.lineWidth=1.5;ctx.setLineDash([3,5]);line(ctx,truth,x,y);ctx.setLineDash([]);
    ctx.strokeStyle="#b9f0cd";ctx.lineWidth=2.5;line(ctx,guesses,x,y);
    fade(ctx,w,h);
    if(state.decode){ctx.fillStyle="#b9f0cd";ctx.beginPath();ctx.arc(x(filled-1),y(guess),4,0,Math.PI*2);ctx.fill();}
  }
  function draw(){drawTraces();drawDecode();}

  function advance(now) {
    const {truth:move,values,spikes,prediction}=simulation.tick();
    if(prediction!==null)latest=prediction;
    guess+=(latest-guess)*.12;
    for(let c=0;c<SHOWN;c++)traces[c][head]=values[c];
    truth[head]=move;guesses[head]=state.decode?guess:NaN;
    head=(head+1)%LENGTH;filled=Math.min(LENGTH,filled+1);
    if(state.loop && spikes[TRIGGER] && !busy && now-lastFire>COOLDOWN)fire(now);
  }
  function run(now) {
    frame=0;
    if(!open || !visible || document.hidden){last=0;return;}
    const dt=last?Math.min(now-last,250):0;last=now;
    if(state.record){
      owed+=dt*RATE/1000;
      while(owed>=1){owed--;advance(now);}
    }
    draw();
    if(state.record)schedule();else last=0;
  }
  function schedule(){if(!frame && open)frame=requestAnimationFrame(run);}
  const later=(work,ms)=>timers.push(setTimeout(work,ms));

  function fire(now) {
    busy=true;lastFire=now;
    buttons.stimulate.classList.add("is-firing");
    getViewer()?.stimulate(TRAVEL);
    later(()=>{busy=false;buttons.stimulate.classList.remove("is-firing");if(state.record)simulation.stimulate(.85);},TRAVEL);
    schedule();
  }
  function say(text){status.textContent=text;}
  function sync() {
    for(const name of ["record","decode","loop"])buttons[name].setAttribute("aria-pressed",String(state[name]));
    key.classList.toggle("is-shown",state.decode);
    getViewer()?.setActivity({...state});
    schedule();
  }
  const actions={
    record(){
      state.record=!state.record;
      if(!state.record)state.decode=state.loop=false;
      say(state.record?"The four RHD2132 boards are sending samples from the monkey to the STM32.":"Recording paused.");
    },
    decode(){
      state.decode=!state.decode;
      if(state.decode)state.record=true;
      say(state.decode?"The STM32 is turning spike counts into finger velocity.":"Decoder stopped. The recording continues.");
    },
    loop(){
      state.loop=!state.loop;
      if(state.loop)state.record=true;
      say(state.loop?"Closed loop is on. A spike on electrode 3 sends a pulse through the RHS2116.":"Closed loop is off.");
    },
    stimulate(){
      if(busy)return;
      say("Sending a pulse through the RHS2116, shown in slow motion.");
      fire(performance.now());
    },
  };
  for(const [name,button] of Object.entries(buttons))button.addEventListener("click",()=>{actions[name]();sync();});
  new ResizeObserver(()=>{if(open)draw();}).observe(root);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule();}).observe(root);
  document.addEventListener("visibilitychange",schedule);

  return {
    open(){
      if(open)return;
      open=true;simulation??=createSimulation();
      say("Press a button to see the signal move through the system.");
      sync();
    },
    close(){
      if(!open)return;
      Object.assign(state,{record:false,decode:false,loop:false});sync();
      open=false;timers.forEach(clearTimeout);timers=[];
      busy=false;head=filled=0;owed=0;buttons.stimulate.classList.remove("is-firing");
    },
  };
}
