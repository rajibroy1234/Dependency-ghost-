from __future__ import annotations
import ipaddress, json, os, socket, uuid
from datetime import datetime, timezone
from urllib.parse import urlparse
from typing import Any
from fastapi import FastAPI, HTTPException, Header, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, HttpUrl
from sqlalchemy import create_engine, String, DateTime, Text, select, desc, inspect
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

DATABASE_URL=os.getenv('DG_DATABASE_URL') or os.getenv('DATABASE_URL','sqlite:///./dependencyghost.db')
if DATABASE_URL.startswith('postgres://'): DATABASE_URL=DATABASE_URL.replace('postgres://','postgresql://',1)
# Manus development environments may inject a MySQL-only DATABASE_URL. This app
# targets PostgreSQL in Render; use isolated local SQLite unless explicitly set.
if DATABASE_URL.startswith('mysql'):
    DATABASE_URL='sqlite:///./dependencyghost.db'
connect_args={'check_same_thread':False} if DATABASE_URL.startswith('sqlite') else {}
engine=create_engine(DATABASE_URL,pool_pre_ping=True,connect_args=connect_args)
DB=sessionmaker(bind=engine,expire_on_commit=False)
class Base(DeclarativeBase): pass
class SessionRow(Base):
    __tablename__='sessions'
    id:Mapped[str]=mapped_column(String(40),primary_key=True)
    url:Mapped[str]=mapped_column(String(2048),nullable=False)
    status:Mapped[str]=mapped_column(String(32),default='queued')
    created_at:Mapped[datetime]=mapped_column(DateTime(timezone=True),default=lambda:datetime.now(timezone.utc))
    events_json:Mapped[str]=mapped_column(Text,default='[]')
    debugger_json:Mapped[str]=mapped_column(Text,default='{}')
    scripts_json:Mapped[str]=mapped_column(Text,default='[]')
    dom_json:Mapped[str]=mapped_column(Text,default='{}')
    preview_json:Mapped[str]=mapped_column(Text,default='{}')
    control_json:Mapped[str]=mapped_column(Text,default='[]')
Base.metadata.create_all(engine)
# create_all does not add columns to existing installations; perform a safe additive migration.
with engine.begin() as conn:
    cols={c['name'] for c in inspect(engine).get_columns('sessions')}
    for name,default in [('debugger_json',"'{}'"),('scripts_json',"'[]'"),('dom_json',"'{}'"),('preview_json',"'{}'"),('control_json',"'[]'")]:
        if name not in cols: conn.exec_driver_sql(f'ALTER TABLE sessions ADD COLUMN {name} TEXT NOT NULL DEFAULT {default}')
app=FastAPI(title='Dependency Ghost API',version='0.1.0')
app.add_middleware(CORSMiddleware,allow_origins=['*'],allow_methods=['GET','POST','DELETE','OPTIONS'],allow_headers=['Content-Type','Authorization','X-Workspace-Token'])
class NewSession(BaseModel): url: str=Field(min_length=8,max_length=2048)
class AgentEvent(BaseModel):
    type:str=Field(max_length=64); label:str=Field(max_length=300); detail:str=Field(default='',max_length=3000)
    time:str=Field(default=''); evidence:str=Field(default='observed'); source:str|None=Field(default=None,max_length=1000)
    method:str|None=None; status:int|None=None; url:str|None=Field(default=None,max_length=2048)
class EventBatch(BaseModel): events:list[AgentEvent]=Field(max_length=50)
class Claim(BaseModel): agent_id:str=Field(min_length=1,max_length=100)

def public_url(raw:str)->str:
    try: u=urlparse(raw)
    except Exception: raise HTTPException(400,'Invalid URL')
    if u.scheme not in ('http','https') or not u.hostname or u.username or u.password: raise HTTPException(400,'Only public http:// or https:// URLs without credentials are allowed')
    host=u.hostname.rstrip('.').lower()
    if host in ('localhost','metadata.google.internal','metadata','instance-data.ec2.internal') or host.endswith(('.localhost','.local','.internal')): raise HTTPException(400,'Private and local network hosts are blocked')
    try: addresses={x[4][0] for x in socket.getaddrinfo(host,u.port or (443 if u.scheme=='https' else 80),type=socket.SOCK_STREAM)}
    except (socket.gaierror,ValueError): raise HTTPException(400,'Hostname did not resolve')
    if not addresses: raise HTTPException(400,'Hostname did not resolve')
    for item in addresses:
        ip=ipaddress.ip_address(item.split('%')[0])
        if not ip.is_global: raise HTTPException(400,'Private, reserved, and non-public IP destinations are blocked')
    return raw

def agent_auth(authorization:str|None=Header(default=None)):
    secret=os.getenv('AGENT_TOKEN','')
    if not secret: raise HTTPException(503,'Agent is not configured. Set AGENT_TOKEN on the API service.')
    if authorization!=f'Bearer {secret}': raise HTTPException(401,'Invalid agent token')

def workspace_auth(x_workspace_token:str|None=Header(default=None)):
    secret=os.getenv('WORKSPACE_TOKEN','')
    if secret and x_workspace_token!=secret: raise HTTPException(401,'Set the workspace token in Settings to access this session.')

def pack(row:SessionRow,include_details=False):
    result={'id':row.id,'url':row.url,'status':row.status,'created_at':row.created_at.isoformat(),'events':json.loads(row.events_json)}
    if include_details: result.update({'debugger':json.loads(row.debugger_json),'sources':json.loads(row.scripts_json),'dom':json.loads(row.dom_json),'preview':json.loads(row.preview_json)})
    return result

class Payload(BaseModel):
    data:Any=None
    model_config={'extra':'allow'}
class Control(BaseModel):
    command:str=Field(pattern='^(pause|resume|stepInto|stepOver|stepOut|evaluate|variables)$',max_length=32)
    expression:str|None=Field(default=None,max_length=10000)
    call_frame_id:str|None=Field(default=None,max_length=500)
    object_id:str|None=Field(default=None,max_length=500)

def bounded(value:Any,limit:int=500000)->str:
    try: raw=json.dumps(value,ensure_ascii=False,separators=(',',':'))
    except (TypeError,ValueError): raise HTTPException(400,'Payload must be JSON serializable')
    if len(raw)>limit: raise HTTPException(413,'Payload too large')
    return raw

def session_or_404(db,session_id):
    row=db.get(SessionRow,session_id)
    if not row: raise HTTPException(404,'Session not found')
    return row
@app.get('/health')
def health(): return {'status':'ok','service':'dependency-ghost-api'}
@app.get('/api/status')
def status(): return {'agent_configured':bool(os.getenv('AGENT_TOKEN')),'database':'connected'}
@app.get('/api/sessions',dependencies=[Depends(workspace_auth)])
def list_sessions():
    with DB() as db: rows=db.scalars(select(SessionRow).order_by(desc(SessionRow.created_at)).limit(100)).all(); return {'sessions':[pack(x) for x in rows]}
@app.post('/api/sessions',status_code=201,dependencies=[Depends(workspace_auth)])
def create_session(body:NewSession):
    url=public_url(body.url)
    with DB() as db:
        row=SessionRow(id='ses_'+uuid.uuid4().hex[:16],url=url,status='queued'); db.add(row);db.commit();db.refresh(row);return {'session':pack(row)}
@app.get('/api/sessions/{session_id}',dependencies=[Depends(workspace_auth)])
def get_session(session_id:str):
    with DB() as db:
        row=session_or_404(db,session_id)
        return {'session':pack(row,True)}

@app.get('/api/sessions/{session_id}/debugger',dependencies=[Depends(workspace_auth)])
def get_debugger(session_id:str):
    with DB() as db: return json.loads(session_or_404(db,session_id).debugger_json)
@app.get('/api/sessions/{session_id}/sources',dependencies=[Depends(workspace_auth)])
def get_sources(session_id:str):
    with DB() as db: return {'sources':json.loads(session_or_404(db,session_id).scripts_json)}
@app.get('/api/sessions/{session_id}/dom',dependencies=[Depends(workspace_auth)])
def get_dom(session_id:str):
    with DB() as db: return json.loads(session_or_404(db,session_id).dom_json)
@app.get('/api/sessions/{session_id}/preview',dependencies=[Depends(workspace_auth)])
def get_preview(session_id:str):
    with DB() as db: return json.loads(session_or_404(db,session_id).preview_json)
@app.post('/api/sessions/{session_id}/control',dependencies=[Depends(workspace_auth)])
def enqueue_control(session_id:str,body:Control):
    with DB() as db:
        row=session_or_404(db,session_id); queue=json.loads(row.control_json)
        if len(queue)>=100: raise HTTPException(429,'Debugger command queue is full')
        item=body.model_dump(); item.update({'id':'cmd_'+uuid.uuid4().hex[:12],'created_at':datetime.now(timezone.utc).isoformat()})
        queue.append(item);row.control_json=bounded(queue,100000);db.commit();return {'command':item}
@app.delete('/api/sessions/{session_id}',status_code=204,dependencies=[Depends(workspace_auth)])
def delete_session(session_id:str):
    with DB() as db:
        row=db.get(SessionRow,session_id)
        if not row: raise HTTPException(404,'Session not found')
        db.delete(row);db.commit()
@app.post('/api/agent/claim',dependencies=[Depends(agent_auth)])
def claim(body:Claim):
    with DB() as db:
        row=db.scalar(select(SessionRow).where(SessionRow.status=='queued').order_by(SessionRow.created_at).limit(1))
        if not row:return {'session':None,'wait_seconds':3}
        row.status='recording';db.commit();return {'session':{'id':row.id,'url':public_url(row.url),'agent_id':body.agent_id}}
@app.post('/api/agent/sessions/{session_id}/events',dependencies=[Depends(agent_auth)])
def ingest(session_id:str,body:EventBatch):
    with DB() as db:
        row=db.get(SessionRow,session_id)
        if not row:raise HTTPException(404,'Session not found')
        prior=json.loads(row.events_json);room=max(0,1000-len(prior)); now=datetime.now(timezone.utc).timestamp()
        incoming=[]
        for event in body.events[:room]:
            item=event.model_dump(); item.update({'id':'evt_'+uuid.uuid4().hex[:12],'evidence':'observed','timestamp':now})
            if item.get('detail'): item['detail']=item['detail'][:3000]
            incoming.append(item)
        row.events_json=json.dumps((prior+incoming)[-1000:]);db.commit();return {'accepted':len(incoming),'total':len(prior)+len(incoming)}

@app.get('/api/agent/sessions/{session_id}/state',dependencies=[Depends(agent_auth)])
def agent_state(session_id:str):
    with DB() as db:
        row=session_or_404(db,session_id);commands=json.loads(row.control_json);row.control_json='[]';db.commit()
        return {'commands':commands,'debugger':json.loads(row.debugger_json)}
@app.get('/api/agent/sessions/{session_id}/commands',dependencies=[Depends(agent_auth)])
def agent_commands(session_id:str): return agent_state(session_id)
@app.post('/api/agent/sessions/{session_id}/debugger',dependencies=[Depends(agent_auth)])
def agent_debugger(session_id:str,body:Payload):
    with DB() as db:
        row=session_or_404(db,session_id);state=json.loads(row.debugger_json);state.update({k:v for k,v in body.model_dump(exclude_none=True).items() if k!='data'});row.debugger_json=bounded(state,500000);db.commit();return {'ok':True}
@app.post('/api/agent/sessions/{session_id}/sources',dependencies=[Depends(agent_auth)])
def agent_sources(session_id:str,body:Payload):
    with DB() as db:
        row=session_or_404(db,session_id);payload=body.model_dump(exclude_none=True);data=body.data if isinstance(body.data,list) else payload.get('scripts',[])
        if isinstance(data,dict): data=[data]
        scripts=json.loads(row.scripts_json);scripts.extend(data);scripts=scripts[-500:]
        row.scripts_json=bounded(scripts,1000000);db.commit();return {'accepted':len(data)}
@app.post('/api/agent/sessions/{session_id}/dom',dependencies=[Depends(agent_auth)])
def agent_dom(session_id:str,body:Payload):
    with DB() as db:
        row=session_or_404(db,session_id);payload=body.model_dump(exclude_none=True);row.dom_json=bounded(body.data if body.data is not None else payload,1000000);db.commit();return {'ok':True}
@app.post('/api/agent/sessions/{session_id}/preview',dependencies=[Depends(agent_auth)])
def agent_preview(session_id:str,body:Payload):
    with DB() as db:
        row=session_or_404(db,session_id);payload=body.model_dump(exclude_none=True);row.preview_json=bounded(body.data if body.data is not None else payload,4000000);db.commit();return {'ok':True}
@app.post('/api/agent/sessions/{session_id}/finish',dependencies=[Depends(agent_auth)])
def finish(session_id:str):
    with DB() as db:
        row=db.get(SessionRow,session_id)
        if not row:raise HTTPException(404,'Session not found')
        row.status='completed';db.commit();return {'status':'completed'}
@app.get('/api/sessions/{session_id}/export',dependencies=[Depends(workspace_auth)])
def export(session_id:str):
    with DB() as db:
        row=db.get(SessionRow,session_id)
        if not row:raise HTTPException(404,'Session not found')
        return {'product':'DEPENDENCY GHOST','exported_at':datetime.now(timezone.utc).isoformat(),'session':pack(row,True)}
