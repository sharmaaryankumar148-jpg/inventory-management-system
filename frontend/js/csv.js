// CSV file padhna aur banana. Excel ki sheet "Save as CSV" karke yahan import hoti hai.

/** CSV text ko rows me todta hai. Quotes ke andar ka comma aur nayi line bhi sahi padhta hai. */
export function parseCsv(text) {
  const rows = [[]];
  let value = '';
  let quoted = false;
  const endCell = () => { rows.at(-1).push(value.trim()); value = ''; };
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') value += char;
      else if (text[i + 1] === '"') { value += '"'; i += 1; } // "" ka matlab ek asli "
      else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ',') endCell();
    else if (char === '\n') { endCell(); rows.push([]); } else if (char !== '\r' && char !== '\uFEFF') value += char;
  }
  endCell();
  return rows.map((cells, i) => ({ line: i + 1, cells })).filter(({ cells }) => cells.some(Boolean));
}

// Excel me =, +, -, @ se shuru hone wala text formula ban jata hai. Aage ' lagakar use rokte hain.
function cell(value) {
  let output = String(value ?? '');
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(output)) output = `'${output}`;
  return /[",\r\n]/.test(output) ? `"${output.replaceAll('"', '""')}"` : output;
}

/** \uFEFF se Excel ko pata chalta hai ki file UTF-8 hai. */
export const toCsv = (rows) => new Blob(
  [`\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' });
