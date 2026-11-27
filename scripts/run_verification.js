const fs=require('node:fs');const {spawn}=require('node:child_process');
fs.mkdirSync('artifacts',{recursive:true});
const results=[];
async function run(name,command,args){
 const start=Date.now();const child=spawn(command,args,{shell:process.platform==='win32',env:process.env,stdio:['ignore','pipe','pipe']});let output='';
 child.stdout.on('data',data=>{output+=data;});child.stderr.on('data',data=>{output+=data;});
 const code=await new Promise(resolve=>child.on('exit',resolve));
 fs.writeFileSync(`artifacts/${name}.log`,output);
 const result={name,command:[command,...args].join(' '),exitCode:code,durationMs:Date.now()-start,finishedAt:new Date().toISOString()};
 const tests=output.match(/# tests (\d+)/);const passed=output.match(/# pass (\d+)/);if(tests)result.tests=Number(tests[1]);if(passed)result.passed=Number(passed[1]);
 const python=output.match(/(\d+) passed/);if(name==='pytest'&&python){result.tests=Number(python[1]);result.passed=result.tests;}
 results.push(result);console.log(`${name}: ${code===0?'PASS':'FAIL'} (${(result.durationMs/1000).toFixed(1)}s)`);if(code)console.log(output.slice(-3000));
 return code;
}
async function main(){
 await run('lint','npm',['run','lint']);await run('typecheck','npm',['run','typecheck']);
 await Promise.all([run('api','node',['--test','tests/api.test.js']),run('pytest','python',['-m','pytest','services/optimizer','--junitxml=artifacts/pytest.xml','-q']),run('postgres','node',['--test','tests/postgres.test.js']),run('security','npm',['audit','--json'])]);
 await run('pdf-tests','python',['-m','pytest','tests/test_pdf_reports.py','--junitxml=artifacts/pdf.xml','-q']);
 await run('route-benchmark','python',['scripts/benchmark_optimizer.py']);
 await run('build','npm',['run','build']);
 fs.writeFileSync('artifacts/verification.json',JSON.stringify({date:'2026-11-28',timezone:'Asia/Calcutta',results},null,2));
 process.exitCode=results.some(r=>r.exitCode!==0)?1:0;
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
