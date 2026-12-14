export type Mode = 'ui' | 'game' | 'animation';
export type Preset = { id: string; name: string; mode: Mode; kind: string; icon: string; hint: string };
export type Macros = { tone: number; energy: number; pitch: number; duration: number; curve: [number, number, number, number] };
export const PRESETS: Preset[] = [
  {id:'ui-click',name:'Soft click',mode:'ui',kind:'click',icon:'⌁',hint:'Short, precise interface confirmation'},
  {id:'ui-toggle',name:'Toggle',mode:'ui',kind:'toggle',icon:'◉',hint:'A two-state switch snap'},
  {id:'ui-success',name:'Success',mode:'ui',kind:'success',icon:'✓',hint:'Bright two-note confirmation'},
  {id:'ui-error',name:'Error',mode:'ui',kind:'error',icon:'×',hint:'A compact, soft warning'},
  {id:'ui-pop',name:'Pop',mode:'ui',kind:'pop',icon:'○',hint:'Rounded selection pop'},
  {id:'ui-swipe',name:'Swipe',mode:'ui',kind:'swipe',icon:'↗',hint:'A quick spatial gesture'},
  {id:'game-impact',name:'Impact',mode:'game',kind:'impact',icon:'✳',hint:'Forceful low transient'},
  {id:'game-metal',name:'Metal clash',mode:'game',kind:'metal',icon:'◇',hint:'Bright, irregular metallic ring'},
  {id:'game-glass',name:'Glass break',mode:'game',kind:'glass',icon:'✧',hint:'Brittle high-frequency scatter'},
  {id:'game-laser',name:'Laser',mode:'game',kind:'laser',icon:'⟿',hint:'A synthetic descending beam'},
  {id:'game-footstep',name:'Footstep',mode:'game',kind:'footstep',icon:'⌑',hint:'A weighted, muted landing'},
  {id:'game-coin',name:'Coin',mode:'game',kind:'coin',icon:'◉',hint:'A bright pickup chime'},
  {id:'anim-whoosh',name:'Whoosh',mode:'animation',kind:'whoosh',icon:'〰',hint:'A velocity-shaped transition'},
  {id:'anim-elastic',name:'Elastic',mode:'animation',kind:'elastic',icon:'⌁',hint:'A springy overshoot and settle'},
  {id:'anim-liquid',name:'Liquid',mode:'animation',kind:'liquid',icon:'∿',hint:'A soft, bubbling fluid movement'},
];
export const DEFAULT_MACROS: Macros = {tone:.55,energy:.64,pitch:0,duration:.42,curve:[.22,.8,.34,1]};
let ctx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let master: GainNode | null = null;
let outputVolume = .78;
export function getAudioContext() {
  if (!ctx) { ctx = new AudioContext(); analyser = ctx.createAnalyser(); analyser.fftSize=1024; analyser.smoothingTimeConstant=.84; master=ctx.createGain(); master.gain.value=outputVolume; analyser.connect(master); master.connect(ctx.destination); }
  return ctx;
}
export function getAnalyser(){ return analyser; }
export function setVolume(value:number){ outputVolume=Math.max(0,Math.min(1,value)); if(ctx&&master) master.gain.setTargetAtTime(outputVolume,ctx.currentTime,.02); }
let noiseBuffer: AudioBuffer | null = null;
function noise(c:BaseAudioContext, duration:number, rng:()=>number) { const b=c.createBuffer(1,Math.max(1,Math.floor(c.sampleRate*duration)),c.sampleRate); const a=b.getChannelData(0); for(let i=0;i<a.length;i++) a[i]=(rng()*2-1); return b; }
export function seededRandom(seed:number){let s=seed>>>0;return()=>{s+=0x6D2B79F5;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
function env(g:GainNode,c:BaseAudioContext,t:number,d:number,amp:number){g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(Math.max(.0001,amp),t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+d);}
function osc(c:BaseAudioContext,dest:AudioNode,t:number,d:number,f0:number,f1:number,wave:OscillatorType,amp:number,detune=0){const o=c.createOscillator(),g=c.createGain();o.type=wave;o.frequency.setValueAtTime(Math.max(25,f0),t);o.frequency.exponentialRampToValueAtTime(Math.max(25,f1),t+d);o.detune.value=detune;env(g,c,t,d,amp);o.connect(g);g.connect(dest);o.start(t);o.stop(t+d+.025);}
export function curveValue(x:number,curve:Macros['curve']){const target=Math.max(0,Math.min(1,x));if(target===0||target===1)return target;const[x1,y1,x2,y2]=curve;let lo=0,hi=1;for(let i=0;i<16;i++){const t=(lo+hi)/2,u=1-t,bx=3*u*u*t*x1+3*u*t*t*x2+t*t*t;if(bx<target)lo=t;else hi=t;}const t=(lo+hi)/2,u=1-t;return 3*u*u*t*y1+3*u*t*t*y2+t*t*t;}
function motionEnvelope(g:GainNode,t:number,d:number,amp:number,curve:Macros['curve']){const points=new Float32Array(64);for(let i=0;i<points.length;i++){const eased=curveValue(i/(points.length-1),curve);points[i]=Math.max(.0001,Math.sin(Math.PI*eased)*amp);}g.gain.setValueCurveAtTime(points,t,d);}
export function synth(c:BaseAudioContext,dest:AudioNode,preset:Preset,params:Macros,seed:number,when?:number){const t=when??c.currentTime, d=Math.max(.07,Math.min(2.4,params.duration*2.1)), e=Math.max(.12,params.energy), tone=params.tone, pitch=2**(params.pitch/12), r=seededRandom(seed), kind=preset.kind;
  const filter=c.createBiquadFilter();filter.type='lowpass';filter.frequency.value=700+tone*10500;filter.Q.value=.5+tone*5;filter.connect(dest);
  if(kind==='click'||kind==='toggle'||kind==='pop'||kind==='error'||kind==='success'||kind==='coin'){
    const f=kind==='coin'?760:kind==='success'?660:kind==='error'?250:kind==='toggle'?480:kind==='pop'?520:390;
    const n=kind==='success'?2:kind==='coin'?2:kind==='error'?2:1;
    for(let i=0;i<n;i++){let base=f*(kind==='success'?(i?1.5:1):kind==='coin'?(i?2.05:1):kind==='error'?(i?.72:1):1)*pitch;osc(c,filter,t+i*(kind==='coin'?.085:.055),kind==='coin'?.22:d*.42,base,base*(kind==='error'?.78:1.025),kind==='error'?'triangle':'sine',e*(i?0.24:0.32)*(1+tone*.3));}
    if(kind==='click'||kind==='toggle'||kind==='pop'){const s=c.createBufferSource(),g=c.createGain();s.buffer=noise(c,.035,r);const hp=c.createBiquadFilter();hp.type='highpass';hp.frequency.value=3000+tone*5000;g.gain.value=e*.055;s.connect(hp);hp.connect(g);g.connect(dest);s.start(t);s.stop(t+.035);}
  } else if(kind==='metal'||kind==='glass'||kind==='impact'||kind==='footstep'){
    const n=kind==='glass'?9:kind==='metal'?5:kind==='footstep'?2:3;
    for(let i=0;i<n;i++){const f=(kind==='glass'?1900:kind==='metal'?420:kind==='footstep'?90:120)*(i===0?1:(1+i*(kind==='glass'?.29:.71)))*pitch*(.96+r()*.08);osc(c,filter,t+r()*.018,kind==='glass'?.25+r()*.28:d*(kind==='footstep'?.24:.55),f,f*(.8+r()*.6),i%2?'triangle':'sine',e*(kind==='glass'?.09:kind==='metal'?.14:.25)/(1+i*.34),r()*16-8);}
    if(kind==='impact'||kind==='footstep'||kind==='glass'){const src=c.createBufferSource(),g=c.createGain(),bp=c.createBiquadFilter();src.buffer=noise(c,.18,r);bp.type='bandpass';bp.frequency.value=kind==='glass'?4800:kind==='footstep'?340:800;bp.Q.value=1.2;env(g,c,t,.17,e*(kind==='glass'?.18:.42));src.connect(bp);bp.connect(g);g.connect(dest);src.start(t);src.stop(t+.18);}
  } else if(kind==='laser') osc(c,filter,t,d,1500*pitch,70*pitch,'sawtooth',e*.24);
  else if(kind==='whoosh'||kind==='swipe'||kind==='liquid'){
    const src=c.createBufferSource(),g=c.createGain(),bp=c.createBiquadFilter();src.buffer=noise(c,d+.04,r);bp.type='bandpass';bp.Q.value=kind==='liquid'?2.6:1.1;bp.frequency.setValueAtTime(kind==='liquid'?600:2200,t);bp.frequency.exponentialRampToValueAtTime(kind==='liquid'?2200:360,t+d);motionEnvelope(g,t,d,e*(kind==='liquid'?.22:.3),params.curve);src.connect(bp);bp.connect(g);g.connect(dest);src.start(t);src.stop(t+d+.02);
    if(kind==='liquid'){for(let i=0;i<3;i++)osc(c,dest,t+d*(.3+i*.2),.13,350+r()*500,180*pitch,'sine',e*.08);}
  } else if(kind==='elastic'){
    for(let i=0;i<4;i++){const start=t+curveValue(i/3,params.curve)*d*.34, freq=(520-i*92)*pitch;osc(c,dest,start,d*.38,freq,freq*(i%2?.72:1.25),'sine',e*.25*(1-i*.17));}
  }
  return d;
}
export async function playPreset(preset:Preset,params:Macros,seed:number){const c=getAudioContext();if(c.state==='suspended')await c.resume();if(!analyser)throw new Error('Audio analyser is unavailable.');synth(c,analyser,preset,params,seed);return c;}
export function renderOffline(preset:Preset,params:Macros,seed:number,seconds?:number){const duration=Math.max(1,Math.min(4,seconds??params.duration*2.3));const off=new OfflineAudioContext(2,Math.ceil(44100*duration),44100);const bus=off.createDynamicsCompressor();bus.threshold.value=-12;bus.knee.value=12;bus.ratio.value=8;bus.attack.value=.003;bus.release.value=.16;bus.connect(off.destination);synth(off,bus,preset,params,seed,.06);return off.startRendering();}
