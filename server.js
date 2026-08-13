const express=require("express");
const path=require("path");
const bcrypt=require("bcryptjs");
const jwt=require("jsonwebtoken");
const Database=require("better-sqlite3");

const app=express();
const PORT=5001;
const SECRET="blog_platform_demo_secret_change_me";
const db=new Database("blog.db");

app.use(express.json());
app.use(express.static(path.join(__dirname,"public")));

db.exec(`
CREATE TABLE IF NOT EXISTS users(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL,
 email TEXT UNIQUE NOT NULL,
 password TEXT NOT NULL,
 role TEXT NOT NULL DEFAULT 'User'
);
CREATE TABLE IF NOT EXISTS posts(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER NOT NULL,
 title TEXT NOT NULL,
 content TEXT NOT NULL,
 image TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS comments(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 post_id INTEGER NOT NULL,
 user_id INTEGER NOT NULL,
 content TEXT NOT NULL,
 created_at TEXT NOT NULL,
 FOREIGN KEY(post_id) REFERENCES posts(id),
 FOREIGN KEY(user_id) REFERENCES users(id)
);
`);

function seed(){
 const u=db.prepare("SELECT COUNT(*) c FROM users").get().c;
 if(!u){
  db.prepare("INSERT INTO users(name,email,password,role) VALUES(?,?,?,'Admin')")
   .run("Admin","admin@example.com",bcrypt.hashSync("admin123",10));
  db.prepare("INSERT INTO users(name,email,password,role) VALUES(?,?,?,'User')")
   .run("Demo User","user@example.com",bcrypt.hashSync("user123",10));
 }
 const p=db.prepare("SELECT COUNT(*) c FROM posts").get().c;
 if(!p){
  const admin=db.prepare("SELECT id FROM users WHERE email=?").get("admin@example.com").id;
  db.prepare("INSERT INTO posts(user_id,title,content,image,created_at,updated_at) VALUES(?,?,?,?,?,?)")
   .run(admin,"Welcome to My Blog","This is the first post on our full-stack blog platform. Login to create your own posts and join the discussion.","https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=1000",new Date().toISOString(),new Date().toISOString());
 }
}
seed();

function auth(req,res,next){
 const token=req.headers.authorization?.split(" ")[1];
 if(!token)return res.status(401).json({message:"Login required"});
 try{req.user=jwt.verify(token,SECRET);next();}
 catch{res.status(401).json({message:"Invalid or expired token"});}
}

app.post("/api/register",(req,res)=>{
 const {name,email,password}=req.body;
 if(!name||!email||!password)return res.status(400).json({message:"All fields are required"});
 try{
  const hash=bcrypt.hashSync(password,10);
  const info=db.prepare("INSERT INTO users(name,email,password,role) VALUES(?,?,?,'User')").run(name,email,hash);
  res.json({message:"Registration successful",id:info.lastInsertRowid});
 }catch{res.status(400).json({message:"Email already registered"});}
});

app.post("/api/login",(req,res)=>{
 const {email,password}=req.body;
 const user=db.prepare("SELECT * FROM users WHERE email=?").get(email);
 if(!user||!bcrypt.compareSync(password,user.password))
  return res.status(401).json({message:"Invalid email or password"});
 const token=jwt.sign({id:user.id,name:user.name,email:user.email,role:user.role},SECRET,{expiresIn:"3h"});
 res.json({message:"Login successful",token,user:{id:user.id,name:user.name,email:user.email,role:user.role}});
});

app.get("/api/me",auth,(req,res)=>res.json(req.user));

app.get("/api/posts",(req,res)=>{
 const posts=db.prepare(`
 SELECT p.*,u.name AS author,
 (SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) AS comment_count
 FROM posts p JOIN users u ON u.id=p.user_id
 ORDER BY p.id DESC`).all();
 res.json(posts);
});

app.get("/api/posts/:id",(req,res)=>{
 const post=db.prepare(`
 SELECT p.*,u.name AS author FROM posts p JOIN users u ON u.id=p.user_id WHERE p.id=?`).get(req.params.id);
 if(!post)return res.status(404).json({message:"Post not found"});
 post.comments=db.prepare(`
 SELECT c.*,u.name AS author FROM comments c JOIN users u ON u.id=c.user_id
 WHERE c.post_id=? ORDER BY c.id DESC`).all(req.params.id);
 res.json(post);
});

app.post("/api/posts",auth,(req,res)=>{
 const {title,content,image}=req.body;
 if(!title||!content)return res.status(400).json({message:"Title and content are required"});
 const now=new Date().toISOString();
 const info=db.prepare("INSERT INTO posts(user_id,title,content,image,created_at,updated_at) VALUES(?,?,?,?,?,?)")
  .run(req.user.id,title,content,image||"",now,now);
 res.json({message:"Post created",id:info.lastInsertRowid});
});

app.put("/api/posts/:id",auth,(req,res)=>{
 const post=db.prepare("SELECT * FROM posts WHERE id=?").get(req.params.id);
 if(!post)return res.status(404).json({message:"Post not found"});
 if(post.user_id!==req.user.id&&req.user.role!=="Admin")return res.status(403).json({message:"You can edit only your own posts"});
 const {title,content,image}=req.body;
 db.prepare("UPDATE posts SET title=?,content=?,image=?,updated_at=? WHERE id=?")
  .run(title,content,image||"",new Date().toISOString(),req.params.id);
 res.json({message:"Post updated"});
});

app.delete("/api/posts/:id",auth,(req,res)=>{
 const post=db.prepare("SELECT * FROM posts WHERE id=?").get(req.params.id);
 if(!post)return res.status(404).json({message:"Post not found"});
 if(post.user_id!==req.user.id&&req.user.role!=="Admin")return res.status(403).json({message:"You can delete only your own posts"});
 db.prepare("DELETE FROM comments WHERE post_id=?").run(req.params.id);
 db.prepare("DELETE FROM posts WHERE id=?").run(req.params.id);
 res.json({message:"Post deleted"});
});

app.post("/api/posts/:id/comments",auth,(req,res)=>{
 const post=db.prepare("SELECT id FROM posts WHERE id=?").get(req.params.id);
 if(!post)return res.status(404).json({message:"Post not found"});
 if(!req.body.content)return res.status(400).json({message:"Comment cannot be empty"});
 const info=db.prepare("INSERT INTO comments(post_id,user_id,content,created_at) VALUES(?,?,?,?)")
  .run(req.params.id,req.user.id,req.body.content,new Date().toISOString());
 res.json({message:"Comment added",id:info.lastInsertRowid});
});

app.delete("/api/comments/:id",auth,(req,res)=>{
 const c=db.prepare("SELECT * FROM comments WHERE id=?").get(req.params.id);
 if(!c)return res.status(404).json({message:"Comment not found"});
 if(c.user_id!==req.user.id&&req.user.role!=="Admin")return res.status(403).json({message:"You can delete only your own comment"});
 db.prepare("DELETE FROM comments WHERE id=?").run(req.params.id);
 res.json({message:"Comment deleted"});
});

app.get("*",(req,res)=>res.sendFile(path.join(__dirname,"public","index.html")));
app.listen(PORT,()=>console.log(`Blog Platform running at http://localhost:${PORT}`));
