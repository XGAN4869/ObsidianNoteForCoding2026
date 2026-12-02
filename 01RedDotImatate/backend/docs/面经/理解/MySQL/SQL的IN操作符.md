# SQL 的 IN 操作符

## `IN (值列表)`

```sql
n.author_id IN (1001, 1002, 1003)
```

含义：`n.author_id` 的值，**等于括号里任意一个，就满足条件**。

等价于：

```sql
n.author_id = 1001 OR n.author_id = 1002 OR n.author_id = 1003
```

- `NOT IN (...)` 反过来：值不等于括号里的任何一个，才满足。
- 括号里不一定是常量，也可以是子查询：`author_id IN (SELECT id FROM ...)`。
- `NULL` 的坑：`author_id` 为 `NULL` 时，`IN` 的结果是 `UNKNOWN`，不会被匹配；`NOT IN` 的列表里只要有一个 `NULL`，整体就查不出任何行，需要配合 `IS NOT NULL` 使用。
