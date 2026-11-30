const headers=()=>({Authorization:`Bearer ${localStorage.getItem('authToken')}`,'Content-Type':'application/json'});
const parse=async(response)=>{const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||data.message||'No se pudo completar la operación');return data;};
export const getForecast=(year,month,sellerUserId='')=>fetch(`/api/forecast?year=${year}&month=${month}${sellerUserId?`&sellerUserId=${sellerUserId}`:''}`,{headers:headers(),cache:'no-store'}).then(parse);
export const getForecastCatalog=()=>fetch('/api/forecast/catalog',{headers:headers(),cache:'no-store'}).then(parse);
export const saveForecast=(body)=>fetch('/api/forecast/forecast',{method:'PUT',headers:headers(),body:JSON.stringify(body)}).then(parse);
export const saveWhatIf=(body)=>fetch('/api/forecast/what-if',{method:'PUT',headers:headers(),body:JSON.stringify(body)}).then(parse);
export const setForecastLock=(body)=>fetch('/api/forecast/lock',{method:'PATCH',headers:headers(),body:JSON.stringify(body)}).then(parse);
