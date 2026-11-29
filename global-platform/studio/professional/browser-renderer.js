(()=>{"use strict";
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function mime(){return ["video/mp4;codecs=avc1.42E01E","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"].find(x=>MediaRecorder.isTypeSupported(x))||"";}
function keyValue(clip,property,localTime,fallback){const keys=(clip.keyframes||[]).filter(k=>k.property===property).sort((a,b)=>a.time-b.time);if(!keys.length)return fallback;if(localTime<=keys[0].time)return keys[0].value;if(localTime>=keys[keys.length-1].time)return keys[keys.length-1].value;for(let i=1;i<keys.length;i++){if(localTime<=keys[i].time){const a=keys[i-1],b=keys[i],p=(localTime-a.time)/(b.time-a.time);return a.value+(b.value-a.value)*p;}}return fallback;}
async function exportProject(project,{resolveUrl=()=>null,width=3840,height=2160,fps=30,onProgress=()=>{},signal}={}){
 if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)throw Error("This browser does not support local video export. Try the latest Chrome or Edge.");
 const type=mime();if(!type)throw Error("No supported MP4/WebM encoder is available in this browser.");
 const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw Error("Canvas renderer could not start.");
 const tracks=project.tracks||[],clips=(project.clips||[]).slice().sort((a,b)=>tracks.findIndex(t=>t.id===a.trackId)-tracks.findIndex(t=>t.id===b.trackId));
 const duration=Math.max(0,...clips.map(c=>c.timelineStart+(c.sourceOut-c.sourceIn)/Math.max(.01,c.speed)));if(!duration)throw Error("Add at least one clip before exporting.");
 const sources=new Map();
 for(const c of clips){const m=(project.media||[]).find(x=>x.id===c.mediaId);if(!m)continue;const url=m.localUrl||resolveUrl(m);if(!url)continue;
  if(m.type.startsWith("video/")){const el=document.createElement("video");el.src=url;el.muted=true;el.playsInline=true;el.preload="auto";await new Promise((ok,fail)=>{el.onloadedmetadata=ok;el.onerror=()=>fail(Error("Could not load "+m.name));el.load();});sources.set(c.id,el);}
  else if(m.type.startsWith("image/")){const im=new Image();im.src=url;await new Promise((ok,fail)=>{im.onload=ok;im.onerror=()=>fail(Error("Could not load "+m.name));});sources.set(c.id,im);}
 }
 const stream=canvas.captureStream(fps),rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:width>=3840?35_000_000:16_000_000});const chunks=[];rec.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
 const stopped=new Promise((resolve,reject)=>{rec.onstop=()=>resolve();rec.onerror=e=>reject(e.error||Error("Export failed"));});
 const start=performance.now();rec.start(1000);
 try{
  while(true){if(signal?.aborted)throw Error("Export cancelled.");const t=Math.min(duration,(performance.now()-start)/1000);ctx.fillStyle="#000";ctx.fillRect(0,0,width,height);
   for(const c of clips){const tr=tracks.find(x=>x.id===c.trackId);if(tr?.muted||tr?.hidden)continue;const local=t-c.timelineStart,clipDuration=(c.sourceOut-c.sourceIn)/Math.max(.01,c.speed);if(local<0||local>=clipDuration)continue;const source=sources.get(c.id);if(!source)continue;
    if(source instanceof HTMLVideoElement){const target=c.sourceIn+local*c.speed;if(Math.abs(source.currentTime-target)>.15){try{source.currentTime=target;}catch{}}if(source.paused)source.play().catch(()=>{});}
    const baseW=source.videoWidth||source.naturalWidth||width,baseH=source.videoHeight||source.naturalHeight||height;const fit=Math.min(width/baseW,height/baseH),scale=(c.scale||1)*fit,kw=keyValue(c,"scale",local,c.scale||1),op=clamp(keyValue(c,"opacity",local,c.opacity??1),0,1),rot=keyValue(c,"rotation",local,c.rotation||0),px=keyValue(c,"positionX",local,c.positionX||0),py=keyValue(c,"positionY",local,c.positionY||0);
    ctx.save();ctx.globalAlpha=op;const fx=(c.effects||[]).filter(x=>x.enabled!==false);const filter=[];for(const f of fx){if(f.type==="blur")filter.push("blur(4px)");if(f.type==="brightness")filter.push("brightness(1.15)");if(f.type==="contrast")filter.push("contrast(1.2)");if(f.type==="saturation")filter.push("saturate(1.3)");if(f.type==="grayscale")filter.push("grayscale(1)");}ctx.filter=filter.join(" ")||"none";ctx.translate(width/2+px*width/1920,height/2+py*height/1080);ctx.rotate(rot*Math.PI/180);ctx.scale(scale*kw/(c.scale||1),scale*kw/(c.scale||1));try{ctx.drawImage(source,-baseW/2,-baseH/2);}catch{}ctx.restore();
   }
   onProgress({time:t,duration,percent:Math.round(t/duration*100),width,height,mimeType:type});if(t>=duration)break;await new Promise(r=>setTimeout(r,Math.max(0,1000/fps-(performance.now()-start)% (1000/fps))));
  }
  for(const v of sources.values())if(v instanceof HTMLVideoElement)v.pause();rec.stop();await stopped;const blob=new Blob(chunks,{type});const ext=type.includes("mp4")?"mp4":"webm";const a=document.createElement("a"),url=URL.createObjectURL(blob);a.href=url;a.download=(String(project.name||"csa-studio-export").replace(/[^a-z0-9-_]+/gi,"-")||"csa-studio-export")+"-"+width+"x"+height+"."+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);return {blob,type,extension:ext,width,height,duration};
 }catch(e){try{if(rec.state!=="inactive")rec.stop();}catch{}throw e;}finally{for(const v of sources.values())if(v instanceof HTMLVideoElement){v.pause();v.removeAttribute("src");v.load();}stream.getTracks().forEach(t=>t.stop());}
}
window.CSARenderer={exportProject};
})();