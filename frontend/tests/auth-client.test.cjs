const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function setup(fetch) {
  const storage = new Map([['klk_token', 'old']]);
  const redirects = [];
  const sandbox = { exports: {}, process: {env:{}}, Headers, URLSearchParams, Event, DOMException, AbortController, setTimeout, clearTimeout,
    localStorage: {getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    window: {dispatchEvent(){},location:{assign:p=>redirects.push(p)}}, fetch };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/api.ts','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText, sandbox);
  return {...sandbox.exports, redirects};
}
const response = (status, body={}) => ({status,ok:status<400,json:async()=>body});
test('concurrent expired requests share one refresh, including a delayed old 401', async()=>{
  let refreshes=0, retries=0;
  const api=setup(async(url, options)=>{
    assert.equal(options.credentials,'include');
    if(url.endsWith('/auth/refresh')) { refreshes++; await new Promise(r=>setTimeout(r,10)); return response(200,{access_token:'new'}); }
    if(options.headers.get('Authorization')==='Bearer old') {
      if(url.endsWith('/slow')) await new Promise(r=>setTimeout(r,40));
      return response(401);
    }
    retries++; return response(200,{ok:true});
  });
  const results=await Promise.all(['/one','/two','/slow'].map(p=>api.api(p)));
  assert.equal(refreshes,1); assert.equal(retries,3); assert.ok(results.every(r=>r.ok));
});
test('invalid refresh clears authentication and redirects without a loop',async()=>{
  let calls=0;
  const api=setup(async()=>{calls++;return response(401)});
  await assert.rejects(api.api('/users/me'));
  assert.equal(calls,2); assert.equal(api.getToken(),null); assert.deepEqual(api.redirects,['/login']);
});
test('login errors never refresh',async()=>{
  let calls=0;const api=setup(async()=>{calls++;return response(401)});
  await assert.rejects(api.api('/auth/token',{method:'POST',form:{username:'x',password:'y'}}));
  assert.equal(calls,1);assert.equal(api.redirects.length,0);
});
test('a retried request cannot refresh again',async()=>{
  let calls=0;const api=setup(async(url)=>{calls++;return url.endsWith('/auth/refresh')?response(200,{access_token:'new'}):response(401)});
  await assert.rejects(api.api('/users/me'));assert.equal(calls,3);assert.equal(api.getToken(),null);
});
test('network failure during refresh preserves credentials for retry',async()=>{
  const api=setup(async(url)=>{if(url.endsWith('/auth/refresh'))throw new TypeError('offline');return response(401)});
  await assert.rejects(api.api('/users/me'));assert.equal(api.getToken(),'old');assert.equal(api.redirects.length,0);
});
test('logout waits for rotation and distinguishes local-only logout',async()=>{
  const order=[];
  const api=setup(async(url)=>{order.push(url.split('/').pop());if(url.endsWith('/refresh')) {await new Promise(r=>setTimeout(r,10));return response(200,{access_token:'new'})}throw new TypeError('offline')});
  const renewing=api.renewSession();const result=api.endSession();await renewing;
  assert.equal(await result,false);assert.equal(api.getToken(),null);assert.deepEqual(order,['refresh','logout']);
});
test('aborted stale 401 cannot clear the next account', async()=>{
  let finish;
  const api=setup(()=>new Promise(resolve=>{finish=resolve}));
  const controller=new AbortController();
  const request=api.api('/notifications',{signal:controller.signal});
  api.setToken('other-account');
  controller.abort(); finish(response(401));
  await assert.rejects(request, {name:'AbortError'});
  assert.equal(api.getToken(),'other-account');
  assert.deepEqual(api.redirects,[]);
});
test('concurrent logout calls share one revocation', async()=>{
  let release, calls=0;
  const api=setup(()=>{calls++;return new Promise(resolve=>{release=resolve})});
  const one=api.endSession(), two=api.endSession();
  await Promise.resolve();
  assert.equal(calls,1);
  release(response(204));
  assert.equal(await one,true); assert.equal(await two,true);
  assert.equal(api.getToken(),null);
});
test('a delayed logout does not clear a newer account token', async()=>{
  let release;
  const api=setup(()=>new Promise(resolve=>{release=resolve}));
  const oldLogout=api.endSession();
  await Promise.resolve();
  api.setToken('new-account');
  release(response(204));
  assert.equal(await oldLogout,true);
  assert.equal(api.getToken(),'new-account');
});
test('an old logout signal cannot clear a newer session', async()=>{
  const api=setup(async()=>response(204));
  const previous=api.sessionEpoch();
  api.setToken('new-account');
  api.handleLogoutSignal(JSON.stringify({epoch:previous,nonce:'synthetic'}));
  assert.equal(api.getToken(),'new-account');
});
test('a late refresh cannot overwrite a newer session', async()=>{
  let release;
  const api=setup(()=>new Promise(resolve=>{release=resolve}));
  const renewal=api.renewSession();
  api.setToken('new-account');
  release(response(200,{access_token:'old-session-rotation'}));
  await renewal;
  assert.equal(api.getToken(),'new-account');
});

test('untrusted server details never reach the user and status and retry metadata survive', async()=>{
  for (const status of [400,401,403,404,409,422,429,500,502,503]) {
    const api=setup(async()=>({ ...response(status,{detail:'Traceback SQL password=secret /private/file'}), headers:{get:name=>name==='Retry-After'?'30':null} }));
    await assert.rejects(api.api('/auth/token'), error=>{
      assert.equal(error.status,status);
      assert.equal(error.retryAfter,'30');
      assert.doesNotMatch(error.message,/Traceback|SQL|secret|private/);
      return true;
    });
  }
});

test('known validation details are translated; unknown or malformed details use safe fallback',async()=>{
  for (const [detail, expected] of [
    ['Credenciales incorrectas','EN:Credenciales incorrectas'],
    [[{msg:'Value error, Escribe algo o adjunta una imagen'}],'EN:Escribe algo o adjunta una imagen'],
    [[{msg:'Value error, Escribe algo o adjunta una imagen'},{msg:'La URL es demasiado larga'}],'EN:Escribe algo o adjunta una imagen. EN:La URL es demasiado larga'],
    [[{msg:'La URL es demasiado larga'},{msg:'secret /private'}],'EN:La URL es demasiado larga. EN:Revisa los datos e inténtalo de nuevo.'],
    [[{msg:'secret'}],'EN:Revisa los datos e inténtalo de nuevo.'],
    [[null],'EN:Revisa los datos e inténtalo de nuevo.'],
    [{password:'secret'},'EN:Revisa los datos e inténtalo de nuevo.'],
  ]) {
    const api=setup(async()=>response(422,{detail}));
    api.setErrorTranslator(message=>'EN:'+message);
    await assert.rejects(api.api('/auth/token'),{message:expected,status:422});
  }
});

test('a suspended user still sees the reason the staff wrote', async()=>{
  const api=setup(async()=>response(403,{detail:'Tu cuenta está suspendida: spam repetido'}));
  api.setErrorTranslator(message=>'EN:'+message);
  await assert.rejects(api.api('/auth/token'),{message:'EN:Tu cuenta está suspendida: spam repetido',status:403});
});

test('network failures have safe localized messages and cancellation is preserved',async()=>{
  const api=setup(async()=>{throw new TypeError('secret network diagnostic')});
  api.setErrorTranslator(message=>'EN:'+message);
  await assert.rejects(api.api('/auth/token'),{status:0,message:'EN:No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.'});
  const cancelled=setup(async()=>{throw new DOMException('cancelled','AbortError')});
  await assert.rejects(cancelled.api('/auth/token'),{name:'AbortError'});
  const timedOut=setup(async()=>{throw new DOMException('private timeout details','TimeoutError')});
  await assert.rejects(timedOut.api('/auth/token'),{status:0,message:'La conexión tardó demasiado. Inténtalo de nuevo.'});
});

test('the rate limit keeps telling how long to wait', async()=>{
  const api=setup(async()=>response(429,{detail:'Demasiadas solicitudes. Intenta de nuevo en 37 s.'}));
  await assert.rejects(api.api('/auth/token'),{message:'Demasiadas solicitudes. Intenta de nuevo en 37 s.',status:429});
});

test('a failure that is not the network keeps its own message', async()=>{
  const api=setup(async()=>{throw new Error('Este navegador no permite coordinar la sesión entre pestañas.')});
  await assert.rejects(api.api('/posts'),{message:'Este navegador no permite coordinar la sesión entre pestañas.'});
});
