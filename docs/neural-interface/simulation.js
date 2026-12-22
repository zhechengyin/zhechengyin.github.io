// Simulated recording for the interactive panel. Nothing here is measured data.
export const CHANNELS=8, RATE=120, BIN=5;
const SPIKE=[-1,.55,.18], THRESHOLD=-.6, MEMORY=.86;
// Each channel fires faster for movement in its preferred direction.
const tuning=[7,-6,8,-8,5,-7,6,-5], baseline=[10,9,11,10,8,10,9,9];

const movement=t=>.62*Math.sin(t*1.15)+.38*Math.sin(t*2.3+1.1)*Math.sin(t*.37);

export function createSimulation() {
  let time=0,ticks=0,artifact=0,strength=0;
  const shape=new Int8Array(CHANNELS).fill(-1),counts=new Float64Array(CHANNELS),rates=new Float64Array(CHANNELS);
  let weights=null;

  function tick() {
    time+=1/RATE;ticks++;
    const truth=movement(time),values=[],spikes=[];
    for(let c=0;c<CHANNELS;c++){
      if(shape[c]<0 && Math.random()<(baseline[c]+tuning[c]*truth)/RATE)shape[c]=0;
      let value=(Math.random()+Math.random()-1)*.22;
      if(shape[c]>=0){value+=SPIKE[shape[c]];if(++shape[c]===SPIKE.length)shape[c]=-1;}
      // Detection pauses while the stimulation artifact covers the recording.
      const spike=!artifact && value<THRESHOLD;
      if(artifact)value+=strength*(artifact>9 ? -2.6 : artifact>5 ? 2.2 : .35*artifact/5);
      if(spike)counts[c]++;
      values.push(value);spikes.push(spike);
    }
    if(artifact)artifact--;
    let prediction=null;
    if(ticks%BIN===0){
      for(let c=0;c<CHANNELS;c++){rates[c]=rates[c]*MEMORY+counts[c]*(1-MEMORY);counts[c]=0;}
      if(weights)prediction=rates.reduce((sum,rate,c)=>sum+rate*weights[c],weights[CHANNELS]);
    }
    return {truth,values,spikes,prediction};
  }

  // Fit a linear decoder from binned spike counts to movement (ridge regression).
  function train(bins=3000) {
    const n=CHANNELS+1,matrix=Array.from({length:n},()=>new Float64Array(n+1));
    for(let i=0;i<bins*BIN;i++){
      const {truth}=tick();
      if(ticks%BIN || i<200)continue;
      const row=[...rates,1];
      for(let a=0;a<n;a++){for(let b=0;b<n;b++)matrix[a][b]+=row[a]*row[b];matrix[a][n]+=row[a]*truth;}
    }
    for(let a=0;a<CHANNELS;a++)matrix[a][a]+=.01;
    for(let a=0;a<n;a++){
      let pivot=a;
      for(let b=a+1;b<n;b++)if(Math.abs(matrix[b][a])>Math.abs(matrix[pivot][a]))pivot=b;
      [matrix[a],matrix[pivot]]=[matrix[pivot],matrix[a]];
      for(let b=0;b<n;b++){
        if(b===a)continue;
        const factor=matrix[b][a]/matrix[a][a];
        for(let k=a;k<=n;k++)matrix[b][k]-=factor*matrix[a][k];
      }
    }
    weights=matrix.map((row,i)=>row[n]/row[i]);
  }
  train();
  return {tick,stimulate(amount){artifact=13;strength=amount;}};
}
