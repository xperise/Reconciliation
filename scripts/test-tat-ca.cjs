// Chạy mọi script kiểm thử scripts/test-*.cjs (trừ file này). Dùng: npm test
// Script nào hỏng thì in các dòng FAIL / lỗi của nó và trả mã lỗi 1.
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const ds = fs.readdirSync(__dirname).filter((f) => /^test-.*\.cjs$/.test(f) && f !== path.basename(__filename)).sort();
let hong = 0;
for (const f of ds) {
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { encoding: "utf8" });
  if (r.status === 0) { console.log(`OK   ${f}`); continue; }
  hong++;
  console.log(`FAIL ${f}`);
  for (const d of `${r.stdout ?? ""}${r.stderr ?? ""}`.split("\n").filter((x) => /FAIL|Error|lỗi/i.test(x)).slice(0, 20)) console.log(`     ${d}`);
}
console.log(hong ? `${hong}/${ds.length} script hỏng` : `Tất cả ${ds.length} script qua`);
process.exit(hong ? 1 : 0);
