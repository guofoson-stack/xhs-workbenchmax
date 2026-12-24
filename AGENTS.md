<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## 改次图之前和之后都要跑验收

次图（知识点、卷子排成的图）的毛病靠人眼测不完，所以有一套自动验收，标准只有一份：`public/flow/check.js`。

- 网页里的入口是 `/check`（设置页有链接）。它把素材库里每份资料的每一段在 14 种样式里真排一遍、每份卷子在 16 种版式里排三处，量的是下载的那一版（`Sc.page` 画出来的），不是 `B.draw` 的中间结果。只量中间结果查不出叠字。
- 量四样：字叠在一起、字跑到图外、这一段有多少字没放上图、字体里没有的字；另外记底下空了多少。做图第 7 步和提交前用的是同一份检查，只提醒、不拦着。
- 命令行：`node scripts/check.mjs 成绩.json --against 旧成绩.json`。改之前先跑一遍存成绩，改完再跑一遍比。变差了脚本会报错退出，这样的改动不能推。
- 只做清理、不改功能的提交，要求“画面变了 0 张”。同一份代码跑两遍，画面是一模一样的，所以变了就是改出来的。
- 资料不放进仓库（仓库是公开的）。没有资料就跑不了验收，先要到资料再改。
- `public/flow/speed.js` 在做图时记下打开用了多久、下载了多少、卡住几次，存在浏览器里，`/check` 页下半部分能看到。改了加载或存盘的做法，要看这里的数字有没有变好。
