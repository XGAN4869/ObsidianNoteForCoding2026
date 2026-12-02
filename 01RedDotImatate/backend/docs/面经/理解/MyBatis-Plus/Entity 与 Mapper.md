# Entity 与 Mapper

以 `Note` / `NoteMapper` / `NoteMediaMapper` 为例。

## Entity = 一张表的 Java 映射

用 `@TableName` 声明它对应哪张表，用 `BaseMapper<Entity>` 把它绑到 Mapper 上，一张表一个类。

### 放的位置

实体统一放在**业务模块下的 `domain` 包**：

```
src/main/java/com/community/web/v1/
├─ note/
│  ├─ domain/Note.java          @TableName("tb_note")
│  ├─ domain/NoteComment.java   @TableName("tb_note_comment")
│  ├─ mapper/NoteMapper.java    extends BaseMapper<Note>
│  └─ service/impl/NoteServiceImpl.java
├─ message/domain/Message.java   @TableName("tb_message")
├─ follow/domain/Follow.java     @TableName("tb_follow")
└─ login/domain/entity/User.java @TableName("tb_user")   ← 唯一多套一层 entity
```

**login 为什么是 `domain/entity`**：login 模块里已经有 `domain/dto`（`LoginRequest` 等入参），实体再放 `domain` 根下会和 dto 混在一起，所以单独开了 `domain/entity`。其他模块没有 dto 包，就直接 `domain/Xxx`。**历史命名不统一，不影响运行**。

### Entity 和 Mapper 怎么绑

`BaseMapper` 的**泛型**就是绑定关系：

```java
@Mapper
public interface NoteMapper extends BaseMapper<Note> {
    int logicDelete(@Param("noteId") Long noteId,
                    @Param("deleteTime") LocalDateTime deleteTime);   // 自定义 SQL
}
```

三者对上的关系：

| 配置 | 作用 |
| --- | --- |
| `BaseMapper<Note>` 的泛型 | 告诉 MyBatis-Plus：这个 Mapper 操作 `Note` |
| `@TableName("tb_note")` | 告诉 MyBatis-Plus：`Note` 对应 `tb_note` 表 |
| `mybatis-plus.mapper-locations=classpath:mapper/**/*.xml` | 自定义 SQL 的 XML 位置 |

### 一个 Entity 对应一张表（note 模块实例）

| Entity | 表 | 说明 |
| --- | --- | --- |
| `Note` | `tb_note` | 笔记主表 |
| `NoteComment` | `tb_note_comment` | 评论 |
| `NoteLike` | `tb_note_like` | 点赞 |
| `NoteCollect` | `tb_note_collect` | 收藏 |
| `NoteMedia` | `tb_note_media` | 笔记图片 / 视频素材 |
| `NoteTopic` | `tb_note_topic` | 笔记话题 |

规律：**类名去前缀转下划线 = 表名**（`NoteCommentLike` → `note_comment_like`，加全局 `tb_` 前缀）。

### Entity 上的常用注解

| 注解 | 作用 | 本项目例子 |
| --- | --- | --- |
| `@TableName("tb_note")` | 指定表名 | `Note`、`Message`、`User` |
| `@TableId(type = IdType.AUTO)` | 主键，数据库自增 | 各实体的 `id` |
| `@TableField(fill = FieldFill.INSERT)` | 插入时自动填充 | `Note.createTime` |
| `@TableField(fill = FieldFill.INSERT_UPDATE)` | 插入、更新都自动填充 | `Note.updateTime` |
| `@TableLogic` | 逻辑删除字段 | `Note.deleted` |

自动填充的实现是 `common/config/MyMetaObjectHandler`。

### 实体从哪来、到哪去

```
HTTP JSON ──► Form ──► Service ──► Mapper<Entity> ──► tb_xxx
                                      │
                                 Entity（查出来）
                                      │
                                      ▼
                                     VO ──► HTTP JSON
```

- **Controller 不碰 Entity**，它只认 Form / VO。
- **Entity 是 Service 和 Mapper 之间的交换物**。
- 前端永远看不到 Entity——所以 `deleted`、`deleteTime`、`status` 这些内部字段才安全。

### 纠正一个误解：Entity 不是「给 VO 运数据」的工具

**Entity = 数据库某一张表的一行**，只能装这张表里有的列。`NoteDetailVO` 里有些字段在 `Note` 里没有对应列，来源分三类：

| VO 字段 | 来源 | 为什么 Note 里没有 |
| --- | --- | --- |
| `images` | `tb_note_media` | 一篇笔记 N 张图，一行装不下 |
| `topics` | `tb_note_topic` | 一篇笔记 N 个话题，一行装不下 |
| `author.nickname` | `tb_user` | 作者信息在用户表 |
| `liked` / `collected` | 实时查 `tb_note_like` / `tb_note_collect` | 是「当前用户的状态」，不是笔记属性 |

判断方法：拿 VO 的字段去 `Note` 实体里找。有同名列 → 直接 `vo.setXxx(note.getXxx())`；没有 → 去别的表查或按当前用户算。

### 新增一张表的完整步骤

1. 写迁移脚本：`db/migration/Vxx__create_xxx.sql`
2. 建实体：`xxx/domain/Xxx.java` → `@Data` + `@TableName("tb_xxx")` + `@TableId`
3. 建 Mapper：`xxx/mapper/XxxMapper.java` → `@Mapper interface XxxMapper extends BaseMapper<Xxx>`
4. 有复杂 SQL → 加 `resources/mapper/XxxMapper.xml`
5. Service 注入 Mapper，查 Entity、转 VO
6. Controller 只暴露 Form 进、VO 出

## Mapper 接口为什么可以是空的

### Mapper 和 Entity 是绑定的

```java
@Mapper
public interface NoteMediaMapper extends BaseMapper<NoteMedia> {
    // 空的
}
```

`BaseMapper<NoteMedia>` 的泛型告诉 MyBatis 三件事：

| 问题 | 答案来自 |
| --- | --- |
| 查哪张表？ | `NoteMedia` 上的 `@TableName("tb_note_media")` |
| 每行结果装成什么？ | `NoteMedia` 对象 |
| 主键是哪个？ | `NoteMedia.id` 上的 `@TableId` |

所以 **Mapper 和 Entity 强绑定**，但**和 VO 无关**。Mapper 的入参 / 出参都是 Entity，它根本不知道 VO 的存在。

### ⭐ 精髓：Mapper 的入参与出参

> `Mapper` 中 `param` 是查询参数，`Row` 是查询结果的实体约束（类似 TS 的类型），查询结果是 `List<Row>`。

| 角色 | 类比 | 作用 |
| --- | --- | --- |
| `param` | 函数入参 | 装查询条件（keyword、me、cursor…） |
| `Row` | 返回类型 | 约束每一行有哪些列，即 `resultType` 指向的类 |
| `List<Row>` | 数组类型 | Mapper 方法的返回值 |

`BaseMapper<T>` 的出入参是 Entity；**自定义多表查询**不再是单表实体，而是 `param` 进、`List<Row>` 出，`resultType` 就是这里对「行」的类型约束。

### 为什么接口是空的

单表增删改查全在父接口 `BaseMapper<T>` 里，继承就有：

| 方法 | 作用 |
| --- | --- |
| `selectById(id)` | 按主键查一条 |
| `selectList(wrapper)` | 按条件查列表 |
| `selectCount(wrapper)` | 按条件计数 |
| `insert(entity)` | 插入 |
| `updateById(entity)` | 按主键更新 |
| `deleteById(id)` | 按主键删除 |
| `selectPage(page, wrapper)` | 分页查 |

MyBatis-Plus 启动时读实体注解，**自动生成这些 SQL**，所以空接口完全正常。

**只有默认 CRUD 不够时，才需要加方法：**

```java
// NoteLikeMapper：需要 INSERT IGNORE（唯一索引幂等）
int insertIgnore(@Param("noteId") Long noteId, @Param("userId") Long userId);

// NoteMapper：需要绕过 @TableLogic 查已删除笔记
Note selectByIdIncludeDeleted(@Param("noteId") Long noteId);
```

自定义 SQL 放两处：

- XML：`resources/mapper/NoteMapper.xml`（`namespace` = Mapper 全类名）
- 注解：`@Select` / `@Update`

**没有自定义 SQL 的 Mapper 就没有 XML**，比如 `NoteMediaMapper`、`NoteTopicMapper`。

### 一段代码的完整翻译

```java
noteMediaMapper.selectList(new LambdaQueryWrapper<NoteMedia>()
        .eq(NoteMedia::getNoteId, note.getId())     // WHERE note_id = ?
        .orderByAsc(NoteMedia::getSort))            // ORDER BY sort ASC
    .stream()
    .map(NoteMedia::getUrl)                          // NoteMedia → String(url)
    .toList();                                       // 收集成 List<String>
```

1. `LambdaQueryWrapper` 拼条件 → `WHERE note_id = 123 ORDER BY sort ASC`（详见 [[LambdaQueryWrapper 与 Stream]]）。
2. `selectList` 执行 SQL，每一行装成 `NoteMedia` 对象（下划线转驼峰）。
3. `stream().map(NoteMedia::getUrl).toList()` 把 `List<NoteMedia>` 抽成 `List<String>`。

最终返回 `["a.jpg", "b.jpg", "c.jpg"]`，交给 `vo.setImages(...)`。

### 三个盒子别搞混

```
tb_note_media（表）
      │  MyBatis 按列名填
      ▼
NoteMedia（Entity，一行一个对象，字段由表结构固定）
      │  Service 取需要的值 / 再查别的表 / 算当前用户状态
      ▼
NoteDetailVO（新建的另一个对象，字段由前端需求决定）
```

1. **MyBatis 只往 Entity 填表里有的列**，不会凭空加 `author`、`liked` 这种字段。
2. **Entity 不是「塞给」VO 的**。VO 是 Service `new` 出来的独立对象，Service 把值一个个 `set` 过去。

---

相关：[[DTO 分类]]、[[LambdaQueryWrapper 与 Stream]]、[[MyBatis XML 标签]]、[[Note 四件套执行链路]]
