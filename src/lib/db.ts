import "server-only";
import fs from "node:fs";
import path from "node:path";
import { CATS, guessCat } from "@/lib/cats";
import { WORKBENCH_HOME } from "@/lib/config";

/**
 * 本地数据库：用 Node.js 自带的 SQLite（Node 22.13+ 内置），不用装任何数据库软件。
 * 所有数据都在「用户目录\爆款工作台数据\data」里（不在程序文件夹，换版本不丢）：
 *   data/workbench.db   数据库
 *   data/covers/        入库笔记的原封面、选题单的图、素材库的页
 *   data/backups/       每天自动备份一次，保留最近 30 份
 * 换电脑时把整个「爆款工作台数据」文件夹拷走就行。
 */

type Value = string | number | null;
interface Stmt {
  run(...params: Value[]): { changes: number | bigint };
  get(...params: Value[]): Record<string, unknown> | undefined;
  all(...params: Value[]): Record<string, unknown>[];
}
interface Database {
  exec(sql: string): void;
  prepare(sql: string): Stmt;
}

export const DATA_DIR = path.join(/*turbopackIgnore: true*/ WORKBENCH_HOME, "data");
export const COVER_DIR = path.join(DATA_DIR, "covers");
const BACKUP_DIR = path.join(DATA_DIR, "backups");
const DB_FILE = path.join(DATA_DIR, "workbench.db");

const SCHEMA = `
create table if not exists exams (
  id text primary key,
  name text not null unique,
  short_name text,
  category text not null,
  subjects text,
  exam_time text,
  features text,
  product text,
  updated_at text not null default (datetime('now','localtime'))
);

create table if not exists notes (
  id text primary key,
  url text unique,
  title text not null,
  body text,
  cover_text text,
  cover_path text,
  likes integer default 0,
  collects integer default 0,
  comments integer default 0,
  exam_name text,
  exam_category text,
  account_type text,
  summary text,
  published_at text,
  created_at text not null default (datetime('now','localtime'))
);

create table if not exists elements (
  id text primary key,
  note_id text not null references notes(id) on delete cascade,
  type text not null check (type in ('title','cover','structure','hook','cta','tags')),
  template text not null,
  pattern text,
  detail text default '{}',
  rating integer default 3 check (rating between 1 and 5),
  use_count integer default 0,
  created_at text not null default (datetime('now','localtime'))
);
create index if not exists elements_type_idx on elements(type);
create index if not exists elements_note_idx on elements(note_id);

create table if not exists users (
  id text primary key,
  name text not null unique,
  password_hash text not null,
  role text not null default 'staff' check (role in ('admin','staff')),
  active integer not null default 1,
  created_at text not null default (datetime('now','localtime'))
);

create table if not exists generations (
  id text primary key,
  exam_id text references exams(id) on delete set null,
  exam_input text not null,
  versions text not null,
  chosen integer,
  post_url text,
  likes integer,
  collects integer,
  comments integer,
  created_at text not null default (datetime('now','localtime'))
);

-- 2.0：每天的考试热点
create table if not exists topics (
  id text primary key,
  name text not null,
  day text not null,
  exam_id text references exams(id) on delete set null,
  created_by text,
  created_at text not null default (datetime('now','localtime')),
  unique (day, name)
);

-- 2.0：选题单，一篇笔记从对标做到发布都在这一行上
-- status：making 制作中 / review 待审核 / approved 待发布 / published 已发布 / dropped 作废
create table if not exists tickets (
  id text primary key,
  topic_id text references topics(id) on delete set null,
  exam_id text references exams(id) on delete set null,
  exam_name text not null,
  scene text,
  owner_id text,
  account text,
  due_at text,
  status text not null default 'making',
  note_id text references notes(id) on delete set null,
  cover_options text,
  cover_spec text,
  cover_path text,
  inner_done integer not null default 0,
  titles text,
  title text,
  body text,
  tags text,
  back_step text,
  review_note text,
  reviewed_by text,
  reviewed_at text,
  submitted_at text,
  ai_labelled integer not null default 0,
  post_url text,
  published_at text,
  likes integer,
  collects integer,
  comments integer,
  recap_at text,
  created_by text,
  created_at text not null default (datetime('now','localtime')),
  updated_at text not null default (datetime('now','localtime'))
);
create index if not exists tickets_status_idx on tickets(status);

-- 次图，position 从 0 开始
create table if not exists ticket_images (
  id text primary key,
  ticket_id text not null references tickets(id) on delete cascade,
  path text not null,
  role text,
  position integer not null,
  created_at text not null default (datetime('now','localtime'))
);
create index if not exists ticket_images_idx on ticket_images(ticket_id, position);

-- 资料包：一份 PDF 拆成很多页
create table if not exists packs (
  id text primary key,
  name text not null,
  fits text,
  created_by text,
  created_at text not null default (datetime('now','localtime'))
);

-- 素材页。shared 有值的是共性内容（公基 / 行测 / 时政 / 固定页），pack_id 为空表示单独传的
-- text 是 PDF 里的文字，用来查违禁词；expires_at 到了就提醒更新
create table if not exists pages (
  id text primary key,
  pack_id text references packs(id) on delete cascade,
  shared text,
  path text not null,
  label text,
  text text,
  position integer not null,
  expires_at text,
  created_by text,
  created_at text not null default (datetime('now','localtime'))
);
create index if not exists pages_pack_idx on pages(pack_id, position);

-- 挂到选题单上的备选对标
create table if not exists ticket_notes (
  ticket_id text not null references tickets(id) on delete cascade,
  note_id text not null references notes(id) on delete cascade,
  created_at text not null default (datetime('now','localtime')),
  primary key (ticket_id, note_id)
);

-- 押题试卷：读出来的题目、答案和解析，全组共用。fp 是题目的指纹，同一份卷子传两次只存一份
create table if not exists papers (
  id text primary key,
  title text not null,
  exam text not null,
  fp text not null unique,
  qs text not null,
  created_by text,
  created_at text not null default (datetime('now','localtime'))
);

-- 每道题的手写批注：AI 写一次就存下来，换版、换人都不用重写
create table if not exists paper_notes (
  paper_id text not null references papers(id) on delete cascade,
  src integer not null,
  note text not null,
  created_by text,
  created_at text not null default (datetime('now','localtime')),
  primary key (paper_id, src)
);

-- 押题卷和真题用在了哪篇：srcs 是用到的题，让每个人的题目错开
create table if not exists paper_uses (
  ticket_id text not null references tickets(id) on delete cascade,
  paper_id text not null references papers(id) on delete cascade,
  srcs text not null,
  at text not null default (datetime('now','localtime')),
  primary key (ticket_id, paper_id)
);

-- 做好的图。kind：hand 押题 | cover 首图 | inner 其他次图（type 是哪一类）| tpl 存成模板的首图。srcs 是押题图用了哪些题，用来让每个人的题目错开
create table if not exists yati_docs (
  id text primary key,
  paper_id text not null,
  exam text not null,
  style integer not null,
  srcs text not null,
  doc text not null,
  kind text not null default 'hand',
  type text not null default '押题',
  created_by text,
  created_at text not null default (datetime('now','localtime')),
  updated_at text not null default (datetime('now','localtime'))
);
create index if not exists yati_docs_paper_idx on yati_docs(paper_id);

-- 内容库：一份资料拆成一段一段，全组共用。status：loading 还在传 / check 要核对 / ok 可以用。fp 是内容的指纹，同一份传两次只留一份
create table if not exists sources (
  id text primary key,
  name text not null,
  format text not null default 'PDF',
  kind text not null default 'note',
  pages integer not null,
  status text not null default 'loading',
  fp text not null unique,
  total integer not null default 0,
  missing text,
  blank text,
  created_by text,
  created_at text not null default (datetime('now','localtime')),
  checked_by text,
  checked_at text
);

-- 原文件每一页的图，核对时对着看。w、h 是原文件一页的大小，段落的位置按它算
create table if not exists source_pages (
  source_id text not null references sources(id) on delete cascade,
  page integer not null,
  path text not null,
  w real not null,
  h real not null,
  primary key (source_id, page)
);

-- 拆出来的一段。body 是内容（JSON），orig 是改过之前的样子，没改过是空的。off 是不拿去做图
create table if not exists pieces (
  source_id text not null references sources(id) on delete cascade,
  n integer not null,
  page integer not null,
  type text not null,
  body text not null,
  orig text,
  off integer not null default 0,
  warn text,
  edited_by text,
  edited_at text,
  primary key (source_id, n)
);

-- 一篇笔记的次图用了哪几段：a 到 b 是内容库里的编号，img 是第几张图。用来让几个人的内容错开
create table if not exists uses (
  ticket_id text not null references tickets(id) on delete cascade,
  img text not null,
  source_id text not null,
  mode text not null default 'F',
  a integer not null,
  b integer not null,
  at text not null default (datetime('now','localtime')),
  primary key (ticket_id, img, source_id, a)
);
create index if not exists uses_source_idx on uses(source_id, at);

-- 地标照片：一个城市存一组，风景样式用。y 是裁成横幅时上下的位置，0 最上 1 最下
create table if not exists photos (
  id text primary key,
  city text not null,
  path text not null,
  w integer not null,
  h integer not null,
  y real not null default 0.5,
  -- 只给一个考试用的图（标志、厂区、产品）记考试；空的是这个城市的地标照片
  exam_id text,
  -- photo 实景照片，铺满横幅；logo 标志，完整放着不裁
  kind text not null default 'photo',
  created_by text,
  created_at text not null default (datetime('now','localtime'))
);

-- 选题单经过：谁在什么时候做了什么
create table if not exists ticket_logs (
  id integer primary key autoincrement,
  ticket_id text not null references tickets(id) on delete cascade,
  user_id text,
  text text not null,
  created_at text not null default (datetime('now','localtime'))
);

-- 别的考试传的资料或者卷子，这个考试拿过来用
create table if not exists lends (
  exam_id text not null,
  ref text not null,
  primary key (exam_id, ref)
);

-- 类目：教招、公务员、国企……考试归在一个类目下（exams.cat_id）
create table if not exists cats (
  id text primary key,
  name text not null unique,
  pos integer not null default 0
);

-- 通用资料给哪几个类目用。一行都没有的是所有类目通用
create table if not exists source_cats (
  source_id text not null references sources(id) on delete cascade,
  cat_id text not null,
  primary key (source_id, cat_id)
);

-- 回收站：删掉的东西原样抄一份，留 30 天。data 是它在各张表里的行（JSON），ref 是原来的编号
create table if not exists trash (
  id text primary key,
  kind text not null,
  ref text not null,
  name text not null,
  by_id text not null,
  at text not null default (datetime('now','localtime')),
  data text not null
);

`;

declare global {
  var __workbenchDb: Database | undefined;
}

function open(): Database {
  fs.mkdirSync(COVER_DIR, { recursive: true });
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  // 用 getBuiltinModule 加载，避免打包工具去解析 node:sqlite
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as {
    DatabaseSync: new (file: string) => Database;
  };
  const d = new DatabaseSync(DB_FILE);
  d.exec("pragma journal_mode = WAL; pragma foreign_keys = ON; pragma busy_timeout = 5000;");
  d.exec(SCHEMA);
  migrate(d);
  backup(d);
  return d;
}

const ELEMENT_VIEW = `
create view element_view as
select e.*,
       n.title as note_title,
       n.url as note_url,
       n.exam_category,
       n.exam_name,
       n.account_type,
       n.scene,
       n.created_by as collector_id,
       n.review,
       (select name from users u where u.id = n.created_by) as collector,
       n.likes as note_likes,
       n.collects as note_collects,
       coalesce(n.likes,0) + coalesce(n.collects,0) + 2*coalesce(n.comments,0) as heat
from elements e join notes n on n.id = e.note_id
where n.review != 'rejected';
`;

/** 旧版数据库补字段（新版本加的列） */
function migrate(d: Database) {
  const colsOf = (t: string) => new Set(d.prepare(`pragma table_info(${t})`).all().map((r) => String(r.name)));
  const noteCols = colsOf("notes");
  if (!noteCols.has("scene")) d.exec("alter table notes add column scene text");
  // 记录是谁做的（旧数据为空，看板里显示「未登记」）
  for (const t of ["notes", "generations", "exams"]) {
    if (!colsOf(t).has("created_by")) d.exec(`alter table ${t} add column created_by text`);
  }
  // 入库审核：ok 通过（旧数据默认通过）/ pending 待审核 / rejected 退回（不进爆款库、不算指标）
  // 不参与每日指标的账号（默认人人都考核，管理员也一样）
  if (!colsOf("users").has("exempt")) d.exec("alter table users add column exempt integer not null default 0");
  if (!noteCols.has("review")) d.exec("alter table notes add column review text not null default 'ok'");
  for (const c of ["review_note", "reviewed_by", "reviewed_at"]) if (!noteCols.has(c)) d.exec(`alter table notes add column ${c} text`);
  // 对标原来有几张图（书签和链接抓取都会带）
  if (!noteCols.has("image_count")) d.exec("alter table notes add column image_count integer");
  // 正在给哪张选题单采集对标：书签采到的笔记自动挂上去
  const userCols = colsOf("users");
  for (const c of ["collect_ticket", "collect_at"]) if (!userCols.has(c)) d.exec(`alter table users add column ${c} text`);
  // 次图是从哪一页素材挑来的
  if (!colsOf("ticket_images").has("page_id")) d.exec("alter table ticket_images add column page_id text");
  // 考试自己的图片：以前照片只按城市放
  if (!colsOf("photos").has("exam_id")) d.exec("alter table photos add column exam_id text");
  if (!colsOf("photos").has("kind")) d.exec("alter table photos add column kind text not null default 'photo'");
  // 做好的图最早只有押题一种
  const docCols = colsOf("yati_docs");
  if (!docCols.has("kind")) d.exec("alter table yati_docs add column kind text not null default 'hand'");
  if (!docCols.has("type")) d.exec("alter table yati_docs add column type text not null default '押题'");
  // 新流程：spec 是这篇怎么组装的（样式、排版、三版内容、改过的字），其余几列单独存，方便查谁用过哪一种
  const ticketCols = colsOf("tickets");
  const more: Record<string, string> = { kind: "text", spec: "text", sty: "text", lay: "text", cov: "integer", thumb: "text" };
  for (const [c, t] of Object.entries(more)) if (!ticketCols.has(c)) d.exec(`alter table tickets add column ${c} ${t}`);
  // 资料是哪一科，空着就按名字认
  if (!colsOf("sources").has("subject")) d.exec("alter table sources add column subject text");
  // 省情、市情是哪里的
  if (!colsOf("sources").has("area")) d.exec("alter table sources add column area text");
  // 资料叫什么（公基、企业文化……自己起，空着按旧分类认），只给哪个考试用（空着是所有考试通用）
  if (!colsOf("sources").has("label")) d.exec("alter table sources add column label text");
  if (!colsOf("sources").has("exam_id")) d.exec("alter table sources add column exam_id text");
  // 哪几页是看图认出来的字
  if (!colsOf("sources").has("ocr")) d.exec("alter table sources add column ocr text");
  // ver 是用第几版读法读的，hash 认是不是同一个文件，file 是留着的原文件，swap 是要换掉哪一份旧的，past 是已经被换掉的（老笔记还在用，先不删）
  if (!colsOf("sources").has("ver")) d.exec("alter table sources add column ver integer not null default 0");
  if (!colsOf("sources").has("hash")) d.exec("alter table sources add column hash text");
  if (!colsOf("sources").has("file")) d.exec("alter table sources add column file text");
  if (!colsOf("sources").has("swap")) d.exec("alter table sources add column swap text");
  if (!colsOf("sources").has("past")) d.exec("alter table sources add column past integer not null default 0");
  // 已经收成了哪份卷子（这时 past 也是 1）；写 - 的是看过了，不是卷子
  if (!colsOf("sources").has("paper")) d.exec("alter table sources add column paper text");
  // 押题卷 yt、历年真题 zt，给哪个考试用
  const paperCols = colsOf("papers");
  if (!paperCols.has("kind")) d.exec("alter table papers add column kind text not null default 'yt'");
  if (!paperCols.has("exam_id")) d.exec("alter table papers add column exam_id text");
  if (!colsOf("tickets").has("imgs")) d.exec("alter table tickets add column imgs integer not null default 0");
  // 自动写的标题正文是按什么写的：类型|几张|第几批
  if (!colsOf("tickets").has("draft")) d.exec("alter table tickets add column draft text");
  // 考试在哪个城市，用来带出地标照片
  if (!colsOf("exams").has("city")) d.exec("alter table exams add column city text");
  // 考试归哪个类目。类目表是空的就建好常用的，旧考试按名字认一遍，认不出的先空着
  if (!colsOf("exams").has("cat_id")) d.exec("alter table exams add column cat_id text");
  if (!d.prepare("select 1 from cats limit 1").get()) {
    CATS.forEach(([id, name], i) => d.prepare("insert into cats (id, name, pos) values (?,?,?)").run(id, name, i));
    const cats = CATS.map(([id, name]) => ({ id, name }));
    for (const e of d.prepare("select id, name from exams where cat_id is null").all()) {
      const c = guessCat(String(e.name), cats);
      if (c) d.prepare("update exams set cat_id = ? where id = ?").run(c, String(e.id));
    }
  }
  // 视图每次启动重建，保证带上新字段
  d.exec("drop view if exists element_view;" + ELEMENT_VIEW);
  const cols = new Set(d.prepare("pragma table_info(exams)").all().map((r) => String(r.name)));
  const add: Record<string, string> = {
    stage: "text", // 当前阶段：如「笔试已结束，等出成绩」
    sources: "text", // AI 搜索考情时用到的来源（JSON）
    researched_at: "text",
    info: "text", // 结构化考情（时间线 / 科目 / 关键信息，JSON）
  };
  for (const [c, t] of Object.entries(add)) if (!cols.has(c)) d.exec(`alter table exams add column ${c} ${t}`);
}

/** 每天第一次启动时备份一份，保留 30 份 */
function backup(d: Database) {
  try {
    const today = new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD
    const file = path.join(BACKUP_DIR, `workbench-${today}.db`);
    if (fs.existsSync(file)) return;
    d.exec(`vacuum into '${file.replace(/'/g, "''")}'`);
    const old = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith(".db")).sort();
    old.slice(0, Math.max(0, old.length - 30)).forEach((f) => fs.rmSync(path.join(BACKUP_DIR, f)));
  } catch (e) {
    console.warn("自动备份失败：", e);
  }
}

export function db(): Database {
  if (!globalThis.__workbenchDb) globalThis.__workbenchDb = open();
  return globalThis.__workbenchDb;
}

export const newId = () => crypto.randomUUID();

export function all<T = Record<string, unknown>>(sql: string, ...params: Value[]): T[] {
  return db().prepare(sql).all(...params) as T[];
}
export function get<T = Record<string, unknown>>(sql: string, ...params: Value[]): T | undefined {
  return db().prepare(sql).get(...params) as T | undefined;
}
export function run(sql: string, ...params: Value[]) {
  return db().prepare(sql).run(...params);
}
/** 事务：中途出错整体回滚 */
export function tx<T>(fn: () => T): T {
  db().exec("begin");
  try {
    const r = fn();
    db().exec("commit");
    return r;
  } catch (e) {
    db().exec("rollback");
    throw e;
  }
}

export function parseJsonCol<T>(v: unknown, fallback: T): T {
  if (typeof v !== "string") return fallback;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}
