# MP 与手写 XML：Entity、Row、Lambda 的关系

> 一句话：**MP 的 `BaseMapper` + Lambda 只服务「单表实体」；多表 JOIN 是手写 SQL（XML）的地盘。两者不是替代关系，是分工。**

对照代码：

- `SearchServiceImpl#notes` / `likedNoteIds`
- `SearchMapper.xml`（`noteVisibility` / `noteHotScore` / `searchNotesHot`）
- `NoteLikeMapper extends BaseMapper<NoteLike>`

---

## 1. 先分清两种「映射」

| 概念 | 回答的问题 | 谁在用 | 依赖什么 |
| --- | --- | --- | --- |
| 表映射 | 这个类 ↔ 哪张表、哪个字段 ↔ 哪一列 | **MP 生成 SQL** 时 | `@TableName` / `@TableId` / `@TableField` |
| 结果映射 | 结果集的一行 ↔ 对象的属性 | **MyBatis 执行完 SQL** 后 | `resultType`（按列名/别名）或 `resultMap`（显式） |

关键：`@TableName` 这些注解只喂给 MP 的 `TableInfo`。**手写 XML 时 MyBatis 不会读它们。**

```mermaid
flowchart LR
    subgraph MP 自动挡
        A["@TableName / @TableField"] --> B["TableInfo"]
        B --> C["BaseMapper / LambdaQueryWrapper 生成 SQL"]
        B --> D["MP 结果映射"]
    end
    subgraph XML 手动挡
        E["手写 SQL（FROM / JOIN 自己写）"] --> F["resultType / resultMap"]
        F --> G["按列名 / 别名映射到 POJO"]
    end
```

---

## 2. 为什么 `NoteLike` 能直接 `selectList(new LambdaQueryWrapper<...>)`？

两个前提缺一不可：

| 前提 | 本项目的证据 |
| --- | --- |
| 它是「一张表」的实体 | `@TableName("tb_note_like")` |
| Mapper 继承 `BaseMapper<T>` | `NoteLikeMapper extends BaseMapper<NoteLike>` |

```java
return noteLikeMapper.selectList(
        new LambdaQueryWrapper<NoteLike>()
                .select(NoteLike::getNoteId)
                .eq(NoteLike::getUserId, userId)
                .in(NoteLike::getNoteId, noteIds))
        .stream()
        .map(NoteLike::getNoteId)
        .collect(Collectors.toSet());
```

MP 能自己拼出：

```sql
SELECT note_id
FROM tb_note_like
WHERE user_id = ? AND note_id IN (?, ?, ...)
```

| 机制 | 说明 |
| --- | --- |
| 表名 | 来自 `@TableName` |
| 列名 | 字段名 → 下划线（`noteId` → `note_id`） |
| `NoteLike::getNoteId` | 不是真调 getter，而是序列化 Lambda 反推属性名 → 列名，有编译期校验 |

> 能这么写的前提只有一个：**一个实体 ↔ 一张表**。

---

## 3. 为什么 `SearchNoteRow` 没注解，也能接收 XML 结果？

`resultType` 只做**结果映射**，和表没有任何绑定：

| XML 里的写法 | 作用 |
| --- | --- |
| `resultType="...SearchNoteRow"` | 结果集每一行 → 一个 `SearchNoteRow`，列名/别名 ↔ 属性名 |
| `FROM tb_note n JOIN tb_user u ...` | 必须手写：MyBatis 不知道也不负责「要 JOIN 哪些表」 |

所以多表结果可以自由地：

| `SearchNoteRow` 的特点 | 例子 |
| --- | --- |
| 部分列 | 不查 `n.content` 以外的冗余字段 |
| 跨表字段 | `u.nickname AS authorNickname` |
| 计算字段 | `CAST(...) AS hotScore` |
| 重名列改名 | `n.cover_url AS coverUrl` |

项目开了 `mybatis-plus.configuration.auto-mapping-behavior=full`，且 XML 里都写了 `AS` 别名，所以列名和属性名能对上。

```mermaid
flowchart LR
    A[("tb_note")] --> C["SearchNoteRow"]
    B[("tb_user")] --> C
    C -->|"toNoteVO()"| D["SearchNoteVO"]
    C -. "resultType 按列名 / 别名自动映射" .-> C
```

---

## 4. 那直接用 domain，是不是就不用手写关联了？

**问题不在 domain vs row，而在单表 vs 多表。**

| 场景 | 用 domain 能省事吗 | 写法 |
| --- | --- | --- |
| 单表查询 | ✅ 能 | `BaseMapper` + Wrapper，连 `FROM` 都自动生成 |
| 多表 JOIN | ❌ 不能 | MP 的 `BaseMapper` 不会自动生成 JOIN，SQL 还是得手写 |
| 多表 + 计算字段 / 重名列 | ❌ 更别扭 | 用 domain 还得写 `resultMap` 或大量 `AS` 迁就 |

```mermaid
flowchart TD
    A["要查询的数据"] --> B{"只涉及一张表？"}
    B -- "是" --> C["Entity + BaseMapper + LambdaQueryWrapper"]
    B -- "否" --> D{"需要 JOIN / 计算字段？"}
    D -- "是" --> E["XML 手写 SQL + Row/DTO + resultType"]
    D -- "否" --> C
    E --> F{"想用 lambda 写 join？"}
    F -- "是" --> G["mybatis-plus-join（MPJ）扩展"]
    F -- "否" --> E
```

`@TableName` 只在 **MP 生成 SQL** 时生效；在 XML 里就算用实体当 `resultType`，注解也不参与映射，只看列名 ↔ 属性名。

---

## 5. 用 Row 做多表查询，Lambda 还能用吗？

| 写法 | 能不能用 | 原因 |
| --- | --- | --- |
| `LambdaQueryWrapper<SearchNoteRow>` | ❌ | Row 没有表/列映射，MP 不知道 `SearchNoteRow::getTitle` 是哪张表哪一列 |
| `LambdaQueryWrapper<NoteLike>` | ✅ | 单表实体，天生适配 |
| `MPJLambdaWrapper` | ✅（需额外依赖） | 专门为 JOIN 设计的扩展 |

MPJ 示例（本项目目前**没有**引入，仅作对照）：

```java
new MPJLambdaWrapper<SearchNoteRow>()
        .selectAll(Note.class)
        .selectAs(User::getNickname, SearchNoteRow::getAuthorNickname)
        .leftJoin(User.class, User::getId, Note::getAuthorId)
        .eq(Note::getStatus, 1);
```

推荐分工：

| 场景 | 推荐写法 |
| --- | --- |
| 单表 CRUD / 条件查询 | `BaseMapper` + `LambdaQueryWrapper` |
| 多表 JOIN / 计算字段 / 聚合排序 | XML 手写 SQL + `resultType` / `resultMap` |
| 想 lambda 写 join | `mybatis-plus-join`（MPJ） |
| 跨表补一小块数据（如本页点赞状态） | 拆成**单表批量查询**再在 Java 合并（`likedNoteIds` 的做法） |

> `likedNoteIds` 单独查 `tb_note_like`、再用 `Set<Long>` 合并，避免把点赞表 JOIN 进主查询造成行放大 / 去重，是合理设计。

---

## 6. 基础知识补充：MP、LambdaWrapper 与注解

### 6.1 术语

| 概念 | 说明 |
| --- | --- |
| **MP** | MyBatis-Plus，MyBatis 的**增强工具**，不是替代品；底层仍然是 MyBatis 的 `SqlSession` / `Executor` |
| `BaseMapper<T>` | MP 提供的单表 CRUD 接口：`selectList` / `selectById` / `insert` / `update` / `delete` |
| `LambdaQueryWrapper` | MP 的查询构造器，用方法引用（`NoteLike::getNoteId`）代替字符串列名 |
| `QueryWrapper` | 同上的字符串版本：`.eq("note_id", id)`，容易手滑写错 |

### 6.2 你总结的那句话（保留）

> - MP 注解（`@TableField`、`@TableName`）：**MP 自动生成 SQL、自动结果映射时生效**（LambdaWrapper、BaseMapper 都走这套）
> - 手写 XML：脱离 MP 的自动映射逻辑，注解无效，只靠列名和属性名匹配。

### 6.3 再补充三点

| # | 补充 | 本项目例子 |
| --- | --- | --- |
| 1 | `@TableLogic`、`@TableField(fill=...)`、`@Version` 也只在 **MP 生成的 SQL** 里生效 | `Note` 的 `deleted` 有 `@TableLogic`，但 XML 不会自动加过滤，所以 `noteVisibility` 手动写了 `n.deleted = 0 AND u.deleted = 0` |
| 2 | MP 的「结果映射」本质仍是 MyBatis 映射，只是列名来自 `TableInfo`；XML 的 `resultType` 走 MyBatis 自己的自动映射，两者互不相干 | `SearchNoteRow` 根本没有 `TableInfo` |
| 3 | MP 的**插件**（分页、乐观锁）是 MyBatis 拦截器，对 XML 语句也生效；但「写进 SQL 的条件」（逻辑删除、字段填充）不会 | 分页插件能拦 XML，`@TableLogic` 不会帮你补条件 |

### 6.4 注解在手写 XML 中的生效情况

| 注解 | MP 生成 SQL 时 | 手写 XML 时 |
| --- | --- | --- |
| `@TableName` | 决定 `FROM` 哪张表 | 无效（`FROM` 自己写） |
| `@TableId` | 主键策略 | 无效 |
| `@TableField` | 列名映射 / 自动填充 / `select=false` | 无效 |
| `@TableLogic` | 自动追加 `deleted = 0` | 无效（自己写） |
| `@Version` | 乐观锁 | 无效 |

---

## 7. 本项目对照

| 场景 | 代码位置 | 写法 | 为什么 |
| --- | --- | --- | --- |
| 搜索主查询（note + user + hotScore） | `SearchMapper.xml#searchNotesHot` | XML + `resultType` Row | 多表 JOIN + 计算字段 |
| 最新排序搜索 | `SearchMapper.xml#searchNotesLatest` | XML + `resultType` Row | 同表 + 全文 / LIKE 分支 |
| 本页点赞状态 | `SearchServiceImpl#likedNoteIds` | `BaseMapper` + `LambdaQueryWrapper` | 单表 `tb_note_like`，批量 `IN` |
| 笔记单表 CRUD | `NoteMapper` | `BaseMapper` | 单表 |
| 逻辑删除过滤 | `SearchMapper.xml#noteVisibility` | 手写 `n.deleted = 0` | XML 不认 `@TableLogic` |

---

## 注意 / 坑

| 坑 | 说明 |
| --- | --- |
| 列名对不上 | `resultType` 靠列名/别名匹配，多表同名列、下划线列必须 `AS` 改名 |
| `CAST` 后不能有空白 | MySQL 里 `CAST(` 必须紧挨着；`CAST (` 或换行会被当成调用存储函数 `CAST` |
| Row 不能用普通 LambdaWrapper | `LambdaQueryWrapper<SearchNoteRow>` 没有表信息，生成不了 SQL |
| 游客分支 | `userId == null` 时 `likedNoteIds` 直接返回 `Set.of()`，不查库 |

相关笔记：[[DTO 分类]]、[[Entity 与 Mapper]]、[[LambdaQueryWrapper 与 Stream]]、[[MyBatis XML 标签]]、[[SQL的IN操作符]]
