import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import ts from 'typescript';
const root=process.argv[2]??'C:/dev/a16z/cosign';
const target=path.resolve('vendor/cosign-ui');
const records=[];
function put(relative,source,transform=s=>s){
 const raw=fs.readFileSync(path.join(root,source),'utf8');
 const dest=path.join(target,relative);fs.mkdirSync(path.dirname(dest),{recursive:true});
 fs.writeFileSync(dest,transform(raw));records.push({source,destination:relative,sha256:crypto.createHash('sha256').update(raw).digest('hex')});
}
for(const f of ['SkeletonBlock.tsx','Tooltip.tsx','Button.tsx','Button.module.css','Field.tsx','Field.module.css','CosignLoader.tsx','CosignLoader.module.css','cosignMarkGeometry.ts','motion.module.css','StatusMessage.tsx','observeResize.tsx','theme.css','Dialog.css'])put('src/'+f,'packages/ui/src/'+f,s=>s.replace('../../../lib/observeResize','./observeResize').replace('../../../assets/design/tokens.css','./tokens.css'));
put('src/tokens.css','assets/design/tokens.css');
put('src/Avatar.tsx','packages/ui/src/Avatar.tsx',s=>s.replace('../../../lib/initials','./initials'));
for(const f of ['GhostIcon.tsx','publicMediaUrl.ts'])put('src/'+f,'packages/ui/src/'+f,s=>s.replace('../../../lib/ghostIcon','./ghostIconGeometry'));
put('src/ghostIconGeometry.ts','lib/ghostIcon.ts');
put('src/initials.ts','lib/initials.ts');
for(const font of ['Geist-Regular.ttf','Geist-Medium.ttf','Geist-SemiBold.ttf']){
 const bytes=fs.readFileSync(path.join(root,'assets/fonts',font));
 for(const dir of ['public/fonts','mobile/assets/fonts']){fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,font),bytes);}
}
// Extract actual native declarations and their top-level dependencies; no styling rewrite.
const source='packages/ui/src/native/index.tsx',raw=fs.readFileSync(path.join(root,source),'utf8');
const ast=ts.createSourceFile(source,raw,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const named=new Map();
for(const n of ast.statements){if((ts.isFunctionDeclaration(n)||ts.isInterfaceDeclaration(n)||ts.isTypeAliasDeclaration(n))&&n.name)named.set(n.name.text,n);if(ts.isVariableStatement(n))for(const d of n.declarationList.declarations)if(ts.isIdentifier(d.name))named.set(d.name.text,n);}
const selected=new Set(),identifiers=new Set();
function include(name){const n=named.get(name);if(!n||selected.has(n))return;selected.add(n);function visit(v){if(ts.isIdentifier(v)){identifiers.add(v.text);include(v.text);}ts.forEachChild(v,visit);}visit(n);}
['Body','Button','TextField','IconButton'].forEach(include);
const imports=ast.statements.filter(n=>ts.isImportDeclaration(n)&&n.importClause&&[n.importClause.name?.text,...(n.importClause.namedBindings&&ts.isNamedImports(n.importClause.namedBindings)?n.importClause.namedBindings.elements.map(x=>x.name.text):[])].some(x=>identifiers.has(x)));
const output=imports.map(n=>n.getText(ast)).join('\n')+'\n'+ast.statements.filter(n=>selected.has(n)).map(n=>n.getText(ast)).join('\n\n');
put('src/native/index.tsx',source,()=>output);
const copied=new Set();
function dependencies(text,sourceDir){for(const m of text.matchAll(/from\s+["'](\.[^"']+)["']/g)){
 const base=path.join(sourceDir,m[1]);const file=['.tsx','.ts'].map(ext=>base+ext).find(f=>fs.existsSync(path.join(root,f)));if(!file||copied.has(file))continue;copied.add(file);
 const rel=path.relative('packages/ui/src',file).replaceAll('\\','/');put('src/'+rel,file);dependencies(fs.readFileSync(path.join(root,file),'utf8'),path.dirname(file));
}}
dependencies(output,'packages/ui/src/native');
fs.writeFileSync(path.join(target,'package.json'),JSON.stringify({name:'@cosign/ui',version:'0.1.0',private:true,type:'module',exports:{'./native':'./src/native/index.tsx','./native/*':'./src/native/*.tsx','./*.css':'./src/*.css','./*':'./src/*.tsx'},peerDependencies:{react:'>=19'}},null,2));
fs.writeFileSync(path.join(target,'provenance.json'),JSON.stringify({repository:'cosign',commit:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),notes:['Field observeResize import localized','Theme token import localized','Native index contains original selected declarations and dependencies'],files:records},null,2));
console.log('Synced '+records.length+' Cosign UI sources and Geist fonts.');
