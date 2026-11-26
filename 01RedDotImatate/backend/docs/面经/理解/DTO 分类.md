# DTO 分类：Form / Query / VO / Entity 怎么分

DTO（Data Transfer Object）是「跨层 / 跨端传数据的对象」的统称。按方向先分两类，再按用途起名：

```
DTO（大类）
├─ 入参 DTO（前端 → 后端）
│  ├─ XXXForm    JSON 请求体
│  └─ XXXQuery   分页 / 筛选条件
└─ 出参 DTO（后端 → 前端）
   └─ XXXVO      返回给前端展示的数据

Note → Entity（数据库实体，不属于 DTO）
```

四句口诀：

1. **接收 JSON 的叫 Form** —— `@RequestBody` 收的 body。
2. **分页查询条件叫 Query** —— 挂在 URL 上的 `?page=1&size=20&keyword=xx`。
3. **返回给前端的叫 VO** —— Controller 的返回类型。
4. **Entity 是数据库表的映射，不算 DTO** —— 只在后端内部流动，不直接给前端。

## 命名规则速查

| 后缀 | 方向 | 接收方式 | 本项目例子 | 装什么 |
| --- | --- | --- | --- | --- |
| `Form` | 入参 | `@RequestBody`（JSON） | `NotePublishForm`、`SendMessageForm`、`UpdateNoteVisibilityForm` | 提交 / 修改的数据 |
| `Query` | 入参 | `@RequestParam` / `@ModelAttribute`（URL 参数） | 本项目暂无独立类，用 `PageParam` + `@RequestParam` 代替 | 分页、筛选、搜索条件 |
| `VO` | 出参 | Controller 返回，Jackson 序列化 | `NoteDetailVO`、`NotePublishVO`、`FeedPageVO`、`MessagePageVO` | 前端要展示的字段 |
| `Entity` | 内部 | MyBatis-Plus 映射 `tb_xxx` 表 | `Note`、`Message`、`User` | 数据库行，不直接返回前端 |

## 代码对照

**Form：JSON body**

```java
// NoteController
@PostMapping
public Result<NotePublishVO> publish(@RequestBody @Valid NotePublishForm form) { ... }
```

`NotePublishForm` 里全是发布笔记需要的字段（`type`、`images`、`title`、`visibility`…），并带 `@NotNull` / `@Size` 等校验注解——**Form 负责「接住并校验前端提交的数据」**。

**Query：URL 参数 / 分页条件**

```java
// FollowController：分页条件走 query string
@GetMapping("/following")
public Result<PageResult<FollowUserVO>> following(@RequestParam(required = false) Long userId) {
    PageParam page = getPage();   // 从 ?page=&size= 读，BaseController 统一兜底
    return Result.success(followService.followList(userId, page.getCurrent(), page.getSize()));
}
```

本项目的 `PageParam` 可以理解成「简化版 Query」：只装了 `current` / `size`。如果筛选字段变多（`keyword`、`status`、时间范围…），就该建一个 `NoteQuery`，把分页 + 筛选条件一起装，而不是在 Controller 上挂一长串 `@RequestParam`。

**VO：返回给前端**

```java
@GetMapping("/{noteId}")
public Result<NoteDetailVO> detail(@PathVariable Long noteId) {
    return Result.success(noteService.detail(noteId));
}
```

**Entity：数据库行，不出后端**

```java
@Data
@TableName("tb_note")
public class Note implements Serializable {
    private Long id;
    private Long authorId;
    private Integer status;        // 1已发布 2已删除
    @TableLogic
    private Integer deleted;       // 逻辑删除
    private LocalDateTime deleteTime;
    ...
}
```

实体里有 `status`、`deleted`、`deleteTime`、`locationPoiId` 这些**内部字段**，`NoteDetailVO` 里一个都没有——这正是要转 VO 的原因。

## 同一份数据，三种对象的字段差异

以「笔记」为例：

| 对象 | 字段侧重 | 例子 |
| --- | --- | --- |
| `NotePublishForm`（入参） | 前端**提交**什么 | `type`、`images`、`coverUrl`、`title`、`topics`、`visibility` |
| `Note`（Entity） | 数据库**存**什么 | 入参字段 + `authorId`、`likeCount`、`status`、`deleted`、`deleteTime`、`createTime` |
| `NoteDetailVO`（出参） | 前端**展示**什么 | Entity 的公开字段 + `author`、`images`、`topics`、`liked`、`collected`（后四个 Entity 里没有） |

三者的字段**不是照抄**：

- Form 没有 `authorId`（服务端从登录态拿）、没有计数字段。
- Entity 有审计 / 逻辑删除字段，不能给前端。
- VO 有 `liked` / `collected` 这种「当前用户视角」的字段，数据库里根本没有。

## 包结构约定

本项目按业务模块分包，每类 DTO 各归各位：

```
note/
├─ controller/   NoteController
├─ service/      NoteService + impl/
├─ domain/       Note（Entity）
├─ form/         NotePublishForm、UpdateNoteVisibilityForm   ← 入参
└─ vo/           NoteDetailVO、NotePublishVO                 ← 出参
```

看到包名就知道方向：`form` 是进来的，`vo` 是出去的，`domain` 是贴数据库的。

---

相关：[[Service 与 VO]]、[[Entity 与 Mapper]]、[[Jackson 序列化]]
