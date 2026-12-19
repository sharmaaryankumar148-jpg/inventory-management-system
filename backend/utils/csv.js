// Excel me =, +, -, @ se shuru hone wala text formula ban jata hai. Aage ' lagakar use rokte hain.
function cell(value) {
  let output = String(value ?? '');
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(output)) output = `'${output}`;
  return /[",\r\n]/.test(output) ? `"${output.replaceAll('"', '""')}"` : output;
}

/** Rows ko CSV file ke roop me bhejta hai. \uFEFF se Excel ko pata chalta hai ki file UTF-8 hai. */
export function sendCsv(res, filename, header, rows) {
  const lines = [header, ...rows].map((row) => row.map(cell).join(','));
  res.attachment(filename).type('text/csv; charset=utf-8').send(`\uFEFF${lines.join('\r\n')}\r\n`);
}
