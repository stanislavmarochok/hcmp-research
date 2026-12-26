// The deployed document RPC persists and moderates a single 5,000-character notes
// field. Keep legacy notes unchanged and separate the optional fields on read.
const marker="\n\n[HCMP document credits v1]\n";
export function creditFields(data) {
  const fields={};
  for(const key of ["acquisition_project","acknowledgements"]) {
    const text=data?.[key]??data?.metadata?.[key];
    if(typeof text==="string"&&text.trim())fields[key]=text.trim();
  }
  return fields;
}

export function packNotes(record) {
  const notes=record.notes??"";
  const fields=creditFields(record);
  return Object.keys(fields).length?notes+marker+JSON.stringify(fields):notes;
}

export function unpackDocument(record) {
  if(typeof record?.notes!=="string")return record;
  const start=record.notes.lastIndexOf(marker);
  if(start<0)return record;
  try {
    const tail=record.notes.slice(start+marker.length);
    const fields=creditFields(JSON.parse(tail));
    if(!Object.keys(fields).length||JSON.stringify(fields)!==tail)return record;
    return {...record,notes:record.notes.slice(0,start),...fields};
  } catch{return record;}
}
