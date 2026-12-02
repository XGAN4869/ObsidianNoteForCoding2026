# MyBatis XML 标签

## Mapper 的功效（先记这条链）

Mapper 是给 Service 用的。分层（前端类比）：

| 后端 | 前端类比 | 干嘛的 |
| --- | --- | --- |
| Controller | 路由入口 | 接请求、收参数、返回 JSON |
| Form | `req.body` | 前端传来的参数 |
| Service / ServiceImpl | composable / service | 业务逻辑：校验、组装、调 mapper、转 VO |
| Mapper 接口 | 封装的 fetch 层 | 声明数据访问方法（不写 SQL 实现） |
| XML SQL | 实际查库语句 | 真正的 SELECT / INSERT |
| domain 实体 | model | 数据库表对应的 Java 对象 |
| VO | response 类型 | 返回给前端的数据结构 |

**读链路（查询）**：

```
前端 GET → Controller → Service.detail(noteId)
  → mapper.selectById() / 自定义方法 → 执行 SELECT
  → 数据库返回行 → 映射成实体对象（SQL→Java，resultType 干的）
  → Service 把实体转成 VO → Controller 返回 JSON
```

**写链路（插入/更新）**：

```
前端 POST → Controller 收 Form → Service.publish(form)
  → 校验 + new 实体() + set 字段
  → mapper.insert(实体) → 生成 INSERT（Java→SQL，@TableName/@TableId 注解干的）
  → 落库 → 返回主键
```

**映射分两套，方向相反**：

- 读：`resultType` / `resultMap` 把「SQL 查询结果 → Java 对象」。
- 写：`insert`/`update` 靠实体类上的 MyBatis-Plus 注解（`@TableName("tb_note")`、`@TableId`、`@TableField`）把「Java 对象 → SQL 列」，不走 resultMap。

所以「映射」在 MyBatis 语境里通常特指**读**方向。

**项目里调 mapper 的三种方式**：

1. BaseMapper 自带方法（MyBatis-Plus 给好，不写 SQL）：`insert`、`selectById`、`selectList`、`selectCount`、`update`、`delete`。
2. 自定义方法 + XML：`logicDelete`、`selectByIdIncludeDeleted`，SQL 写在 `NoteMapper.xml`。
3. `LambdaQueryWrapper` / `LambdaUpdateWrapper`：用 `Note::getId` 拼 WHERE/SET，不写字符串列名。

## `<mapper namespace>`

`namespace` 必须是 Mapper 接口的全限定名，把 XML 和接口绑在一起：

```xml
<mapper namespace="com.community.web.v1.note.mapper.NoteMapper">
```

## 四种语句标签

`<select>` / `<insert>` / `<update>` / `<delete>`，`id` 对方法名，`resultType` 决定查出的行映射成什么：

```xml
<select id="selectByIdIncludeDeleted" resultType="com.community.web.v1.note.domain.Note">
    SELECT * FROM tb_note WHERE id = #{noteId}
</select>
```

## `resultType`（本项目主力用法）

写实体类的**全限定名**，自动映射。因为项目是 MyBatis-Plus，开了「下划线转驼峰」：数据库 `author_id` 自动映射到 Java `authorId`，不用手写对应。

```xml
<select id="selectByIdIncludeDeleted" resultType="com.community.web.v1.note.domain.Note">
    SELECT * FROM tb_note WHERE id = #{noteId}
</select>
```

`SELECT *` 时 `*` 展开的列会自动按驼峰塞进 `Note` 对象。返回单个值用包装类型：

```xml
<select id="selectDeletedIdsByIds" resultType="java.lang.Long">
```

## `resultMap`（了解即可，本项目几乎不用）

只在「列名和 Java 字段名对不上」时才需要，手动逐列指定。**方向别搞反**：

```xml
<resultMap id="xxx" type="实体类全限定名">
    <id     property="Java字段" column="数据库列"/>
    <result property="Java字段" column="数据库列"/>
</resultMap>
```

- `column` ← 数据库列名，`property` ← Java 字段名。
- `<id>` 专指主键，其余用 `<result>`。
- 本项目列名本就一致 + 自动转驼峰，所以全用 `resultType`，几乎不写 `resultMap`。

## `WHERE` 与 `HAVING`：SELECT 别名不能用在同层 `WHERE`

热度查询里 `hotScore` 是 SELECT 中算出来的别名：

```xml
SELECT ..., <include refid="noteHotScore"/> AS hotScore
FROM tb_note n JOIN tb_user u ON u.id = n.author_id
WHERE ...
<if test="p.cursorHot != null">
    HAVING (
        hotScore &lt; #{p.cursorHot}
        OR (hotScore = #{p.cursorHot} AND n.id &lt; #{p.cursorId})
    )
</if>
```

因为 `hotScore` 是 SELECT 中计算出的别名，不能直接在同层 `WHERE` 中使用：

| 子句 | 执行时机 | 能否引用 `hotScore` |
| --- | --- | --- |
| `WHERE` | SELECT 之前 | ❌ 别名还不存在 |
| `HAVING` | SELECT 之后 | ✅ 可以 |
| `ORDER BY` | SELECT 之后 | ✅ 可以 |

所以游标条件用 `HAVING`，不能用 `WHERE`。`HAVING` 通常配 `GROUP BY`，但 MySQL 允许单独使用。

## `#{}` 参数占位符

预编译占位符，替换成 `?` 再传值，防 SQL 注入。

- 单个参数：名字随意，`#{noteId}` 直接拿到。
- 多个参数：必须用 `@Param("名字")` 起名，XML 里写 `#{名字}`：

```java
int logicDelete(@Param("noteId") Long noteId, @Param("deleteTime") LocalDateTime deleteTime);
```

```xml
<update id="logicDelete">
    UPDATE tb_note SET deleted = 1, delete_time = #{deleteTime}
    WHERE id = #{noteId} AND deleted = 0
</update>
```

- 传对象：`@Param("p") SearchParam p`，XML 里写 `#{p.keyword}`（走 `getKeyword()`）。

## `<foreach>` 拼 `IN`

```xml
<select id="selectDeletedIdsByIds" resultType="java.lang.Long">
    SELECT id FROM tb_note
    WHERE deleted = 1 AND id IN
    <foreach collection="noteIds" item="id" open="(" separator="," close=")">
        #{id}
    </foreach>
</select>
```

- `collection`：集合在方法里的名字（要 `@Param("noteIds")`）。
- `item`：每次循环的元素名。
- `open` / `separator` / `close`：拼出来的括号和逗号 → `IN (?, ?, ?)`。

对照：`${...}` 是字符串拼接，会原样拼进 SQL，**能注入，只在动态表名/列名时用**；值一律用 `#{}`。
