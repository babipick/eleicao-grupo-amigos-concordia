import express from "express";
import pg from "pg";
import crypto from "crypto";
import fs from "fs";

const { Pool } = pg;
const app = express();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === "production" ? {rejectUnauthorized:false} : false });

app.use(express.json());
app.use(express.static("public"));

app.get("/", (req, res) => {
  res.sendFile("index.html", { root: "public" });
});

const candidates = JSON.parse(fs.readFileSync("./candidates.json","utf8"));
const candidateMap = new Map(candidates.map((c,i)=>[i,c]));
const norm = s => String(s??"").trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase();
const sha = s => crypto.createHash("sha256").update(s).digest("hex");

async function init(){
  await pool.query(`
    CREATE TABLE IF NOT EXISTS electors(
      unit TEXT PRIMARY KEY,
      name_normalized TEXT NOT NULL,
      voted BOOLEAN NOT NULL DEFAULT FALSE
    );
    CREATE TABLE IF NOT EXISTS votes(
      id BIGSERIAL PRIMARY KEY,
      option_index INTEGER NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS anonymous_tokens(
      token_hash TEXT PRIMARY KEY,
      used BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  for(const c of candidates){
    await pool.query(
      `INSERT INTO electors(unit,name_normalized,voted) VALUES($1,$2,FALSE)
       ON CONFLICT(unit) DO UPDATE SET name_normalized=EXCLUDED.name_normalized`,
      [c.unit,norm(c.name)]
    );
  }
}

app.get("/api/config",(req,res)=>res.json({
  title:"Eleição para Presidente — Grupo Amigos de Concórdia",
  candidates
}));

app.post("/api/auth",async(req,res)=>{
  try{
    const name=norm(req.body.name);
    const unit=String(req.body.unit??"").padStart(2,"0");
    if(!name || !/^(0[1-9]|[1-9][0-9])$/.test(unit))
      return res.status(400).json({error:"Informe nome/apelido e unidade."});

    const r=await pool.query("SELECT name_normalized,voted FROM electors WHERE unit=$1",[unit]);
    if(!r.rowCount || r.rows[0].name_normalized!==name)
      return res.status(401).json({error:"Nome/apelido não confere com o cadastro desta unidade."});
    if(r.rows[0].voted)
      return res.status(409).json({error:"Esta unidade já realizou o voto."});

    const token=crypto.randomBytes(32).toString("base64url");
    await pool.query("INSERT INTO anonymous_tokens(token_hash) VALUES($1)",[sha(token)]);

    // Reserva a unidade para impedir duas liberações simultâneas.
    await pool.query("UPDATE electors SET voted=TRUE WHERE unit=$1 AND voted=FALSE",[unit]);

    res.json({token});
  }catch(e){ console.error(e); res.status(500).json({error:"Erro interno."}); }
});

app.post("/api/vote",async(req,res)=>{
  const token=String(req.body.token??"");
  const optionIndex=Number(req.body.optionIndex);
  if(!token || !Number.isInteger(optionIndex) || !candidateMap.has(optionIndex))
    return res.status(400).json({error:"Voto inválido."});

  const client=await pool.connect();
  try{
    await client.query("BEGIN");
    const t=await client.query("SELECT used FROM anonymous_tokens WHERE token_hash=$1 FOR UPDATE",[sha(token)]);
    if(!t.rowCount || t.rows[0].used){
      await client.query("ROLLBACK");
      return res.status(409).json({error:"Este acesso já foi utilizado."});
    }
    // O registro do voto não contém token, nome ou unidade.
    await client.query("INSERT INTO votes(option_index) VALUES($1)",[optionIndex]);
    await client.query("UPDATE anonymous_tokens SET used=TRUE WHERE token_hash=$1",[sha(token)]);
    await client.query("COMMIT");
    res.json({ok:true});
  }catch(e){
    await client.query("ROLLBACK"); console.error(e);
    res.status(500).json({error:"Não foi possível registrar o voto."});
  }finally{client.release();}
});

function adminOk(req){
  return process.env.ADMIN_PASSWORD && req.headers["x-admin-password"]===process.env.ADMIN_PASSWORD;
}

app.get("/api/admin/results",async(req,res)=>{
  if(!adminOk(req)) return res.status(403).json({error:"Acesso negado."});
  try{
    const [tot,done,rows]=await Promise.all([
      pool.query("SELECT COUNT(*)::int total FROM electors"),
      pool.query("SELECT COUNT(*)::int total FROM electors WHERE voted=TRUE"),
      pool.query("SELECT option_index,COUNT(*)::int votes FROM votes GROUP BY option_index ORDER BY option_index")
    ]);
    const results=candidates.map((c,i)=>({
      unit:c.unit,name:c.name,votes:rows.rows.find(x=>x.option_index===i)?.votes??0
    })).sort((a,b)=>b.votes-a.votes || Number(a.unit)-Number(b.unit));
    const total=tot.rows[0].total, voted=done.rows[0].total;
    res.json({total,voted,remaining:total-voted,percentage:total?Math.round(voted/total*100):0,results});
  }catch(e){console.error(e);res.status(500).json({error:"Erro interno."});}
});

app.post("/api/admin/reset-all", async (req, res) => {
  if (!adminOk(req)) {
    return res.status(403).json({ error: "Acesso negado." });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Apaga todos os votos realizados no teste
    await client.query("DELETE FROM votes");

    // Libera novamente todos os eleitores
    await client.query("UPDATE electors SET voted=FALSE");

    // Invalida os tokens anônimos utilizados no teste
    await client.query("DELETE FROM anonymous_tokens");

    await client.query("COMMIT");

    res.json({ ok: true, message: "Votação zerada com sucesso." });
  } catch (e) {
    await client.query("ROLLBACK");
    console.error(e);
    res.status(500).json({ error: "Não foi possível zerar a votação." });
  } finally {
    client.release();
  }
});

const port=process.env.PORT||3000;
init().then(()=>app.listen(port,()=>console.log(`Servidor na porta ${port}`)))
.catch(e=>{console.error(e);process.exit(1)});
