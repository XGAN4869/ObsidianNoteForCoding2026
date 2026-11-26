# Service 与 VO

以 `NoteService` / `NoteServiceImpl` / `NoteDetailVO` 为例。

## 写 Service 的思路（速记）

Service 分两个文件：**接口定契约，Impl 写实现**。Impl 干的就一件事：**查实体 → 转成 VO → 返回**。

```java
// ① 接口：声明「能做什么」（契约，没有方法体）
public interface NoteService {
    Long publish(NotePublishForm form);             // 增：只返回一个 id → Long
    NoteDetailVO detail(Long noteId);               // 查：要返回数据 → VO
    void updateVisibility(UpdateNoteVisibilityForm form);  // 改：不要数据 → void
    void delete(Long noteId);                       // 删：不要数据 → void
}

// ② 实现类：写「怎么做」
@Service
@RequiredArgsConstructor
public class NoteServiceImpl implements NoteService {
    private final NoteMapper noteMapper;            // 注入需要的 mapper

    @Override
    public NoteDetailVO detail(Long noteId) {
        Note note = noteMapper.selectById(noteId);  // 1. 查实体
        NoteDetailVO vo = new NoteDetailVO();       // 2. 新建 VO
        vo.setNoteId(note.getId());                 // 3. 字段逐个搬过去
        vo.setTitle(note.getTitle());
        return vo;                                  // 4. 返回 VO（不是实体）
    }
}
```

三句口诀：

1. 两个文件：接口只声明方法签名，`@Service` 的 Impl 写实现。
2. 返回类型定契约：要数据 → 返回 `VO`；只回一个 id → `Long`；不要数据 → `void`。
3. Impl 三件事：**查实体 → 转成 VO → 返回**，不把实体直接丢给前端。

---

## Service 接口 vs ServiceImpl

| 文件 | 是什么 | 内容 |
| --- | --- | --- |
| `NoteService`（接口） | 契约：这个模块**能做什么** | 4 个方法签名，没有方法体 |
| `NoteServiceImpl`（实现类） | 实现：**怎么做** | 真正的业务逻辑 |

为什么拆两个？Controller 只依赖接口（`private final NoteService noteService`），不关心具体实现。以后换实现，Controller 一行不用改。

## Service 方法签名 = 输出契约

| 方法 | 返回类型 | 说明 |
| --- | --- | --- |
| `publish(form)` | `Long` | 返回简单值 noteId，Controller 包成 VO |
| `detail(noteId)` | `NoteDetailVO` | Service 直接建好 VO 返回 |
| `updateVisibility(form)` | `void` | 无返回，前端只要成败 |
| `delete(noteId)` | `void` | 无返回，前端只要成败 |

规律：**要数据 → 返回 VO（或简单值）；不要数据 → void**。

## Service 内部：查实体 → 转 VO（以 detail 为例）

```java
public NoteDetailVO detail(Long noteId) {
    Note note = noteAccessService.loadReadable(noteId, me);   // 1. 查出实体
    NoteDetailVO vo = new NoteDetailVO();                     // 2. 新建 VO
    vo.setNoteId(note.getId());                               // 3. 字段逐个搬
    vo.setTitle(note.getTitle());
    ...
    vo.setImages(loadImages(note));     // 4. 实体没有的字段，另外查
    vo.setTopics(loadTopics(noteId));   //    同样，另外查
    vo.setAuthor(loadAuthor(...));      //    另外拼
    return vo;                          // 5. 返回 VO，不是实体
}
```

## 为什么 Service 不直接返回实体 Note，非要转 VO？

| 原因 | 例子 |
| --- | --- |
| **隔离内部字段** | 实体有 `deleted`、`deleteTime`、`status` 等内部字段，不该暴露给前端；VO 里没有它们 |
| **拼前端要的字段** | VO 有 `images`、`topics`、`author`、`liked`、`collected`，实体里没有 |
| **契约解耦** | 实体随**表结构**变，VO 随**前端需求**变，中间转一层互不影响 |

一句话：**实体 = 数据库行；VO = 前端要的。Service 负责在中间翻译。**

## Service 侧的注解

| 注解 | 来源 | 意思 |
| --- | --- | --- |
| `@Service` | Spring | 标记「这是 Service 实现类」，交给 Spring 管理，别处才能注入 |
| `@Override` | Java 原生 | 标记「这是实现接口的方法」，名字/签名必须和接口一致 |
| `@RequiredArgsConstructor` | Lombok | 给所有 `final` 字段生成构造器（构造器注入 mapper） |

（VO 侧的 `@Data` / `@Schema` / `@JsonFormat` 见 [[Jackson 序列化]]。）

## Result<VO> vs Result<Void>

- 要数据 → `Result<VO>`：前端拿 `data` 里的对象。
- 不要数据 → `Result<Void>`：前端拿 `{ code, message }`，`data` 为 null。

## 谁负责建 VO？

- 复杂 VO（`detail`）→ **Service 建**：要拼一堆表里没有的字段，逻辑重。
- 简单 VO（`publish` 的 `{ noteId }`）→ **Controller 顺手建**：就一个字段，Service 返回 `Long`，Controller `new` 一下包进去。
- 理想是都放 Service，但简单场景 Controller 建也常见。

---

相关：[[Controller 注解]]、[[Note 四件套执行链路]]、[[DTO 分类]]、[[Entity 与 Mapper]]、[[Jackson 序列化]]、[[LambdaQueryWrapper 与 Stream]]
