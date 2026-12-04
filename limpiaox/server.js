require('dotenv').config();
const express=require('express'),{Pool}=require('pg'),multer=require('multer'),bcrypt=require('bcryptjs'),
jwt=require('jsonwebtoken'),helmet=require('helmet'),fs=require('fs');
const app=express(),db=new Pool({connectionString:process.env.DATABASE_URL}),SECRET=process.env.JWT_SECRET||'cambia-esto';
const ES=['Recibido','En revisión','Programado','Atendido','Rechazado o duplicado'];
fs.mkdirSync('uploads',{recursive:true});
const up=multer({dest:'uploads/',limits:{fileSize:3e6},fileFilter:(q,f,cb)=>cb(null,/^image\//.test(f.mimetype))});
app.use(helmet({contentSecurityPolicy:{useDefaults:true,directives:{
 scriptSrc:["'self'","'unsafe-inline'","https://unpkg.com"],styleSrc:["'self'","'unsafe-inline'","https://unpkg.com"],
 imgSrc:["'self'","data:","blob:","https://*.tile.openstreetmap.org","https://unpkg.com"],upgradeInsecureRequests:null}}}));
app.use(express.json());app.use(express.static('public'));
const wrap=f=>(q,s)=>f(q,s).catch(e=>{console.error(e);s.status(500).json({error:'Error del servidor'})});
const auth=roles=>(q,s,n)=>{try{q.u=jwt.verify((q.headers.authorization||'').slice(7),SECRET);
 if(roles&&!roles.includes(q.u.rol))return s.sendStatus(403);n()}catch{s.sendStatus(401)}};
const PUB=`folio,tipo,colonia,descripcion,estado,nota,to_char(fecha,'YYYY-MM-DD') fecha,ST_Y(ubicacion::geometry) lat,ST_X(ubicacion::geometry) lng`;

// ---- Ciudadanía (sin datos personales) ----
app.post('/api/reportes',up.single('foto'),wrap(async(q,s)=>{
 const{tipo,colonia,descripcion,fecha,lat,lng}=q.body;
 if(!tipo||!descripcion||isNaN(lat)||isNaN(lng))return s.status(400).json({error:'Datos incompletos'});
 const pt='ST_SetSRID(ST_MakePoint($1,$2),4326)::geography';
 const dup=await db.query(`SELECT folio FROM reportes WHERE tipo=$3 AND estado NOT IN ('Atendido','Rechazado o duplicado') AND ST_DWithin(ubicacion,${pt},30) LIMIT 1`,[lng,lat,tipo]);
 const r=await db.query(`INSERT INTO reportes(tipo,colonia,descripcion,fecha,foto,ubicacion) VALUES($3,$4,$5,COALESCE(NULLIF($6,'')::date,CURRENT_DATE),$7,${pt}) RETURNING folio`,
  [lng,lat,tipo,colonia,descripcion.slice(0,500),fecha,q.file?q.file.filename:null]);
 s.json({folio:r.rows[0].folio,posibleDuplicado:dup.rows[0]?.folio||null});
}));
app.get('/api/reportes/publicos',wrap(async(q,s)=>s.json((await db.query(`SELECT ${PUB} FROM reportes ORDER BY id DESC LIMIT 500`)).rows)));
app.get('/api/reportes/:folio',wrap(async(q,s)=>{
 const r=await db.query(`SELECT ${PUB} FROM reportes WHERE folio=$1`,[q.params.folio.toUpperCase()]);
 r.rows[0]?s.json(r.rows[0]):s.status(404).json({error:'Folio no encontrado'})}));

// ---- Autenticación y panel (roles) ----
app.post('/api/login',wrap(async(q,s)=>{
 const r=await db.query('SELECT * FROM usuarios WHERE usuario=$1',[q.body.usuario]);const u=r.rows[0];
 if(!u||!bcrypt.compareSync(q.body.password||'',u.hash))return s.status(401).json({error:'Usuario o contraseña incorrectos'});
 s.json({token:jwt.sign({id:u.id,rol:u.rol},SECRET,{expiresIn:'8h'}),rol:u.rol})}));
app.get('/api/admin/reportes',auth(),wrap(async(q,s)=>{
 const{estado,tipo,colonia}=q.query;
 s.json((await db.query(`SELECT ${PUB},foto FROM reportes WHERE ($1::text IS NULL OR estado=$1) AND ($2::text IS NULL OR tipo=$2) AND ($3::text IS NULL OR colonia=$3) ORDER BY id DESC`,
  [estado||null,tipo||null,colonia||null])).rows)}));
app.patch('/api/admin/reportes/:folio',auth(),wrap(async(q,s)=>{
 const{estado,nota}=q.body;if(estado&&!ES.includes(estado))return s.status(400).json({error:'Estado inválido'});
 await db.query(`UPDATE reportes SET estado=COALESCE($1,estado),nota=COALESCE($2,nota),
  fecha_atencion=CASE WHEN $1='Atendido' THEN CURRENT_DATE ELSE fecha_atencion END WHERE folio=$3`,[estado||null,nota??null,q.params.folio]);
 s.json({ok:true})}));
app.get('/api/admin/estadisticas',auth(),wrap(async(q,s)=>{
 const g=x=>db.query(x).then(r=>r.rows);
 const[tot]=await g(`SELECT count(*)::int total,count(*) FILTER(WHERE estado='Atendido')::int atendidos,count(*) FILTER(WHERE estado='Rechazado o duplicado')::int duplicados,
  round(avg(fecha_atencion-fecha) FILTER(WHERE estado='Atendido'),1) dias FROM reportes`);
 s.json({...tot,porTipo:await g('SELECT tipo,count(*)::int n FROM reportes GROUP BY 1 ORDER BY 2 DESC'),
  porColonia:await g('SELECT coalesce(colonia,\'—\') colonia,count(*)::int n FROM reportes GROUP BY 1 ORDER BY 2 DESC LIMIT 8'),
  recurrentes:await g(`SELECT round(ST_Y(g)::numeric,4) lat,round(ST_X(g)::numeric,4) lng,count(*)::int n FROM (SELECT ST_SnapToGrid(ubicacion::geometry,0.001) g FROM reportes) t GROUP BY g HAVING count(*)>=2 ORDER BY n DESC LIMIT 10`)})}));

(async()=>{ // usuario inicial
 await db.query('INSERT INTO usuarios(usuario,hash,rol) VALUES($1,$2,\'admin\') ON CONFLICT DO NOTHING',
  [process.env.ADMIN_USER||'admin',bcrypt.hashSync(process.env.ADMIN_PASS||'admin123',10)]);
 app.listen(process.env.PORT||3000,()=>console.log('LimpiOax en http://localhost:'+(process.env.PORT||3000)));
})().catch(e=>{console.error('Error de base de datos:',e.message);process.exit(1)});
