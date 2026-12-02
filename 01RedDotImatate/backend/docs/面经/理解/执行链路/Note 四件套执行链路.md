# Note 模块完整执行链路（七件套）

一次请求会穿过 7 个文件，各司其职：

| 文件 | 角色 | 前端类比 |
| --- | --- | --- |
| `NoteController.java`（controller） | 接 HTTP 请求、收参数、调 service、包 Result 返回 JSON | 路由入口 |
| `NotePublishForm.java`（form） | 前端传来的请求体，带校验注解 | `req.body` |
| `NoteServiceImpl.java`（service） | 业务逻辑：校验、组装、调 mapper、转 VO | composable / service |
| `NoteMapper.java`（mapper 接口） | 声明数据访问方法（不写 SQL） | 封装的 fetch 层 |
| `NoteMapper.xml` | 自定义方法的 SQL | 具体查库语句 |
| `Note.java`（domain 实体） | 数据库表 `tb_note` 对应的 Java 对象 | model |
| `NoteDetailVO` / `NotePublishVO`（vo） | 返回给前端的数据结构 | response 类型 |

两对绑定关系：

- `NoteMapper.java` ↔ `NoteMapper.xml`：靠 `namespace`（= 接口全限定名）+ `id`（= 方法名）对上。
- `Note.java` ↔ `tb_note` 表：靠 `@TableName("tb_note")` 对上。

## 完整链路

读（查询）：

```
前端 GET → Controller 收参 → Service.detail(noteId)
  → Mapper 执行 SELECT → 映射成实体 Note（SQL→Java）
  → Service 把 Note 转成 NoteDetailVO → Controller 包 Result 返回 JSON
```

写（插入/更新）：

```
前端 POST → Controller 收 Form → Service.publish(form)
  → 校验 + new Note() + set 字段 → Mapper.insert 生成 INSERT（Java→SQL）
  → 落库 → 返回 noteId → Controller 装进 VO 返回 JSON
```

---

## 三个「长得像」的对象怎么区分

`NotePublishForm`、`Note`、`NoteDetailVO` 都是一堆字段 + get/set，但方向和职责不同：

| 对象 | 方向 | 职责 | 特征 |
| --- | --- | --- | --- |
| Form | 前端 → 后端 | 接收入参 | 校验注解 `@NotNull` / `@Size` / `@Min` |
| 实体 `Note` | 数据库 ↔ Java | 表的一行 | 表注解 `@TableName` / `@TableId` / `@TableLogic` |
| VO | 后端 → 前端 | 拼前端要的字段 | `@Schema` 描述 + `@JsonFormat` 格式化 |

- Form 只装前端传的字段，不做业务。
- 实体只对应表结构。
- VO 只装「前端要的」，可以比表字段多（如 `images`、`topics`、`author`、`liked`）或少。

---

## 每个文件长什么样（真实代码）

### Controller（NoteController.java）

职责一句话：极薄，只做 **接参 → 调 service → 包 Result**，不做业务。

```java
@Tag(name = "笔记发布", description = "图文 / 视频笔记发布")   // 接口文档分组
@RestController                                              // 返回 JSON
@RequestMapping("/api/note")                                 // 路径前缀
@RequiredArgsConstructor                                    // 构造器注入
public class NoteController extends BaseController {
    private final NoteService noteService;                   // final → 被注入

    @Operation(summary = "发布笔记")
    @PostMapping
    public Result<NotePublishVO> publish(@RequestBody @Valid NotePublishForm form) {
        NotePublishVO vo = new NotePublishVO();
        vo.setNoteId(noteService.publish(form));
        return Result.success(vo);
    }

    @GetMapping("/{noteId}")
    public Result<NoteDetailVO> detail(@PathVariable Long noteId) {
        return Result.success(noteService.detail(noteId));
    }

    @DeleteMapping("/{noteId}")
    public Result<Void> delete(@PathVariable Long noteId) {
        noteService.delete(noteId);
        return Result.success();
    }
}
```

**类上的注解**：

| 注解 | 意思 |
| --- | --- |
| `@Tag(name, description)` | SpringDoc 接口文档：把这些接口归到【笔记发布】分组 |
| `@RestController` | = `@Controller` + `@ResponseBody`：返回值直接作为 JSON 响应体 |
| `@RequestMapping("/api/note")` | 给类下全部接口统一加路径前缀 |
| `@RequiredArgsConstructor` | Lombok：给所有 `final` 字段生成构造方法，做构造器注入 |

**`extends BaseController`**：惯例继承。NoteController 目前其实没用父类的 `getPage()` / `data()` / `request`，继承是「统一约定 + 预留」（分页留给列表类 Controller 用，详见 [[Controller 注解]]）。

**方法上的注解**：

| 注解 | 意思 |
| --- | --- |
| `@Operation(summary)` | 接口文档里这条接口的说明 |
| `@PostMapping` / `@GetMapping` / `@DeleteMapping` | HTTP 方法 + 子路径，和类前缀拼成完整地址 |
| `@RequestBody` | 把请求体 JSON 反序列化成 `NotePublishForm`（像前端的 `JSON.parse`） |
| `@Valid` / `@Validated` | 触发 Form 上的校验注解（`@NotNull` 等），不合法直接 400 |
| `@PathVariable` | 取 URL 里的 `{noteId}` |

**完整路径怎么拼**：类前缀 + 方法子路径。

- `@RequestMapping("/api/note")` + `@PostMapping` → `POST /api/note`
- `@RequestMapping("/api/note")` + `@GetMapping("/{noteId}")` → `GET /api/note/{noteId}`
- `@RequestMapping("/api/note")` + `@DeleteMapping("/{noteId}")` → `DELETE /api/note/{noteId}`

**四个方法各干嘛**：

| 方法 | HTTP | 入参 | 返回 | 干什么 |
| --- | --- | --- | --- | --- |
| `publish` | POST /api/note | `NotePublishForm`（body） | `Result<NotePublishVO>` | 发笔记，返回 noteId |
| `detail` | GET /api/note/{noteId} | `noteId`（URL） | `Result<NoteDetailVO>` | 查详情 |
| `updateVisibility` | POST /api/note/updateVisibility | `UpdateNoteVisibilityForm`（body） | `Result<Void>` | 改可见范围 |
| `delete` | DELETE /api/note/{noteId} | `noteId`（URL） | `Result<Void>` | 删笔记 |

**`Result<T>` 包装**：所有接口返回 `Result<T>`，前端拿到统一的 `{ code, data, message }` 结构。`Result.success(x)` = 成功 + 数据；`Result<Void>` = 成功但无返回数据。

### Form（NotePublishForm.java）

只装前端传来的字段，每个字段带校验注解，**不做业务逻辑**：

```java
@Data
public class NotePublishForm {
    @NotNull(message = "笔记类型不能为空")
    private Integer type;

    @Size(max = 20, message = "标题不能超过 20 字")
    private String title;

    @Min(value = 0, message = "可见范围不合法")
    @Max(value = 2, message = "可见范围不合法")
    private Integer visibility;

    // ...其余字段全是「前端传什么就装什么」
}
```

### VO（NoteDetailVO.java）

返回给前端，字段是「前端要的」，不是「表里有的」：

```java
@Data
public class NoteDetailVO {
    private Long noteId;
    private List<String> images;      // 表里没有，Service 从 note_media 查出来拼的
    private List<String> topics;      // 同上
    private NoteAuthorVO author;      // 同上
    private Boolean liked;            // 表里没有，Service 现查的
    private Boolean collected;

    @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss", timezone = "GMT+8")
    private LocalDateTime createTime; // 格式化时间
}
```

Service 的 `detail()` 干的就是「查实体 + 拼这些表里没有的字段，装进 VO」。

---

## 例子一：删除笔记（自定义方法，走 XML）

### 第 0 步：Controller 接请求

```java
@DeleteMapping("/{noteId}")
public Result<Void> delete(@PathVariable Long noteId) {
    noteService.delete(noteId);
    return Result.success();
}
```

前端 `DELETE /api/note/123` → `@PathVariable` 取出 `noteId = 123` → 调 `service.delete(123)` → 返回统一 Result。

### 第 1 步：Service 拿当前登录用户

```java
Long me = UserContext.get();
```

### 第 2 步：查笔记（BaseMapper 自带，不经过 XML）

```java
Note note = noteMapper.selectById(noteId);
```

- `selectById` 是 MyBatis-Plus 的 `BaseMapper<Note>` **自带方法**，SQL 不用手写。
- MyBatis-Plus 读 `Note.java` 的注解决定表：`@TableName("tb_note")`。
- `deleted` 字段有 `@TableLogic`，自动追加 `AND deleted = 0`（查不到已删的）。
- 查出的行 → 自动映射成 `Note` 对象：列 `author_id` → 字段 `authorId`（下划线转驼峰，SQL→Java，即 resultType 方向）。

### 第 3 步：业务校验

```java
if (note == null) throw new GlobalException("笔记不存在或已删除");
if (!Objects.equals(note.getAuthorId(), me)) throw new GlobalException("只能删除自己的笔记");
```

### 第 4 步：逻辑删除（自定义方法，走 XML，四件套在这串起来）

```java
noteMapper.logicDelete(noteId, LocalDateTime.now());
```

① **接口声明**（NoteMapper.java:20）：

```java
int logicDelete(@Param("noteId") Long noteId, @Param("deleteTime") LocalDateTime deleteTime);
```

`@Param("noteId")` / `@Param("deleteTime")` 给参数起名，XML 里才能引用。

② **MyBatis 找 SQL**：拿接口全限定名 `com.community.web.v1.note.mapper.NoteMapper` + 方法名 `logicDelete`，去 XML 匹配 `namespace` + `id`。

③ **XML 执行**（NoteMapper.xml:6）：

```xml
<update id="logicDelete">
    UPDATE tb_note
    SET deleted = 1, status = 2, delete_time = #{deleteTime}, update_time = update_time
    WHERE id = #{noteId} AND deleted = 0
</update>
```

- `#{noteId}` ← 接口的 `@Param("noteId")`；`#{deleteTime}` ← `@Param("deleteTime")`。
- 预编译成 `?` 再传值，防注入。
- 注意：手写 XML **不会自动加** `deleted = 0`，所以 WHERE 里手动写了 `AND deleted = 0`（对比第 2 步 BaseMapper 自动加）。

④ **返回**：`int` 是受影响行数，返回给 Service。

（第 5 步往后：删评论、点赞收藏明细保留 30 天等，属于别的 mapper，链路同理，这里不展开。）

---

## 例子二：发布笔记（BaseMapper 自带，不经过 XML）

### 第 0 步：Controller 接 Form

```java
@PostMapping
public Result<NotePublishVO> publish(@RequestBody @Valid NotePublishForm form) {
    NotePublishVO vo = new NotePublishVO();
    vo.setNoteId(noteService.publish(form));
    return Result.success(vo);
}
```

- 前端 `POST /api/note`，body 是 JSON。
- `@RequestBody` 把 JSON 反序列化成 `NotePublishForm`；`@Valid` 触发校验注解。
- `noteService.publish(form)` 返回 `noteId`，装进 `NotePublishVO` 返回。

### 第 1 步：Service 校验 + 组装实体

```java
Note note = new Note();
note.setAuthorId(userId);
note.setTitle(form.getTitle());
...
noteMapper.insert(note);   // BaseMapper 自带方法
```

- `insert` 也是 `BaseMapper<Note>` 自带方法。
- MyBatis-Plus 读 `Note` 对象的字段值 + 注解，自动生成 `INSERT INTO tb_note (...) VALUES (...)`。
- `createTime`（`@TableField(fill = FieldFill.INSERT)`）和 `updateTime`（`INSERT_UPDATE`）自动填充，不用手动 set。
- 方向是 **Java → SQL**，和查询的映射方向相反。
- 代码里的 `note.setAuthorId(...)`、`note.setTitle(...)` 这些 `setXxx` 方法**不是 Java 原生自带，是 Lombok 的 `@Data` 注解帮你自动生成的 get/set，源码里看不到，但编译之后 class 文件里有**（`Note.java` 第 24 行 `@Data`）。

### 第 2 步：返回 VO

```java
NotePublishVO vo = new NotePublishVO();
vo.setNoteId(noteService.publish(form));
return Result.success(vo);   // 前端拿到 { ..., data: { noteId: 123 } }
```

---

## 一句话总结

| 场景 | 走哪条路 | 例子 |
| --- | --- | --- |
| BaseMapper 自带方法 | MyBatis-Plus 读实体注解自动生成 SQL，**不经过 XML** | `insert`、`selectById`、`selectList`、`selectCount`、`update`、`delete` |
| 自定义方法 | `Service 调接口方法 → MyBatis 按 namespace+id 找 XML → 执行 SQL → 结果映射回实体` | `logicDelete`、`selectByIdIncludeDeleted`、`selectRecommendAuthorIds` |

- Controller 极薄：接参 → 调 service → 包 Result。
- Form 收前端入参（带校验注解），实体对应表，VO 拼前端出参——三个长得像，方向职责不同。
- `Note.java` 的注解负责：表名、主键、驼峰映射、逻辑删除、字段自动填充。
- `NoteMapper.xml` 只负责：自定义方法的 SQL。
- 手写 XML 时，`@TableLogic` 不会自动生效，`deleted` 条件要自己写。
