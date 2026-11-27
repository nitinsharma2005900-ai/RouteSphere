const fs=require('node:fs');const path=require('node:path');
const file=process.env.LOCAL_DB_FILE||path.join(__dirname,'db-store.json');
module.exports={
  read:()=>fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{},
  write(data){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(`${file}.tmp`,JSON.stringify(data));fs.renameSync(`${file}.tmp`,file);}
};
