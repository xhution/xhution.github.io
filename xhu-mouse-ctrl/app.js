const defaults={dpi:'800',lod:'medium',rate:'1000',clickResponse:'normal'};
let activeProfile='profile1';
let settings={...defaults};
let device=null;
let lastHidReadout='Ingen råavläsning utförd.';
const knownDevices={'04a5:8006':'ZOWIE EC2-CW'};
const $=selector=>document.querySelector(selector);
const $$=selector=>[...document.querySelectorAll(selector)];

function profileKey(){return `mouse-ctrl-ec2cw:${activeProfile}`}
function load(){try{settings={...defaults,...JSON.parse(localStorage.getItem(profileKey())||'{}')}}catch{settings={...defaults}}render()}
function save(){localStorage.setItem(profileKey(),JSON.stringify(settings));$('#saveStatus').textContent='EC2-CW-profil sparad'}
function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2400)}
function render(){
  $('#dpiValue').textContent=`${Number(settings.dpi).toLocaleString('sv-SE')} DPI`;
  $('#rateValue').textContent=`${Number(settings.rate).toLocaleString('sv-SE')} Hz`;
  $('#lodValue').textContent=({low:'Låg',medium:'Medel',high:'Hög'})[settings.lod]||'Medel';
  $$('[data-setting]').forEach(group=>group.querySelectorAll('button').forEach(button=>button.classList.toggle('active',String(settings[group.dataset.setting])===button.dataset.value)));
}

$$('[data-setting] button').forEach(button=>button.addEventListener('click',()=>{settings[button.closest('[data-setting]').dataset.setting]=button.dataset.value;save();render();toast('Lokal profil synkroniserad')}));
$('#profileSelect').addEventListener('change',event=>{activeProfile=event.target.value;load();toast('Profil laddad')});
$('#advancedButton').addEventListener('click',()=>{const content=$('#advancedContent');content.hidden=!content.hidden;$('#advancedButton').setAttribute('aria-expanded',String(!content.hidden))});
$('#resetButton').addEventListener('click',()=>{if(confirm('Återställa den aktiva EC2-CW-profilen?')){settings={...defaults};save();render();toast('Profilen återställd')}});
$('#exportButton').addEventListener('click',()=>{const payload={format:'mouse-ctrl-ec2cw-profile',version:2,model:'ZOWIE EC2-CW',profile:activeProfile,settings};const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=`zowie-ec2-cw-${activeProfile}.json`;link.click();URL.revokeObjectURL(link.href);toast('EC2-CW-profil exporterad')});
$('#importButton').addEventListener('click',()=>$('#importFile').click());
$('#importFile').addEventListener('change',async event=>{try{const data=JSON.parse(await event.target.files[0].text());if(!['mouse-ctrl-ec2cw-profile','mouse-ctrl-profile'].includes(data.format)||!data.settings)throw new Error();const allowed={dpi:['400','800','1600','3200'],lod:['low','medium','high'],rate:['125','500','1000'],clickResponse:['fast','normal']};settings=Object.fromEntries(Object.entries(defaults).map(([key,fallback])=>[key,allowed[key].includes(String(data.settings[key]))?String(data.settings[key]):fallback]));save();render();toast('Profil importerad')}catch{toast('Filen är inte en giltig EC2-CW-profil')}event.target.value=''});

function deviceDiagnostics(){
  if(!device)return 'Ingen WebHID-enhet ansluten.';
  const collections=(device.collections||[]).map((c,index)=>`  ${index+1}. usagePage=0x${c.usagePage.toString(16)}, usage=0x${c.usage.toString(16)}, inputs=${c.inputReports?.length||0}, outputs=${c.outputReports?.length||0}, features=${c.featureReports?.length||0}`).join('\n');
  return [`Modell: ZOWIE EC2-CW`,`Produktsträng: ${device.productName||'Okänd'}`,`Vendor ID: 0x${device.vendorId.toString(16).padStart(4,'0')}`,`Product ID: 0x${device.productId.toString(16).padStart(4,'0')}`,`Öppen: ${device.opened?'ja':'nej'}`,'Collections:',collections||'  Inga exponerade collections'].join('\n');
}
function bytesToHex(view){return [...new Uint8Array(view.buffer,view.byteOffset,view.byteLength)].map(value=>value.toString(16).padStart(2,'0')).join(' ')}
function collectHidReports(collections,depth=0,result=[]){
  for(const collection of collections||[]){
    const prefix='  '.repeat(depth);
    result.push({kind:'collection',text:`${prefix}Collection usagePage=0x${collection.usagePage.toString(16)} usage=0x${collection.usage.toString(16)}`});
    for(const report of collection.inputReports||[])result.push({kind:'input',id:report.reportId,text:`${prefix}  Input report ${report.reportId} (${report.items?.length||0} items)`});
    for(const report of collection.outputReports||[])result.push({kind:'output',id:report.reportId,text:`${prefix}  Output report ${report.reportId} (${report.items?.length||0} items, inte läst)`});
    for(const report of collection.featureReports||[])result.push({kind:'feature',id:report.reportId,text:`${prefix}  Feature report ${report.reportId} (${report.items?.length||0} items)`});
    collectHidReports(collection.children||[],depth+1,result);
  }
  return result;
}
async function readDeclaredHidReports(){
  if(!device){toast('Identifiera EC2-CW först');return}
  const button=$('#readHidButton');button.disabled=true;button.textContent='Läser…';
  const records=collectHidReports(device.collections);const lines=[`ZOWIE EC2-CW · ${new Date().toLocaleString('sv-SE')}`,`USB ${device.vendorId.toString(16).padStart(4,'0')}:${device.productId.toString(16).padStart(4,'0')}`,''];
  const featureIds=[...new Set(records.filter(item=>item.kind==='feature').map(item=>item.id))];
  lines.push(...records.map(item=>item.text),'');
  if(!featureIds.length)lines.push('Inga feature reports deklarerades av enheten.');
  for(const reportId of featureIds){
    try{const data=await device.receiveFeatureReport(reportId);lines.push(`GET feature ${reportId}: ${bytesToHex(data) || '(tom rapport)'}`)}
    catch(error){lines.push(`GET feature ${reportId}: nekad/ej tillgänglig (${error.name})`)}
  }
  lines.push('','Endast deklarerade GET_REPORT-anrop utfördes. Inga data skrevs.');
  lastHidReadout=lines.join('\n');$('#hidReadout').textContent=lastHidReadout;button.disabled=false;button.textContent='Läs deklarerade HID-rapporter';toast(featureIds.length?'Rådata avläst':'Inga läsbara feature reports hittades');
}
function captureInputReport(event){const line=`INPUT report ${event.reportId}: ${bytesToHex(event.data)}`;lastHidReadout=`${lastHidReadout}\n${line}`;$('#hidReadout').textContent=lastHidReadout}
function escapeHtml(value){const span=document.createElement('span');span.textContent=value;return span.innerHTML}
function renderDevice(){
  const status=$('#deviceStatus');const button=$('#connectButton');const details=$('#deviceDetails');const notice=$('#protocolNotice');
  if(device){const id=`${device.vendorId.toString(16).padStart(4,'0')}:${device.productId.toString(16).padStart(4,'0')}`;const name=knownDevices[id]||device.productName||'HID-enhet';status.classList.add('connected');status.querySelector('span').textContent=name;button.textContent='Koppla från';$('#modeDescription').textContent='EC2-CW är identifierad. Värdena ändras och indikeras fysiskt på musens undersida; välj samma lägen i profilen.';notice.querySelector('strong').textContent='EC2-CW identifierad · hårdvarustyrd modell';notice.querySelector('p').lastChild.textContent=' Musen saknar ett dokumenterat programgränssnitt för att läsa DPI, Hz och LOD. Matcha profilvalen mot knapparna och lysdioderna på undersidan.';details.innerHTML=`<dt>Modell</dt><dd>${escapeHtml(name)}</dd><dt>Produktsträng</dt><dd>${escapeHtml(device.productName||'Okänt')}</dd><dt>USB-ID</dt><dd>${id.toUpperCase()}</dd><dt>Styrning</dt><dd>Fysiska knappar 6 och 7 samt startkombinationer</dd>`}
  else{status.classList.remove('connected');status.querySelector('span').textContent='EC2-CW-profil';button.textContent='Identifiera mus';$('#modeDescription').textContent='EC2-CW ändras med knapparna på undersidan. Välj samma LED-läge här för att synkronisera din lokala profil.';notice.querySelector('strong').textContent='Lokala EC2-CW-värden · inte elektroniskt avlästa';notice.querySelector('p').lastChild.textContent=' Musen är förarlös och inställningarna styrs med fysiska knappar. Panelen innehåller endast de värden som ZOWIE stöder.';details.innerHTML='<dt>Modell</dt><dd>ZOWIE EC2-CW</dd><dt>USB-ID</dt><dd>04A5:8006</dd><dt>Status</dt><dd>Väntar på WebHID-identifiering</dd>'}
}
async function disconnect(){if(device?.opened)await device.close();device=null;renderDevice();toast('WebHID kopplades från')}
async function connect(){
  if(device)return disconnect();
  if(!('hid' in navigator)){toast('Musen kan bara identifieras i Chrome eller Edge på dator');return}
  try{const devices=await navigator.hid.requestDevice({filters:[{vendorId:0x04a5,productId:0x8006}]});if(!devices.length)return;device=devices[0];await device.open();device.oninputreport=captureInputReport;renderDevice();toast('ZOWIE EC2-CW identifierad')}catch(error){console.error(error);toast('Kunde inte identifiera EC2-CW')}
}
async function reconnectAuthorized(){if(!('hid' in navigator))return;try{const devices=await navigator.hid.getDevices();device=devices.find(item=>item.vendorId===0x04a5&&item.productId===0x8006)||null;if(device){if(!device.opened)await device.open();device.oninputreport=captureInputReport;renderDevice()}}catch(error){console.warn('Kunde inte återansluta EC2-CW',error)}}
$('#connectButton').addEventListener('click',connect);
$('#readHidButton').addEventListener('click',readDeclaredHidReports);
$('#copyDiagnostics').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(`${deviceDiagnostics()}\n\n${lastHidReadout}`);toast('Läsresultatet kopierades')}catch{toast('Kunde inte kopiera resultatet')}});
if('hid' in navigator)navigator.hid.addEventListener('disconnect',event=>{if(device===event.device){device=null;renderDevice();toast('Musen kopplades bort')}});

const nativeApi='http://127.0.0.1:8766/api';
let calibrationActive=false;
const runsLocally=['127.0.0.1','localhost'].includes(location.hostname);
const measurementPanel=$('.measurement-panel');
let nativeFailures=0;
async function refreshNativeMeasurement(){
  const badge=$('#nativeStatus');
  try{
    const response=await fetch(`${nativeApi}/status`,{cache:'no-store'});if(!response.ok)throw new Error();const data=await response.json();
    nativeFailures=0;measurementPanel.classList.remove('native-off');badge.className='native-status online';badge.innerHTML='<i></i>Raw Input aktiv';
    if(data.measuredHz>0&&data.sampleCount>=8){$('#measuredHz').textContent=`≈ ${data.nearestEc2CwHz} Hz`;$('#measuredHzDetail').textContent=`${data.measuredHz} Hz uppmätt · ${data.medianIntervalMs} ms · ${data.sampleCount} paket`}
    else{$('#measuredHz').textContent=data.deviceDetected?'Rör musen':'EC2-CW väntar';$('#measuredHzDetail').textContent=data.deviceDetected?'Fortsätt röra musen jämnt':'Ingen Raw Input mottagen ännu'}
    $('#pollingStability').textContent=data.sampleCount>=8?`${data.stabilityPercent} %`:'–';$('#pollingJitter').textContent=data.sampleCount>=8?`${data.jitterMs} ms`:'–';$('#latePackets').textContent=data.sampleCount>=8?`${data.latePacketPercent} %`:'–';$('#movementPackets').textContent=Number(data.movementPackets).toLocaleString('sv-SE');$('#intervalRange').textContent=data.sampleCount>=8?`${data.minIntervalMs} / ${data.p95IntervalMs} / ${data.maxIntervalMs} ms`:'–';$('#clickCounts').textContent=`${data.leftClicks} / ${data.rightClicks} / ${data.middleClicks}`;$('#sideClickCounts').textContent=`${data.side1Clicks} / ${data.side2Clicks}`;$('#wheelTicks').textContent=data.wheelTicks;$('#maxDelta').textContent=`${data.maxAbsDelta} punkter`;
    if(calibrationActive)$('#calibrationInstruction').textContent=`Flytta musen rakt till 10 cm-markeringen. Rå rörelse: X ${data.calibrationDx}, Y ${data.calibrationDy}.`;
  }catch{nativeFailures+=1;if(!calibrationActive&&nativeFailures>1)measurementPanel.classList.add('native-off');badge.className='native-status error';badge.innerHTML='<i></i>Mätare av';$('#measuredHz').textContent='Ej tillgänglig';$('#measuredHzDetail').textContent='Starta om via Start Mouse Ctrl.cmd'}
}
async function toggleCalibration(){
  const button=$('#calibrationButton');
  try{
    if(!calibrationActive){const response=await fetch(`${nativeApi}/calibration/start?distanceCm=10`,{method:'POST'});if(!response.ok)throw new Error();calibrationActive=true;button.classList.add('active');button.textContent='Stoppa vid exakt 10 cm';$('#measuredDpi').textContent='Mäter…';$('#measuredDpiDetail').textContent='Flytta långsamt och helt rakt';$('#calibrationInstruction').textContent='Flytta nu musen rakt från startpunkten till 10 cm-markeringen.'}
    else{const response=await fetch(`${nativeApi}/calibration/stop`,{method:'POST'});if(!response.ok)throw new Error();const data=await response.json();calibrationActive=false;button.classList.remove('active');button.textContent='Mät igen över 10 cm';if(data.measuredDpi>0){$('#measuredDpi').textContent=`≈ ${data.nearestEc2CwDpi} DPI`;$('#measuredDpiDetail').textContent=`${data.measuredDpi} DPI · rakhet ${data.straightnessPercent} %`;$('#calibrationInstruction').textContent=data.straightnessPercent>=97?'Mätningen är rak och användbar. Upprepa gärna för kontroll.':'Rörelsen avvek i sidled. Upprepa långsammare längs en rak kant.'}else{$('#measuredDpi').textContent='Ingen rörelse';$('#measuredDpiDetail').textContent='Kalibreringen gav 0 sensorpunkter';$('#calibrationInstruction').textContent='Placera musen vid början och försök igen.'}}
  }catch{toast('Mätaren svarar inte – starta om xhu-mouse-ctrl')}
}
$('#calibrationButton').addEventListener('click',toggleCalibration);
// Only the local copy can reach the measuring program. Poll slowly while it is missing.
async function pollNativeMeasurement(){if(!document.hidden)await refreshNativeMeasurement();setTimeout(pollNativeMeasurement,nativeFailures?3000:500)}
if(!runsLocally){measurementPanel.classList.add('native-off');$('#nativeStatus').innerHTML='<i></i>Körs på datorn'}

load();renderDevice();reconnectAuthorized();if(runsLocally)pollNativeMeasurement();
