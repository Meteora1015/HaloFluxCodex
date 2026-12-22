"""Offline rollouts, including the ordering seen with interleaved tool results."""
from pathlib import Path
import sys, datetime as dt, json, tempfile
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root))
import monitor as mon, context_meter as cm
assert mon.BASE==root
def test(tmp):
    mon.HOME=tmp
    base=tmp/'sessions'
    base.mkdir()
    a,b=[base/('rollout-'+i+'.jsonl') for i in 'ab']
    now=dt.datetime.combine(dt.date.today(),dt.time.min).timestamp()+2000
    def row(path,kind,**payload):
        nonlocal now
        now+=1
        ts=dt.datetime.fromtimestamp(now,dt.timezone.utc).isoformat()
        with path.open('a',encoding='utf8') as f:
            print(json.dumps(dict(timestamp=ts,type=kind,payload=payload)),file=f)
    def item(path,typ,**params):row(path,'response_item',type=typ,**params)
    def mark(path,total=800):
        info={'total_token_usage':dict(total_tokens=int(now)),'last_token_usage':dict(total_tokens=total+5,input_tokens=total,output_tokens=5),'model_context_window':2000}
        row(path,'event_msg',type='token_count',info=info)
        r=usage.sample(now,now-200)
        assert not r['readErrors'] and r['lastInput']==total
        detail=r['contextDetail']
        assert detail and sum(detail['parts'].values())==total,detail
        assert 'PRIVATE' not in json.dumps(r)
        return detail
    usage=mon.Usage()
    for f in (a,b):row(f,'session_meta',id=f.stem,base_instructions={'text':'base'})
    item(a,'message',role='user',content=[{'type':'input_text','text':'hello<skills>test</skills><hindsight_pages>test</hindsight_pages>'},{'type':'input_image','image_url':'PRIVATE'*200}])
    item(a,'custom_tool_call',name='exec',call_id='1',input='await tools.exec_command({})')
    row(a,'token_usage_record',usage={'input_tokens':800})
    item(a,'custom_tool_call_output',call_id='1',output=[{'type':'input_text','text':'PRIVATE'},{'type':'input_image','image_url':'PRIVATE'*200}])
    first=mark(a)['parts']
    assert 'tool:exec_command' not in first and first['messages']==1 and first['skills'] and first['memory'] and first['unknown']>700
    item(a,'function_call',name='mcp__PRIVATE__search',call_id='2',arguments='{}')
    row(a,'token_usage_record',usage={'input_tokens':800})
    item(a,'function_call_output',call_id='2',output='result')
    second=mark(a)['parts']
    assert second['tool:exec_command']==cm.count('await tools.exec_command({})')+cm.count('PRIVATE')
    assert 'mcp:search' not in second
    item(b,'message',role='user',content='other')
    item(b,'message',role='assistant',content='answer')
    assert set(mark(b)['parts'])=={'messages','instructions','unknown'}
    item(a,'function_call',name='mcp__PRIVATE__PRIVATE',call_id='3',arguments='{}')
    row(a,'token_usage_record',usage={'input_tokens':800})
    item(a,'function_call_output',call_id='3',output='PRIVATE')
    third=mark(a)['parts']
    assert third['mcp:search']==cm.count('{}')+cm.count('result') and third['tool:exec_command']==second['tool:exec_command']
    item(a,'message',role='assistant',content='answer')
    fourth=mark(a)
    assert fourth['parts']['mcp:other'] and usage.sample(now,now-100)['contextDetail'] is fourth
    row(a,'compacted',replacement_history=[dict(type='message',role='user',content='new summary')])
    item(a,'message',role='assistant',content='ignored')
    assert mark(a)['parts']=={'messages':cm.count('new summary'),'unknown':800-cm.count('new summary')}
    item(a,'message',role='user',content='more words '*300)
    item(a,'message',role='assistant',content='answer')
    scaled=mark(a,7)
    assert scaled['scaled'] and scaled['parts']=={'messages':7}
    assert cm.classify('exec','await tools.exec_command({});await tools.other()')=='tool:exec'
    assert cm.classify('exec','text(await tools.mcp__PRIVATE__search({}))')=='mcp:search'
    assert cm.tool('PRIVATE')=='tool:other'
    assert cm.Meter().measure(tmp/'absent',0,10,300) is None
    print('PASS paired tools, snapshots, MCP, redaction, images, two sessions, compaction, caching, scaling, fallback')
with tempfile.TemporaryDirectory(dir=root) as t:test(Path(t))
