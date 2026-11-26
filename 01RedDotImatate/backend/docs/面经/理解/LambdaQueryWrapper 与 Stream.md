# LambdaQueryWrapper 与 Stream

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
