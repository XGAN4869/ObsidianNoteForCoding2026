# LambdaQueryWrapper 与 Stream

> 参考：[MyBatis-Plus 速查表 · Lambda 方式](https://docs.freetools.me/docs/mybatis-plus/cheatsheet/#lambda-%E6%96%B9%E5%BC%8F)

## 速记：Lambda 表达式避免字段名硬编码

核心：**用方法引用（`User::getName`）指定字段，而不是手写字符串 `"name"`**。字段改名时编译就报错，不会运行期才炸。

```java
// 使用 Lambda 表达式，避免字段名硬编码
LambdaQueryWrapper<User> wrapper = new LambdaQueryWrapper<>();
wrapper.eq(User::getName, "张三")
       .gt(User::getAge, 20)
       .like(User::getEmail, "example")
       .orderByDesc(User::getCreateTime);
```

常用方法（`条件构造器方法(实体::getter, 值)`）：

| 方法 | SQL | 例子 |
| --- | --- | --- |
| `eq` | `=` | `.eq(User::getName, "张三")` |
| `ne` | `<>` | `.ne(User::getStatus, 2)` |
| `gt` / `ge` | `>` / `>=` | `.gt(User::getAge, 20)` |
| `lt` / `le` | `<` / `<=` | `.le(User::getAge, 60)` |
| `like` | `LIKE '%x%'` | `.like(User::getName, "张")` |
| `in` | `IN (...)` | `.in(User::getId, ids)` |
| `between` | `BETWEEN a AND b` | `.between(User::getAge, 18, 30)` |
| `isNull` / `isNotNull` | `IS NULL` / `IS NOT NULL` | `.isNull(User::getDeletedAt)` |
| `orderByAsc` / `orderByDesc` | `ORDER BY x ASC/DESC` | `.orderByDesc(User::getCreateTime)` |

**条件参数**：第一个参数传 `boolean`，为 `false` 时该条件不拼（适合动态筛选）：

```java
wrapper.eq(name != null, User::getName, name)
       .ge(minAge != null, User::getAge, minAge)
       .le(maxAge != null, User::getAge, maxAge);
```

**链式查询（IService 上）**：不 new wrapper，直接 `service.lambdaQuery()`：

```java
List<User> users = userService.lambdaQuery()
    .eq(User::getAge, 25)
    .like(User::getName, "张")
    .list();
```

---

以 `loadImages(note)` 为例：

```java
return noteMediaMapper.selectList(new LambdaQueryWrapper<NoteMedia>()
                .eq(NoteMedia::getNoteId, note.getId())
                .orderByAsc(NoteMedia::getSort))
        .stream()
        .map(NoteMedia::getUrl)
        .toList();
```

## 整体：这段在干嘛

查「这条笔记的所有图片 URL，按 sort 升序」。前端等价：

```ts
const images = noteMediaList
  .filter(m => m.noteId === note.id)   // .eq(NoteMedia::getNoteId, note.getId())
  .sort((a, b) => a.sort - b.sort)     // .orderByAsc(NoteMedia::getSort)
  .map(m => m.url)                     // .map(NoteMedia::getUrl)
```

## LambdaQueryWrapper 是啥

MyBatis-Plus 的「**查询条件构造器**」——用代码拼 WHERE / ORDER BY 的工具对象。`<NoteMedia>` 泛型 = 拼的是 `note_media` 表（NoteMedia 实体）的条件。

**不是「从实体上传的」，是「引用实体类，用它的字段当列名」**——后面 `.eq(NoteMedia::getNoteId, ...)` 需要靠 getter 反推出列名 `note_id`。

## `.eq()` 里为什么是两个实体：一个是「列名」，一个是「值」

```java
.eq(NoteMedia::getNoteId, note.getId())
//   ↑ 列名（哪个列）       ↑ 值（等于多少）
```

| 写法 | 角色 | 来源 |
| --- | --- | --- |
| `NoteMedia::getNoteId` | 列名：`note_media` 表的 `note_id` 列 | 要查的表对应的实体 |
| `note.getId()` | 值：当前这条笔记的 ID | 方法参数里的 Note 对象 |

翻译成人话：`WHERE note_media.note_id = 当前笔记的id`。列名和值来自两个实体，因为这是**跨表关联**（查图片表，条件是笔记的 id）。

## 老写法 vs Lambda 写法

```java
// 老写法：手写字符串，字段改名/写错都不会报错
new QueryWrapper<NoteMedia>().eq("note_id", note.getId())

// Lambda 写法：用方法引用，字段改名编译就报错
new LambdaQueryWrapper<NoteMedia>().eq(NoteMedia::getNoteId, note.getId())
```

`NoteMedia::getNoteId` 是 Java **方法引用**（= `m -> m.getNoteId()`）。MyBatis-Plus 靠 getter 名字反推出列名 `note_id`（驼峰转下划线的逆过程）。

## Stream 流式处理 List/Set 集合元素

```java
.stream()                        // List 变流
.map(NoteMedia::getUrl)          // 每个 NoteMedia 调 getUrl()，拿返回值
.toList();                       // 收集成 List<String>
```

### mock：每一步的数据长什么样

假设 `note.getId() = 1001`，`tb_note_media` 里有 3 行，`selectList` 查出来是：

| id | note_id | url | sort | create_time |
| --- | --- | --- | --- | --- |
| 1 | 1001 | `https://cdn.example.com/a.jpg` | 0 | 2026-11-27 10:00:01 |
| 2 | 1001 | `https://cdn.example.com/b.jpg` | 1 | 2026-11-27 10:00:02 |
| 3 | 1001 | `https://cdn.example.com/c.jpg` | 2 | 2026-11-27 10:00:03 |

**第 1 步：`selectList` 返回 `List<NoteMedia>`（3 个对象，一行一个）**

```java
List<NoteMedia> mediaList = [
    NoteMedia { id=1, noteId=1001, url="https://cdn.example.com/a.jpg", sort=0, createTime=2026-11-27 10:00:01 },
    NoteMedia { id=2, noteId=1001, url="https://cdn.example.com/b.jpg", sort=1, createTime=2026-11-27 10:00:02 },
    NoteMedia { id=3, noteId=1001, url="https://cdn.example.com/c.jpg", sort=2, createTime=2026-11-27 10:00:03 }
]
```

**第 2 步：`.stream()`（只是换个容器，数据不变）**

```java
Stream<NoteMedia> = 元素依次流过：NoteMedia(1) → NoteMedia(2) → NoteMedia(3)
```

`stream()` 不做任何转换，只是把 `List` 变成可以链式操作的「流」。

**第 3 步：`.map(NoteMedia::getUrl)`（每个对象 → 它的 url）**

| 流进来的元素 | 调用 | 流出去的元素 |
| --- | --- | --- |
| `NoteMedia{id=1, url="...a.jpg", sort=0}` | `getUrl()` | `"https://cdn.example.com/a.jpg"` |
| `NoteMedia{id=2, url="...b.jpg", sort=1}` | `getUrl()` | `"https://cdn.example.com/b.jpg"` |
| `NoteMedia{id=3, url="...c.jpg", sort=2}` | `getUrl()` | `"https://cdn.example.com/c.jpg"` |

```java
Stream<String> = "https://cdn.example.com/a.jpg" → "https://cdn.example.com/b.jpg" → "https://cdn.example.com/c.jpg"
```

**第 4 步：`.toList()`（收集成 `List<String>`）**

```java
List<String> images = [
    "https://cdn.example.com/a.jpg",
    "https://cdn.example.com/b.jpg",
    "https://cdn.example.com/c.jpg"
]
```

**整条流水线**

```
List<NoteMedia>                    Stream<NoteMedia>        Stream<String>                    List<String>
┌────────────────────────┐         ┌───────────┐            ┌──────────────┐          ┌──────────────┐
│ NoteMedia{id=1, a.jpg} │         │   id=1    │  getUrl()  │   "...a.jpg" │          │   "...a.jpg" │
│ NoteMedia{id=2, b.jpg} │  ────►  │   id=2    │  ────────► │   "...b.jpg" │  ──────► │   "...b.jpg" │
│ NoteMedia{id=3, c.jpg} │         │   id=3    │            │   "...c.jpg" │          │   "...c.jpg" │
└────────────────────────┘         └───────────┘            └──────────────┘          └──────────────┘
       selectList                     stream()                 map()                      toList()
```

**关键点**

- `map` 是**一对一**：3 个 `NoteMedia` 变成 3 个 `String`，数量不变。
- 除了 `url`，`id`、`sort`、`createTime` 全被丢掉——因为 `map` 的返回值只有 `url`。
- 顺序就是 SQL 里 `ORDER BY sort ASC` 决定的：`a → b → c`。
- 如果笔记没有图片，`mediaList` 是空列表，最终 `images = []`，不会报错。

## 关键区别：同样的 `::`，一个执行、一个不执行

| 写法 | 行为 |
| --- | --- |
| `stream.map(NoteMedia::getUrl)` | **执行 getUrl()，拿返回值** |
| `LambdaQueryWrapper.eq(NoteMedia::getNoteId, val)` | **不执行方法，解析方法名转数据库列名** |

都是方法引用 `类::方法`，但：

- Stream 的 `map` 把它当「**函数**」——真的调 `getUrl()` 取每行的 url。
- LambdaQueryWrapper 的 `eq` 把它当「**列名**」——不调 `getNoteId()`，只把方法名解析成列名 `note_id`。

一句话：**Stream 是「跑代码」，LambdaQueryWrapper 是「写 SQL」。**

---

相关：[[Entity 与 Mapper]]、[[MyBatis XML 标签]]
