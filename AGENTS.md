<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## 改次图之前和之后都要跑验收

次图（知识点、卷子排成的图）的毛病靠人眼测不完，所以有一套自动验收，标准只有一份：`public/flow/check.js`。

- 网页里的入口是 `/check`（设置页有链接）。每份资料在 15 种样式里排两遍：整份从头连着排到完，再把每一段单独排一张；每份卷子在 16 种版式里排三处。量的是下载的那一版（`Sc.page` 画出来的），不是 `B.draw` 的结果。
- 量这几样：字叠在一起、字跑到图外、比排版时多折行、连着排下来有多少字没上图、一道题有没有拆成两张、字体里没有的字；另外记底下空了多少（每份资料的最后一张不算）。做图第 7 步和提交前用的是同一份检查，只提醒、不拦着。
- 一张图从哪起、到哪停，不是事先切好的：`src/lib/draw/row.ts` 的 `drawRow` 从给的位置起真排满一张，回来的 `next` 就是下一张的起点。同一篇笔记里同一份资料的几张，后一张接着前一张的 `next` 排（`public/flow/data.js` 的 `makeK`）。主机上按字数估的段（`factory.ts` 的 `noteSegs`）只当“从哪里抽”的起点用。
- 题干、配图、选项绝不拆开；答案和解析一般跟着题，只有那样会空出四分之一以上才接到下一张（`draw/blocks.ts` 的 `groupsOf`，`draw/page.ts` 的 `layBlocks`）。
- 命令行：`node scripts/check.mjs 成绩.json --against 旧成绩.json`。改之前先跑一遍存成绩，改完再跑一遍比。变差了脚本会报错退出，这样的改动不能推。
- 宽松排版（`LAY=E`）要单独跑一遍：它照新笔记的做法查（每张图从 1 重新编号、题库只出选择题、时政也排成宽松、整页的字并成一个文本框），张数和别的排版不一样，成绩只和上一次的宽松比。不带 `LAY` 的那一遍照旧笔记的做法查，和以前的成绩能直接比。
- 只做清理、不改功能的提交，要求“画面变了 0 张”。同一份代码跑两遍，画面是一模一样的，所以变了就是改出来的。
- 资料不放进仓库（仓库是公开的）。没有资料就跑不了验收，先要到资料再改。
- `public/flow/speed.js` 在做图时记下打开用了多久、下载了多少、卡住几次，存在浏览器里，`/check` 页下半部分能看到。改了加载或存盘的做法，要看这里的数字有没有变好。

## 新笔记先核对文字再出图

- 新笔记只有两步：新建（定张数或每份资料单独定、松紧、带不带解析）→ 编辑（左文字右图片，改字后图片跟着变）。以前的笔记没有文字稿（`note.man`），照原来的步骤和排法打开，画面不能变。
- 文字稿是图片的唯一来源：`src/lib/draw/man.ts` 的 `piecesFor` 把资料整理成段（断句接上、机构广告去掉），`takeFor` 从指定的一章或上一篇停下的地方起，按张数真排一遍取出内容；`pagesOf` 按文字稿排图。存盘前过一遍 `src/lib/man.ts` 的 `cleanMan`。
- 左边的编辑器是 `public/flow/man.js`。张数定下以后，换松紧、换外观都保持张数，内容多取或少取；用户改过的字不能丢（最后一段被截短时，原来的整段存在 `was`）。
- 排法是 `forms.ts` 的 `manuscript` 和 `draw.css` 里 `.FN` 开头的规则，松紧三档的数值在 `meta.ts` 的 `DEN`，两处要一致。表格放不下就整张移到下一页，本页会空出三成以上时才拆。
- 两种读法互相对照在 `src/lib/reader/twice.ts`：按位置拼的文字和 PDF 文件里的先后顺序不一样，就标黄请人对照原文。它只提醒，不改字。

## 读资料只有一套读法

PDF 从哪里传都走 `src/lib/reader`：`scan.ts` 读出每页的字、线、图，`look.ts` 看图认字，`blocks.ts` 的 `read` 拼回标题、段落、表格、题目。素材库上传、做笔记时上传（`upload.ts` 的 `pdfLines`）、认卷子（`paper.ts` 的 `asPaper`，认题在 `public/flow/yati/paper.js` 的 `parsePaper`）用的是同一次读出来的结果。别再另写一套读 PDF 的。

- 改了读法（读出来的字、分段、哪段是标题会不一样），`src/lib/sourceTypes.ts` 的 `READER` 加 1，旧资料会标“以前读的”，点“更新”换成新的。留着原文件的重读原文件；字一个没变的只换没人改过的段落（`sources.ts` 的 `refresh`）；没留原文件的，段落照旧，只把标题、目录、图注这些看字和位置就能定的理一遍（`blocks.ts` 的 `polish`）。
- `read` 和 `reread` 是纯函数。改读法之前，把手上的资料每页扫描结果存下来，改前改后各读一遍逐段比，只该变你想变的那几段。别只拿一份资料调。
- 只提醒会影响出图的：缺答案、题没拆对、看图认的字、括号不成对。引号不成对这类原文本来的样子不提醒。
- 资料核对页顶上的“体检报告”在 `src/components/content/Report.tsx`；“哪几种样式最合适”是 `/check?src=资料编号`，把这一份在每种样式里真排一遍（`public/flow/checkup.js` 的 `ONE`）。

## 启动、更新

- 启动程序是 `scripts/start.mjs`（带 `--bg` 是后台运行），一直在旁边看着工作台：停了重开，网页上点了更新、重新启动也是它来做。通气用的几个文件见 `scripts/run.mjs` 开头。改了它要在 Windows 上真跑一遍：开机自动运行、弄停、更新、装一个坏的新版本看会不会退回。
- 提交说明的第一行会原样显示给管理员看（网页“有新版本”的弹窗里“本次更新内容”），所以要写成使用的人看得懂的一句话，用正式说法。
- 这几个脚本里不用 `fs.rmSync`、`fs.cpSync`，也不用系统的 tar 解压：在 Windows 上遇到中文文件名会漏。
