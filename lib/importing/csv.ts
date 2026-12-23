/** Rows of a CSV file. Quoted cells may hold commas, quotes and line breaks. */
export function csvRows(text: string, comma = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  const endRow = () => {
    row.push(cell);
    if (row.length > 1 || row[0] !== "") rows.push(row);
    row = [];
    cell = "";
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') cell += src[++i];
      else quoted = false;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === comma) {
      row.push(cell);
      cell = "";
    } else if (c === "\n") endRow();
    else if (c !== "\r") cell += c;
  }
  if (cell !== "" || row.length) endRow();
  return rows;
}

/** The rows as objects, keyed by the header row. */
export function parseCsv(text: string): Record<string, string>[] {
  const [header = [], ...rest] = csvRows(text);
  return rest.map((r) => Object.fromEntries(header.map((name, i) => [name.trim(), r[i] ?? ""])));
}
