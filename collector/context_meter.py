"""Estimate visible text in the latest request. No transcript leaves this process."""
from pathlib import Path
from collections import Counter, OrderedDict
import json, hashlib, os, re

LIB=Path(__file__).resolve().parent/'.cache'
VOCAB='fb374d419588a4632f3f557e76b4b70aebbca790'
DIGEST='446a9538cb6c348e3516120d7c08b09f57c36495e2acfffe59a5bf8b0cfb1a2d'
_bpe=None
def encoder():
    global _bpe
    if _bpe is None:
        data=LIB/'data'
        if hashlib.sha256((data/VOCAB).read_bytes()).hexdigest()!=DIGEST:
            raise ValueError('Missing local vocabulary')
        from tiktoken_ext.openai_public import o200k_base
        from tiktoken._tiktoken import CoreBPE
        # Use the local, hash-checked vocabulary. No network fallback.
        import tiktoken.load as loader
        def offline(_):raise OSError('Offline only')
        loader.read_file=offline
        os.environ['TIKTOKEN_CACHE_DIR']=str(data)
        args=o200k_base()
        # Keep only the native encoder, not a second Python copy of its ranks.
        _bpe=CoreBPE(args['mergeable_ranks'],args['special_tokens'],args['pat_str'])
    return _bpe

def count(value):
    if not isinstance(value,str) or not value:return 0
    # Keep pathological giant tool results out of the sampling hot path.
    return sum(len(encoder().encode_ordinary(value[i:i+8192])) for i in range(0,min(len(value),131072),8192))

def texts(value):
    if isinstance(value,str):yield value
    elif isinstance(value,list):
        for part in value:
            if isinstance(part,dict) and part.get('type') in ('text','input_text','output_text'):
                yield part.get('text','')

# Export only fixed labels. No arguments, paths or private MCP server names.
TOOLS=set('exec exec_command shell shell_command local_shell write_stdin apply_patch view_image wait wait_agent spawn_agent send_message request_user_input request_user_input_async web_search read_file list_dir search_files update_plan js js_reset'.split())
MCP=set('hindsight_search_pages hindsight_list_pages hindsight_read_page hindsight_capture_initiative hindsight_reflect hindsight_ingest_document search execute read_resource list_resources get_profile browser_snapshot browser_click browser_navigate js'.split())
def tool(name):
    if not isinstance(name,str):return 'tool:other'
    if name.startswith(('mcp__','mcp.')):
        leaf=name.split('__')[-1].split('.')[-1]
        return 'mcp:'+(leaf if leaf in MCP else 'other')
    leaf=name.split('.')[-1]
    return 'tool:'+(leaf if leaf in TOOLS else 'other')

DIRECT=re.compile(r'^\s*(?:text\(\s*|image\(\s*|(?:const|let)\s+\w+\s*=\s*)?\(?await\s+tools\.(\w+)\s*\(')
def classify(name,source):
    # Only a single, literal top-level call is attributable to its wrapped tool.
    # Batches, stored functions and arbitrary scripts stay with their wrapper.
    if name in ('exec','functions.exec') and isinstance(source,str) and source.count('tools.')==1:
        found=DIRECT.match(source)
        if found:return tool(found[1])
    return tool(name)

BLOCKS=re.compile(r'(?s)<(skills_instructions|skill|skills|hindsight_memory|hindsight_pages|memory_summary|environment_context|instructions)(?:\s[^>]*)?>.*?</\1>',re.I)
def message(item,counts):
    role=item.get('role')
    bucket='instructions' if role in ('developer','system') else 'messages'
    for text in texts(item.get('content')):
        if not isinstance(text,str):continue
        if role=='assistant':
            counts[bucket]+=count(text)
            continue
        pos=0
        for match in BLOCKS.finditer(text):
            tag=match[1].lower()
            counts[bucket]+=count(text[pos:match.start()])
            category='skills' if tag.startswith('skill') else 'memory' if tag.startswith(('memory','hindsight')) else 'instructions'
            counts[category]+=count(match[0])
            pos=match.end()
        counts[bucket]+=count(text[pos:])

class Window:
    def __init__(self,start):
        self.pos=start
        self.total=Counter()
        self.calls={}
        self.before=None
        self.snapshot=None
        self.record=None
        self.answer=None
    def item(self,d):
        kind=d.get('type','')
        if self.before is None and (d.get('role')=='assistant' or kind.endswith('_call')):
            self.before=self.total.copy()
        if kind=='message':
            message(d,self.total)
        elif kind in ('function_call','custom_tool_call','local_shell_call','web_search_call'):
            name=d.get('name') or kind.removesuffix('_call')
            label=classify(name,d.get('input'))
            if d.get('call_id') and len(self.calls)<512:self.calls[d['call_id']]=label
            self.total[label]+=count(d.get('input') or d.get('arguments'))
        elif kind.endswith('_call_output'):
            label=self.calls.pop(d.get('call_id'),'tool:other')
            self.total[label]+=sum(count(s) for s in texts(d.get('output')))
    def read(self,path,end,reported):
        if self.pos==end:return self.answer
        self.answer=None
        with path.open('rb') as src:
            src.seek(self.pos)
            while self.pos<end:
                raw=src.readline(min(end-self.pos,8388608))
                if not raw:raise OSError('Log shortened')
                self.pos+=len(raw)
                if not raw.endswith(b'\n'):
                    while self.pos<end and not raw.endswith(b'\n'):
                        raw=src.readline(min(end-self.pos,131072))
                        if not raw:raise OSError('Incomplete record')
                        self.pos+=len(raw)
                    continue
                head=raw[:165]
                if b'"event_msg"' in head and b'"token_count"' not in head:continue
                if b'"response_item"' in head and b'"reasoning"' in head:continue
                if not any(k in head for k in (b'"response_item"',b'"session_meta"',b'"compacted"',b'"token_usage_record"',b'"event_msg"')):continue
                try:row=json.loads(raw)
                except ValueError:continue
                kind=row.get('type')
                d=row.get('payload') or {}
                if kind=='compacted':
                    self.__init__(self.pos)
                    for v in d.get('replacement_history') or []:self.item(v)
                    self.before=None
                elif kind=='session_meta':
                    base=d.get('base_instructions')
                    self.total['instructions']+=count(base.get('text') if isinstance(base,dict) else base)
                elif kind=='response_item':self.item(d)
                elif kind=='token_usage_record':
                    self.record=(d.get('usage') or {}).get('input_tokens')
                    self.snapshot=self.before if self.before is not None else self.total.copy()
                    self.before=None
                elif kind=='event_msg' and d.get('type')=='token_count':
                    # The output returned by a tool after a usage record is
                    # part of the next input, never the just-billed request.
                    if self.pos==end:
                        src_counts=self.snapshot if self.record==reported else self.before
                        if src_counts is None and self.record is None:src_counts=self.total
                        self.answer=breakdown(src_counts,reported)
                    self.record=self.snapshot=self.before=None
        return self.answer

def breakdown(counts,reported):
    if not counts or not reported or not sum(counts.values()):return None
    # Truncation and compaction may leave more text on disk than reached
    # the model. Cap the estimate and make the adjustment visible.
    total=sum(counts.values())
    factor=min(1,reported/total)
    weights={k:int(v*factor) for k,v in counts.items() if v}
    diff=min(total,reported)-sum(weights.values())
    for k in sorted(weights,key=lambda k:counts[k]*factor-weights[k],reverse=True)[:diff]:
        weights[k]+=1
    weights['unknown']=reported-sum(weights.values())
    return dict(encoding='o200k_base',scaled=total>reported,
                parts={k:v for k,v in weights.items() if v>0})

class Meter:
    def __init__(self):
        self.windows=OrderedDict()
        self.failed=None
    def measure(self,path,start,end,reported):
        if not path or not reported or end<=start or self.failed==(path,end):return None
        key=(path,start)
        state=self.windows.pop(key,None)
        if state is None or state.pos>end:state=Window(start)
        try:
            result=state.read(path,end,reported)
        except Exception:
            # Optional detail must not interrupt system or usage telemetry.
            self.failed=(path,end)
            return None
        self.windows[key]=state
        if len(self.windows)>5:self.windows.popitem(last=False)
        return result
