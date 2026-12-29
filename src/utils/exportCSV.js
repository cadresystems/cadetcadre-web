/**
 * One CSV cell. Excel and Sheets run a cell that starts with = + - or @ as a
 * formula, so text someone typed (a name, a note) could act on the computer
 * that opens the file. A leading ' makes it plain text. Real numbers stay
 * numbers.
 */
export function csvCell(val) {
  if (val == null) return '';
  let str = String(val);
  if (/^[=+\-@\t\r]/.test(str) && !/^[+-]?\d+(\.\d+)?$/.test(str)) str = `'${str}`;
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

/**
 * exportCSV — convert an array of flat objects to a CSV file download.
 *
 * @param {Object[]} rows     - data rows (flat objects)
 * @param {string}   filename - e.g. "roster_alpha.csv"
 * @param {Object[]} [colDefs] - optional: [{ key, label }] to control column order + headers.
 *                              If omitted, all keys from the first row are used.
 */
export function exportCSV(rows, filename, colDefs) {
  if (!rows?.length) return;

  const cols = colDefs || Object.keys(rows[0]).map(k => ({ key: k, label: k }));

  const header = cols.map(c => csvCell(c.label)).join(',');
  const body   = rows.map(row =>
    cols.map(c => csvCell(row[c.key])).join(',')
  ).join('\n');

  const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
