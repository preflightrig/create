import fs from "node:fs"; import path from "node:path"; import {spawn} from "node:child_process";
const K=process.argv[2], N=6, cases=Object.entries(JSON.parse(fs.readFileSync(K+"/cfg/cases.json","utf8"))).filter(([n])=>!process.argv[3]||n.includes(process.argv[3]));
const sh=(cwd,cmd,...a)=>new Promise(r=>{const c=spawn(cwd+"/node_modules/.bin/"+cmd,a,{cwd,env:{...process.env,NEXT_TELEMETRY_DISABLED:"1"}});let o="";c.stdout.on("data",d=>o+=d);c.stderr.on("data",d=>o+=d);c.on("close",code=>r({code,o}))});
const res=new Map(); let at=0;
await Promise.all([...Array(N)].map(async(_,w)=>{ const d=`${K}/w${w}`; if(!fs.existsSync(d)) await new Promise(r=>spawn("cp",["-cR",K+"/shop",d]).on("close",r)); for(const f of [".dependency-cruiser.cjs","eslint.config.mjs","package.json"]) fs.copyFileSync(K+"/shop/"+f,d+"/"+f);
 for(;;){ const i=at++; if(i>=cases.length) break; const [name,files]=cases[i]; const old={}; for(const [f,t] of Object.entries(files)){const p=d+"/"+f; old[f]=fs.existsSync(p)?fs.readFileSync(p):null; fs.mkdirSync(path.dirname(p),{recursive:true}); fs.writeFileSync(p,t)}
  const [c,e,k,t]=await Promise.all([sh(d,"depcruise","src","--output-type","json"),sh(d,"eslint","--format","json"),sh(d,"knip","--reporter","json"),sh(d,"tsc","--noEmit")]);
  let dc,es,kn; try{dc=[...new Set(JSON.parse(c.o).summary.violations.map(v=>v.rule.name))]}catch{dc=["ERR "+c.o.slice(0,200)]} try{es=[...new Set(JSON.parse(e.o).flatMap(f=>f.messages.map(m=>m.ruleId??m.message.slice(0,50))))]}catch{es=["ERR "+e.o.slice(0,200)]} try{const j=JSON.parse(k.o);kn=[...new Set(j.issues.flatMap(x=>Object.entries(x).filter(([a,b])=>a!=="file"&&Array.isArray(b)&&b.length).map(([a,b])=>a+":"+b.map(z=>z.name).join("/"))))]}catch{kn=["ERR "+k.o.slice(0,200)]}
  res.set(name,{dc,es,kn,ts:t.o.split("\n").filter(l=>/error TS/.test(l)).map(l=>l.replace(/.*(error TS\d+).*/,"$1"))});
  for(const [f,o] of Object.entries(old)){const p=d+"/"+f; if(o)fs.writeFileSync(p,o); else {fs.rmSync(p); let q=path.dirname(p); while(fs.readdirSync(q).length===0){fs.rmdirSync(q);q=path.dirname(q)}}}
 }}));
for(const [n] of cases){const r=res.get(n);console.log(`${n}\n    cruiser: ${r.dc.join(", ")||"-"} | eslint: ${r.es.join(", ")||"-"} | knip: ${r.kn.join(", ")||"-"} | tsc: ${r.ts.join(", ")||"-"}`)}
