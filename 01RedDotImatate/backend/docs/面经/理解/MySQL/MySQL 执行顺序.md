# MySQL 执行顺序

> 一句话：**SQL 的书写顺序 ≠ 执行顺序。** 记住执行顺序，才知道别名、聚合、过滤条件为什么不能随便放。

## 1. 执行顺序

```mermaid
flowchart LR
    A["FROM / JOIN / ON<br/>取表、按条件关联"] --> B["WHERE<br/>逐行过滤"]
    B --> C["GROUP BY<br/>分组"]
    C --> D["HAVING<br/>过滤分组结果"]
    D --> E["SELECT<br/>选列 / 算表达式 / 起别名"]
    E --> F["DISTINCT<br/>去重"]
    F --> G["ORDER BY<br/>排序"]
    G --> H["LIMIT<br/>截取指定范围"]
```

| 阶段 | 作用 | 能用 SELECT 别名 | 能用聚合函数 |
| --- | --- | --- | --- |
| `FROM / JOIN / ON` | 从哪些表取数、按什么条件关联 | ❌ | ❌ |
| `WHERE` | 筛选**行** | ❌ | ❌ |
| `GROUP BY` | 按列分组 | ✅（MySQL 扩展） | ❌ |
| `HAVING` | 筛选**分组后的结果** | ✅（MySQL 扩展） | ✅ |
| `SELECT` | 决定返回哪些列、计算表达式、起别名 | — | ✅ |
| `DISTINCT` | 对 SELECT 结果去重 | — | — |
| `ORDER BY` | 排序 | ✅ | ✅ |
| `LIMIT` | 取指定范围 | ❌ | ❌ |

## 2. 三个关键点

### 2.1 WHERE 和 HAVING 的分工

| 子句 | 执行时机 | 过滤对象 | 聚合函数 |
| --- | --- | --- | --- |
| `WHERE` | 分组**之前** | 一行一行 | ❌ 不能写 `COUNT(*)` |
| `HAVING` | 分组**之后** | 一组一组 | ✅ 可以写 `COUNT(*) > 1` |

先 WHERE 把行筛少，再 GROUP BY，计算量更小；能写在 WHERE 的普通行条件，不要放到 HAVING。

### 2.2 SELECT 别名为什么能在 HAVING / ORDER BY 用

按上面的顺序，`HAVING` 在 `SELECT` 之前，理论上还“看不到别名”。但 **MySQL 做了扩展**：`HAVING`、`GROUP BY`、`ORDER BY` 可以引用 `SELECT` 里的别名，MySQL 解析时把别名替换回表达式。

| 写法 | MySQL 结果 |
| --- | --- |
| `SELECT id+1 AS y FROM tb_note HAVING y > 10` | ✅ 可以 |
| `SELECT id+1 AS y FROM tb_note WHERE y > 10` | ❌ `Unknown column 'y' in 'where clause'` |
| `SELECT id+1 AS y FROM tb_note ORDER BY y` | ✅ 可以 |

注意：HAVING 引用别名是 **MySQL 扩展**，PostgreSQL 等标准 SQL 会报错；而且过滤发生在 SELECT 之后，可能多算一些行。

### 2.3 DISTINCT 和 LIMIT 的位置

| 位置 | 含义 |
| --- | --- |
| `DISTINCT` 在 `SELECT` 之后 | 先选出列，再对结果去重 |
| `ORDER BY` 在 `DISTINCT` 之后 | 先去重，再排序 |
| `LIMIT` 在 `ORDER BY` 之后 | 先排序，再截取前 N 条 |

## 3. 本项目对照（SearchMapper.xml）

```sql
SELECT ..., CAST(...) AS hotScore
FROM tb_note n
JOIN tb_user u ON u.id = n.author_id
WHERE n.status = 1 AND n.deleted = 0 ...      -- 先筛行
HAVING hotScore < #{p.cursorHot}               -- 引用别名的扩展写法
ORDER BY hotScore DESC, n.id DESC              -- 再排序
LIMIT #{p.limit}                               -- 最后截取
```

| 写法 | 对应阶段 | 说明 |
| --- | --- | --- |
| `WHERE n.status = 1` | WHERE | 基础可见性过滤，越早越好 |
| `HAVING hotScore < ?` | HAVING | 想用别名 `hotScore`，WHERE 引用不到 |
| `ORDER BY hotScore` | ORDER BY | 排序用的也是 SELECT 别名 |
| `LIMIT ?` | LIMIT | 对排好序的候选集截取 |

**为什么这里选 HAVING**：游标比较的是 SELECT 里算出来的列别名 `hotScore`。同一层的 `WHERE` 无法直接引用它，而 MySQL 的 `HAVING` 支持引用 SELECT 别名，所以只能把条件放在 HAVING。代价是过滤时机偏后；如果想避开 HAVING，就得把整段热度表达式在 WHERE 里再写一遍，既重复又难维护。

相关笔记：[[Mysql 语句]]、[[SQL的IN操作符]]
