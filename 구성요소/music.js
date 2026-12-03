// ---------- 배경음악: 단조 피아노 ----------
// 휴대폰에서 지직거리지 않도록, 실시간 합성 대신 한 바퀴(16마디)를 미리 렌더링해 두고 버퍼 하나를 반복 재생한다
const BEAT=60/64, BARS=16, LOOP=BARS*4*BEAT, SR=32000;
const CHORDS=[  // 가단조: Am(add9) Fmaj7 Dm7 E7 | Am Fmaj7 Bm7♭5 E7  [베이스, 펼침화음]
  [45,[57,60,64,71]], [41,[53,57,60,64]], [38,[53,57,60,62]], [40,[52,56,59,62]],
  [45,[57,60,64,69]], [41,[53,57,60,64]], [47,[53,57,59,62]], [40,[52,56,59,62]]
];
const MELODY=[  // 오른손 선율 [음, 박자] 16마디
  [76,2],[74,1],[72,1], [69,3],[72,1], [74,2],[77,1],[76,1], [71,3],[68,1],
  [69,2],[72,1],[76,1], [81,3],[79,1], [77,2],[74,1],[77,1], [76,4],
  [81,2],[83,1],[84,1], [84,3],[81,1], [77,2],[81,1],[79,1], [80,3],[76,1],
  [76,2],[72,1],[76,1], [77,2],[76,1],[74,1], [74,2],[71,1],[74,1], [71,2],[68,2]
];
const ARP=[0,1,2,3,2,1,2,1];
const freq=m=>440*Math.pow(2,(m-69)/12);
let ac=null, master=null, src=null, musicOn=false, musicPromise=null;
const musicBtn=document.getElementById('music');

function piano(c,out,m,t,vel){
  const f=freq(m), g0=c.createGain(), lp=c.createBiquadFilter();
  lp.type='lowpass'; lp.frequency.value=1400+vel*8000; g0.gain.value=vel;
  lp.connect(g0); g0.connect(out);
  for (const [n,a] of [[1,1],[2,0.4],[3,0.16],[4,0.07],[5,0.03]]){
    const o=c.createOscillator(), g=c.createGain(), dec=(m<55?5.5:3.8)/Math.sqrt(n);
    o.frequency.value=f*n*(1+0.0003*n*n);          // 현의 약간의 비화성
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(a,t+0.005);
    g.gain.exponentialRampToValueAtTime(a*0.3,t+0.4); g.gain.exponentialRampToValueAtTime(0.0001,t+dec);
    o.connect(g); g.connect(lp); o.start(t); o.stop(t+dec+0.05);
  }
}
function impulse(c,sec){
  const n=Math.round(c.sampleRate*sec), b=c.createBuffer(2,n,c.sampleRate);
  for (let ch=0;ch<2;ch++){ const d=b.getChannelData(ch); for (let i=0;i<n;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/n,2.6); }
  return b;
}
function renderMusic(){
  if (musicPromise) return musicPromise;
  const OAC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if (!OAC) return (musicPromise=Promise.resolve(null));
  const TAIL=4, oc=new OAC(2,Math.ceil((LOOP+TAIL)*SR),SR);
  const bus=oc.createGain(), rev=oc.createConvolver(), wet=oc.createGain();
  rev.buffer=impulse(oc,3.4); wet.gain.value=0.38;
  bus.connect(oc.destination); bus.connect(rev); rev.connect(wet); wet.connect(oc.destination);
  const hum=mulberry32(7);
  for (let bar=0;bar<BARS;bar++){
    const [root,voice]=CHORDS[bar%8], t0=bar*4*BEAT;
    piano(oc,bus,root,t0,0.2); piano(oc,bus,root+12,t0+BEAT*2,0.08);
    for (let e=1;e<8;e++) piano(oc,bus,voice[ARP[e]]+(e===4?12:0),t0+e*BEAT/2+hum()*0.015,0.045+hum()*0.025);
  }
  let beat=0;
  for (const [m,b] of MELODY){ piano(oc,bus,m,beat*BEAT+0.01,0.13+hum()*0.03); beat+=b; }
  console.assert(beat===BARS*4,'선율이 16마디가 아님');
  musicPromise=new Promise(res=>{
    oc.oncomplete=e=>res(e.renderedBuffer);
    const p=oc.startRendering(); if (p && p.then) p.then(res,()=>res(null));
  }).then(buf=>{
    if (!buf) return null;
    // 끝의 울림 꼬리를 앞에 겹쳐 이음매 없는 반복, 최대 음량을 맞춰 찢어지는 소리 방지
    const L=Math.round(LOOP*SR), T=buf.length-L; let peak=0;
    const chans=[0,1].map(c=>{
      const d=buf.getChannelData(c), out=new Float32Array(L);
      out.set(d.subarray(0,L)); for (let i=0;i<T;i++) out[i]+=d[L+i];
      for (let i=0;i<L;i++){ const v=Math.abs(out[i]); if (v>peak) peak=v; }
      return out;
    });
    const k=0.8/Math.max(peak,1e-4);
    for (const out of chans) for (let i=0;i<L;i++) out[i]*=k;
    return {chans,L};
  });
  return musicPromise;
}
async function setMusic(on){
  musicOn=on;
  musicBtn.textContent=on?'♪ 음악 끄기':'♪ 음악 켜기'; musicBtn.setAttribute('aria-pressed',String(on));
  if (on && !ac){
    const AC=window.AudioContext||window.webkitAudioContext; if (!AC) return;
    try{ ac=new AC({latencyHint:'playback'}); }catch(_){ ac=new AC(); }   // 큰 버퍼로 끊김 방지
    master=ac.createGain(); master.gain.value=0; master.connect(ac.destination);
  }
  if (!ac) return;
  const fade=(v,sec)=>{ const now=ac.currentTime; master.gain.cancelScheduledValues(now); master.gain.setValueAtTime(master.gain.value,now); master.gain.linearRampToValueAtTime(v,now+sec); };
  if (on){
    ac.resume();                       // 사용자 동작 안에서 바로 깨워야 함
    const mb=await renderMusic();
    if (!mb || !musicOn) return;
    if (!src){
      const b=ac.createBuffer(2,mb.L,SR);
      mb.chans.forEach((c,i)=>b.getChannelData(i).set(c));
      src=ac.createBufferSource(); src.buffer=b; src.loop=true; src.connect(master); src.start();
    }
    fade(0.75,2.5);
  } else {
    fade(0,0.8); setTimeout(()=>{ if (!musicOn) ac.suspend(); },900);
  }
}
let musicTouched=false;   // 사용자가 버튼으로 끄면 다시 자동으로 켜지 않음
musicBtn.addEventListener('click',()=>{ musicTouched=true; setMusic(!musicOn); });
setTimeout(renderMusic,3000);   // 미리 준비해 두면 첫 터치에 바로 흐른다

