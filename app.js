let token=localStorage.getItem("blogToken");
let user=JSON.parse(localStorage.getItem("blogUser")||"null");
let editingId=null;

const $=id=>document.getElementById(id);
function show(id){
 document.querySelectorAll(".page").forEach(x=>x.classList.add("hidden"));
 $(id).classList.remove("hidden");
 if(id==="home")loadPosts();
}
function api(url,opt={}){
 opt.headers={...(opt.headers||{}),...(token?{Authorization:"Bearer "+token}:{})};
 if(opt.body)opt.headers["Content-Type"]="application/json";
 return fetch(url,opt).then(async r=>({ok:r.ok,data:await r.json()}));
}
function nav(){
 $("loginBtn").style.display=token?"none":"inline-block";
 $("logoutBtn").style.display=token?"inline-block":"none";
 $("createBtn").style.display=token?"inline-block":"none";
}
async function loadPosts(){
 const r=await api("/api/posts");
 $("posts").innerHTML=r.data.map(p=>`
 <article class="post">
 ${p.image?`<img src="${p.image}">`:""}
 <p class="meta">By ${p.author} • ${new Date(p.created_at).toLocaleDateString()} • ${p.comment_count} comments</p>
 <h2 onclick="openPost(${p.id})">${p.title}</h2>
 <p>${escapeHtml(p.content).slice(0,180)}${p.content.length>180?"...":""}</p>
 <button onclick="openPost(${p.id})">Read More</button>
 ${token&&((user&&user.id===p.user_id)||(user&&user.role==="Admin"))?`
 <button onclick='editPost(${p.id})'>Edit</button>
 <button class="danger" onclick='deletePost(${p.id})'>Delete</button>`:""}
 </article>`).join("");
}
async function openPost(id){
 const r=await api("/api/posts/"+id); if(!r.ok)return alert(r.data.message);
 const p=r.data;
 $("detailPost").innerHTML=`
 ${p.image?`<img src="${p.image}">`:""}
 <p class="meta">By ${p.author} • ${new Date(p.created_at).toLocaleString()}</p>
 <h1>${escapeHtml(p.title)}</h1><div class="content">${escapeHtml(p.content).replace(/\n/g,"<br>")}</div>
 <hr><h2>Comments (${p.comments.length})</h2>
 ${token?`<textarea id="commentText" placeholder="Write a comment..." style="width:100%;height:100px;padding:10px"></textarea><button onclick="addComment(${p.id})">Comment</button>`:"<p>Login to comment.</p>"}
 <div>${p.comments.map(c=>`<div class="comment"><b>${escapeHtml(c.author)}</b><p>${escapeHtml(c.content)}</p><small>${new Date(c.created_at).toLocaleString()}</small>
 ${(token&&((user&&user.id===c.user_id)||(user&&user.role==="Admin")))?`<button class="danger" onclick="deleteComment(${c.id},${p.id})">Delete</button>`:""}</div>`).join("")}</div>`;
 show("detail");
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));}
async function login(){
 const r=await api("/api/login",{method:"POST",body:JSON.stringify({email:$("email").value,password:$("password").value})});
 $("loginMsg").textContent=r.data.message;
 if(r.ok){token=r.data.token;user=r.data.user;localStorage.setItem("blogToken",token);localStorage.setItem("blogUser",JSON.stringify(user));nav();show("home");}
}
async function register(){
 const r=await api("/api/register",{method:"POST",body:JSON.stringify({name:$("name").value,email:$("regEmail").value,password:$("regPassword").value})});
 $("regMsg").textContent=r.data.message;
}
function logout(){token=null;user=null;localStorage.removeItem("blogToken");localStorage.removeItem("blogUser");nav();show("home");}
function cancelEdit(){editingId=null;$("formTitle").textContent="Create Post";$("title").value="";$("image").value="";$("content").value="";show("home");}
async function savePost(){
 const body={title:$("title").value,content:$("content").value,image:$("image").value};
 const r=await api(editingId?"/api/posts/"+editingId:"/api/posts",{method:editingId?"PUT":"POST",body:JSON.stringify(body)});
 $("postMsg").textContent=r.data.message;
 if(r.ok){editingId=null;setTimeout(()=>cancelEdit(),500);}
}
async function editPost(id){
 const r=await api("/api/posts/"+id);if(!r.ok)return alert(r.data.message);
 editingId=id;$("formTitle").textContent="Edit Post";$("title").value=r.data.title;$("image").value=r.data.image||"";$("content").value=r.data.content;show("create");
}
async function deletePost(id){
 if(!confirm("Delete this post?"))return;
 const r=await api("/api/posts/"+id,{method:"DELETE"});alert(r.data.message);loadPosts();
}
async function addComment(id){
 const content=$("commentText").value.trim();if(!content)return;
 const r=await api("/api/posts/"+id+"/comments",{method:"POST",body:JSON.stringify({content})});
 if(r.ok)openPost(id);else alert(r.data.message);
}
async function deleteComment(cid,pid){
 const r=await api("/api/comments/"+cid,{method:"DELETE"});alert(r.data.message);if(r.ok)openPost(pid);
}
nav();show("home");