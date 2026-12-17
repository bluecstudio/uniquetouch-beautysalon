// The homecare sculpture's crisp, gold crystals, sampled into one butterfly.
// No image textures, morph cycle, rectangular reveal, or additional library.
const TAU = Math.PI * 2;
const FLAP_SECONDS = 1.9;
const smooth = t => t * t * (3 - 2 * t);

function butterflyCloud(count) {
  const wing = new Path2D();
  wing.moveTo(.035, .12);
  wing.bezierCurveTo(.24, .63, .80, .94, 1.34, 1.14);
  wing.bezierCurveTo(1.33, .83, 1.24, .35, 1.02, .14);
  wing.bezierCurveTo(.85, -.02, .49, -.10, .12, -.08);
  wing.bezierCurveTo(.49, .04, 1.04, -.04, .97, -.40);
  wing.bezierCurveTo(.92, -.74, .63, -.98, .40, -.81);
  wing.bezierCurveTo(.18, -.66, .08, -.32, .035, .12);
  wing.closePath();
  const ctx = document.createElement('canvas').getContext('2d');
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  const origins = new Float32Array(count * 2);
  const veins = [[1.34,1.14],[1.18,.66],[.99,.25],[.88,-.30],[.58,-.74]];
  const distanceToVein = (x,y,ex,ey) => {
    const dx=ex-.07,dy=ey-.02;
    const t=Math.max(0,Math.min(1,((x-.07)*dx+(y-.02)*dy)/(dx*dx+dy*dy)));
    return Math.hypot(x-.07-t*dx,y-.02-t*dy);
  };
  // A fixed seed keeps the butterfly's anatomy stable between visits/sizes.
  let seed = 81723;
  const random = () => { seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296; };
  const gaussian = () => Math.sqrt(-2*Math.log(Math.max(.00001,random())))*Math.cos(random()*TAU);
  for (let i=0;i<count;i++) {
    let x,y,z;
    const kind=random(),side=random()<.5?-1:1;
    if (kind<.055) {
      // Tapered abdomen, thorax and head keep the wings visibly connected.
      y=-.53+random()*1.02;
      x=(random()-.5)*(.055+.060*Math.exp(-Math.pow((y-.12)*5,2)));
      z=(random()-.5)*.075;
    } else if (kind<.072) {
      const t=random();
      x=side*(.03+.19*t-.06*t*t)+(random()-.5)*.012;
      y=.42+.35*t-.07*t*t;
      z=.015;
    } else {
      let vein=1;
      do {
        x=random()*1.42;y=random()*2.14-.9;
        if (!ctx.isPointInPath(wing,x,y)) continue;
        vein=Math.min(...veins.map(([vx,vy])=>distanceToVein(x,y,vx,vy)));
        // Air between the crystals, with a little more density on the veins.
        if (random()<.54+.46*Math.exp(-vein*vein/ .0009)) break;
      } while (true);
      z=.10*Math.sin(x*2.5)*Math.sin((y+.85)*1.7)+(random()-.5)*.025;
      x*=side;
    }
    positions.set([x,y,z],i*3);
    seeds.set([random(),random(),random(),random()],i*4);
    origins.set([gaussian()*1.0,gaussian()*.82],i*2);
  }
  return {positions,seeds,origins};
}

const VERTEX = /* glsl */ `
  attribute vec4 aSeed;
  attribute vec2 aOrigin;
  uniform vec2 uViewport;
  uniform vec2 uCenter;
  uniform float uSize;
  uniform float uDpr;
  uniform float uTime;
  uniform float uGather;
  uniform float uBreathe;
  uniform float uBurst;
  varying vec3 vBody;
  varying vec3 vFace;
  varying float vAlpha;
  varying float vSpec;
  void main() {
    float flap=1.40-1.28*uBreathe;
    float breath=.84+.30*uBreathe;
    vec3 p=position;
    float wing=smoothstep(.04,.18,abs(p.x));
    p.z+=abs(p.x)*sin(flap)*.90*wing;
    p.x*=mix(1.0,cos(flap),wing);
    p.y+=.025*uBreathe*wing;
    p.xy*=breath;
    // Wing tips fold towards the viewer. Project that depth into the image
    // instead of discarding z: the wings visibly close, rather than pulse flat.
    p.xy/=max(.62,1.0-p.z*.27);
    float arrival=clamp((uGather-aSeed.z*.20)/.80,0.0,1.0);
    float gather=arrival*arrival*(3.0-2.0*arrival);
    // A viewport-sized cloud curls inward, with larger near crystals
    // settling into the fine wing surface. Its only frame is the screen.
    float curl=(1.0-gather)*(1.0-gather)*(1.2+aSeed.w*1.6);
    vec2 loose=aOrigin*uViewport/uSize*.40;
    loose=mat2(cos(curl),sin(curl),-sin(curl),cos(curl))*loose;
    p.xy=mix(loose,p.xy,gather);
    float burst=clamp((uBurst-aSeed.z*.07)/.93,0.0,1.0);
    float travel=pow(burst,1.18);
    float direction=atan(position.y,position.x)+(aSeed.y-.5)*1.5;
    vec2 scatter=vec2(cos(direction),sin(direction))*uViewport*(.65+aSeed.w*.65);
    vec2 point=uCenter+p.xy*uSize*(1.0+travel*4.5)+scatter*travel;
    gl_Position=vec4(point/uViewport*2.0-1.0,0.0,1.0);
    float light=.42+.58*aSeed.x;
    light*=.86+.14*cos(flap+abs(position.x)*2.0);
    vFace=mix(vec3(.55,.43,.19),vec3(.96,.89,.66),light);
    vBody=vFace*.53;
    vSpec=pow(max(0.0,sin(aSeed.y*97.0+uTime*.6)),28.0)*.15;
    vAlpha=smoothstep(0.0,.22,arrival)*(.45+.45*aSeed.w)*(1.0-smoothstep(.52,1.0,burst));
    gl_PointSize=uDpr*(.85+1.55*pow(aSeed.x,3.0))*(1.0+(1.0-gather)*1.8+travel*1.5);
  }
`;

// Same lit face, dark rim and hairline soft edge as homecare/frost-scene.js.
const FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec3 vBody;
  varying vec3 vFace;
  varying float vAlpha;
  varying float vSpec;
  void main() {
    float d=length(gl_PointCoord-.5)*2.0;
    if(d>1.0)discard;
    float disc=1.0-smoothstep(.7,.92,d);
    float face=1.0-smoothstep(.5,.78,d);
    vec3 c=mix(vBody,vFace,face);
    c=mix(c,vec3(1.0),clamp(vSpec*2.2,0.0,1.0)*face);
    float a=disc*vAlpha;
    gl_FragColor=vec4(c*a,a);
  }
`;

export async function createButterfly(host,{reduced=false}={}) {
  const cloud=butterflyCloud(innerWidth<768?8500:15000);
  const state={gather:reduced?1:0,release:0,wingOpen:reduced?.6:0,burst:0};
  const flapWaiters=[];
  let layout={width:innerWidth,height:innerHeight,x:innerWidth/2,y:innerHeight*.4,size:110};
  let draw,resize,disposeRenderer,canvas;
  let disposed=false,raf=0,last=performance.now(),time=0;
  if(reduced) {
    setupCanvas();
  } else try {
    const {WebGLRenderer,Scene,Camera,BufferGeometry,BufferAttribute,ShaderMaterial,Points,Vector2}=await import('./homecare/vendor/three.module.min.js');
    if(!host.isConnected)return null;
    const renderer=new WebGLRenderer({alpha:true,antialias:false,powerPreference:'low-power'});
    const dpr=Math.min(devicePixelRatio||1,1.65);
    renderer.setPixelRatio(dpr);renderer.setClearColor(0,0);
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new BufferAttribute(cloud.positions,3));
    geometry.setAttribute('aSeed',new BufferAttribute(cloud.seeds,4));
    geometry.setAttribute('aOrigin',new BufferAttribute(cloud.origins,2));
    const uniforms={uViewport:{value:new Vector2()},uCenter:{value:new Vector2()},uSize:{value:110},uDpr:{value:dpr},uTime:{value:0},uGather:{value:state.gather},uBreathe:{value:state.wingOpen},uBurst:{value:0}};
    const material=new ShaderMaterial({vertexShader:VERTEX,fragmentShader:FRAGMENT,uniforms,transparent:true,depthTest:false,depthWrite:false,premultipliedAlpha:true});
    const scene=new Scene(),camera=new Camera(),points=new Points(geometry,material);
    points.frustumCulled=false;scene.add(points);canvas=renderer.domElement;
    draw=()=>{uniforms.uTime.value=time;uniforms.uGather.value=state.gather;uniforms.uBreathe.value=state.wingOpen;uniforms.uBurst.value=state.burst;renderer.render(scene,camera);};
    resize=()=>{renderer.setSize(layout.width,layout.height,false);uniforms.uViewport.value.set(layout.width,layout.height);uniforms.uCenter.value.set(layout.x,layout.height-layout.y);uniforms.uSize.value=layout.size;};
    disposeRenderer=()=>{geometry.dispose();material.dispose();renderer.dispose();renderer.forceContextLoss();};
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();if(!disposed){disposeRenderer();setupCanvas();resize();}});
    host.dataset.renderer='webgl';
  } catch {
    setupCanvas();
  }
  function setupCanvas() {
    canvas?.remove();canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d');
    const dpr=Math.min(devicePixelRatio||1,1.25);
    const stride=Math.ceil((cloud.seeds.length/4)/(innerWidth<768?2200:3000));
    const shades=Array.from({length:4},(_,i)=>`rgb(${175+i*22},${144+i*23},${72+i*29})`);
    resize=()=>{canvas.width=layout.width*dpr;canvas.height=layout.height*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);};
    draw=()=>{
      ctx.clearRect(0,0,layout.width,layout.height);
      const flap=1.40-1.28*state.wingOpen,breath=.84+.30*state.wingOpen;
      // Batch the software renderer into a small number of fills. Thousands
      // of individual fills can starve both the flap clock and text entrance.
      const paths=Array.from({length:32},()=>new Path2D());
      const occupied=new Uint8Array(32);
      for(let i=0;i<cloud.seeds.length/4;i+=stride){
        const sx=cloud.seeds[i*4],phase=cloud.seeds[i*4+1],delay=cloud.seeds[i*4+2],alpha=cloud.seeds[i*4+3];
        const px=cloud.positions[i*3],py=cloud.positions[i*3+1];
        const pz=cloud.positions[i*3+2];
        const arrival=Math.max(0,Math.min(1,(state.gather-delay*.2)/.8));
        const gather=smooth(arrival);
        const burst=Math.max(0,Math.min(1,(state.burst-delay*.07)/.93)),travel=burst**1.18;
        const angle=Math.atan2(py,px)+(phase-.5)*1.5;
        const wing=smooth(Math.max(0,Math.min(1,(Math.abs(px)-.04)/.14)));
        const perspective=1/Math.max(.62,1-(pz+Math.abs(px)*Math.sin(flap)*.90*wing)*.27);
        const curl=(1-gather)**2*(1.2+cloud.seeds[i*4+3]*1.6);
        const looseX=cloud.origins[i*2]*layout.width/layout.size*.40,looseY=cloud.origins[i*2+1]*layout.height/layout.size*.40;
        const x=layout.x+((px*(1-wing+Math.cos(flap)*wing))*breath*perspective*gather+(Math.cos(curl)*looseX-Math.sin(curl)*looseY)*(1-gather))*layout.size*(1+travel*4.5)+Math.cos(angle)*layout.width*(.65+alpha*.65)*travel;
        const y=layout.y-((py+.025*state.wingOpen*wing)*breath*perspective*gather+(Math.sin(curl)*looseX+Math.cos(curl)*looseY)*(1-gather))*layout.size*(1+travel*4.5)-Math.sin(angle)*layout.height*(.65+alpha*.65)*travel;
        const opacity=smooth(Math.min(1,arrival/.22))*(.45+.45*alpha)*(1-smooth(Math.max(0,Math.min(1,(burst-.52)/.48))));
        if(opacity<.02)continue;
        const bucket=Math.min(3,Math.floor(sx*4))*8+Math.min(7,Math.floor(opacity*8));
        const radius=(.6+sx*.6)*1.3*(1+(1-gather)*1.8+travel*1.5);
        paths[bucket].moveTo(x+radius,y);paths[bucket].arc(x,y,radius,0,TAU);occupied[bucket]=1;
      }
      for(let i=0;i<paths.length;i++)if(occupied[i]){
        ctx.fillStyle=shades[Math.floor(i/8)];ctx.globalAlpha=((i%8)+.5)/8;ctx.fill(paths[i]);
      }
      ctx.globalAlpha=1;
    };
    disposeRenderer=()=>{};host.append(canvas);host.dataset.renderer='canvas';
  }
  if(!canvas.isConnected)host.append(canvas);
  function frame(now) {
    if(disposed)return;
    if(!document.hidden){
      time+=Math.min(.25,(now-last)/1000);
      const opening=reduced ? .6 : .5-.5*Math.cos(time*TAU/FLAP_SECONDS);
      state.wingOpen=opening+(1-opening)*state.release;
      draw();
      for(let i=flapWaiters.length-1;i>=0;i--){
        if(time>=flapWaiters[i].at){flapWaiters[i].resolve();flapWaiters.splice(i,1);}
      }
    }
    last=now;
    if(!reduced)raf=requestAnimationFrame(frame);
  }
  resize();frame(performance.now());
  return {
    state,
    waitForFlaps(count=1){
      if(reduced||disposed)return Promise.resolve();
      return new Promise(resolve=>flapWaiters.push({at:time+count*FLAP_SECONDS,resolve}));
    },
    layout(value){layout=value;resize();if(reduced)draw();},
    dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(raf);flapWaiters.splice(0).forEach(waiter=>waiter.resolve());disposeRenderer();canvas.remove();},
  };
}
