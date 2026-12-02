# DTO 分类：Form / Query / VO / Entity / Row / Param 怎么分

DTO（Data Transfer Object）是「跨层 / 跨端传数据的对象」的统称。按方向先分两类，再按用途起名：

```
DTO（大类）
├─ 入参 DTO（前端 → 后端）
│  ├─ XXXForm    JSON 请求体
│  └─ XXXQuery   分页 / 筛选条件
├─ 出参 DTO（后端 → 前端）
│  └─ XXXVO      返回给前端展示的数据
└─ 内部对象（不属于 DTO）
   ├─ Entity     单表 1:1 映射（Note）
   ├─ Row        多表 / 计算查询的结果投影（SearchNoteRow）
   └─ Param      Service → Mapper 的查询条件（SearchParam）
```

六句口诀：

1. **接收 JSON 的叫 Form** —— `@RequestBody` 收的 body。
2. **分页查询条件叫 Query** —— 挂在 URL 上的 `?page=1&size=20&keyword=xx`。
3. **返回给前端的叫 VO** —— Controller 的返回类型。
4. **Entity 是数据库表的映射，不算 DTO** —— 只在后端内部流动，不直接给前端。
5. **SQL 查出来但不对应单表的叫 Row** —— 多表 JOIN / 部分列 / 计算字段的结果投影。
6. **Service 整理后交给 Mapper 的叫 Param** —— 不绑定前端请求，多来源条件拍平成一个对象。

## 命名规则速查

| 后缀 | 方向 | 接收方式 | 本项目例子 | 装什么 |
| --- | --- | --- | --- | --- |
| `Form` | 入参 | `@RequestBody`（JSON） | `NotePublishForm`、`SendMessageForm`、`UpdateNoteVisibilityForm` | 提交 / 修改的数据 |
| `Query` | 入参 | `@RequestParam` / `@ModelAttribute`（URL 参数） | `SearchQueryForm`；简单分页用 `PageParam` + `@RequestParam` | 分页、筛选、搜索条件 |
| `VO` | 出参 | Controller 返回，Jackson 序列化 | `NoteDetailVO`、`NotePublishVO`、`FeedPageVO`、`MessagePageVO` | 前端要展示的字段 |
| `Row` | 内部 | Mapper 自定义 SQL 接收结果集 | `SearchNoteRow`、`NotificationSenderRow` | 多表 JOIN / 部分列 / 计算字段的查询投影 |
| `Param` | 内部 | Service 调用 Mapper 时传入 | `SearchParam`、`PageParam` | 查询条件（权限、游标、计算后的参数） |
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

## 判断一个类该叫什么：三个维度 + 一张流程图

分类时别看名字，先看三个维度。混淆往往是因为把这三个维度混成了一个：

1. **方向**：进来（Form / Query）/ 出去（VO）/ 内部（Entity、Row、Param）
2. **数据来源**：SQL 结果集直接映射 / Service 在内存里 `new` 出来
3. **归属**：独立对象 / 只是某个对象的一部分

| 类 | 方向 | 数据来源 | 和表的关系 | 复用范围 |
| --- | --- | --- | --- | --- |
| `Note`（domain） | 内部 | MyBatis-Plus 单表映射 | **1:1 对应 `tb_note` 一行** | 全项目 |
| `SearchNoteRow` | 内部 | 自定义 SQL / 多表 JOIN 的结果集 | 不对应任何一张表，是「这次查询」的投影 | 只服务这次搜索查询 |
| `SearchParam` | 内部 | Service 组装 | 不映射表 | Service → Mapper |
| `SearchNoteVO` | 出参 | Service 组装 | 不映射表 | Controller 返回 |
| `Cover` / `Author` / `HighlightVO`（内部类） | 出参的一部分 | Service 在内存里 `new` | 不映射表 | 只有父 VO 用 |
| `NotePublishForm` | 入参 | 前端 JSON | 不映射表 | Controller 接收 |

### 决策流程

```
这个类是前端传进来的吗？
│
├─ 是 ──► Form（JSON body）/ Query（URL 参数）
│
└─ 不是
   │
   ├─ 它是直接由 SQL 结果集映射出来的吗？
   │  │
   │  ├─ 是 ──► 再问：字段和某张表的列一模一样吗？
   │  │        ├─ 一样（单表、全列）                    → Entity （例：Note）
   │  │        └─ 不一样（多表 JOIN / 部分列 / 算出来的） → Row    （例：SearchNoteRow）
   │  │
   │  └─ 不是
   │     │
   │     └─ 是 Java 代码 new 出来、set 进去的
   │        ├─ 交给 Mapper 当查询条件          → Param（例：SearchParam、PageParam）
   │        ├─ Controller 返回的顶层 JSON 对象 → 独立 VO 文件（例：SearchNoteVO、NoteDetailVO）
   │        └─ 只是某个 VO 里的一段结构        → 静态内部类（例：SearchNoteVO.Cover / Author / HighlightVO）
```

### Row 到底是什么

Row 是「中间产物」，但**「中间」不是它的定义特征**。真正的定义是：

> **由 SQL 结果集直接映射出来的对象，但形状不对应任何一张表。**

`SearchNoteRow` 的三个特征决定了它既不是 Entity 也不是 VO：

- **不是单表**：卡片字段可能来自 `tb_note` + 用户表 + 点赞表；
- **只取部分列**：没有 `videoUrl`、`status`、`deleted`、`location`——只取卡片展示需要的列；
- **有计算字段**：`hotScore` 不是表中的列，是 SQL 里算出来的。

所以 Row 和 Entity 是**平行关系**，不是「Entity → Row → VO」的必经链条：

- 普通单表 CRUD → 直接用 Entity；
- 多表 JOIN / 聚合 / 计算字段的查询 → 单独建 Row 接结果集。

而 `HighlightVO` 不是 Row：它是 Service 把字符串按关键词切开后在内存里构造的，从未经过 MyBatis 结果集。

### 内部静态类怎么判断

依据是**复用范围**和**有没有独立身份**：

- 只被一个 VO 使用、脱离父 VO 没有意义 → 内部静态类（`FeedCardVO.Cover`、`SearchNoteVO.HighlightVO`）；
- 被多个 VO 复用、是独立业务概念 → 独立文件（`NotificationSenderVO`、`NoteAuthorVO`）。

### 本项目的注意点

- `SearchNoteRow` 已从 `vo` 挪到 `search/row`，和 VO 分开；`notification/vo/NotificationSenderRow` 仍留在 `vo`。两种放法都见过，关键是别把 Row 当 VO 用。
- `SearchHighlightVO.java` 已删除，高亮片段统一用 `SearchNoteVO.HighlightVO`；以后多个 VO 复用时再抽成独立文件。
- `search/mapper/SearchMapper.java` 是 `SearchParam` 的前身，内容已复制到 `search/param/SearchParam`，旧文件应删除，避免两个条件对象并存。

## Param：Service → Mapper 的内部参数对象

`SearchQueryForm` 是**前端**传来的原始条件；`SearchParam` 是 Service 处理完后**交给 Mapper** 的条件。两者字段不同、职责不同。

### 字段是怎么推出来的：先写 SQL，再倒推

不要先想「需要哪些参数」，而是先写目标 SQL，再把每个 `#{}` / `<if>` 需要的值抄进 Param。顺序是：

**VO / Row（要返回什么）→ SQL（怎么查）→ Param（SQL 缺什么值）**

```xml
<select id="searchNotes" resultType="SearchNoteRow">
  SELECT ..., <hot_score 表达式> AS hot_score
  FROM tb_note n
  WHERE n.deleted = 0 AND n.status = 1
    AND (n.visibility = 0 OR n.author_id = #{me}
         <if test="mutualIds != null and mutualIds.size() > 0">
           OR (n.visibility = 2 AND n.author_id IN (...))
         </if>)
    <if test="blockedRelationIds != null and blockedRelationIds.size() > 0">
      AND n.author_id NOT IN (...)
    </if>
    <choose>
      <when test="fulltext">AND MATCH(n.title, n.content) AGAINST (#{keyword})</when>
      <otherwise>AND (n.title LIKE #{keywordLike} OR n.content LIKE #{keywordLike})</otherwise>
    </choose>
    <if test="cursorTime != null">AND (n.create_time, n.id) &lt; (#{cursorTime}, #{cursorId})</if>
    <if test="cursorHot != null">AND (hot_score, n.id) &lt; (#{cursorHot}, #{cursorId})</if>
  ORDER BY
    <choose>
      <when test="sort == 'hot'">hot_score DESC, id DESC</when>
      <otherwise>create_time DESC, id DESC</otherwise>
    </choose>
  LIMIT #{limit}
</select>
```

每个占位符对应一个字段：

| SQL 里缺的值 | 对应字段 | 说明 |
| --- | --- | --- |
| 全文关键词 | `keyword` | `MATCH ... AGAINST` 用 |
| LIKE 模式 | `keywordLike` | `%kw%`，Service 拼好并转义 |
| 走全文还是 LIKE | `fulltext` | `<choose>` 的开关 |
| 当前用户 | `me` | 自己的笔记可见、算 liked |
| 互关用户 | `mutualIds` | `visibility=2` 的白名单 |
| 拉黑用户 | `blockedRelationIds` | `NOT IN` 排除 |
| 最新游标 | `cursorTime`、`cursorId` | 前端 cursor 解码 |
| 最热游标 | `cursorHot`、`cursorId` | 同上 |
| 排序方式 | `sort` | ⚠ 当前 `SearchParam` 缺这个 |
| 条数 | `limit` | `size + 1` 判断 hasMore |
| 热度统计起点 | `rankTime` | 只有业务要求「只统计近 N 天」时才需要 |

三条校验规则：

1. **SQL 里用不到的值，不要放进 Param**（比如现在只有 LIKE、没接全文索引，就该删掉 `fulltext`）。
2. **每个 `<if>` / `<choose>` 都要有一个开关字段**，否则分支无法判断。
3. **第一页也要能判断排序**：`ORDER BY` 分支不能依赖游标字段（第一页游标为空），所以要显式传 `sort`。

### 值的三个来源

| 来源 | 回答的问题 | `SearchParam` 字段 | 谁填 |
| --- | --- | --- | --- |
| ① 前端传入 | 用户想查什么 | `keyword`；游标解码后的 `cursorTime` / `cursorId` / `cursorHot` | Controller 绑定 Form，Service 解码 |
| ② Service 计算 | 后端怎么执行 | `keywordLike`、`fulltext`、`rankTime`、`limit = size + 1` | Service |
| ③ 后端权限 | 当前用户能看什么 | `me`、`mutualIds`、`blockedRelationIds` | 登录态 + 关系数据 |

### 为什么拍平成一个对象，而不是按来源拆成三个？

1. **Mapper 不关心来源**：SQL 里只写 `#{keyword}`、`#{me}`，来源是 Service 构建时的事。拆成三个嵌套对象只会让 OGNL 变成 `#{frontend.keyword}`，没有收益。
2. **一组条件要一起传参**：参数超过 5~6 个后，`@Param` 平铺容易错位；收成一个对象，XML 直接按属性名取值。
3. **来源会交叉**：游标是前端给的，但 Service 要解码 / 校验；`keywordLike` 是 Service 从 `keyword` 派生的。强行按来源拆类反而绕。

但**字段顺序和注释要体现来源**，让人一眼看出哪些是外部输入、哪些是权限过滤——这才是「按三种来源组织」的正确落点，而不是拆成三个类。

### 项目里的三种传参写法

```java
// 1) 参数少（1~4 个）：直接 @Param
List<NotificationGroup> selectLikeCollectGroups(@Param("me") Long me,
                                               @Param("typeFilter") Integer typeFilter,
                                               @Param("cursor") long cursor,
                                               @Param("size") int size);

// 2) 参数多 / 动态 SQL：收进 Param（单个 POJO 不用 @Param）
List<SearchNoteRow> searchNotes(SearchParam param);

// 3) 通用分页小对象：PageParam（abs/param）
PageParam page = getPage();
```

```java
// Service 组装示意
SearchParam param = new SearchParam()
        .setKeyword(keyword)
        .setKeywordLike("%" + escapeLike(keyword) + "%")
        .setFulltext(useFulltext)
        .setMe(me)
        .setMutualIds(mutualIds)
        .setBlockedRelationIds(blockedIds)
        .setLimit(size + 1);
// 再按 sort 填充 cursor 三字段
```

> 注意：`SearchParam` 目前没有 `sort` 字段。第一页没有游标，SQL 无法从 cursor 字段推断该用哪种排序，需要在 Param 里补 `sort`（或 `hotRank` 布尔），或者额外作为 Mapper 方法参数传入。

## 包结构约定

本项目按业务模块分包，每类 DTO 各归各位：

```
note/
├─ controller/   NoteController
├─ service/      NoteService + impl/
├─ domain/       Note（Entity）
├─ form/         NotePublishForm、UpdateNoteVisibilityForm   ← 入参
└─ vo/           NoteDetailVO、NotePublishVO                 ← 出参

search/
├─ controller/   SearchHistoryController
├─ service/      SearchService + impl/
├─ mapper/       SearchNoteMapper（自定义 SQL，待实现）
├─ domain/       SearchHistory（Entity）
├─ form/         SearchQueryForm                              ← 前端入参
├─ param/        SearchParam                                  ← Service → Mapper
├─ row/          SearchNoteRow                                ← 查询投影
└─ vo/           SearchNoteVO、SearchPageVO                    ← 出参
```

看到包名就知道方向：`form` 是进来的，`vo` 是出去的，`domain` 是贴数据库的，`param` 是 Service 交给 Mapper 的，`row` 是 Mapper 查回来的。

Row 的放法不统一：`search/row/SearchNoteRow` 单独放了 `row` 包，`notification/vo/NotificationSenderRow` 还留在 `vo`。两种都能用，关键是**别把 Row 当 VO 返回给前端**。

---

相关：[[Service 与 VO]]、[[Entity 与 Mapper]]、[[Jackson 序列化]]
