/* Bottle Cap Counter — running totals edition.
   Crate localization is heuristic, not a trained object detector. Confirm every detected boundary.
*/
const MODEL_URL="./model/model.json", METADATA_URL="./model/metadata.json";
const ROWS=4,COLS=6,TOTAL=24,CONFIDENCE_LIMIT=.65,STORAGE_KEY="bottleCapCounterTotalsV2";
const $=id=>document.getElementById(id);
let model=null,currentImage=null,stream=null,objectUrl=null,imageReady=false,crateBox=null,boundaryConfirmed=false,analyzing=false,alreadyCounted=false,manualDraft=null,cvReady=false;
let totals=loadTotals();

function loadTotals(){
  try { const v=JSON.parse(localStorage.getItem(STORAGE_KEY)); if(v && Number.isFinite(v.crates)) return v; } catch(e){}
  return {crates:0,cap:0,noCap:0,uncertain:0,last:null};
}
function saveTotals(){ try{localStorage.setItem(STORAGE_KEY,JSON.stringify(totals));}catch(e){console.warn("Could not save totals",e);} }
function renderTotals(){
  $("capCount").textContent=totals.cap;$("noCapCount").textContent=totals.noCap;
  $("uncertainCount").textContent=totals.uncertain;$("totalCount").textContent=totals.cap+totals.noCap;
  $("crateCount").textContent=totals.crates;
  $("lastCrateText").textContent=totals.last?`${totals.last.cap} with cap · ${totals.last.noCap} without cap · ${totals.last.uncertain} uncertain`:"No crate analyzed yet.";
}
function status(text){$("analysisStatus").textContent=text;}
function setModelStatus(text){$("modelStatus").textContent=text;}
function updateButtons(){
  $("analyzeButton").disabled=!(model&&imageReady&&crateBox&&boundaryConfirmed&&!analyzing&&!alreadyCounted);
  $("manualBoundaryButton").disabled=!imageReady||analyzing;
  $("newCrateButton").disabled=analyzing||!totals.crates;
}
async function loadModel(){
  try{
    if(!window.tmImage) throw new Error("Teachable Machine library did not load. Check your internet connection.");
    model=await tmImage.load(MODEL_URL,METADATA_URL);
    const labels=model.getClassLabels?model.getClassLabels():[];
    const normalized=labels.map(normalizeClass);
    if(!normalized.includes("Cap")||!normalized.includes("No cap")) throw new Error("Model metadata must contain the classes Cap and No cap. Found: "+labels.join(", "));
    setModelStatus("Classifier ready");$("modelCheck").textContent="READY";
    status("Model ready. Upload a crate photo or use the camera.");
  }catch(e){console.error(e);setModelStatus("Model failed to load");$("modelCheck").textContent="ERROR";status(e.message);}
  updateButtons();
}
function normalizeClass(label){
  const n=String(label||"").toLowerCase().replace(/[\s_-]+/g,"");
  if(n==="cap"||n==="capped")return "Cap";
  if(n==="nocap"||n==="uncapped")return "No cap";
  return null;
}
function waitForCV(){
 const started=Date.now();
 const timer=setInterval(()=>{
  if(window.cv && cv.Mat && cv.imread){cvReady=true;clearInterval(timer);console.info("OpenCV.js ready");}
  else if(Date.now()-started>25000){clearInterval(timer);console.warn("OpenCV.js did not become ready; using browser-based yellow segmentation.");}
 },200);
}
window.addEventListener("opencv-loaded",waitForCV);
waitForCV();

function stopCamera(){
 if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;
 $("cameraVideo").srcObject=null;$("cameraPanel").classList.add("hidden");$("cameraButton").textContent="◎ Use camera";
}
$("cameraButton").addEventListener("click",async()=>{
 if(!navigator.mediaDevices?.getUserMedia){status("Camera is unavailable. Use HTTPS/localhost or upload a photo.");return;}
 try{
  stopCamera();stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
  $("cameraVideo").srcObject=stream;$("cameraPanel").classList.remove("hidden");await $("cameraVideo").play();
  $("cameraButton").textContent="Camera active";status("Camera active. Fit the full crate in view and take a photo.");
 }catch(e){console.error(e);status("Camera permission denied or no camera found. You can upload a photo instead.");}
});
$("stopCameraButton").addEventListener("click",stopCamera);
$("captureButton").addEventListener("click",()=>{
 const v=$("cameraVideo");if(!v.videoWidth){status("Camera is not ready yet.");return;}
 const c=document.createElement("canvas");c.width=v.videoWidth;c.height=v.videoHeight;c.getContext("2d").drawImage(v,0,0);
 c.toBlob(b=>{if(!b){status("Could not capture photo.");return;}stopCamera();setImage(b);},"image/jpeg",.92);
});
$("imageUpload").addEventListener("change",e=>{
 const f=e.target.files?.[0];if(!f)return;
 if(!f.type.startsWith("image/")){status("Please select an image file.");return;}
 stopCamera();setImage(f);
});
$("retakeButton").addEventListener("click",()=>{$("imageUpload").value="";clearImage();$("cameraButton").click();});
$("newCrateButton").addEventListener("click",()=>{clearImage();status("Ready for the next crate. Previous totals are saved.");window.scrollTo({top:0,behavior:"smooth"});});

function setImage(blob){
 if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=URL.createObjectURL(blob);
 const img=new Image();
 img.onload=()=>{
  currentImage=img;imageReady=true;alreadyCounted=false;boundaryConfirmed=false;
  $("emptyState").classList.add("hidden");$("previewImage").classList.add("hidden");
  $("boundaryCanvas").classList.remove("hidden");$("capturedActions").classList.remove("hidden");
  $("confirmCheck").textContent="WAIT";$("completionLabel").textContent="READY";
  detectCrate(img);
 };
 img.onerror=()=>{status("Could not read this image. Try another photo.");};
 img.src=objectUrl;updateButtons();
}
function clearImage(){
 imageReady=false;currentImage=null;crateBox=null;boundaryConfirmed=false;alreadyCounted=false;
 if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;
 $("boundaryCanvas").classList.add("hidden");$("previewImage").classList.add("hidden");
 $("emptyState").classList.remove("hidden");$("capturedActions").classList.add("hidden");
 $("manualPanel").classList.add("hidden");$("detectionStatus").textContent="Waiting for image";
 $("boundaryCheck").textContent="—";$("confirmCheck").textContent="WAIT";$("completionLabel").textContent="READY";
 updateButtons();
}
function plausible(b){
 if(!b||b.w<=0||b.h<=0)return false;
 const area=b.w*b.h,ratio=b.w/b.h;
 return area>.08&&area<.96&&ratio>.65&&ratio<2.35;
}
function detectCrate(img){
 let found=null,method="";
 if(cvReady){try{found=detectWithOpenCV(img);if(found)method="OpenCV yellow-contour detection";}catch(e){console.warn("OpenCV detection failed",e);}}
 if(!found){try{found=detectYellowComponent(img);if(found)method="yellow-region detection";}catch(e){console.warn("Yellow segmentation failed",e);}}
 if(found&&plausible(found)){
  crateBox={x:found.x/img.naturalWidth,y:found.y/img.naturalHeight,w:found.w/img.naturalWidth,h:found.h/img.naturalHeight};
  $("boundaryCheck").textContent="FOUND";
  $("detectionStatus").textContent=`Possible crate found (${method}). Check the yellow outline.`;
  status("The yellow crate was located. Check that the outline follows the OUTER edges of the crate, then confirm it.");
  openManualPanel();
 }else{
  // Never analyze the full image by default. This is only a starting rectangle for manual correction.
  crateBox={x:.12,y:.12,w:.76,h:.76};
  $("boundaryCheck").textContent="NOT FOUND";
  $("detectionStatus").textContent="Automatic detection could not confidently find the crate.";
  status("The crate could not be detected reliably. Adjust the yellow rectangle to the crate's outer edges and confirm it. The photo will NOT be analyzed until you confirm.");
  openManualPanel();
 }
 drawOverlay();updateButtons();
}
function detectWithOpenCV(img){
 const src=cv.imread(img),hsv=new cv.Mat(),mask=new cv.Mat(),contours=new cv.MatVector(),hier=new cv.Mat();
 let low=null,high=null,kernel=null,best=null,areaBest=0;
 try{
  cv.cvtColor(src,hsv,cv.COLOR_RGBA2HSV);
  low=new cv.Mat(hsv.rows,hsv.cols,hsv.type(),[12,45,55,0]);
  high=new cv.Mat(hsv.rows,hsv.cols,hsv.type(),[43,255,255,255]);
  cv.inRange(hsv,low,high,mask);
  kernel=cv.getStructuringElement(cv.MORPH_RECT,new cv.Size(21,21));
  cv.morphologyEx(mask,mask,cv.MORPH_CLOSE,kernel);
  cv.morphologyEx(mask,mask,cv.MORPH_OPEN,cv.getStructuringElement(cv.MORPH_RECT,new cv.Size(5,5)));
  cv.findContours(mask,contours,hier,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE);
  for(let i=0;i<contours.size();i++){
   const contour=contours.get(i),area=cv.contourArea(contour),r=cv.boundingRect(contour);contour.delete();
   const fraction=area/(src.cols*src.rows),ratio=r.width/r.height;
   if(fraction>.035&&fraction<.9&&ratio>.65&&ratio<2.35&&area>areaBest){areaBest=area;best={x:r.x,y:r.y,w:r.width,h:r.height};}
  }
  return best;
 }finally{
  src.delete();hsv.delete();mask.delete();contours.delete();hier.delete();low?.delete();high?.delete();kernel?.delete();
 }
}
// Browser-only fallback: segment yellow pixels, join nearby crate parts, then keep the largest connected component.
function detectYellowComponent(img){
 const maxSide=520,scale=Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight));
 const c=document.createElement("canvas");c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
 const ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(img,0,0,c.width,c.height);
 const data=ctx.getImageData(0,0,c.width,c.height).data,w=c.width,h=c.height,n=w*h,mask=new Uint8Array(n),dilated=new Uint8Array(n),visited=new Uint8Array(n);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,r=data[i],g=data[i+1],b=data[i+2];
  // Yellow plastic: red and green are both bright, blue is distinctly lower.
  if(r>125&&g>90&&b<Math.min(r,g)*.78&&r>b*1.35&&g>b*1.22)mask[y*w+x]=1;
 }
 // A small dilation joins separated visible pieces of the same yellow crate rim.
 for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
  let hit=0;for(let dy=-2;dy<=2&&!hit;dy++)for(let dx=-2;dx<=2;dx++)if(mask[(y+dy)*w+x+dx]){hit=1;break;}
  if(hit)dilated[y*w+x]=1;
 }
 let best=null,bestCount=0;
 for(let idx=0;idx<n;idx++){
  if(!dilated[idx]||visited[idx])continue;
  const queue=[idx];visited[idx]=1;let head=0,count=0,minX=w,minY=h,maxX=0,maxY=0;
  while(head<queue.length){const q=queue[head++],x=q%w,y=(q/w)|0;count++;if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=w||ny>=h)continue;const ni=ny*w+nx;if(dilated[ni]&&!visited[ni]){visited[ni]=1;queue.push(ni);}}
  }
  const bw=maxX-minX+1,bh=maxY-minY+1,frac=(bw*bh)/n,ratio=bw/bh;
  if(count>bestCount&&frac>.06&&frac<.9&&ratio>.65&&ratio<2.35){bestCount=count;best={x:minX/scale,y:minY/scale,w:bw/scale,h:bh/scale};}
 }
 return best;
}

function drawOverlay(){
 if(!currentImage||!crateBox)return;
 const c=$("boundaryCanvas"),ctx=c.getContext("2d"),W=currentImage.naturalWidth,H=currentImage.naturalHeight;
 const scale=Math.min(1,1400/Math.max(W,H));c.width=Math.round(W*scale);c.height=Math.round(H*scale);
 ctx.drawImage(currentImage,0,0,c.width,c.height);
 const x=crateBox.x*c.width,y=crateBox.y*c.height,w=crateBox.w*c.width,h=crateBox.h*c.height;
 ctx.fillStyle="rgba(255,200,45,.10)";ctx.fillRect(x,y,w,h);ctx.strokeStyle="#ffd13b";ctx.lineWidth=Math.max(3,c.width/220);ctx.strokeRect(x,y,w,h);
 ctx.save();ctx.strokeStyle="rgba(255,255,255,.85)";ctx.lineWidth=Math.max(1,c.width/700);
 for(let i=1;i<COLS;i++){ctx.beginPath();ctx.moveTo(x+w*i/COLS,y);ctx.lineTo(x+w*i/COLS,y+h);ctx.stroke();}
 for(let i=1;i<ROWS;i++){ctx.beginPath();ctx.moveTo(x,y+h*i/ROWS);ctx.lineTo(x+w,y+h*i/ROWS);ctx.stroke();}
 ctx.restore();
}
$("manualBoundaryButton").addEventListener("click",openManualPanel);
function openManualPanel(){
 if(!crateBox)return;manualDraft={...crateBox};
 $("boundLeft").value=Math.round(crateBox.x*100);$("boundTop").value=Math.round(crateBox.y*100);
 $("boundWidth").value=Math.round(crateBox.w*100);$("boundHeight").value=Math.round(crateBox.h*100);
 $("manualPanel").classList.remove("hidden");
}
["boundLeft","boundTop","boundWidth","boundHeight"].forEach(id=>$(id).addEventListener("input",()=>{
 const x=Number($("boundLeft").value)/100,y=Number($("boundTop").value)/100;
 const w=Math.min(Number($("boundWidth").value)/100,1-x),h=Math.min(Number($("boundHeight").value)/100,1-y);
 manualDraft={x,y,w,h};crateBox=manualDraft;boundaryConfirmed=false;$("confirmCheck").textContent="WAIT";drawOverlay();updateButtons();
}));
$("applyBoundaryButton").addEventListener("click",()=>{
 if(!crateBox||!plausible({w:crateBox.w,h:crateBox.h})){status("Boundary is too small or invalid.");return;}
 boundaryConfirmed=true;$("confirmCheck").textContent="CONFIRMED";$("boundaryCheck").textContent="OK";
 $("manualPanel").classList.add("hidden");$("detectionStatus").textContent="Crate boundary confirmed.";
 status("Boundary confirmed. Ready to analyze 24 bottle regions.");updateButtons();
});
$("cancelBoundaryButton").addEventListener("click",()=>{$("manualPanel").classList.add("hidden");});

function makeCrop(i){
 const row=Math.floor(i/COLS),col=i%COLS,W=currentImage.naturalWidth,H=currentImage.naturalHeight;
 const bx=crateBox.x*W,by=crateBox.y*H,bw=crateBox.w*W,bh=crateBox.h*H;
 const cellW=bw/COLS,cellH=bh/ROWS,insetX=cellW*.07,insetY=cellH*.07;
 const sx=bx+col*cellW+insetX,sy=by+row*cellH+insetY,sw=cellW-2*insetX,sh=cellH-2*insetY;
 const c=document.createElement("canvas");c.width=224;c.height=224;
 const ctx=c.getContext("2d");ctx.fillStyle="#888";ctx.fillRect(0,0,224,224);
 ctx.drawImage(currentImage,sx,sy,sw,sh,0,0,224,224);return c;
}
async function analyze(){
 if(analyzing||alreadyCounted||!model||!imageReady||!crateBox||!boundaryConfirmed)return;
 analyzing=true;updateButtons();$("analyzeButton").classList.add("busy");$("analyzeButtonText").textContent="Analyzing…";
 $("completionLabel").textContent="IN PROGRESS";let cap=0,noCap=0,uncertain=0;
 try{
  for(let i=0;i<TOTAL;i++){
   const predictions=await model.predict(makeCrop(i));
   const mapped=predictions.map(p=>({label:normalizeClass(p.className),probability:p.probability}));
   const capP=mapped.find(p=>p.label==="Cap"),noP=mapped.find(p=>p.label==="No cap");
   if(!capP||!noP)throw new Error("Model labels must be Cap and No cap. Check model/metadata.json.");
   const winner=capP.probability>=noP.probability?capP:noP;
   if(winner.probability<CONFIDENCE_LIMIT)uncertain++;
   else if(winner.label==="Cap")cap++;else noCap++;
   status(`Analyzing bottle ${i+1} of 24…`);
   await new Promise(resolve=>setTimeout(resolve,0));
  }
  // Commit once, only after all 24 crops have been classified successfully.
  if(alreadyCounted) return;
  totals.crates++;totals.cap+=cap;totals.noCap+=noCap;totals.uncertain+=uncertain;
  totals.last={cap,noCap,uncertain};saveTotals();renderTotals();alreadyCounted=true;
  $("completionLabel").textContent="CRATE ADDED";
  status(`Crate added: ${cap} with cap · ${noCap} without cap · ${uncertain} uncertain.`);
 }catch(e){console.error(e);$("completionLabel").textContent="ERROR";status("Analysis failed: "+e.message+" No totals were added.");}
 finally{$("analyzeButton").classList.remove("busy");$("analyzeButtonText").textContent=alreadyCounted?"Crate counted":"Analyze crate";analyzing=false;updateButtons();}
}
$("analyzeButton").addEventListener("click",analyze);
$("resetTotalsButton").addEventListener("click",()=>{
 if(!confirm("Reset all saved totals to zero? This cannot be undone."))return;
 totals={crates:0,cap:0,noCap:0,uncertain:0,last:null};saveTotals();renderTotals();
 $("completionLabel").textContent="RESET";status("All totals have been reset.");
});
window.addEventListener("beforeunload",()=>{stopCamera();if(objectUrl)URL.revokeObjectURL(objectUrl);});
renderTotals();loadModel();updateButtons();
