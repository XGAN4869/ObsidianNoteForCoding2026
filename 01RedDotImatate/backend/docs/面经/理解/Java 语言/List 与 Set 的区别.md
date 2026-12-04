# List 与 Set 的区别

> 一句话：**List 管顺序和下标，Set 管去重和存在性判断。**

## 核心差异

| 维度 | List | Set |
| --- | --- | --- |
| 顺序 | 有序（按插入 / 索引） | `HashSet` 无序；`LinkedHashSet` 保插入序 |
| 重复元素 | 允许 | 不允许 |
| 下标访问 | `get(i)`、`subList` | 没有下标 |
| `contains` 复杂度 | O(n) | `HashSet` 平均 O(1) |
| 常用实现 | `ArrayList`、`LinkedList` | `HashSet`、`LinkedHashSet`、`TreeSet` |
| 适合场景 | 分页列表、按顺序展示 | 去重、判断「存不存在」 |

## 本项目里的用法

| 代码 | 类型 | 为什么选它 |
| --- | --- | --- |
| `List<SearchNoteRow> pageRows = rows.subList(...)` | List | 要保持 SQL 的排序，需要下标 / `getLast()` 取下一页游标 |
| `Set<Long> likedIds = likedNoteIds(...)` | Set | 只判断「这条笔记我赞过没」：`likedIds.contains(id)` 是 O(1)，且天然去重 |
| `return Set.of();` | 不可变空集 | 游客或本页无数据时直接返回，不查库 |

```java
// 用 List 的顺序：最后一条用来生成游标
SearchNoteRow last = pageRows.getLast();

// 用 Set 的存在性：判断当前行是否点过赞
.map(row -> toNoteVO(row, likedIds.contains(row.getId())))
```

## 常见坑

| 坑 | 说明 |
| --- | --- |
| `List.of()` / `stream().toList()` | 返回**不可变**集合，不能 `add` / `remove` |
| `Collectors.toSet()` | 不保证顺序，当前实现是 `HashSet` |
| 既要去重又要顺序 | 用 `LinkedHashSet` |
| 想按下标取元素 | Set 没有下标，应换成 List |

相关笔记：[[LambdaQueryWrapper 与 Stream]]
