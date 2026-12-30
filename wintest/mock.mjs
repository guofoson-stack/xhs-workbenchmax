// 只给 Windows 测试用：模拟更新源
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { execFileSync } from "node:child_process";
const T = process.argv[2];
http.createServer((q, r) => {
  const head = fs.readFileSync(path.join(T, "head"), "utf8").trim(); let m;
  const j = (o) => (r.setHeader("content-type", "application/json"), r.end(JSON.stringify(o)));
  if (/commits\/HEAD$/.test(q.url)) return j({ sha: head, commit: { message: head + " 版的说明" } });
  if (/compare\//.test(q.url)) return j({ commits: [{ commit: { message: head + " 版的说明" } }] });
  if ((m = /zipball\/(\w+)$/.exec(q.url))) {
    const z = path.join(T, m[1] + ".zip");
    if (!fs.existsSync(z)) execFileSync("python", ["-c", "import shutil,sys;shutil.make_archive(sys.argv[1][:-4],'zip',sys.argv[2],sys.argv[3])", z, path.join(T, "v"), m[1]]);
    return r.end(fs.readFileSync(z));
  }
  r.statusCode = 404; r.end("{}");
}).listen(4999);
