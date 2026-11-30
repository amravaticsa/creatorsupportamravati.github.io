const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");

const source=fs.readFileSync(path.join(__dirname,"../studio/api/worker.js"),"utf8")
 .replace(/^import \{ CsaStudioRenderContainer \} from "\.\/render-container\.js";\s*/,"")
 .replace(/^export \{ CsaStudioRenderContainer \};\s*/,"");
const loadWorker=()=>import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));

function mockEnv({job=null,claimed=null,secret="x".repeat(48)}={}){
 const calls=[];
 const DB={prepare(sql){return{bind(...args){return{
  first:async()=>{calls.push({sql,args,method:"first"});if(sql.includes("RETURNING id,project_id"))return claimed;if(sql.startsWith("SELECT * FROM studio_render_jobs"))return job;return null;},
  run:async()=>{calls.push({sql,args,method:"run"});return{meta:{changes:1}};},
  all:async()=>({results:[]})
 };}}}};
 return{env:{DB,MEDIA:{},RENDER_RUNNER_TOKEN:secret,RENDER_CONTAINER:{getByName(){return{fetch:async()=>new Response(JSON.stringify({ok:true}),{status:200})};}}},calls};
}
const request=(path,method="POST",headers={},body)=>new Request("https://worker.test"+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});

test("render runner refuses requests until a long secret is configured",async()=>{
 const {default:worker}=await loadWorker();const {env}=mockEnv({secret:""});
 const response=await worker.fetch(request("/internal/render-jobs/claim"),env);
 assert.equal(response.status,503);
});
test("render runner rejects an incorrect bearer token",async()=>{
 const {default:worker}=await loadWorker();const {env}=mockEnv();
 const response=await worker.fetch(request("/internal/render-jobs/claim","POST",{Authorization:"Bearer wrong","X-Render-Worker":"runner-1"}),env);
 assert.equal(response.status,503);
});
test("claim requires a stable worker identity",async()=>{
 const {default:worker}=await loadWorker();const {env}=mockEnv();
 const response=await worker.fetch(request("/internal/render-jobs/claim","POST",{Authorization:"Bearer "+"x".repeat(48)}),env);
 assert.equal(response.status,400);
});
test("claim atomically returns one queued job to an authenticated runner",async()=>{
 const {default:worker}=await loadWorker();
 const claimed={id:"job-1",project_id:"project-1",owner_user_id:"user-1",preset:"1080p",manifest_json:'{"schema":"csa-render-manifest-v1","mediaIds":[]}'};
 const {env,calls}=mockEnv({claimed});
 const response=await worker.fetch(request("/internal/render-jobs/claim","POST",{Authorization:"Bearer "+"x".repeat(48),"X-Render-Worker":"runner-A"}),env);
 const data=await response.json();
 assert.equal(response.status,200);assert.equal(data.job.id,"job-1");assert.equal(data.job.worker,"runner-A");
 assert.match(calls[1].sql,/UPDATE studio_render_jobs SET status='processing'/);\n assert.match(calls[1].sql,/attempt_count=attempt_count\\+1/);
});
test("a runner cannot report progress for another worker's job",async()=>{
 const {default:worker}=await loadWorker();
 const job={id:"job-1",status:"processing",worker_id:"runner-A"};
 const {env,calls}=mockEnv({job});
 const response=await worker.fetch(request("/internal/render-jobs/job-1/progress","POST",{Authorization:"Bearer "+"x".repeat(48),"X-Render-Worker":"runner-B"},{progress:50}),env);
 assert.equal(response.status,403);assert.equal(calls.filter(x=>x.method==="run").length,0);
});
test("the owning runner can persist bounded progress",async()=>{
 const {default:worker}=await loadWorker();
 const job={id:"job-1",status:"processing",worker_id:"runner-A"};
 const {env,calls}=mockEnv({job});
 const response=await worker.fetch(request("/internal/render-jobs/job-1/progress","POST",{Authorization:"Bearer "+"x".repeat(48),"X-Render-Worker":"runner-A"},{progress:50}),env);
 const data=await response.json();assert.equal(response.status,200);assert.equal(data.progress,50);
 assert.equal(calls.filter(x=>x.method==="run").length,1);
});

test("heartbeat refreshes the persisted render lease timestamp",async()=>{
 const {default:worker}=await loadWorker();
 const job={id:"job-1",status:"processing",worker_id:"runner-A"};
 const {env,calls}=mockEnv({job});
 const response=await worker.fetch(request("/internal/render-jobs/job-1/heartbeat","POST",{Authorization:"Bearer "+"x".repeat(48),"X-Render-Worker":"runner-A"}),env);
 assert.equal(response.status,200);
 assert.ok(calls.some(x=>x.method==="run"&&/SET updated_at=strftime/.test(x.sql)));
});
test("stale render leases are reclaimed only below the three-attempt ceiling",async()=>{
 const {default:worker}=await loadWorker();
 const {env,calls}=mockEnv();
 const response=await worker.fetch(request("/internal/render-jobs/claim","POST",{Authorization:"Bearer "+"x".repeat(48),"X-Render-Worker":"runner-B"}),env);
 assert.equal(response.status,200);
 assert.match(calls[0].sql,/attempt_count>=3/);
 assert.match(calls[1].sql,/updated_at<strftime/);
 assert.match(calls[1].sql,/attempt_count<3/);
});
test("the owning runner can refresh the container heartbeat",async()=>{
 const {default:worker}=await loadWorker();
 const job={id:"job-1",status:"processing",worker_id:"runner-A"};
 const {env}=mockEnv({job});
 const response=await worker.fetch(request("/internal/render-jobs/job-1/heartbeat","POST",{Authorization:"Bearer "+"x".repeat(48),"X-Render-Worker":"runner-A"}),env);
 const data=await response.json();assert.equal(response.status,200);assert.equal(data.heartbeat,true);
});
test("a different runner cannot refresh another job heartbeat",async()=>{
 const {default:worker}=await loadWorker();
 const job={id:"job-1",status:"processing",worker_id:"runner-A"};
 const {env}=mockEnv({job});
 const response=await worker.fetch(request("/internal/render-jobs/job-1/heartbeat","POST",{Authorization:"Bearer "+"x".repeat(48),"X-Render-Worker":"runner-B"}),env);
 assert.equal(response.status,403);
});
test("AI transcription endpoint requires an authenticated CSA account",async()=>{
 const {default:worker}=await loadWorker();const {env}=mockEnv();
 const response=await worker.fetch(request("/v1/studio/ai/transcribe","POST"),env);
 assert.equal(response.status,401);
});
test("AI editing assistant endpoint requires an authenticated CSA account",async()=>{
 const {default:worker}=await loadWorker();const {env}=mockEnv();
 const response=await worker.fetch(request("/v1/studio/ai/assistant","POST"),env);
 assert.equal(response.status,401);
});
