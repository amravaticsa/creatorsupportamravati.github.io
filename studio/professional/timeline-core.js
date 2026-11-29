(function(global){"use strict";
const clone=value=>typeof structuredClone==="function"?structuredClone(value):JSON.parse(JSON.stringify(value));
const uid=prefix=>prefix+"_"+Math.random().toString(36).slice(2,9)+"_"+Date.now().toString(36);
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const DEFAULT_TRACKS=[
 {id:"v1",type:"video",name:"Video 1",locked:false,muted:false},
 {id:"v2",type:"video",name:"Video 2",locked:false,muted:false},
 {id:"a1",type:"audio",name:"Audio 1",locked:false,muted:false},
 {id:"t1",type:"text",name:"Titles",locked:false,muted:false}
];
function createProject(name,aspect){return {schema:"csa-studio-project-v2",id:uid("project"),name:name||"Untitled project",width:aspect==="9:16"?1080:aspect==="1:1"?1080:aspect==="4:5"?1080:1920,height:aspect==="9:16"?1920:aspect==="1:1"?1080:aspect==="4:5"?1350:1080,frameRate:30,aspectRatio:aspect||"16:9",duration:0,playhead:0,tracks:clone(DEFAULT_TRACKS),media:[],clips:[],markers:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};}
function durationOf(project){return Math.max(0,...project.clips.map(c=>c.timelineStart+Math.max(0,(c.sourceOut-c.sourceIn)/Math.max(.01,c.speed||1))));}
function findClip(project,id){return project.clips.find(c=>c.id===id)||null;}
function validateProject(p){if(!p||p.schema!=="csa-studio-project-v2")throw Error("Unsupported CSA Studio project schema.");if(!Array.isArray(p.tracks)||!Array.isArray(p.clips)||!Array.isArray(p.media))throw Error("Project timeline data is invalid.");const ids=new Set(p.tracks.map(t=>t.id));for(const c of p.clips){if(!ids.has(c.trackId))throw Error("Clip references a missing track.");if(!Number.isFinite(c.timelineStart)||c.timelineStart<0||!Number.isFinite(c.sourceIn)||!Number.isFinite(c.sourceOut)||c.sourceIn<0||c.sourceOut<=c.sourceIn)throw Error("Clip timing is invalid.");}return true;}
class TimelineStore{
 constructor(project){this.project=project||createProject();this.undoStack=[];this.redoStack=[];this.selectedClipId=null;this.listeners=new Set();this.project.duration=durationOf(this.project);}
 subscribe(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 emit(){this.project.duration=durationOf(this.project);this.project.updatedAt=new Date().toISOString();for(const fn of this.listeners)fn(this.project);}
 commit(mutator){this.undoStack.push(clone(this.project));if(this.undoStack.length>100)this.undoStack.shift();this.redoStack.length=0;mutator(this.project);validateProject(this.project);this.emit();}
 undo(){if(!this.undoStack.length)return false;this.redoStack.push(clone(this.project));this.project=this.undoStack.pop();this.emit();return true;}
 redo(){if(!this.redoStack.length)return false;this.undoStack.push(clone(this.project));this.project=this.redoStack.pop();this.emit();return true;}
 addMedia(item){const media={id:item.id||uid("media"),name:item.name,type:item.type,size:item.size||0,duration:item.duration||0,width:item.width||0,height:item.height||0,localUrl:item.localUrl||null,storageKey:item.storageKey||null,status:item.status||"local"};this.commit(p=>p.media.push(media));return media;}
 addTrack(type){const count=this.project.tracks.filter(t=>t.type===type).length+1;const track={id:uid("track"),type,name:(type==="video"?"Video":type==="audio"?"Audio":"Title")+" "+count,locked:false,muted:false};this.commit(p=>p.tracks.push(track));return track;}
 addClip(mediaId,trackId,start){const media=this.project.media.find(m=>m.id===mediaId);const track=this.project.tracks.find(t=>t.id===trackId);if(!media||!track)throw Error("Select valid media and a timeline track.");const sourceDuration=media.duration||5;const clip={id:uid("clip"),mediaId,trackId,timelineStart:Math.max(0,start||0),sourceIn:0,sourceOut:sourceDuration,speed:1,volume:1,opacity:1,rotation:0,scale:1,positionX:0,positionY:0,effects:[],keyframes:[],transitionIn:null,transitionOut:null};this.commit(p=>p.clips.push(clip));this.selectedClipId=clip.id;return clip;}
 removeClip(id){this.commit(p=>{p.clips=p.clips.filter(c=>c.id!==id);});if(this.selectedClipId===id)this.selectedClipId=null;}
 duplicateClip(id){const c=findClip(this.project,id);if(!c)return null;const copy=clone(c);copy.id=uid("clip");copy.timelineStart+=Math.max(.25,(c.sourceOut-c.sourceIn)/Math.max(.01,c.speed||1));this.commit(p=>p.clips.push(copy));this.selectedClipId=copy.id;return copy;}
 moveClip(id,start,trackId){const c=findClip(this.project,id);if(!c)return;const t=this.project.tracks.find(x=>x.id===trackId);if(!t||t.locked)return;this.commit(p=>{const x=findClip(p,id);x.timelineStart=Math.max(0,start);x.trackId=trackId;});}
 trimClip(id,edge,delta){const c=findClip(this.project,id);if(!c||!Number.isFinite(delta)||!['left','right'].includes(edge))return false;const d=delta;this.commit(p=>{const x=findClip(p,id),speed=Math.max(.01,x.speed||1);if(edge==="left"){let change=clamp(d,-x.sourceIn,x.sourceOut-x.sourceIn-.05);change=Math.max(change,-x.timelineStart*speed);x.sourceIn+=change;x.timelineStart=Math.max(0,x.timelineStart+change/speed);}else{const media=p.media.find(m=>m.id===x.mediaId),limit=Number(media?.duration)||Infinity;x.sourceOut=clamp(x.sourceOut+d,x.sourceIn+.05,limit);}});return true;}
 splitClip(id,atTimeline){const c=findClip(this.project,id);if(!c)return null;const local=(atTimeline-c.timelineStart)*(c.speed||1)+c.sourceIn;if(local<=c.sourceIn+.04||local>=c.sourceOut-.04)return null;let right;this.commit(p=>{const left=findClip(p,id);right=clone(left);right.id=uid("clip");right.sourceIn=local;right.timelineStart=atTimeline;left.sourceOut=local;p.clips.push(right);});this.selectedClipId=right.id;return right;}
 setClip(id,patch){this.commit(p=>{const c=findClip(p,id);if(!c)return;Object.assign(c,patch);});}
 setPlayhead(time){this.project.playhead=Math.max(0,time);this.emit();}
 setTrack(id,patch){this.commit(p=>{const t=p.tracks.find(x=>x.id===id);if(t)Object.assign(t,patch);});}
 addKeyframe(id,property,time,value){this.commit(p=>{const c=findClip(p,id);if(!c)return;c.keyframes=c.keyframes||[];c.keyframes.push({id:uid("kf"),property,time,value,interpolation:"linear"});c.keyframes.sort((a,b)=>a.time-b.time);});}
 addEffect(id,effect){this.commit(p=>{const c=findClip(p,id);if(!c)return;c.effects=c.effects||[];c.effects.push({id:uid("fx"),type:effect,enabled:true,params:{}});});}
 snap(time,excludeId,threshold){const points=[0,...this.project.clips.filter(c=>c.id!==excludeId).flatMap(c=>[c.timelineStart,c.timelineStart+(c.sourceOut-c.sourceIn)/Math.max(.01,c.speed||1)]),this.project.playhead];let best=time,dist=threshold||.12;for(const p of points){if(Math.abs(p-time)<dist){best=p;dist=Math.abs(p-time);}}return Math.max(0,best);}
 toJSON(){return JSON.stringify(this.project,null,2);}
}
global.CSATimeline={TimelineStore,createProject,durationOf,findClip,validateProject,uid,clone};
})(window);