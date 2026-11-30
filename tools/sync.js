// Rebuilds data.json and sam.ics from Sam's SG Calendar app.
// Usage: node tools/sync.js <artifact.html> <exportDir>
// exportDir holds events/*.json, world/*.json and plan/settings.json exported from the app's database.
// Runs the app's own planning code in a headless browser so the result matches the app exactly.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const [,,artifact,dir]=process.argv;
const rd=d=>{const p=path.join(dir,d);return fs.existsSync(p)?fs.readdirSync(p).filter(f=>f.endsWith('.json')).map(f=>[f.slice(0,-5),JSON.parse(fs.readFileSync(path.join(p,f)))]):[];};
const EV=rd('events'), W=rd('world');
const stp=path.join(dir,'plan','settings.json'); const ST=fs.existsSync(stp)?JSON.parse(fs.readFileSync(stp)):null;
let html=fs.readFileSync(artifact,'utf8');
const a=html.indexOf('<title>'); html=html.slice(a<0?0:a, html.lastIndexOf('</body>')>0?html.lastIndexOf('</body>'):undefined)
  .replace('/* ---------- boot ---------- */','window.buildSite=buildSite;window.compute=compute;');
if(!html.includes('window.buildSite=')) { console.error('Could not find the app build hook'); process.exit(1); }
const stub=`<script>
const EV=${JSON.stringify(EV)}, W=${JSON.stringify(W)}, ST=${JSON.stringify(ST)};
const mkDoc=(id,d)=>({id,exists:!!d,data:()=>d,metadata:{}});
const db={collection:p=>({onSnapshot:(n)=>{setTimeout(()=>n({docs:(p==='world'?W:EV).map(([i,d])=>mkDoc(i,d))}),10);return()=>{}}}),
 doc:p=>({onSnapshot:(n)=>{setTimeout(()=>n(mkDoc(p,p==='plan/settings'?ST:null)),10);return()=>{}},update:async()=>{},set:async()=>{}})};
window.claude={use:async n=>n==='db'?db:n==='mcp'?null:{isOwner:async()=>true,canEdit:async()=>true}};
</script>`;
const tmp=path.join(require('os').tmpdir(),'sg-sync.html');
fs.writeFileSync(tmp,'<!doctype html><meta charset=utf8>'+stub+html);
(async()=>{const b=await chromium.launch();const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('file://'+tmp);await p.waitForTimeout(1000);
const s=await p.evaluate(()=>buildSite(compute()));
const root=path.join(__dirname,'..');
const old=fs.existsSync(path.join(root,'data.json'))?JSON.parse(fs.readFileSync(path.join(root,'data.json'))):{};
const neu=JSON.parse(s.data); const same=JSON.stringify({...old,updated:0})===JSON.stringify({...neu,updated:0});
if(!same){ fs.writeFileSync(path.join(root,'data.json'),s.data); fs.writeFileSync(path.join(root,'sam.ics'),s.ics); }
console.log(JSON.stringify({changed:!same,hash:s.hash,trips:neu.trips.length,errors:errs}));
await b.close();})();
