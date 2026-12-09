#!/usr/bin/env python3
"""CSA Studio private FFmpeg render worker."""
from __future__ import annotations
import http.client, json, logging, os, shutil, signal, subprocess, tempfile, threading, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path
from typing import Any

API_BASE=os.environ.get("CSA_STUDIO_API","https://csa-studio-api-isolated-staging.creatorsupportamravati.workers.dev").rstrip("/")
TOKEN=os.environ.get("RENDER_RUNNER_TOKEN","")
WORKER_ID=os.environ.get("RENDER_WORKER_ID","csa-ffmpeg-01")[:80]
POLL_SECONDS=max(2,int(os.environ.get("POLL_SECONDS","5")))
CHUNK_SIZE=1024*1024
STOP=False
logging.basicConfig(level=os.environ.get("LOG_LEVEL","INFO"),format="%(asctime)s %(levelname)s %(message)s")
log=logging.getLogger("csa-render-worker")

def stop_handler(*_:Any)->None:
    global STOP
    STOP=True
signal.signal(signal.SIGTERM,stop_handler)
signal.signal(signal.SIGINT,stop_handler)

def request_json(path:str,method:str="GET",payload:dict|None=None,timeout:int=60)->dict:
    data=json.dumps(payload or {}).encode() if method!="GET" else None
    headers={"Authorization":f"Bearer {TOKEN}","X-Render-Worker":WORKER_ID,"Accept":"application/json"}
    if data is not None: headers["Content-Type"]="application/json"
    req=urllib.request.Request(API_BASE+path,data=data,headers=headers,method=method)
    try:
        with urllib.request.urlopen(req,timeout=timeout) as response: raw=response.read()
    except urllib.error.HTTPError as exc:
        detail=exc.read(2000).decode("utf-8","replace")
        raise RuntimeError(f"Studio API {method} {path} returned HTTP {exc.code}: {detail}") from exc
    return json.loads(raw.decode("utf-8")) if raw else {}

def download_media(job_id:str,media_id:str,target:Path)->None:
    query=urllib.parse.urlencode({"mediaId":media_id})
    path=f"/internal/render-jobs/{urllib.parse.quote(job_id)}/input?{query}"
    req=urllib.request.Request(API_BASE+path,headers={"Authorization":f"Bearer {TOKEN}","X-Render-Worker":WORKER_ID})
    try:
        with urllib.request.urlopen(req,timeout=300) as response,target.open("wb") as out:
            shutil.copyfileobj(response,out,length=CHUNK_SIZE)
    except urllib.error.HTTPError as exc:
        detail=exc.read(2000).decode("utf-8","replace")
        raise RuntimeError(f"Could not download media {media_id}: HTTP {exc.code}: {detail}") from exc
    if not target.exists() or target.stat().st_size==0: raise RuntimeError(f"Media {media_id} downloaded as an empty file")

def upload_output(job_id:str,output:Path)->None:
    size=output.stat().st_size
    if size<1 or size>2*1024*1024*1024: raise RuntimeError("Rendered output must be between 1 byte and 2 GB")
    parsed=urllib.parse.urlsplit(API_BASE)
    if parsed.scheme!="https": raise RuntimeError("CSA_STUDIO_API must use HTTPS")
    conn=http.client.HTTPSConnection(parsed.netloc,timeout=600)
    path=parsed.path.rstrip("/")+f"/internal/render-jobs/{urllib.parse.quote(job_id)}/output"
    conn.putrequest("PUT",path)
    conn.putheader("Authorization",f"Bearer {TOKEN}")
    conn.putheader("X-Render-Worker",WORKER_ID)
    conn.putheader("Content-Type","video/mp4")
    conn.putheader("Content-Length",str(size))
    conn.endheaders()
    try:
        with output.open("rb") as stream:
            while True:
                block=stream.read(CHUNK_SIZE)
                if not block: break
                conn.send(block)
        response=conn.getresponse()
        body=response.read(4000).decode("utf-8","replace")
        if response.status<200 or response.status>=300: raise RuntimeError(f"Render output upload failed: HTTP {response.status}: {body}")
        result=json.loads(body) if body else {}
        if not result.get("ok"): raise RuntimeError(f"Render output upload failed: {result}")
    finally: conn.close()

def ffprobe(path:Path)->dict:
    proc=subprocess.run(["ffprobe","-v","error","-show_streams","-show_format","-of","json",str(path)],check=True,capture_output=True,text=True,timeout=60)
    return json.loads(proc.stdout or "{}")

def ff_escape(value:str)->str:
    return str(value).replace("\\","\\\\").replace(":","\\:").replace("'","\\'").replace(",","\\,").replace("[","\\[").replace("]","\\]").replace("%","\\%")

def atempo_chain(speed:float)->str:
    speed=min(8.0,max(0.1,speed)); factors=[]
    while speed>2.0: factors.append(2.0); speed/=2.0
    while speed<0.5: factors.append(0.5); speed/=0.5
    factors.append(speed)
    return ",".join(f"atempo={x:.6f}" for x in factors)

def dimensions(preset:str,aspect:str)->tuple[int,int]:
    if preset=="vertical": return 1080,1920
    if preset=="square": return 1080,1080
    if preset=="1080p": return (1080,1920) if aspect=="9:16" else (1080,1080) if aspect=="1:1" else (1080,1350) if aspect=="4:5" else (1920,1080)
    if preset=="4k": return (2160,3840) if aspect=="9:16" else (2160,2160) if aspect=="1:1" else (2160,2700) if aspect=="4:5" else (3840,2160)
    raise ValueError(f"Unsupported render preset: {preset}")

def build_render_command(edit_state:dict,preset:str,media_files:dict[str,Path],media_probe:dict[str,dict],output:Path)->tuple[list[str],float]:
    clips=edit_state.get("clips") or []; media=edit_state.get("media") or []; tracks=edit_state.get("tracks") or []
    track_map={str(t.get("id")):t for t in tracks}; media_map={str(m.get("id")):m for m in media}
    if len(clips)>500 or len(media)>500: raise ValueError("Render timeline exceeds the 500 clip/media safety limit")
    valid_clips=[]; total_duration=0.0
    for clip in clips:
        item=media_map.get(str(clip.get("mediaId")))
        if not item: raise ValueError("Timeline contains a clip with missing media metadata")
        start=max(0.0,float(clip.get("timelineStart",0))); source_in=max(0.0,float(clip.get("sourceIn",0)))
        source_out=float(clip.get("sourceOut",0)); speed=min(8.0,max(0.1,float(clip.get("speed",1) or 1)))
        if source_out<=source_in: continue
        duration=(source_out-source_in)/speed; end=start+duration; total_duration=max(total_duration,end)
        valid_clips.append((clip,item,start,source_in,source_out,speed,duration,end))
    if not valid_clips or total_duration<=0: raise ValueError("Add at least one clip to the timeline before rendering")
    if total_duration>4*60*60: raise ValueError("Render duration exceeds the four-hour safety limit")
    width,height=dimensions(preset,str(edit_state.get("aspectRatio") or "16:9"))
    fps=min(60,max(1,int(edit_state.get("frameRate") or 30)))
    inputs=["-hide_banner","-y"]; input_index={}
    for clip,item,*_ in valid_clips:
        if item.get("type")=="text": continue
        cloud_id=str(item.get("cloudMediaId") or "")
        if not cloud_id or cloud_id not in media_files: raise ValueError(f"Media '{item.get('name','unknown')}' has not been uploaded to CSA Cloud")
        input_index[str(clip.get("id"))]=len(input_index)
        if str(item.get("type","")).startswith("image/"): inputs+=["-loop","1","-framerate",str(fps),"-i",str(media_files[cloud_id])]
        else: inputs+=["-i",str(media_files[cloud_id])]
    filters=[f"color=c=black:s={width}x{height}:r={fps}:d={total_duration:.6f}[base0]"]
    base_label="base0"; video_count=0; audio_chains=[]
    ordered=sorted(valid_clips,key=lambda row:(next((i for i,t in enumerate(tracks) if str(t.get("id"))==str(row[0].get("trackId"))),0),row[2]))
    for clip,item,start,source_in,source_out,speed,duration,end in ordered:
        track=track_map.get(str(clip.get("trackId")),{}); track_type=str(track.get("type") or "video"); item_type=str(item.get("type") or "")
        if item_type=="text" or track_type=="text":
            title=str(clip.get("titleText") or item.get("titleText") or item.get("name",""))
            if title:
                opacity=min(1.0,max(0.0,float(clip.get("opacity",1) or 0))); scale=min(3.0,max(0.1,float(clip.get("scale",1) or 1)))
                fontsize=max(24,int(width*0.055*scale))
                x=f"(w-text_w)/2+{float(clip.get('positionX',0))*width/1920:.2f}"
                y=f"(h-text_h)/2+{float(clip.get('positionY',0))*height/1080:.2f}"
                label=f"base{video_count+1}"
                filters.append(f"[{base_label}]drawtext=fontfile='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf':text='{ff_escape(title)}':fontcolor=white@{opacity:.3f}:fontsize={fontsize}:borderw=2:bordercolor=black@0.7:x='{x}':y='{y}':enable='between(t,{start:.6f},{end:.6f})'[{label}]")
                base_label=label; video_count+=1
            continue
        cloud_id=str(item.get("cloudMediaId")); idx=input_index[str(clip.get("id"))]
        track_muted=bool(track.get("muted")); is_image=item_type.startswith("image/"); is_video=item_type.startswith("video/")
        if track_type=="video" and (is_video or is_image):
            scale=min(3.0,max(0.1,float(clip.get("scale",1) or 1))); opacity=min(1.0,max(0.0,float(clip.get("opacity",1) or 0)))
            rotation=float(clip.get("rotation",0) or 0); pos_x=float(clip.get("positionX",0) or 0)*width/1920; pos_y=float(clip.get("positionY",0) or 0)*height/1080
            fade_in=min(duration,max(0.0,float(clip.get("transitionIn",0) or 0))); fade_out=min(duration,max(0.0,float(clip.get("transitionOut",0) or 0)))
            chain=f"[{idx}:v]trim=start={source_in:.6f}:duration={source_out-source_in:.6f},setpts=(PTS-STARTPTS)/{speed:.6f},scale={width}:{height}:force_original_aspect_ratio=decrease,scale=iw*{scale:.6f}:ih*{scale:.6f},format=rgba,colorchannelmixer=aa={opacity:.6f}"
            if abs(rotation)>0.01: chain+=f",rotate={rotation:.6f}*PI/180:ow=rotw(iw):oh=roth(ih):c=none"
            if fade_in>0: chain+=f",fade=t=in:st=0:d={fade_in:.6f}:alpha=1"
            if fade_out>0: chain+=f",fade=t=out:st={max(0.0,duration-fade_out):.6f}:d={fade_out:.6f}:alpha=1"
            chain+=f",fps={fps},setpts=PTS+{start:.6f}/TB[vclip{video_count}]"; filters.append(chain)
            label=f"base{video_count+1}"
            filters.append(f"[{base_label}][vclip{video_count}]overlay=x='(W-w)/2+{pos_x:.2f}':y='(H-h)/2+{pos_y:.2f}':eof_action=pass:shortest=0:enable='between(t,{start:.6f},{end:.6f})'[{label}]")
            base_label=label; video_count+=1
        has_audio=any(s.get("codec_type")=="audio" for s in media_probe.get(cloud_id,{}).get("streams",[]))
        if has_audio and not track_muted and (track_type=="audio" or is_video):
            volume=min(2.0,max(0.0,float(clip.get("volume",1) or 0)))
            fade_in=min(duration,max(0.0,float(clip.get("transitionIn",0) or 0))); fade_out=min(duration,max(0.0,float(clip.get("transitionOut",0) or 0)))
            chain=f"[{idx}:a]atrim=start={source_in:.6f}:duration={source_out-source_in:.6f},asetpts=PTS-STARTPTS,{atempo_chain(speed)},volume={volume:.6f}"
            if fade_in>0: chain+=f",afade=t=in:st=0:d={fade_in:.6f}"
            if fade_out>0: chain+=f",afade=t=out:st={max(0.0,duration-fade_out):.6f}:d={fade_out:.6f}"
            delay=max(0,int(start*1000)); chain+=f",adelay={delay}|{delay}[aud{len(audio_chains)}]"; audio_chains.append(chain)
    filters.append(f"[{base_label}]format=yuv420p[vout]")
    if audio_chains:
        filters.extend(audio_chains); labels="".join(f"[aud{i}]" for i in range(len(audio_chains)))
        filters.append(f"{labels}amix=inputs={len(audio_chains)}:duration=longest:dropout_transition=0,alimiter=limit=0.95[aout]")
    command=inputs+["-filter_complex",";".join(filters),"-map","[vout]"]
    command+=["-map","[aout]"] if audio_chains else ["-an"]
    command+=["-t",f"{total_duration:.6f}","-r",str(fps),"-c:v","libx264","-preset","veryfast","-crf","18","-pix_fmt","yuv420p","-movflags","+faststart"]
    if audio_chains: command+=["-c:a","aac","-b:a","192k"]
    command+=["-progress","pipe:1","-nostats",str(output)]
    return command,total_duration

def render_job(job:dict)->None:
    job_id=str(job["id"]); manifest=job.get("manifest") or {}; edit_state=manifest.get("editState") or {}
    media_items=edit_state.get("media") or []; cloud_ids=set(str(x) for x in (manifest.get("mediaIds") or []))
    log.info("Claimed render job %s (%s)",job_id,job.get("preset"))
    with tempfile.TemporaryDirectory(prefix="csa-render-") as tmp:
        root=Path(tmp); media_files={}; probes={}
        for item in media_items:
            cloud_id=str(item.get("cloudMediaId") or "")
            if not cloud_id or cloud_id not in cloud_ids or item.get("type")=="text" or cloud_id in media_files: continue
            ext=Path(str(item.get("name") or "asset.bin")).suffix[:10] or ".bin"; target=root/f"media-{len(media_files)}{ext}"
            download_media(job_id,cloud_id,target); media_files[cloud_id]=target; probes[cloud_id]=ffprobe(target)
        output=root/"render.mp4"
        command,duration=build_render_command(edit_state,str(job.get("preset") or manifest.get("preset")),media_files,probes,output)
        log.info("Rendering %s at %.2fs; inputs=%d",job_id,duration,len(media_files))
        log_file=root/"ffmpeg.log"; last_progress=0.0; last_update=0.0
        with log_file.open("wb") as errlog:
            process=subprocess.Popen(["ffmpeg"]+command,stdout=subprocess.PIPE,stderr=errlog,text=True,bufsize=1)
            assert process.stdout is not None
            for line in process.stdout:
                line=line.strip()
                if line.startswith("out_time_ms="):
                    try: last_progress=min(95.0,max(1.0,int(line.split("=",1)[1])/1_000_000/duration*95.0))
                    except ValueError: pass
                now=time.time()
                if now-last_update>=8:
                    try: request_json(f"/internal/render-jobs/{job_id}/progress","POST",{"progress":int(last_progress)},timeout=20)
                    except Exception as exc: log.warning("Progress update failed for %s: %s",job_id,exc)
                    last_update=now
                if STOP:
                    process.terminate(); raise RuntimeError("Render worker is shutting down")
            code=process.wait()
        if code!=0: raise RuntimeError(f"FFmpeg exited with code {code}: {log_file.read_text('utf-8',errors='replace')[-5000:]}")
        if not output.exists() or output.stat().st_size==0: raise RuntimeError("FFmpeg finished without creating an output file")
        request_json(f"/internal/render-jobs/{job_id}/progress","POST",{"progress":97})
        upload_output(job_id,output); request_json(f"/internal/render-jobs/{job_id}/complete","POST",{})
        log.info("Render job %s completed (%d bytes)",job_id,output.stat().st_size)

def main()->None:
    if len(TOKEN)<32: raise SystemExit("RENDER_RUNNER_TOKEN must contain at least 32 characters")
    for binary in ("ffmpeg","ffprobe"):
        if not shutil.which(binary): raise SystemExit(f"Required executable not found: {binary}")
    log.info("CSA Studio FFmpeg worker started; API=%s worker=%s",API_BASE,WORKER_ID)
    while not STOP:
        try:
            response=request_json("/internal/render-jobs/claim","POST",{},timeout=30); job=response.get("job")
            if not job: time.sleep(POLL_SECONDS); continue
            heartbeat_stop=threading.Event()
            def keep_container_alive()->None:
                while not heartbeat_stop.wait(30):
                    try: request_json(f"/internal/render-jobs/{urllib.parse.quote(str(job['id']))}/heartbeat","POST",{},timeout=20)
                    except Exception as exc: log.warning("Render container heartbeat failed: %s",exc)
            heartbeat_thread=threading.Thread(target=keep_container_alive,name="render-heartbeat",daemon=True)
            heartbeat_thread.start()
            try: render_job(job)
            except Exception as exc:
                log.exception("Render job %s failed",job.get("id"))
                try: request_json(f"/internal/render-jobs/{urllib.parse.quote(str(job['id']))}/fail","POST",{"code":"FFMPEG_RENDER_FAILED","message":str(exc)[:500]},timeout=30)
                except Exception: log.exception("Could not mark render job %s failed",job.get("id"))
            finally:
                heartbeat_stop.set()
                heartbeat_thread.join(timeout=2)
        except Exception:
            log.exception("Render worker polling error"); time.sleep(POLL_SECONDS)
    log.info("CSA Studio FFmpeg worker stopped")

if __name__=="__main__": main()
