import {el,button,begin,loadStyle,field,note,section,saveAction} from '../../shared/controls.mjs';
import {mountConnectedDevices} from './connected.mjs';
export function mountPage(ctx) {
  if(ctx.features!==undefined)return mountConnectedDevices(ctx);
  loadStyle(new URL('./devices.css',import.meta.url));const root=begin(ctx.host,'devices');
  let enabled=false,connected=false,serial=0,disposed=false;
  const status=el('p',{class:'sv-device-status',role:'status'}),receipt=el('p',{class:'sf-status'}),toggle=el('input',{type:'checkbox',role:'switch','aria-label':'启用啵啵贝'}),choice=el('select',{'aria-label':'选择啵啵贝'},el('option',{value:''},'尚未搜索设备'));
  const limits=['震动','吮吸','微电流'].map((label,i)=>field(label+'强度上限',i===2?0:15,'number',{min:0,max:100,step:1}));
  const fields=el('fieldset',{class:'sv-device-limits'},...limits.map(f=>f.root));
  const scan=button('搜索设备',()=>simulate('device-scan',()=>choice.replaceChildren(el('option',{value:'sample-device'},'合成啵啵贝 · 1（sample）')))),connect=button('连接设备',()=>simulate('device-connect',()=>{connected=true;})),stop=button('立即停止并关闭',()=>simulate('device-stop',()=>{enabled=connected=false;toggle.checked=false;receipt.textContent='停止意图已登记 · 模拟；没有设备或蓝牙写入。';},true),{class:'sv-device-stop'});
  const save=saveAction(ctx,{kind:'device-limits',target:{deviceId:'sample-device'},payload:()=>{if(limits.some(f=>!f.input.value||!f.input.checkValidity()))throw Error('invalid-limits');return Object.fromEntries(limits.map((f,i)=>[['vibration','suction','electric'][i],Number(f.input.value)]));},confirmed:value=>ctx.state.set('visual-device-limits',value),label:'保存强度上限'});
  save.save.addEventListener('click',e=>{if(limits.some(f=>!f.input.value||!f.input.checkValidity())){e.stopImmediatePropagation();e.preventDefault();save.status.textContent='请填写 0–100 的整数。';}},{capture:true});
  fields.append(save.root);
  root.append(el('h3',{},'让笔记本连接啵啵贝'),el('label',{class:'sf-check'},toggle,'启用啵啵贝'),status,stop,receipt,note('这里是合成设备演示。任何开启、搜索、连接或停止都不会操作设备。'),section('蓝牙连接',note('先给啵啵贝开机，再搜索并连接。由家里的笔记本连接；手机继续用现在的 Lynx 页面聊天。'),scan,choice,connect),section('强度上限',note('关闭时可修改。0 表示不使用这个通道；微电流初始为 0。超过上限的指令会被拒绝。'),fields));
  toggle.addEventListener('change',()=>{enabled=toggle.checked;connected=false;paint();});
  const saved=ctx.state.get('visual-device-limits');if(saved)limits.forEach((f,i)=>f.input.value=saved[['vibration','suction','electric'][i]]);
  function paint(){status.textContent=`合成：${enabled?'已开启':'已关闭'} · ${connected?'蓝牙已连接（模拟）':'蓝牙未连接'}`;fields.disabled=enabled;scan.disabled=!enabled||connected;connect.disabled=!enabled||connected||!choice.value;choice.disabled=!enabled||connected;}
  async function simulate(kind,apply,urgent=false){const id=++serial;status.textContent='正在处理 · 模拟';try{const result=await ctx.source.perform({kind,requestId:crypto.randomUUID(),target:{deviceId:choice.value},payload:{}});if(disposed||id!==serial)return;if(result.outcome==='confirmed'){apply();receipt.textContent=urgent?'停止意图已登记 · 模拟；没有设备或蓝牙写入。':'操作意图已确认 · 模拟';}else receipt.textContent='模拟回执尚未确认，没有实际操作设备。';}finally{if(!disposed&&id===serial)paint();}}
  paint();return{dispose(){disposed=true;serial++;save.dispose();root.remove();}};
}
