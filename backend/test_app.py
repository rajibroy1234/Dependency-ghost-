import os
import pytest
from fastapi.testclient import TestClient
from app import app, public_url, DB, SessionRow
from fastapi import HTTPException

client=TestClient(app)
def test_health():
    response=client.get('/health')
    assert response.status_code==200 and response.json()['status']=='ok'
@pytest.mark.parametrize('url',['file:///etc/passwd','http://127.0.0.1','http://localhost','http://169.254.169.254/latest/meta-data/','http://user:pass@example.com'])
def test_private_or_invalid_destinations_rejected(url):
    with pytest.raises(HTTPException): public_url(url)
def test_agent_routes_require_token(monkeypatch):
    monkeypatch.setenv('AGENT_TOKEN','test-secret')
    assert client.post('/api/agent/claim',json={'agent_id':'test'}).status_code==401
    assert client.post('/api/agent/claim',headers={'Authorization':'Bearer test-secret'},json={'agent_id':'test'}).status_code==200

def make_session():
    sid='ses_test_'+os.urandom(4).hex()
    with DB() as db:
        db.add(SessionRow(id=sid,url='https://example.com',status='recording'));db.commit()
    return sid

def test_debugger_state_sources_dom_preview_and_control(monkeypatch):
    monkeypatch.setenv('AGENT_TOKEN','test-secret');sid=make_session()
    headers={'Authorization':'Bearer test-secret'};base=f'/api/agent/sessions/{sid}'
    assert client.post(base+'/debugger',headers=headers,json={'state':'paused','call_frames':[{'function_name':'main'}],'variables':[{'name':'x','value':'1'}]}).status_code==200
    assert client.post(base+'/sources',headers=headers,json={'scripts':[{'url':'https://example.com/a.js','source':'let x=1'}]}).status_code==200
    assert client.post(base+'/dom',headers=headers,json={'snapshot':{'node_name':'HTML'},'note':'values omitted'}).status_code==200
    assert client.post(base+'/preview',headers=headers,json={'image_base64':'YWJj'}).status_code==200
    assert client.post(f'/api/sessions/{sid}/control',json={'command':'stepOver'}).status_code==200
    assert client.get(f'/api/sessions/{sid}').json()['session']['debugger']['state']=='paused'
    assert client.get(f'/api/sessions/{sid}/sources').json()['sources'][0]['url'].endswith('a.js')
    assert client.get(f'/api/sessions/{sid}/dom').json()['snapshot']['node_name']=='HTML'
    assert client.get(f'/api/sessions/{sid}/preview').json()['image_base64']=='YWJj'
    exported=client.get(f'/api/sessions/{sid}/export').json()['session']
    assert exported['debugger']['state']=='paused'
    assert exported['sources'][0]['source']=='let x=1'
    assert exported['dom']['snapshot']['node_name']=='HTML'
    assert exported['preview']['image_base64']=='YWJj'
    assert client.get(base+'/state',headers=headers).json()['commands'][0]['command']=='stepOver'
    assert client.get(base+'/state',headers=headers).json()['commands']==[]
    assert client.post(base+'/debugger',json={'data':{}}).status_code==401

def test_debugger_payload_is_bounded(monkeypatch):
    monkeypatch.setenv('AGENT_TOKEN','test-secret');sid=make_session()
    response=client.post(f'/api/agent/sessions/{sid}/preview',headers={'Authorization':'Bearer test-secret'},json={'data':{'frame':'x'*4_000_001}})
    assert response.status_code==413

def test_control_command_validation():
    sid=make_session()
    assert client.post(f'/api/sessions/{sid}/control',json={'command':'deleteSession'}).status_code==422

def test_workspace_token_protects_user_api(monkeypatch):
    monkeypatch.setenv('WORKSPACE_TOKEN','workspace-secret');sid=make_session()
    assert client.get('/api/sessions').status_code==401
    assert client.get(f'/api/sessions/{sid}',headers={'X-Workspace-Token':'workspace-secret'}).status_code==200
