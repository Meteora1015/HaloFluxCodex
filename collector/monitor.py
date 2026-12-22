"""HaloFluxCodex local telemetry for Windows. No remote service required."""
import argparse
import ctypes as ct
from ctypes import wintypes as wt
import datetime as dt
import os, sys, json, time, re, threading, collections, socket
import heapq
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
BASE=Path(__file__).resolve().parent
import psutil
sys.path.insert(0,str(BASE))
from context_meter import Meter
HOME=Path(os.environ.get('CODEX_HOME') or Path.home()/'.codex').expanduser().resolve()
ADDR=('127.0.0.1',8791)
MB=1024**2

class Formatted(ct.Union):
    _fields_=[('value',ct.c_double),('ptr',ct.c_void_p)]
class Item(ct.Structure):
    _fields_=[('name',wt.LPWSTR),('status',wt.DWORD),('data',Formatted)]
class GPU:
    def __init__(self):
        self.p=ct.WinDLL('pdh')
        self.query,self.counter=wt.HANDLE(),wt.HANDLE()
        self.ready=False
    def sample(self):
        p=self.p
        if not self.ready:
            if p.PdhOpenQueryW(None,0,ct.byref(self.query)):return None
            if p.PdhAddEnglishCounterW(self.query,r'\GPU Engine(*)\Utilization Percentage',0,ct.byref(self.counter)):
                p.PdhCloseQuery(self.query)
                return None
            self.ready=True
        if p.PdhCollectQueryData(self.query):return None
        size,n=wt.DWORD(),wt.DWORD()
        get=p.PdhGetFormattedCounterArrayW
        get(self.counter,0x200,ct.byref(size),ct.byref(n),None)
        if not 0<size.value<32*MB:return None
        buf=ct.create_string_buffer(size.value)
        if get(self.counter,0x200,ct.byref(size),ct.byref(n),buf):return None
        if n.value*ct.sizeof(Item)>len(buf):return None
        engines=collections.defaultdict(float)
        for v in (Item*n.value).from_buffer(buf):
            if v.status in (0,1) and v.name:
                engines[v.name.partition('_luid_')[2].partition('#')[0]]+=max(0,v.data.value)
        if not engines:return None
        peak=max(engines,key=engines.get)
        return dict(ok=True,util=round(min(100,engines[peak]),2),active=sum(v>0 for v in engines.values()),instances=n.value,engines=[dict(n=peak.split('engtype_')[-1][:18])])

# Terminal summaries are selected from literals only. Never publish command arguments,
# working directories, transcript text, stdout/stderr, file names or session ids.
COMMANDS = """Get-Content Get-ChildItem Select-String Get-Item Get-Date Get-FileHash
Get-Process Get-CimInstance Get-Service Get-NetTCPConnection Get-Counter Get-WinEvent
Invoke-RestMethod Invoke-WebRequest Test-Path Resolve-Path Copy-Item Set-Content
New-Item Move-Item Remove-Item Set-Item Add-Content Start-Process Stop-Process
Start-Sleep Write-Output ConvertFrom-Json ConvertTo-Json Measure-Object
python python3 pythonw py pip node npm npx pnpm yarn bun dotnet cargo rustc
go javac java cmake ninja make msbuild tsc pytest uv ffmpeg ffprobe magick
git rg grep findstr dir ls cat head tail echo where whoami tasklist timeout
type tar powershell pwsh cmd bash wsl curl docker ssh scp robocopy xcopy""".split()
KNOWN={x.lower():x for x in COMMANDS}
SUB={'git':'status diff log show add commit restore fetch pull push switch branch rev-parse ls-files worktree clone',
     'npm':'run install ci test start exec','pnpm':'run install test build dev',
     'cargo':'check run build test fmt','go':'build test run','docker':'ps build compose logs',
     'python':'-m','dotnet':'run test build','uv':'run sync pip'}
START={'task_started','turn_started'}
END={'task_complete','turn_complete','turn_completed','task_completed','turn_aborted',
     'task_aborted','turn_failed','task_failed','turn_interrupted','shutdown_complete'}
def summarize(command):
    parts=command if isinstance(command,list) else [command]
    head=str(parts[0] if parts else '').replace('\\','/').rsplit('/',1)[-1].lower().removesuffix('.exe')
    shell={'cmd':'CMD','powershell':'PowerShell','pwsh':'PowerShell','bash':'Bash','sh':'Shell','zsh':'Shell'}.get(head,'终端')
    s=' '.join(str(x)[:6144] for x in (parts[1:] if shell!='终端' else parts))[:8192]
    if 'fastsh.exe' in s.lower():
        s=re.split(r'(?i)fastsh\.exe["\s]+(?:run|batch)\s+(?:--quiet\s+)?--\s+',s,maxsplit=1)[-1]
        s=re.sub(r'(?i)%cmdcmdline:~0,1%',' ; ',s)
        shell='fastsh'
    if head in KNOWN and shell=='终端':s=head+' '+' '.join(str(x)[:200] for x in parts[1:3])
    labels=[]
    for m in re.finditer(r"""(?im)(?:^|[;&|\n({]|=\s*|(?:-command|/c|-c)\s+)\s*["']?([a-z][a-z0-9-]{0,38})(?:\.exe)?(?=$|[\s"');|&])""",s):
        name=m[1].lower()
        if name not in KNOWN:continue
        label=KNOWN[name]
        tail=s[m.end():].strip().split(None,2)
        if tail and tail[0].lower() in SUB.get(name,'').split():
            sub=tail[0].lower()
            if sub=='-m':
                if len(tail)>1 and tail[1].lower() in ['pytest','pip','unittest','compileall','py_compile','venv']:label+=' -m '+tail[1].lower()
            else:label+=' '+sub
        if name in ('python','python3','py','pythonw') and label==KNOWN[name]:
            if tail and tail[0]=='-c':label+=' · 执行代码'
            elif tail and not tail[0].startswith('-'):label+=' · 运行脚本'
        if label not in labels:labels.append(label)
        if len(labels)>=2:break
    return ' · '.join(labels) or shell

def command_row(data,ts):
    item=data.get('item') or {}
    if not isinstance(item,dict) or item.get('type') not in ('CommandExecution','commandExecution'):return
    if data['type'] not in ('item_completed','item_started'):return
    code=item.get('exit_code',item.get('exitCode'))
    if type(code)!=int or abs(code)>2**32:code=None
    status=str(item.get('status','')).lower()
    mode=('running' if data['type']=='item_started' else
          'cancel' if status in ('interrupted','cancelled','canceled','declined') else
          'fail' if status=='failed' or code not in (0,None) else
          'ok' if status=='completed' or code==0 else 'done')
    duration=item.get('duration')
    ms=None
    if isinstance(duration,dict):ms=round(float(duration.get('secs',0))*1000+float(duration.get('nanos',0))/1e6)
    elif data.get('completed_at_ms') and data.get('started_at_ms'):ms=data['completed_at_ms']-data['started_at_ms']
    if not isinstance(ms,int) or not 0<=ms<10**10:ms=None
    return dict(at=round(ts*1000),label=summarize(item.get('command','')),status=mode,code=code,ms=ms)

class Usage:
    def __init__(self):
        self.cursors={}
        self.events={}
        self.today=None
        self.files=[]
        self.refresh=0
        self.turns={}
        self.end_times={}
        self.daily=set()
        self.ops={}
        self.sizes={}
        self.starts={}
        self.meter=Meter()
    def read(self,path,midnight):
        stat=path.stat()
        name=path.name
        pos,previous,model,mtime,sid=self.cursors.get(name,(0,None,None,0,name))
        if stat.st_size<pos or (stat.st_size==pos and mtime!=stat.st_mtime_ns):
            pos,previous,model,sid=0,None,None,name
            self.starts.pop(name,None)
            self.meter.windows.clear()
        if stat.st_size==pos:return
        with path.open('rb') as src:
            src.seek(pos)
            for line in src:
                if not line.endswith(b'\n'):break
                pos+=len(line)
                header=line[:160]
                if b'"compacted"' in header and re.search(rb'"type"\s*:\s*"compacted"',header):
                    self.starts[name]=pos-len(line)
                    continue
                if b'"event_msg"' in header:
                    if (b'"item_completed"' in header or b'"item_started"' in header) and b'CommandExecution' not in line[:512] and b'commandExecution' not in line[:512]:continue
                elif b'"turn_context"' not in header and b'"session_meta"' not in header:continue
                try:
                    item=json.loads(line)
                    data=item['payload']
                    if item['type']=='session_meta':
                        # Forked transcripts may embed a second, parent metadata row.
                        if sid==name:sid=data.get('id') or data.get('thread_id') or name
                        continue
                    if item['type']=='turn_context':
                        candidate=data.get('model') or ''
                        if re.fullmatch(r'[A-Za-z0-9_.:/-]{1,64}',candidate):model=candidate
                        continue
                    if item['type']!='event_msg':continue
                    t=data.get('type')
                    ts=dt.datetime.fromisoformat(item['timestamp']).timestamp()
                    if t in START or t in END:
                        if data.get('thread_id') and data['thread_id']!=sid:continue
                        if ts>=midnight:self.daily.add(sid)
                        turn=data.get('turn_id')
                        old=self.turns.get(sid)
                        if t in END:
                            k=(sid,turn)
                            self.end_times[k]=max(ts,self.end_times.get(k,0))
                            if old and ts>=old[0] and (not turn or not old[2] or turn==old[2]):
                                self.turns[sid]=(old[0],False,old[2],old[3])
                        elif not old or ts>old[0]:
                            end=max(self.end_times.get((sid,turn),0),self.end_times.get((sid,None),0))
                            self.turns[sid]=(ts,ts>end,turn,name)
                        continue
                    if t in ('item_completed','item_started'):
                        if ts<midnight-86400 or (data.get('thread_id') and data['thread_id']!=sid):continue
                        entry=command_row(data,ts)
                        if entry:
                            identity=(sid,data.get('turn_id'),data['item'].get('id') or item['timestamp'])
                            if identity not in self.ops or self.ops[identity]['at']<=entry['at']:self.ops[identity]=entry
                            if len(self.ops)>48:self.ops=dict(heapq.nlargest(24,self.ops.items(),key=lambda pair:pair[1]['at']))
                        continue
                    if t!='token_count' or not data.get('info'):continue
                    info=data['info']
                    total=int(info['total_token_usage']['total_tokens'])
                    if previous==total:continue
                    previous=total
                    if ts<midnight-60:continue
                    u=info['last_token_usage']
                    key=(item['timestamp'],total)
                    self.events.setdefault(key,(ts,sid,model,int(u['input_tokens']),int(u['output_tokens']),int(u.get('cached_input_tokens',0)),int(u.get('reasoning_output_tokens',0)),int(u['total_tokens']),info.get('model_context_window'),path,self.starts.get(name,0),pos))
                except (KeyError,TypeError,ValueError,OverflowError,AttributeError,OSError):continue
        self.cursors[name]=(pos,previous,model,stat.st_mtime_ns,sid)
    def sample(self,now,started,ongoing=()):
        date=dt.date.fromtimestamp(now)
        midnight=dt.datetime.combine(date,dt.time.min).timestamp()
        if date!=self.today:
            self.events={k:v for k,v in self.events.items() if v[0]>=midnight-60}
            self.daily.clear()
            self.today=date
            self.refresh=0
        if now>=self.refresh:
            self.files=[]
            # Some open NTFS logs retain an old directory mtime. Include logs
            # from the lifetime of the Codex process and keep tailing them.
            floor=min(midnight-86400,(started or midnight)-3)
            for folder in ['sessions','archived_sessions']:
                for p in (HOME/folder).rglob('rollout-*.jsonl'):
                    try:
                        stat=p.stat()
                        previous=self.sizes.get(p.name)
                        self.sizes[p.name]=stat.st_size
                        if stat.st_mtime>=floor or p.name in self.cursors or previous is not None and stat.st_size!=previous:
                            self.files.append(p)
                        elif previous is None and folder=='sessions':
                            # A long-running writer may still have yesterday's
                            # mtime even if the collector has just restarted.
                            with p.open('rb') as src:
                                src.seek(max(0,stat.st_size-65536))
                                stamps=re.findall(rb'(?:^|\n)\{"timestamp":"([0-9TZ:.\-+]+)"',src.read())
                            if stamps and dt.datetime.fromisoformat(stamps[-1].decode()).timestamp()>=floor:self.files.append(p)
                    except ValueError:continue
                    except OSError:pass
            self.files.sort(key=lambda p:p.name)
            self.refresh=now+1
        failed=0
        live=set()
        for p in self.files:
            try:
                self.read(p,midnight)
                if 'archived_sessions' not in p.parts:live.add(p.name)
            except OSError:
                self.refresh=0
                failed+=1
        # Only the newest turn for each logical thread is eligible. Ignore
        # orphaned starts from previous Codex runs, even if no abort was logged.
        active={k for k,(ts,on,turn,name) in self.turns.items() if started and on and name in live and ts>=started-3}
        rows=[e for e in self.events.values() if e[0]>=midnight]
        latest=heapq.nlargest(6,rows,key=lambda x:x[0])
        last=latest[0] if latest else None
        recent=[e for e in self.events.values() if now-60<e[0]<=now+1]
        terminal=[]
        for (sid,turn,_),entry in sorted(self.ops.items(),key=lambda p:p[1]['at'],reverse=True):
            if entry['at']<(now-86400)*1000:continue
            if entry['status']=='running' and (sid not in active or turn!=self.turns[sid][2]):continue
            terminal.append(entry)
            if len(terminal)==6:break
        if started and ongoing:
            pending=[x['at'] for x in terminal if x['status']=='running']
            for at,label in ongoing:
                if at<(now-86400)*1000:continue
                hit=next((x for x in pending if abs(x-at)<550),None)
                if hit is not None:
                    pending.remove(hit)
                    continue
                terminal.append(dict(at=at,label=label,status='running',code=None,ms=max(0,int(now*1000)-at)))
            terminal=sorted(terminal,key=lambda x:x['at'],reverse=True)[:6]
        return dict(day=date.isoformat(),readErrors=failed,model=last[2] if last else None,
          contextDetail=self.meter.measure(last[9],last[10],last[11],last[3]) if last else None,
          recent=[dict(at=round(x[0]*1000),model=x[2],input=x[3],output=x[4]) for x in latest],
          terminal=terminal,lastAt=round(last[0]*1000) if last else None,context=last[8] if last else None,
          lastInput=last[3] if last else None,lastOutput=last[4] if last else None,
          input=sum(e[3] for e in rows),output=sum(e[4] for e in rows),cached=sum(e[5] for e in rows),
          reasoning=sum(e[6] for e in rows),total=sum(e[7] for e in rows),updates=len(rows),
          sessions=len(self.daily|active|{e[1] for e in rows}),active=len(active),
          output60=sum(e[4] for e in recent),tokens60=sum(e[7] for e in recent))



def network():
    # Exclude software tunnels, loopback and virtual switch interfaces.
    return {k:v for k,v in psutil.net_io_counters(pernic=True).items() if re.match(r'^(以太网|Ethernet|WLAN|Wi-Fi|无线网络连接|本地连接)(?:$| \d+$)',k,re.I)}
# Fast commands are reported by CommandExecution. Bridge the gap before that
# event using only direct shell children of Codex. Cache labels, never argv.
_shells={}
def processes(ongoing=None):
    allp=psutil.pids()
    births=[]
    found={}
    for proc in psutil.process_iter(['name']):
        if (proc.info['name'] or '').lower()!='codex.exe':continue
        try:
            birth=proc.create_time()
            births.append(birth)
            if ongoing is None:continue
            children=proc.children()
        except psutil.Error:continue
        for child in children:
            try:
                name=child.name().lower()
                if name not in ('cmd.exe','pwsh.exe','powershell.exe','bash.exe','wsl.exe'):continue
                when=child.create_time()
                if when<birth:continue
                key=(child.pid,when)
                label=_shells.get(key)
                if not label:
                    argv=child.cmdline()
                    if name=='cmd.exe':
                        # Windows cmd may have already consumed its /c command.
                        fast=next((x for x in child.children() if x.name().lower()=='fastsh.exe'),None)
                        if fast:argv=fast.cmdline()
                        elif not any(x.lower() in ('/c','/k') for x in argv):continue
                    elif not any(x.lower() in ('-c','-lc','-command','-file','-exec','--exec') for x in argv):continue
                    label=summarize(argv)
                    if label=='终端':label='CMD' if name=='cmd.exe' else 'Shell'
                found[key]=label
                ongoing.append((round(when*1000),label))
            except (psutil.Error,OSError,ValueError):continue
    if ongoing is not None:
        _shells.clear()
        _shells.update(found)
    return dict(count=len(allp),codex=len(births)),min(births,default=None)


lock=threading.Condition()
frame={}
streams=0
hud={}
error=None
def sampler():
    global frame,error
    usage=Usage()
    gpu=GPU()
    before=network()
    boot=psutil.boot_time()
    psutil.cpu_percent(percpu=True)
    prev=time.monotonic()
    time.sleep(.5)
    seq=0
    while True:
        begin=time.monotonic()
        try:
            now=time.time()
            ongoing=[]
            proc,started=processes(ongoing)
            cx=usage.sample(now,started,ongoing)
            cx['running']=bool(proc['codex'])
            cores=psutil.cpu_percent(percpu=True)
            mem=psutil.virtual_memory()
            current=network()
            interval=max(.001,begin-prev)
            common=before.keys() & current.keys()
            def speed(key):
                if not common:return None
                return round(sum(max(0,getattr(current[k],key)-getattr(before[k],key)) for k in common)/interval)
            net=dict(down=speed('bytes_recv'),up=speed('bytes_sent'),ifaces=len(common))
            prev,before=begin,current
            try:graphics=gpu.sample()
            except Exception:graphics=None
            seq+=1
            result=dict(seq=seq,ts=int(now*1000),dt=round(interval,3),codex=cx,
                sys=dict(src='CODEX + WIN',uptime=int(now-boot)),proc=proc,net=net,
                gpu=graphics or dict(ok=False),mem=dict(pct=mem.percent,avail=mem.available),
                cpu=dict(total=round(sum(cores)/len(cores),2),cores=cores,logical=len(cores)),
                sampleMs=round((time.monotonic()-begin)*1000,2))
            with lock:
                frame,error=result,None
                lock.notify_all()
        except Exception as exc:error=type(exc).__name__
        time.sleep(max(.1,1-(time.monotonic()-begin)))

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_GET(self):
        global streams,hud
        origin=self.headers.get('Origin','')
        port=self.server.server_port
        if self.headers.get('Host') not in (f'127.0.0.1:{port}',f'localhost:{port}') or origin not in ('','null','file://',f'http://127.0.0.1:{port}'):
            self.send_error(403)
            return
        path=self.path.split('?')[0]
        if re.fullmatch(r'/api/health\?hud=\d{1,9}(,\d{1,9}){7}((,\d{1,9}){6})?',self.path):
            hud=dict(zip(('width','height','scale','frames','errors','codexUI','scaleProperty','receivedCodex','active','terminalRows','listener','callbacks','signals','source'),map(int,self.path.split('=')[1].split(','))))
            hud['at']=int(time.time())
        if path not in ['/api/stream','/api/sample','/api/health','/api/config']:
            self.send_error(404)
            return
        sse=path=='/api/stream'
        self.send_response(200)
        if origin:self.send_header('Access-Control-Allow-Origin',origin)
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Type','text/event-stream' if sse else 'application/json')
        self.send_header('X-Content-Type-Options','nosniff')
        self.end_headers()
        if not sse:
            ok=bool(frame) and time.time()-frame['ts']/1000<5 and not error
            data={'/api/health':dict(ok=ok,samplerUp=ok,streams=streams,seq=frame.get('seq'),error=error,hud=hud),'/api/config':{},'/api/sample':frame}
            self.wfile.write(json.dumps(data[path]).encode())
            return
        self.connection.settimeout(5)
        with lock:streams+=1
        try:
            last=0
            while True:
                with lock:
                    if not lock.wait_for(lambda:frame.get('seq',0)!=last,timeout=8):break
                    f=frame
                    last=f['seq']
                self.wfile.write(b'data: '+json.dumps(dict(type='frame',frame=f),separators=(',',':')).encode()+b'\n\n')
        except OSError:pass
        finally:
            with lock:streams-=1

class Local(ThreadingHTTPServer):
    allow_reuse_address=False
    def server_bind(self):
        self.socket.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        super().server_bind()
    def get_request(self):
        sock,addr=super().get_request()
        sock.settimeout(5)
        return sock,addr
    def handle_error(self,*args):pass
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port',type=int,default=ADDR[1],help='Loopback port (default 8791)')
    port=parser.parse_args().port
    if not 1<=port<=65535:parser.error('port must be between 1 and 65535')
    with Local((ADDR[0],port),Handler) as server:
        print(f'HaloFluxCodex running on http://127.0.0.1:{port}/api/health (Ctrl+C to stop)',flush=True)
        threading.Thread(target=sampler,daemon=True).start()
        try:server.serve_forever()
        except KeyboardInterrupt:pass
