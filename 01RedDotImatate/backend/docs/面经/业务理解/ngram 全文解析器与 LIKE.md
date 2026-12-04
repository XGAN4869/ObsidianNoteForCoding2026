# ngram 全文解析器与 LIKE

> 结论：**模糊搜索优先用 FULLTEXT + ngram；`LIKE '%关键词%'` 只能匹配连续子串，而且用不上索引，不适合做模糊搜索。**

## 1. ngram 是什么

MySQL 内置的全文解析器（FULLTEXT parser），专门解决中文这类没有空格分词的问题。

- 按 `ngram_token_size` 把文本切成固定长度的 token（默认 2，即 **2 个字符**）
- 查询词同样切分
- 写入时维护 FULLTEXT 倒排索引，查询时按 token 查 posting list
- **命中任意一个 token 就能召回**，不要求整段连续

示例：

```text
查询：杭州有咖啡厅
切分：杭州 / 州有 / 有咖 / 咖啡 / 啡厅

文档：杭州有很多咖啡厅
切分：杭州 / 州有 / 有咖 / 咖啡 / 啡厅 / ...

结果：整段 "杭州有咖啡厅" 并不连续，但 "杭州" "咖啡" "啡厅" 命中 → 能搜到
```

本项目建索引：

```sql
-- V27__add_note_fulltext_index.sql
ALTER TABLE tb_note
    ADD FULLTEXT INDEX ft_note_title_content (title, content) WITH PARSER ngram;
```

`ngram_token_size` 当前为 2。

## 2. LIKE 的问题

`LIKE '%关键词%'`：

| 维度 | 表现 |
| --- | --- |
| 匹配语义 | 关键词必须作为**连续子串**出现 |
| 索引 | 前导 `%` 用不了 B+ 树 → **全表扫描** |
| 排序 | 没有相关性分数 |
| 拆词召回 | 想支持“分开命中”只能手写多个 `OR LIKE`，SQL 膨胀且更慢 |

所以 LIKE 更像“精确包含”，不是模糊搜索。

## 3. 两者对比

| | FULLTEXT + ngram | `LIKE '%关键词%'` |
| --- | --- | --- |
| 匹配单位 | 2 字符 token | 连续子串 |
| 索引 | 倒排索引 | 全表扫描 |
| 整词不连续 | ✅ 仍能命中 | ❌ 搜不到 |
| 相关性排序 | ✅ `MATCH` 分数 | ❌ |
| 适合场景 | 模糊搜索、长关键词 | 短词、单字、标点、兜底 |

## 4. 本项目怎么选

`SearchServiceImpl.canUseFulltext` 在查询前二选一：

| 关键词形态 | 走哪条 |
| --- | --- |
| 纯汉字 / 字母 / 数字，且每段 ≥2 字 | FULLTEXT |
| 单字、含标点、不满足上述条件 | LIKE 兜底 |

原因是 `ngram_token_size = 2`：单字切不出 token，标点也不适合走全文索引，所以这些情况只能回退 LIKE。

## 5. 高亮是另一层

数据库只负责“哪些行命中”，不返回命中位置；Java 的 `findMatchRanges` / `highlightSegments` 才负责“哪些字符标红”。

FULLTEXT 模式下，如果完整关键词没有连续出现，Java 会再拆 2 字片段去找高亮位置——**这只影响高亮，不影响召回**。

## 6. 一句话记忆

- **ngram**：写入建倒排，查询按 2 字 token 模糊召回，适合搜索。
- **LIKE**：连续子串 + 全表扫描，只适合短词、精确包含和兜底。

相关笔记：[[MySQL 执行顺序]]、[[Mysql 语句]]
