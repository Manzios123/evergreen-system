import * as XLSX from 'xlsx';

export type Cell = string | number | boolean | null;
export interface SheetData { name: string; headers: string[]; rows: { row_number: number; cells: Cell[] }[] }
export interface WorkbookData { sheets: SheetData[]; category?: string }
export interface TemplateSpec { category: string; fields: { key: string; label: string; required?: boolean; legacy?: boolean }[]; schools: { id: string; name: string }[]; components: { id: string; name: string }[] }

// Container admission checks only; SheetJS remains the spreadsheet parser.
// Reject encrypted/embedded content and oversized declared expansion before parsing.
function admitZip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (view.getUint32(i,true) === 0x06054b50) { end = i; break; }
  if (end < 0 || end + 22 + view.getUint16(end+20,true) !== bytes.length) throw Error('Invalid XLSX archive.');
  const entries = view.getUint16(end+10,true), size = view.getUint32(end+12,true), start = view.getUint32(end+16,true);
  if (view.getUint16(end+4,true) || view.getUint16(end+6,true) || view.getUint16(end+8,true) !== entries || !entries || entries > 200 || start + size !== end) throw Error('Unsupported or oversized XLSX archive.');
  const names = new Set<string>(); let offset = start, expanded = 0;
  for (let i = 0; i < entries; i++) {
    if (offset + 46 > end || view.getUint32(offset,true) !== 0x02014b50) throw Error('Invalid XLSX directory.');
    const flags = view.getUint16(offset+8,true), method = view.getUint16(offset+10,true), compressed = view.getUint32(offset+20,true), unpacked = view.getUint32(offset+24,true);
    const n = view.getUint16(offset+28,true), extra = view.getUint16(offset+30,true), comment = view.getUint16(offset+32,true), local = view.getUint32(offset+42,true);
    if (offset + 46 + n + extra + comment > end || flags & 1 || ![0,8].includes(method) || unpacked > 8388608 || unpacked / Math.max(1,compressed) > 200 || (expanded += unpacked) > 16777216) throw Error('Encrypted or oversized XLSX content is not supported.');
    const name = new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(offset+46,offset+46+n));
    if (names.has(name) || /[\x00-\x1f]/.test(name) || name.includes('..') || name.includes('\\') || name.startsWith('/') || /(^|\/)(externalLinks|embeddings|customUI)\//i.test(name) || /\.bin$/i.test(name)) throw Error('Embedded, external or duplicate XLSX content is not supported.');
    names.add(name);
    if (local + 30 > start || view.getUint32(local,true) !== 0x04034b50 || view.getUint16(local+8,true) !== method || view.getUint16(local+6,true) & 1) throw Error('Invalid XLSX entry.');
    const dataStart = local + 30 + view.getUint16(local+26,true) + view.getUint16(local+28,true);
    if (dataStart + compressed > start) throw Error('Invalid XLSX entry size.');
    offset += 46 + n + extra + comment;
  }
  if (offset !== end || !names.has('[Content_Types].xml') || !names.has('xl/workbook.xml')) throw Error('Not a supported Excel workbook.');
}

export function parseWorkbook(name: string, buffer: ArrayBuffer): WorkbookData {
  if (!buffer.byteLength || buffer.byteLength > 3145728) throw Error('Choose a nonempty file of at most 3 MiB.');
  const xlsx = /\.xlsx$/i.test(name), csv = /\.csv$/i.test(name);
  if (!xlsx && !csv) throw Error('Use .xlsx or UTF-8 .csv. Old, macro-enabled and password-protected formats are not supported.');
  const bytes = new Uint8Array(buffer);
  if (xlsx) admitZip(bytes);
  const input = xlsx ? bytes : new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/^\uFEFF/,'');
  if (!xlsx && (input as string).trimStart().startsWith('<')) throw Error('HTML/XML documents are not supported as CSV files.');
  const book = XLSX.read(input, { type: xlsx ? 'array' : 'string', raw: true, cellFormula: true, cellHTML: false, cellStyles: true, bookVBA: false });
  const properties=book.Custprops as Record<string,unknown>|undefined;
  const templateVersion=properties?.EvergreenTemplateVersion;
  const templateCategory=properties?.EvergreenCategory;
  if(templateVersion!=null&&String(templateVersion)!=='1')throw Error('This Evergreen template version is not supported. Download a current template.');
  if(templateCategory!=null&&!['users','schools','contacts','activities'].includes(String(templateCategory)))throw Error('This template category is not supported in the current preview.');
  if (!book.SheetNames.length || book.SheetNames.length > 10) throw Error('Use a workbook with 1–10 sheets.');
  const sheets: SheetData[] = [];
  for (const [index, sheetName] of book.SheetNames.entries()) {
    if (book.Workbook?.Sheets?.[index]?.Hidden) continue;
    const sheet = book.Sheets[sheetName]; if (!sheet['!ref']) continue;
    const range = XLSX.utils.decode_range(sheet['!ref']);
    if (range.s.r !== 0 || range.s.c !== 0 || range.e.r > 200 || range.e.c > 31) throw Error(`${sheetName}: use a header in row 1, at most 200 data rows and 32 columns.`);
    if (sheet['!merges']?.length || sheet['!rows']?.some(row => row?.hidden) || sheet['!cols']?.some(col => col?.hidden)) throw Error(`${sheetName}: unmerge cells and unhide rows/columns before importing.`);
    const matrix: Cell[][] = [];
    for (let r = 0; r <= range.e.r; r++) {
      const row: Cell[] = [];
      for (let c = 0; c <= range.e.c; c++) {
        const cell = sheet[XLSX.utils.encode_cell({r,c})];
        if (cell?.f || cell?.F || cell?.l || cell?.t === 'e') throw Error(`${sheetName}, row ${r+1}: formulas, hyperlinks and error cells are not supported.`);
        const value = cell?.v ?? null;
        if (typeof value === 'number' && !Number.isFinite(value)) throw Error(`${sheetName}, row ${r+1}: use a finite numeric value.`);
        if (value !== null && !['string','number','boolean'].includes(typeof value)) throw Error(`${sheetName}, row ${r+1}: unsupported cell value.`);
        if (typeof value === 'string' && (value.length > 12000 || value.trimStart().startsWith('='))) throw Error(`${sheetName}, row ${r+1}: cell is too long or contains a formula.`);
        row.push(value as Cell);
      }
      matrix.push(row);
    }
    const headers = matrix[0].map(value => String(value ?? '').trim());
    if (headers.some(value => !value || value.length > 160) || new Set(headers.map(value => value.toLowerCase())).size !== headers.length) throw Error(`${sheetName}: every column needs a distinct nonblank header.`);
    const rows = matrix.slice(1).map((cells,i) => ({row_number:i+2,cells})).filter(row => row.cells.some(value => value !== null && String(value).trim() !== ''));
    sheets.push({name:sheetName,headers,rows});
  }
  if (!sheets.length) throw Error('No visible data sheets were found.');
  return {sheets,...(templateCategory?{category:String(templateCategory)}:{})};
}

export function makeTemplate(spec: TemplateSpec): ArrayBuffer {
  const book = XLSX.utils.book_new();
  const fields = spec.fields.filter(field => !field.legacy);
  const data = XLSX.utils.aoa_to_sheet([fields.map(field => field.key)]);
  for (const cell of Object.values(data)) if (cell && typeof cell === 'object' && 't' in cell) cell.z = '@';
  data['!cols'] = fields.map(() => ({wch:25}));
  XLSX.utils.book_append_sheet(book,data,'Data');
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Field','Requirement'],...fields.map(field => [field.key,`${field.required?'Required':'Optional'}: ${field.label}`]),['Notes','Preview first. Saving is a separate confirmed action in the application.'],['Limits','200 preview rows; save new users in batches of up to 10. Enter phone numbers as text.'],['Schools','Enter the school name in school_name. It must uniquely match an available school in the active pilot.'],['Components','Separate component IDs with semicolons.'],['Destination','The active pilot is selected in the application.']]),'Instructions');
  if (spec.schools.length) XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['school_name'],...spec.schools.slice(0,200).map(school => [school.name])]),'SchoolReferences');
  if (spec.components.length) XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['component_id','component_name'],...spec.components.slice(0,200).map(component => [component.id,component.name])]),'ComponentReferences');
  book.Custprops={EvergreenTemplateVersion:'1',EvergreenCategory:spec.category};
  return XLSX.write(book,{type:'array',bookType:'xlsx',compression:true});
}
