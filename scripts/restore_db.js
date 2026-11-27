const {restore}=require('./backup');
async function restoreDatabase(file){if(!file)throw new Error('Provide an explicit private backup path and an empty target database');return restore(file);}
if(require.main===module)restoreDatabase(process.argv[2]).then(()=>console.log('Restore verified')).catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>require('../server/db').pool?.end());
module.exports={restoreDatabase};
