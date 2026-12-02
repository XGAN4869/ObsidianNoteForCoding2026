# MySQL 常用函数

## 速查表

| 函数 | 作用 | 例子 | 结果 |
| --- | --- | --- | --- |
| `CAST(值 AS 类型)` | 强制转换数据类型 | `CAST(123.456 AS DECIMAL(30,6))` | 转成指定小数格式，防止浮点精度乱掉 |
| `COALESCE(字段, 备选值)` | 第一个值为 `NULL` 就用后面的 | `COALESCE(like_count, 0)` | `null` → `0`，有值用原值 |
| `*` | 普通乘法 | `a * b` | 乘积 |
| `POWER(base, exp)` | 求次方 | `POWER(0.9, 2)` | `0.81` |
| `GREATEST(val1, val2)` | 取最大的一个 | `GREATEST(0, -5)` | `0` |
| `FLOOR(数字)` | 向下取整，砍掉小数 | `FLOOR(1.9)` / `FLOOR(2.999)` | `1` / `2` |
| `TIMESTAMPDIFF(单位, A, B)` | 算时间差，**B - A** | `TIMESTAMPDIFF(HOUR, create_time, rankTime)` | 间隔多少小时 |

## 逐个说明

### 1. `CAST(值 AS 类型)`

强制转换数据类型。把计算结果转成指定小数格式，防止浮点数精度乱掉。

```sql
CAST(123.456 AS DECIMAL(30,6))
```

### 2. `COALESCE(字段, 备选值)`

如果第一个值是 `NULL`，就用后面这个值。

```sql
COALESCE(like_count, 0)   -- 点赞数是 null → 当成 0
```

等价三元：

```java
like_count == null ? 0 : like_count
```

### 3. `*`

普通乘法运算符。

### 4. `POWER(base, exp)`

求次方，`POWER(a, b)` = a 的 b 次方。

```sql
POWER(0.9, 2)   -- 0.9 * 0.9 = 0.81
```

### 5. `GREATEST(val1, val2)`

取里面**最大的那一个**。

```sql
GREATEST(0, -5)   -- 0
```

用来防止天数算出负数（比如笔记发布时间比基准时间还靠后）。

### 6. `FLOOR(数字)`

**向下取整，直接砍掉小数部分。**

| 输入 | 输出 |
| --- | --- |
| `FLOOR(1.9)` | `1` |
| `FLOOR(2.999)` | `2` |

只拿【完整的整天】，不足 24 小时不算一天。

### 7. `TIMESTAMPDIFF(单位, 时间 A, 时间 B)`

算两个时间差，**B - A**。

```mermaid
flowchart LR
    A["时间 A<br/>create_time"] -->|"TIMESTAMPDIFF(HOUR, A, B)"| B["时间 B<br/>rankTime"]
    A -.->|"结果 = B - A"| R["间隔小时数"]
```

```sql
TIMESTAMPDIFF(HOUR, create_time, rankTime)   -- rankTime 减去 create_time
```
